use crate::auth::{Principal, Scope};
use crate::error::{ControlError, ControlResult};
use axum::{Extension, Json};
use vj_hardware::{Display, Hardware};

pub async fn list(Extension(principal): Extension<Principal>) -> ControlResult<Json<Hardware>> {
    principal.require(Scope::Read)?;
    let found = tokio::task::spawn_blocking(vj_hardware::scan)
        .await
        .map_err(|_| ControlError::Transport("hardware scan stopped".into()))?;
    Ok(Json(found))
}

pub async fn displays(Extension(principal): Extension<Principal>) -> ControlResult<Json<Vec<Display>>> {
    principal.require(Scope::Read)?;
    let found = tokio::task::spawn_blocking(vj_hardware::displays)
        .await
        .map_err(|_| ControlError::Transport("display scan stopped".into()))?;
    Ok(Json(found))
}
