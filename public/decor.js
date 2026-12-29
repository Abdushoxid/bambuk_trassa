// Yo'l ustidagi barglar, botqoqdagi ko'lmaklar, past tuman va yaltiroq qo'ng'izlar
import * as THREE from 'three';
import * as TR from './track.js';

const FR = { p: new THREE.Vector3(), t: new THREE.Vector3(), b: new THREE.Vector3(), u: new THREE.Vector3(), m: 0 };
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _n = new THREE.Vector3(), _c = new THREE.Color();

function leafTex() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 32; const x = c.getContext('2d');
  x.fillStyle = '#fff'; x.beginPath(); x.moveTo(2, 16); x.quadraticCurveTo(28, -4, 62, 16); x.quadraticCurveTo(28, 36, 2, 16); x.fill();
  x.strokeStyle = 'rgba(0,0,0,0.35)'; x.lineWidth = 2; x.beginPath(); x.moveTo(4, 16); x.lineTo(60, 16); x.stroke();
  const t = new THREE.CanvasTexture(c); return t;
}
function softTex() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(0.6, 'rgba(255,255,255,0.3)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c);
}
// yuzadagi nuqta va normal
function surf(T, s, d, lift, out, nrm) {
  const sf = TR.surface(T, s, d); TR.frameAt(T, s, FR);
  out.copy(FR.p).addScaledVector(FR.b, d).addScaledVector(FR.u, sf.h + lift);
  const n2 = 1 / Math.sqrt(1 + sf.slope * sf.slope); nrm.copy(FR.u).multiplyScalar(n2).addScaledVector(FR.b, -sf.slope * n2).normalize();
}

const LITTER = [ // [s0, s1, soni, ranglar]
  [3, 50, 260, [0x9aa04a, 0xc8b45a, 0x6f8a3a, 0xb89a50]],
  [50, 110, 200, [0x9aa04a, 0xc8b45a, 0x7d8f3e]],
  [112, 222, 260, [0xffffff, 0xffb7d0, 0xffd84a, 0xf08ab0]],
  [262, 282, 60, [0x8a9a48, 0xb0a058]],
  [327, 347, 80, [0xd2602a, 0xe8a02a, 0xb83a1e]],
  [347, 470, 700, [0xd2602a, 0xe8a02a, 0xb83a1e, 0xf0c040, 0x9a2a18]],
  [510, 532, 90, [0xd8a040, 0xb06030, 0x8a8a40]],
  [662, 705, 120, [0xc84a30, 0xe8c060, 0xf0e0c0]],
];
export function buildDecor(ctx) {
  const { scene, T, R, groundAt } = ctx;
  const D = { puddles: [], fog: [], flies: null };
  // ---- barglar
  {
    const total = LITTER.reduce((a, l) => a + l[2], 0);
    const mat = new THREE.MeshStandardMaterial({ map: leafTex(), alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.8 });
    const im = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.075, 0.038).rotateX(-Math.PI / 2), mat, total);
    let k = 0;
    for (const [s0, s1, n, cols] of LITTER) for (let j = 0; j < n; j++) {
      const s = s0 + R() * (s1 - s0), m = TR.mAt(T, s), dm = TR.dMax(T, s) + 0.25 + m * 0.4;
      const edge = R() < 0.55; const d = (edge ? (R() < 0.5 ? -1 : 1) * (0.55 + R() * 0.45) : (R() - 0.5) * 2) * dm;
      surf(T, s, d, 0.006, _p, _n);
      _q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), _n); _q2.setFromAxisAngle(_n, R() * 6.28); _q.premultiply(_q2);
      const sc = 0.7 + R() * 0.8; _m.compose(_p, _q, _s.set(sc, 1, sc)); im.setMatrixAt(k, _m);
      _c.setHex(cols[Math.floor(R() * cols.length)]).multiplyScalar(0.75 + R() * 0.35); im.setColorAt(k, _c); k++;
    }
    im.count = k; im.receiveShadow = true; scene.add(im); D.leaves = im;
  }
  // ---- botqoq: loyli yo'ldagi ko'lmaklar
  {
    const mat = new THREE.MeshPhysicalMaterial({ color: 0x2c2416, roughness: 0.03, metalness: 0, clearcoat: 1, transparent: true, opacity: 0.9, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
    const geo = new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2);
    const n = 46, im = new THREE.InstancedMesh(geo, mat, n);
    for (let j = 0; j < n; j++) {
      const s = TR.MUD[0] + 3 + R() * (TR.MUD[1] - TR.MUD[0] - 6), d = (R() - 0.5) * 1.8, r = 0.16 + R() * 0.3;
      surf(T, s, d, 0.012, _p, _n); _q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), _n);
      _m.compose(_p, _q, _s.set(r * (1 + R() * 0.6), 1, r)); im.setMatrixAt(j, _m); D.puddles.push({ s, d, r: r * 1.15, cd: 0 });
    }
    im.receiveShadow = true; scene.add(im);
  }
  // ---- botqoq: past tuman bulutlari
  {
    const mt = new THREE.SpriteMaterial({ map: softTex(), color: 0x9aa890, transparent: true, opacity: 0.16, depthWrite: false, fog: true });
    for (let j = 0; j < 46; j++) {
      const s = 530 + R() * 66, i = TR.idx(T, s), side = R() < 0.5 ? -1 : 1, dd = side * (1 + R() * 16);
      const x = T.p[i * 3] + T.b[i * 3] * dd, z = T.p[i * 3 + 2] + T.b[i * 3 + 2] * dd, y = Math.max(groundAt(x, z), T.p[i * 3 + 1] - 1.2) + 0.5 + R() * 0.7;
      const sp = new THREE.Sprite(mt); sp.position.set(x, y, z); const sc = 5 + R() * 6; sp.scale.set(sc, sc * 0.45, 1); scene.add(sp);
      D.fog.push({ sp, x, z, ph: R() * 6.28 });
    }
  }
  // ---- yaltiroq qo'ng'izlar (botqoq va marra kechasi)
  {
    const n = 220, pos = new Float32Array(n * 3), base = [];
    for (let j = 0; j < n; j++) {
      const s = j < 120 ? 532 + R() * 60 : 662 + R() * 60, i = TR.idx(T, s), side = R() < 0.5 ? -1 : 1, dd = side * (1.6 + R() * 9);
      const x = T.p[i * 3] + T.b[i * 3] * dd, z = T.p[i * 3 + 2] + T.b[i * 3 + 2] * dd, y = Math.max(groundAt(x, z), T.p[i * 3 + 1] - 1) + 0.3 + R() * 1.8;
      base.push([x, y, z, R() * 6.28, 0.3 + R() * 0.7]); pos.set([x, y, z], j * 3);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const m = new THREE.PointsMaterial({ color: 0xd8ff70, size: 0.07, map: softTex(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.9 });
    const pts = new THREE.Points(g, m); pts.frustumCulled = false; scene.add(pts); D.flies = { pts, base };
  }
  return D;
}

export function updateDecor(D, dt, time, carS) {
  const near = (carS > 500 && carS < 610) || carS > 640;
  if (D.flies) {
    D.flies.pts.visible = near;
    if (near) { const p = D.flies.pts.geometry.attributes.position; D.flies.base.forEach((b, j) => { const on = Math.sin(time * 2.2 * b[4] + b[3]) > -0.2; p.setXYZ(j, b[0] + Math.sin(time * 0.6 + b[3]) * 0.5, on ? b[1] + Math.sin(time * 0.9 + b[3] * 2) * 0.25 : -999, b[2] + Math.cos(time * 0.5 + b[3]) * 0.5); }); p.needsUpdate = true; }
  }
  if (carS > 500 && carS < 620) for (const f of D.fog) { f.sp.position.x = f.x + Math.sin(time * 0.1 + f.ph) * 1.5; f.sp.position.z = f.z + Math.cos(time * 0.08 + f.ph) * 1.5; }
}
