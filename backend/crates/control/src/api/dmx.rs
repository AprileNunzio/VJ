use crate::audit;
use crate::auth::{Principal, Scope};
use crate::dmx_output::DMX_KIND;
use crate::error::{ControlError, ControlResult};
use crate::lights;
use crate::state::ControlState;
use axum::extract::{Path, State};
use axum::http::StatusCode;
use axum::{Extension, Json};
use serde::Deserialize;
use vj_dmx::DmxFrame;
use vj_kernel::Identifier;

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct FrameRequest {
    slots: Vec<u8>,
}

pub async fn frame(
    State(state): State<ControlState>,
    Extension(principal): Extension<Principal>,
    Path(id): Path<String>,
    Json(request): Json<FrameRequest>,
) -> ControlResult<StatusCode> {
    principal.require(Scope::Control)?;
    let identifier = Identifier::parse(&id)?;
    let device = state
        .database
        .get_device(&identifier)
        .await?
        .ok_or(ControlError::NotFound)?;
    if device.kind.as_str() != DMX_KIND {
        return Err(ControlError::NotFound);
    }
    let frame = DmxFrame::new(&request.slots)?;
    lights::write_frame(&state, &device, &frame).await?;
    audit::record(&state, &principal, "dmx.frame", &id).await;
    Ok(StatusCode::ACCEPTED)
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct MergeSourceInput {
    source_id: String,
    priority: u8,
    timestamp_ms: u64,
    slots: Vec<u8>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct MergeFrameRequest {
    mode: vj_mesh::MergeMode,
    #[serde(default)]
    blackout: bool,
    sources: Vec<MergeSourceInput>,
}

pub async fn merge(
    State(state): State<ControlState>,
    Extension(principal): Extension<Principal>,
    Path(id): Path<String>,
    Json(request): Json<MergeFrameRequest>,
) -> ControlResult<StatusCode> {
    principal.require(Scope::Control)?;
    let identifier = Identifier::parse(&id)?;
    let device = state
        .database
        .get_device(&identifier)
        .await?
        .ok_or(ControlError::NotFound)?;
    if device.kind.as_str() != DMX_KIND {
        return Err(ControlError::NotFound);
    }
    let mesh_blackout = state
        .mesh
        .read()
        .await
        .state()
        .blackout
        .as_ref()
        .is_some_and(|(_, active)| *active);
    let sources: Vec<vj_mesh::DmxSourceFrame> = request
        .sources
        .into_iter()
        .map(|s| vj_mesh::DmxSourceFrame {
            source_id: s.source_id,
            priority: s.priority,
            timestamp_ms: s.timestamp_ms,
            data: s.slots,
        })
        .collect();
    let merged = vj_mesh::merge_universe(&sources, request.mode, request.blackout || mesh_blackout)?;
    let frame = DmxFrame::new(&merged)?;
    lights::write_frame(&state, &device, &frame).await?;
    audit::record(&state, &principal, "dmx.merge", &id).await;
    Ok(StatusCode::ACCEPTED)
}
