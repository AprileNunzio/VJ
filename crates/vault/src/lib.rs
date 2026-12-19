mod error;
mod key;
mod keyfile;
mod random;
mod sealed;
mod storage;

pub use error::{VaultError, VaultResult};
pub use key::{KdfProfile, MasterKey, Salt};
pub use keyfile::load_or_create as load_or_create_key;
pub use random::random_array;
pub use sealed::{open, seal};
pub use storage::{read_sealed, write_sealed};
