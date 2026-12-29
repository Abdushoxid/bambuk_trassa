// Raqib mashinalar (AI), onlayn sheriklar, mashinalar to'qnashuvi, o'rinlar
import * as THREE from 'three';
import * as TR from './track.js';
import { cloneCar } from './car.js';

export const RIVAL_COLORS = [0xd9b014, 0xececec, 0x1f8a3a, 0xe2551a];
export const RIVAL_NAMES = ['Sariq mashina', 'Oq mashina', 'Yashil mashina', 'Olov mashina'];
export const SLOT_COLORS = [0x1546b8, 0xc2181f, 0x7b2fbf, 0x13a6b5];
const SKILL = [0.985, 0.955, 0.925, 0.895];
const GRID = [[8.5, -0.66], [8.5, 0.66], [5.6, -0.66], [5.6, 0.66]];

const FR = { p: new THREE.Vector3(), t: new THREE.Vector3(), b: new THREE.Vector3(), u: new THREE.Vector3(), m: 0 };
const _up = new THREE.Vector3(), _fw = new THREE.Vector3(), _lf = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _v = new THREE.Vector3();

function addShadow(c, src) { const b = src.shadow.clone(); c.root.add(b); c.shadow = b; }

export function buildRace(ctx) {
  const { scene, car } = ctx;
  const rivals = [];
  for (let k = 0; k < 4; k++) {
    const c = cloneCar(car, RIVAL_COLORS[k]);
    c.root.scale.setScalar(0.3); addShadow(c, car);
    c.root.visible = false; scene.add(c.root);
    rivals.push({ k, car: c, name: RIVAL_NAMES[k], skill: SKILL[k], s: 0, d: 0, v: 0, lane: 0, laneT: 0, air: false, finishT: null, boostT: 0, bcd: 0, hitT: 0, psi: 0, dPrev: 0, active: false, pos: new THREE.Vector3(), tgt: null, wheelRot: 0 });
  }
  const ghosts = new Map();
  const RC = { rivals, ghosts, ctx, collCd: 0, scrapeCd: 0, me: null };
  RC.others = (excl) => { const out = []; for (const r of rivals) if (r.active && r !== excl) out.push(r); for (const g of ghosts.values()) if (g.seen) out.push(g); if (excl && RC.me) out.push(RC.me); return out; };
  return RC;
}

export function resetRivals(RC, n) {
  RC.rivals.forEach((r, k) => {
    r.active = k < n; r.car.root.visible = r.active;
    const g = GRID[k] || [3, 0];
    Object.assign(r, { s: g[0], d: g[1], lane: g[1], v: 0, air: false, finishT: null, boostT: 0, bcd: 0, hitT: 0, psi: 0, dPrev: g[1], laneT: 1 + k * 0.7, tgt: null });
    if (r.active) placeRival(RC, r, 1, 0.016);
  });
}

// trassa bo'ylab joylashuv
function placeRival(RC, r, snap, dt) {
  const { T } = RC.ctx;
  if (!r.air) {
    const sf = TR.surface(T, r.s, r.d); TR.frameAt(T, r.s, FR);
    r.pos.copy(FR.p).addScaledVector(FR.b, r.d).addScaledVector(FR.u, sf.h);
    const n2 = 1 / Math.sqrt(1 + sf.slope * sf.slope);
    _up.copy(FR.u).multiplyScalar(n2).addScaledVector(FR.b, -sf.slope * n2).normalize();
    _fw.copy(FR.t).multiplyScalar(Math.cos(r.psi)).addScaledVector(FR.b, Math.sin(r.psi));
    _fw.addScaledVector(_up, -_fw.dot(_up)).normalize();
  } else {
    TR.frameAt(T, r.s, FR);
    r.pos.copy(FR.p).addScaledVector(FR.b, r.d); r.pos.y = r.arcY;
    _fw.copy(FR.t); _fw.y = r.arcVy / Math.max(4, r.v); _fw.normalize();
    _up.set(0, 1, 0).addScaledVector(_fw, -_fw.y).normalize();
  }
  _lf.crossVectors(_up, _fw).normalize();
  _m.makeBasis(_lf, _up, _fw); _q.setFromRotationMatrix(_m);
  r.car.root.position.copy(r.pos);
  if (snap) r.car.root.quaternion.copy(_q); else r.car.root.quaternion.slerp(_q, 1 - Math.exp(-(r.air ? 4 : 16) * dt));
  r.car.shadow.visible = !r.air;
  if (RC.me) r.car.root.visible = r.active && Math.abs(r.s - RC.me.s) < 80;
}

function arcAt(RC, r) {
  const { T, surfacePoint } = RC.ctx;
  const a0 = r.a0 ?? TR.GAP[0] - 0.5, a1 = r.a1 ?? TR.GAP[1] + 1.5;
  const f = Math.min(1, Math.max(0, (r.s - a0) / (a1 - a0)));
  if (r.y0 == null) { surfacePoint(a0, r.d, _v); r.y0 = _v.y; surfacePoint(a1, r.d, _v); r.y1 = _v.y; }
  const H = r.aH ?? 1.25, L = a1 - a0;
  r.arcY = r.y0 + (r.y1 - r.y0) * f + H * 4 * f * (1 - f) + 0.02;
  r.arcVy = ((r.y1 - r.y0) / L + H * 4 * (1 - 2 * f) / L) * r.v;
  return f;
}

// AI fizikasi (sodda, ammo o'yinchinikiga o'xshash)
export function stepRivals(RC, dt, leaderS, raceT, running, isHost) {
  const { T, VMAX, ACC, G, X } = RC.ctx;
  const all = RC.rivals.filter((r) => r.active);
  for (const r of all) {
    if (!running) { placeRival(RC, r, 0, dt); continue; }
    if (!isHost && r.tgt) { // onlayn: xost yuborgan holatga yaqinlashish
      const tg = r.tgt, age = Math.min(0.5, (performance.now() - tg.at) / 1000);
      const ts = tg.s + tg.v * age;
      r.v += (tg.v - r.v) * Math.min(1, dt * 4); r.s += r.v * dt; r.s += (ts - r.s) * Math.min(1, dt * 3);
      r.d += (tg.d - r.d) * Math.min(1, dt * 5);
      r.air = TR.idx(T, r.s) >= TR.idx(T, TR.GAP[0] - 0.5) && r.s < TR.GAP[1] + 1.5; if (r.air) arcAt(RC, r); else r.y0 = null;
      r.psi = Math.max(-0.35, Math.min(0.35, (r.d - r.dPrev) / Math.max(1, r.v * dt) * 0.8)); r.dPrev = r.d;
      if (r.finishT == null && tg.f != null) r.finishT = tg.f;
      placeRival(RC, r, 0, dt); spinWheels(r, dt);
      continue;
    }
    r.bcd = Math.max(0, r.bcd - dt); r.boostT = Math.max(0, r.boostT - dt); r.hitT = Math.max(0, r.hitT - dt);
    const i = TR.idx(T, r.s), ty = T.type[i];
    if (r.air) {
      r.s += r.v * dt; const f = arcAt(RC, r);
      if (f >= 1) { r.air = false; r.y0 = null; r.a0 = r.a1 = r.aH = undefined; RC.ctx.onRivalLand?.(r); }
    } else {
      const slope = T.t[i * 3 + 1], mud = ty === 'mud';
      const band = Math.max(-0.2, Math.min(0.24, (leaderS - r.s) / 45));
      const fin = r.finishT != null;
      const vm = VMAX * (r.skill + band) + (r.boostT > 0 ? 9 : 0);
      let a = ACC * Math.min(1.08, r.skill + band * 0.5) * (r.boostT > 0 ? 1.5 : 1) * (1 - Math.max(0, r.v) / vm) - G * slope * 0.9 - 0.02 * r.v - 0.0012 * r.v * Math.abs(r.v);
      if (mud) a -= 0.3 * r.v;
      if (r.hitT > 0) a = Math.min(a, 0);
      if (fin) a = r.v > 0 ? -9 : 0;
      r.v = Math.max(0, r.v + a * dt);
      if (!fin && r.s > TR.RAMP[0] - 22 && r.s < TR.GAP[0]) r.v = Math.max(r.v, 15.5);
      // yo'lak tanlash: oldindagi mashinadan aylanib o'tish
      r.laneT -= dt;
      let block = null;
      for (const o of RC.others(r)) { const ds = o.s - r.s; if (ds > 0 && ds < 4.5 && Math.abs(o.d - r.d) < 0.7 && o.v < r.v + 1) { block = o; break; } }
      if (block) { r.lane = block.d > 0 ? -0.55 : 0.55; r.laneT = 1.2; }
      else if (r.laneT <= 0) { r.lane = [-0.5, -0.2, 0, 0.25, 0.5][Math.floor(Math.random() * 5)]; r.laneT = 1.5 + Math.random() * 2; }
      const m = TR.mAt(T, r.s);
      let dT = r.lane;
      if (m > 0.2) { const c = -r.v * r.v * T.kap[i] * 0.85 / (G * m); const bank = c * TR.PIPE_R / Math.sqrt(1 + c * c); dT = r.lane * (1 - 0.6 * m) + bank * m; }
      const dm = TR.dMax(T, r.s) - 0.22; dT = Math.max(-dm, Math.min(dm, dT));
      r.d += (dT - r.d) * Math.min(1, dt * 1.6);
      r.psi = Math.max(-0.35, Math.min(0.35, (r.d - r.dPrev) / Math.max(1, r.v * dt) * 0.8)); r.dPrev = r.d;
      const sPrev = r.s; r.s += r.v * dt;
      if (X && X.kickers) for (const kc of X.kickers) if (sPrev < kc.s - 0.3 && r.s >= kc.s - 0.3 && Math.abs(r.d - kc.d) < 0.78 && r.v > 4) {
        const vy = Math.min(6.5, 1.8 + r.v * 0.24), Tf = 2 * vy / G; r.air = true; r.y0 = null; r.a0 = r.s; r.a1 = r.s + r.v * Tf; r.aH = vy * vy / (2 * G); arcAt(RC, r);
      }
      if (r.s > TR.END - 2) { r.s = TR.END - 2; r.v = 0; }
      if (!r.air && T.type[TR.idx(T, r.s)] === 'gap') { r.air = true; r.y0 = null; r.a0 = r.a1 = r.aH = undefined; arcAt(RC, r); }
      // tezlatgich
      if (X) for (const b of X.boosts) if (r.bcd === 0 && Math.abs(r.s - b.s) < 0.9 && Math.abs(r.d - b.d) < 0.6) { r.bcd = 2; r.boostT = 1.3; r.v += 5; }
      // aylanuvchi to'siqlar raqibni ham sekinlatadi
      if (X && r.hitT === 0) for (const sp of X.spinners) {
        if (Math.abs(r.s - sp.s) > 3) continue;
        const th = sp.rot.rotation.y, cx = Math.cos(th), cz = -Math.sin(th), pd = r.d - sp.dp, ps = r.s - sp.s;
        const t = Math.max(-2.6, Math.min(2.6, pd * cx + ps * cz));
        if (Math.hypot(pd - t * cx, ps - t * cz) < 0.34) { r.hitT = 0.8; r.v = Math.min(r.v, 5); RC.ctx.onRivalHit?.(r); }
      }
    }
    if (r.finishT == null && r.s >= TR.FINISH) r.finishT = raceT;
    placeRival(RC, r, 0, dt); spinWheels(r, dt);
  }
}
function spinWheels(o, dt) { o.car.wheels.forEach((w) => { w.spin.rotation.x += o.v * dt / 0.105; if (w.front) w.pivot.rotation.y = -o.psi * 0.9; }); }

// ---- onlayn sheriklar (arvoh mashinalar)
export function ghostFor(RC, id, slot) {
  let g = RC.ghosts.get(id);
  if (!g) {
    const c = cloneCar(RC.ctx.car, SLOT_COLORS[slot % 4]);
    c.root.scale.setScalar(0.3); addShadow(c, RC.ctx.car); RC.ctx.scene.add(c.root);
    const hs = RC.ctx.hiShadow ? RC.ctx.hiShadow() : true; c.root.traverse((o) => { if (o.isMesh && o !== c.shadow && !o.userData.noCast) o.castShadow = hs; });
    g = { id, slot, car: c, name: `${slot + 1}-o'yinchi`, s: 0, d: 0, v: 0, air: false, finishT: null, pos: new THREE.Vector3(), q: new THREE.Quaternion(), tp: new THREE.Vector3(), tq: new THREE.Quaternion(), at: 0, seen: false };
    RC.ghosts.set(id, g);
  }
  return g;
}
export function removeGhost(RC, id) { const g = RC.ghosts.get(id); if (g) { RC.ctx.scene.remove(g.car.root); RC.ghosts.delete(id); } }
export function ghostState(g, m) {
  g.s = m.s; g.d = m.d; g.v = m.v; g.air = !!m.a; g.tp.set(m.x, m.y, m.z); g.tq.set(m.qx, m.qy, m.qz, m.qw); g.at = performance.now();
  if (m.f != null) g.finishT = m.f;
  if (!g.seen) { g.seen = true; g.pos.copy(g.tp); g.q.copy(g.tq); }
  if (m.dm != null && g.car.mats.paint.userData.uScratch) g.car.mats.paint.userData.uScratch.value = m.dm;
}
export function updateGhosts(RC, dt) {
  for (const g of RC.ghosts.values()) {
    if (!g.seen) { g.car.root.visible = false; continue; }
    const age = Math.min(0.25, (performance.now() - g.at) / 1000);
    _v.copy(g.tp); // tezlik bo'yicha oldinga taxmin
    const k = 1 - Math.exp(-dt * 12);
    g.pos.lerp(_v, k); g.q.slerp(g.tq, k);
    g.car.root.visible = true; g.car.root.position.copy(g.pos); g.car.root.quaternion.copy(g.q);
    g.car.shadow.visible = !g.air; spinWheels({ car: g.car, v: g.v, psi: 0 }, dt);
    void age;
  }
}

// ---- mashinalar to'qnashuvi (o'yinchi bilan)
export function collide(RC, st, dt) {
  RC.collCd = Math.max(0, RC.collCd - dt);
  if (st.air) return;
  const L = 1.32, W = 0.6;
  for (const o of RC.others(null)) {
    if (o.air) continue;
    const ds = o.s - st.s, dd = o.d - st.d;
    if (Math.abs(ds) > L || Math.abs(dd) > W) continue;
    const isRival = o.skill != null;
    const ox = L - Math.abs(ds), oy = W - Math.abs(dd);
    const rel = Math.abs(st.v - o.v);
    if (ox < oy * 1.6) { // orqadan/oldindan urilish
      if (ds > 0) { // o'yinchi orqada
        st.s = o.s - L; if (st.v > o.v) { const vp = st.v; st.v = o.v * 0.97; if (isRival) o.v = vp * 0.55 + o.v * 0.45; RC.ctx.bump('front', rel, o); }
      } else {
        if (isRival) { o.s = st.s - L; if (o.v > st.v) { const vo = o.v; o.v = st.v * 0.95; st.v = vo * 0.5 + st.v * 0.5; RC.ctx.bump('rear', rel, o); } }
        else st.s = Math.max(st.s, o.s + L);
      }
    } else { // yonma-yon ishqalanish
      const sg = Math.sign(dd) || 1;
      st.d -= sg * oy * (isRival ? 0.55 : 1); st.vlat = -sg * Math.max(1.2, Math.abs(st.vlat));
      if (isRival) { o.d += sg * oy * 0.45; o.lane = o.d; }
      RC.ctx.bump(sg > 0 ? 'sideP' : 'sideN', Math.max(rel, 2), o);
    }
  }
}

// ---- o'rinlar
export function standings(RC, me) {
  const list = [me];
  for (const r of RC.rivals) if (r.active) list.push(r);
  for (const g of RC.ghosts.values()) list.push(g);
  list.sort((a, b) => {
    const fa = a.finishT != null, fb = b.finishT != null;
    if (fa && fb) return a.finishT - b.finishT; if (fa) return -1; if (fb) return 1; return b.s - a.s;
  });
  return list;
}
