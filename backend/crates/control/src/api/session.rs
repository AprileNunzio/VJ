use crate::audit;
use crate::auth::{Principal, Scope};
use crate::error::{ControlError, ControlResult};
use crate::state::ControlState;
use axum::extract::{ConnectInfo, State};
use axum::http::StatusCode;
use axum::{Extension, Json};
use serde::{Deserialize, Serialize};
use std::net::{IpAddr, Ipv4Addr, SocketAddr};
use vj_kernel::Label;

const SESSION_LABEL: &str = "web login";
const SESSIONS_KEPT: usize = 16;

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct LoginRequest {
    password: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LoginResponse {
    token: String,
    must_change: bool,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PasswordStatus {
    must_change: bool,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ChangeRequest {
    current: String,
    replacement: String,
}

pub async fn login(
    State(state): State<ControlState>,
    ConnectInfo(peer): ConnectInfo<SocketAddr>,
    Json(request): Json<LoginRequest>,
) -> ControlResult<Json<LoginResponse>> {
    let peer: IpAddr = if peer.ip().is_loopback() {
        IpAddr::V4(Ipv4Addr::LOCALHOST)
    } else {
        peer.ip()
    };
    if state.limiter.is_blocked(peer) {
        return Err(ControlError::RateLimited);
    }
    if !state.password.verify(&request.password).await? {
        state.limiter.record_failure(peer);
        return Err(ControlError::Unauthorized);
    }
    state.limiter.record_success(peer);
    let issued = state
        .tokens
        .issue_session(Label::parse(SESSION_LABEL)?, Scope::Admin, SESSIONS_KEPT)
        .await?;
    Ok(Json(LoginResponse {
        token: issued.token,
        must_change: state.password.must_change().await,
    }))
}

pub async fn status(State(state): State<ControlState>) -> Json<PasswordStatus> {
    Json(PasswordStatus {
        must_change: state.password.must_change().await,
    })
}

pub async fn change(
    State(state): State<ControlState>,
    Extension(principal): Extension<Principal>,
    Json(request): Json<ChangeRequest>,
) -> ControlResult<StatusCode> {
    principal.require(Scope::Admin)?;
    state
        .password
        .change(&request.current, &request.replacement)
        .await?;
    audit::record(&state, &principal, "password.change", "admin").await;
    Ok(StatusCode::NO_CONTENT)
}
