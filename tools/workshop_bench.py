"""Accessible controls for the workshop's live instrument models."""


def bench_controls(project_key):
    if project_key == 'pico':
        return '''<section class="bench-panel pico-bench" data-pico-bench aria-labelledby="pico-bench-title">
  <h3 id="pico-bench-title">Capacitor charge model</h3>
  <p class="bench-panel-intro">Sample the RC curve at each time constant. In 3D, click the OLED to sample and the switch to toggle power.</p>
  <div class="pico-bench-face" role="status" aria-atomic="true">
    <div class="bench-readings">
      <div><span>Charge</span><strong data-pico-value="charge">63.2%</strong></div>
      <div><span>Elapsed time</span><strong data-pico-value="time">1.076 s</strong></div>
      <div><span>Power</span><strong data-pico-value="power">On</strong></div>
    </div>
    <span class="pico-bench-meter" aria-hidden="true"></span>
  </div>
  <div class="bench-options" role="group" aria-label="Capacitor model controls">
    <button type="button" data-pico-next>Advance charge</button>
    <button type="button" data-pico-power aria-pressed="true">Power switch</button>
    <button type="button" data-pico-reset>Reset charge</button>
  </div>
</section>'''
    if project_key == 'aries':
        return '''<section class="bench-panel aries-bench" data-aries-bench data-aries-outcome="ready" aria-labelledby="bench-aries-title">
  <h3 id="bench-aries-title">Test the intake</h3>
  <p class="bench-panel-intro">Use Feed ball or select the purple ball or rollers in 3D.</p>
  <div class="bench-options" role="group" aria-label="Roller design">
    <button type="button" data-aries-action="early" aria-pressed="true">Early wheels</button>
    <button type="button" data-aries-action="revised" aria-pressed="false">Revised wheels</button>
  </div>
  <div class="bench-options" role="group" aria-label="Intake controls">
    <button type="button" data-aries-action="feed">Feed ball</button>
    <button type="button" data-aries-action="empty">Empty carrier</button>
  </div>
  <div class="aries-bench-readout" role="status" aria-atomic="true">
    <div class="aries-bench-capacity">
      <span>Carrier <strong data-aries-bench-count>0 of 3</strong></span>
      <span class="aries-bench-slots" aria-hidden="true">
        <i data-aries-carrier-slot></i><i data-aries-carrier-slot></i><i data-aries-carrier-slot></i>
      </span>
    </div>
    <p data-aries-bench-status>Feed a ball to see where the early wheels catch.</p>
  </div>
</section>'''
    if project_key == 'quality':
        return '''<section class="bench-panel" data-bench-station="quality" aria-labelledby="bench-quality-title" hidden>
  <h3 id="bench-quality-title">Power quality instrument</h3>
  <p class="bench-panel-intro">Explore synthetic 120 V nominal waveforms. Select a signal here or click the scope screen to cycle through them.</p>
  <div class="bench-options" role="group" aria-label="Signal condition">
    <button type="button" data-bench-option="nominal" aria-pressed="true">Nominal</button>
    <button type="button" data-bench-option="sag" aria-pressed="false">Sag</button>
    <button type="button" data-bench-option="swell" aria-pressed="false">Swell</button>
  </div>
  <div class="bench-readings" aria-live="polite" aria-atomic="true">
    <div><span>Voltage</span><strong data-bench-value="voltage">120 V RMS</strong></div>
    <div><span>Classification</span><strong data-bench-value="classification">Normal</strong></div>
  </div>
</section>'''
    if project_key == 'microgrid':
        return '''<section class="bench-panel" data-bench-station="microgrid" aria-labelledby="bench-microgrid-title" hidden>
  <h3 id="bench-microgrid-title">Microgrid dispatch model</h3>
  <p class="bench-panel-intro">Explore modeled dispatch in 15-minute intervals. Move the slider or select the monitor to advance an interval.</p>
  <div class="bench-options" role="group" aria-label="Grid condition">
    <button type="button" data-bench-option="connected" aria-pressed="true">Connected</button>
    <button type="button" data-bench-option="outage" aria-pressed="false">Outage</button>
  </div>
  <label class="bench-interval" for="bench-microgrid-interval">Interval
    <input id="bench-microgrid-interval" type="range" data-bench-interval min="0" max="7" step="1" value="5">
  </label>
  <div class="bench-readings" aria-live="polite" aria-atomic="true">
    <div><span>Time</span><strong data-bench-value="time">—</strong></div>
    <div><span>Demand</span><strong data-bench-value="demand">—</strong></div>
    <div><span>Solar</span><strong data-bench-value="solar">—</strong></div>
    <div><span>Battery</span><strong data-bench-value="battery">—</strong></div>
    <div><span>Grid</span><strong data-bench-value="grid">—</strong></div>
    <div><span>Unserved</span><strong data-bench-value="unserved">—</strong></div>
    <div><span>Charge</span><strong data-bench-value="charge">—</strong></div>
  </div>
</section>'''
    if project_key == 'can':
        return '''<section class="bench-panel replay-bench" data-can-bench aria-labelledby="bench-can-title">
  <h3 id="bench-can-title">CAN frame monitor</h3>
  <p class="bench-panel-intro">Step through the synthetic recording on the analyzer screen or with the controls below.</p>
  <div class="bench-options" role="group" aria-label="CAN recording">
    <button type="button" data-can-replay="baseline" aria-pressed="true">Baseline</button>
    <button type="button" data-can-replay="anomaly" aria-pressed="false">Inspect anomaly</button>
    <button type="button" data-can-next>Next frame</button>
  </div>
  <div class="replay-bench-result" role="status" aria-atomic="true">
    <div class="bench-readings">
      <div><span>Frame</span><strong data-can-index>1 of 4</strong></div>
      <div><span>Identifier</span><strong data-can-id>0x120</strong></div>
      <div><span>Flags so far</span><strong data-can-flags>0</strong></div>
    </div>
    <p data-can-finding>No configured rule flags through this frame.</p>
  </div>
</section>'''
    if project_key == 'trailhead':
        return '''<section class="bench-panel replay-bench" data-trailhead-bench aria-labelledby="bench-trailhead-title">
  <h3 id="bench-trailhead-title">Support desk</h3>
  <p class="bench-panel-intro">Choose a response to a fictional request. You can use the laptop screen or the controls here.</p>
  <label class="bench-case-label" for="bench-support-case">Support case
    <select id="bench-support-case" data-trailhead-case></select>
  </label>
  <p class="bench-case-request" data-trailhead-request></p>
  <div class="bench-options" role="group" aria-label="Respond to the support case">
    <button type="button" data-trailhead-response="0" aria-pressed="false"></button>
    <button type="button" data-trailhead-response="1" aria-pressed="false"></button>
  </div>
  <div class="replay-bench-result" role="status" aria-atomic="true">
    <strong data-trailhead-outcome>Awaiting response</strong>
    <p data-trailhead-trace>Choose a response to see the decision and its evidence.</p>
  </div>
</section>'''
    return ''
