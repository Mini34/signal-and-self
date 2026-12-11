# Signal & Self

[![Live site](https://img.shields.io/badge/Live_site-Visit-3155e8)](https://mini34.github.io/signal-and-self/)
[![Pages deployment](https://github.com/Mini34/signal-and-self/actions/workflows/deploy-pages.yml/badge.svg)](https://github.com/Mini34/signal-and-self/actions/workflows/deploy-pages.yml)

Signal & Self is Mina Soliman’s employer portfolio. The cover pairs a short engineering introduction with an emerald sphere that responds to the cursor, touch, and keyboard. Visitors can open the live 3D workshop or go straight to selected projects. The Pico 2 W section pairs the built prototype and recorded RC measurements with an interactive reconstruction.

**Live site:** [mini34.github.io/signal-and-self](https://mini34.github.io/signal-and-self/)

## Explore the portfolio

- **Workshop.** Explore nine live exhibits, including UT Wind, from the cover or use the exhibit list to go directly to a bench. Project files and evidence are available from the exhibits. Choose **Earlier workshop and experiments** on the homepage to open the preserved six-exhibit room, maps, and guided routes. Its live view retains the original instruments, selection highlights, and six-experiment sequence.
- **Projects:** Browse 5 engineering projects, including 4 featured projects. Switch among the featured builds on the homepage. Each pairs an annotated photo or a test figure with the result, build scope, source code, and direct links to the case study and 3D exhibit. Each case study describes the design, validation, and limits. The Aries team case study documents Spartan Apex Robotics’ FTC build and keeps the original team photos.
- **Guided tours.** Choose embedded systems, power systems, or robotics and mechanical work from the live workshop. Each stop pairs an instrument action with project evidence, and its address restores the same bench and tour. The workshop uses the cover’s green palette around the live room and puts the evidence link above each exhibit’s controls.
- **Résumé:** Read or print the web résumé at `pages/resume.html`. The PDF download appears when the approved public export is present at `assets/downloads/Mina_Soliman_Resume.pdf`.
- **Archive:** The 15 initiatives include the historical projects. The fieldbook’s 20 field notes and 22 journey records retain their original URLs. The [Digital Citizen Reflection presentation site](https://mini34.github.io/digital-citizen-reflection/) has its own deployment and keeps the existing presentation links usable.

## Project structure

- `tools/build_site.py` generates the HTML, metadata, sitemap, workshop stylesheet bundle, and small optional data payloads. The experiment engine and study-model styles load when opened.
- `tools/employer_lab.py` supplies the workbench and résumé templates.
- `assets/data/citizenship-records.json` holds project evidence and archive records.
- `assets/scripts/workshop-explorer.mjs` controls the camera and project navigation. `assets/scripts/employer-lab.mjs` runs experiments. The original engineering demo URL remains available.

## Preview locally

Python 3 is the only requirement.

```powershell
python tools/serve_site.py
```

Then open `http://127.0.0.1:8000`.

After editing `assets/data/citizenship-records.json`, `assets/data/reflection.json`, or page templates in `tools/build_site.py` and `tools/reflection_page.py`, run:

```powershell
python tools/build_site.py
python tools/validate_site.py
```

The small, dependency-free Python generator produces checked-in HTML, metadata, counts, sitemap, and page-specific optional payloads. All principal content and native mobile navigation work without JavaScript. CI rejects generated files that diverge from the authoring source. The existing page URLs remain valid.

The shared controller loads no records on an ordinary visit. Settings fetch their small payload only when opened. Search loads a compact employer-facing index on demand. Work, notes, and journey filtering use the static page content. Only Evidence loads chart/map behavior and its own dataset. No runtime npm dependency is shipped.

Development-only browser QA uses pinned Playwright, axe, and Lighthouse dependencies:

```powershell
pnpm --dir tools/qa install --frozen-lockfile
node --test tools/qa/privacy.test.mjs tools/qa/employer-lab.test.mjs tools/qa/workshop-explorer.test.mjs
node tools/qa/interactions.mjs
node tools/qa/workshop-walkthrough.mjs
node tools/qa/reflection-transition.mjs
node tools/qa/audit.mjs final
```

Start the local server first. In the cover, move the pointer across the sphere or Tab to it and use the arrow keys. Open **Explore the workshop**, then choose an exhibit. On a phone, swipe sideways over the sphere and swipe up to reach the evidence. The audit scripts use installed Google Chrome by default; set `QA_BROWSER=chromium` after `pnpm --dir tools/qa exec playwright install chromium` for CI. Run performance audits separately from other browser tests to avoid CPU contention. Screenshots and measured results live in `docs/qa/`; methodology and limitations are in `docs/ux-audit-baseline.md` and `docs/ux-audit-results.md`.

To regenerate the two study models or the walkable room, run Blender against the corresponding project script.

```powershell
blender --background --factory-startup --python tools/build_workshop_models.py
blender --background --factory-startup --python tools/build_walkable_room.py
```

`python tools/build_workshop_evidence.py` regenerates the exhibit charts and diagrams with Matplotlib and Node.js. Standard site builds use the checked-in images and need neither tool.

The dedicated workshop displays a render of the live room before starting 3D, with the evidence and instrument controls available during loading. Recreate the lossless model downloads after an export with `python tools/pack_workshop_models.py`. Run the same command with `--check` to verify the raw GLB bytes. The earlier workshop loads its checked-in Three.js bundle and GLB when opened. The bundle uses Three.js 0.180.0 and esbuild 0.25.11. Install those packages in a temporary directory, copy `tools/workshop_vendor_entry.mjs` beside its `node_modules`, and run `esbuild workshop_vendor_entry.mjs --bundle --format=esm --minify --legal-comments=eof` with `--outfile` pointing to `assets/vendor/workshop-three.mjs`. The Three.js MIT license is alongside the bundle.

## Analytics, data, and privacy

The Digital Citizen Reflection page is excluded from analytics and sign-in. Its answers stay in page memory by default. Save on this device enables automatic local drafts; disabling saving removes the stored draft while retaining current answers. Clear reflection removes both. Saved reflections do not synchronize, and storage failure leaves a usable temporary session. The source records live in `assets/data/reflection.json`; the generator emits the worksheet and embeds its public examples and evidence. No participant answers belong in those records.

Cloudflare Web Analytics measures aggregate page views, visits, referral sources, countries, devices, and page-load performance on the GitHub Pages address. Collection began on August 21, 2026.

To review the private dashboard, sign in to [Cloudflare](https://dash.cloudflare.com/) and open **Analytics → Web analytics → mini34.github.io**.

The optional private traffic report covers the portfolio and live workshop. It records arrivals, page views, exhibit opens, résumé previews and download requests, referring hostnames and source labels, device and browser categories, and approximate region where available. The owner's report shows IPs for the most recent seven days when IP collection is enabled. See [Traffic report setup](analytics/README.md) for activation, access, and retention.

The public portfolio content is stored in `assets/data/citizenship-records.json`. Visitor personalization, theme choices, and saved items stay in the visitor's browser through local storage and are not included in analytics.

The archive and privacy pages retain the original optional Google identity controls. Employer pages open directly. The Google Identity Services library loads only after a visitor deliberately opens Sign in, including from mobile Account / Settings. It does not load merely from opening Settings. The site ignores the returned email claim, keeps the visitor's display name, profile image, and expiry in session storage, and discards the ID token. Sign-out clears that viewer state. Because there is no authentication backend, this state is used only for presentation and never for authorization or private data. No permanent account, named viewer log, or cloud sync is created. Aggregate Cloudflare analytics run independently for signed-out visitors; neither Google identity nor local preferences are sent to that beacon.

### Google sign-in configuration

The web OAuth client ID is public configuration and belongs in `assets/scripts/auth-config.js`; no client secret belongs in this repository. The Google web client must authorize `https://mini34.github.io` as a JavaScript origin. Add localhost origins separately when testing the real Google flow during development.

The OAuth branding should use the public homepage and `pages/privacy.html` links. Sign-in requests only the default OpenID, profile, and email scopes; no additional Google API access is needed.

## Deployment

Pull requests run validation and browser checks. Pushes to the default branch deploy the packaged static site through GitHub Pages.

For a custom domain, configure it on this repository and update `site.baseUrl` in `assets/data/citizenship-records.json`. Regenerate and retest the portfolio, its old GitHub Pages routes, and the dedicated presentation redirect before updating public résumé links. The existing reflection deployment guard remains in effect.
