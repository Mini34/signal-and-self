# Signal & Self

[![Live site](https://img.shields.io/badge/Live_site-Visit-3155e8)](https://mini34.github.io/signal-and-self/)
[![Pages deployment](https://github.com/Mini34/signal-and-self/actions/workflows/deploy-pages.yml/badge.svg)](https://github.com/Mini34/signal-and-self/actions/workflows/deploy-pages.yml)

Signal & Self is Mina Soliman’s employer portfolio. The homepage opens on a lit reconstruction of the Pico 2 W bench instrument, followed by photographs and measurements from the prototype. The workshop follows the prototype evidence, with six exhibits in a dusk-lit studio. The Blender city extends through three depths beyond the windows. The desktop view frames the instrument bench and the phone view starts at the oscilloscope. The view shifts gently with the mouse, and equipment lights up when pointed at or selected with the keyboard. Walk through the scene, use an exhibit, or open its case study through Projects. The illustrated room provides the same project evidence and experiments. The CAN analyzer and the Trailhead laptop keep a visitor’s chosen frame or support case when they switch views or open the full replay.

**Live site:** [mini34.github.io/signal-and-self](https://mini34.github.io/signal-and-self/)

## Explore the portfolio

- **Workshop:** Pan around the illustration or choose **Walk in 3D** for first-person exploration. Drag to look around and select the equipment itself to open its exhibit. Use the on-screen arrows, or Tab into the scene to walk with arrow keys or WASD. On phones, swipe up or down to scroll the page. Open Projects for a map and list of all six exhibits. Each exhibit supports a direct link, an evidence gallery with zoom, and a hands-on experiment. Pico and Aries include orbitable study models. The six-experiment sequence keeps progress in the open tab.
- **Projects:** Browse 5 engineering projects, including 4 featured projects. Switch among the featured builds on the homepage. Each pairs an annotated photo or a test figure with the result, build scope, source code, and direct links to the case study and 3D exhibit. Each case study describes the design, validation, and limits. The Aries team case study documents Spartan Apex Robotics’ FTC build and keeps the original team photos.
- **Guided tours:** Follow three exhibits for embedded systems, power and controls, or technical operations. Each stop explains what to look for in the project evidence. Tour stop links restore the same route and project.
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

Start the local server first. The audit scripts use installed Google Chrome by default; set `QA_BROWSER=chromium` after `pnpm --dir tools/qa exec playwright install chromium` for CI. Run performance audits separately from other browser tests to avoid CPU contention. Screenshots and measured results live in `docs/qa/`; methodology and limitations are in `docs/ux-audit-baseline.md` and `docs/ux-audit-results.md`.

To regenerate the two study models or the walkable room, run Blender against the corresponding project script.

```powershell
blender --background --factory-startup --python tools/build_workshop_models.py
blender --background --factory-startup --python tools/build_walkable_room.py
```

`python tools/build_workshop_evidence.py` regenerates the exhibit charts and diagrams with Matplotlib and Node.js. Standard site builds use the checked-in images and need neither tool.

The 3D workshop loads the checked-in Three.js bundle and GLB when opened. The bundle uses Three.js 0.180.0 and esbuild 0.25.11. Install those packages in a temporary directory, copy `tools/workshop_vendor_entry.mjs` beside its `node_modules`, and run `esbuild workshop_vendor_entry.mjs --bundle --format=esm --minify --legal-comments=eof` with `--outfile` pointing to `assets/vendor/workshop-three.mjs`. The Three.js MIT license is alongside the bundle.

## Analytics, data, and privacy

The Digital Citizen Reflection page is excluded from analytics and sign-in. Its answers stay in page memory by default. Save on this device enables automatic local drafts; disabling saving removes the stored draft while retaining current answers. Clear reflection removes both. Saved reflections do not synchronize, and storage failure leaves a usable temporary session. The source records live in `assets/data/reflection.json`; the generator emits the worksheet and embeds its public examples and evidence. No participant answers belong in those records.

The site uses Cloudflare Web Analytics to measure page views, visits, referral sources, countries, devices, and page-load performance. Cloudflare states that Web Analytics does not collect or use visitors' personal data, and the site does not add analytics cookies. Analytics collection began on August 21, 2026; earlier visits cannot be reconstructed. Cloudflare currently makes the previous six months available in its dashboard.

To review the private dashboard, sign in to [Cloudflare](https://dash.cloudflare.com/) and open **Analytics → Web analytics → mini34.github.io**.

The public portfolio content is stored in `assets/data/citizenship-records.json`. Visitor personalization, theme choices, and saved items stay in the visitor's browser through local storage and are not included in analytics.

The archive and privacy pages retain the original optional Google identity controls. Employer pages open directly. The Google Identity Services library loads only after a visitor deliberately opens Sign in, including from mobile Account / Settings. It does not load merely from opening Settings. The site ignores the returned email claim, keeps the visitor's display name, profile image, and expiry in session storage, and discards the ID token. Sign-out clears that viewer state. Because there is no authentication backend, this state is used only for presentation and never for authorization or private data. No permanent account, named viewer log, or cloud sync is created. Aggregate Cloudflare analytics run independently for signed-out visitors; neither Google identity nor local preferences are sent to that beacon.

### Google sign-in configuration

The web OAuth client ID is public configuration and belongs in `assets/scripts/auth-config.js`; no client secret belongs in this repository. The Google web client must authorize `https://mini34.github.io` as a JavaScript origin. Add localhost origins separately when testing the real Google flow during development.

The OAuth branding should use the public homepage and `pages/privacy.html` links. Sign-in requests only the default OpenID, profile, and email scopes; no additional Google API access is needed.

## Deployment

Pull requests run validation and browser checks. Pushes to the default branch deploy the packaged static site through GitHub Pages.

For a custom domain, configure it on this repository and update `site.baseUrl` in `assets/data/citizenship-records.json`. Regenerate and retest the portfolio, its old GitHub Pages routes, and the dedicated presentation redirect before updating public résumé links. The existing reflection deployment guard remains in effect.
