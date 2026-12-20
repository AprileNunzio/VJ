use crate::event::ApcEvent;
use crate::led::{PadLed, SIDE};
use crate::session::{Session, bound_cells, light, publish, publish_control};
use std::collections::HashMap;
use tokio::sync::broadcast::error::RecvError;
use vj_kernel::{Identifier, KernelEvent, ModuleContext, PadColor, PadLight};

const BOUND_COLOR: PadColor = PadColor::new(255, 200, 0);
const PRESSED_COLOR: PadColor = PadColor::WHITE;

type Layout = HashMap<(u8, u8), PadColor>;

pub async fn run(mut session: Session, context: ModuleContext, id: Identifier) {
    let mut kernel = context.events.subscribe();
    let mut layout = Layout::new();
    paint_all(&mut session, &context, &layout).await;
    loop {
        tokio::select! {
            received = session.events.recv() => match received {
                Some(event) => react(&mut session, &context, &layout, &id, event).await,
                None => break,
            },
            received = kernel.recv() => match received {
                Ok(KernelEvent::SurfaceChanged { lights }) => {
                    layout = layout_of(&lights);
                    paint_all(&mut session, &context, &layout).await;
                }
                Ok(_) | Err(RecvError::Lagged(_)) => {}
                Err(RecvError::Closed) => break,
            },
        }
    }
    session.input.close();
}

fn layout_of(lights: &[PadLight]) -> Layout {
    lights
        .iter()
        .filter_map(|light| {
            let row = u8::try_from(light.cell.row).ok()?;
            let column = u8::try_from(light.cell.column).ok()?;
            Some(((row, column), light.color))
        })
        .collect()
}

async fn react(
    session: &mut Session,
    context: &ModuleContext,
    layout: &Layout,
    id: &Identifier,
    event: ApcEvent,
) {
    match event {
        ApcEvent::PadDown {
            row,
            column,
            velocity,
        } => {
            let color = PRESSED_COLOR;
            light(session, &[PadLed { row, column, color }]);
            publish(&context.events, id, row, column, velocity);
        }
        ApcEvent::PadUp { row, column } => {
            let bound = bound_cells(&*context.matrix.read().await).contains(&(row, column));
            let color = resting_color(layout, bound, (row, column));
            light(session, &[PadLed { row, column, color }]);
        }
        ApcEvent::Fader { index, value } => publish_control(&context.events, id, index, value),
    }
}

async fn paint_all(session: &mut Session, context: &ModuleContext, layout: &Layout) {
    let bound = bound_cells(&*context.matrix.read().await);
    let leds: Vec<_> = (0..SIDE)
        .flat_map(|row| (0..SIDE).map(move |column| (row, column)))
        .map(|cell| PadLed {
            row: cell.0,
            column: cell.1,
            color: resting_color(layout, bound.contains(&cell), cell),
        })
        .collect();
    light(session, &leds);
}

fn resting_color(layout: &Layout, bound: bool, cell: (u8, u8)) -> PadColor {
    if bound {
        return BOUND_COLOR;
    }
    layout.get(&cell).copied().unwrap_or(PadColor::BLACK)
}
