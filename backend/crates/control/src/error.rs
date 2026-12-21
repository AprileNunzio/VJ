use axum::Json;
use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use serde_json::json;
use vj_kernel::KernelError;
use vj_store::StoreError;

#[derive(Debug, thiserror::Error)]
pub enum ControlError {
    #[error("authentication required")]
    Unauthorized,
    #[error("insufficient permissions")]
    Forbidden,
    #[error("too many requests")]
    RateLimited,
    #[error("resource not found")]
    NotFound,
    #[error("invalid request: {0}")]
    BadRequest(&'static str),
    #[error(transparent)]
    Kernel(#[from] KernelError),
    #[error("storage failure")]
    Storage(#[from] vj_vault::VaultError),
    #[error("database failure")]
    Database(#[from] vj_store::StoreError),
    #[error(transparent)]
    Schedule(#[from] vj_schedule::ScheduleError),
    #[error("remote node failure: {0}")]
    Remote(#[from] vj_remote::RemoteError),
    #[error("video failure: {0}")]
    Video(#[from] vj_video::VideoError),
    #[error("library failure: {0}")]
    Library(#[from] vj_library::LibraryError),
    #[error("chromecast failure: {0}")]
    Cast(#[from] vj_chromecast::CastError),
    #[error("dmx output failure: {0}")]
    Dmx(#[from] vj_dmx::DmxError),
    #[error("light failure: {0}")]
    Fixture(#[from] vj_fixture::FixtureError),
    #[error("mesh failure: {0}")]
    Mesh(#[from] vj_mesh::MeshError),
    #[error("transport failure: {0}")]
    Transport(String),
}

pub type ControlResult<T> = Result<T, ControlError>;

impl ControlError {
    #[must_use]
    pub const fn status(&self) -> StatusCode {
        match self {
            Self::Unauthorized => StatusCode::UNAUTHORIZED,
            Self::Forbidden => StatusCode::FORBIDDEN,
            Self::RateLimited | Self::Video(vj_video::VideoError::TooManyJobs) => {
                StatusCode::TOO_MANY_REQUESTS
            }
            Self::NotFound
            | Self::Kernel(KernelError::ModuleNotFound(_))
            | Self::Database(StoreError::NotFound) => StatusCode::NOT_FOUND,
            Self::BadRequest(_)
            | Self::Fixture(_)
            | Self::Remote(vj_remote::RemoteError::Invalid(_))
            | Self::Cast(vj_chromecast::CastError::Invalid(_))
            | Self::Library(vj_library::LibraryError::Invalid(_))
            | Self::Dmx(
                vj_dmx::DmxError::InvalidLength
                | vj_dmx::DmxError::InvalidUniverse
                | vj_dmx::DmxError::InvalidPort,
            )
            | Self::Schedule(_)
            | Self::Kernel(KernelError::InvalidInput { .. } | KernelError::CellOutOfBounds { .. })
            | Self::Database(StoreError::Invalid(_) | StoreError::Kernel(_) | StoreError::Schedule(_)) => {
                StatusCode::BAD_REQUEST
            }
            Self::Library(vj_library::LibraryError::Busy)
            | Self::Dmx(vj_dmx::DmxError::PortBusy)
            | Self::Kernel(KernelError::ModuleAlreadyRegistered(_) | KernelError::InvalidTransition { .. }) => {
                StatusCode::CONFLICT
            }
            Self::Video(vj_video::VideoError::TooLarge) => StatusCode::PAYLOAD_TOO_LARGE,
            Self::Video(vj_video::VideoError::MediaNotFound | vj_video::VideoError::JobNotFound) => {
                StatusCode::NOT_FOUND
            }
            Self::Dmx(vj_dmx::DmxError::PortMissing)
            | Self::Video(vj_video::VideoError::GstreamerMissing | vj_video::VideoError::HelperMissing) => {
                StatusCode::SERVICE_UNAVAILABLE
            }
            Self::Video(vj_video::VideoError::Invalid(_))
            | Self::Mesh(
                vj_mesh::MeshError::InvalidId(_)
                | vj_mesh::MeshError::OutOfRange(_)
                | vj_mesh::MeshError::BrokenChain(_)
                | vj_mesh::MeshError::HashMismatch(_)
                | vj_mesh::MeshError::InvalidUniverseSize(_),
            ) => StatusCode::BAD_REQUEST,
            Self::Kernel(KernelError::ModuleFailure { .. })
            | Self::Remote(_)
            | Self::Cast(_)
            | Self::Library(vj_library::LibraryError::Remote(_))
            | Self::Dmx(vj_dmx::DmxError::Io(_) | vj_dmx::DmxError::Serial(_) | vj_dmx::DmxError::Worker) => {
                StatusCode::BAD_GATEWAY
            }
            Self::Storage(_)
            | Self::Transport(_)
            | Self::Database(_)
            | Self::Library(_)
            | Self::Mesh(vj_mesh::MeshError::Serialization(_))
            | Self::Video(vj_video::VideoError::Io(_)) => StatusCode::INTERNAL_SERVER_ERROR,
        }
    }

    #[must_use]
    pub fn code(&self) -> &'static str {
        match self {
            Self::Unauthorized => "unauthorized",
            Self::Forbidden => "forbidden",
            Self::RateLimited => "rate_limited",
            Self::NotFound | Self::Database(StoreError::NotFound) => "not_found",
            Self::BadRequest(_) => "bad_request",
            Self::Kernel(error) => error.code(),
            Self::Storage(_) => "storage_failure",
            Self::Remote(_) => "remote_node_failure",
            Self::Dmx(vj_dmx::DmxError::PortBusy) => "dmx_port_busy",
            Self::Dmx(vj_dmx::DmxError::PortMissing) => "dmx_port_missing",
            Self::Dmx(_) => "dmx_failure",
            Self::Fixture(_) => "invalid_light",
            Self::Mesh(_) => "mesh_failure",
            Self::Cast(_) => "chromecast_failure",
            Self::Library(_) => "library_failure",
            Self::Video(_) => "video_failure",
            Self::Database(StoreError::Invalid(_)) => "invalid_input",
            Self::Database(_) => "database_failure",
            Self::Schedule(_) => "invalid_schedule",
            Self::Transport(_) => "transport_failure",
        }
    }

    #[must_use]
    pub fn public_message(&self) -> String {
        match self {
            Self::Database(StoreError::Invalid(reason)) => format!("invalid {reason}"),
            Self::Database(StoreError::NotFound) => "resource not found".to_owned(),
            Self::Storage(_)
            | Self::Transport(_)
            | Self::Database(_)
            | Self::Video(vj_video::VideoError::Io(_)) => "internal error".to_owned(),
            Self::Kernel(KernelError::ModuleFailure { .. }) => "module reported a failure".to_owned(),
            other => other.to_string(),
        }
    }
}

impl IntoResponse for ControlError {
    fn into_response(self) -> Response {
        if self.status().is_server_error() {
            tracing::error!(error = %self, "request failed");
        }
        let body = json!({ "code": self.code(), "message": self.public_message() });
        let mut response = (self.status(), Json(body)).into_response();
        if matches!(self, Self::Unauthorized) {
            response
                .headers_mut()
                .insert("www-authenticate", axum::http::HeaderValue::from_static("Bearer"));
        }
        response
    }
}
