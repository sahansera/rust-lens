function element(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

const bindingLabels = {
  owner: "Owns",
  shared: "Shared borrow of",
  exclusive: "Exclusive borrow of",
};

function cell(name, detail, kind) {
  const node = element("div", `cell ${kind}`, name);
  node.append(element("span", "", detail));
  return node;
}

function zone(title, cells, empty) {
  const node = element("section", "zone");
  node.append(element("h3", "zone-title", title));
  if (cells.length) node.append(...cells);
  else node.append(element("p", "note", empty));
  return node;
}

export function renderMemory(stage, frame) {
  const { bindings, allocations } = frame.snapshot;
  const stack = Object.entries(bindings).map(([name, binding]) => {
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
    const access = Object.values(bindings);
    const exclusive = access.some(
      (other) =>
        other.allocation === binding.allocation && other.kind === "exclusive",
    );
    const shared = access.some(
      (other) =>
        other.allocation === binding.allocation && other.kind === "shared",
    );
    let detail = `${bindingLabels[binding.kind]} allocation #${binding.allocation}`;
    if (binding.kind === "owner" && exclusive)
      detail += " · access through exclusive borrow";
    if (binding.kind === "owner" && shared) detail += " · shared reads only";
    return cell(name, detail, binding.kind === "owner" ? "owner" : "borrow");
  });
  const heap = Object.entries(allocations).map(([id, value]) =>
    cell(`Allocation #${id}`, JSON.stringify(value), "owner"),
  );
  const zones = element("div", "zones");
  zones.append(
    zone("Stack bindings", stack, "No active bindings"),
    zone("Heap allocations", heap, "No live allocations"),
  );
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
}
