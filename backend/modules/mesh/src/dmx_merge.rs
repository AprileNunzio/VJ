use crate::error::{MeshError, MeshResult};
use crate::model::MergeMode;

pub const DMX_UNIVERSE_LEN: usize = 512;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct DmxSourceFrame {
    pub source_id: String,
    pub priority: u8,
    pub timestamp_ms: u64,
    pub data: Vec<u8>,
}

pub fn merge_universe(
    sources: &[DmxSourceFrame],
    mode: MergeMode,
    emergency_blackout: bool,
) -> MeshResult<Vec<u8>> {
    if emergency_blackout {
        return Ok(vec![0u8; DMX_UNIVERSE_LEN]);
    }
    let mut output = vec![0u8; DMX_UNIVERSE_LEN];
    if sources.is_empty() {
        return Ok(output);
    }
    let max_priority = sources.iter().map(|s| s.priority).max().unwrap_or(0);
    let mut active: Vec<&DmxSourceFrame> = sources
        .iter()
        .filter(|s| s.priority == max_priority)
        .collect();
    for frame in &active {
        if frame.data.len() > DMX_UNIVERSE_LEN {
            return Err(MeshError::InvalidUniverseSize(frame.data.len()));
        }
    }
    match mode {
        MergeMode::Htp => {
            for frame in active {
                for (slot, value) in output.iter_mut().zip(frame.data.iter()) {
                    if *value > *slot {
                        *slot = *value;
                    }
                }
            }
        }
        MergeMode::Ltp => {
            active.sort_by(|a, b| {
                a.timestamp_ms
                    .cmp(&b.timestamp_ms)
                    .then_with(|| a.source_id.cmp(&b.source_id))
            });
            for frame in active {
                for (slot, value) in output.iter_mut().zip(frame.data.iter()) {
                    *slot = *value;
                }
            }
        }
    }
    Ok(output)
}
