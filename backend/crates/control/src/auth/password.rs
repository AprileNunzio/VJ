use super::token::{decode_hex_digest, encode_hex, matches};
use crate::error::{ControlError, ControlResult};
use argon2::{Algorithm, Argon2, Params, Version};
use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use std::sync::Arc;
use subtle::ConstantTimeEq;
use tokio::sync::RwLock;
use vj_vault::{MasterKey, random_array, read_sealed, write_sealed};
use zeroize::Zeroizing;

const SEAL_CONTEXT: &[u8] = b"vj.control.password.v1";
const DEFAULT_PASSWORD: &str = "nunziotech";
const MIN_LEN: usize = 8;
const MAX_LEN: usize = 128;
const MEMORY_KIB: u32 = 19 * 1024;
const ITERATIONS: u32 = 2;
const LANES: u32 = 1;

#[derive(Debug, Clone, Serialize, Deserialize)]
struct Record {
    salt: String,
    hash: String,
    default: bool,
}

#[derive(Debug)]
pub struct PasswordStore {
    location: Option<(PathBuf, Arc<MasterKey>)>,
    record: RwLock<Option<Record>>,
}

fn derive(password: &str, salt: &[u8; 16]) -> ControlResult<[u8; 32]> {
    let params = Params::new(MEMORY_KIB, ITERATIONS, LANES, Some(32))
        .map_err(|error| ControlError::Transport(error.to_string()))?;
    let mut out = Zeroizing::new([0_u8; 32]);
    Argon2::new(Algorithm::Argon2id, Version::V0x13, params)
        .hash_password_into(password.as_bytes(), salt, out.as_mut())
        .map_err(|error| ControlError::Transport(error.to_string()))?;
    Ok(*out)
}

fn seal_record(password: &str, default: bool) -> ControlResult<Record> {
    let salt = random_array::<16>()?;
    let hash = derive(password, &salt)?;
    Ok(Record {
        salt: encode_hex(&salt),
        hash: encode_hex(&hash),
        default,
    })
}

fn decode_salt(hex: &str) -> Option<[u8; 16]> {
    if hex.len() != 32 {
        return None;
    }
    let mut out = [0_u8; 16];
    for (slot, pair) in out.iter_mut().zip(hex.as_bytes().chunks(2)) {
        *slot = u8::from_str_radix(std::str::from_utf8(pair).ok()?, 16).ok()?;
    }
    Some(out)
}

impl PasswordStore {
    #[must_use]
    pub fn in_memory() -> Self {
        Self {
            location: None,
            record: RwLock::new(None),
        }
    }

    pub fn open(path: PathBuf, key: Arc<MasterKey>) -> ControlResult<Self> {
        let record = if path.exists() {
            let plain = read_sealed(&path, &key, SEAL_CONTEXT)?;
            serde_json::from_slice(&plain)
                .map_err(|_| ControlError::BadRequest("password database is corrupt"))?
        } else {
            let record = seal_record(DEFAULT_PASSWORD, true)?;
            let payload =
                serde_json::to_vec(&record).map_err(|error| ControlError::Transport(error.to_string()))?;
            write_sealed(&path, &key, &payload, SEAL_CONTEXT)?;
            record
        };
        Ok(Self {
            location: Some((path, key)),
            record: RwLock::new(Some(record)),
        })
    }

    pub async fn must_change(&self) -> bool {
        self.record
            .read()
            .await
            .as_ref()
            .is_none_or(|record| record.default)
    }

    pub async fn verify(&self, presented: &str) -> ControlResult<bool> {
        if presented.is_empty() || presented.len() > MAX_LEN {
            return Ok(false);
        }
        let Some(record) = self.record.read().await.clone() else {
            return Ok(presented.as_bytes().ct_eq(DEFAULT_PASSWORD.as_bytes()).into());
        };
        let presented = presented.to_owned();
        tokio::task::spawn_blocking(move || {
            let (Some(salt), Some(stored)) = (decode_salt(&record.salt), decode_hex_digest(&record.hash))
            else {
                return Ok(false);
            };
            let candidate = derive(&presented, &salt)?;
            Ok(matches(&candidate, &stored))
        })
        .await
        .map_err(|error| ControlError::Transport(error.to_string()))?
    }

    pub async fn change(&self, current: &str, replacement: &str) -> ControlResult<()> {
        if replacement.chars().count() < MIN_LEN || replacement.len() > MAX_LEN {
            return Err(ControlError::BadRequest("password must be 8 to 128 characters"));
        }
        if replacement == DEFAULT_PASSWORD {
            return Err(ControlError::BadRequest(
                "choose a password different from the default",
            ));
        }
        if !self.verify(current).await? {
            return Err(ControlError::Unauthorized);
        }
        let replacement = replacement.to_owned();
        let record = tokio::task::spawn_blocking(move || seal_record(&replacement, false))
            .await
            .map_err(|error| ControlError::Transport(error.to_string()))??;
        self.persist(&record).await?;
        *self.record.write().await = Some(record);
        Ok(())
    }

    async fn persist(&self, record: &Record) -> ControlResult<()> {
        let Some((path, key)) = &self.location else {
            return Ok(());
        };
        let payload =
            serde_json::to_vec(record).map_err(|error| ControlError::Transport(error.to_string()))?;
        let (path, key) = (path.clone(), Arc::clone(key));
        tokio::task::spawn_blocking(move || write_sealed(&path, &key, &payload, SEAL_CONTEXT))
            .await
            .map_err(|error| ControlError::Transport(error.to_string()))??;
        Ok(())
    }
}
