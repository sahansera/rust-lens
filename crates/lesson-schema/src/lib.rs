//! Author-facing content models. The same versioned event format can feed the API and WASM.
use rust_lens_core::Event;
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Lesson {
    pub schema_version: u32,
    pub id: String,
    pub title: String,
    pub chapter: String,
    pub summary: String,
    pub rust: String,
    pub steps: Vec<Step>,
    pub comparisons: BTreeMap<String, Comparison>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Step {
    /// One-based source line.
    pub line: usize,
    pub explanation: String,
    pub event: Event,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Comparison {
    pub code: String,
    pub explanation: String,
}

impl Lesson {
    pub fn validate(&self) -> Result<(), &'static str> {
        if self.schema_version != 1 { return Err("unsupported schema version"); }
        if self.id.is_empty() || self.title.is_empty() { return Err("id and title are required"); }
        if self.steps.is_empty() { return Err("at least one step is required"); }
        let line_count = self.rust.lines().count();
        if self.steps.iter().any(|s| s.line == 0 || s.line > line_count || s.explanation.is_empty()) {
            return Err("step line or explanation is invalid");
        }
        Ok(())
    }
}
