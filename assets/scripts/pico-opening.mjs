const TAU_SECONDS = 1.076;
const CHARGING_STEPS = [1, 2, 3, 0];

const formatTime = seconds => `${seconds.toFixed(3)} s`;
const formatCharge = percent => `${percent.toFixed(1)}%`;

/** Initialize the progressive charging-curve control for a Pico opening. */
export function initializePicoOpening(root = document.querySelector("[data-pico-opening]")) {
  if (!root) return false;

  const stage = root.querySelector("[data-opening-stage]");
  const next = root.querySelector("[data-opening-next]");
  const time = root.querySelector("[data-opening-time]");
  const charge = root.querySelector("[data-opening-charge]");
  const meter = root.querySelector("[data-opening-meter]");
  if (!stage || !next || !time || !charge || !meter) return false;

  let stateIndex = 0;
  const render = () => {
    const step = CHARGING_STEPS[stateIndex];
    const fraction = -Math.expm1(-step);
    time.textContent = formatTime(step * TAU_SECONDS);
    charge.textContent = formatCharge(fraction * 100);
    meter.style.setProperty("--opening-charge", `${fraction * 100}%`);
    next.style.setProperty("--opening-oled-glow", String(0.12 + fraction * 0.26));
  };

  next.addEventListener("click", () => {
    stateIndex = (stateIndex + 1) % CHARGING_STEPS.length;
    render();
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
