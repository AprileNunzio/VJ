use vj_apcmini::{ApcEvent, Generation, LedColor, encode_pad_led, parse_midi};

#[test]
fn encodes_mk1_and_mk2_leds() {
    assert_eq!(
        encode_pad_led(Generation::Mk1, 1, 2, LedColor::Red),
        Ok([0x90, 10, 3])
    );
    assert_eq!(
        encode_pad_led(Generation::Mk2, 0, 0, LedColor::Palette(45)),
        Ok([0x96, 0, 45])
    );
    assert_eq!(
        encode_pad_led(Generation::Mk2, 0, 1, LedColor::GreenBlink),
        Ok([0x9B, 1, 21])
    );
}

#[test]
fn rejects_out_of_range_input() {
    assert!(encode_pad_led(Generation::Mk1, 8, 0, LedColor::Off).is_err());
    assert!(encode_pad_led(Generation::Mk2, 0, 0, LedColor::Palette(200)).is_err());
}

#[test]
fn parses_pad_and_fader_messages() {
    assert_eq!(
        parse_midi(&[0x90, 19, 100]),
        Some(ApcEvent::PadDown {
            row: 2,
            column: 3,
            velocity: 100
        })
    );
    assert_eq!(
        parse_midi(&[0x80, 19, 0]),
        Some(ApcEvent::PadUp { row: 2, column: 3 })
    );
    assert_eq!(
        parse_midi(&[0x90, 19, 0]),
        Some(ApcEvent::PadUp { row: 2, column: 3 })
    );
    assert_eq!(
        parse_midi(&[0xB0, 50, 64]),
        Some(ApcEvent::Fader { index: 2, value: 64 })
    );
    assert_eq!(parse_midi(&[0xB0, 10, 64]), None);
    assert_eq!(parse_midi(&[0x90, 200, 1]), None);
    assert_eq!(parse_midi(&[0x90]), None);
}
