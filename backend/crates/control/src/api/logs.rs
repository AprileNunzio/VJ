use crate::auth::{Principal, Scope};
use crate::error::ControlResult;
use crate::logs::LogEntry;
use crate::state::ControlState;
use axum::extract::{Query, State};
use axum::{Extension, Json};
use serde::Deserialize;

const DEFAULT_LIMIT: usize = 200;
const MAX_LIMIT: usize = 1000;

#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct LogQuery {
    pub level: Option<String>,
    pub after: Option<u64>,
    pub limit: Option<usize>,
    pub contains: Option<String>,
}

#[must_use]
pub fn run(state: &ControlState, query: &LogQuery) -> Vec<LogEntry> {
    let level = query
        .level
        .as_deref()
        .filter(|level| matches!(*level, "error" | "warn" | "info"))
        .unwrap_or("warn");
    let contains = query
        .contains
        .as_deref()
        .filter(|text| !text.is_empty() && text.len() <= 100);
    state.logs.query(
        level,
        query.after.unwrap_or(0),
        query.limit.unwrap_or(DEFAULT_LIMIT).clamp(1, MAX_LIMIT),
        contains,
    )
}

pub async fn list(
    State(state): State<ControlState>,
    Extension(principal): Extension<Principal>,
    Query(query): Query<LogQuery>,
) -> ControlResult<Json<Vec<LogEntry>>> {
    principal.require(Scope::Admin)?;
    Ok(Json(run(&state, &query)))
}
