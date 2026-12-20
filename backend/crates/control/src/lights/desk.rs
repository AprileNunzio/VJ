use super::patch::PatchedFixture;
use std::collections::HashMap;
use tokio::sync::Mutex;
use vj_dmx::{DmxFrame, DmxResult, MAX_SLOTS};
use vj_fixture::Levels;
use vj_kernel::Identifier;

type Universe = [u8; MAX_SLOTS];

#[derive(Debug, Default)]
pub struct LightDesk {
    outputs: Mutex<HashMap<Identifier, Universe>>,
}

impl LightDesk {
    pub async fn universe(&self, output: &Identifier) -> Universe {
        let outputs = self.outputs.lock().await;
        outputs.get(output).copied().unwrap_or([0; MAX_SLOTS])
    }

    pub async fn apply(&self, patched: &PatchedFixture, changes: &Levels) -> DmxResult<DmxFrame> {
        let mut outputs = self.outputs.lock().await;
        let universe = outputs.entry(patched.output.clone()).or_insert([0; MAX_SLOTS]);
        patched.fixture.write(changes, universe);
        DmxFrame::new(universe)
    }

    pub async fn write_channel(&self, output: &Identifier, channel: u16, value: u8) -> DmxResult<DmxFrame> {
        let mut outputs = self.outputs.lock().await;
        let universe = outputs.entry(output.clone()).or_insert([0; MAX_SLOTS]);
        if let Some(slot) = universe.get_mut(usize::from(channel).saturating_sub(1)) {
            *slot = value;
        }
        DmxFrame::new(universe)
    }

    pub async fn overwrite(&self, output: &Identifier, frame: &DmxFrame) {
        let mut outputs = self.outputs.lock().await;
        let universe = outputs.entry(output.clone()).or_insert([0; MAX_SLOTS]);
        for (slot, value) in universe.iter_mut().zip(frame.slots()) {
            *slot = *value;
        }
    }

    pub async fn forget(&self, output: &Identifier) {
        self.outputs.lock().await.remove(output);
    }
}
