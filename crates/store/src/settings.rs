use crate::database::{Database, now_unix};
use crate::error::{StoreError, StoreResult};
use rusqlite::{OptionalExtension, params};
use serde_json::Value;
use vj_kernel::Identifier;

const MAX_VALUE_BYTES: usize = 64 * 1024;

impl Database {
    pub async fn set_setting(&self, key: &Identifier, value: &Value) -> StoreResult<()> {
        let encoded = serde_json::to_string(value)?;
        if encoded.len() > MAX_VALUE_BYTES {
            return Err(StoreError::Invalid("setting value is too large"));
        }
        let key = key.to_string();
        self.run(move |db| {
            db.execute(
                "INSERT INTO settings (key, value, updated_at) VALUES (?1, ?2, ?3)
                 ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at",
                params![key, encoded, now_unix()],
            )?;
            Ok(())
        })
        .await
    }

    pub async fn get_setting(&self, key: &Identifier) -> StoreResult<Option<Value>> {
        let key = key.to_string();
        let raw: Option<String> = self
            .run(move |db| {
                Ok(db
                    .query_row("SELECT value FROM settings WHERE key = ?1", params![key], |row| {
                        row.get(0)
                    })
                    .optional()?)
            })
            .await?;
        raw.map(|text| serde_json::from_str(&text).map_err(StoreError::from))
            .transpose()
    }

    pub async fn list_settings(&self) -> StoreResult<Vec<(String, Value)>> {
        let rows: Vec<(String, String)> = self
            .run(|db| {
                let mut statement = db.prepare("SELECT key, value FROM settings ORDER BY key")?;
                let rows = statement.query_map([], |row| Ok((row.get(0)?, row.get(1)?)))?;
                Ok(rows.collect::<Result<Vec<_>, _>>()?)
            })
            .await?;
        rows.into_iter()
            .map(|(key, text)| Ok((key, serde_json::from_str(&text)?)))
            .collect()
    }

    pub async fn delete_setting(&self, key: &Identifier) -> StoreResult<bool> {
        let key = key.to_string();
        self.run(move |db| Ok(db.execute("DELETE FROM settings WHERE key = ?1", params![key])? > 0))
            .await
    }
}
