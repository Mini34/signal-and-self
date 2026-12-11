"""Employer-focused landing page and readable web résumé."""

from pico_opening import pico_evidence, pico_opening
from workshop_evidence import EVIDENCE_DIALOG, exhibit_gallery
from workshop_bench import bench_controls
from workshop_tours import tour_experiment, tour_picker, tour_steps


def experiment_dialog(*, include_navigation=True):
    footer = (
        '<footer><a data-lab-case>Read the case study</a>'
        '<button type="button" data-lab-next hidden>Next experiment →</button></footer>'
        if include_navigation else ''
    )
    return f"""<dialog data-lab-dialog aria-labelledby="lab-dialog-title">
      <div class="lab-console">
        <header>
          <div><p class="lab-kicker" data-lab-kicker>Project experiment</p><h2 id="lab-dialog-title" data-lab-title></h2></div>
          <button type="button" data-lab-close>Close <span aria-hidden="true">×</span></button>
        </header>
        <div data-lab-content></div>
        {footer}
      </div>
    </dialog>"""


def home_content(featured, project_card):
    cards = ''.join(project_card(p, compact=True) for p in featured)
    projects = [
        ('pico', '01', 'Pico 2 W', 'Instrument', 'pages/project-pico-2w-ee-lab-tool.html', 21, 55, 'A Pico 2 W bench instrument for five kinds of measurements.', 'A Pico 2 W coordinates an INA219, ADC, display and Wi-Fi dashboard across five measurement modes.', 'Hardware prototype: calibrated voltage and independently checked shunt current; RC fits of 1.076–1.079 s. The latest source guard and replacement display driver still need hardware rechecks.'),
        ('microgrid', '02', 'Microgrid', 'Dispatch', 'pages/project-microgrid-controller-sim.html', 39, 36, 'What happens when demand meets limited supply?', 'A Python controller dispatches solar, battery and grid power within explicit constraints.', 'Deterministic scenarios expose energy balance and unserved load. The scope is supervisory dispatch. Voltage dynamics and protection are outside its model.'),
        ('quality', '03', 'Power quality', 'Waveforms', 'pages/project-power-quality-lab.html', 58, 43, 'Turn sampled waveforms into useful measurements.', 'A Python lab calculates RMS, power factor and frequency, then classifies synthetic conditions.', 'Repeatable waveform fixtures and tests make the results inspectable. The inputs are synthetic.'),
        ('can', '04', 'CAN network', 'Signals', 'pages/project-can-bus-anomaly-lab.html', 76, 44, 'Find unusual patterns in network traffic.', 'A defensive rule engine examines synthetic CAN identifiers, timing, payloads and counters.', 'The public tests exercise explainable findings. The tests use synthetic frames and thresholds that need system-specific calibration for physical networks.'),
        ('aries', '05', 'Aries', 'Robotics', 'pages/project-spartan-apex-aries.html', 18, 79, 'A competition robot that gathers and carries up to three game balls.', 'Spartan Apex Robotics team 18444 developed Aries to collect and carry up to three game balls.', 'The team case study documents how the chassis and intake evolved for the game.'),
        ('trailhead', '06', 'Trailhead API', 'Backend', 'pages/project-trailhead-support-api.html', 89, 60, 'Build boundaries into a support workflow.', 'A FastAPI demonstration combines policy retrieval, deterministic business tools and structured escalation.', 'Automated tests mock model calls. The business and data are fictional. The demo is read-only.'),
    ]
    hotspots = ''.join(f'<a class="room-hotspot" data-room-open="{key}" draggable="false" aria-label="{title}" data-room-x="{x}" data-room-y="{y}" style="--room-anchor-x:{x}%;--room-anchor-y:{y}%" href="{href}"><span class="room-hotspot-dot" aria-hidden="true"></span><span class="room-hotspot-label">{title}</span></a>' for key, number, title, kind, href, x, y, summary, body, evidence in projects)
    project_titles = {key: title for key, _, title, *_ in projects}
    station_targets = ''.join(
        f'<span class="room-station-target" id="station-{key}" aria-hidden="true"></span>'
        for key in project_titles
    )
    briefs = ''.join(project_brief(key, number, title, kind, href, summary, body, evidence,
                                  tour_steps(key, project_titles))
                     for key, number, title, kind, href, _, _, summary, body, evidence in projects)
    map_pins = ''.join(
        f'<a href="{href}" data-room-map-pin data-room-open="{key}" aria-label="Open {title} on map" '
        f'style="--room-anchor-x:{x}%;--room-anchor-y:{y}%"><span aria-hidden="true">{number}</span></a>'
        for key, number, title, _, href, x, y, *_ in projects
    )
    first_exhibit = 'quality'
    walk_projects = sorted(projects, key=lambda project: project[0] != first_exhibit)
    walk_pins = ''.join(
        f'<a class="room-walk-pin" href="{href}" data-room-open="{key}" hidden>'
        f'{"Try the oscilloscope" if key == first_exhibit else title}</a>'
        for key, _, title, _, href, *_ in walk_projects
    )
    index = ''.join(f'<a data-room-open="{key}" data-room-x="{x}" data-room-y="{y}" href="{href}"><span>{number} / {kind}</span><strong>{title}</strong><span aria-hidden="true">↗</span></a>' for key, number, title, kind, href, x, y, summary, body, evidence in projects)
    featured_work = f"""<section class="lab-projects site-shell" id="featured-work"><div class="lab-section-heading"><div><h2>Selected engineering work</h2></div><p>Explore the build, the test evidence and the limits behind each project.</p></div><div class="lab-project-grid">{cards}</div>
      <article class="lab-team-case">
        <img src="assets/images/aries/aries.jpg" loading="lazy" width="474" height="577" alt="Aries, the Spartan Apex robot, with its red Team 18444 plate">
        <div><h3>Aries · Spartan Apex Robotics</h3><p>Team 18444 built a compact FTC robot to collect and carry up to three game balls. The case study shows how the team adapted the chassis and intake.</p>
        <a href="pages/project-spartan-apex-aries.html">Read the team case study</a></div>
      </article>
      <a class="lab-text-link" href="pages/initiatives.html">View all projects <span aria-hidden="true">↗</span></a></section>"""
    return f'''{pico_opening()}
    {pico_evidence()}
    <section class="employer-lab workshop" id="lab" data-lab data-workshop aria-labelledby="lab-heading">
      {station_targets}
      <div class="workshop-stage" id="workbench" tabindex="-1">
        <div class="room-window" data-room-window aria-label="Engineering workshop. Use the arrow keys to look around.">
          <div class="room-world" data-room-world>
            <picture>
              <source media="(max-width: 760px)" type="image/avif" srcset="assets/images/workshop-room-small.avif">
              <source media="(max-width: 760px)" type="image/webp" srcset="assets/images/workshop-room-small.webp">
              <img src="assets/images/workshop-room.webp" width="1536" height="864" loading="lazy" decoding="async" draggable="false" alt="">
            </picture>
            <div class="room-equipment-highlight" data-room-equipment-highlight aria-hidden="true" hidden></div>
            <div class="room-hotspots" aria-label="Explore projects in the workbench">{hotspots}</div>
          </div>
          <div class="room-walkthrough" data-walk-host hidden>
            <canvas data-walk-canvas tabindex="0" aria-label="Walkable engineering workshop" aria-describedby="walk-help"></canvas>
            <div class="room-walk-anchors" data-walk-anchors role="group" aria-label="Projects in view">{walk_pins}</div>
            <div class="room-walk-controls" data-walk-controls role="group" aria-label="Walk controls">
              <p id="walk-help">
                <span class="room-walk-mouse-help">Click the floor to move. Drag to look.</span>
                <span class="room-walk-touch-help">Tap the floor.<br>Drag to look.</span>
                <span class="room-walk-hold-help">Hold arrows or WASD to walk.</span>
                <span class="room-walk-step-help">Use arrows or WASD to step.</span>
              </p>
              <div class="room-walk-direction">
                <button type="button" data-walk-move="forward" aria-label="Walk forward">↑</button>
                <button type="button" data-walk-move="left" aria-label="Step left">←</button>
                <button type="button" data-walk-move="back" aria-label="Walk backward">↓</button>
                <button type="button" data-walk-move="right" aria-label="Step right">→</button>
              </div>
            </div>
          </div>
        </div>
        <div class="room-identity"><h2 id="lab-heading">Engineering workshop</h2>
          <p class="room-walk-intro">Choose an instrument to run it.</p>
          <button type="button" class="room-walk-button" data-walk-toggle hidden>Walk in 3D <span aria-hidden="true">↗</span></button>
          <a class="room-tour-trigger" data-room-index-toggle data-room-tour-picker-toggle href="#featured-work" hidden>Guided tours</a>
        </div>
        <p class="room-walk-status" data-walk-status role="status"></p>
        <p class="room-hint">Choose an object or drag to look around.</p>
        <div class="room-toolbar" aria-label="Workbench controls"><button type="button" data-room-back hidden>← Back to workbench</button><button type="button" data-room-prev hidden aria-label="Previous project">←</button><button type="button" data-room-next hidden aria-label="Next project">→</button><button type="button" class="room-view-toggle" data-walk-toggle-detail hidden>Walk in 3D</button><button type="button" data-room-reset hidden>Reset view</button><button type="button" data-room-labels aria-pressed="true" hidden>Hide labels</button><button type="button" data-room-motion aria-pressed="false" hidden>Pause motion</button><a href="#fieldbook" aria-label="Recruiter overview">Overview</a></div>
        <aside class="room-panel" data-room-panel aria-label="Project details">{briefs}</aside>
        <aside class="room-index" id="workshop-index" data-room-index hidden aria-label="Project index">
          <div class="room-index-head"><div><h2>Project index</h2></div><button type="button" data-room-index-close aria-label="Close project index">×</button></div>
          <div class="room-index-views" role="group" aria-label="Project index views">
            <button class="room-index-view" type="button" data-room-index-view="projects" aria-controls="workshop-projects" aria-pressed="true">All projects</button>
            <button class="room-index-view" type="button" data-room-index-view="tours" aria-controls="workshop-tours" aria-pressed="false">Guided tours</button>
          </div>
          <div id="workshop-projects" data-room-index-panel="projects">
            <div class="room-map" role="group" aria-label="Workshop map">{map_pins}</div>
            <nav aria-label="Project index">{index}</nav>
            <div class="room-index-actions"><a href="#featured-work" data-room-index-close>Browse the cases</a>
            <button type="button" data-lab-start hidden>Run all six experiments</button><button type="button" data-lab-sound aria-pressed="false" hidden>Experiment sound</button></div>
            <p data-lab-progress class="room-progress" aria-live="polite"></p>
          </div>
          {tour_picker(project_titles)}
        </aside>
      </div>
      {experiment_dialog()}
    </section>
    {featured_work}
    {EVIDENCE_DIALOG}
    <section class="lab-overview site-shell" id="fieldbook"><div><h2>60-second overview</h2></div><div><p>I’m a first-year electrical engineering student interested in embedded systems, power and the practical work of turning measurements into useful decisions.</p><p>My projects connect circuit measurements, Python simulations and clear documentation. I make the assumptions and limits visible so the work can be checked and built on.</p><div class="lab-quicklinks"><a class="room-tour-trigger" data-room-index-toggle data-room-tour-picker-toggle href="#featured-work" hidden>Guided tours</a><a href="#featured-work">Projects ↘</a><a href="pages/resume.html">Résumé ↗</a><a href="#contact">Contact ↘</a></div></div></section>
    <section class="lab-skills site-shell" id="skills"><span id="now" class="lab-anchor"></span>
      <div><h2>Skills in practice</h2><p>Roles I’m interested in and how my projects relate to the work.</p></div>
      <div class="lab-skill-list">
        <article><div><h3>Electrical engineering</h3><p>Embedded instrumentation, circuit measurements, and constrained power-system simulation.</p><a href="pages/project-pico-2w-ee-lab-tool.html">Pico 2 W case study</a></div></article>
        <article><div><h3>Operations and analysis</h3><p>Deterministic test scenarios, inspection of faults, and measurement-driven decisions.</p><a href="pages/project-power-quality-lab.html">Power quality case study</a></div></article>
        <article><div><h3>Policy and standards</h3><p>I’m interested in how teams turn written rules into testable requirements. My Trailhead demo models citations, rule checks, and escalation in a fictional workflow.</p><a href="pages/project-trailhead-support-api.html">Trailhead case study</a></div></article>
        <article><div><h3>Technical sales and applications</h3><p>I’m interested in explaining how a product works, when it fits, and which limits a customer should know. My instrumentation work shows how I document those details.</p><a href="pages/project-pico-2w-ee-lab-tool.html">Instrumentation evidence</a></div></article>
      </div>
    </section>
    <section class="lab-contact site-shell" id="contact"><span id="selected-notes" class="lab-anchor"></span><h2 tabindex="-1">Contact Mina</h2><p>Interested in my projects or looking for a Summer 2027 intern? I’d be glad to connect.</p><div class="lab-quicklinks"><a href="https://www.linkedin.com/in/contact-mina-soliman/">LinkedIn ↗</a><a href="https://github.com/Mini34">Source projects ↗</a><a href="pages/resume.html">Résumé ↗</a></div></section>'''


def project_brief(key, number, title, kind, href, summary, body, evidence, guided_steps):
    bench = bench_controls(key)
    replay_exhibit = key in ('can', 'trailhead')
    case_link = f'<a href="{href}">Full case study</a>'
    eyebrow = f'<div class="room-brief-topline"><p class="room-eyebrow">PROJECT {number} / {kind}</p>{case_link}</div>'
    playable_bench_first = key in ('pico', 'aries', 'can', 'trailhead')
    inspector = '''<section class="pico-inspector" data-pico-inspector aria-labelledby="pico-inspector-heading" hidden>
          <h3 id="pico-inspector-heading">Inspect the prototype</h3>
          <p class="pico-inspector-intro">Select a part in the 3D view or below.</p>
          <div class="pico-inspector-parts" role="group" aria-label="Prototype parts">
            <button type="button" data-pico-part="overview" aria-pressed="true">Overview</button>
            <button type="button" data-pico-part="controller" aria-pressed="false">Pico 2 W</button>
            <button type="button" data-pico-part="sensor" aria-pressed="false">INA219</button>
            <button type="button" data-pico-part="display" aria-pressed="false">OLED</button>
            <button type="button" data-pico-part="rc" aria-pressed="false">RC circuit</button>
            <button type="button" data-pico-part="switch" aria-pressed="false">Switch</button>
          </div>
          <div class="pico-inspector-notes" aria-live="polite" aria-atomic="true">
            <p data-pico-part-note="overview">This reconstruction follows the prototype photos. The gallery shows the original build and component close-ups.</p>
            <p data-pico-part-note="controller" hidden>The Pico 2 W runs MicroPython, coordinates the measurements, and shares instrument state with the display and Wi-Fi interface.</p>
            <p data-pico-part-note="sensor" hidden>The INA219 reads bus voltage and the drop across the shunt. I independently checked the shunt current on the prototype.</p>
            <p data-pico-part-note="display" hidden>The OLED presents instrument information locally. The replacement display driver still needs a hardware recheck.</p>
            <p data-pico-part-note="rc" hidden>The RC mode measures a capacitor’s charging response. The prototype’s documented time constants are 1.076–1.079 seconds.</p>
            <p data-pico-part-note="switch" hidden>The manual ON/OFF switch gives the operator direct control during bench checks.</p>
          </div>
        </section>''' if key == 'pico' else ''
    model = f'''<details class="room-model">
        <summary>Inspect an illustrative 3D model</summary>
        <p>The study model highlights the parts. See the project photos and case study for the documented build.</p>
        <div data-room-model="{key}"></div>
      </details>''' if key in ('pico', 'aries') else ''
    return f'''<article class="room-brief" data-room-brief="{key}" hidden>
        {eyebrow}
        <h2 tabindex="-1">{title}</h2>
        <p class="room-brief-lede">{summary}</p>
        {guided_steps}
        {bench if playable_bench_first else ''}
        {tour_experiment(key, title, href)}
        {inspector}
        {bench if not playable_bench_first else ''}
        <div class="room-brief-actions">
          <button type="button" data-lab-open="{key}" hidden>{'Full replay' if replay_exhibit else 'Run the experiment'}</button>
          <button type="button" class="js-only room-share" data-room-share="{key}" hidden>Copy project link</button>
        </div>
        {exhibit_gallery(key)}
        {model}
        <div class="room-brief-rule"><h3>The work</h3><p>{body}</p><h3>Evidence &amp; limits</h3><p>{evidence}</p></div>
      </article>'''

def resume_content(pdf_available):
    pdf = (
        '<a class="lab-primary" href="../assets/downloads/Mina_Soliman_Resume.pdf" download>'
        'Download résumé PDF <span aria-hidden="true">↓</span></a>'
        if pdf_available else ''
    )
    projects = [
        (
            'Pico 2 W EE Lab Tool', 'pico-2w-ee-lab-tool',
            'Built an embedded instrument with five modes, an INA219, an OLED, and a Wi-Fi dashboard. '
            'Documented calibrated voltage, an independent current check, and RC fits of 1.076–1.079 s.',
        ),
        (
            'Microgrid Controller Simulation', 'microgrid-controller-sim',
            'Built a Python dispatch model for solar, battery, and grid supply. '
            'Tested grid interruptions, energy balance, and unserved load with explicit battery and grid limits.',
        ),
        (
            'Power Quality Lab', 'power-quality-lab',
            'Implemented RMS, power factor, and frequency calculations for synthetic waveforms. '
            'Tested sag, swell, and no-load cases against repeatable fixtures.',
        ),
        (
            'CAN Bus Anomaly Lab', 'can-bus-anomaly-lab',
            'Built explainable detection rules for synthetic CAN identifiers, timing, payload ranges, and rolling counters. '
            'Documented where timing and payload thresholds need system-specific calibration.',
        ),
        (
            'Trailhead Customer Support API', 'trailhead-support-api',
            'Built a fictional FastAPI support workflow with cited policy retrieval and structured escalation. '
            'Kept authorization and business rules in tested Python code.',
        ),
    ]
    project_rows = ''.join(
        f'<div class="resume-project"><h3>{title}</h3><p>{summary}</p>'
        f'<a href="project-{slug}.html">Read case study <span aria-hidden="true">↗</span></a></div>'
        for title, slug, summary in projects
    )
    return f'''<article class="resume-page site-shell">
      <p class="lab-kicker">Résumé</p>
      <div class="resume-heading">
        <div>
          <h1>Mina Soliman</h1>
          <p>Electrical Engineering · University of Toronto</p>
          <p>Seeking Summer 2027 engineering internships</p>
        </div>
        <div class="resume-actions">
          {pdf}
          <button type="button" class="lab-secondary js-only" data-print-resume hidden>Print résumé</button>
          <a href="https://www.linkedin.com/in/contact-mina-soliman/">LinkedIn <span aria-hidden="true">↗</span></a>
          <a href="https://github.com/Mini34">Source projects <span aria-hidden="true">↗</span></a>
        </div>
        <p class="resume-print-links"><a href="https://www.linkedin.com/in/contact-mina-soliman/">linkedin.com/in/contact-mina-soliman</a> ·
          <a href="https://github.com/Mini34">github.com/Mini34</a></p>
      </div>
      <section>
        <h2>Education</h2>
        <h3>University of Toronto</h3>
        <p>Bachelor of Applied Science (BASc) in Electrical Engineering + PEY Co-op</p>
        <p>First year, 2026–27</p>
      </section>
      <section><h2>Selected engineering projects</h2>{project_rows}</section>
      <section>
        <h2>Technical skills</h2>
        <p>Python · MicroPython · FastAPI · I²C · Circuit measurements · Calibration · Simulation · Automated testing · Technical documentation</p>
      </section>
    </article>'''
