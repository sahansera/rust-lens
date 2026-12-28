use rust_lens_core::{simulate, Event};
use wasm_bindgen::prelude::*;

const MAX_TRACE_BYTES: usize = 65_536;
const MAX_TRACE_EVENTS: usize = 128;

/// Runs the conceptual engine over explicit lesson events.
#[wasm_bindgen(js_name = simulateTrace)]
pub fn simulate_trace(events_json: &str) -> Result<String, String> {
    if events_json.len() > MAX_TRACE_BYTES {
        return Err("Trace exceeds 64 KiB".into());
    }
    let events: Vec<Event> =
        serde_json::from_str(events_json).map_err(|error| format!("Invalid events: {error}"))?;
    if events.len() > MAX_TRACE_EVENTS {
        return Err("Trace exceeds 128 events".into());
    }
    serde_json::to_string(&simulate(&events)).map_err(|error| error.to_string())
}
