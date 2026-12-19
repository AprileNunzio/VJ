use super::protocol::{INVALID_PARAMS, METHOD_NOT_FOUND};
use crate::auth::Principal;
use crate::error::ControlError;
use crate::ops;
use crate::state::ControlState;
use serde::Deserialize;
use serde_json::{Value, json};
use vj_kernel::{Binding, CellAddress};

pub type ToolFailure = (i32, String);

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct CallParams {
    name: String,
    #[serde(default)]
    arguments: Value,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct ModuleArgs {
    module: String,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
struct ZoneArgs {
    zone: String,
    command: vj_kernel::ZoneCommand,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
struct PowerArgs {
    device: String,
    on: bool,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct CellArgs {
    module: String,
    row: u16,
    column: u16,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct BindArgs {
    module: String,
    row: u16,
    column: u16,
    binding: Binding,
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

pub fn list() -> Value {
    let module = json!({ "module": { "type": "string", "description": "Module identifier" } });
    let cell = json!({
        "module": { "type": "string" },
        "row": { "type": "integer", "minimum": 0 },
        "column": { "type": "integer", "minimum": 0 }
    });
    let bind = json!({
        "module": { "type": "string" },
        "row": { "type": "integer", "minimum": 0 },
        "column": { "type": "integer", "minimum": 0 },
        "binding": {
            "type": "object",
            "description": "kind is one of dmxChannel (universe, channel), cue (cue), clip (clip), parameter (name)"
        }
    });
    let zone = json!({
        "zone": { "type": "string" },
        "command": { "type": "object", "description": "kind is play, pause, next, previous or setAudio (with enabled)" }
    });
    let power = json!({ "device": { "type": "string" }, "on": { "type": "boolean" } });
    let mut tools = vec![
        tool(
            "list_modules",
            "List every module with its state and matrix size",
            &json!({}),
            &[],
        ),
        tool("start_module", "Start a module", &module, &["module"]),
        tool("stop_module", "Stop a module", &module, &["module"]),
        tool("get_matrix", "Read the matrix of a module", &module, &["module"]),
        tool(
            "bind_cell",
            "Bind a matrix cell of a module",
            &bind,
            &["module", "row", "column", "binding"],
        ),
        tool(
            "unbind_cell",
            "Clear a matrix cell of a module",
            &cell,
            &["module", "row", "column"],
        ),
        tool(
            "list_devices",
            "List registered devices such as Matter projectors",
            &json!({}),
            &[],
        ),
        tool(
            "set_device_power",
            "Switch a device on or off",
            &power,
            &["device", "on"],
        ),
        tool(
            "list_schedules",
            "List automatic start schedules",
            &json!({}),
            &[],
        ),
        tool(
            "list_zones",
            "List mapper zones with their playlists",
            &json!({}),
            &[],
        ),
        tool(
            "zone_command",
            "Send play, pause, next, previous or setAudio to a zone",
            &zone,
            &["zone", "command"],
        ),
    ];
    tools.extend(super::extra::definitions());
    json!({ "tools": tools })
}

fn arguments<T: for<'de> Deserialize<'de>>(value: Value) -> Result<T, ToolFailure> {
    serde_json::from_value(value).map_err(|_| (INVALID_PARAMS, "invalid tool arguments".to_owned()))
}

fn text_result(outcome: Result<Value, ControlError>) -> Value {
    match outcome {
        Ok(value) => json!({ "content": [{ "type": "text", "text": value.to_string() }], "isError": false }),
        Err(error) => {
            json!({ "content": [{ "type": "text", "text": error.public_message() }], "isError": true })
        }
    }
}

fn to_json<T: serde::Serialize>(value: &T) -> Result<Value, ControlError> {
    serde_json::to_value(value).map_err(|error| ControlError::Transport(error.to_string()))
}

pub async fn call(state: &ControlState, principal: &Principal, params: Value) -> Result<Value, ToolFailure> {
    let CallParams {
        name,
        arguments: args,
    } = arguments(params)?;
    let outcome = match name.as_str() {
        "list_modules" => ops::list_modules(state, principal)
            .await
            .and_then(|modules| to_json(&modules)),
        "start_module" => {
            let ModuleArgs { module } = arguments(args)?;
            ops::start_module(state, principal, &module)
                .await
                .map(|()| json!({ "ok": true }))
        }
        "stop_module" => {
            let ModuleArgs { module } = arguments(args)?;
            ops::stop_module(state, principal, &module)
                .await
                .map(|()| json!({ "ok": true }))
        }
        "get_matrix" => {
            let ModuleArgs { module } = arguments(args)?;
            ops::get_matrix(state, principal, &module)
                .await
                .and_then(|matrix| to_json(&matrix))
        }
        "bind_cell" => {
            let BindArgs {
                module,
                row,
                column,
                binding,
            } = arguments(args)?;
            ops::bind_cell(state, principal, &module, CellAddress { row, column }, binding)
                .await
                .and_then(|previous| to_json(&previous))
        }
        "unbind_cell" => {
            let CellArgs { module, row, column } = arguments(args)?;
            ops::unbind_cell(state, principal, &module, CellAddress { row, column })
                .await
                .and_then(|previous| to_json(&previous))
        }
        "list_devices" => ops::list_devices(state, principal)
            .await
            .and_then(|devices| to_json(&devices)),
        "list_schedules" => ops::list_schedules(state, principal)
            .await
            .and_then(|items| to_json(&items)),
        "list_zones" => ops::list_zones(state, principal)
            .await
            .and_then(|zones| to_json(&zones)),
        "zone_command" => {
            let ZoneArgs { zone, command } = arguments(args)?;
            ops::zone_command(state, principal, &zone, command)
                .await
                .map(|()| json!({ "ok": true }))
        }
        "set_device_power" => {
            let PowerArgs { device, on } = arguments(args)?;
            ops::set_device_power(state, principal, &device, on)
                .await
                .map(|()| json!({ "ok": true }))
        }
        other => match super::extra::call(state, principal, other, args).await {
            Some(result) => result,
            None => return Err((METHOD_NOT_FOUND, "unknown tool".to_owned())),
        },
    };
    Ok(text_result(outcome))
}
