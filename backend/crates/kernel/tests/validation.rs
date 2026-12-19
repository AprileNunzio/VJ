use vj_kernel::{Identifier, Label, Level};

#[test]
fn identifiers_accept_safe_values_only() {
    assert!(Identifier::parse("dmx.enttec-pro").is_ok());
    for raw in ["", "Upper", "1abc", "a b", "../etc", "a/b", &"a".repeat(65)] {
        assert!(Identifier::parse(raw).is_err(), "{raw}");
    }
}

#[test]
fn labels_reject_control_and_bidi_characters() {
    assert_eq!(
        Label::parse("  Main stage  ").map(String::from).ok().as_deref(),
        Some("Main stage")
    );
    for raw in ["", "   ", "bad\u{0000}", "evil\u{202E}txt", &"x".repeat(129)] {
        assert!(Label::parse(raw).is_err());
    }
}

#[test]
fn identifier_deserialization_is_validated() {
    assert!(serde_json::from_str::<Identifier>("\"ok-id\"").is_ok());
    assert!(serde_json::from_str::<Identifier>("\"<script>\"").is_err());
}

#[test]
fn levels_are_bounded_and_map_to_dmx() {
    assert!(Level::new(f32::NAN).is_err());
    assert!(Level::new(1.1).is_err());
    assert_eq!(Level::FULL.to_dmx(), 255);
    assert_eq!(Level::OFF.to_dmx(), 0);
    assert_eq!(Level::new(0.5).map(Level::to_dmx).ok(), Some(128));
}
