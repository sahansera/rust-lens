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

test("cloning and writing a String preserves the original allocation", async () => {
  const lesson = lessons.find(({ title }) => title === "Cloning owned data");
  const { steps, frames } = await loadTrace(lesson, lesson);
  assert.deepEqual(
    steps.map(({ frameIndex }) => frameIndex),
    [0, 1, 2, 2],
  );
  assert.ok(frames.every(({ rejected }) => rejected === null));
  assert.deepEqual(frames[1].snapshot.allocations, { 0: "draft", 1: "draft" });
  assert.deepEqual(frames[2].snapshot.allocations, {
    0: "draft",
    1: "draft v2",
  });
  assert.deepEqual(frames[2].snapshot.bindings, {
    draft: { kind: "owner", allocation: 0 },
    revised: { kind: "owner", allocation: 1 },
  });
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

test("lesson examples compile and intentionally incomplete examples are rejected", async () => {
  const ownership = JSON.parse(
    await readFile(new URL("../dist/lessons/ownership.json", import.meta.url)),
  );
  const directory = await mkdtemp(join(tmpdir(), "rust-lens-rustc-"));
  try {
    const compile = (code, emit = "metadata") =>
      spawnSync(
        "rustc",
        [
          "--edition=2021",
          `--emit=${emit}`,
          "-o",
          join(directory, emit === "link" ? "example" : "example.rmeta"),
          "-",
        ],
        { input: code, encoding: "utf8" },
      );

    for (const lesson of lessons) {
      const result = compile(
        lesson.source === ownership.id
          ? ownership.rust
          : lesson.code.join("\n"),
      );
      assert.equal(result.status, 0, `${lesson.title}\n${result.stderr}`);
    }

    const verifiedOutput = [
      ["Cloning owned data", "draft | draft v2\n", /^$/],
      ["Enums & exhaustive match", "Retry in 3s\nStop\n", /^$/],
      ["Errors with Result & ?", "Delay: 3000 ms\n", /^Invalid delay: /],
      [
        "Option & if let",
        "Job: test\nNo job at index 3\nFirst job: build\n",
        /^$/,
      ],
      [
        "Iterator ownership",
        "read build\nread test\nowned build!\nowned test!\n",
        /^$/,
      ],
    ];
    for (const [title, stdout, stderr] of verifiedOutput) {
      const lesson = lessons.find((item) => item.title === title);
      const result = compile(lesson.code.join("\n"), "link");
      assert.equal(result.status, 0, result.stderr);
      const run = spawnSync(join(directory, "example"), { encoding: "utf8" });
      assert.equal(run.status, 0, run.stderr);
      assert.equal(run.stdout, stdout);
      assert.match(run.stderr, stderr);
    }

    const enums = lessons.find(
      ({ title }) => title === "Enums & exhaustive match",
    );
    const iterator = lessons.find(({ title }) => title === "Iterator ownership");
    const invalid = [
      [
        iterator.code
          .join("\n")
          .replace(
            "let owned = jobs.into_iter();",
            "let owned = jobs.into_iter(); println!(\"{}\", jobs.len());",
          ),
        "E0382",
      ],
      [
        enums.code
          .filter((line) => !line.includes("Decision::Stop =>"))
          .join("\n"),
        "E0004",
      ],
      [ownership.rust.replace("// println!", "println!"), "E0382"],
      [lessons[3].variant.code.join("\n"), "E0502"],
      [
        lessons[4].code
          .join("\n")
          .replace("// account.balance", "account.balance"),
        "E0616",
      ],
    ];
    for (const [code, error] of invalid) {
      const result = compile(code);
      assert.equal(result.status, 1, result.stderr);
      assert.ok(result.stderr.includes(`error[${error}]`), result.stderr);
    }
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
