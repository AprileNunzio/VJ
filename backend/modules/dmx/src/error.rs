use std::io;

pub type DmxResult<T> = Result<T, DmxError>;

#[derive(Debug, thiserror::Error)]
pub enum DmxError {
    #[error("dmx frame must contain between 1 and 512 slots")]
    InvalidLength,
    #[error("universe out of range")]
    InvalidUniverse,
    #[error("invalid serial port")]
    InvalidPort,
    #[error("the dmx adapter is in use by another program")]
    PortBusy,
    #[error("the dmx adapter is not connected")]
    PortMissing,
    #[error("serial error: {0}")]
    Serial(#[from] serialport::Error),
    #[error("worker failure")]
    Worker,
    #[error("network error: {0}")]
    Io(#[from] io::Error),
}
