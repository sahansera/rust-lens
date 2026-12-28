use axum::{extract::DefaultBodyLimit, http::StatusCode, routing::{get, post}, Json, Router};
use rust_lens_core::{simulate, Event, Frame};
use rust_lens_lesson_schema::Lesson;
use serde::{Deserialize, Serialize};
use std::net::SocketAddr;

const OWNERSHIP: &str = include_str!("../../../content/foundations/ownership.json");

#[derive(Deserialize)]
struct TraceRequest { events: Vec<Event> }

#[derive(Serialize)]
struct TraceResponse { frames: Vec<Frame> }

async fn health() -> &'static str { "ok" }

async fn lesson() -> Result<Json<Lesson>, StatusCode> {
    let lesson: Lesson = serde_json::from_str(OWNERSHIP).map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    lesson.validate().map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    Ok(Json(lesson))
}

async fn trace(Json(req): Json<TraceRequest>) -> Result<Json<TraceResponse>, StatusCode> {
    if req.events.len() > 128 { return Err(StatusCode::PAYLOAD_TOO_LARGE); }
    Ok(Json(TraceResponse { frames: simulate(&req.events) }))
}

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    let app = Router::new()
        .route("/health", get(health))
        .route("/api/lessons/ownership", get(lesson))
        .route("/api/trace", post(trace))
        .layer(DefaultBodyLimit::max(65_536));
    // Loopback by default. Do not expose an experimental service publicly.
    let addr: SocketAddr = "127.0.0.1:3001".parse()?;
    let listener = tokio::net::TcpListener::bind(addr).await?;
    println!("Rust Lens API listening on http://{addr}");
    axum::serve(listener, app).await?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn bundled_lesson_is_valid_and_completes() {
        let lesson: Lesson = serde_json::from_str(OWNERSHIP).expect("valid JSON lesson");
        lesson.validate().expect("valid lesson structure");
        let events: Vec<Event> = lesson.steps.into_iter().map(|step| step.event).collect();
        let frames = simulate(&events);
        assert_eq!(frames.len(), 3);
        assert!(frames.iter().all(|frame| frame.rejected.is_none()));
        assert!(frames.last().expect("final frame").snapshot.allocations.is_empty());
    }
}
