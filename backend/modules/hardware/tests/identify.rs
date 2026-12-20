use vj_hardware::{displays, identify, parse_mode, scan};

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

#[test]
fn display_modes_are_parsed_strictly() {
    assert_eq!(parse_mode("3840x2160"), Some((3840, 2160)));
    assert_eq!(parse_mode("1920x1080i"), Some((1920, 1080)));
    assert_eq!(parse_mode("0x1080"), None);
    assert_eq!(parse_mode("garbage"), None);
    assert_eq!(parse_mode("99999x1080"), None);
}

#[test]
fn listing_displays_never_panics() {
    assert!(
        displays()
            .iter()
            .all(|display| display.width > 0 && display.height > 0)
    );
}
