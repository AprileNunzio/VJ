mod error;
mod key;
mod sealed;
mod storage;

pub use error::{VaultError, VaultResult};
pub use key::{KdfProfile, MasterKey, Salt};
pub use sealed::{open, seal};
pub use storage::{read_sealed, write_sealed};
