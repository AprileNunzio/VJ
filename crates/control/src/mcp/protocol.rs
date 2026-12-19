use super::tools;
use crate::auth::Principal;
use crate::state::ControlState;
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};

const SUPPORTED_VERSION: &str = "2025-06-18";

pub const INVALID_PARAMS: i32 = -32602;
pub const METHOD_NOT_FOUND: i32 = -32601;
const INVALID_REQUEST: i32 = -32600;

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct RpcRequest {
    jsonrpc: String,
    id: Option<Value>,
    method: String,
    #[serde(default)]
    params: Value,
}

#[derive(Debug, Serialize)]
pub struct RpcResponse {
    jsonrpc: &'static str,
    id: Value,
    #[serde(skip_serializing_if = "Option::is_none")]
    result: Option<Value>,
    #[serde(skip_serializing_if = "Option::is_none")]
    error: Option<RpcError>,
}

#[derive(Debug, Serialize)]
struct RpcError {
    code: i32,
    message: String,
}

impl RpcResponse {
    fn ok(id: Value, result: Value) -> Self {
        Self {
            jsonrpc: "2.0",
            id,
            result: Some(result),
            error: None,
        }
    }

    pub fn fail(id: Value, code: i32, message: impl Into<String>) -> Self {
        Self {
            jsonrpc: "2.0",
            id,
            result: None,
            error: Some(RpcError {
                code,
                message: message.into(),
            }),
        }
    }
}

pub async fn dispatch(
    state: &ControlState,
    principal: &Principal,
    request: RpcRequest,
) -> Option<RpcResponse> {
    let id = request.id?;
    if request.jsonrpc != "2.0" {
        return Some(RpcResponse::fail(id, INVALID_REQUEST, "jsonrpc must be 2.0"));
    }
    let outcome = match request.method.as_str() {
        "initialize" => Ok(initialize()),
        "ping" => Ok(json!({})),
        "tools/list" => Ok(tools::list()),
        "tools/call" => tools::call(state, principal, request.params).await,
        _ => Err((METHOD_NOT_FOUND, "method not found".to_owned())),
    };
    Some(match outcome {
        Ok(result) => RpcResponse::ok(id, result),
        Err((code, message)) => RpcResponse::fail(id, code, message),
    })
}

fn initialize() -> Value {
    json!({
        "protocolVersion": SUPPORTED_VERSION,
        "capabilities": { "tools": { "listChanged": false } },
        "serverInfo": { "name": "vj", "version": env!("CARGO_PKG_VERSION") },
        "instructions": "Control VJ modules: list them, start or stop them, and edit their independent matrices."
    })
}
