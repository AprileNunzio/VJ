use crate::database::Database;
use crate::error::{StoreError, StoreResult};
use rusqlite::params;
use serde::{Deserialize, Serialize};
use vj_kernel::{Identifier, Label};

const MAX_ZONES: usize = 16;
const MAX_ENTRIES: usize = 64;
const MAX_MAPPING_BYTES: usize = 16 * 1024;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum LoopMode {
    Off,
    Entry,
    Playlist,
}

impl LoopMode {
    const fn as_str(self) -> &'static str {
        match self {
            Self::Off => "off",
            Self::Entry => "entry",
            Self::Playlist => "playlist",
        }
    }

    fn parse(raw: &str) -> StoreResult<Self> {
        match raw {
            "off" => Ok(Self::Off),
            "entry" => Ok(Self::Entry),
            "playlist" => Ok(Self::Playlist),
            _ => Err(StoreError::Invalid("stored loop mode")),
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ZoneEntry {
    pub animation: Identifier,
    pub seconds: u16,
    #[serde(default)]
    pub media: Option<String>,
    #[serde(default)]
    pub repeat_media: bool,
}

fn valid_media(name: &str) -> bool {
    let Some((stem, extension)) = name.rsplit_once('.') else {
        return false;
    };
    !stem.is_empty()
        && name.len() <= 100
        && !name.starts_with('.')
        && !name.contains("..")
        && extension.len() <= 5
        && name
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'.' | b'-' | b'_'))
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ZoneRecord {
    pub id: Identifier,
    pub name: Label,
    pub loop_mode: LoopMode,
    pub audio: bool,
    pub entries: Vec<ZoneEntry>,
    #[serde(default)]
    pub mapping: Option<serde_json::Value>,
}

fn slot(index: usize) -> StoreResult<u32> {
    u32::try_from(index).map_err(|_| StoreError::Invalid("position"))
}

fn validate(zones: &[ZoneRecord]) -> StoreResult<()> {
    if zones.len() > MAX_ZONES {
        return Err(StoreError::Invalid("too many zones"));
    }
    for zone in zones {
        if let Some(mapping) = &zone.mapping
            && (!mapping.is_object() || mapping.to_string().len() > MAX_MAPPING_BYTES)
        {
            return Err(StoreError::Invalid("zone mapping"));
        }
        if zone.entries.len() > MAX_ENTRIES {
            return Err(StoreError::Invalid("too many playlist entries"));
        }
        if zone
            .entries
            .iter()
            .any(|entry| !(3..=3600).contains(&entry.seconds))
        {
            return Err(StoreError::Invalid("entry duration must be 3-3600 seconds"));
        }
        if zone
            .entries
            .iter()
            .any(|entry| entry.media.as_deref().is_some_and(|name| !valid_media(name)))
        {
            return Err(StoreError::Invalid("entry media name"));
        }
    }
    Ok(())
}

impl Database {
    pub async fn replace_zones(&self, zones: Vec<ZoneRecord>) -> StoreResult<()> {
        validate(&zones)?;
        self.run(move |db| {
            let transaction = db.transaction()?;
            transaction.execute("DELETE FROM zones", [])?;
            for (position, zone) in zones.iter().enumerate() {
                transaction.execute(
                    "INSERT INTO zones (id, name, loop_mode, audio, position, mapping) VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
                    params![
                        zone.id.as_str(),
                        zone.name.as_str(),
                        zone.loop_mode.as_str(),
                        zone.audio,
                        slot(position)?,
                        zone.mapping.as_ref().map(ToString::to_string)
                    ],
                )?;
                for (place, entry) in zone.entries.iter().enumerate() {
                    transaction.execute(
                        "INSERT INTO zone_entries (zone_id, position, animation, seconds, media, repeat_media) VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
                        params![
                            zone.id.as_str(),
                            slot(place)?,
                            entry.animation.as_str(),
                            entry.seconds,
                            entry.media,
                            entry.repeat_media
                        ],
                    )?;
                }
            }
            transaction.commit()?;
            Ok(())
        })
        .await
    }

    pub async fn list_zones(&self) -> StoreResult<Vec<ZoneRecord>> {
        self.run(|db| {
            let mut zones_statement =
                db.prepare("SELECT id, name, loop_mode, audio, mapping FROM zones ORDER BY position")?;
            let heads = zones_statement
                .query_map([], |row| {
                    Ok((
                        row.get::<_, String>(0)?,
                        row.get::<_, String>(1)?,
                        row.get::<_, String>(2)?,
                        row.get::<_, bool>(3)?,
                        row.get::<_, Option<String>>(4)?,
                    ))
                })?
                .collect::<Result<Vec<_>, _>>()?;
            let mut entries_statement = db.prepare(
                "SELECT animation, seconds, media, repeat_media FROM zone_entries WHERE zone_id = ?1 ORDER BY position",
            )?;
            heads
                .into_iter()
                .map(|(id, name, loop_mode, audio, mapping)| {
                    let entries = entries_statement
                        .query_map(params![id], |row| {
                            Ok((
                                row.get::<_, String>(0)?,
                                row.get::<_, u16>(1)?,
                                row.get::<_, Option<String>>(2)?,
                                row.get::<_, bool>(3)?,
                            ))
                        })?
                        .collect::<Result<Vec<_>, _>>()?
                        .into_iter()
                        .map(|(animation, seconds, media, repeat_media)| {
                            Ok(ZoneEntry {
                                animation: Identifier::parse(&animation)?,
                                seconds,
                                media,
                                repeat_media,
                            })
                        })
                        .collect::<StoreResult<Vec<_>>>()?;
                    Ok(ZoneRecord {
                        id: Identifier::parse(&id)?,
                        name: Label::parse(&name)?,
                        loop_mode: LoopMode::parse(&loop_mode)?,
                        audio,
                        entries,
                        mapping: mapping.map(|text| serde_json::from_str(&text)).transpose()?,
                    })
                })
                .collect()
        })
        .await
    }
}
