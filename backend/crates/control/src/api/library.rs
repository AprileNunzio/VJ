use crate::audit;
use crate::auth::{Principal, Scope};
use crate::error::{ControlError, ControlResult};
use crate::state::ControlState;
use axum::extract::{Path, State};
use axum::http::StatusCode;
use axum::{Extension, Json};
use serde::Deserialize;
use std::sync::Arc;
use vj_library::{ImportStatus, Item, Library};

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct ImportRequest {
    category: String,
    limit: u32,
}

fn library(state: &ControlState) -> ControlResult<&Arc<Library>> {
    state
        .library
        .as_ref()
        .ok_or(ControlError::BadRequest("catalog is not available on this node"))
}

pub async fn items(
    State(state): State<ControlState>,
    Extension(principal): Extension<Principal>,
) -> ControlResult<Json<Vec<Item>>> {
    principal.require(Scope::Read)?;
    let mut list = match state.library.as_ref() {
        Some(lib) => lib.items().await,
        None => Vec::new(),
    };
    if let Some(video) = state.video.as_ref() {
        let mut seen: std::collections::HashSet<String> = list.iter().map(|i| i.name.clone()).collect();
        if let Ok(files) = video.media().list().await {
            for file in files {
                if seen.insert(file.name.clone()) {
                    let kind = if is_image_name(&file.name) {
                        "image"
                    } else {
                        "video"
                    };
                    let title = file
                        .name
                        .rsplit_once('.')
                        .map_or(file.name.as_str(), |(stem, _)| stem)
                        .replace(['-', '_'], " ");
                    list.push(Item {
                        name: file.name,
                        title,
                        author: "Utente".to_owned(),
                        license: "Caricato (sync mesh)".to_owned(),
                        source_url: String::new(),
                        kind: kind.to_owned(),
                        bytes: file.bytes,
                    });
                }
            }
        }
    }
    list.sort_by(|left, right| left.name.cmp(&right.name));
    Ok(Json(list))
}

fn is_image_name(name: &str) -> bool {
    matches!(
        name.rsplit_once('.')
            .map(|(_, ext)| ext.to_ascii_lowercase())
            .as_deref(),
        Some("png" | "jpg" | "jpeg" | "webp" | "svg")
    )
}

pub async fn status(
    State(state): State<ControlState>,
    Extension(principal): Extension<Principal>,
) -> ControlResult<Json<ImportStatus>> {
    principal.require(Scope::Read)?;
    Ok(Json(library(&state)?.status().await))
}

pub async fn import(
    State(state): State<ControlState>,
    Extension(principal): Extension<Principal>,
    Json(request): Json<ImportRequest>,
) -> ControlResult<StatusCode> {
    principal.require(Scope::Control)?;
    library(&state)?.start(&request.category, request.limit).await?;
    audit::record(&state, &principal, "library.import", &request.category).await;
    Ok(StatusCode::ACCEPTED)
}

pub async fn remove(
    State(state): State<ControlState>,
    Extension(principal): Extension<Principal>,
    Path(name): Path<String>,
) -> ControlResult<StatusCode> {
    principal.require(Scope::Control)?;
    let removed_from_library = match state.library.as_ref() {
        Some(lib) => lib.remove(&name).await.is_ok(),
        None => false,
    };
    if !removed_from_library {
        let Some(video) = state.video.as_ref() else {
            return Err(ControlError::NotFound);
        };
        video.media().remove(&name).await?;
    }
    audit::record(&state, &principal, "library.remove", &name).await;
    Ok(StatusCode::NO_CONTENT)
}
