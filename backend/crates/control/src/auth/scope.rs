use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Scope {
    Read,
    Control,
    Admin,
}

impl Scope {
    #[must_use]
    pub fn allows(self, required: Self) -> bool {
        self >= required
    }
}
