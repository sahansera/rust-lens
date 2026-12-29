const memoryViews = new WeakMap();
const bindingLabels = {
  owner: "Owns",
  shared: "Shared borrow of",
  exclusive: "Exclusive borrow of",
};

function element(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function cell(name, detail, kind) {
  const node = element("div", `cell ${kind}`, name);
  node.append(element("span", "", detail));
  return node;
}

function zone(title, cells, empty) {
  const node = element("section", "zone");
  node.append(element("h3", "zone-title", title));
  if (cells.size) node.append(...cells.values());
  else node.append(element("p", "note", empty));
  return node;
}

function bindingCard(name, binding, bindings, frame) {
  if (binding.kind === "moved") {
    const dropped =
      frame.event.kind === "drop" &&
      frame.event.name === name &&
      !frame.rejected;
    return cell(
      name,
      dropped ? "Dropped" : "Value no longer available",
      "moved",
    );
  }

  let detail = `${bindingLabels[binding.kind]} allocation #${binding.allocation}`;
  if (binding.kind === "owner") {
    const borrows = Object.values(bindings).filter(
      (other) => other.allocation === binding.allocation,
    );
    if (borrows.some((other) => other.kind === "exclusive")) {
      detail += " · access through exclusive borrow";
    } else if (borrows.some((other) => other.kind === "shared")) {
      detail += " · shared reads only";
    }
  }

  return cell(
    name,
    detail,
    binding.kind === "shared" ? "borrow" : binding.kind,
  );
}

function animateCards(cards, style) {
  for (const card of cards) {
    card?.animate(style, { duration: 340, easing: "ease-out" });
  }
}

function animateChanges(frame, previous, stack, heap, heapZone) {
  const before = previous?.snapshot;
  animateCards(
    [...stack]
      .filter(([name]) => !Object.hasOwn(before?.bindings ?? {}, name))
      .map(([, card]) => card),
    [{ opacity: 0.15 }, { opacity: 1 }],
  );
  animateCards(
    [...heap]
      .filter(([id]) => !Object.hasOwn(before?.allocations ?? {}, id))
      .map(([, card]) => card),
    [
      {
        opacity: 0.15,
        boxShadow:
          "0 0 0 4px color-mix(in srgb, var(--orange) 30%, transparent)",
      },
      { opacity: 1, boxShadow: "none" },
    ],
  );
  if (frame.event.kind === "write") {
    animateCards(
      [
        heap.get(
          String(frame.snapshot.bindings[frame.event.through].allocation),
        ),
      ],
      [
        {
          boxShadow:
            "0 0 0 4px color-mix(in srgb, var(--exclusive) 40%, transparent)",
        },
        { boxShadow: "none" },
      ],
    );
  }
  if (frame.event.kind === "drop") {
    animateCards(
      [heapZone],
      [{ borderColor: "var(--orange)" }, { borderColor: "var(--zone-border)" }],
    );
  }
}

function arrow(context, x, y, endX, endY, kind, color, opacity) {
  const mid = (x + endX) / 2;
  context.globalAlpha = opacity;
  context.setLineDash(kind === "shared" ? [4, 3] : []);
  context.strokeStyle = context.fillStyle = color;
  context.lineWidth = kind === "owner" ? 2.5 : 2;
  context.beginPath();
  context.moveTo(x, y);
  context.bezierCurveTo(mid, y, mid, endY, endX - 5, endY);
  context.stroke();
  context.beginPath();
  context.moveTo(endX, endY);
  context.lineTo(endX - 6, endY - 3.5);
  context.lineTo(endX - 6, endY + 3.5);
  context.fill();
}

function connectCards(zones, frame, previous, stack, heap, animate) {
  const canvas = element("canvas", "memory-links");
  canvas.setAttribute("aria-hidden", "true");
  const context = canvas.getContext("2d");
  if (!context || !heap.size) return;
  zones.append(canvas);

  const connections = new Map();
  for (const [name, binding] of Object.entries(frame.snapshot.bindings)) {
    if (binding.kind === "moved") continue;
    const id = String(binding.allocation);
    if (!connections.has(id)) connections.set(id, []);
    connections.get(id).push({
      kind: binding.kind,
      card: stack.get(name),
      entering: animate && !previous?.snapshot.bindings[name],
      movingFrom:
        animate && frame.event.kind === "move" && frame.event.to === name
          ? stack.get(frame.event.from)
          : undefined,
    });
  }

  const started = performance.now();
  let request;
  let colors;
  function draw(now) {
    const bounds = zones.getBoundingClientRect();
    const scale = window.devicePixelRatio;
    const width = Math.round(bounds.width * scale);
    const height = Math.round(bounds.height * scale);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    context.setTransform(scale, 0, 0, scale, 0, 0);
    context.clearRect(0, 0, bounds.width, bounds.height);
    const progress = animate ? Math.min(1, (now - started) / 420) : 1;
    const eased = 1 - (1 - progress) ** 3;

    for (const [id, links] of connections) {
      const target = heap.get(id).getBoundingClientRect();
      links.forEach(({ kind, card, entering, movingFrom }, index) => {
        const source = card.getBoundingClientRect();
        const origin = movingFrom?.getBoundingClientRect() ?? source;
        const originY = origin.top + origin.height / 2;
        const sourceY = source.top + source.height / 2;
        const endY =
          target.top + (target.height * (index + 1)) / (links.length + 1);
        arrow(
          context,
          source.right + 2 - bounds.left,
          originY + (sourceY - originY) * eased - bounds.top,
          target.left - 2 - bounds.left,
          endY - bounds.top,
          kind,
          colors[kind],
          entering && !movingFrom ? eased : 1,
        );
      });
    }

    if (progress < 1) request = requestAnimationFrame(draw);
  }

  function refresh() {
    const styles = getComputedStyle(zones);
    colors = {
      owner: styles.getPropertyValue("--orange").trim(),
      shared: styles.getPropertyValue("--blue").trim(),
      exclusive: styles.getPropertyValue("--exclusive").trim(),
    };
    cancelAnimationFrame(request);
    request = requestAnimationFrame(draw);
  }
  const observer = new ResizeObserver(refresh);
  observer.observe(zones);
  refresh();
  return {
    refresh,
    disconnect() {
      observer.disconnect();
      cancelAnimationFrame(request);
    },
  };
}

export function refreshMemory(stage) {
  memoryViews.get(stage)?.lines?.refresh();
}

export function clearMemory(stage) {
  memoryViews.get(stage)?.lines?.disconnect();
  memoryViews.delete(stage);
}

export function renderMemory(stage, trace, frameIndex) {
  const frame = trace.frames[frameIndex];
  const displayed = memoryViews.get(stage);
  if (displayed?.trace === trace && displayed.frame === frame) return;
  const previous =
    displayed?.trace === trace && displayed.frame.index === frame.index - 1
      ? displayed.frame
      : undefined;
  const animate =
    (frame.index === 0 || previous) &&
    !frame.rejected &&
    !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  clearMemory(stage);

  const { bindings, allocations } = frame.snapshot;
  const stack = new Map(
    Object.entries(bindings).map(([name, binding]) => [
      name,
      bindingCard(name, binding, bindings, frame),
    ]),
  );
  const heap = new Map(
    Object.entries(allocations).map(([id, value]) => [
      id,
      cell(`Allocation #${id}`, JSON.stringify(value), "owner"),
    ]),
  );
  const heapZone = zone("Heap allocations", heap, "No live allocations");
  const zones = element("div", "zones memory-zones");
  zones.append(zone("Stack bindings", stack, "No active bindings"), heapZone);
  stage.replaceChildren(zones);

  if (frame.rejected) {
    const reason =
      frame.rejected === "borrow_conflict"
        ? "conflicting borrow"
        : frame.rejected.replaceAll("_", " ");
    stage.append(
      element(
        "p",
        "flow rejected",
        `Rejected: ${reason}. The snapshot is unchanged.`,
      ),
    );
  }

  const lines = connectCards(zones, frame, previous, stack, heap, animate);
  memoryViews.set(stage, { trace, frame, lines });
  if (animate) animateChanges(frame, previous, stack, heap, heapZone);
}
