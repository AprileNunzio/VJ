use std::io;

pub type DmxResult<T> = Result<T, DmxError>;

#[derive(Debug, thiserror::Error)]
pub enum DmxError {
    #[error("dmx frame must contain between 1 and 512 slots")]
    InvalidLength,
    #[error("universe out of range")]
    InvalidUniverse,
    #[error("network error: {0}")]
    Io(#[from] io::Error),
}
