use serde::{Deserialize, Serialize};
use serde_json::{Value, json};

pub const ON_OFF_CLUSTER: u32 = 6;

#[derive(Debug, Serialize)]
pub struct Request {
    pub message_id: String,
    pub command: &'static str,
    pub args: Value,
}

impl Request {
    pub fn device_command(message_id: String, node_id: u64, endpoint_id: u16, command: &'static str) -> Self {
        Self {
            message_id,
            command: "device_command",
            args: json!({
                "node_id": node_id,
                "endpoint_id": endpoint_id,
                "cluster_id": ON_OFF_CLUSTER,
                "command_name": command,
                "payload": {}
            }),
        }
    }

    pub fn commission(message_id: String, code: &str) -> Self {
        Self {
            message_id,
            command: "commission_with_code",
            args: json!({ "code": code, "network_only": true }),
        }
    }
}

#[derive(Debug, Deserialize)]
pub struct Response {
    #[serde(default)]
    pub message_id: Option<String>,
    #[serde(default)]
    pub result: Option<Value>,
    #[serde(default)]
    pub error_code: Option<i64>,
    #[serde(default)]
    pub details: Option<String>,
}
