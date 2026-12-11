import { INITIAL_ARIES_STATE, runAriesIntake } from "./aries-intake.mjs";
import { nextPicoChargeStep, PICO_STEPS_PER_TAU } from "./pico-charge.mjs";

const DEFAULT_SCENARIOS = Object.freeze({
  pico: Object.freeze({ step: PICO_STEPS_PER_TAU, powered: true }),
  quality: Object.freeze({ trace: "nominal" }),
  microgrid: Object.freeze({ charge: 50, gridAvailable: true, demand: 100, solar: 100, interval: 5 }),
  aries: INITIAL_ARIES_STATE,
  can: Object.freeze({ replay: "baseline", frame: 0 }),
  trailhead: Object.freeze({ caseId: "discount", choice: null }),
});
const scenariosByWorkshop = new WeakMap();

export function readWorkbenchScenario(root, station) {
  return scenariosByWorkshop.get(root)?.get(station) ?? DEFAULT_SCENARIOS[station];
}

export function changeWorkbenchScenario(root, station, patch) {
  const previous = readWorkbenchScenario(root, station);
  if (!previous || Object.entries(patch).every(([name, value]) => previous[name] === value)) return false;
  const state = Object.freeze({ ...previous, ...patch });
  let scenarios = scenariosByWorkshop.get(root);
  if (!scenarios) {
    scenarios = new Map();
    scenariosByWorkshop.set(root, scenarios);
  }
  scenarios.set(station, state);
  root.dispatchEvent(new CustomEvent("workbenchscenario", { detail: { station, state } }));
  return true;
}

export function resetWorkbenchScenario(root, station) {
  return changeWorkbenchScenario(root, station, DEFAULT_SCENARIOS[station]);
}

export function advancePicoCharge(root, { powerOnIfOff = false } = {}) {
  const current = readWorkbenchScenario(root, "pico");
  if (!current.powered && !powerOnIfOff) return false;
  return changeWorkbenchScenario(root, "pico", {
    step: current.powered ? nextPicoChargeStep(current.step) : 0,
    powered: true,
  });
}

export function togglePicoPower(root) {
  const { powered } = readWorkbenchScenario(root, "pico");
  return changeWorkbenchScenario(root, "pico", { step: 0, powered: !powered });
}

export function operateAriesIntake(root, command) {
  return changeWorkbenchScenario(root, "aries", runAriesIntake(readWorkbenchScenario(root, "aries"), command));
}
