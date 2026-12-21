use serde::{Deserialize, Serialize};
use std::future::Future;
use std::net::SocketAddr;
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use tokio::net::UdpSocket;
use vj_control::ControlState;

const DISCOVERY_PORT: u16 = 48443;
const BEACON_INTERVAL: Duration = Duration::from_secs(5);
const MAX_PACKET_BYTES: usize = 2048;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Beacon {
    node_id: String,
    name: String,
    port: u16,
    fingerprint: String,
}

fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |duration| {
            u64::try_from(duration.as_millis()).unwrap_or(u64::MAX)
        })
}

async fn bind_socket() -> Option<UdpSocket> {
    let addr = SocketAddr::from(([0, 0, 0, 0], DISCOVERY_PORT));
    let socket = UdpSocket::bind(addr).await.ok()?;
    let _ = socket.set_broadcast(true);
    Some(socket)
}

pub async fn run(state: ControlState, control_port: u16, shutdown: impl Future<Output = ()>) {
    tokio::pin!(shutdown);
    let Some(socket) = bind_socket().await else {
        tracing::warn!(port = DISCOVERY_PORT, "mesh UDP discovery socket unavailable");
        shutdown.await;
        return;
    };
    let broadcast_target = SocketAddr::from(([255, 255, 255, 255], DISCOVERY_PORT));
    let mut ticker = tokio::time::interval(BEACON_INTERVAL);
    ticker.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Delay);
    let mut buffer = [0u8; MAX_PACKET_BYTES];
    loop {
        tokio::select! {
            () = &mut shutdown => break,
            _ = ticker.tick() => {
                let fingerprint = state.tls_fingerprint.read().await.clone();
                let beacon = Beacon {
                    node_id: state.node_id.clone(),
                    name: state.node_id.clone(),
                    port: control_port,
                    fingerprint,
                };
                if let Ok(bytes) = serde_json::to_vec(&beacon) {
                    let _ = socket.send_to(&bytes, broadcast_target).await;
                }
            }
            received = socket.recv_from(&mut buffer) => {
                if let Ok((len, peer_addr)) = received
                    && let Some(slice) = buffer.get(..len)
                    && let Ok(beacon) = serde_json::from_slice::<Beacon>(slice)
                    && beacon.node_id != state.node_id
                    && !beacon.node_id.trim().is_empty()
                {
                    let url = format!("https://{}:{}", peer_addr.ip(), beacon.port);
                    state
                        .discovery
                        .upsert_seen(beacon.node_id, beacon.name, url, beacon.fingerprint, now_ms())
                        .await;
                }
            }
        }
    }
}
