use serde_json::Value;
use vj_kernel::Identifier;
use vj_matter::{MatterError, MatterNode, NodeResolver};
use vj_schedule::BoxFuture;
use vj_store::Database;

const DEFAULT_ENDPOINT: u16 = 1;
const MATTER_KIND: &str = "matter";

pub struct DatabaseResolver {
    database: Database,
}

impl DatabaseResolver {
    pub fn new(database: Database) -> Self {
        Self { database }
    }
}

fn node_from(config: &Value) -> Option<MatterNode> {
    let node_id = config.get("nodeId")?.as_u64()?;
    let endpoint_id = config
        .get("endpointId")
        .and_then(Value::as_u64)
        .and_then(|value| u16::try_from(value).ok())
        .unwrap_or(DEFAULT_ENDPOINT);
    Some(MatterNode { node_id, endpoint_id })
}

impl NodeResolver for DatabaseResolver {
    fn resolve<'a>(&'a self, device: &'a Identifier) -> BoxFuture<'a, Result<MatterNode, MatterError>> {
        Box::pin(async move {
            let record = self
                .database
                .get_device(device)
                .await
                .ok()
                .flatten()
                .ok_or(MatterError::UnknownDevice)?;
            if record.kind.as_str() != MATTER_KIND {
                return Err(MatterError::UnknownDevice);
            }
            node_from(&record.config).ok_or(MatterError::UnknownDevice)
        })
    }
}
