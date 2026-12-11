import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import worker from './worker.mjs';

const SITE = 'https://portfolio.example';
const ENDPOINT = 'https://traffic.example';
const TOKEN = 'test-secret-with-more-than-thirty-two-characters';
const DAY = 86400;

function fixture(t) {
  const sql = new DatabaseSync(':memory:');
  t.after(() => sql.close());
  sql.exec(fs.readFileSync(new URL('./migrations/0001_traffic.sql', import.meta.url), 'utf8'));
  const db = {
    prepare(query) {
      const statement = sql.prepare(query);
      return {
        bind(...values) {
          return {
            run: async () => statement.run(...values),
            all: async () => ({ results: statement.all(...values) }),
          };
        },
      };
    },
    batch: statements => Promise.all(statements.map(statement => statement.all())),
  };
  const env = { TRAFFIC: db, RECORD_IP: 'true', PORTFOLIO_ORIGINS: SITE, ANALYTICS_ADMIN_TOKEN: TOKEN };
  return { sql, env };
}

function event(env, payload, { origin = SITE, cloudflare = true, headers = {} } = {}) {
  const request = new Request(ENDPOINT + '/v1/event', {
    method: 'POST',
    headers: {
      'Origin': origin, 'Content-Type': 'text/plain', 'CF-Connecting-IP': '198.51.100.17',
      'User-Agent': 'Mozilla/5.0 (iPhone; Mobile) AppleWebKit Safari/604.1', ...headers,
    },
    body: JSON.stringify(payload),
  });
  if (cloudflare) Object.defineProperty(request, 'cf', { value: { colo: 'YYZ', country: 'CA', region: 'Ontario' } });
  return worker.fetch(request, env);
}

function owner(env, path = '/v1/report', key = TOKEN) {
  return worker.fetch(new Request(ENDPOINT + path, { headers: { Authorization: 'Bearer ' + key } }), env);
}

test('records referral tags and hostnames, real workshop actions, and trusted edge metadata', async t => {
  const { env } = fixture(t);
  const results = await Promise.all([
    event(env, { action: 'pageview', path: '/', campaign: 'linkedin', referrer: 'l.linkedin.com' }),
    event(env, { action: 'pageview', path: '/workshop/', referrer: 'github.com' }),
    event(env, { action: 'exhibit', path: '/workshop/', exhibit: 'utwind', internal: true }),
    event(env, { action: 'resume-preview', path: '/workshop/', internal: true }),
    event(env, { action: 'resume-download', path: '/pages/resume.html', internal: true }),
  ]);
  for (const result of results) {
    assert.equal(result.status, 204);
    assert.equal(result.headers.get('Access-Control-Allow-Origin'), SITE);
  }
  const response = await owner(env);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('Cache-Control'), 'no-store');
  assert.equal(response.headers.get('Access-Control-Allow-Origin'), null);
  const data = await response.json();
  assert.deepEqual(data.overview, { views: 2, arrivals: 2, workshop: 1, exhibits: 1, resumes: 1, downloads: 1 });
  assert.deepEqual(data.sources, [{ source: 'github', count: 1 }, { source: 'linkedin', count: 1 }]);
  assert.deepEqual(data.exhibits, [{ exhibit: 'utwind', count: 1 }]);
  assert.equal(data.recent.length, 5);
  for (const row of data.recent) {
    assert.equal(row.ip, '198.51.100.17');
    assert.equal(row.country, 'CA');
    assert.equal(row.region, 'Ontario');
    assert.equal(row.browser, 'Safari');
    assert.equal(row.device, 'Mobile');
  }
});

test('ignores unwanted origins and private signals and accepts only supported event data', async t => {
  const { sql, env } = fixture(t);
  const home = { action: 'pageview', path: '/' };
  assert.equal((await event(env, home, { origin: 'https://other.example' })).status, 403);
  for (const headers of [{ 'Sec-GPC': '1' }, { DNT: '1' }, { 'User-Agent': 'LinkedInBot' }]) {
    assert.equal((await event(env, home, { headers })).status, 204);
  }
  for (const invalid of [
    { action: 'pageview', path: '/pages/digital-citizen-reflection.html' },
    { action: 'exhibit', path: '/', exhibit: 'utwind' },
    { action: 'exhibit', path: '/workshop/', exhibit: 'unknown' },
    { ...home, referrer: 'x'.repeat(900) },
  ]) assert.equal((await event(env, invalid)).status, 400);
  assert.equal(sql.prepare('SELECT COUNT(*) AS count FROM traffic').get().count, 0);

  const fake = { ...home, ip: '203.0.113.10', campaign: 'personal-name', referrer: 'https://example.org/private' };
  assert.equal((await event(env, fake, { cloudflare: false })).status, 204);
  const row = sql.prepare('SELECT source,referrer,ip,country FROM traffic').get();
  assert.deepEqual({ ...row }, { source: 'direct-or-unknown', referrer: null, ip: null, country: null });
  env.RECORD_IP = 'false';
  await event(env, home);
  assert.equal(sql.prepare('SELECT count(ip) AS count FROM traffic').get().count, 0);
});

test('requires the owner password and renders escaped details with no client scripts', async t => {
  const { sql, env } = fixture(t);
  sql.prepare(`INSERT INTO traffic (time,event,path,source,country,region,browser,device)
    VALUES (unixepoch(), 'pageview', '/', 'referral', 'CA', '<img src=x>', 'Safari', 'Mobile')`).run();
  assert.equal((await owner(env, '/v1/report', 'incorrect')).status, 401);
  assert.equal((await owner({ ...env, ANALYTICS_ADMIN_TOKEN: undefined })).status, 401);
  const unauthenticated = await worker.fetch(new Request(ENDPOINT + '/dashboard'), env);
  assert.equal(unauthenticated.status, 401);
  assert.match(unauthenticated.headers.get('WWW-Authenticate'), /^Basic /);
  const auth = Buffer.from('owner:' + TOKEN).toString('base64');
  const request = new Request(ENDPOINT + '/dashboard?days=7', { headers: { Authorization: 'Basic ' + auth } });
  const page = await worker.fetch(request, env);
  assert.equal(page.status, 200);
  assert.match(page.headers.get('Content-Security-Policy'), /frame-ancestors 'none'/);
  const html = await page.text();
  assert.match(html, /Portfolio traffic/);
  assert.match(html, /&lt;img src=x&gt;/);
  assert.doesNotMatch(html, /<img src=x>|<script/);
});

test('uses the platform rate limiter before writing a visitor record', async t => {
  const { env, sql } = fixture(t);
  env.TRAFFIC_LIMIT = { async limit({ key }) {
    assert.equal(key, '198.51.100.17');
    return { success: false };
  } };
  const result = await event(env, { action: 'pageview', path: '/' });
  assert.equal(result.status, 429);
  assert.equal(sql.prepare('SELECT count(*) AS count FROM traffic').get().count, 0);
});

test('keeps seven days of active IPs and ninety days of traffic', async t => {
  const { sql, env } = fixture(t);
  const now = Math.floor(Date.now() / 1000);
  for (const days of [2, 8, 92]) {
    sql.prepare(`INSERT INTO traffic (time,event,path,source,browser,device,ip)
      VALUES (?, 'pageview', '/', 'github', 'Chrome', 'Desktop', '2001:db8::1')`).run(now - days * DAY);
  }
  await worker.scheduled({ scheduledTime: now * 1000 }, env);
  const rows = sql.prepare('SELECT ip FROM traffic ORDER BY time DESC').all();
  assert.deepEqual(rows.map(row => row.ip), ['2001:db8::1', null]);
  const { overview, recent } = await (await owner(env, '/v1/report?days=90')).json();
  assert.equal(overview.views, 2);
  assert.equal(recent.length, 1);
});
