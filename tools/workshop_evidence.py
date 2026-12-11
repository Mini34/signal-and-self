"""Published project images and figures used by the workshop exhibits."""

from html import escape


EVIDENCE = {
    'pico': (
        ('assets/images/pico-2w-physical-annotated.webp', 2048, 1152,
         'Annotated hardware prototype',
         'The annotated prototype shows the Pico controller, INA219, OLED, capacitor, and switch, with close-ups of the capacitor and load resistor.'),
        ('assets/images/exhibits/pico-rc.webp', 1260, 720,
         'RC time constants',
         'The documented hardware measurements put the RC time constants between 1.076 and 1.079 seconds. This plot uses that range to illustrate the fitted charging profile.'),
    ),
    'microgrid': (
        ('assets/images/exhibits/microgrid-dispatch.webp', 1260, 720,
         'How sources cover an outage',
         'At 65% starting charge with no grid, the simulation uses solar and battery power. It records the gap separately when those sources cannot meet demand.'),
        ('assets/images/exhibits/microgrid-charge.webp', 1260, 720,
         'Battery reserve during an outage',
         'Starting charge changes the room available to discharge. The 25% scenario reaches the 15% reserve and stops further discharge.'),
    ),
    'quality': (
        ('assets/images/exhibits/quality-traces.webp', 1260, 720,
         'Nominal and sag waveforms',
         'Two synthetic 60 Hz traces share the same time axis. The 96 V RMS sag trace has lower amplitude than the 120 V RMS nominal trace.'),
        ('assets/images/exhibits/quality-thresholds.webp', 1260, 720,
         'How RMS becomes a diagnosis',
         'The documented 120 V model classifies values below 108 V as sag and above 132 V as swell. Values on either boundary remain in the normal band.'),
    ),
    'can': (
        ('assets/images/exhibits/can-baseline.webp', 1260, 720,
         'Benign replay',
         'Four synthetic frames pass the configured identifier, timing, payload, and continuity checks in the short baseline.'),
        ('assets/images/exhibits/can-findings.webp', 1260, 720,
         'Why the monitor flags a frame',
         'The local synthetic replay labels each triggered rule. The final two frames trigger identifier, timing, and payload checks, and the last frame also triggers the counter rule.'),
    ),
    'aries': (
        ('assets/images/aries/aries.jpg', 474, 577,
         'Competition build',
         'The side of the assembled team robot shows the drive wheels and wiring through the aluminum panels.'),
        ('assets/images/aries/chassis.jpg', 548, 731,
         'Waterjet-cut chassis',
         'The aluminum chassis plates before the wheels and bumpers were installed.'),
        ('assets/images/aries/midtake.jpg', 381, 270,
         'Ball transfer',
         'Elastic bands stretched between printed rollers move game balls up the ramp.'),
        ('assets/images/aries/aries-front.jpg', 1200, 1600,
         'Front intake',
         'The competition photo shows rubber bands between the green intake rollers.'),
        ('assets/images/aries/capacity.jpg', 305, 292,
         'Three-ball capacity in CAD',
         'A top view from the team CAD model shows how three game balls fit around the mechanisms.'),
    ),
    'trailhead': (
        ('assets/images/exhibits/trailhead-policy.webp', 1260, 720,
         'Policy answer with sources',
         'The fictional support workflow retrieves policy and returns an answer with traceable citations.'),
        ('assets/images/exhibits/trailhead-escalation.webp', 1260, 720,
         'Request that needs human review',
         'Requests outside the demo’s authority produce a structured escalation for human review. The demo is read-only.'),
    ),
}


def exhibit_gallery(project, *, root='', view_names=(), lead_preview=None, lead_alt=None, eager_lead=True, initial_view=0):
    case_view = bool(view_names)
    evidence = EVIDENCE[project]
    if case_view and len(view_names) != len(evidence):
        raise ValueError(f'{project}: {len(view_names)} evidence view names for {len(evidence)} items')
    if initial_view:
        evidence = evidence[initial_view:] + evidence[:initial_view]
        view_names = view_names[initial_view:] + view_names[:initial_view]
    figures = []
    for index, (src, width, height, title, caption) in enumerate(evidence):
        image_src = f'{root}{src}'
        if index == 0 and lead_preview is not None:
            preview, preview_width, preview_height = lead_preview
            image_src = f'{root}{preview}'
            width, height = preview_width, preview_height
        alt = lead_alt if index == 0 and lead_alt is not None else title
        prioritize = case_view and eager_lead and index == 0
        loading = 'eager' if prioritize else 'lazy'
        priority = ' fetchpriority="high"' if prioritize else ''
        figures.append(f'''
          <figure data-room-evidence-item>
            <a href="{root}{src}" data-room-evidence-open aria-label="Enlarge {escape(title)}">
              <img src="{image_src}" width="{width}" height="{height}" loading="{loading}" decoding="async"{priority} alt="{escape(alt)}">
              <span class="room-evidence-enlarge" aria-hidden="true">Enlarge ↗</span>
            </a>
            <figcaption><strong>{escape(title)}</strong><span>{escape(caption)}</span></figcaption>
          </figure>''')
    picker = ''
    if case_view:
        buttons = ''.join(
            f'<button type="button" data-room-evidence-pick="{index}" aria-pressed="{"true" if index == 0 else "false"}">{escape(name)}</button>'
            for index, name in enumerate(view_names)
        )
        picker = f'<div class="case-evidence-picker" data-room-evidence-picker hidden role="group" aria-label="Choose evidence view">{buttons}</div>'
    if not case_view:
        return f'''<section class="room-evidence" data-room-evidence aria-label="Project evidence">
        <div class="room-evidence-track">{''.join(figures)}</div>
        <div class="room-evidence-controls" data-room-evidence-controls hidden>
          <button type="button" data-room-evidence-prev aria-label="Previous evidence">←</button>
          <span data-room-evidence-counter aria-live="polite"></span>
          <button type="button" data-room-evidence-next aria-label="Next evidence">→</button>
        </div>
      </section>'''
    return f'''<section class="room-evidence" data-room-evidence aria-label="Project evidence">
        {picker}
        <div class="room-evidence-track">{''.join(figures)}</div>
      </section>'''


EVIDENCE_DIALOG = '''<dialog class="room-evidence-dialog" data-room-evidence-dialog aria-labelledby="room-evidence-dialog-title">
      <div class="room-evidence-dialog-inner">
        <header><h2 id="room-evidence-dialog-title" data-room-evidence-title></h2><button type="button" data-room-evidence-close aria-label="Close evidence viewer">×</button></header>
        <div class="room-evidence-frame" data-room-evidence-frame role="region" aria-label="Evidence image">
          <img data-room-evidence-image alt="">
        </div>
        <p data-room-evidence-caption></p>
        <div class="room-evidence-dialog-controls">
          <button type="button" data-room-evidence-modal-prev aria-label="Previous evidence image">←</button>
          <span data-room-evidence-modal-counter aria-live="polite"></span>
          <button type="button" data-room-evidence-modal-next aria-label="Next evidence image">→</button>
          <button type="button" data-room-evidence-zoom>Zoom in</button>
          <a data-room-evidence-original>Open source image</a>
        </div>
      </div>
    </dialog>'''
