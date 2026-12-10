const LOAD_KW = [6, 6, 7, 7, 7, 8, 8, 7];
const MAX_DEMAND_KW = Math.max(...LOAD_KW);
const INTERVAL_HOURS = 0.25;
const BATTERY_KWH = 20;
const MIN_CHARGE = 0.15;
const MAX_BATTERY_OUTPUT_KW = 5;
const DISCHARGE_EFFICIENCY = 0.95;
const MAX_GRID_IMPORT_KW = 6;

// This evening profile always has less solar generation than demand, so only
// the deficit path of the linked Python controller is needed here.
export function simulateEvening(startingCharge, gridAvailable) {
  let charge = startingCharge / 100;
  return LOAD_KW.map((demand, index) => {
    const hour = 17 + index * INTERVAL_HOURS;
    const solar = 9 * Math.max(0, Math.sin(Math.PI * (hour - 6) / 12));
    const deficit = demand - solar;
    const gridLimit = gridAvailable ? MAX_GRID_IMPORT_KW : 0;
    const availableEnergy = Math.max(0, charge - MIN_CHARGE) * BATTERY_KWH;
    const availableOutput = availableEnergy * DISCHARGE_EFFICIENCY / INTERVAL_HOURS;
    const battery = Math.min(Math.max(0, deficit - gridLimit), MAX_BATTERY_OUTPUT_KW, availableOutput);
    const grid = Math.min(deficit - battery, gridLimit);
    const unserved = Math.max(0, deficit - battery - grid);
    charge = Math.max(MIN_CHARGE, charge - battery * INTERVAL_HOURS / DISCHARGE_EFFICIENCY / BATTERY_KWH);
    // Carry charge between intervals at the controller's returned precision.
    charge = Number(charge.toFixed(5));
    return { minute: 17 * 60 + index * 15, demand, solar, battery, grid, unserved, charge };
  });
}

const defaultOrder = ["microgrid", "pico", "quality"];
const focusViews = new Map([
  ["general", {
    order: defaultOrder, link: "Try the simulator", target: "#simulator",
    summary: "See what I built, what I tested, and where each project’s results apply.",
  }],
  ["power", {
    order: ["microgrid", "quality", "pico"], link: "Start with grid dispatch", target: "#simulator",
    summary: "Start with outage dispatch and energy balance, then explore power-quality analysis and bench instrumentation.",
  }],
  ["hardware", {
    order: ["pico", "quality", "microgrid"], link: "Start with the bench prototype", target: "#project-pico",
    summary: "Start with the instrument I built and checked on hardware, then see how I use reproducible tests to verify software.",
  }],
  ["buildings", {
    order: ["quality", "microgrid", "pico"], link: "Start with power quality", target: "#project-quality",
    summary: "Start with voltage sag detection, then explore the effect of a grid interruption on a modeled electrical load.",
  }],
  ["infrastructure", {
    order: ["microgrid", "quality", "pico"], link: "Start with the outage scenario", target: "#simulator",
    summary: "Start with the constraints behind service continuity, then see how each project documents its assumptions and validation.",
  }],
  ["operations", {
    order: ["pico", "microgrid", "quality"], link: "Start with the measurement tool", target: "#project-pico",
    summary: "Start with measurement and calibration, then see how the projects identify shortages and detect abnormal voltages.",
  }],
  ["technical-sales", {
    order: ["pico", "microgrid", "quality"], link: "Start with the instrument", target: "#project-pico",
    summary: "Start with what the bench tool measures and how I checked it, then try a scenario that makes design constraints visible.",
  }],
  ["policy", {
    order: ["microgrid", "quality", "pico"], link: "Start with the resilience trade-off", target: "#simulator",
    summary: "Start with how storage limits and grid availability affect service in a transparent scenario. Each project explains what its evidence can support.",
  }],
]);

function configureFocus() {
  const picker = document.querySelector("#focus");
  const projects = document.querySelector("#project-list");
  const cards = new Map(Array.from(projects.children, card => [card.dataset.project, card]));
  const summary = document.querySelector("#focus-summary");
  const link = document.querySelector("#focus-link");

  function applyFocus(focus) {
    const view = focusViews.get(focus) ?? focusViews.get("general");
    picker.value = focusViews.has(focus) ? focus : "general";
    summary.textContent = view.summary;
    link.textContent = view.link;
    link.href = view.target;
    projects.append(...view.order.map(id => cards.get(id)));
  }

  applyFocus(new URL(location.href).searchParams.get("focus"));
  picker.addEventListener("change", () => {
    const url = new URL(location.href);
    if (picker.value === "general") {
      url.searchParams.delete("focus");
    } else {
      url.searchParams.set("focus", picker.value);
    }
    history.replaceState(null, "", url);
    applyFocus(picker.value);
  });
  document.querySelector("#focus-panel").hidden = false;
}

function drawDispatch(rows) {
  const groups = ["solar", "battery", "grid", "shortfall"];
  const plot = document.querySelector("#plot");
  const table = document.querySelector("#dispatch-rows");
  const bars = rows.map(row => {
    const bar = document.createElement("div");
    bar.className = "bar";
    const powers = [row.solar, row.battery, row.grid, row.unserved];
    for (const [index, group] of groups.entries()) {
      const segment = document.createElement("span");
      segment.className = group;
      segment.style.height = `${powers[index] / MAX_DEMAND_KW * 100}%`;
      bar.append(segment);
    }
    return bar;
  });
  plot.replaceChildren(...bars);
  table.replaceChildren();
  for (const row of rows) {
    const tr = table.insertRow();
    const hour = Math.floor(row.minute / 60);
    const minute = String(row.minute % 60).padStart(2, "0");
    const label = document.createElement("th");
    label.scope = "row";
    label.textContent = `${hour}:${minute}`;
    tr.append(label);
    for (const power of [row.demand, row.solar, row.battery, row.grid, row.unserved]) {
      tr.insertCell().textContent = power.toFixed(2);
    }
  }
}

function configureSimulator() {
  const charge = document.querySelector("#charge");
  const online = document.querySelector('input[name="grid"][value="online"]');
  const result = document.querySelector("#result-note");
  const chargeValue = document.querySelector("#charge-value");
  const servedMetric = document.querySelector("#served");
  const unservedMetric = document.querySelector("#unserved");
  const finalCharge = document.querySelector("#final-charge");

  function update() {
    const rows = simulateEvening(charge.valueAsNumber, online.checked);
    const demand = rows.reduce((sum, row) => sum + row.demand * INTERVAL_HOURS, 0);
    const unserved = rows.reduce((sum, row) => sum + row.unserved * INTERVAL_HOURS, 0);
    const endingCharge = rows.at(-1).charge;

    chargeValue.value = `${charge.value}%`;
    servedMetric.textContent = `${((1 - unserved / demand) * 100).toFixed(1)}%`;
    unservedMetric.textContent = `${unserved.toFixed(2)} kWh`;
    finalCharge.textContent = `${(endingCharge * 100).toFixed(1)}%`;

    if (unserved < 0.000001) {
      result.textContent = "The available grid, solar, and battery power cover all eight intervals.";
    } else if (endingCharge <= MIN_CHARGE) {
      result.textContent = "The battery hits its 15% reserve. Raise the starting charge to see how much of the shortfall is due to stored energy.";
    } else {
      result.textContent = "The battery still has charge, but its 5 kW output limit leaves some demand unserved. Reconnect the grid to compare.";
    }
    drawDispatch(rows);
  }

  charge.addEventListener("input", update);
  for (const radio of document.querySelectorAll('input[name="grid"]')) {
    radio.addEventListener("change", update);
  }
  update();
  document.querySelector("#sim-controls").hidden = false;
}

if (typeof document !== "undefined") {
  configureFocus();
  configureSimulator();
}
