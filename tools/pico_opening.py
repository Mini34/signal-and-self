"""Pico-led portfolio opening and prototype evidence."""

CASE = 'pages/project-pico-2w-ee-lab-tool.html'


def pico_opening():
    return '''<section class="pico-opening" data-pico-opening aria-labelledby="opening-title">
  <div class="pico-opening-inner">
    <div class="pico-opening-copy">
      <p class="pico-opening-role">Electrical Engineering · University of Toronto</p>
      <h1 id="opening-title">Mina Soliman</h1>
      <p class="pico-opening-lede">I build instruments and software to measure, test, and troubleshoot electrical systems.</p>
      <p class="pico-opening-availability">Seeking Summer 2027 internships · PEY Co-op</p>
      <div class="pico-opening-links">
        <a class="pico-opening-primary" href="#pico-evidence">See the Pico build <span aria-hidden="true">↓</span></a>
        <a class="pico-opening-secondary" href="#workbench" data-walk-enter>Enter 3D workshop <span aria-hidden="true">↓</span></a>
      </div>
    </div>
    <figure class="pico-opening-figure">
      <div class="pico-opening-stage" data-opening-stage>
        <div class="pico-opening-shot">
          <picture>
            <source media="(max-width: 760px)" srcset="assets/images/pico-opening-hero-small.webp">
            <img src="assets/images/pico-opening-hero.webp" width="1800" height="1200" fetchpriority="high" alt="3D reconstruction of the Pico 2 W prototype with jumper wires, a breadboard, an INA219 sensor, and an OLED display on a blue bench mat.">
          </picture>
          <button type="button" class="pico-opening-oled" data-opening-next aria-label="Advance the simulated capacitor charge" aria-controls="pico-opening-readout" hidden>
            <span class="pico-opening-oled-label" aria-hidden="true">Try the OLED</span>
          </button>
        </div>
      </div>
      <figcaption class="pico-opening-caption">
        <div class="pico-opening-caption-label"><strong>Pico 2 W bench instrument</strong><span>3D reconstruction of the prototype</span></div>
        <div class="pico-opening-readout" id="pico-opening-readout" role="status" aria-atomic="true">
          <span class="pico-opening-readout-label" data-opening-label>Capacitor charge model</span>
          <div class="pico-opening-readout-line"><strong data-opening-charge>63.2%</strong><span data-opening-time>1.076 s</span></div>
          <span class="pico-opening-meter" data-opening-meter aria-hidden="true"></span>
        </div>
      </figcaption>
    </figure>
  </div>
</section>'''


def pico_evidence():
    return f'''<section class="pico-proof" id="pico-evidence" aria-labelledby="pico-proof-title">
  <div class="pico-proof-inner site-shell">
    <div class="pico-proof-copy">
      <p class="pico-proof-kicker">Pico 2 W · Prototype evidence</p>
      <h2 id="pico-proof-title">Measured on hardware.</h2>
      <p>I designed and programmed a bench tool with five measurement modes, on-device readings, and a Wi-Fi dashboard.</p>
      <dl class="pico-proof-measurement">
        <dt>RC time constants from hardware tests</dt>
        <dd>1.076–1.079 <span>s</span></dd>
      </dl>
      <p>I calibrated the voltage measurements and checked shunt current against a separate reading.</p>
      <div class="pico-proof-links">
        <a href="{CASE}">Read the Pico case study <span aria-hidden="true">↗</span></a>
        <a href="?workshop=3d#station-pico" data-walk-enter>Use the 3D instrument <span aria-hidden="true">↗</span></a>
      </div>
    </div>
    <figure class="pico-proof-figure">
      <img src="assets/images/pico-2w-featured.webp" width="960" height="540" loading="lazy" decoding="async" alt="Annotated photograph of the built Pico 2 W bench instrument, with close-ups of the capacitor and the load resistor.">
      <figcaption>The built prototype, with component callouts and close-ups.</figcaption>
    </figure>
  </div>
</section>'''
