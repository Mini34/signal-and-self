export const projectCaseUrl = (file, moduleUrl = import.meta.url) => new URL(`../../pages/${file}`, moduleUrl).href;
const CASE_URL = projectCaseUrl;

function loadExperiment(stem, renderer) {
  let loaded;
  return () => {
    if (loaded) return loaded;
    const url = new URL(`../styles/workshop-${stem}-experiment.css`, import.meta.url);
    url.search = new URL(import.meta.url).search;
    const stylesheet = document.createElement("link");
    stylesheet.rel = "stylesheet";
    stylesheet.href = url.href;
    const styles = new Promise((resolve, reject) => {
      stylesheet.addEventListener("load", resolve, { once: true });
      stylesheet.addEventListener("error", reject, { once: true });
      document.head.append(stylesheet);
    });
    loaded = Promise.all([renderer(), styles]).then(([render]) => render).catch(error => {
      stylesheet.remove();
      loaded = undefined;
      throw error;
    });
    return loaded;
  };
}

const PROJECTS = {
  pico: { title: "Pico 2 W bench lab", href: CASE_URL("project-pico-2w-ee-lab-tool.html"), render: renderPico },
  microgrid: { title: "Microgrid dispatch", href: CASE_URL("project-microgrid-controller-sim.html"), render: renderMicrogrid },
  quality: { title: "Power quality", href: CASE_URL("project-power-quality-lab.html"), render: renderQuality },
  can: { title: "CAN anomaly monitor", href: CASE_URL("project-can-bus-anomaly-lab.html"), render: renderCan },
  aries: { title: "Aries ball intake", href: CASE_URL("project-spartan-apex-aries.html"),
    load: loadExperiment("aries", () => import("./workshop-aries-experiment.mjs").then(module => module.renderAries)) },
  trailhead: { title: "Trailhead support replay", href: CASE_URL("project-trailhead-support-api.html"),
    load: loadExperiment("trailhead", () => import("./workshop-trailhead-experiment.mjs").then(module => module.renderTrailhead)) },
};
const STATIONS = Object.keys(PROJECTS);

// Kept in lockstep with engineering-demo.mjs; employer-lab.test.mjs checks parity.
const LOAD_KW = [6, 6, 7, 7, 7, 8, 8, 7];
const INTERVAL_HOURS = 0.25;
const BATTERY_KWH = 20;
const MIN_CHARGE = 0.15;
const MAX_BATTERY_OUTPUT_KW = 5;
const DISCHARGE_EFFICIENCY = 0.95;
const MAX_GRID_IMPORT_KW = 6;

export function simulateEvening(startingCharge, gridAvailable, demandPercent = 100, solarPercent = 100) {
  let charge = startingCharge / 100;
  const demandScale = Math.min(1.25, Math.max(1, demandPercent / 100));
  const solarScale = Math.min(1, Math.max(0, solarPercent / 100));
  return LOAD_KW.map((baseDemand, index) => {
    const hour = 17 + index * INTERVAL_HOURS;
    const demand = baseDemand * demandScale;
    const solar = 9 * Math.max(0, Math.sin(Math.PI * (hour - 6) / 12)) * solarScale;
    const deficit = Math.max(0, demand - solar);
    const gridLimit = gridAvailable ? MAX_GRID_IMPORT_KW : 0;
    const availableEnergy = Math.max(0, charge - MIN_CHARGE) * BATTERY_KWH;
    const availableOutput = availableEnergy * DISCHARGE_EFFICIENCY / INTERVAL_HOURS;
    const battery = Math.min(Math.max(0, deficit - gridLimit), MAX_BATTERY_OUTPUT_KW, availableOutput);
    const grid = Math.min(deficit - battery, gridLimit);
    const unserved = Math.max(0, deficit - battery - grid);
    charge = Math.max(MIN_CHARGE, charge - battery * INTERVAL_HOURS / DISCHARGE_EFFICIENCY / BATTERY_KWH);
    charge = Number(charge.toFixed(5));
    return { minute: 17 * 60 + index * 15, demand, solar, battery, grid, unserved, charge };
  });
}

const round = (n, digits = 2) => Number(n).toFixed(digits);
const SVG_NS = "http://www.w3.org/2000/svg";
function svg(tag, attrs = {}) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
  return node;
}
function makePlot(_label, width = 420, height = 190) {
  const plot = svg("svg", { viewBox: `0 0 ${width} ${height}`, role: "presentation", "aria-hidden": "true", focusable: "false", class: "lab-plot" });
  plot.style.display = "block"; plot.style.width = "100%"; plot.style.height = "auto";
  return plot;
}
function addPlotAxes(plot, width = 420, height = 190) {
  plot.append(svg("path", { d: `M36 12 V${height - 28} H${width - 12}`, fill: "none", stroke: "currentColor", "stroke-width": 1 }));
}
function appendCurve(plot, values, { color, dash = "", width = 420, height = 190, min = 0, max = 1 }) {
  const left = 36, right = width - 12, top = 12, bottom = height - 28;
  const d = values.map((value, i) => `${i ? "L" : "M"}${left + (right - left) * i / (values.length - 1)},${bottom - (value - min) / (max - min) * (bottom - top)}`).join(" ");
  plot.append(svg("path", { d, fill: "none", stroke: color, "stroke-width": 2.5, "stroke-dasharray": dash, "vector-effect": "non-scaling-stroke" }));
}
const el = (tag, attrs = {}, text = "") => {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (key === "class") node.className = value;
    else if (key === "type") node.type = value;
    else if (key === "value") node.value = value;
    else if (key === "min" || key === "max" || key === "step") node.setAttribute(key, value);
    else node.setAttribute(key, value);
  }
  if (text) node.textContent = text;
  return node;
};

function button(label, action, className = "lab-choice") {
  const node = el("button", { type: "button", class: className }, label);
  node.addEventListener("click", action);
  return node;
}

function makeChoice(parent, prompt, choices, onAnswer) {
  parent.append(el("h3", {}, prompt));
  const controls = el("div", { class: "lab-controls" });
  const feedback = el("p", { class: "lab-status", role: "status", "aria-live": "polite" }, "Choose an answer to inspect the evidence.");
  const hint = el("p", { class: "lab-task" }, "Hint: compare the measured evidence with the stated constraint.");
  const hintButton = button("Show hint", () => { hint.hidden = false; hintButton.disabled = true; }, "lab-hint");
  hint.hidden = true;
  for (const choice of choices) controls.append(button(choice.label, () => {
    const correct = typeof choice.correct === "function" ? choice.correct() : choice.correct;
    const explanation = typeof choice.feedback === "function" ? choice.feedback() : choice.feedback;
    feedback.textContent = correct ? explanation : `Not quite. ${explanation}`;
    feedback.dataset.outcome = correct ? "correct" : "try-again";
    onAnswer(correct);
    parent.dispatchEvent(new CustomEvent("labanswer", { bubbles: true, detail: { correct } }));
  }));
  parent.append(controls, hintButton, hint, feedback);
  return { feedback, controls, hint };
}

function renderPico(content) {
  content.append(el("p", { class: "lab-task" }, "Switch between the recorded Power/Energy example and an illustrative RC fit. The reported RC time constant is hardware evidence; the smooth curves below are calculations from those values, not captured hardware samples."));
  const controls = el("div", { class: "lab-controls" });
  const mode = el("select", { "aria-label": "Pico recorded example" });
  mode.append(el("option", { value: "rc" }, "RC time-constant comparison"), el("option", { value: "power" }, "Power / energy recorded example"));
  const samples = [0, .35, .7, 1.05, 1.4, 1.75, 2.1, 2.45, 2.8, 3.15];
  const range = el("input", { type: "range", min: "0", max: String(samples.length - 1), step: "1", value: "0", "aria-label": "RC sample cursor" });
  controls.append(mode, range);
  const chart = el("div", { class: "lab-chart" });
  const plot = makePlot("Illustrative RC fitted curves"); addPlotAxes(plot);
  const legend = el("p", { class: "lab-chart-key" }, "Line key: recorded τ fit 1.076 s (solid); recorded τ fit 1.079 s (dashed); illustrative nominal fit τ 1.10 s (dotted). Curves are normalized to a unit step.");
  for (const [tau, dash, color] of [[1.076, "", "#2166ac"], [1.079, "7 4", "#b24b18"], [1.10, "2 4", "#26734d"]]) {
    appendCurve(plot, samples.map(t => 1 - Math.exp(-t / tau)), { color, dash });
  }
  const cursor = el("p", { class: "lab-status", role: "status", "aria-live": "polite" });
  const summary = el("p", { class: "lab-chart-summary" }, "Text summary: each illustrative curve rises from zero toward one; around one τ, the response is about 63.2%. The 1.076–1.079 s range is reported from hardware; 1.10 s is an illustrative nominal comparison assumption.");
  const record = el("p", { class: "lab-results" });
  const disclosure = el("details", { class: "lab-component" });
  disclosure.append(el("summary", {}, "Open the annotated prototype and component notes"));
  disclosure.append(el("p", {}, "The integrated prototype combines Pico 2 W, INA219 sensing, OLED display, a 1000 µF capacitor, load resistor, and manual switch. Callout leaders identify components, not wiring paths."));
  const photo = el("img", { src: new URL("../images/pico-2w-physical-annotated.webp", import.meta.url).href, alt: "Annotated Pico 2 W prototype with component callouts and close-up insets; leaders identify components, not wiring paths.", width: "2048", height: "1152", loading: "lazy" });
  photo.style.maxWidth = "100%"; photo.style.height = "auto";
  const readme = el("a", { href: "https://github.com/Mini34/pico-2w-power-transient-analyzer#verified-example-results" }, "View the project README evidence");
  disclosure.append(photo, readme);
  function update() {
    const isRC = mode.value === "rc";
    range.hidden = !isRC; plot.hidden = !isRC; summary.hidden = !isRC; cursor.hidden = !isRC; legend.hidden = !isRC;
    if (isRC) {
      const t = samples[Number(range.value)];
      cursor.textContent = `Cursor: ${t.toFixed(2)} s after the illustrative step. Fit values: τ=1.076 s → ${(1 - Math.exp(-t / 1.076)).toFixed(3)}; τ=1.079 s → ${(1 - Math.exp(-t / 1.079)).toFixed(3)}; assumed τ=1.10 s → ${(1 - Math.exp(-t / 1.10)).toFixed(3)}.`;
      record.textContent = "Hardware evidence: RC τ 1.076–1.079 s and capacitance estimates 1076–1079 µF. Illustrative comparison assumes nominal τ = 1.10 s; it is not a measured third run.";
    } else {
      cursor.hidden = true;
      record.textContent = "Recorded hardware example from the project README: 2.996 V, 0.469 A, 1.404 W. These values are a documented example, not a live reading from this page.";
    }
  }
  mode.addEventListener("change", update); range.addEventListener("input", update); update();
  chart.append(legend, plot, summary, cursor, record, disclosure);
  content.append(controls, chart);
  makeChoice(content, "Which statement matches the evidence?", [
    { label: "The modeled 1.10 s estimate is close to the recorded 1.076–1.079 s range.", correct: true, feedback: "Correct. The model is within about 2%; the prototype range is recorded hardware evidence." },
    { label: "The web model proves the prototype was retested today.", correct: false, feedback: "The page model cannot create new hardware evidence; the case study labels these as documented measurements." },
  ], correct => correct);
}

function renderMicrogrid(content) {
  content.append(el("p", { class: "lab-task" }, "Adjust starting charge, grid availability, demand, and solar. At 100% demand and solar the model matches the portfolio demo’s existing evening profile; the percentage controls scale that same profile."));
  const controls = el("div", { class: "lab-controls" });
  const label = el("label", {}, "Starting battery charge ");
  const range = el("input", { type: "range", min: "15", max: "100", step: "5", value: "70", "aria-label": "Starting battery charge percent" });
  const value = el("output", {}, "70%"); label.append(range, value);
  const demandLabel = el("label", {}, "Demand profile ");
  const demandInput = el("input", { type: "range", min: "100", max: "125", step: "5", value: "100", "aria-label": "Demand profile percent" });
  const demandValue = el("output", {}, "100%"); demandLabel.append(demandInput, demandValue);
  const solarLabel = el("label", {}, "Solar profile ");
  const solar = el("input", { type: "range", min: "0", max: "100", step: "10", value: "100", "aria-label": "Solar profile percent" });
  const solarValue = el("output", {}, "100%"); solarLabel.append(solar, solarValue);
  const grid = el("input", { type: "checkbox", checked: "checked", "aria-label": "Grid available" });
  const gridLabel = el("label", {}, "Grid available "); gridLabel.append(grid);
  const result = el("div", { class: "lab-results", "aria-live": "polite" });
  const chart = el("div", { class: "lab-chart" });
  const plot = makePlot("Microgrid source dispatch and demand", 500, 190); addPlotAxes(plot, 500, 190);
  const summary = el("p", { class: "lab-chart-summary" });
  const rows = el("ol", { class: "lab-intervals" });
  function update() {
    value.value = `${range.value}%`;
    demandValue.value = `${demandInput.value}%`; solarValue.value = `${solar.value}%`;
    const points = simulateEvening(Number(range.value), grid.checked, Number(demandInput.value), Number(solar.value));
    const demandEnergy = points.reduce((sum, row) => sum + row.demand * INTERVAL_HOURS, 0);
    const unserved = points.reduce((sum, row) => sum + row.unserved * INTERVAL_HOURS, 0);
    result.textContent = `Demand ${round(demandEnergy)} kWh. Unserved ${round(unserved)} kWh. Ending charge ${round(points.at(-1).charge * 100, 1)}%.`;
    summary.textContent = `Text summary: 8 intervals × 15 minutes. Demand setting ${demandInput.value}%; solar setting ${solar.value}%; grid ${grid.checked ? "available (import capped at 6 kW)" : "unavailable"}. Stacks below show solar, battery, grid, then unserved load; the dashed line is demand.`;
    const max = Math.max(10, ...points.map(p => p.demand + p.unserved));
    plot.replaceChildren(); addPlotAxes(plot);
    const barBase = 162, scale = 125 / max, barWidth = 24, gap = 26;
    const colors = ["#e1a82d", "#246a9a", "#26734d", "#9d3d32"];
    const demandPoints = [];
    points.forEach((p, i) => {
      let y = barBase;
      const x = 43 + i * (barWidth + gap);
      for (const [segment, color] of [[p.solar, colors[0]], [p.battery, colors[1]], [p.grid, colors[2]], [p.unserved, colors[3]]]) {
        if (segment <= 0) continue;
        const h = segment * scale;
        y -= h;
        plot.append(svg("rect", { x, y, width: barWidth, height: h, fill: color }));
      }
      const dx = x + barWidth / 2;
      demandPoints.push(`${dx},${barBase - p.demand * scale}`);
    });
    plot.append(svg("polyline", { points: demandPoints.join(" "), fill: "none", stroke: "#262626", "stroke-width": 2, "stroke-dasharray": "5 3" }));
    rows.replaceChildren(...points.map((p, i) => el("li", {}, `${String(Math.floor(p.minute / 60)).padStart(2, "0")}:${String(p.minute % 60).padStart(2, "0")} — demand ${round(p.demand)} kW; solar ${round(p.solar)}; battery ${round(p.battery)}; grid ${round(p.grid)}; unserved ${round(p.unserved)} kW; charge ${round(p.charge * 100, 1)}%.`)));
  }
  range.addEventListener("input", update); demandInput.addEventListener("input", update); solar.addEventListener("input", update); grid.addEventListener("change", update); update();
  controls.append(label, demandLabel, solarLabel, gridLabel);
  chart.append(el("p", { class: "lab-chart-key" }, "Stack key: solar (solid), battery (solid), grid (solid), unserved load (solid); demand is a dashed trace. The adjacent interval text gives exact values independent of color."), plot, summary, rows);
  content.append(controls, result, chart);
  makeChoice(content, "What is the defensible conclusion?", [
    { label: "Report unmet load when constrained sources cannot cover demand.", correct: true, feedback: "Yes. The simulation exposes unserved load instead of hiding an impossible balance." },
    { label: "The model proves voltage and protection behavior during an outage.", correct: false, feedback: "This supervisory model omits voltage dynamics, reactive power, protection, thermal behavior, and communication delay." },
  ], () => {});
}

// The source classifier uses strict thresholds: sag < 0.90× nominal; swell > 1.10× nominal.
// Source: github.com/Mini34/power-quality-lab/blob/17676df9/power_quality_lab/metrics.py
export function classifyVoltageRms(voltageRms, nominal = 120) {
  if (voltageRms < nominal * .90) return "voltage sag";
  if (voltageRms > nominal * 1.10) return "voltage swell";
  return "normal";
}
export function waveform(kind, count = 96, nominal = 120) {
  const rmsScale = kind === "sag" ? .80 : kind === "swell" ? 1.20 : 1;
  const voltagePeak = nominal * rmsScale * Math.SQRT2;
  const currentPeak = 2 * Math.SQRT2;
  return Array.from({ length: count }, (_, index) => {
    const phase = 2 * Math.PI * 4 * index / count;
    return { index, phase, voltage: voltagePeak * Math.sin(phase), current: currentPeak * Math.sin(phase - .2) };
  });
}
const rms = values => Math.sqrt(values.reduce((sum, value) => sum + value * value, 0) / values.length);
function renderQuality(content) {
  content.append(el("p", { class: "lab-task" }, "Choose a synthetic trace, inspect its RMS value, and diagnose the condition. Each trace shows four complete 60 Hz cycles from the teaching model."));
  const controls = el("div", { class: "lab-controls" });
  const scenario = el("select", { "aria-label": "Synthetic waveform scenario" });
  for (const [v, name] of [["nominal", "Trace A"], ["sag", "Trace B"], ["swell", "Trace C"]]) scenario.append(el("option", { value: v }, name));
  const range = el("input", { type: "range", min: "0", max: "95", step: "1", value: "0", "aria-label": "Waveform sample cursor" });
  const chart = el("div", { class: "lab-chart" });
  const plot = makePlot("Synthetic voltage and current waveform"); addPlotAxes(plot);
  const summary = el("p", { class: "lab-chart-summary" });
  const sourceLink = el("a", { href: "https://github.com/Mini34/power-quality-lab/blob/17676df9/power_quality_lab/metrics.py" }, "Inspect the threshold source at commit 17676df9");
  const cursor = el("p", { class: "lab-status", role: "status" });

  function update() {
    const data = waveform(scenario.value);
    const voltageRms = rms(data.map(point => point.voltage));
    const currentRms = rms(data.map(point => point.current));
    const selected = data[Number(range.value)];
    summary.textContent = `Text summary: four complete 60 Hz cycles, 96 paired samples. Theoretical voltage RMS ${voltageRms.toFixed(2)} V; synthetic nominal 120 V; limits are below 108 V for sag and above 132 V for swell. Current RMS ${currentRms.toFixed(2)} A.`;
    cursor.textContent = `Sample ${selected.index + 1} of ${data.length}: voltage ${selected.voltage.toFixed(1)} V, current ${selected.current.toFixed(2)} A.`;

    plot.replaceChildren(); addPlotAxes(plot);
    const voltageValues = data.map(point => .5 + .42 * point.voltage / (120 * Math.SQRT2));
    const currentValues = data.map(point => .5 + .42 * point.current / (4 * Math.SQRT2));
    appendCurve(plot, voltageValues, { color: "#2166ac" });
    appendCurve(plot, currentValues, { color: "#b24b18", dash: "6 3" });
  }
  scenario.addEventListener("change", update); range.addEventListener("input", update); update();
  controls.append(scenario, range); chart.append(el("p", { class: "lab-chart-key" }, "Line key: synthetic voltage (solid), synthetic current (dashed; plotted on a normalized display scale). Exact RMS values and the sample cursor are given in text."), plot, summary, cursor, sourceLink); content.append(controls, chart);
  const answer = makeChoice(content, "Using the source classifier’s strict thresholds, what is the condition of the selected waveform?", [
    { label: "Voltage sag", correct: () => scenario.value === "sag", feedback: "Correctly classified below 90% of nominal; this remains a synthetic diagnosis." },
    { label: "Normal voltage", correct: () => scenario.value === "nominal", feedback: "Correctly classified within the inclusive 90%–110% nominal band." },
    { label: "Voltage swell", correct: () => scenario.value === "swell", feedback: "Correctly classified above 110% of nominal; this remains a synthetic diagnosis." },
  ], () => {});
  scenario.addEventListener("change", () => {
    answer.feedback.textContent = "Compare the RMS with the limits, then choose a diagnosis.";
    delete answer.feedback.dataset.outcome;
  });
}

const CAN_BASELINE = [
  { id: "0x120", ms: 0, counter: 0, payload: "10 22 30 40" },
  { id: "0x121", ms: 20, counter: 0, payload: "11 23 31 41" },
  { id: "0x120", ms: 40, counter: 1, payload: "12 24 32 42" },
  { id: "0x121", ms: 60, counter: 1, payload: "13 25 33 43" },
];
const CAN_BURST = [...CAN_BASELINE, { id: "0x7FF", ms: 61, counter: 9, payload: "FF FF FF FF" }, { id: "0x7FF", ms: 62, counter: 9, payload: "FF FF FF FF" }];
export function inspectCan(frames) {
  const findings = [];
  let lastAt = -Infinity;
  const counters = new Map();
  const allowlist = new Set(["0x120", "0x121"]);
  for (const [i, frame] of frames.entries()) {
    const bytes = frame.payload.split(" ").map(x => Number.parseInt(x, 16));
    if (!/^0x[0-7][0-9A-F]{2}$/.test(frame.id)) findings.push(`Frame ${i + 1}: identifier outside standard 11-bit format.`);
    if (!allowlist.has(frame.id)) findings.push(`Frame ${i + 1}: identifier ${frame.id} is outside the synthetic allowlist.`);
    if (frame.ms - lastAt < 5) findings.push(`Frame ${i + 1}: interval ${frame.ms - lastAt} ms is below the synthetic 5 ms rate floor.`);
    if (bytes.some(x => x > 200)) findings.push(`Frame ${i + 1}: payload byte exceeds the synthetic 200 limit.`);
    const expected = counters.get(frame.id);
    if (expected !== undefined && frame.counter !== expected) findings.push(`Frame ${i + 1}: rolling counter ${frame.counter} does not match expected ${expected}.`);
    counters.set(frame.id, (frame.counter + 1) % 16);
    lastAt = frame.ms;
  }
  return findings;
}
function renderCan(content) {
  content.append(el("p", { class: "lab-task" }, "Replay a local synthetic frame set. This is defensive diagnosis only: it never connects to a bus, transmits, or modifies frames."));
  const controls = el("div", { class: "lab-controls" });
  const replay = button("Replay benign baseline", showBaseline);
  const anomaly = button("Replay synthetic anomaly", showAnomaly);
  const result = el("div", { class: "lab-results", role: "status", "aria-live": "polite" });
  const range = el("input", { type: "range", min: "0", max: String(CAN_BASELINE.length - 1), step: "1", value: "0", "aria-label": "Synthetic CAN frame cursor" });
  const log = el("ol", { class: "lab-frame-list" });
  let activeFrames = CAN_BASELINE;
  function display(frames) {
    activeFrames = frames;
    range.max = String(frames.length - 1); range.value = "0";
    updateFrame();
  }
  function updateFrame() {
    const index = Number(range.value);
    const frame = activeFrames[index];
    const findings = inspectCan(activeFrames.slice(0, index + 1));
    log.replaceChildren(el("li", {}, `Frame ${index + 1} of ${activeFrames.length}: ${frame.ms} ms · ID ${frame.id} · counter ${frame.counter} · data ${frame.payload}`));
    result.textContent = findings.length ? `Evidence through frame ${index + 1}: ${findings.join(" ")}` : `Evidence through frame ${index + 1}: no configured rule violation so far. A short baseline is not proof of general safety.`;
  }
  function showBaseline() { display(CAN_BASELINE); }
  function showAnomaly() { display(CAN_BURST); }
  range.addEventListener("input", updateFrame);
  controls.append(replay, anomaly); content.append(controls, el("p", { class: "lab-chart-summary" }, "Rules shown: synthetic identifier allowlist, 5 ms minimum interval, payload byte maximum 200, and 4-bit rolling counter continuity. This local replay does not connect to a CAN bus."), range, result, log);
  showBaseline();
  makeChoice(content, "Which explanation is supported by the selected replay?", [
    { label: "At least one configured rule is violated; report the frame and observed value.", correct: () => inspectCan(activeFrames).length > 0, feedback: "Correct. Report only the configured rule findings and observed synthetic frame values." },
    { label: "No configured rule violation appears in this short replay.", correct: () => inspectCan(activeFrames).length === 0, feedback: "Correct for this replay only. A short synthetic baseline does not prove general safety." },
    { label: "This identifies an attacker or proves the vehicle is compromised.", correct: false, feedback: "The simulator cannot identify intent or infer a real vehicle state." },
  ], () => {});
}

export function initializeEmployerLab(root = document.querySelector("[data-lab]")) {
  if (!root || root.dataset.labInitialized === "true") return () => {};
  const dialog = root.querySelector("[data-lab-dialog]");
  const title = root.querySelector("[data-lab-title]");
  const kicker = root.querySelector("[data-lab-kicker]");
  const content = root.querySelector("[data-lab-content]");
  const close = root.querySelector("[data-lab-close]");
  const next = root.querySelector("[data-lab-next]");
  const progress = root.querySelector("[data-lab-progress]");
  const soundToggle = root.querySelector("[data-lab-sound]");
  if (!dialog || !title || !content || !close || !next) return () => {};
  root.dataset.labInitialized = "true";
  const launches = [...root.querySelectorAll("[data-lab-open]")];
  const start = root.querySelector("[data-lab-start]");
  const visited = new Set();
  const completed = new Set();
  let active = "pico";
  let opener = null;
  let audioEnabled = false;
  let tutorial = false;
  let renderSequence = 0;
  function updateProgress() {
    const text = `Experiments visited: ${visited.size} of ${STATIONS.length}. Completed: ${completed.size} of ${STATIONS.length}.`;
    if (progress) progress.textContent = text;
    root.dispatchEvent(new CustomEvent("labprogress", { detail: { visited: [...visited], completed: [...completed] } }));
  }
  function ping() {
    if (!audioEnabled || !globalThis.AudioContext) return;
    try {
      const ctx = new AudioContext(); const oscillator = ctx.createOscillator(); const gain = ctx.createGain();
      oscillator.frequency.value = 660; gain.gain.setValueAtTime(0.035, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.09);
      oscillator.connect(gain); gain.connect(ctx.destination); oscillator.start(); oscillator.stop(ctx.currentTime + 0.09);
      oscillator.onended = () => ctx.close();
    } catch { /* Audio remains an optional enhancement. */ }
  }
  function markCorrect(isCorrect) { if (isCorrect) { completed.add(active); updateProgress(); ping(); } }
  function open(id, trigger, guided = false) {
    const sequence = ++renderSequence;
    active = STATIONS.includes(id) ? id : "pico"; tutorial = guided; opener = trigger;
    visited.add(active); updateProgress();
    const project = PROJECTS[active]; title.textContent = project.title;
    const index = STATIONS.indexOf(active);
    const following = STATIONS[index + 1];
    if (kicker) kicker.textContent = guided ? `Experiment ${index + 1} of ${STATIONS.length}` : "Project experiment";
    content.replaceChildren(); next.hidden = false;
    next.textContent = following ? `Next experiment · ${PROJECTS[following].title} →` : "View debrief →";
    const caseLink = root.querySelector("[data-lab-case]");
    if (caseLink) { caseLink.href = project.href; caseLink.textContent = "Case study"; }
    if (!dialog.open) {
      if (typeof dialog.showModal === "function") dialog.showModal(); else dialog.setAttribute("open", "");
    }
    content.scrollTop = 0;
    close.focus();
    const mount = renderer => {
      if (sequence !== renderSequence || !dialog.open) return;
      content.replaceChildren();
      renderer(content, { el, button, makeChoice });
      content.prepend(button("Reset station", () => render(active, opener, tutorial), "lab-reset"));
      content.scrollTop = 0;
    };
    if (project.load) {
      content.append(el("p", { role: "status" }, "Loading the experiment…"));
      project.load().then(mount).catch(() => {
        if (sequence !== renderSequence || !dialog.open) return;
        const retry = button("Retry experiment", () => render(id, trigger, guided));
        content.replaceChildren(el("p", { role: "status" }, "The experiment could not load. The case study is available below."), retry);
      });
    } else mount(project.render);
  }
  function render(id, trigger = opener, guided = false) {
    open(id, trigger, guided);
  }
  function showDebrief() {
    renderSequence += 1;
    title.textContent = "Lab debrief";
    if (kicker) kicker.textContent = `${completed.size} of ${STATIONS.length} experiments completed`;
    title.setAttribute("tabindex", "-1");
    next.hidden = true;
    content.replaceChildren();
    content.append(el("p", { class: "lab-task" }, "Your evidence trail for this visit. Completion means a correct evidence-based answer was selected; visited means the station was opened. Revisit any station or clear this in-tab debrief."));
    const list = el("ul", { class: "lab-results" });
    for (const id of STATIONS) {
      const state = completed.has(id) ? "Completed: correct evidence-based answer recorded." : visited.has(id) ? "Visited: no correct answer recorded yet." : "Not visited this session.";
      list.append(el("li", {}, `${PROJECTS[id].title} — ${state}`));
    }
    content.append(list);
    const revisit = el("div", { class: "lab-controls" });
    for (const id of STATIONS) revisit.append(button(`Revisit ${PROJECTS[id].title}`, () => render(id, opener, tutorial)));
    const reset = button("Reset debrief progress", () => {
      visited.clear(); completed.clear(); updateProgress(); showDebrief();
    }, "lab-reset");
    const finish = button("Close debrief", () => dialog.close(), "lab-choice");
    content.append(revisit, reset, finish);
    content.scrollTop = 0;
    const caseLink = root.querySelector("[data-lab-case]");
    if (caseLink) { caseLink.href = CASE_URL("initiatives.html"); caseLink.textContent = "Explore all project case studies"; }
    title.focus();
  }
  launches.forEach(button => { button.hidden = false; button.addEventListener("click", () => render(button.dataset.labOpen, button, false)); });
  if (start) { start.hidden = false; start.addEventListener("click", () => render(start.dataset.labStart || start.value || "pico", start, true)); }
  close.addEventListener("click", () => dialog.close());
  content.addEventListener("labanswer", event => markCorrect(event.detail.correct));
  dialog.addEventListener("click", event => { if (event.target === dialog) dialog.close(); });
  dialog.addEventListener("close", () => { if (opener?.isConnected) opener.focus(); opener = null; });
  if (soundToggle) {
    soundToggle.hidden = false;
    soundToggle.setAttribute("aria-pressed", "false");
    soundToggle.addEventListener("click", () => {
      audioEnabled = !audioEnabled;
      soundToggle.setAttribute("aria-pressed", audioEnabled ? "true" : "false");
      soundToggle.textContent = audioEnabled ? "Sound on" : "Sound off";
    });
  }
  const motionToggle = root.querySelector("[data-lab-motion]");
  const motionPreference = globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  root.classList.toggle("lab-motion-paused", motionPreference);
  if (motionToggle) {
    motionToggle.hidden = false;
    motionToggle.setAttribute("aria-pressed", motionPreference ? "true" : "false");
    if (motionPreference) motionToggle.textContent = "Resume motion";
    motionToggle.addEventListener("click", () => {
      const paused = !root.classList.contains("lab-motion-paused");
      root.classList.toggle("lab-motion-paused", paused);
      motionToggle.setAttribute("aria-pressed", paused ? "true" : "false");
      motionToggle.textContent = paused ? "Resume motion" : "Pause motion";
    });
  }
  next.addEventListener("click", () => {
    const following = STATIONS[STATIONS.indexOf(active) + 1];
    if (following) render(following, opener, tutorial);
    else showDebrief();
  });
  const reset = () => render(active, opener, tutorial);
  root.addEventListener("click", event => { if (event.target.closest("[data-lab-reset]")) reset(); });
  updateProgress();
  return () => { root.dataset.labInitialized = "false"; };
}

if (typeof document !== "undefined") initializeEmployerLab();
