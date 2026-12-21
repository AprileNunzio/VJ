use crate::config::EngineConfig;
use crate::{
    autoconnect, executor, lighting, matter, mesh_discovery, mesh_media_sync, mesh_sync, watchdog,
    wifi_failover,
};
use std::future::Future;
use std::sync::Arc;
use tokio::sync::watch;
use tokio::task::JoinHandle;
use vj_apcmini::ApcMiniModule;
use vj_control::{ControlState, DeviceControl, bootstrap, serve};
use vj_kernel::{Commissioner, EventBus, ModuleRegistry, PowerController};
use vj_matter::{MatterClient, MatterService};
use vj_schedule::Scheduler;
use vj_video::{MediaLibrary, VideoRunner};

const MAX_MEDIA_BYTES: u64 = 4 * 1024 * 1024 * 1024;

#[derive(Debug)]
pub struct Engine {
    pub registry: Arc<ModuleRegistry>,
    pub events: EventBus,
    config: EngineConfig,
}

impl Engine {
    #[must_use]
    pub fn new(config: EngineConfig) -> Self {
        let events = EventBus::default();
        let registry = Arc::new(ModuleRegistry::new(events.clone()));
        Self {
            registry,
            events,
            config,
        }
    }

    pub async fn run(self, shutdown: impl Future<Output = ()> + Send + 'static) -> Result<(), String> {
        let Self {
            registry,
            events,
            config,
        } = self;
        let (state, key) = ControlState::open(Arc::clone(&registry), events, &config.control.state_dir)
            .map_err(|e| e.to_string())?;
        if let Some(path) = bootstrap::ensure_admin_token(&state, &config.control.state_dir)
            .await
            .map_err(|e| e.to_string())?
        {
            tracing::warn!(path = %path.display(), "first run: administrator token written to this file, read it once and store it safely");
        }

        let matter_client = MatterClient::new(&config.matter_url).map_err(|e| e.to_string())?;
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

        let controller = ApcMiniModule::new().map_err(|e| e.to_string())?;
        registry
            .register(Box::new(controller))
            .await
            .map_err(|e| e.to_string())?;

        let media = MediaLibrary::open(config.control.state_dir.join("media"), MAX_MEDIA_BYTES)
            .await
            .map_err(|e| e.to_string())?;
        let video = Arc::new(VideoRunner::new(media));
        let library =
            vj_library::Library::open(video.media().clone(), config.control.state_dir.join("library"))
                .await
                .map_err(|e| e.to_string())?;
        let state = state.with_video(Arc::clone(&video)).with_library(library);

        for (id, starting) in registry.start_all().await {
            if let Err(error) = starting {
                tracing::error!(module = %id, error = %error, "module failed to start");
            }
        }

        let (stop, stopped) = watch::channel(false);
        let scheduler = Scheduler::new(
            Arc::new(state.database.clone()),
            Arc::new(executor::EngineExecutor::new(
                Arc::clone(&registry),
                power,
                state.events.clone(),
            )),
        )
        .with_signal(Arc::clone(&state.schedule_changed));
        let scheduling = tokio::spawn(scheduler.run(wait_for_stop(stopped.clone())));

        let lighting = tokio::spawn(lighting::run(
            state.clone(),
            Arc::clone(&registry),
            wait_for_stop(stopped.clone()),
        ));

        let autoconnecting = tokio::spawn(autoconnect::run(
            state.clone(),
            Arc::clone(&registry),
            wait_for_stop(stopped.clone()),
        ));

        let mesh_tasks = spawn_mesh_tasks(state.clone(), config.control.bind.port(), stopped.clone());

        let hls_directory = vj_video::hls_root(&config.control.state_dir.join("media"));
        tokio::fs::create_dir_all(&hls_directory)
            .await
            .map_err(|e| e.to_string())?;
        let hls_address = config.hls_bind;
        let hls_stop = wait_for_stop(stopped.clone());
        let hls = tokio::spawn(async move {
            if let Err(error) = vj_control::hls::serve(hls_address, &hls_directory, hls_stop).await {
                tracing::error!(error = %error, "hls server stopped");
            }
        });

        let control = config.control.clone();
        let server = tokio::spawn(async move { serve(&control, state, &key, wait_for_stop(stopped)).await });

        shutdown.await;
        tracing::info!("shutdown requested");
        if stop.send(true).is_err() {
            tracing::debug!("all shutdown listeners already stopped");
        }
        finish("hls", hls).await;
        finish_mesh_tasks(mesh_tasks).await;
        finish("autoconnect", autoconnecting).await;
        finish("lighting", lighting).await;
        finish("scheduler", scheduling).await;
        let outcome = server.await.map_err(|e| e.to_string())?;
        video.stop_all().await;
        for (id, stopping) in registry.stop_all().await {
            if let Err(error) = stopping {
                tracing::error!(module = %id, error = %error, "module failed to stop");
            }
        }
        outcome.map_err(|e| e.to_string())
    }
}

async fn finish(name: &str, task: JoinHandle<()>) {
    if let Err(error) = task.await {
        tracing::error!(task = name, error = %error, "background task failed");
    }
}

async fn finish_mesh_tasks(tasks: Vec<(&'static str, JoinHandle<()>)>) {
    for (name, task) in tasks {
        finish(name, task).await;
    }
}

async fn wait_for_stop(mut stopped: watch::Receiver<bool>) {
    if stopped.wait_for(|value| *value).await.is_err() {
        tracing::debug!("shutdown channel dropped");
    }
}

fn spawn_mesh_tasks(
    state: ControlState,
    control_port: u16,
    stopped: watch::Receiver<bool>,
) -> Vec<(&'static str, JoinHandle<()>)> {
    vec![
        (
            "mesh_discovery",
            tokio::spawn(mesh_discovery::run(
                state.clone(),
                control_port,
                wait_for_stop(stopped.clone()),
            )),
        ),
        (
            "mesh_sync",
            tokio::spawn(mesh_sync::run(state.clone(), wait_for_stop(stopped.clone()))),
        ),
        (
            "mesh_media_sync",
            tokio::spawn(mesh_media_sync::run(
                state.clone(),
                wait_for_stop(stopped.clone()),
            )),
        ),
        (
            "watchdog",
            tokio::spawn(watchdog::run(state.clone(), wait_for_stop(stopped.clone()))),
        ),
        (
            "wifi_failover",
            tokio::spawn(wifi_failover::run(state, wait_for_stop(stopped))),
        ),
    ]
}
