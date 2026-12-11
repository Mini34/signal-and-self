"""Role-based routes through public project evidence in the workshop."""

from html import escape


TOURS = {
    'embedded': (
        'Embedded systems',
        'Explore a bench instrument, a network monitor, and a team-built robot.',
        (
            ('pico', 'Look for calibrated voltage, the independent shunt check, and the RC fit. Together they show how the firmware was checked against a physical circuit.'),
            ('can', 'Replay the synthetic traffic and inspect which rule and frame explain each finding. This shows how the monitor makes its decisions available for review.'),
            ('aries', 'Compare the chassis, intake, and CAD photos to see how the robotics team fit competing mechanisms into a small footprint.'),
        ),
    ),
    'power': (
        'Power & controls',
        'Start with electrical measurements, diagnose a waveform, then make decisions under a power limit.',
        (
            ('pico', 'Start with the annotated prototype and documented RC time constants. The hardware evidence connects a circuit model to measurements and their limits.'),
            ('quality', 'Compare the nominal and sag waveforms, then use the RMS threshold in the experiment. The synthetic inputs make the diagnosis repeatable.'),
            ('microgrid', 'Try an outage and vary the starting charge. The dispatch model records unserved load when available sources cannot meet demand.'),
        ),
    ),
    'operations': (
        'Technical operations',
        'Review how a system explains an exception, respects capacity, and handles a physical constraint.',
        (
            ('trailhead', 'Compare the cited policy response with the human-review path. The read-only demo shows when a request needs human review.'),
            ('microgrid', 'Compare the outage and reserve plots. They show how a controller exposes a shortfall while respecting a minimum battery charge.'),
            ('aries', 'Inspect the intake and three-ball CAD image. The team’s packaging decisions connect a capacity target to the available space.'),
        ),
    ),
}


def stop_link(route, station, label, attributes=''):
    return (f'<a href="?tour={route}#station-{station}" data-room-tour="{route}" '
            f'data-room-open="{station}" {attributes}>{label}</a>')


def tour_picker(project_titles):
    cards = []
    for route, (title, summary, stops) in TOURS.items():
        sequence = ' &#8594; '.join(escape(project_titles[station]) for station, _ in stops)
        label = f'''
            <strong class="room-tour-title">{escape(title)}</strong>
            <span class="room-tour-summary">{escape(summary)}</span>
            <span class="room-tour-sequence">{sequence}</span>
            <span class="room-tour-start-label" aria-hidden="true">↗</span>'''
        attributes = f'class="room-tour-card" data-room-tour-start aria-label="Start {escape(title)} tour"'
        cards.append(stop_link(route, stops[0][0], label, attributes))
    return f'''<div id="workshop-tours" class="room-tour-picker" data-room-tour-picker data-room-index-panel="tours" hidden>
            <p class="room-tour-intro">Choose a route to see three projects through the work you’re hiring for.</p>
            <div class="room-tour-cards">{''.join(cards)}</div>
          </div>'''


def tour_steps(station, project_titles):
    sections = []
    for route, (title, _, stops) in TOURS.items():
        stations = [project for project, _ in stops]
        if station not in stations:
            continue
        index = stations.index(station)
        count = len(stations)
        links = []
        for number, project in enumerate(stations, 1):
            active = ' aria-current="step"' if station == project else ''
            label = (f'<span aria-hidden="true">{number}</span>'
                     f'<span>{escape(project_titles[project])}</span>')
            links.append(f'<li>{stop_link(route, project, label, active)}</li>')
        if index + 1 < count:
            following = stations[index + 1]
            primary = stop_link(route, following, f'Next · {escape(project_titles[following])} →',
                                'class="room-tour-continue"')
        else:
            primary = ('<a class="room-tour-continue" href="pages/resume.html">View résumé ↗</a>'
                       '<a href="#contact" data-room-tour-contact>Contact Mina ↓</a>')
        sections.append(f'''<section class="room-tour-step" data-room-tour-step="{route}"
          data-room-tour-order="{index + 1}" aria-label="{escape(title)} tour" hidden>
          <div class="room-tour-step-head"><p class="room-tour-eyebrow">{escape(title)} · Stop {index + 1} of {count}</p></div>
          <ol class="room-tour-stops" aria-label="Tour stops">{''.join(links)}</ol>
          <p class="room-tour-relevance">{escape(stops[index][1])}</p>
          <div class="room-tour-actions">{primary}
            <a class="room-tour-exit" data-room-tour-exit href="./#station-{station}">Leave tour</a>
          </div>
        </section>''')
    return ''.join(sections)
