#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod error;
mod features;
mod state;

use features::engine::{self, EngineHandle};
use features::{diagnostics, events, modules, system};
use state::AppState;
use std::sync::Mutex;
use tauri::{Manager, RunEvent};
use vj_engine::Engine;

fn main() {
    diagnostics::install();
    let outcome = tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            system::system_info,
            modules::modules_list,
            modules::modules_start,
            modules::modules_stop,
        ])
        .setup(|app| {
            let config = engine::config(app)?;
            let state_dir = config.control.state_dir.clone();
            let engine = Engine::new(config);
            app.manage(AppState::from_engine(&engine));
            events::forward(app.handle().clone());
            app.manage(Mutex::new(engine::spawn(engine)));
            engine::window::open_when_ready(app.handle().clone(), state_dir);
            Ok(())
        })
        .build(tauri::generate_context!());
    let application = match outcome {
        Ok(application) => application,
        Err(error) => {
            tracing::error!(error = %error, "application failed to initialise");
            std::process::exit(1);
        }
    };
    application.run(|handle, event| {
        if !matches!(event, RunEvent::Exit) {
            return;
        }
        if let Some(engine) = handle.try_state::<Mutex<EngineHandle>>()
            && let Ok(mut engine) = engine.lock()
        {
            engine.stop();
        }
    });
}
