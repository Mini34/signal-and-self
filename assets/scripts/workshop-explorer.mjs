import { workshopDragIntent } from "./workshop-pointer.mjs";
import { initializeReplayControls } from "./workshop-replay-controls.mjs";
import { initializeAriesControls } from "./workshop-aries-controls.mjs";
import { initializePicoControls } from "./workshop-pico-controls.mjs?v=20261211-replays";

const PROJECTS = ["pico", "microgrid", "quality", "can", "aries", "trailhead"];
const PROJECT_SET = new Set(PROJECTS);
const ASPECT = 16 / 9;
const MIN_SCALE = 1;
const MAX_SCALE = 2.2;
const DETAIL_SCALE = 1.55;
const DRAG_THRESHOLD = 5;
// Pixel coordinates in the uncropped 1536 × 864 workshop illustration.
const ART_WIDTH = 1536;
const ART_HEIGHT = 864;
const ILLUSTRATED_EQUIPMENT = {
  pico: [
    [237, 461], [279, 453], [297, 433], [319, 417], [350, 408], [380, 424],
    [393, 448], [429, 459], [434, 482], [267, 491], [247, 483],
  ],
  microgrid: [
    [454, 197], [747, 217], [747, 417], [620, 424],
    [653, 439], [550, 444], [566, 425], [458, 419],
  ],
  quality: [
    [765, 318], [801, 305], [1007, 310], [1012, 422], [981, 434], [776, 431], [762, 414],
  ],
  can: [
    [1053, 347], [1073, 335], [1256, 336], [1275, 351],
    [1270, 412], [1252, 422], [1065, 424], [1048, 404],
  ],
  aries: [
    [103, 663], [153, 657], [147, 603], [177, 593], [275, 585], [334, 596],
    [351, 613], [371, 651], [415, 649], [439, 676], [446, 731], [407, 759],
    [370, 757], [305, 774], [199, 792], [162, 763], [103, 751], [94, 710],
  ],
  trailhead: [
    [1317, 397], [1465, 405], [1483, 420], [1442, 568], [1418, 581],
    [1328, 596], [1206, 580], [1194, 557], [1243, 541], [1290, 541],
  ],
};
const HREF_TO_PROJECT = new Map([
  ["project-pico-2w-ee-lab-tool.html", "pico"],
  ["project-microgrid-controller-sim.html", "microgrid"],
  ["project-power-quality-lab.html", "quality"],
  ["project-can-bus-anomaly-lab.html", "can"],
  ["project-spartan-apex-aries.html", "aries"],
  ["project-trailhead-support-api.html", "trailhead"],
]);

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

/** Calculate a 16:9 world large enough to cover its viewport without empty edges. */
export function coverDimensions(viewWidth, viewHeight) {
  const width = Math.max(1, viewWidth, viewHeight * ASPECT);
  return { width, height: width / ASPECT };
}

/** Keep a translated and zoomed 16:9 world covering the visible room. */
export function clampRoomCamera(camera, viewport, world, minScale = MIN_SCALE, maxScale = MAX_SCALE) {
  const scale = clamp(Number(camera.scale) || minScale, minScale, maxScale);
  const minX = viewport.width - world.width * scale;
  const minY = viewport.height - world.height * scale;
  return {
    x: clamp(Number(camera.x) || 0, Math.min(minX, 0), 0),
    y: clamp(Number(camera.y) || 0, Math.min(minY, 0), 0),
    scale,
  };
}

export function centerRoomCamera(viewport, world, scale = 1.1) {
  const zoom = clamp(scale, MIN_SCALE, MAX_SCALE);
  return clampRoomCamera({ x: (viewport.width - world.width * zoom) / 2, y: (viewport.height - world.height * zoom) / 2, scale: zoom }, viewport, world);
}

/** Convert top-left camera bounds to offsets for a centered transform origin. */
export function centeredTransformPan(camera, viewport, world) {
  return {
    x: camera.x + (world.width * camera.scale - viewport.width) / 2,
    y: camera.y + (world.height * camera.scale - viewport.height) / 2,
  };
}

/** Parse CSS-like percentages or 0..100 coordinate numbers into a normalized ratio. */
export function parseRoomPercent(value, fallback = 0.5) {
  if (typeof value === "number" && Number.isFinite(value)) return clamp(value / 100, 0, 1);
  if (typeof value !== "string") return fallback;
  const match = value.trim().match(/^(-?\d+(?:\.\d+)?)\s*%?$/);
  if (!match) return fallback;
  return clamp(Number(match[1]) / 100, 0, 1);
}

/** Reframe an anchored room object near the open side pane, within usable bounds. */
export function focusRoomCamera(point, viewport, world, scale = DETAIL_SCALE) {
  const zoom = clamp(scale, MIN_SCALE, MAX_SCALE);
  return clampRoomCamera({
    x: viewport.width * 0.5 - clamp(point.x, 0, 1) * world.width * zoom,
    y: viewport.height * 0.5 - clamp(point.y, 0, 1) * world.height * zoom,
    scale: zoom,
  }, viewport, world);
}

/** Translate the room by a pointer or keyboard delta. */
export function moveRoomCamera(camera, dx, dy, viewport, world) {
  return clampRoomCamera({ ...camera, x: camera.x + dx, y: camera.y + dy }, viewport, world);
}

/** Resolve a point in the rendered illustration, independent of camera scale and pan. */
export function illustratedEquipmentAt(xRatio, yRatio) {
  const x = xRatio * ART_WIDTH;
  const y = yRatio * ART_HEIGHT;
  if (!(x >= 0 && x <= ART_WIDTH && y >= 0 && y <= ART_HEIGHT)) return null;

  for (const [id, outline] of Object.entries(ILLUSTRATED_EQUIPMENT)) {
    let inside = false;
    for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
      const [startX, startY] = outline[j];
      const [endX, endY] = outline[i];
      if ((startY > y) === (endY > y)) continue;
      const intersectionX = startX + (endX - startX) * (y - startY) / (endY - startY);
      if (intersectionX > x) inside = !inside;
    }
    if (inside) return id;
  }
  return null;
}

export function stationFromHash(hash) {
  const match = /^#station-([a-z0-9-]+)$/.exec(hash || "");
  return match && PROJECT_SET.has(match[1]) ? match[1] : null;
}

export function stationFromHref(href, base = "https://portfolio.invalid/") {
  if (!href) return null;
  try {
    const path = new URL(href, base).pathname.toLowerCase();
    return HREF_TO_PROJECT.get(path.slice(path.lastIndexOf("/") + 1)) ?? null;
  } catch { return null; }
}

function stationHash(id) { return `#station-${id}`; }
function focusWithoutScroll(node) {
  if (!node?.focus) return;
  try { node.focus({ preventScroll: true }); } catch { node.focus(); }
}
function isInteractiveTarget(target) {
  return target instanceof Element && Boolean(target.closest("a, button, input, select, textarea, summary, [contenteditable='true']"));
}
function eventId(element) {
  const id = element?.getAttribute("data-room-open") || element?.getAttribute("data-room-index");
  if (PROJECT_SET.has(id)) return id;
  return element?.tagName === "A" ? stationFromHref(element.getAttribute("href")) : null;
}

export function initializeWorkshopExplorer(root = document.querySelector("[data-workshop]")) {
  if (!root || root.dataset.roomReady === "true") return () => {};
  const stage = root.querySelector("#workbench") ?? root;
  const viewportNode = root.querySelector("[data-room-window]");
  const worldNode = viewportNode?.querySelector(":scope > [data-room-world]");
  const equipmentHighlight = worldNode?.querySelector("[data-room-equipment-highlight]");
  const panel = root.querySelector("[data-room-panel]");
  const indexToggles = [...document.querySelectorAll("[data-room-index-toggle]")];
  const indexNodes = [...root.querySelectorAll("[data-room-index]")];
  const indexClose = root.querySelector("[data-room-index-close]");
  const indexSurfaceCandidate = indexNodes.find(node => !node.matches("a,button") && node.children.length)
    ?? indexClose?.closest("[data-room-index],nav,aside")
    ?? indexClose?.parentElement
    ?? null;
  const indexSurface = indexSurfaceCandidate && indexSurfaceCandidate !== root && !indexSurfaceCandidate.contains(viewportNode)
    ? indexSurfaceCandidate : null;
  const mapPins = [...(indexSurface?.querySelectorAll("[data-room-map-pin]") ?? [])];
  const indexViewButtons = [...(indexSurface?.querySelectorAll("[data-room-index-view]") ?? [])];
  const indexViewPanels = [...(indexSurface?.querySelectorAll("[data-room-index-panel]") ?? [])];
  const roomObjects = [...(worldNode?.querySelectorAll("[data-room-open]") ?? [])];
  const briefs = new Map([...root.querySelectorAll("[data-room-brief]")]
    .map(node => [node.getAttribute("data-room-brief"), node]));
  const tourSteps = [...root.querySelectorAll("[data-room-tour-step]")].map(node => ({
    node,
    tour: node.dataset.roomTourStep,
    station: node.closest("[data-room-brief]").dataset.roomBrief,
    order: Number(node.dataset.roomTourOrder),
  })).sort((left, right) => left.order - right.order);
  const tourCards = [...root.querySelectorAll("[data-room-tour-card-progress]")];
  const back = root.querySelector("[data-room-back]");
  const previous = root.querySelector("[data-room-prev]");
  const next = root.querySelector("[data-room-next]");
  const reset = root.querySelector("[data-room-reset]");
  const labels = root.querySelector("[data-room-labels]");
  const motion = root.querySelector("[data-room-motion]");
  const walkToggle = root.querySelector("[data-walk-toggle]");
  const detailWalkToggle = root.querySelector("[data-walk-toggle-detail]");
  const walkToggles = [...root.querySelectorAll("[data-walk-toggle], [data-walk-toggle-detail]")];
  const walkHost = viewportNode?.querySelector("[data-walk-host]");
  const walkCanvas = walkHost?.querySelector("[data-walk-canvas]");
  const walkStatus = root.querySelector("[data-walk-status]");
  const picoInspector = root.querySelector("[data-pico-inspector]");
  const picoButtons = [...(picoInspector?.querySelectorAll("[data-pico-part]") ?? [])];
  const picoNotes = [...(picoInspector?.querySelectorAll("[data-pico-part-note]") ?? [])];
  if (!viewportNode || !worldNode || !panel || briefs.size === 0) return () => {};
  const picoControls = initializePicoControls(root);
  const ariesControls = initializeAriesControls(root);
  const replayControls = initializeReplayControls(root);

  for (const id of PROJECTS) {
    const brief = briefs.get(id);
    if (brief) {
      brief.hidden = true;
      const heading = brief.querySelector("h2");
      if (heading && !heading.hasAttribute("tabindex")) heading.tabIndex = -1;
    }
  }
  panel.hidden = true;
  if (indexSurface) indexSurface.hidden = true;
  for (const control of [back, previous, next]) if (control) control.hidden = true;
  for (const control of [reset, labels, motion]) if (control) control.hidden = false;

  viewportNode.tabIndex = 0;
  if (!viewportNode.hasAttribute("role")) viewportNode.setAttribute("role", "region");
  if (!viewportNode.hasAttribute("aria-label")) viewportNode.setAttribute("aria-label", "Interactive project room. Use arrow keys to pan; plus and minus to zoom, or choose a project object.");
  viewportNode.style.touchAction = "pan-y";

  let viewport = { width: 1, height: 1 };
  let world = { width: 1, height: 1 };
  let camera = { x: 0, y: 0, scale: 1.1 };
  let hasDimensions = false;
  let activeId = null;
  let activeTour = null;
  let indexView = "projects";
  let opener = null;
  let preDetailCamera = null;
  let originHash = "";
  let indexReturnFocus = null;
  let dragging = null;
  let suppressClick = false;
  let resizeObserver = null;
  let resizeHandler = null;
  let walkRuntime = null;
  let walkAbortController = null;
  let walkLoadToken = 0;
  let walkIsUrlRequested = false;
  let benchControls = null;

  const canWalk = walkToggle && walkHost && walkCanvas && walkStatus;

  function requestedWalkthroughUrl(url = new URL(window.location.href)) {
    const station = stationFromHash(url.hash);
    return url.searchParams.get("workshop") === "3d"
      && (url.hash === "#workbench" || Boolean(station && briefs.has(station)));
  }

  function updateWalkToggleLabels() {
    const loading = root.dataset.roomWalkLoading === "true";
    const label = loading ? "Cancel loading" : walkRuntime ? "Return to illustrated view" : "Walk in 3D";
    for (const toggle of walkToggles) {
      toggle.textContent = walkRuntime && !loading ? "Illustrated view" : label;
      toggle.setAttribute("aria-label", label);
    }
    for (const link of root.querySelectorAll("a[data-room-tour][href]")) {
      const url = new URL(link.href);
      if (walkRuntime) url.searchParams.set("workshop", "3d");
      else url.searchParams.delete("workshop");
      link.setAttribute("href", url.search + url.hash);
    }
  }

  function clearRequestedWalkthroughParam() {
    const url = new URL(window.location.href);
    if (url.searchParams.get("workshop") !== "3d") return;
    url.searchParams.delete("workshop");
    window.history.replaceState(window.history.state, "", url);
  }

  function showPicoPart(part) {
    for (const button of picoButtons) button.setAttribute("aria-pressed", String(button.dataset.picoPart === part));
    for (const note of picoNotes) note.hidden = note.dataset.picoPartNote !== part;
  }

  function syncPicoInspector() {
    if (!picoInspector) return;
    picoInspector.hidden = activeId !== "pico" || !walkRuntime?.canInspectPico;
    if (picoInspector.hidden) showPicoPart("overview");
  }

  function choosePicoPart(part) {
    if (picoInspector?.hidden !== false || !walkRuntime?.inspectPicoPart(part)) return;
    showPicoPart(part);
  }

  function exitWalkthrough(message = "", restoreFocus = true) {
    walkLoadToken += 1;
    walkAbortController?.abort();
    walkAbortController = null;
    walkIsUrlRequested = false;
    const runtime = walkRuntime;
    walkRuntime = null;
    picoControls?.setPainter(null);
    ariesControls?.setPainter(null);
    replayControls?.setPainter(null);
    delete root.dataset.roomWalk;
    walkHost.hidden = true;
    runtime?.dispose();
    benchControls?.dispose();
    benchControls = null;
    syncPicoInspector();
    viewportNode.tabIndex = 0;
    walkStatus.textContent = message;
    delete root.dataset.roomWalkLoading;
    updateWalkToggleLabels();
    if (restoreFocus) focusWithoutScroll(activeId ? detailWalkToggle ?? walkToggle : walkToggle);
  }

  async function switchWalkthrough({ requested = false, align = false } = {}) {
    if (root.dataset.roomWalkLoading === "true") {
      if (requested) clearRequestedWalkthroughParam();
      exitWalkthrough("3D workshop loading canceled.");
      return;
    }
    if (walkRuntime) {
      if (requested) clearRequestedWalkthroughParam();
      exitWalkthrough();
      return;
    }
    const token = ++walkLoadToken;
    walkIsUrlRequested = requested;
    const controller = new AbortController();
    walkAbortController = controller;
    root.dataset.roomWalkLoading = "true";
    updateWalkToggleLabels();
    walkStatus.textContent = "Loading the 3D workshop…";
    walkHost.hidden = false;
    const fallback = "The 3D workshop couldn’t open. Choose a project in the illustrated room.";
    if (align) root.scrollIntoView({ block: "start", behavior: "instant" });
    const startedPath = window.location.pathname;
    const startedHash = window.location.hash;
    const startedScrollY = window.scrollY;
    const stillAtWorkshop = () => window.location.pathname === startedPath
      && window.location.hash === startedHash && Math.abs(window.scrollY - startedScrollY) < 48;
    const showFallback = () => {
      if (requestedWalkthroughUrl()) clearRequestedWalkthroughParam();
      exitWalkthrough(fallback, stillAtWorkshop());
    };
    try {
      const moduleVersion = new URL(import.meta.url).search;
      const walkthroughModule = new URL("./workshop-walkthrough.mjs", import.meta.url);
      walkthroughModule.search = moduleVersion;
      const benchModule = new URL("./workshop-bench-controls.mjs", import.meta.url);
      benchModule.search = moduleVersion;
      const [{ createWalkthrough }, { initializeBenchControls }] = await Promise.all([
        import(walkthroughModule.href), import(benchModule.href),
      ]);
      if (token !== walkLoadToken || controller.signal.aborted) return;
      const runtime = await createWalkthrough(walkHost, {
        signal: controller.signal,
        onError: () => { if (token === walkLoadToken && walkRuntime) showFallback(); },
        onPick: id => {
          if (token === walkLoadToken && walkRuntime && !activeId) beginDetail(id, walkCanvas);
        },
        onInspect: choosePicoPart,
        onInstrument: (id, action) => {
          if (id === "can" || id === "trailhead") replayControls?.activate(id, action);
          else benchControls?.advance(id);
        },
        onPicoControl: part => {
          if (activeId !== "pico") return;
          choosePicoPart(part);
          if (part === "display") picoControls?.advance();
          if (part === "switch") picoControls?.togglePower();
        },
        onAriesFeed: () => {
          if (activeId === "aries") ariesControls?.feed();
        },
      });
      if (token !== walkLoadToken || controller.signal.aborted) { runtime?.dispose?.(); return; }
      walkRuntime = runtime;
      picoControls?.setPainter(state => runtime.renderInstrument("pico", state));
      ariesControls?.setPainter(runtime.renderAriesIntake);
      replayControls?.setPainter(runtime.renderInstrument);
      benchControls = initializeBenchControls(root, walkRuntime.instrumentNames, walkRuntime.renderInstrument);
      highlightEquipment(null);
      root.dataset.roomWalk = "true";
      viewportNode.tabIndex = -1;
      walkRuntime.setMotionOff(root.dataset.roomMotionOff === "true");
      walkRuntime.setStation(activeId, { animate: false });
      benchControls.show(activeId);
      syncPicoInspector();
      walkStatus.textContent = "";
      delete root.dataset.roomWalkLoading;
      walkAbortController = null;
      updateWalkToggleLabels();
      if (stillAtWorkshop()) {
        root.scrollIntoView({ block: "start", behavior: "instant" });
        if (!activeId && root.dataset.roomIndexOpen !== "true") {
          if (requested) walkRuntime.playArrival();
          focusWithoutScroll(stage);
        }
      }
    } catch {
      if (token === walkLoadToken && !controller.signal.aborted) showFallback();
    }
  }

  function readDimensions() {
    const rect = viewportNode.getBoundingClientRect();
    viewport = { width: Math.max(1, rect.width || window.innerWidth), height: Math.max(1, rect.height || (rect.width || window.innerWidth) / ASPECT) };
    world = coverDimensions(viewport.width, viewport.height);
    worldNode.style.width = `${world.width}px`;
    worldNode.style.height = `${world.height}px`;
    worldNode.style.setProperty("--room-width", `${world.width}px`);
    worldNode.style.setProperty("--room-height", `${world.height}px`);
    applyCamera(hasDimensions ? clampRoomCamera(camera, viewport, world) : centerRoomCamera(viewport, world, 1.1));
    hasDimensions = true;
  }

  function applyCamera(nextCamera) {
    camera = clampRoomCamera(nextCamera, viewport, world);
    const pan = centeredTransformPan(camera, viewport, world);
    worldNode.style.setProperty("--room-pan-x", `${pan.x}px`);
    worldNode.style.setProperty("--room-pan-y", `${pan.y}px`);
    worldNode.style.setProperty("--room-scale", String(camera.scale));
  }

  function targetPoint(id) {
    const target = roomObjects.find(node => node.getAttribute("data-room-open") === id && node.hasAttribute("data-room-x") && node.hasAttribute("data-room-y"));
    return target ? {
      x: parseRoomPercent(target.getAttribute("data-room-x")),
      y: parseRoomPercent(target.getAttribute("data-room-y")),
    } : { x: 0.5, y: 0.5 };
  }

  function reframe(id) {
    applyCamera(focusRoomCamera(targetPoint(id), viewport, world, DETAIL_SCALE));
  }

  function tourForStation(id, tour) {
    return tourSteps.some(step => step.tour === tour && step.station === id) ? tour : null;
  }

  function routeAtLocation(id) {
    return tourForStation(id, new URL(window.location.href).searchParams.get("tour"));
  }

  function writeHash(id, push = true, tour = null) {
    const url = new URL(window.location.href);
    url.hash = id ? stationHash(id) : (originHash || "#workbench");
    if (tour) url.searchParams.set("tour", tour);
    else url.searchParams.delete("tour");
    const currentState = window.history.state && typeof window.history.state === "object" ? window.history.state : {};
    window.history[push ? "pushState" : "replaceState"]({ ...currentState, workshopStation: id || null }, "", url);
  }

  function syncIndexToggles(open) {
    for (const toggle of indexToggles) {
      const view = toggle.hasAttribute("data-room-tour-picker-toggle") ? "tours" : "projects";
      toggle.setAttribute("aria-expanded", String(open && indexView === view));
    }
  }

  function selectIndexView(view) {
    indexView = view;
    for (const button of indexViewButtons) button.setAttribute("aria-pressed", String(button.dataset.roomIndexView === view));
    for (const panel of indexViewPanels) panel.hidden = panel.dataset.roomIndexPanel !== view;
    syncIndexToggles(root.dataset.roomIndexOpen === "true");
  }

  function toggleIndex(open, focusTarget = true, returnFocus = indexToggles[0], view = "projects") {
    if (!indexSurface) return;
    root.dataset.roomIndexOpen = open ? "true" : "false";
    indexSurface.hidden = !open;
    if (open) {
      selectIndexView(view);
      indexReturnFocus = returnFocus;
      indexSurface.scrollTop = 0;
      root.scrollIntoView?.({ block: "start", behavior: "instant" });
      if (focusTarget) {
        const selected = indexViewButtons.find(button => button.dataset.roomIndexView === view);
        focusWithoutScroll(selected ?? indexSurface.querySelector("a,button,[tabindex='0']") ?? indexSurface);
      }
    } else {
      syncIndexToggles(false);
      if (focusTarget && indexReturnFocus?.isConnected) {
        if (root.contains(indexReturnFocus) || indexReturnFocus.closest(".site-header")) focusWithoutScroll(indexReturnFocus);
        else indexReturnFocus.focus();
      }
    }
  }

  function syncTourProgress(event) {
    const completed = new Set(event.detail.completed);
    const counts = new Map(tourCards.map(card => [card.dataset.roomTourCardProgress, { finished: 0, total: 0 }]));
    for (const step of tourSteps) {
      const count = counts.get(step.tour);
      if (count) {
        count.total += 1;
        if (completed.has(step.station)) count.finished += 1;
      }
    }
    for (const step of tourSteps) {
      const count = step.node.querySelector("[data-room-tour-count]");
      const totals = counts.get(step.tour);
      const result = step.node.querySelector("[data-room-tour-result]");
      if (count && totals) {
        const text = `${totals.finished} of ${totals.total} completed`;
        if (count.textContent !== text) count.textContent = text;
      }
      if (result) result.hidden = !completed.has(step.station);
      for (const link of step.node.querySelectorAll(".room-tour-stops [data-room-open]")) {
        const done = completed.has(eventId(link));
        if (done) link.dataset.roomTourComplete = "true";
        else delete link.dataset.roomTourComplete;
        const status = link.querySelector(".room-tour-stop-state");
        if (status) status.hidden = !done;
      }
    }
    for (const card of tourCards) {
      const { finished, total } = counts.get(card.dataset.roomTourCardProgress);
      card.hidden = finished === 0;
      card.textContent = finished ? `${finished} of ${total} completed` : "";
    }
  }

  function syncTourStep(id, tour) {
    const step = tourSteps.find(step => step.tour === tour && step.station === id);
    for (const candidate of tourSteps) candidate.node.hidden = candidate !== step;
    const experiment = briefs.get(id)?.querySelector("[data-lab-inline]");
    const play = step?.node.querySelector("[data-lab-tour-open]");
    if (play) {
      play.hidden = false;
      play.setAttribute("aria-expanded", String(Boolean(experiment && !experiment.hidden)));
    }
    const nextInExperiment = experiment?.querySelector("[data-room-tour-inline-next]");
    const nextInTour = step?.node.querySelector(".room-tour-continue");
    if (!nextInExperiment) return;
    nextInExperiment.hidden = !nextInTour;
    if (nextInTour) {
      nextInExperiment.setAttribute("href", nextInTour.getAttribute("href"));
      nextInExperiment.textContent = nextInTour.textContent;
    } else {
      nextInExperiment.removeAttribute("href");
    }
    if (nextInTour?.dataset.roomOpen) {
      nextInExperiment.dataset.roomOpen = nextInTour.dataset.roomOpen;
      nextInExperiment.dataset.roomTour = tour;
    } else {
      delete nextInExperiment.dataset.roomOpen;
      delete nextInExperiment.dataset.roomTour;
    }
  }

  function setPanel(id, focus = true, tour = null) {
    highlightEquipment(null);
    activeId = id;
    activeTour = tour;
    root.dataset.roomActive = id;
    walkRuntime?.setStation(id);
    benchControls?.show(id);
    syncPicoInspector();
    for (const pin of mapPins) {
      if (eventId(pin) === id) pin.setAttribute("aria-current", "location");
      else pin.removeAttribute("aria-current");
    }
    panel.hidden = false;
    for (const [briefId, node] of briefs) node.hidden = briefId !== id;
    syncTourStep(id, tour);
    const route = tourSteps.filter(step => step.tour === tour);
    const position = route.findIndex(step => step.station === id);
    if (back) back.hidden = false;
    if (previous) previous.hidden = Boolean(tour && position === 0);
    if (next) next.hidden = Boolean(tour && position === route.length - 1);
    const share = briefs.get(id)?.querySelector("[data-room-share]");
    if (share) {
      share.textContent = tour ? "Copy tour stop link" : "Copy project link";
      if (tour) share.dataset.roomShareTour = tour;
      else delete share.dataset.roomShareTour;
    }
    const heading = briefs.get(id)?.querySelector("h2");
    if (focus && heading) {
      panel.scrollTop = 0;
      focusWithoutScroll(heading);
    }
  }

  function equipmentAtPointer(event) {
    if (activeId || !equipmentHighlight || isInteractiveTarget(event.target)) return null;
    const bounds = worldNode.getBoundingClientRect();
    return illustratedEquipmentAt((event.clientX - bounds.left) / bounds.width, (event.clientY - bounds.top) / bounds.height);
  }

  function highlightEquipment(id) {
    if (!equipmentHighlight || (viewportNode.dataset.roomEquipmentHover || null) === id) return;
    equipmentHighlight.hidden = !id;
    if (id) {
      viewportNode.dataset.roomEquipmentHover = id;
      const points = ILLUSTRATED_EQUIPMENT[id].map(([x, y]) => `${x * 100 / ART_WIDTH}% ${y * 100 / ART_HEIGHT}%`);
      equipmentHighlight.style.clipPath = `polygon(${points.join(", ")})`;
    } else delete viewportNode.dataset.roomEquipmentHover;
    for (const target of roomObjects) target.toggleAttribute("data-room-pointed", Boolean(id && eventId(target) === id));
  }

  function beginDetail(id, trigger, tourRequest = null) {
    if (!PROJECT_SET.has(id) || !briefs.has(id)) return;
    const firstOpen = activeId === null;
    if (firstOpen) {
      preDetailCamera = { ...camera };
      originHash = window.location.hash;
      opener = trigger;
    }
    if (root.dataset.roomIndexOpen === "true") toggleIndex(false, false);
    const tour = tourForStation(id, tourRequest);
    if (window.location.hash !== stationHash(id) || activeId !== id || activeTour !== tour || routeAtLocation(id) !== tour) {
      writeHash(id, true, tour);
    }
    setPanel(id, true, tour);
    reframe(id);
    root.scrollIntoView({ block: "start", behavior: "instant" });
  }

  function finishDetail({ updateHistory = true, restoreFocus = true } = {}) {
    if (!activeId) return;
    activeId = null;
    activeTour = null;
    delete root.dataset.roomActive;
    walkRuntime?.setStation(null);
    benchControls?.show(null);
    syncPicoInspector();
    for (const pin of mapPins) pin.removeAttribute("aria-current");
    panel.hidden = true;
    for (const node of briefs.values()) node.hidden = true;
    for (const control of [back, previous, next]) if (control) control.hidden = true;
    if (preDetailCamera) applyCamera(preDetailCamera);
    if (updateHistory && stationFromHash(window.location.hash)) writeHash(null, false);
    if (restoreFocus) {
      const focusTarget = walkRuntime ? stage
        : opener?.isConnected && !opener.closest("[hidden]") ? opener : viewportNode;
      focusWithoutScroll(focusTarget);
    }
    preDetailCamera = null;
    opener = null;
  }

  function changeStation(delta) {
    if (!activeId) return;
    if (activeTour) {
      const route = tourSteps.filter(step => step.tour === activeTour);
      const selected = route[route.findIndex(step => step.station === activeId) + delta];
      if (selected) beginDetail(selected.station, opener, activeTour);
      return;
    }
    const index = PROJECTS.indexOf(activeId);
    const id = PROJECTS[(index + delta + PROJECTS.length) % PROJECTS.length];
    beginDetail(id, opener);
  }

  function closeDetail() {
    if (!activeId) return;
    finishDetail({ updateHistory: true, restoreFocus: true });
    root.scrollIntoView({ block: "start", behavior: "instant" });
  }

  function syncFromLocation({ restoreFocus = true } = {}) {
    const id = stationFromHash(window.location.hash);
    const wantsWalkthrough = canWalk && requestedWalkthroughUrl();
    if (id) {
      const tour = routeAtLocation(id);
      if (activeId === null) {
        preDetailCamera = { ...camera };
        originHash = "#workbench";
        opener = roomObjects.find(node => node.getAttribute("data-room-open") === id) ?? viewportNode;
      }
      if (activeId !== id || activeTour !== tour) {
        setPanel(id, true, tour);
        reframe(id);
        root.scrollIntoView({ block: "start", behavior: "instant" });
      }
    } else if (activeId) {
      finishDetail({ updateHistory: false, restoreFocus });
      const url = new URL(window.location.href);
      if (url.searchParams.has("tour")) {
        url.searchParams.delete("tour");
        window.history.replaceState(window.history.state, "", url);
      }
    }
    if (wantsWalkthrough) {
      if (!walkRuntime && root.dataset.roomWalkLoading !== "true") {
        switchWalkthrough({ requested: true, align: true });
      } else walkIsUrlRequested = true;
    } else if (walkIsUrlRequested) {
      exitWalkthrough("", false);
    }
  }

  function onPointerDown(event) {
    if (walkRuntime || event.isPrimary === false || (event.button !== undefined && event.button !== 0)) return;
    const hotspot = event.target instanceof Element && event.target.closest(".room-hotspot");
    if ((isInteractiveTarget(event.target) && !hotspot) || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const station = hotspot ? null : equipmentAtPointer(event);
    if (event.pointerType !== "touch") {
      event.preventDefault();
      if (!hotspot) focusWithoutScroll(stage);
    }
    dragging = { id: event.pointerId, x: event.clientX, y: event.clientY, startX: camera.x, startY: camera.y,
      moved: false, station, pointerType: event.pointerType, captureTarget: null };
  }

  function onPointerMove(event) {
    if (!dragging || event.pointerId !== dragging.id) {
      if (!walkRuntime && event.pointerType !== "touch") highlightEquipment(equipmentAtPointer(event));
      return;
    }
    const dx = event.clientX - dragging.x, dy = event.clientY - dragging.y;
    if (!dragging.moved) {
      const intent = workshopDragIntent(dx, dy, dragging.pointerType, DRAG_THRESHOLD);
      if (!intent) return;
      if (intent === "scroll") {
        dragging = null;
        return;
      }
      highlightEquipment(null);
      if (dragging.pointerType !== "touch") {
        dragging.captureTarget = viewportNode;
        try { viewportNode.setPointerCapture(event.pointerId); } catch { dragging.captureTarget = null; }
      }
    }
    dragging.moved = true;
    root.dataset.roomDragging = "true";
    applyCamera(moveRoomCamera({ ...camera, x: dragging.startX, y: dragging.startY }, dx, dy, viewport, world));
    if (event.pointerType !== "touch") event.preventDefault();
  }

  function endPointer(event) {
    if (!dragging || (event.pointerId !== undefined && event.pointerId !== dragging.id)) return;
    const captureTarget = dragging.captureTarget;
    const capturedId = dragging.id;
    const isTap = event.type === "pointerup" && !dragging.moved
      && Math.hypot(event.clientX - dragging.x, event.clientY - dragging.y) < DRAG_THRESHOLD;
    const station = isTap && equipmentAtPointer(event) === dragging.station ? dragging.station : null;
    if (dragging.moved) {
      suppressClick = true;
      setTimeout(() => { suppressClick = false; }, 0);
    }
    dragging = null;
    delete root.dataset.roomDragging;
    if (captureTarget) {
      try { if (captureTarget.hasPointerCapture(capturedId)) captureTarget.releasePointerCapture(capturedId); } catch { /* Capture already released. */ }
    }
    if (station) beginDetail(station, roomObjects.find(target => eventId(target) === station));
  }

  function leaveRoomPointer(event) {
    highlightEquipment(null);
    if (dragging?.id === event.pointerId && !dragging.moved) dragging = null;
  }

  function onKeyDown(event) {
    if (walkRuntime) return;
    if (event.target !== viewportNode) return;
    let dx = 0, dy = 0, scale = camera.scale;
    const step = event.shiftKey ? 96 : 48;
    if (event.key === "ArrowLeft") dx = step;
    else if (event.key === "ArrowRight") dx = -step;
    else if (event.key === "ArrowUp") dy = step;
    else if (event.key === "ArrowDown") dy = -step;
    else if (event.key === "+" || event.key === "=") scale = Math.min(MAX_SCALE, camera.scale + .1);
    else if (event.key === "-") scale = Math.max(MIN_SCALE, camera.scale - .1);
    else if (event.key === "0") { applyCamera({ x: 0, y: 0, scale: MIN_SCALE }); event.preventDefault(); return; }
    else return;
    if (scale !== camera.scale) {
      const centerX = viewport.width / 2, centerY = viewport.height / 2;
      const worldX = (centerX - camera.x) / camera.scale, worldY = (centerY - camera.y) / camera.scale;
      applyCamera({ x: centerX - worldX * scale, y: centerY - worldY * scale, scale });
    } else applyCamera(moveRoomCamera(camera, dx, dy, viewport, world));
    event.preventDefault();
  }

  function onClick(event) {
    if (suppressClick) { event.preventDefault(); event.stopPropagation(); return; }
    const part = event.target.closest("[data-pico-part]");
    if (part && picoInspector?.contains(part)) {
      choosePicoPart(part.dataset.picoPart);
      return;
    }
    const enter3d = event.target.closest("[data-walk-enter]");
    if (canWalk && enter3d instanceof HTMLAnchorElement && event.button === 0
      && !event.defaultPrevented && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey
      && (!enter3d.target || enter3d.target === "_self")) {
      const destination = new URL(enter3d.href, window.location.href);
      const station = stationFromHash(destination.hash);
      if (destination.origin === window.location.origin && destination.pathname === window.location.pathname
        && (destination.hash === "#workbench" || briefs.has(station))) {
        event.preventDefault();
        destination.searchParams.set("workshop", "3d");
        destination.searchParams.delete("tour");
        if (destination.href !== window.location.href) {
          const state = window.history.state && typeof window.history.state === "object" ? window.history.state : {};
          window.history.pushState({ ...state, workshopStation: station }, "", destination);
        }
        if (root.dataset.roomIndexOpen === "true") toggleIndex(false, false);
        syncFromLocation({ restoreFocus: false });
        if (walkRuntime && !station) {
          root.scrollIntoView({ block: "start", behavior: "instant" });
          focusWithoutScroll(stage);
        }
      }
      return;
    }
    const walkControl = event.target.closest("[data-walk-toggle], [data-walk-toggle-detail]");
    if (canWalk && walkControl && walkToggles.includes(walkControl)) {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      const requested = requestedWalkthroughUrl();
      switchWalkthrough({ requested, align: !walkRuntime && !walkAbortController });
      return;
    }
    const toggle = event.target.closest("[data-room-index-toggle]");
    if (toggle && indexToggles.includes(toggle)) {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      if (indexSurface) {
        event.preventDefault();
        const requested = toggle.hasAttribute("data-room-tour-picker-toggle") ? "tours" : "projects";
        const sameViewOpen = root.dataset.roomIndexOpen === "true" && indexView === requested;
        if (sameViewOpen) toggleIndex(false, true); else toggleIndex(true, true, toggle, requested);
      }
      return;
    }
    const closeIndex = event.target.closest("[data-room-index-close]");
    if (closeIndex && root.contains(closeIndex)) { toggleIndex(false); return; }
    const viewButton = event.target.closest("[data-room-index-view]");
    if (viewButton && indexViewButtons.includes(viewButton)) {
      selectIndexView(viewButton.dataset.roomIndexView);
      return;
    }
    const exitTour = event.target.closest("[data-room-tour-exit]");
    if (exitTour && root.contains(exitTour) && activeId && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
      event.preventDefault();
      beginDetail(activeId, opener);
      return;
    }
    const contact = event.target.closest("[data-room-tour-contact]");
    if (contact && root.contains(contact) && activeTour && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
      const destination = document.getElementById("contact");
      if (!destination) return;
      event.preventDefault();
      const url = new URL(window.location.href);
      url.searchParams.delete("tour");
      url.hash = "contact";
      window.history.pushState({ ...window.history.state, workshopStation: null }, "", url);
      finishDetail({ updateHistory: false, restoreFocus: false });
      destination.scrollIntoView({ block: "start", behavior: "instant" });
      focusWithoutScroll(destination.querySelector("h2"));
      return;
    }
    let openerNode = event.target.closest("[data-room-open], [data-room-index]");
    const indexLink = event.target.closest("a[href]");
    if (indexSurface?.contains(indexLink) && stationFromHref(indexLink.getAttribute("href"))) openerNode = indexLink;
    if (!openerNode || !root.contains(openerNode) || isInteractiveTarget(event.target) && !openerNode.matches("a,button")) return;
    const id = eventId(openerNode);
    if (!id || event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || (openerNode instanceof HTMLAnchorElement && openerNode.target && openerNode.target !== "_self")) return;
    event.preventDefault();
    beginDetail(id, openerNode, openerNode.getAttribute("data-room-tour"));
  }

  function onEscape(event) {
    if (event.key !== "Escape") return;
    const modalOpen = [...root.querySelectorAll("dialog")].some(dialog => {
      if (!dialog.open) return false;
      try { return dialog.matches(":modal"); } catch { return dialog.getAttribute("aria-modal") === "true"; }
    });
    if (modalOpen) return;
    if (root.dataset.roomIndexOpen === "true") {
      event.preventDefault(); event.stopPropagation(); toggleIndex(false); return;
    }
    if (activeId) { event.preventDefault(); event.stopPropagation(); closeDetail(); }
  }

  function onIndexToggle(event) {
    if (event.type === "toggle") {
      const details = event.target;
      if (root.contains(details) && details instanceof HTMLDetailsElement && details.open && details.querySelector("[data-room-model]")) loadModels();
    }
  }

  let modelImport = null;
  function loadModels() {
    if (!modelImport) {
      const css = new URL("../styles/workshop-model.css", import.meta.url);
      css.search = new URL(import.meta.url).search;
      const stylesheet = document.createElement("link");
      stylesheet.rel = "stylesheet";
      stylesheet.href = css.href;
      const ready = new Promise((resolve, reject) => {
        stylesheet.addEventListener("load", resolve, { once: true });
        stylesheet.addEventListener("error", reject, { once: true });
        document.head.append(stylesheet);
      });
      modelImport = Promise.all([import("./workshop-model.mjs"), ready]).then(([module]) => {
        module.initializeWorkshopModels();
      }).catch(() => {
        stylesheet.remove();
        modelImport = null;
      });
    }
    return modelImport;
  }
  function onPopState() { syncFromLocation(); }
  function onHashChange() { syncFromLocation({ restoreFocus: false }); }

  for (const hotspot of roomObjects) {
    const x = hotspot.getAttribute("data-room-x"), y = hotspot.getAttribute("data-room-y");
    if (x !== null && y !== null) {
      hotspot.style.left = `${parseRoomPercent(x) * 100}%`;
      hotspot.style.top = `${parseRoomPercent(y) * 100}%`;
    }
  }
  if (indexSurface) indexSurface.hidden = true;
  if (back) back.addEventListener("click", event => { if (back instanceof HTMLAnchorElement) event.preventDefault(); closeDetail(); });
  if (previous) previous.addEventListener("click", () => changeStation(-1));
  if (next) next.addEventListener("click", () => changeStation(1));
  if (reset) reset.addEventListener("click", () => {
    if (activeId) finishDetail({ updateHistory: true, restoreFocus: false });
    if (root.dataset.roomIndexOpen === "true") toggleIndex(false, false);
    applyCamera(centerRoomCamera(viewport, world, 1.1));
    walkRuntime?.reset();
    focusWithoutScroll(stage);
  });
  if (indexClose) indexClose.addEventListener("click", () => toggleIndex(false));
  if (labels) {
    labels.hidden = false; labels.setAttribute("aria-pressed", "true");
    labels.addEventListener("click", () => {
      const off = root.dataset.roomLabelsOff !== "true";
      if (off) root.dataset.roomLabelsOff = "true"; else delete root.dataset.roomLabelsOff;
      labels.setAttribute("aria-pressed", off ? "false" : "true");
      labels.textContent = off ? "Show project labels" : "Hide project labels";
    });
  }
  if (motion) {
    motion.hidden = false;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    if (reduce) root.dataset.roomMotionOff = "true";
    motion.setAttribute("aria-pressed", reduce ? "true" : "false");
    if (reduce) motion.textContent = "Resume motion";
    motion.addEventListener("click", () => {
      const off = root.dataset.roomMotionOff !== "true";
      if (off) root.dataset.roomMotionOff = "true"; else delete root.dataset.roomMotionOff;
      motion.setAttribute("aria-pressed", off ? "true" : "false");
      motion.textContent = off ? "Resume motion" : "Pause motion";
      walkRuntime?.setMotionOff(off);
    });
  }
  if (canWalk) {
    for (const toggle of walkToggles) toggle.hidden = false;
    updateWalkToggleLabels();
  }
  viewportNode.addEventListener("pointerdown", onPointerDown);
  viewportNode.addEventListener("pointermove", onPointerMove);
  viewportNode.addEventListener("pointerleave", leaveRoomPointer);
  viewportNode.addEventListener("pointerup", endPointer);
  viewportNode.addEventListener("pointercancel", endPointer);
  viewportNode.addEventListener("lostpointercapture", endPointer);
  viewportNode.addEventListener("keydown", onKeyDown);
  document.addEventListener("click", onClick);
  root.addEventListener("keydown", onEscape, true);
  document.addEventListener("toggle", onIndexToggle, true);
  root.addEventListener("labprogress", syncTourProgress);
  window.addEventListener("popstate", onPopState);
  window.addEventListener("hashchange", onHashChange);
  readDimensions();
  if (typeof ResizeObserver === "function") {
    resizeObserver = new ResizeObserver(() => {
      readDimensions();
      if (activeId) reframe(activeId);
    });
    resizeObserver.observe(viewportNode);
  } else {
    resizeHandler = () => { readDimensions(); if (activeId) reframe(activeId); };
    window.addEventListener("resize", resizeHandler, { passive: true });
  }

  root.dataset.roomReady = "true";
  for (const id of PROJECTS) {
    for (const node of root.querySelectorAll(`[data-room-open="${id}"]`)) {
      if (node.hidden && !walkHost?.contains(node)) node.hidden = false;
    }
  }
  for (const toggle of indexToggles) {
    toggle.hidden = false;
    toggle.setAttribute("aria-expanded", "false");
    if (indexSurface?.id) toggle.setAttribute("aria-controls", indexSurface.id);
  }
  for (const node of [reset, labels, motion]) if (node) node.hidden = false;
  const initialStation = stationFromHash(window.location.hash);
  if (initialStation && briefs.has(initialStation)) {
    preDetailCamera = { ...camera }; originHash = "#workbench";
    opener = roomObjects.find(node => node.getAttribute("data-room-open") === initialStation) ?? viewportNode;
    setPanel(initialStation, true, routeAtLocation(initialStation));
    reframe(initialStation);
    root.scrollIntoView({ block: "start", behavior: "instant" });
  }
  if (canWalk && requestedWalkthroughUrl()) switchWalkthrough({ requested: true, align: true });

  return () => {
    if (walkRuntime || walkAbortController) exitWalkthrough("", false);
    resizeObserver?.disconnect();
    if (resizeHandler) window.removeEventListener("resize", resizeHandler);
    document.removeEventListener("click", onClick);
    picoControls?.dispose();
    ariesControls?.dispose();
    replayControls?.dispose();
    viewportNode.removeEventListener("pointerleave", leaveRoomPointer);
    root.removeEventListener("keydown", onEscape, true);
    document.removeEventListener("toggle", onIndexToggle, true);
    root.removeEventListener("labprogress", syncTourProgress);
    window.removeEventListener("popstate", onPopState);
    window.removeEventListener("hashchange", onHashChange);
    delete root.dataset.roomReady;
  };
}

if (typeof document !== "undefined") initializeWorkshopExplorer();
