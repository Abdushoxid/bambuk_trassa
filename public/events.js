// Jonli to'siqlar: vaqti mashina tezligiga qarab hisoblanadi.
// Tez ketayotgan bo'lsangiz to'siq orqangizdan o'tadi (arang qutulasiz), sekinlasangiz urilasiz.
import * as THREE from 'three';
import * as TR from './track.js';

const EVENTS = [
  { type: 'bamboo', s: 34, side: 1, L: 1.25, vFast: 8, tw: 0.16 },
  { type: 'rock', s: 272, side: -1, L: 1.0, vFast: 11, tw: 0.1 },
  { type: 'fish', s: 296, side: 1, L: 0.45, vFast: 9, tw: 0.08 },
  { type: 'fish', s: 314, side: -1, L: 0.45, vFast: 9, tw: 0.08 },
  { type: 'tree', s: 588, side: -1, L: 1.25, vFast: 6.5, tw: 0.16 },
  { type: 'fish', s: 622, side: 1, L: 0.45, vFast: 9, tw: 0.08, lake: true },
  { type: 'fish', s: 641, side: -1, L: 0.45, vFast: 9, tw: 0.08, lake: true },
  { type: 'rock', s: 695, side: 1, L: 1.0, vFast: 10, tw: 0.1 },
];
const FR = { p: new THREE.Vector3(), t: new THREE.Vector3(), b: new THREE.Vector3(), u: new THREE.Vector3(), m: 0 };
const _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _e = new THREE.Euler(), _s = new THREE.Vector3(1, 1, 1);

function rockGeo(R) {
  const g = new THREE.IcosahedronGeometry(1, 2), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { _v.fromBufferAttribute(p, i); const n = 1 + (Math.sin(_v.x * 3.1 + _v.y * 1.7) * Math.cos(_v.z * 2.3) * 0.16) + (R() - 0.5) * 0.06; p.setXYZ(i, _v.x * n, _v.y * n * 0.88, _v.z * n); }
  g.computeVertexNormals(); return g;
}

export function buildEvents(ctx) {
  const { scene, mats, R } = ctx;
  const E = { list: [], ctx, col: { on: false, done: false, front: -1, v: 10, lastP: 0, fell: false }, planks: null };
  const rg = rockGeo(R);
  for (const d of EVENTS) {
    const ev = Object.assign({ state: 'idle', t: 0, delay: 0, hit: false, near: false, u0: 0, pieces: null }, d);
    if (d.type === 'rock') {
      ev.r = 0.4; ev.mesh = new THREE.Mesh(rg, mats.stone); ev.mesh.scale.setScalar(ev.r); ev.mesh.castShadow = true;
    } else if (d.type === 'bamboo' || d.type === 'tree') {
      const tree = d.type === 'tree';
      ev.len = tree ? 5.2 : 6.2; ev.rad = tree ? 0.17 : 0.1;
      const g = new THREE.Group();
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(ev.rad * 0.7, ev.rad, ev.len, 10, 1).translate(0, ev.len / 2, 0), tree ? mats.deadwood : mats.culm);
      trunk.castShadow = true; g.add(trunk);
      if (!tree) { for (let k = 0; k < 3; k++) { const lf = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.5), mats.leaf); lf.position.y = ev.len - 0.5 - k * 0.6; lf.rotation.y = k * 1.05; g.add(lf); } }
      else { for (const [y, a] of [[3.1, 0.9], [3.9, -0.8]]) { const br = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.08, 1.6, 6).translate(0, 0.8, 0), mats.deadwood); br.position.y = y; br.rotation.z = a; g.add(br); } }
      ev.mesh = g;
      // sinadigan bo'laklar
      ev.pieces = [0, 1, 2].map((k) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(ev.rad * 0.75, ev.rad * 0.85, ev.len / 3, 8), tree ? mats.deadwood : mats.culm); m.castShadow = true; m.visible = false; scene.add(m); return { m, k, vel: new THREE.Vector3(), w: new THREE.Vector3() }; });
    } else if (d.type === 'fish') {
      const g = new THREE.Group();
      const body = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10).scale(0.13, 0.12, 0.34), mats.koi); g.add(body);
      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.22, 4).rotateX(-Math.PI / 2).translate(0, 0, -0.42).scale(0.35, 1, 1), mats.koi); g.add(tail);
      for (const sx of [-1, 1]) { const fin = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.16, 3).rotateZ(sx * 1.3), mats.koi); fin.position.set(sx * 0.12, -0.03, 0.05); g.add(fin); }
      g.traverse((o) => { o.castShadow = true; }); g.scale.setScalar(1.25);
      ev.mesh = g;
    }
    ev.mesh.visible = false; scene.add(ev.mesh);
    E.list.push(ev);
  }
  // ko'prik taxtalari (qulash uchun)
  {
    const n = 90, im = new THREE.InstancedMesh(new THREE.BoxGeometry(0.82, 0.055, 0.44), mats.slats, n);
    im.castShadow = true; im.frustumCulled = false; im.count = n;
    const data = []; for (let k = 0; k < n; k++) { data.push({ on: false, p: new THREE.Vector3(), v: new THREE.Vector3(), q: new THREE.Quaternion(), w: new THREE.Vector3(), t: 0 }); _m.makeScale(0, 0, 0); im.setMatrixAt(k, _m); }
    scene.add(im); E.planks = { im, data, k: 0 };
  }
  return E;
}

export function resetEvents(E) {
  for (const ev of E.list) {
    ev.state = 'idle'; ev.t = 0; ev.hit = false; ev.near = false; ev.focused = false; ev.mesh.visible = false;
    if (ev.pieces) ev.pieces.forEach((p) => (p.m.visible = false));
  }
  Object.assign(E.col, { on: false, done: false, front: -1, fell: false, lastP: 0 });
  E.ctx.bridgeU.value = -1;
  E.planks.data.forEach((d, k) => { d.on = false; _m.makeScale(0, 0, 0); E.planks.im.setMatrixAt(k, _m); }); E.planks.im.instanceMatrix.needsUpdate = true;
}

function hw(T, s) { return TR.dMax(T, s) + 0.36; }
function trackPt(T, s, u, h, out) { TR.frameAt(T, s, FR); const sf = TR.surface(T, s, Math.max(-1.5, Math.min(1.5, u))); return out.copy(FR.p).addScaledVector(FR.b, u).addScaledVector(FR.u, sf.h + h); }

export function updateEvents(E, dt, st, running) {
  const { T, R } = E.ctx;
  for (const ev of E.list) {
    if (ev.state === 'idle') {
      if (!running || st.air || st.s > ev.s - 1.5 || st.s < ev.s - 60) continue;
      const v = Math.max(0.5, st.v), eta = (ev.s - st.s) / v;
      if (eta > ev.L + 0.45) continue;
      ev.fast = st.v >= ev.vFast;
      const off = ev.fast ? 1.3 / Math.max(st.v, 1) + ev.tw + 0.03 : -0.02;
      ev.delay = Math.max(0, eta + off - ev.L); ev.state = 'wait'; ev.t = 0; ev.dCar = st.d;
      if (ev.type === 'rock') E.ctx.snd.burst('rumble');
      continue;
    }
    if (ev.state === 'wait') { { const v = Math.max(0.5, st.v), fast = st.v >= ev.vFast, off = fast ? 1.3 / Math.max(st.v, 1) + ev.tw + 0.03 : -0.02; ev.delay = Math.min(ev.delay, Math.max(0, (ev.s - st.s) / v + off - ev.L)); ev.dCar = st.d; } ev.delay -= dt; if (ev.delay <= 0) { ev.state = 'run'; ev.t = 0; ev.mesh.visible = true; ev.minGap = 1e9; if (ev.type === 'fish') { trackPt(T, ev.s, ev.dCar - ev.side * 3.2, 0, _v); _v.y = Math.max((ev.lake ? TR.LAKE_Y : TR.WATER_Y) + 0.05, _v.y - 2.6); E.ctx.burstAt(3, 22, _v, true); E.ctx.snd.burst('splash'); } } continue; }
    if (ev.state !== 'run' && ev.state !== 'after') continue;
    // vaqtni moslash: tez yursangiz to'siq orqangizdan o'tadi, sekinlasangiz aynan sizga to'g'ri keladi
    let rate = 1;
    const Leff = ev.type === 'rock' ? ev.L + (st.d - ev.dCar) * ev.side / 7.2 : ev.type === 'fish' ? ev.L + 0.9 * ev.side * (st.d - ev.dCar) / 6.4 : ev.L;
    if (ev.state === 'run' && ev.t < Leff - 0.04 && st.s < ev.s) {
      const v = Math.max(0.5, st.v), fast = st.v >= ev.vFast, off = fast ? 1.3 / Math.max(st.v, 1) + ev.tw + 0.03 : -0.02;
      const want = (ev.s - st.s) / v + off; rate = Math.max(0.15, Math.min(4, (Leff - ev.t) / Math.max(0.05, want)));
    }
    if (ev.state === 'run' && !ev.focused && st.v >= ev.vFast && st.s > ev.s - 30 && Leff - ev.t < 0.32 && Leff - ev.t > 0) { ev.focused = true; E.ctx.focus(1.0); }
    ev.t += dt * rate;
    const t = ev.t, L = ev.L, H = hw(T, ev.s);
    let hitNow = false, crossing = false;
    if (ev.type === 'rock') {
      const vu = 7.2, u = ev.dCar + ev.side * vu * (t - L);
      const out = Math.abs(u) - H, toward = (u - ev.dCar) * ev.side < 0;
      let h = ev.r;
      if (out > 0 && toward) h += out * 0.55 + Math.abs(Math.sin(t * 8)) * 0.3;
      if (out > 0 && !toward) h -= out * out * 1.2;
      trackPt(T, ev.s, u, h, ev.mesh.position);
      ev.mesh.rotation.x += 0; ev.roll = (ev.roll || 0) + vu * dt / ev.r * ev.side;
      TR.frameAt(T, ev.s, FR); _q.setFromAxisAngle(FR.t, -ev.roll); ev.mesh.quaternion.copy(_q);
      if (R() < 0.35 && out > -0.2 && toward) E.ctx.burstAt(2, 2, ev.mesh.position);
      crossing = Math.abs(u - st.d) < 0.6;
      hitNow = !st.air && Math.abs(st.s - ev.s) < 0.69 + ev.r * 0.8 && Math.abs(u - st.d) < 0.29 + ev.r * 0.85 && h < 0.9;
      if (hitNow) E.ctx.obstacleHit('Tosh urildi!', 3, ev.side * 3, ev.side, 0.28);
      if (t > L + 1.6) { ev.mesh.visible = false; ev.state = 'done'; }
    } else if (ev.type === 'bamboo' || ev.type === 'tree') {
      const up = ev.side * (H + 0.7); // ildiz trassa chetida
      if (ev.state === 'run') {
        const th = Math.min(Math.PI / 2, (Math.PI / 2) * (t / L) ** 2);
        trackPt(T, ev.s, up, -0.05, ev.mesh.position);
        TR.frameAt(T, ev.s, FR);
        _v.copy(FR.u).multiplyScalar(Math.cos(th)).addScaledVector(FR.b, -ev.side * Math.sin(th)).normalize(); // yon tomonga yiqiladi
        ev.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), _v);
        const dist = Math.abs(st.d - up), reach = ev.len * Math.sin(th) >= dist, hgt = dist * Math.cos(th);
        crossing = th > 1.2;
        hitNow = !st.air && reach && hgt < 0.42 + ev.rad && Math.abs(st.s - ev.s) < 0.69 + ev.rad + 0.1;
        if (hitNow) E.ctx.obstacleHit(ev.type === 'tree' ? 'Daraxt urildi!' : 'Bambuk urildi!', 2.5, -ev.side * 1.5, -ev.side, 0.24);
        if (th >= Math.PI / 2 - 1e-3) { // yerga tegib sinadi
          ev.state = 'after'; ev.t2 = 0; ev.mesh.visible = false;
          E.ctx.snd.burst('crack'); E.ctx.shakeNear(ev.s, 0.35);
          ev.pieces.forEach((p, k) => {
            const u = up - ev.side * ev.len * (k + 0.5) / 3;
            trackPt(T, ev.s, u, ev.rad, p.m.position);
            p.m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), FR.b);
            p.vel.copy(FR.b).multiplyScalar(-ev.side * (1.5 + k * 1.6 + R())).addScaledVector(FR.u, 2.2 + R() * 1.8).addScaledVector(FR.t, (R() - 0.5) * 1.5);
            p.w.set((R() - 0.5) * 8, (R() - 0.5) * 4, (R() - 0.5) * 8); p.m.visible = true;
            E.ctx.burstAt(2, 6, p.m.position);
          });
        }
      } else {
        ev.t2 += dt;
        ev.pieces.forEach((p) => { p.vel.y -= 9.8 * dt; p.m.position.addScaledVector(p.vel, dt); _e.set(p.w.x * dt, p.w.y * dt, p.w.z * dt); _q.setFromEuler(_e); p.m.quaternion.premultiply(_q); });
        if (ev.t2 > 1.8) { ev.pieces.forEach((p) => (p.m.visible = false)); ev.state = 'done'; }
      }
    } else if (ev.type === 'fish') {
      const D = 0.9, f = Math.min(1, t / D), u = ev.dCar - ev.side * 3.2 + ev.side * 6.4 * f;
      TR.frameAt(T, ev.s, FR);
      const deckY = FR.p.y, wl = ev.lake ? TR.LAKE_Y : TR.WATER_Y, y0 = Math.max(wl - 0.1, deckY - 2.6);
      const apex = deckY + (ev.lake ? 0.45 : 0.32); // ko'prik ustidan past o'tadi
      const yLin = y0, yA = apex - y0;
      const y = yLin + yA * 4 * f * (1 - f);
      ev.mesh.position.copy(FR.p).addScaledVector(FR.b, u); ev.mesh.position.y = y;
      const vy = yA * 4 * (1 - 2 * f) / D, vh = 6.4 / D;
      _v.copy(FR.b).multiplyScalar(ev.side * vh); _v.y = vy; _v.normalize();
      ev.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), _v);
      ev.mesh.rotateZ(Math.sin(t * 25) * 0.25);
      const hf = y - deckY;
      crossing = Math.abs(u - st.d) < 0.6;
      hitNow = !st.air && Math.abs(st.s - ev.s) < 0.69 + 0.3 && Math.abs(u - st.d) < 0.29 + 0.22 && hf < 0.55 && hf > -0.12;
      if (hitNow) E.ctx.obstacleHit('Baliq urildi!', Math.max(4, st.v * 0.7), ev.side * 1.2, ev.side, 0.1, true);
      if (f >= 1) { ev.mesh.visible = false; ev.state = 'done'; E.ctx.burstAt(3, 22, ev.mesh.position, true); E.ctx.snd.burst('splash'); }
    }
    if (hitNow) ev.hit = true;
    if (crossing && !ev.hit) { const gap = st.s - ev.s; if (gap > -0.3) ev.minGap = Math.min(ev.minGap, gap); }
    if (!ev.near && !ev.hit && ev.minGap < 3.4 && (ev.state === 'done' || ev.state === 'after' || ev.t > L + 0.35)) { ev.near = true; E.ctx.nearMiss(); }
  }
  updateCollapse(E, dt, st, running);
}

// ---- ko'prik orqangizdan quladi
function updateCollapse(E, dt, st, running) {
  const C = E.col, { T, R } = E.ctx, [B0, B1] = TR.BRIDGE;
  if (!C.on && !C.done && running && !st.air && st.s > B0 + 7 && st.s < B1 - 10) {
    C.on = true; C.front = Math.max(B0, st.s - 3.2); C.v = Math.max(8.5, st.v * 0.94); C.lastP = C.front; C.fell = false;
    E.ctx.showMsg('Ko\'prik qulayapti! To\'xtamang!', 1.4); E.ctx.snd.burst('rumble'); E.ctx.focus(1.3);
  }
  if (C.on) {
    C.front += C.v * dt; E.ctx.bridgeU.value = C.front;
    while (C.lastP < C.front && C.lastP < B1 + 1) {
      for (const d of [-0.85, 0, 0.85]) {
        const P = E.planks, pd = P.data[P.k]; P.k = (P.k + 1) % P.data.length;
        trackPt(T, C.lastP, d, 0.03, pd.p); TR.frameAt(T, C.lastP, FR);
        _m.makeBasis(FR.b, FR.u, FR.t); pd.q.setFromRotationMatrix(_m);
        pd.v.set((R() - 0.5) * 1.2, -0.5 - R() * 1.5, (R() - 0.5) * 1.2); pd.w.set((R() - 0.5) * 6, (R() - 0.5) * 2, (R() - 0.5) * 6); pd.on = true; pd.t = 0;
      }
      if (R() < 0.5) { trackPt(T, C.lastP, (R() - 0.5) * 2, 0, _v); E.ctx.burstAt(2, 3, _v); }
      C.lastP += 0.5;
    }
    if (!st.air && st.s >= B0 && st.s < B1 && st.s < C.front + 0.25) { C.fell = true; E.ctx.dropCar('Ko\'prik qulab tushdi! Tezroq yuring'); }
    if (C.front > B1 + 0.5) { C.on = false; C.done = true; if (!C.fell) E.ctx.nearMiss('Ko\'prikdan omon o\'tdingiz!'); }
  }
  // tushayotgan taxtalar
  const P = E.planks; let any = false;
  P.data.forEach((pd, k) => {
    if (!pd.on) return; any = true;
    pd.t += dt; pd.v.y -= 9.8 * dt; pd.p.addScaledVector(pd.v, dt);
    _e.set(pd.w.x * dt, pd.w.y * dt, pd.w.z * dt); _q.setFromEuler(_e); pd.q.multiply(_q);
    if (pd.t > 3) { pd.on = false; _m.makeScale(0, 0, 0); } else _m.compose(pd.p, pd.q, _s);
    P.im.setMatrixAt(k, _m);
  });
  if (any || P.was) P.im.instanceMatrix.needsUpdate = true; P.was = any;
}

export function collapseCheckpoint(E, s) {
  const [B0, B1] = TR.BRIDGE;
  if ((E.col.on || E.col.done) && s > B0 - 8 && s < B1 + 2) return B1 + 3;
  return s;
}
