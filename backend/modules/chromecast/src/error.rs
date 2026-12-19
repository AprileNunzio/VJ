use std::io;

pub type CastResult<T> = Result<T, CastError>;

#[derive(Debug, thiserror::Error)]
pub enum CastError {
    #[error("invalid {0}")]
    Invalid(&'static str),
    #[error("connection failed: {0}")]
    Io(#[from] io::Error),
    #[error("tls failure: {0}")]
    Tls(String),
    #[error("chromecast timed out")]
    Timeout,
    #[error("malformed message: {0}")]
    Protocol(&'static str),
}
