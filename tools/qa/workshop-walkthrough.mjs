import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import AxeBuilder from '@axe-core/playwright';
import { chromium } from 'playwright';
import { PerspectiveCamera, Vector3 } from '../../assets/vendor/workshop-three.mjs';

const base = (process.env.SITE_URL || 'http://127.0.0.1:8000').replace(/\/$/, '');
const browser = await chromium.launch({
  ...(process.env.QA_BROWSER === 'chromium' ? {} : { channel: 'chrome' }),
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const visited = new Set();
const host = '[data-walk-host]';
const toggle = '[data-walk-toggle]';

async function enter(page) {
  await page.locator(toggle).click();
  await page.locator(`${host}[data-walk-ready="true"]`).waitFor();
  await page.waitForFunction(() => document.querySelector('[data-workshop]').dataset.roomWalk === 'true');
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

try {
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
  const entry = page.getByRole('link', { name: 'Enter 3D workshop' });
  const openingBeforeEntry = await page.locator('[data-pico-opening]').elementHandle();
  await entry.click();
  await page.waitForURL(url => url.searchParams.get('workshop') === '3d' && url.hash === '#workbench');
  await page.locator(`${host}[data-walk-ready="true"]`).waitFor();
  assert.equal(await page.locator('[data-workshop]').getAttribute('data-room-walk'), 'true', 'The hero link opens the 3D workshop');
  assert.ok(await openingBeforeEntry.evaluate(node => node.isConnected), 'Hero entry keeps the same document');
  await openingBeforeEntry.dispose();
  await page.goBack();
  await page.waitForURL(url => url.searchParams.get('workshop') !== '3d' && url.hash !== '#workbench');
  await page.locator(`${host}[data-walk-ready="true"]`).waitFor({ state: 'hidden' });
  assert.equal(await page.locator('[data-workshop]').getAttribute('data-room-walk'), null, 'Back releases the hero-scoped 3D view');
  await page.goForward();
  await page.waitForURL(url => url.searchParams.get('workshop') === '3d' && url.hash === '#workbench');
  await page.locator(`${host}[data-walk-ready="true"]`).waitFor();
  assert.equal(await page.locator('[data-workshop]').getAttribute('data-room-walk'), 'true', 'Forward reopens the hero-scoped 3D view');
  await page.getByRole('button', { name: 'Return to illustrated view' }).click();
  await page.waitForURL(url => url.searchParams.get('workshop') !== '3d');
  assert.equal(await page.locator('[data-workshop]').getAttribute('data-room-walk'), null, 'Exiting the requested hero view clears its URL scope');
  await enter(page);
  const model = await modelPromise;
  assert.equal(model.status(), 200);
  const modelFile = await readFile(new URL('../../assets/models/workshop.glb', import.meta.url));
  assert.equal(modelFile.toString('ascii', 0, 4), 'glTF');
  const canvas = page.locator('[data-walk-canvas]');
  assert.ok(await canvas.evaluate(node => node.width >= 500 && node.height >= 500 && node === document.activeElement));
  const stage = page.locator(host);
  const spawn = await stage.getAttribute('data-walk-position');
  await page.getByRole('button', { name: 'Hide labels', exact: true }).click();
  const equipmentBounds = await canvas.boundingBox();
  const scale = equipmentBounds.height / (2 * Math.tan(28 * Math.PI / 180));
  const depth = 3.4 + 4.63;
  const screenX = equipmentBounds.x + equipmentBounds.width / 2 - 1.5 * scale / depth;
  const screenY = equipmentBounds.y + equipmentBounds.height / 2 - (1.88 - 1.62) * scale / depth;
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
  await page.locator('#site-nav [data-room-index-toggle]').click();
  await page.getByRole('link', { name: 'Open Aries on map' }).click();
  await page.waitForURL('**/#station-aries');
  const ariesPitch = Number((await stage.getAttribute('data-walk-position')).split(',')[3]);
  assert.ok(ariesPitch < -.2, 'The camera looks down at the floor-level Aries robot');
  await page.getByRole('button', { name: /Back to workbench/ }).click();
  assert.equal(await stage.getAttribute('data-walk-position'), looked, 'Back restores the full viewpoint');
  await page.locator('.room-identity [data-room-tour-picker-toggle]').click();
  await page.getByRole('link', { name: 'Start Technical operations tour' }).click();
  await page.waitForURL('**/?tour=operations#station-trailhead');
  assert.equal(await stage.getAttribute('data-walk-station'), 'trailhead');
  await page.locator('[data-room-tour-step]:visible').getByRole('link', { name: /Next · Microgrid/ }).click();
  await page.waitForURL('**/?tour=operations#station-microgrid');
  assert.equal(await stage.getAttribute('data-walk-station'), 'microgrid');
  await page.getByRole('button', { name: /Back to workbench/ }).click();
  assert.equal(await stage.getAttribute('data-walk-position'), looked, 'A guided route preserves the walking viewpoint on return');

  await page.locator('#site-nav [data-room-index-toggle]').click();
  await page.getByRole('link', { name: 'Open Pico 2 W on map' }).click();
  await page.waitForURL('**/#station-pico');
  const picoInspector = page.locator('[data-pico-inspector]');
  assert.ok(await picoInspector.isVisible(), 'The 3D Pico station exposes its component inspector');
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
  const anchors = glbNodeWorldPositions(modelFile, ['Approach_pico', 'Focus_pico', 'PicoPart_controller']);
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
  await page.getByRole('button', { name: /Back to workbench/ }).click();
  assert.equal(await stage.getAttribute('data-walk-position'), looked, 'Leaving Pico restores the exact walking pose');
  assert.equal(await stage.getAttribute('data-walk-part'), null, 'Leaving Pico clears the selected component');
  assert.ok(await picoInspector.isHidden(), 'The component inspector closes after leaving Pico');

  const casePage = await desktop.newPage();
  await casePage.goto(`${base}/pages/project-pico-2w-ee-lab-tool.html`, { waitUntil: 'networkidle' });
  await casePage.getByRole('link', { name: 'Explore this exhibit in 3D' }).click();
  await casePage.waitForURL(url => url.searchParams.get('workshop') === '3d' && url.hash === '#station-pico');
  const caseStage = casePage.locator(host);
  await casePage.locator(`${host}[data-walk-ready="true"]`).waitFor();
  assert.equal(await caseStage.getAttribute('data-walk-station'), 'pico', 'The direct Pico case link opens the exact 3D station');
  assert.ok(await casePage.locator('[data-pico-inspector]').isVisible(), 'The exact Pico station opens its inspector');
  await casePage.locator('[data-walk-toggle-detail]').click();
  await casePage.waitForFunction(() => document.querySelector('[data-walk-host]').hidden);
  assert.equal(await casePage.locator('[data-room-brief="pico"]').isVisible(), true, 'The detail toggle returns to illustration while keeping Pico open');
  assert.equal(new URL(casePage.url()).hash, '#station-pico', 'Returning to illustration preserves the active project URL');
  assert.equal(new URL(casePage.url()).searchParams.get('workshop'), null);
  assert.equal(await casePage.locator('[data-workshop]').getAttribute('data-room-walk'), null);
  await casePage.close();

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

  await page.locator('#site-nav [data-room-index-toggle]').click();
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

  await page.locator('#site-nav [data-room-index-toggle]').click();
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

  const moving = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'no-preference' });
  const walkPage = await moving.newPage();
  await walkPage.goto(`${base}/`, { waitUntil: 'networkidle' });
  await enter(walkPage);
  const walkStage = walkPage.locator(host);
  const walkCanvas = walkPage.locator('[data-walk-canvas]');
  const walkBounds = await walkCanvas.boundingBox();
  const walkFloor = { x: walkBounds.x + walkBounds.width / 2, y: walkBounds.y + walkBounds.height * 0.8 };
  const initialPose = await walkStage.getAttribute('data-walk-position');
  await walkPage.mouse.click(walkFloor.x, walkBounds.y + walkBounds.height * 0.26);
  assert.equal(await walkStage.getAttribute('data-walk-position'), initialPose, 'Clicking the ceiling leaves the visitor in place');
  await walkPage.mouse.move(walkFloor.x, walkFloor.y);
  assert.equal(await walkStage.getAttribute('data-walk-floor'), 'true', 'The normal-motion floor target is available');
  await walkPage.mouse.click(walkFloor.x, walkFloor.y);
  await walkPage.waitForFunction(() => document.querySelector('[data-walk-host]').hasAttribute('data-walk-traveling'));
  await walkPage.waitForFunction((before) => {
    const host = document.querySelector('[data-walk-host]');
    return host?.hasAttribute('data-walk-traveling') && host.getAttribute('data-walk-position') !== before;
  }, initialPose);
  const inFlight = await walkStage.getAttribute('data-walk-position');
  assert.notEqual(inFlight, initialPose, 'Floor travel starts interpolating');
  await walkPage.waitForFunction(() => !document.querySelector('[data-walk-host]').hasAttribute('data-walk-traveling'), null, { timeout: 4000 });
  const arrived = await walkStage.getAttribute('data-walk-position');
  assert.notEqual(arrived, inFlight, 'Floor travel continues beyond its first interpolated position');
  assert.notEqual(arrived, initialPose, 'Floor travel reaches a new position');

  await walkPage.getByRole('button', { name: 'Reset view', exact: true }).click();
  await walkPage.mouse.click(walkFloor.x, walkFloor.y);
  assert.equal(await walkStage.getAttribute('data-walk-traveling'), 'true');
  await walkPage.keyboard.press('Escape');
  assert.equal(await walkStage.getAttribute('data-walk-traveling'), null, 'Escape cancels the floor route');

  const walkToggle = walkPage.getByRole('button', { name: 'Walk forward', exact: true });
  await walkPage.bringToFront();
  await walkPage.getByRole('button', { name: 'Reset view', exact: true }).click();
  const beforeHoldZ = Number((await walkStage.getAttribute('data-walk-position')).split(',')[1]);
  await walkToggle.hover();
  await walkPage.mouse.down();
  await walkPage.waitForFunction(() => document.querySelector('[data-walk-move="forward"]').hasAttribute('data-walk-held'));
  await walkPage.waitForFunction((before) => Number(document.querySelector('[data-walk-host]').getAttribute('data-walk-position').split(',')[1]) < before - 0.78, beforeHoldZ, { timeout: 5000 });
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
  await walkPage.keyboard.down('ArrowUp');
  await walkPage.waitForFunction(() => document.querySelector('[data-walk-move="forward"]').hasAttribute('data-walk-held'));
  await walkPage.waitForFunction((tap) => Number(document.querySelector('[data-walk-host]').getAttribute('data-walk-position').split(',')[1]) < tap - 0.02, tapZ, { timeout: 5000 });
  await walkPage.keyboard.up('ArrowUp');
  await walkPage.waitForFunction(() => !document.querySelector('[data-walk-move="forward"]').hasAttribute('data-walk-held'));
  const keyReleased = await walkStage.getAttribute('data-walk-position');
  await walkPage.waitForTimeout(150);
  assert.equal(await walkStage.getAttribute('data-walk-position'), keyReleased, 'Held keyboard movement stops on key release');
  await moving.close();

  const accessible = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  assert.deepEqual(accessible.violations.map(item => ({ id: item.id, targets: item.nodes.map(node => node.target) })), []);
  await page.getByRole('button', { name: 'Return to illustrated view' }).click();
  assert.ok(await stage.isHidden());
  assert.ok(await page.locator('.room-hotspot').first().isVisible());
  await enter(page);
  await canvas.press('ArrowUp');
  assert.equal(await stage.getAttribute('data-walk-position'), walked, 'Reentering 3D leaves only one movement handler');
  await desktop.close();

  const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const phone = await mobile.newPage();
  await phone.goto(`${base}/`);
  await enter(phone);
  const mobileStage = phone.locator(host);
  const phoneCanvas = await phone.locator('[data-walk-canvas]').boundingBox();
  const mobileSpawn = await mobileStage.getAttribute('data-walk-position');
  await phone.locator('#walk-help').tap();
  assert.equal(await mobileStage.getAttribute('data-walk-traveling'), null, 'Movement help does not receive a floor target');
  assert.equal(await mobileStage.getAttribute('data-walk-position'), mobileSpawn);
  await phone.touchscreen.tap(phoneCanvas.x + phoneCanvas.width * 0.24, phoneCanvas.y + phoneCanvas.height * 0.76);
  await phone.waitForFunction((before) => document.querySelector('[data-walk-host]').getAttribute('data-walk-position') !== before, mobileSpawn);
  await phone.waitForFunction(() => !document.querySelector('[data-walk-host]').hasAttribute('data-walk-traveling'));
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
  await phone.waitForFunction((step) => document.querySelector('[data-walk-host]').getAttribute('data-walk-position') !== step, touchStep, { timeout: 2000 });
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
  await phone.locator('.room-mobile-index').click();
  await phone.getByRole('link', { name: 'Open Pico 2 W on map' }).click();
  await phone.waitForURL('**/#station-pico');
  const phoneInspector = phone.locator('[data-pico-inspector]');
  assert.ok(await phoneInspector.isVisible(), 'The narrow 3D Pico station exposes its inspector');
  await phone.evaluate(() => window.scrollBy(0, 240));
  await phoneInspector.locator('[data-pico-part="switch"]').click();
  assert.equal(await mobileStage.getAttribute('data-walk-part'), 'switch', 'The narrow panel selection stays synced with the viewed part');
  const phoneSceneLayout = await phone.evaluate(() => ({
    headerBottom: document.querySelector('.site-header-wrap').getBoundingClientRect().bottom,
    canvasTop: document.querySelector('[data-walk-canvas]').getBoundingClientRect().top,
  }));
  assert.ok(
    Math.abs(phoneSceneLayout.canvasTop - phoneSceneLayout.headerBottom) <= 1,
    'Selecting a phone-panel part frames the scene immediately below the sticky header',
  );
  await mobile.close();

  const blocked = await browser.newContext();
  await blocked.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (kind, ...options) {
      return /^webgl/.test(kind) ? null : original.call(this, kind, ...options);
    };
  });
  const fallback = await blocked.newPage();
  await fallback.goto(`${base}/pages/project-pico-2w-ee-lab-tool.html`);
  await fallback.getByRole('link', { name: 'Explore this exhibit in 3D' }).click();
  await fallback.waitForURL(url => url.hash === '#station-pico');
  await fallback.getByText('The 3D workshop couldn’t open.', { exact: false }).waitFor();
  assert.equal(new URL(fallback.url()).searchParams.get('workshop'), null, 'The fallback URL matches the illustrated view');
  assert.ok(await fallback.locator(host).isHidden());
  assert.equal(await fallback.locator('[data-room-brief="pico"]').isVisible(), true, 'WebGL fallback preserves the exact Pico case view');
  assert.ok(await fallback.locator('[data-room-back]').isVisible(), 'The illustrated station retains its usable Back control');
  await fallback.locator('[data-room-back]').click();
  await fallback.locator('[data-room-brief="pico"]').waitFor({ state: 'hidden' });
  assert.ok(await fallback.locator('.room-hotspot').first().isVisible(), 'The illustrated fallback remains navigable');
  assert.ok(await fallback.locator('[data-pico-inspector]').isHidden(), 'The illustrated fallback keeps the 3D-only Pico inspector hidden');
  await blocked.close();
  console.log('Walkable workshop: direct entry, history, canceled loading, floor travel, Pico parts, phone framing, live instruments, inline tour synchronization, lazy loading, axe, and illustrated fallback verified.');
} finally {
  await browser.close();
}
