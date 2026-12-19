use super::scope::Scope;
use crate::error::{ControlError, ControlResult};
use crate::state::ControlState;
use axum::extract::{ConnectInfo, Request, State};
use axum::http::header::AUTHORIZATION;
use axum::middleware::Next;
use axum::response::Response;
use std::net::{IpAddr, Ipv4Addr, SocketAddr};
use vj_kernel::Identifier;

#[derive(Debug, Clone)]
pub struct Principal {
    pub id: Identifier,
    pub scope: Scope,
}

impl Principal {
    pub fn require(&self, required: Scope) -> ControlResult<()> {
        self.scope
            .allows(required)
            .then_some(())
            .ok_or(ControlError::Forbidden)
    }
}

pub async fn authenticate(
    State(state): State<ControlState>,
    mut request: Request,
    next: Next,
) -> Result<Response, ControlError> {
    let peer = request
        .extensions()
        .get::<ConnectInfo<SocketAddr>>()
        .map_or(IpAddr::V4(Ipv4Addr::UNSPECIFIED), |info| info.0.ip());
    if state.limiter.is_blocked(peer) {
        return Err(ControlError::RateLimited);
    }
    let presented = request
        .headers()
        .get(AUTHORIZATION)
        .and_then(|value| value.to_str().ok())
        .and_then(|value| value.strip_prefix("Bearer "))
        .map(str::trim);
    let verified = match presented {
        Some(token) => state.tokens.verify(token).await,
        None => None,
    };
    let Some((id, scope)) = verified else {
        state.limiter.record_failure(peer);
        return Err(ControlError::Unauthorized);
    };
    state.limiter.record_success(peer);
    request.extensions_mut().insert(Principal { id, scope });
    Ok(next.run(request).await)
}
