# Architecture

The conceptual engine deliberately receives events rather than parsing Rust source. A lesson can describe a move, a borrow or a drop, then display generated snapshots. Invalid events are rejected before modifying state.

## Boundaries

- **Lesson schema:** source, source lines, event descriptions, explanations and comparisons.
- **Core:** transitions and invariant checks, no I/O or hosting dependencies.
- **API:** typed HTTP transport. Limits request size and event count. Defaults to loopback. Does not compile user code.
- **Frontend:** current static prototype; migrate to TypeScript and a reusable renderer after establishing the data contract.
- **WASM (planned):** adapter around the same core for local execution in browsers.

The engine covers a deliberately simple model for owned strings; bindings are unique names (no shadowing, reborrows, complex patterns, lifetimes, pointer aliases, interior mutability, or shared ownership). Explicit end-borrow events demonstrate how borrow validity can end at a last use. The actual Rust compiler is the authority on language validity. Heap boxes and IDs are conceptual, not a literal process memory layout.

For future arbitrary-code execution, use a separate disposable sandbox with disabled networking, time/CPU/memory/output limits, no secrets and an unprivileged identity. Never invoke user-supplied code on the API host.
