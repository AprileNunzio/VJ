use crate::error::{StoreError, StoreResult};
use crate::migrations;
use jiff::Timestamp;
use rusqlite::Connection;
use std::fmt;
use std::path::Path;
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};
use vj_vault::MasterKey;

#[derive(Clone)]
pub struct Database {
    connection: Arc<Mutex<Connection>>,
    key: Arc<MasterKey>,
}

impl fmt::Debug for Database {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.debug_struct("Database").finish_non_exhaustive()
    }
}

fn configure(connection: &Connection) -> StoreResult<()> {
    connection.pragma_update(None, "foreign_keys", true)?;
    connection.pragma_update(None, "secure_delete", true)?;
    connection.pragma_update(None, "trusted_schema", false)?;
    connection.busy_timeout(std::time::Duration::from_secs(5))?;
    Ok(())
}

impl Database {
    pub fn open(path: &Path, key: Arc<MasterKey>) -> StoreResult<Self> {
        let existed = path.exists();
        let mut connection = Connection::open(path)?;
        if !existed {
            restrict_permissions(path)?;
        }
        connection.pragma_update(None, "journal_mode", "WAL")?;
        connection.pragma_update(None, "synchronous", "NORMAL")?;
        Self::finish(&mut connection)?;
        Ok(Self::wrap(connection, key))
    }

    pub fn open_in_memory(key: Arc<MasterKey>) -> StoreResult<Self> {
        let mut connection = Connection::open_in_memory()?;
        Self::finish(&mut connection)?;
        Ok(Self::wrap(connection, key))
    }

    fn finish(connection: &mut Connection) -> StoreResult<()> {
        configure(connection)?;
        migrations::apply(connection)
    }

    fn wrap(connection: Connection, key: Arc<MasterKey>) -> Self {
        Self {
            connection: Arc::new(Mutex::new(connection)),
            key,
        }
    }

    pub(crate) fn key(&self) -> &MasterKey {
        &self.key
    }

    pub(crate) async fn run<T, F>(&self, work: F) -> StoreResult<T>
    where
        T: Send + 'static,
        F: FnOnce(&mut Connection) -> StoreResult<T> + Send + 'static,
    {
        let connection = Arc::clone(&self.connection);
        tokio::task::spawn_blocking(move || {
            let mut guard: MutexGuard<'_, Connection> =
                connection.lock().unwrap_or_else(PoisonError::into_inner);
            work(&mut guard)
        })
        .await
        .map_err(|_| StoreError::Worker)?
    }
}

pub fn now_unix() -> i64 {
    Timestamp::now().as_second()
}

#[cfg(unix)]
fn restrict_permissions(path: &Path) -> StoreResult<()> {
    use std::os::unix::fs::PermissionsExt;
    std::fs::set_permissions(path, std::fs::Permissions::from_mode(0o600))?;
    Ok(())
}

#[cfg(not(unix))]
#[allow(clippy::unnecessary_wraps)]
fn restrict_permissions(_path: &Path) -> StoreResult<()> {
    Ok(())
}
