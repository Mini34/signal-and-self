import { describeCanReplay, CAN_REPLAYS } from "./workshop-can-replay.mjs";
import { getTrailheadCase, TRAILHEAD_CASES } from "./workshop-trailhead-replay.mjs";
import { changeWorkbenchScenario, readWorkbenchScenario } from "./workshop-instrument-state.mjs?v=20261211-replays";
import { frameMobileWorkshop } from "./workshop-frame.mjs";

const firstFlaggedFrame = CAN_REPLAYS.anomaly.findIndex((_, frame) =>
  describeCanReplay({ replay: "anomaly", frame }).findings.length > 0);

export function initializeReplayControls(root) {
  const can = root.querySelector("[data-can-bench]");
  const trailhead = root.querySelector("[data-trailhead-bench]");
  if (!can || !trailhead) return null;
  const events = new AbortController();
  const options = { signal: events.signal };
  const replayButtons = [...can.querySelectorAll("[data-can-replay]")];
  const nextFrame = can.querySelector("[data-can-next]");
  const frameIndex = can.querySelector("[data-can-index]");
  const frameId = can.querySelector("[data-can-id]");
  const flags = can.querySelector("[data-can-flags]");
  const finding = can.querySelector("[data-can-finding]");
  const cases = trailhead.querySelector("[data-trailhead-case]");
  const request = trailhead.querySelector("[data-trailhead-request]");
  const choices = [...trailhead.querySelectorAll("[data-trailhead-response]")];
  const outcome = trailhead.querySelector("[data-trailhead-outcome]");
  const decisionTrace = trailhead.querySelector("[data-trailhead-trace]");
  let paint = null;

  for (const entry of TRAILHEAD_CASES) cases.add(new Option(entry.title, entry.id));

  function drawCan() {
    const sample = describeCanReplay(readWorkbenchScenario(root, "can"));
    for (const button of replayButtons) {
      button.setAttribute("aria-pressed", String(button.dataset.canReplay === sample.replay));
    }
    frameIndex.textContent = `${sample.index + 1} of ${sample.total}`;
    frameId.textContent = sample.frame.id;
    flags.textContent = String(sample.findings.length);
    const flagged = sample.findings.length > 0;
    can.toggleAttribute("data-replay-flagged", flagged);
    finding.textContent = flagged ? sample.findings.at(-1) : "No configured rule flags through this frame.";
    nextFrame.textContent = sample.index === sample.total - 1 ? "Restart replay" : "Next frame";
    paint?.("can", sample);
  }

  function drawTrailhead() {
    const state = readWorkbenchScenario(root, "trailhead");
    const entry = getTrailheadCase(state.caseId);
    const response = entry.choices[state.choice];
    cases.value = entry.id;
    request.textContent = entry.request;
    for (const [index, button] of choices.entries()) {
      button.textContent = entry.choices[index].label;
      button.setAttribute("aria-pressed", String(state.choice === index));
    }
    trailhead.toggleAttribute("data-replay-flagged", state.choice === 1);
    outcome.textContent = response?.result ?? "Awaiting response";
    decisionTrace.textContent = response?.trace ?? "Choose a response to see the decision and its evidence.";
    paint?.("trailhead", { entry, choice: state.choice });
  }

  function change(station, patch) {
    if (changeWorkbenchScenario(root, station, patch)) frameMobileWorkshop(root);
  }

  function activate(station, action) {
    if (root.dataset.roomActive !== station) return;
    if (station === "can") {
      const { index, total } = describeCanReplay(readWorkbenchScenario(root, "can"));
      change("can", { frame: (index + 1) % total });
    } else if (station === "trailhead" && action === "next-case") {
      const { caseId } = readWorkbenchScenario(root, "trailhead");
      const index = TRAILHEAD_CASES.findIndex(entry => entry.id === caseId);
      change("trailhead", { caseId: TRAILHEAD_CASES[(index + 1) % TRAILHEAD_CASES.length].id, choice: null });
    } else if (station === "trailhead" && (action === 0 || action === 1)) {
      change("trailhead", { choice: action });
    }
  }

  for (const button of replayButtons) {
    button.addEventListener("click", () => {
      const replay = button.dataset.canReplay;
      change("can", { replay, frame: replay === "anomaly" ? Math.max(0, firstFlaggedFrame) : 0 });
    }, options);
  }
  nextFrame.addEventListener("click", () => activate("can"), options);
  cases.addEventListener("change", () => change("trailhead", { caseId: cases.value, choice: null }), options);
  for (const [index, button] of choices.entries()) {
    button.addEventListener("click", () => activate("trailhead", index), options);
  }
  root.addEventListener("workbenchscenario", ({ detail }) => {
    if (detail.station === "can") drawCan();
    if (detail.station === "trailhead") drawTrailhead();
  }, options);

  function setPainter(nextPainter) {
    paint = nextPainter;
    drawCan();
    drawTrailhead();
  }

  setPainter(null);
  return { setPainter, activate, dispose: () => events.abort() };
}
