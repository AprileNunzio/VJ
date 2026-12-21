use crate::auth::{Principal, Scope};
use crate::error::{ControlError, ControlResult};
use axum::{Extension, Json};
use serde::{Deserialize, Serialize};

const RELEASE_URL: &str = "https://api.github.com/repos/AprileNunzio/VJ/releases/latest";

#[derive(Debug, Deserialize)]
struct GithubRelease {
    tag_name: String,
    published_at: Option<String>,
    html_url: Option<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateCheckView {
    pub current_version: &'static str,
    pub latest_tag: String,
    pub published_at: Option<String>,
    pub release_url: Option<String>,
    pub update_available: bool,
}

pub async fn check(Extension(principal): Extension<Principal>) -> ControlResult<Json<UpdateCheckView>> {
    principal.require(Scope::Read)?;
    let release = tokio::task::spawn_blocking(|| {
        let mut response = ureq::get(RELEASE_URL)
            .header("Accept", "application/vnd.github+json")
            .header("User-Agent", "vj-studio-updater")
            .call()
            .map_err(|err| ControlError::Transport(err.to_string()))?;
        response
            .body_mut()
            .read_json::<GithubRelease>()
            .map_err(|err| ControlError::Transport(err.to_string()))
    })
    .await
    .map_err(|err| ControlError::Transport(err.to_string()))??;
    let current = env!("CARGO_PKG_VERSION");
    let update_available = !release.tag_name.contains(current);
    Ok(Json(UpdateCheckView {
        current_version: current,
        latest_tag: release.tag_name,
        published_at: release.published_at,
        release_url: release.html_url,
        update_available,
    }))
}
