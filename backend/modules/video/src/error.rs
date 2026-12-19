use std::io;

pub type VideoResult<T> = Result<T, VideoError>;

#[derive(Debug, thiserror::Error)]
pub enum VideoError {
    #[error("invalid {0}")]
    Invalid(&'static str),
    #[error("media file not found")]
    MediaNotFound,
    #[error("media file too large")]
    TooLarge,
    #[error("job not found")]
    JobNotFound,
    #[error("too many running jobs")]
    TooManyJobs,
    #[error("gstreamer is not installed on this node")]
    GstreamerMissing,
    #[error("corner pin helper is not installed on this node")]
    HelperMissing,
    #[error("io failure: {0}")]
    Io(#[from] io::Error),
}
