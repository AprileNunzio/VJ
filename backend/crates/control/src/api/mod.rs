mod cast;
pub mod catalog;
mod devices;
mod diagnostics;
mod dmx;
mod events;
mod fixtures;
mod hardware;
mod library;
pub mod logs;
mod mappings;
pub mod mesh;
pub mod mesh_p2p;
mod mesh_peers;
mod modules;
mod nodes;
mod schedules;
mod session;
mod settings;
mod tokens;
mod updates;
mod video;
pub mod wifi;
mod zones;

use crate::state::ControlState;
use axum::Router;
use axum::routing::{delete, get, post};

pub use session::login;

pub fn routes() -> Router<ControlState> {
    Router::new()
        .route("/system", get(modules::system))
        .route("/diagnostics", get(diagnostics::summary))
        .route("/catalog", get(catalog::list))
        .route("/logs", get(logs::list))
        .route("/modules", get(modules::list))
        .route("/modules/{id}/start", post(modules::start))
        .route("/modules/{id}/stop", post(modules::stop))
        .route("/modules/{id}/matrix", get(modules::matrix))
        .route(
            "/modules/{id}/matrix/{row}/{column}",
            axum::routing::put(modules::bind).delete(modules::unbind),
        )
        .route("/events", get(events::stream))
        .route("/devices", get(devices::list))
        .route("/devices/matter/commission", post(devices::commission))
        .route(
            "/devices/{id}",
            axum::routing::put(devices::put).delete(devices::delete),
        )
        .route("/devices/{id}/power", post(devices::power))
        .route("/video/media", get(video::media_list))
        .route(
            "/video/media/{name}",
            get(video::media_read)
                .put(video::media_upload)
                .layer(axum::extract::DefaultBodyLimit::max(video::MAX_UPLOAD_BYTES))
                .delete(video::media_delete),
        )
        .route("/video/jobs", get(video::jobs))
        .route(
            "/video/jobs/{id}",
            axum::routing::put(video::start).delete(video::stop),
        )
        .route("/video/jobs/{id}/mixer", post(video::mixer_command))
        .route("/video/jobs/{id}/preview", get(video::mixer_preview))
        .route("/dmx/{id}/frame", post(dmx::frame))
        .route("/dmx/{id}/merge", post(dmx::merge))
        .route("/updates/check", get(updates::check))
        .route("/fixtures", get(fixtures::list))
        .route("/fixtures/profiles", get(fixtures::profiles))
        .route("/fixtures/surface", get(fixtures::surface))
        .route("/fixtures/selection", axum::routing::put(fixtures::select))
        .route("/fixtures/{id}/levels", post(fixtures::levels))
        .route("/mappings", get(mappings::list))
        .route("/mappings/selection", axum::routing::put(mappings::select))
        .route(
            "/mappings/{id}",
            axum::routing::put(mappings::put).delete(mappings::delete),
        )
        .route("/hardware", get(hardware::list))
        .route("/displays", get(hardware::displays))
        .route("/library/items", get(library::items))
        .route("/library/items/{name}", axum::routing::delete(library::remove))
        .route("/library/import", get(library::status).post(library::import))
        .route("/cast/play", post(cast::play))
        .route("/cast/stop", post(cast::stop))
        .route("/nodes", get(nodes::list))
        .route("/nodes/probe", post(nodes::probe))
        .route(
            "/nodes/{id}",
            axum::routing::put(nodes::put).delete(nodes::delete),
        )
        .route("/nodes/{id}/proxy/{*path}", axum::routing::any(nodes::proxy))
        .route("/zones", get(zones::list).put(zones::replace))
        .route("/zones/{id}/command", post(zones::command))
        .route("/schedules", get(schedules::list))
        .route(
            "/schedules/{id}",
            axum::routing::put(schedules::put).delete(schedules::delete),
        )
        .route("/settings", get(settings::list))
        .route(
            "/settings/{key}",
            get(settings::get).put(settings::put).delete(settings::delete),
        )
        .route("/audit", get(settings::audit_log))
        .route("/auth/password", get(session::status).put(session::change))
        .route("/tokens", get(tokens::list).post(tokens::issue))
        .route("/tokens/{id}", delete(tokens::revoke))
        .route("/mesh/state", get(mesh::state_view))
        .route("/mesh/ledger", get(mesh::ledger))
        .route("/mesh/ops", post(mesh::append_op))
        .route("/mesh/merge", post(mesh::merge))
        .route("/mesh/blackout", post(mesh::blackout))
        .route("/mesh/sync", post(mesh::sync_peers))
        .route("/mesh/discovered", get(mesh_peers::list_discovered))
        .route("/mesh/discovered/{id}/accept", post(mesh_peers::accept_peer))
        .route("/mesh/discovered/{id}/reject", post(mesh_peers::reject_peer))
        .route("/mesh/pairing-info", get(mesh_p2p::pairing_info))
        .route("/mesh/media-index", get(mesh_p2p::media_index))
        .route("/mesh/media-sync", post(mesh_p2p::sync_media_now))
        .route("/mesh/trigger", post(mesh_p2p::trigger_scene))
        .route("/wifi/status", get(wifi::status))
        .route("/wifi/scan", get(wifi::scan))
        .route("/wifi/config", axum::routing::put(wifi::put_config))
        .route("/wifi/connect", post(wifi::connect))
        .route("/wifi/apply", post(wifi::apply))
        .route("/wifi/profiles/{id}", delete(wifi::delete_profile))
}
