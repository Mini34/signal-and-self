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
