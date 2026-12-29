// Zonalar bo'yicha manzara: daraxtlar, gullar, qamish, sharshara, ibodatxona, botqoq, ko'l bo'yi, marra, hayvonlar
import * as THREE from 'three';
import * as TX from './tex.js';
import * as TR from './track.js';

const v3 = (T, i, k) => new THREE.Vector3(T[k][i * 3], T[k][i * 3 + 1], T[k][i * 3 + 2]);

function merge(list) { // [geom, materialIndex]
  const pos = [], nrm = [], uv = [], ind = [], groups = []; let off = 0;
  for (const [g0, mi] of list) {
    const g = g0.index ? g0 : g0; const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv;
    const start = ind.length;
    for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); nrm.push(n.getX(i), n.getY(i), n.getZ(i)); uv.push(u ? u.getX(i) : 0, u ? u.getY(i) : 0); }
    if (g.index) { const ix = g.index.array; for (let i = 0; i < ix.length; i++) ind.push(ix[i] + off); } else for (let i = 0; i < p.count; i++) ind.push(i + off);
    groups.push([start, ind.length - start, mi || 0]); off += p.count;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ind);
  for (const [a, c, m] of groups) g.addGroup(a, c, m);
  return g;
}
const tr = (g, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => { g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz))); return g; };

export function buildZones(ctx) {
  const { scene, T, groundAt, R, barkT, culmT, quality } = ctx;
  const Z = { anim: [], birds: null, fall: null, inst: [] };
  const info = {};
  const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3(), col = new THREE.Color();
  // trassadan chetga tasodifiy nuqta (s oralig'ida)
  const spot = (s0, s1, dmin, dmax, side0) => {
    const s = s0 + R() * (s1 - s0), i = TR.idx(T, s), side = side0 || (R() < 0.5 ? -1 : 1), d = side * (dmin + Math.pow(R(), 1.3) * (dmax - dmin));
    const x = T.p[i * 3] + T.b[i * 3] * d, z = T.p[i * 3 + 2] + T.b[i * 3 + 2] * d, y = groundAt(x, z, info);
    return { x, y, z, s, d, i, dist: info.dist, sd: info.sd, lake: info.lake };
  };
  const ok = (o, dmin = 2.6) => o.dist > dmin && o.sd > 4 && !(o.lake < 1.05) && o.y > TR.WATER_Y + 0.1;

  // ---------- bargli daraxtlar (o'tloqda yashil, kuzgi o'rmonda qizil-to'q sariq) ----------
  {
    const fol = TX.foliage();
    const trunk = new THREE.CylinderGeometry(0.16, 0.32, 1, 8, 1); trunk.translate(0, 0.5, 0);
    const br1 = tr(new THREE.CylinderGeometry(0.06, 0.12, 0.5, 6), 0.15, 0.75, 0, 0, 0, -0.8);
    const br2 = tr(new THREE.CylinderGeometry(0.06, 0.12, 0.45, 6), -0.13, 0.65, 0.05, 0.3, 0, 0.9);
    const trunkG = merge([[trunk], [br1], [br2]]);
    const tm = new THREE.MeshStandardMaterial({ map: barkT.map, normalMap: barkT.normalMap, roughness: 0.9, color: 0x9a8a7a });
    const cardG = merge([[new THREE.PlaneGeometry(1, 1)], [new THREE.PlaneGeometry(1, 1).rotateY(Math.PI / 2)], [new THREE.PlaneGeometry(1, 1).rotateX(Math.PI / 2)]]);
    const fm = new THREE.MeshStandardMaterial({ map: fol, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.75 });
    const plan = [[110, 225, 26, 'g'], [345, 470, 120, 'a'], [470, 532, 14, 'a'], [665, 735, 10, 'g'], [590, 665, 10, 'g']];
    const NT = plan.reduce((a, b) => a + b[2], 0), NC = NT * 14;
    const trunks = new THREE.InstancedMesh(trunkG, tm, NT), cards = new THREE.InstancedMesh(cardG, fm, NC);
    let nt = 0, nc = 0;
    for (const [s0, s1, cnt, kind] of plan) for (let k = 0, g = 0; k < cnt && g < cnt * 20; g++) {
      const o = spot(s0, s1, 3.6, kind === 'a' ? 22 : 40); if (!ok(o, 3.4)) continue; k++;
      const h = 5 + R() * 5, w = 0.8 + R() * 0.5;
      e.set((R() - 0.5) * 0.1, R() * 6.28, (R() - 0.5) * 0.1); q.setFromEuler(e);
      mtx.compose(p.set(o.x, o.y - 0.2, o.z), q, sc.set(w, h, w)); trunks.setMatrixAt(nt++, mtx);
      const crown = 1.6 + h * 0.22;
      for (let c = 0; c < 14; c++) {
        const a = R() * 6.28, rr = Math.sqrt(R()) * crown, yy = h * (0.72 + R() * 0.35) + (R() - 0.5) * crown * 0.8;
        e.set(R() * 6.28, R() * 6.28, R() * 6.28); q.setFromEuler(e); const cs = 1.6 + R() * 1.6;
        mtx.compose(p.set(o.x + Math.cos(a) * rr, o.y + yy, o.z + Math.sin(a) * rr), q, sc.set(cs, cs, cs)); cards.setMatrixAt(nc, mtx);
        if (kind === 'a') col.setHSL(R() < 0.55 ? 0.0 + R() * 0.04 : 0.06 + R() * 0.06, 0.85, 0.42 + R() * 0.12); else col.setHSL(0.24 + R() * 0.07, 0.55, 0.35 + R() * 0.15);
        cards.setColorAt(nc++, col);
      }
    }
    trunks.count = nt; cards.count = nc; trunks.castShadow = cards.castShadow = true; trunks.receiveShadow = cards.receiveShadow = true;
    trunks.computeBoundingSphere(); cards.computeBoundingSphere(); scene.add(trunks, cards); Z.inst.push(cards);
  }
  // ---------- gullar va baland o't (o'tloq, ko'l bo'yi, marra) ----------
  {
    const flT = TX.flowers(), g1 = new THREE.PlaneGeometry(1, 1); g1.translate(0, 0.5, 0);
    const g = merge([[g1], [g1.clone().rotateY(Math.PI / 2)]]);
    const m = new THREE.MeshStandardMaterial({ map: flT, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.8 });
    const plan = [[110, 228, 1700], [590, 612, 260], [662, 735, 420], [0, 110, 120]];
    const N = plan.reduce((a, b) => a + b[2], 0), im = new THREE.InstancedMesh(g, m, N); let n = 0;
    for (const [s0, s1, cnt] of plan) for (let k = 0, gg = 0; k < cnt && gg < cnt * 6; gg++) {
      const o = spot(s0, s1, 2.0, 26); if (!ok(o, 1.9)) continue; k++;
      q.setFromAxisAngle(p.set(0, 1, 0), R() * 6.28); const s = 0.35 + R() * 0.45;
      mtx.compose(p.set(o.x, o.y - 0.03, o.z), q, sc.set(s, s * (0.8 + R() * 0.5), s)); im.setMatrixAt(n++, mtx);
    }
    im.count = n; im.userData.max = n; im.receiveShadow = true; im.computeBoundingSphere(); scene.add(im); Z.inst.push(im);
  }
  // ---------- qamish (botqoq va ko'l qirg'og'i) ----------
  {
    const rT = TX.reeds(), g1 = new THREE.PlaneGeometry(0.6, 1.6); g1.translate(0, 0.8, 0);
    const g = merge([[g1], [g1.clone().rotateY(Math.PI / 3)], [g1.clone().rotateY(-Math.PI / 3)]]);
    const m = new THREE.MeshStandardMaterial({ map: rT, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.85 });
    const N = 900, im = new THREE.InstancedMesh(g, m, N); let n = 0, guard = 0;
    while (n < N && guard++ < 20000) {
      let o;
      if (n < 420) { o = spot(530, 592, 1.8, 18); if (o.dist < 1.7) continue; }
      else { // ko'l qirg'og'i
        const li = TR.idx(T, TR.LAKE_S), a = R() * 6.28, rr = 0.74 + R() * 0.16;
        const tt = v3(T, li, 't'), bb = v3(T, li, 'b'), c = v3(T, li, 'p');
        const x = c.x + bb.x * Math.cos(a) * TR.LAKE_B * rr + tt.x * Math.sin(a) * TR.LAKE_A * rr, z = c.z + bb.z * Math.cos(a) * TR.LAKE_B * rr + tt.z * Math.sin(a) * TR.LAKE_A * rr;
        const y = groundAt(x, z, info); if (info.dist < 3 || y < TR.LAKE_Y - 0.4 || y > TR.LAKE_Y + 1.2) continue; o = { x, y, z };
      }
      q.setFromAxisAngle(p.set(0, 1, 0), R() * 6.28); const s = 0.7 + R() * 0.7;
      mtx.compose(p.set(o.x, Math.max(o.y, TR.LAKE_Y - 0.3) - 0.05, o.z), q, sc.set(s, s, s)); im.setMatrixAt(n++, mtx);
    }
    im.count = n; im.userData.max = n; im.receiveShadow = true; im.computeBoundingSphere(); scene.add(im); Z.inst.push(im);
  }
  // ---------- nilufar barglari ko'lda ----------
  {
    const g = new THREE.CircleGeometry(0.5, 16); g.rotateX(-Math.PI / 2);
    const m = new THREE.MeshStandardMaterial({ map: TX.lily(), roughness: 0.4, transparent: true, alphaTest: 0.1 });
    const N = 140, im = new THREE.InstancedMesh(g, m, N); let n = 0, guard = 0;
    const li = TR.idx(T, TR.LAKE_S), tt = v3(T, li, 't'), bb = v3(T, li, 'b'), c = v3(T, li, 'p');
    while (n < N && guard++ < 5000) {
      const a = R() * 6.28, rr = 0.3 + R() * 0.45;
      const x = c.x + bb.x * Math.cos(a) * TR.LAKE_B * rr + tt.x * Math.sin(a) * TR.LAKE_A * rr, z = c.z + bb.z * Math.cos(a) * TR.LAKE_B * rr + tt.z * Math.sin(a) * TR.LAKE_A * rr;
      groundAt(x, z, info); if (info.dist < 3.5) continue;
      q.setFromAxisAngle(p.set(0, 1, 0), R() * 6.28); const s = 0.6 + R() * 0.9;
      mtx.compose(p.set(x, TR.LAKE_Y + 0.02, z), q, sc.set(s, 1, s)); im.setMatrixAt(n++, mtx);
    }
    im.count = n; scene.add(im);
    // nilufar gullari
    const fg = new THREE.ConeGeometry(0.12, 0.12, 6, 1, true); fg.rotateX(Math.PI);
    const fm = new THREE.MeshStandardMaterial({ color: 0xffb7d0, emissive: 0x401020, side: THREE.DoubleSide, roughness: 0.5 });
    const fl = new THREE.InstancedMesh(fg, fm, 30);
    for (let k = 0; k < 30; k++) { im.getMatrixAt(Math.floor(R() * n), mtx); p.setFromMatrixPosition(mtx); mtx.makeTranslation(p.x + 0.1, TR.LAKE_Y + 0.08, p.z); fl.setMatrixAt(k, mtx); }
    scene.add(fl);
  }
  // ---------- sharshara (dara) ----------
  if (T.cliff) {
    const c = T.cliff, top = c.y0 + c.h - 0.3, bot = TR.WATER_Y - 0.1;
    const fx = c.sx + c.ox * 4.2, fz = c.sz + c.oz * 4.2;
    const ft = TX.fallTex(); ft.repeat.set(2, 1.5);
    const fm = new THREE.MeshBasicMaterial({ map: ft, transparent: true, depthWrite: false, side: THREE.DoubleSide, color: 0xeaf6ff, fog: true });
    const g = new THREE.PlaneGeometry(4.2, top - bot, 1, 12);
    const pa = g.attributes.position; // pastga qarab oldinga egilgan shakl
    for (let k = 0; k < pa.count; k++) { const yy = pa.getY(k), t = 1 - (yy + (top - bot) / 2) / (top - bot); pa.setZ(k, -0.5 + t * t * 1.6); pa.setX(k, pa.getX(k) * (1 + t * 0.35)); }
    g.computeVertexNormals();
    const fall = new THREE.Mesh(g, fm); fall.position.set(fx, (top + bot) / 2, fz); fall.rotation.y = Math.atan2(-c.ox, -c.oz); scene.add(fall);
    // ko'pik va tuman
    const foam = new THREE.Mesh(new THREE.CircleGeometry(3.2, 32), new THREE.MeshBasicMaterial({ map: TX.dot(), color: 0xffffff, transparent: true, opacity: 0.7, depthWrite: false }));
    foam.rotation.x = -Math.PI / 2; foam.position.set(fx - c.ox * 1.2, TR.WATER_Y + 0.05, fz - c.oz * 1.2); scene.add(foam);
    const NP = 90, pp = new Float32Array(NP * 3), pd = [];
    for (let k = 0; k < NP; k++) { pd.push({ a: R() * 6.28, r: R() * 2.2, v: 0.6 + R() * 1.4, t: R() }); }
    const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pp, 3));
    const mist = new THREE.Points(pg, new THREE.PointsMaterial({ size: 0.9, map: TX.dot(), transparent: true, opacity: 0.35, depthWrite: false, color: 0xf2fbff })); mist.frustumCulled = false; scene.add(mist);
    // qoyalar
    const rg = rockGeom(4, 33);
    const rm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
    const rocks = new THREE.InstancedMesh(rg, rm, 26);
    for (let k = 0; k < 26; k++) {
      const a = (k / 26) * 6.28, rr = 3 + R() * 6, x = c.x + Math.cos(a) * rr, z = c.z + Math.sin(a) * rr;
      const y = groundAt(x, z); e.set(R() * 3, R() * 3, R() * 3); q.setFromEuler(e); const s = 1.2 + R() * 2.2;
      mtx.compose(p.set(x, y - s * 0.3, z), q, sc.set(s, s * 0.8, s)); rocks.setMatrixAt(k, mtx);
    }
    rocks.castShadow = rocks.receiveShadow = true; rocks.computeBoundingSphere(); scene.add(rocks);
    Z.fall = { ft, mist, pd, pp, fx: fx - c.ox * 1.2, fz: fz - c.oz * 1.2 };
  }
  // ---------- qadimiy ibodatxona: darvoza, tosh fonarlar, xaroba ustunlar ----------
  {
    const st = TX.stone(57); st.map.repeat.set(0.5, 1); st.normalMap.repeat.set(0.5, 1);
    const stoneM = new THREE.MeshStandardMaterial({ map: st.map, normalMap: st.normalMap, roughness: 0.9, color: 0xd8d2c4 });
    const red = new THREE.MeshPhysicalMaterial({ color: 0xb3261e, roughness: 0.45, clearcoat: 0.6 });
    const black = new THREE.MeshStandardMaterial({ color: 0x1b1b1b, roughness: 0.6 });
    const glow = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffb54a, emissiveIntensity: 4 });
    // torii darvozasi
    for (const s of [512, 700]) {
      const i = TR.idx(T, s), g = new THREE.Group(); g.position.copy(v3(T, i, 'p')); g.rotation.y = Math.atan2(T.t[i * 3], T.t[i * 3 + 2]);
      for (const x of [-2.1, 2.1]) { const pl = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.19, 4.2, 16), red); pl.position.set(x, 1.9, 0); pl.castShadow = true; g.add(pl); const ft2 = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.3, 16), black); ft2.position.set(x, -0.05, 0); g.add(ft2); }
      const kasagi = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.28, 0.42), black); kasagi.position.y = 4.15; g.add(kasagi);
      const sh = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.22, 0.34), red); sh.position.y = 3.95; g.add(sh);
      const nuki = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.2, 0.24), red); nuki.position.y = 3.25; g.add(nuki);
      g.traverse((o) => { o.castShadow = true; }); scene.add(g);
    }
    // tosh fonarlar
    const lg = merge([
      [tr(new THREE.BoxGeometry(0.5, 0.18, 0.5), 0, 0.09, 0), 0], [tr(new THREE.CylinderGeometry(0.1, 0.12, 0.6, 8), 0, 0.48, 0), 0],
      [tr(new THREE.BoxGeometry(0.42, 0.1, 0.42), 0, 0.82, 0), 0], [tr(new THREE.BoxGeometry(0.3, 0.26, 0.3), 0, 1.0, 0), 1],
      [tr(new THREE.ConeGeometry(0.42, 0.28, 4), 0, 1.27, 0, 0, Math.PI / 4), 0], [tr(new THREE.SphereGeometry(0.06, 8, 6), 0, 1.44, 0), 0],
    ]);
    const NL = 26, lanterns = new THREE.InstancedMesh(lg, [stoneM, glow], NL); let n = 0;
    for (let s = 512; s < 560 && n < NL; s += 4) for (const side of [-1, 1]) {
      const i = TR.idx(T, s), d = side * 2.25, x = T.p[i * 3] + T.b[i * 3] * d, z = T.p[i * 3 + 2] + T.b[i * 3 + 2] * d;
      const y = Math.max(groundAt(x, z), T.p[i * 3 + 1] - 0.6);
      q.setFromAxisAngle(p.set(0, 1, 0), Math.atan2(T.t[i * 3], T.t[i * 3 + 2])); mtx.compose(p.set(x, y, z), q, sc.set(1, 1, 1)); if (n < NL) lanterns.setMatrixAt(n++, mtx);
    }
    lanterns.count = n; lanterns.castShadow = true; lanterns.computeBoundingSphere(); scene.add(lanterns);
    // xaroba ustunlar va devor bo'laklari
    const pg = new THREE.BoxGeometry(0.7, 1, 0.7);
    const ruins = new THREE.InstancedMesh(pg, stoneM, 30); let nr = 0, guard = 0;
    while (nr < 30 && guard++ < 600) {
      const o = spot(470, 540, 4, 16); if (!ok(o, 3.6)) continue;
      const tall = R() < 0.6, h = tall ? 1.5 + R() * 3 : 0.6 + R() * 0.8, w = tall ? 1 : 1.5 + R() * 2.5;
      e.set((R() - 0.5) * 0.15, R() * 6.28, (R() - 0.5) * 0.15); q.setFromEuler(e);
      mtx.compose(p.set(o.x, o.y + h * 0.5 - 0.2, o.z), q, sc.set(w, h, tall ? 1 : 0.6)); ruins.setMatrixAt(nr++, mtx);
    }
    ruins.count = nr; ruins.castShadow = ruins.receiveShadow = true; ruins.computeBoundingSphere(); scene.add(ruins);
  }
  // ---------- botqoq: quruq qora daraxtlar ----------
  {
    const parts = [[tr(new THREE.CylinderGeometry(0.1, 0.22, 1, 7), 0, 0.5, 0)], [tr(new THREE.CylinderGeometry(0.03, 0.07, 0.45, 5), 0.17, 0.72, 0, 0, 0, -0.9)], [tr(new THREE.CylinderGeometry(0.03, 0.06, 0.4, 5), -0.14, 0.6, 0.06, 0.4, 0, 1.0)], [tr(new THREE.CylinderGeometry(0.02, 0.05, 0.35, 5), 0.05, 0.86, -0.12, -0.9, 0, 0.2)]];
    const g = merge(parts), m = new THREE.MeshStandardMaterial({ color: 0x3b3530, roughness: 0.95, map: barkT.map });
    const N = 34, im = new THREE.InstancedMesh(g, m, N); let n = 0, guard = 0;
    while (n < N && guard++ < 2000) { const o = spot(528, 595, 3.2, 26); if (o.dist < 3) continue; const h = 4 + R() * 5; e.set((R() - 0.5) * 0.3, R() * 6.28, (R() - 0.5) * 0.3); q.setFromEuler(e); mtx.compose(p.set(o.x, o.y - 0.3, o.z), q, sc.set(h * 0.35, h, h * 0.35)); im.setMatrixAt(n++, mtx); }
    im.count = n; im.castShadow = true; im.computeBoundingSphere(); scene.add(im);
    // botqoq suvi ko'lmaklari
    const pm = new THREE.MeshStandardMaterial({ color: 0x2c3a26, roughness: 0.08, metalness: 0.1, envMapIntensity: 1.2 });
    for (let k = 0; k < 14; k++) { const o = spot(534, 588, 3.5, 16); if (o.dist < 3.2) continue; const pd2 = new THREE.Mesh(new THREE.CircleGeometry(1.2 + R() * 2.2, 20), pm); pd2.rotation.x = -Math.PI / 2; pd2.position.set(o.x, o.y + 0.06, o.z); pd2.scale.set(1, 0.6 + R() * 0.6, 1); pd2.receiveShadow = true; scene.add(pd2); }
  }
  // ---------- marra: qog'oz fonarlar va bayroqchalar ----------
  {
    const paper = new THREE.MeshStandardMaterial({ color: 0xd8382c, emissive: 0xff5a2a, emissiveIntensity: 1.4, roughness: 0.6 });
    const poleM = new THREE.MeshStandardMaterial({ map: culmT.map, roughness: 0.5, color: 0xd8cf9a });
    const lantG = new THREE.SphereGeometry(0.22, 14, 10); lantG.scale(1, 1.25, 1);
    const poleG = new THREE.CylinderGeometry(0.045, 0.05, 2.6, 8); poleG.translate(0, 1.3, 0);
    const NL = 30, lp = new THREE.InstancedMesh(poleG, poleM, NL), ll = new THREE.InstancedMesh(lantG, paper, NL); let n = 0;
    for (let s = 666; s < 732 && n < NL; s += 5) for (const side of [-1, 1]) {
      const i = TR.idx(T, s), d = side * 1.95, x = T.p[i * 3] + T.b[i * 3] * d, z = T.p[i * 3 + 2] + T.b[i * 3 + 2] * d, y = T.p[i * 3 + 1] - 0.3;
      mtx.makeTranslation(x, y, z); lp.setMatrixAt(n, mtx); mtx.makeTranslation(x, y + 2.35, z); ll.setMatrixAt(n, mtx); n++;
    }
    lp.count = ll.count = n; lp.castShadow = true; scene.add(lp, ll);
    // bayroqcha arqonlari trassa ustida
    const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute([-0.13, 0, 0, 0.13, 0, 0, 0, -0.3, 0], 3)); fg.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
    const fm = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.7 });
    const NF = 140, flags = new THREE.InstancedMesh(fg, fm, NF); let nf = 0;
    const palette = [0xe63946, 0xffd23f, 0x2a9df4, 0x3ac569, 0xffffff, 0xff8c1a];
    for (const s of [668, 684, 712, 726]) {
      const i = TR.idx(T, s), A = v3(T, i, 'p').addScaledVector(v3(T, i, 'b'), -1.95), B = v3(T, i, 'p').addScaledVector(v3(T, i, 'b'), 1.95); A.y += 2.5; B.y += 2.5;
      const pts = []; for (let k = 0; k <= 16; k++) { const t = k / 16, P = A.clone().lerp(B, t); P.y -= Math.sin(t * Math.PI) * 0.45; pts.push(P); }
      scene.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.012, 4), new THREE.MeshStandardMaterial({ color: 0xeeeeee })));
      const yaw = Math.atan2(T.b[i * 3], T.b[i * 3 + 2]);
      for (let k = 1; k < 16 && nf < NF; k++) { q.setFromAxisAngle(p.set(0, 1, 0), yaw - Math.PI / 2); mtx.compose(pts[k], q, sc.set(1, 1, 1)); flags.setMatrixAt(nf, mtx); flags.setColorAt(nf, col.setHex(palette[nf % palette.length])); nf++; }
    }
    flags.count = nf; scene.add(flags);
  }
  // ---------- hayvonlar ----------
  {
    const placeA = (g, s, side, dist, face = 0) => {
      const i = TR.idx(T, s), x = T.p[i * 3] + T.b[i * 3] * side * dist, z = T.p[i * 3 + 2] + T.b[i * 3 + 2] * side * dist;
      g.position.set(x, groundAt(x, z), z); g.rotation.y = Math.atan2(-T.b[i * 3] * side, -T.b[i * 3 + 2] * side) + face; g.traverse((o) => { o.castShadow = true; }); scene.add(g);
    };
    placeA(panda(culmT), 30, -1, 4.2, 0.4); placeA(panda(culmT), 300, 1, 4.6, -0.3); placeA(panda(culmT), 690, -1, 4.0, 0.2);
    const m1 = monkey(), m2 = monkey(), m3 = monkey();
    placeA(m1, 268, -1, 3.8, 0.3); placeA(m2, 500, 1, 4.3, -0.2); placeA(m3, 150, 1, 4.6, 0.1);
    Z.anim.push((t) => { m1.userData.tail.rotation.z = Math.sin(t * 2) * 0.4; m2.userData.arm.rotation.x = -1.6 + Math.sin(t * 3) * 0.6; m3.userData.tail.rotation.z = Math.sin(t * 2.4 + 1) * 0.4; });
    // qushlar galasi (o'tloq va ko'l ustida)
    const bg = new THREE.BufferGeometry();
    bg.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.12, 0, 0, -0.12, -0.42, 0.05, 0, 0, 0, 0.12, 0, 0, -0.12, 0.42, 0.05, 0], 3)); bg.computeVertexNormals();
    const bm = new THREE.MeshStandardMaterial({ color: 0x23201d, side: THREE.DoubleSide });
    const NB = 36, birds = new THREE.InstancedMesh(bg, bm, NB), bd = [];
    const flocks = [[170, 18], [300, 22], [630, 16]];
    for (let k = 0; k < NB; k++) { const [s, h] = flocks[k % 3], i = TR.idx(T, s); bd.push({ c: v3(T, i, 'p'), h: h + R() * 6, r: 8 + R() * 14, w: 0.25 + R() * 0.2, a: R() * 6.28, f: R() * 6 }); }
    birds.frustumCulled = false; scene.add(birds); Z.birds = { mesh: birds, data: bd };
  }
  return Z;
}

function rockGeom(detail, seed) {
  const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position, col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 0.7 + 0.55 * TX.fbm(x * 1.3 + seed, y * 1.3 + z, 4, seed); p.setXYZ(i, x * k, y * k * 0.8, z * k); }
  g.computeVertexNormals(); const n = g.attributes.normal;
  for (let i = 0; i < p.count; i++) { const moss = Math.max(0, Math.min(1, (n.getY(i) - 0.2) * 2)); const gr = 0.22 + 0.08 * TX.fbm(p.getX(i) * 4, p.getZ(i) * 4, 2, seed + 1); col[i * 3] = gr * (1 - moss) + 0.12 * moss; col[i * 3 + 1] = gr * (1 - moss) + 0.22 * moss; col[i * 3 + 2] = gr * 0.92 * (1 - moss) + 0.06 * moss; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); return g;
}

// Stillashtirilgan panda (o'tirib bambuk yeydi)
function panda(culmT) {
  const g = new THREE.Group();
  const W = new THREE.MeshStandardMaterial({ color: 0xf2efe8, roughness: 0.9 }), B = new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.85 });
  const S = (r, m, x, y, z, sx = 1, sy = 1, sz = 1) => { const o = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 14), m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); g.add(o); return o; };
  S(0.55, W, 0, 0.55, 0, 1, 1.05, 0.95);             // tana
  S(0.36, B, 0, 0.78, 0.02, 1.55, 0.55, 1.05);        // yelka qora belbog'
  S(0.38, W, 0, 1.22, 0.06);                          // bosh
  S(0.12, B, -0.27, 1.52, 0.02); S(0.12, B, 0.27, 1.52, 0.02);   // quloqlar
  S(0.09, B, -0.13, 1.26, 0.31, 1, 1.35, 0.6); S(0.09, B, 0.13, 1.26, 0.31, 1, 1.35, 0.6); // ko'z dog'lari
  S(0.035, W, -0.12, 1.29, 0.37); S(0.035, W, 0.12, 1.29, 0.37);
  S(0.13, W, 0, 1.12, 0.33, 1.2, 0.8, 1); S(0.045, B, 0, 1.16, 0.45);     // tumshuq, burun
  S(0.17, B, -0.33, 0.25, 0.32, 1, 0.8, 1.4); S(0.17, B, 0.33, 0.25, 0.32, 1, 0.8, 1.4); // oyoqlar
  const armL = S(0.14, B, -0.36, 0.82, 0.3, 1, 1.7, 1); armL.rotation.x = -0.9; const armR = S(0.14, B, 0.3, 0.85, 0.32, 1, 1.7, 1); armR.rotation.x = -1.1;
  const st = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.9, 8), new THREE.MeshStandardMaterial({ map: culmT.map, color: 0x9cc06a })); st.position.set(-0.05, 1.02, 0.42); st.rotation.z = 0.9; g.add(st);
  g.scale.setScalar(0.75);
  return g;
}
// Stillashtirilgan maymun
function monkey() {
  const g = new THREE.Group();
  const F = new THREE.MeshStandardMaterial({ color: 0x6b4426, roughness: 0.9 }), L = new THREE.MeshStandardMaterial({ color: 0xd9a77a, roughness: 0.8 }), E = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.3 });
  const S = (r, m, x, y, z, sx = 1, sy = 1, sz = 1, parent = g) => { const o = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); parent.add(o); return o; };
  S(0.3, F, 0, 0.42, 0, 1, 1.2, 0.9); S(0.22, F, 0, 0.88, 0.04);
  S(0.15, L, 0, 0.86, 0.17, 1.1, 0.9, 0.6); S(0.08, F, -0.21, 0.92, 0); S(0.08, F, 0.21, 0.92, 0); S(0.05, L, -0.22, 0.92, 0.03); S(0.05, L, 0.22, 0.92, 0.03);
  S(0.03, E, -0.07, 0.93, 0.23); S(0.03, E, 0.07, 0.93, 0.23);
  S(0.1, F, -0.17, 0.12, 0.15, 1, 0.7, 1.5); S(0.1, F, 0.17, 0.12, 0.15, 1, 0.7, 1.5);
  const arm = new THREE.Group(); arm.position.set(0.25, 0.6, 0.05); g.add(arm); S(0.07, F, 0, -0.18, 0, 1, 2.6, 1, arm); arm.rotation.x = -1.6;
  S(0.07, F, -0.27, 0.45, 0.08, 1, 2.4, 1).rotation.z = 0.3;
  const tail = new THREE.Group(); tail.position.set(0, 0.25, -0.25); g.add(tail);
  const tg = new THREE.TorusGeometry(0.25, 0.035, 6, 16, Math.PI * 1.3); const tm = new THREE.Mesh(tg, F); tm.position.set(0, 0.2, -0.1); tm.rotation.y = Math.PI / 2; tail.add(tm);
  g.userData = { tail, arm };
  return g;
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _e = new THREE.Euler();
export function updateZones(Z, dt, t) {
  for (const f of Z.anim) f(t);
  if (Z.fall) {
    Z.fall.ft.offset.y += dt * 1.4;
    const P = Z.fall.pp;
    Z.fall.pd.forEach((d, k) => { d.t += dt * 0.5; if (d.t > 1) { d.t = 0; d.a = Math.random() * 6.28; } P[k * 3] = Z.fall.fx + Math.cos(d.a) * (0.5 + d.t * 3); P[k * 3 + 1] = TR.WATER_Y + d.t * 3.2 * d.v; P[k * 3 + 2] = Z.fall.fz + Math.sin(d.a) * (0.5 + d.t * 3); });
    Z.fall.mist.geometry.attributes.position.needsUpdate = true;
  }
  if (Z.birds) {
    Z.birds.data.forEach((b, k) => {
      b.a += b.w * dt; const x = b.c.x + Math.cos(b.a) * b.r, z = b.c.z + Math.sin(b.a) * b.r;
      _e.set(0, -b.a, Math.sin(t * 9 + b.f) * 0.5); _q.setFromEuler(_e);
      const flap = 0.4 + 0.6 * Math.abs(Math.sin(t * 9 + b.f));
      _m.compose(_p.set(x, b.c.y + b.h + Math.sin(t + k) * 0.6, z), _q, _s.set(1, flap, 1)); Z.birds.mesh.setMatrixAt(k, _m);
    });
    Z.birds.mesh.instanceMatrix.needsUpdate = true;
  }
}

// ---- Har bir zona kirishida darvoza va nomli yozuv
function signTex(text, bg, fg) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 192; const x = c.getContext('2d');
  x.fillStyle = bg; x.fillRect(0, 0, 1024, 192);
  x.strokeStyle = fg; x.lineWidth = 10; x.strokeRect(14, 14, 996, 164);
  x.fillStyle = fg; x.font = 'bold 92px Rubik, system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  let fs = 92; while (x.measureText(text).width > 920 && fs > 40) { fs -= 4; x.font = `bold ${fs}px Rubik, system-ui, sans-serif`; }
  x.fillText(text, 512, 100);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
const GATE_STYLE = {
  meadow: { post: 0xf3efe4, beam: 0xf3efe4, sign: ['#2f6b2a', '#fff8e0'], deco: 'flowers' },
  gorge: { post: 0x8a8578, beam: 0x6f6a60, sign: ['#3b3a36', '#f2e6c8'], stone: true },
  autumn: { post: 0xb3261e, beam: 0x1d1a18, sign: ['#7a1a12', '#ffd9a0'] },
  temple: { post: 0xc89a2a, beam: 0x2a2018, sign: ['#2a2018', '#f5c84a'], lamps: 0xffb54a },
  swamp: { post: 0x3b3228, beam: 0x2d261e, sign: ['#26301f', '#c8e0a0'], bark: true },
  lake: { post: 0x2a6fa8, beam: 0xeeeeee, sign: ['#1e5684', '#ffffff'] },
  finish: { post: 0x2a2a3a, beam: 0x2a2a3a, sign: ['#14142a', '#ffd27a'], lamps: 0xff7a3a },
};
export function buildGates(ctx) {
  const { scene, T, barkT } = ctx;
  const out = [];
  for (const z of TR.ZONES) {
    const S = GATE_STYLE[z.id]; if (!S) continue;
    const s = Math.max(4, z.s0 + 3), i = TR.idx(T, s);
    const P = v3(T, i, 'p'), B = v3(T, i, 'b'), U = v3(T, i, 'u'), Tt = v3(T, i, 't');
    const half = TR.dMax(T, s) + 0.75 + TR.mAt(T, s) * 0.5, H = 3.4 + TR.mAt(T, s) * 0.8;
    const g = new THREE.Group();
    const postM = new THREE.MeshStandardMaterial({ color: S.post, roughness: S.stone ? 0.95 : 0.5, map: S.bark || S.stone ? barkT.map : null });
    const beamM = new THREE.MeshStandardMaterial({ color: S.beam, roughness: 0.5 });
    for (const sd of [-1, 1]) {
      const post = new THREE.Mesh(S.stone ? new THREE.BoxGeometry(0.42, H + 0.3, 0.42) : new THREE.CylinderGeometry(0.11, 0.14, H + 0.3, 12), postM);
      post.position.set(sd * half, (H + 0.3) / 2 - 0.3, 0); post.castShadow = true; g.add(post);
      if (S.lamps) { const l = new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 10), new THREE.MeshStandardMaterial({ color: 0x220000, emissive: S.lamps, emissiveIntensity: 3 })); l.position.set(sd * half, H * 0.62, 0.22); g.add(l); }
    }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(half * 2 + 0.8, 0.18, 0.24), beamM); beam.position.y = H; beam.castShadow = true; g.add(beam);
    if (z.id === 'temple' || z.id === 'autumn') { const b2 = new THREE.Mesh(new THREE.BoxGeometry(half * 2 + 1.4, 0.14, 0.3), beamM); b2.position.y = H + 0.32; g.add(b2); }
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.49), new THREE.MeshStandardMaterial({ map: signTex(z.name, S.sign[0], S.sign[1]), roughness: 0.6, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: null, emissiveIntensity: 0 }));
    sign.position.set(0, H - 0.45, -0.02); g.add(sign);
    for (const sd of [-1, 1]) { const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.22, 4), beamM); rope.position.set(sd * 1.1, H - 0.1, 0); g.add(rope); }
    if (S.deco === 'flowers') {
      const fg = new THREE.SphereGeometry(0.07, 8, 6), cols = [0xff5d8f, 0xffd23c, 0xff8a3c, 0xb06cff, 0xffffff];
      for (let k = 0; k < 26; k++) { const f = new THREE.Mesh(fg, new THREE.MeshStandardMaterial({ color: cols[k % cols.length], roughness: 0.6 })); const a = k / 25; f.position.set(-half + a * half * 2, H - 0.12 - Math.sin(a * Math.PI) * 0.35, 0.13); g.add(f); }
    }
    // joylashtirish: trassa ramkasiga
    const m = new THREE.Matrix4().makeBasis(B, U, Tt); g.quaternion.setFromRotationMatrix(m); g.position.copy(P);
    scene.add(g); out.push(g);
  }
  return out;
}
