"""Package only public website files for GitHub Pages (no test tooling or reports)."""
from pathlib import Path
from html import escape
from os import environ
from shutil import copy2, copytree
from urllib.parse import urlsplit
from build_site import BASE, LEGACY_BASE, STANDALONE_PAGES

ROOT = Path(__file__).resolve().parent.parent
DEST = ROOT / '.site-dist'

def main():
    if DEST.exists():
        raise SystemExit('Output already exists. Choose a clean checkout to package the site.')
    endpoint = environ.get('PORTFOLIO_ANALYTICS_ENDPOINT', '').strip()
    if endpoint:
        url = urlsplit(endpoint)
        if (url.scheme != 'https' or not url.hostname or url.username or url.password or
                url.path != '/v1/event' or url.query or url.fragment):
            raise SystemExit('PORTFOLIO_ANALYTICS_ENDPOINT must be an HTTPS URL ending in /v1/event.')
    DEST.mkdir()
    for name in ['index.html', '404.html', 'robots.txt', 'sitemap.xml', '.nojekyll']:
        copy2(ROOT / name, DEST / name)
    for name in ['pages', 'assets', 'workshop']:
        copytree(ROOT / name, DEST / name)
    if BASE != LEGACY_BASE:
        for relative in STANDALONE_PAGES:
            page = DEST / relative
            page.write_text(page.read_text(encoding='utf-8').replace(LEGACY_BASE, BASE), encoding='utf-8')
    workshop = DEST / 'workshop/index.html'
    workshop_url = escape(BASE + 'workshop/', quote=True)
    workshop_metadata = f'<link rel="canonical" href="{workshop_url}">\n<meta property="og:url" content="{workshop_url}">\n'
    workshop.write_text(workshop.read_text(encoding='utf-8').replace('</head>', workshop_metadata + '</head>', 1), encoding='utf-8')
    if endpoint:
        for page in [DEST / 'index.html', workshop, *(DEST / 'pages').glob('*.html')]:
            content = page.read_text(encoding='utf-8')
            marker = ' data-portfolio-analytics defer'
            attribute = f'data-endpoint="{escape(endpoint, quote=True)}"'
            if marker in content:
                page.write_text(
                    content.replace(marker, f' data-portfolio-analytics {attribute} defer'),
                    encoding='utf-8',
                )
            elif page.relative_to(DEST).as_posix() in STANDALONE_PAGES:
                script = f'<script src="../assets/scripts/analytics.js?v=traffic-20261211-2" {attribute} defer></script>'
                page.write_text(content.replace('</head>', f'{script}\n</head>', 1), encoding='utf-8')
    print('Public site packaged in .site-dist; development tooling and reports excluded.')

if __name__ == '__main__':
    main()
