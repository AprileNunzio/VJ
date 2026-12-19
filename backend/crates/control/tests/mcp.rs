#![allow(clippy::indexing_slicing)]

mod common;

use axum::http::StatusCode;
use common::{harness, json_body, send, token};
use serde_json::{Value, json};
use vj_control::auth::Scope;

type TestResult = Result<(), Box<dyn std::error::Error>>;

async fn rpc(h: &common::Harness, token: &str, body: &Value) -> Result<Value, Box<dyn std::error::Error>> {
    let response = send(&h.app, "POST", "/mcp", Some(token), Some(&body.to_string())).await?;
    assert_eq!(response.status(), StatusCode::OK);
    json_body(response).await
}

#[tokio::test]
async fn mcp_requires_authentication() -> TestResult {
    let h = harness().await?;
    let response = send(&h.app, "POST", "/mcp", None, Some("{}")).await?;
    assert_eq!(response.status(), StatusCode::UNAUTHORIZED);
    Ok(())
}

#[tokio::test]
async fn initialize_and_list_tools() -> TestResult {
    let h = harness().await?;
    let init = rpc(
        &h,
        &h.admin,
        &json!({"jsonrpc":"2.0","id":1,"method":"initialize","params":{}}),
    )
    .await?;
    assert_eq!(init["result"]["serverInfo"]["name"], "vj");
    let tools = rpc(
        &h,
        &h.admin,
        &json!({"jsonrpc":"2.0","id":2,"method":"tools/list"}),
    )
    .await?;
    assert_eq!(tools["result"]["tools"].as_array().map(Vec::len), Some(14));
    let notification = send(
        &h.app,
        "POST",
        "/mcp",
        Some(&h.admin),
        Some(r#"{"jsonrpc":"2.0","method":"notifications/initialized"}"#),
    )
    .await?;
    assert_eq!(notification.status(), StatusCode::ACCEPTED);
    Ok(())
}

#[tokio::test]
async fn tools_drive_modules_with_scope_enforcement() -> TestResult {
    let h = harness().await?;
    let call = |name: &str, args: Value| json!({"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":name,"arguments":args}});
    let listed = rpc(&h, &h.admin, &call("list_modules", json!({}))).await?;
    assert_eq!(listed["result"]["isError"], false);
    let started = rpc(&h, &h.admin, &call("start_module", json!({"module":"apc-mini"}))).await?;
    assert_eq!(started["result"]["isError"], false);
    let read = token(&h.state, Scope::Read).await?;
    let denied = rpc(&h, &read, &call("stop_module", json!({"module":"apc-mini"}))).await?;
    assert_eq!(denied["result"]["isError"], true);
    let bad = rpc(
        &h,
        &h.admin,
        &call("start_module", json!({"module":"apc-mini","extra":1})),
    )
    .await?;
    assert_eq!(bad["error"]["code"], -32602);
    let unknown = rpc(&h, &h.admin, &call("format_disk", json!({}))).await?;
    assert_eq!(unknown["error"]["code"], -32601);
    Ok(())
}

#[tokio::test]
async fn foreign_origins_are_refused() -> TestResult {
    let h = harness().await?;
    let request = axum::http::Request::builder()
        .method("POST")
        .uri("/mcp")
        .header("authorization", format!("Bearer {}", h.admin))
        .header("content-type", "application/json")
        .header("host", "vj.local:8443")
        .header("origin", "https://evil.example")
        .body(axum::body::Body::from(
            r#"{"jsonrpc":"2.0","id":1,"method":"ping"}"#,
        ))?;
    let response = tower::ServiceExt::oneshot(h.app.clone(), request).await?;
    assert_eq!(response.status(), StatusCode::FORBIDDEN);
    Ok(())
}
