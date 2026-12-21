use crate::audit;
use crate::auth::{Principal, Scope};
use crate::error::{ControlError, ControlResult};
use crate::mesh_discovery::{DiscoveredPeer, PeerDecision};
use crate::state::ControlState;
use axum::extract::{Path, State};
use axum::{Extension, Json};
use serde::Deserialize;
use serde_json::json;
use vj_kernel::{Identifier, Label};
use vj_remote::{Fingerprint, RemoteNode};
use vj_store::DeviceRecord;

const NODE_KIND: &str = "node";

pub async fn list_discovered(
    State(state): State<ControlState>,
    Extension(principal): Extension<Principal>,
) -> ControlResult<Json<Vec<DiscoveredPeer>>> {
    principal.require(Scope::Read)?;
    Ok(Json(state.discovery.list().await))
}

#[derive(Debug, Default, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct AcceptRequest {
    token: Option<String>,
}

pub async fn accept_peer(
    State(state): State<ControlState>,
    Extension(principal): Extension<Principal>,
    Path(id): Path<String>,
    body: Option<Json<AcceptRequest>>,
) -> ControlResult<Json<DiscoveredPeer>> {
    principal.require(Scope::Admin)?;
    let peer = state
        .discovery
        .set_decision(&id, PeerDecision::Accepted)
        .await
        .ok_or(ControlError::NotFound)?;
    if let Some(token) = body
        .and_then(|Json(req)| req.token)
        .filter(|value| !value.trim().is_empty())
    {
        let identifier = Identifier::parse(&id)?;
        let fingerprint = Fingerprint::parse(&peer.fingerprint)?;
        RemoteNode::new(&peer.url, fingerprint, &token)?;
        let name = Label::parse(&peer.name)?;
        let record = DeviceRecord {
            id: identifier,
            kind: Identifier::parse(NODE_KIND)?,
            name,
            config: json!({ "url": peer.url, "fingerprint": fingerprint.to_hex() }),
        };
        state.database.save_device(record, Some(token.as_bytes())).await?;
    }
    audit::record(&state, &principal, "mesh.peer.accept", &id).await;
    Ok(Json(peer))
}

pub async fn reject_peer(
    State(state): State<ControlState>,
    Extension(principal): Extension<Principal>,
    Path(id): Path<String>,
) -> ControlResult<Json<DiscoveredPeer>> {
    principal.require(Scope::Admin)?;
    let peer = state
        .discovery
        .set_decision(&id, PeerDecision::Rejected)
        .await
        .ok_or(ControlError::NotFound)?;
    audit::record(&state, &principal, "mesh.peer.reject", &id).await;
    Ok(Json(peer))
}
