use super::scope::Scope;
use super::token::{self, Digest32};
use crate::error::{ControlError, ControlResult};
use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use std::sync::Arc;
use std::time::{SystemTime, UNIX_EPOCH};
use tokio::sync::RwLock;
use vj_kernel::{Identifier, Label};
use vj_vault::{MasterKey, random_array, read_sealed, write_sealed};

const SEAL_CONTEXT: &[u8] = b"vj.control.tokens.v1";
const MAX_TOKENS: usize = 64;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TokenRecord {
    pub id: Identifier,
    pub label: Label,
    pub scope: Scope,
    pub created_at: u64,
    digest: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TokenView {
    pub id: Identifier,
    pub label: Label,
    pub scope: Scope,
    pub created_at: u64,
}

impl From<&TokenRecord> for TokenView {
    fn from(record: &TokenRecord) -> Self {
        Self {
            id: record.id.clone(),
            label: record.label.clone(),
            scope: record.scope,
            created_at: record.created_at,
        }
    }
}

#[derive(Debug)]
pub struct IssuedToken {
    pub view: TokenView,
    pub token: String,
}

#[derive(Debug)]
pub struct TokenStore {
    path: PathBuf,
    key: Arc<MasterKey>,
    records: RwLock<Vec<TokenRecord>>,
}

impl TokenStore {
    pub fn open(path: PathBuf, key: Arc<MasterKey>) -> ControlResult<Self> {
        let records = if path.exists() {
            let plain = read_sealed(&path, &key, SEAL_CONTEXT)?;
            serde_json::from_slice(&plain)
                .map_err(|_| ControlError::BadRequest("token database is corrupt"))?
        } else {
            Vec::new()
        };
        Ok(Self {
            path,
            key,
            records: RwLock::new(records),
        })
    }

    pub async fn is_empty(&self) -> bool {
        self.records.read().await.is_empty()
    }

    pub async fn issue(&self, label: Label, scope: Scope) -> ControlResult<IssuedToken> {
        let plaintext = token::generate()?;
        let id = Identifier::parse(&format!("tk-{}", token::encode_hex(&random_array::<4>()?)))?;
        let record = TokenRecord {
            id,
            label,
            scope,
            created_at: now_unix(),
            digest: token::encode_hex(&token::digest(&plaintext)),
        };
        let mut records = self.records.write().await;
        if records.len() >= MAX_TOKENS {
            return Err(ControlError::BadRequest("token limit reached"));
        }
        let view = TokenView::from(&record);
        records.push(record);
        self.persist(&records).await?;
        Ok(IssuedToken {
            view,
            token: plaintext,
        })
    }

    pub async fn issue_session(&self, label: Label, scope: Scope, keep: usize) -> ControlResult<IssuedToken> {
        {
            let mut records = self.records.write().await;
            let mut surplus = records
                .iter()
                .filter(|record| record.label == label)
                .count()
                .saturating_sub(keep.saturating_sub(1));
            if surplus > 0 {
                records.retain(|record| {
                    if surplus > 0 && record.label == label {
                        surplus -= 1;
                        return false;
                    }
                    true
                });
                self.persist(&records).await?;
            }
        }
        self.issue(label, scope).await
    }

    pub async fn verify(&self, presented: &str) -> Option<(Identifier, Scope)> {
        if !token::is_well_formed(presented) {
            return None;
        }
        let candidate = token::digest(presented);
        let records = self.records.read().await;
        let mut found = None;
        for record in records.iter() {
            let stored: Option<Digest32> = token::decode_hex_digest(&record.digest);
            let equal = stored.is_some_and(|stored| token::matches(&candidate, &stored));
            if equal {
                found = Some((record.id.clone(), record.scope));
            }
        }
        found
    }

    pub async fn revoke(&self, id: &Identifier) -> ControlResult<bool> {
        let mut records = self.records.write().await;
        let before = records.len();
        records.retain(|record| &record.id != id);
        let removed = records.len() != before;
        if removed {
            self.persist(&records).await?;
        }
        Ok(removed)
    }

    pub async fn list(&self) -> Vec<TokenView> {
        self.records.read().await.iter().map(TokenView::from).collect()
    }

    async fn persist(&self, records: &[TokenRecord]) -> ControlResult<()> {
        let payload =
            serde_json::to_vec(records).map_err(|error| ControlError::Transport(error.to_string()))?;
        let path = self.path.clone();
        let key = Arc::clone(&self.key);
        tokio::task::spawn_blocking(move || write_sealed(&path, &key, &payload, SEAL_CONTEXT))
            .await
            .map_err(|error| ControlError::Transport(error.to_string()))??;
        Ok(())
    }
}

fn now_unix() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |elapsed| elapsed.as_secs())
}
