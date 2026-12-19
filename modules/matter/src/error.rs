#[derive(Debug, thiserror::Error)]
pub enum MatterError {
    #[error("matter server address must be a loopback ws:// url")]
    InvalidEndpoint,
    #[error("matter server unreachable")]
    Unreachable(#[source] tokio_tungstenite::tungstenite::Error),
    #[error("matter server did not answer in time")]
    Timeout,
    #[error("matter server closed the connection")]
    Closed,
    #[error("matter server rejected the command: {0}")]
    Rejected(String),
    #[error("matter server sent an unexpected message")]
    Protocol,
    #[error("device is not a commissioned matter node")]
    UnknownDevice,
}

pub type MatterResult<T> = Result<T, MatterError>;
