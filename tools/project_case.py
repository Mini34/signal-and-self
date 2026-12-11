"""Interactive, source-backed case studies for the engineering projects."""

from html import escape

from employer_lab import experiment_dialog
from workshop_evidence import EVIDENCE, EVIDENCE_DIALOG, exhibit_gallery


PRESENTATION = {
    'project-pico-2w-ee-lab-tool': {
        'station': 'pico',
        'views': ('Prototype photo', 'RC time constants'),
        'observation': ('1.076–1.079 s', 'RC time constants measured on the hardware prototype.'),
        'experiment': 'Try the RC experiment',
        'related': 'project-power-quality-lab',
        'preview': ('assets/images/pico-2w-featured.webp', 960, 540),
    },
    'project-power-quality-lab': {
        'station': 'quality',
        'views': ('Voltage waveforms', 'Classification thresholds'),
        'observation': ('96 V RMS', 'The modeled voltage sag against a 120 V RMS nominal waveform.'),
        'experiment': 'Compare waveforms',
        'related': 'project-microgrid-controller-sim',
    },
    'project-microgrid-controller-sim': {
        'station': 'microgrid',
        'views': ('Dispatch during an outage', 'Battery reserve'),
        'observation': ('15% reserve', 'The simulated battery stops discharging when it reaches its reserve.'),
        'experiment': 'Run the dispatch model',
        'related': 'project-can-bus-anomaly-lab',
    },
    'project-can-bus-anomaly-lab': {
        'station': 'can',
        'views': ('Baseline replay', 'Flagged frames'),
        'observation': ('Four rule types', 'Identifier, timing, payload, and counter checks on synthetic frames.'),
        'experiment': 'Replay the CAN trace',
        'related': 'project-trailhead-support-api',
    },
    'project-trailhead-support-api': {
        'station': 'trailhead',
        'views': ('Policy and sources', 'Escalation decision'),
        'observation': ('Cited policy answers', 'The replay shows which policy supports an answer and when a request needs review.'),
        'experiment': 'Replay a support request',
        'related': 'project-pico-2w-ee-lab-tool',
    },
}


def project_opening(project, presentation, status):
    gallery = exhibit_gallery(
        presentation['station'],
        root='../',
        view_names=presentation['views'],
        lead_preview=presentation.get('preview'),
        lead_alt=project.get('imageAlt'),
    )
    result, context = presentation['observation']
    return f'''<section class="case-opening" aria-labelledby="case-title">
  <div class="case-opening-inner site-shell">
    <div class="case-opening-copy">
      <p class="case-domain">{escape(project['domain'])}</p>
      <h1 id="case-title">{escape(project['title'])}</h1>
      <p class="case-summary">{escape(project['built'])}</p>
      <p class="case-status">{escape(status)} · {project['year']}</p>
      <div class="case-observation">
        <strong>{escape(result)}</strong>
        <span>{escape(context)}</span>
      </div>
      <div class="case-actions">
        <button class="case-action-primary" type="button" data-lab-open="{presentation['station']}" hidden>{escape(presentation['experiment'])} <span aria-hidden="true">→</span></button>
        <a class="case-action-secondary" href="#validation">See validation <span aria-hidden="true">↓</span></a>
      </div>
    </div>
    <div class="case-media">{gallery}</div>
  </div>
</section>'''


def source_links(project, station):
    links = [
        ('Source code', project['repository']),
        ('Project README', project['documentation']),
    ]
    if station == 'microgrid':
        links.append(('Standalone outage simulator', 'engineering-demo.html?focus=power#simulator'))

    main = ''.join(f'<a href="{escape(url)}">{label} <span aria-hidden="true">↗</span></a>' for label, url in links)
    if station != 'pico':
        return f'<div class="case-sources">{main}</div>'

    photos = (
        ('Original overview', 'imageOriginalSource'),
        ('Capacitor close-up', 'imageCapacitorSource'),
        ('Load-resistor close-up', 'imageResistorSource'),
        ('Image accuracy review', 'imageReviewSource'),
    )
    originals = ''.join(f'<li><a href="{escape(project[key])}">{label}</a></li>' for label, key in photos)
    return f'''<div class="case-sources">{main}</div>
      <details class="case-photo-sources">
        <summary>Original prototype images</summary>
        <p>The leaders on the annotated photo identify components. The close-ups come from the project’s original photographs.</p>
        <ul>{originals}</ul>
      </details>'''


def project_case(project, related, checked_date):
    presentation = PRESENTATION[project['id']]
    status = project.get('statusLabel', 'Completed · Tested')
    station = presentation['station']
    role = f'<h3>My role</h3><p>{escape(project["role"])}</p>' if project.get('role') else ''
    related_page = related['caseStudyPath'].removeprefix('pages/')
    opening = project_opening(project, presentation, status)
    return f'''<article class="project-case" data-lab>
{opening}
<div class="case-body">
  <div class="case-reading-layout site-shell">
    <nav class="case-index" aria-label="Case study sections">
      <a href="#validation">Validation</a>
      <a href="#design">Design</a>
      <a href="#limits">Limits</a>
      <a href="#sources">Sources</a>
    </nav>
    <div class="case-reading">
      <section class="case-chapter" id="validation" tabindex="-1" aria-labelledby="validation-title">
        <h2 id="validation-title">Validation</h2>
        <p>{escape(project['evidence'])}</p>
        <h3>Result</h3>
        <p>{escape(project['result'])}</p>
      </section>
      <section class="case-chapter" id="design" tabindex="-1" aria-labelledby="design-title">
        <h2 id="design-title">Design</h2>
        <p class="case-problem">{escape(project['problem'])}</p>
        <p>{escape(project['impact'])}</p>
        <h3>Approach</h3>
        <p>{escape(project['approach'])}</p>
        {role}
      </section>
      <section class="case-chapter" id="limits" tabindex="-1" aria-labelledby="limits-title">
        <h2 id="limits-title">Limits</h2>
        <p>{escape(project['limitations'])}</p>
        <h3>Next step</h3>
        <p>{escape(project['nextStep'])}</p>
      </section>
      <section class="case-chapter" id="sources" tabindex="-1" aria-labelledby="sources-title">
        <h2 id="sources-title">Sources</h2>
        <p>Project documentation checked {escape(checked_date)}.</p>
        {source_links(project, station)}
      </section>
      <nav class="case-project-links" aria-label="Continue exploring projects">
        <a href="../index.html?workshop=3d#station-{station}">Explore this exhibit in 3D <span aria-hidden="true">↗</span></a>
        <a href="{escape(related_page)}"><span>Related project</span><strong>{escape(related['title'])} <span aria-hidden="true">→</span></strong></a>
      </nav>
    </div>
  </div>
</div>
{EVIDENCE_DIALOG}
{experiment_dialog(include_navigation=False)}
</article>'''


def project_social_image(project):
    presentation = PRESENTATION[project['id']]
    lead = presentation.get('preview') or EVIDENCE[presentation['station']][0]
    return lead[0].removeprefix('assets/images/')
