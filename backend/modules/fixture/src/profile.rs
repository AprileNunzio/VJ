use crate::error::{FixtureError, FixtureResult};
use serde::{Deserialize, Serialize};

const SAFE_DIMMER_LIMIT: u8 = 130;
const CENTER: u8 = 128;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Function {
    Pan,
    PanFine,
    Tilt,
    TiltFine,
    Dimmer,
    Red,
    Green,
    Blue,
    White,
    Strobe,
    Speed,
    Macro,
    MacroSpeed,
    Program,
    Reset,
    Channel1,
    Channel2,
    Channel3,
    Channel4,
    Channel5,
    Channel6,
    Channel7,
    Channel8,
    Channel9,
    Channel10,
    Channel11,
    Channel12,
    Channel13,
    Channel14,
    Channel15,
    Channel16,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Channel {
    pub function: Function,
    pub default: u8,
    pub limit: u8,
}

#[derive(Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Profile {
    pub id: &'static str,
    pub name: &'static str,
    pub channels: &'static [Channel],
}

const fn channel(function: Function) -> Channel {
    Channel {
        function,
        default: 0,
        limit: u8::MAX,
    }
}

const fn centered(function: Function) -> Channel {
    Channel {
        function,
        default: CENTER,
        limit: u8::MAX,
    }
}

const SHARED_DIMMER: Channel = Channel {
    function: Function::Dimmer,
    default: 0,
    limit: SAFE_DIMMER_LIMIT,
};

pub const PROFILES: &[Profile] = &[
    Profile {
        id: "mini-moving-head-14",
        name: "Mini LED moving head · 14 canali",
        channels: &[
            centered(Function::Pan),
            channel(Function::PanFine),
            centered(Function::Tilt),
            channel(Function::TiltFine),
            channel(Function::Speed),
            SHARED_DIMMER,
            channel(Function::Red),
            channel(Function::Green),
            channel(Function::Blue),
            channel(Function::White),
            channel(Function::Macro),
            channel(Function::MacroSpeed),
            channel(Function::Program),
            channel(Function::Reset),
        ],
    },
    Profile {
        id: "par-rgb-3",
        name: "PAR LED RGB · 3 canali",
        channels: &[
            channel(Function::Red),
            channel(Function::Green),
            channel(Function::Blue),
        ],
    },
    Profile {
        id: "par-drgb-4",
        name: "PAR LED dimmer + RGB · 4 canali",
        channels: &[
            channel(Function::Dimmer),
            channel(Function::Red),
            channel(Function::Green),
            channel(Function::Blue),
        ],
    },
    Profile {
        id: "par-rgbw-7",
        name: "PAR LED RGBW · 7 canali",
        channels: &[
            channel(Function::Dimmer),
            channel(Function::Red),
            channel(Function::Green),
            channel(Function::Blue),
            channel(Function::White),
            channel(Function::Strobe),
            channel(Function::Macro),
        ],
    },
    Profile {
        id: "dimmer-1",
        name: "Dimmer · 1 canale",
        channels: &[channel(Function::Dimmer)],
    },
    Profile {
        id: "generic-8",
        name: "Generico · 8 canali",
        channels: &[
            channel(Function::Channel1),
            channel(Function::Channel2),
            channel(Function::Channel3),
            channel(Function::Channel4),
            channel(Function::Channel5),
            channel(Function::Channel6),
            channel(Function::Channel7),
            channel(Function::Channel8),
        ],
    },
    Profile {
        id: "generic-16",
        name: "Generico · 16 canali",
        channels: &[
            channel(Function::Channel1),
            channel(Function::Channel2),
            channel(Function::Channel3),
            channel(Function::Channel4),
            channel(Function::Channel5),
            channel(Function::Channel6),
            channel(Function::Channel7),
            channel(Function::Channel8),
            channel(Function::Channel9),
            channel(Function::Channel10),
            channel(Function::Channel11),
            channel(Function::Channel12),
            channel(Function::Channel13),
            channel(Function::Channel14),
            channel(Function::Channel15),
            channel(Function::Channel16),
        ],
    },
];

impl Profile {
    #[must_use]
    pub fn has(&self, function: Function) -> bool {
        self.channels.iter().any(|channel| channel.function == function)
    }
}

pub fn find_profile(id: &str) -> FixtureResult<&'static Profile> {
    PROFILES
        .iter()
        .find(|profile| profile.id == id)
        .ok_or(FixtureError::UnknownProfile)
}
