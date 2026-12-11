import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import AxeBuilder from '@axe-core/playwright';
import { chromium } from 'playwright';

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

try {
  const desktop = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  const page = await desktop.newPage();
  page.on('request', (req) => visited.add(req.url()));
  await page.goto(`${base}/`, { waitUntil: 'networkidle' });
  assert.ok(![...visited].some(url => /workshop-walkthrough\.mjs|workshop-three\.mjs|workshop\.glb/.test(url)), '3D code and the model are lazy');

  const modelPromise = page.waitForResponse(`${base}/assets/models/workshop.glb`);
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
  const beforeTap = await mobileStage.getAttribute('data-walk-position');
  await phone.getByRole('button', { name: 'Walk forward', exact: true }).tap();
  assert.notEqual(await mobileStage.getAttribute('data-walk-position'), beforeTap);
  const touchTargets = await mobileStage.locator('[data-walk-move]').evaluateAll(buttons => buttons.map(button => {
    const { width, height } = button.getBoundingClientRect();
    return Math.min(width, height);
  }));
  assert.deepEqual(touchTargets, [44, 44, 44, 44]);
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
  await fallback.locator(toggle).click();
  await fallback.getByText('The 3D workshop couldn’t open.', { exact: false }).waitFor();
  assert.ok(await fallback.locator(host).isHidden());
  await fallback.locator('.room-hotspot[data-room-open="pico"]').press('Enter');
  await fallback.waitForURL('**/#station-pico');
  await blocked.close();
  console.log('Walkable workshop: local GLB, lazy loading, movement, turning, project entry and return, repeat activation, mobile controls, axe, and 2D fallback verified.');
} finally {
  await browser.close();
}
