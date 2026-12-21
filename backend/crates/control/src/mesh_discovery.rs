use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use std::sync::Arc;
use tokio::sync::RwLock;

const MAX_DISCOVERED_PEERS: usize = 64;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum PeerDecision {
    Pending,
    Accepted,
    Rejected,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DiscoveredPeer {
    pub node_id: String,
    pub name: String,
    pub url: String,
    pub fingerprint: String,
    pub last_seen_ms: u64,
    pub status: PeerDecision,
}

#[derive(Debug, Clone, Default)]
pub struct DiscoveryRegistry {
    inner: Arc<RwLock<BTreeMap<String, DiscoveredPeer>>>,
}

impl DiscoveryRegistry {
    #[must_use]
    pub fn new() -> Self {
        Self::default()
    }

    pub async fn upsert_seen(
        &self,
        node_id: String,
        name: String,
        url: String,
        fingerprint: String,
        now_ms: u64,
    ) {
        let mut guard = self.inner.write().await;
        if let Some(existing) = guard.get_mut(&node_id) {
            existing.name = name;
            existing.url = url;
            existing.fingerprint = fingerprint;
            existing.last_seen_ms = now_ms;
            return;
        }
        if guard.len() >= MAX_DISCOVERED_PEERS
            && let Some(oldest_key) = guard
                .iter()
                .filter(|(_, peer)| peer.status == PeerDecision::Pending)
                .min_by_key(|(_, peer)| peer.last_seen_ms)
                .map(|(key, _)| key.clone())
        {
            guard.remove(&oldest_key);
        }
        guard.insert(
            node_id.clone(),
            DiscoveredPeer {
                node_id,
                name,
                url,
                fingerprint,
                last_seen_ms: now_ms,
                status: PeerDecision::Pending,
            },
        );
    }

    pub async fn prune_stale(&self, now_ms: u64, max_age_ms: u64) -> usize {
        let mut guard = self.inner.write().await;
        let before = guard.len();
        guard.retain(|_, peer| {
            peer.status != PeerDecision::Pending || now_ms.saturating_sub(peer.last_seen_ms) <= max_age_ms
        });
        before.saturating_sub(guard.len())
    }

    pub async fn list(&self) -> Vec<DiscoveredPeer> {
        self.inner.read().await.values().cloned().collect()
    }

    pub async fn set_decision(&self, node_id: &str, decision: PeerDecision) -> Option<DiscoveredPeer> {
        let mut guard = self.inner.write().await;
        let peer = guard.get_mut(node_id)?;
        peer.status = decision;
        Some(peer.clone())
    }
}
