use crate::error::KernelResult;
use crate::module::BoxFuture;
use crate::validation::Identifier;
use zeroize::Zeroizing;

pub trait PowerController: Send + Sync {
    fn set_power<'a>(&'a self, device: &'a Identifier, on: bool) -> BoxFuture<'a, KernelResult<()>>;
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Commissioned {
    pub node_id: u64,
}

pub trait Commissioner: Send + Sync {
    fn commission(&self, code: Zeroizing<String>) -> BoxFuture<'_, KernelResult<Commissioned>>;
}
