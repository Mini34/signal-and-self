"""Role-based routes through public project evidence in the workshop."""

from html import escape


TOURS = {
    'embedded': (
        'Embedded systems',
        'Explore a bench instrument, a network monitor, and a team-built robot.',
        (
            ('pico', 'Move the cursor along a fitted charge curve and compare it with the prototype’s recorded results.'),
            ('can', 'Replay synthetic traffic and use the frame log to explain what the monitor flagged.'),
            ('aries', 'Feed a ball through both intake revisions and see how the roller design changes the result.'),
        ),
    ),
    'power': (
        'Power & controls',
        'Start with electrical measurements, diagnose a waveform, then make decisions under a power limit.',
        (
            ('pico', 'Compare a circuit model with measured time constants from the prototype.'),
            ('quality', 'Switch synthetic traces and use the RMS reading to diagnose the waveform.'),
            ('microgrid', 'Cut grid supply and vary the starting charge to see when demand goes unserved.'),
        ),
    ),
    'operations': (
        'Technical operations',
        'Review how a system explains an exception, respects capacity, and handles a physical constraint.',
        (
            ('trailhead', 'Replay a fictional case to see when the service can answer from policy and when it needs human review.'),
            ('microgrid', 'Change supply and demand to see how the controller reports a shortfall while respecting battery reserve.'),
            ('aries', 'Try both intake revisions and see how many balls the carrier holds.'),
        ),
    ),
}

TOUR_EXPERIMENTS = {
    'pico': ('Compare the RC fit', 'Run Pico experiment',
             'The documented hardware fits range from 1.076 to 1.079 s. The on-screen curves are calculated from those values.'),
    'quality': ('Diagnose a waveform', 'Run waveform experiment',
                'The model detects sag below 108 V RMS and swell above 132 V RMS on the synthetic 120 V system.'),
    'microgrid': ('Respond to a power shortfall', 'Run dispatch experiment',
                  'The controller records any unserved load after applying its supply and reserve limits.'),
    'can': ('Explain a flagged frame', 'Run frame replay',
            'Each synthetic finding identifies the configured rule and the frame that triggered it.'),
    'aries': ('Test the revised intake', 'Run intake experiment',
              'The team widened the wheels and thinned the spokes so they could flex around the ball.'),
    'trailhead': ('Make a support decision', 'Run policy replay',
                  'The demo cites its policy evidence and sends duplicate-charge cases for human review.'),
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
            <span class="room-tour-summary" id="tour-{route}-summary">{escape(summary)}</span>
            <span class="room-tour-sequence">{sequence}</span>
            <span class="room-tour-card-progress" id="tour-{route}-progress" data-room-tour-card-progress="{route}" hidden></span>
            <span class="room-tour-start-label" aria-hidden="true">↗</span>'''
        attributes = (f'class="room-tour-card" data-room-tour-start aria-label="Start {escape(title)} tour" '
                      f'aria-describedby="tour-{route}-summary tour-{route}-progress"')
        cards.append(stop_link(route, stops[0][0], label, attributes))
    return f'''<div id="workshop-tours" class="room-tour-picker" data-room-tour-picker data-room-index-panel="tours" hidden>
            <p class="room-tour-intro">Choose the kind of work you want to see. Try the experiments or jump to any stop.</p>
            <div class="room-tour-cards">{''.join(cards)}</div>
          </div>'''


def tour_steps(station, project_titles):
    sections = []
    task, play, result = TOUR_EXPERIMENTS[station]
    for route, (title, _, stops) in TOURS.items():
        stations = [project for project, _ in stops]
        if station not in stations:
            continue
        index = stations.index(station)
        count = len(stations)
        links = []
        for number, project in enumerate(stations, 1):
            active = ' aria-current="step"' if station == project else ''
            label = (f'<span class="room-tour-stop-number" aria-hidden="true">{number}</span>'
                     f'<span>{escape(project_titles[project])}</span>'
                     '<span class="room-tour-stop-state" hidden> (experiment completed)</span>')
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
          <div class="room-tour-step-head">
            <p class="room-tour-eyebrow">{escape(title)} · Stop {index + 1} of {count}</p>
            <p class="room-tour-count" data-room-tour-count="{route}" role="status">0 of {count} completed</p>
          </div>
          <ol class="room-tour-stops" aria-label="Tour stops">{''.join(links)}</ol>
          <h3 class="room-tour-task">{escape(task)}</h3>
          <p class="room-tour-relevance">{escape(stops[index][1])}</p>
          <p class="room-tour-result" data-room-tour-result="{station}" hidden><strong>Finding</strong> {escape(result)}</p>
          <div class="room-tour-actions">
            <button class="room-tour-play" type="button" data-lab-tour-open="{station}"
              aria-controls="lab-tour-{station}" aria-expanded="false" hidden>{escape(play)}</button>
            {primary}
            <a class="room-tour-exit" data-room-tour-exit href="./#station-{station}">Leave tour</a>
          </div>
        </section>''')
    return ''.join(sections)


def tour_experiment(station, title, case_href):
    return f'''<section class="room-tour-experiment lab-console" data-lab-inline="{station}"
        id="lab-tour-{station}" aria-labelledby="lab-tour-{station}-title" hidden>
      <header>
        <h3 data-lab-inline-title id="lab-tour-{station}-title" tabindex="-1">{escape(title)} experiment</h3>
        <button type="button" data-lab-inline-close>Close experiment</button>
      </header>
      <div data-lab-inline-content></div>
      <footer><a data-room-tour-inline-next hidden></a><a href="{escape(case_href)}">Case study</a></footer>
    </section>'''
