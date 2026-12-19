#![allow(clippy::indexing_slicing, clippy::expect_used)]

use std::net::IpAddr;

use vj_dmx::{ArtNetSender, DmxFrame, encode_artnet, encode_enttec_pro, encode_sacn};

#[test]
fn frame_rejects_invalid_sizes() {
    assert!(DmxFrame::new(&[]).is_err());
    assert!(DmxFrame::new(&[0; 513]).is_err());
    assert!(DmxFrame::new(&[0; 512]).is_ok());
}

#[test]
fn artnet_packet_layout() {
    let frame = DmxFrame::new(&[1, 2, 3]).expect("frame");
    let packet = encode_artnet(&frame, 0x0102, 7);
    assert_eq!(&packet[..8], b"Art-Net\0");
    assert_eq!(&packet[8..10], &[0x00, 0x50]);
    assert_eq!(&packet[10..12], &[0, 14]);
    assert_eq!(packet[12], 7);
    assert_eq!(&packet[14..16], &[0x02, 0x01]);
    assert_eq!(&packet[16..18], &[0, 4]);
    assert_eq!(&packet[18..], &[1, 2, 3, 0]);
}

#[test]
fn sacn_full_universe_is_638_bytes() {
    let frame = DmxFrame::new(&[255; 512]).expect("frame");
    let packet = encode_sacn(&frame, 1, 3, 100, [9; 16], "VJ");
    assert_eq!(packet.len(), 638);
    assert_eq!(&packet[4..16], b"ASC-E1.17\0\0\0");
    assert_eq!(&packet[16..18], &[0x72, 0x6E]);
    assert_eq!(&packet[38..40], &[0x72, 0x58]);
    assert_eq!(&packet[115..117], &[0x72, 0x0B]);
    assert_eq!(packet[125], 0);
    assert_eq!(packet[126], 255);
    assert_eq!(&packet[113..115], &[0, 1]);
}

#[test]
fn enttec_frame_wraps_data() {
    let frame = DmxFrame::new(&[10, 20]).expect("frame");
    assert_eq!(encode_enttec_pro(&frame), vec![0x7E, 6, 3, 0, 0, 10, 20, 0xE7]);
}

#[tokio::test]
async fn artnet_sender_delivers_packet_over_udp() {
    let receiver = tokio::net::UdpSocket::bind("127.0.0.1:6454").await;
    let Ok(receiver) = receiver else {
        return;
    };
    let mut sender = ArtNetSender::new(IpAddr::from([127, 0, 0, 1]))
        .await
        .expect("sender");
    let frame = DmxFrame::new(&[5, 6]).expect("frame");
    sender.send(0, &frame).await.expect("send");
    let mut buffer = [0_u8; 600];
    let (size, _) = receiver.recv_from(&mut buffer).await.expect("recv");
    assert_eq!(&buffer[18..size], &[5, 6]);
}
