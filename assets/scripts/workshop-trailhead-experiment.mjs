import { getTrailheadCase, TRAILHEAD_CASES, trailheadSourceUrl } from "./workshop-trailhead-replay.mjs";
import { changeWorkbenchScenario, readWorkbenchScenario } from "./workshop-instrument-state.mjs?v=20261211-replays";

export function renderTrailhead(content, { el, button, makeChoice, instrumentRoot, signal }) {
  const inline = Boolean(instrumentRoot && signal);
  const board = el("section", {
    class: "trailhead-board",
    "aria-label": "Trailhead support decision replay",
  });
  board.append(
    el(
      "p",
      { class: "trailhead-intro" },
      "Choose a fictional support case, then decide how to respond. The replay uses preset examples from the documented read-only demo.",
    ),
  );
  const grid = el("div", { class: "trailhead-grid" });
  const left = el("div", { class: "trailhead-case" });
  left.append(el("p", { class: "trailhead-label" }, "Select a case"));
  const select = el("select", {
    "aria-label": "Support scenario",
    class: "trailhead-select",
  });
  TRAILHEAD_CASES.forEach((item) =>
    select.append(el("option", { value: item.id }, item.title)),
  );
  const request = el("p", { class: "trailhead-request" });
  const evidence = el("p", { class: "trailhead-evidence" });
  const actions = el("div", {
    class: "trailhead-actions",
    role: "group",
    "aria-label": "Choose a support response",
  });
  left.append(
    select,
    request,
    evidence,
    el("p", { class: "trailhead-label" }, "Choose a response"),
    actions,
  );
  const right = el("div", {
    class: "trailhead-trace",
    "aria-live": "polite",
    "aria-atomic": "true",
  });
  grid.append(left, right);
  board.append(grid);
  content.append(board);
  let current = inline ? readWorkbenchScenario(instrumentRoot, "trailhead") : { caseId: "discount", choice: null };
  let drawnCase = null;
  let responseButtons = [];

  function change(patch) {
    if (inline) changeWorkbenchScenario(instrumentRoot, "trailhead", patch);
    else { current = { ...current, ...patch }; draw(); }
  }

  function draw() {
    const scenario = getTrailheadCase(current.caseId);
    if (drawnCase !== scenario.id) {
      drawnCase = scenario.id;
      select.value = scenario.id;
      request.textContent = scenario.request;
      evidence.textContent = scenario.evidence;
      responseButtons = scenario.choices.map((choice, index) =>
        button(choice.label, () => change({ choice: index }), "trailhead-action"));
      actions.replaceChildren(...responseButtons);
    }
    responseButtons.forEach((control, index) => control.setAttribute("aria-pressed", String(current.choice === index)));
    const choice = scenario.choices[current.choice];
    right.replaceChildren(el("p", { class: "trailhead-label" }, "Decision trace"));
    if (!choice) {
      right.append(el("p", { class: "trailhead-empty" }, "Choose a response to reveal the evidence and outcome."));
      return;
    }
    right.append(el("h4", {}, choice.result), el("p", {}, choice.trace));
    const details = el("dl", { class: "trailhead-outcome" });
    const source = el("dd");
    source.append(el("a", { href: trailheadSourceUrl(scenario.id) }, choice.source));
    details.append(
      el("dt", {}, "Evidence"),
      source,
      el("dt", {}, "Escalation"),
      el("dd", {}, choice.escalation),
      el("dt", {}, "Business action"),
      el("dd", {}, "None in this replay"),
    );
    right.append(details);
  }

  select.addEventListener("change", () => change({ caseId: select.value, choice: null }), inline ? { signal } : undefined);
  if (inline) instrumentRoot.addEventListener("workbenchscenario", event => {
    if (event.detail.station !== "trailhead") return;
    current = event.detail.state ?? readWorkbenchScenario(instrumentRoot, "trailhead");
    draw();
  }, { signal });
  draw();
  makeChoice(
    content,
    "What boundary does this design demonstrate?",
    [
      {
        label:
          "Ground answers in policy and report requests separately from completed actions.",
        correct: true,
        feedback:
          "Correct. The documented service exposes evidence and escalation while keeping business actions read-only.",
      },
      {
        label:
          "A fluent answer proves the assistant completed the requested action.",
        correct: false,
        feedback:
          "The documented API is read-only: a request or explanation is not proof of a cancellation or refund.",
      },
    ],
    () => {},
  );
}
