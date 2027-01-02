import { cachedTrace, loadTrace } from "./engine.js";
import { lessons } from "./lessons.js";
import { clearMemory, refreshMemory, renderMemory } from "./memory.js";

const $ = (id) => document.getElementById(id);
const languages = Object.keys(lessons[0].compare);
const pending = new WeakSet();
const failures = new WeakSet();
let lesson = lessonFromHash();
let step = 0;
let language = "C#";
let variant = false;
let done = new Set();

try {
  const stored = JSON.parse(localStorage.getItem("rustlens-done") ?? "[]");
  if (Array.isArray(stored)) {
    done = new Set(
      stored.filter((i) => Number.isInteger(i) && i >= 0 && i < lessons.length),
    );
  }
  const preferred = localStorage.getItem("rustlens-lang");
  if (languages.includes(preferred)) language = preferred;
} catch {}

function lessonFromHash() {
  const index = Number(location.hash.slice(1)) - 1;
  return Number.isInteger(index) && index >= 0 && index < lessons.length
    ? index
    : 0;
}

function activeView() {
  return variant ? lessons[lesson].variant : lessons[lesson];
}

function save() {
  try {
    localStorage.setItem("rustlens-done", JSON.stringify([...done]));
    localStorage.setItem("rustlens-lang", language);
  } catch {}
}

function go(index, focusLesson = false) {
  lesson = index;
  step = 0;
  variant = false;
  if (lessonFromHash() !== index) history.pushState(null, "", `#${index + 1}`);
  render();
  if (focusLesson) $("title").focus({ preventScroll: true });
  window.scrollTo({ top: 0 });
}

const escapeText = (text) =>
  text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
function colored(line) {
  return line
    .split(
      /("(?:[^"\\]|\\.)*"|\/\/.*$|\b(?:fn|let|mut|pub|struct|impl|mod|use|enum|match|Self|self|i32|i64|u32|u64)\b)/g,
    )
    .map((token, index) => {
      const text = escapeText(token);
      if (index % 2 === 0) return text;
      const kind = token.startsWith("//")
        ? "comment"
        : token.startsWith('"')
          ? "str"
          : "kw";
      return `<span class="${kind}">${text}</span>`;
    })
    .join("");
}

function renderCode(code, line) {
  $("code").innerHTML = code
    .map(
      (text, index) =>
        `<div class="line${index === line ? " current" : ""}"${index === line ? ' aria-current="step"' : ""}><span class="ln">${index + 1}</span><span>${colored(text)}</span></div>`,
    )
    .join("");
}

function renderDiagram(current, active) {
  const cells = (items, empty) =>
    items
      .map(
        ({ kind, name, state }) =>
          `<div class="cell ${kind}">${escapeText(name)}<span>${escapeText(state)}</span></div>`,
      )
      .join("") || `<p class="note">${empty}</p>`;
  $("stage").innerHTML = `<div class="zones">
    <section class="zone"><h3 class="zone-title">${escapeText(current.left)}</h3>${cells(active.left, "Not created yet")}</section>
    <section class="zone"><h3 class="zone-title">${escapeText(current.right)}</h3>${cells(active.right, "No active values")}</section>
  </div><p class="flow">${escapeText(active.flow)}</p>`;
}

async function prepareTrace(current, view) {
  if (pending.has(view)) return;
  pending.add(view);
  failures.delete(view);
  try {
    await loadTrace(current, view);
    if (activeView() === view && step >= cachedTrace(view).steps.length) {
      step = cachedTrace(view).steps.length - 1;
    }
  } catch {
    failures.add(view);
  } finally {
    pending.delete(view);
    if (activeView() === view) renderStep();
  }
}

function renderUnavailable(current, view) {
  const message = document.createElement("p");
  message.className = "note";
  const failed = failures.has(view);
  message.textContent = failed
    ? "The Rust simulation could not load."
    : "Loading Rust simulation…";
  $("stage").replaceChildren(message);
  if (failed) {
    const retry = document.createElement("button");
    retry.textContent = "Reload lesson";
    retry.onclick = () => location.reload();
    $("stage").append(retry);
  } else {
    prepareTrace(current, view);
  }
}

function renderTimeline(steps) {
  const timeline = $("steps");
  if (
    timeline.dataset.lesson !== String(lesson) ||
    timeline.dataset.variant !== String(variant) ||
    timeline.children.length !== steps.length
  ) {
    timeline.replaceChildren(
      ...steps.map((item, index) => {
        const point = document.createElement("li");
        const button = document.createElement("button");
        button.textContent = String(index + 1);
        button.setAttribute("aria-label", `Step ${index + 1}, ${item.title}`);
        button.onclick = () => {
          step = index;
          renderStep();
        };
        point.append(button);
        return point;
      }),
    );
    timeline.dataset.lesson = lesson;
    timeline.dataset.variant = variant;
  }
  [...timeline.children].forEach(({ firstElementChild }, index) => {
    firstElementChild.setAttribute(
      "aria-current",
      index === step ? "step" : "false",
    );
  });
}

function renderStep() {
  const current = lessons[lesson];
  const view = activeView();
  const trace = cachedTrace(view);
  const steps = trace?.steps ?? view.steps;
  const active = steps[step];
  const code = trace?.code ?? view.code;
  renderCode(code ?? [], active.line);

  const stage = $("stage");
  if (active.trace && trace) {
    renderMemory(stage, trace, active.frameIndex);
  } else {
    clearMemory(stage);
    if (active.trace) renderUnavailable(current, view);
    else renderDiagram(current, active);
  }

  $("variant").hidden = !current.variant;
  $("variant").setAttribute("aria-pressed", variant);
  $("phase").textContent = active.phase;
  $("stepTitle").textContent = active.title;
  $("description").textContent = active.desc;
  renderTimeline(steps);
  $("status").textContent = `${step + 1} / ${steps.length}`;
  const announcement = $("stepAnnouncement");
  let detail = active.desc;
  if (active.trace && !trace) {
    detail = failures.has(view)
      ? "The Rust simulation could not load."
      : "Loading Rust simulation.";
  } else if (active.trace && trace.frames[active.frameIndex].rejected) {
    detail +=
      " The simulator rejected this event and kept the previous memory state.";
  }
  const message = `${current.title}. Step ${step + 1} of ${steps.length}. ${active.title}. ${detail}`;
  if (announcement.textContent !== message) announcement.textContent = message;
  $("prev").disabled = step === 0;
  const final = step === steps.length - 1;
  $("next").disabled = final && (variant || (active.trace && !trace));
  if (final) $("next").removeAttribute("aria-keyshortcuts");
  else $("next").setAttribute("aria-keyshortcuts", "ArrowRight");
  $("next").textContent = final
    ? variant
      ? "Trace ended"
      : done.has(lesson)
        ? "Completed"
        : "Complete"
    : "Step";
}

const navButtons = lessons.map((item, index) => {
  const button = document.createElement("button");
  const number = document.createElement("span");
  number.className = "num";
  number.setAttribute("aria-hidden", "true");
  button.append(number, item.title);
  button.onclick = () => go(index);
  $("nav").append(button);
  $("mobileNav").add(new Option(item.title, index));
  return button;
});

function renderNav() {
  navButtons.forEach((button, index) => {
    button.classList.toggle("active", index === lesson);
    button.classList.toggle("done", done.has(index));
    button.setAttribute("aria-current", index === lesson ? "step" : "false");
    button.firstElementChild.textContent = done.has(index)
      ? "✓"
      : String(index + 1).padStart(2, "0");
  });
  $("mobileNav").value = lesson;
  $("progress").max = lessons.length;
  $("progress").value = done.size;
}

function chooseLanguage(preferred) {
  language = preferred;
  save();
  renderComparison();
}

const tabs = languages.map((key) => {
  const button = document.createElement("button");
  button.className = "tab";
  button.textContent = key;
  button.onclick = () => chooseLanguage(key);
  $("tabs").append(button);
  return button;
});

function renderComparison() {
  const [code, explanation] = lessons[lesson].compare[language];
  $("language").value = language;
  tabs.forEach((button, index) => {
    button.classList.toggle("active", languages[index] === language);
    button.setAttribute("aria-pressed", languages[index] === language);
  });
  $("comparison").textContent = code;
  $("comparisonNote").textContent = explanation;
}

function renderQuiz() {
  const current = lessons[lesson];
  $("question").textContent = current.q;
  $("feedback").textContent = "";
  $("feedback").className = "feedback";
  $("choices").replaceChildren(
    ...current.opts.map((option, index) => {
      const button = document.createElement("button");
      button.textContent = option;
      button.setAttribute("aria-pressed", "false");
      button.onclick = () => {
        const correct = index === current.answer;
        [...$("choices").children].forEach((choice, i) => {
          choice.className = i === index ? (correct ? "correct" : "wrong") : "";
          choice.setAttribute("aria-pressed", i === index);
        });
        $("feedback").textContent = correct
          ? `Correct. ${current.feedback}`
          : "Not quite. Try again.";
        $("feedback").className = `feedback ${correct ? "good" : "bad"}`;
      };
      return button;
    }),
  );
}

function renderReferences(references = []) {
  $("lessonReferences").hidden = references.length === 0;
  $("lessonReferenceLinks").replaceChildren(
    ...references.map(([label, url]) => {
      const item = document.createElement("li");
      const link = document.createElement("a");
      link.href = url;
      link.textContent = label;
      item.append(link);
      return item;
    }),
  );
}

function render() {
  const current = lessons[lesson];
  $("category").textContent = current.category;
  $("title").textContent = current.title;
  $("lead").textContent = current.lead;
  $("counter").textContent = `LESSON ${lesson + 1} / ${lessons.length}`;
  $("vizTitle").textContent = current.visualTitle;
  $("nextLesson").textContent =
    lesson === lessons.length - 1 ? "Review from start" : "Next lesson";
  renderNav();
  renderStep();
  renderComparison();
  renderQuiz();
  renderReferences(current.references);
}

const themeButton = $("theme");
const systemTheme = window.matchMedia("(prefers-color-scheme: dark)");
let themePreference;
try {
  const stored = localStorage.getItem("rustlens-theme");
  if (stored === "dark" || stored === "light") themePreference = stored;
} catch {}

function applyTheme() {
  const theme = themePreference ?? (systemTheme.matches ? "dark" : "light");
  document.documentElement.dataset.theme = theme;
  const label = `Switch to ${theme === "dark" ? "light" : "dark"} theme`;
  themeButton.setAttribute("aria-label", label);
  themeButton.title = label;
  refreshMemory($("stage"));
}

themeButton.onclick = () => {
  themePreference =
    document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  try {
    localStorage.setItem("rustlens-theme", themePreference);
  } catch {}
  applyTheme();
};
systemTheme.addEventListener("change", () => {
  if (!themePreference) applyTheme();
});
applyTheme();

$("language").onchange = (event) => chooseLanguage(event.target.value);
$("mobileNav").onchange = (event) => go(Number(event.target.value));
$("prev").onclick = () => {
  step--;
  renderStep();
};
$("reset").onclick = () => {
  step = 0;
  renderStep();
};
$("next").onclick = () => {
  const view = activeView();
  const steps = cachedTrace(view)?.steps ?? view.steps;
  if (step < steps.length - 1) step++;
  else {
    done.add(lesson);
    save();
    renderNav();
  }
  renderStep();
};
$("variant").onclick = () => {
  variant = !variant;
  step = variant ? 2 : 0;
  renderStep();
};
$("nextLesson").onclick = () => go((lesson + 1) % lessons.length, true);
document.querySelector(".skip-link").onclick = (event) => {
  event.preventDefault();
  $("title").focus();
};
window.addEventListener("keydown", (event) => {
  const { key, target } = event;
  if (key !== "ArrowLeft" && key !== "ArrowRight") return;
  if (
    event.defaultPrevented ||
    event.altKey ||
    event.ctrlKey ||
    event.metaKey ||
    event.shiftKey ||
    event.isComposing
  )
    return;
  if (
    target instanceof HTMLElement &&
    (target.isContentEditable ||
      target.closest("input, select, textarea, #code"))
  )
    return;

  const view = activeView();
  const steps = cachedTrace(view)?.steps ?? view.steps;
  const nextStep = step + (key === "ArrowLeft" ? -1 : 1);
  if (nextStep < 0 || nextStep >= steps.length) return;

  event.preventDefault();
  step = nextStep;
  renderStep();
});
window.addEventListener("hashchange", () => {
  const index = lessonFromHash();
  if (index !== lesson) go(index);
});
render();
