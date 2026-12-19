mod diagnostics;
mod executor;
mod matter;
mod settings;
mod shutdown;

use std::process::ExitCode;
use std::sync::Arc;
use tokio::sync::watch;
use vj_control::{ControlState, DeviceControl, bootstrap, serve};
use vj_kernel::{Commissioner, EventBus, ModuleRegistry, PowerController};
use vj_matter::{MatterClient, MatterService};
use vj_schedule::Scheduler;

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

    let matter_client = MatterClient::new(&settings::matter_url()).map_err(|e| e.to_string())?;
    let matter = Arc::new(MatterService::new(
        matter_client,
        Box::new(matter::DatabaseResolver::new(state.database.clone())),
    ));
    let power: Arc<dyn PowerController> = matter.clone();
    let commissioner: Arc<dyn Commissioner> = matter;
    let state = state.with_devices(DeviceControl {
        power: Arc::clone(&power),
        commissioner,
    });

    for (id, starting) in registry.start_all().await {
        if let Err(error) = starting {
            tracing::error!(module = %id, error = %error, "module failed to start");
        }
    }

    let (stop, stopped) = watch::channel(false);
    let scheduler = Scheduler::new(
        Arc::new(state.database.clone()),
        Arc::new(executor::EngineExecutor::new(Arc::clone(&registry), power)),
    )
    .with_signal(Arc::clone(&state.schedule_changed));
    let scheduling = tokio::spawn(scheduler.run(wait_for_stop(stopped.clone())));

    let server_config = config.clone();
    let server =
        tokio::spawn(async move { serve(&server_config, state, &key, wait_for_stop(stopped)).await });

    shutdown::wait()
        .await
        .map_err(|e| format!("signal handling failed: {e}"))?;
    tracing::info!("shutdown requested");
    if stop.send(true).is_err() {
        tracing::debug!("all shutdown listeners already stopped");
    }
    if let Err(error) = scheduling.await {
        tracing::error!(error = %error, "scheduler task failed");
    }
    let outcome = server.await.map_err(|e| e.to_string())?;
    for (id, stopping) in registry.stop_all().await {
        if let Err(error) = stopping {
            tracing::error!(module = %id, error = %error, "module failed to stop");
        }
    }
    outcome.map_err(|e| e.to_string())
}

async fn wait_for_stop(mut stopped: watch::Receiver<bool>) {
    if stopped.wait_for(|value| *value).await.is_err() {
        tracing::debug!("shutdown channel dropped");
    }
}
