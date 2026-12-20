use crate::audit;
use crate::auth::{Principal, Scope};
use crate::error::{ControlError, ControlResult};
use crate::state::{ControlState, DeviceControl};
use axum::extract::{Path, State};
use axum::http::StatusCode;
use axum::{Extension, Json};
use serde::Deserialize;
use serde_json::json;
use vj_kernel::{Identifier, Label};
use vj_store::DeviceRecord;
use zeroize::Zeroizing;

const MATTER_KIND: &str = "matter";
const DEFAULT_ENDPOINT: u16 = 1;

fn controls(state: &ControlState) -> ControlResult<&DeviceControl> {
    state.devices.as_ref().ok_or(ControlError::BadRequest(
        "device control is not available on this node",
    ))
}

pub async fn list(
    State(state): State<ControlState>,
    Extension(principal): Extension<Principal>,
) -> ControlResult<Json<Vec<DeviceRecord>>> {
    principal.require(Scope::Read)?;
    Ok(Json(state.database.list_devices().await?))
}

async fn release_output(state: &ControlState, id: &Identifier) -> ControlResult<()> {
    if let Some(device) = state.database.get_device(id).await?
        && let Some(port) = device.config.get("port").and_then(serde_json::Value::as_str)
    {
        state.usb_dmx.release(port).await;
    }
    state.desk.forget(id).await;
    Ok(())
}

pub async fn put(
    State(state): State<ControlState>,
    Extension(principal): Extension<Principal>,
    Path(id): Path<String>,
    Json(device): Json<DeviceRecord>,
) -> ControlResult<StatusCode> {
    principal.require(Scope::Admin)?;
    if Identifier::parse(&id)? != device.id {
        return Err(ControlError::BadRequest("path and body identifiers differ"));
    }
    if device.kind.as_str() == "chromecast" {
        let address = device
            .config
            .get("address")
            .and_then(serde_json::Value::as_str)
            .ok_or(ControlError::BadRequest("chromecast address is required"))?;
        vj_chromecast::validate_address(address)?;
    }
    release_output(&state, &device.id).await?;
    state.database.save_device(device, None).await?;
    audit::record(&state, &principal, "device.save", &id).await;
    Ok(StatusCode::NO_CONTENT)
}

pub async fn delete(
    State(state): State<ControlState>,
    Extension(principal): Extension<Principal>,
    Path(id): Path<String>,
) -> ControlResult<StatusCode> {
    principal.require(Scope::Admin)?;
    let identifier = Identifier::parse(&id)?;
    release_output(&state, &identifier).await?;
    if !state.database.delete_device(&identifier).await? {
        return Err(ControlError::NotFound);
    }
    audit::record(&state, &principal, "device.delete", &id).await;
    Ok(StatusCode::NO_CONTENT)
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct PowerRequest {
    on: bool,
}

pub async fn power(
    State(state): State<ControlState>,
    Extension(principal): Extension<Principal>,
    Path(id): Path<String>,
    Json(request): Json<PowerRequest>,
) -> ControlResult<StatusCode> {
    principal.require(Scope::Control)?;
    let device = Identifier::parse(&id)?;
    state
        .database
        .get_device(&device)
        .await?
        .ok_or(ControlError::NotFound)?;
    controls(&state)?.power.set_power(&device, request.on).await?;
    audit::record(
        &state,
        &principal,
        if request.on { "device.on" } else { "device.off" },
        &id,
    )
    .await;
    Ok(StatusCode::NO_CONTENT)
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct CommissionRequest {
    id: Identifier,
    name: Label,
    code: String,
    #[serde(default)]
    endpoint_id: Option<u16>,
}

fn valid_code(code: &str) -> bool {
    code.len() <= 64
        && code
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'.' | b'-' | b':' | b'_'))
}

pub async fn commission(
    State(state): State<ControlState>,
    Extension(principal): Extension<Principal>,
    Json(request): Json<CommissionRequest>,
) -> ControlResult<(StatusCode, Json<DeviceRecord>)> {
    principal.require(Scope::Admin)?;
    if !valid_code(&request.code) {
        return Err(ControlError::BadRequest(
            "pairing code contains invalid characters",
        ));
    }
    let commissioned = controls(&state)?
        .commissioner
        .commission(Zeroizing::new(request.code))
        .await?;
    let device = DeviceRecord {
        id: request.id,
        kind: Identifier::parse(MATTER_KIND)?,
        name: request.name,
        config: json!({ "nodeId": commissioned.node_id, "endpointId": request.endpoint_id.unwrap_or(DEFAULT_ENDPOINT) }),
    };
    state.database.save_device(device.clone(), None).await?;
    audit::record(&state, &principal, "device.commission", device.id.as_str()).await;
    Ok((StatusCode::CREATED, Json(device)))
}
