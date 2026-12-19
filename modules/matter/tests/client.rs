#![allow(clippy::expect_used)]
#![allow(clippy::indexing_slicing)]

use futures_util::{SinkExt, StreamExt};
use serde_json::{Value, json};
use tokio::net::TcpListener;
use tokio_tungstenite::accept_async;
use tokio_tungstenite::tungstenite::Message;
use vj_matter::{MatterClient, MatterError};

type TestResult = Result<(), Box<dyn std::error::Error>>;

async fn mock_server(
    reply: impl FnOnce(&Value) -> Value + Send + 'static,
) -> Result<(String, tokio::task::JoinHandle<Value>), Box<dyn std::error::Error>> {
    let listener = TcpListener::bind("127.0.0.1:0").await?;
    let url = format!("ws://{}/ws", listener.local_addr()?);
    let handle = tokio::spawn(async move {
        let (stream, _) = listener.accept().await.expect("accept");
        let mut socket = accept_async(stream).await.expect("handshake");
        socket
            .send(Message::text(
                json!({"fabric_id": 1, "schema_version": 11}).to_string(),
            ))
            .await
            .expect("hello");
        let frame = socket.next().await.expect("frame").expect("message");
        let request: Value = serde_json::from_str(frame.to_text().expect("text")).expect("json");
        let mut answer = reply(&request);
        answer["message_id"] = request["message_id"].clone();
        socket
            .send(Message::text(answer.to_string()))
            .await
            .expect("answer");
        request
    });
    Ok((url, handle))
}

#[tokio::test]
async fn power_on_sends_on_off_cluster_command() -> TestResult {
    let (url, server) = mock_server(|_| json!({"result": null})).await?;
    MatterClient::new(&url)?.set_power(7, 1, true).await?;
    let request = server.await?;
    assert_eq!(request["command"], "device_command");
    assert_eq!(request["args"]["node_id"], 7);
    assert_eq!(request["args"]["cluster_id"], 6);
    assert_eq!(request["args"]["command_name"], "On");
    Ok(())
}

#[tokio::test]
async fn power_off_uses_the_off_command() -> TestResult {
    let (url, server) = mock_server(|_| json!({"result": null})).await?;
    MatterClient::new(&url)?.set_power(7, 1, false).await?;
    assert_eq!(server.await?["args"]["command_name"], "Off");
    Ok(())
}

#[tokio::test]
async fn rejected_commands_surface_the_reason() -> TestResult {
    let (url, _server) =
        mock_server(|_| json!({"error_code": 5, "details": "Node 7 is not available"})).await?;
    let outcome = MatterClient::new(&url)?.set_power(7, 1, true).await;
    assert!(matches!(outcome, Err(MatterError::Rejected(reason)) if reason.contains("not available")));
    Ok(())
}

#[tokio::test]
async fn commissioning_returns_the_node_id() -> TestResult {
    let (url, server) = mock_server(|_| json!({"result": {"node_id": 42}})).await?;
    assert_eq!(
        MatterClient::new(&url)?
            .commission("MT:Y.K9042C00KA0648G00")
            .await?,
        42
    );
    let request = server.await?;
    assert_eq!(request["command"], "commission_with_code");
    assert_eq!(request["args"]["network_only"], true);
    Ok(())
}

#[test]
fn only_loopback_websocket_addresses_are_accepted() {
    for ok in [
        "ws://127.0.0.1:5580/ws",
        "ws://localhost:5580/ws",
        "ws://[::1]:5580/ws",
    ] {
        assert!(MatterClient::new(ok).is_ok(), "{ok}");
    }
    for bad in [
        "ws://192.168.1.10:5580/ws",
        "wss://127.0.0.1/ws",
        "http://127.0.0.1",
        "ws://evil.example/ws",
        "ws://127.0.0.1.evil.example/ws",
    ] {
        assert!(MatterClient::new(bad).is_err(), "{bad}");
    }
}

#[tokio::test]
async fn unreachable_server_is_reported() -> TestResult {
    let listener = TcpListener::bind("127.0.0.1:0").await?;
    let url = format!("ws://{}/ws", listener.local_addr()?);
    drop(listener);
    let outcome = MatterClient::new(&url)?.set_power(1, 1, true).await;
    assert!(matches!(outcome, Err(MatterError::Unreachable(_))));
    Ok(())
}
