use crate::api::{catalog, logs};
use crate::auth::{Principal, Scope};
use crate::error::ControlError;
use crate::state::ControlState;
use axum::body::Body;
use axum::http::{Method, Request};
use serde::Deserialize;
use serde_json::{Value, json};
use tower::ServiceExt;

const MAX_BODY: usize = 64 * 1024;
const MAX_RESPONSE: usize = 1024 * 1024;

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct ApiArgs {
    method: String,
    path: String,
    #[serde(default)]
    body: Option<Value>,
}

fn tool(name: &str, description: &str, properties: &Value, required: &[&str]) -> Value {
    json!({
        "name": name,
        "description": description,
        "inputSchema": {
            "type": "object",
            "properties": properties,
            "required": required,
            "additionalProperties": false
        }
    })
}

pub fn definitions() -> Vec<Value> {
    vec![
        tool(
            "read_logs",
            "Read recent errors and warnings of the engine to analyse faults (admin). Use after to fetch only new entries.",
            &json!({
                "level": { "type": "string", "enum": ["error", "warn", "info"] },
                "after": { "type": "integer", "minimum": 0 },
                "limit": { "type": "integer", "minimum": 1, "maximum": 1000 },
                "contains": { "type": "string" }
            }),
            &[],
        ),
        tool(
            "api_catalog",
            "List every REST endpoint with method, path, required scope and description",
            &json!({}),
            &[],
        ),
        tool(
            "api_request",
            "Call any REST endpoint listed by api_catalog with the caller's own permissions. Path is relative to /api/v1, for example /video/jobs.",
            &json!({
                "method": { "type": "string", "enum": ["GET", "POST", "PUT", "DELETE"] },
                "path": { "type": "string" },
                "body": { "description": "JSON body for POST and PUT" }
            }),
            &["method", "path"],
        ),
    ]
}

fn valid_path(path: &str) -> bool {
    path.starts_with('/')
        && path.len() <= 2048
        && !path.starts_with("/events")
        && !path.contains("..")
        && path
            .bytes()
            .all(|byte| byte.is_ascii_graphic() && !matches!(byte, b'\\' | b'#'))
}

async fn api_request(
    state: &ControlState,
    principal: &Principal,
    args: ApiArgs,
) -> Result<Value, ControlError> {
    let method = match args.method.as_str() {
        "GET" => Method::GET,
        "POST" => Method::POST,
        "PUT" => Method::PUT,
        "DELETE" => Method::DELETE,
        _ => return Err(ControlError::BadRequest("unsupported method")),
    };
    if !valid_path(&args.path) {
        return Err(ControlError::BadRequest("invalid path"));
    }
    let payload = match &args.body {
        Some(value) => {
            serde_json::to_vec(value).map_err(|error| ControlError::Transport(error.to_string()))?
        }
        None => Vec::new(),
    };
    if payload.len() > MAX_BODY {
        return Err(ControlError::BadRequest("body too large"));
    }
    let mut request = Request::builder().method(method).uri(&args.path);
    if args.body.is_some() {
        request = request.header("content-type", "application/json");
    }
    let mut request = request
        .body(Body::from(payload))
        .map_err(|_| ControlError::BadRequest("invalid request"))?;
    request.extensions_mut().insert(principal.clone());
    let response = crate::api::routes()
        .with_state(state.clone())
        .oneshot(request)
        .await
        .map_err(|error| ControlError::Transport(error.to_string()))?;
    let status = response.status().as_u16();
    let bytes = axum::body::to_bytes(response.into_body(), MAX_RESPONSE)
        .await
        .map_err(|error| ControlError::Transport(error.to_string()))?;
    let body = serde_json::from_slice::<Value>(&bytes)
        .unwrap_or_else(|_| Value::String(String::from_utf8_lossy(&bytes).into_owned()));
    Ok(json!({ "status": status, "body": body }))
}

pub async fn call(
    state: &ControlState,
    principal: &Principal,
    name: &str,
    args: Value,
) -> Option<Result<Value, ControlError>> {
    match name {
        "read_logs" => Some(read_logs(state, principal, args)),
        "api_catalog" => Some(principal.require(Scope::Read).and_then(|()| {
            serde_json::to_value(catalog::ENDPOINTS)
                .map_err(|error| ControlError::Transport(error.to_string()))
        })),
        "api_request" => Some(match serde_json::from_value::<ApiArgs>(args) {
            Ok(parsed) => api_request(state, principal, parsed).await,
            Err(_) => Err(ControlError::BadRequest("invalid tool arguments")),
        }),
        _ => None,
    }
}

fn read_logs(state: &ControlState, principal: &Principal, args: Value) -> Result<Value, ControlError> {
    principal.require(Scope::Admin)?;
    let query = serde_json::from_value::<logs::LogQuery>(if args.is_null() { json!({}) } else { args })
        .map_err(|_| ControlError::BadRequest("invalid tool arguments"))?;
    serde_json::to_value(logs::run(state, &query)).map_err(|error| ControlError::Transport(error.to_string()))
}
