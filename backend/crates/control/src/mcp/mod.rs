mod extra;
mod protocol;
mod tools;

use crate::auth::Principal;
use crate::state::ControlState;
use axum::extract::State;
use axum::http::header::{HOST, ORIGIN};
use axum::http::{HeaderMap, StatusCode};
use axum::response::{IntoResponse, Response};
use axum::{Extension, Json};
use protocol::{RpcRequest, RpcResponse};

fn origin_is_same_host(headers: &HeaderMap) -> bool {
    let Some(origin) = headers.get(ORIGIN) else {
        return true;
    };
    let host = headers.get(HOST).and_then(|value| value.to_str().ok());
    let origin_host = origin
        .to_str()
        .ok()
        .and_then(|value| value.split_once("://"))
        .map(|(_, rest)| rest.trim_end_matches('/'));
    matches!((host, origin_host), (Some(host), Some(origin_host)) if host == origin_host)
}

pub async fn handle(
    State(state): State<ControlState>,
    Extension(principal): Extension<Principal>,
    headers: HeaderMap,
    Json(request): Json<RpcRequest>,
) -> Response {
    if !origin_is_same_host(&headers) {
        return StatusCode::FORBIDDEN.into_response();
    }
    match protocol::dispatch(&state, &principal, request).await {
        Some(response) => Json::<RpcResponse>(response).into_response(),
        None => StatusCode::ACCEPTED.into_response(),
    }
}
