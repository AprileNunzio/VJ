use crate::fixture::Levels;
use crate::profile::{Function, Profile};
use vj_kernel::PadColor;

const HUE_STEP: u16 = 15;
const WIDE_STEP: u16 = 45;
const PASTEL_FLOOR: u8 = 110;
const DEEP_PEAK: u8 = 70;

const HUES: [&str; 24] = [
    "Rosso",
    "Vermiglio",
    "Arancio",
    "Ambra",
    "Giallo",
    "Cedro",
    "Lime",
    "Prato",
    "Verde",
    "Smeraldo",
    "Menta",
    "Turchese",
    "Ciano",
    "Celeste",
    "Azzurro",
    "Cobalto",
    "Blu",
    "Indaco",
    "Viola",
    "Porpora",
    "Magenta",
    "Fucsia",
    "Rosa",
    "Cremisi",
];

const PASTELS: [&str; 8] = [
    "Corallo",
    "Pesca",
    "Pistacchio",
    "Giada",
    "Acqua",
    "Pervinca",
    "Lilla",
    "Confetto",
];

const DEEPS: [&str; 8] = [
    "Granata", "Bronzo", "Muschio", "Bosco", "Petrolio", "Notte", "Prugna", "Vino",
];

const WHITES: [(&str, PadColor); 8] = [
    ("Candela", PadColor::new(255, 147, 41)),
    ("Caldo", PadColor::new(255, 197, 143)),
    ("Soffuso", PadColor::new(255, 214, 170)),
    ("Naturale", PadColor::new(255, 241, 224)),
    ("Bianco", PadColor::WHITE),
    ("Giorno", PadColor::new(225, 235, 255)),
    ("Freddo", PadColor::new(201, 226, 255)),
    ("Ghiaccio", PadColor::new(160, 200, 255)),
];

pub fn shades() -> impl Iterator<Item = (&'static str, PadColor)> {
    ring(&HUES, HUE_STEP, 0, u8::MAX)
        .chain(ring(&PASTELS, WIDE_STEP, PASTEL_FLOOR, u8::MAX))
        .chain(ring(&DEEPS, WIDE_STEP, 0, DEEP_PEAK))
        .chain(WHITES)
}

fn ring(
    names: &'static [&'static str],
    step: u16,
    low: u8,
    high: u8,
) -> impl Iterator<Item = (&'static str, PadColor)> {
    (0..360)
        .step_by(usize::from(step))
        .zip(names)
        .map(move |(degrees, name)| (*name, tone(degrees, low, high)))
}

fn tone(degrees: u16, low: u8, high: u8) -> PadColor {
    let component = |offset: u16| {
        let angle = (degrees + offset) % 360;
        let weight = match angle {
            0..=60 | 300.. => 60,
            61..=120 => 120 - angle,
            121..=240 => 0,
            241..=299 => angle - 240,
        };
        let value = u16::from(low) + u16::from(high - low) * weight / 60;
        u8::try_from(value).unwrap_or(u8::MAX)
    };
    PadColor::new(component(0), component(240), component(120))
}

#[must_use]
pub fn color_levels(profile: &Profile, color: PadColor) -> Levels {
    let PadColor { red, green, blue } = color;
    let white = if profile.has(Function::White) {
        red.min(green).min(blue)
    } else {
        0
    };
    [
        (Function::Red, red - white),
        (Function::Green, green - white),
        (Function::Blue, blue - white),
        (Function::White, white),
        (Function::Dimmer, u8::MAX),
    ]
    .into_iter()
    .filter(|(function, _)| profile.has(*function))
    .collect()
}
