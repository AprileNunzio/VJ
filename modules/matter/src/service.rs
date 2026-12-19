use crate::client::MatterClient;
use crate::error::MatterError;
use vj_kernel::{
    BoxFuture, Commissioned, Commissioner, Identifier, KernelError, KernelResult, PowerController,
};
use zeroize::Zeroizing;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct MatterNode {
    pub node_id: u64,
    pub endpoint_id: u16,
}

pub trait NodeResolver: Send + Sync {
    fn resolve<'a>(&'a self, device: &'a Identifier) -> BoxFuture<'a, Result<MatterNode, MatterError>>;
}

pub struct MatterService {
    client: MatterClient,
    resolver: Box<dyn NodeResolver>,
}

impl std::fmt::Debug for MatterService {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("MatterService").finish_non_exhaustive()
    }
}

impl MatterService {
    #[must_use]
    pub fn new(client: MatterClient, resolver: Box<dyn NodeResolver>) -> Self {
        Self { client, resolver }
    }
}

fn failure(device: &Identifier, error: MatterError) -> KernelError {
    KernelError::ModuleFailure {
        id: device.clone(),
        source: Box::new(error),
    }
}

impl PowerController for MatterService {
    fn set_power<'a>(&'a self, device: &'a Identifier, on: bool) -> BoxFuture<'a, KernelResult<()>> {
        Box::pin(async move {
            let node = self
                .resolver
                .resolve(device)
                .await
                .map_err(|error| failure(device, error))?;
            self.client
                .set_power(node.node_id, node.endpoint_id, on)
                .await
                .map_err(|error| failure(device, error))
        })
    }
}

impl Commissioner for MatterService {
    fn commission(&self, code: Zeroizing<String>) -> BoxFuture<'_, KernelResult<Commissioned>> {
        Box::pin(async move {
            let placeholder = Identifier::parse("matter")?;
            let node_id = self
                .client
                .commission(&code)
                .await
                .map_err(|error| failure(&placeholder, error))?;
            Ok(Commissioned { node_id })
        })
    }
}
