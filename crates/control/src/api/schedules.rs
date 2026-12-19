use crate::audit;
use crate::auth::{Principal, Scope};
use crate::error::{ControlError, ControlResult};
use crate::state::ControlState;
use axum::extract::{Path, State};
use axum::http::StatusCode;
use axum::{Extension, Json};
use serde::Serialize;
use vj_kernel::Identifier;
use vj_schedule::Schedule;

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ScheduleView {
    #[serde(flatten)]
    schedule: Schedule,
    last_run: Option<String>,
    next_run: Option<String>,
}

pub async fn list(
    State(state): State<ControlState>,
    Extension(principal): Extension<Principal>,
) -> ControlResult<Json<Vec<ScheduleView>>> {
    principal.require(Scope::Read)?;
    let now = jiff::Timestamp::now();
    let views = state
        .database
        .list_schedules()
        .await?
        .into_iter()
        .map(|entry| {
            let next_run = entry
                .schedule
                .recurrence
                .next_after(now)
                .ok()
                .flatten()
                .map(|at| at.to_string());
            ScheduleView {
                schedule: entry.schedule,
                last_run: entry.last_run.map(|at| at.to_string()),
                next_run,
            }
        })
        .collect();
    Ok(Json(views))
}

pub async fn put(
    State(state): State<ControlState>,
    Extension(principal): Extension<Principal>,
    Path(id): Path<String>,
    Json(schedule): Json<Schedule>,
) -> ControlResult<StatusCode> {
    principal.require(Scope::Control)?;
    if Identifier::parse(&id)? != schedule.id {
        return Err(ControlError::BadRequest("path and body identifiers differ"));
    }
    state.database.save_schedule(schedule).await?;
    state.schedule_changed.notify_one();
    audit::record(&state, &principal, "schedule.save", &id).await;
    Ok(StatusCode::NO_CONTENT)
}

pub async fn delete(
    State(state): State<ControlState>,
    Extension(principal): Extension<Principal>,
    Path(id): Path<String>,
) -> ControlResult<StatusCode> {
    principal.require(Scope::Control)?;
    let removed = state.database.delete_schedule(&Identifier::parse(&id)?).await?;
    if !removed {
        return Err(ControlError::NotFound);
    }
    state.schedule_changed.notify_one();
    audit::record(&state, &principal, "schedule.delete", &id).await;
    Ok(StatusCode::NO_CONTENT)
}
