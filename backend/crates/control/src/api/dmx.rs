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
