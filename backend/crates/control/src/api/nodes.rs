use crate::audit;
use crate::auth::{Principal, Scope};
use crate::error::{ControlError, ControlResult};
use crate::state::ControlState;
use axum::body::Bytes;
use axum::extract::{Path, RawQuery, State};
use axum::http::{Method, StatusCode, header};
use axum::response::{IntoResponse, Response};
use axum::{Extension, Json};
use serde::{Deserialize, Serialize};
use serde_json::json;
use vj_kernel::{Identifier, Label};
use vj_remote::{Fingerprint, RemoteNode};
use vj_store::DeviceRecord;

const NODE_KIND: &str = "node";

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct NodeView {
    pub(crate) id: Identifier,
    name: Label,
    url: String,
    fingerprint: String,
}

pub(crate) fn view(device: DeviceRecord) -> Option<NodeView> {
    if device.kind.as_str() != NODE_KIND {
        return None;
    }
    Some(NodeView {
        id: device.id,
        name: device.name,
        url: device.config.get("url")?.as_str()?.to_owned(),
        fingerprint: device.config.get("fingerprint")?.as_str()?.to_owned(),
    })
}

pub async fn list(
    State(state): State<ControlState>,
    Extension(principal): Extension<Principal>,
) -> ControlResult<Json<Vec<NodeView>>> {
    principal.require(Scope::Read)?;
    let devices = state.database.list_devices().await?;
    Ok(Json(devices.into_iter().filter_map(view).collect()))
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct ProbeRequest {
    url: String,
}

pub async fn probe(
    State(state): State<ControlState>,
    Extension(principal): Extension<Principal>,
    Json(request): Json<ProbeRequest>,
) -> ControlResult<Json<serde_json::Value>> {
    principal.require(Scope::Admin)?;
    let fingerprint = vj_remote::probe(&request.url).await?;
    audit::record(&state, &principal, "node.probe", &request.url).await;
    Ok(Json(json!({ "fingerprint": fingerprint.to_hex() })))
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct NodeRequest {
    name: Label,
    url: String,
    fingerprint: String,
    token: String,
}

pub async fn put(
    State(state): State<ControlState>,
    Extension(principal): Extension<Principal>,
    Path(id): Path<String>,
    Json(request): Json<NodeRequest>,
) -> ControlResult<StatusCode> {
    principal.require(Scope::Admin)?;
    let identifier = Identifier::parse(&id)?;
    let fingerprint = Fingerprint::parse(&request.fingerprint)?;
    RemoteNode::new(&request.url, fingerprint, &request.token)?;
    let record = DeviceRecord {
        id: identifier,
        kind: Identifier::parse(NODE_KIND)?,
        name: request.name,
        config: json!({ "url": request.url, "fingerprint": fingerprint.to_hex() }),
    };
    state
        .database
        .save_device(record, Some(request.token.as_bytes()))
        .await?;
    audit::record(&state, &principal, "node.save", &id).await;
    Ok(StatusCode::NO_CONTENT)
}

pub async fn delete(
    State(state): State<ControlState>,
    Extension(principal): Extension<Principal>,
    Path(id): Path<String>,
) -> ControlResult<StatusCode> {
    principal.require(Scope::Admin)?;
    let identifier = Identifier::parse(&id)?;
    let device = state
        .database
        .get_device(&identifier)
        .await?
        .ok_or(ControlError::NotFound)?;
    if view(device).is_none() {
        return Err(ControlError::NotFound);
    }
    state.database.delete_device(&identifier).await?;
    audit::record(&state, &principal, "node.delete", &id).await;
    Ok(StatusCode::NO_CONTENT)
}

pub(crate) async fn connect(state: &ControlState, id: &Identifier) -> ControlResult<RemoteNode> {
    let device = state
        .database
        .get_device(id)
        .await?
        .ok_or(ControlError::NotFound)?;
    let node = view(device).ok_or(ControlError::NotFound)?;
    let secret = state
        .database
        .device_secret(id)
        .await?
        .ok_or(ControlError::NotFound)?;
    let token = std::str::from_utf8(&secret).map_err(|_| ControlError::BadRequest("stored token"))?;
    Ok(RemoteNode::new(
        &node.url,
        Fingerprint::parse(&node.fingerprint)?,
        token,
    )?)
}

pub async fn proxy(
    State(state): State<ControlState>,
    Extension(principal): Extension<Principal>,
    method: Method,
    Path((id, path)): Path<(String, String)>,
    RawQuery(query): RawQuery,
    body: Bytes,
) -> ControlResult<Response> {
    principal.require(if method == Method::GET {
        Scope::Read
    } else {
        Scope::Control
    })?;
    let identifier = Identifier::parse(&id)?;
    let mut target = format!("/api/v1/{path}");
    if let Some(query) = query {
        target.push('?');
        target.push_str(&query);
    }
    let node = connect(&state, &identifier).await?;
    let payload = (!body.is_empty()).then_some(body.as_ref());
    let remote = node.request(method.as_str(), &target, payload).await?;
    audit::record(&state, &principal, "node.proxy", &id).await;
    let status =
        StatusCode::from_u16(remote.status).map_err(|_| ControlError::BadRequest("remote status"))?;
    Ok((status, [(header::CONTENT_TYPE, "application/json")], remote.body).into_response())
}
