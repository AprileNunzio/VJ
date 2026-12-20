use crate::enttec::{PARAMETERS_REPLY, PARAMETERS_REQUEST, encode_enttec_pro};
use crate::error::{DmxError, DmxResult};
use crate::frame::{DmxFrame, MAX_SLOTS};
use crate::open_dmx;
use serialport::{ClearBuffer, SerialPort};
use std::collections::HashMap;
use std::io::ErrorKind;
use std::sync::mpsc::{Receiver, RecvTimeoutError, Sender, channel};
use std::thread;
use std::time::{Duration, Instant};
use tokio::sync::Mutex;

const PROBE_BAUD_RATE: u32 = 57_600;
const WRITE_TIMEOUT: Duration = Duration::from_millis(500);
const PROBE_READ_TIMEOUT: Duration = Duration::from_millis(50);
const PROBE_WINDOW: Duration = Duration::from_millis(400);
const PRO_REFRESH: Duration = Duration::from_secs(1);
const PROBE_LIMIT: usize = 256;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Adapter {
    EnttecPro,
    OpenDmx,
}

#[derive(Debug, Default)]
pub struct UsbDmxHub {
    ports: Mutex<HashMap<String, Sender<DmxFrame>>>,
}

fn valid_port(port: &str) -> bool {
    let digits_after = |prefix: &str| {
        port.strip_prefix(prefix).is_some_and(|rest| {
            !rest.is_empty() && rest.len() <= 3 && rest.bytes().all(|b| b.is_ascii_digit())
        })
    };
    digits_after("/dev/ttyUSB") || digits_after("/dev/ttyACM") || digits_after("COM")
}

impl UsbDmxHub {
    pub async fn send(&self, port: &str, frame: &DmxFrame) -> DmxResult<()> {
        if !valid_port(port) {
            return Err(DmxError::InvalidPort);
        }
        let mut ports = self.ports.lock().await;
        if let Some(worker) = ports.get(port)
            && worker.send(frame.clone()).is_ok()
        {
            return Ok(());
        }
        ports.remove(port);
        let name = port.to_owned();
        let first = frame.clone();
        let worker = tokio::task::spawn_blocking(move || start(&name, first))
            .await
            .map_err(|_| DmxError::Worker)??;
        ports.insert(port.to_owned(), worker);
        Ok(())
    }

    pub async fn release(&self, port: &str) {
        self.ports.lock().await.remove(port);
    }
}

fn detect(serial: &mut dyn SerialPort) -> DmxResult<Adapter> {
    serial.clear(ClearBuffer::All)?;
    serial.set_timeout(WRITE_TIMEOUT)?;
    serial.write_all(&PARAMETERS_REQUEST)?;
    serial.set_timeout(PROBE_READ_TIMEOUT)?;
    let started = Instant::now();
    let mut reply: Vec<u8> = Vec::new();
    let mut chunk = [0; 64];
    while started.elapsed() < PROBE_WINDOW && reply.len() < PROBE_LIMIT {
        match serial.read(&mut chunk) {
            Ok(size) => reply.extend(chunk.iter().take(size)),
            Err(error) if error.kind() == ErrorKind::TimedOut => {}
            Err(error) => return Err(error.into()),
        }
        if reply.windows(2).any(|pair| pair == PARAMETERS_REPLY) {
            return Ok(Adapter::EnttecPro);
        }
    }
    Ok(Adapter::OpenDmx)
}

fn explain(name: &str, error: serialport::Error) -> DmxError {
    let unavailable = matches!(
        error.kind(),
        serialport::ErrorKind::NoDevice
            | serialport::ErrorKind::Io(std::io::ErrorKind::PermissionDenied | std::io::ErrorKind::NotFound)
    );
    if !unavailable {
        return error.into();
    }
    match serialport::available_ports() {
        Ok(ports) if ports.iter().any(|port| port.port_name == name) => DmxError::PortBusy,
        Ok(_) => DmxError::PortMissing,
        Err(listing) => listing.into(),
    }
}

fn start(name: &str, first: DmxFrame) -> DmxResult<Sender<DmxFrame>> {
    let mut serial = serialport::new(name, PROBE_BAUD_RATE)
        .timeout(WRITE_TIMEOUT)
        .open()
        .map_err(|error| explain(name, error))?;
    let adapter = detect(&mut *serial)?;
    serial.set_timeout(WRITE_TIMEOUT)?;
    if adapter == Adapter::OpenDmx {
        open_dmx::configure(&mut *serial)?;
    }
    tracing::info!(?adapter, "usb dmx adapter ready");
    transmit(&mut *serial, adapter, &first)?;
    let (sender, frames) = channel();
    thread::Builder::new().name("usb-dmx".to_owned()).spawn(move || {
        if let Err(error) = refresh(&mut *serial, adapter, &frames, first) {
            tracing::error!(error = %error, "usb dmx output stopped");
        }
    })?;
    Ok(sender)
}

fn refresh(
    serial: &mut dyn SerialPort,
    adapter: Adapter,
    frames: &Receiver<DmxFrame>,
    mut frame: DmxFrame,
) -> DmxResult<()> {
    let idle = match adapter {
        Adapter::EnttecPro => PRO_REFRESH,
        Adapter::OpenDmx => Duration::ZERO,
    };
    loop {
        match frames.recv_timeout(idle) {
            Ok(next) => frame = frames.try_iter().last().unwrap_or(next),
            Err(RecvTimeoutError::Timeout) => {}
            Err(RecvTimeoutError::Disconnected) => {
                return transmit(serial, adapter, &DmxFrame::new(&[0; MAX_SLOTS])?);
            }
        }
        transmit(serial, adapter, &frame)?;
    }
}

fn transmit(serial: &mut dyn SerialPort, adapter: Adapter, frame: &DmxFrame) -> DmxResult<()> {
    match adapter {
        Adapter::EnttecPro => {
            serial.write_all(&encode_enttec_pro(frame))?;
            serial.flush()?;
            Ok(())
        }
        Adapter::OpenDmx => open_dmx::transmit(serial, frame),
    }
}
