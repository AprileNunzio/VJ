use crate::database::{Database, now_unix};
use crate::error::{StoreError, StoreResult};
use rusqlite::{OptionalExtension, params};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use vj_kernel::{Identifier, Label};
use vj_vault::{open, seal};
use zeroize::Zeroizing;

const MAX_CONFIG_BYTES: usize = 16 * 1024;
const MAX_DEVICES: i64 = 512;
const SECRET_CONTEXT_PREFIX: &str = "vj.store.device-secret.v1:";

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct DeviceRecord {
    pub id: Identifier,
    pub kind: Identifier,
    pub name: Label,
    pub config: Value,
}

fn context(id: &Identifier) -> Vec<u8> {
    format!("{SECRET_CONTEXT_PREFIX}{id}").into_bytes()
}

impl Database {
    pub async fn save_device(&self, device: DeviceRecord, secret: Option<&[u8]>) -> StoreResult<()> {
        let config = serde_json::to_string(&device.config)?;
        if config.len() > MAX_CONFIG_BYTES {
            return Err(StoreError::Invalid("device configuration is too large"));
        }
        let sealed = secret
            .map(|plain| seal(self.key(), plain, &context(&device.id)))
            .transpose()?;
        self.run(move |db| {
            let count: i64 = db.query_row("SELECT COUNT(*) FROM devices", [], |row| row.get(0))?;
            let exists: bool = db.query_row(
                "SELECT EXISTS (SELECT 1 FROM devices WHERE id = ?1)",
                params![device.id.as_str()],
                |row| row.get(0),
            )?;
            if !exists && count >= MAX_DEVICES {
                return Err(StoreError::Invalid("device limit reached"));
            }
            db.execute(
                "INSERT INTO devices (id, kind, name, config, secret, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)
                 ON CONFLICT (id) DO UPDATE SET kind = excluded.kind, name = excluded.name, config = excluded.config,
                 secret = COALESCE(excluded.secret, devices.secret)",
                params![device.id.as_str(), device.kind.as_str(), device.name.as_str(), config, sealed, now_unix()],
            )?;
            Ok(())
        })
        .await
    }

    pub async fn list_devices(&self) -> StoreResult<Vec<DeviceRecord>> {
        let rows: Vec<(String, String, String, String)> = self
            .run(|db| {
                let mut statement =
                    db.prepare("SELECT id, kind, name, config FROM devices ORDER BY created_at, id")?;
                let rows = statement
                    .query_map([], |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?, row.get(3)?)))?;
                Ok(rows.collect::<Result<Vec<_>, _>>()?)
            })
            .await?;
        rows.into_iter()
            .map(|(id, kind, name, config)| {
                Ok(DeviceRecord {
                    id: Identifier::parse(&id)?,
                    kind: Identifier::parse(&kind)?,
                    name: Label::parse(&name)?,
                    config: serde_json::from_str(&config)?,
                })
            })
            .collect()
    }

    pub async fn get_device(&self, id: &Identifier) -> StoreResult<Option<DeviceRecord>> {
        let key = id.to_string();
        let row: Option<(String, String, String, String)> = self
            .run(move |db| {
                Ok(db
                    .query_row(
                        "SELECT id, kind, name, config FROM devices WHERE id = ?1",
                        params![key],
                        |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?, row.get(3)?)),
                    )
                    .optional()?)
            })
            .await?;
        row.map(|(id, kind, name, config)| {
            Ok(DeviceRecord {
                id: Identifier::parse(&id)?,
                kind: Identifier::parse(&kind)?,
                name: Label::parse(&name)?,
                config: serde_json::from_str(&config)?,
            })
        })
        .transpose()
    }

    pub async fn device_secret(&self, id: &Identifier) -> StoreResult<Option<Zeroizing<Vec<u8>>>> {
        let key = id.to_string();
        let sealed: Option<Option<Vec<u8>>> = self
            .run(move |db| {
                Ok(db
                    .query_row("SELECT secret FROM devices WHERE id = ?1", params![key], |row| {
                        row.get(0)
                    })
                    .optional()?)
            })
            .await?;
        match sealed {
            None => Err(StoreError::NotFound),
            Some(None) => Ok(None),
            Some(Some(bytes)) => Ok(Some(open(self.key(), &bytes, &context(id))?)),
        }
    }

    pub async fn delete_device(&self, id: &Identifier) -> StoreResult<bool> {
        let id = id.to_string();
        self.run(move |db| Ok(db.execute("DELETE FROM devices WHERE id = ?1", params![id])? > 0))
            .await
    }
}
