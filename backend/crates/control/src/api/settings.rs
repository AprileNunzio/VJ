use crate::audit;
use crate::auth::{Principal, Scope};
use crate::error::{ControlError, ControlResult};
use crate::lights;
use crate::state::ControlState;
use axum::extract::{Path, Query, State};
use axum::http::StatusCode;
use axum::{Extension, Json};
use serde::Deserialize;
use serde_json::Value;
use vj_kernel::Identifier;
use vj_store::AuditRecord;

pub async fn list(
    State(state): State<ControlState>,
    Extension(principal): Extension<Principal>,
) -> ControlResult<Json<Vec<(String, Value)>>> {
    principal.require(Scope::Admin)?;
    Ok(Json(state.database.list_settings().await?))
}

pub async fn get(
    State(state): State<ControlState>,
    Extension(principal): Extension<Principal>,
    Path(key): Path<String>,
) -> ControlResult<Json<Value>> {
    principal.require(Scope::Admin)?;
    let value = state.database.get_setting(&Identifier::parse(&key)?).await?;
    value.map(Json).ok_or(ControlError::NotFound)
}

pub async fn put(
    State(state): State<ControlState>,
    Extension(principal): Extension<Principal>,
    Path(key): Path<String>,
    Json(value): Json<Value>,
) -> ControlResult<StatusCode> {
    principal.require(Scope::Admin)?;
    state
        .database
        .set_setting(&Identifier::parse(&key)?, &value)
        .await?;
    if key == lights::FIXTURES_KEY {
        lights::publish_surface(&state).await?;
    }
    audit::record(&state, &principal, "setting.set", &key).await;
    Ok(StatusCode::NO_CONTENT)
}

pub async fn delete(
    State(state): State<ControlState>,
    Extension(principal): Extension<Principal>,
    Path(key): Path<String>,
) -> ControlResult<StatusCode> {
    principal.require(Scope::Admin)?;
    if !state.database.delete_setting(&Identifier::parse(&key)?).await? {
        return Err(ControlError::NotFound);
    }
    audit::record(&state, &principal, "setting.delete", &key).await;
    Ok(StatusCode::NO_CONTENT)
}

#[derive(Debug, Deserialize)]
pub struct AuditQuery {
    #[serde(default = "default_limit")]
    limit: u32,
}

const fn default_limit() -> u32 {
    100
}

pub async fn audit_log(
    State(state): State<ControlState>,
    Extension(principal): Extension<Principal>,
    Query(query): Query<AuditQuery>,
) -> ControlResult<Json<Vec<AuditRecord>>> {
    principal.require(Scope::Admin)?;
    Ok(Json(state.database.recent_audit(query.limit).await?))
}
