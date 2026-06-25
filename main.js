import { createNoise } from './noise.js';
import { AudioEngine } from './audio.js';

const PALETTES = {
  ocean: {
    bg: [3, 5, 8],
    primary: [62, 232, 196],
    secondary: [40, 160, 200],
    tertiary: [255, 120, 80],
    glow: 'rgba(62, 232, 196,',
  },
  ember: {
    bg: [8, 4, 3],
    primary: [255, 140, 60],
    secondary: [255, 80, 40],
    tertiary: [255, 220, 100],
    glow: 'rgba(255, 140, 60,',
  },
  void: {
    bg: [2, 2, 6],
    primary: [180, 140, 255],
    secondary: [100, 80, 200],
    tertiary: [220, 200, 255],
    glow: 'rgba(180, 140, 255,',
  },
};

const PHASES = ['dormant', 'stirring', 'awakening', 'alive', 'transcendent'];

class Particle {
  constructor(w, h) {
    this.reset(w, h, true);
  }

  reset(w, h, random = false) {
    this.x = random ? Math.random() * w : w / 2 + (Math.random() - 0.5) * 40;
    this.y = random ? Math.random() * h : h / 2 + (Math.random() - 0.5) * 40;
    this.vx = (Math.random() - 0.5) * 0.5;
    this.vy = (Math.random() - 0.5) * 0.5;
    this.life = Math.random();
    this.maxLife = 0.4 + Math.random() * 0.6;
    this.size = 0.5 + Math.random() * 2;
    this.hue = Math.random();
    this.type = Math.random() < 0.7 ? 0 : Math.random() < 0.5 ? 1 : 2;
    this.alpha = 0;
    this.targetAlpha = 0.3 + Math.random() * 0.7;
  }
}

class Ripple {
  constructor(x, y, power = 1) {
    this.x = x;
    this.y = y;
    this.r = 0;
    this.maxR = 80 + power * 120;
    this.power = power;
    this.life = 1;
  }

  update() {
    this.r += 3 + this.power * 2;
    this.life = 1 - this.r / this.maxR;
    return this.life > 0;
  }
}

const canvas = document.getElementById('world');
const ctx = canvas.getContext('2d', { alpha: false });
const intro = document.getElementById('intro');
const hud = document.getElementById('hud');
const cursor = document.getElementById('cursor');
const breathFill = document.getElementById('breathFill');
const depthVal = document.getElementById('depthVal');
const entityVal = document.getElementById('entityVal');
const phaseLabel = document.getElementById('phaseLabel');
const hintText = document.getElementById('hintText');

const audio = new AudioEngine();
const noise = createNoise(1337);
const noise2 = createNoise(777);

let W, H, dpr;
let particles = [];
let ripples = [];
let palette = PALETTES.ocean;
let mode = 'ocean';

const state = {
  awakened: false,
  stillness: 0,
  stillStart: null,
  mouseX: 0,
  mouseY: 0,
  prevMouseX: 0,
  prevMouseY: 0,
  mouseSpeed: 0,
  holding: false,
  breath: 0,
  depth: 0,
  time: 0,
  phase: 0,
  targetCount: 0,
};

function resize() {
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  W = window.innerWidth;
  H = window.innerHeight;
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  canvas.style.width = W + 'px';
  canvas.style.height = H + 'px';
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function initParticles(count) {
  particles = [];
  for (let i = 0; i < count; i++) {
    particles.push(new Particle(W, H));
  }
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function colorMix(c1, c2, t) {
  return [
    lerp(c1[0], c2[0], t),
    lerp(c1[1], c2[1], t),
    lerp(c1[2], c2[2], t),
  ];
}

function getParticleColor(p) {
  const colors = [palette.primary, palette.secondary, palette.tertiary];
  const base = colors[p.type];
  const pulse = 0.85 + Math.sin(state.time * 2 + p.hue * 10) * 0.15;
  return base.map(c => c * pulse);
}

function flowAngle(x, y, t) {
  const scale = 0.002;
  const n = noise(x * scale, y * scale + t * 0.0003);
  const n2 = noise2(x * scale * 1.3 + 100, y * scale * 1.3 + t * 0.0002);
  return Math.atan2(n, n2) * 2;
}

function updateStillness() {
  if (!state.awakened) {
    if (state.stillStart === null) state.stillStart = performance.now();
    const elapsed = (performance.now() - state.stillStart) / 1000;
    state.stillness = Math.min(1, elapsed / 4.5);

    if (state.stillness >= 0.85 && state.mouseSpeed < 2) {
      awaken();
    }
    return;
  }

  if (state.mouseSpeed < 1.5 && !state.holding) {
    state.stillness = Math.min(1, state.stillness + 0.002);
  } else {
    state.stillness = Math.max(0, state.stillness - 0.008);
  }
}

async function awaken() {
  if (state.awakened) return;
  state.awakened = true;

  await audio.wake();
  intro.classList.add('dissolve');
  hud.hidden = false;
  requestAnimationFrame(() => hud.classList.add('visible'));

  state.targetCount = 800;
  initParticles(800);

  for (const p of particles) {
    p.alpha = 0;
    p.x = W / 2 + (Math.random() - 0.5) * 20;
    p.y = H / 2 + (Math.random() - 0.5) * 20;
  }

  spawnRipple(W / 2, H / 2, 3);
  audio.ripple(W / 2, H / 2, 2);

  hintText.textContent = 'you waited. now breathe life into the deep.';
}

function spawnRipple(x, y, power = 1) {
  ripples.push(new Ripple(x, y, power));
  if (ripples.length > 12) ripples.shift();
}

function updateParticles() {
  const count = particles.length;
  const targetCount = Math.floor(800 + state.depth * 40 + state.breath * 400);
  state.targetCount = targetCount;

  while (particles.length < targetCount && particles.length < 3500) {
    const p = new Particle(W, H);
    p.x = state.mouseX + (Math.random() - 0.5) * 60;
    p.y = state.mouseY + (Math.random() - 0.5) * 60;
    p.alpha = 0;
    particles.push(p);
  }

  const breathForce = state.holding ? state.breath * 0.8 : -state.breath * 0.15;
  state.breath = state.holding
    ? Math.min(1, state.breath + 0.012)
    : Math.max(0, state.breath - 0.006);

  audio.setBreath(state.breath);

  for (let i = 0; i < particles.length; i++) {
    const p = particles[i];

    const angle = flowAngle(p.x, p.y, state.time);
    const flowStrength = 0.15 + state.stillness * 0.1;
    p.vx += Math.cos(angle) * flowStrength;
    p.vy += Math.sin(angle) * flowStrength;

    for (const r of ripples) {
      const dx = p.x - r.x;
      const dy = p.y - r.y;
      const dist = Math.sqrt(dx * dx + dy * dy) || 1;
      const ring = Math.abs(dist - r.r);
      if (ring < 30 && r.life > 0) {
        const force = (1 - ring / 30) * r.life * r.power * 0.4;
        p.vx += (dx / dist) * force;
        p.vy += (dy / dist) * force;
      }
    }

    if (state.awakened) {
      const dx = state.mouseX - p.x;
      const dy = state.mouseY - p.y;
      const dist = Math.sqrt(dx * dx + dy * dy) || 1;
      const radius = 80 + state.breath * 200;

      if (dist < radius) {
        const strength = (1 - dist / radius) * (breathForce + 0.05);
        p.vx += (dx / dist) * strength * 2;
        p.vy += (dy / dist) * strength * 2;
      }
    }

    p.vx *= 0.96;
    p.vy *= 0.96;
    p.x += p.vx;
    p.y += p.vy;

    if (p.x < -20) p.x = W + 20;
    if (p.x > W + 20) p.x = -20;
    if (p.y < -20) p.y = H + 20;
    if (p.y > H + 20) p.y = -20;

    if (state.awakened) {
      p.alpha = lerp(p.alpha, p.targetAlpha * (0.5 + state.breath * 0.5), 0.02);
    }

    p.life += 0.001;
    if (p.life > p.maxLife && particles.length > 800) {
      p.reset(W, H);
      p.x = Math.random() * W;
      p.y = Math.random() * H;
      p.alpha = 0;
    }
  }

  ripples = ripples.filter(r => r.update());

  state.depth = Math.min(120, state.depth + state.breath * 0.02 + state.stillness * 0.005);
  state.phase = Math.min(4, Math.floor(state.depth / 25));
}

function drawConnections() {
  const connectDist = 60 + state.breath * 40;
  const maxChecks = Math.min(particles.length, 600);

  ctx.lineWidth = 0.5;
  for (let i = 0; i < maxChecks; i += 2) {
    const a = particles[i];
    if (a.alpha < 0.1) continue;

    for (let j = i + 1; j < Math.min(i + 8, maxChecks); j++) {
      const b = particles[j];
      const dx = a.x - b.x;
      const dy = a.y - b.y;
      const dist = dx * dx + dy * dy;
      if (dist < connectDist * connectDist) {
        const alpha = (1 - Math.sqrt(dist) / connectDist) * a.alpha * b.alpha * 0.35;
        const c = getParticleColor(a);
        ctx.strokeStyle = `${palette.glow}${alpha})`;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
    }
  }
}

function drawParticles() {
  for (const p of particles) {
    if (p.alpha < 0.02) continue;
    const c = getParticleColor(p);
    const r = p.size * (1 + state.breath * 0.5);

    const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 3);
    grad.addColorStop(0, `rgba(${c[0]},${c[1]},${c[2]},${p.alpha})`);
    grad.addColorStop(0.4, `rgba(${c[0]},${c[1]},${c[2]},${p.alpha * 0.3})`);
    grad.addColorStop(1, `rgba(${c[0]},${c[1]},${c[2]},0)`);

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r * 3, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawRipples() {
  for (const r of ripples) {
    ctx.strokeStyle = `${palette.glow}${r.life * 0.3})`;
    ctx.lineWidth = 1.5 * r.life;
    ctx.beginPath();
    ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawBackground() {
  const [br, bg, bb] = palette.bg;
  const depthShift = state.depth * 0.3;
  ctx.fillStyle = `rgb(${br},${bg},${Math.min(255, bb + depthShift)})`;
  ctx.fillRect(0, 0, W, H);

  if (state.awakened) {
    const grd = ctx.createRadialGradient(
      state.mouseX, state.mouseY, 0,
      state.mouseX, state.mouseY, 300 + state.breath * 400
    );
    const c = palette.primary;
    grd.addColorStop(0, `rgba(${c[0]},${c[1]},${c[2]},${0.03 + state.breath * 0.06})`);
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, W, H);
  }
}

function drawIntroGlow() {
  if (state.awakened) return;
  const intensity = state.stillness;
  const cx = W / 2;
  const cy = H / 2;
  const r = 40 + intensity * 120;

  const grd = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
  grd.addColorStop(0, `rgba(62, 232, 196, ${intensity * 0.15})`);
  grd.addColorStop(0.5, `rgba(40, 160, 200, ${intensity * 0.05})`);
  grd.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grd;
  ctx.fillRect(0, 0, W, H);
}

function updateHUD() {
  breathFill.style.setProperty('--breath', state.breath.toFixed(3));
  depthVal.textContent = `${Math.floor(state.depth)}m`;
  entityVal.textContent = particles.length.toLocaleString();
  phaseLabel.textContent = PHASES[state.phase];
}

function render() {
  state.time = performance.now();

  const dx = state.mouseX - state.prevMouseX;
  const dy = state.mouseY - state.prevMouseY;
  state.mouseSpeed = Math.sqrt(dx * dx + dy * dy);
  state.prevMouseX = state.mouseX;
  state.prevMouseY = state.mouseY;

  updateStillness();
  if (state.awakened) updateParticles();

  drawBackground();
  drawIntroGlow();

  if (state.awakened) {
    ctx.globalCompositeOperation = 'lighter';
    drawConnections();
    drawParticles();
    drawRipples();
    ctx.globalCompositeOperation = 'source-over';
    updateHUD();
  }

  requestAnimationFrame(render);
}

function setMode(newMode) {
  mode = newMode;
  palette = PALETTES[mode];
  document.documentElement.style.setProperty('--accent',
    mode === 'ocean' ? '#3ee8c4' : mode === 'ember' ? '#ff8c3c' : '#b48cff');
  document.documentElement.style.setProperty('--accent-dim',
    mode === 'ocean' ? 'rgba(62, 232, 196, 0.35)' :
    mode === 'ember' ? 'rgba(255, 140, 60, 0.35)' : 'rgba(180, 140, 255, 0.35)');
  audio.setPalette(mode);
  document.querySelectorAll('.mode-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.mode === mode);
  });
}

document.querySelectorAll('.intro-line').forEach(el => {
  el.style.setProperty('--delay', el.dataset.delay);
});

window.addEventListener('resize', resize);

window.addEventListener('mousemove', (e) => {
  state.mouseX = e.clientX;
  state.mouseY = e.clientY;
  cursor.style.left = e.clientX + 'px';
  cursor.style.top = e.clientY + 'px';
});

window.addEventListener('mousedown', (e) => {
  state.holding = true;
  cursor.classList.add('holding');
  if (state.awakened) {
    spawnRipple(e.clientX, e.clientY, 0.5 + state.breath);
    audio.ripple(e.clientX, e.clientY, 0.5 + state.breath);
  }
});

window.addEventListener('mouseup', () => {
  state.holding = false;
  cursor.classList.remove('holding');
});

window.addEventListener('click', (e) => {
  if (!state.awakened) return;
  cursor.classList.remove('ripple');
  void cursor.offsetWidth;
  cursor.classList.add('ripple');
  spawnRipple(e.clientX, e.clientY, 1.5);
  audio.ripple(e.clientX, e.clientY, 1.2);
});

window.addEventListener('touchstart', (e) => {
  e.preventDefault();
  const t = e.touches[0];
  state.mouseX = t.clientX;
  state.mouseY = t.clientY;
  state.holding = true;
  cursor.classList.add('holding');
  if (state.awakened) {
    spawnRipple(t.clientX, t.clientY, 1);
    audio.ripple(t.clientX, t.clientY, 1);
  }
}, { passive: false });

window.addEventListener('touchmove', (e) => {
  e.preventDefault();
  const t = e.touches[0];
  state.mouseX = t.clientX;
  state.mouseY = t.clientY;
  cursor.style.left = t.clientX + 'px';
  cursor.style.top = t.clientY + 'px';
}, { passive: false });

window.addEventListener('touchend', () => {
  state.holding = false;
  cursor.classList.remove('holding');
});

document.querySelectorAll('.mode-btn').forEach(btn => {
  btn.addEventListener('click', () => setMode(btn.dataset.mode));
});

document.addEventListener('keydown', (e) => {
  if (e.code === 'Space') {
    e.preventDefault();
    spawnRipple(state.mouseX, state.mouseY, 2.5);
    audio.ripple(state.mouseX, state.mouseY, 2);
  }
});

resize();
initParticles(200);
state.mouseX = W / 2;
state.mouseY = H / 2;
state.prevMouseX = W / 2;
state.prevMouseY = H / 2;
render();
