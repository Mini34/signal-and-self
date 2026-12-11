// Small, dependency-free illustrative models. These are diagrams, not CAD or evidence.
const PI = Math.PI;

function box(faces, x, y, z, w, h, d, color) {
  const p = [
    [x, y, z],
    [x + w, y, z],
    [x + w, y + h, z],
    [x, y + h, z],
    [x, y, z + d],
    [x + w, y, z + d],
    [x + w, y + h, z + d],
    [x, y + h, z + d],
  ];
  for (const [indices, shade] of [
    [[0, 1, 2, 3], 0.72],
    [[4, 7, 6, 5], 0.84],
    [[0, 4, 5, 1], 1],
    [[3, 2, 6, 7], 0.55],
    [[0, 3, 7, 4], 0.64],
    [[1, 5, 6, 2], 0.8],
  ])
    faces.push({ points: indices.map((i) => p[i]), color, shade });
}

function wheel(faces, x, y, z, radius, depth) {
  const segments = 16;
  for (let i = 0; i < segments; i++) {
    const a = (i * 2 * PI) / segments,
      b = ((i + 1) * 2 * PI) / segments;
    const point = (angle, dz, r = radius) => [
      x + Math.cos(angle) * r,
      y + Math.sin(angle) * r,
      z + dz,
    ];
    faces.push({
      points: [point(a, 0), point(b, 0), point(b, depth), point(a, depth)],
      color: "#252c37",
      shade: 0.8,
    });
    for (const dz of [0, depth])
      faces.push({
        points: [[x, y, z + dz], point(a, dz), point(b, dz)],
        color: i % 2 ? "#727f8d" : "#a6b2b9",
        shade: 0.7,
      });
  }
}

function scene(kind) {
  const f = [];
  if (kind === "aries") {
    // Chassis, high side frames, wheels, intake and ball-handling structure.
    box(f, -1.25, -0.25, -0.8, 2.5, 0.22, 1.6, "#9caab4");
    for (const z of [-0.83, 0.69]) {
      box(f, -1.15, -0.1, z, 0.13, 1.65, 0.14, "#bac4c9");
      box(f, 0.94, -0.1, z, 0.13, 1.65, 0.14, "#bac4c9");
      box(f, -1.15, 1.42, z, 2.22, 0.13, 0.14, "#bac4c9");
      box(f, -1.15, 0.4, z, 2.22, 0.1, 0.14, "#9caab4");
      wheel(f, -0.72, -0.38, z, 0.38, 0.13);
      wheel(f, 0.72, -0.38, z, 0.38, 0.13);
    }
    box(f, -1.27, 0.05, -0.52, 0.34, 0.85, 1.04, "#27313d");
    for (let i = 0; i < 5; i++)
      box(f, -1.47, 0.08 + i * 0.15, -0.64, 0.48, 0.055, 1.28, "#202935");
    box(f, 0.05, 0.48, -0.66, 0.95, 0.5, 0.08, "#a63d39");
    for (const x of [-0.25, 0.15, 0.55])
      box(f, x, 0.72, -0.55, 0.05, 0.95, 1.1, "#5575a1");
    for (let i = 0; i < 4; i++)
      box(f, -0.35 + i * 0.34, 1.58, -0.55, 0.045, 0.045, 1.1, "#d2c38f");
  } else {
    // A breadboard, controller, display, sensor, capacitor and switch.
    box(f, -1.55, -0.18, -0.9, 3.1, 0.18, 1.8, "#d1d7d6");
    for (let i = 0; i < 13; i++)
      box(f, -1.35 + i * 0.2, 0.006, -0.82, 0.035, 0.012, 1.64, "#9baaaa");
    box(f, -1.1, 0.02, -0.25, 1.3, 0.09, 0.5, "#1d765b");
    box(f, -0.65, 0.12, -0.12, 0.38, 0.07, 0.24, "#263746");
    box(f, 0.48, 0.02, -0.7, 0.78, 0.11, 0.58, "#225573");
    box(f, 0.58, 0.14, -0.62, 0.58, 0.025, 0.4, "#182e43");
    box(f, 0.65, 0.17, -0.53, 0.44, 0.015, 0.035, "#91dae0");
    box(f, 0.65, 0.17, -0.42, 0.3, 0.015, 0.025, "#91dae0");
    box(f, 0.35, 0.02, 0.28, 0.5, 0.1, 0.4, "#22618c");
    box(f, 0.48, 0.13, 0.39, 0.2, 0.08, 0.18, "#202b35");
    wheel(f, -0.95, 0.24, 0.45, 0.22, 0.38);
    box(f, 0.95, 0.02, 0.24, 0.35, 0.12, 0.4, "#303a44");
    box(f, 1.05, 0.14, 0.33, 0.12, 0.2, 0.12, "#d97b4d");
  }
  return f;
}

function draw(canvas, faces, yaw, pitch) {
  const rect = canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(rect.width * ratio);
  canvas.height = Math.round(rect.height * ratio);
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.scale(ratio, ratio);
  const W = rect.width,
    H = rect.height,
    scale = Math.min(W / 4.5, H / 3.6);
  const transform = ([x, y, z]) => {
    const X = x * Math.cos(yaw) - z * Math.sin(yaw),
      Z = x * Math.sin(yaw) + z * Math.cos(yaw);
    return [
      X,
      y * Math.cos(pitch) - Z * Math.sin(pitch),
      y * Math.sin(pitch) + Z * Math.cos(pitch),
    ];
  };
  const projected = faces.map((face) => ({
    ...face,
    points: face.points.map(transform),
  }));
  projected.sort(
    (a, b) =>
      a.points.reduce((s, p) => s + p[2], 0) / a.points.length -
      b.points.reduce((s, p) => s + p[2], 0) / b.points.length,
  );
  ctx.lineJoin = "round";
  for (const face of projected) {
    ctx.beginPath();
    face.points.forEach((p, i) => {
      const x = W / 2 + p[0] * scale,
        y = H * 0.57 - p[1] * scale;
      i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    });
    ctx.closePath();
    ctx.fillStyle = face.color;
    ctx.fill();
    ctx.fillStyle = `rgba(4, 13, 25, ${1 - face.shade})`;
    ctx.fill();
    ctx.strokeStyle = "rgba(215,235,245,.23)";
    ctx.lineWidth = 0.75;
    ctx.stroke();
  }
}

function mount(host) {
  if (host.dataset.modelReady) return;
  host.dataset.modelReady = "true";
  const kind = host.dataset.roomModel,
    isAries = kind === "aries";
  const title = isAries ? "Aries robot" : "Pico bench instrument";
  const features = isAries
    ? "Chassis · wheels · intake · ball-handling frame"
    : "Breadboard · controller · OLED · sensor · capacitor · switch";
  host.classList.add("workshop-model");
  host.innerHTML = `<div class="workshop-model__top"><span>Interactive study model</span><strong>Illustrative model</strong></div><div class="workshop-model__stage"><canvas aria-hidden="true"></canvas><span class="workshop-model__axis" aria-hidden="true">X / Y / Z</span></div><p class="workshop-model__description">${title}: ${features}. This simplified model is not to scale; refer to the photographs for physical evidence.</p><div class="workshop-model__controls" role="group" aria-label="Rotate ${title} model"><button type="button" data-turn="left" aria-label="Rotate left">← <span>Left</span></button><button type="button" data-turn="right" aria-label="Rotate right">→ <span>Right</span></button><button type="button" data-turn="up" aria-label="Rotate up">↑ <span>Up</span></button><button type="button" data-turn="down" aria-label="Rotate down">↓ <span>Down</span></button><button type="button" data-turn="reset">Reset view</button></div><p class="workshop-model__hint">Drag the model to rotate, or use the buttons. <span class="workshop-model__status" role="status" aria-live="polite"></span></p>`;
  const canvas = host.querySelector("canvas"),
    status = host.querySelector(".workshop-model__status"),
    fallbackFaces = scene(kind);
  let faces = fallbackFaces;
  let yaw = -0.55,
    pitch = -0.35,
    drag = null;
  const render = () => draw(canvas, faces, yaw, pitch);
  // Resolve beside this module, so both root and nested pages use the same local mesh.
  // Keep the built-in diagram if a local file cannot be fetched (e.g. file:// preview).
  fetch(new URL(`../models/${kind}.json`, import.meta.url))
    .then((response) => {
      if (!response.ok) throw new Error("Model unavailable");
      return response.json();
    })
    .then((mesh) => {
      if (
        mesh.version !== 1 ||
        !Array.isArray(mesh.faces) ||
        !Array.isArray(mesh.vertices) ||
        !Array.isArray(mesh.palette)
      )
        throw new Error("Invalid model");
      const decoded = mesh.faces.map((face) => ({
        points: face.slice(0, -2).map((i) => mesh.vertices[i]),
        color: mesh.palette[face[face.length - 2]],
        shade: face[face.length - 1],
      }));
      if (
        !decoded.length ||
        decoded.some(
          (face) => face.points.some((point) => !point) || !face.color,
        )
      )
        throw new Error("Invalid model geometry");
      faces = decoded;
      host.dataset.meshSource = "blender";
      render();
    })
    .catch(() => {
      /* The built-in diagram remains available. */
    });
  const update = (text) => {
    render();
    status.textContent = text;
  };
  host.querySelectorAll("[data-turn]").forEach((button) =>
    button.addEventListener("click", () => {
      switch (button.dataset.turn) {
        case "left":
          yaw -= 0.25;
          break;
        case "right":
          yaw += 0.25;
          break;
        case "up":
          pitch = Math.max(-1.25, pitch - 0.2);
          break;
        case "down":
          pitch = Math.min(1.25, pitch + 0.2);
          break;
        default:
          yaw = -0.55;
          pitch = -0.35;
      }
      update(
        button.dataset.turn === "reset"
          ? "View reset."
          : `View rotated ${button.dataset.turn}.`,
      );
    }),
  );
  canvas.addEventListener("pointerdown", (e) => {
    drag = { x: e.clientX, y: e.clientY };
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!drag) return;
    yaw += (e.clientX - drag.x) * 0.01;
    pitch = Math.max(
      -1.25,
      Math.min(1.25, pitch + (e.clientY - drag.y) * 0.01),
    );
    drag = { x: e.clientX, y: e.clientY };
    render();
  });
  for (const event of ["pointerup", "pointercancel", "lostpointercapture"])
    canvas.addEventListener(event, () => {
      if (drag) {
        drag = null;
        status.textContent = "View rotated.";
      }
    });
  if ("ResizeObserver" in window) new ResizeObserver(render).observe(canvas);
  else window.addEventListener("resize", render);
  render();
}

export function initializeWorkshopModels() {
  document
    .querySelectorAll('[data-room-model="pico"], [data-room-model="aries"]')
    .forEach((host) => {
      if (host.dataset.modelListening) return;
      host.dataset.modelListening = "true";
      const details = host.closest("details");
      if (!details || details.open) mount(host);
      if (details)
        details.addEventListener("toggle", () => {
          if (details.open) mount(host);
        });
    });
}
