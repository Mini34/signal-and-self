// Local synthetic fixtures only. This module has no transport or bus access.
const BASELINE = Object.freeze([
  Object.freeze({ id: "0x120", ms: 0, counter: 0, payload: "10 22 30 40" }),
  Object.freeze({ id: "0x121", ms: 20, counter: 0, payload: "11 23 31 41" }),
  Object.freeze({ id: "0x120", ms: 40, counter: 1, payload: "12 24 32 42" }),
  Object.freeze({ id: "0x121", ms: 60, counter: 1, payload: "13 25 33 43" }),
]);

export const CAN_REPLAYS = Object.freeze({
  baseline: BASELINE,
  anomaly: Object.freeze([
    ...BASELINE,
    Object.freeze({ id: "0x7FF", ms: 61, counter: 9, payload: "FF FF FF FF" }),
    Object.freeze({ id: "0x7FF", ms: 62, counter: 9, payload: "FF FF FF FF" }),
  ]),
});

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

export function describeCanReplay({ replay = "baseline", frame = 0 } = {}) {
  const selected = Object.hasOwn(CAN_REPLAYS, replay) ? replay : "baseline";
  const frames = CAN_REPLAYS[selected];
  const index = Math.max(0, Math.min(frames.length - 1, Math.trunc(Number(frame) || 0)));
  return { replay: selected, index, total: frames.length, frame: frames[index], findings: inspectCan(frames.slice(0, index + 1)) };
}
