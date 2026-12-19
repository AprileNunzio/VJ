use crate::error::{MatterError, MatterResult};
use crate::protocol::{Request, Response};
use futures_util::{SinkExt, StreamExt};
use serde_json::Value;
use std::net::IpAddr;
use std::time::Duration;
use tokio_tungstenite::connect_async;
use tokio_tungstenite::tungstenite::Message;

const TIMEOUT: Duration = Duration::from_secs(20);
const COMMISSION_TIMEOUT: Duration = Duration::from_secs(90);
const MESSAGE_ID: &str = "vj-1";
const MAX_FRAMES_BEFORE_ANSWER: usize = 16;

#[derive(Debug, Clone)]
pub struct MatterClient {
    url: String,
}

fn is_loopback(url: &str) -> bool {
    let Some(rest) = url.strip_prefix("ws://") else {
        return false;
    };
    let authority = rest.split('/').next().unwrap_or_default();
    let host = authority
        .rsplit_once(':')
        .map_or(authority, |(host, _)| host)
        .trim_matches(['[', ']']);
    host == "localhost" || host.parse::<IpAddr>().is_ok_and(|ip| ip.is_loopback())
}

impl MatterClient {
    pub fn new(url: &str) -> MatterResult<Self> {
        is_loopback(url)
            .then(|| Self { url: url.to_owned() })
            .ok_or(MatterError::InvalidEndpoint)
    }

    pub async fn set_power(&self, node_id: u64, endpoint_id: u16, on: bool) -> MatterResult<()> {
        let command = if on { "On" } else { "Off" };
        self.exchange(
            Request::device_command(MESSAGE_ID.to_owned(), node_id, endpoint_id, command),
            TIMEOUT,
        )
        .await
        .map(|_| ())
    }

    pub async fn commission(&self, code: &str) -> MatterResult<u64> {
        let result = self
            .exchange(
                Request::commission(MESSAGE_ID.to_owned(), code),
                COMMISSION_TIMEOUT,
            )
            .await?;
        result
            .get("node_id")
            .and_then(Value::as_u64)
            .ok_or(MatterError::Protocol)
    }

    async fn exchange(&self, request: Request, limit: Duration) -> MatterResult<Value> {
        tokio::time::timeout(limit, self.exchange_inner(request))
            .await
            .map_err(|_| MatterError::Timeout)?
    }

    async fn exchange_inner(&self, request: Request) -> MatterResult<Value> {
        let (mut socket, _) = connect_async(self.url.as_str())
            .await
            .map_err(MatterError::Unreachable)?;
        let payload = serde_json::to_string(&request).map_err(|_| MatterError::Protocol)?;
        socket
            .send(Message::text(payload))
            .await
            .map_err(MatterError::Unreachable)?;
        for _ in 0..MAX_FRAMES_BEFORE_ANSWER {
            let frame = socket
                .next()
                .await
                .ok_or(MatterError::Closed)?
                .map_err(MatterError::Unreachable)?;
            let Message::Text(text) = frame else {
                continue;
            };
            let Ok(response) = serde_json::from_str::<Response>(text.as_str()) else {
                continue;
            };
            if response.message_id.as_deref() != Some(request.message_id.as_str()) {
                continue;
            }
            if let Err(error) = socket.close(None).await {
                tracing::debug!(error = %error, "matter socket close failed");
            }
            return match (response.error_code, response.details) {
                (Some(code), details) => Err(MatterError::Rejected(
                    details.unwrap_or_else(|| format!("error {code}")),
                )),
                (None, _) => Ok(response.result.unwrap_or(Value::Null)),
            };
        }
        Err(MatterError::Protocol)
    }
}
