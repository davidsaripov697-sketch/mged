// ====== Константы ======
const MAX_GRABS = 8;
const MESH_SEGS = 240; // Более плотная сетка уменьшает артефакты при деформации

// ====== Состояние ======
const state = {
  mode: 'empty',
  image: null,
  aspect: 1,
  grabs: [],
  softness: 0.5,
  elasticity: 0.85,
  brushSize: 0.12,
  erasing: false,
  pinchSize: 0.32,
  stretchiness: 0.44,
  invX: false,
  invY: false,
};

// ====== DOM ======
const canvas = document.getElementById('gl');
const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: true, preserveDrawingBuffer: true });
if (!gl) { alert('WebGL2 не поддерживается'); throw new Error('no webgl2'); }

const fileInput = document.getElementById('fileInput');
const dropzone = document.getElementById('dropzone');
const hint = document.getElementById('hint');
const hintText = document.getElementById('hintText');
const toolbar = document.querySelector('.toolbar');
const panel = document.getElementById('panel');
const panelBackdrop = document.getElementById('panelBackdrop');
const toast = document.getElementById('toast');
const btnChoose = document.getElementById('btnChoose');
const btnSample = document.getElementById('btnSample');
const btnPaint = document.getElementById('btnPaint');
const btnEraser = document.getElementById('btnEraser');
const btnPlay = document.getElementById('btnPlay');
const btnClear = document.getElementById('btnClear');
const btnGif = document.getElementById('btnGif');
const btnChange = document.getElementById('btnChange');
const btnExport = document.getElementById('btnExport');
const btnSettings = document.getElementById('btnSettings');
const btnClosePanel = document.getElementById('btnClosePanel');
const themeToggle = document.getElementById('themeToggle');
const brushSizeInput = document.getElementById('brushSize');
const softnessInput = document.getElementById('softness');
const elasticityInput = document.getElementById('elasticity');
const pinchSizeInput = document.getElementById('pinchSize');
const pinchSizeNumber = document.getElementById('pinchSizeNumber');
const stretchinessInput = document.getElementById('stretchiness');
const btnInvX = document.getElementById('btnInvX');
const btnInvY = document.getElementById('btnInvY');

// ====== Тема + пасхалка ======
const savedTheme = localStorage.getItem('mgeredsctor.theme') || 'light';
document.documentElement.setAttribute('data-theme', savedTheme);

let themeSwitches = [];
let chaosActive = false;

themeToggle.addEventListener('click', () => {
  if (chaosActive) return;
  const cur = document.documentElement.getAttribute('data-theme');
  const next = cur === 'light' ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', next);
  localStorage.setItem('mgeredsctor.theme', next);

  const now = Date.now();
  themeSwitches.push(now);
  themeSwitches = themeSwitches.filter(t => now - t < 4000);
  if (themeSwitches.length >= 10) {
    themeSwitches = [];
    triggerChaos();
  }
});

function triggerChaos() {
  if (chaosActive) return;
  chaosActive = true;
  showToast('💥 Что-то пошло не так...', 3000);

  const bg = document.createElement('style');
  bg.id = 'chaos-style';
  bg.textContent = `
    body, body::before, body::after,
    .toolbar, .panel, .hint, .dropzone-inner,
    .tool-btn, .theme-toggle, .drop-icon, h2, p, button {
      transition: transform 1.2s cubic-bezier(.34,1.56,.64,1), filter 1.2s, opacity 1.2s;
    }
    body::before {
      filter: blur(6px) saturate(2) hue-rotate(30deg) !important;
      transform: scale(1.4) rotate(3deg) !important;
    }
    body::after {
      transform: scale(1.3) skewX(8deg) !important;
      opacity: 0.4 !important;
    }
  `;
  document.head.appendChild(bg);

  const items = [
    document.querySelector('.toolbar'),
    document.querySelector('.hint'),
    document.querySelector('.dropzone-inner'),
    document.querySelector('.theme-toggle'),
    document.getElementById('gl'),
    panel,
  ].filter(Boolean);

  const originals = items.map(el => ({
    el,
    transform: el.style.transform,
    opacity: el.style.opacity,
  }));

  items.forEach(el => {
    const dx = (Math.random() - 0.5) * 300;
    const dy = (Math.random() - 0.5) * 300;
    const rot = (Math.random() - 0.5) * 60;
    const sc = 0.6 + Math.random() * 0.6;
    el.style.transform = `translate(${dx}px, ${dy}px) rotate(${rot}deg) scale(${sc})`;
    el.style.opacity = '0.4';
  });

  const particles = [];
  for (let i = 0; i < 40; i++) {
    const p = document.createElement('div');
    const size = 6 + Math.random() * 14;
    p.style.cssText = `
      position: fixed; left: 50%; top: 50%;
      width: ${size}px; height: ${size}px;
      background: hsl(${Math.random()*360}, 80%, 65%);
      border-radius: ${Math.random() > 0.5 ? '50%' : '20%'};
      z-index: 100; pointer-events: none;
      box-shadow: 0 4px 12px rgba(0,0,0,.2);
      transition: transform 2.5s cubic-bezier(.2,.8,.3,1), opacity 2.5s ease;
    `;
    document.body.appendChild(p);
    particles.push(p);
    requestAnimationFrame(() => {
      const ang = Math.random() * Math.PI * 2;
      const dist = 200 + Math.random() * 500;
      p.style.transform = `translate(${Math.cos(ang)*dist}px, ${Math.sin(ang)*dist}px) rotate(${Math.random()*720}deg)`;
      p.style.opacity = '0';
    });
  }

  setTimeout(() => {
    originals.forEach(({el, transform, opacity}) => {
      el.style.transform = transform;
      el.style.opacity = opacity;
    });
    particles.forEach(p => p.remove());
    const st = document.getElementById('chaos-style');
    if (st) st.remove();
    setTimeout(() => { chaosActive = false; }, 1300);
  }, 3000);
}

// ====== Тост ======
let toastTimer = 0;
function showToast(msg, ms = 2600) {
  toast.textContent = msg;
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), ms);
}

// ====== Маска ======
const MASK_SIZE = 512;
const maskCanvas = document.createElement('canvas');
maskCanvas.width = maskCanvas.height = MASK_SIZE;
const maskCtx = maskCanvas.getContext('2d', { alpha: false, willReadFrequently: true });
maskCtx.fillStyle = '#000';
maskCtx.fillRect(0, 0, MASK_SIZE, MASK_SIZE);

let maskTexture = gl.createTexture();
gl.bindTexture(gl.TEXTURE_2D, maskTexture);
gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 1, 1, 0, gl.RED, gl.UNSIGNED_BYTE, new Uint8Array([255]));
gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

let maskDirty = true;
function uploadMask() {
  gl.bindTexture(gl.TEXTURE_2D, maskTexture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, maskCanvas);
  maskDirty = false;
}
function clearMask() {
  maskCtx.globalCompositeOperation = 'source-over';
  maskCtx.fillStyle = '#000';
  maskCtx.fillRect(0, 0, MASK_SIZE, MASK_SIZE);
  maskDirty = true;
}

// ====== Шейдеры ======
const VS = `#version 300 es
precision highp float;
layout(location=0) in vec2 aPos;
uniform float uAspect;
uniform mat3 uView;
uniform int uGrabCount;
uniform vec4 uGrabA[${MAX_GRABS}];
uniform vec2 uGrabPull[${MAX_GRABS}];
uniform float uBulge;
uniform sampler2D uMask;
out vec2 vUV;

float falloff(float t) {
  // Плавная компактная функция без резкого перегиба на границе зоны.
  float s = 1.0 - clamp(t, 0.0, 1.0);
  return s * s * s * (s * (s * 6.0 - 15.0) + 10.0);
}
float ring(float t) { return 4.0 * t * (1.0 - t) * (1.0 - t); }

void main() {
  vec2 iso = vec2(aPos.x * uAspect, aPos.y);
  vec2 disp = vec2(0.0);
  float wsum = 0.0;
  for (int i = 0; i < ${MAX_GRABS}; i++) {
    if (i >= uGrabCount) break;
    float strength = uGrabA[i].w;
    if (strength <= 0.0) continue;
    vec2 rel = iso - uGrabA[i].xy;
    float d = length(rel);
    float t = clamp(d / uGrabA[i].z, 0.0, 1.0);
    float w = falloff(t) * strength;
    vec2 pull = uGrabPull[i];
    vec2 dir = d > 1e-5 ? rel / d : vec2(0.0);
    disp += w * pull + uBulge * length(pull) * ring(t) * dir * strength;
    wsum += w;
  }
  float m = texture(uMask, aPos).r;
  disp *= m / max(1.0, wsum);
  float safeRadius = uGrabCount > 0 ? uGrabA[0].z * 0.22 : 0.0;
  float dispLen = length(disp);
  if (safeRadius > 0.0 && dispLen > safeRadius) disp *= safeRadius / dispLen;
  vec3 clip = uView * vec3(iso + disp, 1.0);
  gl_Position = vec4(clip.xy, 0.0, 1.0);
  vUV = aPos;
}`;

const FS = `#version 300 es
precision mediump float;
in vec2 vUV;
uniform sampler2D uTex;
uniform sampler2D uMask;
uniform float uMaskView;
out vec4 outColor;
void main() {
  vec4 c = texture(uTex, vUV);
  if (uMaskView > 0.5) {
    float m = texture(uMask, vUV).r;
    c.rgb = mix(c.rgb, vec3(1.0, 0.2, 0.35), 0.6 * m);
    c.a = max(c.a, 0.5 * m);
  }
  outColor = c;
}`;

function compile(type, src) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    console.error(gl.getShaderInfoLog(sh));
    throw new Error('shader');
  }
  return sh;
}
const program = gl.createProgram();
gl.attachShader(program, compile(gl.VERTEX_SHADER, VS));
gl.attachShader(program, compile(gl.FRAGMENT_SHADER, FS));
gl.linkProgram(program);
if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error('link');

const U = {};
['uAspect','uView','uGrabCount','uGrabA','uGrabPull','uBulge','uMask','uTex','uMaskView']
  .forEach(n => U[n] = gl.getUniformLocation(program, n));

// ====== Меш ======
let mesh = null;
function buildMesh(aspect) {
  const segX = Math.min(240, Math.max(96, Math.round(MESH_SEGS * Math.max(1, aspect))));
  const segY = Math.min(240, Math.max(96, Math.round(MESH_SEGS * (aspect >= 1 ? 1 : 1 / aspect))));
  const nx = segX + 1, ny = segY + 1;
  const verts = new Float32Array(nx * ny * 2);
  let k = 0;
  for (let y = 0; y < ny; y++)
    for (let x = 0; x < nx; x++) {
      verts[k++] = x / segX;
      verts[k++] = y / segY;
    }
  const idx = new Uint16Array(segX * segY * 6);
  let q = 0;
  for (let y = 0; y < segY; y++)
    for (let x = 0; x < segX; x++) {
      const a = y * nx + x, b = a + 1, c = a + nx, d = c + 1;
      idx[q++] = a; idx[q++] = c; idx[q++] = b;
      idx[q++] = b; idx[q++] = c; idx[q++] = d;
    }
  if (mesh) { gl.deleteVertexArray(mesh.vao); gl.deleteBuffer(mesh.vbo); gl.deleteBuffer(mesh.ibo); }
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const vbo = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const ibo = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  mesh = { vao, vbo, ibo, count: idx.length };
}

// ====== Текстура картинки ======
let imageTex = null;
function uploadImage(img) {
  const c = document.createElement('canvas');
  const maxSide = 1024;
  const s = Math.min(1, maxSide / Math.max(img.width, img.height));
  c.width = Math.max(1, Math.round(img.width * s));
  c.height = Math.max(1, Math.round(img.height * s));
  const ctx = c.getContext('2d');
  ctx.drawImage(img, 0, 0, c.width, c.height);
  state.aspect = c.width / c.height;
  if (imageTex) gl.deleteTexture(imageTex);
  imageTex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, imageTex);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, c);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  buildMesh(state.aspect);
}

// ====== Вид ======
const view = {
  aspect: 1, k: 1, ox: 0, oy: 0,
  update(w, h, aspect) {
    this.aspect = aspect;
    this.k = Math.min(w / aspect, h) * 0.72;
    this.ox = (w - this.k * aspect) / 2;
    this.oy = (h - this.k) / 2;
  },
  matrix(w, h) {
    const k = this.k, ox = this.ox, oy = this.oy;
    return new Float32Array([
      2*k/w, 0, 0,
      0, -2*k/h, 0,
      2*ox/w - 1, 1 - 2*oy/h, 1
    ]);
  }
};

// ====== Захваты ======
let grabA = new Float32Array(MAX_GRABS * 4);
let grabPull = new Float32Array(MAX_GRABS * 2);

function addGrab(id, isoX, isoY) {
  if (state.grabs.length >= MAX_GRABS) {
    const i = state.grabs.findIndex(g => g.released);
    if (i < 0) return;
    state.grabs.splice(i, 1);
  }
  state.grabs.push({
    id,
    anchor: { x: isoX * state.aspect, y: isoY },
    target: { x: isoX * state.aspect, y: isoY },
    pull: { x: 0, y: 0 }, vel: { x: 0, y: 0 },
    ease: 0, strength: 1, released: false
  });
}

function updatePhysics(dt) {
  if (!state.grabs.length) return;
  const r = state.pinchSize * Math.min(1, state.aspect);
  const lmax = state.stretchiness * r;
  const freq = 12 - 6 * state.softness;
  const zeta = 0.5 - 0.4 * state.elasticity;
  const omega = 2 * Math.PI * freq;
  const sub = Math.max(1, Math.ceil(dt / (1/240)));
  const h = dt / sub;
  for (let i = state.grabs.length - 1; i >= 0; i--) {
    const g = state.grabs[i];
    g.ease = Math.min(1, g.ease + dt * 1000 / 60);
    let tx = 0, ty = 0;
    if (!g.released) {
      const dx = g.target.x - g.anchor.x, dy = g.target.y - g.anchor.y;
      const d = Math.hypot(dx, dy);
      if (d > 1e-9) {
        const len = lmax * Math.tanh(d / lmax);
        tx = dx / d * len; ty = dy / d * len;
      }
    }
    const w = g.released ? omega : 80;
    const z = g.released ? zeta : 0.85;
    for (let s = 0; s < sub; s++) {
      const fx = w*w * (tx - g.pull.x) - 2*z*w * g.vel.x;
      const fy = w*w * (ty - g.pull.y) - 2*z*w * g.vel.y;
      g.vel.x += fx * h; g.vel.y += fy * h;
      g.pull.x += g.vel.x * h; g.pull.y += g.vel.y * h;
    }
    if (g.released && Math.hypot(g.pull.x, g.pull.y) < 0.001 && Math.hypot(g.vel.x, g.vel.y) < 0.01) {
      state.grabs.splice(i, 1);
    }
  }
  const n = Math.min(state.grabs.length, MAX_GRABS);
  for (let i = 0; i < n; i++) {
    const g = state.grabs[i];
    grabA[i*4] = g.anchor.x;
    grabA[i*4+1] = g.anchor.y;
    grabA[i*4+2] = r;
    grabA[i*4+3] = g.strength * Math.min(1, g.ease);
    grabPull[i*2] = g.pull.x;
    grabPull[i*2+1] = g.pull.y;
  }
  for (let i = n; i < MAX_GRABS; i++) grabA[i*4+3] = 0;
}

// ====== Рендер ======
function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.max(1, Math.round(canvas.clientWidth * dpr));
  const h = Math.max(1, Math.round(canvas.clientHeight * dpr));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w; canvas.height = h;
  }
  gl.viewport(0, 0, w, h);
  view.update(w, h, state.aspect);
}
window.addEventListener('resize', resize);

function render() {
  if (!imageTex || !mesh) { requestAnimationFrame(render); return; }
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);
  if (maskDirty) uploadMask();
  gl.useProgram(program);
  const w = canvas.width, h = canvas.height;
  gl.uniform1f(U.uAspect, state.aspect);
  gl.uniformMatrix3fv(U.uView, false, view.matrix(w, h));
  gl.uniform1i(U.uGrabCount, state.grabs.length);
  gl.uniform4fv(U.uGrabA, grabA);
  gl.uniform2fv(U.uGrabPull, grabPull);
  gl.uniform1f(U.uBulge, 0.035);
  gl.uniform1f(U.uMaskView, state.mode === 'paint' ? 1 : 0);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, imageTex);
  gl.uniform1i(U.uTex, 0);
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, maskTexture);
  gl.uniform1i(U.uMask, 1);
  gl.bindVertexArray(mesh.vao);
  gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_SHORT, 0);
  gl.bindVertexArray(null);
  requestAnimationFrame(render);
}

// ====== Перевод координат (с инверсией) ======
function toIso(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  const px = (clientX - rect.left) * (canvas.width / rect.width);
  const py = (clientY - rect.top) * (canvas.height / rect.height);
  let nx = (px / canvas.width) * 2 - 1;
  let ny = (py / canvas.height) * 2 - 1;
  if (state.invX) nx = -nx;
  if (state.invY) ny = -ny;
  const isoX = ((nx + 1) / 2) * canvas.width;
  const isoY = ((1 - ny) / 2) * canvas.height;
  const realX = (isoX - view.ox) / view.k;
  const realY = (isoY - view.oy) / view.k;
  return { x: realX / state.aspect, y: realY };
}

// ====== Кисть: круглая на экране при любом соотношении сторон ======
let lastPaint = null;
function paintAt(iso) {
  if (state.mode !== 'paint') return;

  // Маска хранится в UV-координатах изображения (0..1 × 0..1).
  // Центр НЕ масштабируем по aspect. Компенсируем пропорции только
  // по горизонтальному радиусу, чтобы физический отпечаток кисти был кругом.
  const aspect = Math.max(0.01, state.aspect || 1);
  const r = state.brushSize * MASK_SIZE;
  const x = iso.x * MASK_SIZE;
  const y = iso.y * MASK_SIZE;
  const color = state.erasing ? 'rgba(0,0,0,' : 'rgba(255,255,255,';

  maskCtx.save();
  maskCtx.translate(x, y);
  maskCtx.scale(1 / aspect, 1);
  const g = maskCtx.createRadialGradient(0, 0, 0, 0, 0, r);
  g.addColorStop(0, color + '1)');
  g.addColorStop(1, color + '0)');
  maskCtx.globalCompositeOperation = 'source-over';
  maskCtx.fillStyle = g;
  maskCtx.beginPath();
  maskCtx.arc(0, 0, r, 0, Math.PI * 2);
  maskCtx.fill();
  maskCtx.restore();
  maskDirty = true;
}

function paintLine(from, to) {
  if (!from) { paintAt(to); return; }
  // Шаг считаем в координатах отображаемого изображения, а не квадратной маски.
  const d = Math.hypot((to.x - from.x) * state.aspect, to.y - from.y) * MASK_SIZE;
  const spacing = Math.max(1, state.brushSize * MASK_SIZE * 0.35);
  const steps = Math.min(2000, Math.max(1, Math.ceil(d / spacing)));
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    paintAt({ x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t });
  }
}

// ====== Ввод ======
const pointers = new Map();

canvas.addEventListener('pointerdown', e => {
  if (!imageTex) return;
  canvas.setPointerCapture(e.pointerId);
  const iso = toIso(e.clientX, e.clientY);
  pointers.set(e.pointerId, iso);
  if (state.mode === 'paint') {
    lastPaint = iso;
    paintAt(iso);
  } else if (state.mode === 'play') {
    addGrab(e.pointerId, iso.x, iso.y);
  }
});

canvas.addEventListener('pointermove', e => {
  if (!pointers.has(e.pointerId)) return;
  const iso = toIso(e.clientX, e.clientY);
  pointers.set(e.pointerId, iso);
  if (state.mode === 'paint') {
    paintLine(lastPaint, iso);
    lastPaint = iso;
  } else if (state.mode === 'play') {
    const g = state.grabs.find(g => g.id === e.pointerId && !g.released);
    if (g) { g.target.x = iso.x * state.aspect; g.target.y = iso.y; }
  }
});

function onUp(e) {
  pointers.delete(e.pointerId);
  if (state.mode === 'paint') lastPaint = null;
  if (state.mode === 'play') {
    const g = state.grabs.find(g => g.id === e.pointerId && !g.released);
    if (g) g.released = true;
  }
}
canvas.addEventListener('pointerup', onUp);
canvas.addEventListener('pointercancel', onUp);

// ====== Загрузка картинки ======
function setMode(newMode) {
  state.mode = newMode;
  btnPaint.classList.toggle('active', newMode === 'paint' && !state.erasing);
  btnEraser.classList.toggle('active', newMode === 'paint' && state.erasing);
  btnPlay.classList.toggle('active', newMode === 'play');
  if (newMode === 'paint') hintText.textContent = 'Рисуйте по щекам кистью или ластиком';
  else if (newMode === 'play') hintText.textContent = 'Тяните за щёки (можно двумя пальцами)';
  hint.classList.add('show');
}

function loadImageFromFile(file) {
  if (!file.type.startsWith('image/')) { showToast('Это не изображение'); return; }
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.onload = () => {
    uploadImage(img);
    URL.revokeObjectURL(url);
    dropzone.classList.add('hidden');
    toolbar.classList.add('show');
    clearMask();
    state.grabs = [];
    setMode('paint');
    resize();
    showToast('Картинка загружена! Раскрасьте щёки');
  };
  img.onerror = () => showToast('Не удалось загрузить картинку');
  img.src = url;
}

btnChoose.addEventListener('click', () => fileInput.click());
btnChange.addEventListener('click', () => fileInput.click());
btnExport.addEventListener('click', () => {
  if (!imageTex) { showToast('Сначала загрузите изображение'); return; }
  // Даём WebGL завершить текущий кадр перед созданием файла.
  requestAnimationFrame(() => {
    canvas.toBlob(blob => {
      if (!blob) { showToast('Не удалось сохранить изображение'); return; }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = 'mgeredsctor.png'; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      showToast('Изображение сохранено в PNG');
    }, 'image/png');
  });
});
fileInput.addEventListener('change', () => {
  const f = fileInput.files?.[0];
  if (f) loadImageFromFile(f);
  fileInput.value = '';
});

// Drag & drop
let dragDepth = 0;
window.addEventListener('dragenter', e => {
  e.preventDefault();
  dragDepth++;
  dropzone.classList.add('dragover');
  dropzone.classList.remove('hidden');
});
window.addEventListener('dragover', e => e.preventDefault());
window.addEventListener('dragleave', e => {
  e.preventDefault();
  dragDepth--;
  if (dragDepth <= 0) {
    dragDepth = 0;
    dropzone.classList.remove('dragover');
    if (imageTex) dropzone.classList.add('hidden');
  }
});
window.addEventListener('drop', e => {
  e.preventDefault();
  dragDepth = 0;
  dropzone.classList.remove('dragover');
  const f = e.dataTransfer?.files?.[0];
  if (f) loadImageFromFile(f);
  else if (imageTex) dropzone.classList.add('hidden');
});

document.addEventListener('paste', e => {
  const items = e.clipboardData?.items;
  if (!items) return;
  for (const it of items) {
    if (it.type.startsWith('image/')) {
      const f = it.getAsFile();
      if (f) { e.preventDefault(); loadImageFromFile(f); return; }
    }
  }
});

// Пример
btnSample.addEventListener('click', () => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400">
    <defs><radialGradient id="g" cx="50%" cy="40%"><stop offset="0%" stop-color="#ffe4a3"/><stop offset="100%" stop-color="#f7b955"/></radialGradient></defs>
    <rect width="400" height="400" fill="#ffeef4"/>
    <ellipse cx="200" cy="240" rx="140" ry="120" fill="url(#g)"/>
    <circle cx="120" cy="180" r="40" fill="#f7b955"/>
    <circle cx="280" cy="180" r="40" fill="#f7b955"/>
    <circle cx="160" cy="230" r="14" fill="#3a1b2a"/>
    <circle cx="240" cy="230" r="14" fill="#3a1b2a"/>
    <circle cx="165" cy="225" r="4" fill="#fff"/>
    <circle cx="245" cy="225" r="4" fill="#fff"/>
    <ellipse cx="200" cy="270" rx="18" ry="12" fill="#ff8fab"/>
    <path d="M180 290 Q200 310 220 290" stroke="#3a1b2a" stroke-width="4" fill="none" stroke-linecap="round"/>
    <circle cx="120" cy="270" r="26" fill="#ff8fab" opacity="0.55"/>
    <circle cx="280" cy="270" r="26" fill="#ff8fab" opacity="0.55"/>
  </svg>`;
  const blob = new Blob([svg], { type: 'image/svg+xml' });
  const file = new File([blob], 'sample.svg', { type: 'image/svg+xml' });
  loadImageFromFile(file);
});

// ====== Настройки ======
function openPanel(show) {
  panel.hidden = !show;
  panelBackdrop.hidden = !show;
}
btnSettings.addEventListener('click', () => openPanel(true));
btnClosePanel.addEventListener('click', () => openPanel(false));
panelBackdrop.addEventListener('click', () => openPanel(false));

btnPaint.addEventListener('click', () => {
  if (!imageTex) return;
  state.erasing = false;
  setMode('paint');
});
btnEraser.addEventListener('click', () => {
  if (!imageTex) return;
  state.erasing = true;
  setMode('paint');
});
btnPlay.addEventListener('click', () => { if (imageTex) setMode('play'); });
btnClear.addEventListener('click', () => {
  clearMask();
  showToast('Маска очищена');
});

brushSizeInput.addEventListener('input', () => {
  state.brushSize = parseFloat(brushSizeInput.value);
});
softnessInput.addEventListener('input', () => {
  state.softness = parseFloat(softnessInput.value);
});
elasticityInput.addEventListener('input', () => {
  state.elasticity = parseFloat(elasticityInput.value);
});
function setPinchSize(value) {
  const min = Number(pinchSizeInput.min);
  const max = Number(pinchSizeInput.max);
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return;
  const clamped = Math.min(max, Math.max(min, parsed));
  const normalized = Math.round(clamped * 100) / 100;
  state.pinchSize = normalized;
  pinchSizeInput.value = String(normalized);
  pinchSizeNumber.value = String(normalized);
}
pinchSizeInput.addEventListener('input', () => setPinchSize(pinchSizeInput.value));
pinchSizeNumber.addEventListener('input', () => {
  if (pinchSizeNumber.value !== '') setPinchSize(pinchSizeNumber.value);
});
pinchSizeNumber.addEventListener('change', () => {
  if (pinchSizeNumber.value === '') setPinchSize(state.pinchSize);
  else setPinchSize(pinchSizeNumber.value);
});
stretchinessInput.addEventListener('input', () => {
  state.stretchiness = parseFloat(stretchinessInput.value);
});
btnInvX.addEventListener('click', () => {
  state.invX = !state.invX;
  btnInvX.classList.toggle('active', state.invX);
});
btnInvY.addEventListener('click', () => {
  state.invY = !state.invY;
  btnInvY.classList.toggle('active', state.invY);
});


// ====== GIF ======
let recording = false;
btnGif.addEventListener('click', () => {
  if (recording) return;
  if (!imageTex) { showToast('Сначала загрузите картинку'); return; }
  if (state.mode !== 'play') { showToast('Переключитесь в режим «Играть»'); return; }
  recording = true;
  btnGif.classList.add('active');
  showToast('Запись GIF… (2 секунды)');
  const frames = [];
  const fps = 20;
  const duration = 2000;
  const start = performance.now();
  const tmp = document.createElement('canvas');
  tmp.width = canvas.width; tmp.height = canvas.height;
  const tctx = tmp.getContext('2d');
  const capture = () => {
    tctx.clearRect(0, 0, tmp.width, tmp.height);
    tctx.drawImage(canvas, 0, 0);
    frames.push(tctx.getImageData(0, 0, tmp.width, tmp.height));
    if (performance.now() - start < duration) {
      setTimeout(capture, 1000 / fps);
    } else {
      finishGif(frames, fps);
    }
  };
  capture();
});

function finishGif(frames, fps) {
  btnGif.classList.remove('active');
  showToast('Сборка GIF…', 4000);
  const script = document.createElement('script');
  script.src = 'https://cdnjs.cloudflare.com/ajax/libs/gif.js/0.2.0/gif.js';
  script.onload = () => {
    const gif = new GIF({
      workers: 2, quality: 10,
      width: frames[0].width, height: frames[0].height,
      workerScript: 'https://cdnjs.cloudflare.com/ajax/libs/gif.js/0.2.0/gif.worker.js'
    });
    frames.forEach(f => gif.addFrame(f, { delay: 1000 / fps }));
    gif.on('finished', blob => {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = 'mgeredsctor.gif'; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      recording = false;
      showToast('GIF сохранён!');
    });
    gif.render();
  };
  script.onerror = () => {
    showToast('Не удалось загрузить gif.js');
    recording = false;
  };
  document.head.appendChild(script);
}

// ====== Анимация ======
let lastT = performance.now();
function tick(now) {
  const dt = Math.min((now - lastT) / 1000, 1/30);
  lastT = now;
  updatePhysics(dt);
  render();
  requestAnimationFrame(tick);
}

resize();
requestAnimationFrame(tick);