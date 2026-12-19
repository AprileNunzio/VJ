use serde::Serialize;
use vj_kernel::KernelError;

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AppError {
    code: &'static str,
    message: String,
}

impl From<KernelError> for AppError {
    fn from(error: KernelError) -> Self {
        tracing::warn!(code = error.code(), error = %error, "command rejected");
        let message = match &error {
            KernelError::ModuleFailure { .. } => {
                "Il modulo ha restituito un errore. Controlla il registro.".to_owned()
            }
            other => other.to_string(),
        };
        Self {
            code: error.code(),
            message,
        }
    }
}

pub type CommandResult<T> = Result<T, AppError>;
