import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import AxeBuilder from '@axe-core/playwright';
import { chromium } from 'playwright';
import { PerspectiveCamera, Vector3 } from '../../assets/vendor/workshop-three.mjs';
import { workshopOverview } from '../../assets/scripts/workshop-walkthrough.mjs';

const base = (process.env.SITE_URL || 'http://127.0.0.1:8000').replace(/\/$/, '');
const browser = await chromium.launch({
  ...(process.env.QA_BROWSER === 'chromium' ? {} : { channel: 'chrome' }),
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const visited = new Set();
const host = '[data-walk-host]';
const toggle = '[data-walk-toggle]';

async function checkWorkshopStartup() {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, reducedMotion: 'reduce' });
  const page = await context.newPage();
  let releaseModel;
  const holdModel = new Promise(resolve => { releaseModel = resolve; });
  const modelUrls = [];
  page.on('request', request => {
    const path = new URL(request.url()).pathname;
    if (path.endsWith('.glb') || path.endsWith('.glb.gz')) modelUrls.push(path);
  });
  await page.addInitScript(() => {
    window.workshopOpens = [];
    window.addEventListener('portfolio:engagement', event => {
      if (event.detail.action === 'exhibit') window.workshopOpens.push(event.detail.exhibit);
    });
  });
  await page.route('**/quality-workshop.glb.gz?*', async route => {
    await holdModel;
    await route.continue().catch(() => {});
  });
  try {
    await Promise.all([
      page.waitForRequest(request => new URL(request.url()).pathname.endsWith('/quality-workshop.glb.gz'), { timeout: 15000 }),
      page.goto(`${base}/workshop/`, { waitUntil: 'domcontentloaded' }),
    ]);
    assert.ok(await page.locator('.stage[data-loading]').isVisible(), 'The live model starts loading on entry');
    const roomImage = page.locator('.stage picture.frame img');
    for (const [viewport, file, size] of [
      [{ width: 1280, height: 720 }, 'workshop-start-desktop.webp', [2220, 945]],
      [{ width: 390, height: 844 }, 'workshop-start-phone.webp', [780, 780]],
    ]) {
      await page.setViewportSize(viewport);
      await page.waitForFunction(name => document.querySelector('.room').currentSrc.endsWith(name), file);
      const decodedSize = await roomImage.evaluate(async image => {
        await image.decode();
        return [image.naturalWidth, image.naturalHeight];
      });
      assert.deepEqual(decodedSize, size, `${file} fully decodes at its intended size`);
    }
    const marker = page.locator('.markers').getByRole('button', { name: 'Pico 2 W', exact: true });
    await marker.click();
    const bench = page.locator('.exhibit');
    await bench.getByRole('link', { name: 'View prototype photos and measurements', exact: true }).waitFor();
    const sampleTime = bench.getByRole('slider', { name: 'Elapsed time in RC response, seconds' });
    await sampleTime.press('End');
    assert.equal(await sampleTime.inputValue(), '4');
    assert.ok(await page.locator('.stage[data-loading]:not([data-live])').isVisible(),
      'The evidence and model controls work before the live scene arrives');
    assert.deepEqual(await page.evaluate(() => window.workshopOpens), ['pico']);

    releaseModel();
    await page.locator('.stage[data-live] canvas').waitFor({ timeout: 25000 });
    assert.equal(await sampleTime.inputValue(), '4', 'Live 3D keeps the selected sample');
    assert.deepEqual(await page.evaluate(() => window.workshopOpens), ['pico'], 'The live swap counts one exhibit open');
    assert.ok(modelUrls.some(path => path.endsWith('/models/ut-wind-converter-wide.glb.gz')));
    assert.ok(modelUrls.every(path => path.endsWith('.glb.gz')), 'Supported clients transfer the compressed models');
  } finally {
    releaseModel();
    await context.close();
  }
}

async function openArchive(page) {
  const archive = page.locator('[data-workshop-archive]');
  if (await archive.getAttribute('open') === null) await archive.locator(':scope > summary').click();
}

async function enter(page) {
  await openArchive(page);
  await page.locator(toggle).click();
  await page.locator(`${host}[data-walk-ready="true"]`).waitFor();
  await page.waitForFunction(() => document.querySelector('[data-workshop]').dataset.roomWalk === 'true');
}

async function checkCanvasAtHeader(page, label) {
  try {
    await page.waitForFunction(() => {
      const header = document.querySelector('.site-header-wrap').getBoundingClientRect();
      const canvas = document.querySelector('[data-walk-canvas]').getBoundingClientRect();
      return Math.abs(canvas.top - header.bottom) <= 2;
    }, undefined, { timeout: 5000 });
  } catch (error) {
    const bounds = await page.evaluate(() => ({
      headerBottom: document.querySelector('.site-header-wrap').getBoundingClientRect().bottom,
      canvasTop: document.querySelector('[data-walk-canvas]').getBoundingClientRect().top,
    }));
    throw new Error(`${label}. Observed ${JSON.stringify(bounds)}`, { cause: error });
  }
}

function overviewCameraAt(bounds, pose) {
  const [x, z, yaw, pitch] = pose.split(',').map(Number);
  const { y, fov } = workshopOverview(bounds.width);
  const camera = new PerspectiveCamera(fov, bounds.width / bounds.height, 0.08, 120);
  camera.position.set(x, y, z);
  camera.lookAt(new Vector3(
    x + Math.sin(yaw) * Math.cos(pitch),
    y + Math.sin(pitch),
    z - Math.cos(yaw) * Math.cos(pitch),
  ));
  camera.updateMatrixWorld();
  return camera;
}

function projectRoomPoint(world, camera, bounds) {
  const projected = world.clone().project(camera);
  return {
    x: bounds.x + (projected.x * 0.5 + 0.5) * bounds.width,
    y: bounds.y + (-projected.y * 0.5 + 0.5) * bounds.height,
  };
}

function glbNodeWorldPositions(file, wantedNames) {
  const jsonLength = file.readUInt32LE(12);
  const document = JSON.parse(file.toString('utf8', 20, 20 + jsonLength));
  const sceneRoots = new Set(document.scenes[document.scene ?? 0].nodes);
  const points = new Map();
  for (let index = 0; index < document.nodes.length; index++) {
    const node = document.nodes[index];
    if (!wantedNames.includes(node.name)) continue;
    assert.ok(sceneRoots.has(index), `${node.name} is a scene-root anchor`);
    assert.ok(node.translation && !node.matrix, `${node.name} uses its expected translation transform`);
    points.set(node.name, new Vector3(...node.translation));
  }
  for (const name of wantedNames) assert.ok(points.has(name), `GLB contains ${name}`);
  return points;
}

function projectExhibitPoint(bounds, anchors, id, offset = new Vector3()) {
  const aspect = bounds.width / bounds.height;
  const fov = Math.min(88, 360 / Math.PI * Math.atan(Math.tan(Math.PI * 28 / 180) / Math.min(1, aspect)));
  const camera = new PerspectiveCamera(fov, aspect, 0.08, 120);
  camera.position.copy(anchors.get(`Approach_${id}`));
  camera.lookAt(anchors.get(`Focus_${id}`));
  camera.updateMatrixWorld();
  return projectRoomPoint(anchors.get(`Screen_${id}`).clone().add(offset), camera, bounds);
}

try {
  await checkWorkshopStartup();
  const desktop = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  const page = await desktop.newPage();
  page.on('request', (req) => visited.add(req.url()));
  await page.goto(`${base}/`, { waitUntil: 'networkidle' });
  assert.ok(![...visited].some(url => /workshop-walkthrough\.mjs|workshop-bench-controls\.mjs|workshop-three\.mjs|workshop\.glb/.test(url)), '3D code and the model are lazy');

  const modelPromise = page.waitForResponse(response => {
    const url = new URL(response.url());
    return url.origin === new URL(base).origin
      && url.pathname === `${new URL(base).pathname.replace(/\/$/, '')}/assets/models/workshop.glb`;
  });
  const entry = page.getByRole('link', { name: 'Enter the earlier 3D workshop' });
  await page.locator('[data-pico-demo] summary').click();
  const openingBeforeEntry = await page.locator('[data-pico-opening]').elementHandle();
  await page.locator('[data-opening-next]').click();
  assert.equal(await page.locator('[data-opening-charge]').innerText(), '86.5%', 'The OLED reaches its two-τ state before workshop entry');
  await entry.click();
  await page.waitForURL(url => url.searchParams.get('workshop') === '3d' && url.hash === '#workbench');
  await page.locator(`${host}[data-walk-ready="true"]`).waitFor();
  assert.equal(await page.locator('[data-workshop]').getAttribute('data-room-walk'), 'true', 'The reconstruction link opens the earlier 3D workshop');
  assert.ok(await openingBeforeEntry.evaluate(node => node.isConnected), 'Earlier room entry keeps the same document');
  await openingBeforeEntry.dispose();
  await page.goBack();
  await page.waitForURL(url => url.searchParams.get('workshop') !== '3d' && url.hash !== '#workbench');
  await page.locator(`${host}[data-walk-ready="true"]`).waitFor({ state: 'hidden' });
  assert.equal(await page.locator('[data-workshop]').getAttribute('data-room-walk'), null, 'Back releases the URL-requested 3D view');
  await page.goForward();
  await page.waitForURL(url => url.searchParams.get('workshop') === '3d' && url.hash === '#workbench');
  await page.locator(`${host}[data-walk-ready="true"]`).waitFor();
  assert.equal(await page.locator('[data-workshop]').getAttribute('data-room-walk'), 'true', 'Forward reopens the URL-requested 3D view');
  await page.getByRole('button', { name: 'Return to illustrated view' }).click();
  await page.waitForURL(url => url.searchParams.get('workshop') !== '3d');
  assert.equal(await page.locator('[data-workshop]').getAttribute('data-room-walk'), null, 'Exiting the requested earlier view clears its URL scope');
  await enter(page);
  const model = await modelPromise;
  assert.equal(model.status(), 200);
  const modelFile = await readFile(new URL('../../assets/models/workshop.glb', import.meta.url));
  assert.equal(modelFile.toString('ascii', 0, 4), 'glTF');
  const canvas = page.locator('[data-walk-canvas]');
  assert.ok(await canvas.evaluate(node => node.width >= node.getBoundingClientRect().width * 1.16 && node.height >= 500),
    'The settled desktop view renders above the CSS resolution');
  const stage = page.locator(host);
  const workbench = page.locator('#workbench');
  const spawn = await stage.getAttribute('data-walk-position');
  assert.ok(await workbench.evaluate(node => node === document.activeElement), 'Entering the workshop leaves page scroll keys available');
  const beforePageArrow = await page.evaluate(() => scrollY);
  await page.keyboard.press('ArrowDown');
  await page.waitForFunction(before => scrollY > before + 5, beforePageArrow);
  assert.equal(await stage.getAttribute('data-walk-position'), spawn, 'Down Arrow scrolls the page before the canvas gets keyboard focus');
  await page.locator('#lab').evaluate(node => node.scrollIntoView({ block: 'start', behavior: 'instant' }));
  await page.keyboard.press('Tab');
  assert.ok(await canvas.evaluate(node => node === document.activeElement), 'Tab explicitly enters the keyboard steering surface');
  const scopeEntry = stage.getByRole('link', { name: 'Try the oscilloscope', exact: true });
  await canvas.press('Tab');
  assert.ok(await scopeEntry.evaluate(link => link === document.activeElement && link.matches(':focus-visible')),
    'The first keyboard link from the canvas opens the featured oscilloscope');
  assert.equal(await stage.getAttribute('data-walk-hover'), 'quality', 'Keyboard focus lights the featured instrument');
  await scopeEntry.press('Enter');
  await page.waitForURL('**/#station-quality');
  const scopeCase = page.locator('[data-room-brief="quality"]').getByRole('link', { name: 'Full case study', exact: true });
  assert.ok(await scopeCase.isVisible(), 'The featured station links directly to its case study');
  await page.getByRole('button', { name: /Back to workbench/ }).click();
  assert.equal(await stage.getAttribute('data-walk-position'), spawn, 'Returning from the featured station restores the entry view');
  await page.getByRole('button', { name: 'Hide labels', exact: true }).click();
  const equipmentBounds = await canvas.boundingBox();
  const microgridAnchors = glbNodeWorldPositions(modelFile, ['Approach_microgrid', 'Station_microgrid']);
  const overviewCamera = overviewCameraAt(equipmentBounds, spawn);
  const { x: screenX, y: screenY } = projectRoomPoint(microgridAnchors.get('Station_microgrid'), overviewCamera, equipmentBounds);
  await page.mouse.move(screenX, screenY);
  assert.equal(await stage.getAttribute('data-walk-hover'), 'microgrid');
  await page.mouse.down();
  await page.mouse.move(screenX + 80, screenY, { steps: 4 });
  await page.mouse.up();
  assert.ok(await page.locator('[data-room-brief="microgrid"]').isHidden(), 'Dragging the monitor moves the view without opening it');
  assert.notEqual(await stage.getAttribute('data-walk-position'), spawn, 'The view turns when dragging a piece of equipment');
  await page.getByRole('button', { name: 'Reset view', exact: true }).click();
  assert.equal(await stage.getAttribute('data-walk-position'), spawn);
  const floorPoint = { x: equipmentBounds.x + equipmentBounds.width / 2, y: equipmentBounds.y + equipmentBounds.height * 0.8 };
  await page.mouse.move(floorPoint.x, floorPoint.y);
  assert.equal(await stage.getAttribute('data-walk-floor'), 'true', 'A valid floor ray is exposed while hovering');
  await page.mouse.click(floorPoint.x, floorPoint.y);
  const reducedFloorStep = await stage.getAttribute('data-walk-position');
  assert.notEqual(reducedFloorStep, spawn, 'Reduced motion floor selection steps immediately');
  assert.equal(await stage.getAttribute('data-walk-traveling'), null, 'Reduced motion floor selection does not interpolate');
  await page.getByRole('button', { name: 'Reset view', exact: true }).click();
  assert.equal(await stage.getAttribute('data-walk-position'), spawn, 'The reduced-motion floor check restores the spawn view');
  await page.mouse.click(screenX, screenY);
  await page.waitForURL('**/#station-microgrid');
  assert.equal(await stage.getAttribute('data-walk-station'), 'microgrid', 'Clicking the monitor works with labels hidden');
  await page.getByRole('button', { name: /Back to workbench/ }).click();
  await page.getByRole('button', { name: 'Show project labels', exact: true }).click();
  await canvas.press('ArrowUp');
  const walked = await stage.getAttribute('data-walk-position');
  assert.notEqual(walked, spawn, 'Arrow key changes the walking position');
  const bounds = await canvas.boundingBox();
  await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height * 0.7);
  await page.mouse.down();
  await page.mouse.move(bounds.x + bounds.width * 0.68, bounds.y + bounds.height * 0.7, { steps: 4 });
  await page.mouse.up();
  const looked = await stage.getAttribute('data-walk-position');
  assert.notEqual(looked.split(',')[2], walked.split(',')[2], 'Drag turns the camera');
  assert.equal(await stage.getAttribute('data-walk-motion-off'), 'true');
  const nearby = stage.locator('[data-room-open]:visible').first();
  const current = await nearby.getAttribute('data-room-open');
  await nearby.click();
  await page.waitForURL(`**/#station-${current}`);
  assert.equal(await stage.getAttribute('data-walk-station'), current);
  assert.ok(await page.locator(`[data-room-brief="${current}"]`).isVisible());
  await page.getByRole('button', { name: /Back to workbench/ }).click();
  assert.equal(await stage.getAttribute('data-walk-position'), looked, 'Leaving an exhibit restores the walking pose');
  const workbenchPose = await stage.getAttribute('data-walk-position');
  await page.locator('[data-room-archive-index]').click();
  await page.getByRole('link', { name: 'Open Aries on map' }).click();
  await page.waitForURL('**/#station-aries');
  const ariesPitch = Number((await stage.getAttribute('data-walk-position')).split(',')[3]);
  assert.ok(ariesPitch < -.2, 'The camera looks down at the floor-level Aries robot');
  const ariesBench = page.locator('[data-aries-bench]:visible').first();
  await ariesBench.waitFor();
  const ariesCount = ariesBench.locator('[data-aries-bench-count]');
  const ariesStatus = ariesBench.locator('[data-aries-bench-status]');
  assert.equal(await ariesCount.innerText(), '0 of 3', 'The live Aries carrier starts empty');
  const ariesAnchors = glbNodeWorldPositions(modelFile, ['Approach_aries', 'Station_aries', 'AriesFeed']);
  const ariesBounds = await canvas.boundingBox();
  const ariesCamera = new PerspectiveCamera(56, ariesBounds.width / ariesBounds.height, 0.08, 120);
  ariesCamera.position.copy(ariesAnchors.get('Approach_aries'));
  ariesCamera.lookAt(ariesAnchors.get('Station_aries'));
  ariesCamera.updateMatrixWorld();
  const stagedBallScreen = projectRoomPoint(ariesAnchors.get('AriesFeed'), ariesCamera, ariesBounds);
  await page.mouse.move(stagedBallScreen.x, stagedBallScreen.y);
  assert.equal(await stage.getAttribute('data-walk-aries-feed'), 'true', 'The projected staged ball is selectable');
  await page.mouse.click(stagedBallScreen.x, stagedBallScreen.y);
  assert.equal(await stage.getAttribute('data-walk-aries-outcome'), 'catch', 'Clicking the projected staged ball runs the live early intake catch');
  assert.equal(await ariesStatus.innerText(), 'The early intake catches in a hole in the ball and holds it at the rollers.');
  await ariesBench.locator('[data-aries-action="revised"]').click();
  await ariesBench.locator('[data-aries-action="feed"]').click();
  assert.equal(await ariesCount.innerText(), '1 of 3', 'The revised intake places its first ball in the carrier');
  await ariesBench.locator('[data-aries-action="feed"]').click();
  assert.equal(await ariesCount.innerText(), '2 of 3');
  await ariesBench.locator('[data-aries-action="feed"]').click();
  assert.equal(await ariesCount.innerText(), '3 of 3', 'The revised intake fills the three-ball carrier');
  await ariesBench.locator('[data-aries-action="feed"]').click();
  assert.equal(await stage.getAttribute('data-walk-aries-outcome'), 'full');
  assert.match(await ariesStatus.innerText(), /Carrier full/);
  await ariesBench.locator('[data-aries-action="empty"]').click();
  assert.equal(await ariesCount.innerText(), '0 of 3', 'Empty resets the live carrier');
  assert.equal(await stage.getAttribute('data-walk-aries-carrier'), '0');
  assert.match(await ariesStatus.innerText(), /Carrier emptied/);
  await ariesBench.locator('[data-aries-action="feed"]').click();
  await page.getByRole('button', { name: /Back to workbench/ }).click();
  assert.equal(await stage.getAttribute('data-walk-position'), looked, 'Back restores the full viewpoint');

  await page.locator('.room-identity [data-room-tour-picker-toggle]').click();
  await page.getByRole('link', { name: 'Start Embedded systems tour' }).click();
  await page.locator('[data-room-tour-step]:visible').getByRole('link', { name: 'Aries', exact: true }).click();
  await page.getByRole('button', { name: 'Run intake experiment' }).click();
  const ariesGuide = page.locator('[data-lab-inline="aries"]');
  const guideFeed = ariesGuide.getByRole('button', { name: 'Feed a ball', exact: true });
  await guideFeed.waitFor();
  assert.match(await ariesGuide.locator('[data-aries-status]').innerText(), /Carrier: 1 \/ 3/);
  await guideFeed.click();
  assert.equal(await ariesCount.innerText(), '2 of 3', 'The inline schematic feeds the same three-dimensional carrier');
  assert.equal(await stage.getAttribute('data-walk-aries-carrier'), '2');
  await ariesGuide.getByRole('button', { name: 'Empty carrier', exact: true }).click();
  await page.getByRole('button', { name: /Back to workbench/ }).click();
  assert.equal(await stage.getAttribute('data-walk-position'), looked);

  await page.locator('.room-identity [data-room-tour-picker-toggle]').click();
  await page.getByRole('link', { name: 'Start Technical operations tour' }).click();
  await page.waitForURL('**/?tour=operations#station-trailhead');
  assert.equal(await stage.getAttribute('data-walk-station'), 'trailhead');
  await page.locator('[data-room-tour-step]:visible').getByRole('link', { name: /Next · Microgrid/ }).click();
  await page.waitForURL('**/?tour=operations#station-microgrid');
  assert.equal(await stage.getAttribute('data-walk-station'), 'microgrid');
  await page.getByRole('button', { name: /Back to workbench/ }).click();
  assert.equal(await stage.getAttribute('data-walk-position'), looked, 'A guided route preserves the walking viewpoint on return');

  await page.locator('[data-room-archive-index]').click();
  await page.getByRole('link', { name: 'Open Pico 2 W on map' }).click();
  await page.waitForURL('**/#station-pico');
  const picoInspector = page.locator('[data-pico-inspector]');
  assert.ok(await picoInspector.isVisible(), 'The 3D Pico station exposes its component inspector');
  const picoBench = page.locator('[data-pico-bench]:visible').first();
  assert.ok(await picoBench.isVisible(), 'The Pico station exposes its live measurement panel');
  assert.equal(await picoBench.locator('[data-pico-value="charge"]').innerText(), '86.5%', 'The same-page reconstruction measurement carries into the Pico station');
  assert.equal(await picoBench.locator('[data-pico-value="time"]').innerText(), '2.152 s');
  const picoPower = picoBench.locator('[data-pico-power]');
  assert.equal(await picoPower.getAttribute('aria-pressed'), 'true', 'The Pico starts powered');
  await picoBench.locator('[data-pico-reset]').click();
  assert.equal(await picoBench.locator('[data-pico-value="charge"]').innerText(), '0.0%');
  await picoBench.locator('[data-pico-next]').click();
  assert.equal(await picoBench.locator('[data-pico-value="charge"]').innerText(), '63.2%', 'Next moves from zero to one τ');
  assert.equal(await picoBench.locator('[data-pico-value="time"]').innerText(), '1.076 s');
  await picoBench.locator('[data-pico-next]').click();
  assert.equal(await picoBench.locator('[data-pico-value="charge"]').innerText(), '86.5%', 'Next advances to two τ');
  await picoBench.locator('[data-pico-reset]').click();
  assert.equal(await picoBench.locator('[data-pico-value="time"]').innerText(), '0.000 s', 'Reset clears the powered instrument');
  await picoPower.click();
  assert.equal(await picoPower.getAttribute('aria-pressed'), 'false', 'Power exposes its off state');
  assert.equal(await picoBench.locator('[data-pico-value="charge"]').innerText(), '—', 'Power off clears the local readout');
  await picoPower.click();
  assert.equal(await picoPower.getAttribute('aria-pressed'), 'true', 'Power can be restored');
  assert.equal(await picoBench.locator('[data-pico-value="time"]').innerText(), '0.000 s', 'Power on starts at zero');
  const picoPartButtons = picoInspector.locator('[data-pico-part]');
  assert.equal(await picoPartButtons.count(), 6);
  assert.equal(await picoInspector.locator('[data-pico-part="overview"]').getAttribute('aria-pressed'), 'true', 'Pico opens with Overview selected');
  assert.ok(await picoInspector.locator('[data-pico-part-note="overview"]').isVisible());
  assert.equal(await stage.getAttribute('data-walk-part'), 'overview');
  const picoPose = await stage.getAttribute('data-walk-position');
  await picoInspector.locator('[data-pico-part="display"]').click();
  assert.equal(await stage.getAttribute('data-walk-part'), 'display');
  assert.equal(await picoInspector.locator('[data-pico-part="display"]').getAttribute('aria-pressed'), 'true');
  assert.ok(await picoInspector.locator('[data-pico-part-note="display"]').isVisible(), 'Selecting OLED shows its part note');
  assert.ok(await picoInspector.locator('[data-pico-part-note="overview"]').isHidden());
  assert.notEqual(await stage.getAttribute('data-walk-position'), picoPose, 'Selecting OLED changes the camera view');

  await picoInspector.locator('[data-pico-part="overview"]').click();
  assert.equal(await stage.getAttribute('data-walk-part'), 'overview');
  const anchors = glbNodeWorldPositions(modelFile, ['Approach_pico', 'Focus_pico', 'PicoPart_controller', 'Screen_pico', 'PicoPart_switch']);
  const picoBounds = await canvas.boundingBox();
  const picoCamera = new PerspectiveCamera(56, picoBounds.width / picoBounds.height, 0.08, 120);
  picoCamera.position.copy(anchors.get('Approach_pico'));
  picoCamera.lookAt(anchors.get('Focus_pico'));
  picoCamera.updateMatrixWorld();
  const controllerScreen = anchors.get('PicoPart_controller').clone().project(picoCamera);
  const controllerPoint = {
    x: picoBounds.x + (controllerScreen.x * 0.5 + 0.5) * picoBounds.width,
    y: picoBounds.y + (-controllerScreen.y * 0.5 + 0.5) * picoBounds.height,
  };
  await page.mouse.move(controllerPoint.x, controllerPoint.y);
  assert.equal(await stage.getAttribute('data-walk-part-hover'), 'controller', 'The projected Pico controller responds to canvas hover');
  await page.mouse.click(controllerPoint.x, controllerPoint.y);
  assert.equal(await stage.getAttribute('data-walk-part'), 'controller', 'Clicking the projected controller selects it in the inspector');
  assert.ok(await picoInspector.locator('[data-pico-part-note="controller"]').isVisible());
  await picoInspector.locator('[data-pico-part="overview"]').click();
  const screen = anchors.get('Screen_pico').clone().project(picoCamera);
  const screenPoint = { x: picoBounds.x + (screen.x * 0.5 + 0.5) * picoBounds.width, y: picoBounds.y + (-screen.y * 0.5 + 0.5) * picoBounds.height };
  await page.mouse.click(screenPoint.x, screenPoint.y);
  assert.equal(await stage.getAttribute('data-walk-part'), 'display', 'Clicking the projected OLED frames the screen');
  assert.equal(await picoBench.locator('[data-pico-value="charge"]').innerText(), '63.2%', 'Clicking the projected OLED advances the live readout to one τ');
  await picoInspector.locator('[data-pico-part="overview"]').click();
  const physicalSwitch = anchors.get('PicoPart_switch').clone().project(picoCamera);
  const switchPoint = { x: picoBounds.x + (physicalSwitch.x * 0.5 + 0.5) * picoBounds.width, y: picoBounds.y + (-physicalSwitch.y * 0.5 + 0.5) * picoBounds.height };
  await page.mouse.click(switchPoint.x, switchPoint.y);
  assert.equal(await picoPower.getAttribute('aria-pressed'), 'false', 'Clicking the projected physical slide switch powers the instrument off');
  await picoPower.click();
  await picoBench.locator('[data-pico-reset]').click();
  await page.getByRole('button', { name: /Back to workbench/ }).click();
  assert.equal(await stage.getAttribute('data-walk-position'), looked, 'Leaving Pico restores the exact walking pose');
  assert.equal(await stage.getAttribute('data-walk-part'), null, 'Leaving Pico clears the selected component');
  assert.ok(await picoInspector.isHidden(), 'The component inspector closes after leaving Pico');

  const canceled = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const canceledPage = await canceled.newPage();
  let releaseModel;
  const modelGate = new Promise(resolve => { releaseModel = resolve; });
  const modelPath = '**/assets/models/workshop.glb*';
  await canceledPage.route(modelPath, async route => {
    await modelGate;
    try { await route.continue(); } catch { /* The browser may cancel the request with the walkthrough. */ }
  });
  await canceledPage.goto(`${base}/`, { waitUntil: 'networkidle' });
  await openArchive(canceledPage);
  const modelRequested = canceledPage.waitForRequest(modelPath);
  await canceledPage.locator(toggle).click();
  const pendingModel = await modelRequested;
  const canceledRoom = canceledPage.locator('[data-workshop]');
  assert.equal(await canceledRoom.getAttribute('data-room-walk-loading'), 'true', 'The workshop reports the pending model');
  const modelCanceled = canceledPage.waitForEvent('requestfailed', { predicate: request => request === pendingModel });
  await canceledPage.getByRole('button', { name: 'Cancel loading', exact: true }).click();
  releaseModel();
  await modelCanceled;
  assert.equal(await canceledRoom.getAttribute('data-room-walk-loading'), null, 'Cancel clears the loading state');
  assert.equal(await canceledRoom.getAttribute('data-room-walk'), null, 'A canceled model load cannot mount late');
  assert.ok(await canceledPage.locator(host).isHidden(), 'The canceled walkthrough remains unmounted');
  await canceled.close();

  await page.locator('[data-room-archive-index]').click();
  await page.getByRole('link', { name: 'Open Power quality on map' }).click();
  await page.waitForURL('**/#station-quality');
  const qualityBench = page.locator('[data-bench-station="quality"]');
  assert.ok(await qualityBench.isVisible(), 'The Power quality instrument appears in its active 3D exhibit');
  assert.ok(await page.locator('[data-bench-station="microgrid"]').isHidden());
  assert.equal(await qualityBench.locator('[data-bench-value="voltage"]').innerText(), '120 V RMS');
  assert.equal(await qualityBench.locator('[data-bench-value="classification"]').innerText(), 'Normal');
  await qualityBench.locator('[data-bench-option="sag"]').click();
  assert.equal(await qualityBench.locator('[data-bench-value="voltage"]').innerText(), '96 V RMS');
  assert.equal(await qualityBench.locator('[data-bench-value="classification"]').innerText(), 'Voltage sag');
  const qualityAnchors = glbNodeWorldPositions(modelFile, ['Approach_quality', 'Focus_quality', 'Screen_quality']);
  const qualityBounds = await canvas.boundingBox();
  assert.ok(qualityBounds.width / qualityBounds.height >= 1, 'The scope projection uses a landscape viewport');
  const qualityCamera = new PerspectiveCamera(56, qualityBounds.width / qualityBounds.height, 0.08, 120);
  qualityCamera.position.copy(qualityAnchors.get('Approach_quality'));
  qualityCamera.lookAt(qualityAnchors.get('Focus_quality'));
  qualityCamera.updateMatrixWorld();
  const scopeScreen = qualityAnchors.get('Screen_quality').clone().project(qualityCamera);
  const scopePoint = {
    x: qualityBounds.x + (scopeScreen.x * 0.5 + 0.5) * qualityBounds.width,
    y: qualityBounds.y + (-scopeScreen.y * 0.5 + 0.5) * qualityBounds.height,
  };
  await page.mouse.click(scopePoint.x, scopePoint.y);
  assert.equal(await qualityBench.locator('[data-bench-value="voltage"]').innerText(), '144 V RMS', 'Clicking the actual scope advances to swell');
  assert.equal(await qualityBench.locator('[data-bench-value="classification"]').innerText(), 'Voltage swell');
  await page.getByRole('button', { name: /Back to workbench/ }).click();
  assert.ok(await qualityBench.isHidden(), 'Back hides the quality instrument');
  assert.equal(await stage.getAttribute('data-walk-position'), workbenchPose, 'Back restores the walking pose after the quality exhibit');

  await page.locator('[data-room-archive-index]').click();
  await page.getByRole('link', { name: 'Open Microgrid on map' }).click();
  await page.waitForURL('**/#station-microgrid');
  const microgridBench = page.locator('[data-bench-station="microgrid"]');
  assert.ok(await microgridBench.isVisible(), 'The dispatch instrument appears in its active 3D exhibit');
  assert.ok(await qualityBench.isHidden(), 'The quality instrument stays hidden in the Microgrid exhibit');
  const reading = async (name) => microgridBench.locator(`[data-bench-value="${name}"]`).innerText();
  assert.equal(await reading('time'), '18:15');
  assert.equal(await reading('grid'), '6.0 kW');
  assert.equal(await reading('unserved'), '0.0 kW');
  await microgridBench.locator('[data-bench-option="outage"]').click();
  assert.equal(await reading('grid'), '0.0 kW');
  assert.equal(await reading('unserved'), '4.3 kW');
  const interval = microgridBench.locator('[data-bench-interval]');
  await interval.press('End');
  assert.equal(await reading('time'), '18:45');
  assert.equal(await reading('unserved'), '7.0 kW');
  await interval.press('Home');
  assert.equal(await reading('time'), '17:00', 'Home resets the interval slider to the first modeled interval');
  await page.getByRole('button', { name: /Back to workbench/ }).click();
  assert.ok(await microgridBench.isHidden(), 'Back hides the Microgrid instrument');
  assert.equal(await stage.getAttribute('data-walk-position'), workbenchPose, 'Back restores the walking pose after the Microgrid exhibit');

  await page.locator('.room-identity [data-room-tour-picker-toggle]').click();
  await page.getByRole('link', { name: 'Start Power & controls tour' }).click();
  const guidedStep = page.locator('[data-room-tour-step]:visible');
  await guidedStep.getByRole('link', { name: 'Power quality', exact: true }).click();
  await guidedStep.getByRole('button', { name: 'Run waveform experiment' }).click();
  const inlineQuality = page.locator('[data-lab-inline="quality"]');
  const trace = inlineQuality.getByRole('combobox', { name: 'Synthetic waveform scenario' });
  assert.equal(await trace.inputValue(), 'swell', 'The inline trace starts with the scope’s current selection');
  await trace.selectOption('sag');
  assert.equal(await qualityBench.locator('[data-bench-value="voltage"]').innerText(), '96 V RMS', 'The inline trace changes the live scope');
  const guideScope = await canvas.boundingBox();
  await page.mouse.click(guideScope.x + (scopeScreen.x * 0.5 + 0.5) * guideScope.width,
    guideScope.y + (-scopeScreen.y * 0.5 + 0.5) * guideScope.height);
  assert.equal(await trace.inputValue(), 'swell', 'Clicking the rendered scope updates the inline trace');
  assert.match(await inlineQuality.locator('.lab-chart-summary').textContent(), /144\.00 V/);
  assert.match(await inlineQuality.locator('[data-room-tour-inline-next]').getAttribute('href'), /workshop=3d/);
  await inlineQuality.locator('[data-room-tour-inline-next]').click();
  assert.equal(await page.locator('[data-workshop]').getAttribute('data-room-walk'), 'true', 'Inline Next keeps the 3D room live');

  await guidedStep.getByRole('button', { name: 'Run dispatch experiment' }).click();
  const inlineDispatch = page.locator('[data-lab-inline="microgrid"]');
  const available = inlineDispatch.getByRole('checkbox', { name: 'Grid available' });
  assert.equal(await available.isChecked(), false, 'The inline dispatch starts with the monitor’s current outage');
  await inlineDispatch.getByRole('slider', { name: 'Demand profile percent' }).press('End');
  await microgridBench.locator('[data-bench-interval]').press('End');
  assert.equal(await microgridBench.locator('[data-bench-value="demand"]').innerText(), '8.8 kW', 'The monitor reports inline demand at the selected interval');
  await microgridBench.getByRole('button', { name: 'Connected', exact: true }).click();
  assert.equal(await available.isChecked(), true, 'Reconnecting at the monitor updates the inline dispatch');
  await page.getByRole('button', { name: /Back to workbench/ }).click();
  assert.equal(await stage.getAttribute('data-walk-position'), workbenchPose);

  const accessible = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  assert.deepEqual(accessible.violations.map(item => ({ id: item.id, targets: item.nodes.map(node => node.target) })), []);
  await page.getByRole('button', { name: 'Return to illustrated view' }).click();
  assert.ok(await stage.isHidden());
  assert.ok(await page.locator('.room-hotspot').first().isVisible());
  await enter(page);
  await canvas.press('ArrowUp');
  assert.equal(await stage.getAttribute('data-walk-position'), walked, 'Reentering 3D leaves only one movement handler');
  await page.goto(`${base}/?workshop=3d#station-can`);
  await page.locator(`[data-room-walk="true"] ${host}[data-walk-station="can"]`).waitFor();
  const analyzer = page.locator('[data-can-bench]');
  const canIndex = analyzer.locator('[data-can-index]');
  await analyzer.getByRole('button', { name: 'Inspect anomaly' }).click();
  assert.match(await canIndex.innerText(), /^5 of 6$/, 'The CAN controls jump to the first flagged frame');
  const analyzerAnchors = glbNodeWorldPositions(modelFile, ['Approach_can', 'Focus_can', 'Screen_can']);
  const analyzerScreen = projectExhibitPoint(await canvas.boundingBox(), analyzerAnchors, 'can');
  await page.mouse.click(analyzerScreen.x, analyzerScreen.y);
  assert.equal(await canIndex.innerText(), '6 of 6', 'Clicking the live analyzer steps the same replay');
  assert.ok(Number(await analyzer.locator('[data-can-flags]').innerText()) > 0);
  const analyzerBrief = page.locator('[data-room-brief="can"]');
  await analyzerBrief.getByRole('button', { name: 'Full replay', exact: true }).click();
  const canDialog = page.getByRole('dialog');
  const replayPosition = canDialog.getByRole('slider', { name: 'Synthetic CAN frame cursor' });
  assert.equal(await replayPosition.evaluate(input => input.value), '5', 'The full CAN replay opens on the live frame');
  await replayPosition.press('Home');
  await canDialog.locator('[data-lab-close]').click();
  assert.equal(await canIndex.innerText(), '1 of 6', 'Moving the modal cursor also updates the live analyzer');

  await page.goto(`${base}/?workshop=3d#station-trailhead`);
  await page.locator(`[data-room-walk="true"] ${host}[data-walk-station="trailhead"]`).waitFor();
  const laptopAnchors = glbNodeWorldPositions(modelFile, ['Approach_trailhead', 'Focus_trailhead', 'Screen_trailhead']);
  const laptopBounds = await canvas.boundingBox();
  const nextCase = projectExhibitPoint(laptopBounds, laptopAnchors, 'trailhead', new Vector3(0, 0.224, 0.20));
  const respond = projectExhibitPoint(laptopBounds, laptopAnchors, 'trailhead', new Vector3(0, -0.19, -0.15));
  await page.mouse.click(nextCase.x, nextCase.y);
  const supportCase = page.getByRole('combobox', { name: 'Support case', exact: true });
  assert.equal(await supportCase.evaluate(select => select.value), 'cancel', 'The button on the laptop screen changes the case');
  await page.mouse.click(respond.x, respond.y);
  const decision = page.locator('[data-trailhead-outcome]');
  assert.equal(await decision.innerText(), 'Cancellation requested', 'A response is selectable on the laptop screen');
  await page.getByRole('button', { name: 'Return to illustrated view', exact: true }).click();
  assert.equal(await decision.innerText(), 'Cancellation requested', 'The illustrated exhibit preserves the decision');
  const trailBrief = page.locator('[data-room-brief="trailhead"]');
  await trailBrief.getByRole('button', { name: 'Full replay', exact: true }).click();
  const trailDialog = page.getByRole('dialog');
  await trailDialog.getByRole('heading', { name: 'Cancellation requested', exact: true }).waitFor();
  const scenario = trailDialog.getByRole('combobox', { name: 'Support scenario', exact: true });
  await scenario.selectOption('billing');
  await trailDialog.getByRole('button', { name: 'Route for human review', exact: true }).press('Enter');
  await trailDialog.getByRole('heading', { name: 'Escalation indicated', exact: true }).waitFor();
  await trailDialog.locator('[data-lab-close]').click();
  assert.equal(await decision.innerText(), 'Escalation indicated', 'The full Trailhead replay updates the illustrated exhibit');
  await desktop.close();

  // Release the first room's WebGL context before opening the normal-motion scene.
  const moving = await browser.newContext({ viewport: { width: 1280, height: 720 }, reducedMotion: 'no-preference' });
  const walkPage = await moving.newPage();
  await walkPage.bringToFront();
  const motionResponse = await walkPage.goto(`${base}/`, { waitUntil: 'networkidle' });
  assert.ok(motionResponse?.ok(), `Normal-motion walkthrough could not load ${walkPage.url()} (HTTP ${motionResponse?.status() ?? 'unavailable'})`);
  await enter(walkPage);
  const walkStage = walkPage.locator(host);
  const walkCanvas = walkPage.locator('[data-walk-canvas]');
  const walkBounds = await walkCanvas.boundingBox();
  const microgridPin = walkStage.locator('[data-room-open="microgrid"]');
  await walkPage.mouse.move(walkBounds.x - 4, walkBounds.y - 4);
  await walkPage.waitForTimeout(180);
  const pinAtRest = await microgridPin.boundingBox();
  const cameraPoseAtRest = await walkStage.getAttribute('data-walk-position');
  await walkPage.mouse.move(walkBounds.x + walkBounds.width * 0.25, walkBounds.y + walkBounds.height * 0.48);
  await walkPage.waitForTimeout(180);
  const pinAtLeft = await microgridPin.boundingBox();
  assert.equal(await walkStage.getAttribute('data-walk-position'), cameraPoseAtRest, 'Pointer parallax leaves the saved walking pose unchanged');
  await walkPage.mouse.move(walkBounds.x + walkBounds.width * 0.75, walkBounds.y + walkBounds.height * 0.48);
  await walkPage.waitForTimeout(180);
  const pinAtRight = await microgridPin.boundingBox();
  assert.ok(Math.hypot(pinAtLeft.x - pinAtRight.x, pinAtLeft.y - pinAtRight.y) > 2, 'The projected Microgrid pin shifts between opposite pointer positions');
  assert.equal(await walkStage.getAttribute('data-walk-position'), cameraPoseAtRest, 'Pointer camera shifts do not alter data-walk-position');
  await walkPage.locator('[data-workshop]').getByRole('button', { name: 'Pause motion', exact: true }).click();
  await walkPage.waitForFunction(() => document.querySelector('[data-walk-host]').getAttribute('data-walk-motion-off') === 'true');
  await walkPage.waitForTimeout(180);
  const pinAfterPause = await microgridPin.boundingBox();
  assert.ok(Math.hypot(pinAfterPause.x - pinAtRest.x, pinAfterPause.y - pinAtRest.y) < 2, 'Pause motion restores the projected pin to its resting position');
  assert.equal(await walkStage.getAttribute('data-walk-position'), cameraPoseAtRest, 'Pausing motion preserves the walking pose');
  await walkPage.locator('[data-workshop]').getByRole('button', { name: 'Resume motion', exact: true }).click();
  await walkPage.waitForFunction(() => document.querySelector('[data-walk-host]').getAttribute('data-walk-motion-off') === 'false');
  await walkPage.mouse.move(walkBounds.x - 4, walkBounds.y - 4);
  const walkFloor = { x: walkBounds.x + walkBounds.width / 2, y: walkBounds.y + walkBounds.height * 0.8 };
  const initialPose = await walkStage.getAttribute('data-walk-position');
  const upperWindow = { x: walkBounds.x + walkBounds.width * 0.66, y: walkBounds.y + walkBounds.height * 0.10 };
  assert.ok(await walkPage.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.hasAttribute('data-walk-canvas'), upperWindow),
    'The point above the workbench lands in the scene instead of on a label');
  await walkPage.mouse.click(upperWindow.x, upperWindow.y);
  assert.equal(await walkStage.getAttribute('data-walk-position'), initialPose, 'Clicking above the workbench leaves the visitor in place');
  assert.equal(await walkStage.getAttribute('data-walk-traveling'), null, 'An upward ray does not start a floor route');
  await walkPage.mouse.move(walkFloor.x, walkFloor.y);
  assert.equal(await walkStage.getAttribute('data-walk-floor'), 'true', 'The normal-motion floor target is available');
  const floorTrace = await walkStage.evaluateHandle(stage => {
    const inFlight = [];
    const observer = new MutationObserver(() => {
      if (stage.hasAttribute('data-walk-traveling')) inFlight.push(stage.getAttribute('data-walk-position'));
    });
    observer.observe(stage, { attributes: true, attributeFilter: ['data-walk-position', 'data-walk-traveling'] });
    return { observer, inFlight };
  });
  await walkPage.mouse.click(walkFloor.x, walkFloor.y);
  try {
    await walkPage.waitForFunction((before) => {
      const stage = document.querySelector('[data-walk-host]');
      return !stage.hasAttribute('data-walk-traveling') && stage.getAttribute('data-walk-position') !== before;
    }, initialPose, { timeout: 15000 });
  } catch (error) {
    const state = await walkStage.evaluate(node => ({
      hidden: document.hidden,
      scroll: scrollY,
      pose: node.dataset.walkPosition,
      traveling: node.dataset.walkTraveling,
      floor: node.dataset.walkFloor,
    }));
    throw new Error('Floor travel did not settle: ' + JSON.stringify(state), { cause: error });
  }
  const arrived = await walkStage.getAttribute('data-walk-position');
  const intermediate = await floorTrace.evaluate(({ observer, inFlight }) => {
    observer.disconnect();
    return inFlight;
  });
  await floorTrace.dispose();
  assert.ok(intermediate.some(pose => pose !== initialPose && pose !== arrived),
    'Floor travel renders an intermediate pose before reaching its destination');

  await walkPage.getByRole('button', { name: 'Reset view', exact: true }).click();
  await walkPage.mouse.click(walkFloor.x, walkFloor.y);
  assert.equal(await walkStage.getAttribute('data-walk-traveling'), 'true');
  await walkPage.keyboard.press('Escape');
  assert.equal(await walkStage.getAttribute('data-walk-traveling'), null, 'Escape cancels the floor route');

  const walkToggle = walkPage.getByRole('button', { name: 'Walk forward', exact: true });
  await walkPage.getByRole('button', { name: 'Reset view', exact: true }).click();
  const beforeHoldZ = Number((await walkStage.getAttribute('data-walk-position')).split(',')[1]);
  await walkToggle.hover();
  await walkPage.mouse.down();
  await walkPage.waitForFunction(() => document.querySelector('[data-walk-move="forward"]').hasAttribute('data-walk-held'));
  await walkPage.waitForFunction((before) => Number(document.querySelector('[data-walk-host]').getAttribute('data-walk-position').split(',')[1]) < before - 0.78, beforeHoldZ, { timeout: 9000 });
  await walkPage.mouse.up();
  await walkPage.waitForFunction(() => !document.querySelector('[data-walk-move="forward"]').hasAttribute('data-walk-held'));
  const released = await walkStage.getAttribute('data-walk-position');
  await walkPage.waitForTimeout(150);
  assert.equal(await walkStage.getAttribute('data-walk-position'), released, 'Held direction input stops on release');
  await walkPage.getByRole('button', { name: 'Reset view', exact: true }).click();
  const keyTapBaselineZ = Number((await walkStage.getAttribute('data-walk-position')).split(',')[1]);
  await walkCanvas.press('ArrowUp');
  const tapZ = Number((await walkStage.getAttribute('data-walk-position')).split(',')[1]);
  assert.ok(tapZ < keyTapBaselineZ - 0.5, 'ArrowUp remains available after the pointer hold is released');
  await walkPage.getByRole('button', { name: 'Reset view', exact: true }).click();
  await walkCanvas.focus();
  const keyHoldBaselineZ = Number((await walkStage.getAttribute('data-walk-position')).split(',')[1]);
  await walkPage.keyboard.down('ArrowUp');
  await walkPage.waitForFunction(() => document.querySelector('[data-walk-move="forward"]').hasAttribute('data-walk-held'));
  // A single press moves 0.58 units. A hold must continue beyond that step.
  await walkPage.waitForFunction((before) => Number(document.querySelector('[data-walk-host]').getAttribute('data-walk-position').split(',')[1]) < before - 0.78, keyHoldBaselineZ, { timeout: 9000 });
  await walkPage.keyboard.up('ArrowUp');
  await walkPage.waitForFunction(() => !document.querySelector('[data-walk-move="forward"]').hasAttribute('data-walk-held'));
  const keyReleased = await walkStage.getAttribute('data-walk-position');
  await walkPage.waitForTimeout(150);
  assert.equal(await walkStage.getAttribute('data-walk-position'), keyReleased, 'Held keyboard movement stops on key release');
  await moving.close();

  const caseReview = await browser.newContext({ viewport: { width: 1280, height: 720 }, reducedMotion: 'reduce' });
  const casePage = await caseReview.newPage();
  const caseErrors = [];
  casePage.on('pageerror', error => caseErrors.push(error.message));
  casePage.on('console', message => {
    if (['error', 'warning'].includes(message.type())) caseErrors.push(message.text());
  });
  await casePage.goto(`${base}/pages/project-pico-2w-ee-lab-tool.html`, { waitUntil: 'networkidle' });
  await casePage.getByRole('link', { name: 'Explore this exhibit in 3D' }).click();
  await casePage.waitForURL(url => url.pathname.endsWith('/workshop/') && url.searchParams.get('bench') === 'pico');
  await casePage.locator('.stage[data-live] canvas').waitFor();
  await casePage.getByRole('heading', { name: 'Pico 2 W Bench Tool', exact: true }).waitFor();
  assert.equal(await casePage.locator('#exhibit-title').innerText(), 'Pico 2 W Bench Tool', 'The public case opens the matching live exhibit');
  const casePath = new URL(casePage.url());
  assert.ok(await casePage.locator('#exhibit-link').evaluate(link =>
    Boolean(link.compareDocumentPosition(document.querySelector('#exhibit-demo')) & Node.DOCUMENT_POSITION_FOLLOWING)),
  'The project evidence link precedes the interactive controls');
  await casePage.locator('.workshop-guide > summary').press('Enter');
  await casePage.getByRole('button', { name: /^Power systems Power quality/ }).press('Enter');
  const liveDetails = casePage.locator('.exhibit');
  await liveDetails.getByRole('heading', { name: 'Power Quality Lab', exact: true }).waitFor();
  assert.equal(await casePage.locator('[data-guide-name]').innerText(), 'Power systems · 1 of 3');
  await liveDetails.getByRole('button', { name: 'Sag', exact: true }).click();
  assert.ok(await liveDetails.getByText(/Voltage sag · 96 V RMS/).isVisible(), 'A guided stop uses the live instrument');
  await casePage.getByRole('button', { name: 'Next · Microgrid', exact: true }).click();
  await liveDetails.getByRole('heading', { name: 'Microgrid Controller', exact: true }).waitFor();
  const guidedUrl = new URL(casePage.url());
  assert.equal(guidedUrl.searchParams.get('bench'), 'microgrid');
  assert.equal(guidedUrl.searchParams.get('tour'), 'power');
  await casePage.goBack();
  await liveDetails.getByRole('heading', { name: 'Power Quality Lab', exact: true }).waitFor();
  await casePage.getByRole('button', { name: 'End tour', exact: true }).click();
  assert.ok(await casePage.locator('.guide-current').isHidden());
  assert.equal(new URL(casePage.url()).searchParams.get('bench'), 'quality', 'Ending a tour keeps the current bench');
  const legacyBase = new URL('../', casePath);
  await casePage.goto(new URL('?workshop=3d#station-pico', legacyBase).href);
  const caseStage = casePage.locator(host);
  try {
    await casePage.locator(`${host}[data-walk-ready="true"]`).waitFor();
  } catch (error) {
    const state = await casePage.evaluate(() => ({
      url: location.href,
      status: document.querySelector('[data-walk-status]')?.textContent.trim(),
      workshop: { ...document.querySelector('[data-workshop]')?.dataset },
      renderer: { ...document.querySelector('[data-walk-host]')?.dataset },
    }));
    throw new Error(`The Pico case did not open its 3D exhibit: ${JSON.stringify({ state, caseErrors })}`, { cause: error });
  }
  assert.equal(await caseStage.getAttribute('data-walk-station'), 'pico', 'The earlier direct link opens the exact archived 3D station');
  assert.ok(await casePage.locator('[data-pico-inspector]').isVisible(), 'The exact Pico station opens its inspector');
  const illustratedBench = casePage.locator('[data-pico-bench]:visible');
  await illustratedBench.locator('[data-pico-next]').click();
  assert.equal(await illustratedBench.locator('[data-pico-value="time"]').innerText(), '2.152 s');
  await casePage.locator('[data-walk-toggle-detail]').click();
  await casePage.waitForFunction(() => document.querySelector('[data-walk-host]').hidden);
  assert.equal(await casePage.locator('[data-room-brief="pico"]').isVisible(), true, 'The detail toggle returns to illustration while keeping Pico open');
  assert.equal(new URL(casePage.url()).hash, '#station-pico', 'Returning to illustration preserves the active project URL');
  assert.equal(new URL(casePage.url()).searchParams.get('workshop'), null);
  assert.equal(await casePage.locator('[data-workshop]').getAttribute('data-room-walk'), null);
  assert.ok(await illustratedBench.isVisible(), 'The illustrated Pico variant exposes the same measurement panel');
  assert.equal(await illustratedBench.locator('[data-pico-value="time"]').innerText(), '2.152 s', 'Switching room views keeps the current charge sample');
  await illustratedBench.locator('[data-pico-next]').click();
  assert.equal(await illustratedBench.locator('[data-pico-value="time"]').innerText(), '3.228 s', 'The fallback can advance the same model');
  await caseReview.close();

  const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const phone = await mobile.newPage();
  await phone.bringToFront();
  await phone.goto(`${base}/`);
  await enter(phone);
  const mobileStage = phone.locator(host);
  const mobileSpawn = await mobileStage.getAttribute('data-walk-position');
  await phone.locator('#walk-help').tap();
  assert.equal(await mobileStage.getAttribute('data-walk-traveling'), null, 'Movement help does not receive a floor target');
  assert.equal(await mobileStage.getAttribute('data-walk-position'), mobileSpawn);
  const phoneBounds = await phone.locator('[data-walk-canvas]').boundingBox();
  const phoneCamera = overviewCameraAt(phoneBounds, mobileSpawn);
  const phoneFloor = projectRoomPoint(new Vector3(0.54, 0.011, -2.95), phoneCamera, phoneBounds);
  assert.ok(await phone.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.hasAttribute('data-walk-canvas'), phoneFloor),
    'The projected mobile floor target is visible and unobstructed');
  await phone.touchscreen.tap(phoneFloor.x, phoneFloor.y);
  await phone.waitForFunction((before) => document.querySelector('[data-walk-host]').getAttribute('data-walk-position') !== before,
    mobileSpawn, { timeout: 8000 });
  await phone.waitForFunction(() => !document.querySelector('[data-walk-host]').hasAttribute('data-walk-traveling'));
  await phone.getByRole('button', { name: 'Reset view', exact: true }).click();
  const phoneScopeEntry = mobileStage.getByRole('link', { name: 'Try the oscilloscope', exact: true });
  assert.ok(await phoneScopeEntry.evaluate(link => {
    const hitbox = link.getBoundingClientRect();
    return hitbox.height >= 44 && hitbox.left >= 0 && hitbox.right <= window.innerWidth
      && document.elementFromPoint(hitbox.x + hitbox.width / 2, hitbox.y + hitbox.height / 2) === link;
  }), 'The scope entry is a clear phone touch target');
  await phoneScopeEntry.tap();
  await phone.waitForURL('**/#station-quality');
  await phone.getByRole('button', { name: /Back to workbench/ }).click();
  await phone.getByRole('button', { name: 'Reset view', exact: true }).click();
  const beforeTap = await mobileStage.getAttribute('data-walk-position');
  await phone.getByRole('button', { name: 'Walk forward', exact: true }).tap();
  assert.notEqual(await mobileStage.getAttribute('data-walk-position'), beforeTap);
  await phone.getByRole('button', { name: 'Reset view', exact: true }).click();
  const phoneForward = phone.getByRole('button', { name: 'Walk forward', exact: true });
  const phoneForwardBounds = await phoneForward.boundingBox();
  const touchX = phoneForwardBounds.x + phoneForwardBounds.width / 2;
  const touchY = phoneForwardBounds.y + phoneForwardBounds.height / 2;
  const cdp = await mobile.newCDPSession(phone);
  const beforeTouchHold = await mobileStage.getAttribute('data-walk-position');
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: touchX, y: touchY, id: 1, radiusX: 1, radiusY: 1, force: 1 }] });
  await phone.waitForFunction((before) => document.querySelector('[data-walk-host]').getAttribute('data-walk-position') !== before, beforeTouchHold);
  const touchStep = await mobileStage.getAttribute('data-walk-position');
  await phone.waitForFunction((step) => document.querySelector('[data-walk-host]').getAttribute('data-walk-position') !== step, touchStep, { timeout: 6000 });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  const touchReleased = await mobileStage.getAttribute('data-walk-position');
  await phone.waitForTimeout(150);
  assert.equal(await mobileStage.getAttribute('data-walk-position'), touchReleased, 'Held touch movement stops on release');
  await cdp.detach();
  const touchTargets = await mobileStage.locator('[data-walk-move]').evaluateAll(buttons => buttons.map(button => {
    const { width, height } = button.getBoundingClientRect();
    return Math.min(width, height);
  }));
  assert.deepEqual(touchTargets, [44, 44, 44, 44]);
  await phone.locator('[data-room-archive-index]').click();
  await phone.getByRole('link', { name: 'Open Pico 2 W on map' }).click();
  await phone.waitForURL('**/#station-pico');
  const phoneInspector = phone.locator('[data-pico-inspector]');
  assert.ok(await phoneInspector.isVisible(), 'The narrow 3D Pico station exposes its inspector');
  await checkCanvasAtHeader(phone, 'The live phone exhibit starts below the sticky header');
  const phonePanel = phone.locator('[data-room-panel]');
  assert.equal(await phonePanel.evaluate(node => getComputedStyle(node).overflowY), 'visible', 'A phone uses the document scroll for exhibit evidence');
  const pageAtExhibit = await phone.evaluate(() => scrollY);
  const evidenceBounds = await phonePanel.boundingBox();
  await phone.mouse.move(evidenceBounds.x + evidenceBounds.width * 0.5, evidenceBounds.y + 145);
  await phone.mouse.wheel(0, 410);
  await phone.waitForFunction(before => scrollY > before + 150, pageAtExhibit);
  assert.equal(await phonePanel.evaluate(node => node.scrollTop), 0, 'Scrolling on the evidence moves the page instead of an inner panel');
  const phoneSwitch = phoneInspector.locator('[data-pico-part="switch"]');
  await phoneSwitch.scrollIntoViewIfNeeded();
  const beforePart = await phone.evaluate(() => scrollY);
  await phoneSwitch.click();
  assert.equal(await mobileStage.getAttribute('data-walk-part'), 'switch', 'The narrow panel selection stays synced with the viewed part');
  assert.ok(await phone.evaluate(before => scrollY >= before - 2, beforePart), 'The part control does not rewind document scroll');
  await phone.locator('[data-room-archive-index]').tap();
  await phone.locator('[data-room-index-view="tours"]').tap();
  await phone.getByRole('link', { name: 'Start Power & controls tour' }).tap();
  await phone.getByRole('button', { name: 'Run Pico experiment' }).tap();
  const phoneChart = phone.locator('[data-lab-inline="pico"]');
  const phoneCursor = phoneChart.getByRole('slider', { name: 'RC sample cursor' });
  await phoneCursor.waitFor();
  for (let index = 0; index < 3; index += 1) await phone.keyboard.press('Tab');
  assert.ok(await phoneCursor.evaluate(control => control === document.activeElement), 'Keyboard focus can move into the inline phone chart');
  const beforeSample = await phone.evaluate(() => scrollY);
  await phone.keyboard.press('End');
  assert.equal(await phone.locator('[data-pico-value="time"]').innerText(), '3.228 s');
  assert.ok(await phone.evaluate(before => Math.abs(scrollY - before) < 3, beforeSample), 'Sampling in the phone chart stays at the current document position');
  await phone.getByRole('button', { name: /Back to workbench/ }).tap();
  await phone.setViewportSize({ width: 320, height: 740 });
  await phone.locator('[data-workshop]').getByRole('button', { name: 'Pause motion', exact: true }).tap();
  await phone.locator('[data-workshop]').getByRole('button', { name: 'Resume motion', exact: true }).waitFor();
  const narrowMove = await phone.getByRole('group', { name: 'Walk controls' }).boundingBox();
  const narrowDock = await phone.locator('.room-toolbar').boundingBox();
  assert.ok(narrowMove && narrowDock && narrowMove.y + narrowMove.height <= narrowDock.y,
    'Both control groups remain usable at 320 pixels when the longer Resume motion label is visible');
  const narrowPose = await mobileStage.getAttribute('data-walk-position');
  await phone.getByRole('button', { name: 'Walk forward', exact: true }).tap();
  assert.notEqual(await mobileStage.getAttribute('data-walk-position'), narrowPose, 'The smallest phone can still use its movement controls');
  await mobile.close();

  const blocked = await browser.newContext();
  await blocked.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (kind, ...options) {
      return /^webgl/.test(kind) ? null : original.call(this, kind, ...options);
    };
  });
  const fallback = await blocked.newPage();
  await fallback.goto(`${base}/`);
  const fallbackCover = fallback.locator('[data-kinetic-cover]');
  await fallbackCover.locator('img').waitFor();
  assert.equal(await fallbackCover.getAttribute('data-kinetic-motion'), 'off', 'WebGL failure switches off sphere motion');
  assert.ok(await fallbackCover.locator('canvas').isHidden(), 'WebGL failure leaves the authored sphere visible');
  await fallback.goto(`${base}/?workshop=3d#station-pico`);
  await fallback.getByText('The 3D workshop couldn’t open.', { exact: false }).waitFor();
  assert.equal(new URL(fallback.url()).searchParams.get('workshop'), null, 'The fallback URL matches the illustrated view');
  assert.ok(await fallback.locator(host).isHidden());
  assert.equal(await fallback.locator('[data-room-brief="pico"]').isVisible(), true, 'WebGL fallback preserves the exact Pico case view');
  assert.ok(await fallback.locator('[data-room-back]').isVisible(), 'The illustrated station retains its usable Back control');
  await fallback.locator('[data-pico-next]').click();
  assert.equal(await fallback.locator('[data-pico-value="time"]').innerText(), '2.152 s', 'The Pico model is usable without WebGL');
  await fallback.locator('[data-room-back]').click();
  await fallback.locator('[data-room-brief="pico"]').waitFor({ state: 'hidden' });
  assert.ok(await fallback.locator('.room-hotspot').first().isVisible(), 'The illustrated fallback remains navigable');
  assert.ok(await fallback.locator('[data-pico-inspector]').isHidden(), 'The illustrated fallback keeps the 3D-only Pico inspector hidden');
  await blocked.close();
  console.log('Walkable workshop: direct entry, history, canceled loading, floor travel, live Pico, Aries, CAN, and Trailhead controls, shared replay and tour state, phone framing and control reflow, lazy loading, axe, and illustrated fallback verified.');
} finally {
  await browser.close();
}
