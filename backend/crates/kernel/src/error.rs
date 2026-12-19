use crate::module::ModuleState;
use crate::validation::Identifier;

pub type DynError = Box<dyn std::error::Error + Send + Sync + 'static>;

#[derive(Debug, thiserror::Error)]
pub enum KernelError {
    #[error("invalid {field}: {reason}")]
    InvalidInput {
        field: &'static str,
        reason: &'static str,
    },
    #[error("module {0} is already registered")]
    ModuleAlreadyRegistered(Identifier),
    #[error("module {0} not found")]
    ModuleNotFound(Identifier),
    #[error("module {id} cannot move from {from:?} to {to:?}")]
    InvalidTransition {
        id: Identifier,
        from: ModuleState,
        to: ModuleState,
    },
    #[error("cell {row}x{column} is outside the matrix")]
    CellOutOfBounds { row: u16, column: u16 },
    #[error("module {id} failed")]
    ModuleFailure {
        id: Identifier,
        #[source]
        source: DynError,
    },
}

impl KernelError {
    #[must_use]
    pub const fn code(&self) -> &'static str {
        match self {
            Self::InvalidInput { .. } => "invalid_input",
            Self::ModuleAlreadyRegistered(_) => "module_already_registered",
            Self::ModuleNotFound(_) => "module_not_found",
            Self::InvalidTransition { .. } => "invalid_transition",
            Self::CellOutOfBounds { .. } => "cell_out_of_bounds",
            Self::ModuleFailure { .. } => "module_failure",
        }
    }
}

pub type KernelResult<T> = Result<T, KernelError>;
