use std::net::{IpAddr, SocketAddr};

use tokio::net::UdpSocket;

use crate::artnet::encode_artnet;
use crate::error::{DmxError, DmxResult};
use crate::frame::DmxFrame;
use crate::sacn::encode_sacn;

const DEFAULT_ARTNET_PORT: u16 = 6454;
const SACN_PORT: u16 = 5568;

async fn bind() -> DmxResult<UdpSocket> {
    let socket = UdpSocket::bind(("0.0.0.0", 0)).await?;
    socket.set_broadcast(true)?;
    Ok(socket)
}

#[derive(Debug)]
pub struct ArtNetSender {
    socket: UdpSocket,
    target: SocketAddr,
    sequence: u8,
}

impl ArtNetSender {
    pub async fn new(target: IpAddr) -> DmxResult<Self> {
        Self::with_port(target, DEFAULT_ARTNET_PORT).await
    }

    pub async fn with_port(target: IpAddr, port: u16) -> DmxResult<Self> {
        Ok(Self {
            socket: bind().await?,
            target: SocketAddr::new(target, port),
            sequence: 0,
        })
    }

    pub async fn send(&mut self, universe: u16, frame: &DmxFrame) -> DmxResult<()> {
        if universe > 0x7FFF {
            return Err(DmxError::InvalidUniverse);
        }
        self.sequence = self.sequence.wrapping_add(1).max(1);
        let packet = encode_artnet(frame, universe, self.sequence);
        self.socket.send_to(&packet, self.target).await?;
        Ok(())
    }
}

#[derive(Debug)]
pub struct SacnSender {
    socket: UdpSocket,
    cid: [u8; 16],
    name: String,
    sequence: u8,
}

impl SacnSender {
    pub async fn new(cid: [u8; 16], name: &str) -> DmxResult<Self> {
        Ok(Self {
            socket: bind().await?,
            cid,
            name: name.to_owned(),
            sequence: 0,
        })
    }

    pub async fn send(&mut self, universe: u16, priority: u8, frame: &DmxFrame) -> DmxResult<()> {
        if universe == 0 || universe > 63_999 {
            return Err(DmxError::InvalidUniverse);
        }
        self.sequence = self.sequence.wrapping_add(1);
        let packet = encode_sacn(frame, universe, self.sequence, priority, self.cid, &self.name);
        let [high, low] = universe.to_be_bytes();
        let group = IpAddr::from([239, 255, high, low]);
        self.socket
            .send_to(&packet, SocketAddr::new(group, SACN_PORT))
            .await?;
        Ok(())
    }
}
