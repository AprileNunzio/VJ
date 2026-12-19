use crate::auth::{Principal, Scope};
use crate::error::ControlResult;
use crate::ops;
use crate::state::ControlState;
use axum::extract::{Path, State};
use axum::http::StatusCode;
use axum::{Extension, Json};
use serde::Serialize;
use vj_kernel::{Binding, CellAddress, MatrixSnapshot, ModuleDescriptor};

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SystemInfo {
    version: &'static str,
    platform: &'static str,
    architecture: &'static str,
    principal_scope: Scope,
}

pub async fn system(Extension(principal): Extension<Principal>) -> ControlResult<Json<SystemInfo>> {
    principal.require(Scope::Read)?;
    Ok(Json(SystemInfo {
        version: env!("CARGO_PKG_VERSION"),
        platform: std::env::consts::OS,
        architecture: std::env::consts::ARCH,
        principal_scope: principal.scope,
    }))
}

pub async fn list(
    State(state): State<ControlState>,
    Extension(principal): Extension<Principal>,
) -> ControlResult<Json<Vec<ModuleDescriptor>>> {
    Ok(Json(ops::list_modules(&state, &principal).await?))
}

pub async fn start(
    State(state): State<ControlState>,
    Extension(principal): Extension<Principal>,
    Path(id): Path<String>,
) -> ControlResult<StatusCode> {
    ops::start_module(&state, &principal, &id).await?;
    Ok(StatusCode::NO_CONTENT)
}

pub async fn stop(
    State(state): State<ControlState>,
    Extension(principal): Extension<Principal>,
    Path(id): Path<String>,
) -> ControlResult<StatusCode> {
    ops::stop_module(&state, &principal, &id).await?;
    Ok(StatusCode::NO_CONTENT)
}

pub async fn matrix(
    State(state): State<ControlState>,
    Extension(principal): Extension<Principal>,
    Path(id): Path<String>,
) -> ControlResult<Json<MatrixSnapshot>> {
    Ok(Json(ops::get_matrix(&state, &principal, &id).await?))
}

pub async fn bind(
    State(state): State<ControlState>,
    Extension(principal): Extension<Principal>,
    Path((id, row, column)): Path<(String, u16, u16)>,
    Json(binding): Json<Binding>,
) -> ControlResult<StatusCode> {
    let previous = ops::bind_cell(&state, &principal, &id, CellAddress { row, column }, binding).await?;
    Ok(if previous.is_some() {
        StatusCode::NO_CONTENT
    } else {
        StatusCode::CREATED
    })
}

pub async fn unbind(
    State(state): State<ControlState>,
    Extension(principal): Extension<Principal>,
    Path((id, row, column)): Path<(String, u16, u16)>,
) -> ControlResult<StatusCode> {
    ops::ensure_found(ops::unbind_cell(&state, &principal, &id, CellAddress { row, column }).await?)?;
    Ok(StatusCode::NO_CONTENT)
}
