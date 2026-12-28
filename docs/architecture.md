# Architecture

The engine receives authored events such as a move, a borrow or a drop. Each event generates a snapshot. A rejected event records the error, leaves the snapshot unchanged and ends the trace.

- **Lesson schema.** Owns the versioned source, source lines, event descriptions, explanations and language comparisons. The ownership lesson JSON is shared by the browser and the local API.
- **Core.** Owns state transitions and invariants. It has no I/O or hosting dependencies.
- **WebAssembly.** Exposes a bounded JSON event-to-frame function through wasm-bindgen. The browser loads it when a lesson reaches a memory step.
- **Frontend.** Combines explanatory checkpoints with generated frames. The same renderer displays stack bindings, heap allocations and ownership or borrow relationships. The timeline can also display authored diagrams for concepts outside the model.
- **API.** Axum exposes the same simulation and the structured ownership lesson on loopback. It limits request size and event count.
- **Hosting.** The build ships only static HTML, CSS, JavaScript, lesson JSON and WebAssembly. The content security policy permits same-origin assets and WebAssembly compilation. It disallows general JavaScript evaluation and framing.

The engine uses a simplified model of owned strings. Binding names are unique, and the model omits shadowing, reborrows, complex patterns, interior mutability and shared ownership. Explicit end-borrow events illustrate how a borrow can end at last use. Allocation IDs represent conceptual storage, and rustc remains the authority on which source programs compile. The site takes no arbitrary source input and ships no compiler or server-side code execution service.
