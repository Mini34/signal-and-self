const LABELS = {
  linkedin: 'LinkedIn',
  github: 'GitHub',
  resume: 'Résumé link',
  email: 'Email link',
  'job-application': 'Application link',
  qr: 'QR code',
  portfolio: 'Portfolio navigation',
  'direct-or-unknown': 'Direct or unknown',
  search: 'Search',
  referral: 'Other referral',
  pageview: 'Page view',
  exhibit: 'Exhibit opened',
  'resume-preview': 'Résumé preview',
  'resume-download': 'Résumé download requested',
};
const EXHIBIT_TITLES = {
  aries: 'Aries', can: 'CAN Bus', microgrid: 'Microgrid', pico: 'Pico 2 W',
  quality: 'Power Quality', safespool: 'SafeSpool', trailhead: 'Trailhead', utek: 'UTEK', utwind: 'UT Wind',
};

const encode = value => String(value ?? '—').replace(/[&<>"']/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[character]);
const label = value => LABELS[value] ?? value;
const title = value => EXHIBIT_TITLES[value] ?? value;
const place = row => row.country ? [row.region, row.country].filter(Boolean).join(', ') : null;
const formatTime = new Intl.DateTimeFormat('en-CA', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Toronto' });
const formatNumber = new Intl.NumberFormat('en-CA');

function breakdown(heading, rows, value) {
  const items = rows.map(row => `<li><span>${encode(value(row))}</span><strong>${formatNumber.format(row.count)}</strong></li>`).join('');
  return `<section class="panel"><h2>${heading}</h2>${items ? `<ul>${items}</ul>` : '<p>No activity in this period.</p>'}</section>`;
}

export function renderReport({ days, overview, sources, referrals, places, pages, exhibits, recent }) {
  const summary = [
    ['Page views', overview.views], ['Arrivals', overview.arrivals], ['Workshop views', overview.workshop],
    ['Exhibits opened', overview.exhibits], ['Résumé views', overview.resumes], ['Download requests', overview.downloads],
  ].map(([name, count]) => `<div class="stat"><dt>${name}</dt><dd>${formatNumber.format(count)}</dd></div>`).join('');
  const ranges = [7, 30, 90].map(range => `<a href="?days=${range}"${range === days ? ' aria-current="page"' : ''}>${range} days</a>`).join('');
  const recentRows = recent.map(row => {
    const values = [
      formatTime.format(row.time * 1000), label(row.event), title(row.exhibit) ?? row.path, label(row.source),
      place(row), [row.device, row.browser].join(' · '), row.ip,
    ];
    return `<tr>${values.map(value => `<td>${encode(value)}</td>`).join('')}</tr>`;
  }).join('');
  const cells = ['Toronto time', 'Activity', 'Page or exhibit', 'Source', 'Approximate location', 'Device and browser', 'IP address'];
  const activity = recentRows
    ? `<div class="table"><table><thead><tr>${cells.map(cell => `<th scope="col">${cell}</th>`).join('')}</tr></thead><tbody>${recentRows}</tbody></table></div>`
    : '<p>No activity in the past seven days.</p>';

  return `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Portfolio traffic</title>
<style>
:root { color-scheme: light; font: 16px/1.5 system-ui, sans-serif; color: #1e2f29; background: #f3f4ee }
body { margin: 0; padding: clamp(18px, 5vw, 56px) }
main { max-width: 1280px; margin: auto }
header { display: flex; align-items: end; justify-content: space-between; gap: 20px; flex-wrap: wrap }
h1 { margin: 0; font: 500 clamp(2.5rem, 6vw, 4rem)/1.1 Georgia, serif; letter-spacing: -.045em }
h2 { font-size: 1.1rem; margin: 0 0 12px }
p { color: #42564d; margin: 8px 0 0 }
nav { display: flex; gap: 6px; border: 1px solid #cad4cb; border-radius: 9px; padding: 4px }
nav a { color: #26483a; padding: 6px 11px; border-radius: 6px; text-decoration: none }
nav a[aria-current] { background: #204637; color: #fff }
dl, .details { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(180px, 100%), 1fr)); gap: 12px; margin: 24px 0 }
.details { grid-template-columns: repeat(auto-fit, minmax(min(225px, 100%), 1fr)) }
.stat, .panel { background: #fff; padding: 16px; border: 1px solid #dce4dd; border-radius: 12px; min-width: 0 }
.stat dd { margin: 0; font-size: 2rem; font-weight: 650 }
.stat dt { color: #42564d }
.panel ul { margin: 0; padding: 0; list-style: none }
.panel li { display: flex; justify-content: space-between; gap: 12px; padding: 7px 0; border-bottom: 1px solid #e6ebe6; overflow-wrap: anywhere }
.panel li:last-child { border-bottom: 0 }
.table { overflow: auto; margin-top: 12px }
table { border-collapse: collapse; width: 100%; font-size: .87rem }
th, td { text-align: left; padding: 9px 11px; border-bottom: 1px solid #e6ebe6; overflow-wrap: anywhere }
th { white-space: nowrap }
</style></head>
<body><main>
<header><div><h1>Portfolio traffic</h1><p>Arrivals count page views with an external, tagged, or unknown source.</p></div>
<nav aria-label="Reporting period">${ranges}</nav></header>
<dl>${summary}</dl>
<div class="details">
${breakdown('How visitors arrived', sources, row => label(row.source))}
${breakdown('Referring sites', referrals, row => row.referrer)}
${breakdown('Approximate locations', places, place)}
${breakdown('Page views', pages, row => row.path)}
${breakdown('Exhibit opens', exhibits, row => title(row.exhibit))}
</div>
<section class="panel"><h2>Recent activity</h2><p>Up to 100 events from the past seven days. IP addresses may refer to a shared network or VPN.</p>${activity}</section>
</main></body>
</html>`;
}
