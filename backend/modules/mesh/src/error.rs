use thiserror::Error;

pub type MeshResult<T> = Result<T, MeshError>;

#[derive(Debug, Error, Clone, PartialEq, Eq)]
pub enum MeshError {
    #[error("identificativo non valido: {0}")]
    InvalidId(String),
    #[error("valore fuori intervallo per {0}")]
    OutOfRange(String),
    #[error("catena hash non valida al blocco {0}")]
    BrokenChain(String),
    #[error("hash voce non corrispondente per {0}")]
    HashMismatch(String),
    #[error("dimensione universo DMX non valida: {0}")]
    InvalidUniverseSize(usize),
    #[error("serializzazione non riuscita: {0}")]
    Serialization(String),
}
