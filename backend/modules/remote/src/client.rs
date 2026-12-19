use crate::error::{RemoteError, RemoteResult};
use crate::fingerprint::Fingerprint;
use crate::http::{MAX_RESPONSE, parse_response};
use crate::tls::{capture_config, pinned_config};
use crate::url::{Endpoint, parse_endpoint, validate_path};
use rustls::pki_types::ServerName;
use std::fmt::Write as _;
use std::time::Duration;
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::TcpStream;
use tokio::time::timeout;
use tokio_rustls::TlsConnector;
use zeroize::Zeroizing;

const IO_TIMEOUT: Duration = Duration::from_secs(10);
const METHODS: [&str; 5] = ["GET", "POST", "PUT", "DELETE", "PATCH"];
const MAX_REQUEST_BODY: usize = 256 * 1024;

#[derive(Debug)]
pub struct RemoteResponse {
    pub status: u16,
    pub body: Vec<u8>,
}

#[derive(Debug)]
pub struct RemoteNode {
    endpoint: Endpoint,
    fingerprint: Fingerprint,
    token: Zeroizing<String>,
}

async fn within<T>(future: impl Future<Output = std::io::Result<T>>) -> RemoteResult<T> {
    timeout(IO_TIMEOUT, future)
        .await
        .map_err(|_| RemoteError::Timeout)?
        .map_err(RemoteError::from)
}

fn server_name(host: &str) -> RemoteResult<ServerName<'static>> {
    ServerName::try_from(host.to_owned()).map_err(|_| RemoteError::Invalid("host"))
}

impl RemoteNode {
    pub fn new(url: &str, fingerprint: Fingerprint, token: &str) -> RemoteResult<Self> {
        let valid =
            !token.is_empty() && token.len() <= 128 && token.bytes().all(|byte| byte.is_ascii_graphic());
        if !valid {
            return Err(RemoteError::Invalid("token"));
        }
        Ok(Self {
            endpoint: parse_endpoint(url)?,
            fingerprint,
            token: Zeroizing::new(token.to_owned()),
        })
    }

    pub async fn request(
        &self,
        method: &str,
        path: &str,
        body: Option<&[u8]>,
    ) -> RemoteResult<RemoteResponse> {
        if !METHODS.contains(&method) {
            return Err(RemoteError::Invalid("method"));
        }
        validate_path(path)?;
        let payload = body.unwrap_or_default();
        if payload.len() > MAX_REQUEST_BODY {
            return Err(RemoteError::Invalid("request body"));
        }
        let config = pinned_config(self.fingerprint).map_err(|e| RemoteError::Tls(e.to_string()))?;
        let tcp = within(TcpStream::connect((
            self.endpoint.host.as_str(),
            self.endpoint.port,
        )))
        .await?;
        let mut tls =
            within(TlsConnector::from(config).connect(server_name(&self.endpoint.host)?, tcp)).await?;
        let mut head = format!(
            "{method} {path} HTTP/1.1\r\nHost: {host}\r\nAuthorization: Bearer {token}\r\nAccept: application/json\r\nConnection: close\r\n",
            host = self.endpoint.host,
            token = self.token.as_str(),
        );
        if body.is_some() {
            let _ = write!(
                head,
                "Content-Type: application/json\r\nContent-Length: {}\r\n",
                payload.len()
            );
        }
        head.push_str("\r\n");
        within(tls.write_all(head.as_bytes())).await?;
        within(tls.write_all(payload)).await?;
        within(tls.flush()).await?;
        let mut raw = Vec::new();
        let limit = u64::try_from(MAX_RESPONSE).unwrap_or(u64::MAX);
        let mut reader = (&mut tls).take(limit);
        let read = within(reader.read_to_end(&mut raw)).await;
        if raw.is_empty() {
            read?;
        }
        let parsed = parse_response(&raw)?;
        Ok(RemoteResponse {
            status: parsed.status,
            body: parsed.body,
        })
    }
}

pub async fn probe(url: &str) -> RemoteResult<Fingerprint> {
    let endpoint = parse_endpoint(url)?;
    let (config, captured) = capture_config().map_err(|e| RemoteError::Tls(e.to_string()))?;
    let tcp = within(TcpStream::connect((endpoint.host.as_str(), endpoint.port))).await?;
    let mut tls = within(TlsConnector::from(config).connect(server_name(&endpoint.host)?, tcp)).await?;
    let _ = tls.shutdown().await;
    captured
        .take()
        .ok_or(RemoteError::Tls("no certificate presented".into()))
}
