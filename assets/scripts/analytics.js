(() => {
  "use strict";

  const { location, navigator } = window;
  if (document.documentElement?.dataset.workshopHandoff === 'true') return;
  let path = location.pathname?.replace(/^\/signal-and-self(?=\/)/, '') ?? '/';
  // The worksheet remains excluded even if this script is included by mistake.
  if (path === '/pages/digital-citizen-reflection.html') return;
  if (navigator?.globalPrivacyControl === true || navigator?.doNotTrack === '1' || window.doNotTrack === '1') return;

  if (location.hostname === 'mini34.github.io') {
    const beacon = document.createElement('script');
    beacon.type = 'module';
    beacon.src = 'https://static.cloudflareinsights.com/beacon.min.js';
    beacon.dataset.cfBeacon = JSON.stringify({ token: '6fc972b84b034bb681e0831799e3fbb7' });
    document.head.append(beacon);
  }

  const configuredEndpoint = document.currentScript?.dataset.endpoint;
  if (!configuredEndpoint) return;
  const endpoint = new URL(configuredEndpoint);
  if (endpoint.protocol !== 'https:' || endpoint.pathname !== '/v1/event') return;
  if (['/index.html', ''].includes(path)) path = '/';
  if (['/workshop', '/workshop/index.html'].includes(path)) path = '/workshop/';

  const query = new URLSearchParams(location.search);
  const tag = query.get('from')?.toLowerCase();
  const referralTags = ['linkedin', 'github', 'resume', 'email', 'job-application', 'qr'];
  const campaign = referralTags.includes(tag) ? tag : null;
  const previous = document.referrer ? new URL(document.referrer) : null;
  const internal = !!previous && previous.origin === location.origin;
  const referrer = !internal && ['https:', 'http:'].includes(previous?.protocol) ? previous.hostname : null;

  function record(action, exhibit = null) {
    void window.fetch(endpoint, {
      method: 'POST',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      keepalive: true,
      headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
      body: JSON.stringify({ action, path, campaign, referrer, internal, exhibit }),
    }).catch(() => {});
  }

  record('pageview');
  window.addEventListener('portfolio:engagement', ({ detail }) => {
    if (detail) record(detail.action, detail.exhibit);
  });
  document.addEventListener('click', event => {
    const download = event.target.closest?.('a[download]');
    if (!event.defaultPrevented && download && new URL(download.href).pathname.endsWith('/Mina_Soliman_Resume.pdf')) {
      record('resume-download');
    }
  });
})();
