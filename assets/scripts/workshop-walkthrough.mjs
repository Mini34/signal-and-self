import {
  WebGLRenderer,
  Scene,
  PerspectiveCamera,
  Color,
  AmbientLight,
  DirectionalLight,
  HemisphereLight,
  PointLight,
  CanvasTexture,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  RingGeometry,
  Vector3,
  MathUtils,
  SRGBColorSpace,
  ACESFilmicToneMapping,
  GLTFLoader,
} from "../vendor/workshop-three.mjs";
import { ARIES_CAPACITY } from "./aries-intake.mjs";
import { workshopDragIntent } from "./workshop-pointer.mjs";
import { paintCan, paintMicrogrid, paintPico, paintScope, paintTrailhead, pickTrailheadScreen } from "./workshop-instrument-displays.mjs?v=20261211-replays";

const STATIONS = ["pico", "microgrid", "quality", "can", "aries", "trailhead"];
const STATION_SET = new Set(STATIONS);
const WALK_BOUNDS = { minX: -3.7, maxX: 3.7, minZ: -3.55, maxZ: 4.5 };
const EYE_HEIGHT = 1.86;
const BENCH_OVERVIEW = Object.freeze({ x: 0.05, y: EYE_HEIGHT, z: 2.08, yaw: -0.245, pitch: -0.12, fov: 48 });
const SCOPE_OVERVIEW = Object.freeze({ x: 0.82, y: EYE_HEIGHT, z: 1.18, yaw: 0.044, pitch: -0.155, fov: 55 });

export function workshopOverview(width) {
  return width < 560 ? SCOPE_OVERVIEW : BENCH_OVERVIEW;
}
const INSTRUMENT_SCREENS = {
  pico: { width: 0.148, height: 0.098, pixels: [600, 400], paint: paintPico },
  quality: { width: 0.936, height: 0.55, pixels: [800, 480], paint: paintScope },
  microgrid: { width: 1.707, height: 0.953, pixels: [864, 488], paint: paintMicrogrid },
  can: { width: 1.01, height: 0.326, pixels: [900, 290], paint: paintCan },
  trailhead: { width: 0.635, height: 0.545, pixels: [720, 618], paint: paintTrailhead },
};
const PICO_PARTS = {
  controller: { radius: 0.196, offset: 0.56 },
  sensor: { radius: 0.113, offset: 0.35 },
  display: { radius: 0.14, offset: 0.36 },
  rc: { radius: 0.165, offset: 0.43 },
  switch: { radius: 0.154, offset: 0.44 },
};
const FLOOR_HEIGHT = 0.011;
const WALK_STEP = 0.58;
const WALK_SPEED = 2.4;
const HOLD_DELAY = 130;
const WALK_KEYS = new Map([
  ["arrowup", "forward"], ["w", "forward"], ["arrowdown", "back"], ["s", "back"],
  ["arrowleft", "left"], ["a", "left"], ["arrowright", "right"], ["d", "right"],
]);
const WALK_AXES = {
  forward: [0, 1], back: [0, -1], left: [-1, 0], right: [1, 0],
};
const LABEL_OFFSETS = [
  [0, 0], [0, -48], [0, -94], [0, 48], [-42, 0], [42, 0],
  [-58, -46], [58, -46], [-58, 46], [58, 46],
  [0, 94], [-102, 0], [102, 0],
  [-102, -58], [102, -58], [-102, 58], [102, 58],
  [0, -142], [0, 142],
];
// Model-space equipment bounds, in glTF coordinates (Blender x, z, -y).
// Small padding covers projecting knobs, wires and thin surfaces without including the benches.
export const EQUIPMENT_BOUNDS = {
  pico: [[-4.92, 1.05, -4.94], [-2.92, 1.38, -3.84]],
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
export async function createWalkthrough(host, {
  onError = () => {}, onPick = () => {}, onInspect = () => {}, onInstrument = () => {}, onPicoControl = () => {}, onAriesFeed = () => {}, signal,
} = {}) {
  if (signal?.aborted) throw signal.reason;
  const canvas = host?.querySelector("[data-walk-canvas]");
  const anchorsNode = host?.querySelector("[data-walk-anchors]");
  const controls = host?.querySelector("[data-walk-controls]");
  const stage = host?.closest("#workbench") ?? host;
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
    halfWidth: 30,
    halfHeight: 22,
  }));
  const movementButtons = [...controls.querySelectorAll("[data-walk-move]")];
  const heldMoves = new Map();
  const inputEvents = new AbortController();
  const inputOptions = { signal: inputEvents.signal };
  let renderer;
  try {
    renderer = new WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: "low-power" });
  } catch (error) {
    fail(error);
    throw error;
  }

  const scene = new Scene();
  scene.background = new Color("#101d1d");
  const floorMarker = new Mesh(
    new RingGeometry(0.145, 0.186, 40),
    new MeshBasicMaterial({ color: 0xe7f8b3, toneMapped: false }),
  );
  floorMarker.rotation.x = -Math.PI / 2;
  floorMarker.visible = false;
  scene.add(floorMarker);
  const partMarker = new Mesh(
    new RingGeometry(0.173, 0.186, 40),
    new MeshBasicMaterial({ color: 0xffdb91, toneMapped: false, transparent: true, opacity: 0.84 }),
  );
  partMarker.rotation.x = -Math.PI / 2;
  partMarker.visible = false;
  scene.add(partMarker);
  const picoParts = new Map();
  const instruments = new Map();
  const camera = new PerspectiveCamera(56, 1, 0.08, 120);
  const arrivalPose = workshopOverview(window.innerWidth);
  const position = new Vector3(arrivalPose.x, arrivalPose.y, arrivalPose.z);
  const lookTarget = new Vector3();
  const pointerOffset = new Vector3();
  const pointerTarget = new Vector3();
  const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)");
  let pointerFrameTime = 0;
  let yaw = arrivalPose.yaw;
  let pitch = arrivalPose.pitch;
  let currentStation = null;
  let picoPart = null;
  let picoHover = null;
  let previousPose = null;
  let targetPose = null;
  let floorPreview = null;
  let lastWalkFrame = 0;
  let viewportWidth = 0;
  let viewportHeight = 0;
  let bufferWidth = 0;
  let bufferHeight = 0;
  let bufferDensity = 0;
  let motionOff = reducedMotion();
  let disposed = false;
  let contextLost = false;
  let renderPending = true;
  let raf = 0;
  let resizeObserver;
  let sceneRoot = null;
  let picoLever = null;
  let picoLeverBase = null;
  let aries = null;
  let ariesAnimation = null;
  const loader = new GLTFLoader();

  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.97;
  const textureAnisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  // Room geometry is static. Build its shadow map once, even while walking.
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.autoUpdate = false;
  const shadowSize = window.innerWidth < 760 ? 512 : 1024;

  scene.add(new HemisphereLight(0xb6d4f7, 0x6d4c3d, 0.56));
  scene.add(new AmbientLight(0xffffff, 0.13));

  const key = new DirectionalLight(0xffe3bc, 1.26);
  key.position.set(-4.9, 4.0, 1.95);
  key.target.position.set(-0.7, 0.75, -2.7);
  key.castShadow = true;
  key.shadow.mapSize.set(shadowSize, shadowSize);
  Object.assign(key.shadow.camera, { left: -7.5, right: 7.5, top: 6, bottom: -6, near: 0.1, far: 16 });
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.bias = -0.0003;
  key.shadow.normalBias = 0.022;
  key.shadow.radius = 2.4;
  key.shadow.intensity = 0.64;
  scene.add(key, key.target);

  const windowFill = new DirectionalLight(0x9cbdf4, 0.69);
  windowFill.position.set(1.8, 3.8, -5.25);
  windowFill.target.position.set(0, 0.8, 1.3);
  scene.add(windowFill, windowFill.target);

  for (const [x, z, intensity] of [
    [-4.8, -3.8, 9.5], [-2.4, -3.8, 9.8], [0, -3.8, 10.2], [2.4, -3.8, 8.5], [4.8, -3.8, 5.5],
    [-4.55, -0.27, 9], [4.6, -0.76, 7],
  ]) {
    const pendant = new PointLight(0xffc38d, intensity, 5.5, 2);
    pendant.position.set(x, 3.56, z);
    scene.add(pendant);
  }
  const benchLamp = new PointLight(0xffcb93, 5.2, 2.8, 2);
  benchLamp.position.set(-5.05, 1.57, -4.31);
  scene.add(benchLamp);

  // A small practical light confirms a project can be selected in the scene.
  const exhibitLight = new PointLight(0xffd8a1, 0, 2.2, 2);
  scene.add(exhibitLight);

  // Cursor movement changes the rendered viewpoint without changing the walking pose.
  function updateCamera() {
    const cameraYaw = yaw + pointerOffset.x * 0.027;
    const cameraPitch = pitch - pointerOffset.y * 0.017;
    const horizontal = Math.cos(cameraPitch);
    camera.position.set(
      position.x + Math.cos(yaw) * pointerOffset.x * 0.085,
      position.y + pointerOffset.y * 0.034,
      position.z + Math.sin(yaw) * pointerOffset.x * 0.085,
    );
    lookTarget.set(
      camera.position.x + Math.sin(cameraYaw) * horizontal,
      camera.position.y + Math.sin(cameraPitch),
      camera.position.z - Math.cos(cameraYaw) * horizontal,
    );
    camera.lookAt(lookTarget);
    camera.updateMatrixWorld();
    syncAnchors();
  }

  function setPose(nextPosition, nextYaw, nextPitch = pitch) {
    position.set(nextPosition.x, nextPosition.y ?? EYE_HEIGHT, nextPosition.z);
    yaw = nextYaw;
    pitch = clamp(nextPitch, -1.15, 0.58);
    updateCamera();
    host.dataset.walkPosition = `${position.x.toFixed(2)},${position.z.toFixed(2)},${yaw.toFixed(3)},${pitch.toFixed(3)}`;
    requestRender();
  }

  function centerPointerLook(immediate = false) {
    pointerTarget.set(0, 0, 0);
    if (immediate && pointerOffset.lengthSq()) {
      pointerOffset.set(0, 0, 0);
      pointerFrameTime = 0;
      updateCamera();
    }
    requestRender();
  }

  function easePointerLook(now) {
    if (pointerOffset.equals(pointerTarget)) {
      pointerFrameTime = 0;
      return false;
    }
    const delta = pointerFrameTime ? Math.min(now - pointerFrameTime, 50) : 16;
    pointerFrameTime = now;
    pointerOffset.lerp(pointerTarget, 1 - Math.exp(-delta / 92));
    if (pointerOffset.distanceToSquared(pointerTarget) < 0.00006) pointerOffset.copy(pointerTarget);
    updateCamera();
    renderPending = true;
    return !pointerOffset.equals(pointerTarget);
  }

  function measureAnchors() {
    const wasHidden = anchorNodes.map((anchor) => anchor.hidden);
    for (const anchor of anchorNodes) anchor.hidden = false;
    for (const entry of savedAnchorAttrs) {
      entry.halfWidth = Math.max(30, entry.node.offsetWidth / 2);
      entry.halfHeight = Math.max(22, entry.node.offsetHeight / 2);
    }
    anchorNodes.forEach((anchor, index) => { anchor.hidden = wasHidden[index]; });
  }

  function syncAnchors() {
    if (!viewportWidth || !viewportHeight || !sceneRoot) return;
    const occupied = [];
    const point = new Vector3();
    for (const { node: anchor, marker: labelMarker, halfWidth: halfW, halfHeight: halfH, tabIndex } of savedAnchorAttrs) {
      if (!labelMarker || currentStation) {
        anchor.hidden = true;
        anchor.inert = true;
        anchor.setAttribute("aria-hidden", "true");
        anchor.tabIndex = -1;
        continue;
      }
      labelMarker.getWorldPosition(point);
      point.y = Math.max(point.y, EQUIPMENT_BOUNDS[anchor.dataset.roomOpen][1][1]);
      point.project(camera);
      const targetX = (point.x * 0.5 + 0.5) * viewportWidth;
      const targetY = (-point.y * 0.5 + 0.5) * viewportHeight - 23;
      const edgeClearance = viewportWidth < 560 ? halfW * 0.55 : -12;
      const nearView = point.z > -1 && point.z < 1
        && targetX > edgeClearance && targetX < viewportWidth - edgeClearance
        && targetY > 62 && targetY < viewportHeight - 42;
      let placement = null;
      if (nearView) {
        for (const [dx, dy] of LABEL_OFFSETS) {
          const x = clamp(targetX + dx, halfW + 8, viewportWidth - halfW - 8);
          const y = clamp(targetY + dy, halfH + 8, viewportHeight - halfH - 8);
          const box = { left: x - halfW - 8, right: x + halfW + 8, top: y - halfH - 7, bottom: y + halfH + 7 };
          if (!occupied.some((other) => box.left < other.right && box.right > other.left && box.top < other.bottom && box.bottom > other.top)) {
            placement = { x, y, box };
            break;
          }
        }
      }
      const visible = Boolean(placement);
      if (anchor.hidden === visible) {
        anchor.hidden = !visible;
        anchor.inert = !visible;
        if (!visible) {
          anchor.setAttribute("aria-hidden", "true");
          anchor.tabIndex = -1;
        } else {
          anchor.removeAttribute("aria-hidden");
          if (tabIndex === null) anchor.removeAttribute("tabindex");
          else anchor.setAttribute("tabindex", tabIndex);
        }
      }
      if (placement) {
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

  function syncFloorMarker() {
    const traveling = Boolean(targetPose?.floor);
    const point = traveling ? targetPose.to : floorPreview;
    floorMarker.visible = Boolean(point);
    if (point) {
      floorMarker.position.set(point.x, FLOOR_HEIGHT + 0.012, point.z);
      floorMarker.scale.setScalar(traveling ? 1.18 : 1);
    }
    if (traveling) host.dataset.walkTraveling = "true";
    else delete host.dataset.walkTraveling;
    if (floorPreview && !traveling) host.dataset.walkFloor = "true";
    else delete host.dataset.walkFloor;
    requestRender();
  }

  function previewFloor(point) {
    if (!floorPreview && !point) return;
    floorPreview = point;
    syncFloorMarker();
  }

  function stopFloorTravel() {
    if (!floorPreview && !targetPose?.floor) return;
    if (targetPose?.floor) targetPose = null;
    floorPreview = null;
    syncFloorMarker();
  }

  function cameraPose() {
    return { x: position.x, y: position.y, z: position.z, yaw, pitch };
  }

  function animateTo(to, duration, floor = false) {
    const next = { ...to, y: to.y ?? EYE_HEIGHT };
    targetPose = duration && !motionOff
      ? { from: cameraPose(), to: next, started: performance.now(), duration, floor, advanced: false }
      : null;
    if (!targetPose) setPose(next, next.yaw, next.pitch);
    syncFloorMarker();
  }

  function frame(now) {
    raf = 0;
    if (disposed || contextLost || document.hidden) return;
    updateAriesFrame(now);
    if (targetPose && !motionOff) {
      // Keep an intermediate view even if the first frame barely moves the camera.
      const t = clamp((now - targetPose.started) / targetPose.duration, 0, targetPose.advanced ? 1 : 0.5);
      targetPose.advanced ||= t >= 0.15;
      const eased = t * t * (3 - 2 * t);
      setPose({
        x: MathUtils.lerp(targetPose.from.x, targetPose.to.x, eased),
        y: MathUtils.lerp(targetPose.from.y, targetPose.to.y, eased),
        z: MathUtils.lerp(targetPose.from.z, targetPose.to.z, eased),
      }, interpolateAngle(targetPose.from.yaw, targetPose.to.yaw, eased),
      MathUtils.lerp(targetPose.from.pitch, targetPose.to.pitch, eased));
      if (t >= 1) {
        const traveled = targetPose.floor;
        targetPose = null;
        if (traveled) syncFloorMarker();
      }
    }
    if (!targetPose && !motionOff && heldMoves.size && now > lastWalkFrame) {
      const held = new Set(heldMoves.values());
      const side = Number(held.has("right")) - Number(held.has("left"));
      const ahead = Number(held.has("forward")) - Number(held.has("back"));
      move(side, ahead, Math.min((now - lastWalkFrame) / 1000, 0.12) * WALK_SPEED);
      lastWalkFrame = now;
    }
    const pointerMoving = easePointerLook(now);
    if (updateDrawingBuffer() || renderPending || targetPose) {
      renderer.render(scene, camera);
      renderPending = false;
    }
    if ((targetPose || ariesAnimation || pointerMoving || (!motionOff && heldMoves.size)) && !raf) {
      raf = requestAnimationFrame(frame);
    }
  }

  function interpolateAngle(from, to, t) {
    const delta = Math.atan2(Math.sin(to - from), Math.cos(to - from));
    return from + delta * t;
  }

  function aimAt(spot, target) {
    return {
      ...spot,
      yaw: Math.atan2(target.x - spot.x, -(target.z - spot.z)),
      pitch: Math.atan2(target.y - spot.y, Math.hypot(target.x - spot.x, target.z - spot.z)),
    };
  }

  function stationPose(id) {
    const approach = sceneRoot?.getObjectByName(`Approach_${id}`);
    const station = sceneRoot?.getObjectByName(`Station_${id}`);
    const marker = approach || station;
    if (!marker) return null;
    const p = marker.getWorldPosition(new Vector3());
    const focus = sceneRoot.getObjectByName(`Focus_${id}`) || station;
    return aimAt({
      x: clamp(p.x, WALK_BOUNDS.minX, WALK_BOUNDS.maxX),
      y: approach ? p.y : EYE_HEIGHT,
      z: clamp(p.z, WALK_BOUNDS.minZ, WALK_BOUNDS.maxZ),
    }, focus ? focus.getWorldPosition(new Vector3()) : p);
  }

  function updatePartMarker() {
    const target = currentStation === "pico" ? picoParts.get(picoHover || picoPart) : null;
    partMarker.visible = Boolean(target);
    if (target) {
      partMarker.position.copy(target.center);
      partMarker.scale.setScalar(target.radius / 0.186);
    }
    requestRender();
  }

  function setPartHover(part) {
    if (picoHover === part) return;
    picoHover = part;
    if (part) host.dataset.walkPartHover = part;
    else delete host.dataset.walkPartHover;
    updatePartMarker();
  }

  function inspectPicoPart(part) {
    if (currentStation !== "pico") return false;
    const target = picoParts.get(part);
    if (part !== "overview" && !target) return false;
    if (part === picoPart) return true;
    const destination = target ? aimAt({
      x: target.center.x + 0.105,
      y: target.center.y + target.offset,
      z: target.center.z + target.offset * 0.86,
    }, target.center) : stationPose("pico");
    if (!destination) return false;
    picoPart = part;
    host.dataset.walkPart = part;
    setPartHover(null);
    updatePartMarker();
    animateTo(destination, 475);
    return true;
  }

  function setStation(idOrNull, { animate = true } = {}) {
    const id = STATION_SET.has(idOrNull) ? idOrNull : null;
    if (id === currentStation) return;
    centerPointerLook(true);
    clearHeldMoves();
    if (currentStation === "aries" && id !== "aries") applyAriesFinal();
    stopFloorTravel();
    targetPose = null;
    picoPart = id === "pico" ? "overview" : null;
    if (picoPart) host.dataset.walkPart = picoPart;
    else delete host.dataset.walkPart;
    if (id) {
      setHover(null);
      if (!previousPose) previousPose = cameraPose();
      currentStation = id;
      host.dataset.walkStation = id;
      const destination = stationPose(id);
      if (destination) animateTo(destination, animate ? 720 : 0);
    } else {
      currentStation = null;
      delete host.dataset.walkStation;
      if (previousPose) {
        const restore = previousPose;
        previousPose = null;
        animateTo(restore, animate ? 560 : 0);
      }
    }
    setPartHover(null);
    updatePartMarker();
    resize();
  }

  function move(side, ahead, distance) {
    const length = Math.hypot(side, ahead);
    if (!length) return;
    const stride = distance / length;
    const sin = Math.sin(yaw), cos = Math.cos(yaw);
    const x = clamp(position.x + (side * cos + ahead * sin) * stride, WALK_BOUNDS.minX, WALK_BOUNDS.maxX);
    const z = clamp(position.z + (side * sin - ahead * cos) * stride, WALK_BOUNDS.minZ, WALK_BOUNDS.maxZ);
    if (x !== position.x || z !== position.z) setPose({ x, z }, yaw);
  }

  function walkTo(point) {
    centerPointerLook();
    clearHeldMoves();
    setHover(null);
    floorPreview = null;
    const distance = Math.hypot(point.x - position.x, point.z - position.z);
    animateTo({ ...point, yaw, pitch }, clamp(distance * 420, 250, 2600), true);
  }

  function playArrival() {
    if (motionOff || currentStation || contextLost) return;
    const pose = workshopOverview(viewportWidth || window.innerWidth);
    setPose({ x: pose.x + 0.29, y: pose.y - 0.10, z: pose.z + 0.85 }, pose.yaw + 0.07, pose.pitch + 0.035);
    animateTo(pose, 820);
    targetPose.arrival = true;
  }

  function stopArrival() {
    if (!targetPose?.arrival) return;
    targetPose = null;
    requestRender();
  }

  function reset() {
    centerPointerLook(true);
    clearHeldMoves();
    applyAriesFinal();
    stopFloorTravel();
    currentStation = null;
    previousPose = null;
    targetPose = null;
    picoPart = null;
    setPartHover(null);
    updatePartMarker();
    updateProjection();
    setHover(null);
    delete host.dataset.walkPart;
    delete host.dataset.walkStation;
    const pose = workshopOverview(viewportWidth || window.innerWidth);
    setPose(pose, pose.yaw, pose.pitch);
  }

  function setMotionOff(value) {
    motionOff = Boolean(value) || reducedMotion();
    if (motionOff && targetPose) {
      const target = targetPose.to;
      targetPose = null;
      setPose(target, target.yaw, target.pitch);
      syncFloorMarker();
    }
    if (motionOff) {
      centerPointerLook(true);
      clearHeldMoves();
      applyAriesFinal();
    }
    host.dataset.walkMotionOff = String(motionOff);
    requestRender();
  }

  function updateDrawingBuffer() {
    if (!viewportWidth || !viewportHeight) return false;
    const compact = viewportWidth < 760;
    const moving = Boolean(targetPose || drag?.moved || (!motionOff && heldMoves.size) || ariesAnimation);
    const screenDensity = window.devicePixelRatio || 1;
    const preferred = moving ? Math.min(screenDensity, 1.25) : Math.max(screenDensity, compact ? 1.5 : 1.42);
    // Use a sharper still image, with a bounded buffer for large and high-density displays.
    const pixelBudget = compact ? 1_050_000 : 1_950_000;
    const limit = Math.max(1, Math.sqrt(pixelBudget / (viewportWidth * viewportHeight)));
    const density = Math.min(preferred, 2, limit);
    if (bufferWidth === viewportWidth && bufferHeight === viewportHeight && bufferDensity === density) return false;
    bufferWidth = viewportWidth;
    bufferHeight = viewportHeight;
    bufferDensity = density;
    renderer.setDrawingBufferSize(bufferWidth, bufferHeight, bufferDensity);
    return true;
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const oldOverview = workshopOverview(viewportWidth);
    const overview = workshopOverview(rect.width);
    const atOverview = Math.hypot(position.x - oldOverview.x, position.y - oldOverview.y, position.z - oldOverview.z,
      yaw - oldOverview.yaw, pitch - oldOverview.pitch) < 0.001;
    if (viewportWidth && !currentStation && overview !== oldOverview && (atOverview || targetPose?.arrival)) {
      targetPose = null;
      setPose(overview, overview.yaw, overview.pitch);
    }
    viewportWidth = rect.width;
    viewportHeight = rect.height;
    updateDrawingBuffer();
    updateProjection();
    measureAnchors();
    syncAnchors();
    requestRender();
  }

  function updateProjection() {
    if (!viewportWidth || !viewportHeight) return;
    camera.aspect = viewportWidth / viewportHeight;
    if (currentStation !== "pico" && instruments.has(currentStation)) {
      // Keep the full screen in frame even when the exhibit pane is unusually tall.
      camera.fov = Math.min(88, MathUtils.radToDeg(2 * Math.atan(Math.tan(Math.PI * 28 / 180) / Math.min(1, camera.aspect))));
    } else if (!currentStation) {
      camera.fov = workshopOverview(viewportWidth).fov;
    } else {
      camera.fov = viewportWidth < 560 && currentStation !== "pico" ? 84 : 56;
    }
    camera.updateProjectionMatrix();
  }

  function mountInstrumentScreens() {
    for (const [id, config] of Object.entries(INSTRUMENT_SCREENS)) {
      const anchor = sceneRoot.getObjectByName(`Screen_${id}`);
      if (!anchor) continue;
      const display = document.createElement("canvas");
      [display.width, display.height] = config.pixels;
      const context = display.getContext("2d");
      if (!context) continue;
      const texture = new CanvasTexture(display);
      texture.colorSpace = SRGBColorSpace;
      texture.anisotropy = textureAnisotropy;
      const mesh = new Mesh(
        new PlaneGeometry(config.width, config.height),
        new MeshBasicMaterial({ map: texture, toneMapped: false }),
      );
      anchor.getWorldPosition(mesh.position);
      anchor.getWorldQuaternion(mesh.quaternion);
      mesh.visible = false;
      scene.add(mesh);
      instruments.set(id, { ...config, mesh, context, texture });
    }
  }

  function renderInstrument(id, state) {
    if (id === "pico" && picoLever && picoLeverBase) {
      picoLever.position.copy(picoLeverBase);
      if (!state?.powered) picoLever.position.x -= 0.030;
    }
    const screen = instruments.get(id);
    if (!screen || disposed) return;
    screen.paint(screen.context, state);
    screen.texture.needsUpdate = true;
    screen.mesh.visible = true;
    requestRender();
  }

  function mountAries() {
    const early = sceneRoot.getObjectByName("AriesIntakeEarly"), revised = sceneRoot.getObjectByName("AriesIntakeRevised");
    const ball = sceneRoot.getObjectByName("AriesGameBall");
    const names = ["AriesFeed", "AriesCatch", "AriesRampEntry", "AriesRampExit", "AriesCarry0", "AriesCarry1", "AriesCarry2"];
    const anchors = Object.fromEntries(names.map(name => [name, sceneRoot.getObjectByName(name)?.getWorldPosition(new Vector3()) || null]));
    const pivots = ["AriesEarlyLower", "AriesEarlyUpper", "AriesRevisedLower", "AriesRevisedUpper"].map(name => sceneRoot.getObjectByName(name));
    if (!early || !revised || !ball || pivots.some(p => !p) || Object.values(anchors).some(p => !p)) return;
    // The room bakes its shadow map, so these parts use the static chassis shadows while moving.
    for (const group of [early, revised, ball]) group.traverse((part) => { part.castShadow = false; });
    const movingBall = ball.clone(true);
    movingBall.name = "AriesMovingBall";
    sceneRoot.add(movingBall);
    movingBall.visible = false;
    early.visible = false; revised.visible = false; ball.visible = false;
    aries = { early, revised, ball, anchors, pivots, movingBall, carriers: [], state: null, ballRotationX: movingBall.rotation.x };
  }

  function applyAriesFinal(state = aries?.state) {
    if (!aries) return;
    ariesAnimation = null;
    aries.pivots.forEach((pivot) => { pivot.rotation.x = 0; });
    if (state?.outcome === "catch") {
      aries.pivots[0].rotation.x = 0.72;
      aries.pivots[1].rotation.x = -0.72;
    }
    if (!state) { aries.movingBall.visible = false; return; }
    const occupied = state.occupied;
    aries.ball.visible = state.outcome !== "catch";
    aries.movingBall.visible = state.outcome === "catch";
    if (aries.movingBall.visible) aries.movingBall.position.copy(aries.anchors.AriesCatch);
    aries.carriers.forEach((copy, index) => {
      copy.visible = index < occupied;
      if (copy.visible) copy.position.copy(aries.anchors[`AriesCarry${index}`]);
    });
    requestRender();
  }

  function renderAriesIntake(state, { animate = false } = {}) {
    if (!aries || !state) return;
    const occupied = clamp(Number(state.occupied) || 0, 0, ARIES_CAPACITY);
    aries.state = { ...state, occupied };
    aries.early.visible = state.revision === "early";
    aries.revised.visible = state.revision !== "early";
    while (aries.carriers.length < occupied) {
      const copy = aries.ball.clone(true);
      copy.name = `AriesCarrier${aries.carriers.length}`;
      sceneRoot.add(copy);
      aries.carriers.push(copy);
    }
    host.dataset.walkAriesOutcome = state.outcome || "ready";
    host.dataset.walkAriesCarrier = String(occupied);
    applyAriesFinal(aries.state);
    if (animate && currentStation === "aries" && !motionOff && ["catch", "fed"].includes(state.outcome)) {
      const slot = Math.max(0, occupied - 1);
      const points = state.outcome === "catch"
        ? [aries.anchors.AriesFeed, aries.anchors.AriesCatch]
        : [aries.anchors.AriesFeed, aries.anchors.AriesCatch, aries.anchors.AriesRampEntry, aries.anchors.AriesRampExit, aries.anchors[`AriesCarry${slot}`]];
      const pivotOffset = state.revision === "early" ? 0 : 2;
      aries.pivots[pivotOffset].rotation.x = 0;
      aries.pivots[pivotOffset + 1].rotation.x = 0;
      aries.ball.visible = false;
      aries.movingBall.visible = true;
      aries.movingBall.position.copy(points[0]);
      aries.movingBall.rotation.x = aries.ballRotationX;
      aries.carriers.forEach((copy, index) => {
        copy.visible = index < occupied && !(state.outcome === "fed" && index === slot);
        if (copy.visible) copy.position.copy(aries.anchors[`AriesCarry${index}`]);
      });
      const segmentLengths = points.slice(1).map((point, index) => point.distanceTo(points[index]));
      ariesAnimation = { points, segmentLengths, totalLength: segmentLengths.reduce((sum, length) => sum + length, 0), started: performance.now(), duration: state.revision === "early" ? 1050 : 1850, outcome: state.outcome, revision: state.revision, slot, startRotationX: aries.ballRotationX };
    }
    requestRender();
  }

  function updateAriesFrame(now) {
    if (!ariesAnimation || !aries) return;
    const t = clamp((now - ariesAnimation.started) / ariesAnimation.duration, 0, 1);
    const segment = t * (ariesAnimation.points.length - 1), index = Math.min(ariesAnimation.points.length - 2, Math.floor(segment));
    const eased = (segment - index) ** 2 * (3 - 2 * (segment - index));
    aries.movingBall.position.lerpVectors(ariesAnimation.points[index], ariesAnimation.points[index + 1], eased);
    const pivotOffset = ariesAnimation.revision === "early" ? 0 : 2;
    const angle = (ariesAnimation.revision === "early" ? 0.72 : Math.PI * 2) * t;
    aries.pivots[pivotOffset].rotation.x = angle;
    aries.pivots[pivotOffset + 1].rotation.x = -angle;
    let distance = ariesAnimation.segmentLengths[index] * (segment - index);
    for (let i = 0; i < index; i++) distance += ariesAnimation.segmentLengths[i];
    aries.movingBall.rotation.x = ariesAnimation.startRotationX + distance / 0.105;
    renderPending = true;
    if (t >= 1) applyAriesFinal();
  }

  const onContextLost = (event) => {
    event.preventDefault();
    contextLost = true;
    stopInput();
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
  const onVisibility = () => {
    if (document.hidden) stopInput();
    else requestRender();
  };
  canvas.addEventListener("webglcontextlost", onContextLost, inputOptions);
  canvas.addEventListener("webglcontextrestored", onContextRestored, inputOptions);
  document.addEventListener("visibilitychange", onVisibility, inputOptions);
  if (typeof ResizeObserver === "function") {
    resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(host);
  }
  window.addEventListener("resize", resize, { ...inputOptions, passive: true });

  function updateHeldButtons() {
    const directions = new Set(heldMoves.values());
    for (const button of movementButtons) {
      button.toggleAttribute("data-walk-held", directions.has(button.dataset.walkMove));
    }
  }

  function clearHeldMoves() {
    if (!heldMoves.size) return;
    heldMoves.clear();
    updateHeldButtons();
    requestRender();
  }

  function stopInput() {
    drag = null;
    centerPointerLook(true);
    clearHeldMoves();
    setAriesHover(false);
    stopFloorTravel();
    setHover(null);
    setPartHover(null);
  }

  function manualStep(direction) {
    stopArrival();
    if (!sceneRoot || contextLost || currentStation || (targetPose && !targetPose.floor)) return false;
    centerPointerLook();
    stopFloorTravel();
    setHover(null);
    move(...WALK_AXES[direction], WALK_STEP);
    return true;
  }

  function startHeldMove(source, direction) {
    if (heldMoves.has(source)) return false;
    if (!heldMoves.size || motionOff) {
      if (!manualStep(direction)) return false;
      lastWalkFrame = performance.now() + HOLD_DELAY;
    }
    heldMoves.set(source, direction);
    updateHeldButtons();
    requestRender();
    return true;
  }

  function releaseHeldMove(source) {
    if (!heldMoves.delete(source)) return;
    updateHeldButtons();
    requestRender();
  }

  const onMoveClick = (event) => {
    const button = event.target.closest("[data-walk-move]");
    if (button && event.detail === 0) manualStep(button.dataset.walkMove);
  };
  const onMovePress = (event) => {
    const button = event.target.closest("[data-walk-move]");
    if (event.button !== 0 || !button) return;
    if (startHeldMove(event.pointerId, button.dataset.walkMove)) button.setPointerCapture?.(event.pointerId);
  };
  const onMoveRelease = (event) => releaseHeldMove(event.pointerId);
  controls.addEventListener("click", onMoveClick, inputOptions);
  controls.addEventListener("pointerdown", onMovePress, inputOptions);
  controls.addEventListener("pointerup", onMoveRelease, inputOptions);
  controls.addEventListener("pointercancel", onMoveRelease, inputOptions);
  controls.addEventListener("lostpointercapture", onMoveRelease, inputOptions);
  controls.addEventListener("contextmenu", (event) => {
    if (event.target.closest("[data-walk-move]")) event.preventDefault();
  }, inputOptions);

  let drag = null;
  let suppressLabelClick = false;
  const dragThreshold = 6;

  function picoPartAt(ray) {
    let selected = null;
    let closest = 1;
    const offset = new Vector3();
    for (const [name, part] of picoParts) {
      offset.subVectors(part.center, camera.position);
      const depth = offset.dot(ray);
      if (depth <= 0) continue;
      const miss = (offset.lengthSq() - depth * depth) / (part.radius * part.radius);
      if (miss < closest) {
        closest = miss;
        selected = name;
      }
    }
    return selected;
  }

  function targetAt(clientX, clientY) {
    const screen = instruments.get(currentStation);
    if (currentStation === "aries" && !aries) return null;
    if (!sceneRoot || (currentStation && currentStation !== "pico" && currentStation !== "aries" && !screen) || (targetPose && !targetPose.floor) || contextLost) return null;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height || clientX < rect.left || clientX > rect.right || clientY < rect.top || clientY > rect.bottom) return null;
    const point = new Vector3(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      1 - ((clientY - rect.top) / rect.height) * 2,
      0.5,
    ).unproject(camera);
    const ray = point.sub(camera.position).normalize();
    if (currentStation === "aries" && aries) {
      if (aries.ball.visible && rayHitsSphere(camera.position, ray, aries.ball.getWorldPosition(new Vector3()), 0.18)) return { ariesFeed: true };
      if (aries.movingBall.visible && rayHitsSphere(camera.position, ray, aries.movingBall.getWorldPosition(new Vector3()), 0.2)) return { ariesFeed: true };
      const intake = aries.early.visible ? aries.pivots.slice(0, 2) : aries.pivots.slice(2);
      if (intake.some(pivot => rayHitsSphere(camera.position, ray, pivot.getWorldPosition(new Vector3()), 0.48))) return { ariesFeed: true };
      return null;
    }
    if (screen?.mesh.visible) {
      const normal = new Vector3(0, 0, 1).applyQuaternion(screen.mesh.quaternion);
      const denominator = ray.dot(normal);
      if (denominator < -0.0001) {
        const depth = new Vector3().subVectors(screen.mesh.position, camera.position).dot(normal) / denominator;
        const hit = camera.position.clone().addScaledVector(ray, depth);
        screen.mesh.updateMatrixWorld();
        screen.mesh.worldToLocal(hit);
        if (depth > 0 && Math.abs(hit.x) <= screen.width / 2 && Math.abs(hit.y) <= screen.height / 2) {
          if (currentStation === "pico") return { picoControl: "display" };
          const action = currentStation === "trailhead"
            ? pickTrailheadScreen(hit.x / screen.width + 0.5, 0.5 - hit.y / screen.height)
            : "advance";
          if (action !== null) return { instrument: currentStation, action };
        }
      }
      if (currentStation !== "pico") return null;
    }
    if (currentStation === "pico") {
      const part = picoPartAt(ray);
      return part === "switch" && picoLever ? { picoControl: "switch" } : part ? { part } : null;
    }
    const equipment = pickEquipment(camera.position.toArray(), ray.toArray());
    if (equipment) return { equipment };
    if (ray.y >= -0.0001) return null;
    const depth = (FLOOR_HEIGHT - camera.position.y) / ray.y;
    const x = camera.position.x + ray.x * depth;
    const z = camera.position.z + ray.z * depth;
    if (x < WALK_BOUNDS.minX || x > WALK_BOUNDS.maxX || z < WALK_BOUNDS.minZ || z > WALK_BOUNDS.maxZ) return null;
    return { floor: { x, z } };
  }
  function rayHitsSphere(origin, direction, center, radius) {
    const ox = center.x - origin.x, oy = center.y - origin.y, oz = center.z - origin.z;
    const along = ox * direction.x + oy * direction.y + oz * direction.z;
    if (along < 0) return false;
    return ox * ox + oy * oy + oz * oz - along * along <= radius * radius;
  }
  function setHover(id) {
    if ((host.dataset.walkHover || null) === id) return;
    if (id) host.dataset.walkHover = id;
    else delete host.dataset.walkHover;
    for (const anchor of anchorNodes) {
      anchor.toggleAttribute("data-room-pointed", Boolean(id && anchor.dataset.roomOpen === id));
    }
    exhibitLight.intensity = 0;
    const station = id && sceneRoot?.getObjectByName("Station_" + id);
    const approach = id && sceneRoot?.getObjectByName("Approach_" + id);
    if (station && approach) {
      approach.getWorldPosition(exhibitLight.position);
      exhibitLight.position.lerp(station.getWorldPosition(new Vector3()), 0.69);
      exhibitLight.position.y = Math.max(exhibitLight.position.y, EQUIPMENT_BOUNDS[id][1][1] + 0.22);
      exhibitLight.intensity = 1.65;
    }
    requestRender();
  }
  for (const anchor of anchorNodes) {
    anchor.addEventListener("pointerenter", (event) => {
      if (event.pointerType !== "touch") setHover(anchor.dataset.roomOpen);
    }, inputOptions);
    anchor.addEventListener("pointerleave", () => {
      if (document.activeElement !== anchor) setHover(null);
    }, inputOptions);
    anchor.addEventListener("focus", () => setHover(anchor.dataset.roomOpen), inputOptions);
    anchor.addEventListener("blur", () => setHover(null), inputOptions);
  }
  function setAriesHover(active) {
    if (active) host.dataset.walkAriesFeed = "true";
    else delete host.dataset.walkAriesFeed;
  }
  const onPointerDown = (event) => {
    const pin = event.target.closest?.(".room-walk-pin");
    if ((event.target !== canvas && !pin) || event.button !== 0 || event.isPrimary === false || drag) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

    if (event.pointerType !== "touch") {
      event.preventDefault();
      if (!pin) stage.focus({ preventScroll: true });
    }

    stopArrival();
    const hit = pin ? null : targetAt(event.clientX, event.clientY);
    if (currentStation && !hit?.part && !hit?.instrument && !hit?.picoControl && !hit?.ariesFeed) return;
    pointerTarget.copy(pointerOffset);
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, yaw, pitch, hit, pin, moved: false };
  };
  const onPointerMove = (event) => {
    if (!drag) {
      if (event.target !== canvas) {
        previewFloor(null);
        return;
      }
      if (event.pointerType !== "touch" && !heldMoves.size && !targetPose) {
        if (!currentStation && !motionOff && finePointer.matches && event.pointerType === "mouse") {
          const bounds = canvas.getBoundingClientRect();
          pointerTarget.set(
            clamp((event.clientX - bounds.left) / bounds.width * 2 - 1, -1, 1),
            clamp((event.clientY - bounds.top) / bounds.height * 2 - 1, -1, 1),
            0,
          );
          requestRender();
        }
        const target = targetAt(event.clientX, event.clientY);
        setAriesHover(Boolean(target?.ariesFeed));
        setHover(target?.equipment || target?.instrument || null);
        setPartHover(target?.part || target?.picoControl || null);
        previewFloor(target?.floor || null);
      }
      return;
    }
    if (drag.id !== event.pointerId) return;
    const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
    if (!drag.moved) {
      const intent = workshopDragIntent(dx, dy, event.pointerType, dragThreshold);
      if (!intent) return;
      if (intent === "scroll") {
        cancelDrag(event);
        return;
      }
      drag.moved = true;
      if (event.pointerType !== "touch" && !currentStation) {
        try { canvas.setPointerCapture(event.pointerId); } catch { /* The pointer may have ended. */ }
      }
    }
    if (currentStation) return;
    centerPointerLook(true);
    stopFloorTravel();
    setHover(null);
    const rect = canvas.getBoundingClientRect();
    setPose(position, drag.yaw - (dx / Math.max(1, rect.width)) * 2.4,
      clamp(drag.pitch + (dy / Math.max(1, rect.height)) * 1.2, -0.62, 0.58));
  };
  const onPointerUp = (event) => {
    if (!drag || drag.id !== event.pointerId) return;
    const active = drag;
    drag = null;
    const moved = active.moved || Math.hypot(event.clientX - active.x, event.clientY - active.y) >= dragThreshold;
    if (moved) {
      if (active.pin) {
        suppressLabelClick = true;
        setTimeout(() => { suppressLabelClick = false; }, 0);
      }
      requestRender();
      return;
    }
    if (!active.hit) {
      centerPointerLook();
      return;
    }
    const hit = targetAt(event.clientX, event.clientY);
    if (hit?.equipment && hit.equipment === active.hit.equipment) onPick(hit.equipment);
    else if (hit?.picoControl && hit.picoControl === active.hit.picoControl) onPicoControl(hit.picoControl);
    else if (hit?.part && hit.part === active.hit.part) onInspect(hit.part);
    else if (hit?.instrument && hit.instrument === active.hit.instrument && hit.action === active.hit.action) {
      onInstrument(hit.instrument, hit.action);
    }
    else if (hit?.ariesFeed && active.hit.ariesFeed) onAriesFeed();
    else if (hit?.floor && active.hit.floor) walkTo(hit.floor);
  };
  const cancelDrag = (event) => {
    if (drag?.id !== event.pointerId) return;
    drag = null;
    setAriesHover(false);
    setHover(null);
    setPartHover(null);
    previewFloor(null);
    requestRender();
  };
  const onPointerLeave = (event) => {
    if (drag?.id === event.pointerId && !drag.moved) cancelDrag(event);
    if (!drag) {
      centerPointerLook();
      setAriesHover(false);
      setHover(null);
      setPartHover(null);
      previewFloor(null);
    }
  };
  host.addEventListener("pointerdown", onPointerDown, inputOptions);
  host.addEventListener("pointermove", onPointerMove, inputOptions);
  host.addEventListener("pointerup", onPointerUp, inputOptions);
  host.addEventListener("pointercancel", cancelDrag, inputOptions);
  host.addEventListener("lostpointercapture", cancelDrag, inputOptions);
  host.addEventListener("pointerleave", onPointerLeave, inputOptions);
  host.addEventListener("click", event => {
    if (!suppressLabelClick || !event.detail || !event.target.closest?.(".room-walk-pin")) return;
    event.preventDefault();
    event.stopPropagation();
  }, { ...inputOptions, capture: true });

  const onKeyDown = (event) => {
    const key = event.key.toLowerCase();
    if (key === "escape" && (targetPose?.floor || targetPose?.arrival)) {
      event.preventDefault();
      stopFloorTravel();
      stopArrival();
      return;
    }
    const direction = WALK_KEYS.get(key);
    if (currentStation || !direction) return;
    const focus = document.activeElement;
    const steering = focus === canvas || controls.contains(focus) || (focus === stage && key.length === 1);
    if (!steering || event.altKey || event.ctrlKey || event.metaKey || event.target.closest?.("input,textarea,select,[contenteditable='true']")) return;
    event.preventDefault();
    const source = event.code || key;
    if (!event.repeat) startHeldMove(source, direction);
    else if (motionOff && heldMoves.has(source)) move(...WALK_AXES[direction], 0.42);
  };
  stage.addEventListener("keydown", onKeyDown, inputOptions);
  stage.addEventListener("focusout", (event) => {
    if (event.relatedTarget !== canvas && event.relatedTarget !== stage && !controls.contains(event.relatedTarget)) clearHeldMoves();
  }, inputOptions);
  window.addEventListener("keyup", (event) => releaseHeldMove(event.code || event.key.toLowerCase()), inputOptions);
  window.addEventListener("blur", stopInput, inputOptions);

  const onAbort = () => dispose();
  signal?.addEventListener("abort", onAbort, { once: true });
  try {
    const url = new URL("../models/workshop.glb", import.meta.url);
    url.search = new URL(import.meta.url).search;
    const response = await fetch(url, { signal });
    if (!response.ok) throw new Error("The workshop model could not be downloaded.");
    const buffer = await response.arrayBuffer();
    const gltf = await loader.parseAsync(buffer, new URL("./", url).href);
    if (disposed) {
      disposeTree(gltf.scene);
      throw signal?.reason ?? new Error("Walkthrough was disposed before its model finished loading.");
    }
    sceneRoot = gltf.scene;
    scene.add(sceneRoot);
    sceneRoot.traverse((object) => {
      if (object.isMesh) {
        const exterior = object.name === "Geometry_sky" || object.name.startsWith("Geometry_city_");
        object.castShadow = !exterior && !object.name.startsWith("Geometry_ceiling");
        object.receiveShadow = !exterior;
        for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
          if (material?.map) material.map.anisotropy = textureAnisotropy;
        }
      }
    });
    renderer.shadowMap.needsUpdate = true;
    sceneRoot.updateMatrixWorld(true);
    picoLever = sceneRoot.getObjectByName("PicoSwitchLever");
    picoLeverBase = picoLever?.position.clone() || null;
    mountInstrumentScreens();
    mountAries();
    for (const [name, config] of Object.entries(PICO_PARTS)) {
      const marker = sceneRoot.getObjectByName(`PicoPart_${name}`);
      if (marker) picoParts.set(name, { ...config, center: marker.getWorldPosition(new Vector3()) });
    }
    for (const entry of savedAnchorAttrs) {
      const id = entry.node.dataset.roomOpen;
      entry.marker = sceneRoot.getObjectByName(`Station_${id}`) || sceneRoot.getObjectByName(`Approach_${id}`);
    }
    resize();
    const pose = workshopOverview(viewportWidth || window.innerWidth);
    setPose(pose, pose.yaw, pose.pitch);
    host.dataset.walkReady = "true";
  } catch (error) {
    dispose();
    if (!signal?.aborted) fail(error);
    throw error;
  }

  function dispose() {
    if (disposed) return;
    applyAriesFinal();
    disposed = true;
    signal?.removeEventListener("abort", onAbort);
    if (raf) cancelAnimationFrame(raf);
    inputEvents.abort();
    stopInput();
    resizeObserver?.disconnect();
    for (const { node, hidden, inert, ariaHidden, tabIndex } of savedAnchorAttrs) {
      node.hidden = hidden;
      node.inert = inert;
      if (ariaHidden === null) node.removeAttribute("aria-hidden"); else node.setAttribute("aria-hidden", ariaHidden);
      if (tabIndex === null) node.removeAttribute("tabindex"); else node.setAttribute("tabindex", tabIndex);
      node.style.removeProperty("left");
      node.style.removeProperty("top");
    }
    disposeTree(sceneRoot);
    picoLever = null;
    picoLeverBase = null;
    for (const { mesh } of instruments.values()) disposeTree(mesh);
    disposeTree(floorMarker);
    disposeTree(partMarker);
    key.shadow.dispose();
    renderer.dispose();
    delete host.dataset.walkReady;
    delete host.dataset.walkPosition;
    delete host.dataset.walkStation;
    delete host.dataset.walkPart;
    delete host.dataset.walkAriesFeed;
    delete host.dataset.walkAriesOutcome;
    delete host.dataset.walkAriesCarrier;
  }

  host.dataset.walkMotionOff = String(motionOff);
  resize();
  const canInspectPico = picoParts.size === Object.keys(PICO_PARTS).length;
  return {
    setStation, setMotionOff, playArrival, canInspectPico, inspectPicoPart, reset, dispose,
    instrumentNames: [...instruments.keys()], renderInstrument, renderAriesIntake,
  };
}

function disposeTree(root) {
  const resources = new Set();
  root?.traverse?.((object) => {
    if (object.geometry) resources.add(object.geometry);
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of materials) {
      if (!material) continue;
      for (const value of Object.values(material)) if (value?.isTexture) resources.add(value);
      resources.add(material);
    }
  });
  for (const resource of resources) resource.dispose?.();
}
