mod binding;
mod level;

pub use binding::Binding;
pub use level::Level;

use crate::error::{KernelError, KernelResult};
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

const MAX_DIMENSION: u16 = 256;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CellAddress {
    pub row: u16,
    pub column: u16,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MatrixDimensions {
    rows: u16,
    columns: u16,
}

impl MatrixDimensions {
    pub fn new(rows: u16, columns: u16) -> KernelResult<Self> {
        let valid = (1..=MAX_DIMENSION).contains(&rows) && (1..=MAX_DIMENSION).contains(&columns);
        valid
            .then_some(Self { rows, columns })
            .ok_or(KernelError::InvalidInput {
                field: "matrix dimensions",
                reason: "rows and columns must be within 1-256",
            })
    }

    #[must_use]
    pub const fn rows(self) -> u16 {
        self.rows
    }

    #[must_use]
    pub const fn columns(self) -> u16 {
        self.columns
    }

    #[must_use]
    pub const fn contains(self, cell: CellAddress) -> bool {
        cell.row < self.rows && cell.column < self.columns
    }
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BoundCell {
    pub cell: CellAddress,
    pub binding: Binding,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MatrixSnapshot {
    pub dimensions: MatrixDimensions,
    pub cells: Vec<BoundCell>,
}

#[derive(Debug, Clone)]
pub struct Matrix {
    dimensions: MatrixDimensions,
    bindings: BTreeMap<CellAddress, Binding>,
}

impl Matrix {
    #[must_use]
    pub const fn new(dimensions: MatrixDimensions) -> Self {
        Self {
            dimensions,
            bindings: BTreeMap::new(),
        }
    }

    #[must_use]
    pub const fn dimensions(&self) -> MatrixDimensions {
        self.dimensions
    }

    pub fn bind(&mut self, cell: CellAddress, binding: Binding) -> KernelResult<Option<Binding>> {
        self.ensure_contains(cell)?;
        binding.validate()?;
        Ok(self.bindings.insert(cell, binding))
    }

    pub fn unbind(&mut self, cell: CellAddress) -> KernelResult<Option<Binding>> {
        self.ensure_contains(cell)?;
        Ok(self.bindings.remove(&cell))
    }

    pub fn binding(&self, cell: CellAddress) -> KernelResult<Option<&Binding>> {
        self.ensure_contains(cell)?;
        Ok(self.bindings.get(&cell))
    }

    #[must_use]
    pub fn snapshot(&self) -> MatrixSnapshot {
        MatrixSnapshot {
            dimensions: self.dimensions,
            cells: self
                .bindings
                .iter()
                .map(|(cell, binding)| BoundCell {
                    cell: *cell,
                    binding: binding.clone(),
                })
                .collect(),
        }
    }

    fn ensure_contains(&self, cell: CellAddress) -> KernelResult<()> {
        self.dimensions
            .contains(cell)
            .then_some(())
            .ok_or(KernelError::CellOutOfBounds {
                row: cell.row,
                column: cell.column,
            })
    }
}
