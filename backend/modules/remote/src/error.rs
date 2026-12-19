use std::io;

pub type RemoteResult<T> = Result<T, RemoteError>;

#[derive(Debug, thiserror::Error)]
pub enum RemoteError {
    #[error("invalid {0}")]
    Invalid(&'static str),
    #[error("connection failed: {0}")]
    Connect(#[from] io::Error),
    #[error("tls failure: {0}")]
    Tls(String),
    #[error("remote node timed out")]
    Timeout,
    #[error("malformed response: {0}")]
    Protocol(&'static str),
}
