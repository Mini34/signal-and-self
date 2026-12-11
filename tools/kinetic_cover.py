"""The employer portfolio cover for Signal & Self."""


def kinetic_cover():
    return '''<section class="kinetic-cover" data-kinetic-cover aria-labelledby="opening-title">
  <div class="kinetic-cover-inner">
    <div class="kinetic-cover-copy">
      <p class="kinetic-cover-role">Electrical Engineering · University of Toronto</p>
      <h1 id="opening-title"><span>Mina</span> <span>Soliman</span></h1>
      <p class="kinetic-cover-lede">I build instruments and software to measure, test, and troubleshoot electrical systems.</p>
      <p class="kinetic-cover-availability">Seeking Summer 2027 internships · PEY Co-op</p>
      <div class="kinetic-cover-links">
        <a class="kinetic-cover-primary" href="workshop/">Explore the workshop <span aria-hidden="true">↗</span></a>
        <a class="kinetic-cover-secondary" href="#featured-work">Selected projects <span aria-hidden="true">↓</span></a>
      </div>
    </div>
    <div class="kinetic-cover-visual">
      <div class="kinetic-cover-stage" data-kinetic-stage role="group" aria-label="Interactive sphere. Use arrow keys to move it. Press Home to center it." aria-hidden="true">
        <div class="kinetic-cover-orb" data-kinetic-orb aria-hidden="true">
          <img src="assets/images/kinetic-cover-orb.webp" width="512" height="512" fetchpriority="high" decoding="async" draggable="false" alt="">
          <canvas data-kinetic-canvas hidden></canvas>
        </div>
      </div>
      <p class="kinetic-cover-hint" aria-hidden="true"><span>Move your cursor</span><span>Drag sideways</span></p>
      <button class="kinetic-cover-toggle" type="button" data-kinetic-toggle hidden>Pause motion</button>
    </div>
  </div>
</section>'''
