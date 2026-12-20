mod error;
mod fader;
mod fixture;
mod layout;
mod palette;
mod profile;

pub use error::{FixtureError, FixtureResult};
pub use fader::{Fader, Pace};
pub use fixture::{Fixture, Levels};
pub use layout::{PAD_COLUMNS, Pad, Surface, surface_for};
pub use palette::color_levels;
pub use profile::{Channel, Function, PROFILES, Profile, find_profile};
