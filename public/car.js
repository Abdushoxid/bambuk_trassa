// Kod bilan yasalgan sport mashina (haydovchisiz). O'lchamlar metrda: uzunligi ~4.5, eni ~1.95.
import * as THREE from 'three';
import { mergeVertices, mergeGeometries } from './lib/jsm/utils/BufferGeometryUtils.js';
import { TessellateModifier } from './lib/jsm/modifiers/TessellateModifier.js';

const FA = 1.38, RA = -1.27;          // old va orqa o'q
const WR = 0.35, WW = 0.31;           // g'ildirak radiusi va eni

function shapeFrom(pts) { const s = new THREE.Shape(); s.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) s.lineTo(pts[i][0], pts[i][1]); return s; }
function arc(cx, cy, r, a0, a1, n) { const o = []; for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; o.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); } return o; }
function smoothPts(ctrl, n) { const c = new THREE.SplineCurve(ctrl.map(p => new THREE.Vector2(p[0], p[1]))); return c.getPoints(n).map(v => [v.x, v.y]); }

// Yon siluetdan (z, y) qalin, yumaloq qirrali shakl yasaydi, keyin deformatsiya qiladi
function loft(pts, depth, bevel, deform, maxEdge = 0.09) {
  let g = new THREE.ExtrudeGeometry(shapeFrom(pts), { depth, bevelEnabled: true, bevelThickness: bevel[0], bevelSize: bevel[1], bevelSegments: 7, curveSegments: 4, steps: 1 });
  g.translate(0, 0, -depth / 2);
  g.rotateY(-Math.PI / 2);
  g.deleteAttribute('uv'); g.deleteAttribute('normal');
  g = new TessellateModifier(maxEdge, 7).modify(g);
  g.deleteAttribute('normal');
  g = mergeVertices(g, 1e-4);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const v = deform(p.getX(i), p.getY(i), p.getZ(i)); p.setXYZ(i, v[0], v[1], v[2]); }
  g.computeVertexNormals();
  return g;
}

function paintMaterial(color) {
  const m = new THREE.MeshPhysicalMaterial({ color, metalness: 0.55, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.025, envMapIntensity: 1.25 });
  m.userData.uScratch = { value: 0 };
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uScratch = m.userData.uScratch;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLP; varying vec3 vLN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLP = position; vLN = normal;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vLP; varying vec3 vLN; uniform float uScratch;\nfloat hsh(float n){ return fract(sin(n * 91.345) * 47453.5453); }')
      .replace('#include <color_fragment>', `#include <color_fragment>
      float ax = abs(vLP.x);
      float band = smoothstep(0.055, 0.065, ax) * (1.0 - smoothstep(0.205, 0.215, ax));
      float top = smoothstep(0.15, 0.35, vLN.y) + smoothstep(0.45, 0.6, vLN.z) * step(0.38, vLP.y);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93), clamp(band * top, 0.0, 1.0));
      if (uScratch > 0.002) {
        float row = floor(vLP.y * 60.0 + vLP.x * 5.0);
        float seg = floor(vLP.z * 2.2 + hsh(row) * 9.0);
        float hv = hsh(row * 7.13 + seg * 3.1);
        float fr = fract(vLP.y * 60.0 + vLP.x * 5.0);
        float scp = step(hsh(floor(vLP.z * 1.7) * 3.7 + floor(vLP.y * 3.0) * 5.1 + step(0.0, vLP.x) * 11.0), uScratch * 0.85);
        float line = scp * step(1.0 - uScratch * 0.22, hv) * (1.0 - smoothstep(0.1, 0.35, abs(fr - 0.5)));
        float scuff = scp * smoothstep(0.62, 0.9, hsh(floor(vLP.z * 9.0) + floor(vLP.y * 14.0) * 17.0)) * uScratch * 0.35 * step(0.25, abs(vLN.x) + max(0.0, vLN.z));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.78, 0.79, 0.8), clamp(line, 0.0, 1.0));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16), scuff);
      }`);
  };
  return m;
}

function treadTexture() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 256; const x = c.getContext('2d');
  x.fillStyle = '#808080'; x.fillRect(0, 0, 64, 256);
  x.fillStyle = '#202020';
  for (const gx of [14, 32, 50]) x.fillRect(gx - 2, 0, 4, 256);
  for (let y = 0; y < 256; y += 16) { x.save(); x.translate(0, y); x.beginPath(); x.moveTo(2, 0); x.lineTo(14, 8); x.lineTo(14, 11); x.lineTo(2, 3); x.fill(); x.beginPath(); x.moveTo(62, 0); x.lineTo(50, 8); x.lineTo(50, 11); x.lineTo(62, 3); x.fill(); x.restore(); }
  // balandlikdan normal
  const d = x.getImageData(0, 0, 64, 256).data, o = x.createImageData(64, 256);
  const h = (i, j) => d[(((j + 256) % 256) * 64 + ((i + 64) % 64)) * 4] / 255;
  for (let j = 0; j < 256; j++) for (let i = 0; i < 64; i++) {
    let nx = (h(i - 1, j) - h(i + 1, j)) * 3, ny = (h(i, j + 1) - h(i, j - 1)) * 3, nz = 1; const l = Math.hypot(nx, ny, nz);
    const k = (j * 64 + i) * 4; o.data[k] = (nx / l * 0.5 + 0.5) * 255; o.data[k + 1] = (ny / l * 0.5 + 0.5) * 255; o.data[k + 2] = (nz / l * 0.5 + 0.5) * 255; o.data[k + 3] = 255;
  }
  x.putImageData(o, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

function meshTexture() { // panjara (asal ari uyasi)
  const c = document.createElement('canvas'); c.width = 128; c.height = 128; const x = c.getContext('2d');
  x.fillStyle = '#050505'; x.fillRect(0, 0, 128, 128); x.strokeStyle = '#3a3a3a'; x.lineWidth = 3;
  const r = 10;
  for (let row = -1; row < 8; row++) for (let col = -1; col < 8; col++) {
    const cx = col * r * 1.732 + (row & 1 ? r * 0.866 : 0), cy = row * r * 1.5;
    x.beginPath(); for (let k = 0; k < 6; k++) { const a = Math.PI / 6 + k * Math.PI / 3; x.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); } x.closePath(); x.stroke();
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
}

function makeWheel(mats, side) {
  const g = new THREE.Group();
  // shina (lathe profili, o'qi X bo'ylab)
  const prof = [];
  const rIn = 0.255, rOut = WR, hw = WW / 2;
  prof.push(new THREE.Vector2(rIn, -hw + 0.01));
  for (let i = 0; i <= 6; i++) { const a = -Math.PI / 2 + (i / 6) * (Math.PI / 2); prof.push(new THREE.Vector2(rOut - 0.035 + Math.cos(a) * 0.035, -hw + 0.035 + Math.sin(a) * 0.035)); }
  for (let i = 0; i <= 6; i++) { const a = (i / 6) * (Math.PI / 2); prof.push(new THREE.Vector2(rOut - 0.035 + Math.cos(a) * 0.035, hw - 0.035 + Math.sin(a) * 0.035)); }
  prof.push(new THREE.Vector2(rIn, hw - 0.01));
  const tg = new THREE.LatheGeometry(prof, 72); tg.rotateZ(Math.PI / 2);
  const tyre = new THREE.Mesh(tg, mats.tyre); tyre.castShadow = true; g.add(tyre);
  // disk bochkasi
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.252, 0.252, WW - 0.03, 40, 1, true), mats.rimDark); barrel.rotation.z = Math.PI / 2; g.add(barrel);
  const face = new THREE.Group(); face.position.x = side * (hw - 0.03); g.add(face);
  const lip = new THREE.Mesh(new THREE.TorusGeometry(0.247, 0.011, 10, 64), mats.rim); lip.rotation.y = Math.PI / 2; face.add(lip);
  // 5 juft parrak
  const sg = new THREE.BoxGeometry(0.03, 0.2, 0.028); sg.translate(0, 0.142, 0);
  for (let k = 0; k < 10; k++) {
    const a = (Math.floor(k / 2) * 2 * Math.PI) / 5 + (k & 1 ? 0.12 : -0.12);
    const sp = new THREE.Mesh(sg, mats.rim); sp.rotation.x = a; sp.rotation.order = 'XYZ';
    const holder = new THREE.Group(); holder.rotation.y = side * 0.12; holder.add(sp); face.add(holder); sp.castShadow = true;
  }
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 0.05, 24), mats.rim); hub.rotation.z = Math.PI / 2; face.add(hub);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.055, 24), mats.rimDark); cap.rotation.z = Math.PI / 2; face.add(cap);
  // tormoz diski va kaliper (aylanmaydi)
  const brake = new THREE.Group();
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.03, 40), mats.disc); disc.rotation.z = Math.PI / 2; disc.position.x = side * 0.02; brake.add(disc);
  const cal = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.11, 0.16), mats.caliper); cal.position.set(side * 0.055, 0.12, -0.11); cal.rotation.x = 0.6; brake.add(cal);
  return { spin: g, brake };
}

export { paintMaterial };
export function makeSportsCar(opts = {}) {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const paint = paintMaterial(opts.color ?? 0x1546b8);
  const mats = {
    paint,
    glass: new THREE.MeshPhysicalMaterial({ color: 0x05080c, metalness: 0.3, roughness: 0.04, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.6 }),
    black: new THREE.MeshStandardMaterial({ color: 0x0b0b0c, roughness: 0.45, metalness: 0.2 }),
    gloss: new THREE.MeshPhysicalMaterial({ color: 0x050505, roughness: 0.15, clearcoat: 1 }),
    chrome: new THREE.MeshStandardMaterial({ color: 0xe0e0e0, metalness: 1, roughness: 0.12 }),
    rim: new THREE.MeshStandardMaterial({ color: 0xb8bcc2, metalness: 1, roughness: 0.22 }),
    rimDark: new THREE.MeshStandardMaterial({ color: 0x1c1e22, metalness: 0.8, roughness: 0.45 }),
    disc: new THREE.MeshStandardMaterial({ color: 0x6a6a6a, metalness: 0.9, roughness: 0.35 }),
    caliper: new THREE.MeshPhysicalMaterial({ color: 0xd11a1a, roughness: 0.3, clearcoat: 1 }),
    tyre: new THREE.MeshStandardMaterial({ color: 0x161616, roughness: 0.82, normalMap: treadTexture(), normalScale: new THREE.Vector2(1.2, 1.2) }),
    head: new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xeaf2ff, emissiveIntensity: 4 }),
    tail: new THREE.MeshStandardMaterial({ color: 0x400000, emissive: 0xff0000, emissiveIntensity: 2.2 }),
    grille: new THREE.MeshStandardMaterial({ map: meshTexture(), roughness: 0.6, metalness: 0.4 }),
  };
  mats.tyre.normalMap.repeat.set(1, 18);
  const add = (geo, m, x = 0, y = 0, z = 0, parent = body) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; parent.add(o); return o; };

  // ---------- kuzov: kesimlar bo'ylab silliq panjara (loft) ----------
  const spl = (pts) => { pts = pts.slice().sort((a, b) => a[0] - b[0]); const c = new THREE.SplineCurve(pts.map(p => new THREE.Vector2(p[0], p[1]))); const arr = c.getPoints(400); return (z) => { let lo = 0, hi = arr.length - 1; if (z <= arr[0].x) return arr[0].y; if (z >= arr[hi].x) return arr[hi].y; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (arr[m].x < z) lo = m; else hi = m; } const t = (z - arr[lo].x) / (arr[hi].x - arr[lo].x); return arr[lo].y + (arr[hi].y - arr[lo].y) * t; }; };
  const Z0 = -2.3, Z1 = 2.32, ARR = 0.425, ACY = 0.35;
  const topC = spl([[-2.3, 0.6], [-2.26, 0.8], [-2.14, 0.92], [-1.75, 0.95], [-1.2, 0.91], [-0.5, 0.86], [0.4, 0.83], [0.95, 0.8], [1.45, 0.74], [1.9, 0.64], [2.18, 0.53], [2.32, 0.4]]);
  const botC = (z) => 0.16 + Math.max(0, (z - 2.0) / 0.32) ** 2 * 0.1 + Math.max(0, (-z - 1.95) / 0.35) ** 2 * 0.16;
  const archY = (z) => { let y = 0; for (const a of [FA, RA]) { const d = Math.abs(z - a); if (d < ARR) y = Math.max(y, ACY + Math.sqrt(ARR * ARR - d * d)); } return y; };
  const fenderTop = (z) => Math.max(...[FA, RA].map(a => ACY + ARR + 0.075 - 0.25 * ((z - a) / 0.9) ** 2));
  const halfW = (z) => {
    const ef = Math.max(0, (z - 1.45) / 0.87), er = Math.max(0, (-z - 1.55) / 0.75);
    let w = 0.965 * (1 - 0.2 * ef * ef - 0.12 * er * er);
    for (const a of [FA, RA]) w += 0.02 * Math.exp(-(((z - a) / 0.55) ** 2));
    return w;
  };
  const endF = (z) => { const d = Math.min(z - Z0, Z1 - z), R0 = 0.16; return d >= R0 ? 1 : Math.sqrt(Math.max(0, 1 - (1 - d / R0) ** 2)); };
  const K = 44, XI = 0.6;
  function bodyRing(z) {
    const f = endF(z), w0 = halfW(z), t0 = topC(z), b0 = botC(z);
    const arch = archY(z), bs = Math.max(b0, arch > 0 ? arch : b0);
    const tSide = Math.max(t0, fenderTop(z));
    const mid = (t0 + b0) / 2;
    const R = [];
    const sq = (v) => (y) => mid + (y - mid) * f;
    const S = sq();
    R.push([0, S(b0), 'u'], [XI * w0 * f, S(b0), 'u'], [XI * w0 * f, S(bs), 'u'], [w0 * 0.97 * f, S(bs), 'u']);
    const ys0 = Math.min(bs, tSide - 0.08);
    for (let k = 0; k <= K; k++) {
      const a = (k / K) * Math.PI / 2, n = 3.4;
      const c = Math.cos(a), s = Math.sin(a);
      let x = w0 * Math.pow(c, 2 / n);
      let y = ys0 + (tSide - ys0) * Math.pow(s, 2 / n);
      // yelka chizig'i va tepaga torayish
      const hrel = (y - 0.58) / Math.max(0.1, tSide - 0.58);
      x *= 1 + 0.028 * Math.exp(-(((y - 0.6) / 0.08) ** 2)) - 0.11 * Math.max(0, hrel) ** 1.5;
      // markazda kapot pastroq, chetda qanot balandroq
      const xr = x / w0, tx = t0 + (tSide - t0) * THREE.MathUtils.smoothstep(xr, 0.42, 0.82);
      if (y > ys0) y = ys0 + (y - ys0) * (tx - ys0) / Math.max(1e-3, tSide - ys0);
      R.push([x * f, S(y), k < 2 && bs > b0 + 0.01 ? 'p' : 'p']);
    }
    return R;
  }
  function loftGrid(zs, ringFn, groupFn, mats) {
    const rings = zs.map(ringFn), nR = rings[0].length;
    const pos = [];
    for (let i = 0; i < zs.length; i++) {
      const r = rings[i];
      for (let j = 0; j < nR; j++) pos.push(r[j][0], r[j][1], zs[i]);
      for (let j = nR - 1; j >= 0; j--) pos.push(-r[j][0], r[j][1], zs[i]);
    }
    const M = nR * 2, groups = mats.map(() => []);
    for (let i = 0; i < zs.length - 1; i++) for (let j = 0; j < M - 1; j++) {
      const a = i * M + j, b = a + 1, c = a + M, d = c + 1;
      const jj = j < nR ? j : M - 2 - j;
      const g = groupFn(i, jj, rings[i], zs[i]);
      groups[g].push(a, b, c, b, d, c);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    const ind = []; let start = 0;
    groups.forEach((g, gi) => { ind.push(...g); geo.addGroup(start, g.length, gi); start += g.length; });
    geo.setIndex(ind);
    geo.computeVertexNormals();
    return geo;
  }
  const zsB = []; for (let z = Z0; z <= Z1 + 1e-6; z += 0.025) zsB.push(Math.min(z, Z1));
  const bodyG = loftGrid(zsB, bodyRing, (i, j) => (j < 3 ? 1 : 0), [paint, mats.black]);
  const bodyM = new THREE.Mesh(bodyG, [paint, mats.black]); bodyM.castShadow = true; bodyM.receiveShadow = true; body.add(bodyM);

  // ---------- kabina: shisha, tom, ustunlar ----------
  const cabTop = spl([[1.0, 0.78], [0.55, 0.99], [0.05, 1.18], [-0.45, 1.24], [-0.9, 1.19], [-1.35, 1.05], [-1.8, 0.9]]);
  const CZ0 = -1.8, CZ1 = 1.0;
  const KC = 28;
  function cabRing(z) {
    const yb = topC(z) - 0.03, yr = Math.max(yb + 0.01, cabTop(z));
    const ef = Math.max(0, (z - 0.2) / 0.8), er = Math.max(0, (-z - 0.6) / 1.2);
    const wb = halfW(z) * 0.86 * (1 - 0.18 * ef - 0.12 * er), wr = wb * 0.74;
    const R = [];
    for (let k = 0; k <= KC; k++) {
      const a = (k / KC) * Math.PI / 2, n = 3.0;
      const y = yb + (yr - yb) * Math.pow(Math.sin(a), 2 / n);
      const v = (y - yb) / Math.max(1e-3, yr - yb);
      const x = (wb + (wr - wb) * v) * Math.pow(Math.cos(a), 2 / n);
      R.push([x, y, a]);
    }
    return R;
  }
  const zsC = []; for (let z = CZ0; z <= CZ1 + 1e-6; z += 0.025) zsC.push(z);
  const WS0 = 0.02, RW0 = -0.95; // oyna chegaralari: old oyna z>WS0, orqa oyna z<RW0
  const cabG = loftGrid(zsC, cabRing, (i, j, ring, z) => {
    const a = j / KC;
    if (j === KC) return 1;
    if (a < 0.12) return 2;                        // pastki qora ramka
    if (z > WS0) return a > 0.42 && a < 0.6 ? 1 : 0; // A ustun
    if (z < RW0) return a > 0.42 && a < 0.6 ? 1 : (a < 0.42 && z < -1.35 ? 1 : 0); // C ustun
    if (a >= 0.6) return 1;                          // tom
    if (Math.abs(z + 0.45) < 0.045) return 2;        // B ustun
    return a > 0.55 ? 2 : 0;
  }, [mats.glass, paint, mats.black]);
  const cabM = new THREE.Mesh(cabG, [mats.glass, paint, mats.black]); cabM.castShadow = true; body.add(cabM);
  const surf = new THREE.Raycaster();
  const hitBody = (ox, oy, oz, dx, dy, dz) => { surf.set(new THREE.Vector3(ox, oy, oz), new THREE.Vector3(dx, dy, dz).normalize()); bodyM.updateMatrixWorld(true); const h = surf.intersectObject(bodyM)[0]; return h ? { p: h.point, n: h.face.normal.clone() } : null; };

  // ---------- chiroqlar va detallar (kuzov yuzasiga yopishtiriladi) ----------
  const stripAlong = (xs, fn, rad, mat) => {
    const pts = []; for (const x of xs) { const h = fn(x); if (h) pts.push(h.p.clone().addScaledVector(h.n, rad * 0.6)); }
    if (pts.length < 2) return; const tg = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, rad, 8); add(tg, mat);
  };
  const lin = (a, b, n) => Array.from({ length: n }, (_, i) => a + (b - a) * i / (n - 1));
  for (const s of [-1, 1]) {
    // old chiroq: qora oyna korpusi + LED chiziq + linza
    const hc = hitBody(s * 0.62, 0.95, 3.2, 0, -0.35, -1);
    if (hc) {
      const hous = add(new THREE.SphereGeometry(1, 28, 14), mats.gloss, hc.p.x, hc.p.y, hc.p.z);
      hous.scale.set(0.2, 0.05, 0.13); hous.lookAt(hc.p.clone().add(hc.n)); hous.rotateZ(s * 0.25);
      hous.scale.set(0.21, 0.045, 0.035);
    }
    stripAlong(lin(0.42, 0.8, 9), (x) => hitBody(s * x, 0.62 + (x - 0.42) * 0.12 + 0.35, 3.2, 0, -0.35, -1), 0.011, mats.head);
    for (const x of [0.52, 0.66]) { const h = hitBody(s * x, 0.95, 3.2, 0, -0.35, -1); if (h) add(new THREE.SphereGeometry(0.03, 16, 10), mats.head, h.p.x, h.p.y, h.p.z); }
    // orqa chiroq LED bar
    stripAlong(lin(0.05, 0.78, 12), (x) => hitBody(s * x, 0.86 - Math.max(0, x - 0.6) * 0.3, -3.2, 0, 0, 1), 0.016, mats.tail);
    // yon ko'zgu
    const mz = 0.58, mh = hitBody(s * 2, 0.92, mz, -s, 0, 0);
    if (mh) { const mir = add(new THREE.SphereGeometry(1, 24, 14), paint, mh.p.x + s * 0.1, 0.97, mz - 0.02); mir.scale.set(0.075, 0.055, 0.11); add(new THREE.BoxGeometry(0.12, 0.025, 0.05), mats.black, mh.p.x + s * 0.03, 0.95, mz); }
    // yon havo olgich
    const sh = hitBody(s * 2, 0.55, -0.72, -s, 0, 0);
    if (sh) { const si = add(new THREE.BoxGeometry(0.02, 0.13, 0.42), mats.grille, sh.p.x + s * 0.004, sh.p.y, sh.p.z); si.rotation.y = s * 0.04; }
    // chiqindi quvurlar
    const eh = hitBody(s * 0.48, 0.28, -3.2, 0, 0, 1);
    if (eh) { const ex = add(new THREE.CylinderGeometry(0.048, 0.048, 0.16, 24, 1, true), mats.chrome, s * 0.48, 0.28, eh.p.z + 0.02); ex.rotation.x = Math.PI / 2; const inn = add(new THREE.CircleGeometry(0.044, 20), mats.black, s * 0.48, 0.28, eh.p.z - 0.04); inn.rotation.y = Math.PI; }
  }
  // old havo olgich (panjara)
  {
    const gh = hitBody(0, 0.31, 3.2, 0, 0, -1);
    if (gh) { const gr = add(new THREE.BoxGeometry(1.1, 0.15, 0.06), mats.grille, 0, 0.31, gh.p.z - 0.015); gr.material.map.repeat.set(7, 1); }
    for (const s of [-1, 1]) { const h = hitBody(s * 0.7, 0.3, 3.2, 0, 0, -1); if (h) { const g = add(new THREE.BoxGeometry(0.24, 0.12, 0.06), mats.grille, h.p.x, h.p.y, h.p.z - 0.01); g.rotation.y = s * 0.45; } }
  }
  const splitter = add(new THREE.BoxGeometry(1.55, 0.025, 0.25), mats.gloss, 0, 0.2, 2.08);   // splitter
  add(new THREE.BoxGeometry(1.3, 0.1, 0.35), mats.black, 0, 0.26, -2.05);   // diffuzor
  // orqa qanot
  {
    const ws = new THREE.Shape(); ws.moveTo(0, 0); ws.quadraticCurveTo(0.12, 0.05, 0.32, 0.015); ws.lineTo(0.32, 0); ws.quadraticCurveTo(0.12, 0.02, 0, -0.012); ws.closePath();
    const wg = new THREE.ExtrudeGeometry(ws, { depth: 1.66, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.006, bevelSegments: 2 });
    wg.translate(0, 0, -0.83); wg.rotateY(-Math.PI / 2);
    add(wg, mats.gloss, 0, 1.15, -1.82);
    for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.02, 0.2, 0.1), mats.gloss, s * 0.5, 1.05, -1.9).rotation.x = -0.35;
  }

  // ---------- g'ildiraklar ----------
  const wheels = [];
  for (const [z, front] of [[FA, 1], [RA, 0]]) for (const s of [-1, 1]) {
    const pivot = new THREE.Group(); pivot.position.set(s * 0.86, WR, z); body.add(pivot);
    const w = makeWheel(mats, s); pivot.add(w.spin); pivot.add(w.brake);
    wheels.push({ pivot, spin: w.spin, front });
  }
  root.userData = { wheels, body, length: 4.5 };
  bodyM.userData.isBody = true; splitter.userData.isSplitter = true;
  return { root, body, wheels, mats, baseColor: paint.color.clone(), bodyMesh: bodyM, splitter };
}

// Mavjud mashinadan nusxa: geometriya umumiy, bo'yoq alohida. own=true bo'lsa kuzov geometriyasi ham alohida (shikast uchun)
export function cloneCar(src, color, own = false) {
  const root = src.root.clone(true);
  const a = [], b = [];
  src.root.traverse((o) => a.push(o)); root.traverse((o) => b.push(o));
  const map = new Map(); a.forEach((o, i) => map.set(o, b[i]));
  const paint = paintMaterial(color);
  const sp = src.mats.paint;
  for (const o of b) {
    if (!o.isMesh) continue;
    if (Array.isArray(o.material)) o.material = o.material.map((m) => (m === sp ? paint : m));
    else if (o.material === sp) o.material = paint;
    if (own && (o.userData.isBody || o.userData.isSplitter)) o.geometry = o.geometry.clone();
  }
  const tyre = own ? src.mats.tyre.clone() : src.mats.tyre;
  if (own) for (const o of b) if (o.isMesh && o.material === src.mats.tyre) o.material = tyre;
  const wheels = src.wheels.map((w) => ({ pivot: map.get(w.pivot), spin: map.get(w.spin), front: w.front }));
  const mats = Object.assign({}, src.mats, { paint, tyre });
  return { root, body: map.get(src.body), wheels, mats, baseColor: paint.color.clone(), bodyMesh: map.get(src.bodyMesh), splitter: map.get(src.splitter) };
}

// Shikast: old bamper ichiga botadi, yonlar egiladi, bo'yoq chiziladi
export function setupDamage(car) {
  const g = car.bodyMesh.geometry, base = g.attributes.position.array.slice();
  car.dmg = { front: 0, left: 0, right: 0, zl: 0, zr: 0, total: 0, base, dirty: false, spBase: car.splitter.position.clone() };
}
export function addDamage(car, where, amt, z = 0) {
  const D = car.dmg; if (!D) return;
  if (where === 'front') D.front = Math.min(1, D.front + amt);
  else if (where === 'left') { D.left = Math.min(1, D.left + amt); D.zl = z; }
  else if (where === 'right') { D.right = Math.min(1, D.right + amt); D.zr = z; }
  D.total = Math.min(1, D.total + amt * 0.8); D.dirty = true;
  car.mats.paint.userData.uScratch.value = D.total;
}
export function repairCar(car) {
  const D = car.dmg; if (!D) return;
  D.front = D.left = D.right = D.total = 0; D.dirty = true; car.mats.paint.userData.uScratch.value = 0;
}
export function applyDamage(car) {
  const D = car.dmg; if (!D || !D.dirty) return; D.dirty = false;
  const g = car.bodyMesh.geometry, P = g.attributes.position.array, B = D.base;
  const nz = (x, y, z) => Math.sin(x * 13.1 + y * 7.3) * Math.cos(z * 9.7 + x * 3.3);
  for (let i = 0; i < P.length; i += 3) {
    let x = B[i], y = B[i + 1], z = B[i + 2];
    if (D.front > 0 && z > 1.55) { const k = Math.min(1, (z - 1.55) / 0.77); z -= D.front * 0.26 * k * k * (0.75 + 0.25 * nz(x, y, z)); y -= D.front * 0.05 * k; x *= 1 - D.front * 0.04 * k; }
    for (const [sg, amt, zc] of [[-1, D.left, D.zl], [1, D.right, D.zr]]) {
      if (amt <= 0 || x * sg < 0.55) continue;
      const k = Math.min(1, (x * sg - 0.55) / 0.42), bz = Math.exp(-(((z - zc) / 0.9) ** 2));
      x -= sg * amt * 0.11 * k * bz * (0.8 + 0.2 * nz(x, y, z));
    }
    P[i] = x; P[i + 1] = y; P[i + 2] = z;
  }
  g.attributes.position.needsUpdate = true; g.computeVertexNormals();
  const s = car.splitter;
  s.position.copy(D.spBase); s.position.y -= D.front * 0.09; s.position.z -= D.front * 0.18; s.rotation.x = D.front * 0.45; s.rotation.z = D.front * 0.12;
}


// ---- Chizish chaqiriqlarini kamaytirish: bir xil materialli bo'laklarni bitta meshga birlashtirish
function plainGeo(g) {
  const n = g.index ? g.toNonIndexed() : g.clone();
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', n.attributes.position);
  if (!n.attributes.normal) n.computeVertexNormals();
  out.setAttribute('normal', n.attributes.normal);
  out.setAttribute('uv', n.attributes.uv || new THREE.BufferAttribute(new Float32Array(n.attributes.position.count * 2), 2));
  out.groups = n.groups.slice();
  return out;
}
function sliceGeo(g, start, count) {
  const o = new THREE.BufferGeometry();
  for (const k of ['position', 'normal', 'uv']) { const a = g.attributes[k]; o.setAttribute(k, new THREE.BufferAttribute(a.array.slice(start * a.itemSize, (start + count) * a.itemSize), a.itemSize)); }
  return o;
}
function bakeInto(holder, skip) {
  holder.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(holder.matrixWorld).invert(), m = new THREE.Matrix4();
  const buckets = new Map(), victims = [];
  const walk = (o) => {
    for (const c of o.children) {
      if (skip.has(c)) continue;
      if (c.isMesh) {
        m.multiplyMatrices(inv, c.matrixWorld);
        const g = plainGeo(c.geometry); g.applyMatrix4(m);
        const add = (mat, geo) => { if (!buckets.has(mat)) buckets.set(mat, []); buckets.get(mat).push(geo); };
        if (Array.isArray(c.material)) { for (const gr of g.groups) add(c.material[gr.materialIndex], sliceGeo(g, gr.start, Math.min(gr.count, g.attributes.position.count - gr.start))); }
        else { g.clearGroups(); add(c.material, g); }
        victims.push(c);
      }
      walk(c);
    }
  };
  walk(holder);
  for (const v of victims) v.parent.remove(v);
  // bo'shab qolgan guruhlarni olib tashlash
  const prune = (o) => { for (const c of [...o.children]) { if (skip.has(c)) continue; prune(c); if (!c.isMesh && c.children.length === 0) o.remove(c); } };
  prune(holder);
  for (const [mat, list] of buckets) {
    const mg = mergeGeometries(list, false); if (!mg) continue;
    const mesh = new THREE.Mesh(mg, mat); mesh.castShadow = true; mesh.receiveShadow = true; holder.add(mesh);
  }
}
export function bakeCar(car) {
  const skip = new Set([car.bodyMesh, car.splitter]);
  for (const w of car.wheels) skip.add(w.pivot);
  bakeInto(car.body, skip);
  for (const w of car.wheels) {
    bakeInto(w.spin, new Set());
    const keep = new Set([w.spin]); bakeInto(w.pivot, keep);
  }
  return car;
}
