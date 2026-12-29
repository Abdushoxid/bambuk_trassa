// Zonalar bo'yicha osmon: bir nechta haqiqiy HDRI osmon (Poly Haven, CC0) gumbaz ichida silliq almashadi
import * as THREE from 'three';
import { EXRLoader } from './lib/jsm/loaders/EXRLoader.js';

function decode(dataUri) {
  const bin = atob(dataUri.split(',')[1]), buf = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
  const exr = new EXRLoader().parse(buf.buffer);
  const t = new THREE.DataTexture(exr.data, exr.width, exr.height, THREE.RGBAFormat, exr.type);
  t.mapping = THREE.EquirectangularReflectionMapping; t.colorSpace = THREE.LinearSRGBColorSpace;
  t.minFilter = THREE.LinearFilter; t.magFilter = THREE.LinearFilter; t.flipY = exr.flipY ?? false; t.wrapS = THREE.RepeatWrapping; t.needsUpdate = true;
  // eng yorug' nuqta (quyosh) azimuti va ufq rangi
  const toF = exr.type === THREE.HalfFloatType ? THREE.DataUtils.fromHalfFloat : (v) => v;
  const d = exr.data, w = exr.width, h = exr.height; let best = -1, bu = 0.5, bv = 0.7;
  for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) { const i = (y * w + x) * 4, L = toF(d[i]) + toF(d[i + 1]) + toF(d[i + 2]); if (L > best) { best = L; bu = x / w; bv = y / h; } }
  let r = 0, g = 0, b = 0, n = 0;
  for (let y = Math.floor(h * 0.44); y < h * 0.54; y++) for (let x = 0; x < w; x += 3) { const i = (y * w + x) * 4; r += toF(d[i]); g += toF(d[i + 1]); b += toF(d[i + 2]); n++; }
  const flip = !(exr.flipY ?? false);
  return { tex: t, sunU: bu, sunV: flip ? bv : 1 - bv, horizon: new THREE.Color(r / n, g / n, b / n) };
}

const VS = `varying vec3 vDir; void main(){ vDir = position; vec4 p = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * p; gl_Position.z = gl_Position.w * 0.9999; }`;
const FS = `
uniform sampler2D tA; uniform sampler2D tB; uniform float k; uniform float rotA; uniform float rotB;
uniform vec3 tintA; uniform vec3 tintB; uniform float iA; uniform float iB; uniform vec3 fogC; uniform float horizonFade;
varying vec3 vDir;
vec3 samp(sampler2D t, vec3 d, float rot) {
  float u = atan(d.z, d.x) / 6.2831853 + 0.5 + rot; float v = asin(clamp(d.y, -1.0, 1.0)) / 3.1415927 + 0.5;
  vec2 uv = vec2(u, v);
  vec3 c = texture2D(t, uv).rgb * 0.4 + texture2D(t, uv + vec2(0.004, 0.0)).rgb * 0.2 + texture2D(t, uv - vec2(0.004, 0.0)).rgb * 0.2 + texture2D(t, uv + vec2(0.0, 0.006)).rgb * 0.2;
  return clamp(c, vec3(0.0), vec3(4.0));
}
void main() {
  vec3 d = normalize(vDir);
  vec3 sky = mix(samp(tA, d, rotA) * tintA * iA, samp(tB, d, rotB) * tintB * iB, k);
  float hz = smoothstep(-0.03, horizonFade, d.y);
  gl_FragColor = vec4(mix(fogC, sky, hz), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export function buildSky(renderer, scene, list) {
  const pm = new THREE.PMREMGenerator(renderer);
  const SK = { sk: {}, pm };
  for (const [name, uri] of Object.entries(list)) {
    const s = decode(uri);
    s.env = pm.fromEquirectangular(s.tex).texture;
    SK.sk[name] = s;
  }
  const first = Object.values(SK.sk)[0];
  const mat = new THREE.ShaderMaterial({
    vertexShader: VS, fragmentShader: FS, side: THREE.BackSide, depthWrite: false, depthTest: true, fog: false,
    uniforms: { tA: { value: first.tex }, tB: { value: first.tex }, k: { value: 0 }, rotA: { value: 0 }, rotB: { value: 0 }, tintA: { value: new THREE.Color(1, 1, 1) }, tintB: { value: new THREE.Color(1, 1, 1) }, iA: { value: 1 }, iB: { value: 1 }, fogC: { value: new THREE.Color() }, horizonFade: { value: 0.18 } },
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), mat);
  dome.frustumCulled = false; dome.renderOrder = -10; scene.add(dome);
  SK.dome = dome; SK.mat = mat;
  return SK;
}

// zona sozlamasidagi quyosh azimutiga mos aylantirish
export function skyRot(s, sunAz) { return s.sunU - 0.5 - sunAz / 6.2831853; }
