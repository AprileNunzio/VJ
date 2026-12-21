use crate::clock::Hlc;
use crate::error::{MeshError, MeshResult};
use crate::model::{LightPatch, MappingProfile, Scene, WifiConfig};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::collections::BTreeMap;

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(tag = "op", content = "payload", rename_all = "snake_case")]
pub enum MeshOp {
    UpsertScene(Box<Scene>),
    DeleteScene { scene_id: String },
    UpsertMapping(Box<MappingProfile>),
    UpsertLightPatch(Box<LightPatch>),
    EmergencyBlackout { active: bool },
    UpsertWifiConfig(Box<WifiConfig>),
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct LedgerEntry {
    pub id: String,
    pub prev_hash: String,
    pub hash: String,
    pub hlc: Hlc,
    pub author_node: String,
    pub op: MeshOp,
}

impl LedgerEntry {
    pub fn compute_hash(
        id: &str,
        prev_hash: &str,
        hlc: &Hlc,
        author_node: &str,
        op: &MeshOp,
    ) -> MeshResult<String> {
        let encoded = serde_json::to_vec(&(id, prev_hash, hlc, author_node, op))
            .map_err(|err| MeshError::Serialization(err.to_string()))?;
        let mut hasher = Sha256::new();
        hasher.update(encoded);
        Ok(hex_encode(&hasher.finalize()))
    }

    pub fn verify_hash(&self) -> MeshResult<()> {
        let expected = Self::compute_hash(&self.id, &self.prev_hash, &self.hlc, &self.author_node, &self.op)?;
        if self.hash != expected {
            return Err(MeshError::HashMismatch(self.id.clone()));
        }
        Ok(())
    }
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct MeshState {
    pub scenes: BTreeMap<String, (Hlc, Scene)>,
    pub mappings: BTreeMap<String, (Hlc, MappingProfile)>,
    pub light_patch: Option<(Hlc, LightPatch)>,
    pub blackout: Option<(Hlc, bool)>,
    #[serde(default)]
    pub wifi: Option<(Hlc, WifiConfig)>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LedgerSnapshot {
    pub head_hash: String,
    pub state: MeshState,
}

impl MeshState {
    pub fn apply(&mut self, entry: &LedgerEntry) {
        match &entry.op {
            MeshOp::UpsertScene(scene) => {
                let replace = self.scenes.get(&scene.id).is_none_or(|(hlc, _)| entry.hlc > *hlc);
                if replace {
                    self.scenes
                        .insert(scene.id.clone(), (entry.hlc.clone(), (**scene).clone()));
                }
            }
            MeshOp::DeleteScene { scene_id } => {
                let remove = self.scenes.get(scene_id).is_none_or(|(hlc, _)| entry.hlc > *hlc);
                if remove {
                    self.scenes.remove(scene_id);
                }
            }
            MeshOp::UpsertMapping(mapping) => {
                let replace = self
                    .mappings
                    .get(&mapping.id)
                    .is_none_or(|(hlc, _)| entry.hlc > *hlc);
                if replace {
                    self.mappings
                        .insert(mapping.id.clone(), (entry.hlc.clone(), (**mapping).clone()));
                }
            }
            MeshOp::UpsertLightPatch(patch) => {
                let replace = self.light_patch.as_ref().is_none_or(|(hlc, _)| entry.hlc > *hlc);
                if replace {
                    self.light_patch = Some((entry.hlc.clone(), (**patch).clone()));
                }
            }
            MeshOp::EmergencyBlackout { active } => {
                let replace = self.blackout.as_ref().is_none_or(|(hlc, _)| entry.hlc > *hlc);
                if replace {
                    self.blackout = Some((entry.hlc.clone(), *active));
                }
            }
            MeshOp::UpsertWifiConfig(config) => {
                let replace = self.wifi.as_ref().is_none_or(|(hlc, _)| entry.hlc > *hlc);
                if replace {
                    self.wifi = Some((entry.hlc.clone(), (**config).clone()));
                }
            }
        }
    }
}

#[derive(Debug, Clone)]
pub struct Ledger {
    node_id: String,
    clock: Hlc,
    entries: Vec<LedgerEntry>,
    state: MeshState,
}

impl Ledger {
    #[must_use]
    pub fn new(node_id: String) -> Self {
        let clock = Hlc::new(0, 0, node_id.clone());
        Self {
            node_id,
            clock,
            entries: Vec::new(),
            state: MeshState::default(),
        }
    }

    #[must_use]
    pub fn head_hash(&self) -> &str {
        self.entries.last().map_or("genesis", |entry| entry.hash.as_str())
    }

    #[must_use]
    pub fn entries(&self) -> &[LedgerEntry] {
        &self.entries
    }

    #[must_use]
    pub fn state(&self) -> &MeshState {
        &self.state
    }

    pub fn append(&mut self, id: String, now_ms: u64, op: MeshOp) -> MeshResult<LedgerEntry> {
        if id.trim().is_empty() {
            return Err(MeshError::InvalidId(id));
        }
        let hlc = self.clock.tick(now_ms, &self.node_id);
        let prev_hash = self.head_hash().to_owned();
        let hash = LedgerEntry::compute_hash(&id, &prev_hash, &hlc, &self.node_id, &op)?;
        let entry = LedgerEntry {
            id,
            prev_hash,
            hash,
            hlc: hlc.clone(),
            author_node: self.node_id.clone(),
            op,
        };
        self.clock = hlc;
        self.state.apply(&entry);
        self.entries.push(entry.clone());
        Ok(entry)
    }

    pub fn verify_chain(&self) -> MeshResult<()> {
        let mut expected_prev = "genesis";
        for entry in &self.entries {
            if entry.prev_hash != expected_prev {
                return Err(MeshError::BrokenChain(entry.id.clone()));
            }
            entry.verify_hash()?;
            expected_prev = &entry.hash;
        }
        Ok(())
    }

    pub fn merge_remote(&mut self, remote_entries: &[LedgerEntry], now_ms: u64) -> MeshResult<usize> {
        let mut applied = 0usize;
        for entry in remote_entries {
            entry.verify_hash()?;
            if self.entries.iter().any(|existing| existing.id == entry.id) {
                continue;
            }
            self.clock = self.clock.observe(&entry.hlc, now_ms, &self.node_id);
            self.state.apply(entry);
            self.entries.push(entry.clone());
            applied = applied.saturating_add(1);
        }
        Ok(applied)
    }

    pub fn compact(&mut self, keep_last: usize) -> usize {
        if self.entries.len() <= keep_last {
            return 0;
        }
        let drop_count = self.entries.len().saturating_sub(keep_last);
        self.entries.drain(0..drop_count);
        drop_count
    }

    #[must_use]
    pub fn snapshot(&self) -> LedgerSnapshot {
        LedgerSnapshot {
            head_hash: self.head_hash().to_owned(),
            state: self.state.clone(),
        }
    }

    pub fn restore_snapshot(&mut self, snapshot: LedgerSnapshot) {
        self.state = snapshot.state;
    }
}

fn hex_encode(bytes: &[u8]) -> String {
    const HEX: &[u8; 16] = b"0123456789abcdef";
    let mut out = String::with_capacity(bytes.len().saturating_mul(2));
    for byte in bytes {
        let hi = usize::from(byte >> 4);
        let lo = usize::from(byte & 0x0f);
        if let (Some(h), Some(l)) = (HEX.get(hi), HEX.get(lo)) {
            out.push(char::from(*h));
            out.push(char::from(*l));
        }
    }
    out
}
