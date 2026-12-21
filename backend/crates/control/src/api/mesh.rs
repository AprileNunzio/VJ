use crate::api::nodes;
use crate::audit;
use crate::auth::{Principal, Scope};
use crate::error::{ControlError, ControlResult};
use crate::state::ControlState;
use axum::extract::State;
use axum::{Extension, Json};
use serde::{Deserialize, Serialize};
use serde_json::json;
use std::time::{SystemTime, UNIX_EPOCH};
use vj_kernel::{Identifier, KernelEvent};
use vj_mesh::{LedgerEntry, LightPatch, MappingProfile, MeshOp, Scene};

const MESH_SETTING_KEY: &str = "mesh-ledger";

fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |duration| {
            u64::try_from(duration.as_millis()).unwrap_or(u64::MAX)
        })
}

async fn ensure_loaded(state: &ControlState) -> ControlResult<()> {
    let is_empty = state.mesh.read().await.entries().is_empty();
    if !is_empty {
        return Ok(());
    }
    let key = Identifier::parse(MESH_SETTING_KEY)?;
    let Some(raw) = state.database.get_setting(&key).await? else {
        return Ok(());
    };
    let entries: Vec<LedgerEntry> =
        serde_json::from_value(raw).map_err(|_| ControlError::BadRequest("invalid stored mesh ledger"))?;
    let mut ledger = state.mesh.write().await;
    if ledger.entries().is_empty() {
        let _ = ledger.merge_remote(&entries, now_ms())?;
    }
    Ok(())
}

async fn persist(state: &ControlState) -> ControlResult<String> {
    let (head_hash, value) = {
        let ledger = state.mesh.read().await;
        let value = serde_json::to_value(ledger.entries())
            .map_err(|_| ControlError::BadRequest("mesh serialization"))?;
        (ledger.head_hash().to_owned(), value)
    };
    let key = Identifier::parse(MESH_SETTING_KEY)?;
    state.database.set_setting(&key, &value).await?;
    Ok(head_hash)
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MeshStateView {
    head_hash: String,
    entry_count: usize,
    blackout: bool,
    scenes: Vec<Scene>,
    mappings: Vec<MappingProfile>,
    light_patch: Option<LightPatch>,
}

pub async fn state_view(
    State(state): State<ControlState>,
    Extension(principal): Extension<Principal>,
) -> ControlResult<Json<MeshStateView>> {
    principal.require(Scope::Read)?;
    ensure_loaded(&state).await?;
    let ledger = state.mesh.read().await;
    let mesh = ledger.state();
    Ok(Json(MeshStateView {
        head_hash: ledger.head_hash().to_owned(),
        entry_count: ledger.entries().len(),
        blackout: mesh.blackout.as_ref().is_some_and(|(_, active)| *active),
        scenes: mesh.scenes.values().map(|(_, s)| s.clone()).collect(),
        mappings: mesh.mappings.values().map(|(_, m)| m.clone()).collect(),
        light_patch: mesh.light_patch.as_ref().map(|(_, p)| p.clone()),
    }))
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LedgerView {
    head_hash: String,
    entries: Vec<LedgerEntry>,
}

pub async fn ledger(
    State(state): State<ControlState>,
    Extension(principal): Extension<Principal>,
) -> ControlResult<Json<LedgerView>> {
    principal.require(Scope::Read)?;
    ensure_loaded(&state).await?;
    let ledger = state.mesh.read().await;
    Ok(Json(LedgerView {
        head_hash: ledger.head_hash().to_owned(),
        entries: ledger.entries().to_vec(),
    }))
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct AppendRequest {
    id: String,
    op: MeshOp,
}

pub async fn append_op(
    State(state): State<ControlState>,
    Extension(principal): Extension<Principal>,
    Json(request): Json<AppendRequest>,
) -> ControlResult<Json<serde_json::Value>> {
    principal.require(Scope::Control)?;
    ensure_loaded(&state).await?;
    let entry = state
        .mesh
        .write()
        .await
        .append(request.id, now_ms(), request.op)?;
    let head_hash = persist(&state).await?;
    state.events.publish(KernelEvent::MeshChanged {
        head_hash: head_hash.clone(),
    });
    audit::record(&state, &principal, "mesh.op", &entry.id).await;
    Ok(Json(json!({ "headHash": head_hash, "entry": entry })))
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct MergeRequest {
    entries: Vec<LedgerEntry>,
}

pub async fn merge(
    State(state): State<ControlState>,
    Extension(principal): Extension<Principal>,
    Json(request): Json<MergeRequest>,
) -> ControlResult<Json<serde_json::Value>> {
    principal.require(Scope::Control)?;
    ensure_loaded(&state).await?;
    let applied = state
        .mesh
        .write()
        .await
        .merge_remote(&request.entries, now_ms())?;
    let head_hash = persist(&state).await?;
    if applied > 0 {
        state.events.publish(KernelEvent::MeshChanged {
            head_hash: head_hash.clone(),
        });
    }
    audit::record(&state, &principal, "mesh.merge", &applied.to_string()).await;
    Ok(Json(json!({ "applied": applied, "headHash": head_hash })))
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct BlackoutRequest {
    active: bool,
}

pub async fn blackout(
    State(state): State<ControlState>,
    Extension(principal): Extension<Principal>,
    Json(request): Json<BlackoutRequest>,
) -> ControlResult<Json<serde_json::Value>> {
    principal.require(Scope::Control)?;
    ensure_loaded(&state).await?;
    let ts = now_ms();
    let id = format!("blackout-{ts}");
    let entry = state.mesh.write().await.append(
        id,
        ts,
        MeshOp::EmergencyBlackout {
            active: request.active,
        },
    )?;
    let head_hash = persist(&state).await?;
    state.events.publish(KernelEvent::MeshChanged {
        head_hash: head_hash.clone(),
    });
    audit::record(&state, &principal, "mesh.blackout", &request.active.to_string()).await;
    Ok(Json(json!({
        "active": request.active,
        "headHash": head_hash,
        "entryId": entry.id
    })))
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PeerSyncOutcome {
    pub node_id: String,
    pub pulled: usize,
    pub pushed: bool,
    pub error: Option<String>,
}

pub async fn sync_all_peers(state: &ControlState) -> ControlResult<Vec<PeerSyncOutcome>> {
    ensure_loaded(state).await?;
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
        let outcome = sync_single_peer(state, &peer.id).await;
        outcomes.push(PeerSyncOutcome {
            node_id,
            pulled: outcome.0,
            pushed: outcome.1,
            error: outcome.2,
        });
    }
    let _ = persist(state).await?;
    Ok(outcomes)
}

pub async fn sync_peers(
    State(state): State<ControlState>,
    Extension(principal): Extension<Principal>,
) -> ControlResult<Json<Vec<PeerSyncOutcome>>> {
    principal.require(Scope::Control)?;
    let outcomes = sync_all_peers(&state).await?;
    audit::record(&state, &principal, "mesh.sync", &outcomes.len().to_string()).await;
    Ok(Json(outcomes))
}

async fn sync_single_peer(state: &ControlState, peer_id: &Identifier) -> (usize, bool, Option<String>) {
    let remote = match nodes::connect(state, peer_id).await {
        Ok(node) => node,
        Err(err) => return (0, false, Some(err.to_string())),
    };
    let pulled = match remote.request("GET", "/api/v1/mesh/ledger", None).await {
        Ok(resp) if resp.status < 300 => match serde_json::from_slice::<LedgerView>(&resp.body) {
            Ok(view) => match state.mesh.write().await.merge_remote(&view.entries, now_ms()) {
                Ok(count) => count,
                Err(err) => return (0, false, Some(err.to_string())),
            },
            Err(err) => return (0, false, Some(err.to_string())),
        },
        Ok(resp) => return (0, false, Some(format!("remote status {}", resp.status))),
        Err(err) => return (0, false, Some(err.to_string())),
    };
    let payload = {
        let ledger = state.mesh.read().await;
        serde_json::to_vec(&json!({ "entries": ledger.entries() }))
    };
    let body = match payload {
        Ok(bytes) => bytes,
        Err(err) => return (pulled, false, Some(err.to_string())),
    };
    match remote.request("POST", "/api/v1/mesh/merge", Some(&body)).await {
        Ok(resp) if resp.status < 300 => (pulled, true, None),
        Ok(resp) => (pulled, false, Some(format!("remote status {}", resp.status))),
        Err(err) => (pulled, false, Some(err.to_string())),
    }
}
