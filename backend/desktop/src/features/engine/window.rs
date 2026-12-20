use std::path::PathBuf;
use std::time::Duration;
use tauri::{AppHandle, WebviewUrl, WebviewWindowBuilder};
use vj_engine::DESKTOP_LOOPBACK_PORT;

const TOKEN_FILE: &str = "bootstrap-admin-token";
const WAIT_STEP: Duration = Duration::from_millis(250);
const WAIT_STEPS: u32 = 120;
const MAX_TOKEN_BYTES: usize = 256;

fn read_token(path: &PathBuf) -> Option<String> {
    let token = std::fs::read_to_string(path).ok()?;
    let token = token.trim();
    let valid = !token.is_empty()
        && token.len() <= MAX_TOKEN_BYTES
        && token.bytes().all(|byte| byte.is_ascii_graphic());
    valid.then(|| token.to_owned())
}

fn listening() -> bool {
    std::net::TcpStream::connect_timeout(
        &std::net::SocketAddr::from(([127, 0, 0, 1], DESKTOP_LOOPBACK_PORT)),
        Duration::from_millis(200),
    )
    .is_ok()
}

fn session_script(token: &str) -> String {
    let literal = serde_json::to_string(token).unwrap_or_else(|_| "\"\"".to_owned());
    format!("try {{ sessionStorage.setItem(\"vj.token\", {literal}); }} catch (_) {{}}")
}

fn local_only(url: &tauri::Url) -> bool {
    url.scheme() == "http" && url.host_str() == Some("127.0.0.1") && url.port() == Some(DESKTOP_LOOPBACK_PORT)
}

pub fn open_when_ready(handle: AppHandle, state_dir: PathBuf) {
    std::thread::spawn(move || {
        let token_path = state_dir.join(TOKEN_FILE);
        let mut token = None;
        for _ in 0..WAIT_STEPS {
            token = read_token(&token_path);
            if token.is_some() && listening() {
                break;
            }
            std::thread::sleep(WAIT_STEP);
        }
        let Ok(url) = format!("http://127.0.0.1:{DESKTOP_LOOPBACK_PORT}/").parse() else {
            return;
        };
        let mut builder = WebviewWindowBuilder::new(&handle, "main", WebviewUrl::External(url))
            .title("VJ")
            .inner_size(1280.0, 800.0)
            .min_inner_size(360.0, 560.0)
            .on_navigation(local_only);
        if let Some(token) = token {
            builder = builder.initialization_script(session_script(&token));
        }
        if let Err(error) = builder.build() {
            tracing::error!(error = %error, "main window could not be created");
        }
    });
}
