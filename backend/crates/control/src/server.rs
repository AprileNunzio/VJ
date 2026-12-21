use crate::api;
use crate::auth::authenticate;
use crate::config::ControlConfig;
use crate::error::{ControlError, ControlResult};
use crate::mcp;
use crate::state::ControlState;
use crate::tls;
use axum::extract::{DefaultBodyLimit, Request};
use axum::http::{HeaderName, HeaderValue, StatusCode, header};
use axum::middleware::{self, Next};
use axum::response::{IntoResponse, Response};
use axum::routing::{get, post};
use axum::{Json, Router};
use axum_server::Handle;
use serde_json::json;
use std::future::Future;
use std::net::SocketAddr;
use std::time::Duration;
use tower_http::services::ServeDir;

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
            .entry(HeaderName::from_static(name))
            .or_insert(HeaderValue::from_static(value));
    }
    response
}

async fn health() -> Json<serde_json::Value> {
    Json(json!({ "status": "ok" }))
}

const UI_CSP: &str = "default-src 'self'; script-src 'self'; style-src 'self'; style-src-attr 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self' https://api.github.com; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

async fn ui_headers(request: Request, next: Next) -> Response {
    let mut response = next.run(request).await;
    let headers = response.headers_mut();
    headers.insert(
        HeaderName::from_static("content-security-policy"),
        HeaderValue::from_static(UI_CSP),
    );
    headers.insert(
        HeaderName::from_static("cache-control"),
        HeaderValue::from_static("no-cache"),
    );
    response
}

fn ui_router(dir: &std::path::Path) -> Router<ControlState> {
    Router::new()
        .fallback_service(ServeDir::new(dir).append_index_html_on_directories(true))
        .layer(middleware::from_fn(ui_headers))
}

fn redirect_host(request: &Request) -> Option<&str> {
    let raw = request.headers().get(header::HOST)?.to_str().ok()?;
    let host = raw
        .rsplit_once(':')
        .filter(|(_, port)| port.bytes().all(|b| b.is_ascii_digit()))
        .map_or(raw, |(name, _)| name);
    let safe = !host.is_empty()
        && host.len() <= 253
        && host
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'.' | b'-'));
    safe.then_some(host)
}

fn redirect_router(https_port: u16) -> Router {
    Router::new()
        .fallback(move |request: Request| async move {
            let Some(host) = redirect_host(&request) else {
                return StatusCode::BAD_REQUEST.into_response();
            };
            let location = format!("https://{host}:{https_port}/");
            let mut response = StatusCode::PERMANENT_REDIRECT.into_response();
            if let Ok(value) = HeaderValue::from_str(&location) {
                response.headers_mut().insert(header::LOCATION, value);
            }
            response
        })
        .layer(middleware::from_fn(harden))
}

pub fn router(state: ControlState) -> Router {
    router_with_ui(state, None)
}

pub fn router_with_ui(state: ControlState, ui_dir: Option<&std::path::Path>) -> Router {
    let protected = Router::new()
        .nest("/api/v1", api::routes())
        .route("/mcp", post(mcp::handle))
        .route_layer(middleware::from_fn_with_state(state.clone(), authenticate));
    let mut app = Router::new()
        .route("/api/v1/health", get(health))
        .route("/api/v1/login", post(api::login))
        .merge(protected);
    if let Some(dir) = ui_dir {
        app = app.merge(ui_router(dir));
    }
    app.layer(DefaultBodyLimit::max(BODY_LIMIT_BYTES))
        .layer(middleware::from_fn(harden))
        .with_state(state)
}

pub async fn serve(
    config: &ControlConfig,
    state: ControlState,
    key: &vj_vault::MasterKey,
    shutdown: impl Future<Output = ()> + Send + 'static,
) -> ControlResult<()> {
    let (tls, fingerprint) = tls::load_or_create(&config.state_dir, &config.tls_names, key).await?;
    *state.tls_fingerprint.write().await = fingerprint;
    let handle = Handle::new();
    let local = Handle::new();
    let triggers = (handle.clone(), local.clone());
    tokio::spawn(async move {
        shutdown.await;
        triggers.0.graceful_shutdown(Some(SHUTDOWN_GRACE));
        triggers.1.graceful_shutdown(Some(SHUTDOWN_GRACE));
    });
    if let Some(address) = config.loopback.filter(|address| address.ip().is_loopback()) {
        let router = router_with_ui(state.clone(), config.ui_dir.as_deref());
        tokio::spawn(async move {
            tracing::info!(address = %address, "loopback http listener for the desktop window");
            let outcome = axum_server::bind(address)
                .handle(local)
                .serve(router.into_make_service_with_connect_info::<SocketAddr>())
                .await;
            if let Err(error) = outcome {
                tracing::error!(error = %error, "loopback listener stopped");
            }
        });
    }
    if let Some(address) = config.redirect {
        let router = redirect_router(config.bind.port());
        tokio::spawn(async move {
            tracing::info!(address = %address, "http to https redirect listener");
            if let Err(error) = axum_server::bind(address).serve(router.into_make_service()).await {
                tracing::error!(error = %error, "redirect listener stopped");
            }
        });
    }
    tracing::info!(address = %config.bind, "control server listening (https)");
    axum_server::bind_rustls(config.bind, tls)
        .handle(handle)
        .serve(
            router_with_ui(state, config.ui_dir.as_deref())
                .into_make_service_with_connect_info::<SocketAddr>(),
        )
        .await
        .map_err(|error| ControlError::Transport(error.to_string()))
}
