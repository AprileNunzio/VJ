#![allow(clippy::expect_used, clippy::indexing_slicing)]

use vj_chromecast::{CastMessage, validate_address};

#[test]
fn message_round_trips_through_the_wire_format() {
    let message = CastMessage {
        source: "sender-0".into(),
        destination: "receiver-0".into(),
        namespace: "urn:x-cast:com.google.cast.tp.connection".into(),
        payload: "{\"type\":\"CONNECT\"}".into(),
    };
    let frame = message.encode();
    let length = u32::from_be_bytes(frame[..4].try_into().expect("header"));
    assert_eq!(length as usize, frame.len() - 4);
    assert_eq!(CastMessage::decode(&frame[4..]).expect("decode"), message);
}

#[test]
fn decoding_rejects_truncated_input() {
    let message = CastMessage {
        source: "a".into(),
        destination: "b".into(),
        namespace: "c".into(),
        payload: "d".into(),
    };
    let frame = message.encode();
    assert!(CastMessage::decode(&frame[4..frame.len() - 1]).is_err());
}

#[test]
fn only_local_addresses_are_allowed() {
    assert!(validate_address("192.168.1.20").is_ok());
    assert!(validate_address("10.0.0.4").is_ok());
    assert!(validate_address("8.8.8.8").is_err());
    assert!(validate_address("example.com").is_err());
}
