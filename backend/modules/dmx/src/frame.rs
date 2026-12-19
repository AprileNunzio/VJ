use crate::error::{DmxError, DmxResult};

pub const MAX_SLOTS: usize = 512;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct DmxFrame {
    slots: Vec<u8>,
}

impl DmxFrame {
    pub fn new(slots: &[u8]) -> DmxResult<Self> {
        if slots.is_empty() || slots.len() > MAX_SLOTS {
            return Err(DmxError::InvalidLength);
        }
        Ok(Self {
            slots: slots.to_vec(),
        })
    }

    #[must_use]
    pub fn slots(&self) -> &[u8] {
        &self.slots
    }

    #[must_use]
    pub fn padded_slots(&self) -> Vec<u8> {
        let mut padded = self.slots.clone();
        if padded.len() % 2 == 1 {
            padded.push(0);
        }
        padded
    }
}
