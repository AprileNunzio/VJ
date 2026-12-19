#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod error;
mod features;
mod state;

use features::{diagnostics, events, modules, system};
use state::AppState;
use tauri::{Manager, RunEvent};

fn main() {
    diagnostics::install();
    let state = AppState::new();
    let outcome = tauri::Builder::default()
        .manage(state)
        .invoke_handler(tauri::generate_handler![
            system::system_info,
            modules::modules_list,
            modules::modules_start,
            modules::modules_stop,
        ])
        .setup(|app| {
            events::forward(app.handle().clone());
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
        if let RunEvent::Exit = event {
            let state = handle.state::<AppState>();
            tauri::async_runtime::block_on(modules::shutdown(&state));
        }
    });
}
