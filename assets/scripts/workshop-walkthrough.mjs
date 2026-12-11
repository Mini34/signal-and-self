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
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const reducedMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

/** Attach the optional first-person room runtime to the host prepared by the room controller. */
export async function createWalkthrough(host, { onError = () => {} } = {}) {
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

  // Gentle fallback lighting; existing room lights retain their contribution.
  scene.add(new HemisphereLight(0xdce9df, 0x26332d, 0.92));
  scene.add(new AmbientLight(0xffffff, 0.24));
  const key = new DirectionalLight(0xffedcf, 1.55);
  key.position.set(-4, 8, 5);
  scene.add(key);
  for (const [x, z] of [[-3.7, -1.8], [3.7, 1.1]]) {
    const pendant = new PointLight(0xffbd72, 6.2, 13, 2);
    pendant.position.set(x, 3.55, z);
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
      const point = labelMarker.getWorldPosition(new Vector3()).project(camera);
      const targetX = (point.x * 0.5 + 0.5) * rect.width;
      const targetY = (-point.y * 0.5 + 0.5) * rect.height;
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
  const onPointerDown = (event) => {
    if (event.button !== 0 || currentStation) return;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, yaw, pitch };
    canvas.setPointerCapture?.(event.pointerId);
    canvas.focus({ preventScroll: true });
  };
  const onPointerMove = (event) => {
    if (!drag || drag.id !== event.pointerId) return;
    const rect = canvas.getBoundingClientRect();
    setPose(position, drag.yaw - ((event.clientX - drag.x) / Math.max(1, rect.width)) * 2.4,
      drag.pitch + ((event.clientY - drag.y) / Math.max(1, rect.height)) * 1.2);
  };
  const endDrag = () => { drag = null; };
  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerup", endDrag);
  canvas.addEventListener("pointercancel", endDrag);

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
        object.frustumCulled = true;
        if (object.material) object.material.needsUpdate = true;
      }
    });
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
    canvas.removeEventListener("pointerup", endDrag);
    canvas.removeEventListener("pointercancel", endDrag);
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
    renderer.dispose();
    delete host.dataset.walkReady;
    delete host.dataset.walkPosition;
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
