import * as THREE from 'three';
import { EXRLoader } from './lib/jsm/loaders/EXRLoader.js';
import { EffectComposer } from './lib/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from './lib/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from './lib/jsm/postprocessing/UnrealBloomPass.js';
import { BokehPass } from './lib/jsm/postprocessing/BokehPass.js';
import { OutputPass } from './lib/jsm/postprocessing/OutputPass.js';
import { RoundedBoxGeometry } from './lib/jsm/geometries/RoundedBoxGeometry.js';
import forestHdri from './lib/forest_hdri.js';
import parkHdri from './lib/hdri/park.js';
import dawnHdri from './lib/hdri/dawn.js';
import sunriseHdri from './lib/hdri/sunrise.js';
import skyHdri from './lib/hdri/sky.js';
import nightHdri from './lib/hdri/night.js';
import { buildSky, skyRot } from './sky.js';
import * as TX from './tex.js';
import * as TR from './track.js';
import { makeSportsCar, bakeCar, setupDamage, addDamage, repairCar, applyDamage } from './car.js';
import { buildRace, resetRivals, stepRivals, collide, standings, ghostFor, ghostState, updateGhosts, removeGhost, SLOT_COLORS } from './race.js';
import { buildEvents, resetEvents, updateEvents, collapseCheckpoint } from './events.js';
import { Net } from './net.js';
import { PSys, Trails } from './fx.js';
import { buildDecor, updateDecor } from './decor.js';
import { buildExtras, updateExtras, Sound } from './extras.js';
import { buildZones, updateZones, buildGates } from './zones.js';

const $ = (id) => document.getElementById(id);
const status = (t) => { $('loadmsg').textContent = t; };
const nextFrame = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));

let quality = 'high';
try { quality = localStorage.getItem('bambuk_q') || (matchMedia('(pointer: coarse)').matches ? 'low' : 'high'); } catch (e) { quality = matchMedia('(pointer: coarse)').matches ? 'low' : 'high'; }
let best = null;
try { best = parseFloat(localStorage.getItem('bambuk_best')) || null; } catch (e) {}

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: !!window.__shot });
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
$('game').appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, 1, 0.1, 400);

const R = TX.rng(1234);
let Zn = null, zoneIdx = -1, T, groundAt, car, sun, composer, bokeh, bloom, inst = {}, water, particles, rays = [], X, hemi, baseFog = { c: new THREE.Color(), d: 0.016 };
const snd = new Sound();
const UWC = new THREE.Color(0.05, 0.27, 0.31);
let focusT = 0, focusK = 0;
let DEC = null;
let SK = null, rain = null, PS = null, TRL = null, swampFx = null, leafFx = null;
const susp = { y: 0, vy: 0, pitch: 0, roll: 0, vPrev: 0, wasAir: false, landV: 0 };
const SUNV = new THREE.Vector3(-34, 46, -38).normalize().multiplyScalar(70);
let RC = null, EV = null, sparks = null, net = null, mode = 'solo', culmMat = null;
const bridgeU = { value: -1 };
const ZF = { c: new THREE.Color(), cur: new THREE.Color(), t: new THREE.Color(), sun: new THREE.Color(), k: 1, zone: null };
try { snd.on = localStorage.getItem('bambuk_snd') !== '0'; } catch (e) {}

async function build() {
  status('Yorug\'lik (HDRI) yuklanmoqda…'); await nextFrame();
  // --- HDRI muhit
  const b64 = forestHdri.split(',')[1];
  const bin = atob(b64), buf = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
  const exr = new EXRLoader().parse(buf.buffer);
  const hdr = new THREE.DataTexture(exr.data, exr.width, exr.height, THREE.RGBAFormat, exr.type);
  hdr.mapping = THREE.EquirectangularReflectionMapping; hdr.colorSpace = THREE.LinearSRGBColorSpace;
  hdr.minFilter = THREE.LinearFilter; hdr.magFilter = THREE.LinearFilter; hdr.flipY = exr.flipY ?? false; hdr.needsUpdate = true;
  const pm = new THREE.PMREMGenerator(renderer);
  const env = pm.fromEquirectangular(hdr).texture;
  scene.environment = env; scene.environmentIntensity = 0.42;
  scene.background = null;
  status('Osmonlar tayyorlanmoqda…'); await nextFrame();
  SK = buildSky(renderer, scene, { park: parkHdri, dawn: dawnHdri, sunrise: sunriseHdri, sky: skyHdri, night: nightHdri });
  SK.sk.forest = { tex: hdr, env, sunU: 0.5, horizon: new THREE.Color(0.3, 0.35, 0.28) };
  // tuman rangini HDRI ufqidan olamiz
  const fogCol = new THREE.Color(0.33, 0.42, 0.3);
  try {
    const dat = exr.data, w = exr.width, h = exr.height; let r = 0, g = 0, bb = 0, n = 0;
    const toF = exr.type === THREE.HalfFloatType ? THREE.DataUtils.fromHalfFloat : (v) => v;
    for (let y = Math.floor(h * 0.42); y < h * 0.58; y++) for (let x = 0; x < w; x += 2) { const i = (y * w + x) * 4; r += toF(dat[i]); g += toF(dat[i + 1]); bb += toF(dat[i + 2]); n++; }
    fogCol.setRGB(r / n * 0.62, g / n * 0.62, bb / n * 0.62, THREE.LinearSRGBColorSpace);
  } catch (e) {}
  scene.fog = new THREE.FogExp2(fogCol, 0.016);

  // --- Quyosh
  sun = new THREE.DirectionalLight(0xffe0b0, 4.2);
  sun.position.set(-34, 46, -38);
  sun.castShadow = true;
  sun.shadow.camera.left = -26; sun.shadow.camera.right = 26; sun.shadow.camera.top = 26; sun.shadow.camera.bottom = -26;
  sun.shadow.camera.near = 1; sun.shadow.camera.far = 160; sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.07;
  scene.add(sun, sun.target);
  hemi = new THREE.HemisphereLight(0xcfe3c0, 0x3a2f1e, 0.18); scene.add(hemi);

  status('Teksturalar yasalmoqda…'); await nextFrame();
  const woodT = TX.woodPlanks(3), culmT = TX.bambooCulm(5), slatT = TX.bambooSlats(7), groundT = TX.ground(9), barkT = TX.bark(4);
  const leafT = TX.leaves(11), grassT = TX.grass(13), waterN = TX.noiseNormal(17, 256, 6, 5), rockN = TX.noiseNormal(19, 256, 10, 6);
  const mats = {
    wood: new THREE.MeshStandardMaterial({ map: woodT.map, normalMap: woodT.normalMap, roughnessMap: woodT.roughnessMap, roughness: 1, normalScale: new THREE.Vector2(0.8, 0.8) }),
    worn: (() => { const t = TX.woodPlanks(13, { tint: [0.78, 0.8, 0.76], moss: 1 }); return new THREE.MeshStandardMaterial({ map: t.map, normalMap: t.normalMap, roughnessMap: t.roughnessMap, roughness: 1, normalScale: new THREE.Vector2(1.1, 1.1) }); })(),
    lacquer: (() => { const t = TX.woodPlanks(23, { tint: [1.25, 0.38, 0.3] }); return new THREE.MeshPhysicalMaterial({ map: t.map, normalMap: t.normalMap, roughness: 0.35, clearcoat: 0.8, clearcoatRoughness: 0.15, normalScale: new THREE.Vector2(0.5, 0.5) }); })(),
    stone: (() => { const t = TX.stone(51); return new THREE.MeshStandardMaterial({ map: t.map, normalMap: t.normalMap, roughnessMap: t.roughnessMap, roughness: 1, normalScale: new THREE.Vector2(1.2, 1.2) }); })(),
    slats: new THREE.MeshStandardMaterial({ map: slatT.map, normalMap: slatT.normalMap, roughness: 0.55 }),
    bridge: (() => { const m = new THREE.MeshStandardMaterial({ map: slatT.map, normalMap: slatT.normalMap, roughness: 0.55 });
      m.onBeforeCompile = (sh) => { sh.uniforms.uCol = bridgeU;
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aS; varying float vS;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvS = aS;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uCol; varying float vS;').replace('void main() {', 'void main() {\n  if (vS < uCol) discard;'); };
      return m; })(),
    pontoon: (() => { const t = TX.woodPlanks(31, { tint: [0.6, 0.52, 0.44] }); return new THREE.MeshPhysicalMaterial({ map: t.map, normalMap: t.normalMap, roughnessMap: t.roughnessMap, roughness: 0.5, clearcoat: 0.6, clearcoatRoughness: 0.25 }); })(),
    mud: (() => { const t = TX.mud(); return new THREE.MeshStandardMaterial({ map: t.map, normalMap: t.normalMap, roughnessMap: t.roughnessMap, roughness: 1, normalScale: new THREE.Vector2(1.3, 1.3) }); })(),
  };

  status('Trassa qurilmoqda…'); await nextFrame();
  T = TR.buildTrack();
  groundAt = TR.makeGround(T);
  { const tg = TR.trackMeshes(T, mats, groundAt); tg.traverse((o) => { if (o.material === mats.bridge) o.castShadow = false; }); scene.add(tg); }
  mats.culm = new THREE.MeshStandardMaterial({ map: culmT.map, normalMap: culmT.normalMap, roughness: 0.6 });
  mats.leaf = new THREE.MeshStandardMaterial({ map: leafT, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.7 });
  mats.deadwood = new THREE.MeshStandardMaterial({ map: barkT.map, normalMap: barkT.normalMap, color: 0x5a5046, roughness: 0.95 });
  mats.koi = new THREE.MeshPhysicalMaterial({ color: 0xff6a1a, roughness: 0.3, clearcoat: 0.8, sheen: 0.3 });
  culmMat = mats;

  // --- Yer
  status('Yer va soy yasalmoqda…'); await nextFrame();
  {
    const cx = -5, cz = -395, W = 300, H = 910, sx = 160, sz = 470;
    const g = new THREE.PlaneGeometry(W, H, sx, sz); g.rotateX(-Math.PI / 2); g.translate(cx, 0, cz);
    const p = g.attributes.position, col = new Float32Array(p.count * 3), info = {}, gInfo = [];
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i);
      const y = groundAt(x, z, info); p.setY(i, y); gInfo.push(info.dist, info.i);
    }
    g.computeVertexNormals();
    const nrm = g.attributes.normal;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), y = p.getY(i); info.dist = gInfo[i * 2]; info.i = gInfo[i * 2 + 1];
      const wet = 1 - Math.min(1, Math.max(0, (y - TR.WATER_Y + 0.6) / 1.6));
      const near = Math.min(1, info.dist / 6);
      const c = 0.85 + 0.25 * TX.fbm(x * 0.05, z * 0.05, 3, 77);
      const zw = TR.zoneW(info.i * TR.DS, 18); let tr = 0, tg = 0, tb = 0; TR.ZONES.forEach((z, k) => { tr += z.tint[0] * zw[k]; tg += z.tint[1] * zw[k]; tb += z.tint[2] * zw[k]; });
      col[i * 3] = c * (1 - 0.45 * wet) * (0.85 + 0.15 * near) * tr; col[i * 3 + 1] = c * (1 - 0.35 * wet) * tg; col[i * 3 + 2] = c * (1 - 0.3 * wet) * (0.9 + 0.1 * near) * tb;
      // tik qiyaliklar: qoya rangi
      const rock = 1 - Math.min(1, Math.max(0, (nrm.getY(i) - 0.55) / 0.25));
      if (rock > 0) { const rc = 0.55 + 0.25 * TX.fbm(x * 0.12, y * 0.25, 2, 5); col[i * 3] += (rc * 0.95 - col[i * 3]) * rock; col[i * 3 + 1] += (rc * 0.9 - col[i * 3 + 1]) * rock; col[i * 3 + 2] += (rc * 0.85 - col[i * 3 + 2]) * rock; }
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    groundT.map.repeat.set(W / 9, H / 9); groundT.normalMap.repeat.set(W / 9, H / 9);
    const m = new THREE.MeshStandardMaterial({ map: groundT.map, normalMap: groundT.normalMap, vertexColors: true, roughness: 0.95, normalScale: new THREE.Vector2(1.2, 1.2) });
    const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; scene.add(mesh);
  }
  // --- Soy (suv)
  {
    const pts = T.stream.getSpacedPoints(300), pos = [], uv = [], ind = [];
    let acc = 0;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[Math.max(0, i - 1)], c = pts[Math.min(pts.length - 1, i + 1)];
      const tx = c.x - a.x, tz = c.z - a.z, l = Math.hypot(tx, tz), nx = -tz / l, nz = tx / l;
      if (i) acc += pts[i].distanceTo(pts[i - 1]);
      for (const sd of [-6.5, 6.5]) { pos.push(pts[i].x + nx * sd, TR.WATER_Y, pts[i].z + nz * sd); uv.push(acc / 6, (sd + 6.5) / 6); }
      if (i) { const b = (i - 1) * 2; ind.push(b, b + 2, b + 1, b + 1, b + 2, b + 3); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ind); g.computeVertexNormals();
    waterN.repeat.set(1, 1);
    const m = new THREE.MeshPhysicalMaterial({ color: 0x4a8574, roughness: 0.05, metalness: 0, normalMap: waterN, normalScale: new THREE.Vector2(0.4, 0.4), transparent: true, opacity: 0.66, envMapIntensity: 1.4, clearcoat: 1, clearcoatRoughness: 0.05, side: THREE.DoubleSide });
    water = new THREE.Mesh(g, m); water.receiveShadow = true; scene.add(water);
  }

  status('Bambuk o\'rmoni o\'stirilmoqda…'); await nextFrame();
  // --- Bambuk poyalari (to'p-to'p)
  {
    const MAX = 2600;
    const cg = new THREE.CylinderGeometry(1, 1.04, 1, 12, 1, true); cg.translate(0, 0.5, 0);
    culmT.map.repeat.set(1, 18); culmT.normalMap.repeat.set(1, 18); culmT.roughnessMap.repeat.set(1, 18);
    const cm = new THREE.MeshStandardMaterial({ map: culmT.map, normalMap: culmT.normalMap, roughnessMap: culmT.roughnessMap, roughness: 1 });
    const culms = new THREE.InstancedMesh(cg, cm, MAX);
    const lg = new THREE.PlaneGeometry(1, 1); lg.translate(0, -0.5, 0);
    const lg2 = lg.clone().rotateY(Math.PI / 2);
    const leafG = mergeGeoms([lg, lg2]);
    const lm = new THREE.MeshStandardMaterial({ map: leafT, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.7 });
    const LMAX = MAX * 5;
    const leafs = new THREE.InstancedMesh(leafG, lm, LMAX);
    const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3(), col = new THREE.Color();
    let n = 0, ln = 0; const info = {};
    const trunks = [];
    let guard = 0;
    while (n < MAX && guard++ < 20000) {
      const i = Math.floor(R() * (TR.END + 30) / TR.DS);
      { const zw = TR.zoneW(i * TR.DS, 10); let dens = 0; TR.ZONES.forEach((z, k) => { dens += z.bam * zw[k]; }); if (R() > dens) continue; }
      const side = R() < 0.5 ? -1 : 1, dist = 3.6 + Math.pow(R(), 1.7) * 60;
      const cx = T.p[i * 3] + T.b[i * 3] * side * dist, cz = T.p[i * 3 + 2] + T.b[i * 3 + 2] * side * dist;
      const k = 2 + Math.floor(R() * 6);
      for (let j = 0; j < k && n < MAX; j++) {
        const x = cx + (R() - 0.5) * 2.4, z = cz + (R() - 0.5) * 2.4;
        const y = groundAt(x, z, info);
        if (info.dist < 3.3 || info.sd < 7 || info.lake < 1.15) continue;
        const r = 0.12 + R() * 0.2, h = 13 + R() * 13;
        e.set((R() - 0.5) * 0.12, R() * 6.28, (R() - 0.5) * 0.12); q.setFromEuler(e);
        mtx.compose(v.set(x, y - 0.3, z), q, sc.set(r, h, r)); culms.setMatrixAt(n, mtx);
        const age = R();
        col.setRGB(0.85 + age * 0.35, 0.9 + age * 0.15, 0.7 + R() * 0.2); culms.setColorAt(n, col);
        trunks.push([x, z, r]);
        n++;
        // barglar
        const tip = new THREE.Vector3(0, 1, 0).applyQuaternion(q);
        const nl = 3 + Math.floor(R() * 3);
        for (let a = 0; a < nl && ln < LMAX; a++) {
          const f = 0.55 + R() * 0.45, ang = R() * 6.28, out = 0.6 + R() * 1.2;
          const lx = x + tip.x * h * f + Math.cos(ang) * out, ly = y + tip.y * h * f + 0.6, lz = z + tip.z * h * f + Math.sin(ang) * out;
          e.set((R() - 0.5) * 0.6, R() * 6.28, (R() - 0.5) * 0.6); q.setFromEuler(e);
          const s = 2.6 + R() * 2.4;
          mtx.compose(v.set(lx, ly, lz), q, sc.set(s, s * 1.1, s)); leafs.setMatrixAt(ln, mtx);
          col.setHSL(0.21 + R() * 0.06, 0.45 + R() * 0.2, 0.42 + R() * 0.18); leafs.setColorAt(ln, col);
          ln++;
        }
      }
    }
    culms.count = n; leafs.count = ln; culms.userData.max = n; leafs.userData.max = ln;
    culms.castShadow = true; culms.receiveShadow = true; leafs.castShadow = true; leafs.receiveShadow = true;
    culms.instanceMatrix.needsUpdate = true; leafs.instanceMatrix.needsUpdate = true;
    culms.computeBoundingSphere(); leafs.computeBoundingSphere();
    scene.add(culms, leafs); inst.culms = culms; inst.leafs = leafs;
  }
  // --- Pastki o'simliklar
  {
    const MAX = 3600;
    const g1 = new THREE.PlaneGeometry(1, 1); g1.translate(0, 0.5, 0);
    const g = mergeGeoms([g1, g1.clone().rotateY(Math.PI / 3), g1.clone().rotateY(-Math.PI / 3)]);
    const m = new THREE.MeshStandardMaterial({ map: grassT, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.85 });
    const im = new THREE.InstancedMesh(g, m, MAX);
    const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3(), col = new THREE.Color(), info = {};
    let n = 0, guard = 0;
    while (n < MAX && guard++ < 30000) {
      const i = Math.floor(R() * TR.END / TR.DS);
      const side = R() < 0.5 ? -1 : 1, dist = 2.2 + Math.pow(R(), 1.5) * 30;
      const x = T.p[i * 3] + T.b[i * 3] * side * dist + (R() - 0.5) * 3, z = T.p[i * 3 + 2] + T.b[i * 3 + 2] * side * dist + (R() - 0.5) * 3;
      const y = groundAt(x, z, info);
      if (info.dist < 2.2 || y < TR.WATER_Y + 0.15 || info.lake < 1.1) continue;
      q.setFromAxisAngle(v.set(0, 1, 0), R() * 6.28);
      const s = 0.3 + R() * 0.55;
      mtx.compose(v.set(x, y - 0.05, z), q, sc.set(s, s * (0.7 + R() * 0.7), s)); im.setMatrixAt(n, mtx);
      col.setHSL(0.2 + R() * 0.08, 0.4, 0.35 + R() * 0.25); im.setColorAt(n, col); n++;
    }
    im.count = n; im.userData.max = n; im.receiveShadow = true; im.computeBoundingSphere(); scene.add(im); inst.grass = im;
  }
  // --- Moxli toshlar
  {
    const variants = 5, per = 46;
    for (let vI = 0; vI < variants; vI++) {
      const g = new THREE.IcosahedronGeometry(1, 3), p = g.attributes.position, col = new Float32Array(p.count * 3);
      const sd = vI * 13 + 3;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
        const k = 0.75 + 0.5 * TX.fbm(x * 1.4 + sd, y * 1.4 + z * 1.1, 4, sd);
        p.setXYZ(i, x * k * 1.2, y * k * 0.7, z * k);
      }
      g.computeVertexNormals();
      const nrm = g.attributes.normal;
      for (let i = 0; i < p.count; i++) {
        const moss = Math.min(1, Math.max(0, (nrm.getY(i) - 0.25) * 2.2)) * (0.6 + 0.4 * TX.fbm(p.getX(i) * 3, p.getZ(i) * 3, 2, sd + 1));
        const gr = 0.2 + 0.09 * TX.fbm(p.getX(i) * 5, p.getY(i) * 5, 2, sd + 2);
        col[i * 3] = gr * (1 - moss) + 0.12 * moss; col[i * 3 + 1] = gr * (1 - moss) + 0.2 * moss; col[i * 3 + 2] = gr * 0.92 * (1 - moss) + 0.05 * moss;
      }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, normalMap: rockN, normalScale: new THREE.Vector2(1.4, 1.4) });
      const im = new THREE.InstancedMesh(g, m, per);
      const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3(), info = {};
      let n = 0, guard = 0;
      while (n < per && guard++ < 3000) {
        let x, z;
        if (R() < 0.45) { const sp = T.streamPts[Math.floor(R() * T.streamPts.length)]; x = sp.x + (R() - 0.5) * 12; z = sp.z + (R() - 0.5) * 12; }
        else { const i = Math.floor(R() * TR.END / TR.DS), side = R() < 0.5 ? -1 : 1, dist = 2.6 + R() * 14; x = T.p[i * 3] + T.b[i * 3] * side * dist; z = T.p[i * 3 + 2] + T.b[i * 3 + 2] * side * dist; }
        const y = groundAt(x, z, info);
        if (info.dist < 2.5 || info.lake < 0.95) continue;
        const s = 0.35 + Math.pow(R(), 2) * 1.6;
        e.set(R() * 0.4, R() * 6.28, R() * 0.4); q.setFromEuler(e);
        mtx.compose(v.set(x, y + s * 0.1, z), q, sc.set(s, s, s)); im.setMatrixAt(n++, mtx);
      }
      im.count = n; im.castShadow = true; im.receiveShadow = true; im.computeBoundingSphere(); scene.add(im);
    }
  }
  // --- Yiqilgan xodalar
  {
    const g = new THREE.CylinderGeometry(1, 1, 1, 14, 1); g.rotateZ(Math.PI / 2);
    barkT.map.repeat.set(1, 2); barkT.normalMap.repeat.set(1, 2);
    const m = new THREE.MeshStandardMaterial({ map: barkT.map, normalMap: barkT.normalMap, roughness: 0.9 });
    const im = new THREE.InstancedMesh(g, m, 26);
    const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3(), info = {};
    let n = 0, guard = 0;
    while (n < 26 && guard++ < 2000) {
      const i = Math.floor(R() * TR.END / TR.DS), side = R() < 0.5 ? -1 : 1, dist = 3.4 + R() * 12;
      const x = T.p[i * 3] + T.b[i * 3] * side * dist, z = T.p[i * 3 + 2] + T.b[i * 3 + 2] * side * dist;
      const y = groundAt(x, z, info); if (info.dist < 3.2 || info.sd < 4 || info.lake < 1.1) continue;
      const r = 0.22 + R() * 0.25, L = 3 + R() * 5;
      q.setFromAxisAngle(v.set(0, 1, 0), R() * 6.28);
      mtx.compose(v.set(x, y + r * 0.6, z), q, sc.set(L, r, r)); im.setMatrixAt(n++, mtx);
    }
    im.count = n; im.castShadow = true; im.receiveShadow = true; im.computeBoundingSphere(); scene.add(im);
  }
  // --- Ko'prik: bambuk to'siqlar va ustunlar, ramp ostidagi ustunlar
  {
    const tubeM = new THREE.MeshStandardMaterial({ map: culmT.map.clone(), normalMap: culmT.normalMap, roughness: 0.45, color: 0xe8e0a8 });
    tubeM.map.repeat.set(30, 1); tubeM.map.rotation = Math.PI / 2; tubeM.map.needsUpdate = true;
    for (const side of [-1, 1]) for (const hh of [0.45, 0.85]) {
      const pts = [];
      for (let s = TR.BRIDGE[0]; s <= TR.BRIDGE[1]; s += 1) { const i = TR.idx(T, s), d = side * (TR.BRIDGE_HW + 0.04); pts.push(new THREE.Vector3(T.p[i * 3] + T.b[i * 3] * d, T.p[i * 3 + 1] + hh, T.p[i * 3 + 2] + T.b[i * 3 + 2] * d)); }
      const tg = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 90, hh > 0.6 ? 0.07 : 0.05, 8);
      const tm = new THREE.Mesh(tg, tubeM); tm.castShadow = true; scene.add(tm);
    }
    const pg = new THREE.CylinderGeometry(1, 1, 1, 10, 1); pg.translate(0, -0.5, 0);
    const pm2 = new THREE.MeshStandardMaterial({ map: culmT.map, normalMap: culmT.normalMap, roughness: 0.5, color: 0xd8cf9a });
    const posts = new THREE.InstancedMesh(pg, pm2, 200);
    const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3();
    let n = 0;
    for (let s = TR.BRIDGE[0] + 1; s <= TR.BRIDGE[1] - 1; s += 2.5) for (const side of [-1, 1]) {
      const i = TR.idx(T, s), d = side * (TR.BRIDGE_HW + 0.04);
      const x = T.p[i * 3] + T.b[i * 3] * d, z = T.p[i * 3 + 2] + T.b[i * 3 + 2] * d, top = T.p[i * 3 + 1] + 1.0;
      const gy = groundAt(x, z); const len = top - Math.min(gy, TR.WATER_Y - 0.5) + 0.3;
      mtx.compose(v.set(x, top, z), q, sc.set(0.075, len, 0.075)); posts.setMatrixAt(n++, mtx);
    }
    posts.count = n; posts.castShadow = true; posts.computeBoundingSphere(); scene.add(posts);
  }
  // --- Yog'och tunnel
  {
    const pos = [], uv = [], ind = []; const K = 20, Rr = 2.15, cnt = K + 1;
    let row = 0;
    for (let s = TR.TUNNEL[0]; s <= TR.TUNNEL[1] + 0.01; s += TR.DS) {
      const i = TR.idx(T, s);
      for (let k = 0; k <= K; k++) {
        const a = Math.PI * (k / K), d = Math.cos(a) * Rr, h = Math.sin(a) * Rr * 1.05 - 0.1;
        pos.push(T.p[i * 3] + T.b[i * 3] * d + T.u[i * 3] * h, T.p[i * 3 + 1] + T.u[i * 3 + 1] * h, T.p[i * 3 + 2] + T.b[i * 3 + 2] * d + T.u[i * 3 + 2] * h);
        uv.push(s / 3, (k / K) * 2.6);
      }
      if (row) for (let k = 0; k < K; k++) { const a = (row - 1) * cnt + k, b = a + 1, c = a + cnt, d = c + 1; ind.push(a, b, c, b, d, c); }
      row++;
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ind); g.computeVertexNormals();
    const m = mats.wood.clone(); m.side = THREE.DoubleSide; m.color = new THREE.Color(0.75, 0.68, 0.6);
    const tun = new THREE.Mesh(g, m); tun.castShadow = true; tun.receiveShadow = true; scene.add(tun);
    // tunnel ichidagi chiroqlar
    const lampM = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffb860, emissiveIntensity: 6 });
    const lg = new THREE.SphereGeometry(0.09, 10, 8);
    for (let s = TR.TUNNEL[0] + 4; s < TR.TUNNEL[1]; s += 6) for (const side of [-1, 1]) {
      const i = TR.idx(T, s), d = side * 1.75;
      const l = new THREE.Mesh(lg, lampM); l.position.set(T.p[i * 3] + T.b[i * 3] * d, T.p[i * 3 + 1] + 1.4, T.p[i * 3 + 2] + T.b[i * 3 + 2] * d); scene.add(l);
    }
    const pl = new THREE.PointLight(0xffb860, 6, 14, 1.6); const mi = TR.idx(T, (TR.TUNNEL[0] + TR.TUNNEL[1]) / 2);
    pl.position.set(T.p[mi * 3], T.p[mi * 3 + 1] + 1.6, T.p[mi * 3 + 2]); scene.add(pl);
  }
  // --- Start va marra darvozalari
  for (const [s, txt] of [[6, 'START'], [TR.FINISH, 'MARRA']]) {
    const i = TR.idx(T, s), gm = new THREE.Group();
    const pm = new THREE.MeshStandardMaterial({ map: culmT.map, normalMap: culmT.normalMap, roughness: 0.45, color: 0xd9cf95 });
    for (const side of [-1, 1]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 4, 12), pm); p.position.set(side * 2.1, 1.6, 0); p.castShadow = true; gm.add(p); }
    const bt = TX.banner(txt);
    const bnr = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 0.8), new THREE.MeshStandardMaterial({ map: bt, side: THREE.DoubleSide, roughness: 0.8 }));
    bnr.position.set(0, 3.1, 0); bnr.castShadow = true; gm.add(bnr);
    gm.position.set(T.p[i * 3], T.p[i * 3 + 1], T.p[i * 3 + 2]);
    gm.lookAt(T.p[i * 3] - T.t[i * 3], T.p[i * 3 + 1], T.p[i * 3 + 2] - T.t[i * 3 + 2]);
    scene.add(gm);
  }
  // --- Yorug'lik nurlari (o'rmon tumanida)
  {
    const rt = TX.rayTex();
    const m = new THREE.MeshBasicMaterial({ map: rt, transparent: true, opacity: 0.09, color: 0xfff0c8, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
    const dir = sun.position.clone().normalize();
    for (let k = 0; k < 26; k++) {
      const i = Math.floor(R() * 330 / TR.DS), side = R() < 0.5 ? -1 : 1, dist = 2 + R() * 16;
      const x = T.p[i * 3] + T.b[i * 3] * side * dist, z = T.p[i * 3 + 2] + T.b[i * 3 + 2] * side * dist;
      const y = groundAt(x, z);
      const len = 22, w = 1.2 + R() * 2.5;
      const pl = new THREE.Mesh(new THREE.PlaneGeometry(w, len), m);
      pl.position.set(x + dir.x * len * 0.45, y + dir.y * len * 0.45, z + dir.z * len * 0.45);
      pl.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      pl.rotateY(R() * 3.14);
      scene.add(pl); rays.push(pl);
    }
  }
  // --- Zarrachalar (chang, suv sachrashi)
  {
    const NP = 380, g = new THREE.BufferGeometry();
    const pos = new Float32Array(NP * 3), colA = new Float32Array(NP * 3);
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(colA, 3));
    const m = new THREE.PointsMaterial({ size: 0.22, map: TX.dot(), transparent: true, depthWrite: false, vertexColors: true, opacity: 0.85 });
    const pts = new THREE.Points(g, m); pts.frustumCulled = false; scene.add(pts);
    particles = { pts, pos, colA, vel: new Float32Array(NP * 3), life: new Float32Array(NP), n: NP, k: 0 };
    for (let i = 0; i < NP; i++) pos[i * 3 + 1] = -999;
  }

  status('Mashina yig\'ilmoqda…'); await nextFrame();
  X = buildExtras({ scene, T, groundAt, R, waterMat: water.material, culmT, barkT });
  status('Manzaralar bezatilmoqda…'); await nextFrame();
  Zn = buildZones({ scene, T, groundAt, R, barkT, culmT });
  buildGates({ scene, T, barkT });
  DEC = buildDecor({ scene, T, R, groundAt });
  // botqoqda yomg'ir
  {
    const N = 900, pos = new Float32Array(N * 6), g = new THREE.BufferGeometry();
    for (let k = 0; k < N; k++) { const x = (R() - 0.5) * 30, y = R() * 14, z = (R() - 0.5) * 30; pos.set([x, y, z, x + 0.02, y - 0.45, z], k * 6); }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const m = new THREE.LineBasicMaterial({ color: 0xc8d8e0, transparent: true, opacity: 0, depthWrite: false, fog: false });
    rain = new THREE.LineSegments(g, m); rain.frustumCulled = false; rain.visible = false; scene.add(rain);
  }
  car = bakeCar(makeSportsCar());
  car.root.scale.setScalar(0.3);
  const blob = new THREE.Mesh(new THREE.PlaneGeometry(2.9, 6.3), new THREE.MeshBasicMaterial({ map: blobTex(), color: 0x000000, transparent: true, opacity: 0.72, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }));
  blob.rotation.x = -Math.PI / 2; blob.position.set(0, 0.05, -0.2); car.root.add(blob); car.shadow = blob;
  { // g'ildiraklar yerga tegib turgan joyda quyuq dog' (mashina yerda "turgani" seziladi)
    const cm = new THREE.MeshBasicMaterial({ map: TX.dot(), color: 0x000000, transparent: true, opacity: 0.8, depthWrite: false });
    const cg = new THREE.PlaneGeometry(0.5, 0.95);
    for (const z of [1.38, -1.27]) for (const s of [-1, 1]) { const m = new THREE.Mesh(cg, cm); m.position.set(s * 0.86, -(z + 0.2), 0.012); m.userData.noCast = true; blob.add(m); }
  }
  car.dirt = 0; car.mudCol = new THREE.Color(0x4a3220);
  scene.add(car.root);
  { // osma: kuzov g'ildiraklarsiz alohida qimirlaydi
    const shell = new THREE.Group(), piv = new Set(car.wheels.map((w) => w.pivot));
    for (const c of [...car.body.children]) if (!piv.has(c)) shell.add(c);
    car.body.add(shell); car.shell = shell;
  }
  setupDamage(car);
  PS = new PSys(scene, 900);
  TRL = new Trails(scene, 4, 650);
  // uchqunlar
  {
    const NP = 160, g = new THREE.BufferGeometry();
    const pos = new Float32Array(NP * 3), colA = new Float32Array(NP * 3);
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(colA, 3));
    const m = new THREE.PointsMaterial({ size: 0.12, map: TX.dot(), transparent: true, depthWrite: false, vertexColors: true, blending: THREE.AdditiveBlending });
    const pts = new THREE.Points(g, m); pts.frustumCulled = false; scene.add(pts);
    sparks = { pts, pos, colA, vel: new Float32Array(NP * 3), life: new Float32Array(NP), n: NP, k: 0 };
    for (let i = 0; i < NP; i++) pos[i * 3 + 1] = -999;
  }
  RC = buildRace({ scene, car, T, hiShadow: () => quality === 'high', VMAX, ACC, G, X, surfacePoint, bump, onRivalHit: (r) => { if (r.car.root.position.distanceTo(st.pos) < 25) sparksAt(r.car.root.position, 10); }, onRivalLand: () => {} });
  RC.me = st;
  EV = buildEvents({ scene, T, R, mats, snd, bridgeU, burstAt, obstacleHit, nearMiss, dropCar, showMsg, shakeNear, focus: (d) => { focusT = Math.max(focusT, d); } });
  baseFog.c.copy(scene.fog.color); ZF.cur.copy(scene.fog.color);
  setupPost();
  applyQuality();
}

function mergeGeoms(list) {
  const pos = [], nrm = [], uv = [], ind = []; let off = 0;
  for (const g of list) {
    const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv;
    for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); nrm.push(n.getX(i), n.getY(i), n.getZ(i)); uv.push(u.getX(i), u.getY(i)); }
    const ix = g.index.array; for (let i = 0; i < ix.length; i++) ind.push(ix[i] + off);
    off += p.count;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ind);
  return g;
}

// --- O'yinchoq mashina: ko'k, oq chiziqli
function blobTex() { // mashina ostidagi yumshoq to'rtburchak soya (chetlari xira, o'rtasi to'q)
  const c = document.createElement('canvas'); c.width = 64; c.height = 128; const x = c.getContext('2d');
  x.filter = 'blur(7px)'; x.fillStyle = '#fff'; x.beginPath(); x.roundRect ? x.roundRect(12, 14, 40, 100, 14) : x.rect(12, 14, 40, 100); x.fill();
  return new THREE.CanvasTexture(c);
}
function makeCar() {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const paint = new THREE.MeshPhysicalMaterial({ color: 0x1f5fd6, metalness: 0.25, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.04 });
  const white = new THREE.MeshPhysicalMaterial({ color: 0xf3f3f0, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.05 });
  const glass = new THREE.MeshPhysicalMaterial({ color: 0x0c1420, metalness: 0.1, roughness: 0.04, clearcoat: 1 });
  const rubber = new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.85 });
  const chrome = new THREE.MeshStandardMaterial({ color: 0xd6d6d6, metalness: 1, roughness: 0.18 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1a1d22, roughness: 0.6 });
  const add = (g, m, x, y, z) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; body.add(o); return o; };
  add(new RoundedBoxGeometry(0.62, 0.22, 1.12, 4, 0.08), paint, 0, 0.24, 0);
  add(new RoundedBoxGeometry(0.66, 0.08, 1.06, 3, 0.035), dark, 0, 0.13, 0);
  const cab = add(new RoundedBoxGeometry(0.5, 0.2, 0.52, 4, 0.08), glass, 0, 0.41, -0.08);
  add(new RoundedBoxGeometry(0.46, 0.05, 0.4, 3, 0.02), paint, 0, 0.515, -0.1);
  void cab;
  // oq chiziqlar
  for (const x of [-0.07, 0.07]) {
    add(new THREE.BoxGeometry(0.06, 0.012, 0.42), white, x, 0.355, 0.33);
    add(new THREE.BoxGeometry(0.06, 0.012, 0.36), white, x, 0.545, -0.1);
    add(new THREE.BoxGeometry(0.06, 0.012, 0.22), white, x, 0.355, -0.46);
  }
  for (const x of [-0.315, 0.315]) add(new THREE.BoxGeometry(0.012, 0.05, 0.8), white, x, 0.24, 0);
  // chiroqlar
  const hl = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff2d0, emissiveIntensity: 5 });
  const tl = new THREE.MeshStandardMaterial({ color: 0x400000, emissive: 0xff1a10, emissiveIntensity: 3 });
  for (const x of [-0.2, 0.2]) { add(new THREE.SphereGeometry(0.045, 12, 8), hl, x, 0.26, 0.56); add(new RoundedBoxGeometry(0.12, 0.04, 0.02, 2, 0.008), tl, x, 0.27, -0.565); }
  add(new RoundedBoxGeometry(0.56, 0.03, 0.12, 2, 0.012), paint, 0, 0.42, -0.5);
  for (const x of [-0.22, 0.22]) add(new THREE.BoxGeometry(0.03, 0.07, 0.05), dark, x, 0.38, -0.5);
  // g'ildiraklar
  const wheels = [];
  const tg = new THREE.CylinderGeometry(0.15, 0.15, 0.13, 24); tg.rotateZ(Math.PI / 2);
  const rg = new THREE.CylinderGeometry(0.09, 0.09, 0.135, 6); rg.rotateZ(Math.PI / 2);
  for (const [x, z, front] of [[-0.33, 0.36, 1], [0.33, 0.36, 1], [-0.33, -0.36, 0], [0.33, -0.36, 0]]) {
    const pivot = new THREE.Group(); pivot.position.set(x, 0.15, z); body.add(pivot);
    const spin = new THREE.Group(); pivot.add(spin);
    const t = new THREE.Mesh(tg, rubber); t.castShadow = true; spin.add(t);
    const r = new THREE.Mesh(rg, chrome); spin.add(r);
    wheels.push({ pivot, spin, front });
  }
  // yer soyasi uchun yumshoq dog'
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.4), new THREE.MeshBasicMaterial({ map: TX.dot(), color: 0x000000, transparent: true, opacity: 0.45, depthWrite: false }));
  sh.rotation.x = -Math.PI / 2; sh.position.y = 0.012; root.add(sh);
  return { root, body, wheels, shadow: sh };
}

function setupPost() {
  composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  bokeh = new BokehPass(scene, camera, { focus: 7, aperture: 0.0016, maxblur: 0.0042 });
  composer.addPass(bokeh);
  bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.32, 0.5, 0.92);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
}

function applyQuality() {
  const hi = quality === 'high';
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, hi ? 1.75 : 1));
  const ms = hi ? 2048 : 1024;
  if (sun.shadow.mapSize.x !== ms) { sun.shadow.mapSize.set(ms, ms); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } }
  if (inst.culms) { inst.culms.count = hi ? inst.culms.userData.max : Math.floor(inst.culms.userData.max * 0.55); inst.leafs.count = hi ? inst.leafs.userData.max : Math.floor(inst.leafs.userData.max * 0.55); inst.grass.count = hi ? inst.grass.userData.max : Math.floor(inst.grass.userData.max * 0.4); inst.leafs.castShadow = hi; }
  if (RC) { for (const r of RC.rivals) r.car.root.traverse((o) => { if (o.isMesh && o !== r.car.shadow && !o.userData.noCast) o.castShadow = hi; }); for (const g of RC.ghosts.values()) g.car.root.traverse((o) => { if (o.isMesh && o !== g.car.shadow && !o.userData.noCast) o.castShadow = hi; }); }
  if (Zn) for (const im of Zn.inst) { im.userData.max = im.userData.max || im.count; im.count = hi ? im.userData.max : Math.floor(im.userData.max * 0.5); }
  scene.fog.density = hi ? 0.016 : 0.021; baseFog.d = scene.fog.density;
  camera.far = hi ? 400 : 160; camera.updateProjectionMatrix();
  $('qbtn').textContent = hi ? 'Sifat: yuqori' : 'Sifat: past';
  resize();
}

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix();
  if (composer) { composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(w, h); }
}
addEventListener('resize', resize);

// ---------------- O'yin holati va fizika ----------------
const G = 9.8, ACC = 9.5, VMAX = 27, BRAKE = 16;
const st = { s: 3, d: 0, v: 0, psi: 0, vlat: 0, air: false, pos: new THREE.Vector3(), vel: new THREE.Vector3(), t: 0, running: false, finished: false, count: 0, steerVis: 0, cam: null, shake: 0, wheelRot: 0, msg: 0 };
const keys = { up: 0, down: 0, left: 0, right: 0 };
const fwd = new THREE.Vector3(), up = new THREE.Vector3(), left = new THREE.Vector3(), tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3(), mat = new THREE.Matrix4();
const qTarget = new THREE.Quaternion(), camPos = new THREE.Vector3(), camLook = new THREE.Vector3(), lookS = new THREE.Vector3();

function frame(i) {
  return { T: tmp.set(T.t[i * 3], T.t[i * 3 + 1], T.t[i * 3 + 2]), B: tmp2.set(T.b[i * 3], T.b[i * 3 + 1], T.b[i * 3 + 2]), U: new THREE.Vector3(T.u[i * 3], T.u[i * 3 + 1], T.u[i * 3 + 2]) };
}
const FR = { p: new THREE.Vector3(), t: new THREE.Vector3(), b: new THREE.Vector3(), u: new THREE.Vector3(), m: 0 };
function surfacePoint(s, d, out) {
  const sf = TR.surface(T, s, d); TR.frameAt(T, s, FR);
  out.copy(FR.p).addScaledVector(FR.b, d).addScaledVector(FR.u, sf.h);
  return sf;
}
function nearestS(pos, s0) {
  let best = 1e9, bs = s0; const i0 = TR.idx(T, s0);
  for (let i = Math.max(0, i0 - 30); i < Math.min(T.N, i0 + 120); i++) { const dx = pos.x - T.p[i * 3], dz = pos.z - T.p[i * 3 + 2], q = dx * dx + dz * dz; if (q < best) { best = q; bs = i * TR.DS; } }
  return bs;
}

function reset(sAt = 3, dAt = 0) {
  Object.assign(st, { s: sAt, d: dAt, v: 0, psi: 0, vlat: 0, air: false, falling: false });
  placeCar(1);
}
function respawn(msg) {
  showMsg(msg, 1.6);
  let cp = st.s > TR.GAP[1] + 40 ? Math.max(TR.GAP[1] + 6, st.s - 25) : st.s > 200 ? 205 : Math.max(3, st.s - 20);
  if (EV) cp = collapseCheckpoint(EV, cp);
  st.s = cp; st.d = 0; st.v = 4; st.psi = 0; st.vlat = 0; st.air = false; st.falling = false;
  placeCar(1);
}

const fx = { boostT: 0, hitCd: 0, inMud: false, wob: 0, wallCd: 0 };
function launch(vy) {
  const i = TR.idx(T, st.s);
  surfacePoint(st.s, st.d, st.pos);
  const Tt = new THREE.Vector3(T.t[i * 3], T.t[i * 3 + 1], T.t[i * 3 + 2]), Bt = new THREE.Vector3(T.b[i * 3], T.b[i * 3 + 1], T.b[i * 3 + 2]);
  st.vel.copy(Tt).multiplyScalar(st.v * Math.cos(st.psi)).addScaledVector(Bt, st.v * Math.sin(st.psi) + st.vlat);
  st.vel.y += vy; st.air = true; st.airT = 0;
}
function hit(msg, slowTo, push, where, amt = 0.15) {
  if (fx.hitCd > 0) return false;
  fx.hitCd = 1.0; st.v = Math.min(st.v, slowTo); st.vlat += push; st.shake = 0.9; burst(1, 18); snd.burst('hit'); showMsg(msg, 1.2);
  if (where) { addDamage(car, where, amt, (R() - 0.5) * 2); sparksAt(st.pos, 22); }
  return true;
}
// d yo'nalishi mashinaning qaysi yoniga to'g'ri keladi (+x = 'right')
function sideOf(dSign) { const lx = tmp.set(1, 0, 0).applyQuaternion(car.root.quaternion); TR.frameAt(T, st.s, FR); return (lx.dot(FR.b) * dSign) > 0 ? 'right' : 'left'; }
function obstacleHit(msg, slowTo, push, fromSide, amt, soft) {
  const where = soft ? null : (Math.abs(push) < 0.5 ? 'front' : sideOf(-fromSide));
  if (hit(msg, slowTo, push, where, amt) && soft) { burst(3, 14); }
}
function nearMiss(msg) { if (!st.running) return; showMsg(msg || 'Arang qutuldingiz!', 1.1); st.shake = Math.max(st.shake, 0.3); snd.burst('whoosh'); }
function shakeNear(s, k) { const dd = Math.abs(st.s - s); if (dd < 25) st.shake = Math.max(st.shake, k * (1 - dd / 25)); }
function dropCar(msg) {
  if (st.air) return;
  surfacePoint(st.s, st.d, st.pos); TR.frameAt(T, st.s, FR);
  st.vel.copy(FR.t).multiplyScalar(st.v * 0.8); st.vel.y = -1.5;
  st.air = true; st.airT = 0; st.falling = true; showMsg(msg, 1.4); burst(2, 20); snd.burst('crack');
}
// mashinalar to'qnashuvi effekti
let bumpCd = 0;
function bump(kind, rel, o) {
  st.shake = Math.max(st.shake, Math.min(0.7, 0.15 + rel * 0.06));
  const mid = tmp2.copy(st.pos).lerp(o.car.root.position, 0.5); mid.y += 0.12;
  sparksAt(mid, Math.min(26, 6 + rel * 3));
  if (bumpCd > 0) return; bumpCd = 0.35;
  snd.burst(rel > 4 ? 'hit' : 'scrape');
  const amt = Math.min(0.12, 0.01 + rel * 0.012);
  if (kind === 'front') addDamage(car, 'front', amt);
  else if (kind === 'sideP' || kind === 'sideN') addDamage(car, sideOf(kind === 'sideP' ? 1 : -1), amt, (o.s - st.s) / 0.3 * 0.5);
}
function obstacles(dt) {
  if (st.air || !X) return;
  fx.hitCd = Math.max(0, fx.hitCd - dt);
  // tezlatgich
  for (const b of X.boosts) { b.cd = Math.max(0, b.cd - dt); if (b.cd === 0 && Math.abs(st.s - b.s) < 0.8 && Math.abs(st.d - b.d) < 0.55) { b.cd = 2; fx.boostT = 1.3; st.v = Math.min(st.v + 7, VMAX + 12); showMsg('TURBO!', 0.9); snd.burst('boost'); burst(5, 24); } }
  // yog'och sakratgichlar
  for (const kc of X.kickers || []) { kc.cd = Math.max(0, kc.cd - dt); if (kc.cd === 0 && st.s > kc.s - 1.0 && st.s < kc.s + 0.2 && Math.abs(st.d - kc.d) < 0.78 && st.v > 4) { kc.cd = 2; launch(Math.min(6.5, 1.8 + st.v * 0.24)); snd.burst('tramp'); showMsg('Sakrash!', 0.9); burst(2, 10); return; } }
  // trampolin
  const tp = X.tramp;
  if (tp && Math.abs(st.s - tp.s) < 0.6 && Math.abs(st.d - tp.d) < 0.65 && st.v > 3) { tp.bounce = 1; launch(5.2); snd.burst('tramp'); showMsg('Trampolin!', 1); return; }
  // aylanuvchi to'siqlar
  for (const sp of X.spinners) {
    if (Math.abs(st.s - sp.s) > 3) continue;
    const th = sp.rot.rotation.y, cx = Math.cos(th), cz = -Math.sin(th);
    const pd = st.d - sp.dp, ps = st.s - sp.s;
    const t = Math.max(-2.6, Math.min(2.6, pd * cx + ps * cz));
    if (Math.hypot(pd - t * cx, ps - t * cz) < 0.34) hit('Urildingiz! Vaqtini topib o\'ting', 4, -Math.sign(sp.dp) * 2, sideOf(Math.sign(sp.dp)), 0.18);
  }
  // g'o'lalar
  for (const lg of X.logs) if (lg.on && Math.abs(st.s - lg.s) < 0.55 && Math.abs(st.d) < 0.8) { st.s = lg.s - 0.56; hit('G\'o\'la! Devor bo\'ylab aylanib o\'ting', 6, (st.d >= 0 ? 1 : -1) * 2.5, 'front', 0.2); }
}
function updateLogs(dt) {
  if (!X) return;
  X.logT -= dt;
  const [L0, L1] = TR.LOGS;
  if (st.running && st.s > L0 - 30 && st.s < L1 - 40 && X.logT <= 0) {
    const free = X.logs.find((l) => !l.on);
    const s0 = Math.max(L0 + 3, st.s + 30);
    if (free && s0 < L1 - 10) { free.on = true; free.s = s0; free.mesh.visible = true; X.logT = 2.4; }
  }
  for (const lg of X.logs) {
    if (!lg.on) continue;
    lg.s += 8.5 * dt; lg.roll += 8.5 * dt / 0.17;
    if (lg.s > L1 - 2 || lg.s < st.s - 40) { lg.on = false; lg.mesh.visible = false; continue; }
    const i = TR.idx(T, lg.s);
    surfacePoint(lg.s, 0, lg.mesh.position); lg.mesh.position.y += 0.17;
    mat.makeBasis(new THREE.Vector3(T.b[i * 3], T.b[i * 3 + 1], T.b[i * 3 + 2]), new THREE.Vector3(T.u[i * 3], T.u[i * 3 + 1], T.u[i * 3 + 2]), new THREE.Vector3(T.t[i * 3], T.t[i * 3 + 1], T.t[i * 3 + 2]));
    lg.mesh.quaternion.setFromRotationMatrix(mat); lg.mesh.rotateX(lg.roll);
  }
}
function step(dt) {
  const gas = st.running && !st.finished ? keys.up : 0;
  const steer = (keys.right - keys.left);
  st.steerVis += (steer - st.steerVis) * Math.min(1, dt * 10);
  if (!st.air) {
    const i = TR.idx(T, st.s), ty = T.type[i];
    const sf = TR.surface(T, st.s, st.d);
    const slopeLong = T.t[i * 3 + 1];
    fx.inMud = ty === 'mud';
    const vmax = VMAX + (fx.boostT > 0 ? 10 : 0);
    let a = gas * ACC * (fx.boostT > 0 ? 1.6 : 1) * (1 - Math.max(0, st.v) / vmax) - G * slopeLong * 0.9 - 0.02 * st.v - 0.0012 * st.v * Math.abs(st.v);
    if (fx.inMud) a -= 0.32 * st.v;
    if (keys.down && !st.finished) { if (st.v > 0.3) a -= BRAKE; else a = -4; }
    if (st.finished) a -= st.v > 0 ? 12 : 0;
    if (Math.abs(sf.slope) > 0.6) a -= 1.5 * Math.sign(st.v);
    st.v += a * dt; if (st.finished && st.v < 0) st.v = 0;
    st.v = Math.max(-5, Math.min(VMAX + 6, st.v));
    // burilish
    const steerRate = 2.2 * Math.min(1, Math.abs(st.v) / 6) * Math.sign(st.v || 1);
    st.psi += steer * steerRate * dt * (1 - 0.5 * sf.m);
    st.psi -= st.psi * dt * (fx.inMud ? 0.25 : 0.8 + 2.5 * sf.m);
    st.psi = Math.max(-0.7, Math.min(0.7, st.psi));
    // ko'ndalang kuchlar: qiyalikdagi og'irlik va markazdan qochma
    const cosS = 1 / Math.sqrt(1 + sf.slope * sf.slope);
    st.vlat += (-G * sf.slope * cosS * 0.95 - st.v * st.v * T.kap[i] * 0.85) * dt;
    st.vlat -= st.vlat * dt * (sf.m > 0.3 ? 0.9 : fx.inMud ? 0.9 : 4.5);
    if (fx.inMud) { fx.wob += dt * 2.3; st.vlat += Math.sin(fx.wob * 1.7) * Math.cos(fx.wob * 0.9) * Math.min(1, st.v / 8) * 2.2 * dt; }
    st.d += (st.v * Math.sin(st.psi) + st.vlat) * dt;
    const dm = TR.dMax(T, st.s);
    { const ex = Math.abs(st.d) - (dm - 0.18); if (ex > 0 && st.vlat * st.d > 0) st.vlat -= Math.sign(st.d) * Math.min(Math.abs(st.vlat), ex * 60 * dt); } // devorga yumshoq yaqinlashish
    if (Math.abs(st.d) > dm) {
      const hit = Math.abs(st.vlat + st.v * Math.sin(st.psi));
      st.d = Math.sign(st.d) * dm;
      if (hit > 3) { st.vlat = -st.vlat * 0.2; st.psi *= 0.4; } else { st.vlat = 0; st.psi *= 0.9; } // kichik tegishda sakramaydi, devor bo'ylab silliq sirpanadi
      if (hit > 4 && fx.wallCd <= 0) { fx.wallCd = 0.6; st.v *= 0.96; st.shake = Math.min(0.5, st.shake + hit * 0.04); burst(1, 6); if (hit > 6) addDamage(car, sideOf(Math.sign(st.d)), 0.012 + hit * 0.003, (R() - 0.5) * 2); snd.burst('scrape'); }
      if (st.v > 7 && (hit > 1.2 || Math.abs(st.psi) > 0.12 && st.psi * st.d > 0)) { st.scrapeT = 0.12; st.scrapeSide = Math.sign(st.d); }
    }
    st.s += st.v * Math.cos(st.psi) * dt;
    if (st.s < 0.5) { st.s = 0.5; st.v = Math.max(0, st.v); }
    if (st.s > TR.END - 1) { st.s = TR.END - 1; st.v = 0; }
    const ni = TR.idx(T, st.s);
    if (T.type[ni] === 'gap') {
      // rampadan uchish
      const pi = TR.idx(T, TR.GAP[0] - 0.5);
      surfacePoint(TR.GAP[0] - 0.5, st.d, st.pos);
      const Tt = new THREE.Vector3(T.t[pi * 3], T.t[pi * 3 + 1], T.t[pi * 3 + 2]);
      const Bt = new THREE.Vector3(T.b[pi * 3], T.b[pi * 3 + 1], T.b[pi * 3 + 2]);
      st.vel.copy(Tt).multiplyScalar(st.v * Math.cos(st.psi)).addScaledVector(Bt, st.v * Math.sin(st.psi) + st.vlat);
      st.air = true; st.airT = 0;
    }
  } else {
    st.airT += dt;
    st.vel.y -= G * dt;
    { // havoda trassa yo'nalishiga yumshoq burilish
      const gi = TR.idx(T, st.s + 4), tx = T.t[gi * 3], tz = T.t[gi * 3 + 2], hv = Math.hypot(st.vel.x, st.vel.z);
      if (hv > 0.5) { const a0 = Math.atan2(st.vel.x, st.vel.z), a1 = Math.atan2(tx, tz); let da = a1 - a0; da = Math.atan2(Math.sin(da), Math.cos(da)); const na = a0 + Math.max(-1, Math.min(1, da)) * Math.min(1, dt * 1.6); st.vel.x = Math.sin(na) * hv; st.vel.z = Math.cos(na) * hv; }
    }
    st.pos.addScaledVector(st.vel, dt);
    st.s = nearestS(st.pos, st.s);
    const i = TR.idx(T, st.s), ty = T.type[i];
    const dx = st.pos.x - T.p[i * 3], dz = st.pos.z - T.p[i * 3 + 2];
    const d = dx * T.b[i * 3] + dz * T.b[i * 3 + 2];
    if (!st.falling && ty !== 'gap' && Math.abs(d) > 0.9) { const pull = (Math.abs(d) - 0.9) * Math.sign(d) * Math.min(1, dt * 4); st.pos.x -= T.b[i * 3] * pull; st.pos.z -= T.b[i * 3 + 2] * pull; }
    if (!st.falling && ty !== 'gap' && Math.abs(d) < TR.dMax(T, st.s) + 0.6) {
      const sp = new THREE.Vector3(); surfacePoint(st.s, d, sp);
      if (st.pos.y <= sp.y + 0.02 && st.vel.y < 0) {
        const Tt = new THREE.Vector3(T.t[i * 3], T.t[i * 3 + 1], T.t[i * 3 + 2]), Bt = new THREE.Vector3(T.b[i * 3], T.b[i * 3 + 1], T.b[i * 3 + 2]);
        const vf = st.vel.dot(Tt), vb = st.vel.dot(Bt);
        st.v = vf * 0.92; st.psi = Math.max(-0.4, Math.min(0.4, Math.atan2(vb, Math.max(1, vf)))) * 0.5; st.vlat = 0;
        st.d = Math.max(-TR.dMax(T, st.s), Math.min(TR.dMax(T, st.s), d));
        st.air = false; st.shake = Math.min(1, 0.25 + Math.abs(st.vel.y) * 0.06);
        burst(2, 26); snd.burst('land');
        if (st.airT > 0.6 && st.running) showMsg('Zo\'r sakrash!', 1.1);
      }
    }
    if (st.air) {
      const gy = groundAt(st.pos.x, st.pos.z);
      if (st.pos.y < TR.WATER_Y - 0.2) { burst(3, 40); snd.burst('splash'); respawn('Suvga tushdingiz! Tezroq kelib sakrang'); return; }
      if (st.pos.y < gy && (st.falling || !(ty !== 'gap' && Math.abs(d) < 2))) { burst(2, 30); respawn(st.falling ? 'Ko\'prik qulab tushdi! Tezroq yuring' : 'Yetib bormadingiz! Tezlik kerak'); return; }
      if (st.airT > 5 || (st.falling && st.airT > 2.2)) respawn(st.falling ? 'Ko\'prik qulab tushdi! Tezroq yuring' : 'Qayta urinib ko\'ring');
    }
  }
  fx.boostT = Math.max(0, fx.boostT - dt); fx.wallCd -= dt;
  obstacles(dt);
  if (!st.finished && st.running && st.s >= TR.FINISH) finish();
  if (st.running && !st.finished) st.t += dt;
}

function placeCar(snap) {
  if (!st.air) {
    const sf = surfacePoint(st.s, st.d, st.pos);
    const Tt = FR.t, Bt = FR.b, Ut = FR.u;
    const n2 = 1 / Math.sqrt(1 + sf.slope * sf.slope);
    up.copy(Ut).multiplyScalar(n2).addScaledVector(Bt, -sf.slope * n2).normalize();
    fwd.copy(Tt).multiplyScalar(Math.cos(st.psi)).addScaledVector(Bt, Math.sin(st.psi));
    fwd.addScaledVector(up, -fwd.dot(up)).normalize();
  } else {
    fwd.copy(st.vel).normalize();
    up.set(0, 1, 0); up.addScaledVector(fwd, -fwd.dot(up)).normalize();
  }
  left.crossVectors(up, fwd).normalize();
  mat.makeBasis(left, up, fwd); qTarget.setFromRotationMatrix(mat);
  car.root.position.copy(st.pos);
  if (snap) car.root.quaternion.copy(qTarget); else car.root.quaternion.slerp(qTarget, 1 - Math.exp(-(st.air ? 3.5 : 22) * (st.lastDt || 0.016)));
}

function burstAt(kind, n, at, waterHere) { burst(kind, n, at, waterHere); }
function sparksAt(at, n, dirX = 0, dirZ = 0) {
  const P = sparks; if (!P) return;
  for (let j = 0; j < n; j++) {
    const k = P.k = (P.k + 1) % P.n;
    P.pos[k * 3] = at.x + (R() - 0.5) * 0.15; P.pos[k * 3 + 1] = at.y + 0.06 + R() * 0.08; P.pos[k * 3 + 2] = at.z + (R() - 0.5) * 0.15;
    const a = R() * 6.283, sp = 1.5 + R() * 3.5;
    P.vel[k * 3] = Math.cos(a) * sp + dirX; P.vel[k * 3 + 1] = 0.8 + R() * 2.6; P.vel[k * 3 + 2] = Math.sin(a) * sp + dirZ;
    P.life[k] = 0.25 + R() * 0.3;
    const w = R(); P.colA[k * 3] = 3.2; P.colA[k * 3 + 1] = 1.6 + w * 1.2; P.colA[k * 3 + 2] = 0.35 + w * 0.5;
  }
}
function burst(kind, n, at = st.pos, waterHere = false) {
  const P = particles;
  for (let j = 0; j < n; j++) {
    const k = P.k = (P.k + 1) % P.n;
    P.pos[k * 3] = at.x + (R() - 0.5) * 0.5; P.pos[k * 3 + 1] = (kind === 3 && !waterHere ? TR.WATER_Y : at.y) + 0.05; P.pos[k * 3 + 2] = at.z + (R() - 0.5) * 0.5;
    const sp = kind === 3 ? 4 : kind === 6 ? 1.3 : 1.6;
    P.vel[k * 3] = (R() - 0.5) * sp; P.vel[k * 3 + 1] = R() * (kind === 3 ? 6 : 1.8); P.vel[k * 3 + 2] = (R() - 0.5) * sp;
    P.life[k] = kind === 3 ? 1.4 : kind === 6 ? 0.55 : 0.9;
    if (kind === 6) P.vel[k * 3 + 1] = 0.8 + R() * 1.8;
    if (kind === 4) { P.vel[k * 3 + 1] = 1 + R() * 2.5; P.pos[k * 3 + 1] = at.y + 0.05; }
    const c = kind === 3 || kind === 6 ? [0.8, 0.9, 0.96] : kind === 1 ? [1, 0.8, 0.45] : kind === 4 ? [0.28, 0.19, 0.1] : kind === 5 ? [0.3, 0.9, 1.4] : [0.55, 0.45, 0.32];
    P.colA.set(c, k * 3);
  }
}
function updateParticles(dt) {
  if (sparks) {
    const S = sparks;
    for (let k = 0; k < S.n; k++) {
      if (S.life[k] <= 0) continue;
      S.life[k] -= dt; S.vel[k * 3 + 1] -= 9 * dt;
      S.pos[k * 3] += S.vel[k * 3] * dt; S.pos[k * 3 + 1] += S.vel[k * 3 + 1] * dt; S.pos[k * 3 + 2] += S.vel[k * 3 + 2] * dt;
      const f = Math.max(0, S.life[k] * 3); S.colA[k * 3 + 2] *= 0.97;
      if (S.life[k] <= 0) S.pos[k * 3 + 1] = -999; void f;
    }
    S.pts.geometry.attributes.position.needsUpdate = true; S.pts.geometry.attributes.color.needsUpdate = true;
  }
  const P = particles;
  for (let k = 0; k < P.n; k++) {
    if (P.life[k] <= 0) continue;
    P.life[k] -= dt;
    P.vel[k * 3 + 1] -= 6 * dt;
    P.pos[k * 3] += P.vel[k * 3] * dt; P.pos[k * 3 + 1] += P.vel[k * 3 + 1] * dt; P.pos[k * 3 + 2] += P.vel[k * 3 + 2] * dt;
    if (P.life[k] <= 0) P.pos[k * 3 + 1] = -999;
  }
  P.pts.geometry.attributes.position.needsUpdate = true; P.pts.geometry.attributes.color.needsUpdate = true;
}

function zoneFlash(z) {
  const el = $('zflash'), c = z.fog || [0.9, 0.85, 0.7];
  el.style.transition = 'none'; el.style.background = `radial-gradient(ellipse at 50% 45%, rgba(255,255,255,0) 30%, rgba(${c.map((v) => Math.round(Math.min(1, v * 1.25) * 255)).join(',')},0.85) 100%)`;
  el.style.opacity = '1'; void el.offsetWidth; el.style.transition = 'opacity 1.3s ease-out'; el.style.opacity = '0';
}
// ---- shina izlari, suv favvorasi, loy, chang, qo'nish
const WL = [[0.86, 1.38], [-0.86, 1.38], [0.86, -1.27], [-0.86, -1.27]];
const _wp = new THREE.Vector3(), _sd = new THREE.Vector3(), _fw = new THREE.Vector3();
const TK = { mud: { w: 0.085, c: [0.035, 0.022, 0.012, 0.9], life: 60 }, foam: { w: 0.1, c: [0.9, 0.95, 1, 0.24], life: 1.8 }, skid: { w: 0.075, c: [0.015, 0.015, 0.015, 0.6], life: 18 }, dirt: { w: 0.08, c: [0.1, 0.075, 0.05, 0.22], life: 10 } };
function onWaterAt(s) { return s > TR.GLASS[0] + 8 && s < TR.GLASS[1] - 6; }
function surfaceFx(dt) {
  if (!PS) return;
  const v = Math.abs(st.v), onW = !st.air && onWaterAt(st.s);
  const skid = !st.air && v > 6 && (Math.abs(st.vlat) > 1.3 || (keys.down && v > 8) || Math.abs(st.psi) > 0.24 || fx.hitCd > 0.85);
  const q = car.root.quaternion; _sd.set(1, 0, 0).applyQuaternion(q); _fw.set(0, 0, 1).applyQuaternion(q);
  const zid = TR.zoneAt(st.s).id, dusty = zid === 'meadow' || zid === 'autumn' || zid === 'grove';
  for (let w = 0; w < 4; w++) {
    let kind = null;
    if (!st.air) { if (fx.inMud) kind = TK.mud; else if (onW) kind = TK.foam; else if (skid && w >= 2) kind = TK.skid; else if (dusty && w >= 2 && v > 3) kind = TK.dirt; }
    car.root.localToWorld(_wp.set(WL[w][0], 0.03, WL[w][1])); if (onW) _wp.y = TR.LAKE_Y + 0.008;
    TRL.add(w, _wp, _sd, kind);
  }
  if (onW && v > 1.5) { // orqa g'ildiraklardan suv favvorasi
    const n = Math.min(4, Math.ceil(v / 6));
    for (const xs of [0.86, -0.86]) {
      car.root.localToWorld(_wp.set(xs, 0.04, -1.35)); _wp.y = TR.LAKE_Y + 0.03;
      for (let j = 0; j < n; j++) PS.emit(_wp, _fw.x * v * 0.55 + _sd.x * xs * 1.4 * (0.4 + R()) + (R() - 0.5) * 0.5, 1 + R() * 2 + v * 0.07, _fw.z * v * 0.55 + _sd.z * xs * 1.4 * (0.4 + R()) + (R() - 0.5) * 0.5, { life: 0.5 + R() * 0.45, s0: 0.05, s1: 0.3 + R() * 0.25, a: 0.6, c: [0.86, 0.93, 0.98], g: 7, drag: 1.6 });
    }
    if (R() < 0.8) for (const xs of [0.95, -0.95]) { car.root.localToWorld(_wp.set(xs, 0.03, 1.95)); _wp.y = TR.LAKE_Y + 0.02; PS.emit(_wp, _fw.x * v * 0.82 + _sd.x * xs * 2.4, 0.5 + R() * 0.9, _fw.z * v * 0.82 + _sd.z * xs * 2.4, { life: 0.5, s0: 0.05, s1: 0.28, a: 0.5, c: [0.92, 0.96, 1], g: 5, drag: 2 }); }
  }
  if (!st.air && fx.inMud && v > 2) { // loy bo'laklari va loyqa tuman
    for (const xs of [0.86, -0.86]) {
      car.root.localToWorld(_wp.set(xs, 0.1, -1.3));
      for (let j = 0; j < 2; j++) PS.emit(_wp, _fw.x * v * 0.45 + (R() - 0.5) * 1.6, 1 + R() * 2.8, _fw.z * v * 0.45 + (R() - 0.5) * 1.6, { life: 0.75, s0: 0.035, s1: 0.055, a: 0.95, c: [0.05, 0.032, 0.016], g: 9.8, drag: 0.5 });
      if (R() < 0.35) PS.emit(_wp, _fw.x * v * 0.6, 0.3 + R() * 0.5, _fw.z * v * 0.6, { life: 1.2, s0: 0.12, s1: 0.75, a: 0.2, c: [0.12, 0.09, 0.06], g: -0.2, drag: 1.5 });
    }
  }
  if ((skid || (dusty && v > 14 && R() < 0.25)) && !onW && !fx.inMud && !st.air && R() < 0.6) { // chang
    car.root.localToWorld(_wp.set((R() < 0.5 ? 1 : -1) * 0.86, 0.05, -1.3));
    PS.emit(_wp, _fw.x * v * 0.5, 0.3 + R() * 0.5, _fw.z * v * 0.5, { life: 1.4, s0: 0.12, s1: 1.0, a: skid ? 0.26 : 0.12, c: dusty ? [0.66, 0.6, 0.48] : [0.62, 0.6, 0.58], g: -0.25, drag: 1.8 });
  }
  if (DEC && !st.air && fx.inMud) for (const pd of DEC.puddles) { // ko'lmakdan o'tish
    pd.cd = Math.max(0, pd.cd - dt);
    if (pd.cd === 0 && Math.abs(st.s - pd.s) < pd.r + 0.3 && Math.abs(st.d - pd.d) < pd.r + 0.25 && v > 3) {
      pd.cd = 1.5; snd.burst('splash');
      for (let j = 0; j < 26; j++) { const a = R() * 6.283, sp = 0.8 + R() * 2.2; PS.emit(st.pos, Math.cos(a) * sp + _fw.x * v * 0.35, 1 + R() * 2.5, Math.sin(a) * sp + _fw.z * v * 0.35, { life: 0.7, s0: 0.05, s1: 0.22, a: 0.75, c: [0.12, 0.095, 0.06], g: 9, drag: 1 }); }
      car.dirt = Math.min(1, car.dirt + 0.12);
    }
  }
  if (!st.air && v > 9 && DEC) { const z = TR.zoneAt(st.s).id; if ((z === 'autumn' || z === 'grove' || z === 'meadow') && R() < 0.35) { // barglar ko'tariladi
    const col = z === 'autumn' ? [[0.82, 0.36, 0.12], [0.9, 0.62, 0.16], [0.7, 0.2, 0.08]] : z === 'meadow' ? [[1, 1, 1], [1, 0.72, 0.82], [1, 0.85, 0.3]] : [[0.62, 0.64, 0.3], [0.78, 0.7, 0.36]];
    car.root.localToWorld(_wp.set((R() - 0.5) * 1.8, 0.05, -1.4)); PS.emit(_wp, _fw.x * v * 0.35 + (R() - 0.5) * 2, 0.8 + R() * 1.8, _fw.z * v * 0.35 + (R() - 0.5) * 2, { life: 1.6, s0: 0.05, s1: 0.045, a: 0.95, c: col[Math.floor(R() * col.length)], g: 1.6, drag: 2.2 });
  } }
  if (susp.wasAir && !st.air) { // qo'nish
    const big = Math.min(1, susp.landV / 7);
    if (onWaterAt(st.s)) { snd.burst('splash'); for (let j = 0; j < Math.floor(30 + big * 70); j++) { const a = R() * 6.283, sp = 1 + R() * 3 * big + 1; _wp.copy(st.pos); _wp.y = TR.LAKE_Y + 0.05; PS.emit(_wp, Math.cos(a) * sp + _fw.x * v * 0.3, 1.5 + R() * 4 * big + 1, Math.sin(a) * sp + _fw.z * v * 0.3, { life: 0.8 + R() * 0.5, s0: 0.08, s1: 0.5, a: 0.62, c: [0.88, 0.94, 1], g: 9, drag: 1 }); } }
    else for (let j = 0; j < Math.floor(10 + big * 26); j++) { const a = R() * 6.283, sp = 0.8 + R() * 2.2 * big; PS.emit(st.pos, Math.cos(a) * sp, 0.3 + R() * 0.8, Math.sin(a) * sp, { life: 1.2, s0: 0.15, s1: 1.0, a: 0.25, c: fx.inMud ? [0.1, 0.07, 0.04] : [0.45, 0.41, 0.35], g: -0.1, drag: 1.6 }); }
  }
  PS.update(dt, innerHeight * renderer.getPixelRatio()); TRL.update(dt);
}
// osma: qo'nishda siqiladi, tezlashganda burni ko'tariladi, burilishda kuzov og'adi
function suspension(dt) {
  if (!car.shell) return;
  const acc = (st.v - susp.vPrev) / Math.max(dt, 1e-3); susp.vPrev = st.v;
  if (st.air) susp.landV = Math.max(0, -st.vel.y);
  if (susp.wasAir && !st.air) susp.vy -= Math.min(2.4, 0.4 + susp.landV * 0.32);
  susp.wasAir = st.air;
  const n = Math.max(1, Math.ceil(dt / 0.008)), h = dt / n;
  for (let j = 0; j < n; j++) { susp.vy += (-160 * susp.y - 13 * susp.vy) * h; susp.y += susp.vy * h; }
  susp.y = Math.max(-0.15, Math.min(0.1, susp.y));
  const rough = !st.air && (fx.inMud || TR.zoneAt(st.s).id === 'temple') ? (Math.sin(clock.elapsedTime * 37) * 0.6 + Math.sin(clock.elapsedTime * 23.3) * 0.4) * Math.min(1, st.v / 12) * 0.012 : 0;
  const pT = st.air ? 0 : Math.max(-0.05, Math.min(0.06, -acc * 0.0042));
  const rT = st.air ? 0 : Math.max(-0.045, Math.min(0.045, -st.steerVis * st.v * 0.0028));
  susp.pitch += (pT - susp.pitch) * Math.min(1, dt * 6); susp.roll += (rT - susp.roll) * Math.min(1, dt * 6);
  car.shell.position.y = susp.y + rough; car.shell.rotation.x = susp.pitch; car.shell.rotation.z = susp.roll;
}
// zonalar orasida osmon, quyosh, tuman, yorug'lik va ekspozitsiyani silliq almashtirish
const ZL = { sunI: 4.2, hemiI: 0.18, envI: 0.42, exp: 1.12, dir: new THREE.Vector3(-34, 46, -38).normalize(), env: null };
function zoneBlend(dt, snap) {
  const zw = TR.zoneW(st.s, 14); ZF.c.setRGB(0, 0, 0); ZF.sun.setRGB(0, 0, 0); let fk = 0, sI = 0, hI = 0, eI = 0, ex = 0;
  const dv = tmp.set(0, 0, 0); let a = -1, b = -1;
  TR.ZONES.forEach((z, k) => {
    const w = zw[k]; if (!w) return;
    ZF.t.copy(z.fog ? ZF.t.setRGB(z.fog[0], z.fog[1], z.fog[2], THREE.SRGBColorSpace) : baseFog.c); ZF.c.r += ZF.t.r * w; ZF.c.g += ZF.t.g * w; ZF.c.b += ZF.t.b * w;
    ZF.t.setHex(z.sun); ZF.sun.r += ZF.t.r * w; ZF.sun.g += ZF.t.g * w; ZF.sun.b += ZF.t.b * w;
    fk += z.fogK * w; sI += z.sunI * w; hI += z.hemiI * w; eI += z.envI * w; ex += z.exp * w;
    const az = z.az * Math.PI / 180, el = z.el * Math.PI / 180; dv.x += Math.cos(el) * Math.cos(az) * w; dv.y += Math.sin(el) * w; dv.z += Math.cos(el) * Math.sin(az) * w;
    if (a < 0 || w > zw[a]) { b = a; a = k; } else if (b < 0 || w > zw[b]) b = k;
  });
  const kk = snap ? 1 : Math.min(1, dt * 2.5);
  ZF.cur.lerp(ZF.c, kk); ZF.k += (fk - ZF.k) * kk;
  ZL.sunI += (sI - ZL.sunI) * kk; ZL.hemiI += (hI - ZL.hemiI) * kk; ZL.envI += (eI - ZL.envI) * kk; ZL.exp += (ex - ZL.exp) * kk;
  ZL.dir.lerp(dv.normalize(), kk).normalize(); SUNV.copy(ZL.dir).multiplyScalar(70);
  sun.color.copy(ZF.sun); sun.intensity = ZL.sunI; hemi.intensity = ZL.hemiI; scene.environmentIntensity = ZL.envI; renderer.toneMappingExposure = ZL.exp;
  scene.fog.color.copy(ZF.cur); scene.fog.density = baseFog.d * ZF.k;
  { const L = Math.min(1, 0.25 + ZL.sunI * 0.11 + ZL.hemiI * 0.6); if (PS) PS.mat.uniforms.uLight.value = L; if (TRL) TRL.mat.uniforms.uLight.value = L; }
  if (SK) {
    const za = TR.ZONES[a], zb = b >= 0 ? TR.ZONES[b] : za, wa = zw[a], wb = b >= 0 ? zw[b] : 0;
    const sa = SK.sk[za.sky], sb = SK.sk[zb.sky], U = SK.mat.uniforms;
    U.tA.value = sa.tex; U.tB.value = sb.tex; U.k.value = wb / (wa + wb || 1);
    U.rotA.value = skyRot(sa, za.az * Math.PI / 180); U.rotB.value = skyRot(sb, zb.az * Math.PI / 180);
    U.tintA.value.setRGB(za.skyTint[0], za.skyTint[1], za.skyTint[2]); U.tintB.value.setRGB(zb.skyTint[0], zb.skyTint[1], zb.skyTint[2]);
    U.iA.value = za.skyI; U.iB.value = zb.skyI;
    if (ZL.env !== sa.env) { ZL.env = sa.env; scene.environment = sa.env; }
  }
}
function updateCamera(dt, snap) {
  fwd.set(0, 0, 1).applyQuaternion(car.root.quaternion);
  const flat = tmp.set(fwd.x, 0, fwd.z).normalize();
  const sp = Math.abs(st.v);
  st.airCam = (st.airCam || 0) + ((st.air ? 1 : 0) - (st.airCam || 0)) * Math.min(1, dt * 3);
  // keng ekran (kompyuter): kamera torroq burchak va biroz yaqinroq, telefon (tik ekran) o'zgarmaydi
  const asp = camera.aspect; let wideK = Math.min(1, Math.max(0, (asp - 1.0) / 0.45)); wideK = wideK * wideK * (3 - 2 * wideK);
  const back = (2.35 + sp * 0.028) * (1 - wideK * 0.04) + focusK * 2.6, hgt = (0.82 + sp * 0.009) * (1 + wideK * 0.12) + st.airCam * 1.4 + focusK * 1.3;
  const lagC = snap ? 0 : (st.air ? 0 : sp / 8 * 0.75); // kamera kechikishini qoplash
  camPos.set(st.pos.x - flat.x * (back - lagC), st.pos.y + hgt, st.pos.z - flat.z * (back - lagC));
  // kamera yer ostiga tushmasin
  const gy = groundAt(camPos.x, camPos.z);
  if (camPos.y < gy + 0.6) camPos.y = gy + 0.6;
  const k = snap ? 1 : 1 - Math.exp(-dt * 8);
  if (!st.cam) st.cam = camPos.clone();
  st.cam.lerp(camPos, k);
  camera.position.copy(st.cam);
  lookS.set(st.pos.x + flat.x * (3.0 - focusK * 2.2), st.pos.y + 0.45 - wideK * 0.22, st.pos.z + flat.z * (3.0 - focusK * 2.2));
  camLook.lerp(lookS, snap ? 1 : 1 - Math.exp(-dt * 8));
  if (st.shake > 0) { camera.position.x += (R() - 0.5) * st.shake * 0.25; camera.position.y += (R() - 0.5) * st.shake * 0.25; st.shake = Math.max(0, st.shake - dt * 2.5); }
  camera.lookAt(camLook);
  { const vT = 56 + Math.min(13, sp * 0.38) + (fx.boostT > 0 ? 6 : 0);
    let f = vT;
    if (wideK > 0) { const hT = (63 + Math.min(14, sp * 0.42) + (fx.boostT > 0 ? 7 : 0)) * Math.PI / 360; const vW = 2 * Math.atan(Math.tan(hT) / asp) * 180 / Math.PI; f = vT + (Math.min(vT, vW) - vT) * wideK; }
    camera.fov = f; camera.updateProjectionMatrix(); }
  if (bokeh) { bokeh.uniforms.focus.value = camera.position.distanceTo(st.pos); bokeh.uniforms.aperture.value = 0.0016 * (1 - wideK * 0.7); }
  // soya kamerasi mashina bilan yursin
  sun.target.position.copy(st.pos).addScaledVector(flat, 9); sun.position.copy(sun.target.position).add(SUNV);
  if (SK) { SK.dome.position.copy(camera.position); SK.dome.scale.setScalar(camera.far * 0.9); SK.mat.uniforms.fogC.value.copy(scene.fog.color); }
}

// ---------------- HUD ----------------
function fmt(t) { const m = Math.floor(t / 60), s = t - m * 60; return `${m}:${s < 10 ? '0' : ''}${s.toFixed(1)}`; }
let msgT = 0;
const msgLog = [];
function showMsg(t, dur = 1.5) { msgLog.push([+(st.rt || 0).toFixed(1), +st.s.toFixed(0), t]); if (msgLog.length > 400) msgLog.shift(); const el = $('msg'); el.textContent = t; el.classList.add('on'); msgT = dur; }

function finish() {
  st.finished = true;
  const t = st.t; st.finishT = t;
  if (mode === 'online' && net) net.send({ t: 'fin', f: t });
  const nb = best == null || t < best;
  if (nb) { best = t; try { localStorage.setItem('bambuk_best', String(t)); } catch (e) {} }
  $('restime').textContent = fmt(t);
  $('resbest').textContent = nb ? 'Yangi eng yaxshi natija!' : `Eng yaxshi natija: ${fmt(best)}`;
  updateResults();
  $('again').textContent = mode === 'online' ? (net && net.host ? 'Yana poyga' : 'Xost qayta boshlaydi') : 'Yana o\'ynash';
  $('again').disabled = mode === 'online' && !(net && net.host);
  setTimeout(() => $('result').classList.add('on'), 900);
  hotSave();
}

function nameOf(o) { return o === st ? 'Siz' : o.name; }
function updateResults() {
  if (!RC) return;
  const L = standings(RC, st), me = L.indexOf(st) + 1;
  $('resplace').textContent = `${me}-o'rin`;
  $('reslist').innerHTML = L.map((o, k) => `<li class="${o === st ? 'me' : ''}"><span>${k + 1}. ${nameOf(o)}</span><b>${o.finishT != null ? fmt(o.finishT) : 'yo\'lda'}</b></li>`).join('');
}
function startRace(opts = {}) {
  if (opts instanceof Event) opts = {};
  snd.init();
  mode = opts.online ? 'online' : 'solo';
  const slot = mode === 'online' && net ? net.slot : 0;
  if (car) { car.mats.paint.color.setHex(SLOT_COLORS[slot % 4]); car.baseColor.copy(car.mats.paint.color); repairCar(car); applyDamage(car); }
  st.finishT = null; st.rt = 0; st.scrapeT = 0;
  if (EV) resetEvents(EV);
  if (TRL) TRL.clear(); if (PS) PS.clear();
  if (RC) { resetRivals(RC, mode === 'online' ? (opts.rivals ?? 3) : 4); for (const g of RC.ghosts.values()) g.finishT = null; }
  if (car) car.dirt = 0; if (X) { X.logs.forEach((l) => { l.on = false; l.mesh.visible = false; }); X.tracks.used = 0; X.tracks.im.count = 0; }
  $('start').classList.remove('on'); $('result').classList.remove('on');
  reset(3 - Math.floor(slot / 2) * 2.6, mode === 'online' ? (slot % 2 ? 0.5 : -0.5) : 0); st.t = 0; st.finished = false; st.running = false; st.cam = null;
  $('online').classList.remove('on');
  let c = 3; showMsg('3', 0.9);
  const iv = setInterval(() => { c--; if (c > 0) showMsg(String(c), 0.9); else { clearInterval(iv); showMsg('Ket!', 0.8); st.running = true; } }, 900);
}

// klaviatura
const KM = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' };
addEventListener('keydown', (e) => { if (KM[e.code]) { keys[KM[e.code]] = 1; e.preventDefault(); } if (e.code === 'KeyR') restart(); });
addEventListener('keyup', (e) => { if (KM[e.code]) keys[KM[e.code]] = 0; });
// sensorli tugmalar
for (const b of document.querySelectorAll('[data-k]')) {
  const k = b.dataset.k;
  const on = (e) => { e.preventDefault(); keys[k] = 1; b.classList.add('p'); try { b.setPointerCapture(e.pointerId); } catch (_) {} };
  const off = (e) => { e.preventDefault(); keys[k] = 0; b.classList.remove('p'); };
  b.addEventListener('pointerdown', on); b.addEventListener('pointerup', off); b.addEventListener('pointercancel', off); b.addEventListener('lostpointercapture', off);
  b.addEventListener('contextmenu', (e) => e.preventDefault());
}
function restart() { if (mode === 'online') { if (net && net.host) net.send({ t: 'start', rivals: rivalsFor() }); else showMsg('Xost qayta boshlaydi', 1.2); } else startRace(); }
$('go').addEventListener('click', () => startRace());
$('again').addEventListener('click', restart);
$('rbtn').addEventListener('click', restart);

// ---------------- Onlayn (sherik bilan) ----------------
function serverUrl() {
  const q = new URLSearchParams(location.search).get('server'); if (q) return q;
  if (window.BAMBUK_ONLINE) return (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws';
  return window.BAMBUK_SERVER || '';
}
function rivalsFor() { const n = net ? net.peers.size + 1 : 1; return Math.max(1, 5 - n); }
function onMsg(t) { $('onmsg').textContent = t; }
function showRoom() {
  $('roombox').hidden = false; $('joinbox').hidden = true; $('mkroom').hidden = true;
  $('roomcode').textContent = net.code;
  const names = [`Siz (${net.slot + 1}-o'yinchi)`].concat([...net.peers.values()].map((p) => `${p.slot + 1}-o'yinchi`));
  $('players').textContent = 'Xonada: ' + names.join(', ');
  $('onstart').hidden = !net.host; $('onwait').hidden = net.host;
}
async function goOnline(kind) {
  const url = serverUrl();
  if (!url) { onMsg(window.BAMBUK_SITE ? 'Onlayn o\'yin alohida sahifada ochiladi.' : 'Onlayn o\'yin uchun server hali ishga tushirilmagan.'); if (window.BAMBUK_SITE) { $('onsite').href = window.BAMBUK_SITE; $('onsite').hidden = false; } return; }
  const code = $('code').value.trim();
  if (kind === 'join' && !/^\d{4}$/.test(code)) { onMsg('Sherigingiz aytgan 4 xonali raqamni kiriting.'); return; }
  onMsg('Serverga ulanmoqda…');
  try {
    if (!net || !net.ws || net.ws.readyState !== 1) { net?.close(); net = new Net(url); wireNet(); await net.connect(); }
    net.send(kind === 'create' ? { t: 'create' } : { t: 'join', code });
  } catch (e) { onMsg('Serverga ulanib bo\'lmadi. Internetni tekshirib, qayta urinib ko\'ring.'); }
}
function wireNet() {
  net.on('room', () => { onMsg(net.host ? 'Xona ochildi. Shu raqamni sherigingizga ayting.' : 'Xonaga qo\'shildingiz. Xost poygani boshlaydi.'); showRoom(); })
    .on('peer', () => { showRoom(); snd.init(); })
    .on('left', (m) => { removeGhost(RC, m.id); showRoom(); if (st.running) showMsg('Sherik chiqib ketdi', 1.2); })
    .on('host', () => { showRoom(); if ($('result').classList.contains('on')) { $('again').disabled = !net.host; $('again').textContent = net.host ? 'Yana poyga' : 'Xost qayta boshlaydi'; } })
    .on('err', (m) => onMsg(m.msg))
    .on('start', (m) => { $('start').classList.remove('on'); startRace({ online: true, rivals: m.rivals }); })
    .on('st', (m) => { if (!RC) return; const p = net.peers.get(m.id); ghostState(ghostFor(RC, m.id, p ? p.slot : 1), m); })
    .on('fin', (m) => { const g = RC && RC.ghosts.get(m.id); if (g) g.finishT = m.f; })
    .on('rv', (m) => { if (!RC || net.host) return; const now = performance.now(); m.l.forEach((a, k) => { const r = RC.rivals[k]; if (r) r.tgt = { s: a[0], d: a[1], v: a[2], f: a[3], at: now }; }); })
    .on('close', () => { if (mode === 'online') showMsg('Aloqa uzildi', 2); onMsg('Aloqa uzildi. Qayta ulaning.'); $('roombox').hidden = true; $('joinbox').hidden = false; $('mkroom').hidden = false; for (const id of [...RC.ghosts.keys()]) removeGhost(RC, id); });
}
$('onl').addEventListener('click', () => { snd.init(); $('start').classList.remove('on'); $('online').classList.add('on'); if (net && net.code) showRoom(); });
$('onback').addEventListener('click', () => { $('online').classList.remove('on'); $('start').classList.add('on'); });
$('mkroom').addEventListener('click', () => goOnline('create'));
$('joinroom').addEventListener('click', () => goOnline('join'));
$('onstart').addEventListener('click', () => { if (net && net.host) net.send({ t: 'start', rivals: rivalsFor() }); });
let netAcc = 0, rvAcc = 0, resAcc = 0;
function netTick(dt) {
  if (mode !== 'online' || !net) return;
  netAcc += dt; rvAcc += dt;
  if (netAcc >= 0.08) {
    netAcc = 0; const p = car.root.position, q = car.root.quaternion;
    net.send({ t: 'st', s: +st.s.toFixed(2), d: +st.d.toFixed(2), v: +st.v.toFixed(2), a: st.air ? 1 : 0, x: +p.x.toFixed(3), y: +p.y.toFixed(3), z: +p.z.toFixed(3), qx: +q.x.toFixed(4), qy: +q.y.toFixed(4), qz: +q.z.toFixed(4), qw: +q.w.toFixed(4), f: st.finishT, dm: car.dmg ? +car.dmg.total.toFixed(2) : 0 });
  }
  if (net.host && rvAcc >= 0.12) { rvAcc = 0; net.send({ t: 'rv', l: RC.rivals.filter((r) => r.active).map((r) => [+r.s.toFixed(2), +r.d.toFixed(2), +r.v.toFixed(2), r.finishT]) }); }
}

// tezlik chiziqlari
const fxc = $('fxc'), fx2 = fxc.getContext('2d'); let slOn = false;
function speedLines() {
  const w = innerWidth, h = innerHeight;
  if (fxc.width !== w || fxc.height !== h) { fxc.width = w; fxc.height = h; }
  const sp = Math.abs(st.v), boost = fx.boostT > 0;
  const k = Math.min(1, Math.max(0, (sp - 19) / 8)) + (boost ? 0.7 : 0);
  if (k <= 0.02 || st.air && !boost) { if (slOn) { fx2.clearRect(0, 0, w, h); slOn = false; } return; }
  slOn = true; fx2.clearRect(0, 0, w, h);
  const cx = w / 2, cy = h * 0.5, D = Math.hypot(w, h) * 0.5, n = Math.floor(8 + k * 30);
  fx2.lineWidth = boost ? 2.2 : 1.4; fx2.strokeStyle = boost ? `rgba(150,230,255,${0.22 + 0.2 * Math.min(1, k)})` : `rgba(255,255,255,${0.12 + 0.18 * Math.min(1, k)})`;
  fx2.beginPath();
  for (let j = 0; j < n; j++) { const a = R() * 6.283, r0 = (0.42 + R() * 0.3) * D, len = (0.06 + R() * 0.16 * Math.min(1.4, k)) * D, c = Math.cos(a), sn = Math.sin(a); fx2.moveTo(cx + c * r0, cy + sn * r0); fx2.lineTo(cx + c * (r0 + len), cy + sn * (r0 + len)); }
  fx2.stroke();
}
$('qbtn').addEventListener('click', () => { quality = quality === 'high' ? 'low' : 'high'; try { localStorage.setItem('bambuk_q', quality); } catch (e) {} applyQuality(); hotSave(); });
$('touchbtn').addEventListener('click', () => document.body.classList.toggle('touch'));
$('sbtn').addEventListener('click', () => { snd.init(); snd.setOn(!snd.on); try { localStorage.setItem('bambuk_snd', snd.on ? '1' : '0'); } catch (e) {} $('sbtn').textContent = snd.on ? 'Ovoz: bor' : 'Ovoz: yo\'q'; });
$('sbtn').textContent = snd.on ? 'Ovoz: bor' : 'Ovoz: yo\'q';
if (matchMedia('(pointer: coarse)').matches) document.body.classList.add('touch');

function hotSave() { window.claude?.hot?.snapshot?.(() => ({ quality, best })); }

// ---------------- Asosiy sikl ----------------
const clock = new THREE.Clock();
let fpsAcc = 0, fpsN = 0, lowWarned = false;
function loop() {
  requestAnimationFrame(loop);
  if (window.__pause) { clock.getDelta(); return; }
  const rdt = Math.min(0.05, clock.getDelta());
  focusT = Math.max(0, focusT - rdt); focusK += ((focusT > 0 ? 1 : 0) - focusK) * Math.min(1, rdt * 5);
  let dt = rdt * (mode === 'solo' && st.running && !st.finished ? 1 - 0.55 * focusK : 1); // yaqin o'tishda sekin harakat
  const sub = 3;
  for (let k = 0; k < sub; k++) step(dt / sub);
  bumpCd -= dt;
  if (st.running) st.rt = (st.rt || 0) + dt;
  if (RC) {
    let leaderS = st.s; for (const g of RC.ghosts.values()) leaderS = Math.max(leaderS, g.s);
    stepRivals(RC, dt, leaderS, st.rt, st.running, mode !== 'online' || !net || net.host);
    if (st.running) collide(RC, st, dt);
    updateGhosts(RC, dt);
  }
  if (EV) updateEvents(EV, dt, st, st.running && !st.finished);
  applyDamage(car);
  st.lastDt = dt; placeCar(false);
  surfaceFx(dt); suspension(dt);
  if (st.air && !st.jumpF && st.airT > 0.22 && st.vel.y > 1.2 && !st.falling) { st.jumpF = true; focusT = Math.max(focusT, 0.85); }
  if (!st.air) st.jumpF = false;
  if (st.scrapeT > 0) { st.scrapeT -= dt; TR.frameAt(T, st.s, FR); tmp.copy(st.pos).addScaledVector(FR.b, st.scrapeSide * 0.3); sparksAt(tmp, 2); }
  netTick(dt);
  car.wheels.forEach((w) => { w.spin.rotation.x += st.v * dt / 0.105; if (w.front) w.pivot.rotation.y = -st.steerVis * 0.4; });
  updateLogs(dt); updateExtras(X, T, dt, clock.elapsedTime, st.s); if (DEC) updateDecor(DEC, dt, clock.elapsedTime, st.s); updateZones(Zn, dt, clock.elapsedTime);
  // loy: sachrash, iz, mashina iflos bo'ladi
  if (fx.inMud && !st.air && Math.abs(st.v) > 2) {
    car.dirt = Math.min(1, car.dirt + dt * 0.35);
  } else car.dirt = Math.max(0, car.dirt - dt * 0.015);
  { const pm = car.mats.paint; pm.color.lerpColors(car.baseColor, car.mudCol, car.dirt * 0.8); pm.roughness = 0.32 + car.dirt * 0.5; pm.clearcoat = 1 - car.dirt * 0.85; car.mats.tyre.color.setRGB(0.009 + car.dirt * 0.06, 0.009 + car.dirt * 0.04, 0.009 + car.dirt * 0.02); }
  // suv osti muhiti
  { const uw = 0;
    st.uw = (st.uw || 0) + (uw - (st.uw || 0)) * Math.min(1, dt * 2);
    // zona bo'yicha tuman va quyosh rangi
    zoneBlend(dt);
    const zn = TR.zoneAt(st.s); if (zn !== ZF.zone) { if (ZF.zone && st.running) { showMsg(zn.name, 1.6); zoneFlash(zn); snd.burst('chime'); } ZF.zone = zn; }
    }
  if (rain) { const w = TR.zoneW(st.s, 14)[5]; rain.visible = w > 0.02; if (rain.visible) { rain.material.opacity = 0.65 * w; rain.position.set(camera.position.x, camera.position.y - 4 - ((clock.elapsedTime * 11) % 2.5), camera.position.z); } }
  if (fx.boostT > 0 && R() < 0.5) burst(5, 1);
  snd.update(st.v, st.running && !st.finished ? keys.up : 0, { running: st.running && !st.finished, air: st.air, inMud: fx.inMud && !st.air, nearWater: (st.s > 230 && st.s < 330) || (st.s > TR.GLASS[0] - 10 && st.s < TR.GLASS[1] + 10) });
  car.shadow.visible = !st.air;
  updateCamera(dt, !st.cam);
  updateParticles(dt);
  if (water) { water.material.normalMap.offset.x -= dt * 0.08; water.material.normalMap.offset.y += dt * 0.02; }
  // HUD
  $('time').textContent = fmt(st.t);
  $('spd').textContent = Math.round(Math.abs(st.v) * 3.6);
  $('prog').style.width = `${Math.min(100, (st.s / TR.FINISH) * 100)}%`;
  if (RC) { resAcc += dt; if (resAcc > 0.25) { resAcc = 0; const L = standings(RC, st); $('place').textContent = `${L.indexOf(st) + 1}/${L.length}`; if ($('result').classList.contains('on')) updateResults(); } }
  speedLines();
  if (msgT > 0) { msgT -= dt; if (msgT <= 0) $('msg').classList.remove('on'); }
  if (st.running && msgT <= 0) { const z = st.s; if (z > TR.MUD[0] - 6 && z < TR.MUD[0]) showMsg('Oldinda loy! Ehtiyot bo\'ling', 0.6); else if (z > TR.GLASS[0] - 6 && z < TR.GLASS[0]) showMsg('Ko\'l ustidan!', 0.8); else if (z > TR.LOGS[0] - 8 && z < TR.LOGS[0]) showMsg('G\'o\'lalar dumalayapti!', 0.8); }
  if (st.running && !st.air && st.s > 212 && st.s < TR.RAMP[0] && msgT <= 0) showMsg(st.v < 13 ? 'Gazni bosing! Oldinda sakrash' : 'Sakrashga tayyor!', 0.5);
  if (quality === 'high') composer.render(dt); else renderer.render(scene, camera);
  // sekin qurilma uchun maslahat
  fpsAcc += dt; fpsN++;
  if (fpsAcc > 4) { const fps = fpsN / fpsAcc; if (fps < 28 && quality === 'high' && !lowWarned) { lowWarned = true; $('qhint').classList.add('on'); setTimeout(() => $('qhint').classList.remove('on'), 6000); } fpsAcc = 0; fpsN = 0; }
}

function boot(data) {
  if (data && data.quality) quality = data.quality;
  if (data && data.best && (!best || data.best < best)) best = data.best;
  build().then(() => {
    reset(3); updateCamera(0, true); camLook.copy(lookS);
    $('loading').classList.remove('on'); $('start').classList.add('on');
    if (best) $('startbest').textContent = `Eng yaxshi natijangiz: ${fmt(best)}`;
    loop();
    window.__ready = true;
  }).catch((e) => { status('Xatolik: ' + e.message); console.error(e); });
}
window.__dbg = { get TRL() { return TRL; }, get PS() { return PS; }, msgLog, setFocus(k) { focusK = k; }, get camera() { return camera; }, renderNow() { if (quality === 'high') composer.render(0.016); else renderer.render(scene, camera); }, addDamage: (w, a, z) => addDamage(car, w, a, z), applyDamage: () => applyDamage(car), get info() { return renderer.info.render; },
  frameNow(snap = true) { if (snap) { st.cam = null; zoneBlend(0, true); } updateCamera(0.016, snap); if (snap) camLook.copy(lookS); camera.lookAt(camLook); updateParticles(0.016); speedLines(); if (quality === 'high') composer.render(0.016); else renderer.render(scene, camera); return renderer.info.render.calls; },
  simAll(sec, fdt = 1 / 60, steerFn) { const out = []; let acc = 0; for (let k = 0; k < sec / fdt; k++) { if (steerFn) steerFn(st, keys); for (let j = 0; j < 3; j++) step(fdt / 3); bumpCd -= fdt; if (st.running) st.rt += fdt; let leaderS = st.s; stepRivals(RC, fdt, leaderS, st.rt, st.running, true); if (st.running) collide(RC, st, fdt); updateEvents(EV, fdt, st, st.running && !st.finished); updateExtras(X, T, fdt, k * fdt, st.s); st.lastDt = fdt; placeCar(false); acc += fdt; if (acc >= 1) { acc = 0; out.push([st.rt.toFixed(0), st.s.toFixed(0), st.v.toFixed(1), standings(RC, st).indexOf(st) + 1, RC.rivals.map((r) => r.s.toFixed(0)).join(','), car.dmg.total.toFixed(2)].join(' ')); } } return out; },
  st, keys, startRace, get RC() { return RC; }, get EV() { return EV; }, get net() { return net; }, sparksAt, get sun() { return sun; }, get car() { return car; }, get X() { return X; }, renderer, scene, get T() { return T; },
  sim(sec, steer) { const out = []; st.running = true; let acc = 0; for (let k = 0; k < sec * 180; k++) { if (steer) keys.left = keys.right = 0, steer(st, keys); step(1 / 180); acc += 1 / 180; if (acc >= 0.5) { acc = 0; out.push([st.s.toFixed(1), st.v.toFixed(1), st.d.toFixed(2), st.air ? 'A' : '', st.t.toFixed(1), st.finished ? 'F' : '', $('msg').textContent].join(' ')); } } return out; },
  frames(n, fdt) { const out = []; st.running = true; keys.up = 1; for (let k = 0; k < n; k++) { for (let j = 0; j < 3; j++) step(fdt / 3); placeCar(false); updateCamera(fdt, false); out.push([car.root.position.x, car.root.position.y, car.root.position.z, camera.position.x, camera.position.y, camera.position.z, st.shake]); } keys.up = 0; return out; },
    tp(s, d = 0, v = 10) { Object.assign(st, { s, d, v, psi: 0, vlat: 0, air: false, uw: 0 }); st.cam = null; placeCar(1); zoneBlend(0, true); updateCamera(0, true); camLook.copy(lookS); },
};
window.claude?.hot?.ready ? window.claude.hot.ready(boot) : boot(window.claude?.hot?.data ?? {});
