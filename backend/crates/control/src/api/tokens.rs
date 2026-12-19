use crate::audit;
use crate::auth::{Principal, Scope, TokenView};
use crate::error::{ControlError, ControlResult};
use crate::state::ControlState;
use axum::extract::{Path, State};
use axum::http::StatusCode;
use axum::{Extension, Json};
use serde::{Deserialize, Serialize};
use vj_kernel::{Identifier, Label};

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct IssueRequest {
    label: Label,
    scope: Scope,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct IssueResponse {
    #[serde(flatten)]
    view: TokenView,
    token: String,
}

pub async fn list(
    State(state): State<ControlState>,
    Extension(principal): Extension<Principal>,
) -> ControlResult<Json<Vec<TokenView>>> {
    principal.require(Scope::Admin)?;
    Ok(Json(state.tokens.list().await))
}

pub async fn issue(
    State(state): State<ControlState>,
    Extension(principal): Extension<Principal>,
    Json(request): Json<IssueRequest>,
) -> ControlResult<(StatusCode, Json<IssueResponse>)> {
    principal.require(Scope::Admin)?;
    let issued = state.tokens.issue(request.label, request.scope).await?;
    audit::record(&state, &principal, "token.issue", issued.view.id.as_str()).await;
    Ok((
        StatusCode::CREATED,
        Json(IssueResponse {
            view: issued.view,
            token: issued.token,
        }),
    ))
}

pub async fn revoke(
    State(state): State<ControlState>,
    Extension(principal): Extension<Principal>,
    Path(id): Path<String>,
) -> ControlResult<StatusCode> {
    principal.require(Scope::Admin)?;
    let id = Identifier::parse(&id)?;
    if id == principal.id {
        return Err(ControlError::BadRequest("a token cannot revoke itself"));
    }
    let removed = state.tokens.revoke(&id).await?;
    audit::record(&state, &principal, "token.revoke", id.as_str()).await;
    removed
        .then_some(StatusCode::NO_CONTENT)
        .ok_or(ControlError::NotFound)
}
