#![allow(clippy::indexing_slicing)]

use std::collections::BTreeSet;
use vj_fixture::{
    Fader, Fixture, FixtureError, Function, Levels, Pace, color_levels, find_profile, surface_for,
};
use vj_kernel::PadColor;

type TestResult = Result<(), Box<dyn std::error::Error>>;

#[test]
fn red_on_the_14_channel_head_uses_the_verified_slots() -> TestResult {
    let fixture = Fixture::new(find_profile("mini-moving-head-14")?, 1)?;
    let surface = surface_for(fixture.profile);
    let red = surface.pad(7, 0).ok_or("missing red pad")?;
    let mut slots = [0; 512];
    fixture.write(&red.levels, &mut slots);
    assert_eq!(&slots[..14], &[128, 0, 128, 0, 0, 130, 255, 0, 0, 0, 0, 0, 0, 0]);
    Ok(())
}

#[test]
fn address_moves_the_slots_and_must_fit_the_universe() -> TestResult {
    let profile = find_profile("par-rgb-3")?;
    let fixture = Fixture::new(profile, 10)?;
    let mut slots = [7; 512];
    fixture.write(&Levels::from([(Function::Green, 200)]), &mut slots);
    assert_eq!(&slots[8..13], &[7, 7, 200, 7, 7]);
    assert!(Fixture::new(profile, 510).is_ok());
    for address in [0, 511] {
        assert_eq!(
            Fixture::new(profile, address),
            Err(FixtureError::AddressOutOfRange)
        );
    }
    Ok(())
}

#[test]
fn changes_keep_the_other_channels_and_levels_round_trip() -> TestResult {
    let fixture = Fixture::new(find_profile("mini-moving-head-14")?, 1)?;
    let mut slots = [0; 512];
    slots[0] = 40;
    slots[1] = 9;
    fixture.write(&Levels::from([(Function::Dimmer, 255)]), &mut slots);
    assert_eq!(&slots[..7], &[40, 9, 0, 0, 0, 130, 0]);
    assert_eq!(fixture.read(&slots).get(&Function::Dimmer), Some(&255));
    Ok(())
}

#[test]
fn the_surface_adapts_to_each_profile() -> TestResult {
    let profile = find_profile("mini-moving-head-14")?;
    let head = surface_for(profile);
    let slow = head.fader(0).ok_or("missing fader")?;
    let fast = head.fader(1).ok_or("missing fader")?;
    assert_eq!(slow, Fader::paced(Function::Pan, Pace::Slow));
    assert_eq!(head.fader(2), Some(Fader::paced(Function::Tilt, Pace::Slow)));
    assert_eq!(head.fader(3), Some(Fader::paced(Function::Tilt, Pace::Fast)));
    assert!(slow.levels(profile, 9).get(&Function::Speed) > fast.levels(profile, 9).get(&Function::Speed));
    assert_eq!(head.fader(8), Some(Fader::plain(Function::Dimmer)));
    head.validate(profile)?;
    let par = surface_for(find_profile("par-rgb-3")?);
    assert_eq!(par.fader(0), Some(Fader::plain(Function::Red)));
    assert_eq!(par.fader(8), None);
    assert!(par.pad(0, 1).is_none());
    Ok(())
}

#[test]
fn forty_eight_pads_hold_different_colors() -> TestResult {
    for id in ["mini-moving-head-14", "par-rgb-3"] {
        let surface = surface_for(find_profile(id)?);
        let colors: Vec<_> = surface.pads.iter().filter(|pad| pad.row >= 2).collect();
        let distinct: BTreeSet<String> = colors.iter().map(|pad| pad.color.into()).collect();
        let looks: BTreeSet<_> = colors.iter().map(|pad| &pad.levels).collect();
        assert_eq!((colors.len(), distinct.len(), looks.len()), (48, 48, 48));
    }
    Ok(())
}

#[test]
fn white_uses_the_white_led_when_there_is_one() -> TestResult {
    let head = color_levels(find_profile("mini-moving-head-14")?, PadColor::WHITE);
    assert_eq!(head.get(&Function::White), Some(&255));
    assert_eq!(head.get(&Function::Red), Some(&0));
    let par = color_levels(find_profile("par-rgb-3")?, PadColor::WHITE);
    assert!(par.values().all(|level| *level == 255));
    Ok(())
}
