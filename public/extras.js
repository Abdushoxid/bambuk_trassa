// Qo'shimcha qismlar: ko'l va shisha tunnel, loy, tezlatgich, trampolin, aylanuvchi to'siqlar, g'o'lalar, suv g'ildiragi, ovoz
import * as THREE from 'three';
import * as TX from './tex.js';
import * as TR from './track.js';

const v3 = (T, i, k) => new THREE.Vector3(T[k][i * 3], T[k][i * 3 + 1], T[k][i * 3 + 2]);
function frameQ(T, i) {
  const m = new THREE.Matrix4().makeBasis(v3(T, i, 'b'), v3(T, i, 'u'), v3(T, i, 't'));
  return new THREE.Quaternion().setFromRotationMatrix(m);
}
function surfPt(T, s, d, lift = 0) {
  const i = TR.idx(T, s), sf = TR.surface(T, s, d);
  return v3(T, i, 'p').addScaledVector(v3(T, i, 'b'), d).addScaledVector(v3(T, i, 'u'), sf.h + lift);
}
function stripeTex(a, b, n = 8) {
  const c = document.createElement('canvas'); c.width = 16; c.height = 256; const x = c.getContext('2d');
  for (let k = 0; k < n; k++) { x.fillStyle = k & 1 ? b : a; x.fillRect(0, (k * 256) / n, 16, 256 / n); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function buildExtras(ctx) {
  const { scene, T, groundAt, R, waterMat, culmT, barkT } = ctx;
  const X = { boosts: [], spinners: [], logs: [], fish: null, bubbles: null, wheel: null, tramp: null, tracks: null };

  // ---------- ko'l ----------
  {
    const li = TR.idx(T, TR.LAKE_S), C = v3(T, li, 'p'); C.y = TR.LAKE_Y;
    const tt = v3(T, li, 't'); tt.y = 0; tt.normalize(); const bb = v3(T, li, 'b');
    const g = new THREE.CircleGeometry(1, 120); g.rotateX(-Math.PI / 2);
    const p = g.attributes.position;
    for (let k = 0; k < p.count; k++) { const x = p.getX(k), z = p.getZ(k); const w = C.clone().addScaledVector(bb, x * TR.LAKE_B).addScaledVector(tt, -z * TR.LAKE_A); p.setXYZ(k, w.x, TR.LAKE_Y, w.z); }
    g.computeVertexNormals();
    const uv = g.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * 30, uv.getY(k) * 30);
    const m = waterMat.clone(); m.normalMap = waterMat.normalMap; m.side = THREE.DoubleSide; m.color = new THREE.Color(0x3c7f86); m.opacity = 0.72;
    m.roughness = 0.06; m.envMapIntensity = 0.9; m.opacity = 0.62; m.color = new THREE.Color(0x1c4a52); m.normalScale = new THREE.Vector2(0.9, 0.9); m.depthWrite = false;
    const lake = new THREE.Mesh(g, m); lake.receiveShadow = true; scene.add(lake); X.lake = lake;
  }
  // ---------- ko'l ustidagi suv ostida qolgan yo'l: suzgichlar, bambuk to'siqlar, buylar ----------
  {
    const W0 = TR.GLASS[0] + 8, W1 = TR.GLASS[1] - 6;
    const pole = new THREE.MeshStandardMaterial({ map: culmT.map, normalMap: culmT.normalMap, roughness: 0.55, color: 0xd9d09a });
    const floatM = new THREE.MeshStandardMaterial({ color: 0x6b4a2c, roughness: 0.8, map: barkT.map });
    const buoyM = new THREE.MeshPhysicalMaterial({ color: 0xe8451e, roughness: 0.35, clearcoat: 0.6 });
    const buoyW = new THREE.MeshPhysicalMaterial({ color: 0xf2efe6, roughness: 0.35, clearcoat: 0.6 });
    // yon bambuk to'siqlar (suv ustida suzib turadi)
    for (const side of [-1, 1]) {
      const pts = []; for (let s = W0; s <= W1; s += 2) { const i = TR.idx(T, s); pts.push(v3(T, i, 'p').addScaledVector(v3(T, i, 'b'), side * 1.62).setY(TR.LAKE_Y + 0.07)); }
      const c = new THREE.CatmullRomCurve3(pts); const tg = new THREE.TubeGeometry(c, pts.length * 3, 0.07, 8);
      const mesh = new THREE.Mesh(tg, pole); mesh.castShadow = true; mesh.receiveShadow = true; scene.add(mesh);
    }
    // suzgich bochkalar va buylar
    const fg = new THREE.CylinderGeometry(0.16, 0.16, 0.5, 12); fg.rotateZ(Math.PI / 2);
    const n = Math.floor((W1 - W0) / 3) * 2;
    const fl = new THREE.InstancedMesh(fg, floatM, n); let k = 0;
    const bg = new THREE.SphereGeometry(0.15, 14, 10), bm = new THREE.InstancedMesh(bg, buoyM, n / 2), bw = new THREE.InstancedMesh(bg, buoyW, n / 2); let kb = 0, kw = 0;
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(1, 1, 1);
    for (let s = W0; s <= W1 - 1; s += 3) {
      const i = TR.idx(T, s); q.copy(frameQ(T, i));
      for (const side of [-1, 1]) {
        if (k < n) { m4.compose(v3(T, i, 'p').addScaledVector(v3(T, i, 'b'), side * 1.62).setY(TR.LAKE_Y - 0.06), q, sc); fl.setMatrixAt(k++, m4); }
        const alt = (Math.round(s / 3) + (side > 0 ? 1 : 0)) % 2;
        const bp = v3(T, i, 'p').addScaledVector(v3(T, i, 'b'), side * 1.95).setY(TR.LAKE_Y + 0.05);
        m4.compose(bp, q, sc);
        if (alt && kb < n / 2) bm.setMatrixAt(kb++, m4); else if (!alt && kw < n / 2) bw.setMatrixAt(kw++, m4);
      }
    }
    fl.count = k; bm.count = kb; bw.count = kw;
    for (const o of [fl, bm, bw]) { o.castShadow = true; o.receiveShadow = true; scene.add(o); }
    X.buoys = [bm, bw];
  }
  {
    // baliqlar
    const body = new THREE.SphereGeometry(1, 12, 8); body.scale(0.12, 0.09, 0.3);
    const tail = new THREE.ConeGeometry(0.1, 0.18, 4); tail.rotateX(Math.PI / 2); tail.translate(0, 0, -0.36); tail.scale(0.4, 1, 1);
    const fg = mergeG([body, tail]);
    const fm = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35, metalness: 0.3 });
    const NF = 46, fish = new THREE.InstancedMesh(fg, fm, NF), data = [];
    const li = TR.idx(T, TR.LAKE_S); const C = v3(T, li, 'p');
    const col = new THREE.Color();
    for (let k = 0; k < NF; k++) {
      const s = TR.GLASS[0] + 10 + R() * 44, i = TR.idx(T, s);
      data.push({ c: v3(T, i, 'p'), r: 3.6 + R() * 7, h: TR.LAKE_Y - 0.8 - R() * 3.2, w: (0.25 + R() * 0.4) * (R() < 0.5 ? -1 : 1), a: R() * 6.28, sc: 0.7 + R() * 1.4 });
      col.setHSL(R() < 0.6 ? 0.07 + R() * 0.05 : 0.55 + R() * 0.1, 0.7, 0.5 + R() * 0.15); fish.setColorAt(k, col);
    }
    fish.frustumCulled = false; scene.add(fish); X.fish = { mesh: fish, data };
    void C;
  }
  // ---------- tezlatgichlar ----------
  {
    const at = TX.arrows();
    for (const [s, d] of TR.BOOSTS) {
      const i = TR.idx(T, s), t = at.clone(); t.needsUpdate = true; t.wrapT = THREE.RepeatWrapping;
      const m = new THREE.MeshBasicMaterial({ map: t, color: 0xffffff, transparent: true, opacity: 0.95, toneMapped: false });
      const pl = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 1.6), m);
      pl.position.copy(surfPt(T, s, d, 0.02)); pl.quaternion.copy(frameQ(T, i)); pl.rotateX(-Math.PI / 2);
      scene.add(pl); X.boosts.push({ s, d, tex: t, cd: 0 });
    }
  }
  // ---------- yog'och sakratgichlar ----------
  {
    X.kickers = [];
    const wood = new THREE.MeshStandardMaterial({ map: barkT.map, color: 0xc8a070, roughness: 0.8 });
    const stripeC = document.createElement('canvas'); stripeC.width = 128; stripeC.height = 16; const sx = stripeC.getContext('2d');
    for (let k = 0; k < 8; k++) { sx.fillStyle = k % 2 ? '#111' : '#f5c21a'; sx.beginPath(); sx.moveTo(k * 16, 16); sx.lineTo(k * 16 + 8, 0); sx.lineTo(k * 16 + 24, 0); sx.lineTo(k * 16 + 16, 16); sx.fill(); }
    const stripeT = new THREE.CanvasTexture(stripeC); stripeT.colorSpace = THREE.SRGBColorSpace;
    const stripe = new THREE.MeshStandardMaterial({ map: stripeT, roughness: 0.5 });
    for (const [s, d] of TR.KICKERS) {
      const i = TR.idx(T, s), g = new THREE.Group(), L = 2.2, Wd = 1.5, Hh = 0.42;
      const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.quadraticCurveTo(L * 0.6, Hh * 0.15, L, Hh); sh.lineTo(L, 0); sh.closePath();
      const geo = new THREE.ExtrudeGeometry(sh, { depth: Wd, bevelEnabled: false, curveSegments: 10 }); geo.translate(0, 0, -Wd / 2); geo.rotateY(-Math.PI / 2);
      const w = new THREE.Mesh(geo, wood); w.position.z = -L; g.add(w);
      const lip = new THREE.Mesh(new THREE.BoxGeometry(Wd, 0.06, 0.08), stripe); lip.position.set(0, Hh - 0.02, 0); g.add(lip);
      for (const sd of [-1, 1]) { const st = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, L), stripe); st.position.set(sd * Wd / 2, 0.08, -L / 2); g.add(st); }
      g.position.copy(surfPt(T, s, d, 0)); g.quaternion.copy(frameQ(T, i));
      g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); scene.add(g);
      X.kickers.push({ s, d, cd: 0 });
    }
  }
  // ---------- trampolin ----------
  {
    const [s, d] = TR.TRAMP, i = TR.idx(T, s), g = new THREE.Group();
    g.position.copy(surfPt(T, s, d, 0)); g.quaternion.copy(frameQ(T, i));
    const frame = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.06, 10, 40), new THREE.MeshStandardMaterial({ color: 0x1f5fd6, metalness: 0.4, roughness: 0.4 })); frame.rotation.x = Math.PI / 2; frame.position.y = 0.2; g.add(frame);
    const mat = new THREE.Mesh(new THREE.CircleGeometry(0.58, 40), new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.6 })); mat.rotation.x = -Math.PI / 2; mat.position.y = 0.19; g.add(mat);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.2, 0.3, 32), new THREE.MeshBasicMaterial({ color: 0xff3b2f })); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.195; g.add(ring);
    const legM = new THREE.MeshStandardMaterial({ color: 0xbfc4c9, metalness: 1, roughness: 0.3 });
    for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2, l = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.2, 8), legM); l.position.set(Math.cos(a) * 0.55, 0.1, Math.sin(a) * 0.55); g.add(l); }
    g.traverse((o) => { o.castShadow = true; }); scene.add(g); X.tramp = { s, d, mat, ring, g, used: 0, bounce: 0 };
  }
  // ---------- aylanuvchi bambuk to'siqlar ----------
  {
    const postM = new THREE.MeshStandardMaterial({ map: culmT.map, normalMap: culmT.normalMap, roughness: 0.5, color: 0xd8cf9a });
    const barM = new THREE.MeshStandardMaterial({ map: stripeTex('#d8241c', '#f2efe6', 14), roughness: 0.45 });
    TR.SPINNERS.forEach(([s, side], n) => {
      const i = TR.idx(T, s), dp = side * (TR.ROAD_HW + 0.45);
      const g = new THREE.Group(); g.position.copy(surfPt(T, s, 0, 0)).addScaledVector(v3(T, i, 'b'), dp); g.quaternion.copy(frameQ(T, i));
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 1.1, 12), postM); post.position.y = 0.3; post.castShadow = true; g.add(post);
      const rot = new THREE.Group(); rot.position.y = 0.4; g.add(rot);
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 5.2, 12), barM); bar.rotation.z = Math.PI / 2; bar.castShadow = true; rot.add(bar);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 8), barM); rot.add(cap);
      scene.add(g); X.spinners.push({ s, dp, rot, w: 1.7 + n * 0.25, ph: n * 1.3, cd: 0 });
    });
  }
  // ---------- dumalovchi g'o'lalar (ikkinchi tarnovda) ----------
  {
    const g = new THREE.CylinderGeometry(0.17, 0.17, 1.3, 16); g.rotateZ(Math.PI / 2);
    const m = new THREE.MeshStandardMaterial({ map: barkT.map, normalMap: barkT.normalMap, roughness: 0.9 });
    for (let k = 0; k < 4; k++) { const o = new THREE.Mesh(g, m); o.castShadow = true; o.visible = false; scene.add(o); X.logs.push({ mesh: o, s: 0, on: false, roll: 0 }); }
    X.logT = 0;
  }
  // ---------- suv g'ildiragi ----------
  {
    const sp = T.streamPts; let best = 0, bd = 1e9;
    for (let k = 0; k < sp.length; k++) { const q = Math.abs(sp[k].x - 44) + Math.abs(sp[k].z + 313) * 0.5; if (q < bd) { bd = q; best = k; } }
    const p = sp[best], q = sp[Math.min(sp.length - 1, best + 2)];
    const tx = q.x - p.x, tz = q.z - p.z, l = Math.hypot(tx, tz);
    const g = new THREE.Group(); g.position.set(p.x, TR.WATER_Y + 1.85, p.z); g.rotation.y = Math.atan2(tx / l, tz / l);
    const wood = new THREE.MeshStandardMaterial({ color: 0x7a5434, roughness: 0.85, map: barkT.map });
    const wheel = new THREE.Group(); g.add(wheel);
    for (const x of [-0.55, 0.55]) { const rim = new THREE.Mesh(new THREE.TorusGeometry(2.3, 0.07, 8, 48), wood); rim.rotation.y = Math.PI / 2; rim.position.x = x; wheel.add(rim); }
    for (let k = 0; k < 14; k++) {
      const a = (k / 14) * Math.PI * 2;
      const pad = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.05, 0.55), wood); pad.position.set(0, Math.cos(a) * 2.25, Math.sin(a) * 2.25); pad.rotation.x = -a; wheel.add(pad);
      if (k % 2 === 0) { const sp2 = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.06, 0.06), wood); sp2.position.set(0, Math.cos(a) * 1.1, Math.sin(a) * 1.1); sp2.rotation.x = -a; sp2.scale.set(1, 1, 1); const spk = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.2, 0.08), wood); spk.position.set(0, Math.cos(a) * 1.1, Math.sin(a) * 1.1); spk.rotation.x = -a; wheel.add(spk); }
    }
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 1.6, 12), wood); hub.rotation.z = Math.PI / 2; wheel.add(hub);
    wheel.traverse((o) => { o.castShadow = true; o.receiveShadow = true; });
    for (const x of [-1.0, 1.0]) {
      const wp = new THREE.Vector3(x, 0, 0).applyEuler(g.rotation).add(g.position);
      const gy = Math.min(groundAt(wp.x, wp.z), TR.WATER_Y - 0.6), len = g.position.y - gy + 0.3;
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, len, 0.18), wood); post.position.set(x, -len / 2 + 0.15, 0); post.castShadow = true; g.add(post);
    }
    scene.add(g); X.wheel = { wheel, pos: g.position.clone() };
  }
  // ---------- loydagi g'ildirak izlari ----------
  {
    const NTR = 360, g = new THREE.PlaneGeometry(0.06, 0.22); g.rotateX(-Math.PI / 2);
    const m = new THREE.MeshStandardMaterial({ color: 0x1e140c, roughness: 0.25, transparent: true, opacity: 0.75, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    const im = new THREE.InstancedMesh(g, m, NTR); im.count = 0; im.frustumCulled = false; scene.add(im);
    X.tracks = { im, n: NTR, k: 0, used: 0, last: -1 };
  }
  return X;
}

function mergeG(list) {
  const pos = [], nrm = [], ind = []; let off = 0;
  for (const g of list) {
    const p = g.attributes.position, n = g.attributes.normal;
    for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); nrm.push(n.getX(i), n.getY(i), n.getZ(i)); }
    const ix = g.index.array; for (let i = 0; i < ix.length; i++) ind.push(ix[i] + off); off += p.count;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3)); g.setIndex(ind); return g;
}

// Har kadrda yangilash (ko'rinish), to'qnashuvlar game.js da
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _e = new THREE.Euler();
export function updateExtras(X, T, dt, time, carS) {
  for (const b of X.boosts) b.tex.offset.y -= dt * 1.6;
  for (const sp of X.spinners) sp.rot.rotation.y = sp.ph + time * sp.w;
  if (X.wheel) X.wheel.wheel.rotation.x -= dt * 0.55;
  if (X.tramp) { X.tramp.bounce = Math.max(0, X.tramp.bounce - dt * 3); X.tramp.mat.position.y = 0.19 - Math.sin(X.tramp.bounce * Math.PI) * 0.08; }
  const near = carS > TR.GLASS[0] - 60 && carS < TR.GLASS[1] + 40;
  if (X.fish) {
    X.fish.mesh.visible = near;
    if (near) X.fish.data.forEach((f, k) => {
      f.a += f.w * dt;
      const x = f.c.x + Math.cos(f.a) * f.r, z = f.c.z + Math.sin(f.a) * f.r;
      const dir = Math.atan2(-Math.sin(f.a) * Math.sign(f.w), Math.cos(f.a) * Math.sign(f.w));
      _e.set(0, dir, Math.sin(time * 8 + k) * 0.15); _q.setFromEuler(_e);
      _m.compose(_v.set(x, f.h + Math.sin(time + k) * 0.2, z), _q, _s.set(f.sc, f.sc, f.sc)); X.fish.mesh.setMatrixAt(k, _m);
    });
    if (near) X.fish.mesh.instanceMatrix.needsUpdate = true;
  }
}

// ---------- ovoz (WebAudio, faqat bosilgandan keyin) ----------
export class Sound {
  constructor() { this.ctx = null; this.on = true; }
  init() {
    if (this.ctx) { this.ctx.resume?.(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    const c = this.ctx = new AC();
    this.master = c.createGain(); this.master.gain.value = this.on ? 0.8 : 0; this.master.connect(c.destination);
    // motor
    this.o1 = c.createOscillator(); this.o1.type = 'sawtooth'; this.o2 = c.createOscillator(); this.o2.type = 'square'; this.o2.detune.value = 8;
    this.lp = c.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = 600; this.lp.Q.value = 3;
    this.eg = c.createGain(); this.eg.gain.value = 0;
    this.o1.connect(this.lp); this.o2.connect(this.lp); this.lp.connect(this.eg); this.eg.connect(this.master);
    this.o1.start(); this.o2.start();
    // shovqin (shamol, suv, loy)
    const len = c.sampleRate * 2, buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noiseBuf = buf;
    const mk = (type, f, q) => { const s = c.createBufferSource(); s.buffer = buf; s.loop = true; const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const g = c.createGain(); g.gain.value = 0; s.connect(fl); fl.connect(g); g.connect(this.master); s.start(); return { g, fl }; };
    this.wind = mk('bandpass', 900, 0.6); this.water = mk('bandpass', 1800, 0.8); this.mud = mk('lowpass', 260, 1);
  }
  setOn(on) { this.on = on; if (this.master) this.master.gain.value = on ? 0.8 : 0; }
  update(v, gas, state) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, a = Math.abs(v);
    this.o1.frequency.setTargetAtTime(48 + a * 5.2 + gas * 12, t, 0.08); this.o2.frequency.setTargetAtTime(24 + a * 2.6 + gas * 6, t, 0.08);
    this.lp.frequency.setTargetAtTime(380 + a * 55 + gas * 500, t, 0.1);
    this.eg.gain.setTargetAtTime(state.running ? 0.05 + gas * 0.035 : 0.02, t, 0.1);
    this.wind.g.gain.setTargetAtTime(Math.min(0.12, a * a * 0.00018) + (state.air ? 0.06 : 0), t, 0.2);
    this.water.g.gain.setTargetAtTime(state.nearWater ? 0.05 : 0, t, 0.4);
    this.mud.g.gain.setTargetAtTime(state.inMud ? Math.min(0.35, a * 0.03) : 0, t, 0.1);
  }
  burst(kind) {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime, s = c.createBufferSource(); s.buffer = this.noiseBuf;
    const f = c.createBiquadFilter(), g = c.createGain();
    const P = { hit: ['lowpass', 180, 0.9, 0.35], splash: ['bandpass', 1400, 0.5, 0.9], land: ['lowpass', 300, 0.5, 0.25], boost: ['bandpass', 600, 0.4, 0.7], tramp: ['bandpass', 300, 0.4, 0.4], whoosh: ['bandpass', 500, 0.45, 0.55], scrape: ['highpass', 2400, 0.22, 0.28], rumble: ['lowpass', 90, 0.8, 1.3], crack: ['bandpass', 900, 0.7, 0.3], chime: ['bandpass', 3000, 0.04, 0.6] }[kind];
    if (!P) return;
    f.type = P[0]; f.frequency.value = P[1]; g.gain.setValueAtTime(P[2], t); g.gain.exponentialRampToValueAtTime(0.001, t + P[3]);
    if (kind === 'boost') f.frequency.exponentialRampToValueAtTime(3000, t + P[3]);
    if (kind === 'whoosh') { f.frequency.setValueAtTime(300, t); f.frequency.exponentialRampToValueAtTime(2600, t + 0.25); f.frequency.exponentialRampToValueAtTime(400, t + P[3]); }
    s.connect(f); f.connect(g); g.connect(this.master); s.start(t); s.stop(t + P[3] + 0.05);
    if (kind === 'chime') { for (const [f, dl] of [[880, 0], [1320, 0.09], [1760, 0.18]]) { const o = c.createOscillator(), og = c.createGain(); o.type = 'sine'; o.frequency.value = f; og.gain.setValueAtTime(0.0001, t + dl); og.gain.exponentialRampToValueAtTime(0.09, t + dl + 0.02); og.gain.exponentialRampToValueAtTime(0.001, t + dl + 0.9); o.connect(og); og.connect(this.master); o.start(t + dl); o.stop(t + dl + 1); } }
    if (kind === 'tramp' || kind === 'hit') { const o = c.createOscillator(), og = c.createGain(); o.frequency.setValueAtTime(kind === 'tramp' ? 160 : 90, t); o.frequency.exponentialRampToValueAtTime(kind === 'tramp' ? 520 : 40, t + 0.25); og.gain.setValueAtTime(0.3, t); og.gain.exponentialRampToValueAtTime(0.001, t + 0.3); o.connect(og); og.connect(this.master); o.start(t); o.stop(t + 0.35); }
  }
}
