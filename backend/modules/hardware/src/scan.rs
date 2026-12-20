use midir::MidiInput;
use serde::Serialize;
use serialport::SerialPortType;

const CLIENT_NAME: &str = "vj-hardware-scan";
const MAX_NAME: usize = 120;

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SerialDevice {
    pub port: String,
    pub vendor_id: u16,
    pub product_id: u16,
    pub manufacturer: String,
    pub product: String,
    pub suggested: Option<&'static str>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MidiDevice {
    pub name: String,
    pub module: Option<&'static str>,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Hardware {
    pub serial: Vec<SerialDevice>,
    pub midi: Vec<MidiDevice>,
}

fn clean(value: &str) -> String {
    value.chars().filter(|c| !c.is_control()).take(MAX_NAME).collect()
}

#[must_use]
pub fn identify(vendor_id: u16, product_id: u16, product: &str) -> Option<&'static str> {
    let lowered = product.to_ascii_lowercase();
    let enttec = vendor_id == 0x0403 && (product_id == 0x6001 || lowered.contains("dmx"));
    enttec.then_some("enttec-dmx")
}

fn midi_module(name: &str) -> Option<&'static str> {
    name.to_ascii_lowercase()
        .contains("apc mini")
        .then_some("apc-mini")
}

fn serial_devices() -> Vec<SerialDevice> {
    let Ok(ports) = serialport::available_ports() else {
        return Vec::new();
    };
    let mut devices: Vec<SerialDevice> = ports
        .into_iter()
        .filter_map(|port| match port.port_type {
            SerialPortType::UsbPort(info) => {
                let product = clean(info.product.as_deref().unwrap_or_default());
                Some(SerialDevice {
                    suggested: identify(info.vid, info.pid, &product),
                    port: port.port_name,
                    vendor_id: info.vid,
                    product_id: info.pid,
                    manufacturer: clean(info.manufacturer.as_deref().unwrap_or_default()),
                    product,
                })
            }
            _ => None,
        })
        .collect();
    devices.sort_by(|a, b| a.port.cmp(&b.port));
    devices
}

fn midi_devices() -> Vec<MidiDevice> {
    let Ok(input) = MidiInput::new(CLIENT_NAME) else {
        return Vec::new();
    };
    let mut devices: Vec<MidiDevice> = input
        .ports()
        .iter()
        .filter_map(|port| input.port_name(port).ok())
        .map(|name| clean(&name))
        .filter(|name| !name.to_ascii_lowercase().contains("midi through"))
        .map(|name| MidiDevice {
            module: midi_module(&name),
            name,
        })
        .collect();
    devices.sort_by(|a, b| a.name.cmp(&b.name));
    devices
}

#[must_use]
pub fn scan() -> Hardware {
    Hardware {
        serial: serial_devices(),
        midi: midi_devices(),
    }
}
