// Effektlar: o'lchami va shaffofligi o'zgaradigan zarrachalar hamda shina izlari (lentalar)
import * as THREE from 'three';

// ---- Yumshoq zarrachalar (suv favvorasi, loy bo'laklari, chang)
const PVS = `attribute float aSize; attribute float aAlpha; attribute vec3 aCol; varying float vA; varying vec3 vC;
#include <fog_pars_vertex>
uniform float uScale;
void main(){ vA = aAlpha; vC = aCol; vec4 mvPosition = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mvPosition; gl_PointSize = aSize * uScale / max(0.1, -mvPosition.z);
#include <fog_vertex>
}`;
const PFS = `uniform sampler2D map; uniform float uLight; varying float vA; varying vec3 vC;
#include <fog_pars_fragment>
void main(){ vec4 t = texture2D(map, gl_PointCoord); if (t.a * vA < 0.01) discard; gl_FragColor = vec4(vC * uLight, t.a * vA);
#include <tonemapping_fragment>
#include <colorspace_fragment>
#include <fog_fragment>
}`;

function softDot() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.45, 'rgba(255,255,255,0.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); return t;
}

export class PSys {
  constructor(scene, n, blending = THREE.NormalBlending) {
    this.n = n; this.k = 0;
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(n * 3); this.size = new Float32Array(n); this.alpha = new Float32Array(n); this.col = new Float32Array(n * 3);
    this.vel = new Float32Array(n * 3); this.life = new Float32Array(n); this.life0 = new Float32Array(n); this.s0 = new Float32Array(n); this.s1 = new Float32Array(n); this.a0 = new Float32Array(n); this.grav = new Float32Array(n); this.drag = new Float32Array(n);
    for (let i = 0; i < n; i++) this.pos[i * 3 + 1] = -9999;
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1)); g.setAttribute('aAlpha', new THREE.BufferAttribute(this.alpha, 1)); g.setAttribute('aCol', new THREE.BufferAttribute(this.col, 3));
    this.mat = new THREE.ShaderMaterial({ vertexShader: PVS, fragmentShader: PFS, transparent: true, depthWrite: false, blending, fog: true,
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { map: { value: softDot() }, uScale: { value: 600 }, uLight: { value: 1 } }]) });
    this.pts = new THREE.Points(g, this.mat); this.pts.frustumCulled = false; scene.add(this.pts);
    this.any = false;
  }
  emit(p, vx, vy, vz, o) {
    const k = this.k = (this.k + 1) % this.n;
    this.pos[k * 3] = p.x; this.pos[k * 3 + 1] = p.y; this.pos[k * 3 + 2] = p.z;
    this.vel[k * 3] = vx; this.vel[k * 3 + 1] = vy; this.vel[k * 3 + 2] = vz;
    this.life[k] = this.life0[k] = o.life; this.s0[k] = o.s0; this.s1[k] = o.s1; this.a0[k] = o.a; this.grav[k] = o.g ?? 9.8; this.drag[k] = o.drag ?? 0.5;
    this.col[k * 3] = o.c[0]; this.col[k * 3 + 1] = o.c[1]; this.col[k * 3 + 2] = o.c[2];
    this.size[k] = o.s0; this.alpha[k] = o.a; this.any = true;
  }
  update(dt, viewH) {
    this.mat.uniforms.uScale.value = viewH * 0.9;
    if (!this.any) return; let alive = false;
    for (let k = 0; k < this.n; k++) {
      if (this.life[k] <= 0) continue;
      this.life[k] -= dt; alive = true;
      const f = 1 - this.life[k] / this.life0[k], dr = Math.max(0, 1 - this.drag[k] * dt);
      this.vel[k * 3] *= dr; this.vel[k * 3 + 2] *= dr; this.vel[k * 3 + 1] = this.vel[k * 3 + 1] * dr - this.grav[k] * dt;
      this.pos[k * 3] += this.vel[k * 3] * dt; this.pos[k * 3 + 1] += this.vel[k * 3 + 1] * dt; this.pos[k * 3 + 2] += this.vel[k * 3 + 2] * dt;
      this.size[k] = this.s0[k] + (this.s1[k] - this.s0[k]) * f; this.alpha[k] = this.a0[k] * (1 - f) * Math.min(1, f * 8 + 0.2);
      if (this.life[k] <= 0) { this.pos[k * 3 + 1] = -9999; this.alpha[k] = 0; }
    }
    this.any = alive;
    const a = this.pts.geometry.attributes; a.position.needsUpdate = true; a.aSize.needsUpdate = true; a.aAlpha.needsUpdate = true; a.aCol.needsUpdate = true;
  }
  clear() { for (let k = 0; k < this.n; k++) { this.life[k] = 0; this.pos[k * 3 + 1] = -9999; this.alpha[k] = 0; } this.any = true; }
}

// ---- Shina izlari: har g'ildirak uchun lenta, har bo'lak o'z rangi, tug'ilgan vaqti va umri bilan
const TVS = `attribute float aBorn; attribute float aLife; attribute vec4 aCol; attribute float aU; uniform float uNow; varying vec4 vC; varying float vU; varying float vF;
#include <fog_pars_vertex>
void main(){ vC = aCol; vU = aU; float age = uNow - aBorn; vF = clamp(1.0 - age / aLife, 0.0, 1.0); vec4 mvPosition = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mvPosition;
#include <fog_vertex>
}`;
const TFS = `varying vec4 vC; varying float vU; varying float vF; uniform sampler2D map; uniform float uLight;
#include <fog_pars_fragment>
void main(){ vec4 t = texture2D(map, vec2(vU, 0.5)); float a = vC.a * vF * t.a; if (a < 0.01) discard; gl_FragColor = vec4(vC.rgb * t.rgb * uLight, a);
#include <tonemapping_fragment>
#include <colorspace_fragment>
#include <fog_fragment>
}`;
function treadStrip() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 4; const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 64, 0); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.15, 'rgba(255,255,255,0.9)'); g.addColorStop(0.5, 'rgba(235,235,235,1)'); g.addColorStop(0.85, 'rgba(255,255,255,0.9)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 4);
  x.fillStyle = 'rgba(120,120,120,0.9)'; for (const px of [20, 32, 44]) x.fillRect(px - 1, 0, 2, 4);
  const t = new THREE.CanvasTexture(c); return t;
}
export class Trails {
  constructor(scene, wheels = 2, segs = 700) {
    this.segs = segs; this.ribs = [];
    const map = treadStrip();
    this.mat = new THREE.ShaderMaterial({ vertexShader: TVS, fragmentShader: TFS, transparent: true, depthWrite: false, fog: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uNow: { value: 0 }, map: { value: map }, uLight: { value: 1 } }]) });
    for (let w = 0; w < wheels; w++) {
      const n = segs * 4, g = new THREE.BufferGeometry();
      const pos = new Float32Array(n * 3), born = new Float32Array(n).fill(-1e5), life = new Float32Array(n).fill(1), col = new Float32Array(n * 4), u = new Float32Array(n);
      const idx = new Uint32Array(segs * 6);
      for (let s = 0; s < segs; s++) { const b = s * 4; idx.set([b, b + 2, b + 1, b + 1, b + 2, b + 3], s * 6); u[b] = 0; u[b + 1] = 1; u[b + 2] = 0; u[b + 3] = 1; }
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aBorn', new THREE.BufferAttribute(born, 1)); g.setAttribute('aLife', new THREE.BufferAttribute(life, 1)); g.setAttribute('aCol', new THREE.BufferAttribute(col, 4)); g.setAttribute('aU', new THREE.BufferAttribute(u, 1));
      g.setIndex(new THREE.BufferAttribute(idx, 1));
      const mesh = new THREE.Mesh(g, this.mat); mesh.frustumCulled = false; mesh.renderOrder = 2; scene.add(mesh);
      this.ribs.push({ mesh, pos, born, life, col, k: 0, last: null, lastL: new THREE.Vector3(), lastR: new THREE.Vector3(), dirty: false });
    }
    this.now = 0;
  }
  // p: g'ildirak tegish nuqtasi, side: yon vektor (birlik), kind: {w, c:[r,g,b,a], life} yoki null (iz uziladi)
  add(w, p, side, kind) {
    const R = this.ribs[w];
    if (!kind) { R.last = null; return; }
    const L = new THREE.Vector3().copy(p).addScaledVector(side, -kind.w / 2), Rr = new THREE.Vector3().copy(p).addScaledVector(side, kind.w / 2);
    if (!R.last) { R.last = p.clone(); R.lastL.copy(L); R.lastR.copy(Rr); R.kind = kind; return; }
    if (R.last.distanceToSquared(p) < 0.0036) return; // 6 sm dan keyin yangi bo'lak
    if (R.last.distanceToSquared(p) > 4) { R.last = null; return; }
    const s = R.k = (R.k + 1) % this.segs, b = s * 4;
    R.pos.set([R.lastL.x, R.lastL.y, R.lastL.z, R.lastR.x, R.lastR.y, R.lastR.z, L.x, L.y, L.z, Rr.x, Rr.y, Rr.z], b * 3);
    for (let j = 0; j < 4; j++) { R.born[b + j] = this.now; R.life[b + j] = kind.life; R.col.set(kind.c, (b + j) * 4); }
    R.last.copy(p); R.lastL.copy(L); R.lastR.copy(Rr); R.dirty = true;
  }
  update(dt) {
    this.now += dt; this.mat.uniforms.uNow.value = this.now;
    for (const R of this.ribs) if (R.dirty) { const a = R.mesh.geometry.attributes; a.position.needsUpdate = true; a.aBorn.needsUpdate = true; a.aLife.needsUpdate = true; a.aCol.needsUpdate = true; R.dirty = false; }
  }
  clear() { for (const R of this.ribs) { R.born.fill(-1e5); R.last = null; R.mesh.geometry.attributes.aBorn.needsUpdate = true; } }
}
