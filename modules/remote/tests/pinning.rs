#![allow(clippy::expect_used, clippy::indexing_slicing, deprecated)]

use std::sync::Arc;
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::TcpListener;
use tokio_rustls::TlsAcceptor;
use tokio_rustls::rustls::ServerConfig;
use tokio_rustls::rustls::pki_types::{CertificateDer, PrivateKeyDer, PrivatePkcs8KeyDer};
use vj_remote::{Fingerprint, RemoteError, RemoteNode, probe};

async fn serve() -> (u16, Fingerprint) {
    let certified = rcgen::generate_simple_self_signed(vec!["127.0.0.1".to_owned()]).expect("cert");
    let der = certified.cert.der().to_vec();
    let fingerprint = Fingerprint::of_certificate(&der);
    let key = PrivateKeyDer::Pkcs8(PrivatePkcs8KeyDer::from(certified.signing_key.serialize_der()));
    let config =
        ServerConfig::builder_with_provider(Arc::new(tokio_rustls::rustls::crypto::ring::default_provider()))
            .with_safe_default_protocol_versions()
            .expect("versions")
            .with_no_client_auth()
            .with_single_cert(vec![CertificateDer::from(der)], key)
            .expect("config");
    let acceptor = TlsAcceptor::from(Arc::new(config));
    let listener = TcpListener::bind("127.0.0.1:0").await.expect("bind");
    let port = listener.local_addr().expect("addr").port();
    tokio::spawn(async move {
        loop {
            let Ok((stream, _)) = listener.accept().await else {
                return;
            };
            let acceptor = acceptor.clone();
            tokio::spawn(async move {
                let Ok(mut tls) = acceptor.accept(stream).await else {
                    return;
                };
                let mut buffer = [0_u8; 2048];
                let _ = tls.read(&mut buffer).await;
                let body = br#"{"status":"ok"}"#;
                let head = format!(
                    "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nTransfer-Encoding: chunked\r\n\r\n{:x}\r\n",
                    body.len()
                );
                let _ = tls.write_all(head.as_bytes()).await;
                let _ = tls.write_all(body).await;
                let _ = tls.write_all(b"\r\n0\r\n\r\n").await;
                let _ = tls.shutdown().await;
            });
        }
    });
    (port, fingerprint)
}

#[tokio::test]
async fn probe_returns_the_certificate_fingerprint() {
    let (port, fingerprint) = serve().await;
    let seen = probe(&format!("https://127.0.0.1:{port}")).await.expect("probe");
    assert_eq!(seen, fingerprint);
    assert_eq!(Fingerprint::parse(&seen.to_hex()).expect("parse"), seen);
}

#[tokio::test]
async fn pinned_request_succeeds_and_decodes_chunked_body() {
    let (port, fingerprint) = serve().await;
    let node = RemoteNode::new(&format!("https://127.0.0.1:{port}"), fingerprint, "vj_token").expect("node");
    let response = node
        .request("GET", "/api/v1/health", None)
        .await
        .expect("request");
    assert_eq!(response.status, 200);
    assert_eq!(response.body, br#"{"status":"ok"}"#);
}

#[tokio::test]
async fn wrong_fingerprint_is_rejected() {
    let (port, _) = serve().await;
    let wrong = Fingerprint::parse(&"ab".repeat(32)).expect("fingerprint");
    let node = RemoteNode::new(&format!("https://127.0.0.1:{port}"), wrong, "vj_token").expect("node");
    let outcome = node.request("GET", "/api/v1/health", None).await;
    assert!(matches!(
        outcome,
        Err(RemoteError::Connect(_) | RemoteError::Tls(_))
    ));
}

#[test]
fn rejects_unsafe_input() {
    let fingerprint = Fingerprint::parse(&"00".repeat(32)).expect("fingerprint");
    assert!(RemoteNode::new("http://127.0.0.1", fingerprint, "t").is_err());
    assert!(RemoteNode::new("https://bad host", fingerprint, "t").is_err());
    assert!(RemoteNode::new("https://127.0.0.1", fingerprint, "").is_err());
    assert!(Fingerprint::parse("zz").is_err());
}

#[tokio::test]
async fn rejects_traversal_and_bad_methods() {
    let fingerprint = Fingerprint::parse(&"00".repeat(32)).expect("fingerprint");
    let node = RemoteNode::new("https://127.0.0.1:1", fingerprint, "t").expect("node");
    assert!(matches!(
        node.request("GET", "/api/v1/../x", None).await,
        Err(RemoteError::Invalid(_))
    ));
    assert!(matches!(
        node.request("GET", "/other", None).await,
        Err(RemoteError::Invalid(_))
    ));
    assert!(matches!(
        node.request("TRACE", "/api/v1/x", None).await,
        Err(RemoteError::Invalid(_))
    ));
}
