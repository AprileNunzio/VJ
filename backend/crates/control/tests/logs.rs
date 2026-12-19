#![allow(clippy::indexing_slicing)]

mod common;

use axum::http::StatusCode;
use common::{harness, json_body, send, token};
use serde_json::json;
use vj_control::auth::Scope;

type TestResult = Result<(), Box<dyn std::error::Error>>;

#[tokio::test]
async fn logs_are_admin_only_and_redact_tokens() -> TestResult {
    let h = harness().await?;
    h.state.logs.push(
        "error",
        "vj_test",
        "boom with vj_00112233445566778899aabbccddeeff00112233445566778899aabbccddeeff inside",
    );
    h.state.logs.push("info", "vj_test", "routine");
    let control = token(&h.state, Scope::Control).await?;
    let denied = send(&h.app, "GET", "/api/v1/logs", Some(&control), None).await?;
    assert_eq!(denied.status(), StatusCode::FORBIDDEN);
    let listed = json_body(
        send(
            &h.app,
            "GET",
            "/api/v1/logs?level=error&contains=boom",
            Some(&h.admin),
            None,
        )
        .await?,
    )
    .await?;
    let text = listed.to_string();
    assert!(text.contains("vj_[redacted]"));
    assert!(!text.contains("00112233445566778899aabb"));
    assert_eq!(listed.as_array().map(Vec::len), Some(1));
    Ok(())
}

#[tokio::test]
async fn mcp_exposes_the_whole_api_through_the_callers_scope() -> TestResult {
    let h = harness().await?;
    let control = token(&h.state, Scope::Control).await?;
    let call = |name: &str, arguments: serde_json::Value| {
        json!({"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":name,"arguments":arguments}})
            .to_string()
    };
    let catalog = json_body(
        send(
            &h.app,
            "POST",
            "/mcp",
            Some(&control),
            Some(&call("api_catalog", json!({}))),
        )
        .await?,
    )
    .await?;
    assert_eq!(catalog["result"]["isError"], false);
    let request = call("api_request", json!({"method":"GET","path":"/modules"}));
    let modules = json_body(send(&h.app, "POST", "/mcp", Some(&control), Some(&request)).await?).await?;
    assert!(
        modules["result"]["content"][0]["text"]
            .as_str()
            .is_some_and(|text| text.contains("apc-mini"))
    );
    let forbidden = call("api_request", json!({"method":"GET","path":"/tokens"}));
    let outcome = json_body(send(&h.app, "POST", "/mcp", Some(&control), Some(&forbidden)).await?).await?;
    let inner = outcome["result"]["content"][0]["text"]
        .as_str()
        .unwrap_or_default();
    assert!(inner.contains("403"));
    let traversal = call("api_request", json!({"method":"GET","path":"/../mcp"}));
    let rejected = json_body(send(&h.app, "POST", "/mcp", Some(&control), Some(&traversal)).await?).await?;
    assert_eq!(rejected["result"]["isError"], true);
    let logs = call("read_logs", json!({}));
    let denied = json_body(send(&h.app, "POST", "/mcp", Some(&control), Some(&logs)).await?).await?;
    assert_eq!(denied["result"]["isError"], true);
    Ok(())
}
