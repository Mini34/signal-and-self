const DEFAULT_SCENARIOS = Object.freeze({
  quality: Object.freeze({ trace: "nominal" }),
  microgrid: Object.freeze({ charge: 50, gridAvailable: true, demand: 100, solar: 100, interval: 5 }),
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
