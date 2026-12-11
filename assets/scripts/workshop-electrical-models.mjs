// The evening profile stays in step with engineering-demo.mjs.
const LOAD_KW = [6, 6, 7, 7, 7, 8, 8, 7];
export const INTERVAL_HOURS = 0.25;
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

export const rms = values => Math.sqrt(values.reduce((sum, value) => sum + value * value, 0) / values.length);
