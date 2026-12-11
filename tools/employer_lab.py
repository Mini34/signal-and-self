"""Employer-focused landing page and readable web résumé."""


def home_content(featured, project_card):
    cards = ''.join(project_card(p, compact=True) for p in featured)
    stations = [
        ('pico', '01', 'Measure', 'Pico 2 W', 'Work with a measurement from a real bench prototype.', 'pages/project-pico-2w-ee-lab-tool.html'),
        ('microgrid', '02', 'Dispatch', 'Microgrid', 'Balance limited sources against demand.', 'pages/project-microgrid-controller-sim.html'),
        ('quality', '03', 'Diagnose', 'Power quality', 'Read a waveform and identify a condition.', 'pages/project-power-quality-lab.html'),
        ('can', '04', 'Inspect', 'CAN network', 'Spot a suspicious pattern in synthetic traffic.', 'pages/project-can-bus-anomaly-lab.html'),
    ]
    panels = ''.join(f'''<article class="station-card station-{key}"><div class="station-top"><span>STATION / {number}</span><span aria-hidden="true">↗</span></div><p class="station-verb">{verb}</p><h3>{title}</h3><p>{desc}</p><div class="station-actions"><button type="button" data-lab-open="{key}" hidden>Open station <span aria-hidden="true">↗</span></button><a href="{href}">Case study <span aria-hidden="true">↗</span></a></div></article>''' for key, number, verb, title, desc, href in stations)
    hotspots = ''.join(
        f'<button type="button" class="lab-hotspot hotspot-{key}" data-lab-open="{key}" hidden>'
        f'<span class="lab-hotspot-number" aria-hidden="true">{number}</span><span>{title}</span></button>'
        for key, number, _verb, title, _description, _href in stations
    )
    return f'''<section class="employer-lab" id="lab" data-lab aria-labelledby="lab-heading">
      <div class="lab-hero site-shell">
        <div>
          <p class="lab-kicker">Mina Soliman · University of Toronto</p>
          <h1 id="lab-heading">Engineering,<br><em>tested.</em></h1>
        </div>
        <div class="lab-hero-info">
          <p>Electrical Engineering BASc + PEY Co-op. I build measurement tools and simulations that make electrical systems easier to understand.</p>
          <span class="lab-availability"><i aria-hidden="true"></i> Seeking Summer 2027 internships</span>
          <div class="lab-hero-actions"><a href="#fieldbook">60-second overview <span aria-hidden="true">↓</span></a><a href="pages/resume.html">View résumé <span aria-hidden="true">↗</span></a></div>
        </div>
      </div>
      <div class="lab-frame site-shell" id="workbench">
        <div class="lab-toolbar">
          <div><strong>The workbench</strong><span>Choose an instrument or run all four stations.</span></div>
          <div class="lab-toolbar-actions">
            <button class="lab-switch" type="button" data-lab-sound aria-pressed="false" hidden>Sound</button>
            <button class="lab-switch" type="button" data-lab-motion aria-pressed="false" hidden>Pause motion</button>
            <button class="lab-primary" type="button" data-lab-start hidden>Run a systems check <span aria-hidden="true">→</span></button>
            <noscript><a class="lab-secondary" href="#station-index">Browse the stations ↓</a></noscript>
          </div>
        </div>
        <div class="lab-scene">
          <picture>
            <source media="(max-width: 760px)" srcset="assets/images/employer-lab-small.webp">
            <img src="assets/images/employer-lab.webp" width="1520" height="856" fetchpriority="high" alt="">
          </picture>
          <div class="lab-hotspots" aria-label="Workbench instruments">{hotspots}</div>
        </div>
        <div class="lab-progress-strip"><p data-lab-progress aria-live="polite"></p><a href="#station-index">Station index <span aria-hidden="true">↓</span></a></div>
      </div>
      <div class="lab-stations site-shell" id="station-index"><div class="lab-section-heading"><div><h2>Explore the stations</h2></div><p>Try a small interactive challenge, or go straight to the case study. Each station is based on a documented project.</p></div><div class="station-grid">{panels}</div></div>
      <dialog data-lab-dialog aria-labelledby="lab-dialog-title"><div class="lab-console"><header><div><p class="lab-kicker">INTERACTIVE STATION</p><h2 id="lab-dialog-title" data-lab-title></h2></div><button type="button" data-lab-close>Close <span aria-hidden="true">×</span></button></header><div data-lab-content></div><footer><a data-lab-case>Case study ↗</a><button type="button" data-lab-next hidden>Next station →</button></footer></div></dialog>
    </section>
    <section class="lab-overview site-shell" id="fieldbook"><div><h2>60-second overview</h2></div><div><p>I’m a first-year electrical engineering student interested in embedded systems, power and the practical work of turning measurements into useful decisions.</p><p>My projects connect circuit measurements, Python simulations and clear documentation. I make the assumptions and limits visible so the work can be checked and built on.</p><div class="lab-quicklinks"><a href="#featured-work">Projects ↘</a><a href="pages/resume.html">Résumé ↗</a><a href="#contact">Contact ↘</a></div></div></section>
    <section class="lab-projects site-shell" id="featured-work"><div class="lab-section-heading"><div><h2>Selected engineering work</h2></div><p>Explore the build, the test evidence and the limits behind each project.</p></div><div class="lab-project-grid">{cards}</div>
      <article class="lab-team-case">
        <img src="assets/images/aries/aries.jpg" loading="lazy" width="474" height="577" alt="Aries, the Spartan Apex robot, with its red Team 18444 plate">
        <div><h3>Aries · Spartan Apex Robotics</h3><p>Team 18444 built a compact FTC robot to collect and carry up to three game balls. The case study shows how the team adapted the chassis and intake.</p>
        <a href="pages/project-spartan-apex-aries.html">Read the team case study</a></div>
      </article>
      <a class="lab-text-link" href="pages/initiatives.html">View all projects <span aria-hidden="true">↗</span></a></section>
    <section class="lab-skills site-shell" id="skills"><span id="now" class="lab-anchor"></span>
      <div><h2>Skills in practice</h2><p>Roles I’m interested in and how my projects relate to the work.</p></div>
      <div class="lab-skill-list">
        <article><div><h3>Electrical engineering</h3><p>Embedded instrumentation, circuit measurements, and constrained power-system simulation.</p><a href="pages/project-pico-2w-ee-lab-tool.html">Pico 2 W case study</a></div></article>
        <article><div><h3>Operations and analysis</h3><p>Deterministic test scenarios, inspection of faults, and measurement-driven decisions.</p><a href="pages/project-power-quality-lab.html">Power quality case study</a></div></article>
        <article><div><h3>Policy and standards</h3><p>I’m interested in how teams turn written rules into testable requirements. My Trailhead demo models citations, rule checks, and escalation in a fictional workflow.</p><a href="pages/project-trailhead-support-api.html">Trailhead case study</a></div></article>
        <article><div><h3>Technical sales and applications</h3><p>I’m interested in explaining how a product works, when it fits, and which limits a customer should know. My instrumentation work shows how I document those details.</p><a href="pages/project-pico-2w-ee-lab-tool.html">Instrumentation evidence</a></div></article>
      </div>
    </section>
    <section class="lab-contact site-shell" id="contact"><span id="selected-notes" class="lab-anchor"></span><h2>Contact Mina</h2><p>Interested in my projects or looking for a Summer 2027 intern? I’d be glad to connect.</p><div class="lab-quicklinks"><a href="https://www.linkedin.com/in/contact-mina-soliman/">LinkedIn ↗</a><a href="https://github.com/Mini34">Source projects ↗</a><a href="pages/resume.html">Résumé ↗</a></div></section>'''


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
