const COMMANDS: &[&str] = &["system_info", "modules_list", "modules_start", "modules_stop"];

fn main() {
    tauri_build::try_build(
        tauri_build::Attributes::new().app_manifest(tauri_build::AppManifest::new().commands(COMMANDS)),
    )
    .unwrap_or_else(|error| {
        eprintln!("tauri build configuration failed: {error:#}");
        std::process::exit(1);
    });
}
