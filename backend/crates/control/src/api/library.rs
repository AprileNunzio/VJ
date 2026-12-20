use crate::audit;
use crate::auth::{Principal, Scope};
use crate::error::{ControlError, ControlResult};
use crate::state::ControlState;
use axum::extract::{Path, State};
use axum::http::StatusCode;
use axum::{Extension, Json};
use serde::Deserialize;
use std::sync::Arc;
use vj_library::{ImportStatus, Item, Library};

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct ImportRequest {
    category: String,
    limit: u32,
}

fn library(state: &ControlState) -> ControlResult<&Arc<Library>> {
    state
        .library
        .as_ref()
        .ok_or(ControlError::BadRequest("catalog is not available on this node"))
}

pub async fn items(
    State(state): State<ControlState>,
    Extension(principal): Extension<Principal>,
) -> ControlResult<Json<Vec<Item>>> {
    principal.require(Scope::Read)?;
    Ok(Json(library(&state)?.items().await))
}

pub async fn status(
    State(state): State<ControlState>,
    Extension(principal): Extension<Principal>,
) -> ControlResult<Json<ImportStatus>> {
    principal.require(Scope::Read)?;
    Ok(Json(library(&state)?.status().await))
}

pub async fn import(
    State(state): State<ControlState>,
    Extension(principal): Extension<Principal>,
    Json(request): Json<ImportRequest>,
) -> ControlResult<StatusCode> {
    principal.require(Scope::Control)?;
    library(&state)?.start(&request.category, request.limit).await?;
    audit::record(&state, &principal, "library.import", &request.category).await;
    Ok(StatusCode::ACCEPTED)
}

pub async fn remove(
    State(state): State<ControlState>,
    Extension(principal): Extension<Principal>,
    Path(name): Path<String>,
) -> ControlResult<StatusCode> {
    principal.require(Scope::Control)?;
    library(&state)?.remove(&name).await?;
    audit::record(&state, &principal, "library.remove", &name).await;
    Ok(StatusCode::NO_CONTENT)
}
