use crate::auth::Principal;
use crate::state::ControlState;

pub async fn record(state: &ControlState, principal: &Principal, action: &str, detail: &str) {
    if let Err(error) = state.database.audit(principal.id.as_str(), action, detail).await {
        tracing::error!(error = %error, "audit entry could not be written");
    }
}
