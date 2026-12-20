use vj_hardware::{identify, scan};

#[test]
fn recognises_enttec_dmx_adapters() {
    assert_eq!(identify(0x0403, 0x6001, "FT232R USB UART"), Some("enttec-dmx"));
    assert_eq!(identify(0x0403, 0x6010, "DMX USB PRO"), Some("enttec-dmx"));
    assert_eq!(identify(0x1a86, 0x7523, "USB Serial"), None);
}

#[test]
fn scanning_never_panics_without_hardware() {
    let found = scan();
    assert!(found.serial.iter().all(|device| !device.port.is_empty()));
}
