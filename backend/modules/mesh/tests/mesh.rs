use vj_mesh::{
    DMX_UNIVERSE_LEN, DmxSourceFrame, EdgeBlend, Ledger, MappingProfile, MergeMode, MeshError,
    MeshOp, PeerStatus, Point2D, Scene, Surface, Transition, TransitionKind, WarpGeometry,
    elect_coordinator, merge_universe,
};

fn sample_scene(id: &str, name: &str) -> Scene {
    Scene {
        id: id.to_owned(),
        name: name.to_owned(),
        bank_index: 0,
        cell_index: 1,
        transition: Transition {
            kind: TransitionKind::Crossfade,
            duration_ms: 500,
        },
        targets: Vec::new(),
        lighting_cue_id: None,
    }
}

fn sample_mapping(id: &str, node_id: &str) -> MappingProfile {
    MappingProfile {
        id: id.to_owned(),
        name: "Parete salotto".to_owned(),
        node_id: node_id.to_owned(),
        output_id: "HDMI-A-1".to_owned(),
        surfaces: vec![Surface {
            surface_id: "surf-1".to_owned(),
            name: "Centro".to_owned(),
            z_order: 0,
            warp: WarpGeometry::Quad {
                corners: [
                    Point2D { x: 0.0, y: 0.0 },
                    Point2D { x: 1.0, y: 0.0 },
                    Point2D { x: 1.0, y: 1.0 },
                    Point2D { x: 0.0, y: 1.0 },
                ],
            },
            edge_blend: EdgeBlend {
                left: 0.0,
                right: 0.0,
                top: 0.0,
                bottom: 0.0,
                gamma: 2.2,
            },
            mask_sha256: None,
        }],
    }
}

#[test]
fn ledger_chain_integrity_and_tamper_detection() -> Result<(), MeshError> {
    let mut ledger = Ledger::new("node-a".to_owned());
    ledger.append(
        "op-1".to_owned(),
        1000,
        MeshOp::UpsertScene(Box::new(sample_scene("sc-1", "Intro"))),
    )?;
    ledger.append(
        "op-2".to_owned(),
        1200,
        MeshOp::UpsertMapping(Box::new(sample_mapping("map-1", "node-a"))),
    )?;
    ledger.verify_chain()?;
    assert_eq!(ledger.entries().len(), 2);

    let mut tampered = ledger.entries().to_vec();
    if let Some(first) = tampered.first_mut() {
        first.author_node = "rogue".to_owned();
    }
    let mut peer = Ledger::new("node-b".to_owned());
    let err = peer.merge_remote(&tampered, 1300);
    assert!(matches!(err, Err(MeshError::HashMismatch(_))));
    Ok(())
}

#[test]
fn ledger_merges_divergent_peers_with_hlc_lww() -> Result<(), MeshError> {
    let mut node_a = Ledger::new("node-a".to_owned());
    let mut node_b = Ledger::new("node-b".to_owned());

    node_a.append(
        "op-a1".to_owned(),
        1000,
        MeshOp::UpsertScene(Box::new(sample_scene("sc-1", "Vecchio"))),
    )?;
    node_b.append(
        "op-b1".to_owned(),
        1500,
        MeshOp::UpsertScene(Box::new(sample_scene("sc-1", "Nuovo"))),
    )?;

    let a_entries = node_a.entries().to_vec();
    let b_entries = node_b.entries().to_vec();
    assert_eq!(node_a.merge_remote(&b_entries, 1600)?, 1);
    assert_eq!(node_b.merge_remote(&a_entries, 1600)?, 1);

    let name_a = node_a
        .state()
        .scenes
        .get("sc-1")
        .map(|(_, s)| s.name.as_str());
    let name_b = node_b
        .state()
        .scenes
        .get("sc-1")
        .map(|(_, s)| s.name.as_str());
    assert_eq!(name_a, Some("Nuovo"));
    assert_eq!(name_b, Some("Nuovo"));
    Ok(())
}

#[test]
fn coordinator_election_respects_priority_and_liveness() {
    let peers = vec![
        PeerStatus {
            node_id: "node-a".to_owned(),
            priority: 10,
            last_seen_ms: 1000,
            alive: true,
        },
        PeerStatus {
            node_id: "node-b".to_owned(),
            priority: 20,
            last_seen_ms: 1000,
            alive: false,
        },
        PeerStatus {
            node_id: "node-c".to_owned(),
            priority: 10,
            last_seen_ms: 1000,
            alive: true,
        },
    ];
    assert_eq!(elect_coordinator(&peers), Some("node-c"));
}

#[test]
fn dmx_merge_handles_priority_htp_ltp_and_blackout() -> Result<(), MeshError> {
    let frames = vec![
        DmxSourceFrame {
            source_id: "cue".to_owned(),
            priority: 100,
            timestamp_ms: 1000,
            data: vec![50, 200, 10],
        },
        DmxSourceFrame {
            source_id: "live".to_owned(),
            priority: 100,
            timestamp_ms: 1100,
            data: vec![120, 80, 10],
        },
        DmxSourceFrame {
            source_id: "low".to_owned(),
            priority: 50,
            timestamp_ms: 2000,
            data: vec![255, 255, 255],
        },
    ];

    let htp = merge_universe(&frames, MergeMode::Htp, false)?;
    assert_eq!(htp.len(), DMX_UNIVERSE_LEN);
    assert_eq!(htp.first().copied(), Some(120));
    assert_eq!(htp.get(1).copied(), Some(200));

    let ltp = merge_universe(&frames, MergeMode::Ltp, false)?;
    assert_eq!(ltp.first().copied(), Some(120));
    assert_eq!(ltp.get(1).copied(), Some(80));

    let blackout = merge_universe(&frames, MergeMode::Htp, true)?;
    assert!(blackout.iter().all(|v| *v == 0));
    Ok(())
}
