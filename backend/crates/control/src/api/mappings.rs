use crate::audit;
use crate::auth::{Principal, Scope};
use crate::error::ControlResult;
use crate::lights::mapping::{self, Mapping, MappingDraft};
use crate::lights::selected;
use crate::state::ControlState;
use axum::extract::{Path, State};
use axum::http::StatusCode;
use axum::{Extension, Json};
use serde::{Deserialize, Serialize};
use vj_kernel::Identifier;

#[derive(Debug, Default, Serialize)]
pub struct MappingList {
    active: Option<Identifier>,
    mappings: Vec<Mapping>,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct MappingChoice {
    mapping: Option<Identifier>,
}

pub async fn list(
    State(state): State<ControlState>,
    Extension(principal): Extension<Principal>,
) -> ControlResult<Json<MappingList>> {
    principal.require(Scope::Read)?;
    let Some(patched) = selected(&state).await? else {
        return Ok(Json(MappingList::default()));
    };
    Ok(Json(MappingList {
        active: mapping::active(&state, &patched).await?.map(|active| active.id),
        mappings: mapping::available(&state, &patched).await?,
    }))
}

pub async fn put(
    State(state): State<ControlState>,
    Extension(principal): Extension<Principal>,
    Path(id): Path<String>,
    Json(draft): Json<MappingDraft>,
) -> ControlResult<StatusCode> {
    principal.require(Scope::Control)?;
    mapping::save(&state, &Identifier::parse(&id)?, draft).await?;
    audit::record(&state, &principal, "mapping.save", &id).await;
    Ok(StatusCode::NO_CONTENT)
}

pub async fn delete(
    State(state): State<ControlState>,
    Extension(principal): Extension<Principal>,
    Path(id): Path<String>,
) -> ControlResult<StatusCode> {
    principal.require(Scope::Control)?;
    mapping::delete(&state, &Identifier::parse(&id)?).await?;
    audit::record(&state, &principal, "mapping.delete", &id).await;
    Ok(StatusCode::NO_CONTENT)
}

pub async fn select(
    State(state): State<ControlState>,
    Extension(principal): Extension<Principal>,
    Json(choice): Json<MappingChoice>,
) -> ControlResult<StatusCode> {
    principal.require(Scope::Control)?;
    mapping::select(&state, choice.mapping).await?;
    Ok(StatusCode::NO_CONTENT)
}
