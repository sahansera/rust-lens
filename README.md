# Rust Lens

**You already know how to code. Now learn how Rust thinks.**

An open-source, visual, syntax-first Rust learning journey for developers coming from C#, Go, TypeScript, Python and C++. Proposed home: rust.sahansera.dev.

## What is here

- `apps/web`: six interactive lessons, language comparisons, questions and device-local progress. Static HTML/CSS/JS prototype; no build required.
- `crates/core`: a Rust state machine for conceptual allocations, ownership transfer, independent clones, explicit borrowing, writes and drops.
- `crates/lesson-schema`: a typed, versioned lesson format shared by future renderers.
- `content/foundations/ownership.json`: the first structured lesson.
- `apps/api`: Axum HTTP API for retrieving the structured ownership lesson and calculating a conceptual trace.
- `examples`: runnable Rust source snippets.

The web prototype currently has its own authored diagrams and is not wired to the API yet. The core operates on explicit event descriptions, **not arbitrary Rust source**. It is intentionally not a borrow checker or interpreter; it models a limited subset of semantics for teaching. See [architecture](docs/architecture.md).

## Run locally

Requires stable Rust and Cargo, Python 3 (or another static server), and Node.js for JS syntax checks.

```sh
cargo test --workspace
cargo run -p rust-lens-api
# in another terminal
python3 -m http.server 8080 --directory apps/web
```

Open http://localhost:8080/ for the interface. The API listens on http://127.0.0.1:3001.

```sh
curl http://127.0.0.1:3001/api/lessons/ownership
curl -X POST http://127.0.0.1:3001/api/trace \
  -H 'Content-Type: application/json' \
  -d '{"events":[{"kind":"allocate","name":"a","value":"hi"},{"kind":"move","from":"a","to":"b"}]}'
```

## Roadmap

1. Wire the web interface to the typed event schema and trace engine.
2. Add a WebAssembly adapter so lessons can run locally without a backend.
3. Grow the curriculum, validating Rust examples with the real compiler.
4. Add accessible visual diagnostics and a genuinely isolated code execution service only if required.
5. Publish a reviewed MVP on the proposed subdomain.

MIT licensed. Contributions: see [CONTRIBUTING.md](CONTRIBUTING.md).
