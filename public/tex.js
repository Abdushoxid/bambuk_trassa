// Protsedural teksturalar: hammasi brauzerda, canvas yordamida yasaladi.
import * as THREE from 'three';

export function hash(x, y, s) {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const md = (a, p) => (p ? ((a % p) + p) % p : a);
export function vnoise(x, y, s = 0, px = 0, py = 0) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const x0 = md(xi, px), x1 = md(xi + 1, px), y0 = md(yi, py), y1 = md(yi + 1, py);
  const a = hash(x0, y0, s), b = hash(x1, y0, s), c = hash(x0, y1, s), d = hash(x1, y1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm(x, y, oct = 4, s = 0, px = 0, py = 0) {
  let t = 0, amp = 0.5, f = 1, n = 0;
  for (let i = 0; i < oct; i++) {
    t += amp * vnoise(x * f, y * f, s + i * 17, px * f, py * f);
    n += amp; amp *= 0.5; f *= 2;
  }
  return t / n;
}
export function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

function toTex(c, srgb = true, rx = 1, ry = 1) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// balandlik massividan normal xarita
function normalFromHeight(hgt, w, h, str) {
  const c = canvas(w, h), ctx = c.getContext('2d'), img = ctx.createImageData(w, h), d = img.data;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const l = hgt[y * w + md(x - 1, w)], r = hgt[y * w + md(x + 1, w)];
    const u = hgt[md(y - 1, h) * w + x], b = hgt[md(y + 1, h) * w + x];
    let nx = (l - r) * str, ny = (b - u) * str, nz = 1;
    const k = 1 / Math.hypot(nx, ny, nz); nx *= k; ny *= k; nz *= k;
    const i = (y * w + x) * 4;
    d[i] = (nx * 0.5 + 0.5) * 255; d[i + 1] = (ny * 0.5 + 0.5) * 255; d[i + 2] = (nz * 0.5 + 0.5) * 255; d[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return c;
}
function grayCanvas(vals, w, h) {
  const c = canvas(w, h), ctx = c.getContext('2d'), img = ctx.createImageData(w, h), d = img.data;
  for (let i = 0; i < w * h; i++) { const v = Math.max(0, Math.min(255, vals[i] * 255)); d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; d[i * 4 + 3] = 255; }
  ctx.putImageData(img, 0, 0);
  return c;
}

// Yog'och taxtalar: taxtalar u (trassa bo'ylab) yo'nalishida yotadi
export function woodPlanks(seed = 1, opt = {}) {
  const TI = opt.tint || [1, 1, 1], MOSS = opt.moss || 0;
  const W = 512, H = 512, boards = 6;
  const c = canvas(W, H), ctx = c.getContext('2d'), img = ctx.createImageData(W, H), d = img.data;
  const hg = new Float32Array(W * H), rg = new Float32Array(W * H);
  const bh = H / boards;
  for (let y = 0; y < H; y++) {
    const b = Math.floor(y / bh), yb = (y - b * bh) / bh;
    const tone = hash(b, 3, seed), joint = Math.floor(hash(b, 9, seed) * W);
    for (let x = 0; x < W; x++) {
      const gx = (x / W) * 3, gy = (y / H) * 48;
      const g = fbm(gx, gy + b * 13, 4, seed + 5, 3, 48);
      const rings = 0.5 + 0.5 * Math.sin((g * 9 + yb * 2.2) * Math.PI * 2);
      const patch = fbm((x / W) * 4, (y / H) * 4, 3, seed + 40, 4, 4);
      let r = 176 + tone * 40, gg = 128 + tone * 30, bb = 78 + tone * 20;
      const k = 0.72 + 0.22 * g + 0.12 * rings - 0.15 * patch;
      r *= k * TI[0]; gg *= k * TI[1]; bb *= k * TI[2];
      if (MOSS) { const mo = Math.max(0, fbm((x / W) * 6, (y / H) * 6, 4, seed + 90, 6, 6) - 0.58) * 4 * MOSS; const sc = (0.5 + 0.5 * g) * 0.8; r = r * (1 - mo) + 70 * sc * mo; gg = gg * (1 - mo) + 105 * sc * mo; bb = bb * (1 - mo) + 40 * sc * mo; const scr = Math.abs(Math.sin((x * 0.11 + y * 0.03) + fbm(x / 40, y / 40, 2, seed + 3) * 9)); if (scr < 0.012 * MOSS) { r *= 1.25; gg *= 1.2; bb *= 1.15; } }
      let h = 0.6 + 0.15 * rings + 0.1 * g;
      const edge = Math.min(yb, 1 - yb);
      if (edge < 0.035) { r *= 0.35; gg *= 0.32; bb *= 0.3; h = 0.05; }
      else if (edge < 0.07) { const e = (edge - 0.035) / 0.035; r *= 0.7 + 0.3 * e; gg *= 0.7 + 0.3 * e; bb *= 0.7 + 0.3 * e; h *= 0.6 + 0.4 * e; }
      const jx = Math.abs(md(x - joint, W));
      if (jx < 3 || jx > W - 2) { r *= 0.45; gg *= 0.42; bb *= 0.4; h = 0.15; }
      const i = (y * W + x) * 4;
      d[i] = r; d[i + 1] = gg; d[i + 2] = bb; d[i + 3] = 255;
      hg[y * W + x] = h; rg[y * W + x] = 0.5 + 0.25 * (1 - rings) + 0.15 * patch;
    }
  }
  ctx.putImageData(img, 0, 0);
  // bir nechta shox (knot)
  const R = rng(seed * 7 + 1);
  for (let k = 0; k < 9; k++) {
    const x = R() * W, y = (Math.floor(R() * boards) + 0.3 + R() * 0.4) * bh, rr = 4 + R() * 7;
    const gr = ctx.createRadialGradient(x, y, 0, x, y, rr * 2.2);
    gr.addColorStop(0, 'rgba(60,35,15,0.95)'); gr.addColorStop(0.45, 'rgba(90,55,25,0.6)'); gr.addColorStop(1, 'rgba(120,80,40,0)');
    ctx.fillStyle = gr; ctx.beginPath(); ctx.ellipse(x, y, rr * 2.4, rr, 0, 0, Math.PI * 2); ctx.fill();
  }
  return { map: toTex(c), normalMap: toTex(normalFromHeight(hg, W, H, 6), false), roughnessMap: toTex(grayCanvas(rg, W, H), false) };
}

// Bambuk poyasi: bitta bo'g'im oralig'i, vertikal takrorlanadi
export function bambooCulm(seed = 2) {
  const W = 128, H = 512;
  const c = canvas(W, H), ctx = c.getContext('2d'), img = ctx.createImageData(W, H), d = img.data;
  const hg = new Float32Array(W * H), rg = new Float32Array(W * H);
  for (let y = 0; y < H; y++) {
    const v = y / H;
    for (let x = 0; x < W; x++) {
      const st = fbm((x / W) * 16, v * 2, 3, seed, 16, 2);
      const sp = fbm((x / W) * 6, v * 3, 4, seed + 9, 6, 3);
      let r = 92 + 40 * st, g = 122 + 38 * st, b = 44 + 14 * st;
      // sarg'ish dog'lar
      const yl = Math.max(0, sp - 0.55) * 2.2;
      r += 70 * yl; g += 35 * yl; b += 5 * yl;
      let h = 0.5 + 0.06 * st, rough = 0.38 - 0.1 * st;
      if (v < 0.035) { // bo'g'im halqasi
        const t = v / 0.035, bump = Math.sin(t * Math.PI);
        r = r * 0.7 + 40; g = g * 0.62 + 30; b = b * 0.5 + 10; h = 0.5 + 0.45 * bump; rough = 0.6;
      } else if (v < 0.11) { // oq kukun
        const t = 1 - (v - 0.035) / 0.075;
        r = r + (190 - r) * 0.45 * t; g = g + (200 - g) * 0.45 * t; b = b + (170 - b) * 0.45 * t; rough = 0.55 + 0.3 * t;
      } else if (v > 0.965) {
        const t = (v - 0.965) / 0.035; h = 0.5 + 0.25 * t; r *= 0.9; g *= 0.88;
      }
      const i = (y * W + x) * 4;
      d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = 255;
      hg[y * W + x] = h; rg[y * W + x] = rough;
    }
  }
  ctx.putImageData(img, 0, 0);
  return { map: toTex(c), normalMap: toTex(normalFromHeight(hg, W, H, 9), false), roughnessMap: toTex(grayCanvas(rg, W, H), false) };
}

// Bambuk ko'prik taxtachalari: u bo'ylab ketma-ket ko'ndalang tilimlar
export function bambooSlats(seed = 3) {
  const W = 512, H = 256, n = 12;
  const c = canvas(W, H), ctx = c.getContext('2d'), img = ctx.createImageData(W, H), d = img.data;
  const hg = new Float32Array(W * H);
  const sw = W / n;
  for (let x = 0; x < W; x++) {
    const k = Math.floor(x / sw), xs = (x - k * sw) / sw;
    const tone = hash(k, 1, seed), node = hash(k, 2, seed);
    for (let y = 0; y < H; y++) {
      const v = y / H;
      const st = fbm(xs * 2, v * 20, 3, seed + k, 0, 20);
      let r = 190 + 30 * tone + 25 * st, g = 160 + 25 * tone + 20 * st, b = 92 + 15 * st;
      const round = Math.sin(xs * Math.PI);
      let h = round;
      r *= 0.75 + 0.25 * round; g *= 0.75 + 0.25 * round; b *= 0.75 + 0.25 * round;
      const nd = Math.abs(md(v - node, 1)); const nd2 = Math.min(nd, 1 - nd);
      if (nd2 < 0.012) { r *= 0.62; g *= 0.55; b *= 0.45; h += 0.25; }
      if (xs < 0.06 || xs > 0.94) { r *= 0.3; g *= 0.28; b *= 0.25; h = 0; }
      const i = (y * W + x) * 4;
      d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = 255; hg[y * W + x] = h;
    }
  }
  ctx.putImageData(img, 0, 0);
  return { map: toTex(c), normalMap: toTex(normalFromHeight(hg, W, H, 5), false) };
}

// Yer: tuproq, quruq bambuk barglari, mox
export function ground(seed = 4) {
  const W = 1024, H = 1024;
  const c = canvas(W, H), ctx = c.getContext('2d'), img = ctx.createImageData(W, H), d = img.data;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const n = fbm((x / W) * 8, (y / H) * 8, 5, seed, 8, 8);
    const m = fbm((x / W) * 3, (y / H) * 3, 4, seed + 50, 3, 3);
    let r = 62 + 40 * n, g = 50 + 30 * n, b = 34 + 18 * n;
    const moss = Math.max(0, m - 0.52) * 3.5;
    r = r * (1 - moss) + 62 * moss; g = g * (1 - moss) + 88 * moss; b = b * (1 - moss) + 34 * moss;
    const i = (y * W + x) * 4;
    d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const R = rng(seed + 11);
  const leaf = (x, y, a, L, wdt, col) => {
    for (const ox of [-W, 0, W]) for (const oy of [-H, 0, H]) {
      const X = x + ox, Y = y + oy;
      if (X < -L || X > W + L || Y < -L || Y > H + L) continue;
      ctx.save(); ctx.translate(X, Y); ctx.rotate(a);
      ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(-L / 2, 0);
      ctx.quadraticCurveTo(0, -wdt, L / 2, 0); ctx.quadraticCurveTo(0, wdt, -L / 2, 0); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.18)'; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(-L / 2, 0); ctx.lineTo(L / 2, 0); ctx.stroke();
      ctx.restore();
    }
  };
  for (let k = 0; k < 2600; k++) {
    const t = R();
    const col = t < 0.5 ? `rgba(${150 + R() * 50|0},${115 + R() * 35|0},${60 + R() * 20|0},0.9)` : t < 0.85 ? `rgba(${105 + R() * 30|0},${78 + R() * 20|0},${42 + R() * 15|0},0.9)` : `rgba(${110 + R() * 30|0},${120 + R() * 30|0},${55 + R() * 20|0},0.85)`;
    leaf(R() * W, R() * H, R() * Math.PI, 26 + R() * 40, 3 + R() * 3, col);
  }
  // normal: yorqinlikdan balandlik
  const px = ctx.getImageData(0, 0, W, H).data, hg = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) hg[i] = (px[i * 4] + px[i * 4 + 1]) / 510;
  return { map: toTex(c, true), normalMap: toTex(normalFromHeight(hg, W, H, 3), false) };
}

// Bambuk barglari to'plami (shaffof fon)
export function leaves(seed = 5) {
  const W = 512, H = 512, c = canvas(W, H), ctx = c.getContext('2d');
  const R = rng(seed);
  const twigs = 6;
  for (let t = 0; t < twigs; t++) {
    let x = W * (0.15 + R() * 0.7), y = H * (0.1 + R() * 0.35);
    const ang = Math.PI * (0.35 + R() * 0.3);
    ctx.strokeStyle = 'rgba(90,95,40,1)'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(x, y);
    const ex = x + Math.cos(ang) * 120 * (R() > 0.5 ? 1 : -1), ey = y + Math.sin(ang) * 160;
    ctx.quadraticCurveTo((x + ex) / 2 + 30, (y + ey) / 2, ex, ey); ctx.stroke();
    const nl = 7 + (R() * 6 | 0);
    for (let k = 0; k < nl; k++) {
      const f = k / nl, bx = x + (ex - x) * f, by = y + (ey - y) * f;
      const a = Math.PI / 2 + (R() - 0.5) * 2.2, L = 70 + R() * 70, w = 7 + R() * 6;
      const gcol = [60 + R() * 40, 105 + R() * 50, 30 + R() * 25];
      ctx.save(); ctx.translate(bx, by); ctx.rotate(a - Math.PI / 2);
      const gr = ctx.createLinearGradient(0, 0, 0, L);
      gr.addColorStop(0, `rgb(${gcol[0] * 0.8|0},${gcol[1] * 0.8|0},${gcol[2] * 0.8|0})`);
      gr.addColorStop(1, `rgb(${gcol[0] + 25|0},${gcol[1] + 25|0},${gcol[2]|0})`);
      ctx.fillStyle = gr;
      ctx.beginPath(); ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(w, L * 0.35, 0, L); ctx.quadraticCurveTo(-w * 0.8, L * 0.4, 0, 0); ctx.fill();
      ctx.strokeStyle = 'rgba(200,220,140,0.35)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(0, 2); ctx.lineTo(0, L - 4); ctx.stroke();
      ctx.restore();
    }
  }
  const t = toTex(c); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t;
}

// O't / qirqquloq to'plami
export function grass(seed = 6) {
  const W = 256, H = 256, c = canvas(W, H), ctx = c.getContext('2d'), R = rng(seed);
  for (let k = 0; k < 70; k++) {
    const x = W * (0.2 + R() * 0.6), lean = (R() - 0.5) * 120, h = H * (0.45 + R() * 0.5);
    const g = 90 + R() * 70;
    ctx.strokeStyle = `rgba(${40 + R() * 40|0},${g|0},${25 + R() * 20|0},1)`; ctx.lineWidth = 2 + R() * 3;
    ctx.beginPath(); ctx.moveTo(x, H); ctx.quadraticCurveTo(x + lean * 0.3, H - h * 0.6, x + lean, H - h); ctx.stroke();
  }
  const t = toTex(c); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t;
}

export function noiseNormal(seed = 7, size = 256, freq = 8, str = 4) {
  const hg = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) hg[y * size + x] = fbm((x / size) * freq, (y / size) * freq, 5, seed, freq, freq);
  return toTex(normalFromHeight(hg, size, size, str), false);
}

export function bark(seed = 8) {
  const W = 256, H = 512, c = canvas(W, H), ctx = c.getContext('2d'), img = ctx.createImageData(W, H), d = img.data;
  const hg = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const n = fbm((x / W) * 12, (y / H) * 3, 5, seed, 12, 3);
    const cr = Math.abs(Math.sin(n * 18));
    let r = 70 + 50 * n, g = 52 + 38 * n, b = 34 + 22 * n;
    if (cr < 0.18) { r *= 0.45; g *= 0.45; b *= 0.45; }
    const m = fbm((x / W) * 4, (y / H) * 4, 3, seed + 3, 4, 4);
    const moss = Math.max(0, m - 0.55) * 3;
    r = r * (1 - moss) + 70 * moss; g = g * (1 - moss) + 100 * moss; b = b * (1 - moss) + 35 * moss;
    const i = (y * W + x) * 4; d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = 255; hg[y * W + x] = cr < 0.18 ? 0 : n;
  }
  ctx.putImageData(img, 0, 0);
  return { map: toTex(c), normalMap: toTex(normalFromHeight(hg, W, H, 8), false) };
}

// Start / marra bayrog'i
export function banner(text) {
  const W = 1024, H = 192, c = canvas(W, H), ctx = c.getContext('2d');
  const s = 24;
  for (let y = 0; y < H; y += s) for (let x = 0; x < W; x += s) {
    ctx.fillStyle = ((x / s + y / s) & 1) ? '#111' : '#f4f1ea'; ctx.fillRect(x, y, s, s);
  }
  ctx.fillStyle = '#c8102e'; ctx.fillRect(W * 0.25, 30, W * 0.5, H - 60);
  ctx.fillStyle = '#fff'; ctx.font = '900 96px system-ui, Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, W / 2, H / 2 + 4);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

// Yorug'lik nuri (god ray) uchun gradient
export function rayTex() {
  const W = 64, H = 256, c = canvas(W, H), ctx = c.getContext('2d');
  const gx = ctx.createLinearGradient(0, 0, W, 0);
  gx.addColorStop(0, 'rgba(255,255,255,0)'); gx.addColorStop(0.5, 'rgba(255,255,255,1)'); gx.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gx; ctx.fillRect(0, 0, W, H);
  ctx.globalCompositeOperation = 'destination-in';
  const gy = ctx.createLinearGradient(0, 0, 0, H);
  gy.addColorStop(0, 'rgba(0,0,0,0)'); gy.addColorStop(0.3, 'rgba(0,0,0,1)'); gy.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = gy; ctx.fillRect(0, 0, W, H);
  const t = new THREE.CanvasTexture(c); return t;
}

export function dot() {
  const c = canvas(64, 64), ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

// Ho'l loy: jigarrang, ko'lmaklar yaltiroq, g'ildirak izlari
export function mud(seed = 31) {
  const W = 512, H = 512, c = canvas(W, H), ctx = c.getContext('2d'), img = ctx.createImageData(W, H), d = img.data;
  const hg = new Float32Array(W * H), rg = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const n = fbm((x / W) * 6, (y / H) * 6, 5, seed, 6, 6);
    const p = fbm((x / W) * 3, (y / H) * 3, 4, seed + 7, 3, 3);
    const rut = Math.exp(-(((y / H) * 4 % 1 - 0.5) ** 2) / 0.004);
    const pud = Math.max(0, Math.min(1, (p - 0.56) * 9));
    let r = 92 + 40 * n, g = 66 + 28 * n, b = 42 + 16 * n;
    const k = 1 - 0.35 * pud - 0.18 * rut;
    r *= k; g *= k; b *= k;
    const i = (y * W + x) * 4; d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = 255;
    hg[y * W + x] = pud > 0 ? 0.2 : n * 0.8 - rut * 0.3;
    rg[y * W + x] = pud > 0.2 ? 0.08 : 0.55 - 0.2 * n;
  }
  ctx.putImageData(img, 0, 0);
  return { map: toTex(c), normalMap: toTex(normalFromHeight(hg, W, H, 7), false), roughnessMap: toTex(grayCanvas(rg, W, H), false) };
}

// Tezlatgich o'qlari
export function arrows() {
  const W = 128, H = 256, c = canvas(W, H), ctx = c.getContext('2d');
  ctx.fillStyle = '#062a33'; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#29e3ff';
  for (let k = 0; k < 3; k++) { const y = 20 + k * 80; ctx.beginPath(); ctx.moveTo(14, y + 50); ctx.lineTo(64, y); ctx.lineTo(114, y + 50); ctx.lineTo(114, y + 74); ctx.lineTo(64, y + 24); ctx.lineTo(14, y + 74); ctx.closePath(); ctx.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapT = THREE.RepeatWrapping; return t;
}

// Suv osti yorug'lik jilolari (caustics)
export function caustics(seed = 41) {
  const S = 256, c = canvas(S, S), ctx = c.getContext('2d'), img = ctx.createImageData(S, S), d = img.data;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const n1 = fbm((x / S) * 5, (y / S) * 5, 3, seed, 5, 5), n2 = fbm((x / S) * 5 + 3, (y / S) * 5 + 1, 3, seed + 3, 5, 5);
    const v = Math.pow(1 - Math.abs(n1 - n2) * 4, 8);
    const i = (y * S + x) * 4; d[i] = d[i + 1] = d[i + 2] = Math.max(0, Math.min(255, v * 255)); d[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}


// Tosh plitalar
export function stone(seed = 51) {
  const W = 512, H = 512, c = canvas(W, H), ctx = c.getContext('2d'), img = ctx.createImageData(W, H), d = img.data;
  const hg = new Float32Array(W * H), rg = new Float32Array(W * H);
  const rows = 4;
  for (let y = 0; y < H; y++) {
    const row = Math.floor(y / (H / rows)), yr = (y % (H / rows)) / (H / rows);
    for (let x = 0; x < W; x++) {
      const off = hash(row, 5, seed) * W, xs = (x + off) % W, cols = 3, col = Math.floor(xs / (W / cols)), xr = (xs % (W / cols)) / (W / cols);
      const tone = hash(row * 7 + col, 2, seed);
      const n = fbm((x / W) * 10, (y / H) * 10, 5, seed, 10, 10);
      let v = 96 + 34 * tone + 46 * (n - 0.5);
      let r = v * 0.98, g = v * 0.96, b = v * 0.9;
      const e = Math.min(xr, 1 - xr, yr, 1 - yr) * 40;
      let h = 0.7 + 0.2 * n;
      if (e < 0.6) { const mo = fbm(x / 30, y / 30, 2, seed + 4) > 0.5 ? 1 : 0; r = 62 + 20 * mo; g = 60 + 36 * mo; b = 50 + 6 * mo; h = 0.2; }
      else if (e < 3) { const k = 0.75 + 0.25 * (e - 1) / 2; r *= k; g *= k; b *= k; h *= k; }
      const i = (y * W + x) * 4; d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = 255; hg[y * W + x] = h; rg[y * W + x] = 0.75 + 0.15 * n;
    }
  }
  ctx.putImageData(img, 0, 0);
  return { map: toTex(c), normalMap: toTex(normalFromHeight(hg, W, H, 6), false), roughnessMap: toTex(grayCanvas(rg, W, H), false) };
}

// Bargli daraxt tojlari uchun kartochka (oq, rang instance orqali)
export function foliage(seed = 61) {
  const W = 256, H = 256, c = canvas(W, H), ctx = c.getContext('2d'), R = rng(seed);
  for (let k = 0; k < 260; k++) {
    const a = R() * 6.28, rr = Math.sqrt(R()) * 110, x = 128 + Math.cos(a) * rr, y = 128 + Math.sin(a) * rr, L = 12 + R() * 10;
    const v = 170 + R() * 85 | 0;
    ctx.save(); ctx.translate(x, y); ctx.rotate(R() * 6.28);
    ctx.fillStyle = `rgb(${v},${v},${v})`; ctx.beginPath(); ctx.moveTo(0, -L); ctx.quadraticCurveTo(L * 0.8, 0, 0, L); ctx.quadraticCurveTo(-L * 0.8, 0, 0, -L); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(0, -L); ctx.lineTo(0, L); ctx.stroke();
    ctx.restore();
  }
  const t = toTex(c); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t;
}

// Gullar: poyalar va rang-barang gullar
export function flowers(seed = 71) {
  const W = 256, H = 256, c = canvas(W, H), ctx = c.getContext('2d'), R = rng(seed);
  const cols = ['#e63946', '#ffd23f', '#ffffff', '#a259ff', '#ff8fab', '#ff9f1c'];
  for (let k = 0; k < 26; k++) {
    const x = 20 + R() * 216, h = 90 + R() * 140, lean = (R() - 0.5) * 40;
    ctx.strokeStyle = `rgb(${50 + R() * 30|0},${110 + R() * 40|0},${40})`; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(x, H); ctx.quadraticCurveTo(x + lean * 0.3, H - h * 0.5, x + lean, H - h); ctx.stroke();
    const col = cols[Math.floor(R() * cols.length)], fx = x + lean, fy = H - h, pr = 6 + R() * 6;
    ctx.fillStyle = col;
    for (let p = 0; p < 6; p++) { const a = (p / 6) * 6.28; ctx.beginPath(); ctx.ellipse(fx + Math.cos(a) * pr * 0.7, fy + Math.sin(a) * pr * 0.7, pr * 0.6, pr * 0.35, a, 0, 6.28); ctx.fill(); }
    ctx.fillStyle = '#f7c948'; ctx.beginPath(); ctx.arc(fx, fy, pr * 0.35, 0, 6.28); ctx.fill();
  }
  const t = toTex(c); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t;
}

// Qamish (cattail)
export function reeds(seed = 81) {
  const W = 128, H = 256, c = canvas(W, H), ctx = c.getContext('2d'), R = rng(seed);
  for (let k = 0; k < 30; k++) {
    const x = 20 + R() * 88, h = 140 + R() * 110, lean = (R() - 0.5) * 30;
    ctx.strokeStyle = `rgb(${70 + R() * 40|0},${95 + R() * 40|0},${45})`; ctx.lineWidth = 2 + R() * 2;
    ctx.beginPath(); ctx.moveTo(x, H); ctx.quadraticCurveTo(x, H - h * 0.6, x + lean, H - h); ctx.stroke();
    if (R() < 0.35) { ctx.fillStyle = '#4a2f1c'; ctx.beginPath(); ctx.ellipse(x + lean * 0.9, H - h + 22, 4, 16, 0, 0, 6.28); ctx.fill(); }
  }
  const t = toTex(c); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t;
}

// Nilufar bargi
export function lily() {
  const S = 128, c = canvas(S, S), ctx = c.getContext('2d');
  ctx.fillStyle = '#3f7d2f'; ctx.beginPath(); ctx.moveTo(64, 64); ctx.arc(64, 64, 60, 0.25, Math.PI * 2 - 0.05); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(160,210,110,0.5)'; ctx.lineWidth = 2;
  for (let k = 0; k < 10; k++) { const a = 0.3 + (k / 10) * 5.9; ctx.beginPath(); ctx.moveTo(64, 64); ctx.lineTo(64 + Math.cos(a) * 56, 64 + Math.sin(a) * 56); ctx.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// Sharshara suvi: vertikal oqimlar
export function fallTex(seed = 91) {
  const W = 128, H = 256, c = canvas(W, H), ctx = c.getContext('2d'), img = ctx.createImageData(W, H), d = img.data;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const n = fbm((x / W) * 16, (y / H) * 2, 4, seed, 16, 2);
    const v = Math.pow(n, 1.5) * 1.6;
    const i = (y * W + x) * 4; d[i] = 220 + 35 * v; d[i + 1] = 235 + 20 * v; d[i + 2] = 255; d[i + 3] = Math.max(0, Math.min(255, (0.35 + v * 0.8) * 255));
  }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
