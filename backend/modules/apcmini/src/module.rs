use crate::runtime::run;
use crate::session::{MidiFailure, open};
use tokio::task::JoinHandle;
use vj_kernel::{
    BoxFuture, Identifier, KernelError, KernelResult, Label, MatrixDimensions, Module, ModuleContext,
    ModuleKind, ModuleManifest,
};

const MODULE_ID: &str = "apc-mini";

#[derive(Debug)]
pub struct ApcMiniModule {
    manifest: ModuleManifest,
    task: Option<JoinHandle<()>>,
}

impl ApcMiniModule {
    pub fn new() -> KernelResult<Self> {
        Ok(Self {
            manifest: ModuleManifest {
                id: Identifier::parse(MODULE_ID)?,
                name: Label::parse("AKAI APC mini")?,
                kind: ModuleKind::Controller,
                version: Label::parse(env!("CARGO_PKG_VERSION"))?,
                matrix: MatrixDimensions::new(8, 8)?,
            },
            task: None,
        })
    }

    fn fail(&self, error: MidiFailure) -> KernelError {
        KernelError::ModuleFailure {
            id: self.manifest.id.clone(),
            source: Box::new(error),
        }
    }
}

impl Module for ApcMiniModule {
    fn manifest(&self) -> &ModuleManifest {
        &self.manifest
    }

    fn start(&mut self, context: ModuleContext) -> BoxFuture<'_, KernelResult<()>> {
        Box::pin(async move {
            let session = open().map_err(|error| self.fail(error))?;
            self.task = Some(tokio::spawn(run(session, context, self.manifest.id.clone())));
            Ok(())
        })
    }

    fn stop(&mut self) -> BoxFuture<'_, KernelResult<()>> {
        Box::pin(async move {
            if let Some(task) = self.task.take() {
                task.abort();
            }
            Ok(())
        })
    }
}
