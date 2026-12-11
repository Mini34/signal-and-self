const vertexSource = `#version 300 es
out vec2 point;
void main() {
  vec2 corner = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  point = corner * 2.0 - 1.0;
  gl_Position = vec4(point, 0.0, 1.0);
}`;

const fragmentSource = `#version 300 es
precision highp float;
in vec2 point;
uniform vec2 tilt;
out vec4 fragment;
vec3 rotateY(vec3 p, float angle) {
  float c = cos(angle), s = sin(angle);
  return vec3(c * p.x + s * p.z, p.y, -s * p.x + c * p.z);
}
void main() {
  const float radius = .81;
  vec2 p = point / radius;
  float distance = length(p);
  float coverage = 1.0 - smoothstep(1.0 - fwidth(distance), 1.0, distance);
  if (coverage <= 0.0) discard;
  vec3 normal = vec3(p, sqrt(max(0.0, 1.0 - dot(p, p))));
  vec3 reflection = reflect(vec3(0.0, 0.0, -1.0), normal);
  vec3 key = normalize(vec3(-.46 + tilt.x * .24, .57 + tilt.y * .17, .74));
  float light = max(dot(normal, key), 0.0);
  float fresnel = pow(1.0 - normal.z, 2.15);
  float upperGlow = smoothstep(-.62, .96, normal.y);
  vec3 color = mix(vec3(.016, .061, .046), vec3(.085, .37, .27), light * .73 + upperGlow * .18);
  color += fresnel * mix(vec3(.14, .51, .48), vec3(.60, .39, .15), smoothstep(.01, .85, -normal.y));
  color += exp(-4.2 * dot(p - vec2(.29, -.51), p - vec2(.29, -.51))) * vec3(.10, .14, .031);
  vec3 bandNormal = rotateY(normal, .42 + tilt.x * .52);
  float latitude = bandNormal.y + bandNormal.x * .22 + tilt.y * .11;
  float longitude = atan(bandNormal.x, bandNormal.z);
  float wave = .118 * sin(longitude * 9.0) * (.72 + .28 * cos(longitude * 4.0));
  float traceDistance = abs(latitude - wave + .039);
  float pulse = exp(-44.0 * traceDistance);
  float trace = 1.0 - smoothstep(.008, .010 + fwidth(traceDistance), traceDistance);
  color += pulse * vec3(.07, .35, .22) + trace * vec3(.38, .87, .63);
  float rimDistance = abs(abs(latitude + .039) - .206);
  float rim = 1.0 - smoothstep(.004, .007 + fwidth(rimDistance), rimDistance);
  color += rim * mix(vec3(.055, .15, .105), vec3(.51, .36, .15), light);
  vec2 streak = (reflection.xy - key.xy) * vec2(7.8, 2.35);
  float panel = exp(-dot(streak, streak)) * smoothstep(.14, .55, reflection.z);
  float glint = pow(max(dot(reflection, key), 0.0), 94.0);
  vec3 rimLight = normalize(vec3(.65, -.44, .62));
  float rimSpecular = pow(max(dot(reflection, rimLight), 0.0), 29.0);
  color += panel * vec3(.77, .96, .83) + glint * .35 + rimSpecular * vec3(.42, .30, .13);
  fragment = vec4(min(color, 1.0) * coverage, coverage);
}`;

function createRenderer(canvas) {
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, powerPreference: 'low-power' });
  if (!gl) return null;
  const compile = (type, source) => {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return shader;
    gl.deleteShader(shader);
    return null;
  };
  const vertex = compile(gl.VERTEX_SHADER, vertexSource);
  const fragment = compile(gl.FRAGMENT_SHADER, fragmentSource);
  if (!vertex || !fragment) {
    if (vertex) gl.deleteShader(vertex);
    if (fragment) gl.deleteShader(fragment);
    return null;
  }
  const program = gl.createProgram();
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return null;
  }
  gl.useProgram(program);
  const tilt = gl.getUniformLocation(program, 'tilt');
  return {
    resize(width, height) {
      const ratio = Math.min(2.5, Math.max(1.5, (window.devicePixelRatio || 1) * 1.2), Math.sqrt(2_400_000 / (width * height)));
      const w = Math.max(1, Math.round(width * ratio));
      const h = Math.max(1, Math.round(height * ratio));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        gl.viewport(0, 0, w, h);
      }
    },
    draw(x, y) {
      gl.uniform2f(tilt, x, y);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
}

function mount(root) {
  const stage = root.querySelector('[data-kinetic-stage]');
  const orb = root.querySelector('[data-kinetic-orb]');
  const canvas = root.querySelector('[data-kinetic-canvas]');
  const still = orb?.querySelector('img');
  const toggle = root.querySelector('[data-kinetic-toggle]');
  if (!stage || !orb || !canvas || !still) return;

  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let renderer = null;
  try { renderer = createRenderer(canvas); } catch { renderer = null; }
  const position = { x: 0, y: 0 };
  const target = { x: 0, y: 0 };
  let bounds = stage.getBoundingClientRect();
  let frame = 0;
  let lastTime = 0;
  let visible = true;
  let paused = false;
  let lost = false;
  let resolutionQuery;
  let touch = null;

  const motionOn = () => Boolean(renderer && !lost && !reduceMotion.matches && !paused);
  const render = () => {
    const x = bounds.width ? position.x / bounds.width : 0;
    const y = bounds.height ? position.y / bounds.height : 0;
    orb.style.setProperty('--kinetic-x', `${position.x.toFixed(2)}px`);
    orb.style.setProperty('--kinetic-y', `${position.y.toFixed(2)}px`);
    orb.dataset.kineticX = position.x.toFixed(2);
    orb.dataset.kineticY = position.y.toFixed(2);
    renderer?.draw(x / .15, -y / .12);
  };
  const syncState = () => {
    const on = motionOn();
    root.dataset.kineticMotion = on ? 'on' : 'off';
    if (toggle) {
      toggle.hidden = !renderer || reduceMotion.matches;
      toggle.textContent = paused ? 'Resume motion' : 'Pause motion';
    }
    stage.toggleAttribute('tabindex', on);
    if (on) stage.tabIndex = 0;
    stage.setAttribute('aria-hidden', String(!on));
    canvas.hidden = !on;
    still.hidden = on;
    if (!on) {
      cancelAnimationFrame(frame);
      frame = lastTime = 0;
      target.x = position.x = 0;
      target.y = position.y = 0;
    }
    render();
  };
  const schedule = () => {
    if (!frame && visible && motionOn()) frame = requestAnimationFrame(tick);
  };
  function tick(time) {
    frame = 0;
    const dt = lastTime ? Math.min((time - lastTime) / 1000, .06) : 1 / 60;
    lastTime = time;
    const alpha = 1 - Math.exp(-dt / .12);
    position.x += (target.x - position.x) * alpha;
    position.y += (target.y - position.y) * alpha;
    if (Math.abs(target.x - position.x) + Math.abs(target.y - position.y) < .12) {
      position.x = target.x;
      position.y = target.y;
      lastTime = 0;
    } else schedule();
    render();
  }
  const reset = () => { target.x = target.y = 0; schedule(); };
  const setTarget = (clientX, clientY) => {
    const { left, top } = stage.getBoundingClientRect();
    const dx = Math.max(-1, Math.min(1, ((clientX - left) / bounds.width - .5) * 2));
    const dy = Math.max(-1, Math.min(1, ((clientY - top) / bounds.height - .5) * 2));
    target.x = dx * bounds.width * .15;
    target.y = dy * bounds.height * .12;
    schedule();
  };
  const onPointerMove = (event) => {
    if (!motionOn()) return;
    if (event.pointerType === 'touch') {
      if (touch?.id !== event.pointerId) return;
      const dx = event.clientX - touch.x;
      const dy = event.clientY - touch.y;
      if (Math.hypot(dx, dy) < 7) return;
      touch.intent ??= Math.abs(dx) > Math.abs(dy) ? 'drag' : 'scroll';
      if (touch.intent === 'scroll') return;
      target.x = Math.max(-bounds.width * .15, Math.min(bounds.width * .15, dx * .85));
      target.y = 0;
      schedule();
    } else setTarget(event.clientX, event.clientY);
  };
  const onPointerDown = (event) => {
    if (motionOn() && event.pointerType === 'touch' && event.isPrimary) {
      touch = { id: event.pointerId, x: event.clientX, y: event.clientY, intent: null };
    }
  };
  const onPointerUp = (event) => {
    if (touch?.id === event.pointerId) { touch = null; reset(); }
  };
  const onKeyDown = (event) => {
    if (!motionOn() || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home'].includes(event.key)) return;
    if (event.target.closest('a, button, input, textarea, select')) return;
    event.preventDefault();
    if (event.key === 'Home') target.x = target.y = 0;
    if (event.key === 'ArrowLeft') target.x = Math.max(-bounds.width * .15, target.x - bounds.width * .05);
    if (event.key === 'ArrowRight') target.x = Math.min(bounds.width * .15, target.x + bounds.width * .05);
    if (event.key === 'ArrowUp') target.y = Math.max(-bounds.height * .12, target.y - bounds.height * .04);
    if (event.key === 'ArrowDown') target.y = Math.min(bounds.height * .12, target.y + bounds.height * .04);
    schedule();
  };
  const resize = () => {
    bounds = stage.getBoundingClientRect();
    if (!bounds.width || !bounds.height || !renderer) return;
    const size = orb.offsetWidth;
    if (!size) return;
    renderer.resize(size, size);
    render();
  };
  const watchResolution = () => {
    resolutionQuery?.removeEventListener('change', watchResolution);
    resolutionQuery = matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`);
    resolutionQuery.addEventListener('change', watchResolution, { once: true });
    resize();
  };

  toggle?.addEventListener('click', () => { paused = !paused; syncState(); });
  root.addEventListener('pointermove', onPointerMove, { passive: true });
  root.addEventListener('pointerleave', reset);
  stage.addEventListener('pointerdown', onPointerDown, { passive: true });
  stage.addEventListener('pointerup', onPointerUp, { passive: true });
  stage.addEventListener('pointercancel', onPointerUp, { passive: true });
  stage.addEventListener('keydown', onKeyDown);
  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    lost = true;
    renderer = null;
    syncState();
  });
  reduceMotion.addEventListener('change', syncState);
  new ResizeObserver(resize).observe(stage);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) schedule();
    else { cancelAnimationFrame(frame); frame = lastTime = 0; }
  }).observe(stage);
  syncState();
  watchResolution();
}

document.querySelectorAll('[data-kinetic-cover]').forEach(mount);
