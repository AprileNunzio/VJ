use crate::auth::Principal;
use crate::error::ControlResult;
use crate::ops;
use crate::state::ControlState;
use axum::extract::{Path, State};
use axum::http::StatusCode;
use axum::{Extension, Json};
use vj_kernel::ZoneCommand;
use vj_store::ZoneRecord;

pub async fn list(
    State(state): State<ControlState>,
    Extension(principal): Extension<Principal>,
) -> ControlResult<Json<Vec<ZoneRecord>>> {
    Ok(Json(ops::list_zones(&state, &principal).await?))
}

pub async fn replace(
    State(state): State<ControlState>,
    Extension(principal): Extension<Principal>,
    Json(zones): Json<Vec<ZoneRecord>>,
) -> ControlResult<StatusCode> {
    ops::replace_zones(&state, &principal, zones).await?;
    Ok(StatusCode::NO_CONTENT)
}

pub async fn command(
    State(state): State<ControlState>,
    Extension(principal): Extension<Principal>,
    Path(id): Path<String>,
    Json(command): Json<ZoneCommand>,
) -> ControlResult<StatusCode> {
    ops::zone_command(&state, &principal, &id, command).await?;
    Ok(StatusCode::ACCEPTED)
}
