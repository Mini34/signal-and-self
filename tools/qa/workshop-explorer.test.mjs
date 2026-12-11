import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import {
  centerRoomCamera,
  centeredTransformPan,
  clampRoomCamera,
  coverDimensions,
  focusRoomCamera,
  illustratedEquipmentAt,
  moveRoomCamera,
  parseRoomPercent,
  stationFromHash,
  stationFromHref,
} from "../../assets/scripts/workshop-explorer.mjs";
import { EQUIPMENT_BOUNDS, pickEquipment } from "../../assets/scripts/workshop-walkthrough.mjs";
import { gzipSync } from "node:zlib";
import { loadWorkshopModel } from "../../workshop/quality-model-loader.js";
import { readWorkshopRoute, workshopRouteUrl } from "../../workshop/workshop-routes.js";

test("workshop transport preserves model bytes and retries the raw file when necessary", async t => {
  const url = "https://portfolio.invalid/workshop/model.glb?v=detail-3";
  const originalLocation = Object.getOwnPropertyDescriptor(globalThis, "location");
  Object.defineProperty(globalThis, "location", { configurable: true, value: new URL(url) });
  t.after(() => {
    if (originalLocation) Object.defineProperty(globalThis, "location", originalLocation);
    else delete globalThis.location;
  });
  const source = Buffer.from("glTF test payload");
  let body = gzipSync(source);
  const fetchMock = t.mock.method(globalThis, "fetch", async address => {
    assert.equal(address.href, "https://portfolio.invalid/workshop/model.glb.gz?v=detail-3");
    return new Response(body);
  });
  const loader = {
    async parseAsync(bytes, base) {
      assert.equal(base, "https://portfolio.invalid/workshop/");
      assert.deepEqual(Buffer.from(bytes), source);
      return "parsed";
    },
    async loadAsync(address) {
      assert.equal(address, url);
      return "original";
    },
  };

  assert.equal(await loadWorkshopModel(loader, url), "parsed");
  body = source;
  assert.equal(await loadWorkshopModel(loader, url), "parsed");
  body = Buffer.from("broken transfer");
  assert.equal(await loadWorkshopModel(loader, url), "original");
  assert.equal(fetchMock.mock.callCount(), 3);
});

test("the live workshop shares a bench and restores its optional tour", () => {
  const projects = { pico: {}, quality: {}, microgrid: {}, utwind: {}, can: {} };
  const base = "https://portfolio.invalid/workshop/";
  const read = query => readWorkshopRoute(new URL(query, base), projects);

  assert.deepEqual(read("?tour=power"), { bench: "quality", tour: "power" });
  assert.deepEqual(read("?bench=utwind&tour=power"), { bench: "utwind", tour: "power" });
  assert.deepEqual(read("?bench=pico&tour=power"), { bench: "pico", tour: null });
  assert.deepEqual(read("?bench=__proto__&tour=constructor"), { bench: null, tour: null });

  const start = new URL("?ref=portfolio&bench=pico#selected-work", base);
  const guided = workshopRouteUrl(start.href, { bench: "microgrid", tour: "power" }, true);
  assert.equal(guided.href, base + "?ref=portfolio&bench=microgrid&tour=power");
  assert.equal(workshopRouteUrl(guided.href, { bench: null, tour: null }).href, base + "?ref=portfolio");
});

test("16:9 room dimensions cover wide and portrait viewports", () => {
  for (const viewport of [{ width: 1440, height: 810 }, { width: 390, height: 700 }, { width: 1280, height: 720 }]) {
    const world = coverDimensions(viewport.width, viewport.height);
    assert.ok(world.width >= viewport.width);
    assert.ok(world.height >= viewport.height);
    assert.ok(Math.abs(world.width / world.height - 16 / 9) < 1e-12);
  }
  assert.deepEqual(coverDimensions(1440, 810), { width: 1440, height: 810 });
});

test("camera bounds clamp scale and prevent empty edges", () => {
  const viewport = { width: 400, height: 225 };
  const world = coverDimensions(viewport.width, viewport.height);
  const camera = clampRoomCamera({ x: -999, y: 200, scale: 9 }, viewport, world);
  assert.equal(camera.scale, 2.2);
  assert.equal(camera.x, viewport.width - world.width * 2.2);
  assert.equal(camera.y, 0);
  const home = centerRoomCamera(viewport, world, 1.1);
  assert.equal(home.scale, 1.1);
  assert.ok(Math.abs(home.x + 20) < 1e-9);
  assert.ok(Math.abs(home.y + 11.25) < 1e-9);
});

test("anchored refocus and pan stay inside the viewport bounds", () => {
  const viewport = { width: 740, height: 416.25 };
  const world = coverDimensions(viewport.width, viewport.height);
  const focused = focusRoomCamera({ x: .72, y: .31 }, viewport, world, 1.55);
  assert.equal(focused.scale, 1.55);
  assert.ok(focused.x <= 0 && focused.x >= viewport.width - world.width * focused.scale);
  assert.ok(focused.y <= 0 && focused.y >= viewport.height - world.height * focused.scale);
  assert.deepEqual(moveRoomCamera(focused, -5000, 5000, viewport, world), {
    ...focused,
    x: viewport.width - world.width * focused.scale,
    y: 0,
  });
});

test("percentage coordinates and centered CSS transform conversion are deterministic", () => {
  assert.equal(parseRoomPercent("27%"), .27);
  assert.equal(parseRoomPercent(" 75 "), .75);
  assert.equal(parseRoomPercent("bad", .4), .4);
  assert.equal(parseRoomPercent("140%"), 1);
  const viewport = { width: 400, height: 225 }, world = { width: 400, height: 225 };
  const pan = centeredTransformPan({ x: -20, y: -11.25, scale: 1.1 }, viewport, world);
  assert.ok(Math.abs(pan.x) < 1e-9);
  assert.ok(Math.abs(pan.y) < 1e-9);
});

test("station fragments support all six projects and leave other anchors alone", () => {
  for (const id of ["pico", "microgrid", "quality", "can", "aries", "trailhead"]) assert.equal(stationFromHash(`#station-${id}`), id);
  for (const hash of ["", "#workbench", "#fieldbook", "#station-unknown", "#station-pico-more"]) assert.equal(stationFromHash(hash), null);
});

test("independent case-study fallback links map back to their room station", () => {
  const pages = [
    ["pico", "project-pico-2w-ee-lab-tool.html"],
    ["microgrid", "project-microgrid-controller-sim.html"],
    ["quality", "project-power-quality-lab.html"],
    ["can", "project-can-bus-anomaly-lab.html"],
    ["aries", "project-spartan-apex-aries.html"],
    ["trailhead", "project-trailhead-support-api.html"],
  ];
  for (const [id, page] of pages) assert.equal(stationFromHref(`pages/${page}`), id);
  assert.equal(stationFromHref("pages/profile.html"), null);
});

test("illustrated equipment targets cover the photographed shapes and leave the floor clear", () => {
  for (const [project, x, y] of [
    ["pico", 330, 462], ["microgrid", 590, 280], ["quality", 924, 356],
    ["can", 1148, 376], ["aries", 258, 682], ["trailhead", 1375, 487],
  ]) {
    assert.equal(illustratedEquipmentAt(x / 1536, y / 864), project);
  }
  assert.equal(illustratedEquipmentAt(.53, .82), null);
  assert.equal(illustratedEquipmentAt(-.1, .3), null);
  assert.equal(illustratedEquipmentAt(.1, NaN), null);
});

test("3D equipment rays resolve every exhibit and ignore empty space", () => {
  const origin = [0, 1.62, 3.4];
  for (const [project, [min, max]] of Object.entries(EQUIPMENT_BOUNDS)) {
    const direction = origin.map((position, axis) => (min[axis] + max[axis]) / 2 - position);
    assert.equal(pickEquipment(origin, direction), project);
  }
  assert.equal(pickEquipment(origin, [0, 1, 0]), null);
  assert.equal(pickEquipment(origin, [0, 0, 0]), null);
});

test("spatial controller supports navigation, focus, drag, and lazy in-pane models", async () => {
  const source = await readFile(new URL("../../assets/scripts/workshop-explorer.mjs", import.meta.url), "utf8");
  assert.match(source, /\[data-room-window\]/);
  assert.match(source, /:scope > \[data-room-world\]/);
  assert.match(source, /preventScroll:\s*true/);
  assert.match(source, /setPointerCapture/);
  assert.match(source, /addEventListener\("popstate"/);
  assert.match(source, /addEventListener\("hashchange"/);
  assert.match(source, /dataset\.roomActive/);
  assert.match(source, /import\("\.\/workshop-model\.mjs"\)/);
  assert.match(source, /addEventListener\("toggle", onIndexToggle, true\)/);
  assert.match(source, /roomIndexOpen/);
});
