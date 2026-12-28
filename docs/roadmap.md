# Rust Lens roadmap

1. **Browser engine.** Build the existing Rust state machine to WebAssembly. Use its frames for ownership, borrowing and the runtime portion of the introductory lesson. Preserve the six-lesson path, language comparisons, quizzes and device-local progress. Keep the loopback Axum API available for development.
2. **Curriculum.** Move more lessons into the versioned schema, add ownership and clone exercises, and validate runnable and intentionally invalid examples against rustc. Use comparisons to show where familiar mental models stop applying.
3. **MVP review.** Check the guided path on desktop and mobile, keyboard and screen reader navigation, and the static bundle under its production security policy. Review dependencies and learner-facing terminology before making the repository public.
4. **Launch.** Create a separate Netlify project, verify its deployment and headers, and attach rust.sahansera.dev. The published site consists of static assets and runs the guided event simulations in the browser. Progress stays on the device.
