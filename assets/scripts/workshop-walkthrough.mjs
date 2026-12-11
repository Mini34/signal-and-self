import {
  WebGLRenderer,
  Scene,
  PerspectiveCamera,
  Color,
  AmbientLight,
  DirectionalLight,
  HemisphereLight,
  PointLight,
  Vector3,
  MathUtils,
  SRGBColorSpace,
  ACESFilmicToneMapping,
  GLTFLoader,
} from "../vendor/workshop-three.mjs";

const STATIONS = ["pico", "microgrid", "quality", "can", "aries", "trailhead"];
const STATION_SET = new Set(STATIONS);
const WALK_BOUNDS = { minX: -3.7, maxX: 3.7, minZ: -3.55, maxZ: 4.5 };
const EYE_HEIGHT = 1.62;
// Model-space equipment bounds, in glTF coordinates (Blender x, z, -y).
// Small padding covers projecting knobs, wires and thin surfaces without including the benches.
export const EQUIPMENT_BOUNDS = {
  pico: [[-4.38, 1.04, -4.43], [-2.80, 1.38, -3.90]],
  microgrid: [[-2.49, 1.09, -4.84], [-0.51, 2.29, -4.59]],
  quality: [[0.28, 1.03, -4.76], [1.92, 1.93, -4.08]],
  can: [[2.73, 1.03, -4.74], [4.58, 1.70, -3.97]],
  aries: [[-5.47, 0.01, -1.49], [-3.83, 1.23, 0.20]],
  trailhead: [[4.22, 0.97, -1.20], [5.20, 1.74, -0.30]],
};

/** Return the nearest positive ray/box hit, or null. Direction need not be normalized. */
export function pickEquipment(origin, direction) {
  if (!direction.some(component => Math.abs(component) >= 1e-10)) return null;
  let closest = Infinity;
  let selected = null;
  for (const [id, [min, max]] of Object.entries(EQUIPMENT_BOUNDS)) {
    let near = -Infinity, far = Infinity;
    for (let axis = 0; axis < 3; axis++) {
      const o = origin[axis], d = direction[axis];
      if (Math.abs(d) < 1e-10) {
        if (o < min[axis] || o > max[axis]) { far = -Infinity; break; }
        continue;
      }
      let a = (min[axis] - o) / d, b = (max[axis] - o) / d;
      if (a > b) [a, b] = [b, a];
      near = Math.max(near, a);
      far = Math.min(far, b);
    }
    const distance = Math.max(near, 0);
    if (far >= distance && distance < closest) { closest = distance; selected = id; }
  }
  return selected;
}
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const reducedMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

/** Attach the optional first-person room runtime to the host prepared by the room controller. */
export async function createWalkthrough(host, { onError = () => {}, onPick = () => {} } = {}) {
  const canvas = host?.querySelector("[data-walk-canvas]");
  const anchorsNode = host?.querySelector("[data-walk-anchors]");
  const controls = host?.querySelector("[data-walk-controls]");
  const fail = (error) => {
    if (host) host.dataset.walkReady = "false";
    try { onError(error); } catch { /* A consumer's error reporter must not break fallback content. */ }
  };
  if (!host || !canvas || !anchorsNode || !controls) {
    const error = new Error("Walkthrough host is missing its canvas, anchors, or controls.");
    fail(error);
    throw error;
  }

  const anchorNodes = [...anchorsNode.querySelectorAll("[data-room-open]")]
    .filter((node) => STATION_SET.has(node.dataset.roomOpen));
  const savedAnchorAttrs = anchorNodes.map((node) => ({
    node,
    hidden: node.hidden,
    inert: node.inert,
    ariaHidden: node.getAttribute("aria-hidden"),
    tabIndex: node.getAttribute("tabindex"),
  }));
  let renderer;
  try {
    renderer = new WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: "low-power" });
  } catch (error) {
    fail(error);
    throw error;
  }

  const scene = new Scene();
  scene.background = new Color("#182723");
  const camera = new PerspectiveCamera(56, 1, 0.08, 120);
  const position = new Vector3(0, EYE_HEIGHT, 3.4);
  const lookTarget = new Vector3(0, EYE_HEIGHT, 2.4);
  let yaw = 0;
  let pitch = 0;
  let currentStation = null;
  let previousPose = null;
  let targetPose = null;
  let motionOff = reducedMotion();
  let disposed = false;
  let contextLost = false;
  let renderPending = true;
  let raf = 0;
  let resizeObserver;
  let sceneRoot = null;
  const loader = new GLTFLoader();

  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, window.innerWidth < 760 ? 1.35 : 1.75));

  // Room geometry is static. Build its shadow map once, even while walking.
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.autoUpdate = false;
  const shadowSize = window.innerWidth < 760 ? 512 : 1024;

  scene.add(new HemisphereLight(0xd7e5f2, 0x655543, 0.86));
  scene.add(new AmbientLight(0xffffff, 0.18));

  const key = new DirectionalLight(0xffe8cb, 1.4);
  key.position.set(-3.6, 4.18, 2.4);
  key.target.position.set(0, 0.6, -2.15);
  key.castShadow = true;
  key.shadow.mapSize.set(shadowSize, shadowSize);
  Object.assign(key.shadow.camera, { left: -7.5, right: 7.5, top: 6, bottom: -6, near: 0.1, far: 16 });
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.bias = -0.0003;
  key.shadow.normalBias = 0.022;
  key.shadow.radius = 2.4;
  key.shadow.intensity = 0.53;
  scene.add(key, key.target);

  const windowFill = new DirectionalLight(0xadcaff, 0.76);
  windowFill.position.set(1.8, 3.8, -5.25);
  windowFill.target.position.set(0, 0.8, 1.3);
  scene.add(windowFill, windowFill.target);

  for (const [x, z, intensity] of [
    [-4.8, -3.8, 15], [-2.4, -3.8, 15], [0, -3.8, 15], [2.4, -3.8, 15], [4.8, -3.8, 15],
    [-4.55, -0.27, 14], [4.6, -0.76, 12],
  ]) {
    const pendant = new PointLight(0xffc38d, intensity, 5.5, 2);
    pendant.position.set(x, 3.56, z);
    scene.add(pendant);
  }

  function setPose(nextPosition, nextYaw, nextPitch = pitch) {
    position.set(nextPosition.x, EYE_HEIGHT, nextPosition.z);
    yaw = nextYaw;
    pitch = clamp(nextPitch, -0.62, 0.58);
    const horizontal = Math.cos(pitch);
    lookTarget.set(
      position.x + Math.sin(yaw) * horizontal,
      EYE_HEIGHT + Math.sin(pitch),
      position.z - Math.cos(yaw) * horizontal,
    );
    camera.position.copy(position);
    camera.lookAt(lookTarget);
    camera.updateMatrixWorld();
    host.dataset.walkPosition = `${position.x.toFixed(2)},${position.z.toFixed(2)},${yaw.toFixed(3)},${pitch.toFixed(3)}`;
    syncAnchors();
    requestRender();
  }

  function syncAnchors() {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height || !sceneRoot) return;
    const occupied = [];
    for (const anchor of anchorNodes) {
      const id = anchor.dataset.roomOpen;
      const labelMarker = sceneRoot.getObjectByName(`Station_${id}`) || sceneRoot.getObjectByName(`Approach_${id}`);
      if (!labelMarker || currentStation) {
        anchor.hidden = true;
        anchor.inert = true;
        anchor.setAttribute("aria-hidden", "true");
        anchor.tabIndex = -1;
        continue;
      }
      const point = labelMarker.getWorldPosition(new Vector3());
      point.y = Math.max(point.y, EQUIPMENT_BOUNDS[id][1][1]);
      point.project(camera);
      const targetX = (point.x * 0.5 + 0.5) * rect.width;
      const targetY = (-point.y * 0.5 + 0.5) * rect.height - 23;
      const original = savedAnchorAttrs.find((entry) => entry.node === anchor);
      anchor.hidden = false;
      anchor.inert = false;
      anchor.removeAttribute("aria-hidden");
      anchor.style.left = `${clamp(targetX, 0, rect.width)}px`;
      anchor.style.top = `${clamp(targetY, 0, rect.height)}px`;
      const bounds = anchor.getBoundingClientRect();
      const halfW = Math.max(30, bounds.width / 2);
      const halfH = Math.max(20, bounds.height / 2);
      const nearView = point.z > -1 && point.z < 1
        && targetX > -halfW - 60 && targetX < rect.width + halfW + 60
        && targetY > -halfH - 60 && targetY < rect.height + halfH + 60;
      const candidates = [
        [0, 0], [0, -48], [0, 48], [-42, 0], [42, 0],
        [-58, -46], [58, -46], [-58, 46], [58, 46],
        [0, -94], [0, 94], [-102, 0], [102, 0],
        [-102, -58], [102, -58], [-102, 58], [102, 58],
        [0, -142], [0, 142],
      ];
      let placement = null;
      if (nearView && !currentStation) {
        for (const [dx, dy] of candidates) {
          const x = clamp(targetX + dx, halfW + 8, rect.width - halfW - 8);
          const y = clamp(targetY + dy, halfH + 8, rect.height - halfH - 8);
          const box = { left: x - halfW - 8, right: x + halfW + 8, top: y - halfH - 7, bottom: y + halfH + 7 };
          if (!occupied.some((other) => box.left < other.right && box.right > other.left && box.top < other.bottom && box.bottom > other.top)) {
            placement = { x, y, box };
            break;
          }
        }
      }
      const visible = Boolean(placement);
      anchor.hidden = !visible;
      anchor.inert = !visible;
      anchor.setAttribute("aria-hidden", String(!visible));
      if (!visible) anchor.tabIndex = -1;
      else {
        if (original?.tabIndex === null || original?.tabIndex === undefined) anchor.removeAttribute("tabindex");
        else anchor.setAttribute("tabindex", original.tabIndex);
        anchor.style.left = `${placement.x}px`;
        anchor.style.top = `${placement.y}px`;
        occupied.push(placement.box);
      }
    }
  }

  function requestRender() {
    renderPending = true;
    if (!raf && !disposed) raf = requestAnimationFrame(frame);
  }

  function frame(now) {
    raf = 0;
    if (disposed || contextLost || document.hidden) return;
    if (targetPose && !motionOff) {
      const t = clamp((now - targetPose.started) / targetPose.duration, 0, 1);
      const eased = t * t * (3 - 2 * t);
      setPose({
        x: MathUtils.lerp(targetPose.from.x, targetPose.to.x, eased),
        z: MathUtils.lerp(targetPose.from.z, targetPose.to.z, eased),
      }, interpolateAngle(targetPose.from.yaw, targetPose.to.yaw, eased),
      MathUtils.lerp(targetPose.from.pitch, targetPose.to.pitch, eased));
      if (t >= 1) targetPose = null;
    }
    if (renderPending || targetPose) {
      renderer.render(scene, camera);
      renderPending = false;
    }
    if (targetPose && !raf) raf = requestAnimationFrame(frame);
  }

  function interpolateAngle(from, to, t) {
    const delta = Math.atan2(Math.sin(to - from), Math.cos(to - from));
    return from + delta * t;
  }

  function stationPose(id) {
    const approach = sceneRoot?.getObjectByName(`Approach_${id}`);
    const station = sceneRoot?.getObjectByName(`Station_${id}`);
    const marker = approach || station;
    if (!marker) return null;
    const p = marker.getWorldPosition(new Vector3());
    const toX = clamp(p.x, WALK_BOUNDS.minX, WALK_BOUNDS.maxX);
    const toZ = clamp(p.z, WALK_BOUNDS.minZ, WALK_BOUNDS.maxZ);
    const stationPoint = station ? station.getWorldPosition(new Vector3()) : p;
    const faceYaw = Math.atan2(stationPoint.x - toX, -(stationPoint.z - toZ));
    const facePitch = Math.atan2(stationPoint.y - EYE_HEIGHT, Math.hypot(stationPoint.x - toX, stationPoint.z - toZ));
    return { position: { x: toX, z: toZ }, yaw: faceYaw, pitch: facePitch };
  }

  function setStation(idOrNull, { animate = true } = {}) {
    const id = STATION_SET.has(idOrNull) ? idOrNull : null;
    if (id === currentStation) return;
    targetPose = null;
    if (id) {
      setHover(null);
      if (!previousPose) previousPose = { x: position.x, z: position.z, yaw, pitch };
      currentStation = id;
      host.dataset.walkStation = id;
      const destination = stationPose(id);
      if (destination) {
        targetPose = animate && !motionOff
          ? { from: { x: position.x, z: position.z, yaw, pitch }, to: { ...destination.position, yaw: destination.yaw, pitch: destination.pitch }, started: performance.now(), duration: 720 }
          : null;
        if (!targetPose) setPose(destination.position, destination.yaw, destination.pitch);
      }
    } else {
      currentStation = null;
      delete host.dataset.walkStation;
      if (previousPose) {
        const restore = previousPose;
        previousPose = null;
        if (animate && !motionOff) {
          targetPose = { from: { x: position.x, z: position.z, yaw, pitch }, to: restore, started: performance.now(), duration: 560 };
        } else setPose(restore, restore.yaw, restore.pitch);
      }
    }
    syncAnchors();
    requestRender();
  }

  function move(direction, distance = 0.58) {
    if (currentStation || targetPose || !direction) return;
    setHover(null);
    const fX = Math.sin(yaw), fZ = -Math.cos(yaw);
    const rX = Math.cos(yaw), rZ = Math.sin(yaw);
    let dx = 0, dz = 0;
    if (direction === "forward") { dx = fX; dz = fZ; }
    if (direction === "back") { dx = -fX; dz = -fZ; }
    if (direction === "right") { dx = rX; dz = rZ; }
    if (direction === "left") { dx = -rX; dz = -rZ; }
    setPose({
      x: clamp(position.x + dx * distance, WALK_BOUNDS.minX, WALK_BOUNDS.maxX),
      z: clamp(position.z + dz * distance, WALK_BOUNDS.minZ, WALK_BOUNDS.maxZ),
    }, yaw);
  }

  function reset() {
    currentStation = null;
    previousPose = null;
    targetPose = null;
    setHover(null);
    delete host.dataset.walkStation;
    setPose({ x: 0, z: 3.4 }, 0, 0);
  }

  function setMotionOff(value) {
    motionOff = Boolean(value) || reducedMotion();
    if (motionOff && targetPose) {
      const target = targetPose.to;
      targetPose = null;
      setPose(target, target.yaw, target.pitch);
    }
    host.dataset.walkMotionOff = String(motionOff);
    requestRender();
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    renderer.setSize(rect.width, rect.height, false);
    camera.aspect = rect.width / rect.height;
    camera.fov = rect.width < 560 ? 84 : 56;
    camera.updateProjectionMatrix();
    syncAnchors();
    requestRender();
  }

  const onContextLost = (event) => {
    event.preventDefault();
    contextLost = true;
    host.dataset.walkReady = "false";
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    fail(new Error("The workshop's WebGL context was lost."));
  };
  const onContextRestored = () => {
    contextLost = false;
    renderer.shadowMap.needsUpdate = true;
    resize();
    host.dataset.walkReady = "true";
  };
  const onVisibility = () => { if (!document.hidden) requestRender(); };
  canvas.addEventListener("webglcontextlost", onContextLost, false);
  canvas.addEventListener("webglcontextrestored", onContextRestored, false);
  document.addEventListener("visibilitychange", onVisibility);
  if (typeof ResizeObserver === "function") {
    resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(host);
  }
  window.addEventListener("resize", resize, { passive: true });

  const onMoveClick = (event) => {
    const button = event.target.closest("[data-walk-move]");
    if (button && controls.contains(button)) move(button.dataset.walkMove);
  };
  controls.addEventListener("click", onMoveClick);

  let drag = null;
  const dragThreshold = 6;
  function hitAt(clientX, clientY) {
    if (!sceneRoot || currentStation || targetPose || contextLost) return null;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height || clientX < rect.left || clientX > rect.right || clientY < rect.top || clientY > rect.bottom) return null;
    const point = new Vector3(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      1 - ((clientY - rect.top) / rect.height) * 2,
      0.5,
    ).unproject(camera);
    const direction = point.sub(camera.position).normalize();
    return pickEquipment([camera.position.x, camera.position.y, camera.position.z], [direction.x, direction.y, direction.z]);
  }
  function setHover(id) {
    if ((host.dataset.walkHover || null) === id) return;
    if (id) host.dataset.walkHover = id;
    else delete host.dataset.walkHover;
    for (const anchor of anchorNodes) {
      anchor.toggleAttribute("data-room-pointed", Boolean(id && anchor.dataset.roomOpen === id));
    }
  }
  const onPointerDown = (event) => {
    if (event.button !== 0 || currentStation || drag) return;
    const hit = event.metaKey || event.ctrlKey || event.shiftKey || event.altKey ? null : hitAt(event.clientX, event.clientY);
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, yaw, pitch, hit, moved: false };
    canvas.setPointerCapture?.(event.pointerId);
    canvas.focus({ preventScroll: true });
  };
  const onPointerMove = (event) => {
    if (!drag) {
      if (event.pointerType !== "touch") setHover(hitAt(event.clientX, event.clientY));
      return;
    }
    if (drag.id !== event.pointerId) return;
    const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
    if (Math.hypot(dx, dy) > dragThreshold) drag.moved = true;
    if (!drag.moved) return;
    setHover(null);
    const rect = canvas.getBoundingClientRect();
    setPose(position, drag.yaw - (dx / Math.max(1, rect.width)) * 2.4,
      drag.pitch + (dy / Math.max(1, rect.height)) * 1.2);
  };
  const onPointerUp = (event) => {
    if (!drag || drag.id !== event.pointerId) return;
    const active = drag;
    drag = null;
    const hit = hitAt(event.clientX, event.clientY);
    setHover(event.pointerType === "touch" || active.moved ? null : hit);
    if (!active.moved && Math.hypot(event.clientX - active.x, event.clientY - active.y) <= dragThreshold && active.hit && active.hit === hit) onPick(hit);
  };
  const cancelDrag = (event) => {
    if (drag?.id === event.pointerId) drag = null;
    setHover(null);
  };
  const onPointerLeave = () => { if (!drag) setHover(null); };
  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerup", onPointerUp);
  canvas.addEventListener("pointercancel", cancelDrag);
  canvas.addEventListener("lostpointercapture", cancelDrag);
  canvas.addEventListener("pointerleave", onPointerLeave);

  const onKeyDown = (event) => {
    if (currentStation || !["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "w", "a", "s", "d", "W", "A", "S", "D"].includes(event.key)) return;
    const focused = document.activeElement === host || document.activeElement === canvas || controls.contains(document.activeElement);
    if (!focused || event.altKey || event.ctrlKey || event.metaKey || event.target.closest?.("input,textarea,select,[contenteditable='true']")) return;
    const direction = ({ ArrowUp: "forward", w: "forward", W: "forward", ArrowDown: "back", s: "back", S: "back", ArrowLeft: "left", a: "left", A: "left", ArrowRight: "right", d: "right", D: "right" })[event.key];
    event.preventDefault();
    move(direction, event.repeat ? 0.42 : 0.58);
  };
  host.addEventListener("keydown", onKeyDown);

  try {
    const url = new URL("../models/workshop.glb", import.meta.url);
    const gltf = await loader.loadAsync(url.href);
    if (disposed) {
      disposeTree(gltf.scene);
      throw new Error("Walkthrough was disposed before its model finished loading.");
    }
    sceneRoot = gltf.scene;
    scene.add(sceneRoot);
    sceneRoot.traverse((object) => {
      if (object.isMesh) {
        const sky = object.name === "Geometry_sky";
        object.castShadow = !sky && !object.name.startsWith("Geometry_ceiling");
        object.receiveShadow = !sky;
      }
    });
    renderer.shadowMap.needsUpdate = true;
    sceneRoot.updateMatrixWorld(true);
    resize();
    setPose({ x: 0, z: 3.4 }, 0, 0);
    host.dataset.walkReady = "true";
  } catch (error) {
    dispose();
    fail(error);
    throw error;
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    if (raf) cancelAnimationFrame(raf);
    resizeObserver?.disconnect();
    window.removeEventListener("resize", resize);
    document.removeEventListener("visibilitychange", onVisibility);
    controls.removeEventListener("click", onMoveClick);
    canvas.removeEventListener("pointerdown", onPointerDown);
    canvas.removeEventListener("pointermove", onPointerMove);
    canvas.removeEventListener("pointerup", onPointerUp);
    canvas.removeEventListener("pointercancel", cancelDrag);
    canvas.removeEventListener("lostpointercapture", cancelDrag);
    canvas.removeEventListener("pointerleave", onPointerLeave);
    host.removeEventListener("keydown", onKeyDown);
    canvas.removeEventListener("webglcontextlost", onContextLost);
    canvas.removeEventListener("webglcontextrestored", onContextRestored);
    for (const { node, hidden, inert, ariaHidden, tabIndex } of savedAnchorAttrs) {
      node.hidden = hidden;
      node.inert = inert;
      if (ariaHidden === null) node.removeAttribute("aria-hidden"); else node.setAttribute("aria-hidden", ariaHidden);
      if (tabIndex === null) node.removeAttribute("tabindex"); else node.setAttribute("tabindex", tabIndex);
      node.style.removeProperty("left");
      node.style.removeProperty("top");
    }
    disposeTree(sceneRoot);
    key.shadow.dispose();
    renderer.dispose();
    delete host.dataset.walkReady;
    delete host.dataset.walkPosition;
    setHover(null);
    delete host.dataset.walkStation;
  }

  host.dataset.walkMotionOff = String(motionOff);
  resize();
  return { setStation, setMotionOff, reset, dispose };
}

function disposeTree(root) {
  root?.traverse?.((object) => {
    object.geometry?.dispose?.();
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of materials) {
      if (!material) continue;
      for (const value of Object.values(material)) if (value?.isTexture) value.dispose();
      material.dispose?.();
    }
  });
}
