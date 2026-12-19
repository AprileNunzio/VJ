pub type ApcResult<T> = Result<T, ApcError>;

#[derive(Debug, Clone, Copy, PartialEq, Eq, thiserror::Error)]
pub enum ApcError {
    #[error("pad coordinates out of range")]
    InvalidPad,
    #[error("color value out of range")]
    InvalidColor,
}
