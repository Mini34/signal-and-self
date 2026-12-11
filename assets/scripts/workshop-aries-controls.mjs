import { ARIES_CAPACITY, ariesIntakeMessage } from "./aries-intake.mjs";
import { operateAriesIntake, readWorkbenchScenario } from "./workshop-instrument-state.mjs?v=20261211-replays";

export function initializeAriesControls(workshop) {
  const panel = workshop.querySelector("[data-aries-bench]");
  if (!panel) return null;
  const controls = [...panel.querySelectorAll("[data-aries-action]")];
  const modes = controls.filter((control) => control.hasAttribute("aria-pressed"));
  const slots = [...panel.querySelectorAll("[data-aries-carrier-slot]")];
  const count = panel.querySelector("[data-aries-bench-count]");
  const status = panel.querySelector("[data-aries-bench-status]");
  const events = new AbortController();
  const options = { signal: events.signal };
  let paintScene;

  function render(state, animate = false) {
    panel.dataset.ariesOutcome = state.outcome;
    for (const mode of modes) mode.setAttribute("aria-pressed", String(mode.dataset.ariesAction === state.revision));
    slots.forEach((slot, index) => slot.toggleAttribute("data-filled", index < state.occupied));
    const text = `${state.occupied} of ${ARIES_CAPACITY}`;
    const message = ariesIntakeMessage(state);
    if (count.textContent !== text) count.textContent = text;
    if (status.textContent !== message) status.textContent = message;
    paintScene?.(state, { animate });
  }

  const read = () => readWorkbenchScenario(workshop, "aries");
  for (const control of controls) {
    control.addEventListener("click", () => operateAriesIntake(workshop, control.dataset.ariesAction), options);
  }
  workshop.addEventListener("workbenchscenario", (event) => {
    if (event.detail.station !== "aries") return;
    const { state } = event.detail;
    render(state, state.outcome === "catch" || state.outcome === "fed");
  }, options);
  render(read());

  return {
    feed: () => operateAriesIntake(workshop, "feed"),
    setPainter(painter) {
      paintScene = painter;
      if (painter) render(read());
    },
    dispose: () => events.abort(),
  };
}
