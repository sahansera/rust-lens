# Rust Lens roadmap

## First release

Rust Foundations covers the program lifecycle, syntax and expressions, ownership, borrowing, structs, and modules. The ownership, borrowing, and runtime memory diagrams use WebAssembly traces from the Rust engine. See the [release checklist](release.md) for publication.

## Foundations expansion

Cloning a String, exhaustive matches, recoverable errors, optional values, and iterator ownership extend the first course. Each new lesson includes runnable code and links to the official Rust documentation.

## After Foundations

- Introduce a course manifest with stable course and lesson IDs before adding a second course. Keep existing lesson links and saved progress working when the catalog grows.
- Move more lesson content into the versioned schema. Reuse the timeline, comparisons, quizzes, and memory diagrams across courses.
- Expand coverage with focused lessons on smart pointers, traits, and generics. Check runnable examples and intentional failures with rustc.
- Extend the simulation model when a lesson needs a new behavior. Concepts outside the memory model can use authored diagrams.
