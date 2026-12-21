use crate::api::nodes;
use crate::auth::{Principal, Scope};
use crate::error::{ControlError, ControlResult};
use crate::state::ControlState;
use axum::extract::State;
use axum::{Extension, Json};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::collections::HashMap;
use std::time::{SystemTime, UNIX_EPOCH};
use vj_kernel::{Identifier, KernelEvent};
use vj_mesh::MeshOp;

const MAX_SYNC_BYTES: u64 = 250 * 1024 * 1024;

fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |duration| {
            u64::try_from(duration.as_millis()).unwrap_or(u64::MAX)
        })
}

fn short_code(fingerprint: &str) -> String {
    let digest = Sha256::digest(fingerprint.as_bytes());
    let b0 = u32::from(digest.first().copied().unwrap_or(0));
    let b1 = u32::from(digest.get(1).copied().unwrap_or(0));
    let b2 = u32::from(digest.get(2).copied().unwrap_or(0));
    let value = ((b0 << 16) | (b1 << 8) | b2) % 1_000_000;
    format!("{value:06}")
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PairingInfoView {
    pub node_id: String,
    pub fingerprint: String,
    pub pairing_code: String,
}

pub async fn pairing_info(
    State(state): State<ControlState>,
    Extension(principal): Extension<Principal>,
) -> ControlResult<Json<PairingInfoView>> {
    principal.require(Scope::Read)?;
    let fingerprint = state.tls_fingerprint.read().await.clone();
    let pairing_code = short_code(&fingerprint);
    Ok(Json(PairingInfoView {
        node_id: state.node_id.clone(),
        fingerprint,
        pairing_code,
    }))
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MediaIndexItem {
    pub name: String,
    pub size_bytes: u64,
}

pub async fn media_index(
    State(state): State<ControlState>,
    Extension(principal): Extension<Principal>,
) -> ControlResult<Json<Vec<MediaIndexItem>>> {
    principal.require(Scope::Read)?;
    let Some(video) = state.video.as_ref() else {
        return Ok(Json(Vec::new()));
    };
    let files = video.media().list().await?;
    let items = files
        .into_iter()
        .map(|file| MediaIndexItem {
            name: file.name,
            size_bytes: file.bytes,
        })
        .collect();
    Ok(Json(items))
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MediaSyncOutcome {
    pub node_id: String,
    pub downloaded: usize,
    pub error: Option<String>,
}

pub async fn sync_all_media(state: &ControlState) -> ControlResult<Vec<MediaSyncOutcome>> {
    let Some(video) = state.video.as_ref() else {
        return Ok(Vec::new());
    };
    let mut local: HashMap<String, u64> = video
        .media()
        .list()
        .await?
        .into_iter()
        .map(|file| (file.name, file.bytes))
        .collect();
    let peers: Vec<_> = state
        .database
        .list_devices()
        .await?
        .into_iter()
        .filter_map(nodes::view)
        .collect();
    let mut outcomes = Vec::with_capacity(peers.len());
    for peer in peers {
        let node_id = peer.id.as_str().to_owned();
        let outcome = pull_missing_from_peer(state, &peer.id, &mut local).await;
        outcomes.push(MediaSyncOutcome {
            node_id,
            downloaded: outcome.0,
            error: outcome.1,
        });
    }
    Ok(outcomes)
}

async fn pull_missing_from_peer(
    state: &ControlState,
    peer_id: &Identifier,
    local: &mut HashMap<String, u64>,
) -> (usize, Option<String>) {
    let Some(video) = state.video.as_ref() else {
        return (0, None);
    };
    let remote = match nodes::connect(state, peer_id).await {
        Ok(node) => node,
        Err(err) => return (0, Some(err.to_string())),
    };
    let items: Vec<MediaIndexItem> = match remote.request("GET", "/api/v1/mesh/media-index", None).await {
        Ok(resp) if resp.status < 300 => match serde_json::from_slice(&resp.body) {
            Ok(list) => list,
            Err(err) => return (0, Some(err.to_string())),
        },
        Ok(resp) => return (0, Some(format!("remote status {}", resp.status))),
        Err(err) => return (0, Some(err.to_string())),
    };
    let mut downloaded = 0usize;
    for item in items {
        if item.size_bytes == 0 || item.size_bytes > MAX_SYNC_BYTES {
            continue;
        }
        if local.get(&item.name) == Some(&item.size_bytes) {
            continue;
        }
        let path = format!("/api/v1/video/media/{}", item.name);
        let resp = match remote.request("GET", &path, None).await {
            Ok(resp) if resp.status < 300 => resp,
            _ => continue,
        };
        if resp.body.is_empty() {
            continue;
        }
        let Ok(mut upload) = video.media().begin_upload(&item.name).await else {
            continue;
        };
        if upload.write(&resp.body).await.is_err() {
            upload.abort().await;
            continue;
        }
        if upload.finish().await.is_ok() {
            local.insert(
                item.name,
                u64::try_from(resp.body.len()).unwrap_or(item.size_bytes),
            );
            downloaded += 1;
        }
    }
    (downloaded, None)
}

pub async fn sync_media_now(
    State(state): State<ControlState>,
    Extension(principal): Extension<Principal>,
) -> ControlResult<Json<Vec<MediaSyncOutcome>>> {
    principal.require(Scope::Control)?;
    Ok(Json(sync_all_media(&state).await?))
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct TriggerRequest {
    pub scene_id: String,
    #[serde(default = "default_delay")]
    pub delay_ms: u64,
}

const fn default_delay() -> u64 {
    250
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TriggerResponse {
    pub scene_id: String,
    pub execute_at_ms: u64,
    pub head_hash: String,
}

pub async fn trigger_scene(
    State(state): State<ControlState>,
    Extension(principal): Extension<Principal>,
    Json(request): Json<TriggerRequest>,
) -> ControlResult<Json<TriggerResponse>> {
    principal.require(Scope::Control)?;
    let id = Identifier::parse(&request.scene_id)?;
    let now = now_ms();
    let execute_at_ms = now.saturating_add(request.delay_ms.min(60_000));
    let op_id = format!("trig-{}-{now}", id.as_str());
    let head_hash = {
        let mut ledger = state.mesh.write().await;
        let _ = ledger.append(
            op_id,
            now,
            MeshOp::DeleteScene {
                scene_id: format!("__trigger__{}", id.as_str()),
            },
        )?;
        ledger.head_hash().to_owned()
    };
    let key = Identifier::parse("mesh-last-trigger")?;
    let payload = serde_json::json!({
        "sceneId": id.as_str(),
        "executeAtMs": execute_at_ms,
        "nodeId": state.node_id,
    });
    state
        .database
        .set_setting(&key, &payload)
        .await
        .map_err(ControlError::from)?;
    state.events.publish(KernelEvent::MeshChanged {
        head_hash: head_hash.clone(),
    });
    Ok(Json(TriggerResponse {
        scene_id: id.as_str().to_owned(),
        execute_at_ms,
        head_hash,
    }))
}
