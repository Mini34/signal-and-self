import { picoChargeAt } from "./pico-charge.mjs";
import { advancePicoCharge, readWorkbenchScenario } from "./workshop-instrument-state.mjs?v=20261211-replays";

/** Initialize the progressive charging-curve control for a Pico opening. */
export function initializePicoOpening(root = document.querySelector("[data-pico-opening]")) {
  if (!root) return false;

  const stage = root.querySelector("[data-opening-stage]");
  const next = root.querySelector("[data-opening-next]");
  const time = root.querySelector("[data-opening-time]");
  const charge = root.querySelector("[data-opening-charge]");
  const meter = root.querySelector("[data-opening-meter]");
  const label = root.querySelector("[data-opening-label]");
  if (!stage || !next || !time || !charge || !meter) return false;

  const workshop = root.ownerDocument.querySelector("[data-workshop]") ?? root;
  const render = () => {
    const { step, powered } = readWorkbenchScenario(workshop, "pico");
    const { seconds, percent } = picoChargeAt(step);
    time.textContent = powered ? `${seconds.toFixed(3)} s` : "—";
    charge.textContent = powered ? `${percent.toFixed(1)}%` : "—";
    if (label) label.textContent = powered ? "Capacitor charge model" : "Charge model powered off";
    next.setAttribute("aria-label", powered ? "Advance the simulated capacitor charge" : "Power on the simulated instrument");
    meter.style.setProperty("--opening-charge", `${powered ? percent : 0}%`);
    next.style.setProperty("--opening-oled-glow", String(powered ? 0.12 + percent * 0.0026 : 0));
  };

  next.addEventListener("click", () => advancePicoCharge(workshop, { powerOnIfOff: true }));
  workshop.addEventListener("workbenchscenario", (event) => {
    if (event.detail.station === "pico") render();
  });
  render();
  next.hidden = false;

  const canRespondToPointer = window.matchMedia(
    "(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)",
  );
  const resetDepth = () => {
    stage.style.setProperty("--opening-x", "0px");
    stage.style.setProperty("--opening-y", "0px");
  };
  const onPointerMove = event => {
    if (event.pointerType !== "mouse") return;
    const bounds = stage.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    const x = Math.max(-8, Math.min(8, ((event.clientX - bounds.left) / bounds.width - 0.5) * 16));
    const y = Math.max(-8, Math.min(8, ((event.clientY - bounds.top) / bounds.height - 0.5) * 16));
    stage.style.setProperty("--opening-x", `${x.toFixed(1)}px`);
    stage.style.setProperty("--opening-y", `${y.toFixed(1)}px`);
  };
  const syncPointer = () => {
    if (canRespondToPointer.matches) {
      stage.addEventListener("pointermove", onPointerMove);
      stage.addEventListener("pointerleave", resetDepth);
    } else {
      stage.removeEventListener("pointermove", onPointerMove);
      stage.removeEventListener("pointerleave", resetDepth);
      resetDepth();
    }
  };
  canRespondToPointer.addEventListener?.("change", syncPointer);
  syncPointer();

  return true;
}

initializePicoOpening();
