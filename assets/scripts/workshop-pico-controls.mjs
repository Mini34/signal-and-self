import { picoChargeAt } from "./pico-charge.mjs";
import { advancePicoCharge, changeWorkbenchScenario, readWorkbenchScenario, togglePicoPower } from "./workshop-instrument-state.mjs?v=20261211-replays";

export function initializePicoControls(workshop) {
  const panel = workshop.querySelector("[data-pico-bench]");
  if (!panel) return null;
  const power = panel.querySelector("[data-pico-power]");
  const next = panel.querySelector("[data-pico-next]");
  const reset = panel.querySelector("[data-pico-reset]");
  const charge = panel.querySelector('[data-pico-value="charge"]');
  const time = panel.querySelector('[data-pico-value="time"]');
  const powerStatus = panel.querySelector('[data-pico-value="power"]');
  const events = new AbortController();
  const options = { signal: events.signal };
  let paintScene;

  function render() {
    const { step, powered } = readWorkbenchScenario(workshop, "pico");
    const reading = picoChargeAt(step);
    const { percent, seconds } = reading;
    const chargeText = powered ? `${percent.toFixed(1)}%` : "—";
    const timeText = powered ? `${seconds.toFixed(3)} s` : "—";
    const powerText = powered ? "On" : "Off";
    if (charge.textContent !== chargeText) charge.textContent = chargeText;
    if (time.textContent !== timeText) time.textContent = timeText;
    if (powerStatus.textContent !== powerText) powerStatus.textContent = powerText;
    power.setAttribute("aria-pressed", String(powered));
    reset.disabled = next.disabled = !powered;
    panel.toggleAttribute("data-pico-off", !powered);
    panel.style.setProperty("--pico-charge", `${powered ? percent : 0}%`);
    paintScene?.({ ...reading, powered });
  }

  const advance = () => advancePicoCharge(workshop);
  const togglePower = () => togglePicoPower(workshop);
  power.addEventListener("click", togglePower, options);
  next.addEventListener("click", advance, options);
  reset.addEventListener("click", () => changeWorkbenchScenario(workshop, "pico", { step: 0 }), options);
  workshop.addEventListener("workbenchscenario", (event) => {
    if (event.detail.station === "pico") render();
  }, options);
  render();

  return {
    advance,
    togglePower,
    setPainter(painter) {
      paintScene = painter;
      if (painter) render();
    },
    dispose: () => events.abort(),
  };
}
