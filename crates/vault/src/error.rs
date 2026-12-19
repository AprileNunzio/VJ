#[derive(Debug, thiserror::Error)]
pub enum VaultError {
    #[error("secure random generator unavailable")]
    Entropy,
    #[error("key derivation failed: {0}")]
    KeyDerivation(String),
    #[error("passphrase must be at least {minimum} bytes")]
    WeakPassphrase { minimum: usize },
    #[error("sealed payload is malformed")]
    Malformed,
    #[error("sealed payload version {0} is not supported")]
    UnsupportedVersion(u8),
    #[error("authentication failed")]
    Authentication,
    #[error("storage failure")]
    Io(#[from] std::io::Error),
}

pub type VaultResult<T> = Result<T, VaultError>;
