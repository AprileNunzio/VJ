use serde::{Deserialize, Serialize};
use std::cmp::Ordering;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Hlc {
    pub wall_ms: u64,
    pub logical: u32,
    pub node_id: String,
}

impl Hlc {
    #[must_use]
    pub fn new(wall_ms: u64, logical: u32, node_id: String) -> Self {
        Self {
            wall_ms,
            logical,
            node_id,
        }
    }

    #[must_use]
    pub fn tick(&self, now_ms: u64, node_id: &str) -> Self {
        if now_ms > self.wall_ms {
            Self {
                wall_ms: now_ms,
                logical: 0,
                node_id: node_id.to_owned(),
            }
        } else {
            Self {
                wall_ms: self.wall_ms,
                logical: self.logical.saturating_add(1),
                node_id: node_id.to_owned(),
            }
        }
    }

    #[must_use]
    pub fn observe(&self, remote: &Self, now_ms: u64, node_id: &str) -> Self {
        let max_wall = now_ms.max(self.wall_ms).max(remote.wall_ms);
        let logical = if max_wall == self.wall_ms && max_wall == remote.wall_ms {
            self.logical.max(remote.logical).saturating_add(1)
        } else if max_wall == self.wall_ms {
            self.logical.saturating_add(1)
        } else if max_wall == remote.wall_ms {
            remote.logical.saturating_add(1)
        } else {
            0
        };
        Self {
            wall_ms: max_wall,
            logical,
            node_id: node_id.to_owned(),
        }
    }
}

impl PartialOrd for Hlc {
    fn partial_cmp(&self, other: &Self) -> Option<Ordering> {
        Some(self.cmp(other))
    }
}

impl Ord for Hlc {
    fn cmp(&self, other: &Self) -> Ordering {
        self.wall_ms
            .cmp(&other.wall_ms)
            .then_with(|| self.logical.cmp(&other.logical))
            .then_with(|| self.node_id.cmp(&other.node_id))
    }
}
