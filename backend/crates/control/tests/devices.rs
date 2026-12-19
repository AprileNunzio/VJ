#![allow(clippy::indexing_slicing)]

mod common;

use axum::http::StatusCode;
use common::{harness, harness_with_devices, json_body, send, token};
use vj_control::auth::Scope;

type TestResult = Result<(), Box<dyn std::error::Error>>;

#[tokio::test]
async fn commissioning_registers_a_matter_device_and_power_works() -> TestResult {
    let (h, fake) = harness_with_devices().await?;
    let body = r#"{"id":"projector-1","name":"Proiettore sala","code":"MT:Y.K9042C00KA0648G00"}"#;
    let created = send(
        &h.app,
        "POST",
        "/api/v1/devices/matter/commission",
        Some(&h.admin),
        Some(body),
    )
    .await?;
    assert_eq!(created.status(), StatusCode::CREATED);
    let device = json_body(created).await?;
    assert_eq!(device["config"]["nodeId"], 77);
    assert_eq!(device["config"]["endpointId"], 1);
    let control = token(&h.state, Scope::Control).await?;
    let on = send(
        &h.app,
        "POST",
        "/api/v1/devices/projector-1/power",
        Some(&control),
        Some(r#"{"on":true}"#),
    )
    .await?;
    assert_eq!(on.status(), StatusCode::NO_CONTENT);
    let calls = fake.calls.lock().map_err(|_| "poisoned")?.clone();
    assert_eq!(calls, vec![("projector-1".to_owned(), true)]);
    let unknown = send(
        &h.app,
        "POST",
        "/api/v1/devices/ghost/power",
        Some(&control),
        Some(r#"{"on":true}"#),
    )
    .await?;
    assert_eq!(unknown.status(), StatusCode::NOT_FOUND);
    let listed = json_body(send(&h.app, "GET", "/api/v1/devices", Some(&control), None).await?).await?;
    assert_eq!(listed.as_array().map(Vec::len), Some(1));
    let removed = send(
        &h.app,
        "DELETE",
        "/api/v1/devices/projector-1",
        Some(&h.admin),
        None,
    )
    .await?;
    assert_eq!(removed.status(), StatusCode::NO_CONTENT);
    Ok(())
}

#[tokio::test]
async fn commissioning_needs_admin_and_clean_codes() -> TestResult {
    let (h, _fake) = harness_with_devices().await?;
    let control = token(&h.state, Scope::Control).await?;
    let body = r#"{"id":"p","name":"P","code":"MT:ABC"}"#;
    let denied = send(
        &h.app,
        "POST",
        "/api/v1/devices/matter/commission",
        Some(&control),
        Some(body),
    )
    .await?;
    assert_eq!(denied.status(), StatusCode::FORBIDDEN);
    let hostile = r#"{"id":"p","name":"P","code":"MT:\";rm -rf /"}"#;
    let rejected = send(
        &h.app,
        "POST",
        "/api/v1/devices/matter/commission",
        Some(&h.admin),
        Some(hostile),
    )
    .await?;
    assert_eq!(rejected.status(), StatusCode::BAD_REQUEST);
    Ok(())
}

#[tokio::test]
async fn power_without_a_controller_is_refused_cleanly() -> TestResult {
    let h = harness().await?;
    let body = r#"{"id":"p","kind":"matter","name":"P","config":{"nodeId":1}}"#;
    let saved = send(&h.app, "PUT", "/api/v1/devices/p", Some(&h.admin), Some(body)).await?;
    assert_eq!(saved.status(), StatusCode::NO_CONTENT);
    let response = send(
        &h.app,
        "POST",
        "/api/v1/devices/p/power",
        Some(&h.admin),
        Some(r#"{"on":true}"#),
    )
    .await?;
    assert_eq!(response.status(), StatusCode::BAD_REQUEST);
    Ok(())
}
