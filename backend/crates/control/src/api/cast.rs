use crate::audit;
use crate::auth::{Principal, Scope};
use crate::error::ControlResult;
use crate::state::ControlState;
use axum::extract::State;
use axum::http::StatusCode;
use axum::{Extension, Json};
use serde::Deserialize;

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct PlayRequest {
    address: String,
    url: String,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct StopRequest {
    address: String,
}

pub async fn play(
    State(state): State<ControlState>,
    Extension(principal): Extension<Principal>,
    Json(request): Json<PlayRequest>,
) -> ControlResult<StatusCode> {
    principal.require(Scope::Control)?;
    vj_chromecast::play(&request.address, &request.url).await?;
    audit::record(&state, &principal, "cast.play", &request.address).await;
    Ok(StatusCode::ACCEPTED)
}

pub async fn stop(
    State(state): State<ControlState>,
    Extension(principal): Extension<Principal>,
    Json(request): Json<StopRequest>,
) -> ControlResult<StatusCode> {
    principal.require(Scope::Control)?;
    vj_chromecast::stop(&request.address).await?;
    audit::record(&state, &principal, "cast.stop", &request.address).await;
    Ok(StatusCode::NO_CONTENT)
}
