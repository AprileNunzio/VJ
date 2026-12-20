pub type FixtureResult<T> = Result<T, FixtureError>;

#[derive(Debug, Clone, Copy, PartialEq, Eq, thiserror::Error)]
pub enum FixtureError {
    #[error("unknown fixture profile")]
    UnknownProfile,
    #[error("fixture channels must fit within addresses 1-512")]
    AddressOutOfRange,
    #[error("the fixture does not have this function")]
    MissingFunction,
    #[error("the controller mapping is not valid")]
    InvalidMapping,
}
