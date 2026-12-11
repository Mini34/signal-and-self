import { classifyVoltageRms, rms, simulateEvening, waveform } from "./workshop-electrical-models.mjs";
import { changeWorkbenchScenario, readWorkbenchScenario } from "./workshop-instrument-state.mjs?v=20261211-aries";

const SIGNALS = ["nominal", "sag", "swell"];
const NOMINAL_TRACE = waveform("nominal");
const clock = (minute) => `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;
const kw = (value) => `${value.toFixed(1)} kW`;

export function initializeBenchControls(root, screenNames, paint) {
  const panels = new Map([...root.querySelectorAll("[data-bench-station]")]
    .filter((panel) => screenNames.includes(panel.dataset.benchStation))
    .map((panel) => [panel.dataset.benchStation, panel]));
  const events = new AbortController();
  const options = { signal: events.signal };
  let active = null;

  function update(id) {
    const panel = panels.get(id);
    if (!panel) return;
    const state = readWorkbenchScenario(root, id);
    const scenario = id === "quality" ? state.trace : state.gridAvailable ? "connected" : "outage";
    let graphics;
    let readings;
    if (id === "quality") {
      const points = scenario === "nominal" ? NOMINAL_TRACE : waveform(scenario);
      const voltage = rms(points.map((point) => point.voltage));
      const condition = classifyVoltageRms(voltage);
      const classification = condition[0].toUpperCase() + condition.slice(1);
      graphics = { scenario, points, reference: NOMINAL_TRACE, voltage, classification };
      readings = { voltage: `${voltage.toFixed(0)} V RMS`, classification };
    } else {
      const { charge: startingCharge, gridAvailable, demand, solar, interval } = state;
      const rows = simulateEvening(startingCharge, gridAvailable, demand, solar);
      const row = rows[interval];
      const charge = row.charge * 100;
      const time = clock(row.minute);
      graphics = { scenario, interval, time, rows, row: { ...row, charge } };
      readings = {
        time, demand: kw(row.demand), solar: kw(row.solar), battery: kw(row.battery),
        grid: kw(row.grid), unserved: kw(row.unserved), charge: `${charge.toFixed(0)}%`,
      };
      const slider = panel.querySelector("[data-bench-interval]");
      slider.value = String(interval);
      slider.setAttribute("aria-valuetext", `${time}, interval ${interval + 1} of ${rows.length}`);
    }
    for (const button of panel.querySelectorAll("[data-bench-option]")) {
      button.setAttribute("aria-pressed", String(button.dataset.benchOption === scenario));
    }
    for (const value of panel.querySelectorAll("[data-bench-value]")) {
      const reading = readings[value.dataset.benchValue];
      if (value.textContent !== reading) value.textContent = reading;
    }
    paint(id, graphics);
  }

  function changeAtBench(id, changes) {
    if (changeWorkbenchScenario(root, id, changes) && window.innerWidth <= 760) {
      root.scrollIntoView({ block: "start", behavior: "instant" });
    }
  }

  function show(id) {
    active = id;
    for (const [station, panel] of panels) panel.hidden = station !== id;
    if (id) update(id);
  }

  function advance(id) {
    if (id !== active || !panels.has(id)) return;
    const state = readWorkbenchScenario(root, id);
    if (id === "quality") {
      changeAtBench(id, { trace: SIGNALS[(SIGNALS.indexOf(state.trace) + 1) % SIGNALS.length] });
    } else {
      const intervalCount = Number(panels.get(id).querySelector("[data-bench-interval]").max) + 1;
      changeAtBench(id, { interval: (state.interval + 1) % intervalCount });
    }
  }

  root.addEventListener("workbenchscenario", (event) => update(event.detail.station), options);
  for (const [id, panel] of panels) {
    panel.addEventListener("click", (event) => {
      const option = event.target.closest("[data-bench-option]")?.dataset.benchOption;
      if (id !== active || !option) return;
      changeAtBench(id, id === "quality" ? { trace: option } : { gridAvailable: option === "connected" });
    }, options);
    panel.querySelector("[data-bench-interval]")?.addEventListener("input", (event) => {
      if (id !== active) return;
      changeAtBench(id, { interval: Number(event.target.value) });
    }, options);
    update(id);
  }

  return { show, advance, dispose: () => { events.abort(); show(null); } };
}
