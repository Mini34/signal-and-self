import { timingSafeEqual, createHash } from 'node:crypto';
import { Buffer } from 'node:buffer';
import { isIP } from 'node:net';
import { renderReport } from './report.mjs';

const DAY = 86400;
const IP_DAYS = 7;
const EVENT_DAYS = 90;
const MAX_BODY = 768;
const REFERRAL_TAGS = new Set(['linkedin', 'github', 'resume', 'email', 'job-application', 'qr']);
const EXHIBITS = new Set(['aries', 'can', 'microgrid', 'pico', 'quality', 'safespool', 'trailhead', 'utek', 'utwind']);
const PUBLIC_PATHS = new Set([
  '/',
  '/workshop/',
  '/pages/engineering-demo.html',
  '/pages/field-notes.html',
  '/pages/insights.html',
  '/pages/initiatives.html',
  '/pages/journey.html',
  '/pages/privacy.html',
  '/pages/profile.html',
  '/pages/project-can-bus-anomaly-lab.html',
  '/pages/project-microgrid-controller-sim.html',
  '/pages/project-pico-2w-ee-lab-tool.html',
  '/pages/project-power-quality-lab.html',
  '/pages/project-spartan-apex-aries.html',
  '/pages/project-trailhead-support-api.html',
  '/pages/resume.html',
]);

const BASE_HEADERS = {
  'Cache-Control': 'no-store',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'X-Robots-Tag': 'noindex, nofollow',
};

function seconds() {
  return Math.floor(Date.now() / 1000);
}

function response(status, body = null, headers = {}) {
  return new Response(body, { status, headers: { ...BASE_HEADERS, ...headers } });
}

function originList(env) {
  return (env.PORTFOLIO_ORIGINS ?? '').split(',').map(origin => origin.trim()).filter(Boolean);
}

function cleanHostname(value) {
  return typeof value === 'string' && value.length <= 253 &&
    /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{1,62}$/i.test(value)
    ? value.toLowerCase() : null;
}

function sourceFor(referrer, campaign, internal) {
  if (REFERRAL_TAGS.has(campaign)) return campaign;
  if (internal) return 'portfolio';
  if (!referrer) return 'direct-or-unknown';
  if (/(^|\.)linkedin\.com$|^lnkd\.in$/.test(referrer)) return 'linkedin';
  if (/(^|\.)github\.com$|(^|\.)github\.io$/.test(referrer)) return 'github';
  if (/(^|\.)google\.(com|ca|co\.uk)$|(^|\.)(bing|duckduckgo)\.com$/.test(referrer)) return 'search';
  return 'referral';
}

function describeClient(request, ua) {
  const browser = [
    [/Edg[AiOS]*\//i, 'Edge'],
    [/OPR\/|Opera/i, 'Opera'],
    [/Firefox\/|FxiOS\//i, 'Firefox'],
    [/Chrome\/|CriOS\//i, 'Chrome'],
    [/Safari\//i, 'Safari'],
  ].find(([pattern]) => pattern.test(ua))?.[1] ?? 'Other';
  const device = /iPad|Tablet/i.test(ua) || (/Android/i.test(ua) && !/Mobile/i.test(ua)) ? 'Tablet'
    : /Mobile|iPhone/i.test(ua) || request.headers.get('Sec-CH-UA-Mobile') === '?1' ? 'Mobile'
    : ua ? 'Desktop' : 'Unknown';
  return { browser, device };
}

async function readEvent(request) {
  if (!request.headers.get('Content-Type')?.toLowerCase().startsWith('text/plain') ||
      Number(request.headers.get('Content-Length')) > MAX_BODY || !request.body) return null;
  const reader = request.body.getReader();
  const buffer = new Uint8Array(MAX_BODY);
  let length = 0;
  for (;;) {
    const chunk = await reader.read();
    if (chunk.done) break;
    if (length + chunk.value.length > MAX_BODY) {
      await reader.cancel();
      return null;
    }
    buffer.set(chunk.value, length);
    length += chunk.value.length;
  }
  try {
    const event = JSON.parse(new TextDecoder().decode(buffer.subarray(0, length)));
    return event && typeof event === 'object' && !Array.isArray(event) ? event : null;
  } catch {
    return null;
  }
}

async function collect(request, env) {
  const origin = request.headers.get('Origin');
  const origins = originList(env);
  if (!origins.includes(origin)) return response(403);
  const headers = { 'Access-Control-Allow-Origin': origin, 'Vary': 'Origin' };
  if (request.headers.get('Sec-GPC') === '1' || request.headers.get('DNT') === '1') {
    return response(204, null, headers);
  }

  const ua = request.headers.get('User-Agent')?.slice(0, 512) ?? '';
  if (/bot\b|crawler|spider|preview|headless/i.test(ua)) return response(204, null, headers);
  const data = await readEvent(request);
  if (!data || !PUBLIC_PATHS.has(data.path)) return response(400, null, headers);
  const { action, path } = data;
  const exhibit = action === 'exhibit' && EXHIBITS.has(data.exhibit) ? data.exhibit : null;
  const workshopAction = path === '/workshop/' && (exhibit !== null || action === 'resume-preview');
  const resumeDownload = action === 'resume-download' && ['/workshop/', '/pages/resume.html', '/'].includes(path);
  if (action !== 'pageview' && !workshopAction && !resumeDownload) return response(400, null, headers);

  const referrer = cleanHostname(data.referrer);
  const internal = origins.some(value => new URL(value).hostname === referrer) || data.internal === true;
  const source = sourceFor(referrer, data.campaign, internal);
  const { browser, device } = describeClient(request, ua);
  // Edge metadata is populated by Cloudflare. Never accept an IP from the event body.
  const cf = request.cf ?? {};
  const country = /^[A-Z]{2}$/.test(cf.country ?? '') && cf.country !== 'XX' ? cf.country : null;
  const region = typeof cf.region === 'string' && cf.region.length <= 80 ? cf.region : null;
  const ipHeader = request.headers.get('CF-Connecting-IP');
  const edgeAddress = cf.colo && ipHeader && isIP(ipHeader) ? ipHeader : null;
  try {
    if (edgeAddress && env.TRAFFIC_LIMIT) {
      const { success } = await env.TRAFFIC_LIMIT.limit({ key: edgeAddress });
      if (!success) return response(429, null, headers);
    }
    const ip = env.RECORD_IP === 'true' ? edgeAddress : null;
    await env.TRAFFIC.prepare(
      'INSERT INTO traffic (time,event,path,exhibit,source,referrer,country,region,browser,device,ip) VALUES (?,?,?,?,?,?,?,?,?,?,?)'
    ).bind(seconds(), action, path, exhibit, source, internal ? null : referrer, country, region, browser, device, ip).run();
    return response(204, null, headers);
  } catch {
    return response(503, null, headers);
  }
}

function authorized(request, env) {
  const expected = env.ANALYTICS_ADMIN_TOKEN;
  if (typeof expected !== 'string' || expected.length < 32) return false;
  const auth = request.headers.get('Authorization') ?? '';
  if (auth.length > 512) return false;
  let offered = '';
  if (auth.startsWith('Bearer ')) offered = auth.slice(7);
  if (auth.startsWith('Basic ')) {
    const value = Buffer.from(auth.slice(6), 'base64').toString();
    if (value.startsWith('owner:')) offered = value.slice(6);
  }
  return timingSafeEqual(createHash('sha256').update(offered).digest(), createHash('sha256').update(expected).digest());
}

async function report(request, env, url) {
  if (!authorized(request, env)) {
    const headers = url.pathname === '/dashboard'
      ? { 'WWW-Authenticate': 'Basic realm="Portfolio traffic", charset="UTF-8"' } : {};
    return response(401, 'Owner sign-in required.', headers);
  }

  const now = seconds();
  const days = [7, 30, EVENT_DAYS].find(value => String(value) === url.searchParams.get('days')) ?? 30;
  const since = now - days * DAY;
  const table = (sql, cutoff = since) => env.TRAFFIC.prepare(sql).bind(cutoff);
  const [overview, sources, referrals, places, pages, exhibits, recent] = await env.TRAFFIC.batch([
    table(`SELECT
      COUNT(*) FILTER (WHERE event='pageview') AS views,
      COUNT(*) FILTER (WHERE event='pageview' AND source<>'portfolio') AS arrivals,
      COUNT(*) FILTER (WHERE event='pageview' AND path='/workshop/') AS workshop,
      COUNT(*) FILTER (WHERE event='exhibit') AS exhibits,
      COUNT(*) FILTER (WHERE event='resume-preview' OR (event='pageview' AND path='/pages/resume.html')) AS resumes,
      COUNT(*) FILTER (WHERE event='resume-download') AS downloads
      FROM traffic WHERE time>=?`),
    table("SELECT source, count(*) AS count FROM traffic WHERE time>=? AND event='pageview' AND source<>'portfolio' GROUP BY source ORDER BY count DESC,source"),
    table("SELECT referrer, count(*) AS count FROM traffic WHERE time>=? AND event='pageview' AND referrer IS NOT NULL GROUP BY referrer ORDER BY count DESC,referrer LIMIT 15"),
    table("SELECT country,region, count(*) AS count FROM traffic WHERE time>=? AND event='pageview' AND country IS NOT NULL GROUP BY country,region ORDER BY count DESC,country LIMIT 15"),
    table("SELECT path, count(*) AS count FROM traffic WHERE time>=? AND event='pageview' GROUP BY path ORDER BY count DESC,path"),
    table("SELECT exhibit, count(*) AS count FROM traffic WHERE time>=? AND event='exhibit' GROUP BY exhibit ORDER BY count DESC,exhibit"),
    table('SELECT time,event,path,exhibit,source,referrer,country,region,browser,device,ip FROM traffic WHERE time>=? ORDER BY time DESC,id DESC LIMIT 100', now - IP_DAYS * DAY),
  ]);
  const data = {
    days, overview: overview.results[0], sources: sources.results, referrals: referrals.results,
    places: places.results, pages: pages.results, exhibits: exhibits.results, recent: recent.results,
  };
  if (url.pathname === '/v1/report') {
    return response(200, JSON.stringify(data), { 'Content-Type': 'application/json; charset=utf-8' });
  }
  return response(200, renderReport(data), {
    'Content-Type': 'text/html; charset=utf-8',
    'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/v1/event' && request.method === 'POST') return collect(request, env);
    if (['/dashboard', '/v1/report'].includes(url.pathname) && request.method === 'GET') {
      try {
        return await report(request, env, url);
      } catch {
        return response(503, 'Traffic report temporarily unavailable.');
      }
    }
    return response(404);
  },
  async scheduled(event, env) {
    const now = Math.floor(event.scheduledTime / 1000);
    await env.TRAFFIC.batch([
      env.TRAFFIC.prepare('DELETE FROM traffic WHERE time<?').bind(now - EVENT_DAYS * DAY),
      env.TRAFFIC.prepare('UPDATE traffic SET ip=NULL WHERE time<? AND ip IS NOT NULL').bind(now - IP_DAYS * DAY),
    ]);
  },
};
