use vj_apcmini::{ApcEvent, Generation, PadLed, encode_leds, parse_midi};
use vj_kernel::PadColor;

fn led(row: u8, column: u8, red: u8, green: u8, blue: u8) -> PadLed {
    PadLed {
        row,
        column,
        color: PadColor::new(red, green, blue),
    }
}

#[test]
fn mk2_pads_receive_exact_colors() {
    let expected = vec![
        0xF0, 0x47, 0x7F, 0x4F, 0x24, 0, 8, 10, 10, 1, 127, 0, 64, 1, 0, 0xF7,
    ];
    assert_eq!(
        encode_leds(Generation::Mk2, &[led(1, 2, 255, 64, 128)]),
        Ok(vec![expected])
    );
}

#[test]
fn mk2_messages_hold_at_most_32_pads() {
    let leds: Vec<_> = (0..8)
        .flat_map(|row| (0..8).map(move |column| led(row, column, 1, 2, 3)))
        .collect();
    let messages = encode_leds(Generation::Mk2, &leds).unwrap_or_default();
    assert_eq!(messages.len(), 2);
    for message in messages {
        assert_eq!(message.len(), 7 + 32 * 8 + 1);
        assert_eq!(message.get(5..7), Some([2, 0].as_slice()));
        assert!(message.iter().skip(1).rev().skip(1).all(|byte| *byte < 128));
    }
}

#[test]
fn mk1_pads_use_the_nearest_color() {
    let leds = [
        led(0, 0, 255, 0, 0),
        led(0, 1, 0, 0, 255),
        led(0, 2, 255, 200, 0),
        led(0, 3, 0, 0, 0),
    ];
    let expected = vec![
        vec![0x90, 0, 3],
        vec![0x90, 1, 1],
        vec![0x90, 2, 5],
        vec![0x90, 3, 0],
    ];
    assert_eq!(encode_leds(Generation::Mk1, &leds), Ok(expected));
}

#[test]
fn rejects_out_of_range_input() {
    for generation in [Generation::Mk1, Generation::Mk2] {
        assert!(encode_leds(generation, &[led(8, 0, 0, 0, 0)]).is_err());
    }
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
