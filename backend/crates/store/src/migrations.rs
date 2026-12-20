use crate::error::{StoreError, StoreResult};
use rusqlite::Connection;

const MIGRATIONS: &[&str] = &[
    "
    CREATE TABLE settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at INTEGER NOT NULL
    ) STRICT;
    CREATE TABLE zones (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        loop_mode TEXT NOT NULL CHECK (loop_mode IN ('off', 'entry', 'playlist')),
        audio INTEGER NOT NULL CHECK (audio IN (0, 1)),
        position INTEGER NOT NULL
    ) STRICT;
    CREATE TABLE zone_entries (
        zone_id TEXT NOT NULL REFERENCES zones (id) ON DELETE CASCADE,
        position INTEGER NOT NULL,
        animation TEXT NOT NULL,
        seconds INTEGER NOT NULL CHECK (seconds BETWEEN 3 AND 3600),
        PRIMARY KEY (zone_id, position)
    ) STRICT;
    CREATE TABLE schedules (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        enabled INTEGER NOT NULL CHECK (enabled IN (0, 1)),
        definition TEXT NOT NULL,
        last_run INTEGER,
        created_at INTEGER NOT NULL
    ) STRICT;
    CREATE TABLE devices (
        id TEXT PRIMARY KEY,
        kind TEXT NOT NULL,
        name TEXT NOT NULL,
        config TEXT NOT NULL,
        secret BLOB,
        created_at INTEGER NOT NULL
    ) STRICT;
    CREATE TABLE audit_log (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        at INTEGER NOT NULL,
        actor TEXT NOT NULL,
        action TEXT NOT NULL,
        detail TEXT NOT NULL
    ) STRICT;
    ",
    "
    ALTER TABLE zones ADD COLUMN mapping TEXT;
    ",
    "
    ALTER TABLE zone_entries ADD COLUMN media TEXT;
    ALTER TABLE zone_entries ADD COLUMN repeat_media INTEGER NOT NULL DEFAULT 0 CHECK (repeat_media IN (0, 1));
    ",
];

pub fn apply(connection: &mut Connection) -> StoreResult<()> {
    let current: i64 = connection.pragma_query_value(None, "user_version", |row| row.get(0))?;
    let applied = usize::try_from(current).map_err(|_| StoreError::Invalid("schema version"))?;
    for (index, sql) in MIGRATIONS.iter().enumerate().skip(applied) {
        let transaction = connection.transaction()?;
        transaction.execute_batch(sql)?;
        let version = i64::try_from(index + 1).map_err(|_| StoreError::Invalid("schema version"))?;
        transaction.pragma_update(None, "user_version", version)?;
        transaction.commit()?;
    }
    Ok(())
}
