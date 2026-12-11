"""Featured engineering work and its evidence views on the portfolio homepage."""

from html import escape

from workshop_evidence import exhibit_gallery


def _featured_panel(project, presentation):
    project_id = escape(project['id'])
    station = presentation['station']
    result, context = presentation['observation']
    gallery = exhibit_gallery(
        station,
        view_names=presentation['views'],
        lead_preview=presentation.get('preview'),
        lead_alt=project.get('imageAlt'),
        eager_lead=False,
        initial_view=1 if station == 'can' else 0,
    )
    return f'''<article class="project-card featured-panel" id="{project_id}" data-featured-panel aria-labelledby="{project_id}-title">
        <div class="featured-media">{gallery}</div>
        <div class="featured-copy">
          <p class="featured-domain">{escape(project['domain'])}</p>
          <h3 id="{project_id}-title">{escape(project['title'])}</h3>
          <div class="featured-observation">
            <strong>{escape(result)}</strong><p>{escape(context)}</p>
          </div>
          <div class="featured-actions">
            <a class="featured-case" href="{escape(project['caseStudyPath'])}">Read case study <span aria-hidden="true">↗</span></a>
            <a class="featured-exhibit" href="?workshop=3d#station-{station}" data-walk-enter>Try in 3D <span aria-hidden="true">↗</span></a>
          </div>
          <details class="featured-scope">
            <summary>Build and limits</summary>
            <dl>
              <dt>Built</dt><dd>{escape(project['built'])}</dd>
              <dt>Evidence</dt><dd>{escape(project['evidence'])}</dd>
              <dt>Limits</dt><dd>{escape(project['limitations'])}</dd>
            </dl>
          </details>
          <a class="featured-source" href="{escape(project['link'])}">Source code <span aria-hidden="true">↗</span></a>
        </div>
      </article>'''


def featured_projects(featured, presentation, workshop_titles):
    choices = ''.join(
        f'<a id="choose-{escape(project["id"])}" href="#{escape(project["id"])}" data-featured-choice>'
        f'{escape(workshop_titles[presentation[project["id"]]["station"]])}</a>'
        for project in featured
    )
    panels = ''.join(_featured_panel(project, presentation[project['id']]) for project in featured)
    return f'''<section class="lab-projects site-shell" id="featured-work" aria-labelledby="featured-heading" data-featured-gallery>
      <header class="featured-heading">
        <h2 id="featured-heading">Selected engineering work</h2>
        <a class="featured-all" href="pages/initiatives.html">All projects <span aria-hidden="true">↗</span></a>
      </header>
      <nav aria-label="Featured projects"><div class="featured-choices" data-featured-choices>{choices}</div></nav>
      <div class="featured-panels">{panels}</div>
      <article class="lab-team-case">
        <img src="assets/images/aries/aries.jpg" loading="lazy" decoding="async" width="474" height="577" alt="Aries, the Spartan Apex robot, with its red Team 18444 plate">
        <div>
          <h3>Aries · Spartan Apex Robotics</h3>
          <p>Team 18444 adapted the chassis and intake to collect and carry up to three game balls.</p>
          <div class="featured-team-links">
            <a href="pages/project-spartan-apex-aries.html">Read the team case study</a>
            <a href="?workshop=3d#station-aries" data-walk-enter>Test the intake in 3D <span aria-hidden="true">↗</span></a>
          </div>
        </div>
      </article>
    </section>'''
