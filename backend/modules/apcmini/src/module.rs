use crate::event::ApcEvent;
use crate::led::LedColor;
use crate::session::{MidiFailure, bound_cells, light, open, publish};
use tokio::task::JoinHandle;
use vj_kernel::{
    BoxFuture, Identifier, KernelError, KernelResult, Label, MatrixDimensions, Module, ModuleContext,
    ModuleKind, ModuleManifest,
};

const MODULE_ID: &str = "apc-mini";
const BOUND_COLOR: LedColor = LedColor::Yellow;
const PRESSED_COLOR: LedColor = LedColor::Green;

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
            let mut session = open().map_err(|error| self.fail(error))?;
            let generation = session.generation;
            let id = self.manifest.id.clone();
            let bound = bound_cells(&*context.matrix.read().await);
            for (row, column) in &bound {
                light(&mut session.output, generation, *row, *column, BOUND_COLOR);
            }
            self.task = Some(tokio::spawn(async move {
                let input = session.input;
                let mut output = session.output;
                let mut events = session.events;
                while let Some(event) = events.recv().await {
                    match event {
                        ApcEvent::PadDown {
                            row,
                            column,
                            velocity,
                        } => {
                            light(&mut output, generation, row, column, PRESSED_COLOR);
                            publish(&context.events, &id, row, column, velocity);
                        }
                        ApcEvent::PadUp { row, column } => {
                            let bound = bound_cells(&*context.matrix.read().await);
                            let color = if bound.contains(&(row, column)) {
                                BOUND_COLOR
                            } else {
                                LedColor::Off
                            };
                            light(&mut output, generation, row, column, color);
                        }
                        ApcEvent::Fader { .. } => {}
                    }
                }
                input.close();
            }));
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
