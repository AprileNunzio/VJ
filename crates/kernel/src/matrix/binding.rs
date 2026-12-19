use crate::error::{KernelError, KernelResult};
use crate::validation::Identifier;
use serde::{Deserialize, Serialize};

const DMX_UNIVERSE_MAX: u16 = 63_999;
const DMX_CHANNEL_MAX: u16 = 512;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "camelCase", deny_unknown_fields)]
pub enum Binding {
    DmxChannel { universe: u16, channel: u16 },
    Cue { cue: Identifier },
    Clip { clip: Identifier },
    Parameter { name: Identifier },
}

impl Binding {
    pub fn validate(&self) -> KernelResult<()> {
        match self {
            Self::DmxChannel { universe, channel } => {
                let valid = *universe <= DMX_UNIVERSE_MAX && (1..=DMX_CHANNEL_MAX).contains(channel);
                valid.then_some(()).ok_or(KernelError::InvalidInput {
                    field: "dmx binding",
                    reason: "universe must be 0-63999 and channel 1-512",
                })
            }
            Self::Cue { .. } | Self::Clip { .. } | Self::Parameter { .. } => Ok(()),
        }
    }
}
