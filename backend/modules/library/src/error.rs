pub type LibraryResult<T> = Result<T, LibraryError>;

#[derive(Debug, thiserror::Error)]
pub enum LibraryError {
    #[error("invalid {0}")]
    Invalid(&'static str),
    #[error("an import is already running")]
    Busy,
    #[error("remote service failure: {0}")]
    Remote(String),
    #[error("media failure: {0}")]
    Media(#[from] vj_video::VideoError),
    #[error("io failure: {0}")]
    Io(#[from] std::io::Error),
    #[error("index is corrupt")]
    Index(#[from] serde_json::Error),
}
