// Canvas displays for the workshop instruments. All values come from the caller.
const C = { bg: '#071411', panel: '#10231e', grid: '#294038', muted: '#9ab2a6', white: '#eef8ec', cyan: '#71e9df', lime: '#d1f476', amber: '#ffc27b', red: '#ff947d' };

function setup(ctx, width, height) {
  ctx.save();
  ctx.scale(ctx.canvas.width / width, ctx.canvas.height / height);
  ctx.fillStyle = C.bg;
  ctx.fillRect(0, 0, width, height);
  ctx.textBaseline = 'middle';
}
function text(ctx, value, x, y, size, color = C.white, weight = 500, align = 'left') {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.fillText(String(value), x, y);
}
function line(ctx, x1, y1, x2, y2, color, width = 1) {
  ctx.strokeStyle = color; ctx.lineWidth = width;
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
}
function number(value, digits = 1) {
  return Number.isFinite(Number(value)) ? Number(value).toFixed(digits) : '—';
}
function trace(ctx, samples, field, box, range, color, width) {
  if (!Array.isArray(samples) || samples.length < 2) return;
  ctx.beginPath();
  let started = false;
  samples.forEach((sample, i) => {
    const value = Number(sample[field]);
    if (!Number.isFinite(value)) { started = false; return; }
    const x = box.x + i * box.w / (samples.length - 1);
    const y = box.y + box.h / 2 - value / range * box.h / 2;
    if (started) ctx.lineTo(x, y); else { ctx.moveTo(x, y); started = true; }
  });
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.stroke();
}

export function paintPico(ctx, state = {}) {
  const w = 600, h = 400;
  setup(ctx, w, h);
  ctx.fillStyle = '#020807'; ctx.fillRect(0, 0, w, h);
  if (state.powered) {
    const percent = Math.max(0, Math.min(100, Number(state.percent) || 0));
    const seconds = Math.max(0, Number(state.seconds) || 0);
    text(ctx, 'RC CHARGE', 30, 39, 25, C.cyan, 700);
    text(ctx, 'SIMULATED', 570, 39, 20, C.muted, 700, 'right');
    text(ctx, `${number(percent, 1)}%`, 30, 150, 106, C.white, 750);
    text(ctx, 'ELAPSED', 570, 118, 20, C.muted, 700, 'right');
    text(ctx, `${number(seconds, 3)} s`, 570, 160, 38, C.cyan, 700, 'right');
    ctx.fillStyle = '#17332d'; ctx.fillRect(30, 249, 540, 26);
    ctx.fillStyle = C.cyan; ctx.fillRect(30, 249, 540 * percent / 100, 26);
    text(ctx, '0%', 30, 315, 20, C.muted, 600);
    text(ctx, '100%', 570, 315, 20, C.muted, 600, 'right');
  }
  ctx.restore();
}

export function paintScope(ctx, state = {}) {
  setup(ctx, 800, 480);
  const fault = state.scenario === 'sag' || state.scenario === 'swell';
  const accent = fault ? C.amber : C.lime;
  text(ctx, 'VOLTAGE WAVEFORM', 30, 34, 24, C.muted, 700);
  text(ctx, '60 Hz  ·  SIMULATION', 770, 34, 21, C.muted, 600, 'right');
  text(ctx, `${number(state.voltage, 0)} V`, 30, 91, 58, C.white, 750);
  text(ctx, 'RMS', 199, 102, 20, C.muted, 700);
  text(ctx, state.classification || (fault ? state.scenario.toUpperCase() : 'NOMINAL'), 770, 96, 30, accent, 750, 'right');

  const box = { x: 72, y: 158, w: 698, h: 260 };
  ctx.fillStyle = '#0a1b16'; ctx.fillRect(box.x, box.y, box.w, box.h);
  for (let i = 0; i <= 8; i++) line(ctx, box.x + box.w * i / 8, box.y, box.x + box.w * i / 8, box.y + box.h, C.grid);
  for (let i = 0; i <= 4; i++) line(ctx, box.x, box.y + box.h * i / 4, box.x + box.w, box.y + box.h * i / 4, i === 2 ? '#597267' : C.grid, i === 2 ? 2 : 1);
  text(ctx, '+220', 59, box.y + 8, 17, C.muted, 600, 'right');
  text(ctx, '0', 59, box.y + box.h / 2, 17, C.muted, 600, 'right');
  text(ctx, '−220', 59, box.y + box.h - 8, 17, C.muted, 600, 'right');
  ctx.save(); ctx.beginPath(); ctx.rect(box.x, box.y, box.w, box.h); ctx.clip();
  if (fault) trace(ctx, state.reference, 'voltage', box, 220, '#64867a', 2);
  trace(ctx, state.points, 'voltage', box, 220, C.cyan, 4);
  ctx.restore();
  text(ctx, 'VOLTAGE (V)', 72, 451, 19, C.cyan, 700);
  if (fault) text(ctx, '— NOMINAL REFERENCE', 770, 451, 18, C.muted, 600, 'right');
  else text(ctx, '4 CYCLES', 770, 451, 19, C.muted, 600, 'right');
  ctx.restore();
}

export function paintMicrogrid(ctx, state = {}) {
  setup(ctx, 864, 488);
  const row = state.row || {};
  const outage = state.scenario === 'outage';
  text(ctx, 'MICROGRID DISPATCH', 30, 33, 24, C.muted, 700);
  text(ctx, 'SIMULATION', 834, 33, 20, C.muted, 700, 'right');
  text(ctx, outage ? 'GRID OUTAGE' : 'GRID CONNECTED', 30, 82, 35, outage ? C.amber : C.lime, 750);
  text(ctx, `${state.time}  ·  INTERVAL ${state.interval + 1}`, 834, 82, 21, C.white, 600, 'right');
  line(ctx, 30, 116, 834, 116, C.grid, 2);

  text(ctx, 'DEMAND', 30, 154, 21, C.muted, 700);
  text(ctx, `${number(row.demand)} kW`, 30, 193, 47, C.white, 750);
  text(ctx, 'BATTERY CHARGE', 834, 154, 21, C.muted, 700, 'right');
  text(ctx, `${number(row.charge, 0)}%`, 834, 193, 47, C.white, 750, 'right');
  text(ctx, 'POWER BALANCE', 30, 257, 21, C.muted, 700);
  text(ctx, 'kW', 834, 257, 21, C.muted, 700, 'right');

  const items = [
    { name: 'SOLAR', value: row.solar, color: C.lime },
    { name: 'BATTERY', value: row.battery, color: C.cyan },
    { name: 'GRID', value: row.grid, color: '#aebfff' },
    { name: 'UNSERVED', value: row.unserved, color: C.red },
  ];
  const max = Math.max(1, ...state.rows.map((sample) => sample.demand));
  items.forEach((item, i) => {
    const y = 302 + i * 47;
    text(ctx, item.name, 30, y, 20, item.color, 700);
    ctx.fillStyle = '#1b3028'; ctx.fillRect(190, y - 9, 465, 18);
    ctx.fillStyle = item.color; ctx.fillRect(190, y - 9, 465 * Math.min(1, Math.abs(Number(item.value) || 0) / max), 18);
    text(ctx, number(item.value), 834, y, 25, C.white, 700, 'right');
  });
  ctx.restore();
}

export function paintCan(ctx, sample) {
  setup(ctx, 900, 290);
  const flagged = sample.findings.length > 0;
  const accent = flagged ? C.amber : C.lime;
  text(ctx, "CAN FRAME MONITOR", 28, 31, 23, C.muted, 730);
  text(ctx, "SYNTHETIC REPLAY", 871, 31, 20, C.muted, 660, "right");
  text(ctx, sample.frame.id, 27, 98, 56, C.white, 760);
  text(ctx, `${sample.frame.ms} ms`, 228, 105, 29, C.cyan, 660);
  text(ctx, `${sample.findings.length} RULE FLAGS`, 870, 98, 35, accent, 750, "right");
  line(ctx, 28, 138, 872, 138, C.grid, 2);

  const width = 844 / sample.total;
  for (let index = 0; index < sample.total; index++) {
    const x = 28 + index * width;
    const current = index === sample.index;
    ctx.fillStyle = current ? accent : index < sample.index ? "#294337" : C.panel;
    ctx.fillRect(x, 172, width - 7, 28);
    text(ctx, index + 1, x + (width - 7) / 2, 228, 20, current ? accent : C.muted, 650, "center");
  }
  text(ctx, `FRAME ${sample.index + 1} OF ${sample.total}`, 27, 266, 22, C.muted, 700);
  text(ctx, sample.index === sample.total - 1 ? "RESTART REPLAY ›" : "NEXT FRAME ›", 871, 266, 22, C.cyan, 750, "right");
  ctx.restore();
}

const TRAILHEAD_SIZE = { width: 720, height: 618 };
const NEXT_CASE = { x: 489, y: 23, w: 201, h: 61 };
const RESPONSE_ZONES = [
  { x: 27, y: 462, w: 326, h: 123 },
  { x: 366, y: 462, w: 326, h: 123 },
];

function contains(box, x, y) {
  return x >= box.x && x <= box.x + box.w && y >= box.y && y <= box.y + box.h;
}

export function pickTrailheadScreen(u, v) {
  const x = u * TRAILHEAD_SIZE.width;
  const y = v * TRAILHEAD_SIZE.height;
  if (contains(NEXT_CASE, x, y)) return "next-case";
  const index = RESPONSE_ZONES.findIndex(box => contains(box, x, y));
  return index >= 0 ? index : null;
}

function displayButton(ctx, box, fill, border) {
  ctx.fillStyle = fill;
  ctx.fillRect(box.x, box.y, box.w, box.h);
  ctx.strokeStyle = border;
  ctx.lineWidth = 2;
  ctx.strokeRect(box.x, box.y, box.w, box.h);
}

function wrapDisplayText(ctx, content, width, size, weight) {
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  const lines = [""];
  for (const word of content.split(" ")) {
    const previous = lines.at(-1);
    const next = previous ? `${previous} ${word}` : word;
    if (previous && ctx.measureText(next).width > width) lines.push(word);
    else lines[lines.length - 1] = next;
  }
  return lines;
}

export function paintTrailhead(ctx, { entry, choice }) {
  setup(ctx, TRAILHEAD_SIZE.width, TRAILHEAD_SIZE.height);
  text(ctx, "TRAILHEAD", 27, 43, 29, C.white, 770);
  text(ctx, "SUPPORT DESK", 28, 75, 20, C.muted, 700);
  displayButton(ctx, NEXT_CASE, C.panel, "#628378");
  text(ctx, "NEXT CASE ›", NEXT_CASE.x + NEXT_CASE.w / 2, NEXT_CASE.y + NEXT_CASE.h / 2,
    24, C.cyan, 760, "center");
  line(ctx, 27, 106, 692, 106, C.grid, 2);
  text(ctx, entry.title, 27, 150, 41, C.white, 740);
  wrapDisplayText(ctx, entry.request, 661, 28, 540).forEach((sentence, i) => {
    text(ctx, sentence, 27, 209 + i * 39, 28, C.white, 540);
  });
  line(ctx, 27, 327, 692, 327, C.grid, 2);

  const selected = entry.choices[choice];
  const accent = choice === 1 ? C.amber : C.lime;
  text(ctx, "READ-ONLY REPLAY", 28, 360, 21, C.muted, 680);
  text(ctx, selected?.result ?? "Awaiting response", 27, 410, 36, selected ? accent : C.white, 730);

  for (const [index, box] of RESPONSE_ZONES.entries()) {
    const active = choice === index;
    displayButton(ctx, box, active ? (choice === 1 ? "#493624" : "#2b442c") : C.panel, active ? accent : "#567568");
    const label = entry.choices[index].label;
    const lines = wrapDisplayText(ctx, label, box.w - 26, 26, 710);
    const top = box.y + box.h / 2 - (lines.length - 1) * 16;
    lines.forEach((line, lineIndex) => text(ctx, line, box.x + box.w / 2, top + 32 * lineIndex,
      26, active ? accent : C.white, 710, "center"));
  }
  ctx.restore();
}
