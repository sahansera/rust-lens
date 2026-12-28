let engine;
const sources = new Map();
const traces = new WeakMap();

export async function loadTrace(lesson, view) {
  const [simulate, source] = await Promise.all([
    (engine ??= import("./wasm/rust_lens_wasm.js")
      .then(async (module) => {
        await module.default();
        return module.simulateTrace;
      })
      .catch((error) => {
        engine = undefined;
        throw error;
      })),
    lesson.source ? loadSource(lesson.source) : undefined,
  ]);

  let frameIndex = -1;
  const events = [];
  const steps = view.steps.map((step) => {
    const authored = source?.steps[step.event];
    const event = authored?.event ?? step.event;
    if (event !== undefined) {
      events.push(event);
      frameIndex++;
    }
    return {
      ...step,
      line: authored ? authored.line - 1 : step.line,
      frameIndex,
    };
  });
  const frames = JSON.parse(simulate(JSON.stringify(events)));
  const trace = {
    code: source?.rust.split("\n") ?? view.code,
    steps: steps.filter((step) => step.frameIndex < frames.length),
    frames,
  };
  traces.set(view, trace);
  return trace;
}

export function cachedTrace(view) {
  return traces.get(view);
}

async function loadSource(id) {
  if (!sources.has(id)) {
    sources.set(
      id,
      fetch(new URL(`./lessons/${id}.json`, import.meta.url))
        .then((response) => {
          if (!response.ok)
            throw new Error(`Could not load lesson: ${response.status}`);
          return response.json();
        })
        .then((lesson) => {
          if (lesson.schema_version !== 1)
            throw new Error("Unsupported lesson format");
          return lesson;
        })
        .catch((error) => {
          sources.delete(id);
          throw error;
        }),
    );
  }
  return sources.get(id);
}
