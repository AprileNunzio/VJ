use crate::auth::{Principal, Scope};
use crate::error::ControlResult;
use crate::state::ControlState;
use axum::Extension;
use axum::extract::State;
use axum::response::sse::{Event, KeepAlive, Sse};
use futures_util::{Stream, StreamExt};
use std::convert::Infallible;
use tokio_stream::wrappers::BroadcastStream;

pub async fn stream(
    State(state): State<ControlState>,
    Extension(principal): Extension<Principal>,
) -> ControlResult<Sse<impl Stream<Item = Result<Event, Infallible>>>> {
    principal.require(Scope::Read)?;
    let events = BroadcastStream::new(state.events.subscribe()).filter_map(|received| async move {
        let event = received.ok()?;
        Event::default().json_data(&event).ok().map(Ok)
    });
    Ok(Sse::new(events).keep_alive(KeepAlive::default()))
}
