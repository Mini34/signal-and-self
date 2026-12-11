import { ARIES_CAPACITY, INITIAL_ARIES_STATE, ariesIntakeMessage, runAriesIntake } from "./aries-intake.mjs";
import { operateAriesIntake, readWorkbenchScenario } from "./workshop-instrument-state.mjs?v=20261211-replays";

export function renderAries(content, { el, button, makeChoice, instrumentRoot, signal }) {
  const shared = Boolean(instrumentRoot && signal);
  let state = shared ? readWorkbenchScenario(instrumentRoot, "aries") : INITIAL_ARIES_STATE;
  let travel;
  const section = el("section", {
    class: "aries-experiment",
    "aria-label": "Aries intake experiment",
  });
  section.append(
    el(
      "p",
      { class: "lab-task" },
      "Feed the intake and compare the roller revision. The schematic illustrates the documented design changes.",
    ),
  );
  const modes = el("div", {
    class: "aries-modes",
    role: "group",
    "aria-label": "Intake version",
  });
  const early = button(
    "Early intake",
    () => operate("early"),
    "lab-choice aries-mode",
  );
  const revised = button(
    "Revised intake",
    () => operate("revised"),
    "lab-choice aries-mode",
  );
  early.dataset.ariesMode = "early";
  revised.dataset.ariesMode = "revised";
  modes.append(early, revised);
  const caption = el("p", { class: "aries-caption" });
  const board = el("div", { class: "aries-board", "aria-hidden": "true" });
  const stages = el("div", { class: "aries-stages" });
  for (const [number, label] of [
    ["01", "Guide"],
    ["02", "Lift"],
    ["03", "Carry"],
  ]) {
    const stage = el("div", { class: "aries-stage" });
    stage.append(el("span", {}, number), el("strong", {}, label));
    stages.append(stage);
  }
  const machine = el("div", { class: "aries-machine" });
  machine.innerHTML = `
    <div class="aries-bumpers"><i></i><i></i><span>Flexible bumpers</span></div>
    <div class="aries-path">
      <div class="aries-ramp"></div><div class="aries-roller aries-roller-one"></div>
      <div class="aries-roller aries-roller-two"></div><div class="aries-travel-ball"></div>
      <span>Two rollers + ramp</span>
    </div>
    <div class="aries-bay"><div class="aries-slots"><i></i><i></i><i></i></div><span>Capacity · 3</span></div>`;
  const path = machine.querySelector(".aries-path");
  const ball = path.querySelector(".aries-travel-ball");
  board.append(stages, machine);
  const actions = el("div", { class: "aries-actions" });
  const feed = button("Feed a ball", () => operate("feed"), "lab-choice aries-feed");
  feed.dataset.ariesFeed = "";
  const empty = button(
    "Empty carrier",
    () => operate("empty"),
    "lab-choice aries-empty",
  );
  empty.dataset.ariesEmpty = "";
  actions.append(feed, empty);
  const status = el("p", {
    class: "aries-status",
    role: "status",
    "aria-live": "polite",
    "data-aries-status": "",
  });
  const choice = el("div", { class: "aries-question" });
  section.append(modes, caption, board, actions, status, choice);
  content.append(section);
  makeChoice(
    choice,
    "What design lesson does this comparison support?",
    [
      {
        label:
          "Give the intake wider wheels and flexible spokes to help avoid catching.",
        correct: true,
        feedback:
          "Yes. The team widened the intake wheels and thinned their spokes so they could flex around the ball.",
      },
      {
        label: "Add more balls beyond the carrier’s three-ball capacity.",
        correct: false,
        feedback:
          "The documented capacity is up to three balls. Changing the load does not address the catching problem.",
      },
      {
        label: "The model proves the revised intake never catches.",
        correct: false,
        feedback:
          "Measuring intake reliability would require hardware tests across operating conditions.",
      },
    ],
    () => {},
  );
  function operate(command) {
    if (shared) operateAriesIntake(instrumentRoot, command);
    else update(runAriesIntake(state, command), command === "feed");
  }

  function update(next, animate = false) {
    state = next;
    const { revision, outcome, occupied } = state;
    travel?.cancel();
    section.dataset.ariesRevision = revision;
    section.dataset.ariesOutcome = outcome;
    early.setAttribute("aria-pressed", String(revision === "early"));
    revised.setAttribute("aria-pressed", String(revision === "revised"));
    caption.textContent =
      revision === "early"
        ? "Early wheels · catching in the ball’s holes was a problem."
        : "Revised wheels · wider wheels and thinner spokes flex around the ball.";
    board.querySelectorAll(".aries-slots i").forEach((slot, index) => slot.classList.toggle("is-filled", index < occupied));
    status.textContent = `${ariesIntakeMessage(state)} Carrier: ${occupied} / ${ARIES_CAPACITY}.`;
    if (
      animate && outcome === "fed" && section.getClientRects().length &&
      !section.closest('[data-room-motion-off="true"]') &&
      !globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    ) {
      const { width, height } = path.getBoundingClientRect();
      travel = ball.animate?.(
        [
          { transform: `translate(${-0.63 * width}px, ${0.22 * height}px)` },
          { transform: "translate(0, 0)" },
        ],
        { duration: 440, easing: "ease-out" },
      );
    }
  }
  if (shared) {
    instrumentRoot.addEventListener("workbenchscenario", (event) => {
      if (event.detail.station === "aries") update(event.detail.state, true);
    }, { signal });
  }
  update(state);
}
