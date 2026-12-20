use crate::fixture::Levels;
use crate::profile::{Function, Profile};
use serde::{Deserialize, Serialize};

const SLOW_SPEED: u8 = 200;
const FAST_SPEED: u8 = 0;

const MOTION: [Fader; 4] = [
    Fader::paced(Function::Pan, Pace::Slow),
    Fader::paced(Function::Pan, Pace::Fast),
    Fader::paced(Function::Tilt, Pace::Slow),
    Fader::paced(Function::Tilt, Pace::Fast),
];

const ORDER: [Function; 18] = [
    Function::Pan,
    Function::Tilt,
    Function::Red,
    Function::Green,
    Function::Blue,
    Function::White,
    Function::Strobe,
    Function::Speed,
    Function::Macro,
    Function::MacroSpeed,
    Function::Channel1,
    Function::Channel2,
    Function::Channel3,
    Function::Channel4,
    Function::Channel5,
    Function::Channel6,
    Function::Channel7,
    Function::Channel8,
];

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Pace {
    Slow,
    Fast,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Fader {
    pub function: Function,
    #[serde(default)]
    pub pace: Option<Pace>,
}

const fn moves(function: Function) -> bool {
    matches!(function, Function::Pan | Function::Tilt)
}

impl Fader {
    #[must_use]
    pub const fn plain(function: Function) -> Self {
        Self { function, pace: None }
    }

    #[must_use]
    pub const fn paced(function: Function, pace: Pace) -> Self {
        Self {
            function,
            pace: Some(pace),
        }
    }

    #[must_use]
    pub const fn is_coherent(&self) -> bool {
        self.pace.is_none() || moves(self.function)
    }

    #[must_use]
    pub fn levels(&self, profile: &Profile, value: u8) -> Levels {
        let mut levels = Levels::from([(self.function, value)]);
        if let Some(pace) = self.pace
            && profile.has(Function::Speed)
        {
            let speed = match pace {
                Pace::Slow => SLOW_SPEED,
                Pace::Fast => FAST_SPEED,
            };
            levels.insert(Function::Speed, speed);
        }
        levels
    }

    #[must_use]
    pub fn defaults_for(profile: &Profile) -> Vec<Self> {
        let paced = profile.has(Function::Pan) && profile.has(Function::Speed);
        let motion = MOTION.into_iter().filter(|_| paced);
        let others = ORDER
            .into_iter()
            .filter(|function| profile.has(*function) && !(paced && moves(*function)))
            .map(Self::plain);
        motion.chain(others).collect()
    }
}
