// Trassa: yo'l chizig'i, balandlik, bo'limlar va ularning geometriyasi
import * as THREE from 'three';
import { fbm } from './tex.js';

export const DS = 0.5;               // namuna oralig'i (m)
export const END = 730;              // trassa oxiri
export const FINISH = 705;
export const WATER_Y = 4.0;
export const ROAD_HW = 1.4, PIPE_R = 1.6, BRIDGE_HW = 1.3;

// [s0, s1, turi]
export const SECTIONS = [
  [0, 50, 'road'], [50, 220, 'pipe'], [220, 240, 'road'], [240, 250, 'ramp'], [250, 262, 'gap'],
  [262, 282, 'road'], [282, 327, 'bridge'], [327, 347, 'road'], [347, 470, 'pipe'], [470, 510, 'tunnel'], [510, 532, 'road'],
  [532, 580, 'mud'], [580, 598, 'road'], [598, 662, 'water'], [662, END, 'road'],
];
export const RAMP = [240, 250], GAP = [250, 262], TUNNEL = [470, 510], BRIDGE = [282, 327], MUD = [532, 580], GLASS = [598, 662];
export const LAKE_Y = -3.6, LAKE_S = 630, LAKE_A = 46, LAKE_B = 30;   // ko'l: sath, markazi (s), yarim o'qlar
export const BOOSTS = [[226, 0], [300, 0.4], [520, -0.5], [690, 0]];   // [s, d]
export const TRAMP = [338, 0];
export const KICKERS = [[44, 0], [592, 0]];               // yog'och sakratgich rampalar [s, d]
export const SPINNERS = [[517, 1], [526, -1], [672, 1]];               // [s, tomon]
export const LOGS = [355, 470];

// Zonalar: har bir qism o'z manzarasiga ega
// tint: yer rangi ko'paytmasi, bam: bambuk zichligi, fog: tuman rangi (null = HDRI), fogK: tuman zichligi ko'paytmasi, sun: quyosh rangi
export const ZONES = [
  { id: 'grove',  s0: -50, s1: 110, tint: [1, 1, 1],          bam: 1.0,  fog: null,               fogK: 1.0, sun: 0xffe0b0, name: 'Bambuk o\'rmoni',   sky: 'forest',  az: -132, el: 42, sunI: 4.2, hemiI: 0.18, envI: 0.42, exp: 1.12, skyI: 0.75, skyTint: [1, 1, 1] },
  { id: 'meadow', s0: 110, s1: 225, tint: [0.78, 1.25, 0.55], bam: 0.06, fog: [0.7, 0.8, 0.9],    fogK: 0.42, sun: 0xfff6e0, name: 'Gulli o\'tloq',     sky: 'park',    az: -60, el: 58, sunI: 5.2, hemiI: 0.42, envI: 0.62, exp: 1.18, skyI: 0.9, skyTint: [1, 1, 1.05] },
  { id: 'gorge',  s0: 225, s1: 345, tint: [0.72, 0.9, 0.72],  bam: 0.5,  fog: [0.62, 0.55, 0.62], fogK: 1.25, sun: 0xffb48a, name: 'Sharshara darasi',  sky: 'dawn',    az: -150, el: 16, sunI: 3.4, hemiI: 0.3, envI: 0.55, exp: 1.08, skyI: 0.9, skyTint: [1, 0.92, 0.95] },
  { id: 'autumn', s0: 345, s1: 470, tint: [1.45, 0.78, 0.45], bam: 0.04, fog: [0.86, 0.58, 0.36], fogK: 0.85, sun: 0xff9850, name: 'Kuzgi o\'rmon',     sky: 'sunrise', az: -100, el: 11, sunI: 4.8, hemiI: 0.22, envI: 0.5, exp: 1.1, skyI: 0.85, skyTint: [1.1, 0.85, 0.62] },
  { id: 'temple', s0: 470, s1: 532, tint: [1.05, 0.95, 0.78], bam: 0.4,  fog: [0.9, 0.76, 0.5],   fogK: 1.6, sun: 0xffd28a, name: 'Qadimiy ibodatxona', sky: 'sunrise', az: -40, el: 24, sunI: 3.6, hemiI: 0.3, envI: 0.5, exp: 1.1, skyI: 0.95, skyTint: [1.15, 0.98, 0.7] },
  { id: 'swamp',  s0: 532, s1: 590, tint: [0.5, 0.58, 0.38],  bam: 0.12, fog: [0.24, 0.3, 0.24],  fogK: 3.0, sun: 0xc8d4b8, name: 'Botqoq',            sky: 'dawn',    az: 40, el: 30, sunI: 1.4, hemiI: 0.32, envI: 0.35, exp: 1.0, skyI: 0.45, skyTint: [0.6, 0.72, 0.6] },
  { id: 'lake',   s0: 590, s1: 665, tint: [0.92, 1.08, 0.8],  bam: 0.25, fog: [0.66, 0.8, 0.92],  fogK: 0.5, sun: 0xfff4e0, name: 'Ko\'l',             sky: 'sky',     az: 20, el: 55, sunI: 5.4, hemiI: 0.4, envI: 0.7, exp: 1.15, skyI: 0.9, skyTint: [1, 1, 1] },
  { id: 'finish', s0: 665, s1: 900, tint: [0.85, 0.82, 0.95], bam: 0.85, fog: [0.16, 0.2, 0.34],  fogK: 1.1, sun: 0x9fb4ff, name: 'Marra (kechki payt)', sky: 'night',  az: 150, el: 28, sunI: 1.6, hemiI: 0.45, envI: 0.9, exp: 1.25, skyI: 2.2, skyTint: [1, 1, 1.1] },
];
export function zoneW(s, blend = 12) {
  const w = ZONES.map((z) => sm(z.s0 - blend, z.s0 + blend, s) * (1 - sm(z.s1 - blend, z.s1 + blend, s)));
  const t = w.reduce((a, b) => a + b, 0) || 1; return w.map((x) => x / t);
}
export function zoneAt(s) { for (const z of ZONES) if (s >= z.s0 && s < z.s1) return z; return ZONES[ZONES.length - 1]; }
// yo'l yuzasi materiali
export function surfKey(s, ty) {
  if (ty === 'gap' || ty === 'end') return null;
  if (ty === 'bridge') return 'bridge';
  if (ty === 'mud') return 'mud';
  if (ty === 'water') return 'pontoon';
  if (s >= 50 && s < 222) return 'worn';
  if (s >= 347 && s < 470) return 'lacquer';
  if ((s >= 510 && s < 532) || (s >= 580 && s < 598)) return 'stone';
  if (s >= 662) return 'bridge';
  return 'wood';
}

const XZ = [[0, 0], [0, -40], [3, -70], [15, -100], [28, -130], [30, -160], [18, -188], [5, -208], [0, -222], [0, -260], [0, -300], [0, -330], [-10, -360], [-28, -385], [-37, -415], [-30, -447], [-12, -468], [2, -492], [8, -522], [8, -555], [0, -590], [-14, -620], [-28, -650], [-36, -685], [-38, -720], [-36, -760], [-30, -800], [-26, -840]];
const YK = [[0, 20], [50, 19.6], [220, 8.5], [240, 8.25], [250, 8.2], [262, 8.0], [282, 7.6], [327, 7.3], [347, 7.0], [470, -0.6], [510, -1.2], [532, -1.6], [580, -2.2], [592, -2.75], [606, -3.64], [654, -3.64], [668, -2.6], [705, -2.2], [800, -2.0]];
const STREAM = [[95, -222], [45, -232], [0, -244], [-22, -262], [-19, -281], [0, -292], [26, -305], [60, -318], [120, -330]];

function secAt(s) { for (const q of SECTIONS) if (s >= q[0] && s < q[1]) return q[2]; return s < 0 ? 'road' : 'end'; }
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export function buildTrack() {
  const curve = new THREE.CatmullRomCurve3(XZ.map(p => new THREE.Vector3(p[0], 0, p[1])), false, 'centripetal');
  curve.arcLengthDivisions = 12000; curve.updateArcLengths();
  const L = curve.getLength();
  const N = Math.floor(800 / DS) + 1;
  // asosiy balandlik (rampasiz), silliqlangan
  let base = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const s = i * DS; let k = 0; while (k < YK.length - 2 && YK[k + 1][0] < s) k++;
    const [s0, y0] = YK[k], [s1, y1] = YK[k + 1];
    base[i] = y0 + (y1 - y0) * Math.min(1, Math.max(0, (s - s0) / (s1 - s0)));
  }
  for (let pass = 0; pass < 3; pass++) {
    const nb = new Float32Array(N);
    for (let i = 0; i < N; i++) { let t = 0, c = 0; for (let j = -12; j <= 12; j++) { const k = Math.min(N - 1, Math.max(0, i + j)); t += base[k]; c++; } nb[i] = t / c; }
    base = nb;
  }
  // ko'l ustida: taxtalar suv sathidan 4 sm pastda (mashina suv ustida yuradi)
  for (let i = 0; i < N; i++) { const s = i * DS, k = sm(596, 610, s) * (1 - sm(650, 664, s)); base[i] = base[i] + (LAKE_Y - 0.045 - base[i]) * k; }
  const T = {
    N, L, curve, base,
    p: new Float32Array(N * 3), t: new Float32Array(N * 3), b: new Float32Array(N * 3), u: new Float32Array(N * 3),
    y: new Float32Array(N), kap: new Float32Array(N), m: new Float32Array(N), type: [],
  };
  const tmp = new THREE.Vector3();
  for (let i = 0; i < N; i++) {
    const s = i * DS;
    curve.getPointAt(Math.min(1, s / L), tmp);
    let y = base[i];
    if (s >= RAMP[0] && s <= GAP[0]) { const f = (s - RAMP[0]) / (RAMP[1] - RAMP[0]); y += 1.6 * f * f; }
    T.y[i] = y;
    T.p[i * 3] = tmp.x; T.p[i * 3 + 1] = y; T.p[i * 3 + 2] = tmp.z;
    const ty = secAt(s); T.type.push(ty);
    T.m[i] = 0;
    for (const q of SECTIONS) if (q[2] === 'pipe') T.m[i] = Math.max(T.m[i], sm(q[0], q[0] + 7, s) * (1 - sm(q[1] - 7, q[1], s)));
  }
  const tv = new THREE.Vector3(), bv = new THREE.Vector3(), uv = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < N; i++) {
    const a = Math.max(0, i - 1), c = Math.min(N - 1, i + 1);
    tv.set(T.p[c * 3] - T.p[a * 3], T.p[c * 3 + 1] - T.p[a * 3 + 1], T.p[c * 3 + 2] - T.p[a * 3 + 2]).normalize();
    // ramp oxirida qiyalikni ramp yuzasidan olamiz
    bv.crossVectors(tv, up).normalize();
    uv.crossVectors(bv, tv).normalize();
    T.t.set([tv.x, tv.y, tv.z], i * 3); T.b.set([bv.x, bv.y, bv.z], i * 3); T.u.set([uv.x, uv.y, uv.z], i * 3);
  }
  for (let i = 0; i < N; i++) {
    const a = Math.max(0, i - 2), c = Math.min(N - 1, i + 2);
    const dtx = T.t[c * 3] - T.t[a * 3], dtz = T.t[c * 3 + 2] - T.t[a * 3 + 2];
    T.kap[i] = (dtx * T.b[i * 3] + dtz * T.b[i * 3 + 2]) / ((c - a) * DS);
  }
  // oqim (soy) chizig'i
  T.stream = new THREE.CatmullRomCurve3(STREAM.map(p => new THREE.Vector3(p[0], WATER_Y, p[1])), false, 'centripetal');
  T.streamPts = T.stream.getSpacedPoints(240);
  { // sharshara: soyning chap egilishiga quyiladi
    let best = 1e9, sp = null; for (const p of T.streamPts) { const q = (p.x + 21) ** 2 + (p.z + 276) ** 2; if (q < best) { best = q; sp = p; } }
    const ox = -0.97, oz = 0.24, r = 11;
    T.cliff = { x: sp.x + ox * 13.5, z: sp.z + oz * 13.5, r, y0: WATER_Y - 1, h: 16, sx: sp.x, sz: sp.z, ox, oz };
  }
  return T;
}

export function idx(T, s) { return Math.min(T.N - 1, Math.max(0, Math.round(s / DS))); }
export function typeAt(s) { return secAt(s); }

// Profil: t ∈ [-1,1] → (d, h)
function profile(t, m, type, out) {
  let rd, rh;
  const hw = type === 'bridge' ? BRIDGE_HW : ROAD_HW;
  const lip = type === 'bridge' ? 0.08 : 0.32;
  const a = Math.abs(t);
  if (a <= 0.8) { rd = (t / 0.8) * hw; rh = 0; } else { rd = Math.sign(t) * hw; rh = ((a - 0.8) / 0.2) * lip; }
  const th = THREE.MathUtils.degToRad(86) * t;
  const pd = PIPE_R * Math.sin(th), ph = PIPE_R * (1 - Math.cos(th));
  out[0] = rd + (pd - rd) * m; out[1] = rh + (ph - rh) * m;
  return out;
}

// Yuzaning balandligi va ko'ndalang qiyaligi (fizika uchun)
// Namunalar orasida silliq interpolyatsiya (mashina sakrab joylashmasligi uchun)
export function frameAt(T, s, o) {
  const x = Math.min(T.N - 1.001, Math.max(0, s / DS)), i = Math.floor(x), f = x - i, j = i + 1;
  for (const k of ['p', 't', 'b', 'u']) { const A = T[k], v = o[k]; v.set(A[i * 3] + (A[j * 3] - A[i * 3]) * f, A[i * 3 + 1] + (A[j * 3 + 1] - A[i * 3 + 1]) * f, A[i * 3 + 2] + (A[j * 3 + 2] - A[i * 3 + 2]) * f); }
  o.t.normalize(); o.b.normalize(); o.u.normalize();
  o.m = T.m[i] + (T.m[j] - T.m[i]) * f;
  return o;
}
export function mAt(T, s) { const x = Math.min(T.N - 1.001, Math.max(0, s / DS)), i = Math.floor(x), f = x - i; return T.m[i] + (T.m[i + 1] - T.m[i]) * f; }
export function surface(T, s, d) {
  const m = mAt(T, s);
  const dd = Math.min(Math.abs(d), PIPE_R * 0.97);
  const q = Math.sqrt(PIPE_R * PIPE_R - dd * dd);
  const h = m * (PIPE_R - q);
  const slope = m * (dd / q) * Math.sign(d);
  return { h, slope, m };
}
export function dMax(T, s) {
  const i = idx(T, s), m = T.m[i], ty = T.type[i];
  const flat = (ty === 'bridge' ? BRIDGE_HW : ROAD_HW) - 0.36;
  return flat + (PIPE_R * 0.86 - flat) * m;
}

// Trassa geometriyasi: har bir bo'lim uchun alohida mesh
export function trackMeshes(T, mats, groundAt) {
  const group = new THREE.Group();
  const K = 28, thick = 0.12;
  const runs = [];
  let cur = null;
  for (let i = 0; i < T.N; i++) {
    const s = i * DS; if (s > END) break;
    const ty = T.type[i];
    const mk = surfKey(s, ty);
    if (!cur || cur.mk !== mk) { cur = { mk, i0: i, i1: i }; runs.push(cur); } else cur.i1 = i;
  }
  const P = [0, 0];
  for (const r of runs) {
    if (!r.mk) continue;
    const pos = [], uvs = [], ind = [], sv = [];
    const strips = []; // har bir strip: namunalar bo'yicha 2D nuqtalar ro'yxati
    const i0 = Math.max(0, r.i0 - (r.mk === 'wood' && r.i0 > 0 ? 0 : 0)), i1 = Math.min(T.N - 1, r.i1 + 1);
    for (let i = i0; i <= i1; i++) {
      const s = i * DS, m = T.m[i], ty = T.type[i] === 'bridge' ? 'bridge' : 'road';
      const inner = [];
      for (let k = 0; k <= K; k++) inner.push(profile(-1 + (2 * k) / K, m, ty, [0, 0]));
      const outer = inner.map((p, k) => {
        const a = inner[Math.max(0, k - 1)], c = inner[Math.min(K, k + 1)];
        let tx = c[0] - a[0], th = c[1] - a[1]; const l = Math.hypot(tx, th) || 1; tx /= l; th /= l;
        return [p[0] + th * thick, p[1] - tx * thick];
      });
      const gy = groundAt(T.p[i * 3], T.p[i * 3 + 2]);
      let bot = ty === 'bridge' ? -0.18 : Math.min(-0.4, gy - T.y[i] - 0.25);
      if (ty !== 'bridge' && T.y[i] - gy > 0.9 && !(s >= RAMP[0] && s <= GAP[0])) bot = -0.55;
      const L0 = outer[0], R0 = outer[K];
      const w = (ty === 'bridge' ? BRIDGE_HW : ROAD_HW) + 0.15 + m * 0.3;
      strips.push([
        inner,
        [inner[K], outer[K]],
        outer.slice().reverse(),
        [outer[0], [-w, bot]],
        [[-w, bot], [w, bot]],
        [[w, bot], outer[K]],
        [outer[0], inner[0]],
      ]);
      void L0; void R0; void P;
    }
    const nS = strips[0].length;
    for (let st = 0; st < nS; st++) {
      const base = pos.length / 3;
      const cnt = strips[0][st].length;
      for (let j = 0; j < strips.length; j++) {
        const i = i0 + j, s = i * DS;
        const pts = strips[j][st];
        let acc = 0;
        for (let k = 0; k < cnt; k++) {
          const [d, h] = pts[k];
          if (k > 0) acc += Math.hypot(d - pts[k - 1][0], h - pts[k - 1][1]);
          sv.push(s);
          pos.push(T.p[i * 3] + T.b[i * 3] * d + T.u[i * 3] * h, T.p[i * 3 + 1] + T.b[i * 3 + 1] * d + T.u[i * 3 + 1] * h, T.p[i * 3 + 2] + T.b[i * 3 + 2] * d + T.u[i * 3 + 2] * h);
          if (r.mk === 'bridge') uvs.push(s / 2.2, acc / 2.8); else if (r.mk === 'mud') uvs.push(s / 4, acc / 4); else if (r.mk === 'stone') uvs.push(s / 3.2, acc / 3.2); else uvs.push(s / 3, acc / 2.4);
        }
      }
      for (let j = 0; j < strips.length - 1; j++) for (let k = 0; k < cnt - 1; k++) {
        const a = base + j * cnt + k, b = a + 1, c = a + cnt, d = c + 1;
        ind.push(a, c, b, b, c, d);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setAttribute('aS', new THREE.Float32BufferAttribute(sv, 1));
    g.setIndex(ind); g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, r.mk === 'bridge' ? (mats.bridge || mats.slats) : mats[r.mk] || mats.wood);
    mesh.castShadow = true; mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}

const RELIEF = {
  grove: { hm: 1 }, meadow: { hm: 0.22, amp: 2.5, d0: 20, d1: 60, f: 0.01, base: 0.2 },
  gorge: { hm: 1, amp: 17, d0: 13, d1: 34, f: 0.035, base: 0.55 }, autumn: { hm: 1.3, amp: 7, d0: 14, d1: 40, f: 0.03, base: 0.1 },
  temple: { hm: 0.7, ter: 1, amp: 5, d0: 14, d1: 40, f: 0.02, base: 0.4 }, swamp: { hm: 0.1, amp: -0.5, d0: 4, d1: 10, f: 0.05, base: 1 },
  lake: { hm: 0.6 }, finish: { hm: 0.8, amp: 30, d0: 45, d1: 140, f: 0.008, base: 0.35 },
};
// Yer balandligi funksiyasi
export function makeGround(T) {
  const coarse = [];
  for (let i = 0; i < T.N; i += 8) coarse.push(i);
  const sp = T.streamPts;
  return function groundAt(x, z, info) {
    let best = 1e9, bi = 0;
    for (const i of coarse) { const dx = x - T.p[i * 3], dz = z - T.p[i * 3 + 2], q = dx * dx + dz * dz; if (q < best) { best = q; bi = i; } }
    const a = Math.max(0, bi - 8), c = Math.min(T.N - 1, bi + 8);
    for (let i = a; i <= c; i++) { const dx = x - T.p[i * 3], dz = z - T.p[i * 3 + 2], q = dx * dx + dz * dz; if (q < best) { best = q; bi = i; } }
    const dist = Math.sqrt(best);
    const by = T.base[bi] - 0.55;
    const hills = fbm(x * 0.018, z * 0.018, 4, 21) * 9 + dist * 0.16;
    // zonalar bo'yicha relyef: o'tloq tekis, dara tik devorli, kuz tepalikli, ibodatxona zinapoyali, botqoq past, marra tog'li
    const zw = zoneW(bi * DS, 16); let hm = 0, ex = 0, ter = 0;
    for (let k = 0; k < ZONES.length; k++) { const w = zw[k]; if (!w) continue; const R = RELIEF[ZONES[k].id]; hm += R.hm * w; ter += (R.ter || 0) * w;
      if (R.amp) ex += w * R.amp * sm(R.d0, R.d1, dist) * (R.base + (1 - R.base) * fbm(x * R.f, z * R.f, 3, 31 + k)); }
    let h = by + sm(2.3, 16, dist) * hills * hm + ex + sm(2, 5, dist) * (fbm(x * 0.2, z * 0.2, 3, 9) - 0.5) * 0.5;
    if (ter > 0.05 && dist > 12) { const st = 1.7, q = Math.floor((h - by) / st) * st + by + sm(0.7, 1, ((h - by) / st) % 1) * st; h = h + (q - h) * ter * sm(12, 20, dist); }
    let sd = 1e9;
    for (let k = 0; k < sp.length; k += 2) { const dx = x - sp[k].x, dz = z - sp[k].z; sd = Math.min(sd, dx * dx + dz * dz); }
    sd = Math.sqrt(sd);
    const carve = WATER_Y - 0.9 + sm(4.2, 17, sd) * 24 + (fbm(x * 0.3, z * 0.3, 2, 4) - 0.5) * 0.4;
    h = Math.min(h, carve);
    // sharshara qoyasi
    if (T.cliff) { const c = T.cliff, dd = Math.hypot(x - c.x, z - c.z); if (dd < c.r * 1.6) { const k = 1 - sm(c.r * 0.55, c.r * 1.0, dd); h = Math.max(h, c.y0 + c.h * k + (fbm(x * 0.4, z * 0.4, 2, 12) - 0.5) * 1.2 * k - (1 - k) * 1); } }
    // ko'l kosasi
    {
      const li = Math.round(LAKE_S / DS), lx = x - T.p[li * 3], lz = z - T.p[li * 3 + 2];
      const u = (lx * T.t[li * 3] + lz * T.t[li * 3 + 2]) / LAKE_A, v = (lx * T.b[li * 3] + lz * T.b[li * 3 + 2]) / LAKE_B;
      const e = Math.sqrt(u * u + v * v);
      const bed = LAKE_Y - 5.2 + 0.6 * (fbm(x * 0.15, z * 0.15, 2, 5) - 0.5);
      h = Math.min(h, bed + sm(0.72, 1.12, e) * 30);
      if (info) info.lake = e;
    }
    if (info) { info.dist = dist; info.sd = sd; info.i = bi; }
    return h;
  };
}
