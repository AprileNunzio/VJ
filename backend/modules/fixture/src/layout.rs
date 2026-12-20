use crate::error::{FixtureError, FixtureResult};
use crate::fader::Fader;
use crate::fixture::Levels;
use crate::palette::{color_levels, shades};
use crate::profile::{Function, Profile};
use serde::{Deserialize, Serialize};
use std::collections::BTreeSet;
use vj_kernel::{Label, PadColor};

pub const PAD_COLUMNS: u8 = 8;
pub const FADERS: usize = 8;
const MAX_LABEL: usize = 24;
const TOP_ROW: u8 = 7;
const DIMMER_ROW: u8 = 1;
const ACTION_ROW: u8 = 0;
const CENTER: u8 = 128;
const DIMMER_COLOR: PadColor = PadColor::new(255, 176, 64);
const OFF_COLOR: PadColor = PadColor::new(255, 0, 0);
const CENTER_COLOR: PadColor = PadColor::new(0, 255, 64);
const POSITION_COLOR: PadColor = PadColor::new(64, 96, 255);

const POSITIONS: [(u8, u8); 6] = [(43, 64), (86, 64), (128, 64), (128, 192), (170, 64), (213, 64)];

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Pad {
    pub row: u8,
    pub column: u8,
    pub label: String,
    pub color: PadColor,
    pub levels: Levels,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Surface {
    pub faders: Vec<Fader>,
    pub master: Option<Fader>,
    pub pads: Vec<Pad>,
}

impl Surface {
    pub fn validate(&self, profile: &Profile) -> FixtureResult<()> {
        let known = self
            .faders
            .iter()
            .chain(&self.master)
            .map(|fader| &fader.function)
            .chain(self.pads.iter().flat_map(|pad| pad.levels.keys()))
            .all(|function| profile.has(*function));
        if !known {
            return Err(FixtureError::MissingFunction);
        }
        let cells: BTreeSet<_> = self.pads.iter().map(|pad| (pad.row, pad.column)).collect();
        let valid = self.faders.len() <= FADERS
            && self.faders.iter().chain(&self.master).all(Fader::is_coherent)
            && cells.len() == self.pads.len()
            && self.pads.iter().all(|pad| {
                pad.row < PAD_COLUMNS
                    && pad.column < PAD_COLUMNS
                    && pad.label.chars().count() <= MAX_LABEL
                    && Label::parse(&pad.label).is_ok()
            });
        valid.then_some(()).ok_or(FixtureError::InvalidMapping)
    }

    #[must_use]
    pub fn fader(&self, index: u16) -> Option<Fader> {
        if usize::from(index) == FADERS {
            self.master
        } else {
            self.faders.get(usize::from(index)).copied()
        }
    }

    #[must_use]
    pub fn pad(&self, row: u16, column: u16) -> Option<&Pad> {
        self.pads
            .iter()
            .find(|pad| u16::from(pad.row) == row && u16::from(pad.column) == column)
    }
}

#[must_use]
pub fn surface_for(profile: &Profile) -> Surface {
    let mut pads = Vec::new();
    if profile.has(Function::Red) {
        pads.extend(color_pads(profile));
    }
    if profile.has(Function::Dimmer) {
        pads.extend((0..PAD_COLUMNS).map(dimmer_pad));
    }
    let blackout = blackout_pad(profile);
    if !blackout.levels.is_empty() {
        pads.push(blackout);
    }
    if profile.has(Function::Pan) {
        pads.extend(position_pads());
    }
    Surface {
        faders: Fader::defaults_for(profile).into_iter().take(FADERS).collect(),
        master: profile
            .has(Function::Dimmer)
            .then_some(Fader::plain(Function::Dimmer)),
        pads,
    }
}

fn color_pads(profile: &Profile) -> impl Iterator<Item = Pad> {
    let cells = (0..=TOP_ROW)
        .rev()
        .flat_map(|row| (0..PAD_COLUMNS).map(move |column| (row, column)));
    cells.zip(shades()).map(|((row, column), (label, color))| Pad {
        row,
        column,
        label: label.to_owned(),
        color,
        levels: color_levels(profile, color),
    })
}

fn dimmer_pad(column: u8) -> Pad {
    let step = u16::from(column) + 1;
    let share = |peak: u8| {
        let value = u16::from(peak) * step / u16::from(PAD_COLUMNS);
        u8::try_from(value).unwrap_or(peak)
    };
    Pad {
        row: DIMMER_ROW,
        column,
        label: format!("Luce {}%", step * 100 / u16::from(PAD_COLUMNS)),
        color: PadColor::new(
            share(DIMMER_COLOR.red),
            share(DIMMER_COLOR.green),
            share(DIMMER_COLOR.blue),
        ),
        levels: [(Function::Dimmer, share(u8::MAX))].into(),
    }
}

fn position_pads() -> impl Iterator<Item = Pad> {
    let center = ("Centro".to_owned(), CENTER_COLOR, (CENTER, CENTER));
    let others = (1..)
        .zip(POSITIONS)
        .map(|(number, position)| (format!("Pos. {number}"), POSITION_COLOR, position));
    (1..PAD_COLUMNS).zip(std::iter::once(center).chain(others)).map(
        |(column, (label, color, (pan, tilt)))| Pad {
            row: ACTION_ROW,
            column,
            label,
            color,
            levels: [(Function::Pan, pan), (Function::Tilt, tilt)].into(),
        },
    )
}

fn blackout_pad(profile: &Profile) -> Pad {
    let levels = if profile.has(Function::Dimmer) {
        Levels::from([(Function::Dimmer, 0)])
    } else {
        [Function::Red, Function::Green, Function::Blue, Function::White]
            .into_iter()
            .filter(|function| profile.has(*function))
            .map(|function| (function, 0))
            .collect()
    };
    Pad {
        row: ACTION_ROW,
        column: 0,
        label: "Spegni".to_owned(),
        color: OFF_COLOR,
        levels,
    }
}
