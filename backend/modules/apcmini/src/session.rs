use crate::event::{ApcEvent, parse_midi};
use crate::led::{Generation, LedColor, encode_pad_led};
use midir::{MidiInput, MidiInputConnection, MidiOutput, MidiOutputConnection};
use std::collections::HashSet;
use tokio::sync::mpsc;
use vj_kernel::{CellAddress, EventBus, Identifier, KernelEvent, Level, Matrix};

const CLIENT_NAME: &str = "vj-apcmini";
const PORT_HINT: &str = "apc";

#[derive(Debug, thiserror::Error)]
#[error("{0}")]
pub struct MidiFailure(pub String);

fn failure(error: impl std::fmt::Display) -> MidiFailure {
    MidiFailure(error.to_string())
}

pub struct Session {
    pub input: MidiInputConnection<()>,
    pub output: MidiOutputConnection,
    pub generation: Generation,
    pub events: mpsc::UnboundedReceiver<ApcEvent>,
}

fn generation_of(name: &str) -> Generation {
    if name.to_ascii_lowercase().contains("mk2") {
        Generation::Mk2
    } else {
        Generation::Mk1
    }
}

pub fn open() -> Result<Session, MidiFailure> {
    let input = MidiInput::new(CLIENT_NAME).map_err(failure)?;
    let output = MidiOutput::new(CLIENT_NAME).map_err(failure)?;
    let in_port = input
        .ports()
        .into_iter()
        .find(|port| {
            input
                .port_name(port)
                .is_ok_and(|name| name.to_ascii_lowercase().contains(PORT_HINT))
        })
        .ok_or_else(|| MidiFailure("no APC mini MIDI input found".into()))?;
    let name = input.port_name(&in_port).map_err(failure)?;
    let out_port = output
        .ports()
        .into_iter()
        .find(|port| output.port_name(port).is_ok_and(|candidate| candidate == name))
        .or_else(|| {
            output.ports().into_iter().find(|port| {
                output
                    .port_name(port)
                    .is_ok_and(|candidate| candidate.to_ascii_lowercase().contains(PORT_HINT))
            })
        })
        .ok_or_else(|| MidiFailure("no APC mini MIDI output found".into()))?;
    let (sender, events) = mpsc::unbounded_channel();
    let input = input
        .connect(
            &in_port,
            "vj-input",
            move |_, message, ()| {
                if let Some(event) = parse_midi(message) {
                    let _ = sender.send(event);
                }
            },
            (),
        )
        .map_err(failure)?;
    let output = output.connect(&out_port, "vj-output").map_err(failure)?;
    Ok(Session {
        input,
        output,
        generation: generation_of(&name),
        events,
    })
}

pub fn light(
    output: &mut MidiOutputConnection,
    generation: Generation,
    row: u8,
    column: u8,
    color: LedColor,
) {
    if let Ok(message) = encode_pad_led(generation, row, column, color)
        && let Err(error) = output.send(&message)
    {
        tracing::debug!(error = %error, "failed to light APC mini pad");
    }
}

pub fn bound_cells(matrix: &Matrix) -> HashSet<(u8, u8)> {
    matrix
        .snapshot()
        .cells
        .into_iter()
        .filter_map(|bound| {
            Some((
                u8::try_from(bound.cell.row).ok()?,
                u8::try_from(bound.cell.column).ok()?,
            ))
        })
        .collect()
}

pub fn publish(events: &EventBus, module: &Identifier, row: u8, column: u8, velocity: u8) {
    if let Ok(level) = Level::new(f32::from(velocity) / 127.0) {
        events.publish(KernelEvent::CellTriggered {
            module: module.clone(),
            cell: CellAddress {
                row: u16::from(row),
                column: u16::from(column),
            },
            level,
        });
    }
}
