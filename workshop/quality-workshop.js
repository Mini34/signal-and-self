import { positions, spoolPositions } from './quality-marker-positions.js?v=startup-1';
import { projects as existingProjects } from './studio-projects.js?v=studio-3';
import { initialSpoolPart, spoolParts, spoolStill } from './studio-safespool.js?v=tabletop-2';
import { mountBenchControls } from './quality-bench-controls.js?v=hands-on-2';
import { instrumentScenario, mountInstrumentControls } from './quality-instrument-controls.js?v=hands-on-2';
import { mountWindControls } from './quality-ut-wind-controls.js?v=wind-3';

import { mountWorkshopRoutes } from './workshop-routes.js?v=routes-1';

const projects = {
  ...existingProjects,
  pico: {
    ...existingProjects.pico,
    description: 'I built this Pico 2 W bench tool to capture RC transients and check calibrated DC signals.',
    image: 'images/quality-pico-prototype-photo.webp',
    alt: 'Annotated photograph of the Pico 2 W prototype with its breadboard, INA219, OLED, capacitor, manual switch, and load resistor',
    figureLabel: 'Compare with the prototype photo',
    figureCaption: 'The photograph shows the built prototype. The trace on the reconstructed OLED is illustrative.',
  },
  utek: {
    ...existingProjects.utek,
    description: 'Our team compared electricity supply and backup for a hypothetical 100 MW data centre in Sault Ste. Marie.',
  },
  quality: {
    ...existingProjects.quality,
    description: 'I built this lab to measure RMS voltage and frequency and distinguish sags from swells.',
  },
  utwind: {
    title: 'UT Wind Converter Lab', label: 'UT Wind', category: 'Power & systems',
    discipline: 'Power Systems · Converter Subteam',
    description: 'I investigated how our four-switch buck–boost converter limits inrush and connects its load during startup.',
    evidence: 'Read my converter subteam work', href: '#utwind-study',
  },
};

const stage = document.querySelector('.stage');
const frame = document.querySelector('.room');
const fallbackFrame = frame.closest('picture');
const exhibit = document.querySelector('.exhibit');
const exhibitContent = document.querySelector('.exhibit-content');
const exhibitLink = document.querySelector('#exhibit-link');
const closeup = document.querySelector('.closeup');
const viewport = document.querySelector('#viewport');
const markers = document.querySelector('.markers');
const resumeLink = document.querySelector('#resume-link');
const resumeFrameAction = document.querySelector('#resume-frame-action');
const resumeDialog = document.querySelector('#resume-dialog');
const resumePreview = document.querySelector('#resume-preview');
const resumePageLink = document.querySelector('#resume-page-link');
const resumePdfLink = document.querySelector('#resume-pdf-link');
const index = document.querySelector('.studio-index');
const indexPanel = document.querySelector('.studio-index-panel');
const evidenceIndex = document.querySelector('.studio-evidence-index');
const demo = document.querySelector('#exhibit-demo');
const figure = document.querySelector('.exhibit-figure');
const figureSummary = figure.querySelector('summary');
const figureImage = figure.querySelector('img');
const figureCaption = figure.querySelector('figcaption');
const spoolInspector = document.querySelector('#spool-inspector');
const spoolDescription = document.querySelector('#spool-description');
const spoolMarker = document.querySelector('#spool-marker');
const spoolFeedControls = document.querySelector('#spool-feed-controls');
const spoolFeed = document.querySelector('#spool-feed');
const spoolFeedValue = document.querySelector('#spool-feed-value');
const spoolJog = document.querySelector('#spool-jog');
const spoolButtons = new Map([...spoolInspector.querySelectorAll('[data-spool-part]')]
  .map(button => [button.dataset.spoolPart, button]));
const picoActions = document.querySelector('#pico-actions');
const picoButtons = [...picoActions.querySelectorAll('[data-pico-mode]')];
const scopeActions = document.querySelector('#scope-actions');
const scopeButtons = [...scopeActions.querySelectorAll('[data-scope-action]')];
const windActions = document.querySelector('#wind-actions');
const windActionButtons = [...windActions.querySelectorAll('[data-wind-action]')];
const markerButtons = new Map();
const indexButtons = new Map();
const demoProjects = new Set(['aries', 'pico', 'microgrid', 'quality', 'can', 'utek', 'trailhead', 'utwind']);
const openingProjects = ['aries', 'safespool', 'pico', 'utwind', 'microgrid'];
const leftProjects = ['safespool', 'aries', 'can', 'pico'];
const rightProjects = ['utwind', 'quality', 'trailhead', 'utek', 'microgrid', 'pico'];

function projectButton(id, asMarker) {
  const button = document.createElement('button');
  button.type = 'button';
  button.dataset.exhibit = id;
  button.setAttribute('aria-pressed', 'false');
  button.textContent = projects[id].label;
  if (asMarker) {
    button.className = 'marker';
    const dot = document.createElement('span');
    dot.textContent = '+';
    dot.setAttribute('aria-hidden', 'true');
    button.prepend(dot);
    markers.append(button);
  }
  return button;
}

const workAreas = new Map();
for (const [id, project] of Object.entries(projects)) {
  if (!workAreas.has(project.category)) workAreas.set(project.category, []);
  workAreas.get(project.category).push(id);
  markerButtons.set(id, projectButton(id, true));
}

for (const [area, ids] of workAreas) {
  const choices = document.createElement('div');
  choices.className = 'studio-index-group';
  const caption = document.createElement('h2');
  caption.textContent = area;
  choices.append(caption);

  const cases = document.createElement('div');
  cases.className = 'studio-evidence-group';
  const title = document.createElement('h3');
  title.textContent = area;
  cases.append(title);

  for (const id of ids) {
    const choice = projectButton(id, false);
    indexButtons.set(id, choice);
    choices.append(choice);

    const link = document.createElement('a');
    link.href = projects[id].href;
    link.textContent = projects[id].title;
    cases.append(link);
  }

  indexPanel.append(choices);
  evidenceIndex.append(cases);
}
const exhibitButtons = [...markerButtons.values(), ...indexButtons.values()];
const explore = document.querySelector('#explore');
const windowButton = document.querySelector('#window-view');
const benchButton = document.querySelector('#bench-view');
const reset = document.querySelector('#reset');
const rotationButtons = [document.querySelector('#look-left'), document.querySelector('#look-right')];
const status = document.querySelector('#status');
const stageInstruction = document.querySelector('#stage-instruction');
const noMotion = matchMedia('(prefers-reduced-motion: reduce)');
const portrait = matchMedia('(max-width: 620px) and (orientation: portrait)');
const imageCache = new Map();
let selected;
let scene;
let sceneLoading;
let livePositions = {};
let liveResumePosition;
let resumeOpening = false;
let resumeOpener;
let liveSpoolPositions = {};
let livePicoPositions = {};
let yaw = 0;
let demoState;
let windControls;
let canReplay = 'baseline';
let sceneUnavailable = false;
let returnFocus;
let navigation = 0;
let openingPan;
let spoolPart = initialSpoolPart;
const routes = mountWorkshopRoutes(document.querySelector('.workbench'), projects, navigate);

function placeMarkers(points, order) {
  const width = stage.clientWidth;
  const height = stage.clientHeight;
  const placed = [];
  const small = portrait.matches;
  const limit = order === openingProjects ? (small ? 4 : 5) : 3;
  for (const [id, button] of markerButtons) {
    button.hidden = !order.includes(id) || !points[id]?.visible;
  }
  for (const id of order) {
    const button = markerButtons.get(id);
    if (!button || button.hidden) continue;
    if (placed.length === limit) {
      button.hidden = true;
      continue;
    }
    const p = points[id];
    const size = { width: button.offsetWidth, height: button.offsetHeight };
    const offsetX = id === 'aries' && !small ? -size.width - 28 : -14;
    const offsetY = id === 'aries' ? (small ? 61 : 26) : -31;
    const x = Math.max(7, Math.min(width - size.width - 7, p.x * width + offsetX));
    const desiredY = p.y * height + offsetY - (size.height / 2);
    const y = [0, 44, -44, 88, -88].map(offset =>
      Math.max(7, Math.min(height - size.height - 7, desiredY + offset)),
    ).find(top => !placed.some(other =>
      x < other.x + other.width + 6 && x + size.width + 6 > other.x &&
      top < other.y + other.height + 6 && top + size.height + 6 > other.y,
    ));
    if (y === undefined) {
      button.hidden = true;
      continue;
    }
    button.style.setProperty('--x', x + 'px');
    button.style.setProperty('--y', y + 'px');
    placed.push({ x, y, ...size });
  }
}

function positionStill() {
  if (stage.hasAttribute('data-live') || !frame.naturalWidth || !frame.naturalHeight || selected) return;
  const w = stage.clientWidth;
  const h = stage.clientHeight;
  const scale = Math.max(w / frame.naturalWidth, h / frame.naturalHeight);
  const sw = frame.naturalWidth * scale;
  const sh = frame.naturalHeight * scale;
  const current = positions[frame.currentSrc.includes('workshop-start-phone.webp') ? 'Vertical' : 'Hero'];
  const points = Object.fromEntries(Object.entries(current).map(([id, [x, y]]) => {
    const px = x * sw + (w - sw) / 2;
    const py = y * sh + (h - sh) / 2;
    return [id, { x: px / w, y: py / h, visible: px >= -8 && px <= w + 8 && py >= 0 && py < h }];
  }));
  placeMarkers(points, openingProjects);
}

function positionLiveMarkers() {
  const order = yaw > .13 ? leftProjects : yaw < -.13 ? rightProjects : openingProjects;
  placeMarkers(livePositions, order);
}

function positionPicoControls() {
  picoActions.hidden = selected !== 'pico' || exhibit.hidden ||
    !stage.hasAttribute('data-live') || stage.hasAttribute('data-moving');
  if (picoActions.hidden) return;
  const stageRect = stage.getBoundingClientRect();
  const cardRect = exhibit.getBoundingClientRect();
  const maxX = cardRect.top < stageRect.bottom && cardRect.left > stageRect.left
    ? cardRect.left - stageRect.left - 9 : stage.clientWidth - 9;
  const placed = [];
  for (const button of picoButtons) {
    const point = livePicoPositions[button.dataset.picoMode];
    button.hidden = !point?.visible;
    if (button.hidden) continue;
    const width = button.offsetWidth;
    const height = button.offsetHeight;
    const x = Math.max(9, Math.min(maxX - width, point.x * stage.clientWidth - width / 2));
    const y = [-height - 12, 18, -height - 55, 62]
      .map(offset => Math.max(9, Math.min(stage.clientHeight - height - 9, point.y * stage.clientHeight + offset)))
      .find(top => !placed.some(other => x < other.x + other.width + 6 && x + width + 6 > other.x &&
        top < other.y + other.height + 6 && top + height + 6 > other.y));
    button.hidden = y === undefined;
    if (button.hidden) continue;
    button.style.setProperty('--control-x', x + 'px');
    button.style.setProperty('--control-y', y + 'px');
    placed.push({ x, y, width, height });
  }
}

function selectBenchControl(id, state) {
  if (selected !== id || exhibit.hidden) return;
  if (id === 'utwind') {
    windControls?.activate(state);
    return;
  }
  if (id === 'safespool') {
    if (state === 'jog') scene?.jogSpool();
    else spoolButtons.get(state)?.click();
    return;
  }
  const buttons = [...demo.querySelectorAll('.demo-options button')];
  if (!buttons.length) return;
  const active = buttons.findIndex(button => button.getAttribute('aria-pressed') === 'true');
  const button = state ? buttons.find(item => item.dataset.benchState === state) :
    buttons[(active + 1) % buttons.length];
  button?.click();
}

function positionResumeFrame() {
  const point = liveResumePosition;
  resumeFrameAction.hidden = !stage.hasAttribute('data-live') || stage.hasAttribute('data-moving') ||
    stage.dataset.view !== 'hero' || !point?.visible || point.x <= .02 || point.x >= .98;
  if (resumeFrameAction.hidden) return;
  const width = stage.clientWidth;
  const height = stage.clientHeight;
  const x = Math.max(8, Math.min(width - resumeFrameAction.offsetWidth - 8, point.x * width + 17));
  const y = Math.max(8, Math.min(height - resumeFrameAction.offsetHeight - 8, point.y * height + 3));
  resumeFrameAction.style.setProperty('--resume-x', x + 'px');
  resumeFrameAction.style.setProperty('--resume-y', y + 'px');
}

async function loadPublicResume() {
  const page = await fetch(resumePageLink.href);
  if (!page.ok) return;
  const sheet = new DOMParser().parseFromString(await page.text(), 'text/html').querySelector('article.resume-page');
  if (!sheet) return;
  const sourceDownload = sheet.querySelector('a[download][href]');
  if (sourceDownload) {
    const pdf = new URL(sourceDownload.getAttribute('href'), page.url);
    if (pdf.origin === location.origin) {
      for (const link of [resumeLink, resumeFrameAction, resumePdfLink]) {
        link.href = pdf.href;
        link.download = sourceDownload.download || 'Mina Soliman Resume.pdf';
      }
      resumeLink.setAttribute('aria-label', 'View and download résumé');
      resumeFrameAction.setAttribute('aria-label', 'View and download the framed résumé');
      resumeFrameAction.querySelector('span').textContent = '↓';
      resumePdfLink.hidden = false;
      resumePageLink.hidden = true;
    }
  }
  sheet.className = 'workshop-resume-sheet';
  sheet.querySelector('.lab-kicker')?.remove();
  sheet.querySelector('.resume-actions')?.remove();
  for (const link of sheet.querySelectorAll('a[href]')) {
    link.href = new URL(link.getAttribute('href'), page.url).href;
  }
  resumePreview.replaceChildren(sheet);
}

void loadPublicResume().catch(error => console.warn('Résumé preview unavailable', error));

async function openResumePreview(opener) {
  resumeOpening = true;
  try {
    if (stage.hasAttribute('data-live') && !await navigate(undefined, { view: 'resume' })) return;
    resumeOpener = opener;
    resumeDialog.showModal();
    window.dispatchEvent(new CustomEvent('portfolio:engagement', { detail: { action: 'resume-preview' } }));
  } finally {
    resumeOpening = false;
  }
}

for (const link of [resumeLink, resumeFrameAction]) link.addEventListener('click', event => {
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  if (resumeOpening || resumeDialog.open) {
    event.preventDefault();
    return;
  }
  // An available public PDF downloads during the click, before the camera moves.
  if (!event.currentTarget.hasAttribute('download')) event.preventDefault();
  void openResumePreview(event.currentTarget);
});

resumeDialog.addEventListener('close', () => {
  const target = resumeOpener?.getClientRects().length ? resumeOpener : benchButton.hidden ? resumeLink : benchButton;
  target.focus({ preventScroll: true });
});
resumeDialog.addEventListener('click', event => {
  if (event.target !== resumeDialog) return;
  const { left, right, top, bottom } = resumeDialog.getBoundingClientRect();
  if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) resumeDialog.close();
});

for (const button of picoButtons) {
  button.addEventListener('click', () => selectBenchControl('pico', 'pico:' + button.dataset.picoMode));
}
for (const button of scopeButtons) {
  button.addEventListener('click', () => demo.querySelector('[data-instrument-action="' + button.dataset.scopeAction + '"]')?.click());
}
for (const button of windActionButtons) {
  button.addEventListener('click', () => selectBenchControl('utwind', button.dataset.windAction));
}

function positionSpoolMarker() {
  let point;
  if (!spoolInspector.hidden) {
    if (stage.hasAttribute('data-live')) {
      point = liveSpoolPositions[spoolPart];
    } else if (closeup.naturalWidth && !closeup.hidden) {
      const coordinates = spoolPositions[portrait.matches ? 'Vertical' : 'Hero']?.[spoolPart];
      if (coordinates) {
        const w = stage.clientWidth;
        const h = stage.clientHeight;
        const scale = Math.max(w / closeup.naturalWidth, h / closeup.naturalHeight);
        const sw = closeup.naturalWidth * scale;
        const sh = closeup.naturalHeight * scale;
        point = { x: .5 + (coordinates[0] - .5) * sw / w, y: .5 + (coordinates[1] - .5) * sh / h, visible: true };
      }
    }
  }
  spoolMarker.hidden = !point?.visible || point.x < .025 || point.x > .975 || point.y < .025 || point.y > .975;
  if (!spoolMarker.hidden) {
    spoolMarker.style.setProperty('--spool-x', `${point.x * 100}%`);
    spoolMarker.style.setProperty('--spool-y', `${point.y * 100}%`);
    spoolMarker.style.setProperty('--spool-accent', spoolParts[spoolPart].accent);
  }
}

function updateSpoolControls() {
  for (const [part, button] of spoolButtons) button.setAttribute('aria-pressed', String(part === spoolPart));
  spoolDescription.textContent = spoolParts[spoolPart].description;
}

for (const [part, button] of spoolButtons) button.addEventListener('click', async () => {
  if (spoolPart === part || selected !== 'safespool') return;
  spoolPart = part;
  updateSpoolControls();
  if (stage.hasAttribute('data-live')) {
    scene.setDisplay('safespool', part);
  } else {
    await syncStillState('safespool');
  }
  positionSpoolMarker();
});
spoolJog.addEventListener('click', () => scene?.jogSpool());
spoolFeed.addEventListener('input', () => scene?.scrubSpool(Number(spoolFeed.value)));

function setMoving(moving, message = '') {
  stage.toggleAttribute('data-moving', moving);
  for (const button of rotationButtons) button.disabled = moving;
  windowButton.disabled = moving;
  benchButton.disabled = moving && stage.hasAttribute('data-live');
  status.textContent = message;
  if (moving) {
    picoActions.hidden = true;
    scopeActions.hidden = true;
    windActions.hidden = true;
  }
  positionResumeFrame();
}

function setLoading(loading) {
  stage.toggleAttribute('data-loading', loading);
  if (loading) explore.hidden = true;
}

async function revealLive(showroom, version) {
  if (stage.hasAttribute('data-live')) return;
  const previousView = stage.dataset.view;
  if (previousView !== 'hero') {
    showroom.setMotion(false);
    await showroom.focus(previousView);
  }
  if (version !== navigation) return;
  showroom.setMotion(!noMotion.matches);
  fallbackFrame.setAttribute('aria-hidden', 'true');
  explore.hidden = true;
  stage.setAttribute('data-live', '');
  stage.toggleAttribute('data-wind-bench', showroom.hasWindBench);
  windowButton.hidden = false;
  for (const button of rotationButtons) button.hidden = false;
  reset.hidden = false;
  setLoading(false);
  positionResumeFrame();
}

function showFallback() {
  fallbackFrame.removeAttribute('aria-hidden');
  setLoading(false);
  windowButton.hidden = true;
  explore.hidden = false;
}

function stillImage(project) {
  if (project === 'utwind') return 'images/quality-ut-wind.webp?v=wind-1';
  let id = project;
  if (project === 'safespool') id = spoolStill(spoolPart);
  if (project === 'can' && canReplay === 'anomaly') id = 'can-anomaly';
  return 'images/quality-workshop-' + id + (portrait.matches ? '-portrait' : '') + '.webp?v=detail-3';
}

function loadShowroom() {
  if (scene) return Promise.resolve(scene);
  if (sceneLoading) return sceneLoading;
  explore.disabled = true;
  sceneLoading = import('./quality-scene.js?v=startup-1')
    .then(({ createShowroom }) => createShowroom({
      mount: viewport,
      url: './quality-workshop.glb?v=detail-3',
      onPositions(next, orientation) {
        livePositions = next;
        liveSpoolPositions = orientation?.spool ?? {};
        livePicoPositions = orientation?.pico ?? {};
        liveResumePosition = orientation?.resume;
        yaw = orientation?.yaw ?? 0;
        if (stage.hasAttribute('data-live') && !markers.hidden) positionLiveMarkers();
        if (!spoolInspector.hidden) positionSpoolMarker();
        if (!picoActions.hidden) positionPicoControls();
        positionResumeFrame();
      },
      onPick(id) {
        const key = id === 'grid' ? 'microgrid' : id;
        if (key === selected && !exhibit.hidden) return;
        navigate(key, { opener: indexButtons.get(key) });
      },
      onBenchControl: selectBenchControl,
      onResumePick: () => (resumeFrameAction.hidden ? resumeLink : resumeFrameAction).click(),
      onSpoolProgress(percent) {
        const label = percent + '%';
        spoolFeed.value = String(percent);
        if (spoolFeedValue.textContent !== label) spoolFeedValue.textContent = label;
      },
    }))
    .then(showroom => {
      scene = showroom;
      sceneUnavailable = false;
      scene.setMotion(!noMotion.matches);
      return scene;
    })
    .catch(error => {
      sceneUnavailable = true;
      console.warn('Workshop model unavailable', error);
      return null;
    })
    .finally(() => {
      explore.disabled = false;
      sceneLoading = undefined;
    });
  return sceneLoading;
}

function loadStill(src) {
  const cached = imageCache.get(src);
  if (cached) return cached;
  const image = new Image();
  image.src = src;
  const ready = image.decode().then(() => true, () => {
    imageCache.delete(src);
    return false;
  });
  imageCache.set(src, ready);
  return ready;
}

async function syncStillState(id) {
  if (stage.hasAttribute('data-live')) return;
  const url = stillImage(id);
  if (!await loadStill(url)) return;
  if (selected !== id || stage.hasAttribute('data-live') || stillImage(id) !== url) return;
  showStill(id, false);
}

function showStill(id, animate = !noMotion.matches) {
  const previous = closeup.hidden || !animate ? null : closeup.cloneNode(false);
  for (const animation of closeup.getAnimations()) animation.cancel();
  if (previous) {
    previous.classList.add('previous-closeup');
    closeup.before(previous);
  }
  if (!id) {
    closeup.hidden = true;
    if (previous) {
      previous.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 350, easing: 'ease' })
        .finished.then(() => previous.remove(), () => previous.remove());
    }
    return;
  }
  closeup.src = stillImage(id);
  closeup.hidden = false;
  if (animate) {
    const transition = closeup.animate([{ opacity: 0 }, { opacity: 1 }], {
      duration: 420, easing: 'cubic-bezier(.21,.68,.3,1)',
    });
    transition.finished.then(() => previous?.remove(), () => previous?.remove());
  }
}

function revealProject(id) {
  const project = projects[id];
  document.querySelector('#exhibit-title').textContent = project.title;
  document.querySelector('#exhibit-discipline').textContent = project.discipline;
  document.querySelector('#exhibit-description').textContent = project.description;
  document.querySelector('#exhibit-link-label').textContent = project.evidence;
  exhibitLink.href = project.href;
  exhibitLink.querySelector('[aria-hidden]').textContent = project.href.startsWith('#') ? '↓' : '↗';
  demo.hidden = !demoProjects.has(id);
  const newProject = demo.dataset.project !== id;
  if (newProject) {
    demo.dataset.project = id;
    figure.open = false;
    figure.hidden = !project.image;
    figureSummary.textContent = project.figureLabel ?? 'View source figure';
    figureCaption.hidden = !project.figureCaption;
    figureCaption.textContent = project.figureCaption ?? '';
    if (project.image) {
      figureImage.src = project.image;
      figureImage.alt = project.alt;
    } else {
      figureImage.removeAttribute('src');
    }
    demoState = undefined;
    windControls = undefined;
    demo.replaceChildren();
    const updateState = state => {
      demoState = id === 'aries' ? state.replace(':flow=replay', '') : state;
      scene?.setDisplay(id, state);
      if (id === 'pico') {
        const mode = state.split(':')[1];
        for (const button of picoButtons) {
          button.setAttribute('aria-pressed', String(mode === button.dataset.picoMode));
        }
      }
      if (id === 'quality') {
        const [scenario, detail = ''] = state.split('|');
        const active = new Set([scenario, ...detail.split('+')]);
        for (const button of scopeButtons) {
          button.setAttribute('aria-pressed', String(active.has(button.dataset.scopeAction)));
        }
      }
      if (id === 'utwind') {
        for (const button of windActionButtons) {
          if (button.hasAttribute('aria-pressed')) {
            button.setAttribute('aria-pressed', String(button.dataset.windAction === 'case:' + state.caseId));
          }
        }
      }
      const scenario = id === 'can' ? instrumentScenario(state) : '';
      if (scenario && canReplay !== scenario) {
        canReplay = scenario;
        syncStillState(id);
      }
    };
    if (id === 'utwind') windControls = mountWindControls(demo, updateState);
    else if (!demo.hidden && !mountBenchControls(demo, id, updateState)) mountInstrumentControls(demo, id, updateState);
  } else if (demoState) {
    scene?.setDisplay(id, demoState);
  }
  exhibit.hidden = false;
  windActions.hidden = id !== 'utwind' || !stage.hasAttribute('data-wind-bench');
  scopeActions.hidden = id !== 'quality' || !stage.hasAttribute('data-live');
  if (id === 'safespool') {
    spoolInspector.hidden = false;
    spoolFeedControls.hidden = !stage.hasAttribute('data-live');
    updateSpoolControls();
    scene?.setDisplay('safespool', spoolPart);
    positionSpoolMarker();
  }
  if (newProject) exhibitContent.scrollTop = 0;
  if (id === 'pico') positionPicoControls();
}

function showStageView(view) {
  stage.dataset.view = view;
  benchButton.hidden = view === 'hero';
  windowButton.setAttribute('aria-pressed', String(view === 'window'));
}

function openProject(id, startingFocus) {
  revealProject(id);
  window.dispatchEvent(new CustomEvent('portfolio:engagement', { detail: { action: 'exhibit', exhibit: id } }));
  if (startingFocus && (document.activeElement === startingFocus || document.activeElement === document.body)) {
    const actions = id === 'safespool' ? [spoolButtons.get(spoolPart)] :
      [...scopeButtons, ...demo.querySelectorAll('button')];
    const firstControl = actions.find(action => action?.getClientRects().length) ?? exhibitLink;
    firstControl.focus({ preventScroll: !portrait.matches });
  }
}

async function navigate(id, { opener, keyboard = false, restore = false, requestLive = false, view, tour, historyMode } = {}) {
  if (id && !Object.hasOwn(projects, id)) return;
  const project = id ? projects[id] : undefined;
  routes.update({ bench: id, tour, historyMode });
  const roomView = view === 'window' || view === 'resume' ? view : undefined;
  const preview = !stage.hasAttribute('data-live') && !roomView;
  const version = ++navigation;
  cancelOpeningPan();
  windControls?.stop();
  selected = id;
  if (id === 'can' && demo.dataset.project !== id) canReplay = 'baseline';
  if (opener) returnFocus = opener;

  // Keep focus in the navigation while the scene marker is offscreen.
  if (keyboard && opener) index.querySelector('summary').focus({ preventScroll: true });
  index.open = false;
  const startingFocus = document.activeElement;
  const restoreRoomFocus = () => {
    if (restore && (document.activeElement === startingFocus || document.activeElement === document.body)) {
      const target = returnFocus?.getClientRects().length ? returnFocus : index.querySelector('summary');
      target.focus({ preventScroll: true });
    }
  };

  for (const button of exhibitButtons) {
    button.setAttribute('aria-pressed', String(button.dataset.exhibit === id));
  }
  reset.hidden = !scene && !id;
  exhibit.hidden = true;
  markers.hidden = true;
  picoActions.hidden = true;
  scopeActions.hidden = true;
  windActions.hidden = true;
  spoolInspector.hidden = true;
  spoolMarker.hidden = true;
  if (id !== 'safespool') scene?.setDisplay('safespool', null);

  if (preview) {
    showStageView(id ?? 'hero');
    closeup.hidden = true;
    stageInstruction.textContent = project
      ? 'Explore the project evidence and instrument controls.'
      : 'Choose a bench to see its evidence and controls.';
    if (project) {
      openProject(id, keyboard ? startingFocus : null);
      void syncStillState(id);
    } else {
      markers.hidden = false;
      positionStill();
      restoreRoomFocus();
    }
  }

  const shouldOpen = scene || sceneLoading || requestLive || !sceneUnavailable;
  if (shouldOpen) {
    if (!scene) setLoading(true);
    const destination = project?.title ?? ({ window: 'the window', resume: 'the résumé frame' })[roomView] ?? 'the workshop';
    const message = project || roomView ? 'Moving to ' + destination + '…' : '';
    setMoving(true, preview ? '' : message);
    const showroom = scene || await loadShowroom();
    if (version !== navigation) return;
    if (showroom) {
      await revealLive(showroom, version);
      if (version !== navigation) return;
      // The live camera is already aligned to the preview when it comes into view.
      if (!preview) {
        if (id || roomView) await showroom.focus(id ?? roomView);
        else await showroom.reset();
        if (version !== navigation) return;
        closeup.hidden = true;
      }
    }
  }

  if (!scene) {
    showFallback();
    if (!preview) showStill(undefined, false);
  }

  showStageView(id ?? (scene && roomView ? roomView : 'hero'));
  if (project && scene) {
    stageInstruction.textContent = ({
      pico: 'Scrub to a sample and watch the scope and OLED.',
      aries: 'Replay the intake path or inspect the robot’s parts.',
      safespool: 'Run one pass or scrub the cable along the reels and guide.',
      utek: 'Switch supply options and compare the decision criteria.',
      quality: 'Compare the test waveform with the nominal reference on the scope.',
      can: 'Select a recorded frame to inspect it on the live monitor.',
      microgrid: 'Scrub the dispatch intervals and watch the screen and status LEDs.',
      utwind: 'Change input on the bench or use K1 and K2 to inspect startup.',
      trailhead: 'Trace a support case through input, decision, and output.',
    })[id] ?? 'Use the controls or click the display to switch scenarios.';
  } else if (stage.dataset.view === 'window') {
    stageInstruction.textContent = 'Drag to look across the skyline.';
  } else if (stage.dataset.view === 'resume') {
    stageInstruction.textContent = 'Click the résumé frame to view and download it.';
  } else if (!project) {
    stageInstruction.textContent = scene ? 'Choose a bench or drag to look around.' : 'Choose a bench to see its evidence and controls.';
  }
  setMoving(false, !scene && sceneUnavailable ? 'Live 3D couldn’t open. You can still explore the exhibits.' : '');
  if (project) {
    if (!preview) openProject(id, keyboard ? startingFocus : null);
    else if (scene) revealProject(id);
  } else {
    markers.hidden = stage.dataset.view !== 'hero';
    if (stage.hasAttribute('data-live') && !markers.hidden) positionLiveMarkers();
    else positionStill();
    if (!preview) restoreRoomFocus();
  }
  return true;
}

for (const button of exhibitButtons) button.addEventListener('click', event => {
  const id = button.dataset.exhibit;
  if (id === selected && !exhibit.hidden) return;
  navigate(id, { opener: button, keyboard: event.detail === 0 });
});
document.querySelector('#utwind-open')?.addEventListener('click', () => navigate('utwind', { opener: indexButtons.get('utwind') }));
document.querySelector('.back').addEventListener('click', () => navigate(undefined, { restore: true }));
reset.addEventListener('click', () => navigate());
benchButton.addEventListener('click', () => navigate(undefined, { opener: index.querySelector('summary'), restore: true }));
windowButton.addEventListener('click', () => navigate(undefined, { view: stage.dataset.view === 'window' ? 'hero' : 'window' }));
document.addEventListener('keydown', event => {
  if (event.defaultPrevented || event.key !== 'Escape' || resumeDialog.open) return;
  if (index.open) {
    index.open = false;
    index.querySelector('summary').focus();
  } else if (selected) {
    navigate(undefined, { restore: true });
  } else if (resumeOpening || stage.dataset.view === 'window' || stage.dataset.view === 'resume') {
    navigate();
  }
});
frame.addEventListener('load', positionStill);
closeup.addEventListener('load', positionSpoolMarker);
document.addEventListener('pointerdown', event => {
  if (!index.contains(event.target)) index.open = false;
});
portrait.addEventListener('change', () => {
  if (!scene && selected && !closeup.hidden) closeup.src = stillImage(selected);
});
new ResizeObserver(() => {
  positionStill();
  positionSpoolMarker();
  positionPicoControls();
  positionResumeFrame();
}).observe(stage);
rotationButtons.forEach((button, index) => button.addEventListener('click', () => scene?.look(index ? 1 : -1)));

explore.addEventListener('click', () => navigate(selected, { requestLive: true }));
noMotion.addEventListener('change', event => {
  scene?.setMotion(!event.matches);
  if (event.matches) {
    for (const image of stage.querySelectorAll('.closeup')) {
      for (const animation of image.getAnimations()) animation.cancel();
    }
  }
});
function cancelOpeningPan() {
  const pointerId = openingPan?.pointerId;
  openingPan = undefined;
  stage.removeAttribute('data-pan-pending');
  if (pointerId != null && stage.hasPointerCapture(pointerId)) stage.releasePointerCapture(pointerId);
}

stage.addEventListener('pointerdown', event => {
  if (!stage.hasAttribute('data-pan-pending') || event.target.closest('button, a')) return;
  if (!event.isPrimary || event.button !== 0 || openingPan?.pointerId != null) return;
  openingPan = {
    pointerId: event.pointerId,
    x: event.clientX, y: event.clientY,
    dx: openingPan?.dx ?? 0, dy: openingPan?.dy ?? 0,
    moved: false,
  };
  stage.setPointerCapture(event.pointerId);
});

stage.addEventListener('pointermove', event => {
  if (openingPan?.pointerId !== event.pointerId) return;
  const dx = event.clientX - openingPan.x;
  const dy = event.clientY - openingPan.y;
  if (!openingPan.moved) {
    if (Math.abs(dx) + Math.abs(dy) < 5) return;
    if (event.pointerType === 'touch' && Math.abs(dy) >= Math.abs(dx)) return;
    openingPan.moved = true;
  }
  openingPan.x = event.clientX;
  openingPan.y = event.clientY;
  if (stage.hasAttribute('data-live')) scene.panBy(dx, dy);
  else {
    openingPan.dx += dx;
    openingPan.dy += dy;
  }
});

function endOpeningDrag(event) {
  if (openingPan?.pointerId === event.pointerId) openingPan.pointerId = undefined;
}
stage.addEventListener('pointerup', endOpeningDrag);
stage.addEventListener('pointercancel', endOpeningDrag);
stage.addEventListener('lostpointercapture', endOpeningDrag);

async function startOpeningView() {
  const version = navigation;
  setLoading(true);
  stage.setAttribute('data-pan-pending', '');
  markers.hidden = false;
  positionStill();
  const showroom = await loadShowroom();
  if (version !== navigation) return;
  if (!showroom) {
    cancelOpeningPan();
    showFallback();
    markers.hidden = false;
    positionStill();
    stageInstruction.textContent = 'Choose a bench to see its evidence and controls.';
    status.textContent = 'Live 3D couldn’t open. You can still explore the exhibits.';
    return;
  }

  // Keep the first drag even when the model finishes loading after release.
  if (openingPan?.dx || openingPan?.dy) showroom.panBy(openingPan.dx, openingPan.dy);
  stage.removeAttribute('data-pan-pending');
  if (openingPan?.pointerId == null) openingPan = undefined;
  await revealLive(showroom, version);
  if (version !== navigation) return;
  stageInstruction.textContent = 'Choose a bench or drag to look around.';
  markers.hidden = false;
  positionLiveMarkers();
}

function openCaseNotes() {
  if (location.hash === '#utek-evidence' || location.hash === '#safespool-evidence') {
    document.querySelector(location.hash).open = true;
  }
}
window.addEventListener('hashchange', openCaseNotes);
openCaseNotes();

const initialRoute = routes.initial;
if (initialRoute.bench) void navigate(initialRoute.bench, {
  tour: initialRoute.tour, historyMode: 'replace', requestLive: true,
});
else {
  routes.update({ historyMode: 'replace' });
  void startOpeningView();
}
