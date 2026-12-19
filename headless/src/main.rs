mod diagnostics;
mod settings;
mod shutdown;

use std::process::ExitCode;
use std::sync::Arc;
use tokio::sync::oneshot;
use vj_control::{ControlState, bootstrap, serve};
use vj_kernel::{EventBus, ModuleRegistry};

#[tokio::main]
async fn main() -> ExitCode {
    diagnostics::install();
    match run().await {
        Ok(()) => ExitCode::SUCCESS,
        Err(message) => {
            tracing::error!(error = %message, "vj-headless terminated with an error");
            ExitCode::FAILURE
        }
    }
}

async fn run() -> Result<(), String> {
    let config = settings::control_config()?;
    let events = EventBus::default();
    let registry = Arc::new(ModuleRegistry::new(events.clone()));
    let (state, key) =
        ControlState::open(Arc::clone(&registry), events, &config.state_dir).map_err(|e| e.to_string())?;
    if let Some(path) = bootstrap::ensure_admin_token(&state, &config.state_dir)
        .await
        .map_err(|e| e.to_string())?
    {
        tracing::warn!(path = %path.display(), "first run: administrator token written to this file, read it once and store it safely");
    }
    tracing::info!(version = env!("CARGO_PKG_VERSION"), "vj-headless started");

    for (id, starting) in registry.start_all().await {
        if let Err(error) = starting {
            tracing::error!(module = %id, error = %error, "module failed to start");
        }
    }

    let (stop, stopped) = oneshot::channel::<()>();
    let server_config = config.clone();
    let server = tokio::spawn(async move {
        serve(&server_config, state, &key, async {
            if stopped.await.is_err() {
                tracing::debug!("shutdown channel dropped");
            }
        })
        .await
    });

    shutdown::wait()
        .await
        .map_err(|e| format!("signal handling failed: {e}"))?;
    tracing::info!("shutdown requested");
    if stop.send(()).is_err() {
        tracing::debug!("control server already stopped");
    }
    let outcome = server.await.map_err(|e| e.to_string())?;
    for (id, stopping) in registry.stop_all().await {
        if let Err(error) = stopping {
            tracing::error!(module = %id, error = %error, "module failed to stop");
        }
    }
    outcome.map_err(|e| e.to_string())
}
