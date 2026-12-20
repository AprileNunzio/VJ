use crate::error::{LibraryError, LibraryResult};
use std::io::Read;
use std::time::Duration;
use ureq::Agent;

const AGENT_NAME: &str = "vj-library-importer/0.1 (open source media catalog)";
const RETRIES: u8 = 4;
const BACKOFF: Duration = Duration::from_secs(12);

fn agent() -> Agent {
    Agent::config_builder()
        .user_agent(AGENT_NAME)
        .https_only(true)
        .max_redirects(0)
        .timeout_global(Some(Duration::from_secs(90)))
        .build()
        .into()
}

pub fn get(url: &str, limit: u64) -> LibraryResult<Vec<u8>> {
    let client = agent();
    for attempt in 0..=RETRIES {
        match client.get(url).call() {
            Ok(mut response) => {
                let mut bytes = Vec::new();
                response
                    .body_mut()
                    .as_reader()
                    .take(limit + 1)
                    .read_to_end(&mut bytes)
                    .map_err(LibraryError::from)?;
                if u64::try_from(bytes.len()).unwrap_or(u64::MAX) > limit {
                    return Err(LibraryError::Invalid("download size"));
                }
                return Ok(bytes);
            }
            Err(ureq::Error::StatusCode(429 | 503)) if attempt < RETRIES => {
                std::thread::sleep(BACKOFF * u32::from(attempt + 1));
            }
            Err(error) => return Err(LibraryError::Remote(error.to_string())),
        }
    }
    Err(LibraryError::Remote("rate limited".into()))
}
