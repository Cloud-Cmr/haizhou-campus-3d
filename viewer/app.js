import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { Sky } from 'three/addons/objects/Sky.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { CHARACTER_CATALOG, createCharacterRig, resetCharacterJoints } from './characters.js';

function campusToThree(x, y, z = 0) {
  return new THREE.Vector3(x, z, -y);
}

// DOM Refs
const viewport = document.getElementById('viewport');
const labelsLayer = document.getElementById('labels-layer');
const loadingMask = document.getElementById('loading-mask');
const loadingText = document.getElementById('loading-text');
const progressFill = document.getElementById('progress-fill');
const minimapCanvas = document.getElementById('minimap');
const minimapCtx = minimapCanvas.getContext('2d');
const posXYEl = document.getElementById('pos-xy');
const speedModeEl = document.getElementById('speed-mode');
const altBadgeEl = document.getElementById('alt-badge');
const inspectorEl = document.getElementById('inspector');
const insTitle = document.getElementById('ins-title');
const insMeta = document.getElementById('ins-meta');
const insTags = document.getElementById('ins-tags');
const insSrc = document.getElementById('ins-src');
const keyHintsBar = document.getElementById('key-hints-bar');
const toastEl = document.getElementById('toast');
const escMenu = document.getElementById('esc-menu');
const charModal = document.getElementById('char-modal');
const charGrid = document.getElementById('char-grid');
const btnCharTrigger = document.getElementById('btn-char-trigger');
const slotSkillIco = document.getElementById('slot-skill-ico');
const slotSkillLbl = document.getElementById('slot-skill-lbl');
const snapAudio = document.getElementById('snap-audio');

let activeTool = 'hand'; // 'hand' | 'skill' | 'firework' | 'camera' | 'pov' | 'chars'
let lastSpaceDownMs = 0;
const touchState = { joyX: 0, joyY: 0, up: false, down: false };
const fireworks = [];
const dustBursts = [];

let toastTimer = null;
function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2200);
}

// ---------------------------------------------------------------------------
// Renderer + Dual-Tier Quality (Fast Balanced Default vs Ultra Bloom)
// ---------------------------------------------------------------------------
let ultraQuality = false;

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.91;
viewport.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x8ccfff, 0.00017);

const camera = new THREE.PerspectiveCamera(48, window.innerWidth / window.innerHeight, 0.2, 1800);

// AAA Filmic Post-Processing Pipeline: Render -> Selective Bloom -> ACES Output -> AAA Grading/Sharpen/Vignette!
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(window.innerWidth, window.innerHeight),
  0.14, 0.45, 0.97
);
composer.addPass(bloomPass);
composer.addPass(new OutputPass());

const aaaGradePass = new ShaderPass({
  uniforms: {
    tDiffuse: { value: null },
    uRes: { value: new THREE.Vector2(window.innerWidth, window.innerHeight) },
    uSharpen: { value: 0.24 },
    uVibrance: { value: 0.14 },
    uVignette: { value: 0.15 },
    uWarmth: { value: 1.0 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform vec2 uRes;
    uniform float uSharpen;
    uniform float uVibrance;
    uniform float uVignette;
    uniform float uWarmth;
    varying vec2 vUv;

    void main() {
      vec2 px = 1.0 / max(uRes, vec2(1.0));
      vec3 c  = texture2D(tDiffuse, vUv).rgb;
      vec3 cN = texture2D(tDiffuse, vUv + vec2(0.0, px.y)).rgb;
      vec3 cS = texture2D(tDiffuse, vUv - vec2(0.0, px.y)).rgb;
      vec3 cE = texture2D(tDiffuse, vUv + vec2(px.x, 0.0)).rgb;
      vec3 cW = texture2D(tDiffuse, vUv - vec2(px.x, 0.0)).rgb;

      // Adaptive micro-detail unsharp mask (4K-crisp architectural bricks, foliage & anime eyes without harsh halos)
      vec3 avg = 0.25 * (cN + cS + cE + cW);
      vec3 detail = clamp(c - avg, vec3(-0.08), vec3(0.08));
      vec3 col = clamp(c + detail * uSharpen, 0.0, 1.0);

      // AAA Genshin/UE5 Split-Tone Filmic Grading (luminous cool-blue shadow lift + warm honey-gold highlights)
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      vec3 shadowTint = vec3(-0.010, 0.002, 0.020) * (1.0 - smoothstep(0.0, 0.48, luma));
      vec3 hiTint = vec3(0.016, 0.009, -0.008) * smoothstep(0.45, 1.0, luma) * uWarmth;
      col = clamp(col + shadowTint + hiTint, 0.0, 1.0);

      // Gentle filmic S-curve micro-contrast
      vec3 sCurve = col * col * (3.0 - 2.0 * col);
      col = mix(col, sCurve, 0.14);

      // Smart color vibrance (boosts muted masonry/greens without clipping saturated reds!)
      float mx = max(col.r, max(col.g, col.b));
      float mn = min(col.r, min(col.g, col.b));
      float sat = mx - mn;
      float vibAmt = uVibrance * (1.0 - sat * 0.65);
      col = clamp(mix(vec3(luma), col, 1.0 + vibAmt), 0.0, 1.0);

      // Subtle AAA cinema lens vignette
      vec2 d = vUv - 0.5;
      float vig = 1.0 - dot(d, d) * uVignette * 2.1;
      col *= clamp(vig, 0.78, 1.0);

      gl_FragColor = vec4(col, 1.0);
    }
  `,
});
composer.addPass(aaaGradePass);

// ---------------------------------------------------------------------------
// Genshin Impact-Grade Stylized Sky Dome (Mondstadt Vivid Azure + Painterly Cumulus Clouds!)
// + Physical Sky envScene for Crisp PBR Reflections (PMREM IBL)
// ---------------------------------------------------------------------------
const sky = new Sky();
sky.scale.setScalar(2600);
sky.visible = false; // Replaced by Genshin stylized sky dome below!
scene.add(sky);

const genshinSkyUniforms = {
  uTime: { value: 0.0 },
  uSunDir: { value: new THREE.Vector3(0.5, 0.7, 0.5).normalize() },
  uZenith: { value: new THREE.Color(0x145fd6) },
  uMid: { value: new THREE.Color(0x3ba2f8) },
  uHorizon: { value: new THREE.Color(0xa6e0ff) },
  uSunColor: { value: new THREE.Color(0xfff4d0) },
  uCloudLit: { value: new THREE.Color(0xffffff) },
  uCloudShadow: { value: new THREE.Color(0x7fb4e8) },
  uCloudAmt: { value: 0.58 },
  uSunDisc: { value: 1.0 },
};

const genshinSkyMat = new THREE.ShaderMaterial({
  uniforms: genshinSkyUniforms,
  side: THREE.BackSide,
  depthWrite: false,
  fog: false,
  vertexShader: `
    varying vec3 vDir;
    void main() {
      vDir = normalize(position);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform float uTime;
    uniform vec3 uSunDir;
    uniform vec3 uZenith;
    uniform vec3 uMid;
    uniform vec3 uHorizon;
    uniform vec3 uSunColor;
    uniform vec3 uCloudLit;
    uniform vec3 uCloudShadow;
    uniform float uCloudAmt;
    uniform float uSunDisc;
    varying vec3 vDir;

    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
    }
    float noise(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      return mix(
        mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
        mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
        f.y
      );
    }
    float fbm(vec2 p) {
      float v = 0.0;
      float a = 0.5;
      mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
      for (int i = 0; i < 5; i++) {
        v += a * noise(p);
        p = rot * p * 2.04;
        a *= 0.5;
      }
      return v;
    }

    void main() {
      vec3 dir = normalize(vDir);
      float h = clamp(dir.y, 0.0, 1.0);

      // Vivid 3-stop Genshin Mondstadt/Liyue stylized sky gradient!
      vec3 skyCol = mix(uHorizon, uMid, smoothstep(0.0, 0.28, h));
      skyCol = mix(skyCol, uZenith, smoothstep(0.24, 0.82, h));

      // Warm sun atmospheric halo & crisp glowing sun disc
      float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
      skyCol += uSunColor * pow(sunDot, 7.0) * 0.28 * uSunDisc;
      skyCol += uSunColor * pow(sunDot, 96.0) * 0.65 * uSunDisc;
      skyCol += uSunColor * smoothstep(0.9982, 0.9994, sunDot) * 1.45 * uSunDisc;

      // Painterly drifting Genshin anime cumulus clouds!
      if (dir.y > 0.02 && uCloudAmt > 0.01) {
        vec2 cUv = dir.xz / (dir.y + 0.20) * 1.15;
        vec2 drift = vec2(uTime * 0.011, uTime * 0.0045);
        float n1 = fbm(cUv + drift);
        float n2 = fbm(cUv * 2.1 - drift * 0.7 + vec2(4.2, 1.7));
        float shape = n1 * 0.74 + n2 * 0.26;
        float coverage = smoothstep(0.49, 0.73, shape);
        // Sculpted Genshin bright sunlit top + cool periwinkle-blue underside!
        float lit = smoothstep(0.42, 0.78, n1 + sunDot * 0.20 + dir.y * 0.14);
        vec3 cloudCol = mix(uCloudShadow, uCloudLit, lit);
        // Warm golden silver-lining near the sun
        cloudCol += uSunColor * pow(sunDot, 5.0) * 0.30 * uSunDisc;
        float horizonFade = smoothstep(0.02, 0.22, dir.y);
        skyCol = mix(skyCol, cloudCol, clamp(coverage * uCloudAmt * horizonFade, 0.0, 0.94));
      }

      gl_FragColor = vec4(skyCol, 1.0);
    }
  `,
});
const genshinSkyDome = new THREE.Mesh(new THREE.SphereGeometry(1750, 48, 32), genshinSkyMat);
scene.add(genshinSkyDome);

// Keep legacy cloudMat stub (hidden) so existing weather code remains 100% compatible
const cloudMat = { opacity: 0.0 };

const pmremGenerator = new THREE.PMREMGenerator(renderer);
pmremGenerator.compileEquirectangularShader();
let currentEnvRT = null;
const envScene = new THREE.Scene();
const envSky = new Sky();
envSky.scale.setScalar(80);
envScene.add(envSky);

// ---------------------------------------------------------------------------
// AAA Multi-Light Rig (Warm Honey Sun + Luminous Sky-Blue & Sunlit Grass GI Bounce!)
// ---------------------------------------------------------------------------
const hemiLight = new THREE.HemisphereLight(0x6ac4ff, 0x829e68, 0.72);
scene.add(hemiLight);

const sunLight = new THREE.DirectionalLight(0xfff3d4, 2.68);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(3072, 3072); // AAA ~1.8cm/texel razor-crisp architectural & hero shadows!
sunLight.shadow.camera.near = 10;
sunLight.shadow.camera.far = 700;
sunLight.shadow.bias = -0.00012;
sunLight.shadow.normalBias = 0.022;
sunLight.shadow.radius = 2.4;
scene.add(sunLight);
scene.add(sunLight.target);

const fillLight = new THREE.DirectionalLight(0x88c8ff, 0.52);
fillLight.position.set(-140, 105, -160);
scene.add(fillLight);

// Luminous Genshin Sun Disc & Golden Halo Sprite + Starfield for Night/Sunset!
const sunHaloTex = (() => {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(128, 128, 6, 128, 128, 124);
  g.addColorStop(0.0, 'rgba(255,254,242,1.0)');
  g.addColorStop(0.16, 'rgba(255,244,198,0.92)');
  g.addColorStop(0.42, 'rgba(255,214,132,0.34)');
  g.addColorStop(0.75, 'rgba(255,190,110,0.08)');
  g.addColorStop(1.0, 'rgba(255,190,110,0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
})();
const sunHaloMat = new THREE.SpriteMaterial({
  map: sunHaloTex,
  color: 0xfff3cc,
  transparent: true,
  opacity: 0.92,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
  fog: false,
});
const sunHaloSprite = new THREE.Sprite(sunHaloMat);
sunHaloSprite.scale.set(150, 150, 1);
scene.add(sunHaloSprite);

// Twinkling Genshin Night Starfield (900 stars across sky hemisphere!)
const starCount = 900;
const starGeo = new THREE.BufferGeometry();
const starPos = new Float32Array(starCount * 3);
for (let i = 0; i < starCount; i++) {
  const th = Math.random() * Math.PI * 2;
  const ph = Math.acos(0.12 + Math.random() * 0.88);
  const rr = 1150;
  starPos[i * 3]     = Math.sin(ph) * Math.cos(th) * rr;
  starPos[i * 3 + 1] = Math.cos(ph) * rr;
  starPos[i * 3 + 2] = Math.sin(ph) * Math.sin(th) * rr;
}
starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
const starMat = new THREE.PointsMaterial({ color: 0xdfeeff, size: 4.5, transparent: true, opacity: 0.0, fog: false, depthWrite: false });
const starPoints = new THREE.Points(starGeo, starMat);
scene.add(starPoints);

// Genshin Living-World Floating Sun-Motes / Drifting Sakura Petals / Night Fireflies!
const moteCount = 360;
const moteGeo = new THREE.BufferGeometry();
const motePos = new Float32Array(moteCount * 3);
const motePhases = new Float32Array(moteCount);
for (let i = 0; i < moteCount; i++) {
  motePos[i * 3]     = (Math.random() - 0.5) * 110;
  motePos[i * 3 + 1] = 0.8 + Math.random() * 18;
  motePos[i * 3 + 2] = (Math.random() - 0.5) * 110;
  motePhases[i] = Math.random() * Math.PI * 2;
}
moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
const moteMat = new THREE.PointsMaterial({
  map: sunHaloTex,
  color: 0xfff0b8,
  size: 0.52,
  transparent: true,
  opacity: 0.72,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
});
const ambientMotes = new THREE.Points(moteGeo, moteMat);
scene.add(ambientMotes);

// Shared shader time uniform for Genshin GPU wind sway & custom GLSL 盛德池 water!
const genshinUniforms = {
  uTime: { value: 0.0 },
  uSunDir: { value: new THREE.Vector3(0.5, 0.7, 0.5).normalize() },
  uSunColor: { value: new THREE.Color(0xfff0cc) },
  uSkyColor: { value: new THREE.Color(0x66c4ff) },
  uWaterDeep: { value: new THREE.Color(0x16788e) },
  uWaterShallow: { value: new THREE.Color(0x4dd0c4) },
};
let genshinWaterMat = null;

function createGenshinWaterMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: genshinUniforms.uTime,
      uSunDir: genshinUniforms.uSunDir,
      uSunColor: genshinUniforms.uSunColor,
      uSkyColor: genshinUniforms.uSkyColor,
      uDeep: genshinUniforms.uWaterDeep,
      uShallow: genshinUniforms.uWaterShallow,
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec3 uSkyColor;
      uniform vec3 uDeep;
      uniform vec3 uShallow;
      varying vec2 vUv;
      varying vec3 vWorldPos;

      float waveHeight(vec2 p, float t) {
        float w = 0.0;
        w += sin(p.x * 1.45 + t * 1.35 + cos(p.y * 0.95 - t * 0.75)) * 0.45;
        w += sin(p.y * 1.85 - t * 1.10 + sin(p.x * 1.20 + t * 0.9)) * 0.35;
        w += cos((p.x + p.y) * 2.6 + t * 1.9) * 0.20;
        return w;
      }

      void main() {
        vec2 p = vWorldPos.xz;
        float t = uTime;
        float h0 = waveHeight(p, t);
        float hx = waveHeight(p + vec2(0.18, 0.0), t);
        float hz = waveHeight(p + vec2(0.0, 0.18), t);
        vec3 N = normalize(vec3((h0 - hx) * 0.45, 1.0, (h0 - hz) * 0.45));
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 L = normalize(uSunDir);

        // Radial distance to elliptical pond shoreline (0 at center, 1 at shore)
        float edgeDist = length((vUv - 0.5) * 2.0);
        float shallowFactor = smoothstep(0.42, 0.98, edgeDist);
        vec3 baseCol = mix(uDeep, uShallow, shallowFactor);

        // Genshin crisp turquoise caustic shimmer bands
        float caustic = smoothstep(0.45, 0.96, 0.5 + 0.5 * sin(p.x * 2.1 + h0 * 3.0 + t * 1.4) * cos(p.y * 2.1 - h0 * 2.4 - t * 1.1));
        baseCol += vec3(0.14, 0.32, 0.30) * caustic * (0.55 + 0.45 * shallowFactor);

        // Fresnel sky reflection
        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.4);
        vec3 col = mix(baseCol, uSkyColor * 1.12, clamp(fresnel * 0.72 + 0.10, 0.0, 0.82));

        // Sparkling Genshin golden sun specular glints!
        vec3 H = normalize(L + V);
        float specSharp = pow(max(dot(N, H), 0.0), 72.0);
        float specBroad = pow(max(dot(N, H), 0.0), 14.0);
        col += uSunColor * (specSharp * 1.85 + specBroad * 0.22);

        // Animated lacy white shoreline foam ripple
        float foamWave = sin(edgeDist * 36.0 - t * 2.6 + h0 * 2.5);
        float shoreFoam = smoothstep(0.84, 0.99, edgeDist) * (0.55 + 0.45 * smoothstep(0.2, 0.85, foamWave));
        col = mix(col, vec3(0.95, 0.99, 1.0), clamp(shoreFoam * 0.78, 0.0, 0.85));

        gl_FragColor = vec4(col, 0.92);
      }
    `,
    transparent: true,
    depthWrite: true,
  });
}

// Local campus point lights for Sunset / Night glow
const nightLightsGroup = new THREE.Group();
const nightLightDefs = [
  { pos: [68, -118, 5.5], color: 0xffc978, intensity: 38, dist: 42 },
  { pos: [71, -19, 6.0], color: 0xffd28a, intensity: 52, dist: 48 },
  { pos: [71, -16, 22.5], color: 0xff4636, intensity: 60, dist: 56 },
  { pos: [63, 30, 4.2], color: 0xffbe66, intensity: 30, dist: 30 },
  { pos: [54, 41, 3.2], color: 0xffc670, intensity: 24, dist: 28 },
  { pos: [-142, -15, 22.0], color: 0xe6f0ff, intensity: 170, dist: 160 },
  { pos: [-12, -13, 6.0], color: 0xffca7a, intensity: 32, dist: 38 },
];
for (const nl of nightLightDefs) {
  const pl = new THREE.PointLight(nl.color, nl.intensity, nl.dist, 1.5);
  pl.position.copy(campusToThree(nl.pos[0], nl.pos[1], nl.pos[2]));
  nightLightsGroup.add(pl);
}
nightLightsGroup.visible = false;
scene.add(nightLightsGroup);

const WEATHERS = [
  {
    key: 'noon', icon: '☀️', label: '原神晴空',
    elev: 38, azim: 142, turb: 1.05, rayleigh: 3.15, mie: 0.0014, mieG: 0.80,
    fog: 0x8ccfff, fogD: 0.00017, sunColor: 0xfff3d4, sunInt: 2.65, hemiInt: 0.72, fillInt: 0.46,
    exposure: 0.91, bloomStr: 0.14, bloomThr: 0.97, envInt: 0.56, cloudOp: 0.72,
    skyZenith: 0x1158d4, skyMid: 0x399ef8, skyHorizon: 0x9eddff, cloudLit: 0xffffff, cloudShadow: 0x7cb0e6, cloudAmt: 0.68, sunDisc: 1.0,
    skyTint: 0x4db5ff, moteCol: 0xfff0b8, moteOp: 0.74, starOp: 0.0, sunHaloOp: 0.0, night: false, snow: false,
  },
  {
    key: 'morning', icon: '🌅', label: '蒙德晨光',
    elev: 19, azim: 112, turb: 2.1, rayleigh: 2.85, mie: 0.0040, mieG: 0.84,
    fog: 0xb4daf8, fogD: 0.00028, sunColor: 0xffe0b2, sunInt: 2.40, hemiInt: 0.68, fillInt: 0.44,
    exposure: 0.93, bloomStr: 0.18, bloomThr: 0.92, envInt: 0.56, cloudOp: 0.66,
    skyZenith: 0x266fe0, skyMid: 0x6db6fa, skyHorizon: 0xffd5ac, cloudLit: 0xfff5e8, cloudShadow: 0x9eb8e2, cloudAmt: 0.62, sunDisc: 1.0,
    skyTint: 0x72bfff, moteCol: 0xffd8e4, moteOp: 0.82, starOp: 0.04, sunHaloOp: 0.0, night: false, snow: false,
  },
  {
    key: 'sunset', icon: '🌇', label: '璃月暮金',
    elev: 8.5, azim: 252, turb: 5.8, rayleigh: 3.3, mie: 0.0095, mieG: 0.88,
    fog: 0xeba472, fogD: 0.00055, sunColor: 0xff9d46, sunInt: 2.85, hemiInt: 0.58, fillInt: 0.40,
    exposure: 0.98, bloomStr: 0.32, bloomThr: 0.84, envInt: 0.62, cloudOp: 0.62,
    skyZenith: 0x20347a, skyMid: 0xc26270, skyHorizon: 0xff9e48, cloudLit: 0xffd8a0, cloudShadow: 0x6e4a7c, cloudAmt: 0.70, sunDisc: 1.15,
    skyTint: 0xffa666, moteCol: 0xffcf78, moteOp: 0.88, starOp: 0.28, sunHaloOp: 0.0, night: true, snow: false,
  },
  {
    key: 'night', icon: '🌙', label: '星空夜景',
    elev: -4, azim: 220, turb: 2.0, rayleigh: 0.35, mie: 0.003, mieG: 0.70,
    fog: 0x0b162c, fogD: 0.00095, sunColor: 0x8ab4f2, sunInt: 0.58, hemiInt: 0.40, fillInt: 0.28,
    exposure: 1.06, bloomStr: 0.62, bloomThr: 0.58, envInt: 0.34, cloudOp: 0.14,
    skyZenith: 0x050c22, skyMid: 0x0f224a, skyHorizon: 0x1b3b6e, cloudLit: 0x3b5888, cloudShadow: 0x101e3a, cloudAmt: 0.25, sunDisc: 0.0,
    skyTint: 0x1c3564, moteCol: 0xffe478, moteOp: 0.95, starOp: 0.94, sunHaloOp: 0.0, night: true, snow: false,
  },
  {
    key: 'snow', icon: '❄️', label: '雪山瑞雪',
    elev: 28, azim: 155, turb: 4.5, rayleigh: 1.45, mie: 0.006, mieG: 0.78,
    fog: 0xbad6ee, fogD: 0.00068, sunColor: 0xf0f6ff, sunInt: 1.82, hemiInt: 0.76, fillInt: 0.44,
    exposure: 0.91, bloomStr: 0.16, bloomThr: 0.94, envInt: 0.54, cloudOp: 0.80,
    skyZenith: 0x3676c2, skyMid: 0x7ab4e6, skyHorizon: 0xd0e8f8, cloudLit: 0xf6fbff, cloudShadow: 0x8fb0d4, cloudAmt: 0.78, sunDisc: 0.65,
    skyTint: 0x9ac6f2, moteCol: 0xffffff, moteOp: 0.55, starOp: 0.0, sunHaloOp: 0.0, night: false, snow: true,
  },
];
let weatherIdx = 0;
let sunDirection = new THREE.Vector3(0.5, 0.7, 0.5).normalize();

// Snow particles
const snowCount = 2200;
const snowGeo = new THREE.BufferGeometry();
const snowPositions = new Float32Array(snowCount * 3);
for (let i = 0; i < snowCount; i++) {
  snowPositions[i * 3] = (Math.random() - 0.5) * 460;
  snowPositions[i * 3 + 1] = Math.random() * 80;
  snowPositions[i * 3 + 2] = (Math.random() - 0.5) * 300;
}
snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPositions, 3));
const snowPoints = new THREE.Points(
  snowGeo,
  new THREE.PointsMaterial({ color: 0xffffff, size: 0.42, transparent: true, opacity: 0.85 })
);
snowPoints.visible = false;
scene.add(snowPoints);

// Georeferenced 480x300m Satellite overlay
const satTex = new THREE.TextureLoader().load('../assets/satellite_ground_480x300m.jpg');
satTex.colorSpace = THREE.SRGBColorSpace;
const satMat = new THREE.MeshBasicMaterial({ map: satTex, transparent: true, opacity: 0.72, depthWrite: false });
const satPlane = new THREE.Mesh(new THREE.PlaneGeometry(480, 300), satMat);
satPlane.rotation.x = -Math.PI / 2;
satPlane.position.set(0, 0.22, 0);
satPlane.visible = false;
scene.add(satPlane);

// ---------------------------------------------------------------------------
// 1:1 Authentic Haizhou High Student Avatar (Exact Uniform from 校服.mp4!)
// Deep Burgundy Zip-Up Jacket (white inner tee peek, white zipper, white circular left-chest badge,
// thin white sleeve piping) + Light Heather-Gray Track Pants (bold burgundy + white outer stripes) + White Sneakers!
// ---------------------------------------------------------------------------
function createStudentAvatar() {
  const root = new THREE.Group();
  const matSkin = new THREE.MeshStandardMaterial({ color: 0xf4ccb0, roughness: 0.62 });
  const matBlush = new THREE.MeshStandardMaterial({ color: 0xe89c8a, roughness: 0.70 });
  const matHair = new THREE.MeshStandardMaterial({ color: 0x1b1e25, roughness: 0.62, metalness: 0.06 });
  const matEye = new THREE.MeshStandardMaterial({ color: 0x12151a, roughness: 0.18, metalness: 0.15 });
  const matBurgundy = new THREE.MeshStandardMaterial({ color: 0x801723, roughness: 0.72 });      // 海高枣红色校服外套
  const matBurgundyDark = new THREE.MeshStandardMaterial({ color: 0x62101a, roughness: 0.78 });  // 枣红罗纹袖口/下摆/领口
  const matWhite = new THREE.MeshStandardMaterial({ color: 0xf7f8fa, roughness: 0.60 });         // 白色内搭/拉链/校徽/侧边细白条
  const matGrayPants = new THREE.MeshStandardMaterial({ color: 0xb0b5bb, roughness: 0.76 });     // 浅花灰色校服运动裤 (校服.mp4!)
  const matShoe = new THREE.MeshStandardMaterial({ color: 0xf4f6f9, roughness: 0.50 });          // 白色运动鞋
  const matSole = new THREE.MeshStandardMaterial({ color: 0xc8cdd4, roughness: 0.80 });          // 浅灰鞋底

  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  // Relaxed Haizhou High deep-burgundy zip-up track jacket (solid burgundy front & back, matching 校服.mp4!)
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.175, 0.32, 10, 20), matBurgundy);
  torso.scale.set(1.16, 1.0, 0.72);
  torso.position.set(0, 1.11, 0);
  torso.castShadow = true;
  bodyGroup.add(torso);

  // Matching burgundy ribbed hem & slightly open front white tee peek + white zipper
  const hem = new THREE.Mesh(new THREE.CylinderGeometry(0.170, 0.172, 0.06, 20), matBurgundyDark);
  hem.scale.set(1.15, 1.0, 0.71);
  hem.position.set(0, 0.88, 0);
  bodyGroup.add(hem);

  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.115, 0.085, 16), matBurgundy);
  collar.position.set(0, 1.40, 0);
  bodyGroup.add(collar);
  const innerTee = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.18, 0.024), matWhite);
  innerTee.position.set(0, 1.33, -0.118);
  bodyGroup.add(innerTee);
  const zipper = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.44, 0.022), matWhite);
  zipper.position.set(0, 1.11, -0.124);
  bodyGroup.add(zipper);

  // Crisp white circular Haizhou High school crest on LEFT chest (校服.mp4 00:04 / 00:14 / 00:24!)
  const crestOuter = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.008, 16), matWhite);
  crestOuter.rotation.x = Math.PI / 2;
  crestOuter.position.set(0.088, 1.25, -0.126);
  bodyGroup.add(crestOuter);
  const crestInner = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.010, 14), matBurgundyDark);
  crestInner.rotation.x = Math.PI / 2;
  crestInner.position.set(0.088, 1.25, -0.127);
  bodyGroup.add(crestInner);

  // Sculpted head + neck + ears + expressive face + layered hairstyle
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.058, 0.11, 14), matSkin);
  neck.position.set(0, 1.44, 0);
  bodyGroup.add(neck);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.60, 0);
  bodyGroup.add(headGroup);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.132, 22, 18), matSkin);
  head.scale.set(0.95, 1.06, 0.98);
  head.castShadow = true;
  headGroup.add(head);

  for (const ex of [-0.124, 0.124]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.026, 10, 10), matSkin);
    ear.scale.set(0.55, 1.15, 0.85);
    ear.position.set(ex, -0.01, 0.01);
    headGroup.add(ear);
  }
  for (const ex of [-0.044, 0.044]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.014, 10, 10), matEye);
    eye.position.set(ex, 0.008, -0.122);
    headGroup.add(eye);
    const gl = new THREE.Mesh(new THREE.SphereGeometry(0.0045, 6, 6), matWhite);
    gl.position.set(ex + 0.004, 0.013, -0.134);
    headGroup.add(gl);
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.007, 0.008), matHair);
    brow.position.set(ex, 0.034, -0.122);
    headGroup.add(brow);
  }
  const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.007, 0.008), matBlush);
  mouth.position.set(0, -0.048, -0.124);
  headGroup.add(mouth);

  const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.142, 20, 16, 0, Math.PI * 2, 0, Math.PI * 0.64), matHair);
  hairCap.scale.set(0.98, 1.04, 1.03);
  hairCap.position.set(0, 0.016, 0.012);
  hairCap.rotation.x = -0.22;
  hairCap.castShadow = true;
  headGroup.add(hairCap);
  for (const [bx, by, bz, rz] of [[-0.045, 0.072, -0.112, 0.28], [0.005, 0.078, -0.118, -0.08], [0.055, 0.068, -0.108, -0.32]]) {
    const bang = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.045, 5, 8), matHair);
    bang.scale.set(1.1, 1.0, 0.55);
    bang.position.set(bx, by, bz);
    bang.rotation.z = rz;
    bang.rotation.x = 0.25;
    headGroup.add(bang);
  }
  const backHair = new THREE.Mesh(new THREE.SphereGeometry(0.128, 16, 12), matHair);
  backHair.scale.set(0.96, 0.95, 0.72);
  backHair.position.set(0, -0.015, 0.056);
  headGroup.add(backHair);

  // Deep burgundy sleeves with crisp thin white piping seam + ribbed burgundy cuffs + hands
  const makeArm = (side) => {
    const pivot = new THREE.Group();
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.056, 0.35, 8, 12), matBurgundy);
    upper.position.y = -0.21;
    upper.castShadow = true;
    pivot.add(upper);
    const piping = new THREE.Mesh(new THREE.BoxGeometry(0.011, 0.36, 0.016), matWhite);
    piping.position.set(side * 0.052, -0.20, 0);
    pivot.add(piping);
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.042, 0.044, 12), matBurgundyDark);
    cuff.position.y = -0.405;
    pivot.add(cuff);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 10), matSkin);
    hand.scale.set(0.88, 1.08, 0.95);
    hand.position.y = -0.455;
    pivot.add(hand);
    return pivot;
  };
  const armL = makeArm(-1);
  armL.position.set(-0.244, 1.34, 0);
  bodyGroup.add(armL);
  const armR = makeArm(1);
  armR.position.set(0.244, 1.34, 0);
  bodyGroup.add(armR);

  // Relaxed Light Heather-Gray Track Pants + Bold Burgundy & Crisp White Outer Side Stripes (校服.mp4!) + White Sneakers
  const makeLeg = (side) => {
    const pivot = new THREE.Group();
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.074, 0.52, 8, 14), matGrayPants);
    leg.position.y = -0.33;
    leg.castShadow = true;
    pivot.add(leg);
    // Bold deep-burgundy outer leg stripe flanked by crisp white trim (exact match to 校服.mp4!)
    const redStripe = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.54, 0.036), matBurgundy);
    redStripe.position.set(side * 0.068, -0.33, 0);
    pivot.add(redStripe);
    const whiteTrimF = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.54, 0.010), matWhite);
    whiteTrimF.position.set(side * 0.067, -0.33, -0.023);
    pivot.add(whiteTrimF);
    const whiteTrimB = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.54, 0.010), matWhite);
    whiteTrimB.position.set(side * 0.067, -0.33, 0.023);
    pivot.add(whiteTrimB);
    const shoeUpper = new THREE.Mesh(new THREE.CapsuleGeometry(0.056, 0.12, 8, 12), matShoe);
    shoeUpper.rotation.x = Math.PI / 2;
    shoeUpper.position.set(0, -0.73, -0.042);
    shoeUpper.castShadow = true;
    pivot.add(shoeUpper);
    const shoeSole = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.028, 0.225), matSole);
    shoeSole.position.set(0, -0.775, -0.042);
    pivot.add(shoeSole);
    return pivot;
  };
  const legL = makeLeg(-1);
  legL.position.set(-0.104, 0.82, 0);
  bodyGroup.add(legL);
  const legR = makeLeg(1);
  legR.position.set(0.104, 0.82, 0);
  bodyGroup.add(legR);

  const shadowDisc = new THREE.Mesh(
    new THREE.CircleGeometry(0.42, 24),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.26, depthWrite: false })
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.03;
  root.add(shadowDisc);

  return { root, bodyGroup, armL, armR, legL, legR, shadowDisc };
}

// ---------------------------------------------------------------------------
// Dynamic 5-Character System (Genshin-Grade 54-Bone Rigged Anime Boy/Girl + Thanos/Naiwa/Doubao!)
// ---------------------------------------------------------------------------
let activeCharId = 'male_student';
let avatar = createCharacterRig(activeCharId);
scene.add(avatar.root);
let charGltfLoader = null;
const realCharCache = new Map(); // charId -> THREE.Group (template)

// Genshin Impact-style luminous Fresnel sunlight rim-light shader enhancer for anime protagonists!
function applyGenshinAnimeRimLight(mat) {
  if (!mat || !mat.isMeshStandardMaterial || mat.userData._genshinRim) return;
  mat.userData._genshinRim = true;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uGenshinSun = genshinUniforms.uSunColor;
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
         uniform vec3 uGenshinSun;`
      )
      .replace(
        '#include <dithering_fragment>',
        `vec3 gViewDir = normalize(vViewPosition);
         float gRim = pow(1.0 - abs(dot(normalize(normal), gViewDir)), 2.8);
         gl_FragColor.rgb += uGenshinSun * gRim * 0.24;
         #include <dithering_fragment>`
      );
  };
  mat.needsUpdate = true;
}

async function loadExternalCharTemplate(charId) {
  if (realCharCache.has(charId)) return realCharCache.get(charId);
  if (!charGltfLoader) return null;
  const map = {
    male_student: '../assets/chars/haizhou_boy_hq.glb',
    female_student: '../assets/chars/haizhou_girl_hq.glb',
    miejianguo: '../assets/chars/thanos.glb',
    naiwa: '../assets/chars/naiwa.glb',
    doubao: '../assets/chars/doubao_head.glb',
  };
  const url = map[charId];
  if (!url) return null;
  try {
    const gltf = await charGltfLoader.loadAsync(url);
    const tpl = gltf.scene;
    tpl.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
        o.frustumCulled = false; // Important for SkinnedMesh animated bones!
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        const converted = [];
        for (const m of mats) {
          if (m.map) m.map.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
          if (m.name && m.name.toLowerCase().includes('stone')) {
            m.emissiveIntensity = 3.2;
          }
          if (charId === 'naiwa' && m.name && m.name.toLowerCase().includes('yellow')) {
            m.vertexColors = true;
            m.roughness = 0.44;
          }
          if (charId === 'male_student' || charId === 'female_student') {
            // VRoid GLBs export KHR_materials_unlit -> Three.js creates MeshBasicMaterial with alphaMode MASK (alphaTest)!
            // Preserve exact VRoid alphaTest cutout (CRITICAL so long coat/skirt template masks cut away cleanly!)
            // and upgrade to luminous Genshin-style NPR MeshStandardMaterial + Fresnel golden rim-light!
            const mn = (m.name || '').toUpperCase();
            const isFaceOrEye = mn.includes('FACE') || mn.includes('EYE') || mn.includes('SKIN') || mn.includes('MOUTH') || mn.includes('BROW');
            const isHair = mn.includes('HAIR');
            const isCloth = mn.includes('CLOTH') || mn.includes('TOPS') || mn.includes('BOTTOMS') || mn.includes('SHOES');
            const isAlphaOverlay = m.transparent || mn.includes('EYELASH') || mn.includes('EYEBROW') || mn.includes('EYELINE') || mn.includes('HIGHLIGHT');
            const alphaCut = m.alphaTest > 0 ? m.alphaTest : ((isCloth || isHair || isAlphaOverlay) ? 0.48 : 0.0);
            const stdMat = new THREE.MeshStandardMaterial({
              name: m.name,
              map: m.map || null,
              color: m.color ? m.color.clone() : new THREE.Color(0xffffff),
              roughness: isHair ? 0.44 : (mn.includes('EYE') ? 0.16 : 0.78),
              metalness: isHair ? 0.05 : 0.01,
              side: THREE.DoubleSide,
              transparent: !!m.transparent,
              alphaTest: alphaCut,
              depthWrite: !m.transparent,
              emissive: new THREE.Color(0xffffff),
              emissiveMap: m.map || null,
              emissiveIntensity: isFaceOrEye ? 0.11 : 0.04,
              envMapIntensity: isHair ? 0.55 : 0.28,
            });
            applyGenshinAnimeRimLight(stdMat);
            converted.push(stdMat);
          } else {
            converted.push(m);
          }
        }
        if (charId === 'male_student' || charId === 'female_student') {
          o.material = Array.isArray(o.material) ? converted : converted[0];
        }
      }
    });
    realCharCache.set(charId, tpl);
    return tpl;
  } catch (err) {
    console.warn(`External GLB fallback for ${charId}:`, err);
    return null;
  }
}

function findVrmBones(root) {
  const byName = {};
  const hairBones = [];
  root.traverse((o) => {
    if (o.isBone || o.name.startsWith('J_Bip_') || o.name.startsWith('J_Sec_')) {
      byName[o.name] = o;
      if (o.name.includes('Hair')) hairBones.push(o);
    }
  });
  return {
    hips: byName['J_Bip_C_Hips'],
    spine: byName['J_Bip_C_Spine'],
    chest: byName['J_Bip_C_Chest'] || byName['J_Bip_C_UpperChest'],
    neck: byName['J_Bip_C_Neck'],
    head: byName['J_Bip_C_Head'],
    lShoulder: byName['J_Bip_L_Shoulder'],
    rShoulder: byName['J_Bip_R_Shoulder'],
    lUpperArm: byName['J_Bip_L_UpperArm'],
    lLowerArm: byName['J_Bip_L_LowerArm'],
    rUpperArm: byName['J_Bip_R_UpperArm'],
    rLowerArm: byName['J_Bip_R_LowerArm'],
    lUpperLeg: byName['J_Bip_L_UpperLeg'],
    lLowerLeg: byName['J_Bip_L_LowerLeg'],
    rUpperLeg: byName['J_Bip_R_UpperLeg'],
    rLowerLeg: byName['J_Bip_R_LowerLeg'],
    lFoot: byName['J_Bip_L_Foot'],
    rFoot: byName['J_Bip_R_Foot'],
    hairBones,
  };
}

// Silky 60fps Anatomically-Exact Genshin-Grade 54-Bone Humanoid Animation Driver!
// Verified VRoid glTF bone axes (identity rest, facing -Z, Left=-X, Right=+X, Up=+Y):
//  - Spine/Chest/Head: -X leans FORWARD, +X tilts head UP
//  - UpperLeg: +X kicks thigh FORWARD, -X extends thigh BACKWARD
//  - LowerLeg (Knee): -X bends shin BACKWARD (anatomically natural!)
//  - Foot: +X toes UP (dorsiflex), -X toes DOWN (plantarflex / pointed in flight!)
//  - UpperArm (order 'XYZ': M = Rx * Ry * Rz): Rz(+1.22 L / -1.22 R) drops arm down to -Y, THEN Rx(+ forward / - back) swings cleanly!
//  - LowerArm (Elbow): L_LowerArm.y < 0 bends LEFT forearm FORWARD; R_LowerArm.y > 0 bends RIGHT forearm FORWARD!
function animateVrmHumanoid(bones, mode, phase, nowSec, isSprint, skillT, isFemale, dt = 0.016, flyInfo = null) {
  if (!bones) return;
  const aFast = 1.0 - Math.exp(-Math.min(dt, 0.06) * 14.0);
  const aMed  = 1.0 - Math.exp(-Math.min(dt, 0.06) * 10.0);
  const aSoft = 1.0 - Math.exp(-Math.min(dt, 0.06) * 7.5);
  const lerpR = (b, x, y, z, a = aFast) => {
    if (!b) return;
    b.rotation.x += (x - b.rotation.x) * a;
    b.rotation.y += (y - b.rotation.y) * a;
    b.rotation.z += (z - b.rotation.z) * a;
  };

  // Hair physics wind sway across all J_Sec_Hair* spring bones!
  const flySpdF = flyInfo ? flyInfo.speedFactor : 0;
  const windStr = mode === 'fly' ? (0.14 + flySpdF * 0.48) : (mode === 'move' ? (isSprint ? 0.34 : 0.14) : 0.04);
  for (let i = 0; i < bones.hairBones.length; i++) {
    const hb = bones.hairBones[i];
    const tx = windStr + Math.sin(nowSec * (3.2 + flySpdF * 4.5) + i * 0.7) * (0.035 + windStr * 0.24);
    const tz = Math.cos(nowSec * 2.5 + i * 0.5) * (0.04 + flySpdF * 0.06);
    hb.rotation.x += (tx - hb.rotation.x) * aMed;
    hb.rotation.z += (tz - hb.rotation.z) * aMed;
  }

  if (mode === 'fly') {
    // Seamless Blend: Weightless Upright Levitation (hover) <-> Aerodynamic Genshin Sky-Flight (cruise/boost)!
    const f = flySpdF;
    const flutter = Math.sin(nowSec * (2.6 + f * 3.8));
    const flutter2 = Math.cos(nowSec * (2.1 + f * 3.0));
    const bank = flyInfo ? flyInfo.bank : 0;

    // Gentle spine arch + chin raised so hero gazes smoothly ahead through the sky!
    lerpR(bones.hips,  0, 0, bank * 0.12, aSoft);
    lerpR(bones.spine, -0.04 - f * 0.10, 0, -bank * 0.08, aSoft);
    lerpR(bones.chest, 0.02 + f * 0.08, 0, -bank * 0.06, aSoft);
    lerpR(bones.head,  0.08 + f * 0.52, -bank * 0.18, -bank * 0.10, aSoft);

    // Arms: buoyant relaxed poise when hovering -> sleek swept-back anime sky-soaring arms (NOT stiff T-pose!) when cruising!
    const armX = 0.06 * (1 - f) + (-0.54) * f + flutter * (0.04 + 0.03 * f);
    const armZ = 1.08 * (1 - f) + 1.04 * f + flutter2 * 0.03;
    lerpR(bones.lShoulder, 0, 0, 0.05 * (1 - f) - 0.04 * f, aSoft);
    lerpR(bones.rShoulder, 0, 0, -0.05 * (1 - f) + 0.04 * f, aSoft);
    lerpR(bones.lUpperArm, armX, -0.08 * f, armZ, aMed);
    lerpR(bones.rUpperArm, armX,  0.08 * f, -armZ, aMed);
    // Natural forward-curved elbows (L negative Y, R positive Y!)
    const elbowFly = 0.32 * (1 - f) + 0.44 * f;
    lerpR(bones.lLowerArm, 0, -elbowFly, 0.04, aMed);
    lerpR(bones.rLowerArm, 0,  elbowFly, -0.04, aMed);

    // Legs: graceful asymmetric air-tuck in hover -> streamlined trailing glide legs at speed!
    const lThighX = 0.34 * (1 - f) + (-0.16) * f + flutter * 0.04;
    const rThighX = -0.06 * (1 - f) + (-0.28) * f - flutter * 0.04;
    const lKneeX  = -0.66 * (1 - f) + (-0.36) * f - flutter2 * 0.05;
    const rKneeX  = -0.22 * (1 - f) + (-0.14) * f + flutter2 * 0.04;
    lerpR(bones.lUpperLeg, lThighX, 0, 0.04, aMed);
    lerpR(bones.rUpperLeg, rThighX, 0, -0.04, aMed);
    lerpR(bones.lLowerLeg, lKneeX, 0, 0, aMed);
    lerpR(bones.rLowerLeg, rKneeX, 0, 0, aMed);
    // Pointed toes trailing in the airflow!
    lerpR(bones.lFoot, -0.40 - f * 0.24, 0, 0, aMed);
    lerpR(bones.rFoot, -0.44 - f * 0.24, 0, 0, aMed);
    return;
  }

  if (mode === 'skill') {
    // Cheerful Genshin Protagonist Wave / Cheer Emote!
    const wv = Math.sin(skillT * 10.5);
    lerpR(bones.hips,  0, 0, 0, aMed);
    lerpR(bones.spine, 0.04, 0, 0, aMed);
    lerpR(bones.chest, 0.02, Math.sin(skillT * 2.5) * 0.07, 0, aMed);
    lerpR(bones.head,  0.04, -0.06, wv * 0.06, aMed);
    lerpR(bones.lShoulder, 0, 0, 0, aMed);
    lerpR(bones.rShoulder, 0, 0, 0, aMed);
    if (isFemale) {
      lerpR(bones.lUpperArm, 0.25, 0, -0.78 + wv * 0.14, aFast);
      lerpR(bones.lLowerArm, 0, -0.55, 0, aFast);
      lerpR(bones.rUpperArm, 0.25, 0,  0.78 - wv * 0.14, aFast);
      lerpR(bones.rLowerArm, 0,  0.55, 0, aFast);
    } else {
      lerpR(bones.lUpperArm, 0.06, 0, 1.22, aFast);
      lerpR(bones.lLowerArm, 0, -0.20, 0, aFast);
      lerpR(bones.rUpperArm, 0.22, 0,  0.86 + wv * 0.18, aFast);
      lerpR(bones.rLowerArm, 0,  0.65 + wv * 0.20, 0, aFast);
    }
    lerpR(bones.lUpperLeg, 0, 0, 0.03, aMed);
    lerpR(bones.rUpperLeg, 0, 0, -0.03, aMed);
    lerpR(bones.lLowerLeg, -0.03, 0, 0, aMed);
    lerpR(bones.rLowerLeg, -0.03, 0, 0, aMed);
    lerpR(bones.lFoot, 0, 0, 0, aMed);
    lerpR(bones.rFoot, 0, 0, 0, aMed);
    return;
  }

  if (mode === 'move') {
    // Anatomically-Exact Genshin Walk & Athletic Sprint Cycle!
    const s = Math.sin(phase);
    const sLag = Math.sin(phase - 0.95); // Natural knee recovery phase lag!
    const sPush = Math.cos(phase);

    const leanSpine = isSprint ? -0.22 : -0.07; // -X = natural FORWARD athletic lean!
    const leanChest = isSprint ? -0.14 : -0.04;
    const headComp  = isSprint ?  0.30 :  0.09; // +X = eyes stay level & forward!
    const twist     = isSprint ?  0.12 :  0.06;

    lerpR(bones.hips,  0,  s * twist, s * (isSprint ? 0.035 : 0.02), aFast);
    lerpR(bones.spine, leanSpine, -s * twist * 0.9, 0, aFast);
    lerpR(bones.chest, leanChest, -s * twist * 1.1, 0, aFast);
    lerpR(bones.head,  headComp,   s * twist * 0.7, 0, aFast);

    // Opposite Arm Swing using clean XYZ order: Rz drops arm cleanly to side, Rx swings strictly forward (+X) & back (-X)!
    const armFwdAmp  = isSprint ? 0.84 : 0.40;
    const armDropZ   = isSprint ? 1.12 : 1.22;
    const lArmX = -s * armFwdAmp + (isSprint ? 0.08 : 0.02);
    const rArmX =  s * armFwdAmp + (isSprint ? 0.08 : 0.02);
    lerpR(bones.lShoulder, 0, -s * (isSprint ? 0.08 : 0.03), 0.02, aFast);
    lerpR(bones.rShoulder, 0,  s * (isSprint ? 0.08 : 0.03), -0.02, aFast);
    lerpR(bones.lUpperArm, lArmX, 0,  armDropZ, aFast);
    lerpR(bones.rUpperArm, rArmX, 0, -armDropZ, aFast);

    // Natural FORWARD elbow bend (L negative Y, R positive Y — athletic 85° pump during sprint, relaxed swing during walk!)
    const baseElb = isSprint ? 1.18 : 0.24;
    const pumpElb = isSprint ? 0.38 : 0.28;
    const lElb = baseElb + Math.max(0, -s) * pumpElb;
    const rElb = baseElb + Math.max(0,  s) * pumpElb;
    lerpR(bones.lLowerArm, 0, -lElb, 0, aFast);
    lerpR(bones.rLowerArm, 0,  rElb, 0, aFast);

    // Full Natural Stride: Thigh drives high forward (+X) and extends cleanly behind (-X)!
    const legFwd = isSprint ? 0.86 : 0.46;
    const legBck = isSprint ? 0.68 : 0.38;
    const lHipX = s >= 0 ? s * legFwd : s * legBck;
    const rHipX = -s >= 0 ? -s * legFwd : -s * legBck;
    lerpR(bones.lUpperLeg, lHipX, 0,  0.02, aFast);
    lerpR(bones.rUpperLeg, rHipX, 0, -0.02, aFast);

    // Realistic Knee Flexion (-X bends shin cleanly BACKWARD during swing recovery, near straight at heel strike!)
    const kneeMax = isSprint ? 1.32 : 0.66;
    const lKnee = Math.max(0.05, Math.max(0, -sLag) * kneeMax + (isSprint ? 0.14 : 0.04));
    const rKnee = Math.max(0.05, Math.max(0,  sLag) * kneeMax + (isSprint ? 0.14 : 0.04));
    lerpR(bones.lLowerLeg, -lKnee, 0, 0, aFast);
    lerpR(bones.rLowerLeg, -rKnee, 0, 0, aFast);

    // Natural Ankle Plantar/Dorsiflexion (push-off toe point & soft heel strike!)
    const footAmp = isSprint ? 0.34 : 0.18;
    lerpR(bones.lFoot, -Math.max(0, -s) * footAmp + Math.max(0, sPush) * 0.12, 0, 0, aFast);
    lerpR(bones.rFoot, -Math.max(0,  s) * footAmp + Math.max(0, -sPush) * 0.12, 0, 0, aFast);
    return;
  }

  // Graceful Relaxed Genshin Standing Idle (gentle breathing, soft natural elbow bend, subtle head micro-look!)
  const breath = Math.sin(nowSec * 2.0);
  lerpR(bones.hips,  0, 0, Math.sin(nowSec * 0.85) * 0.014, aMed);
  lerpR(bones.spine, -0.02 + breath * 0.014, 0, 0, aMed);
  lerpR(bones.chest, breath * 0.018, 0, 0, aMed);
  lerpR(bones.head,  0.02 + Math.sin(nowSec * 0.8) * 0.025, Math.sin(nowSec * 0.55) * 0.075, 0, aSoft);
  lerpR(bones.lShoulder, 0, 0, 0.02, aMed);
  lerpR(bones.rShoulder, 0, 0, -0.02, aMed);
  lerpR(bones.lUpperArm, 0.04, 0,  1.25 + breath * 0.02, aMed);
  lerpR(bones.rUpperArm, 0.04, 0, -1.25 - breath * 0.02, aMed);
  lerpR(bones.lLowerArm, 0, -0.18, 0, aMed);
  lerpR(bones.rLowerArm, 0,  0.18, 0, aMed);
  lerpR(bones.lUpperLeg, 0.01, 0,  0.028, aMed);
  lerpR(bones.rUpperLeg, 0.01, 0, -0.028, aMed);
  lerpR(bones.lLowerLeg, -0.03, 0, 0, aMed);
  lerpR(bones.rLowerLeg, -0.03, 0, 0, aMed);
  lerpR(bones.lFoot, 0, 0, 0, aMed);
  lerpR(bones.rFoot, 0, 0, 0, aMed);
}

function attachRealGlbToAvatar(charId, tpl) {
  if (!tpl) return;
  const isSkinned = (charId === 'male_student' || charId === 'female_student');
  const model = isSkinned ? SkeletonUtils.clone(tpl) : tpl.clone(true);

  if (isSkinned) {
    // Full 54-Bone Rigged Genshin-Grade Anime Student in 1:1 Haizhou High Burgundy Uniform!
    avatar.bodyGroup.clear();
    // Hide any stray glTF bone-shape helper meshes (Cube / Icosphere) & plant shoe soles flush at y = 0!
    model.traverse((o) => {
      if (o.isMesh && (o.name === 'Cube' || o.name.includes('Icosphere') || o.name.includes('棱角球'))) {
        o.visible = false;
      }
    });
    model.rotation.y = 0;
    avatar.bodyGroup.add(model);
    avatar.isVrmRig = true;
    avatar.isRealGlb = true;
    avatar.realModel = model;
    avatar.camTargetY = 1.18;
    avatar.vrmBones = findVrmBones(model);
    if (avatar.vrmBones.lUpperArm) avatar.vrmBones.lUpperArm.rotation.order = 'XYZ';
    if (avatar.vrmBones.rUpperArm) avatar.vrmBones.rUpperArm.rotation.order = 'XYZ';
    // Snap directly to clean natural standing pose on initial attach!
    animateVrmHumanoid(avatar.vrmBones, 'idle', 0, 0, false, 0, charId === 'female_student', 1.0);
    // Ground shoe soles flush on ground (y = 0) using ToeBase bone world height!
    model.updateMatrixWorld(true);
    let footBone = null;
    model.traverse((o) => {
      if (o.name === 'J_Bip_L_ToeBase' || o.name === 'J_Bip_R_ToeBase') footBone = o;
    });
    if (footBone) {
      const footW = new THREE.Vector3();
      footBone.getWorldPosition(footW);
      const rootW = new THREE.Vector3();
      avatar.bodyGroup.getWorldPosition(rootW);
      const footRelY = footW.y - rootW.y;
      if (Math.abs(footRelY) > 0.04) {
        model.position.y -= (footRelY - 0.03);
      }
    }
  } else if (charId === 'miejianguo') {
    avatar.bodyGroup.clear();
    model.scale.setScalar(1.0);
    model.rotation.y = Math.PI;
    const stoneMats = [];
    model.traverse((o) => {
      if (o.isMesh && o.material) {
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of mats) {
          if (m.name && m.name.toLowerCase().includes('stone')) stoneMats.push(m);
        }
      }
    });
    const gl = new THREE.PointLight(0xffcf60, 0.8, 8.0, 1.5);
    gl.position.set(-0.52, 1.15, -0.25);
    model.add(gl);
    avatar.bodyGroup.add(model);
    avatar.isRealGlb = true;
    avatar.realModel = model;
    avatar.stoneMats = stoneMats;
    avatar.gauntletLight = gl;
  } else if (charId === 'naiwa') {
    avatar.bodyGroup.clear();
    model.rotation.y = Math.PI;
    avatar.bodyGroup.add(model);
    avatar.isRealGlb = true;
    avatar.realModel = model;
  } else if (charId === 'doubao') {
    avatar.headGroup.clear();
    model.traverse((o) => {
      if (o.name && o.name.toLowerCase().includes('closed')) o.visible = false;
    });
    model.rotation.y = Math.PI;
    model.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(model);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);
    const sc = 0.56 / Math.max(size.y, 1e-4);
    const wrap = new THREE.Group();
    model.scale.setScalar(sc);
    model.position.set(-center.x * sc, -box.min.y * sc - 0.39, -center.z * sc);
    wrap.add(model);
    const mEyeW = new THREE.MeshStandardMaterial({ color: 0xfefefe, roughness: 0.25 });
    const mIris = new THREE.MeshStandardMaterial({ color: 0x26120c, roughness: 0.12, metalness: 0.20 });
    const mGlint = new THREE.MeshBasicMaterial({ color: 0xffffff });
    for (const ex of [-0.052, 0.052]) {
      const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.030, 14, 12), mEyeW);
      sclera.scale.set(1.08, 0.92, 0.36);
      sclera.position.set(ex, 0.018, -0.146);
      wrap.add(sclera);
      const iris = new THREE.Mesh(new THREE.SphereGeometry(0.023, 14, 12), mIris);
      iris.scale.set(0.98, 1.06, 0.38);
      iris.position.set(ex, 0.018, -0.154);
      wrap.add(iris);
      const gl1 = new THREE.Mesh(new THREE.SphereGeometry(0.0085, 8, 8), mGlint);
      gl1.position.set(ex - 0.006, 0.027, -0.163);
      wrap.add(gl1);
    }
    avatar.headGroup.add(wrap);
    avatar.isRealHeadGlb = true;
  }
}

const skillState = {
  active: false,
  t: 0,
  duration: 3.6,
  snapped: false,
  kind: '',
};

let worldDestroyed = false;
let snapWave = null; // { active, rewind, radius, origin3, ring, outerRing, dome, nextTreeIdx }
let campusTargets = []; // { obj, dist, vanished, origScale }
let groundTargets = []; // { mat, origColor }
const zeroMatrix = new THREE.Matrix4().makeScale(0, 0, 0);
const tmpDummy = new THREE.Object3D();

function updateCharacterUI() {
  const meta = CHARACTER_CATALOG.find((c) => c.id === activeCharId) || CHARACTER_CATALOG[0];
  btnCharTrigger.textContent = `${meta.icon} 切换角色 · ${meta.name}`;
  if (activeCharId === 'miejianguo' && worldDestroyed) {
    slotSkillIco.textContent = '💚';
    slotSkillLbl.textContent = '复原世界';
  } else {
    slotSkillIco.textContent = meta.skillIcon;
    slotSkillLbl.textContent = meta.skillName;
  }
  document.querySelectorAll('.char-card').forEach((card) => {
    card.classList.toggle('active', card.dataset.charId === activeCharId);
  });
}

function toggleCharModal(force = null) {
  const open = force !== null ? force : !charModal.classList.contains('open');
  if (open) escMenu.classList.remove('open');
  charModal.classList.toggle('open', open);
}

function switchCharacter(charId) {
  const meta = CHARACTER_CATALOG.find((c) => c.id === charId);
  if (!meta) return;
  if (charId === activeCharId) {
    toggleCharModal(false);
    return;
  }
  const prevVis = avatar.root.visible;
  const prevShadow = avatar.shadowDisc.visible;
  scene.remove(avatar.root);

  activeCharId = charId;
  avatar = createCharacterRig(charId);
  avatar.root.position.copy(campusToThree(player.x, player.y, player.z));
  avatar.root.rotation.y = player.yaw;
  avatar.root.visible = prevVis;
  avatar.shadowDisc.visible = prevShadow;
  scene.add(avatar.root);

  skillState.active = false;
  skillState.t = 0;
  updateCharacterUI();
  toggleCharModal(false);
  showToast(`✨ 已切换角色：${meta.icon} ${meta.name}（按 R 释放技能：${meta.skillName}）`);

  const cached = realCharCache.get(charId);
  if (cached) {
    attachRealGlbToAvatar(charId, cached);
  } else {
    loadExternalCharTemplate(charId).then((tpl) => {
      if (tpl && activeCharId === charId) attachRealGlbToAvatar(charId, tpl);
    });
  }
}

function buildCharacterGrid() {
  charGrid.innerHTML = '';
  for (const c of CHARACTER_CATALOG) {
    const card = document.createElement('button');
    card.className = 'char-card' + (c.id === activeCharId ? ' active' : '');
    card.dataset.charId = c.id;
    card.innerHTML = `
      <div>
        <div class="char-badge" style="background:${c.badgeBg}">${c.icon}</div>
        <div class="char-name">${c.name}</div>
        <div class="char-tag">${c.tag}</div>
      </div>
      <div class="char-desc">${c.desc}</div>
      <div class="char-skill-pill">技能 [R]：${c.skillIcon} ${c.skillName}</div>
    `;
    card.addEventListener('click', () => switchCharacter(c.id));
    charGrid.appendChild(card);
  }
  updateCharacterUI();
}

// ---------------------------------------------------------------------------
// Core Simulation State (Walk / Free-Flight / First-Person / Drone)
// ---------------------------------------------------------------------------
let layout = null;
let colliders = [];
let buildingById = new Map();
let labelEntries = [];
let showLabels = true;
let cameraMode = '3p'; // '3p' | 'fly' | '1p' | 'drone'
let pondWaterMat = null;
let instancedTreeParts = [];

const player = {
  x: 68.0,
  y: -104.0,
  z: 0.06,
  vx: 0.0,
  vy: 0.0,
  vz: 0.0,
  yaw: 0.0,
  onGround: true,
  animPhase: 0,
  speed: 0,
};

const camState = {
  yaw: 0.0,
  pitch: 0.13,
  dist: 3.45,
  dynDist: 0.0,
  flyBank: 0.0,
  droneTarget: new THREE.Vector3(10, 4, 10),
  droneYaw: 0.52,
  dronePitch: 0.54,
  droneDist: 235,
};

const keys = new Set();
let isDragging = false;
let lastMouse = { x: 0, y: 0 };
let mouseDownPos = { x: 0, y: 0 };
const raycaster = new THREE.Raycaster();
const camRaycaster = new THREE.Raycaster();
const camRayDir = new THREE.Vector3();
let campusModelGroup = null;
let camBlockMeshes = [];

function resolveCameraSpringArm(target, desiredPos) {
  if (!camBlockMeshes.length) return desiredPos;
  camRayDir.subVectors(desiredPos, target);
  const fullDist = camRayDir.length();
  if (fullDist < 0.4) return desiredPos;
  camRayDir.divideScalar(fullDist);
  camRaycaster.set(target, camRayDir);
  camRaycaster.near = 0.25;
  camRaycaster.far = fullDist;
  const hits = camRaycaster.intersectObjects(camBlockMeshes, false);
  if (hits.length > 0 && hits[0].distance < fullDist) {
    const safeDist = Math.max(0.85, hits[0].distance - 0.35);
    return target.clone().addScaledVector(camRayDir, safeDist);
  }
  return desiredPos;
}

const MODE_HINTS = {
  '3p': [
    ['W A S D', '漫步'], ['Shift', '奔跑'], ['P', '切换角色'],
    ['R', '角色技能'], ['F', '一键起飞'], ['左键拖拽', '环视'],
  ],
  'fly': [
    ['W A S D', '飞行'], ['Space', '爬升'], ['C / Ctrl', '下降'],
    ['Shift', '极速'], ['R', '角色技能'], ['F', '降落'],
  ],
  '1p': [
    ['W A S D', '行走'], ['Shift', '快跑'], ['P', '切换角色'],
    ['R', '角色技能'], ['F / 5', '第一视角起飞'], ['左键拖拽', '环顾'],
  ],
  '1p_fly': [
    ['W A S D', '第一视角飞行'], ['Space / E', '垂直上升'], ['C / Q', '垂直下降'],
    ['Shift', '极速巡航'], ['左键拖拽', '自由转向'], ['F', '降落'],
  ],
  'drone': [
    ['W A S D', '平移视角'], ['Shift', '快速平移'], ['左键拖拽', '旋转俯仰'],
    ['滚轮', '拉近/拉远'], ['P', '切换角色'], ['F', '自由飞行'],
  ],
};

function updateKeyHints() {
  const list = MODE_HINTS[cameraMode] || MODE_HINTS['3p'];
  keyHintsBar.innerHTML = list.map(([k, txt]) => `<span class="hint-chip"><kbd>${k}</kbd> ${txt}</span>`).join('');
}

function updateSkyUniforms(targetSky, w) {
  const u = targetSky.material.uniforms;
  u['turbidity'].value = w.turb;
  u['rayleigh'].value = w.rayleigh;
  u['mieCoefficient'].value = w.mie;
  u['mieDirectionalG'].value = w.mieG;
  const phi = THREE.MathUtils.degToRad(90 - w.elev);
  const theta = THREE.MathUtils.degToRad(w.azim);
  sunDirection.setFromSphericalCoords(1, phi, theta);
  u['sunPosition'].value.copy(sunDirection);
}

function updateShadowFrustum() {
  const isFly = (cameraMode === 'fly' || cameraMode === '1p_fly');
  const d = (cameraMode === 'drone' || (isFly && player.z > 32)) ? 245 : 58;
  sunLight.shadow.camera.left = -d;
  sunLight.shadow.camera.right = d;
  sunLight.shadow.camera.top = d;
  sunLight.shadow.camera.bottom = -d;
  if (d > 200) {
    sunLight.target.position.set(0, 0, 0);
  } else {
    const p3 = campusToThree(player.x, player.y, player.z);
    sunLight.target.position.set(p3.x, 0, p3.z);
  }
  const sunElevDir = sunDirection.clone();
  if (sunElevDir.y < 0.25) sunElevDir.y = 0.45;
  sunElevDir.normalize();
  sunLight.position.copy(sunLight.target.position).addScaledVector(sunElevDir, 280);
  sunLight.shadow.camera.updateProjectionMatrix();
}

function applyWeather(idx) {
  weatherIdx = ((idx % WEATHERS.length) + WEATHERS.length) % WEATHERS.length;
  const w = WEATHERS[weatherIdx];

  sky.visible = false;
  genshinSkyDome.visible = true;
  scene.background = null;
  updateSkyUniforms(envSky, w);
  genshinSkyUniforms.uSunDir.value.copy(sunDirection);
  genshinSkyUniforms.uZenith.value.setHex(w.skyZenith ?? 0x1158d4);
  genshinSkyUniforms.uMid.value.setHex(w.skyMid ?? 0x399ef8);
  genshinSkyUniforms.uHorizon.value.setHex(w.skyHorizon ?? 0x9eddff);
  genshinSkyUniforms.uSunColor.value.setHex(w.sunColor);
  genshinSkyUniforms.uCloudLit.value.setHex(w.cloudLit ?? 0xffffff);
  genshinSkyUniforms.uCloudShadow.value.setHex(w.cloudShadow ?? 0x7cb0e6);
  genshinSkyUniforms.uCloudAmt.value = w.cloudAmt ?? 0.65;
  genshinSkyUniforms.uSunDisc.value = w.sunDisc ?? 1.0;

  cloudMat.opacity = w.cloudOp;
  starMat.opacity = w.starOp || 0.0;
  moteMat.color.setHex(w.moteCol || 0xfff0b8);
  moteMat.opacity = w.moteOp ?? 0.72;
  sunHaloMat.color.setHex(w.sunColor);
  sunHaloMat.opacity = w.sunHaloOp ?? 0.0;
  sunHaloSprite.visible = (w.sunHaloOp ?? 0.0) > 0.02;
  sunHaloSprite.position.copy(sunDirection).multiplyScalar(920);

  genshinUniforms.uSunDir.value.copy(sunDirection);
  genshinUniforms.uSunColor.value.setHex(w.sunColor);
  genshinUniforms.uSkyColor.value.setHex(w.skyTint || 0x5ec2ff);
  if (w.key === 'night') {
    genshinUniforms.uWaterDeep.value.setHex(0x091c34);
    genshinUniforms.uWaterShallow.value.setHex(0x164a6c);
  } else if (w.key === 'sunset') {
    genshinUniforms.uWaterDeep.value.setHex(0x1b4668);
    genshinUniforms.uWaterShallow.value.setHex(0x52888e);
  } else {
    genshinUniforms.uWaterDeep.value.setHex(0x147b94);
    genshinUniforms.uWaterShallow.value.setHex(0x52d4c8);
  }

  updateSkyUniforms(envSky, w);
  if (currentEnvRT) currentEnvRT.dispose();
  currentEnvRT = pmremGenerator.fromScene(envScene, 0.04);
  scene.environment = currentEnvRT.texture;
  scene.environmentIntensity = w.envInt;

  scene.fog.color.setHex(w.fog);
  scene.fog.density = w.fogD;
  sunLight.color.setHex(w.sunColor);
  sunLight.intensity = w.sunInt;
  hemiLight.intensity = w.hemiInt;
  fillLight.intensity = w.fillInt;
  renderer.toneMappingExposure = w.exposure;
  bloomPass.strength = w.bloomStr;
  bloomPass.threshold = w.bloomThr;
  aaaGradePass.uniforms.uWarmth.value = w.key === 'sunset' ? 1.35 : (w.key === 'night' || w.snow ? 0.25 : 1.0);
  snowPoints.visible = w.snow;
  nightLightsGroup.visible = w.night;
  updateShadowFrustum();

  if (campusModelGroup) {
    campusModelGroup.traverse((obj) => {
      if (obj.isMesh && obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          const mn = m.name || '';
          // Save original PBR defaults once so weather switches restore cleanly
          if (m.userData._origRough === undefined) {
            m.userData._origRough = m.roughness;
            m.userData._origColor = m.color ? m.color.clone() : null;
          }
          if (mn.includes('JiyuRoof')) {
            m.emissiveIntensity = w.night ? 2.4 : 0.35;
          } else if (mn.includes('Lantern_Glow') || mn.includes('Floodlight_Glow')) {
            m.emissiveIntensity = w.night ? 3.2 : 0.6;
          } else if (mn.includes('Window_MullionGlass') || mn.includes('Skylight_BlueGreen')) {
            // Warm evening self-study interior window glow at night (inspired by blender-campus-3d rain_night!)
            if (w.key === 'night') {
              m.emissive = new THREE.Color(0xffbe5c);
              m.emissiveIntensity = 0.72;
            } else if (w.key === 'sunset') {
              m.emissive = new THREE.Color(0xff9c42);
              m.emissiveIntensity = 0.22;
            } else {
              m.emissive = new THREE.Color(0x000000);
              m.emissiveIntensity = 0.0;
            }
          } else if (mn.includes('Asphalt_Road') || mn.includes('Plaza_Granite') || mn.includes('Qingpu_Hatched')) {
            // Wet reflective rain-night roads & plazas!
            m.roughness = (w.key === 'night') ? 0.16 : m.userData._origRough;
            m.envMapIntensity = (w.key === 'night') ? 1.65 : 0.55;
          } else if (mn.includes('Roof_') || mn.includes('Lawn_RealGrass')) {
            // Winter snow frost accumulation on roofs & lawns during Snowfall preset!
            if (m.userData._origColor) {
              if (w.snow) {
                m.color.copy(m.userData._origColor).lerp(new THREE.Color(0xeef4ff), mn.includes('Roof_') ? 0.72 : 0.52);
              } else {
                m.color.copy(m.userData._origColor);
              }
            }
          }
        }
      }
    });
  }
  // Frost instanced CC0 3D tree foliage in Winter Snow mode & preserve authentic colors otherwise
  for (const tp of instancedTreeParts) {
    if (!tp.isFoliage) continue;
    const frostColor = new THREE.Color(0xeef5ff);
    const tmpC = new THREE.Color();
    for (let i = 0; i < tp.baseColors.length; i++) {
      tmpC.copy(tp.baseColors[i]);
      if (w.snow) tmpC.lerp(frostColor, 0.52);
      tp.mesh.setColorAt(i, tmpC);
    }
    if (tp.mesh.instanceColor) tp.mesh.instanceColor.needsUpdate = true;
  }
  document.querySelectorAll('.weather-opt').forEach((btn, i) => btn.classList.toggle('active', i === weatherIdx));
}

function setCameraMode(mode, silent = false) {
  const prev = cameraMode;
  cameraMode = mode;
  document.querySelectorAll('[data-mode]').forEach((b) => b.classList.toggle('active', b.dataset.mode === mode));
  avatar.root.visible = mode !== '1p' && mode !== '1p_fly' && mode !== 'drone';
  avatar.shadowDisc.visible = mode !== 'fly' && mode !== '1p_fly';

  if (mode === 'fly' || mode === '1p_fly') {
    // Lift smoothly off ground if standing on floor!
    const gz = getGroundHeight(player.x, player.y);
    if (player.z < gz + 2.5) {
      player.z = gz + 5.0;
      player.vz = 2.0;
    }
    player.onGround = false;
    if (!silent) {
      showToast(mode === '1p_fly'
        ? '🦅 已进入第一视角飞行 · WASD 沿视线飞行 / Space 上升 / C 下降 / Shift 极速'
        : '🕊️ 已进入自由飞行模式 · WASD 飞行 / Space 上升 / C 下降 / Shift 极速');
    }
  } else if ((prev === 'fly' || prev === '1p_fly') && (mode === '3p' || mode === '1p')) {
    player.vx = 0;
    player.vy = 0;
    player.vz = 0;
    player.z = getGroundHeight(player.x, player.y);
    const safe = resolveCollisions(player.x, player.y, 0.5);
    player.x = safe.x;
    player.y = safe.y;
    player.onGround = true;
    if (!silent) showToast('🚶 已降落地面 · 恢复步行漫游模式');
  } else if (mode === 'drone') {
    const p = campusToThree(player.x, player.y, player.z);
    camState.droneTarget.set(p.x * 0.35, 6, p.z * 0.35);
    if (!silent) showToast('🛸 全景鸟瞰模式 · 拖拽旋转 / 滚轮推拉 / WASD 平移');
  } else if (mode === '1p' && !silent) {
    showToast('👁️ 第一人称沉浸模式');
  }

  updateKeyHints();
  updateShadowFrustum();
}

function toggleQuality() {
  ultraQuality = !ultraQuality;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, ultraQuality ? 2 : 1.5));
  const sz = ultraQuality ? 4096 : 3072;
  if (sunLight.shadow.mapSize.x !== sz) {
    sunLight.shadow.mapSize.set(sz, sz);
    if (sunLight.shadow.map) {
      sunLight.shadow.map.dispose();
      sunLight.shadow.map = null;
    }
  }
  const btn = document.getElementById('btn-quality');
  btn.textContent = ultraQuality ? '极致光影（4K阴影）' : '均衡高清（流畅）';
  btn.classList.toggle('active', ultraQuality);
  showToast(ultraQuality ? '✨ 已切换「极致光影」4K阴影 + 辉光后处理' : '⚡ 已切换「均衡高清」流畅模式');
}

function showInspector(b) {
  if (!b) return;
  const [x0, y0, x1, y1] = b.rect;
  insTitle.textContent = b.name;
  insMeta.textContent = `估算占地：约 ${Math.abs(x1 - x0).toFixed(1)} m × ${Math.abs(y1 - y0).toFixed(1)} m · 高 ${b.height} m（${b.floors} 层）`;
  const isConfirmedName = b.name_status.startsWith('已确认');
  insTags.innerHTML = `
    <span class="ins-tag ${isConfirmedName ? '' : 'est'}">楼名：${b.name_status}</span>
    <span class="ins-tag est">尺度：${b.size_status}</span>
  `;
  insSrc.textContent = `实景溯源：${b.sources.join(' · ')}`;
  inspectorEl.classList.add('visible');
}

function teleportTo(x, y, lookAt = null, title = null, flyZ = null) {
  player.x = x;
  player.y = y;
  player.vx = 0; player.vy = 0; player.vz = 0;
  player.z = flyZ !== null ? flyZ : getGroundHeight(x, y);
  player.onGround = flyZ === null;
  if (lookAt) {
    player.yaw = Math.atan2(-(lookAt[0] - x), lookAt[1] - y);
    camState.yaw = player.yaw;
  }
  // Snap avatar & camera immediately so the very first rendered frame points cleanly at the target (zero lerp sweep from origin!)
  const p3 = campusToThree(player.x, player.y, player.z);
  avatar.root.position.copy(p3);
  avatar.root.rotation.y = player.yaw;
  if (cameraMode === '3p' || cameraMode === 'fly') {
    const target = new THREE.Vector3(p3.x, p3.y + (avatar.camTargetY || 1.38), p3.z);
    const dist = camState.dist;
    camera.position.set(
      target.x + Math.sin(camState.yaw) * Math.cos(camState.pitch) * dist,
      Math.max(p3.y + 0.9, target.y + Math.sin(camState.pitch) * dist + 0.35),
      target.z + Math.cos(camState.yaw) * Math.cos(camState.pitch) * dist
    );
    camera.lookAt(target);
  } else if (cameraMode === '1p' || cameraMode === '1p_fly') {
    const eye = new THREE.Vector3(p3.x, p3.y + (avatar.eyeHeight || 1.62), p3.z);
    camera.position.copy(eye);
    const lookDir = new THREE.Vector3(
      -Math.sin(camState.yaw) * Math.cos(camState.pitch),
      -Math.sin(camState.pitch),
      -Math.cos(camState.yaw) * Math.cos(camState.pitch)
    );
    camera.lookAt(eye.clone().add(lookDir));
  }
  if (title) showToast(`📍 已传送至：${title}`);
  updateShadowFrustum();
}

function playTimeRewindChime() {
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const t0 = ctx.currentTime + idx * 0.08;
      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.exponentialRampToValueAtTime(0.14, t0 + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.65);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + 0.7);
    });
  } catch (_) {}
}

// Soft circular radial-glow sprite for clean sparks & cosmic dust (zero harsh squares!)
const particleGlowTex = (() => {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0, 'rgba(255,255,255,1.0)');
  g.addColorStop(0.35, 'rgba(255,255,255,0.75)');
  g.addColorStop(1, 'rgba(255,255,255,0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
})();

function spawnDustBurst(center3, spanX, spanY, spanZ, count = 60, isEmerald = false, ptSize = 1.6) {
  const pos = new Float32Array(count * 3);
  const vels = [];
  for (let i = 0; i < count; i++) {
    pos[i * 3]     = center3.x + (Math.random() - 0.5) * Math.max(0.8, spanX);
    pos[i * 3 + 1] = Math.max(0.25, center3.y + (Math.random() - 0.5) * Math.max(0.8, spanY));
    pos[i * 3 + 2] = center3.z + (Math.random() - 0.5) * Math.max(0.8, spanZ);
    const spdScale = ptSize < 0.6 ? 0.25 : 1.0;
    vels.push(new THREE.Vector3(
      (Math.random() - 0.3) * 7.5 * spdScale,
      (1.8 + Math.random() * 8.5) * spdScale,
      (Math.random() - 0.5) * 7.5 * spdScale
    ));
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({
    map: particleGlowTex,
    color: isEmerald ? 0x52ffa8 : (Math.random() < 0.55 ? 0xffbf58 : 0xc070ff),
    size: ptSize,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const pts = new THREE.Points(geo, mat);
  scene.add(pts);
  dustBursts.push({ pts, vels, life: 0, maxLife: ptSize < 0.6 ? 1.4 : 2.6 });
}

function updateDustBursts(dt) {
  for (let i = dustBursts.length - 1; i >= 0; i--) {
    const db = dustBursts[i];
    db.life += dt;
    const arr = db.pts.geometry.attributes.position.array;
    for (let k = 0; k < db.vels.length; k++) {
      db.vels[k].y += 0.9 * dt;
      db.vels[k].multiplyScalar(0.99);
      arr[k * 3]     += db.vels[k].x * dt;
      arr[k * 3 + 1] += db.vels[k].y * dt;
      arr[k * 3 + 2] += db.vels[k].z * dt;
    }
    db.pts.geometry.attributes.position.needsUpdate = true;
    db.pts.material.opacity = Math.max(0, 1.0 - db.life / db.maxLife);
    if (db.life >= db.maxLife) {
      scene.remove(db.pts);
      db.pts.geometry.dispose();
      db.pts.material.dispose();
      dustBursts.splice(i, 1);
    }
  }
}

function createSnapShockwave(origin3, isRewind = false) {
  if (snapWave) {
    scene.remove(snapWave.group);
    snapWave = null;
  }
  const group = new THREE.Group();
  group.position.set(origin3.x, Math.max(0.4, origin3.y + 0.5), origin3.z);

  const colA = isRewind ? 0x3cff8a : 0xffd25c;
  const colB = isRewind ? 0x8cffd2 : 0xb44cff;

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.82, 1.0, 64),
    new THREE.MeshBasicMaterial({ color: colA, side: THREE.DoubleSide, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  ring.rotation.x = -Math.PI / 2;
  group.add(ring);

  const outerRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.95, 0.045, 12, 64),
    new THREE.MeshBasicMaterial({ color: colB, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  outerRing.rotation.x = -Math.PI / 2;
  group.add(outerRing);

  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(1.0, 32, 20),
    new THREE.MeshBasicMaterial({ color: colB, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false })
  );
  group.add(dome);
  scene.add(group);

  // Measure horizontal distance from shockwave origin to every campus object & instanced tree!
  campusTargets.forEach((ct) => {
    ct.distFromOrigin = Math.hypot(ct.center3.x - origin3.x, ct.center3.z - origin3.z);
    if (!isRewind) ct.vanishing = false;
  });
  for (const tp of instancedTreeParts) {
    for (let i = 0; i < tp.items.length; i++) {
      const ti = tp.items[i];
      const p3 = campusToThree(ti.x, ti.y, ti.z || 0.04);
      tp.dists[i] = Math.hypot(p3.x - origin3.x, p3.z - origin3.z);
    }
  }

  snapWave = { active: true, rewind: isRewind, radius: 1.0, origin3: origin3.clone(), group, ring, outerRing, dome };
}

function executeThanosDestructionWave() {
  const origin3 = campusToThree(player.x, player.y, player.z);
  worldDestroyed = true;
  updateCharacterUI();
  inspectorEl.classList.remove('visible');
  createSnapShockwave(origin3, false);

  // Apocalyptic purple-gold eclipse atmosphere!
  sky.visible = false;
  genshinSkyDome.visible = false;
  scene.background = new THREE.Color(0x160922);
  scene.fog.color.setHex(0x28123a);
  scene.fog.density = 0.0017;
  sunLight.color.setHex(0xd696ff);
  sunLight.intensity = 1.25;
  hemiLight.intensity = 0.36;
  cloudMat.opacity = 0.14;
  bloomPass.strength = 0.72;
  bloomPass.threshold = 0.50;

  for (const gt of groundTargets) {
    if (gt.origColor) gt.mat.color.copy(gt.origColor).lerp(new THREE.Color(0x1e1824), 0.74);
  }
  showToast('🫰 「我要打响指了」——以灭建国为中心万物化灰！再按 R / 技能键 复原世界');
}

function executeTimeStoneRestore() {
  const origin3 = campusToThree(player.x, player.y, player.z);
  playTimeRewindChime();
  worldDestroyed = false;
  updateCharacterUI();
  createSnapShockwave(origin3, true);

  for (const ct of campusTargets) {
    ct.obj.visible = true;
    ct.obj.scale.copy(ct.origScale);
    ct.vanishing = false;
  }
  for (const tp of instancedTreeParts) {
    for (let i = 0; i < tp.items.length; i++) {
      const ti = tp.items[i];
      tmpDummy.position.copy(campusToThree(ti.x, ti.y, ti.z || 0.04));
      tmpDummy.rotation.set(0, ti.yaw || 0, 0);
      const xy = ti.h * (ti.xy || 1.0);
      tmpDummy.scale.set(xy, ti.h, xy);
      tmpDummy.updateMatrix();
      tp.mesh.setMatrixAt(i, tmpDummy.matrix);
      tp.vanished[i] = false;
    }
    tp.mesh.instanceMatrix.needsUpdate = true;
  }
  for (const gt of groundTargets) {
    if (gt.origColor) gt.mat.color.copy(gt.origColor);
  }
  applyWeather(weatherIdx);
  showToast('💚 时间宝石逆转！江苏省海州高级中学已全面复原');
}

function updateSnapWave(dt) {
  if (!snapWave || !snapWave.active) return;
  snapWave.radius += (snapWave.rewind ? 280.0 : 185.0) * dt;
  const r = snapWave.radius;
  snapWave.ring.scale.set(r, r, 1);
  snapWave.outerRing.scale.set(r * 1.02, r * 1.02, 1);
  snapWave.dome.scale.setScalar(r);
  const fade = Math.max(0, 1 - r / 540);
  snapWave.ring.material.opacity = 0.85 * fade;
  snapWave.outerRing.material.opacity = 0.78 * fade;
  snapWave.dome.material.opacity = 0.16 * fade;

  if (!snapWave.rewind) {
    for (const ct of campusTargets) {
      if (!ct.vanishing && r >= ct.distFromOrigin) {
        ct.vanishing = true;
        spawnDustBurst(ct.center3, ct.span.x, ct.span.y, ct.span.z, 55, false, 2.2);
      }
      if (ct.vanishing && ct.obj.visible) {
        ct.obj.scale.multiplyScalar(Math.max(0.01, 1 - dt * 8.0));
        if (ct.obj.scale.y < ct.origScale.y * 0.06) ct.obj.visible = false;
      }
    }
    for (const tp of instancedTreeParts) {
      let localDirty = false;
      for (let i = 0; i < tp.items.length; i++) {
        if (!tp.vanished[i] && r >= tp.dists[i]) {
          tp.vanished[i] = true;
          tp.mesh.setMatrixAt(i, zeroMatrix);
          localDirty = true;
          if (i % 4 === 0) {
            const ti = tp.items[i];
            spawnDustBurst(campusToThree(ti.x, ti.y, (ti.z || 0) + ti.h * 0.5), 3.0, 4.0, 3.0, 14, false, 1.4);
          }
        }
      }
      if (localDirty) tp.mesh.instanceMatrix.needsUpdate = true;
    }
  }

  if (r > 560) {
    scene.remove(snapWave.group);
    snapWave = null;
  }
}

function triggerCharacterSkill() {
  if (activeCharId === 'miejianguo') {
    if (worldDestroyed) {
      executeTimeStoneRestore();
      return;
    }
    if (skillState.active && skillState.kind === 'thanos_snap') return;
    skillState.active = true;
    skillState.t = 0;
    skillState.duration = 2.6;
    skillState.snapped = false;
    skillState.kind = 'thanos_snap';
    if (snapAudio) {
      snapAudio.currentTime = 0;
      snapAudio.volume = 1.0;
      snapAudio.play().catch(() => {});
    }
    showToast('🫰 灭建国：「我要打响指了…」');
    return;
  }

  if (activeCharId === 'naiwa') {
    skillState.active = true;
    skillState.t = 0;
    skillState.duration = 3.8;
    skillState.kind = 'naiwa_kungfu';
    spawnDustBurst(campusToThree(player.x, player.y, player.z + 0.45), 1.4, 0.4, 1.4, 24, false, 0.22);
    showToast('🥋 奶娃释放绝招：经典扎马步出拳起势！');
    return;
  }

  if (activeCharId === 'doubao') {
    skillState.active = true;
    skillState.t = 0;
    skillState.duration = 2.2;
    skillState.kind = 'doubao_cheer';
    spawnDustBurst(campusToThree(player.x, player.y, player.z + 1.1), 1.2, 0.8, 1.2, 22, true, 0.20);
    showToast('✌️ 豆包：元气转圈比耶！');
    return;
  }

  skillState.active = true;
  skillState.t = 0;
  skillState.duration = 2.0;
  skillState.kind = 'student_wave';
  spawnDustBurst(campusToThree(player.x, player.y, player.z + 1.1), 1.0, 0.7, 1.0, 18, false, 0.18);
  showToast(activeCharId === 'female_student' ? '🌸 海高校服女：校园开心致意！' : '👋 海高校服男：欢迎来到百年海中！');
}

function getGroundHeight(x, y) {
  let h = 0.06;
  if (!layout) return h;
  // Raised central welcome lawn terrace (higher than flanking roads, V07-0001 & N023!)
  if (x >= 58.8 && x <= 76.2 && y >= -91.2 && y <= -36.8) {
    h = Math.max(h, 0.44);
  }
  for (const wf of layout.water_features) {
    const br = wf.bridge;
    const [bcx, bcy] = br.center;
    const hw = br.width * 0.5 + 0.25, hl = br.length * 0.5;
    if (x >= bcx - hw && x <= bcx + hw && y >= bcy - hl && y <= bcy + hl) {
      const t = (y - (bcy - hl)) / br.length;
      h = Math.max(h, 0.14 + br.arch_height * Math.sin(Math.max(0, Math.min(1, t)) * Math.PI));
    }
  }
  const gs = layout.sports_zone.grandstand;
  const [gx0, gy0, gx1, gy1] = gs.rect;
  if (x >= gx0 + 1.0 && x <= gx1 && y >= gy0 && y <= gy1) {
    h = Math.max(h, Math.max(0, Math.min(1, (gx1 - x) / (gx1 - gx0))) * gs.height);
  }
  return h;
}

function resolveCollisions(nx, ny, radius = 0.45) {
  let x = Math.max(-230, Math.min(230, nx));
  let y = Math.max(-146, Math.min(134, ny));
  if (worldDestroyed) return { x, y };
  for (const c of colliders) {
    const cx = Math.max(c.x0, Math.min(x, c.x1));
    const cy = Math.max(c.y0, Math.min(y, c.y1));
    const dx = x - cx, dy = y - cy;
    const dist2 = dx * dx + dy * dy;
    if (dist2 < radius * radius) {
      if (dist2 > 1e-8) {
        const dist = Math.sqrt(dist2);
        x += (dx / dist) * (radius - dist);
        y += (dy / dist) * (radius - dist);
      } else {
        const dl = Math.abs(x - c.x0), dr = Math.abs(c.x1 - x);
        const db = Math.abs(y - c.y0), dt = Math.abs(c.y1 - y);
        const m = Math.min(dl, dr, db, dt);
        if (m === dl) x = c.x0 - radius;
        else if (m === dr) x = c.x1 + radius;
        else if (m === db) y = c.y0 - radius;
        else y = c.y1 + radius;
      }
    }
  }
  if (layout) {
    for (const wf of layout.water_features) {
      const br = wf.bridge;
      const [bcx, bcy] = br.center;
      const onBridge = Math.abs(x - bcx) <= br.width * 0.5 + 0.15 && Math.abs(y - bcy) <= br.length * 0.5 + 0.6;
      if (!onBridge) {
        const [pcx, pcy] = wf.center;
        const ex = (x - pcx) / (wf.rx + radius), ey = (y - pcy) / (wf.ry + radius);
        const r2 = ex * ex + ey * ey;
        if (r2 < 1.0 && r2 > 1e-6) {
          const s = 1.0 / Math.sqrt(r2);
          x = pcx + ex * s * (wf.rx + radius);
          y = pcy + ey * s * (wf.ry + radius);
        }
      }
    }
  }
  return { x, y };
}

function toggleEscMenu(force = null) {
  const open = force !== null ? force : !escMenu.classList.contains('open');
  escMenu.classList.toggle('open', open);
}

function closeAllDrawers() {
  escMenu.classList.remove('open');
  charModal.classList.remove('open');
}

function setTool(tool) {
  if (tool === 'chars') {
    toggleCharModal(true);
    return;
  }
  if (tool === 'skill') {
    triggerCharacterSkill();
    return;
  }
  if (tool === 'camera') {
    document.body.classList.toggle('hud-hidden');
    return;
  }
  if (tool === 'pov') {
    if (cameraMode === '3p') setCameraMode('1p');
    else if (cameraMode === '1p') setCameraMode('3p');
    else if (cameraMode === 'fly') setCameraMode('1p_fly');
    else if (cameraMode === '1p_fly') setCameraMode('fly');
    else setCameraMode('3p');
    return;
  }
  activeTool = tool;
  document.querySelectorAll('.hotbar-slot').forEach((b) => b.classList.toggle('active', b.dataset.tool === tool));
  showToast(tool === 'firework' ? '🎆 已手持「校庆礼花」：点击屏幕向天空发射绚丽烟花！' : '✋ 已切换「空手」：漫步或点击建筑查详情');
}

function launchCelebrationFirework() {
  const p3 = campusToThree(player.x, player.y, player.z + 2.2);
  const dir = new THREE.Vector3();
  camera.getWorldDirection(dir);
  const vel = dir.multiplyScalar(32).add(new THREE.Vector3(0, 14, 0));
  const rocket = new THREE.Mesh(
    new THREE.SphereGeometry(0.24, 10, 10),
    new THREE.MeshBasicMaterial({ color: 0xffdf7a })
  );
  rocket.position.copy(p3);
  scene.add(rocket);
  fireworks.push({ phase: 'rise', mesh: rocket, vel, life: 0, burstAt: 0.75 + Math.random() * 0.45 });
}

function updateFireworks(dt) {
  for (let i = fireworks.length - 1; i >= 0; i--) {
    const fw = fireworks[i];
    fw.life += dt;
    if (fw.phase === 'rise') {
      fw.mesh.position.addScaledVector(fw.vel, dt);
      fw.vel.y -= 9.8 * dt;
      if (fw.life >= fw.burstAt) {
        const origin = fw.mesh.position.clone();
        scene.remove(fw.mesh);
        fw.mesh.geometry.dispose();
        fw.mesh.material.dispose();
        const count = 90;
        const pos = new Float32Array(count * 3);
        const vels = [];
        const palette = [0xff5e7e, 0xffd166, 0x4cc9f0, 0x80ffdb, 0xc77dff];
        const col = palette[Math.floor(Math.random() * palette.length)];
        for (let k = 0; k < count; k++) {
          pos[k * 3] = origin.x; pos[k * 3 + 1] = origin.y; pos[k * 3 + 2] = origin.z;
          const th = Math.random() * Math.PI * 2;
          const ph = Math.acos(2 * Math.random() - 1);
          const spd = 7 + Math.random() * 14;
          vels.push(new THREE.Vector3(Math.sin(ph) * Math.cos(th) * spd, Math.cos(ph) * spd, Math.sin(ph) * Math.sin(th) * spd));
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        const mat = new THREE.PointsMaterial({ map: particleGlowTex, color: col, size: 0.72, transparent: true, opacity: 1.0, blending: THREE.AdditiveBlending, depthWrite: false });
        const pts = new THREE.Points(geo, mat);
        scene.add(pts);
        fireworks[i] = { phase: 'burst', pts, vels, life: 0, maxLife: 1.8 };
      }
    } else {
      const arr = fw.pts.geometry.attributes.position.array;
      for (let k = 0; k < fw.vels.length; k++) {
        fw.vels[k].y -= 6.5 * dt;
        fw.vels[k].multiplyScalar(0.985);
        arr[k * 3] += fw.vels[k].x * dt;
        arr[k * 3 + 1] += fw.vels[k].y * dt;
        arr[k * 3 + 2] += fw.vels[k].z * dt;
      }
      fw.pts.geometry.attributes.position.needsUpdate = true;
      fw.pts.material.opacity = Math.max(0, 1 - fw.life / fw.maxLife);
      if (fw.life >= fw.maxLife) {
        scene.remove(fw.pts);
        fw.pts.geometry.dispose();
        fw.pts.material.dispose();
        fireworks.splice(i, 1);
      }
    }
  }
}

function buildCollidersAndUI(data) {
  colliders = [];
  buildingById.clear();
  for (const b of data.buildings) {
    buildingById.set(b.id, b);
    if (b.walkable_ground) continue;
    const [x0, y0, x1, y1] = b.rect;
    colliders.push({ x0: x0 - 0.3, y0: y0 - 0.3, x1: x1 + 0.3, y1: y1 + 0.3, kind: 'building', meta: b });
  }
  const [gx0, gy0, gx1, gy1] = data.sports_zone.grandstand.rect;
  colliders.push({ x0: gx0, y0: gy0, x1: gx0 + 1.0, y1: gy1, kind: 'wall' });
  // South Gate central boulder lawn island collider (walk naturally through West/East lanes!)
  colliders.push({ x0: 61.2, y0: -126.0, x1: 74.8, y1: -119.2, kind: 'wall' });

  const list = document.getElementById('landmarks-list');
  list.innerHTML = '';
  for (const lm of data.landmarks) {
    const btn = document.createElement('button');
    btn.className = 'lm-item';
    btn.innerHTML = `<span>${lm.name}</span><span style="opacity:0.55;font-size:11px;">前往 →</span>`;
    btn.addEventListener('click', () => {
      teleportTo(lm.pos[0], lm.pos[1], lm.look_at, lm.name, cameraMode === 'fly' ? 14.0 : null);
      if (cameraMode === 'drone') setCameraMode('3p', true);
      closeAllDrawers();
    });
    list.appendChild(btn);
  }
  document.getElementById('bldg-count').textContent = `${data.buildings.length} 体块`;

  // Weather list buttons
  const wList = document.getElementById('weather-list');
  wList.innerHTML = '';
  WEATHERS.forEach((w, i) => {
    const btn = document.createElement('button');
    btn.className = 'lm-item weather-opt' + (i === weatherIdx ? ' active' : '');
    btn.innerHTML = `<span>${w.icon} ${w.label}</span>`;
    btn.addEventListener('click', () => {
      applyWeather(i);
      closeAllDrawers();
    });
    wList.appendChild(btn);
  });

  // Floating 3D labels
  labelsLayer.innerHTML = '';
  labelEntries = [];
  const groups = new Map();
  for (const b of data.buildings) {
    if (b.category === 'connector') continue;
    if (!groups.has(b.group)) groups.set(b.group, []);
    groups.get(b.group).push(b);
  }
  for (const [grpName, bList] of groups.entries()) {
    let sx = 0, sy = 0, maxH = 0, uncertain = false;
    for (const b of bList) {
      sx += 0.5 * (b.rect[0] + b.rect[2]);
      sy += 0.5 * (b.rect[1] + b.rect[3]);
      maxH = Math.max(maxH, b.height + (b.roof_extra_h || 0));
      if (!b.name_status.startsWith('已确认')) uncertain = true;
    }
    const el = document.createElement('div');
    el.className = 'bldg-label' + (uncertain ? ' uncertain' : '');
    el.textContent = grpName;
    labelsLayer.appendChild(el);
    labelEntries.push({ el, pos3: campusToThree(sx / bList.length, sy / bList.length, maxH + 4.8) });
  }
  for (const extra of [
    { text: '足球场与跑道（未实测）', pos: campusToThree(-142, -15, 5.0), uncertain: true },
    { text: '篮球场群（5片）', pos: campusToThree(-142, 98, 5.0), uncertain: false },
    { text: '盛德池 · 石桥与盛德亭', pos: campusToThree(59, 41, 7.0), uncertain: false },
  ]) {
    const el = document.createElement('div');
    el.className = 'bldg-label' + (extra.uncertain ? ' uncertain' : '');
    el.textContent = extra.text;
    labelsLayer.appendChild(el);
    labelEntries.push({ el, pos3: extra.pos });
  }
}

function drawMinimap() {
  if (!layout) return;
  const ctx = minimapCtx;
  const W = minimapCanvas.width, H = minimapCanvas.height;
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = '#182330';
  ctx.fillRect(0, 0, W, H);
  const toMap = (x, y) => [((x + 235) / 470) * W, ((138 - y) / 276) * H];

  const pts = layout.boundary_polygon.points_xy;
  ctx.beginPath();
  pts.forEach(([x, y], i) => {
    const [mx, my] = toMap(x, y);
    if (i === 0) ctx.moveTo(mx, my);
    else ctx.lineTo(mx, my);
  });
  ctx.closePath();
  ctx.fillStyle = '#243446';
  ctx.fill();
  ctx.strokeStyle = '#f2c94c';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  const [sx0, sy0, sx1, sy1] = layout.sports_zone.track.soccer_rect;
  const [ms0x, ms0y] = toMap(sx0, sy1);
  const [ms1x, ms1y] = toMap(sx1, sy0);
  ctx.fillStyle = '#2d7a42';
  ctx.fillRect(ms0x, ms0y, ms1x - ms0x, ms1y - ms0y);

  for (const wf of layout.water_features) {
    const [px, py] = toMap(wf.center[0], wf.center[1]);
    ctx.beginPath();
    ctx.ellipse(px, py, (wf.rx / 470) * W, (wf.ry / 276) * H, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#388ca0';
    ctx.fill();
  }

  ctx.fillStyle = '#9db4cb';
  for (const b of layout.buildings) {
    const [x0, y0, x1, y1] = b.rect;
    const [a, c] = toMap(x0, y1);
    const [d2, e] = toMap(x1, y0);
    ctx.fillRect(a, c, Math.max(2, d2 - a), Math.max(2, e - c));
  }

  const [px, py] = toMap(player.x, player.y);
  const yawUsed = cameraMode === 'drone' ? camState.droneYaw : camState.yaw;
  const dirX = -Math.sin(yawUsed), dirY = -Math.cos(yawUsed);
  ctx.beginPath();
  ctx.moveTo(px, py);
  ctx.arc(px, py, 14, Math.atan2(dirY, dirX) - 0.45, Math.atan2(dirY, dirX) + 0.45);
  ctx.closePath();
  ctx.fillStyle = cameraMode === 'fly' ? 'rgba(46, 224, 200, 0.38)' : 'rgba(84, 178, 255, 0.35)';
  ctx.fill();

  ctx.beginPath();
  ctx.arc(px, py, 3.6, 0, Math.PI * 2);
  ctx.fillStyle = cameraMode === 'fly' ? '#2de0c4' : '#ff5757';
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.2;
  ctx.stroke();
}

function updateLabels() {
  const { w, h } = getViewSize();
  const tmp = new THREE.Vector3();
  const camFwd = new THREE.Vector3();
  const toLbl = new THREE.Vector3();
  camera.getWorldDirection(camFwd);
  const maxLabelDist = (cameraMode === 'drone' || cameraMode === 'fly' || cameraMode === '1p_fly') ? 380 : 108;
  const hudHidden = document.body.classList.contains('hud-hidden') || worldDestroyed;
  for (const entry of labelEntries) {
    if (!showLabels || hudHidden) {
      entry.el.style.display = 'none';
      continue;
    }
    toLbl.copy(entry.pos3).sub(camera.position);
    const dist = toLbl.length();
    // Strictly reject points behind the camera so Drone/Fly views NEVER show inverted ghost labels!
    if (toLbl.dot(camFwd) <= 0.1 || dist > maxLabelDist) {
      entry.el.style.display = 'none';
      continue;
    }
    tmp.copy(entry.pos3).project(camera);
    if (tmp.z < -1 || tmp.z > 1) {
      entry.el.style.display = 'none';
      continue;
    }
    const sx = (tmp.x * 0.5 + 0.5) * w;
    const sy = (-tmp.y * 0.5 + 0.5) * h;
    if (sx < 60 || sx > w - 60 || sy < 58 || sy > h - 108) {
      entry.el.style.display = 'none';
      continue;
    }
    entry.el.style.display = 'block';
    entry.el.style.left = `${sx.toFixed(1)}px`;
    entry.el.style.top = `${sy.toFixed(1)}px`;
    entry.el.style.opacity = dist > maxLabelDist * 0.75 ? '0.68' : '0.94';
  }
}

// ---------------------------------------------------------------------------
// Input & UI Event Bindings
// ---------------------------------------------------------------------------
let isForceLandscape = false;
function getViewSize() {
  if (isForceLandscape) return { w: window.innerHeight, h: window.innerWidth };
  return { w: window.innerWidth, h: window.innerHeight };
}

function syncViewportSize() {
  const isTouchDev = ('ontouchstart' in window || navigator.maxTouchPoints > 0);
  isForceLandscape = isTouchDev && (window.innerHeight > window.innerWidth);
  document.body.classList.toggle('force-landscape', isForceLandscape);
  const { w, h } = getViewSize();
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  composer.setSize(w, h);
  aaaGradePass.uniforms.uRes.value.set(w, h);
}

window.addEventListener('resize', syncViewportSize);
window.addEventListener('orientationchange', () => setTimeout(syncViewportSize, 120));

window.addEventListener('keydown', (e) => {
  if (e.code === 'Escape') {
    if (charModal.classList.contains('open')) toggleCharModal(false);
    else toggleEscMenu();
    return;
  }
  if (e.code === 'KeyP') {
    toggleCharModal();
    return;
  }
  if (escMenu.classList.contains('open') || charModal.classList.contains('open')) return;
  const isRepeat = keys.has(e.code);
  keys.add(e.code);
  if (e.code === 'Digit1') setTool('hand');
  else if (e.code === 'KeyR') triggerCharacterSkill();
  else if (e.code === 'Digit2') setTool('firework');
  else if (e.code === 'Digit3') setTool('camera');
  else if (e.code === 'Digit4') setTool('pov');
  else if (e.code === 'Digit5') setCameraMode('1p_fly');
  else if (e.code === 'KeyF') {
    if (cameraMode === '1p') setCameraMode('1p_fly');
    else if (cameraMode === '1p_fly') setCameraMode('1p');
    else setCameraMode(cameraMode === 'fly' ? '3p' : 'fly');
  } else if (e.code === 'KeyV') {
    const order = ['3p', 'fly', '1p', '1p_fly', 'drone'];
    setCameraMode(order[(order.indexOf(cameraMode) + 1) % order.length]);
  } else if (e.code === 'KeyM') toggleSatellite();
  else if (e.code === 'KeyL') toggleLabels();
  else if (e.code === 'KeyT') applyWeather(weatherIdx + 1);
  else if (e.code === 'KeyU') {
    document.body.classList.toggle('hud-hidden');
    closeAllDrawers();
  } else if (e.code === 'Space' && !isRepeat) {
    // Double-Tap Space (Minecraft-style!) toggles Free-Flight on/off!
    const nowMs = performance.now();
    if (nowMs - lastSpaceDownMs < 320) {
      lastSpaceDownMs = 0;
      if (cameraMode === '1p') setCameraMode('1p_fly');
      else if (cameraMode === '1p_fly') setCameraMode('1p');
      else if (cameraMode === 'fly') setCameraMode('3p');
      else setCameraMode('fly');
    } else {
      lastSpaceDownMs = nowMs;
      if (player.onGround && (cameraMode === '3p' || cameraMode === '1p')) {
        player.vz = 5.6;
        player.onGround = false;
      }
    }
  }
});
window.addEventListener('keyup', (e) => keys.delete(e.code));

renderer.domElement.addEventListener('mousedown', (e) => {
  closeAllDrawers();
  isDragging = true;
  lastMouse = { x: e.clientX, y: e.clientY };
  mouseDownPos = { x: e.clientX, y: e.clientY };
});
window.addEventListener('mouseup', (e) => {
  if (isDragging) {
    const moved = Math.hypot(e.clientX - mouseDownPos.x, e.clientY - mouseDownPos.y);
    if (moved < 5) {
      if (activeTool === 'firework') {
        launchCelebrationFirework();
      } else if (campusModelGroup) {
        const ndc = new THREE.Vector2(
          (e.clientX / window.innerWidth) * 2 - 1,
          -(e.clientY / window.innerHeight) * 2 + 1
        );
        raycaster.setFromCamera(ndc, camera);
        const hits = raycaster.intersectObjects(campusModelGroup.children, true);
        for (const hit of hits) {
          let obj = hit.object;
          while (obj && !buildingById.has(obj.name)) obj = obj.parent;
          if (obj && buildingById.has(obj.name)) {
            showInspector(buildingById.get(obj.name));
            break;
          }
        }
      }
    }
  }
  isDragging = false;
});
window.addEventListener('mousemove', (e) => {
  if (!isDragging) return;
  const dx = e.clientX - lastMouse.x, dy = e.clientY - lastMouse.y;
  lastMouse = { x: e.clientX, y: e.clientY };
  if (cameraMode === 'drone') {
    camState.droneYaw -= dx * 0.005;
    camState.dronePitch = Math.max(0.14, Math.min(1.42, camState.dronePitch + dy * 0.005));
  } else {
    camState.yaw -= dx * 0.0055;
    camState.pitch = Math.max(-0.95, Math.min(1.25, camState.pitch + dy * 0.0048));
  }
});
renderer.domElement.addEventListener('wheel', (e) => {
  if (cameraMode === 'drone') {
    camState.droneDist = Math.max(40, Math.min(460, camState.droneDist + e.deltaY * 0.18));
  } else if (cameraMode === '3p' || cameraMode === 'fly') {
    camState.dist = Math.max(1.8, Math.min(24.0, camState.dist + e.deltaY * 0.012));
  }
}, { passive: true });

minimapCanvas.addEventListener('click', (e) => {
  const rect = minimapCanvas.getBoundingClientRect();
  const u = isForceLandscape ? (e.clientY - rect.top) / rect.height : (e.clientX - rect.left) / rect.width;
  const v = isForceLandscape ? 1 - (e.clientX - rect.left) / rect.width : (e.clientY - rect.top) / rect.height;
  const tx = u * 470 - 235;
  const ty = 138 - v * 276;
  const safe = cameraMode === 'fly' ? { x: tx, y: ty } : resolveCollisions(tx, ty, 0.8);
  teleportTo(safe.x, safe.y, null, '地图点击位置', cameraMode === 'fly' ? Math.max(12, player.z) : null);
});

function toggleSatellite(force = null) {
  satPlane.visible = force !== null ? force : !satPlane.visible;
  const btn = document.getElementById('btn-sat');
  btn.classList.toggle('active', satPlane.visible);
  btn.textContent = satPlane.visible ? '已开启' : '已关闭';
}
function toggleLabels(force = null) {
  showLabels = force !== null ? force : !showLabels;
  const btn = document.getElementById('btn-labels');
  btn.classList.toggle('active', showLabels);
  btn.textContent = showLabels ? '已开启' : '已关闭';
}

document.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => { setCameraMode(b.dataset.mode); toggleEscMenu(false); }));
document.querySelectorAll('.hotbar-slot').forEach((b) => b.addEventListener('click', () => setTool(b.dataset.tool)));
document.getElementById('btn-esc-trigger').addEventListener('click', () => toggleEscMenu());
document.getElementById('btn-close-esc').addEventListener('click', () => toggleEscMenu(false));
escMenu.addEventListener('click', (e) => { if (e.target === escMenu) toggleEscMenu(false); });
document.getElementById('btn-char-trigger').addEventListener('click', () => toggleCharModal(true));
document.getElementById('btn-esc-char').addEventListener('click', () => toggleCharModal(true));
document.getElementById('btn-close-char').addEventListener('click', () => toggleCharModal(false));
charModal.addEventListener('click', (e) => { if (e.target === charModal) toggleCharModal(false); });
document.getElementById('btn-exit-clean').addEventListener('click', () => document.body.classList.remove('hud-hidden'));
document.getElementById('mm-toggle').addEventListener('click', () => document.getElementById('minimap-wrap').classList.toggle('collapsed'));
document.getElementById('btn-close-inspector').addEventListener('click', () => inspectorEl.classList.remove('visible'));
document.getElementById('btn-sat').addEventListener('click', () => toggleSatellite());
document.getElementById('sat-opacity').addEventListener('input', (e) => {
  satMat.opacity = parseFloat(e.target.value);
  if (!satPlane.visible) toggleSatellite(true);
});
document.getElementById('btn-labels').addEventListener('click', () => toggleLabels());
document.getElementById('btn-quality').addEventListener('click', () => toggleQuality());

// Mobile Touch Joystick + Simultaneous Right-Thumb Look/Pinch + Auto Force-Landscape!
if ('ontouchstart' in window || navigator.maxTouchPoints > 0) {
  document.body.classList.add('is-touch');
  syncViewportSize();
  // Also request native hardware landscape lock when user interacts on Android Chrome/Edge
  const tryLandscape = () => {
    try {
      if (document.documentElement.requestFullscreen && !document.fullscreenElement) {
        document.documentElement.requestFullscreen().then(() => {
          if (screen.orientation && screen.orientation.lock) {
            screen.orientation.lock('landscape').catch(() => {});
          }
        }).catch(() => {});
      } else if (screen.orientation && screen.orientation.lock) {
        screen.orientation.lock('landscape').catch(() => {});
      }
    } catch (_) {}
  };
  window.addEventListener('touchstart', tryLandscape, { once: true, passive: true });
}

// Convert screen touch delta into logical landscape viewport delta (handles CSS 90deg auto-rotation seamlessly!)
function mapTouchDelta(rawDx, rawDy) {
  return isForceLandscape ? { dx: rawDy, dy: -rawDx } : { dx: rawDx, dy: rawDy };
}

const joyZone = document.getElementById('touch-joy-zone');
const joyKnob = document.getElementById('touch-joy-knob');
let joyTouchId = null;
let joyOrigin = { x: 0, y: 0 };
let lookTouchId = null;
let lookLast = { x: 0, y: 0 };
let pinchDist0 = 0;

joyZone.addEventListener('touchstart', (e) => {
  if (joyTouchId !== null) return;
  const t = e.changedTouches[0];
  joyTouchId = t.identifier;
  const r = joyZone.getBoundingClientRect();
  joyOrigin = { x: r.left + r.width * 0.5, y: r.top + r.height * 0.5 };
  e.preventDefault();
  e.stopPropagation();
}, { passive: false });

joyZone.addEventListener('touchmove', (e) => {
  for (const t of e.changedTouches) {
    if (t.identifier !== joyTouchId) continue;
    const rawDx = t.clientX - joyOrigin.x;
    const rawDy = t.clientY - joyOrigin.y;
    const { dx, dy } = mapTouchDelta(rawDx, rawDy);
    const maxR = 48;
    const d = Math.hypot(dx, dy);
    const clamp = d > maxR ? maxR / d : 1;
    const cx = dx * clamp, cy = dy * clamp;
    joyKnob.style.transform = `translate(calc(-50% + ${cx}px), calc(-50% + ${cy}px))`;
    touchState.joyX = cx / maxR;
    touchState.joyY = -cy / maxR;
    e.preventDefault();
    e.stopPropagation();
  }
}, { passive: false });

const resetJoy = (e) => {
  for (const t of e.changedTouches) {
    if (t.identifier === joyTouchId) {
      joyTouchId = null;
      touchState.joyX = 0;
      touchState.joyY = 0;
      joyKnob.style.transform = 'translate(-50%, -50%)';
    }
  }
};
joyZone.addEventListener('touchend', resetJoy);
joyZone.addEventListener('touchcancel', resetJoy);

// Use e.targetTouches (ONLY touches on the 3D canvas!) so left joystick + right camera drag work 100% simultaneously!
renderer.domElement.style.touchAction = 'none';
renderer.domElement.addEventListener('touchstart', (e) => {
  const canvasTouches = Array.from(e.targetTouches).filter((t) => t.identifier !== joyTouchId);
  if (canvasTouches.length >= 2) {
    lookTouchId = null;
    pinchDist0 = Math.hypot(canvasTouches[0].clientX - canvasTouches[1].clientX, canvasTouches[0].clientY - canvasTouches[1].clientY);
  } else if (canvasTouches.length === 1 && lookTouchId === null) {
    lookTouchId = canvasTouches[0].identifier;
    lookLast = { x: canvasTouches[0].clientX, y: canvasTouches[0].clientY };
  }
}, { passive: true });

renderer.domElement.addEventListener('touchmove', (e) => {
  const canvasTouches = Array.from(e.targetTouches).filter((t) => t.identifier !== joyTouchId);
  if (canvasTouches.length >= 2) {
    const d = Math.hypot(canvasTouches[0].clientX - canvasTouches[1].clientX, canvasTouches[0].clientY - canvasTouches[1].clientY);
    const delta = (pinchDist0 - d) * 0.06;
    pinchDist0 = d;
    if (cameraMode === 'drone') camState.droneDist = Math.max(40, Math.min(460, camState.droneDist + delta * 6));
    else camState.dist = Math.max(1.8, Math.min(24.0, camState.dist + delta));
    e.preventDefault();
    return;
  }
  for (const t of e.changedTouches) {
    if (t.identifier !== lookTouchId) continue;
    const rawDx = t.clientX - lookLast.x;
    const rawDy = t.clientY - lookLast.y;
    lookLast = { x: t.clientX, y: t.clientY };
    const { dx, dy } = mapTouchDelta(rawDx, rawDy);
    if (cameraMode === 'drone') {
      camState.droneYaw -= dx * 0.006;
      camState.dronePitch = Math.max(0.14, Math.min(1.42, camState.dronePitch + dy * 0.006));
    } else {
      camState.yaw -= dx * 0.0068;
      camState.pitch = Math.max(-0.95, Math.min(1.25, camState.pitch + dy * 0.0058));
    }
    e.preventDefault();
  }
}, { passive: false });

const resetLook = (e) => {
  for (const t of e.changedTouches) {
    if (t.identifier === lookTouchId) {
      lookTouchId = null;
    }
  }
  const rem = Array.from(e.targetTouches).filter((t) => t.identifier !== joyTouchId);
  if (rem.length === 1 && lookTouchId === null) {
    lookTouchId = rem[0].identifier;
    lookLast = { x: rem[0].clientX, y: rem[0].clientY };
  }
};
renderer.domElement.addEventListener('touchend', resetLook);
renderer.domElement.addEventListener('touchcancel', resetLook);

document.getElementById('tbtn-fly').addEventListener('click', () => {
  if (cameraMode === '1p') setCameraMode('1p_fly');
  else if (cameraMode === '1p_fly') setCameraMode('1p');
  else setCameraMode(cameraMode === 'fly' ? '3p' : 'fly');
});
const bindHold = (id, key) => {
  const el = document.getElementById(id);
  el.addEventListener('touchstart', (e) => { touchState[key] = true; e.preventDefault(); }, { passive: false });
  el.addEventListener('touchend', () => { touchState[key] = false; });
  el.addEventListener('touchcancel', () => { touchState[key] = false; });
};
bindHold('tbtn-up', 'up');
bindHold('tbtn-down', 'down');
document.getElementById('tbtn-skill').addEventListener('click', () => triggerCharacterSkill());

// ---------------------------------------------------------------------------
// Main Animation Loop (Walk / Silky 3D Free-Flight / Rippling Water / Clouds)
// ---------------------------------------------------------------------------
let lastTime = performance.now();

function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;

  // Advance Genshin atmosphere, drifting clouds, GLSL water waves, and living-world floating sun-motes/fireflies!
  genshinUniforms.uTime.value += dt;
  genshinSkyUniforms.uTime.value = genshinUniforms.uTime.value;
  genshinSkyDome.position.copy(camera.position);
  const nowSec = now * 0.001;
  if (pondWaterMat && pondWaterMat.normalMap) {
    pondWaterMat.normalMap.offset.x += dt * 0.035;
    pondWaterMat.normalMap.offset.y += dt * 0.018;
  }
  // Keep drifting golden sun-motes / sakura petals / night fireflies orbiting gently around player!
  const pCenter3 = campusToThree(player.x, player.y, player.z);
  ambientMotes.position.set(pCenter3.x, 0, pCenter3.z);
  const mArr = moteGeo.attributes.position.array;
  for (let i = 0; i < moteCount; i++) {
    const ph = motePhases[i];
    mArr[i * 3]     += Math.sin(nowSec * 0.65 + ph) * 0.55 * dt;
    mArr[i * 3 + 1] += (0.22 + Math.cos(nowSec * 0.8 + ph) * 0.28) * dt;
    mArr[i * 3 + 2] += Math.cos(nowSec * 0.55 + ph) * 0.45 * dt;
    if (mArr[i * 3 + 1] > 19.5) mArr[i * 3 + 1] = 0.7;
  }
  moteGeo.attributes.position.needsUpdate = true;

  let fwd = touchState.joyY, strafe = touchState.joyX, vertical = (touchState.up ? 1 : 0) - (touchState.down ? 1 : 0);
  if (keys.has('KeyW') || keys.has('ArrowUp')) fwd += 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) fwd -= 1;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) strafe -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) strafe += 1;
  if (keys.has('Space') || keys.has('KeyE')) vertical += 1;
  if (keys.has('KeyC') || keys.has('ControlLeft') || keys.has('ControlRight') || keys.has('KeyQ')) vertical -= 1;
  const isSprint = keys.has('ShiftLeft') || keys.has('ShiftRight');
  updateFireworks(dt);
  updateDustBursts(dt);
  updateSnapWave(dt);

  // Advance active character skill timeline!
  if (skillState.active) {
    skillState.t += dt;
    if (skillState.kind === 'thanos_snap' && !skillState.snapped && skillState.t >= 1.55) {
      skillState.snapped = true;
      executeThanosDestructionWave();
    }
    if (skillState.t >= skillState.duration) {
      skillState.active = false;
      skillState.t = 0;
      if (avatar.gauntletLight) avatar.gauntletLight.intensity = 0.6;
      if (avatar.stoneMats) avatar.stoneMats.forEach((sm) => { sm.emissiveIntensity = 1.8; });
      resetCharacterJoints(avatar);
    }
  }

  if (cameraMode === 'drone') {
    const panSpeed = (isSprint ? 140 : 65) * dt;
    const fx = -Math.sin(camState.droneYaw), fz = -Math.cos(camState.droneYaw);
    const rx = Math.cos(camState.droneYaw), rz = -Math.sin(camState.droneYaw);
    if (fwd !== 0 || strafe !== 0) {
      camState.droneTarget.x += (fx * fwd + rx * strafe) * panSpeed;
      camState.droneTarget.z += (fz * fwd + rz * strafe) * panSpeed;
    }
    const cx = camState.droneTarget.x + Math.sin(camState.droneYaw) * Math.cos(camState.dronePitch) * camState.droneDist;
    const cy = camState.droneTarget.y + Math.sin(camState.dronePitch) * camState.droneDist;
    const cz = camState.droneTarget.z + Math.cos(camState.droneYaw) * Math.cos(camState.dronePitch) * camState.droneDist;
    camera.position.set(cx, cy, cz);
    camera.lookAt(camState.droneTarget);
    speedModeEl.textContent = '全景俯瞰';
    altBadgeEl.textContent = `镜头高 ${cy.toFixed(0)}m`;
  } else if (cameraMode === 'fly' || cameraMode === '1p_fly') {
    // True silky 6-DOF Free-Flight Mode (supports both 3rd-Person Fly & 1st-Person Cockpit Fly!)
    const targetSpeed = isSprint ? 38.0 : 16.0;
    const sinY = Math.sin(camState.yaw), cosY = Math.cos(camState.yaw);
    const cosP = Math.cos(camState.pitch), sinP = Math.sin(camState.pitch);

    // 3D look-forward vector in campus coords (X East, Y North, Z Up)
    let tvx = (-sinY * cosP * fwd + cosY * strafe);
    let tvy = (cosY * cosP * fwd + sinY * strafe);
    let tvz = (-sinP * fwd) + vertical * 0.9;
    const mag = Math.hypot(tvx, tvy, tvz);
    if (mag > 1e-4) {
      tvx = (tvx / mag) * targetSpeed;
      tvy = (tvy / mag) * targetSpeed;
      tvz = (tvz / mag) * targetSpeed;
    }

    const damp = Math.min(1, dt * 6.5);
    player.vx += (tvx - player.vx) * damp;
    player.vy += (tvy - player.vy) * damp;
    player.vz += (tvz - player.vz) * damp;

    player.x = Math.max(-290, Math.min(290, player.x + player.vx * dt));
    player.y = Math.max(-210, Math.min(210, player.y + player.vy * dt));
    const minZ = getGroundHeight(player.x, player.y) + 0.35;
    player.z = Math.max(minZ, Math.min(240, player.z + player.vz * dt));

    const horizSpd = Math.hypot(player.vx, player.vy);
    player.speed = Math.hypot(player.vx, player.vy, player.vz);
    let yawTurnRate = 0;
    if (horizSpd > 0.6) {
      const targetYaw = Math.atan2(-player.vx, player.vy);
      let diff = targetYaw - player.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      yawTurnRate = diff;
      player.yaw += diff * Math.min(1, dt * 10);
    }
    const targetBank = Math.max(-0.42, Math.min(0.42, -yawTurnRate * 0.55 - strafe * 0.24));
    camState.flyBank += (targetBank - camState.flyBank) * Math.min(1, dt * 7);

    const p3 = campusToThree(player.x, player.y, player.z);
    if (cameraMode === '1p_fly') {
      // Unobstructed First-Person Flight camera!
      const eye = new THREE.Vector3(p3.x, p3.y + (avatar.eyeHeight || 1.62), p3.z);
      camera.position.copy(eye);
      const lookDir = new THREE.Vector3(
        -Math.sin(camState.yaw) * Math.cos(camState.pitch),
        -Math.sin(camState.pitch),
        -Math.cos(camState.yaw) * Math.cos(camState.pitch)
      );
      camera.lookAt(eye.clone().add(lookDir));
      speedModeEl.textContent = player.speed > 20 ? `第一视角极速 ${player.speed.toFixed(0)}m/s` : `第一视角飞行 ${player.speed.toFixed(0)}m/s`;
    } else {
      // Natural Aerodynamic Genshin Flight / Graceful Levitation + Turn Banking!
      const speedFactor = Math.min(1.0, horizSpd / 14.0);
      const hoverBob = Math.sin(now * 0.0036) * (0.09 * (1 - speedFactor * 0.55));
      avatar.root.position.copy(campusToThree(player.x, player.y, player.z + hoverBob));
      avatar.root.rotation.y = player.yaw;
      const climbTilt = Math.max(-0.22, Math.min(0.22, player.vz * 0.015));
      const targetBodyPitch = -(0.06 + speedFactor * (isSprint ? 0.58 : 0.42)) + climbTilt;
      if (avatar.isVrmRig) {
        avatar.bodyGroup.position.y += (speedFactor * 0.14 - avatar.bodyGroup.position.y) * Math.min(1, dt * 6);
        avatar.bodyGroup.rotation.x += (targetBodyPitch - avatar.bodyGroup.rotation.x) * Math.min(1, dt * 7);
        avatar.bodyGroup.rotation.y += (0 - avatar.bodyGroup.rotation.y) * Math.min(1, dt * 8);
        avatar.bodyGroup.rotation.z += (camState.flyBank - avatar.bodyGroup.rotation.z) * Math.min(1, dt * 7);
        animateVrmHumanoid(
          avatar.vrmBones, 'fly', player.animPhase, nowSec, isSprint, 0,
          activeCharId === 'female_student', dt, { speedFactor, bank: camState.flyBank }
        );
      } else {
        avatar.bodyGroup.rotation.x += (targetBodyPitch - avatar.bodyGroup.rotation.x) * Math.min(1, dt * 8);
        avatar.bodyGroup.rotation.z += (camState.flyBank - avatar.bodyGroup.rotation.z) * Math.min(1, dt * 7);
        avatar.armL.rotation.x = 0.25 + speedFactor * 0.65;
        avatar.armR.rotation.x = 0.25 + speedFactor * 0.65;
        avatar.armL.rotation.z = 0.36;
        avatar.armR.rotation.z = -0.36;
        avatar.legL.rotation.x = 0.24 + speedFactor * 0.38;
        avatar.legR.rotation.x = 0.08 + speedFactor * 0.26;
      }

      // Dynamic Genshin flight camera pull-back & cinematic FOV speed feel (keeping character large & clear!)
      const wantDyn = 0.45 + speedFactor * (isSprint ? 0.95 : 0.55);
      camState.dynDist += (wantDyn - camState.dynDist) * Math.min(1, dt * 5);
      const wantFov = 48 + speedFactor * (isSprint ? 7.5 : 4.0);
      if (Math.abs(camera.fov - wantFov) > 0.05) {
        camera.fov += (wantFov - camera.fov) * Math.min(1, dt * 5);
        camera.updateProjectionMatrix();
      }
      // AAA tactile slipstream wind-mote sparkle burst when boost-flying!
      if (speedFactor > 0.72 && Math.random() < dt * 10) {
        spawnDustBurst(campusToThree(player.x, player.y, player.z + 0.9), 0.7, 0.5, 0.7, 4, true, 0.16);
      }
      const target = new THREE.Vector3(p3.x, p3.y + 1.18, p3.z);
      const dist = camState.dist + camState.dynDist;
      const desiredPos = new THREE.Vector3(
        target.x + Math.sin(camState.yaw) * Math.cos(camState.pitch) * dist,
        target.y + Math.sin(camState.pitch) * dist + 0.22,
        target.z + Math.cos(camState.yaw) * Math.cos(camState.pitch) * dist
      );
      if (desiredPos.y < 0.7) desiredPos.y = 0.7;
      camera.position.lerp(desiredPos, Math.min(1, dt * 10));
      camera.lookAt(target);
      speedModeEl.textContent = player.speed > 20 ? `极速飞行 ${player.speed.toFixed(0)}m/s` : `自由飞行 ${player.speed.toFixed(0)}m/s`;
    }
    updateShadowFrustum();
    altBadgeEl.textContent = `飞行高 ${player.z.toFixed(1)}m`;
  } else {
    // Ground Walking / Running (3P & 1P)
    avatar.armL.rotation.z *= 0.85;
    avatar.armR.rotation.z *= 0.85;
    const moveSpeed = isSprint ? 12.5 : 5.6;
    if (fwd !== 0 || strafe !== 0) {
      const len = Math.hypot(fwd, strafe);
      const nf = fwd / len, ns = strafe / len;
      const sinY = Math.sin(camState.yaw), cosY = Math.cos(camState.yaw);
      const vx = (-sinY * nf + cosY * ns) * moveSpeed;
      const vy = (cosY * nf + sinY * ns) * moveSpeed;
      const resolved = resolveCollisions(player.x + vx * dt, player.y + vy * dt, 0.45);
      player.speed = Math.hypot(resolved.x - player.x, resolved.y - player.y) / Math.max(dt, 1e-4);
      player.x = resolved.x;
      player.y = resolved.y;

      const targetYaw = Math.atan2(-vx, vy);
      let diff = targetYaw - player.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      player.yaw += diff * Math.min(1, dt * 12);
      updateShadowFrustum();
    } else {
      player.speed = 0;
    }

    const groundZ = getGroundHeight(player.x, player.y);
    if (!player.onGround || player.z > groundZ + 0.02) {
      player.vz -= 16.5 * dt;
      player.z += player.vz * dt;
      if (player.z <= groundZ) {
        player.z = groundZ;
        player.vz = 0;
        player.onGround = true;
      }
    } else {
      player.z += (groundZ - player.z) * Math.min(1, dt * 18);
    }

    avatar.root.position.copy(campusToThree(player.x, player.y, player.z));
    avatar.root.rotation.y = player.yaw;

    if (skillState.active && player.speed < 0.8) {
      // Active standing skill animations per character!
      if (!avatar.isRealGlb) resetCharacterJoints(avatar);
      if (skillState.kind === 'naiwa_kungfu') {
        if (avatar.isRealGlb && avatar.realModel) {
          // Sculpted real Naiwa P2 wide squat & martial arts bounce!
          const blend = Math.min(1.0, skillState.t * 7.5);
          avatar.bodyGroup.position.y = -0.06 * blend;
          avatar.bodyGroup.rotation.set(0.10 * blend, -0.28 * blend, 0.08 * blend);
          avatar.bodyGroup.scale.set(1.0 + 0.14 * blend, 1.0 - 0.16 * blend, 1.0 + 0.08 * blend);
        } else {
          const blend = Math.min(1.0, skillState.t * 7.5);
          avatar.bodyGroup.position.y = -0.22 * blend;
          avatar.bodyGroup.rotation.y = -0.14 * blend;
          avatar.legL.rotation.set(0.42 * blend, 0, -0.62 * blend);
          avatar.legR.rotation.set(0.42 * blend, 0, 0.62 * blend);
          if (avatar.legL.userData.knee) avatar.legL.userData.knee.rotation.set(-0.62 * blend, 0, 0.56 * blend);
          if (avatar.legR.userData.knee) avatar.legR.userData.knee.rotation.set(-0.62 * blend, 0, -0.56 * blend);
          avatar.armR.rotation.set(0.45 * blend, 0, 0.42 * blend);
          if (avatar.armR.userData.elbow) avatar.armR.userData.elbow.rotation.set(0.78 * blend, 0, -1.65 * blend);
          avatar.armL.rotation.set(0.35 * blend, 0, -1.25 * blend);
          if (avatar.armL.userData.elbow) avatar.armL.userData.elbow.rotation.set(0.55 * blend, 0, -0.78 * blend);
        }
        speedModeEl.textContent = '奶娃起势！';
      } else if (skillState.kind === 'thanos_snap') {
        const lift = Math.min(1.0, skillState.t / 1.15);
        if (avatar.isRealGlb) {
          // Real Fortnite-Thanos heroic hover/lean + blazing 6 Infinity Stones!
          avatar.bodyGroup.position.y = 0.22 * lift;
          avatar.bodyGroup.rotation.x = -0.06 * lift;
          avatar.bodyGroup.rotation.y = Math.sin(skillState.t * 1.4) * 0.14;
        } else {
          const flick = skillState.snapped ? Math.max(0, 1 - (skillState.t - 1.55) * 4) * 0.25 : 0;
          avatar.armL.rotation.set(1.52 * lift + flick, 0, -0.18 * lift);
          if (avatar.armL.userData.elbow) avatar.armL.userData.elbow.rotation.set(1.18 * lift, 0, 0.18 * lift);
        }
        if (avatar.gauntletLight) avatar.gauntletLight.intensity = 0.6 + lift * 4.5;
        if (avatar.stoneMats) avatar.stoneMats.forEach((sm) => { sm.emissiveIntensity = 2.0 + lift * 6.0; });
        speedModeEl.textContent = '无限手套充能';
      } else if (skillState.kind === 'doubao_cheer') {
        const spin = Math.min(Math.PI * 2, (skillState.t / 0.85) * Math.PI * 2);
        avatar.bodyGroup.rotation.y = spin;
        avatar.armL.rotation.set(2.3, 0, -0.55);
        avatar.armR.rotation.set(2.3, 0, 0.55);
        speedModeEl.textContent = '元气比耶';
      } else {
        if (avatar.isVrmRig) {
          avatar.bodyGroup.rotation.x *= 0.85;
          avatar.bodyGroup.rotation.z *= 0.85;
          animateVrmHumanoid(avatar.vrmBones, 'skill', player.animPhase, nowSec, false, skillState.t, activeCharId === 'female_student', dt);
        } else {
          avatar.armR.rotation.set(2.45, 0, 0.45 + Math.sin(skillState.t * 10) * 0.28);
        }
        speedModeEl.textContent = '校园致意';
      }
    } else if (player.speed > 0.3) {
      player.animPhase += dt * (isSprint ? 13.0 : 8.2);
      const amp = isSprint ? 0.85 : 0.48;
      const s = Math.sin(player.animPhase);
      if (avatar.isVrmRig) {
        avatar.bodyGroup.scale.set(1, 1, 1);
        const bobTarget = Math.abs(Math.sin(player.animPhase)) * (isSprint ? 0.085 : 0.036);
        avatar.bodyGroup.position.y += (bobTarget - avatar.bodyGroup.position.y) * Math.min(1, dt * 16);
        // Smoothly settle flight pitch/bank back to crisp upright ground run!
        avatar.bodyGroup.rotation.x *= Math.exp(-dt * 10);
        avatar.bodyGroup.rotation.y *= Math.exp(-dt * 10);
        avatar.bodyGroup.rotation.z *= Math.exp(-dt * 10);
        animateVrmHumanoid(avatar.vrmBones, 'move', player.animPhase, nowSec, isSprint, 0, activeCharId === 'female_student', dt);
      } else if (avatar.isRealGlb) {
        // Cute energetic bounce + forward lean + waddle sway for real GLB Thanos & Naiwa!
        avatar.bodyGroup.scale.set(1, 1, 1);
        avatar.bodyGroup.position.y = Math.abs(Math.sin(player.animPhase)) * (isSprint ? 0.14 : 0.08);
        avatar.bodyGroup.rotation.set(isSprint ? -0.10 : -0.05, 0, s * 0.06);
      } else {
        resetCharacterJoints(avatar);
        avatar.legL.rotation.x = s * amp;
        avatar.legR.rotation.x = -s * amp;
        avatar.armL.rotation.x = -s * amp * 0.9;
        avatar.armR.rotation.x = s * amp * 0.9;
        if (avatar.ponytail) {
          avatar.ponytail.rotation.x = Math.abs(s) * 0.28 + (isSprint ? 0.35 : 0.12);
          avatar.ponytail.rotation.z = Math.cos(player.animPhase) * 0.12;
        }
        avatar.bodyGroup.position.y = Math.abs(Math.cos(player.animPhase)) * (isSprint ? 0.08 : 0.035);
        avatar.bodyGroup.rotation.x = isSprint ? -0.10 : -0.03;
      }
      if (isSprint && Math.random() < dt * 9) {
        spawnDustBurst(campusToThree(player.x, player.y, player.z + 0.08), 0.35, 0.15, 0.35, 3, false, 0.15);
      }
      speedModeEl.textContent = isSprint ? '奔跑中' : '漫步中';
    } else {
      if (avatar.isVrmRig) {
        avatar.bodyGroup.scale.set(1, 1, 1);
        avatar.bodyGroup.position.y *= Math.exp(-dt * 10);
        avatar.bodyGroup.rotation.x *= Math.exp(-dt * 10);
        avatar.bodyGroup.rotation.y *= Math.exp(-dt * 10);
        avatar.bodyGroup.rotation.z *= Math.exp(-dt * 10);
        animateVrmHumanoid(avatar.vrmBones, 'idle', 0, nowSec, false, 0, activeCharId === 'female_student', dt);
      } else if (avatar.isRealGlb) {
        avatar.bodyGroup.scale.lerp(new THREE.Vector3(1, 1, 1), Math.min(1, dt * 10));
        avatar.bodyGroup.position.y = Math.sin(now * 0.0025) * 0.015;
        avatar.bodyGroup.rotation.x *= 0.85;
        avatar.bodyGroup.rotation.y *= 0.85;
        avatar.bodyGroup.rotation.z *= 0.85;
      } else {
        avatar.legL.rotation.x *= 0.82;
        avatar.legR.rotation.x *= 0.82;
        avatar.armL.rotation.x *= 0.82;
        avatar.armR.rotation.x *= 0.82;
        avatar.legL.rotation.z *= 0.82;
        avatar.legR.rotation.z *= 0.82;
        avatar.armL.rotation.z *= 0.82;
        avatar.armR.rotation.z *= 0.82;
        if (avatar.armL.userData.elbow) avatar.armL.userData.elbow.rotation.set(0, 0, 0);
        if (avatar.armR.userData.elbow) avatar.armR.userData.elbow.rotation.set(0, 0, 0);
        if (avatar.legL.userData.knee) avatar.legL.userData.knee.rotation.set(0, 0, 0);
        if (avatar.legR.userData.knee) avatar.legR.userData.knee.rotation.set(0, 0, 0);
        avatar.bodyGroup.position.y = Math.sin(now * 0.0025) * 0.015; // subtle breathing idle
        avatar.bodyGroup.rotation.x *= 0.82;
        avatar.bodyGroup.rotation.y *= 0.82;
      }
      speedModeEl.textContent = '站立';
    }

    const p3 = campusToThree(player.x, player.y, player.z);
    if (cameraMode === '1p') {
      const eye = new THREE.Vector3(p3.x, p3.y + (avatar.eyeHeight || 1.62), p3.z);
      camera.position.copy(eye);
      const lookDir = new THREE.Vector3(
        -Math.sin(camState.yaw) * Math.cos(camState.pitch),
        -Math.sin(camState.pitch),
        -Math.cos(camState.yaw) * Math.cos(camState.pitch)
      );
      camera.lookAt(eye.clone().add(lookDir));
    } else {
      // Genshin-style prominent hero camera: character fills ~48% viewport height with dynamic sprint pullback & FOV boost!
      const isActivelyRunning = player.speed > 0.3 && isSprint;
      const wantDyn = isActivelyRunning ? 0.55 : (player.speed > 0.3 ? 0.16 : 0.0);
      camState.dynDist += (wantDyn - camState.dynDist) * Math.min(1, dt * 6);
      const wantFov = isActivelyRunning ? 52.5 : 48.0;
      if (Math.abs(camera.fov - wantFov) > 0.05) {
        camera.fov += (wantFov - camera.fov) * Math.min(1, dt * 6);
        camera.updateProjectionMatrix();
      }
      const target = new THREE.Vector3(p3.x, p3.y + (avatar.camTargetY || 1.18), p3.z);
      const dist = camState.dist + camState.dynDist;
      const desiredPos = new THREE.Vector3(
        target.x + Math.sin(camState.yaw) * Math.cos(camState.pitch) * dist,
        target.y + Math.sin(camState.pitch) * dist + 0.16,
        target.z + Math.cos(camState.yaw) * Math.cos(camState.pitch) * dist
      );
      if (desiredPos.y < p3.y + 0.55) desiredPos.y = p3.y + 0.55;
      const safeCamPos = resolveCameraSpringArm(target, desiredPos);
      camera.position.lerp(safeCamPos, Math.min(1, dt * 14));
      camera.lookAt(target);
    }
    altBadgeEl.textContent = `高度 ${player.z.toFixed(1)}m`;
  }

  if (snowPoints.visible) {
    const pos = snowGeo.attributes.position.array;
    for (let i = 0; i < snowCount; i++) {
      pos[i * 3 + 1] -= 5.2 * dt;
      pos[i * 3] += Math.sin(now * 0.001 + i) * 0.4 * dt;
      if (pos[i * 3 + 1] < 0) pos[i * 3 + 1] = 80;
    }
    snowGeo.attributes.position.needsUpdate = true;
  }

  posXYEl.textContent = `X:${player.x.toFixed(0)}m Y:${player.y.toFixed(0)}m`;
  drawMinimap();
  updateLabels();

  // Always-on Genshin-style soft ACES Filmic Bloom for dreamy sunlit highlights, glowing clouds & rim-lit heroes!
  composer.render();
}

async function init() {
  try {
    buildCharacterGrid();
    progressFill.style.width = '18%';
    loadingText.textContent = '正在加载校园底图配置…';
    const resp = await fetch('../data/campus_layout.json');
    layout = await resp.json();
    buildCollidersAndUI(layout);
    updateKeyHints();

    progressFill.style.width = '30%';
    loadingText.textContent = '正在下载 Blender 精修 3D 校园模型…';
    const loader = new GLTFLoader();
    const dracoLoader = new DRACOLoader();
    dracoLoader.setDecoderPath('./vendor/three/examples/jsm/libs/draco/gltf/');
    loader.setDRACOLoader(dracoLoader);
    charGltfLoader = loader;
    const gltf = await loader.loadAsync('../assets/campus_qingpu_refined.glb', (xhr) => {
      if (xhr.total > 0) {
        const pct = Math.min(92, 30 + Math.round((xhr.loaded / xhr.total) * 62));
        progressFill.style.width = `${pct}%`;
        loadingText.textContent = `正在加载 3D 校园资产… ${(xhr.loaded / 1048576).toFixed(1)} / ${(xhr.total / 1048576).toFixed(1)} MB (${pct}%)`;
      }
    });

    progressFill.style.width = '95%';
    loadingText.textContent = '正在构建法线贴图与物理天光反射…';
    campusModelGroup = gltf.scene;

    const noShadowPrefixes = ['ground_', 'sports_zone', 'Soccer_Pitch', 'Basketball_Court', 'Qingpu_SouthGate', 'Shengde_Pond', 'Sign_', 'Plaque_'];
    camBlockMeshes = [];
    campusModelGroup.traverse((obj) => {
      if (obj.isMesh) {
        if (obj.name.startsWith('bld_') && !obj.name.includes('bridge')) camBlockMeshes.push(obj);
        const skipCast = noShadowPrefixes.some((p) => obj.name.startsWith(p));
        obj.castShadow = !skipCast;
        obj.receiveShadow = !obj.name.startsWith('Sign_') && !obj.name.startsWith('Plaque_');
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (m.map) m.map.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
          if (m.normalMap) {
            m.normalMap.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
            // Enhance micro-relief normal depth on CC0 stone pavers, Jiangnan clay tiles, bricks, cobbles & bark!
            m.normalScale = new THREE.Vector2(1.32, 1.32);
          }
          // Subtle realistic specular sheen on Jiangnan clay roof tiles & granite pavers
          if (m.name && (m.name.includes('Roof_Jiangnan') || m.name.includes('Plaza_Granite'))) {
            m.envMapIntensity = 0.82;
          }
          // Botanical leaf-cluster, grass tufts, pampas reeds & shrub cards: crisp double-sided alpha cutout + GPU wind sway!
          if (obj.name.includes('botanical_foliage') || (m.name && (m.name.startsWith('Mat_Leaf_') || m.name.startsWith('Mat_Foliage_')))) {
            m.side = THREE.DoubleSide;
            m.alphaTest = 0.36;
            m.transparent = false;
            m.depthWrite = true;
            if (!m.userData._windInjected) {
              m.userData._windInjected = true;
              m.onBeforeCompile = (shader) => {
                shader.uniforms.uWindTime = genshinUniforms.uTime;
                shader.vertexShader = shader.vertexShader
                  .replace('#include <common>', '#include <common>\nuniform float uWindTime;')
                  .replace(
                    '#include <begin_vertex>',
                    `#include <begin_vertex>
                     float wAmp = clamp(position.y * 0.045, 0.0, 0.16);
                     transformed.x += sin(uWindTime * 2.1 + position.x * 0.35 + position.z * 0.28) * wAmp;
                     transformed.z += cos(uWindTime * 1.7 + position.z * 0.32) * wAmp * 0.7;`
                  );
              };
            }
          }
          // Glossy sky-reflective architectural glass windows & skylights
          if (m.name && (m.name.includes('Window_MullionGlass') || m.name.includes('Skylight_BlueGreen'))) {
            m.roughness = 0.05;
            m.metalness = 0.34;
            m.envMapIntensity = 2.25;
          }
          // Carved 3D granite boulders: crisp relief normal lighting right on the rock!
          if (m.name && m.name.startsWith('Mat_Boulder_')) {
            if (m.normalMap) m.normalScale = new THREE.Vector2(1.45, 1.45);
          }
          // Upgrade 盛德池 pond water to custom animated GLSL Genshin Water Shader!
          if (obj.name.includes('Shengde_Pond') || (m.name && m.name.includes('Pond_LotusWater'))) {
            if (!genshinWaterMat) genshinWaterMat = createGenshinWaterMaterial();
            obj.material = genshinWaterMat;
            pondWaterMat = genshinWaterMat;
          }
          if (obj.name.startsWith('Sign_') || obj.name.startsWith('Plaque_')) {
            m.polygonOffset = true;
            m.polygonOffsetFactor = -2;
            if (m.transparent) {
              m.alphaTest = 0.25;
              m.depthWrite = true;
            }
          }
        }
      }
    });
    scene.add(campusModelGroup);

    // Pre-index campus structures vs ground surfaces for 灭建国 Infinity Snap & Time Stone Restore!
    campusTargets = [];
    groundTargets = [];
    const seenGroundMats = new Set();
    const isGroundObj = (name) => (
      name.startsWith('ground_') || name === 'sports_zone' || name === 'Soccer_Pitch_Textured'
      || name.startsWith('Basketball_Court') || name === 'Qingpu_SouthGate_Markings' || name === 'Shengde_Pond_Water'
    );
    const boxTmp = new THREE.Box3();
    for (const child of campusModelGroup.children) {
      if (isGroundObj(child.name || '')) {
        child.traverse((o) => {
          if (o.isMesh && o.material) {
            const mats = Array.isArray(o.material) ? o.material : [o.material];
            for (const m of mats) {
              if (!seenGroundMats.has(m)) {
                seenGroundMats.add(m);
                groundTargets.push({ mat: m, origColor: m.color ? m.color.clone() : null });
              }
            }
          }
        });
      } else {
        boxTmp.setFromObject(child);
        const center3 = new THREE.Vector3();
        const span = new THREE.Vector3();
        boxTmp.getCenter(center3);
        boxTmp.getSize(span);
        campusTargets.push({
          obj: child,
          center3,
          span,
          origScale: child.scale.clone(),
          distFromOrigin: 0,
          vanishing: false,
        });
      }
    }

    // Load genuine CC0 photo-scanned 3D botanical tree prototypes ONCE & render ~180 trees via GPU InstancedMesh!
    try {
      loadingText.textContent = '正在 GPU 实例化真实 3D 树木生态…';
      const [instResp, treeGltf] = await Promise.all([
        fetch('../data/trees_instances.json'),
        loader.loadAsync('../assets/real_trees_kit.glb'),
      ]);
      const treeInstances = await instResp.json();
      const byProto = new Map();
      for (const ti of treeInstances) {
        if (!byProto.has(ti.proto)) byProto.set(ti.proto, []);
        byProto.get(ti.proto).push(ti);
      }
      const SPECIES_TINT = {
        green:       [0.86, 1.00, 0.80],
        cedar:       [0.68, 0.86, 0.72],
        metasequoia: [1.02, 0.96, 0.68],
        ginkgo:      [1.48, 1.24, 0.42],
        maple:       [1.45, 0.54, 0.40],
        sakura:      [1.42, 1.04, 1.18],
      };
      const treeGroup = new THREE.Group();
      treeGroup.name = 'CC0_Real_3D_Trees_Instanced';
      const dummy = new THREE.Object3D();
      const tmpColor = new THREE.Color();

      for (const [protoId, list] of byProto.entries()) {
        const prefix = `TreeProto_${protoId}`;
        const protoParts = [];
        treeGltf.scene.traverse((obj) => {
          if (!obj.isMesh) return;
          let cur = obj;
          let matched = false;
          while (cur) {
            if (cur.name && cur.name.startsWith(prefix)) { matched = true; break; }
            cur = cur.parent;
          }
          if (matched) protoParts.push(obj);
        });
        for (const part of protoParts) {
          const mat = part.material.clone();
          const mn = (mat.name || '').toLowerCase();
          const isFoliage = mn.includes('leaf') || mn.includes('leaves') || mn.includes('twig') || mn.includes('needle') || mn.includes('foliage') || mn.includes('blossom') || mn.includes('flower') || mn.includes('searsia');
          if (mat.map) mat.map.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
          if (isFoliage) {
            mat.side = THREE.DoubleSide;
            mat.alphaTest = 0.34;
            mat.transparent = false;
            mat.depthWrite = true;
            mat.roughness = Math.max(0.72, mat.roughness || 0.78);
            mat.color.setHex(0xffffff);
          } else {
            mat.roughness = Math.max(0.84, mat.roughness || 0.88);
          }
          const instMesh = new THREE.InstancedMesh(part.geometry, mat, list.length);
          instMesh.castShadow = true;
          instMesh.receiveShadow = true;
          const baseColors = [];
          for (let i = 0; i < list.length; i++) {
            const ti = list[i];
            const p3 = campusToThree(ti.x, ti.y, ti.z || 0.04);
            dummy.position.copy(p3);
            dummy.rotation.set(0, ti.yaw || 0, 0);
            const xy = ti.h * (ti.xy || 1.0);
            dummy.scale.set(xy, ti.h, xy);
            dummy.updateMatrix();
            instMesh.setMatrixAt(i, dummy.matrix);
            if (isFoliage) {
              const rgb = SPECIES_TINT[ti.species] || [0.92, 1.0, 0.88];
              const jitter = 0.92 + ((i * 37) % 17) * 0.01;
              tmpColor.setRGB(rgb[0] * jitter, rgb[1] * jitter, rgb[2] * jitter);
            } else {
              const j = 0.90 + ((i * 29) % 19) * 0.01;
              tmpColor.setRGB(j, j, j);
            }
            instMesh.setColorAt(i, tmpColor);
            baseColors.push(tmpColor.clone());
          }
          instMesh.instanceMatrix.needsUpdate = true;
          if (instMesh.instanceColor) instMesh.instanceColor.needsUpdate = true;
          instMesh.computeBoundingSphere();
          treeGroup.add(instMesh);
          instancedTreeParts.push({
            mesh: instMesh,
            isFoliage,
            baseColors,
            items: list,
            dists: new Float32Array(list.length),
            vanished: new Uint8Array(list.length),
          });
        }
      }
      scene.add(treeGroup);
    } catch (treeErr) {
      console.warn('CC0 Real 3D Trees optional load skipped:', treeErr);
    }

    window.__CAMPUS_APP__ = {
      layout, player, camState, teleportTo, setCameraMode,
      switchCharacter, triggerCharacterSkill, toggleCharModal,
      toggleSatellite, toggleLabels, applyWeather, toggleQuality, resolveCollisions, getGroundHeight,
    };

    applyWeather(0);

    const params = new URLSearchParams(window.location.search);
    if (params.get('lm')) {
      const found = layout.landmarks.find((l) => l.id === params.get('lm'));
      if (found) teleportTo(found.pos[0], found.pos[1], found.look_at, found.name);
    } else {
      // Default Genshin-proportion 3rd-person framing: hero fills ~52% viewport height facing South Gate & 吉余楼!
      camState.pitch = 0.12;
      camState.dist = 3.45;
      teleportTo(68.0, -135.8, [68.0, -116.0, 4.5], null);
    }
    if (params.get('cam')) setCameraMode(params.get('cam'), true);
    if (params.get('sat') === '1') toggleSatellite(true);
    if (params.get('labels') === '0') toggleLabels(false);
    if (params.get('weather')) {
      const idx = WEATHERS.findIndex((w) => w.key === params.get('weather'));
      if (idx >= 0) applyWeather(idx);
    }

    // Immediately load the 0.44MB Genshin-grade rigged Haizhou Boy protagonist BEFORE hiding loading mask!
    loadingText.textContent = '正在加载二次元精模主角（海高枣红校服）…';
    const boyTpl = await loadExternalCharTemplate('male_student');
    if (boyTpl && activeCharId === 'male_student') {
      attachRealGlbToAvatar('male_student', boyTpl);
    }

    progressFill.style.width = '100%';
    loadingMask.classList.add('hidden');
    showToast('✨ 欢迎来到原神级光影 · 海州高级中学！按 P 切换角色，按 R 释放技能');
    animate(performance.now());
    // Silently preload the remaining 4 high-detail community character GLBs in background!
    Promise.all([
      loadExternalCharTemplate('female_student'),
      loadExternalCharTemplate('naiwa'),
      loadExternalCharTemplate('doubao'),
      loadExternalCharTemplate('miejianguo'),
    ]).catch(() => {});
  } catch (err) {
    console.error(err);
    loadingText.textContent = `加载失败：${err.message}`;
  }
}

init();
