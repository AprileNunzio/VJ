mod diagnostics;
mod shutdown;

use std::process::ExitCode;
use vj_engine::{Engine, EngineConfig};

#[tokio::main]
async fn main() -> ExitCode {
    diagnostics::install();
    let config = match EngineConfig::from_env() {
        Ok(config) => config,
        Err(message) => {
            tracing::error!(error = %message, "invalid configuration");
            return ExitCode::FAILURE;
        }
    };
    tracing::info!(version = env!("CARGO_PKG_VERSION"), "vj-headless starting");
    let signal = async {
        if let Err(error) = shutdown::wait().await {
            tracing::error!(error = %error, "signal handling failed");
        }
    };
    match Engine::new(config).run(signal).await {
        Ok(()) => ExitCode::SUCCESS,
        Err(message) => {
            tracing::error!(error = %message, "vj-headless terminated with an error");
            ExitCode::FAILURE
        }
    }
}
