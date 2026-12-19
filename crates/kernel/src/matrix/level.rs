use crate::error::{KernelError, KernelResult};
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, PartialOrd, Serialize, Deserialize)]
#[serde(try_from = "f32", into = "f32")]
pub struct Level(f32);

impl Level {
    pub const OFF: Self = Self(0.0);
    pub const FULL: Self = Self(1.0);

    pub fn new(value: f32) -> KernelResult<Self> {
        (value.is_finite() && (0.0..=1.0).contains(&value))
            .then_some(Self(value))
            .ok_or(KernelError::InvalidInput {
                field: "level",
                reason: "must be a finite value within 0.0-1.0",
            })
    }

    #[must_use]
    pub const fn value(self) -> f32 {
        self.0
    }

    #[must_use]
    #[expect(
        clippy::cast_possible_truncation,
        clippy::cast_sign_loss,
        reason = "Level is validated to 0.0-1.0 so the product fits in u8"
    )]
    pub fn to_dmx(self) -> u8 {
        (self.0 * f32::from(u8::MAX)).round() as u8
    }
}

impl TryFrom<f32> for Level {
    type Error = KernelError;

    fn try_from(value: f32) -> KernelResult<Self> {
        Self::new(value)
    }
}

impl From<Level> for f32 {
    fn from(value: Level) -> Self {
        value.0
    }
}
