use crate::audit;
use crate::auth::{Principal, Scope};
use crate::error::{ControlError, ControlResult};
use crate::state::ControlState;
use axum::body::Body;
use axum::extract::{Path, State};
use axum::http::StatusCode;
use axum::{Extension, Json};
use futures_util::StreamExt;
use std::sync::Arc;
use vj_kernel::Identifier;
use vj_video::{JobStatus, MediaFile, MixerCommand, PipelineSpec, VideoRunner};

pub const MAX_UPLOAD_BYTES: usize = 4 * 1024 * 1024 * 1024;

fn runner(state: &ControlState) -> ControlResult<&Arc<VideoRunner>> {
    state
        .video
        .as_ref()
        .ok_or(ControlError::BadRequest("video is not available on this node"))
}

pub async fn media_list(
    State(state): State<ControlState>,
    Extension(principal): Extension<Principal>,
) -> ControlResult<Json<Vec<MediaFile>>> {
    principal.require(Scope::Read)?;
    Ok(Json(runner(&state)?.media().list().await?))
}

pub async fn media_upload(
    State(state): State<ControlState>,
    Extension(principal): Extension<Principal>,
    Path(name): Path<String>,
    body: Body,
) -> ControlResult<StatusCode> {
    principal.require(Scope::Control)?;
    let mut upload = runner(&state)?.media().begin_upload(&name).await?;
    let mut stream = body.into_data_stream();
    while let Some(chunk) = stream.next().await {
        let outcome = match chunk {
            Ok(bytes) => upload.write(&bytes).await,
            Err(_) => Err(vj_video::VideoError::Invalid("upload stream")),
        };
        if let Err(error) = outcome {
            upload.abort().await;
            return Err(error.into());
        }
    }
    upload.finish().await?;
    audit::record(&state, &principal, "video.media.upload", &name).await;
    Ok(StatusCode::CREATED)
}

pub async fn media_delete(
    State(state): State<ControlState>,
    Extension(principal): Extension<Principal>,
    Path(name): Path<String>,
) -> ControlResult<StatusCode> {
    principal.require(Scope::Control)?;
    runner(&state)?.media().remove(&name).await?;
    audit::record(&state, &principal, "video.media.delete", &name).await;
    Ok(StatusCode::NO_CONTENT)
}

pub async fn jobs(
    State(state): State<ControlState>,
    Extension(principal): Extension<Principal>,
) -> ControlResult<Json<Vec<JobStatus>>> {
    principal.require(Scope::Read)?;
    Ok(Json(runner(&state)?.status().await))
}

pub async fn start(
    State(state): State<ControlState>,
    Extension(principal): Extension<Principal>,
    Path(id): Path<String>,
    Json(spec): Json<PipelineSpec>,
) -> ControlResult<StatusCode> {
    principal.require(Scope::Control)?;
    Identifier::parse(&id)?;
    runner(&state)?.start(&id, spec).await?;
    audit::record(&state, &principal, "video.start", &id).await;
    Ok(StatusCode::ACCEPTED)
}

pub async fn stop(
    State(state): State<ControlState>,
    Extension(principal): Extension<Principal>,
    Path(id): Path<String>,
) -> ControlResult<StatusCode> {
    principal.require(Scope::Control)?;
    Identifier::parse(&id)?;
    runner(&state)?.stop(&id).await?;
    audit::record(&state, &principal, "video.stop", &id).await;
    Ok(StatusCode::NO_CONTENT)
}

pub async fn mixer_command(
    State(state): State<ControlState>,
    Extension(principal): Extension<Principal>,
    Path(id): Path<String>,
    Json(command): Json<MixerCommand>,
) -> ControlResult<StatusCode> {
    principal.require(Scope::Control)?;
    Identifier::parse(&id)?;
    runner(&state)?.mixer_command(&id, command).await?;
    Ok(StatusCode::ACCEPTED)
}

pub async fn mixer_preview(
    State(state): State<ControlState>,
    Extension(principal): Extension<Principal>,
    Path(id): Path<String>,
) -> ControlResult<impl axum::response::IntoResponse> {
    principal.require(Scope::Read)?;
    Identifier::parse(&id)?;
    let image = runner(&state)?.mixer_preview(&id).await?;
    Ok(([(axum::http::header::CONTENT_TYPE, "image/jpeg")], image))
}
