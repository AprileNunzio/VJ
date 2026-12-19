use crate::error::{CastError, CastResult};
use crate::proto::{CastMessage, MAX_FRAME};
use crate::tls::config;
use rustls::pki_types::ServerName;
use serde_json::{Value, json};
use std::net::{IpAddr, SocketAddr};
use std::time::Duration;
use tokio::io::{AsyncRead, AsyncReadExt, AsyncWrite, AsyncWriteExt};
use tokio::net::TcpStream;
use tokio::time::timeout;
use tokio_rustls::TlsConnector;

const PORT: u16 = 8009;
const DEFAULT_RECEIVER: &str = "CC1AD845";
const SENDER: &str = "sender-0";
const PLATFORM: &str = "receiver-0";
const NS_CONNECTION: &str = "urn:x-cast:com.google.cast.tp.connection";
const NS_RECEIVER: &str = "urn:x-cast:com.google.cast.receiver";
const NS_MEDIA: &str = "urn:x-cast:com.google.cast.media";
const NS_HEARTBEAT: &str = "urn:x-cast:com.google.cast.tp.heartbeat";
const STEP_TIMEOUT: Duration = Duration::from_secs(15);

pub fn validate_address(address: &str) -> CastResult<IpAddr> {
    let ip: IpAddr = address.parse().map_err(|_| CastError::Invalid("address"))?;
    let local = match ip {
        IpAddr::V4(v4) => v4.is_private() || v4.is_loopback() || v4.is_link_local(),
        IpAddr::V6(v6) => v6.is_loopback() || v6.is_unique_local() || v6.is_unicast_link_local(),
    };
    if local {
        Ok(ip)
    } else {
        Err(CastError::Invalid("address (only local networks are allowed)"))
    }
}

fn validate_stream_url(url: &str) -> CastResult<()> {
    let valid = url.len() <= 512
        && (url.starts_with("http://") || url.starts_with("https://"))
        && url.bytes().all(|byte| byte.is_ascii_graphic());
    if valid {
        Ok(())
    } else {
        Err(CastError::Invalid("stream url"))
    }
}

struct Channel<S> {
    stream: S,
}

impl<S: AsyncRead + AsyncWrite + Unpin> Channel<S> {
    async fn send(&mut self, destination: &str, namespace: &str, payload: &Value) -> CastResult<()> {
        let message = CastMessage {
            source: SENDER.into(),
            destination: destination.into(),
            namespace: namespace.into(),
            payload: payload.to_string(),
        };
        timeout(STEP_TIMEOUT, async {
            self.stream.write_all(&message.encode()).await?;
            self.stream.flush().await
        })
        .await
        .map_err(|_| CastError::Timeout)??;
        Ok(())
    }

    async fn receive(&mut self) -> CastResult<CastMessage> {
        timeout(STEP_TIMEOUT, async {
            let mut header = [0_u8; 4];
            self.stream.read_exact(&mut header).await?;
            let length =
                usize::try_from(u32::from_be_bytes(header)).map_err(|_| CastError::Protocol("length"))?;
            if length > MAX_FRAME {
                return Err(CastError::Protocol("frame too large"));
            }
            let mut body = vec![0_u8; length];
            self.stream.read_exact(&mut body).await?;
            CastMessage::decode(&body)
        })
        .await
        .map_err(|_| CastError::Timeout)?
    }

    async fn expect(&mut self, namespace: &str, kind: &str) -> CastResult<Value> {
        for _ in 0..64 {
            let message = self.receive().await?;
            if message.namespace == NS_HEARTBEAT {
                self.send(&message.source, NS_HEARTBEAT, &json!({"type": "PONG"}))
                    .await?;
                continue;
            }
            if message.namespace != namespace {
                continue;
            }
            let payload: Value =
                serde_json::from_str(&message.payload).map_err(|_| CastError::Protocol("json"))?;
            if payload.get("type").and_then(Value::as_str) == Some(kind) {
                return Ok(payload);
            }
        }
        Err(CastError::Protocol("expected message never arrived"))
    }
}

async fn open(address: IpAddr) -> CastResult<Channel<tokio_rustls::client::TlsStream<TcpStream>>> {
    let tls = config().map_err(|error| CastError::Tls(error.to_string()))?;
    let tcp = timeout(STEP_TIMEOUT, TcpStream::connect(SocketAddr::new(address, PORT)))
        .await
        .map_err(|_| CastError::Timeout)??;
    let stream = timeout(
        STEP_TIMEOUT,
        TlsConnector::from(tls).connect(ServerName::IpAddress(address.into()), tcp),
    )
    .await
    .map_err(|_| CastError::Timeout)??;
    let mut channel = Channel { stream };
    channel
        .send(PLATFORM, NS_CONNECTION, &json!({"type": "CONNECT"}))
        .await?;
    Ok(channel)
}

fn running_application(status: &Value) -> Option<(String, String)> {
    let application = status.get("status")?.get("applications")?.as_array()?.first()?;
    let transport = application.get("transportId")?.as_str()?.to_owned();
    let session = application.get("sessionId")?.as_str()?.to_owned();
    Some((transport, session))
}

pub async fn play(address: &str, stream_url: &str) -> CastResult<()> {
    let ip = validate_address(address)?;
    validate_stream_url(stream_url)?;
    let mut channel = open(ip).await?;
    channel
        .send(
            PLATFORM,
            NS_RECEIVER,
            &json!({"type": "LAUNCH", "appId": DEFAULT_RECEIVER, "requestId": 1}),
        )
        .await?;
    let (transport, _) = loop {
        let status = channel.expect(NS_RECEIVER, "RECEIVER_STATUS").await?;
        if let Some(found) = running_application(&status) {
            break found;
        }
    };
    channel
        .send(&transport, NS_CONNECTION, &json!({"type": "CONNECT"}))
        .await?;
    channel
        .send(
            &transport,
            NS_MEDIA,
            &json!({
                "type": "LOAD",
                "requestId": 2,
                "autoplay": true,
                "media": {
                    "contentId": stream_url,
                    "contentType": "application/x-mpegURL",
                    "streamType": "LIVE"
                }
            }),
        )
        .await?;
    channel.expect(NS_MEDIA, "MEDIA_STATUS").await?;
    Ok(())
}

pub async fn stop(address: &str) -> CastResult<()> {
    let ip = validate_address(address)?;
    let mut channel = open(ip).await?;
    channel
        .send(
            PLATFORM,
            NS_RECEIVER,
            &json!({"type": "GET_STATUS", "requestId": 3}),
        )
        .await?;
    let status = channel.expect(NS_RECEIVER, "RECEIVER_STATUS").await?;
    let Some((_, session)) = running_application(&status) else {
        return Ok(());
    };
    channel
        .send(
            PLATFORM,
            NS_RECEIVER,
            &json!({"type": "STOP", "sessionId": session, "requestId": 4}),
        )
        .await
}
