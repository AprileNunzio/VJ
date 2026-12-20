use crate::error::{FixtureError, FixtureResult};
use crate::profile::{Channel, Function, Profile};
use serde::Serialize;
use std::collections::BTreeMap;

const UNIVERSE_SIZE: usize = 512;

pub type Levels = BTreeMap<Function, u8>;

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Fixture {
    pub address: u16,
    pub profile: &'static Profile,
}

impl Fixture {
    pub fn new(profile: &'static Profile, address: u16) -> FixtureResult<Self> {
        let start = usize::from(address);
        let fits = start >= 1 && start + profile.channels.len() - 1 <= UNIVERSE_SIZE;
        fits.then_some(Self { address, profile })
            .ok_or(FixtureError::AddressOutOfRange)
    }

    pub fn ensure_functions(&self, changes: &Levels) -> FixtureResult<()> {
        changes
            .keys()
            .all(|function| self.profile.has(*function))
            .then_some(())
            .ok_or(FixtureError::MissingFunction)
    }

    #[must_use]
    pub fn read(&self, universe: &[u8]) -> Levels {
        self.profile
            .channels
            .iter()
            .zip(self.slots(universe))
            .map(|(channel, value)| (channel.function, level_of(*channel, value)))
            .collect()
    }

    pub fn write(&self, changes: &Levels, universe: &mut [u8]) {
        let untouched = self.slots(universe).all(|value| value == 0);
        let start = usize::from(self.address).saturating_sub(1);
        for (slot, channel) in universe.iter_mut().skip(start).zip(self.profile.channels) {
            if let Some(level) = changes.get(&channel.function) {
                *slot = output_of(*channel, *level);
            } else if untouched {
                *slot = channel.default;
            }
        }
    }

    pub fn slots<'a>(&self, universe: &'a [u8]) -> impl Iterator<Item = u8> + use<'a> {
        universe
            .iter()
            .skip(usize::from(self.address).saturating_sub(1))
            .take(self.profile.channels.len())
            .copied()
    }
}

fn output_of(channel: Channel, level: u8) -> u8 {
    let scaled = u16::from(level) * u16::from(channel.limit) / u16::from(u8::MAX);
    u8::try_from(scaled).unwrap_or(channel.limit)
}

fn level_of(channel: Channel, value: u8) -> u8 {
    let scaled = u16::from(value) * u16::from(u8::MAX) / u16::from(channel.limit.max(1));
    u8::try_from(scaled).unwrap_or(u8::MAX)
}
