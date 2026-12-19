use crate::database::{Database, now_unix};
use crate::error::StoreResult;
use rusqlite::params;
use serde::Serialize;

const RETAINED_ROWS: i64 = 10_000;
const MAX_FIELD_CHARS: usize = 512;

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AuditRecord {
    pub at: i64,
    pub actor: String,
    pub action: String,
    pub detail: String,
}

fn clip(value: &str) -> String {
    value
        .chars()
        .filter(|c| !c.is_control())
        .take(MAX_FIELD_CHARS)
        .collect()
}

impl Database {
    pub async fn audit(&self, actor: &str, action: &str, detail: &str) -> StoreResult<()> {
        let (actor, action, detail) = (clip(actor), clip(action), clip(detail));
        self.run(move |db| {
            db.execute(
                "INSERT INTO audit_log (at, actor, action, detail) VALUES (?1, ?2, ?3, ?4)",
                params![now_unix(), actor, action, detail],
            )?;
            db.execute(
                "DELETE FROM audit_log WHERE id <= (SELECT MAX(id) FROM audit_log) - ?1",
                params![RETAINED_ROWS],
            )?;
            Ok(())
        })
        .await
    }

    pub async fn recent_audit(&self, limit: u32) -> StoreResult<Vec<AuditRecord>> {
        let limit = i64::from(limit.min(500));
        self.run(move |db| {
            let mut statement =
                db.prepare("SELECT at, actor, action, detail FROM audit_log ORDER BY id DESC LIMIT ?1")?;
            let rows = statement.query_map(params![limit], |row| {
                Ok(AuditRecord {
                    at: row.get(0)?,
                    actor: row.get(1)?,
                    action: row.get(2)?,
                    detail: row.get(3)?,
                })
            })?;
            Ok(rows.collect::<Result<Vec<_>, _>>()?)
        })
        .await
    }
}
