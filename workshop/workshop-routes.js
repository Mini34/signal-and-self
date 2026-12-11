const tours = {
  embedded: {
    title: 'Embedded systems',
    stops: [
      { bench: 'pico', prompt: 'Select Charge and move the sample time to about 1.1 seconds. Compare the model with the prototype’s measured time constant.' },
      { bench: 'can', prompt: 'Switch from Replay baseline to Replay anomaly, then move through the recording to see which frame triggers a rule.' },
    ],
  },
  power: {
    title: 'Power systems',
    stops: [
      { bench: 'quality', prompt: 'Choose Sag and turn on the nominal reference. Compare the smaller trace with the original 120 V RMS reference.' },
      { bench: 'microgrid', prompt: 'Choose Islanded and step through the intervals. Watch where demand exceeds available solar and battery supply.' },
      { bench: 'utwind', prompt: 'Replay the 20 V and 68 V inputs. Use K2 to compare whether the load connects in each recorded case.' },
    ],
  },
  mechanical: {
    title: 'Robotics and mechanical',
    stops: [
      { bench: 'aries', prompt: 'Replay the game-piece path and follow how the green intake rollers guide the piece into the carrier.' },
      { bench: 'safespool', prompt: 'Follow the cable from Payoff through Guidance to Take-up. Look for where the guide controls its position on the reel.' },
    ],
  },
};

function tourForBench(tour, bench) {
  return Object.hasOwn(tours, tour) && tours[tour].stops.some(stop => stop.bench === bench) ? tour : null;
}

export function readWorkshopRoute(url, projects) {
  const requestedBench = url.searchParams.get('bench');
  const tour = url.searchParams.get('tour');
  const bench = Object.hasOwn(projects, requestedBench)
    ? requestedBench
    : Object.hasOwn(tours, tour) ? tours[tour].stops[0].bench : null;
  return { bench, tour: tourForBench(tour, bench) };
}

export function workshopRouteUrl(current, route, clearHash = false) {
  const url = new URL(current);
  for (const key of ['bench', 'tour']) {
    if (route[key]) url.searchParams.set(key, route[key]);
    else url.searchParams.delete(key);
  }
  if (clearHash) url.hash = '';
  return url;
}

export function mountWorkshopRoutes(root, projects, navigate) {
  const picker = root.querySelector('.workshop-guide');
  const summary = picker.querySelector('summary');
  const options = picker.querySelector('.guide-options');
  const index = root.querySelector('.studio-index');
  const toolbar = root.querySelector('.toolbar');
  const stage = root.querySelector('.stage');
  const heading = root.querySelector('#exhibit-title');
  const guide = root.querySelector('.guide-current');
  const name = guide.querySelector('[data-guide-name]');
  const previous = guide.querySelector('[data-guide-previous]');
  const next = guide.querySelector('[data-guide-next]');
  const exit = guide.querySelector('[data-guide-exit]');
  const instruction = root.querySelector('[data-guide-instruction]');
  let active = { bench: null, tour: null };

  function render(route) {
    active = route;
    guide.hidden = !route.tour;
    instruction.hidden = !route.tour;
    if (!route.tour) return;

    const tour = tours[route.tour];
    const position = tour.stops.findIndex(stop => stop.bench === route.bench);
    const stop = tour.stops[position];
    const nextStop = tour.stops[position + 1];
    name.textContent = tour.title + ' · ' + (position + 1) + ' of ' + tour.stops.length;
    instruction.textContent = stop.prompt;
    previous.disabled = position === 0;
    next.textContent = nextStop ? 'Next · ' + projects[nextStop.bench].label : 'Finish tour';
    exit.hidden = !nextStop;
  }

  function update({ bench = null, tour = active.tour, historyMode = 'push' } = {}) {
    const route = { bench, tour: tourForBench(tour, bench) };
    const clearHash = historyMode === 'push' && Boolean(bench) && active.bench !== bench;
    render(route);
    picker.open = false;
    if (historyMode === 'ignore') return;

    const url = workshopRouteUrl(window.location.href, route, clearHash);
    if (url.href !== window.location.href) {
      if (historyMode === 'replace') window.history.replaceState(window.history.state, '', url);
      else window.history.pushState(window.history.state, '', url);
    }
  }

  function finish() {
    update({ bench: active.bench, tour: null });
    (heading.getClientRects().length ? heading : summary).focus({ preventScroll: true });
  }

  for (const [id, tour] of Object.entries(tours)) {
    const button = document.createElement('button');
    button.type = 'button';
    const title = document.createElement('strong');
    title.textContent = tour.title;
    const route = document.createElement('span');
    route.textContent = tour.stops.map(stop => projects[stop.bench].label).join(' → ');
    button.append(title, route);
    button.addEventListener('click', event => {
      picker.open = false;
      navigate(tour.stops[0].bench, { tour: id, opener: summary, keyboard: event.detail === 0 });
    });
    options.append(button);
  }

  function changeStop(offset, event) {
    const tour = tours[active.tour];
    const position = tour.stops.findIndex(stop => stop.bench === active.bench);
    const stop = tour.stops[position + offset];
    if (stop) {
      if (stage.getBoundingClientRect().top < 0) toolbar.scrollIntoView({ block: 'start', behavior: 'instant' });
      navigate(stop.bench, { tour: active.tour, keyboard: event.detail === 0 });
    } else if (offset === 1) finish();
  }

  previous.addEventListener('click', event => changeStop(-1, event));
  next.addEventListener('click', event => changeStop(1, event));
  exit.addEventListener('click', finish);
  summary.addEventListener('click', () => { index.open = false; });
  index.querySelector('summary').addEventListener('click', () => { picker.open = false; });
  document.addEventListener('pointerdown', event => {
    if (!picker.contains(event.target)) picker.open = false;
  });
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || !picker.open) return;
    event.preventDefault();
    picker.open = false;
    summary.focus({ preventScroll: true });
  });
  window.addEventListener('popstate', () => {
    const route = readWorkshopRoute(new URL(window.location.href), projects);
    if (route.bench === active.bench) {
      render(route);
      return;
    }
    navigate(route.bench, { tour: route.tour, historyMode: 'ignore' });
  });
  picker.hidden = false;

  return { initial: readWorkshopRoute(new URL(window.location.href), projects), update };
}
