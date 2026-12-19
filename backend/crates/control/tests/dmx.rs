#![allow(clippy::indexing_slicing)]

mod common;

use axum::http::StatusCode;
use common::{harness, send, token};
use vj_control::auth::Scope;

type TestResult = Result<(), Box<dyn std::error::Error>>;

const DEVICE: &str = r#"{"id":"luci","kind":"dmx","name":"Luci","config":{"protocol":"artnet","target":"127.0.0.1","universe":0}}"#;
const PUBLIC: &str = r#"{"id":"esterno","kind":"dmx","name":"Esterno","config":{"protocol":"artnet","target":"8.8.8.8","universe":0}}"#;

#[tokio::test]
async fn dmx_frames_reach_the_artnet_target_and_reject_public_targets() -> TestResult {
    let h = harness().await?;
    let admin = token(&h.state, Scope::Admin).await?;
    let control = token(&h.state, Scope::Control).await?;
    for body in [DEVICE, PUBLIC] {
        let id = if body == DEVICE { "luci" } else { "esterno" };
        let saved = send(
            &h.app,
            "PUT",
            &format!("/api/v1/devices/{id}"),
            Some(&admin),
            Some(body),
        )
        .await?;
        assert_eq!(saved.status(), StatusCode::NO_CONTENT);
    }
    let blocked = send(
        &h.app,
        "POST",
        "/api/v1/dmx/esterno/frame",
        Some(&control),
        Some(r#"{"slots":[1,2]}"#),
    )
    .await?;
    assert_eq!(blocked.status(), StatusCode::BAD_REQUEST);
    let empty = send(
        &h.app,
        "POST",
        "/api/v1/dmx/luci/frame",
        Some(&control),
        Some(r#"{"slots":[]}"#),
    )
    .await?;
    assert_eq!(empty.status(), StatusCode::BAD_REQUEST);
    let enttec =
        r#"{"id":"usb","kind":"dmx","name":"USB","config":{"protocol":"enttec","port":"/etc/passwd"}}"#;
    let saved = send(&h.app, "PUT", "/api/v1/devices/usb", Some(&admin), Some(enttec)).await?;
    assert_eq!(saved.status(), StatusCode::NO_CONTENT);
    let bad_port = send(
        &h.app,
        "POST",
        "/api/v1/dmx/usb/frame",
        Some(&control),
        Some(r#"{"slots":[1]}"#),
    )
    .await?;
    assert_eq!(bad_port.status(), StatusCode::BAD_REQUEST);
    let Ok(receiver) = tokio::net::UdpSocket::bind("127.0.0.1:6454").await else {
        return Ok(());
    };
    let sent = send(
        &h.app,
        "POST",
        "/api/v1/dmx/luci/frame",
        Some(&control),
        Some(r#"{"slots":[9,8,7,6]}"#),
    )
    .await?;
    assert_eq!(sent.status(), StatusCode::ACCEPTED);
    let mut buffer = [0_u8; 600];
    let (size, _) = receiver.recv_from(&mut buffer).await?;
    assert_eq!(&buffer[18..size], &[9, 8, 7, 6]);
    Ok(())
}
