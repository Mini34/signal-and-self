// The browser model uses the documented 1.076 s hardware fit.
export const PICO_TAU_SECONDS = 1.076;
export const PICO_STEPS_PER_TAU = 4;
export const PICO_LAST_STEP = 3 * PICO_STEPS_PER_TAU;

export function picoChargeAt(step) {
  const timeConstants = step / PICO_STEPS_PER_TAU;
  return {
    seconds: timeConstants * PICO_TAU_SECONDS,
    percent: -Math.expm1(-timeConstants) * 100,
  };
}

export function nextPicoChargeStep(step) {
  const next = (Math.floor(step / PICO_STEPS_PER_TAU) + 1) * PICO_STEPS_PER_TAU;
  return next > PICO_LAST_STEP ? 0 : next;
}
