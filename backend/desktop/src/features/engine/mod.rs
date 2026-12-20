pub mod window;

use std::path::PathBuf;
use tauri::{App, Manager};
use tokio::sync::oneshot;
use vj_engine::{Engine, EngineConfig};

pub struct EngineHandle {
    stop: Option<oneshot::Sender<()>>,
    done: Option<oneshot::Receiver<()>>,
}

impl EngineHandle {
    pub fn stop(&mut self) {
        if let Some(stop) = self.stop.take() {
            let _ = stop.send(());
        }
        if let Some(done) = self.done.take() {
            let _ =
                tauri::async_runtime::block_on(tokio::time::timeout(std::time::Duration::from_secs(5), done));
        }
    }
}

pub fn config(app: &App) -> Result<EngineConfig, String> {
    let state_dir: PathBuf = app.path().app_data_dir().map_err(|error| error.to_string())?;
    let ui_dir = app.path().resource_dir().ok().map(|dir| dir.join("ui"));
    Ok(EngineConfig::for_desktop(state_dir, ui_dir))
}

pub fn spawn(engine: Engine) -> EngineHandle {
    let (stop, stopped) = oneshot::channel::<()>();
    let (finished, done) = oneshot::channel::<()>();
    tauri::async_runtime::spawn(async move {
        let outcome = engine
            .run(async move {
                let _ = stopped.await;
            })
            .await;
        if let Err(message) = outcome {
            tracing::error!(error = %message, "engine terminated with an error");
        }
        let _ = finished.send(());
    });
    EngineHandle {
        stop: Some(stop),
        done: Some(done),
    }
}
