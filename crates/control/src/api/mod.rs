mod events;
mod modules;
mod tokens;

use crate::state::ControlState;
use axum::Router;
use axum::routing::{delete, get, post};

pub fn routes() -> Router<ControlState> {
    Router::new()
        .route("/system", get(modules::system))
        .route("/modules", get(modules::list))
        .route("/modules/{id}/start", post(modules::start))
        .route("/modules/{id}/stop", post(modules::stop))
        .route("/modules/{id}/matrix", get(modules::matrix))
        .route(
            "/modules/{id}/matrix/{row}/{column}",
            axum::routing::put(modules::bind).delete(modules::unbind),
        )
        .route("/events", get(events::stream))
        .route("/tokens", get(tokens::list).post(tokens::issue))
        .route("/tokens/{id}", delete(tokens::revoke))
}
