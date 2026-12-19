use crate::api;
use crate::auth::authenticate;
use crate::config::ControlConfig;
use crate::error::{ControlError, ControlResult};
use crate::mcp;
use crate::state::ControlState;
use crate::tls;
use axum::extract::{DefaultBodyLimit, Request};
use axum::http::{HeaderName, HeaderValue};
use axum::middleware::{self, Next};
use axum::response::Response;
use axum::routing::{get, post};
use axum::{Json, Router};
use axum_server::Handle;
use serde_json::json;
use std::future::Future;
use std::net::SocketAddr;
use std::time::Duration;

const BODY_LIMIT_BYTES: usize = 64 * 1024;
const SHUTDOWN_GRACE: Duration = Duration::from_secs(10);

const SECURITY_HEADERS: [(&str, &str); 7] = [
    ("x-content-type-options", "nosniff"),
    ("x-frame-options", "DENY"),
    ("referrer-policy", "no-referrer"),
    ("cache-control", "no-store"),
    ("cross-origin-resource-policy", "same-origin"),
    ("strict-transport-security", "max-age=63072000; includeSubDomains"),
    (
        "content-security-policy",
        "default-src 'none'; frame-ancestors 'none'",
    ),
];

async fn harden(request: Request, next: Next) -> Response {
    let mut response = next.run(request).await;
    for (name, value) in SECURITY_HEADERS {
        response
            .headers_mut()
            .insert(HeaderName::from_static(name), HeaderValue::from_static(value));
    }
    response
}

async fn health() -> Json<serde_json::Value> {
    Json(json!({ "status": "ok" }))
}

pub fn router(state: ControlState) -> Router {
    let protected = Router::new()
        .nest("/api/v1", api::routes())
        .route("/mcp", post(mcp::handle))
        .route_layer(middleware::from_fn_with_state(state.clone(), authenticate));
    Router::new()
        .route("/api/v1/health", get(health))
        .merge(protected)
        .layer(DefaultBodyLimit::max(BODY_LIMIT_BYTES))
        .layer(middleware::from_fn(harden))
        .with_state(state)
}

pub async fn serve(
    config: &ControlConfig,
    state: ControlState,
    key: &vj_vault::MasterKey,
    shutdown: impl Future<Output = ()> + Send + 'static,
) -> ControlResult<()> {
    let tls = tls::load_or_create(&config.state_dir, &config.tls_names, key).await?;
    let handle = Handle::new();
    let trigger = handle.clone();
    tokio::spawn(async move {
        shutdown.await;
        trigger.graceful_shutdown(Some(SHUTDOWN_GRACE));
    });
    tracing::info!(address = %config.bind, "control server listening (https)");
    axum_server::bind_rustls(config.bind, tls)
        .handle(handle)
        .serve(router(state).into_make_service_with_connect_info::<SocketAddr>())
        .await
        .map_err(|error| ControlError::Transport(error.to_string()))
}
