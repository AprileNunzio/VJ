mod diagnostics;
mod shutdown;

use std::process::ExitCode;
use vj_kernel::{EventBus, ModuleRegistry};

#[tokio::main]
async fn main() -> ExitCode {
    diagnostics::install();
    let events = EventBus::default();
    let registry = ModuleRegistry::new(events);
    tracing::info!(version = env!("CARGO_PKG_VERSION"), "vj-headless started");

    for (id, outcome) in registry.start_all().await {
        if let Err(error) = outcome {
            tracing::error!(module = %id, error = %error, "module failed to start");
        }
    }

    if let Err(error) = shutdown::wait().await {
        tracing::error!(error = %error, "signal handling failed");
        return ExitCode::FAILURE;
    }

    tracing::info!("shutdown requested");
    for (id, outcome) in registry.stop_all().await {
        if let Err(error) = outcome {
            tracing::error!(module = %id, error = %error, "module failed to stop");
        }
    }
    ExitCode::SUCCESS
}
