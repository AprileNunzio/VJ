#[derive(Debug, thiserror::Error)]
pub enum StoreError {
    #[error("database failure")]
    Sqlite(#[from] rusqlite::Error),
    #[error("encryption failure")]
    Vault(#[from] vj_vault::VaultError),
    #[error("stored document is not valid")]
    Json(#[from] serde_json::Error),
    #[error(transparent)]
    Kernel(#[from] vj_kernel::KernelError),
    #[error(transparent)]
    Schedule(#[from] vj_schedule::ScheduleError),
    #[error("invalid {0}")]
    Invalid(&'static str),
    #[error("record not found")]
    NotFound,
    #[error("database worker failed")]
    Worker,
    #[error("storage failure")]
    Io(#[from] std::io::Error),
}

pub type StoreResult<T> = Result<T, StoreError>;
