use crate::enttec::encode_enttec_pro;
use crate::error::{DmxError, DmxResult};
use crate::frame::DmxFrame;
use std::io::Write;
use std::time::Duration;

const BAUD_RATE: u32 = 57_600;
const WRITE_TIMEOUT: Duration = Duration::from_millis(500);

fn valid_port(port: &str) -> bool {
    let digits_after = |prefix: &str| {
        port.strip_prefix(prefix).is_some_and(|rest| {
            !rest.is_empty() && rest.len() <= 3 && rest.bytes().all(|b| b.is_ascii_digit())
        })
    };
    digits_after("/dev/ttyUSB") || digits_after("/dev/ttyACM") || digits_after("COM")
}

pub async fn send_enttec_pro(port: &str, frame: &DmxFrame) -> DmxResult<()> {
    if !valid_port(port) {
        return Err(DmxError::InvalidPort);
    }
    let port = port.to_owned();
    let packet = encode_enttec_pro(frame);
    tokio::task::spawn_blocking(move || -> DmxResult<()> {
        let mut serial = serialport::new(port, BAUD_RATE).timeout(WRITE_TIMEOUT).open()?;
        serial.write_all(&packet).map_err(DmxError::Io)?;
        serial.flush().map_err(DmxError::Io)?;
        Ok(())
    })
    .await
    .map_err(|_| DmxError::Worker)?
}
