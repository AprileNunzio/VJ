use crate::auth::{Principal, Scope};
use crate::error::{ControlError, ControlResult};
use crate::state::ControlState;
use axum::extract::State;
use axum::{Extension, Json};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::time::{SystemTime, UNIX_EPOCH};
use vj_kernel::{Identifier, KernelEvent};
use vj_mesh::MeshOp;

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

#[derive(Debug, Serialize)]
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
