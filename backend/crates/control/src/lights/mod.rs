mod desk;
pub mod mapping;
mod patch;

pub use desk::LightDesk;
pub use patch::{FIXTURES_KEY, PatchedFixture};

use crate::dmx_output::{DMX_KIND, send_frame, universe_of};
use crate::error::{ControlError, ControlResult};
use crate::state::ControlState;
use vj_dmx::DmxFrame;
use vj_fixture::{Levels, Surface};
use vj_kernel::{CellAddress, Identifier, KernelEvent, PadLight};
use vj_store::DeviceRecord;

const SELECTED_KEY: &str = "lights.selected";

pub async fn fixtures(state: &ControlState) -> ControlResult<Vec<PatchedFixture>> {
    let key = Identifier::parse(FIXTURES_KEY)?;
    Ok(patch::parse_all(state.database.get_setting(&key).await?))
}

pub async fn find(state: &ControlState, id: &Identifier) -> ControlResult<PatchedFixture> {
    fixtures(state)
        .await?
        .into_iter()
        .find(|patched| &patched.id == id)
        .ok_or(ControlError::NotFound)
}

pub async fn selected(state: &ControlState) -> ControlResult<Option<PatchedFixture>> {
    let stored = state
        .database
        .get_setting(&Identifier::parse(SELECTED_KEY)?)
        .await?;
    let mut available = fixtures(state).await?;
    let position = stored
        .as_ref()
        .and_then(serde_json::Value::as_str)
        .and_then(|id| available.iter().position(|fixture| fixture.id.as_str() == id))
        .unwrap_or(0);
    Ok((position < available.len()).then(|| available.swap_remove(position)))
}

pub async fn select(state: &ControlState, id: &Identifier) -> ControlResult<()> {
    let fixture = find(state, id).await?;
    state
        .database
        .set_setting(
            &Identifier::parse(SELECTED_KEY)?,
            &serde_json::Value::String(fixture.id.to_string()),
        )
        .await?;
    publish_surface(state).await
}

pub async fn surface(state: &ControlState) -> ControlResult<Surface> {
    match selected(state).await? {
        Some(patched) => mapping::surface_of(state, &patched).await,
        None => Ok(Surface::default()),
    }
}

pub async fn publish_surface(state: &ControlState) -> ControlResult<()> {
    let fixture = selected(state).await?.map(|patched| patched.id);
    let lights = surface(state)
        .await?
        .pads
        .iter()
        .map(|pad| PadLight {
            cell: CellAddress {
                row: u16::from(pad.row),
                column: u16::from(pad.column),
            },
            color: pad.color,
        })
        .collect();
    state.events.publish(KernelEvent::FixtureSelected { fixture });
    state.events.publish(KernelEvent::SurfaceChanged { lights });
    Ok(())
}

pub async fn apply(state: &ControlState, patched: &PatchedFixture, changes: &Levels) -> ControlResult<()> {
    patched.fixture.ensure_functions(changes)?;
    let output = state
        .database
        .get_device(&patched.output)
        .await?
        .filter(|device| device.kind.as_str() == DMX_KIND)
        .ok_or(ControlError::BadRequest("the light has no DMX output"))?;
    let frame = state.desk.apply(patched, changes).await?;
    send_frame(&state.usb_dmx, &output, &frame).await?;
    state.events.publish(KernelEvent::FixtureChanged {
        fixture: patched.id.clone(),
        output: patched.output.clone(),
        address: patched.fixture.address,
        slots: patched.fixture.slots(frame.slots()).collect(),
    });
    Ok(())
}

pub async fn press_pad(state: &ControlState, cell: CellAddress) -> ControlResult<()> {
    let Some(patched) = selected(state).await? else {
        return Ok(());
    };
    let surface = mapping::surface_of(state, &patched).await?;
    match surface.pad(cell.row, cell.column) {
        Some(pad) => apply(state, &patched, &pad.levels).await,
        None => Ok(()),
    }
}

pub async fn move_fader(state: &ControlState, control: u16, value: u8) -> ControlResult<()> {
    let Some(patched) = selected(state).await? else {
        return Ok(());
    };
    let surface = mapping::surface_of(state, &patched).await?;
    match surface.fader(control) {
        Some(fader) => apply(state, &patched, &fader.levels(patched.fixture.profile, value)).await,
        None => Ok(()),
    }
}

pub async fn write_channel(
    state: &ControlState,
    universe: u16,
    channel: u16,
    value: u8,
) -> ControlResult<()> {
    let devices = state.database.list_devices().await?;
    for device in devices
        .iter()
        .filter(|device| device.kind.as_str() == DMX_KIND && universe_of(device) == universe)
    {
        let frame = state.desk.write_channel(&device.id, channel, value).await?;
        if let Err(error) = send_frame(&state.usb_dmx, device, &frame).await {
            tracing::warn!(device = %device.id, error = %error, "dmx output failed");
        }
    }
    Ok(())
}

pub async fn write_frame(state: &ControlState, device: &DeviceRecord, frame: &DmxFrame) -> ControlResult<()> {
    state.desk.overwrite(&device.id, frame).await;
    send_frame(&state.usb_dmx, device, frame).await
}
