use crate::error::DmxResult;
use crate::frame::{DmxFrame, MAX_SLOTS};
use serialport::{SerialPort, StopBits};
use std::thread;
use std::time::Duration;

const BAUD_RATE: u32 = 250_000;
const BREAK_TIME: Duration = Duration::from_millis(1);
const FRAME_GAP: Duration = Duration::from_millis(5);
pub const PACKET_SIZE: usize = MAX_SLOTS + 1;

#[must_use]
pub fn encode_open_dmx(frame: &DmxFrame) -> [u8; PACKET_SIZE] {
    let mut packet = [0; PACKET_SIZE];
    for (target, value) in packet.iter_mut().skip(1).zip(frame.slots()) {
        *target = *value;
    }
    packet
}

pub fn configure(serial: &mut dyn SerialPort) -> DmxResult<()> {
    serial.set_baud_rate(BAUD_RATE)?;
    serial.set_stop_bits(StopBits::Two)?;
    serial.write_request_to_send(false)?;
    Ok(())
}

pub fn transmit(serial: &mut dyn SerialPort, frame: &DmxFrame) -> DmxResult<()> {
    serial.set_break()?;
    thread::sleep(BREAK_TIME);
    serial.clear_break()?;
    serial.write_all(&encode_open_dmx(frame))?;
    serial.flush()?;
    thread::sleep(FRAME_GAP);
    Ok(())
}
