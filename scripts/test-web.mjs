import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import init, { simulateTrace } from "../dist/wasm/rust_lens_wasm.js";
import { loadTrace } from "../dist/engine.js";
import { lessons } from "../dist/lessons.js";

await init({
  module_or_path: await readFile(
    new URL("../dist/wasm/rust_lens_wasm_bg.wasm", import.meta.url),
  ),
});

test("the browser ownership timeline uses structured events and one allocation", async (t) => {
  const source = new URL("../dist/lessons/ownership.json", import.meta.url);
  t.mock.method(globalThis, "fetch", async (url) => {
    assert.equal(url.href, source.href);
    return new Response(await readFile(source));
  });

  const lesson = lessons[2];
  const { code, steps, frames } = await loadTrace(lesson, lesson);
  assert.match(code[steps[4].line], /drop\(b\)/);
  assert.deepEqual(
    steps.map((step) => step.frameIndex),
    [0, 1, 1, 1, 2],
  );
  assert.deepEqual(frames[0].snapshot.allocations, { 0: "Hello" });
  assert.deepEqual(
    frames[1].snapshot.allocations,
    frames[0].snapshot.allocations,
  );
  assert.deepEqual(frames[1].snapshot.bindings, {
    a: { kind: "moved" },
    b: { kind: "owner", allocation: 0 },
  });
  assert.deepEqual(frames[2].snapshot.allocations, {});
});

test("the borrowing walkthrough shares, releases and writes through one allocation", async () => {
  const lesson = lessons[3];
  const { frames } = await loadTrace(lesson, lesson);
  assert.ok(frames.every((frame) => frame.rejected === null));
  assert.deepEqual(frames[1].snapshot.bindings.r, {
    kind: "shared",
    allocation: 0,
  });
  assert.equal(frames[2].snapshot.bindings.r, undefined);
  assert.deepEqual(frames[3].snapshot.bindings.w, {
    kind: "exclusive",
    allocation: 0,
  });
  assert.deepEqual(frames[4].snapshot.allocations, { 0: "Hi Rust" });
  assert.equal(frames[5].snapshot.bindings.w, undefined);
});

test("the alternative borrowing timeline rejects an overlap and keeps the last valid state", async () => {
  const lesson = lessons[3];
  const { frames } = await loadTrace(lesson, lesson.variant);
  assert.equal(frames.length, 3);
  assert.equal(frames[2].rejected, "borrow_conflict");
  assert.deepEqual(frames[2].snapshot, frames[1].snapshot);
});

test("the intro builds before running and keeps memory events at runtime", async () => {
  const lesson = lessons[0];
  const { steps, frames } = await loadTrace(lesson, lesson);
  assert.deepEqual(
    steps.map((step) => step.frameIndex),
    [-1, -1, -1, 0, 0, 1],
  );
  assert.deepEqual(
    steps.map(({ phase, line }) => [phase, line]),
    [
      ["Overview", null],
      ["Compile time", null],
      ["Runtime", 0],
      ["Runtime", 1],
      ["Runtime", 2],
      ["Runtime", 3],
    ],
  );
  assert.deepEqual(frames[0].snapshot.allocations, { 0: "Rust" });
  assert.equal(steps[3].frameIndex, steps[4].frameIndex);
  assert.deepEqual(frames[1].snapshot.allocations, {});
});

test("the adapter rejects malformed input and enforces its trace limits", () => {
  assert.throws(() => simulateTrace('{"kind":"allocate"}'), /Invalid events/);
  assert.throws(() => simulateTrace(" ".repeat(65537)), /64 KiB/);
  const event = { kind: "allocate", name: "a", value: "hi" };
  assert.throws(
    () => simulateTrace(JSON.stringify(Array(129).fill(event))),
    /128 events/,
  );
  assert.deepEqual(JSON.parse(simulateTrace("[]")), []);
});

test("rustc accepts the borrowing walkthrough and rejects the overlapping variant", async () => {
  const lesson = lessons[3];
  const directory = await mkdtemp(join(tmpdir(), "rust-lens-rustc-"));
  try {
    const compile = (code) =>
      spawnSync(
        "rustc",
        [
          "--edition=2021",
          "--emit=metadata",
          "-o",
          join(directory, "example.rmeta"),
          "-",
        ],
        { input: code.join("\n"), encoding: "utf8" },
      );
    const valid = compile(lesson.code);
    assert.equal(valid.status, 0, valid.stderr);
    const overlap = compile(lesson.variant.code);
    assert.equal(overlap.status, 1, overlap.stderr);
    assert.match(overlap.stderr, /error\[E0502\]/);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
