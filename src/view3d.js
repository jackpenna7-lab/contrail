'use strict';
// =======================================================================================
// Contrail 3D — three.js scene: satellite terrain + elevation, physically based sky,
// cloud deck + volumetric-looking cumulus, PBR aircraft with runtime liveries,
// web-ocean (WebGPU) ocean scene with a WebGL fallback.
// =======================================================================================
// one engine only: hero previews and 'Enter 3D' used to race and could each build a full renderer + scene
function start3D() { return window.__s3dP || (window.__s3dP = _start3D().catch((e) => { window.__s3dP = null; throw e; })); }
async function _start3D() {
  const THREE = await import('three');
  const { OrbitControls } = await import('three/addons/controls/OrbitControls.js');
  const { Sky } = await import('three/addons/objects/Sky.js');
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
  const SkeletonUtils = await import('three/addons/utils/SkeletonUtils.js');
  const { Lensflare, LensflareElement } = await import('three/addons/objects/Lensflare.js');
  const { toCreasedNormals, mergeVertices, mergeGeometries } = await import('three/addons/utils/BufferGeometryUtils.js');
  let Bloom = null;
  const D2R = Math.PI / 180, R2D = 180 / Math.PI, FT = 0.3048, KT = 0.514444, RE = 6378137;
  const AMV = 'https://cdn.jsdelivr.net/gh/amvlab/aircraft-models@main/models/';
  const FR = 'https://cdn.jsdelivr.net/gh/Flightradar24/fr24-3d-models@master/models/';
  const QUAL = {
    low: { grass: null, trees: null, pr: 4, aa: false, seg: 20, cruise: [[12, 1], [9, 1], [6, 1]], low: [[15, 1], [12, 1], [9, 1]], puffs: 0, traffic: 5, shadows: false, contrail: false, bloom: false, oct: 3, oceanScale: 1, vol: false, osm: 1 },
    high: { grass: [{ n: 200000, r: 12 }, { n: 160000, r: 38 }, { n: 150000, r: 115 }], trees: { n: 9000, r: 1000 }, tuft: { n: 180000, r: 520 }, pr: 4, aa: true, seg: 28, cruise: [[13, 2], [10, 1], [7, 1], [5, 1]], low: [[16, 2], [13, 1], [10, 1], [7, 1]], puffs: 380, traffic: 14, shadows: true, contrail: true, bloom: false, oct: 5, oceanScale: 1, vol: true, volSteps: 34, volLight: 4, volScale: 1, osm: 2 },
    ultra: { grass: [{ n: 320000, r: 13 }, { n: 230000, r: 40 }, { n: 220000, r: 140 }], trees: { n: 26000, r: 1600 }, tuft: { n: 260000, r: 650 }, pr: 4, aa: true, seg: 36, cruise: [[14, 3], [12, 1], [10, 1], [8, 1], [6, 1]], low: [[17, 3], [15, 1], [13, 1], [11, 1], [8, 1]], puffs: 1100, traffic: 28, shadows: true, contrail: true, bloom: false, oct: 6, oceanScale: 1, vol: true, volSteps: 44, volLight: 4, volScale: 1, osm: 2 },
  };
  let Q = QUAL[CTX.S.quality] || QUAL.high;

  // ---------------- renderer / scene ----------------
  const host = document.getElementById('v3d');
  // d17: no MSAA on Retina-class displays (DPR >= 1.5): native resolution already resolves edges; 4x MSAA at 3456x2234 cost far more than it bought
  // d18: logarithmic depth writes gl_FragDepth from every fragment, which switches off Apple GPUs' hidden-surface removal and
  // early-Z (every overlapping layer gets fully shaded at 6.8 Mpx). Standard depth with a near plane that follows the camera
  // keeps precision where it matters. localStorage contrail.logz=true restores the old mode.
  const LOGZ = (() => { try { return JSON.parse(localStorage.getItem('contrail.logz') || 'false') === true; } catch (e) { return false; } })();
  const renderer = new THREE.WebGLRenderer({ antialias: Q.aa && (devicePixelRatio || 1) < 1.5, logarithmicDepthBuffer: LOGZ, alpha: true, powerPreference: 'high-performance', preserveDrawingBuffer: false, stencil: false });
  renderer.domElement.className = 'three';
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, Q.pr));
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.72;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = Q.shadows; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false; // d17: shadow map redrawn only when something moved (see frame)
  const iframe = document.createElement('iframe'); iframe.title = 'ocean';
  host.appendChild(iframe); host.appendChild(renderer.domElement);
  const scene = new THREE.Scene(); window.__TRIS = () => { const M = {}; scene.traverseVisible((o) => { if (!o.isMesh && !o.isPoints) return; const g = o.geometry; if (!g) return; let t = g.index ? g.index.count / 3 : (g.attributes.position ? g.attributes.position.count / 3 : 0); if (g.isInstancedBufferGeometry) t *= g.instanceCount === Infinity ? 1 : g.instanceCount; if (o.isInstancedMesh) t *= o.count; let k = o.name || o.type; let p = o.parent; while (!/./.test(k) && p) { k = p.name; p = p.parent; } if (o.material && o.material.type === "ShaderMaterial" && !o.name) k = "shader"; for (let q = o.parent, d = 0; q && d < 6; q = q.parent, d++) if (q.name === "plane") { k = "plane"; break; } k = k.split(":")[0].slice(0, 24); const e = M[k] || (M[k] = [0, 0]); e[0]++; e[1] += t; }); return Object.entries(M).sort((a, b) => b[1][1] - a[1][1]).slice(0, 25).map(([k, [n, t]]) => k + " " + n + "d " + Math.round(t / 1000) + "kt"); };
  const camera = new THREE.PerspectiveCamera(55, 1, 0.3, 3e6);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true; controls.dampingFactor = 0.08; controls.maxPolarAngle = Math.PI * 0.97; controls.zoomSpeed = 0.8;
  const sun = new THREE.DirectionalLight(0xffffff, 3); scene.add(sun); scene.add(sun.target);
  sun.shadow.mapSize.set(CTX.S.quality === 'ultra' ? 2048 : 1024, CTX.S.quality === 'ultra' ? 2048 : 1024);
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03; sun.castShadow = Q.shadows;
  const hemi = new THREE.HemisphereLight(0xbfd4ff, 0x4a4036, 0.6); scene.add(hemi);
  const sky = new Sky(); sky.scale.setScalar(9e5); scene.add(sky);
  // tame the HDR sun disc (19000x) so Ultra bloom can't blow out into a hard-edged ellipse
  sky.material.fragmentShader = sky.material.fragmentShader.replace('19000.0', '1800.0');
  const envScene = new THREE.Scene(); const envSky = new Sky(); envSky.scale.setScalar(1000); envScene.add(envSky);
  const pmrem = new THREE.PMREMGenerator(renderer); let envRT = null;
  // subtle sun lens flare (generated textures)
  function flareTex(kind) {
    const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); const gr = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    if (kind === 0) { gr.addColorStop(0, 'rgba(255,250,240,1)'); gr.addColorStop(0.08, 'rgba(255,240,215,.9)'); gr.addColorStop(0.25, 'rgba(255,210,160,.25)'); gr.addColorStop(1, 'rgba(255,200,150,0)'); }
    else if (kind === 1) { gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.75, 'rgba(180,210,255,.05)'); gr.addColorStop(0.9, 'rgba(200,230,255,.22)'); gr.addColorStop(1, 'rgba(200,230,255,0)'); }
    else { gr.addColorStop(0, 'rgba(255,230,200,.35)'); gr.addColorStop(1, 'rgba(255,230,200,0)'); }
    g.fillStyle = gr; g.fillRect(0, 0, 256, 256); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }
  const flare = new Lensflare(); const ft0 = flareTex(0), ft1 = flareTex(1), ft2 = flareTex(2);
  flare.addElement(new LensflareElement(ft0, 420, 0, new THREE.Color(1, 0.95, 0.88)));
  flare.addElement(new LensflareElement(ft2, 60, 0.35, new THREE.Color(0.9, 0.85, 1)));
  flare.addElement(new LensflareElement(ft1, 140, 0.6, new THREE.Color(0.8, 0.9, 1)));
  flare.addElement(new LensflareElement(ft2, 90, 0.85, new THREE.Color(1, 0.9, 0.75)));
  flare.addElement(new LensflareElement(ft1, 220, 1.05, new THREE.Color(0.75, 0.85, 1)));
  flare.renderOrder = 20; scene.add(flare);
  scene.fog = new THREE.FogExp2(0xb8b0a8, 8e-6);

  // ---------------- geo helpers ----------------
  let origin = { lat: 0, lon: 0 };
  const toLocal = (lat, lon, alt = 0, out = new THREE.Vector3()) => out.set((lon - origin.lon) * D2R * RE * Math.cos(origin.lat * D2R), alt, -(lat - origin.lat) * D2R * RE);
  const toGeo = (x, z) => [origin.lat - z / RE * R2D, origin.lon + x / (RE * Math.cos(origin.lat * D2R)) * R2D];
  const lon2x = (lon, z) => (lon + 180) / 360 * 2 ** z;
  const lat2y = (lat, z) => (1 - Math.log(Math.tan(lat * D2R) + 1 / Math.cos(lat * D2R)) / Math.PI) / 2 * 2 ** z;
  const x2lon = (x, z) => x / 2 ** z * 360 - 180;
  const y2lat = (y, z) => { const n = Math.PI - 2 * Math.PI * y / 2 ** z; return R2D * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n))); };

  // curvature: drop vertices by d^2/2R relative to the camera (in the vertex shader)
  const CURV = `
    #ifdef USE_CURV
    { vec4 wp = modelMatrix * vec4(transformed, 1.0); vec2 dd = wp.xz - cameraPosition.xz; wp.y -= dot(dd, dd) / 12756274.0; transformed = (inverse(modelMatrix) * wp).xyz; }
    #endif`;
  // d17: vegetation never grows under or around aircraft. Every frame the nearest low/ground aircraft publish an exclusion circle
  // (half their length/span + 14 m for gear, engines and the GSE around them); grass blades, tufts, clumps and patches inside are culled on the GPU.
  const VEX = { uPl: { value: Array.from({ length: 32 }, () => new THREE.Vector4()) }, uPlN: { value: 0 } };
  const VEX_GLSL = `uniform vec4 uPl[32]; uniform int uPlN;
    bool vexHit(vec2 p) { for (int i = 0; i < 32; i++) { if (i >= uPlN) break; vec2 d = p - uPl[i].xy; if (dot(d, d) < uPl[i].z * uPl[i].z) return true; } return false; }`;
  function vegEx(mat) {
    if (!mat || mat.userData.vex) return mat; mat.userData.vex = true; mat.defines = mat.defines || {}; mat.defines.USE_VEGEX = '';
    const prev = mat.onBeforeCompile;
    mat.onBeforeCompile = (sh, r) => { if (prev) prev(sh, r); sh.uniforms.uPl = VEX.uPl; sh.uniforms.uPlN = VEX.uPlN;
      sh.vertexShader = VEX_GLSL + '\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifdef USE_INSTANCING\n if (vexHit((modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xz)) transformed = vec3(0.0);\n#endif'); };
    mat.needsUpdate = true; return mat;
  }
  function vexUpdate() { const L = []; const c = camera.position;
    for (const r of planes.values()) { if (!r.meta || !r.ready) continue; const p = r.group.position; const agl = p.y - (r.groundY != null ? r.groundY : r.terrH || 0); if (agl > 60) continue;
      const d2 = (p.x - c.x) ** 2 + (p.z - c.z) ** 2; if (d2 > 2500 * 2500) continue; L.push([d2, p.x, p.z, Math.max(r.meta.len, r.meta.span || 0) * 0.5 + 14]); }
    if (tgt && tgt.meta && !L.some((x) => x[1] === tgt.group.position.x)) { const p = tgt.group.position; L.push([0, p.x, p.z, Math.max(tgt.meta.len, tgt.meta.span || 0) * 0.5 + 14]); }
    L.sort((a, b) => a[0] - b[0]); const n = Math.min(12, L.length); for (let i = 0; i < n; i++) VEX.uPl.value[i].set(L[i][1], L[i][2], L[i][3], 0); VEX.uPlN.value = n; }
  function curved(mat) {
    mat.defines = mat.defines || {}; mat.defines.USE_CURV = '';
    const prev = mat.onBeforeCompile;
    mat.onBeforeCompile = (sh, r) => { if (prev) prev(sh, r); sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + CURV); };
    return mat;
  }


  // ---------------- ground micro-detail: CC0 PBR (ambientCG) grass / soil / asphalt / concrete ----------------
  // Satellite imagery stays the base colour (it is the real ground); within ~1.5 km of the camera a world-space
  // PBR layer chosen from the imagery colour (green -> grass, brown -> soil, dark grey -> asphalt, light grey ->
  // concrete) adds texture, normals and roughness. A second rotated, 4.3x larger sample breaks up tiling.
  const GDT = { alb: null, nr: null, u: { uGAlb: { value: null }, uGNr: { value: null }, uGOn: { value: 0 } } };
  // 2K-per-layer PBR atlases: KTX2 (ETC1S albedo, UASTC normal+roughness; stays GPU-compressed, full mip chain),
  // falling back to the JPEG atlases if the Basis transcoder can't load. Max anisotropy (16x on M1).
  let ktx2P = null; const ktx2 = () => ktx2P || (ktx2P = import('three/addons/loaders/KTX2Loader.js').then(({ KTX2Loader }) => new KTX2Loader().setTranscoderPath('https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/libs/basis/').detectSupport(renderer)));
  function pbrAtlas(base, ua, un, done, jbase = base, nbase = base) {
    const fix = (t, srgb) => { t.flipY = false; t.anisotropy = renderer.capabilities.getMaxAnisotropy(); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.needsUpdate = true; return t; };
    const jpg = () => { const ld = new THREE.TextureLoader(); let nl = 0; const ok = () => { if (++nl === 2) done && done('jpg'); };
      ua.value = fix(ld.load('textures/' + jbase + '_albedo.jpg', ok, undefined, () => console.warn(jbase + ' textures missing')), true); un.value = fix(ld.load('textures/' + jbase + '_nr.jpg', ok), false); };
    ktx2().then((L) => Promise.all([L.loadAsync('textures/' + base + '_albedo.ktx2'), L.loadAsync('textures/' + nbase + '_nr.ktx2')])).then(([a, n]) => { ua.value = fix(a, true); un.value = fix(n, false); done && done('ktx2'); }).catch((e) => { console.warn(base + ': KTX2 unavailable, using JPEG', e && e.message); jpg(); });
  }
  // d13: 4K-per-layer albedo atlas (4096×16384, max-quality ETC1S → BC7/ASTC on the GPU, full Lanczos mip chain, 16× aniso) where the
  // GPU allows 16k textures (all Apple Silicon); normal/roughness stays the 2K UASTC set (4K normals were 70 MB for no visible gain)
  // d14: the 4096×16384 ETC1S atlas exceeds the Basis transcoder's per-image block limit (it silently fell back to the 2K JPEG),
  // so 4K now ships as 4-layer texture arrays (4096² per layer): seamless repeat wrapping (no atlas seams in the mips). Albedo
  // carries roughness in alpha; the 4K normals use Basis normal mode (X in RGB, Y in A: ~+5 dB over plain ETC1S, ~+6 dB over the 2K set). Older GPUs / load failure → the 2K atlas path.
  const G4K = renderer.capabilities.isWebGL2 !== false && renderer.capabilities.maxTextureSize >= 4096 && !/no4k/.test(location.hash); let GARR = G4K;
  if (G4K) ktx2().then((L) => Promise.all([L.loadAsync('textures/ground4k_ar_arr.ktx2'), L.loadAsync('textures/ground4k_n_arr.ktx2')])).then(([a, n]) => {
    for (const [t, srgb] of [[a, true], [n, false]]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = renderer.capabilities.getMaxAnisotropy(); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.needsUpdate = true; }
    GDT.u.uGAlb.value = a; GDT.u.uGNr.value = n; GDT.u.uGOn.value = 1; console.log('3D: ground PBR 4K arrays');
  }).catch((e) => { console.warn('3D: 4K ground arrays unavailable', e); });
  else pbrAtlas('ground', GDT.u.uGAlb, GDT.u.uGNr, (k) => { GDT.u.uGOn.value = 1; console.log('3D: ground PBR atlas', k, '2K'); }, 'ground', 'ground');
  const GDT_FS = (GARR ? `
    uniform highp sampler2DArray uGAlb, uGNr;
    vec4 gSample(highp sampler2DArray t, vec2 u, float L) { return textureGrad(t, vec3(u, L), dFdx(u), dFdy(u)); }` : `
    uniform sampler2D uGAlb, uGNr;
    vec4 gSample(sampler2D t, vec2 u, float L) { vec2 f = fract(u); vec2 g = vec2(1.0, 0.25); return textureGrad(t, vec2(f.x, (L + 0.004 + f.y * 0.992) * 0.25), dFdx(u) * g, dFdy(u) * g); }`) + `
    uniform float uGOn; varying vec3 vGW;
    const vec3 GMEAN[4] = vec3[4](vec3(0.102, 0.131, 0.026), vec3(0.327, 0.303, 0.107), vec3(0.18), vec3(0.49));
    const float GTILE[4] = float[4](2.4, 3.5, 4.5, 5.5);
    vec2 gRot(vec2 p) { return vec2(0.8 * p.x - 0.6 * p.y, 0.6 * p.x + 0.8 * p.y); }
  `;
  function groundDetail(mat, force = -1) {
    const prev = mat.onBeforeCompile;
    mat.onBeforeCompile = (sh, r) => {
      if (prev) prev(sh, r); Object.assign(sh.uniforms, GDT.u);
      sh.vertexShader = 'varying vec3 vGW;\n' + sh.vertexShader.replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n vGW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = GDT_FS + sh.fragmentShader.replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        float gDist = length(vGW - cameraPosition); float gFade = uGOn * (1.0 - smoothstep(220.0, 1500.0, gDist));
        vec3 gN = vec3(0.0); 
        if (gFade > 0.002) {
          vec3 c = diffuseColor.rgb; float lum = dot(c, vec3(0.299, 0.587, 0.114)); float mx = max(c.r, max(c.g, c.b)), mn = min(c.r, min(c.g, c.b)); float sat = (mx - mn) / max(mx, 0.02);
          vec4 w = vec4(smoothstep(0.0, 0.03, c.g - max(c.r, c.b) + 0.012) , smoothstep(0.1, 0.3, sat) * step(c.b, c.g) * smoothstep(0.0, 0.03, c.r - c.g + 0.02), 0.0, 0.0);
          float grey = 1.0 - smoothstep(0.08, 0.22, sat); w.z = grey * (1.0 - smoothstep(0.16, 0.3, lum)); w.w = grey * smoothstep(0.16, 0.3, lum);
          ${force >= 0 ? `w = vec4(0.0); w[${force}] = 1.0;` : ''}
          w /= max(w.x + w.y + w.z + w.w, 1e-3);
          vec3 ratio = vec3(0.0); vec3 nr = vec3(0.0);
          for (int i = 0; i < 4; i++) { if (w[i] < 0.02) continue; vec2 u1 = vGW.xz / GTILE[i]; vec2 u2 = gRot(vGW.xz) / (GTILE[i] * 4.3);
            float m = smoothstep(0.3, 0.7, 0.5 + 0.5 * sin(vGW.x * 0.013 + sin(vGW.z * 0.011) * 2.0));
            vec4 a1 = gSample(uGAlb, u1, float(i)), a2 = gSample(uGAlb, u2, float(i)); vec4 n1 = gSample(uGNr, u1, float(i)), n2 = gSample(uGNr, u2, float(i)); ${GARR ? 'n1 = vec4(n1.r, n1.a, a1.a, 1.0); n2 = vec4(n2.r, n2.a, a2.a, 1.0);' : ''}
            vec3 a = mix(a1.rgb, a2.rgb, m * 0.6); vec3 nn = mix(n1.rgb, n2.rgb, m * 0.6);
            ratio += w[i] * clamp(a / GMEAN[i], 0.25, 2.2); nr += w[i] * nn; }
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * ratio, gFade * 0.85);
          roughnessFactor = mix(roughnessFactor, clamp(nr.b * 1.1, 0.35, 1.0), gFade);
          gN = vec3((nr.r * 2.0 - 1.0), 0.0, -(nr.g * 2.0 - 1.0)) * gFade * 0.9;
        }`).replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        if (gFade > 0.002) { vec3 gw = normalize(vec3(gN.x, 1.0, gN.z)); vec3 gv = normalize((viewMatrix * vec4(gw, 0.0)).xyz); vec3 up = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz); normal = normalize(normal + (gv - up)); }`);
    };
    const pk = mat.customProgramCacheKey ? mat.customProgramCacheKey.bind(mat) : () => ''; mat.customProgramCacheKey = () => pk() + '|gdt' + force; return mat;
  }
  // ---------------- lighting presets ----------------
  const L = { mode: CTX.store.get('light', 'golden'), weather: CTX.store.get('weather', 'scattered'), scene: 'land', sunDir: new THREE.Vector3(), az: 0, el: 6 };
  function solarPos(lat, lon, date = new Date()) {
    const d = date / 86400000 - 10957.5; // days since J2000
    const g = (357.529 + 0.98560028 * d) * D2R, q = 280.459 + 0.98564736 * d;
    const Lm = (q + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g)) * D2R, e = (23.439 - 0.00000036 * d) * D2R;
    const ra = Math.atan2(Math.cos(e) * Math.sin(Lm), Math.cos(Lm)), dec = Math.asin(Math.sin(e) * Math.sin(Lm));
    const gmst = (18.697374558 + 24.06570982441908 * d) % 24;
    const H = ((gmst * 15 + lon) * D2R - ra), la = lat * D2R;
    const el = Math.asin(Math.sin(la) * Math.sin(dec) + Math.cos(la) * Math.cos(dec) * Math.cos(H));
    const az = Math.atan2(-Math.sin(H), Math.tan(dec) * Math.cos(la) - Math.sin(la) * Math.cos(H));
    return { el: el * R2D, az: (az * R2D + 360) % 360 };
  }
  function applyLight(heading = 0) {
    let el, az;
    if (L.mode === 'live') { const [la, lo] = C3D.center(); const p = solarPos(la, lo); el = p.el; az = p.az; }
    else if (L.mode === 'golden') { el = 5.5; az = (heading + 62) % 360; }
    else if (L.mode === 'day') { el = 48; az = (heading + 120) % 360; }
    else { el = -12; az = (heading + 90) % 360; }
    L.el = el; L.az = az;
    const e = el * D2R, a = az * D2R;
    L.sunDir.set(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e));
    const t = THREE.MathUtils.clamp((el + 2) / 22, 0, 1); // 0 = sunset, 1 = day
    const night = el < -4;
    const sunCol = new THREE.Color().setRGB(1, 0.62 + 0.34 * t, 0.36 + 0.56 * t);
    sun.color.copy(sunCol); sun.intensity = night ? 0.05 : 1.2 + 2.0 * Math.min(1, (el + 1) / 10);
    hemi.intensity = night ? 0.12 : 0.35 + 0.35 * t;
    hemi.color.setRGB(0.55 + 0.2 * t, 0.62 + 0.18 * t, 0.8); hemi.groundColor.setRGB(0.32, 0.27 + 0.03 * t, 0.22);
    for (const s of [sky, envSky]) {
      const u = s.material.uniforms;
      u.turbidity.value = night ? 1.5 : 2.4 + (1 - t) * 3.2; u.rayleigh.value = night ? 0.2 : 1.1 + (1 - t) * 1.6;
      u.mieCoefficient.value = 0.004 + (1 - t) * 0.004; u.mieDirectionalG.value = 0.82;
      u.sunPosition.value.copy(L.sunDir).multiplyScalar(1000);
    }
    const fog = night ? new THREE.Color(0x06080d) : new THREE.Color().setRGB(0.62 + 0.12 * (1 - t), 0.6 + 0.07 * t, 0.58 + 0.2 * t);
    scene.fog.color.copy(fog);
    renderer.toneMappingExposure = night ? 0.9 : 0.62 + 0.12 * (1 - t);
    if (envRT) envRT.dispose();
    envRT = pmrem.fromScene(envScene, 0, 1, 5000);
    scene.environment = envRT.texture; scene.environmentIntensity = night ? 0.15 : 0.9; if (LM && LM.skyEnv && !night) scene.environment = LM.skyEnv;
    deck.material.uniforms.uSunDir.value.copy(L.sunDir);
    deck.material.uniforms.uSunCol.value.copy(sunCol).multiplyScalar(night ? 0.05 : 1);
    deck.material.uniforms.uAmb.value.set(night ? 0x0b0d14 : 0xffffff).lerp(new THREE.Color(0x8a96b0), 0.35 + 0.3 * (1 - t)).multiplyScalar(night ? 1 : 0.55 + 0.25 * t);
    deck.material.uniforms.uFog.value.copy(fog);
    puffMat.uniforms.uSunDir.value.copy(L.sunDir); puffMat.uniforms.uSunCol.value.copy(deck.material.uniforms.uSunCol.value); puffMat.uniforms.uAmb.value.copy(deck.material.uniforms.uAmb.value); puffMat.uniforms.uFog.value.copy(fog);
    { const u = oceanMat.uniforms; u.uSunDir.value.copy(L.sunDir); u.uSunCol.value.copy(sunCol).multiplyScalar(night ? 0.02 : 1); u.uSkyH.value.copy(fog); u.uFog.value.copy(fog);
      u.uSkyZ.value.setRGB(0.1 + 0.25 * (1 - t), 0.3 + 0.1 * t, 0.75).multiplyScalar(night ? 0.05 : 1); u.uDay.value = night ? 0.15 : 1; }
    oceanPost({ type: 'wo-params', p: { sunElev: Math.max(-1.5, Math.min(60, el)), sunAzim: ((az + 540) % 360) - 180, exposure: night ? 0.4 : 1.35 } });
    volU.uSunDir.value.copy(L.sunDir); volU.uSunCol.value.copy(sunCol).multiplyScalar(night ? 0.02 : 1.0 + 1.6 * Math.min(1, Math.max(0, (el + 1) / 12)));
    volU.uAmbTop.value.setRGB(0.32 + 0.25 * (1 - t), 0.42 + 0.12 * t, 0.62 + 0.18 * t).multiplyScalar(night ? 0.04 : 0.55 + 0.5 * t);
    volU.uAmbBot.value.copy(fog).multiplyScalar(night ? 0.05 : 0.42 + 0.2 * t);
    volU.uFog.value.copy(fog).multiplyScalar(1.0);
    uNightU.value = night ? 1 : el < 3 ? 0.5 : 0;
    lightsGroupVisible(night || el < 8);
  }

  // ---------------- terrain (Esri imagery + AWS terrarium elevation) ----------------
  const terrain = new THREE.Group(); terrain.name = 'terrain'; scene.add(terrain);
  const tiles = new Map(); let tileQueue = [], tileActive = 0, terrainCenter = null;
  const imgLoad = (url) => new Promise((ok, bad) => { const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => ok(im); im.onerror = () => bad(new Error('img')); im.src = url; });
  const demCache = new Map();
  async function dem(z, x, y) {
    const zz = Math.min(z, 14), f = 2 ** (z - zz), tx = Math.floor(x / f), ty = Math.floor(y / f);
    const key = `${zz}/${tx}/${ty}`;
    if (!demCache.has(key)) demCache.set(key, imgLoad(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${zz}/${tx}/${ty}.png`).then((im) => { const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0); return g.getImageData(0, 0, 256, 256).data; }).catch(() => null));
    const data = await demCache.get(key);
    return { data, f, ox: (x - tx * f) / f, oy: (y - ty * f) / f };
  }
  function demAt(d, u, v) { // u,v in [0,1] of the requested tile
    if (!d.data) return 0;
    const px = Math.min(255, Math.max(0, (d.ox + u / d.f) * 255)), py = Math.min(255, Math.max(0, (d.oy + v / d.f) * 255));
    const i = (Math.round(py) * 256 + Math.round(px)) * 4;
    return Math.max(-50, d.data[i] * 256 + d.data[i + 1] + d.data[i + 2] / 256 - 32768);
  }
  function desiredTiles(lat, lon, levels) {
    const out = []; let inner = null;
    levels.forEach(([z, r], li) => {
      const cx = Math.floor(lon2x(lon, z)), cy = Math.floor(lat2y(lat, z)), n = 2 ** z;
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        const x = cx + dx, y = cy + dy; if (y < 0 || y >= n) continue;
        const xx = ((x % n) + n) % n;
        if (inner) { // skip coarse tiles fully covered by the finer ring
          const s = 2 ** (inner.z - z), x0 = xx * s, x1 = (xx + 1) * s - 1, y0 = y * s, y1 = (y + 1) * s - 1;
          if (x0 >= inner.x0 && x1 <= inner.x1 && y0 >= inner.y0 && y1 <= inner.y1) continue;
        }
        out.push({ z, x: xx, y, li });
      }
      inner = { z, x0: cx - r, x1: cx + r, y0: cy - r, y1: cy + r };
      if (inner && levels[li + 1]) { // express inner bounds at the finest zoom for coverage tests
        const zf = levels[0][0];
        const f2 = 2 ** (zf - z); inner = { z: zf, x0: (cx - r) * f2, x1: (cx + r + 1) * f2 - 1, y0: (cy - r) * f2, y1: (cy + r + 1) * f2 - 1 };
      }
    });
    return out;
  }
  function updateTerrain(force) {
    const [lat, lon] = C3D.center();
    const alt = camera.position.y;
    const close = camMode === 'ground' || (alt - (GD.gy || 0) < 450 && isAp()) || (!isAp() && tgt && tgt.o.ground && camMode !== 'cockpit');
    const levels = alt > 2500 ? Q.cruise : close && Q.pr >= 1.5 ? [[18, 2], ...Q.low] : Q.low;
    const key = levels.map((l) => Math.floor(lon2x(lon, l[0])) + ',' + Math.floor(lat2y(lat, l[0]))).join('|') + (alt > 2500) + close;
    if (!force && key === terrainCenter) return; terrainCenter = key;
    const want = desiredTiles(lat, lon, levels); const wantKeys = new Set(want.map((t) => `${t.z}/${t.x}/${t.y}`));
    for (const [k, t] of tiles) if (!wantKeys.has(k)) { t.stale = true; }
    tileQueue = want.filter((t) => !tiles.has(`${t.z}/${t.x}/${t.y}`) || tiles.get(`${t.z}/${t.x}/${t.y}`).stale).sort((a, b) => a.li - b.li);
    for (const t of want) { const ex = tiles.get(`${t.z}/${t.x}/${t.y}`); if (ex) ex.stale = false; }
    pumpTiles();
  }
  function pumpTiles() {
    while (tileActive < 8 && tileQueue.length) {
      const t = tileQueue.shift(); const k = `${t.z}/${t.x}/${t.y}`; if (tiles.has(k)) continue;
      tileActive++; const rec = { pending: true, stale: false, li: t.li }; tiles.set(k, rec);
      buildTile(t).then((m) => { rec.mesh = m; if (m) terrain.add(m); }).catch(() => {}).finally(() => { rec.pending = false; tileActive--; pumpTiles(); if (!tileQueue.length && !tileActive) dropStale(); });
    }
  }
  function dropStale() { for (const [k, t] of tiles) if (t.stale && !t.pending) { if (t.mesh) { terrain.remove(t.mesh); t.mesh.geometry.dispose(); t.mesh.material.map && t.mesh.material.map.dispose(); t.mesh.material.dispose(); } tiles.delete(k); } }
  const TDROP = { value: 0 };
  function tDrop(mat) { const prev = mat.onBeforeCompile; mat.onBeforeCompile = (sh, r) => { if (prev) prev(sh, r); sh.uniforms.uTDrop = TDROP;
      sh.vertexShader = 'uniform float uTDrop;\n' + sh.vertexShader.replace('#include <project_vertex>', '{ vec4 tw = modelMatrix * vec4(transformed, 1.0); transformed.y -= uTDrop * (2.5 + length(tw.xyz - cameraPosition) * 0.004); }\n#include <project_vertex>'); };
    const pk = mat.customProgramCacheKey ? mat.customProgramCacheKey.bind(mat) : () => ''; mat.customProgramCacheKey = () => pk() + '|td'; return mat; }
  async function buildTile({ z, x, y, li }) {
    const [img, d] = await Promise.all([imgLoad(`https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`), dem(z, x, y)]);
    const N = Q.seg, pos = new Float32Array((N + 1) * (N + 1) * 3 + (N + 1) * 4 * 3), uv = new Float32Array(pos.length / 3 * 2);
    const drop = li * li * 6; // coarse rings sit slightly lower so finer rings win
    const v = new THREE.Vector3(); let k = 0;
    const H = [];
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
      const lon = x2lon(x + i / N, z), lat = y2lat(y + j / N, z);
      const h = demAt(d, i / N, j / N) - drop; H.push(h);
      toLocal(lat, lon, h, v); pos[k * 3] = v.x; pos[k * 3 + 1] = v.y; pos[k * 3 + 2] = v.z; uv[k * 2] = i / N; uv[k * 2 + 1] = 1 - j / N; k++;
    }
    const idx = [];
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + 1, c = a + N + 1, e = c + 1; idx.push(a, c, b, b, c, e); }
    // skirts
    const edge = []; for (let i = 0; i <= N; i++) edge.push(i); for (let j = 1; j <= N; j++) edge.push(j * (N + 1) + N); for (let i = N - 1; i >= 0; i--) edge.push(N * (N + 1) + i); for (let j = N - 1; j >= 1; j--) edge.push(j * (N + 1));
    const base = k;
    for (const e of edge) { pos[k * 3] = pos[e * 3]; pos[k * 3 + 1] = pos[e * 3 + 1] - 60 - 40 * li; pos[k * 3 + 2] = pos[e * 3 + 2]; uv[k * 2] = uv[e * 2]; uv[k * 2 + 1] = uv[e * 2 + 1]; k++; }
    for (let s = 0; s < edge.length; s++) { const a = edge[s], b = edge[(s + 1) % edge.length], a2 = base + s, b2 = base + (s + 1) % edge.length; idx.push(a, a2, b, b, a2, b2); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos.subarray(0, k * 3), 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv.subarray(0, k * 2), 2)); g.setIndex(idx); g.computeVertexNormals();
    const tex = new THREE.Texture(img); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = renderer.capabilities.getMaxAnisotropy(); tex.needsUpdate = true;
    const m = new THREE.Mesh(g, tDrop(groundDetail(curved(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.96, metalness: 0, envMapIntensity: 0.25 })))));
    m.receiveShadow = Q.shadows && li === 0; m.renderOrder = -li; m.userData.li = li;
    { const pa = g.attributes.position; const h0 = new Float32Array(pa.count); for (let i = 0; i < pa.count; i++) h0[i] = pa.getY(i); Object.assign(m.userData, { h0, nTop: base, skirt: 60 + 40 * li, drop }); applyFlat(m); }
    return m;
  }
  // ---------- airport flattening: terrain inside OSM aerodrome polygons (and runway/taxiway buffers) is pinned
  // to one elevation per airport, blended smoothly back to the DEM over FLAT_BLEND metres outside the boundary.
  const FLAT = [], RWYS = [], FLAT_BLEND = 320;
  const ptSeg = (px, pz, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz; let t = l ? ((px - ax) * dx + (pz - az) * dz) / l : 0; t = t < 0 ? 0 : t > 1 ? 1 : t; return Math.hypot(px - ax - dx * t, pz - az - dz * t); };
  const inRing = (px, pz, r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const zi = r[i][1], zj = r[j][1]; if ((zi > pz) !== (zj > pz) && px < (r[j][0] - r[i][0]) * (pz - zi) / (zj - zi) + r[i][0]) c = !c; } return c; };
  function flatW(x, z, F) {
    const b = F.bb; if (x < b[0] - FLAT_BLEND || x > b[2] + FLAT_BLEND || z < b[1] - FLAT_BLEND || z > b[3] + FLAT_BLEND) return 0;
    let d = 1e9;
    for (const r of F.rings) { if (r.bb && (x < r.bb[0] - FLAT_BLEND || x > r.bb[2] + FLAT_BLEND || z < r.bb[1] - FLAT_BLEND || z > r.bb[3] + FLAT_BLEND)) continue; if (inRing(x, z, r)) return 1; if (!r.ae) continue; for (let i = 0; i < r.length - 1; i++) { const e = ptSeg(x, z, r[i][0], r[i][1], r[i + 1][0], r[i + 1][1]); if (e < d) d = e; } }
    for (const l of F.lines) { if (l.bb && (x < l.bb[0] - FLAT_BLEND || x > l.bb[2] + FLAT_BLEND || z < l.bb[1] - FLAT_BLEND || z > l.bb[3] + FLAT_BLEND)) continue; for (let i = 0; i < l.pts.length - 1; i++) { const e = ptSeg(x, z, l.pts[i][0], l.pts[i][1], l.pts[i + 1][0], l.pts[i + 1][1]) - l.hw; if (e <= 0) return 1; if (e < d) d = e; } }
    const t = Math.min(1, d / FLAT_BLEND); return 1 - t * t * (3 - 2 * t);
  }
  function flatY(x, z, h) { let best = 0, e = 0; for (const F of FLAT) { const w = flatW(x, z, F); if (w > best) { best = w; e = F.elev; if (w >= 1) break; } } return best ? h + (e - h) * best : h; }
  const ringBB = (r) => { const b = [1e12, 1e12, -1e12, -1e12]; for (const [x, z] of r) { if (x < b[0]) b[0] = x; if (z < b[1]) b[1] = z; if (x > b[2]) b[2] = x; if (z > b[3]) b[3] = z; } return b; };
  function addFlat(rings, lines, elevGuess) {
    const bb = [1e12, 1e12, -1e12, -1e12]; const grow = (b) => { bb[0] = Math.min(bb[0], b[0]); bb[1] = Math.min(bb[1], b[1]); bb[2] = Math.max(bb[2], b[2]); bb[3] = Math.max(bb[3], b[3]); };
    for (const r of rings) { r.bb = ringBB(r); grow(r.bb); } for (const l of lines) { l.bb = ringBB(l.pts).map((q, i) => q + (i < 2 ? -l.hw : l.hw)); grow(l.bb); }
    if (bb[0] > bb[2]) return null;
    let F = FLAT.find((f) => f.bb[0] - 250 < bb[2] && f.bb[2] + 250 > bb[0] && f.bb[1] - 250 < bb[3] && f.bb[3] + 250 > bb[1]);
    if (!F) { F = { elev: elevGuess, bb: bb.slice(), rings: [], lines: [] }; FLAT.push(F); }
    F.rings.push(...rings); F.lines.push(...lines); F.rings.sort((p1, p2) => (p2.ae ? 1 : 0) - (p1.ae ? 1 : 0)); F.bb = [Math.min(F.bb[0], bb[0]), Math.min(F.bb[1], bb[1]), Math.max(F.bb[2], bb[2]), Math.max(F.bb[3], bb[3])];
    // re-pin terrain already on screen, the grass/tree height grids and any aircraft ground heights
    for (const [, t] of tiles) if (t.mesh && t.mesh.userData.h0) { const g = t.mesh.geometry; if (!g.boundingBox) g.computeBoundingBox(); const q = g.boundingBox; if (q.min.x < bb[2] + FLAT_BLEND && q.max.x > bb[0] - FLAT_BLEND && q.min.z < bb[3] + FLAT_BLEND && q.max.z > bb[1] - FLAT_BLEND) flatDirty.add(t.mesh); }
    for (const k of ['g0', 'g1', 'g2', 't']) if (GD[k]) GD[k].cx = 1e12; if (TR) TR.cx = 1e12; if (CL) CL.cx = 1e12; if (GPT) GPT.cx = 1e12; for (const r of planes.values()) r.gt = 0;
    return F;
  }
  const flatDirty = new Set();
  function flatPump() { const t0 = performance.now(); for (const m of flatDirty) { flatDirty.delete(m); if (m.parent) applyFlat(m); if (performance.now() - t0 > 6) break; } }
  function applyFlat(m) {
    const p = m.geometry.attributes.position, u = m.userData; if (!FLAT.length) return;
    for (let i = 0; i < p.count; i++) { const sk = i < u.nTop ? 0 : u.skirt; const y = flatY(p.getX(i), p.getZ(i), u.h0[i] + sk + u.drop) - u.drop - sk; p.setY(i, y); }
    p.needsUpdate = true; m.geometry.computeVertexNormals(); m.geometry.computeBoundingBox(); m.geometry.computeBoundingSphere();
  }
  const ray = new THREE.Raycaster(); const down = new THREE.Vector3(0, -1, 0);
  function groundAt(x, z, demOnly, strict) {
    if (!demOnly && GT.ready) { const g = gtGround(x, z); if (g != null) { const d = groundAt(x, z, true); if (d == null || g - d < 6) return g; return strict ? null : d; } } // d17: photogrammetry is the ground you see (even where it sits below the DEM);
    // only something >6 m ABOVE the DEM (roof, jet bridge, tree) is rejected, and then the caller keeps its last good sample instead of jumping to the DEM
    ray.set(new THREE.Vector3(x, 12000, z), down); ray.far = 20000;
    const hits = ray.intersectObjects(terrain.children.filter((m) => m.userData.li === 0 || m.userData.li === 1), false);
    return hits.length ? hits[0].point.y : null;
  }

  // ---------------- OSM 3D: buildings (extruded with heights) + airport surfaces & runway markings ----------------
  const osmGroup = new THREE.Group(); osmGroup.name = 'osm'; scene.add(osmGroup);
  const osmTiles = new Map(); let osmLib = null, osmURL = null, osmQueue = [], osmActive = 0, osmKey = '';
  async function osmInit() {
    if (osmLib) return osmLib;
    const [vt, pbf, tj] = await Promise.all([import('https://cdn.jsdelivr.net/npm/@mapbox/vector-tile@2/+esm'), import('https://cdn.jsdelivr.net/npm/pbf@4/+esm'), fetch('https://tiles.openfreemap.org/planet').then((r) => r.json())]);
    osmURL = tj.tiles[0]; osmLib = { VectorTile: vt.VectorTile, Pbf: pbf.default || pbf.Pbf }; return osmLib;
  }
  const bldMat = curved(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0.05, envMapIntensity: 0.85, side: THREE.DoubleSide }));
  // procedural facades: per-building style from height + seed (glass curtain wall, brick, sandstone, limestone,
  // concrete, stucco), bay/floor grid with recessed frames, sills, spandrels, storefront ground floor, grime and
  // streaks, low-roughness reflective glazing (picks up the sky IBL), warm lit windows at night.
  const FAC = { uFAlb: { value: null }, uFNr: { value: null }, uFOn: { value: 0 } };
  pbrAtlas('facade', FAC.uFAlb, FAC.uFNr, (k) => { FAC.uFOn.value = 1; console.log('3D: facade PBR atlas', k); });
  bldMat.onBeforeCompile = (sh) => {
    sh.uniforms.uNight = uNightU; Object.assign(sh.uniforms, FAC);
    sh.vertexShader = 'attribute vec2 aWall; attribute vec3 aB; varying vec2 vWall; varying float vWallN; varying vec3 vB;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vWall = aWall; vB = aB; vWallN = abs(normal.y) < 0.5 ? 1.0 : 0.0;');
    sh.fragmentShader = 'uniform float uNight, uFOn; uniform sampler2D uFAlb, uFNr; varying vec2 vWall; varying float vWallN; varying vec3 vB;\nfloat bh(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }\nvec4 fS(sampler2D t, vec2 u, float L) { vec2 f = fract(u); vec2 g = vec2(1.0, 0.25); return textureGrad(t, vec2(f.x, (L + 0.004 + f.y * 0.992) * 0.25), dFdx(u) * g, dFdy(u) * g); }\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      float gWin = 0.0, gMet = 0.0, gRough = -1.0, gFF = 0.0; vec3 gFN = vec3(0.5, 0.5, 0.8);
      float sd = vB.y, H = vB.x; bool ownCol = vB.z >= 1.5; bool part = mod(vB.z, 2.0) > 0.5;
      bool glassy = !ownCol && ((H > 45.0 && sd < 0.72) || (H > 22.0 && sd < 0.22));
      if (vWallN > 0.5) {
        float st = fract(sd * 7.31);
        vec3 pal = st < 0.22 ? vec3(0.50, 0.29, 0.22) : st < 0.42 ? vec3(0.80, 0.71, 0.56) : st < 0.62 ? vec3(0.84, 0.81, 0.74) : st < 0.82 ? vec3(0.60, 0.60, 0.59) : vec3(0.87, 0.82, 0.70);
        vec3 base = ownCol ? diffuseColor.rgb : mix(pal, diffuseColor.rgb, 0.25);
        float bay = glassy ? 1.5 + fract(sd * 3.7) * 1.5 : 2.9 + fract(sd * 5.3) * 1.3, fh = 3.1 + fract(sd * 11.7) * 0.6;
        vec2 cell = vec2(vWall.x / bay, vWall.y / fh); vec2 f = fract(cell); vec2 id = floor(cell);
        float aa = clamp(1.6 - max(fwidth(cell.x), fwidth(cell.y)) * 2.2, 0.0, 1.0); // fade the window grid where it would alias
        float rnd = bh(id + sd * 17.0);
        // grime toward the ground and vertical rain streaks
        float streak = bh(vec2(floor(vWall.x * 1.7), sd)) * 0.12 * smoothstep(0.0, 1.0, fract(vWall.y * 0.03 + bh(vec2(floor(vWall.x * 1.7), 3.0))));
        float grime = (1.0 - smoothstep(0.0, 6.0, vWall.y)) * 0.18 + streak;
        if (glassy) {
          vec3 gl = fract(sd * 13.1) < 0.4 ? vec3(0.10, 0.16, 0.20) : fract(sd * 13.1) < 0.7 ? vec3(0.13, 0.17, 0.16) : vec3(0.16, 0.14, 0.11);
          float mull = step(0.06, f.x) * step(f.x, 0.94); float spand = step(0.16, f.y);
          float w = mull * spand; gWin = w;
          diffuseColor.rgb = mix(mix(base * 0.75, gl, 0.82), mix(base * 0.75, gl * (0.85 + 0.3 * rnd), w), aa);
          gRough = mix(0.45, 0.1, w); gMet = mix(0.25, 0.5, w);
        } else {
          float shop = (!part && vWall.y < 4.3) ? 1.0 : 0.0;
          float ww = shop > 0.5 ? 0.86 : 0.46 + fract(sd * 2.9) * 0.18, wh = 0.5 + fract(sd * 4.1) * 0.15;
          float wx = step(0.5 - ww * 0.5, f.x) * step(f.x, 0.5 + ww * 0.5);
          float wy = shop > 0.5 ? step(0.08, vWall.y / 4.3) * step(vWall.y / 4.3, 0.85) : step(0.3, f.y) * step(f.y, 0.3 + wh);
          float w = wx * wy * step(2.5, vWall.y + shop * 9.0);
          float frame = wx * wy * (1.0 - step(0.5 - ww * 0.5 + 0.035, f.x) * step(f.x, 0.5 + ww * 0.5 - 0.035) * step(0.3 + 0.04, f.y + shop) * step(f.y, 0.3 + wh - 0.03 + shop));
          float sill = step(0.24, f.y) * step(f.y, 0.3) * wx * (1.0 - shop);
          float band = (st > 0.62 && st < 0.82) ? smoothstep(0.0, 0.05, f.y) * (1.0 - smoothstep(0.05, 0.1, f.y)) : 0.0;
          float brick = st < 0.22 ? (step(0.9, fract(vWall.y * 13.0)) * 0.25 + step(0.94, fract(vWall.x * 4.3 + step(0.5, fract(vWall.y * 6.5)) * 0.5)) * 0.2) : 0.0;
          float FL = st < 0.22 ? 0.0 : (st > 0.62 && st < 0.82) ? 1.0 : (st < 0.42 ? 2.0 : 3.0); vec2 tu = vWall / (FL < 0.5 ? 2.4 : 3.2);
          float fF = uFOn * (1.0 - smoothstep(180.0, 1100.0, length(vViewPosition))) * (ownCol ? 0.6 : 1.0); vec4 fa = fS(uFAlb, tu, FL); gFN = fS(uFNr, tu, FL).rgb; brick *= 1.0 - fF;
          float fl = dot(fa.rgb, vec3(0.3, 0.59, 0.11)); vec3 texWall = FL < 0.5 && !ownCol ? fa.rgb * 1.15 * mix(vec3(1.0), base / max(pal, vec3(0.05)), 0.3) : base * clamp(fl / 0.55, 0.55, 1.35);
          vec3 wall = mix(base * (0.92 + 0.08 * bh(id * 0.37 + 2.0)) * (1.0 - brick), texWall, fF) * (1.0 - band * 0.25) + sill * 0.12; gFF = fF;
          vec3 glass = vec3(0.06, 0.08, 0.10) + 0.06 * rnd + (shop > 0.5 ? vec3(0.05, 0.04, 0.03) : vec3(0.0));
          diffuseColor.rgb = mix(wall, glass, w * (1.0 - frame)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.9, 0.9, 0.88) * (st < 0.22 ? 0.9 : 0.7), frame * 0.8);
          gWin = w * (1.0 - frame); diffuseColor.rgb = mix(mix(wall, glass, 0.3), diffuseColor.rgb, aa); gRough = mix(0.8, mix(0.88, 0.1, gWin), aa); gMet = gWin * 0.4 * aa;
        }
        diffuseColor.rgb *= 1.0 - grime;
        totalEmissiveRadiance += gWin * step(0.58, rnd) * uNight * mix(vec3(1.0, 0.72, 0.4), vec3(0.75, 0.85, 1.0), step(0.85, rnd)) * 0.9;
      } else {
        float n = bh(floor(vWall.xy + gl_FragCoord.xy * 0.0) + sd);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.33, 0.33, 0.34) + 0.1 * fract(sd * 9.0), ownCol ? 0.0 : 0.55);
      }`).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n if (gRough >= 0.0) roughnessFactor = gRough; if (gFF > 0.0) roughnessFactor = mix(roughnessFactor, gFN.b, gFF * (1.0 - gWin));').replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n if (gFF > 0.0) { vec2 nm = (gFN.xy * 2.0 - 1.0) * gFF * (1.0 - gWin); vec3 upV = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz); vec3 tV = normalize(cross(upV, normal)); normal = normalize(normal + tV * nm.x + upV * nm.y); }').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor = max(metalnessFactor, gMet);');
  };
  bldMat.customProgramCacheKey = () => 'bld3'; curved(bldMat);
  const uNightU = { value: 0 };
  // ground surfaces
  const surfMat = curved(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0, envMapIntensity: 0.3, side: THREE.DoubleSide }));
  const rwyMat = curved(new THREE.MeshStandardMaterial({ color: 0x3a3b3d, roughness: 0.85, metalness: 0, envMapIntensity: 0.3, side: THREE.DoubleSide }));
  rwyMat.onBeforeCompile = (sh) => {
    sh.vertexShader = 'attribute vec3 aR; varying vec3 vR;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vR = aR;');
    sh.fragmentShader = 'varying vec3 vR;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      // vR.x = metres along runway, vR.y = -1..1 across, vR.z = runway length
      float u = vR.x, v = vR.y, Lr = vR.z, av = abs(v), d = min(u, Lr - u);
      float tex = fract(sin(dot(floor(vec2(u*1.3, v*30.)), vec2(12.9, 78.2))) * 43758.5);
      diffuseColor.rgb *= 0.92 + 0.12 * tex;
      float tyre = smoothstep(0.35, 0.0, abs(av - 0.12)) * (1.0 - smoothstep(300.0, 900.0, d)) * 0.35;
      diffuseColor.rgb *= 1.0 - tyre;
      float w = 0.0;
      w = max(w, step(0.955, av) * step(av, 0.985));                                    // edge lines
      w = max(w, step(av, 0.02) * step(0.4, fract(u / 60.0)) * step(80.0, d));           // centreline dashes
      if (d > 6.0 && d < 56.0) { float s = fract((v + 1.0) * 8.0); w = max(w, step(0.25, s) * step(s, 0.75) * step(av, 0.9) * step(0.06, av)); } // threshold piano keys
      if (d > 300.0 && d < 360.0) w = max(w, step(0.2, av) * step(av, 0.42));           // aiming point
      if ((d > 150.0 && d < 172.0) || (d > 450.0 && d < 472.0) || (d > 600.0 && d < 622.0)) { float s = fract(av * 5.0); w = max(w, step(0.2, av) * step(av, 0.6) * step(0.25, s) * step(s, 0.75)); } // touchdown zone
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86), w * 0.92);`);
  };
  groundDetail(rwyMat, 2); groundDetail(surfMat);
  rwyMat.customProgramCacheKey = () => 'rwy1'; curved(rwyMat);
  const twyLineMat = curved(new THREE.MeshStandardMaterial({ color: 0xd9a400, roughness: 0.6, emissive: 0x2a1c00, side: THREE.DoubleSide }));

  // anti z-fighting for airport decals: logarithmic depth writes gl_FragDepth, so polygonOffset is ignored; instead
  // pull each layer a fixed step toward the camera in log-depth space (a constant *relative* distance bias:
  // ~0.03% per layer, i.e. 3 cm at 100 m, 1.5 m at 5 km) - apron < runway < lines, all above the flattened terrain.
  function depthBias(mat, layer) { const prev = mat.onBeforeCompile; const key = mat.customProgramCacheKey ? mat.customProgramCacheKey.bind(mat) : () => '';
    mat.onBeforeCompile = (sh, r) => { if (prev) prev(sh, r); sh.fragmentShader = sh.fragmentShader.replace('#include <logdepthbuf_fragment>', '#include <logdepthbuf_fragment>\n#if defined( USE_LOGDEPTHBUF )\n gl_FragDepth -= ' + (layer * 1.4e-5).toExponential(3) + ';\n#endif'); };
    mat.customProgramCacheKey = () => key() + '|db' + layer; return mat; }
  depthBias(surfMat, 1); depthBias(rwyMat, 2); depthBias(twyLineMat, 3);
  if (!LOGZ) for (const [m, l] of [[surfMat, 1], [rwyMat, 2], [twyLineMat, 3]]) { m.polygonOffset = true; m.polygonOffsetFactor = -l; m.polygonOffsetUnits = -4 * l; }
  function osmWanted() {
    if (C3D.scene !== 'land' || !Q.osm) return [];
    const agl = camera.position.y - (tgt && tgt.groundY != null ? tgt.groundY : 0);
    if (agl > 6500 && !isAp()) return [];
    const [lat, lon] = C3D.center(); const z = 14; const cx = Math.floor(lon2x(lon, z)), cy = Math.floor(lat2y(lat, z));
    const R = agl > 2500 && !isAp() ? 1 : Q.osm; const out = [];
    for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) out.push({ z, x: cx + dx, y: cy + dy, d: Math.hypot(dx, dy) });
    return out.sort((a, b) => a.d - b.d);
  }
  function updateOSM() { try { lmItems(); } catch (e) {}
    const want = osmWanted(); const key = want.map((t) => t.x + ',' + t.y).join('|'); if (key === osmKey) return; osmKey = key;
    const keys = new Set(want.map((t) => `${t.x}/${t.y}`));
    for (const [k, t] of osmTiles) if (!keys.has(k) && !t.pending) { if (t.group) { osmGroup.remove(t.group); t.group.traverse((m) => m.geometry && m.geometry.dispose()); } osmTiles.delete(k); }
    osmQueue = want.filter((t) => !osmTiles.has(`${t.x}/${t.y}`)); pumpOSM();
  }
  function pumpOSM() {
    while (osmActive < 3 && osmQueue.length) {
      const t = osmQueue.shift(); const k = `${t.x}/${t.y}`; if (osmTiles.has(k)) continue;
      const rec = { pending: true }; osmTiles.set(k, rec); osmActive++;
      buildOSM(t).then((g) => { rec.group = g; if (g && osmTiles.get(k) === rec) osmGroup.add(g); }).catch((e) => console.warn('osm', e && e.message)).finally(() => { rec.pending = false; osmActive--; setTimeout(pumpOSM, 16); });
    }
  }
  const RCOL_F = [[0.40, 0.40, 0.41], [0.47, 0.46, 0.44], [0.36, 0.37, 0.38], [0.52, 0.51, 0.49], [0.44, 0.45, 0.47]];
  const RCOL_P = [[0.34, 0.36, 0.40], [0.56, 0.33, 0.25], [0.50, 0.30, 0.23], [0.52, 0.55, 0.58], [0.30, 0.29, 0.29], [0.42, 0.36, 0.32]];
  // gable roof over a near-rectangular 4-corner footprint: ridge along the long axis, pitch ~32°, capped at 5 m
  function gable(q, top, rc, BA, pos, nor, col, wall, bat) {
    const L = (a, b) => Math.hypot(q[b].x - q[a].x, q[b].y - q[a].y);
    const e0 = L(0, 1), e1 = L(1, 2), e2 = L(2, 3), e3 = L(3, 0);
    if (Math.abs(e0 - e2) > 0.25 * Math.max(e0, e2) || Math.abs(e1 - e3) > 0.25 * Math.max(e1, e3)) return false;
    const d01x = q[1].x - q[0].x, d01y = q[1].y - q[0].y, d12x = q[2].x - q[1].x, d12y = q[2].y - q[1].y;
    if (Math.abs(d01x * d12x + d01y * d12y) > 0.2 * e0 * e1) return false; // not ~90°
    // short edges: (0,1)&(2,3) if e0<e1 else (1,2)&(3,0); ridge joins their midpoints
    const [a, b, c2, d] = e0 < e1 ? [0, 1, 2, 3] : [1, 2, 3, 0];
    const sh = Math.min(e0, e1), rh = Math.min(5, sh * 0.31);
    const m1 = [(q[a].x + q[b].x) / 2, (q[a].y + q[b].y) / 2], m2 = [(q[c2].x + q[d].x) / 2, (q[c2].y + q[d].y) / 2];
    const P0 = [q[a].x, top, q[a].y], P1 = [q[b].x, top, q[b].y], P2 = [q[c2].x, top, q[c2].y], P3 = [q[d].x, top, q[d].y], R1 = [m1[0], top + rh, m1[1]], R2 = [m2[0], top + rh, m2[1]];
    const tri = (A, B, C) => { const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], vx = C[0] - A[0], vy = C[1] - A[1], vz = C[2] - A[2]; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      if (ny < 0 || (Math.abs(ny) < 1e-6 && false)) { const t = B; B = C; C = t; nx = -nx; ny = -ny; nz = -nz; } const nl = Math.hypot(nx, ny, nz) || 1;
      for (const V of [A, B, C]) { pos.push(V[0], V[1], V[2]); nor.push(nx / nl, ny / nl, nz / nl); col.push(rc[0], rc[1], rc[2]); wall.push(0, -1); bat.push(BA[0], BA[1], BA[2]); } };
    const triV = (A, B, C, cx, cz) => { // vertical gable end: face away from the footprint centre
      const ux = B[0] - A[0], uz = B[2] - A[2], vy = C[1] - A[1]; let nx = -uz * vy, nz = ux * vy; const mx = (A[0] + B[0]) / 2 - cx, mz = (A[2] + B[2]) / 2 - cz; if (nx * mx + nz * mz < 0) { const t = A; A = B; B = t; nx = -nx; nz = -nz; } const nl = Math.hypot(nx, nz) || 1;
      for (const V of [A, B, C]) { pos.push(V[0], V[1], V[2]); nor.push(nx / nl, 0, nz / nl); col.push(rc[0] * 1.15, rc[1] * 1.15, rc[2] * 1.15); wall.push(0, -1); bat.push(BA[0], BA[1], BA[2]); } };
    // slopes: P1-P2-R2-R1 and P3-P0-R1-R2
    tri(P1, P2, R2); tri(P1, R2, R1); tri(P3, P0, R1); tri(P3, R1, R2);
    const cx = (P0[0] + P2[0]) / 2, cz = (P0[2] + P2[2]) / 2; triV(P0, P1, R1, cx, cz); triV(P2, P3, R2, cx, cz);
    return true;
  }
  const BCOL = [[0.78, 0.76, 0.72], [0.70, 0.70, 0.71], [0.83, 0.81, 0.77], [0.64, 0.62, 0.60], [0.75, 0.73, 0.70], [0.58, 0.60, 0.63]];
  async function buildOSM({ z, x, y }) {
    const { VectorTile, Pbf } = await osmInit();
    const [buf, d] = await Promise.all([fetch(osmURL.replace('{z}', z).replace('{x}', x).replace('{y}', y)).then((r) => (r.ok ? r.arrayBuffer() : null)), dem(z, x, y)]);
    if (!buf) return null;
    const vt = new VectorTile(new Pbf(new Uint8Array(buf)));
    const g = new THREE.Group(); const v = new THREE.Vector3();
    const MK = { grass: [], aero: [], wood: [], paved: [], lines: [], sand: [], water: [] }; g.userData.mask = MK;
    const P = (px, py, ext, h) => { const lon = x2lon(x + px / ext, z), lat = y2lat(y + py / ext, z); toLocal(lat, lon, h, v); return [v.x, v.z]; };
    const H = (px, py, ext) => demAt(d, Math.min(1, Math.max(0, px / ext)), Math.min(1, Math.max(0, py / ext)));
    const area = (r) => { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += (r[j].x - r[i].x) * (r[j].y + r[i].y); return a; };
    const polys = (f) => { const rings = f.loadGeometry(); const out = []; let cur = null; for (const r of rings) { if (r.length < 4) continue; const a = area(r); if (a > 0 || !cur) { cur = { outer: r, holes: [] }; out.push(cur); } else cur.holes.push(r); } return out; };
    // ---- ground-cover masks (grass / trees / paved) for the instanced grass & tree layers
    const ringsLL = (f, ext) => f.loadGeometry().filter((r) => r.length > 3).map((r) => r.map((q) => P(q.x, q.y, ext, 0)));
    for (const [ln, test, dst] of [['landcover', (p) => p.class === 'grass' || /^(grass|meadow|grassland|heath|scrub|village_green|golf_course|recreation_ground)$/.test(p.subclass || ''), 'grass'], ['landcover', (p) => p.class === 'wood' || p.class === 'forest' || /^(wood|forest)$/.test(p.subclass || ''), 'wood'], ['park', () => true, 'grass'], ['landcover', (p) => p.class === 'sand' || /^(sand|beach|dune)$/.test(p.subclass || ''), 'sand'], ['landuse', (p) => /^(cemetery|grass|recreation_ground|stadium|pitch)$/.test(p.class || ''), 'grass']]) {
      const lay = vt.layers[ln]; if (!lay) continue;
      for (let i = 0; i < lay.length; i++) { const f = lay.feature(i); if (f.type === 3 && test(f.properties)) MK[dst].push(ringsLL(f, lay.extent)); }
    }
    { const wl = vt.layers.water; if (wl) for (let i = 0; i < wl.length; i++) { const f = wl.feature(i); if (f.type === 3) MK.water.push(ringsLL(f, wl.extent)); } }
    { const al0 = vt.layers.aeroway; if (al0) for (let i = 0; i < al0.length; i++) { const f = al0.feature(i); const c = f.properties.class;
      if (f.type === 3 && c === 'aerodrome') MK.aero.push(ringsLL(f, al0.extent)); // d18: kept apart so the field can tell mapped lawns from the whole airfield
      else if (f.type === 3) MK.paved.push(ringsLL(f, al0.extent));
      else if (f.type === 2 && (c === 'runway' || c === 'taxiway')) for (const r of f.loadGeometry()) MK.lines.push({ w: c === 'runway' ? 80 : 40, pts: r.map((q) => P(q.x, q.y, al0.extent, 0)) }); } }
    { const tr = vt.layers.transportation; if (tr) for (let i = 0; i < tr.length; i++) { const f = tr.feature(i); if (f.type !== 2) continue; const c = f.properties.class; const w = { motorway: 22, trunk: 18, primary: 13, secondary: 11, tertiary: 9, minor: 7, service: 5, rail: 5, path: 2.5, track: 3.5, pedestrian: 4, footway: 2.5, cycleway: 2.5, transit: 4 }[c]; if (!w) continue; for (const r of f.loadGeometry()) MK.lines.push({ w, pts: r.map((q) => P(q.x, q.y, tr.extent, 0)) }); } }
    // ---- airport flattening zone for this tile's piece of the aerodrome (+ runway / taxiway buffers)
    { const al0 = vt.layers.aeroway; if (al0) {
      const rings = [], lines = [], samp = [], ext = al0.extent;
      for (let i = 0; i < al0.length; i++) { const f = al0.feature(i); const c = f.properties.class;
        if (f.type === 3 && (c === 'aerodrome' || c === 'runway' || c === 'taxiway' || c === 'apron')) for (const r of f.loadGeometry()) if (r.length > 3) { const rr2 = r.map((q) => P(q.x, q.y, ext, 0)); rr2.ae = c === 'aerodrome'; rings.push(rr2); if (c !== 'aerodrome') for (let k = 0; k < r.length; k += Math.max(1, r.length >> 3)) samp.push(H(r[k].x, r[k].y, ext)); }
        if (f.type === 2 && (c === 'runway' || c === 'taxiway')) for (const r of f.loadGeometry()) { lines.push({ hw: c === 'runway' ? 75 : 30, pts: r.map((q) => P(q.x, q.y, ext, 0)) }); for (const q of r) samp.push(H(q.x, q.y, ext)); } }
      if (rings.length || lines.length) {
        if (!samp.length) for (const r of rings) { const rb = ringBB(r); for (let j = 0; j < 6; j++) for (let i = 0; i < 6; i++) { const qx = rb[0] + (rb[2] - rb[0]) * (i + 0.5) / 6, qz = rb[1] + (rb[3] - rb[1]) * (j + 0.5) / 6; if (inRing(qx, qz, r)) { const la = origin.lat - qz / (D2R * RE), lo = origin.lon + qx / (D2R * RE * Math.cos(origin.lat * D2R)); samp.push(demAt(d, Math.min(1, Math.max(0, lon2x(lo, z) - x)), Math.min(1, Math.max(0, lat2y(la, z) - y)))); } } }
        samp.sort((a, b) => a - b); const F = addFlat(rings, lines, samp.length ? samp[samp.length >> 1] : 0);
        // runway centrelines for the landing model
        if (F) for (let i = 0; i < al0.length; i++) { const f = al0.feature(i); if (f.type !== 2 || f.properties.class !== 'runway') continue; for (const r of f.loadGeometry()) { if (r.length < 2) continue; const a = P(r[0].x, r[0].y, ext, 0), b = P(r[r.length - 1].x, r[r.length - 1].y, ext, 0); const len = Math.hypot(b[0] - a[0], b[1] - a[1]); if (len > 700 && !RWYS.some((w) => Math.hypot(w.a[0] - a[0], w.a[1] - a[1]) < 50 && Math.hypot(w.b[0] - b[0], w.b[1] - b[1]) < 50)) RWYS.push({ a, b, len, F, ref: f.properties.ref || '' }); } }
      } } }
    // ---- buildings
    const bl = vt.layers.building;
    if (bl) {
      const pos = [], nor = [], col = [], wall = [], bat = []; const ext = bl.extent;
      for (let i = 0; i < bl.length; i++) {
        const f = bl.feature(i); if (f.type !== 3) continue; const p = f.properties; if (p.hide_3d) continue;
        const hgt = Math.max(3, +p.render_height || +p.height || 8), h0 = +p.render_min_height || 0;
        for (const poly of polys(f)) {
          const o = poly.outer; let sx = 0, sy = 0; for (const q of o) { sx += q.x; sy += q.y; } const cpt = P(sx / o.length, sy / o.length, ext, 0); const base = flatY(cpt[0], cpt[1], H(sx / o.length, sy / o.length, ext)) - (h0 > 0 ? 0 : 3);
          if (LM.items.length && lmHide(cpt[0], cpt[1])) continue;
          if (AP.live.size && apHide(cpt[0], cpt[1])) { MK.paved.push([o.map((q) => P(q.x, q.y, ext, 0))]); continue; } // d15: the Blender airport scene supplies this building
          const top = base + (h0 > 0 ? h0 : 3) + (hgt - h0); const bot = base + (h0 > 0 ? h0 : 0);
          let c = BCOL[(i * 7 + o.length) % BCOL.length]; let bflag = h0 > 0 ? 1 : 0; if (p.colour && /^#[0-9a-f]{6}$/i.test(p.colour)) { const cc = new THREE.Color(p.colour); c = [cc.r, cc.g, cc.b]; bflag += 2; } const bseed = ((Math.abs(Math.round(o[0].x * 13 + o[0].y * 7 + i * 31)) * 2654435761) % 4294967296) / 4294967296; const BA = [hgt, bseed, bflag];
          const pts = o.map((q) => P(q.x, q.y, ext, 0)); const holes = poly.holes.map((r) => r.map((q) => P(q.x, q.y, ext, 0))); MK.paved.push([pts]);
          // walls
          [pts, ...holes].forEach((ring, ri) => {
            let sa = 0; for (let k = 0; k < ring.length - 1; k++) sa += ring[k][0] * ring[k + 1][1] - ring[k + 1][0] * ring[k][1];
            const sgn = (sa > 0 ? 1 : -1) * (ri > 0 ? -1 : 1);
            let acc = 0;
            for (let k = 0; k < ring.length - 1; k++) {
              const [ax, az] = ring[k], [bx, bz] = ring[k + 1]; const dx = bx - ax, dz = bz - az; const len = Math.hypot(dx, dz); if (len < 0.3) continue;
              const nx = dz / len * sgn, nz = -dx / len * sgn;
              const ht = top - bot;
              if ((-dz) * nx + dx * nz > 0) { pos.push(ax, bot, az, bx, bot, bz, bx, top, bz, ax, bot, az, bx, top, bz, ax, top, az); wall.push(acc, 0, acc + len, 0, acc + len, ht, acc, 0, acc + len, ht, acc, ht); }
              else { pos.push(ax, bot, az, bx, top, bz, bx, bot, bz, ax, bot, az, ax, top, az, bx, top, bz); wall.push(acc, 0, acc + len, ht, acc + len, 0, acc, 0, acc, ht, acc + len, ht); }
              for (let q = 0; q < 6; q++) { nor.push(nx, 0, nz); col.push(c[0] * 0.9, c[1] * 0.9, c[2] * 0.9); bat.push(...BA); }
              acc += len;
            }
          });
          // roof
          const contour = pts.slice(0, -1).map(([a, b]) => new THREE.Vector2(a, b)); const hv = holes.map((r) => r.slice(0, -1).map(([a, b]) => new THREE.Vector2(a, b)));
          let tris; try { tris = THREE.ShapeUtils.triangulateShape(contour, hv); } catch (e) { tris = []; }
          const all = contour.concat(...hv);
          // roofs: flat commercial/tall roofs are tar/gravel greys; small low buildings get pitched-roof materials
          // (slate, terracotta, zinc, asphalt shingle) and - for simple 4-corner footprints - a real gable roof.
          const ra = Math.abs(area(o)) / 2 / (ext * ext) * Math.pow(40075016 * Math.cos(origin.lat * D2R) / Math.pow(2, z), 2);
          const small = ra < 650 && hgt <= 22 && h0 === 0;
          const rc = small ? RCOL_P[Math.floor(bseed * 977) % RCOL_P.length] : (bflag & 2) ? [c[0] * 0.7, c[1] * 0.7, c[2] * 0.72] : RCOL_F[Math.floor(bseed * 613) % RCOL_F.length];
          if (small && !holes.length && contour.length === 4 && gable(contour, top, rc, BA, pos, nor, col, wall, bat)) continue;
          for (const t of tris) { const [p0, p1, p2] = [all[t[0]], all[t[1]], all[t[2]]]; const up = (p1.y - p0.y) * (p2.x - p0.x) - (p1.x - p0.x) * (p2.y - p0.y) > 0; for (const pp of up ? [p0, p1, p2] : [p0, p2, p1]) { pos.push(pp.x, top, pp.y); nor.push(0, 1, 0); col.push(...rc); wall.push(0, -1); bat.push(...BA); } }
        }
      }
      if (pos.length) {
        const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.setAttribute('aWall', new THREE.Float32BufferAttribute(wall, 2)); geo.setAttribute('aB', new THREE.Float32BufferAttribute(bat, 3));
        const m = new THREE.Mesh(geo, bldMat); m.castShadow = Q.shadows; m.receiveShadow = Q.shadows; m.frustumCulled = true; geo.computeBoundingSphere(); g.add(m);
      }
    }
    // ---- aeroway surfaces + runway/taxiway lines
    const al = vt.layers.aeroway;
    if (al) {
      const ext = al.extent; const pos = [], col = []; const SC = { apron: [0.36, 0.36, 0.35, 0.12], runway: [0.24, 0.24, 0.25, 0.22], taxiway: [0.3, 0.3, 0.31, 0.17], helipad: [0.3, 0.3, 0.3, 0.17] };
      const rp = [], rr = [], tl = [];
      for (let i = 0; i < al.length; i++) {
        const f = al.feature(i); const cls = f.properties.class;
        if (f.type === 3 && SC[cls]) {
          const s = SC[cls];
          for (const poly of polys(f)) {
            const o = poly.outer; let sx = 0, sy = 0; for (const q of o) { sx += q.x; sy += q.y; } const cp2 = P(sx / o.length, sy / o.length, ext, 0); if (AP.live.size && apHide(cp2[0], cp2[1], true)) continue; const hh = flatY(cp2[0], cp2[1], H(sx / o.length, sy / o.length, ext)) + s[3];
            const contour = o.slice(0, -1).map((q) => { const [a, b] = P(q.x, q.y, ext, 0); return new THREE.Vector2(a, b); }); const hv = poly.holes.map((r) => r.slice(0, -1).map((q) => { const [a, b] = P(q.x, q.y, ext, 0); return new THREE.Vector2(a, b); }));
            let tris; try { tris = THREE.ShapeUtils.triangulateShape(contour, hv); } catch (e) { tris = []; } const all = contour.concat(...hv);
            for (const t of tris) for (const idx of [t[0], t[2], t[1]]) { pos.push(all[idx].x, hh, all[idx].y); col.push(s[0], s[1], s[2]); }
          }
        } else if (f.type === 2 && (cls === 'runway' || cls === 'taxiway')) {
          for (const line of f.loadGeometry()) {
            const pts = line.map((q) => { const [a, b] = P(q.x, q.y, ext, 0); return [a, b, flatY(a, b, H(q.x, q.y, ext))]; });
            if (AP.live.size && pts.length && apHide(pts[(pts.length / 2) | 0][0], pts[(pts.length / 2) | 0][1], true)) continue;
            if (cls === 'runway') { let L = 0; for (let k = 1; k < pts.length; k++) L += Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]); if (L > 400) strip(pts, 22.5, 0.3, rp, rr, L); }
            else strip(pts, 0.45, 0.25, tl, null, 0);
          }
        }
      }
      if (pos.length) { const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.computeVertexNormals(); const m = new THREE.Mesh(geo, surfMat); m.receiveShadow = Q.shadows; m.renderOrder = 1; g.add(m); }
      if (rp.length) { const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(rp, 3)); geo.setAttribute('aR', new THREE.Float32BufferAttribute(rr, 3)); geo.computeVertexNormals(); const m = new THREE.Mesh(geo, rwyMat); m.receiveShadow = Q.shadows; m.renderOrder = 2; g.add(m); }
      if (tl.length) { const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(tl, 3)); geo.computeVertexNormals(); const m = new THREE.Mesh(geo, twyLineMat); m.renderOrder = 2; g.add(m); }
    }
    GD.dirty = true;
    return g.children.length || MK.grass.length || MK.wood.length ? g : null;
  }
  function strip(pts, hw, lift, out, attr, Ltot) {
    let u = 0;
    for (let k = 0; k < pts.length - 1; k++) {
      const [ax, az, ah] = pts[k], [bx, bz, bh] = pts[k + 1]; const len = Math.hypot(bx - ax, bz - az); if (len < 0.1) continue;
      const nx = -(bz - az) / len * hw, nz = (bx - ax) / len * hw; const ya = (attr ? Math.min(ah, bh) : ah) + lift, yb = (attr ? Math.min(ah, bh) : bh) + lift;
      out.push(ax - nx, ya, az - nz, bx - nx, yb, bz - nz, bx + nx, yb, bz + nz, ax - nx, ya, az - nz, bx + nx, yb, bz + nz, ax + nx, ya, az + nz);
      if (attr) attr.push(u, -1, Ltot, u + len, -1, Ltot, u + len, 1, Ltot, u, -1, Ltot, u + len, 1, Ltot, u, 1, Ltot);
      u += len;
    }
  }

  // ---------------- clouds: deck + cumulus puffs ----------------
  const NOISE = `
    float h21(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
    float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
    float fbm(vec2 p){ float a=.5, s=0.; mat2 m=mat2(1.6,1.2,-1.2,1.6); for(int i=0;i<OCT;i++){ s+=a*vn(p); p=m*p; a*=.5; } return s; }`;
  const deck = new THREE.Mesh(new THREE.CircleGeometry(1, 96), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    defines: { OCT: Q.oct },
    uniforms: { uTime: { value: 0 }, uCover: { value: 0.5 }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color(1, 1, 1) }, uAmb: { value: new THREE.Color(0.6, 0.65, 0.75) }, uFog: { value: new THREE.Color() }, uRad: { value: 150000 }, uAlt: { value: 2200 } },
    vertexShader: `#include <common>
      #include <logdepthbuf_pars_vertex>
      uniform float uRad; varying vec3 vW;
      void main(){ vec3 transformed = position; vec4 wp = modelMatrix * vec4(position,1.); vW = wp.xyz; vec2 dd = wp.xz - cameraPosition.xz; wp.y -= dot(dd,dd)/12756274.0; gl_Position = projectionMatrix * viewMatrix * wp;
      #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `#include <common>
      #include <logdepthbuf_pars_fragment>
      uniform float uTime, uCover, uRad, uAlt; uniform vec3 uSunDir, uSunCol, uAmb, uFog; varying vec3 vW;
      ${NOISE}
      void main(){
        #include <logdepthbuf_fragment>
        vec2 p = vW.xz / 5200. + vec2(uTime*0.004, uTime*0.0016);
        float d = fbm(p) * 0.75 + fbm(p*3.7 + 7.1) * 0.25;
        float thr = 1. - uCover;
        float h = clamp((d - thr*0.62 - 0.12) / 0.32, 0., 1.);
        if (h <= 0.001) discard;
        float e = 0.04; vec2 q = p*3.7 + 7.1;
        float dx = (fbm(p + vec2(e,0.)) - fbm(p - vec2(e,0.)))*0.75 + (fbm(q + vec2(e*3.7,0.)) - fbm(q - vec2(e*3.7,0.)))*0.25;
        float dz = (fbm(p + vec2(0.,e)) - fbm(p - vec2(0.,e)))*0.75 + (fbm(q + vec2(0.,e*3.7)) - fbm(q - vec2(0.,e*3.7)))*0.25;
        float bil = 1. - abs(fbm(p*11. + 3.3)*2. - 1.);
        vec3 n = normalize(vec3(-dx*16., 1., -dz*16.));
        vec3 V = normalize(vW - cameraPosition);
        bool below = cameraPosition.y < uAlt;
        float diff = clamp(dot(n, uSunDir)*0.6 + 0.4, 0., 1.);
        float thick = smoothstep(0., 1., h);
        float base = thr*0.62 + 0.12;
        float ao = mix(0.5, 1.0, smoothstep(base, base + 0.42, d)) * mix(0.82, 1.0, bil);
        float sh = clamp((fbm(p + uSunDir.xz * 0.12) * 0.75 + fbm(q + uSunDir.xz * 0.44) * 0.25 - d) * 4.0, 0., 1.);
        vec3 lit = uSunCol * (0.3 + 0.85*diff) * (1. - 0.55*sh) * ao + uAmb * 0.5 * ao;
        float fwd = pow(max(dot(V, uSunDir), 0.), 10.);
        lit += uSunCol * fwd * (1.1 - thick) * 1.4;
        if (below) lit = uAmb * mix(0.95, 0.42, thick) + uSunCol * 0.12 * (1.-thick);
        float alpha = smoothstep(0.0, 0.45, h);
        float dist = length(vW.xz - cameraPosition.xz);
        float fogf = 1. - exp(-pow(dist / (below ? 45000. : 120000.), 1.6));
        lit = mix(lit, uFog, fogf * 0.85);
        alpha *= 1. - smoothstep(uRad*0.7, uRad, dist);
        gl_FragColor = vec4(lit, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  deck.rotation.x = -Math.PI / 2; deck.frustumCulled = false; deck.renderOrder = 2; scene.add(deck);
  // puffs: instanced camera-facing sprites shaded as lit cumulus
  function puffTex() {
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
    for (let i = 0; i < 26; i++) { const x = 64 + (Math.random() - 0.5) * 60, y = 64 + (Math.random() - 0.5) * 40, r = 18 + Math.random() * 28; const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(255,255,255,.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
    const t = new THREE.CanvasTexture(c); return t;
  }
  const puffMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { map: { value: puffTex() }, uSunDir: { value: new THREE.Vector3() }, uSunCol: { value: new THREE.Color() }, uAmb: { value: new THREE.Color() }, uFog: { value: new THREE.Color() } },
    vertexShader: `#include <common>
      #include <logdepthbuf_pars_vertex>
      attribute vec4 aP; varying vec2 vUv; varying float vShade; varying float vDist; varying vec3 vDir;
      void main(){ vUv = uv; vec3 c = (modelMatrix * vec4(aP.xyz,1.)).xyz; vec2 dd = c.xz - cameraPosition.xz; c.y -= dot(dd,dd)/12756274.0;
        vec4 mv = viewMatrix * vec4(c,1.); mv.xy += position.xy * aP.w; vShade = position.y + 0.5; vDist = length(dd); vDir = normalize(c - cameraPosition);
        gl_Position = projectionMatrix * mv;
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `#include <common>
      #include <logdepthbuf_pars_fragment>
      uniform sampler2D map; uniform vec3 uSunDir, uSunCol, uAmb, uFog; varying vec2 vUv; varying float vShade; varying float vDist; varying vec3 vDir;
      void main(){
        #include <logdepthbuf_fragment>
        vec4 t = texture2D(map, vUv); if (t.a < 0.01) discard;
        float top = smoothstep(0.1, 0.95, vShade);
        float fwd = pow(max(dot(vDir, uSunDir), 0.), 8.);
        vec3 col = uAmb * (0.55 + 0.35*top) + uSunCol * (0.35 + 0.75*top*max(uSunDir.y*2.+0.4, 0.3)) + uSunCol * fwd * (1.-t.a) * 1.6;
        col = mix(col, uFog, 1. - exp(-pow(vDist/90000., 1.5)));
        gl_FragColor = vec4(col, t.a * (1. - smoothstep(45000., 60000., vDist)));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  let puffs = null, puffData = null;
  function buildPuffs(n, sceneKind) {
    if (puffs) { scene.remove(puffs); puffs.geometry.dispose(); puffs = null; }
    if (!n) return;
    const g = new THREE.InstancedBufferGeometry(); const pl = new THREE.PlaneGeometry(1, 1);
    g.index = pl.index; g.attributes.position = pl.attributes.position; g.attributes.uv = pl.attributes.uv;
    const a = new Float32Array(n * 4); puffData = { n, a, span: sceneKind === 'ocean' ? 9000 : 60000 };
    const ocean = sceneKind === 'ocean';
    let k = 0;
    const clusters = Math.ceil(n / 14);
    for (let c = 0; c < clusters; c++) {
      const cx = (Math.random() - 0.5) * puffData.span, cz = (Math.random() - 0.5) * puffData.span;
      const size = ocean ? 40 + Math.random() * 120 : 380 + Math.random() * 900;
      const base = ocean ? 200 + Math.random() * 120 : deck.material.uniforms.uAlt.value + 80;
      for (let i = 0; i < 14 && k < n; i++, k++) {
        a[k * 4] = cx + (Math.random() - 0.5) * size * 2.2; a[k * 4 + 2] = cz + (Math.random() - 0.5) * size * 2.2;
        a[k * 4 + 1] = base + Math.random() * size * 0.9; a[k * 4 + 3] = size * (0.8 + Math.random() * 0.9);
      }
    }
    g.setAttribute('aP', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = n;
    puffs = new THREE.Mesh(g, puffMat); puffs.frustumCulled = false; puffs.renderOrder = 3; scene.add(puffs);
  }
  function wrapPuffs() {
    if (!puffs) return; const { n, a, span } = puffData; const cx = camera.position.x, cz = camera.position.z; let ch = false;
    for (let i = 0; i < n; i++) {
      let x = a[i * 4], z = a[i * 4 + 2];
      if (x - cx > span / 2) { x -= span; ch = true; } else if (cx - x > span / 2) { x += span; ch = true; }
      if (z - cz > span / 2) { z -= span; ch = true; } else if (cz - z > span / 2) { z += span; ch = true; }
      a[i * 4] = x; a[i * 4 + 2] = z;
    }
    if (ch) puffs.geometry.attributes.aP.needsUpdate = true;
  }
  // ---------------- extra 3D cloud shapes (Heidi's three CGTrader cloud models) mixed in with the volumetric / deck clouds ----------------
  // Each model is normalised to a unit blob and drawn as ONE InstancedMesh (3 draws total), soft-edged (fresnel alpha), lit like
  // the cumulus puffs, scattered in a wrapping field around the camera at the cloud base. procedural-cloud's FBX is only its
  // volume box (the cloud itself is a Blender shader), so its bounds drive a noise-displaced icosphere.
  var MC = { parts: [], state: 'idle', span: 52000 };
  const mcMat = curved(new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x8d96a3, emissiveIntensity: 0.35, transparent: true, depthWrite: true, opacity: 0.92 }));
  { const prev = mcMat.onBeforeCompile; mcMat.onBeforeCompile = (sh, r) => { if (prev) prev(sh, r);
      sh.fragmentShader = sh.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\n float fr = abs(dot(normalize(vViewPosition), normal)); gl_FragColor.a *= smoothstep(0.05, 0.55, fr); float fd = length(vViewPosition); gl_FragColor.a *= 1.0 - smoothstep(38000.0, 50000.0, fd);'); };
    mcMat.customProgramCacheKey = () => 'mcloud'; }
  function mcBlob(bb) { const g = new THREE.IcosahedronGeometry(1, 3); const P = g.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); const n = 0.75 + 0.18 * Math.sin(v.x * 5.1 + 1.3) * Math.cos(v.z * 4.3) + 0.12 * Math.sin(v.y * 9.7 + v.x * 3.1) + 0.08 * Math.cos(v.z * 13.0);
      v.multiplyScalar(n); if (v.y < -0.15) v.y = -0.15 - (v.y + 0.15) * 0.15; P.setXYZ(i, v.x, v.y, v.z); }
    g.scale(bb.x / 2, bb.y / 2, bb.z / 2); g.computeVertexNormals(); return g; }
  function mcNorm(g) { g.computeBoundingBox(); const b = g.boundingBox, c = b.getCenter(new THREE.Vector3()), sz = b.getSize(new THREE.Vector3()); const k = 1 / Math.max(sz.x, sz.z);
    g.translate(-c.x, -b.min.y, -c.z); g.scale(k, k, k); if (!g.attributes.normal) g.computeVertexNormals(); for (const a of Object.keys(g.attributes)) if (a !== 'position' && a !== 'normal') g.deleteAttribute(a); return g; }
  // d15: alpha-masked cloud cards — Blender (Cycles) renders of Heidi's "cloud alpha masked" volume from 4 sides, packed into
  // one KTX2 atlas; camera-facing (yaw only) cards drift with the cumulus field to soften and fill out the 3D puffs.
  async function mccLoad() { try { const k = await ktx2(); const tex = await k.loadAsync('assets/cloud-card/clouds.ktx2'); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
      const geo = new THREE.PlaneGeometry(1, 1); geo.translate(0, 0.5, 0); const NC = 200; const cell = new THREE.InstancedBufferAttribute(new Float32Array(NC * 2), 2); geo.setAttribute('aCell', cell);
      const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uMap: { value: tex }, uSun: volU.uSunCol, uAmb: volU.uAmbTop, uNight: uNightU },
        vertexShader: `#include <common>
          #include <logdepthbuf_pars_vertex>
          attribute vec2 aCell; varying vec2 vUv; varying float vF, vH;
          void main() { vec4 c = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0); float sx = length(instanceMatrix[0].xyz), sy = length(instanceMatrix[1].xyz);
            vec3 toC = c.xyz - cameraPosition; vec3 fw = normalize(vec3(toC.x, 0.0, toC.z) + vec3(1e-4, 0.0, 0.0)); vec3 rt = normalize(cross(fw, vec3(0.0, 1.0, 0.0)));
            vec3 wp = c.xyz + rt * position.x * sx + vec3(0.0, 1.0, 0.0) * (position.y - 0.35) * sy; vec2 dd = wp.xz - cameraPosition.xz; wp.y -= dot(dd, dd) / 12756274.0;
            vUv = (aCell + vec2(uv.x, 1.0 - uv.y)) * 0.5; vH = uv.y; float d = length(toC); vF = smoothstep(150.0, 1200.0, d - sx * 0.3) * (1.0 - smoothstep(38000.0, 50000.0, d));
            gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
            #include <logdepthbuf_vertex>
          }`,
        fragmentShader: `#include <common>
          #include <logdepthbuf_pars_fragment>
          uniform sampler2D uMap; uniform vec3 uSun, uAmb; uniform float uNight; varying vec2 vUv; varying float vF, vH;
          void main() {
            #include <logdepthbuf_fragment>
            vec4 t = texture2D(uMap, vUv); float a = t.a * vF * 0.85; if (a < 0.01) discard;
            vec3 col = t.rgb * (0.45 + 0.55 * clamp(uSun / 2.6, 0.0, 1.2)) * (0.85 + 0.15 * vH) + uAmb * 0.12; col *= mix(1.0, 0.1, uNight);
            gl_FragColor = vec4(col, a);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }` });
      const im = new THREE.InstancedMesh(geo, mat, NC); im.count = 0; im.frustumCulled = false; im.renderOrder = 4; im.name = 'mc:cloud-cards'; scene.add(im); MC.cards = { im, cell, list: [] }; mcLayout();
      console.log('3D: cloud cards (Blender-rendered atlas)'); } catch (e) { console.warn('cloud cards', e); } }
  async function mcLoad() {
    const cat = LM.cat; if (!cat || MC.state !== 'idle') return; MC.state = 'loading';
    const geos = [];
    for (const [slug, a] of Object.entries(cat)) { if (a.role !== 'cloud' || !a.lods) continue;
      try { const g = await gltf.loadAsync('assets/' + (a.cloud || a.lods[a.lods.length - 1].file)); g.scene.updateMatrixWorld(true); const parts = [];
        g.scene.traverse((o) => { if (o.isMesh) { const gg = bakeGeo(o); /* d15: float copy (the KTX2/meshopt cloud GLBs are quantized; applyMatrix4 on them threw) */ for (const k of Object.keys(gg.attributes)) if (k !== 'position') gg.deleteAttribute(k); parts.push(gg.index ? gg : gg); } });
        let geo = parts.length > 1 ? mergeGeometries(parts.map((x) => x.index ? x.toNonIndexed() : x), false) : parts[0]; if (!geo) continue;
        geo.computeBoundingBox(); const sz = geo.boundingBox.getSize(new THREE.Vector3()); const pos = geo.attributes.position.count;
        if (pos < 64) geo = mcBlob(sz); else { geo = mergeVertices(geo); geo.computeVertexNormals(); }
        geo = mcNorm(geo); { // d17: soften the decimated facets: blend vertex normals toward the blob's radial direction (puffy, no flat-shaded rock look)
          geo.computeBoundingBox(); const hb = geo.boundingBox.max.y / 2, P = geo.attributes.position, N = geo.attributes.normal, v = new THREE.Vector3(), n = new THREE.Vector3();
          for (let i = 0; i < P.count; i++) { v.set(P.getX(i) / 0.5, (P.getY(i) - hb) / Math.max(hb, 1e-3), P.getZ(i) / 0.5).normalize(); n.fromBufferAttribute(N, i).multiplyScalar(0.3).addScaledVector(v, 0.7).normalize(); N.setXYZ(i, n.x, n.y, n.z); } N.needsUpdate = true; }
        geos.push({ slug, geo }); } catch (e) { console.warn('3D: cloud model failed', slug, e && e.message); } }
    for (const { slug, geo } of geos) { const im = new THREE.InstancedMesh(geo, mcMat, 40); im.count = 0; im.frustumCulled = false; im.renderOrder = 3; im.castShadow = false; im.name = 'mc:' + slug; scene.add(im); MC.parts.push({ im, pts: [] }); }
    MC.state = 'ready'; console.log('3D: cloud models', geos.map((g) => g.slug).join(',')); mcLayout(); mccLoad(); }
  function mcLayout() { if (MC.state !== 'ready') return; const w = L.weather; const per = w === 'clear' || L.scene === 'ocean' || Q === QUAL.low ? 0 : w === 'overcast' ? 18 : 10;
    const base = deck.material.uniforms.uAlt.value; const cx = camera.position.x, cz = camera.position.z; let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (const P of MC.parts) { P.pts = []; for (let i = 0; i < per; i++) { const s = 700 + rnd() * 1800; P.pts.push({ x: cx + (rnd() - 0.5) * MC.span, z: cz + (rnd() - 0.5) * MC.span, y: base + 60 + rnd() * 500, s, sy: s * (0.55 + rnd() * 0.35), r: rnd() * 6.283 }); } P.im.count = per; }
    if (MC.cards) { const C = MC.cards; C.list = []; for (const P of MC.parts) for (const p of P.pts) for (let j = 0; j < 2 && C.list.length < 200; j++) { const a = rnd() * 6.283, o = p.s * (0.25 + 0.3 * rnd()); C.list.push({ p, ox: Math.cos(a) * o, oz: Math.sin(a) * o, k: 1.1 + rnd() * 0.6, dy: p.sy * (0.05 + 0.2 * rnd()) }); C.cell.setXY(C.list.length - 1, (C.list.length + j) % 2, ((C.list.length * 7 + j) >> 1) % 2); } C.cell.needsUpdate = true; C.im.count = C.list.length; }
    mcWrite(); }
  function mcWrite() { const M = new THREE.Matrix4(), Qt = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    for (const P of MC.parts) { P.pts.forEach((p, i) => { M.compose(V.set(p.x, p.y, p.z), Qt.setFromAxisAngle(up, p.r), S.set(p.s, p.sy, p.s)); P.im.setMatrixAt(i, M); }); P.im.instanceMatrix.needsUpdate = true; }
    if (MC.cards) { const C = MC.cards; C.list.forEach((c, i) => { const p = c.p; M.compose(V.set(p.x + c.ox, p.y + c.dy, p.z + c.oz), Qt.identity(), S.set(p.s * 1.5 * c.k, p.sy * 1.5 * c.k, 1)); C.im.setMatrixAt(i, M); }); C.im.instanceMatrix.needsUpdate = true; } }
  function mcUpdate() { if (MC.state === 'idle') { mcLoad(); return; } if (MC.state !== 'ready') return; const vis = C3D.scene === 'land' && L.weather !== 'clear' && camMode !== 'cockpit' ? true : C3D.scene === 'land' && L.weather !== 'clear';
    for (const P of MC.parts) P.im.visible = vis; if (MC.cards) MC.cards.im.visible = vis; if (!vis) return; const cx = camera.position.x, cz = camera.position.z, h = MC.span / 2; let ch = false;
    for (const P of MC.parts) for (const p of P.pts) { if (p.x - cx > h) { p.x -= MC.span; ch = true; } else if (cx - p.x > h) { p.x += MC.span; ch = true; } if (p.z - cz > h) { p.z -= MC.span; ch = true; } else if (cz - p.z > h) { p.z += MC.span; ch = true; } }
    if (ch) mcWrite(); }
  function applyWeather() {
    const w = L.weather; const u = deck.material.uniforms;
    u.uCover.value = w === 'clear' ? 0.0 : w === 'scattered' ? 0.42 : 0.86;
    const vol = Q.vol && w !== 'clear';
    deck.visible = w !== 'clear' && !vol;
    buildPuffs(w === 'clear' || vol ? 0 : Math.round(Q.puffs * (w === 'overcast' ? 1 : 0.6)), L.scene);
    try { mcLayout(); } catch (e) {}
    if (typeof setVolLayer === 'function') setVolLayer();
  }

  // ---------------- volumetric clouds (raymarched, half-res, composited before aircraft) ----------------
  function makeNoise3D(N) {
    const data = new Uint8Array(N * N * N * 2);
    const rnd = (() => { let s = 1337; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
    function worleyGrid(c) { const pts = new Float32Array(c * c * c * 3); for (let i = 0; i < pts.length; i++) pts[i] = rnd(); return pts; }
    function worley(x, y, z, c, pts) { // x,y,z in [0,1)
      const fx = x * c, fy = y * c, fz = z * c; const ix = Math.floor(fx), iy = Math.floor(fy), iz = Math.floor(fz); let md = 9;
      for (let dz = -1; dz <= 1; dz++) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const cx = ix + dx, cy = iy + dy, cz = iz + dz; const wx = ((cx % c) + c) % c, wy = ((cy % c) + c) % c, wz = ((cz % c) + c) % c; const k = (wx + wy * c + wz * c * c) * 3;
        const px = cx + pts[k], py = cy + pts[k + 1], pz = cz + pts[k + 2]; const d = (px - fx) ** 2 + (py - fy) ** 2 + (pz - fz) ** 2; if (d < md) md = d;
      }
      return Math.sqrt(md);
    }
    const g4 = worleyGrid(4), g8 = worleyGrid(8), g16 = worleyGrid(16), g6 = worleyGrid(6), g12 = worleyGrid(12), g24 = worleyGrid(24);
    // tileable value noise
    const vg = (c) => { const a = new Float32Array(c * c * c); for (let i = 0; i < a.length; i++) a[i] = rnd(); return a; };
    const v4 = vg(4), v8 = vg(8), v16 = vg(16), v32 = vg(32);
    const sm = (t) => t * t * (3 - 2 * t);
    function vnoise(x, y, z, c, a) { const fx = x * c, fy = y * c, fz = z * c; const ix = Math.floor(fx), iy = Math.floor(fy), iz = Math.floor(fz); const tx = sm(fx - ix), ty = sm(fy - iy), tz = sm(fz - iz);
      const g = (X, Y, Z) => a[((X % c) + c) % c + (((Y % c) + c) % c) * c + (((Z % c) + c) % c) * c * c];
      const l = (A, B, t) => A + (B - A) * t;
      return l(l(l(g(ix, iy, iz), g(ix + 1, iy, iz), tx), l(g(ix, iy + 1, iz), g(ix + 1, iy + 1, iz), tx), ty), l(l(g(ix, iy, iz + 1), g(ix + 1, iy, iz + 1), tx), l(g(ix, iy + 1, iz + 1), g(ix + 1, iy + 1, iz + 1), tx), ty), tz); }
    let i = 0;
    for (let z = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++, i += 2) {
      const u = x / N, v = y / N, w = z / N;
      const per = vnoise(u, v, w, 4, v4) * 0.5 + vnoise(u, v, w, 8, v8) * 0.25 + vnoise(u, v, w, 16, v16) * 0.15 + vnoise(u, v, w, 32, v32) * 0.1;
      const wf = (1 - worley(u, v, w, 4, g4)) * 0.625 + (1 - worley(u, v, w, 8, g8)) * 0.25 + (1 - worley(u, v, w, 16, g16)) * 0.125;
      const pw = Math.min(1, Math.max(0, (per - (1 - wf)) / (1 - (1 - wf) + 1e-3) * 0.5 + wf * 0.6)); // perlin-worley
      const det = (1 - worley(u, v, w, 6, g6)) * 0.625 + (1 - worley(u, v, w, 12, g12)) * 0.25 + (1 - worley(u, v, w, 24, g24)) * 0.125;
      data[i] = Math.round(Math.min(1, Math.max(0, pw)) * 255); data[i + 1] = Math.round(Math.min(1, Math.max(0, det)) * 255);
    }
    const t = new THREE.Data3DTexture(data, N, N, N); t.format = THREE.RGFormat; t.type = THREE.UnsignedByteType;
    t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.minFilter = THREE.LinearFilter; t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; return t;
  }
  let noise3D = null;
  const volU = {
    uNoise: { value: null }, uInvProj: { value: new THREE.Matrix4() }, uCamWorld: { value: new THREE.Matrix4() }, uCam: { value: new THREE.Vector3() },
    uBase: { value: 1800 }, uTop: { value: 3200 }, uCover: { value: 0.45 }, uDens: { value: 0.06 }, uScale: { value: 1 }, uWind: { value: new THREE.Vector2() },
    uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color(1, 1, 1) }, uAmbTop: { value: new THREE.Color(0.5, 0.6, 0.8) }, uAmbBot: { value: new THREE.Color(0.35, 0.38, 0.45) },
    uFog: { value: new THREE.Color(0.7, 0.72, 0.75) }, uFogD: { value: 1.2e-5 }, uMaxD: { value: 90000 }, uFrame: { value: 0 }, uSteps: { value: 64 }, uLSteps: { value: 5 }, uTmin: { value: 0 }, uTmax: { value: 1e9 },
    uCovT: { value: null }, uCovC: { value: new THREE.Vector3(0, 0, 240000) },
  };
  // perf: the 2-layer fbm coverage field (10 value-noise taps per ray step) is baked once into a 2048² wind-space map
  // (~117 m texels over 240 km; its finest octave is ~900 m) and re-baked only when the camera drifts 20 km or the scale
  // changes. The clouds themselves are still ray-marched at full native resolution.
  const COV = { rt: new THREE.WebGLRenderTarget(2048, 2048, { type: THREE.HalfFloatType, depthBuffer: false }), sc: new THREE.Scene(), key: '' };
  COV.rt.texture.minFilter = COV.rt.texture.magFilter = THREE.LinearFilter; COV.rt.texture.generateMipmaps = false;
  COV.mat = new THREE.ShaderMaterial({ uniforms: { uC: { value: new THREE.Vector3() }, uScale: { value: 1 } }, depthTest: false, depthWrite: false, glslVersion: THREE.GLSL3,
    vertexShader: `out vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`,
    fragmentShader: `precision highp float; in vec2 vUv; out vec4 o; uniform vec3 uC; uniform float uScale;
      float h21(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
      float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
      float fbm2(vec2 p){ float a = .5, s = 0.; for (int i = 0; i < 5; i++){ s += a*vn(p); p = p*2.03 + 17.1; a *= .5; } return s/0.97; }
      void main(){ vec2 wxz = uC.xy + (vUv - 0.5) * uC.z; vec2 w = wxz / (14000.*uScale); o = vec4(fbm2(w) * 0.7 + fbm2(w*3.1 + 9.) * 0.3, 0., 0., 1.); }` });
  COV.sc.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), COV.mat)); COV.sc.children[0].frustumCulled = false;
  COV.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  function covUpdate() {
    const S = 240000, snap = 20000, wx = camera.position.x + volU.uWind.value.x, wz = camera.position.z + volU.uWind.value.y;
    const cx = Math.round(wx / snap) * snap, cz = Math.round(wz / snap) * snap, key = cx + ',' + cz + ',' + volU.uScale.value;
    volU.uCovT.value = COV.rt.texture;
    if (key === COV.key) return; COV.key = key;
    COV.mat.uniforms.uC.value.set(cx, cz, S); COV.mat.uniforms.uScale.value = volU.uScale.value; volU.uCovC.value.set(cx, cz, S);
    const prev = renderer.getRenderTarget(); renderer.setRenderTarget(COV.rt); renderer.render(COV.sc, COV.cam); renderer.setRenderTarget(prev);
  }
  const volMat = new THREE.ShaderMaterial({
    uniforms: volU, depthTest: false, depthWrite: false, glslVersion: THREE.GLSL3,
    vertexShader: `out vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`,
    fragmentShader: `precision highp float; precision highp sampler3D;
      in vec2 vUv; out vec4 outC;
      uniform sampler3D uNoise; uniform mat4 uInvProj, uCamWorld; uniform vec3 uCam, uSunDir, uSunCol, uAmbTop, uAmbBot, uFog;
      uniform float uBase, uTop, uCover, uDens, uScale, uFogD, uMaxD, uFrame, uTmin, uTmax; uniform int uSteps, uLSteps; uniform vec2 uWind;
      float h21(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
      float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
      float fbm2(vec2 p){ float a = .5, s = 0.; for (int i = 0; i < 5; i++){ s += a*vn(p); p = p*2.03 + 17.1; a *= .5; } return s/0.97; }
      float remap(float v, float lo, float hi, float a, float b){ return a + (v-lo)*(b-a)/max(hi-lo, 1e-4); }
      uniform sampler2D uCovT; uniform vec3 uCovC;
      float coverage(vec2 xz){ vec2 uv = (xz + uWind - uCovC.xy) / uCovC.z + 0.5; float c = texture(uCovT, uv).r; return mix(smoothstep(0.75 - uCover*0.7, 0.95 - uCover*0.45, c), 0.75 + 0.25*c, smoothstep(0.82, 0.95, uCover)); }
      float curv(vec3 p){ vec2 d = p.xz - uCam.xz; return p.y + dot(d,d)/12742000.0; }
      float density(vec3 p, float cov, bool cheap){
        // cloud-type field: towering congestus cells vs. small fair-weather cumulus (varies across the sky)
        float ty = smoothstep(0.35, 0.8, vn((p.xz + uWind*0.5) / (26000.*uScale) + 3.7));
        float top = mix(uBase + (uTop - uBase) * 0.42, uTop, ty);
        float y = curv(p); float h = (y - uBase) / (top - uBase);
        if (h < 0. || h > 1.) return 0.;
        float grad = smoothstep(0.0, 0.08, h) * smoothstep(1.0, 0.25 + 0.55*(1.0-cov), h);
        vec3 q = vec3(p.x + uWind.x, p.y * 1.25, p.z + uWind.y) / (9500.*uScale);
        vec2 n = texture(uNoise, q).rg;
        // billowy base: perlin-worley shape, shaped by height so tops round off and bases flatten
        float shape = n.r * grad;
        float deck = smoothstep(0.82, 0.95, uCover); // stratocumulus deck: nearly continuous, lumpy top
        float base = remap(shape, (1.0 - cov * 0.92) * (1.0 - 0.75 * deck), 1.0, 0.0, 1.0);
        if (base <= 0.) return 0.;
        if (!cheap) {
          // two octaves of worley erosion: billows on the sides, wisps at the edges (stronger near the bottom for ragged bases)
          vec3 dq = q * 5.5 + vec3(uFrame * 0.000015, 0., 0.);
          float e1 = texture(uNoise, dq).g;
          float e2 = texture(uNoise, dq * 3.1 + vec3(0.31, 0.17, 0.53)).g;
          float ero = e1 * 0.62 + e2 * 0.38;
          ero = mix(ero, 1.0 - ero, clamp(h * 3.5, 0., 1.)); // wispy at the base, cauliflower billows higher up
          base = remap(base, ero * mix(0.5, 0.72, h) * (1.0 - 0.35 * deck), 1.0, 0.0, 1.0); // deeper erosion up top = cauliflower billows
          if (base <= 0.) return 0.;
        }
        // soft, translucent rims: density ramps in slowly from the edge; interior varies
        base = base * base * (3.0 - 2.0 * base);
        return clamp(base, 0., 1.) * uDens * (0.55 + 0.9 * n.r);
      }
      float hg(float c, float g){ float g2 = g*g; return (1.-g2) / (4.*3.14159*pow(1.+g2-2.*g*c, 1.5)); }
      void main(){
        vec2 ndc = vUv*2. - 1.;
        vec4 v = uInvProj * vec4(ndc, 1., 1.); v /= v.w; vec3 rd = normalize((uCamWorld * vec4(v.xyz, 0.)).xyz);
        vec3 ro = uCam;
        float lo = uBase - 700., hi = uTop;
        float t0, t1;
        if (abs(rd.y) < 1e-4) { if (ro.y < lo || ro.y > hi) { outC = vec4(0); return; } t0 = 0.; t1 = uMaxD; }
        else { float ta = (lo - ro.y)/rd.y, tb = (hi - ro.y)/rd.y; t0 = max(min(ta,tb), 0.); t1 = min(max(ta,tb), uMaxD); }
        t0 = max(t0, uTmin); t1 = min(t1, uTmax);
        if (t1 <= t0) { outC = vec4(0); return; }
        float cosT = dot(rd, uSunDir);
        float ph = mix(mix(hg(cosT, 0.72), hg(cosT, -0.18), 0.4) * 4.*3.14159, 1.0, 0.3); // forward lobe = silver lining; isotropic mix keeps it matte
        float jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))) + uFrame*0.61803); // interleaved-gradient (blue-ish) noise, rotated per frame
        float T = 1.; vec3 col = vec3(0); float tw = 0., wsum = 0.;
        float t = t0; float minStep = (uTop - uBase) / float(uSteps) * 1.3;
        t += minStep * jit;
        for (int i = 0; i < 160; i++) {
          if (i >= uSteps*2 || t > t1 || T < 0.015) break;
          vec3 p = ro + rd*t;
          float dt = max(minStep, t*0.012);
          float cov = coverage(p.xz);
          if (cov <= 0.001) { t += dt*2.0; continue; }
          float d = density(p, cov, false);
          if (d > 0.0005) {
            float od = 0.; float ls = (uTop - uBase) * 0.06;
            vec3 lp = p;
            for (int j = 0; j < 8; j++) { if (j >= uLSteps) break; lp += uSunDir * ls; od += density(lp, cov, true) * ls * 0.8; ls *= 1.6; }
            float h = clamp((curv(p) - uBase)/(uTop - uBase), 0., 1.);
            // multiple scattering approximation (3 octaves) + powder
            float ms = 0., a = 1., b = 1., c = 1.;
            for (int k = 0; k < 4; k++) { ms += a * exp(-od*b) * mix(1.0, ph, c); a *= 0.55; b *= 0.35; c *= 0.5; }
            float powder = 1.0 - exp(-od * 2.0 - d * 40.0); // beer-powder: darker crevices
            vec3 Ls = uSunCol * ms * mix(0.55, 1.0, powder) * 1.05;
            vec3 La = mix(uAmbBot * 0.55, uAmbTop * 1.05, pow(h, 0.7)) * (0.34 + 0.56*h); // darker bluish-grey bases
            vec3 S = Ls + La;
            float tr = exp(-d*dt);
            col += T * S * (1. - tr);
            tw += t * T * (1.-tr); wsum += T * (1.-tr);
            T *= tr;
          }
          t += dt;
        }
        float alpha = 1. - T;
        if (alpha < 0.002) { outC = vec4(0); return; }
        float th = tw / max(wsum, 1e-4);
        float fogf = 1. - exp(-pow(th * uFogD, 1.25));
        col = mix(col, uFog * alpha, fogf);
        alpha *= 1. - smoothstep(uMaxD*0.75, uMaxD, th);
        outC = vec4(col * (1.0 - smoothstep(uMaxD*0.75, uMaxD, th)), alpha);
      }`,
  });
  const volScene = new THREE.Scene(); const volCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const volQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), volMat); volQuad.frustumCulled = false; volScene.add(volQuad);
  let volRT = null;
  // composite quad lives in the main scene: drawn after sky/terrain/ocean (renderOrder 5), before aircraft (renderOrder 10)
  const volComp = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: { tC: { value: null } }, depthTest: false, depthWrite: false, transparent: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`,
    fragmentShader: `uniform sampler2D tC; varying vec2 vUv;
      void main(){ vec4 c = texture2D(tC, vUv); if (c.a < 0.002) discard; gl_FragColor = vec4(c.rgb / c.a, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor = vec4(gl_FragColor.rgb * c.a, c.a); }`,
  }));
  volComp.frustumCulled = false; volComp.renderOrder = 5; volComp.visible = false; scene.add(volComp);
  const volCompN = new THREE.Mesh(volComp.geometry, volComp.material.clone()); volCompN.frustumCulled = false; volCompN.renderOrder = 30; volCompN.visible = false; scene.add(volCompN);
  let volRTn = null;
  let volNoiseState = 0;
  function volNoise() { if (volNoiseState) return; volNoiseState = 1; const done = (data) => { const N = 64, t = new THREE.Data3DTexture(data, N, N, N); t.format = THREE.RGFormat; t.type = THREE.UnsignedByteType;
      t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.minFilter = THREE.LinearFilter; t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; noise3D = t; volU.uNoise.value = t; volNoiseState = 2; };
    try { const src = 'const THREE={Data3DTexture:function(d){this.data=d;}};\n' + makeNoise3D.toString() + '\nonmessage=(e)=>{const t=makeNoise3D(e.data);postMessage(t.data,[t.data.buffer]);};';
      const url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' })); const w = new Worker(url); w.onmessage = (e) => { done(e.data); w.terminate(); URL.revokeObjectURL(url); };
      w.onerror = (e) => { console.warn('noise worker', e.message); w.terminate(); setTimeout(() => done(makeNoise3D(64).image.data), 0); }; w.postMessage(64); }
    catch (e) { console.warn('noise worker', e); setTimeout(() => done(makeNoise3D(64).image.data), 0); } }
  function volEnabled() { return Q.vol && L.weather !== 'clear' && !(C3D.scene === 'ocean' && oceanState === 'ready'); }
  function renderVol(now) {
    if (!volEnabled()) { volComp.visible = false; volCompN.visible = false; return; }
    if (!noise3D) { volNoise(); volComp.visible = false; volCompN.visible = false; return; } // d18: 64^3 noise is built in a worker (was a 290 ms freeze)
    const sz = renderer.getDrawingBufferSize(new THREE.Vector2()); const vk = Q.volScale * Math.min(1, 0.8 / PERF.pr) * GOV.k.vol; /* d18: soft clouds, ~0.4 of the Retina buffer */ const w = Math.max(64, Math.round(sz.x * vk)), h = Math.max(64, Math.round(sz.y * vk)); // d17: clouds are soft: ~DPR-1 buffer on Retina, governor can shrink it
    if (!volRT || volRT.width !== w || volRT.height !== h) { if (volRT) volRT.dispose(); volRT = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false }); volRT.texture.minFilter = THREE.LinearFilter; volComp.material.uniforms.tC.value = volRT.texture; }
    camera.updateMatrixWorld();
    volU.uInvProj.value.copy(camera.projectionMatrixInverse); volU.uCamWorld.value.copy(camera.matrixWorld); volU.uCam.value.copy(camera.position);
    volU.uFrame.value = (volU.uFrame.value + 1) % 100000;
    volU.uWind.value.set(now * 0.004 + oceanOff.x, now * 0.0016 + oceanOff.z);
    volU.uSteps.value = Math.max(12, Math.round(Q.volSteps * GOV.k.steps)); volU.uLSteps.value = Q.volLight;
    covUpdate();
    const prev = renderer.getRenderTarget(), pa = renderer.autoClear, cc = renderer.getClearColor(new THREE.Color()), ca = renderer.getClearAlpha();
    // split at the aircraft: far clouds go behind it, near clouds (when flying through) go in front
    let split = 0;
    if (tgt && tgt.meta) split = Math.max(0, camera.position.distanceTo(tgt.group.position) - tgt.meta.len * 0.7);
    const y0 = Math.min(camera.position.y, tgt ? tgt.group.position.y : camera.position.y) - 200, y1 = Math.max(camera.position.y, tgt ? tgt.group.position.y : camera.position.y) + 200;
    const nearOn = split > 1 && y1 > volU.uBase.value - 700 && y0 < volU.uTop.value;
    renderer.setClearColor(0, 0);
    volU.uTmin.value = nearOn ? split : CP.g ? 30 : 0; volU.uTmax.value = 1e9; // d19: in the cockpit no cloud sample closer than 30 m (none inside the cabin)
    renderer.setRenderTarget(volRT); renderer.clear(true, false, false); renderer.render(volScene, volCam); volAccum(w, h);
    if (nearOn) {
      if (!volRTn || volRTn.width !== w || volRTn.height !== h) { if (volRTn) volRTn.dispose(); volRTn = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false }); volCompN.material.uniforms.tC.value = volRTn.texture; }
      volU.uTmin.value = 0; volU.uTmax.value = split + 1;
      renderer.setRenderTarget(volRTn); renderer.clear(true, false, false); renderer.render(volScene, volCam);
    }
    renderer.setRenderTarget(prev); renderer.setClearColor(cc, ca); renderer.autoClear = pa;
    volComp.visible = true; volCompN.visible = nearOn;
  }
  // temporal accumulation of the far cloud layer at full native resolution (denoise only, no upsampling): blends each
  // new jittered frame into a same-size history buffer; the weight rises with camera rotation to avoid ghosting.
  const VA = { a: null, b: null, last: new THREE.Matrix4(), sc: new THREE.Scene(), mat: new THREE.ShaderMaterial({ uniforms: { tCur: { value: null }, tHist: { value: null }, uK: { value: 1 } }, depthTest: false, depthWrite: false,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: 'uniform sampler2D tCur, tHist; uniform float uK; varying vec2 vUv; void main(){ gl_FragColor = mix(texture2D(tHist, vUv), texture2D(tCur, vUv), uK); }' }) };
  VA.sc.add(Object.assign(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), VA.mat), { frustumCulled: false }));
  function volAccum(w, h) {
    if (!VA.a || VA.a.width !== w || VA.a.height !== h) { for (const k of ['a', 'b']) { if (VA[k]) VA[k].dispose(); VA[k] = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false }); VA[k].texture.minFilter = THREE.LinearFilter; } VA.fresh = true; }
    const e = camera.matrixWorld.elements, l = VA.last.elements; let rot = 0, tr = 0; for (const i of [0, 1, 2, 4, 5, 6, 8, 9, 10]) rot = Math.max(rot, Math.abs(e[i] - l[i])); for (const i of [12, 13, 14]) tr = Math.max(tr, Math.abs(e[i] - l[i]));
    VA.last.copy(camera.matrixWorld); const k = VA.fresh ? 1 : THREE.MathUtils.clamp(0.25 + rot * 60 + tr / 400, 0.25, 1); VA.fresh = false;
    VA.mat.uniforms.tCur.value = volRT.texture; VA.mat.uniforms.tHist.value = VA.a.texture; VA.mat.uniforms.uK.value = k;
    renderer.setRenderTarget(VA.b); renderer.render(VA.sc, volCam); const t = VA.a; VA.a = VA.b; VA.b = t; volComp.material.uniforms.tC.value = VA.a.texture;
  }
  function setVolLayer() {
    const ocean = L.scene === 'ocean', w = L.weather;
    if (ocean) { volU.uBase.value = 300; volU.uTop.value = 520; volU.uScale.value = 0.16; volU.uCover.value = w === 'overcast' ? 0.75 : 0.42; volU.uDens.value = 0.11; volU.uMaxD.value = 30000; volU.uFogD.value = 2.2e-5; }
    else {
      const a = deck.material.uniforms.uAlt.value; volU.uBase.value = a - 400; volU.uTop.value = a + (w === 'overcast' ? 750 : 2300); volU.uScale.value = 1;
      volU.uCover.value = w === 'overcast' ? 0.93 : 0.6; volU.uDens.value = w === 'overcast' ? 0.055 : 0.045; volU.uMaxD.value = 110000; volU.uFogD.value = 1.1e-5;
    }
  }

  // ---------------- aircraft models + liveries ----------------
  const gltf = new GLTFLoader(); gltf.setCrossOrigin('anonymous'); import('three/addons/libs/meshopt_decoder.module.js').then(({ MeshoptDecoder }) => gltf.setMeshoptDecoder(MeshoptDecoder)).catch(() => {}); import('three/addons/loaders/KTX2Loader.js').then(({ KTX2Loader }) => gltf.setKTX2Loader(new KTX2Loader().setTranscoderPath('https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/libs/basis/').detectSupport(renderer))).catch(() => {});
  const modelCache = new Map();
  function loadModel(key) {
    if (modelCache.has(key)) return modelCache.get(key);
    const spec = MODELS[key];
    const p = (async () => {
      let obj;
      if (spec.src === 'A') obj = (await gltf.loadAsync(AMV + spec.file + '_nologo.glb')).scene;
      else if (spec.src === 'L') { if (!gltf.ktx2Set) { gltf.setKTX2Loader(await ktx2()); gltf.ktx2Set = true; } obj = (await gltf.loadAsync('models/aircraft/' + spec.file + '_lod0.glb')).scene; }
      else obj = await loadGLTF1(THREE, FR + spec.file + '.glb');
      const holder = new THREE.Group(); holder.add(obj);
      if (spec.src === 'A') obj.rotation.y = Math.PI / 2;
      obj.traverse((m) => { if (m.isMesh && /wire|shadow|proxy|collision/i.test((m.parent && m.parent.name || '') + m.name)) m.visible = false; });
      holder.updateMatrixWorld(true);
      let meta = measure(holder);
      if (meta.finZ < meta.cz) { obj.rotation.y += Math.PI; holder.updateMatrixWorld(true); meta = measure(holder); }
      // centre and normalise to real length
      const s = spec.len / meta.len; holder.scale.setScalar(s); obj.position.set(-meta.cx, -meta.minY, -meta.cz); holder.updateMatrixWorld(true);
      meta = measure(holder);
      const baseMats = new Map();
      // smooth, creased normals (faceted low-poly hulls read as smooth metal; hard edges kept above 38°)
      try { addEngineDetail(holder, s); } catch (e) { console.warn('engine detail', e); }
      obj.traverse((m) => { if (m.isMesh) { try { const gi = m.geometry; if (gi.attributes.position.count < 300000) { const ng = toCreasedNormals(gi.index ? gi : mergeVertices(gi, 1e-4), 38 * D2R); for (const k in gi.attributes) if (!ng.attributes[k] && gi.attributes[k].count === ng.attributes.position.count) ng.setAttribute(k, gi.attributes[k]); m.geometry = ng; } } catch (e) {} m.geometry.computeBoundingSphere(); } });
      return { holder, meta, spec, key };
    })();
    modelCache.set(key, p); p.catch(() => modelCache.delete(key));
    return p;
  }
  // ---------- procedural engine detail: fan blades, spinner and polished intake lip on each detected nacelle ----------
  function addEngineDetail(holder, s) {
    holder.updateMatrixWorld(true);
    const v = new THREE.Vector3(); const P = [];
    holder.traverse((m) => { if (!m.isMesh || !m.visible) return; const p = m.geometry.attributes.position; const st = Math.max(1, Math.floor(p.count / 30000)); for (let i = 0; i < p.count; i += st) { v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld); P.push(v.x, v.y, v.z); } });
    const mt = measure(holder); const L = mt.len, R = mt.R, y0 = mt.y0;
    const found = [];
    for (const sg of [1, -1]) {
      const C = [];
      for (let i = 0; i < P.length; i += 3) { const x = P[i] * sg, y = P[i + 1], z = P[i + 2]; if (x > R * 1.4 && x < mt.span * 0.42 && y < y0 - R * 0.35 && z > -0.3 * L && z < 0.15 * L) C.push(x, y, z); }
      if (C.length < 90) continue;
      let minY = 1e9; for (let i = 1; i < C.length; i += 3) minY = Math.min(minY, C[i]);
      const xs = []; for (let i = 0; i < C.length; i += 3) if (C[i + 1] < minY + 0.012 * L) xs.push(C[i]); xs.sort((a, b) => a - b); const cx0 = xs[xs.length >> 1];
      const N = []; for (let i = 0; i < C.length; i += 3) if (Math.abs(C[i] - cx0) < 0.045 * L && C[i + 1] < minY + 0.075 * L) N.push(C[i], C[i + 1], C[i + 2]);
      if (N.length < 60) continue;
      let fz = 1e9; for (let i = 2; i < N.length; i += 3) fz = Math.min(fz, N[i]);
      let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (let i = 0; i < N.length; i += 3) if (N[i + 2] < fz + 0.02 * L) { a = Math.min(a, N[i + 1]); b = Math.max(b, N[i + 1]); c = Math.min(c, N[i]); d = Math.max(d, N[i]); }
      const rn = Math.max(b - a, d - c) / 2; if (!(rn > 0.016 * L && rn < 0.055 * L)) continue;
      found.push({ x: (c + d) / 2 * sg, y: (a + b) / 2, z: fz, r: rn });
    }
    if (!found.length) return 0;
    const bladeMat = new THREE.MeshStandardMaterial({ name: 'metal blade', color: 0x9aa0a8, metalness: 0.95, roughness: 0.28, side: THREE.DoubleSide });
    const hubMat = new THREE.MeshStandardMaterial({ name: 'spinner', color: 0x1c1e22, metalness: 0.3, roughness: 0.35 });
    const lipMat = new THREE.MeshStandardMaterial({ name: 'chrome lip', color: 0xdfe3e8, metalness: 0.95, roughness: 0.12 });
    const backMat = new THREE.MeshStandardMaterial({ name: 'dark intake', color: 0x0c0d0f, metalness: 0.2, roughness: 0.8, side: THREE.DoubleSide });
    for (const e of found) {
      const g = new THREE.Group(); const r = e.r;
      const parts = []; const NB = 24;
      for (let i = 0; i < NB; i++) { const bl = new THREE.PlaneGeometry(r * 0.6, r * 0.16, 3, 1); bl.translate(r * 0.56, 0, 0); bl.rotateX(0.62); bl.rotateZ((i / NB) * Math.PI * 2); parts.push(bl); }
      const blades = new THREE.Mesh(mergeGeometries(parts), bladeMat); g.add(blades);
      const back = new THREE.Mesh(new THREE.CircleGeometry(r * 0.9, 48), backMat); back.position.z = r * 0.12; g.add(back);
      const hub = new THREE.Mesh(new THREE.ConeGeometry(r * 0.27, r * 0.55, 40), hubMat); hub.rotation.x = -Math.PI / 2; hub.position.z = -r * 0.2; g.add(hub);
      const lip = new THREE.Mesh(new THREE.TorusGeometry(r * 0.93, r * 0.065, 14, 72), lipMat); lip.position.z = -r * 0.3; g.add(lip);
      g.position.set(e.x, e.y, e.z + r * 0.3); g.userData.fan = blades;
      // holder is scaled by s: add in holder-local units
      g.position.divideScalar(s); g.scale.setScalar(1 / s); holder.add(g);
    }
    return found.length;
  }
  function measure(root) {
    const box = new THREE.Box3(); const v = new THREE.Vector3(); const pts = [];
    root.traverse((m) => {
      if (!m.isMesh || !m.visible) return; const p = m.geometry.attributes.position; const step = Math.max(1, Math.floor(p.count / 4000));
      for (let i = 0; i < p.count; i += step) { v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld); box.expandByPoint(v); pts.push(v.x, v.y, v.z); }
    });
    const len = box.max.z - box.min.z, cz = (box.max.z + box.min.z) / 2, cx = (box.max.x + box.min.x) / 2;
    // fuselage section ahead of the wing
    let y0 = 0, R = 1, n = 0, ymin = 1e9, ymax = -1e9, xm = 0;
    const z0 = box.min.z + len * 0.16, z1 = box.min.z + len * 0.3;
    for (let i = 0; i < pts.length; i += 3) { const x = pts[i] - cx, y = pts[i + 1], z = pts[i + 2]; if (z > z0 && z < z1 && Math.abs(x) < len * 0.08) { ymin = Math.min(ymin, y); ymax = Math.max(ymax, y); xm = Math.max(xm, Math.abs(x)); n++; } }
    if (n) { y0 = (ymin + ymax) / 2; R = Math.max(0.3, Math.max((ymax - ymin) / 2, xm)); } else { y0 = (box.max.y + box.min.y) / 2; R = len * 0.05; }
    // fin + wingtips + highest point
    let fz0 = 1e9, fz1 = -1e9, fy0 = 1e9, fy1 = -1e9, topZ = 0, topY = -1e9, tipX = 0, tipY = 0, tipZ = 0;
    for (let i = 0; i < pts.length; i += 3) {
      const x = pts[i] - cx, y = pts[i + 1], z = pts[i + 2];
      if (y > topY && Math.abs(x) < R) { topY = y; topZ = z; }
      if (x > tipX) { tipX = x; tipY = y; tipZ = z; }
    }
    for (let i = 0; i < pts.length; i += 3) {
      const x = pts[i] - cx, y = pts[i + 1], z = pts[i + 2];
      if (y > y0 + R * 1.12 && Math.abs(x) < R * 0.55 && Math.sign(z - cz) === Math.sign(topZ - cz)) { fz0 = Math.min(fz0, z); fz1 = Math.max(fz1, z); fy0 = Math.min(fy0, y); fy1 = Math.max(fy1, y); }
    }
    // engine nacelles (under-wing): points well below the wing, outboard of the fuselage
    let nz0 = 1e9, nz1 = -1e9, ny0 = 1e9, nax = 0, nn = 0;
    for (let i = 0; i < pts.length; i += 3) { const ax = Math.abs(pts[i] - cx), y = pts[i + 1], z = pts[i + 2]; if (ax > R * 1.3 && ax < tipX * 0.8 && y < y0 - R * 0.8 && z > cz - len * 0.35 && z < cz + len * 0.15) { nz0 = Math.min(nz0, z); nz1 = Math.max(nz1, z); ny0 = Math.min(ny0, y); nax += ax; nn++; } }
    const nac = nn > 20 && nz1 - nz0 < len * 0.3 ? [nz0, nz1, ny0, y0 - R * 0.55, nax / nn] : null;
    return { len, cz, cx, minY: box.min.y, maxY: box.max.y, span: box.max.x - box.min.x, y0, R, fin: [fz0, fz1, fy0 - R * 0.25, fy1], finZ: topZ, tip: [tipX, tipY, tipZ], nac };
  }
  // ---- real logos (bundled SVGs, see LOGO_SPEC in data.js) ----
  const LOGO_IMG = new Map();
  function logoImg(f) { if (typeof LOGO_SVG === 'undefined' || !LOGO_SVG[f]) return null; let e = LOGO_IMG.get(f); if (!e) { const im = new Image(); e = { im, ok: false, p: null }; e.p = new Promise((res) => { im.onload = () => { e.ok = true; res(e); }; im.onerror = () => res(e); }); im.src = LOGO_SVG[f]; LOGO_IMG.set(f, e); } return e; }
  if (typeof LOGO_SPEC !== 'undefined') setTimeout(() => { for (const v of Object.values(LOGO_SPEC)) { if (v.t) logoImg(v.t[0]); if (v.f) logoImg(v.f.file); if (v.e) logoImg(v.e.file); } }, 50);
  // draw (cropped, optionally tinted) logo fitted inside box; align 'l' or 'c'. Returns drawn width.
  function drawLogo(g, im, crop, tint, bx, by, bw, bh, align = 'c') {
    const W = im.naturalWidth || im.width, H = im.naturalHeight || im.height; if (!W || !H) return 0; const c = crop || [0, 0, 1, 1];
    const sx = c[0] * W, sy = c[1] * H, sw = (c[2] - c[0]) * W, sh = (c[3] - c[1]) * H; const k = Math.min(bw / sw, bh / sh), dw = sw * k, dh = sh * k;
    const dx = align === 'l' ? bx : bx + (bw - dw) / 2, dy = by + (bh - dh) / 2;
    if (!tint) { g.drawImage(im, sx, sy, sw, sh, dx, dy, dw, dh); return dw; }
    const o = document.createElement('canvas'); o.width = Math.max(1, Math.ceil(dw * 2)); o.height = Math.max(1, Math.ceil(dh * 2)); const og = o.getContext('2d'); og.drawImage(im, sx, sy, sw, sh, 0, 0, o.width, o.height); og.globalCompositeOperation = 'source-in'; og.fillStyle = tint; og.fillRect(0, 0, o.width, o.height); g.drawImage(o, dx, dy, dw, dh); return dw;
  }
  function withLogo(f, tx, paintFn) { const e = logoImg(f); if (!e) return false; if (e.ok) { paintFn(e.im); return true; } e.p.then((e2) => { if (e2.ok) { paintFn(e2.im); tx.needsUpdate = true; } }); return true; }
  // tail art + titles drawn on canvases
  function tailCanvas(lv) {
    const c = document.createElement('canvas'); c.width = c.height = 1024; const g = c.getContext('2d'); g.scale(4, 4); const t = lv.tail || { k: 'grad', c: ['#eee', '#ddd'] }; const C = t.c;
    const grad = (a, b) => { const gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, a); gr.addColorStop(1, b); g.fillStyle = gr; g.fillRect(0, 0, 256, 256); };
    switch (t.k) {
      case 'bands': case 'flag': { const h = 256 / C.length; C.forEach((col, i) => { g.fillStyle = col; g.fillRect(0, i * h, 256, h + 1); }); break; }
      case 'vbands': { g.fillStyle = C[0]; g.fillRect(0, 0, 256, 256); const w = 256 / C.length; C.forEach((col, i) => { g.fillStyle = col; g.beginPath(); g.moveTo(i * w + 40, 0); g.lineTo(i * w + w + 40, 0); g.lineTo(i * w + w - 40, 256); g.lineTo(i * w - 40, 256); g.fill(); }); break; }
      case 'disc': { g.fillStyle = C[0]; g.fillRect(0, 0, 256, 256); g.fillStyle = C[1]; g.beginPath(); g.arc(150, 120, 62, 0, 7); g.fill(); if (C[2]) { g.fillStyle = C[2]; g.beginPath(); g.arc(150, 120, 62, 0, Math.PI); g.fill(); } break; }
      case 'text': { g.fillStyle = C[0]; g.fillRect(0, 0, 256, 256); g.fillStyle = C[1]; g.font = '800 ' + (t.t.length > 2 ? 64 : 120) + 'px -apple-system,Helvetica,Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t.t, 150, 128); break; }
      case 'arc': case 'swoosh': { grad(C[0], C[0]); g.lineWidth = 30; C.slice(1).forEach((col, i) => { g.strokeStyle = col; g.beginPath(); g.arc(300, 330 - i * 34, 220, Math.PI * 1.02, Math.PI * 1.55); g.stroke(); }); break; }
      case 'leaf': { g.fillStyle = C[0]; g.fillRect(0, 0, 256, 256); g.fillStyle = C[1]; g.save(); g.translate(150, 120); g.scale(1.6, 1.6); g.beginPath(); const pts = [[0, -40], [8, -24], [20, -30], [16, -8], [34, -14], [26, 2], [36, 8], [10, 14], [12, 26], [2, 22], [2, 40], [-2, 40], [-2, 22], [-12, 26], [-10, 14], [-36, 8], [-26, 2], [-34, -14], [-16, -8], [-20, -30], [-8, -24]]; pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.fill(); g.restore(); break; }
      case 'globe': { grad(C[0], C[1]); g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 5; g.save(); g.translate(160, 110); for (let i = -2; i <= 2; i++) { g.beginPath(); g.ellipse(0, 0, Math.abs(i) * 22 + 4, 80, 0, 0, 7); g.stroke(); } for (let j = -2; j <= 2; j++) { g.beginPath(); g.moveTo(-80, j * 28); g.lineTo(80, j * 28); g.stroke(); } g.beginPath(); g.arc(0, 0, 80, 0, 7); g.stroke(); g.restore(); break; }
      case 'widget': { g.fillStyle = C[0]; g.fillRect(0, 0, 256, 256); g.fillStyle = C[1]; g.beginPath(); g.moveTo(150, 30); g.lineTo(230, 200); g.lineTo(70, 200); g.fill(); g.fillStyle = C[2]; g.beginPath(); g.moveTo(150, 30); g.lineTo(230, 200); g.lineTo(150, 200); g.fill(); break; }
      case 'speedmarque': { g.fillStyle = '#f6f7f9'; g.fillRect(0, 0, 256, 256); g.fillStyle = C[0]; g.beginPath(); g.moveTo(0, 90); g.bezierCurveTo(90, 40, 170, 140, 256, 70); g.lineTo(256, 256); g.lineTo(0, 256); g.fill(); g.fillStyle = C[1]; g.beginPath(); g.moveTo(0, 120); g.bezierCurveTo(90, 70, 170, 170, 256, 100); g.lineTo(256, 130); g.bezierCurveTo(170, 200, 90, 100, 0, 150); g.fill(); break; }
      case 'crane': { g.fillStyle = C[0]; g.fillRect(0, 0, 256, 256); g.strokeStyle = C[1]; g.lineWidth = 9; g.beginPath(); g.arc(150, 120, 66, 0, 7); g.stroke(); g.lineWidth = 7; g.beginPath(); g.moveTo(104, 120); g.lineTo(150, 92); g.lineTo(196, 120); g.moveTo(150, 92); g.lineTo(150, 168); g.moveTo(150, 104); g.lineTo(178, 80); g.stroke(); break; }
      case 'mosaic': { for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { g.fillStyle = C[(i * 7 + j * 3 + ((i * j) % 3)) % C.length]; g.fillRect(i * 32, j * 32, 32, 32); } break; }
      case 'sun': { g.fillStyle = C[0]; g.fillRect(0, 0, 256, 256); g.fillStyle = C[1]; g.beginPath(); g.arc(150, 120, 60, 0, 7); g.fill(); break; }
      case 'roo': { g.fillStyle = C[0]; g.fillRect(0, 0, 256, 256); g.fillStyle = C[1]; g.beginPath(); g.moveTo(90, 190); g.bezierCurveTo(120, 120, 170, 90, 210, 60); g.lineTo(224, 52); g.lineTo(212, 76); g.bezierCurveTo(190, 110, 180, 150, 200, 200); g.lineTo(150, 170); g.lineTo(100, 210); g.fill(); break; }
      case 'star': { g.fillStyle = C[0]; g.fillRect(0, 0, 256, 256); g.strokeStyle = C[1]; g.lineWidth = 8; g.beginPath(); for (let i = 0; i <= 5; i++) { const a = -Math.PI / 2 + i * 4 * Math.PI / 5; g.lineTo(150 + Math.cos(a) * 60, 120 + Math.sin(a) * 60); } g.stroke(); break; }
      default: grad(C[0], C[1] || C[0]);
    }
    const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = renderer.capabilities.getMaxAnisotropy(); tx.generateMipmaps = true; tx.minFilter = THREE.LinearMipmapLinearFilter;
    const LS = typeof LOGO_SPEC !== 'undefined' && lv.code && LOGO_SPEC[lv.code]; const F = LS && LS.f;
    if (F) { if (F.bg) { g.fillStyle = F.bg; g.fillRect(0, 0, 256, 256); } const S2 = F.s || 150, X = F.x || 150, Y = F.y || 122; withLogo(F.file, tx, (im) => drawLogo(g, im, F.crop, F.tint, X - S2 / 2, Y - S2 / 2, S2, S2)); }
    return tx;
  }
  function titleText(lv) {
    if (lv.title) return lv.title;
    if (lv.generic) return lv.reg ? String(lv.reg).toUpperCase() : '';
    return (lv.n || '').replace(/\s*\(.*\)$/, '').toUpperCase();
  }
  function titleCanvas(lv) {
    const c = document.createElement('canvas'); c.width = 2048; c.height = 256; const g = c.getContext('2d'); g.scale(2, 2);
    const txt = titleText(lv); const LS = typeof LOGO_SPEC !== 'undefined' && lv.code && !lv.generic && LOGO_SPEC[lv.code];
    if (LS && LS.t && logoImg(LS.t[0])) { const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = renderer.capabilities.getMaxAnisotropy(); const [f, crop, tint] = LS.t; withLogo(f, tx, (im) => drawLogo(g, im, crop, tint, 32, 14, 960, 104, 'l')); return tx; }
    if (txt) {
      const bc = new THREE.Color(lv.body || '#f4f5f7'); const dark = bc.r * 0.3 + bc.g * 0.59 + bc.b * 0.11 < 0.45;
      g.fillStyle = lv.tc && !(dark && /^#[0-3]/.test(lv.tc)) ? lv.tc : dark ? '#f4f5f7' : '#1d2433';
      const reg = !lv.title && lv.reg && lv.generic; let fs = reg ? 84 : 104;
      const FONTS = { sans: '-apple-system,"SF Pro Display","Helvetica Neue",Helvetica,Arial', serif: '"Times New Roman",Georgia,"Iowan Old Style",serif', rounded: '"SF Pro Rounded","Arial Rounded MT Bold",-apple-system,Arial', condensed: '"Avenir Next Condensed","Helvetica Neue","Arial Narrow",-apple-system,Arial', wide: 'Futura,"Century Gothic","Avenir Next",-apple-system,Arial' };
      const fo = lv.font || {}; const fam = FONTS[fo.f] || FONTS.sans; const wt = reg ? 700 : fo.w || 800; const it = fo.i ? 'italic ' : '';
      const setF = () => (g.font = `${it}${wt} ${fs}px ${fam}`); setF(); g.textBaseline = 'middle';
      if (!reg) { try { g.letterSpacing = (fo.ls != null ? fo.ls : 2) + 'px'; } catch (e) { /* */ } }
      const w = g.measureText(txt).width; if (w > 960) { fs = fs * 960 / w; setF(); }
      g.fillText(txt, 32, 66);
    }
    const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = renderer.capabilities.getMaxAnisotropy(); return tx;
  }
  const SKIP_PAINT = /glass|window|chrome|black|rubber|dark|nospec|transparent|light|emit|wire|tyre|tire|gear|metal|interior|cockpit|blade|cone|nozzle|reverser|intake|core|spinner|prop|beacon|lamp|red|green|yellow|glas/i;
  const hexC = (h) => new THREE.Color(h || '#ffffff');
  function engLogoUni(meta, lv) {
    const E = typeof LOGO_SPEC !== 'undefined' && lv.code && LOGO_SPEC[lv.code] && LOGO_SPEC[lv.code].e; const n = meta.nac;
    const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d'); const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace;
    if (E && n) withLogo(E.file, tx, (im) => drawLogo(g, im, E.crop, E.tint, 110, 80, 300, 96));
    return { uEngLogo: { value: tx }, uHasEngLogo: { value: E && n ? 1 : 0 }, uNac: { value: n ? new THREE.Vector4(n[0], n[1], n[2], n[3]) : new THREE.Vector4() }, uNacX: { value: n ? n[4] : 0 } };
  }
  function paint(holder, meta, lv) {
    const uni = {
      uBody: { value: hexC(lv.body) }, uBelly: { value: hexC(lv.belly || lv.body) }, uCheat: { value: hexC(lv.cheat || lv.body) }, uHasCheat: { value: lv.cheat ? 1 : 0 },
      uBelt: { value: lv.beltY != null ? lv.beltY : -0.55 }, uY0: { value: meta.y0 }, uR: { value: meta.R }, uLen: { value: meta.len }, uFin: { value: new THREE.Vector4(...meta.fin) },
      uTail: { value: tailCanvas(lv) }, uTitle: { value: titleCanvas(lv) }, uTitleZ: { value: !lv.title && lv.generic ? new THREE.Vector4(0.15, 0.40, 0.14, 0.42) : new THREE.Vector4(-0.37, -0.03, 0.10, 0.56) }, uHasFin: { value: isFinite(meta.fin[0]) ? 1 : 0 },
      uEng: { value: hexC(lv.eng || '#c9ccd1') }, uHasEng: { value: lv.eng ? 1 : 0 }, uWl: { value: hexC(lv.wl || lv.eng || lv.body) }, uHasWl: { value: lv.wl ? 1 : 0 },
      uTip: { value: Math.abs(meta.tip ? meta.tip[0] : 1e9) }, ...engLogoUni(meta, lv), uCheatYW: { value: new THREE.Vector2(lv.cheatY != null ? lv.cheatY : -0.16, lv.cheatW || 0.055) },
      uCheat2: { value: hexC(lv.cheat2 || lv.body) }, uHasCheat2: { value: lv.cheat2 ? 1 : 0 }, uTop: { value: hexC(lv.top || lv.body) }, uHasTop: { value: lv.top && lv.top !== lv.body ? 1 : 0 },
      uWrap: { value: hexC(lv.wrap || lv.body) }, uHasWrap: { value: lv.wrap ? 1 : 0 }, uNose: { value: hexC(lv.nose || lv.body) }, uHasNose: { value: lv.nose ? 1 : 0 }, uAcInv: { value: new THREE.Matrix4() },
    };
    const frame = holder.parent || holder; frame.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(frame.matrixWorld).invert();
    holder.traverse((m) => {
      if (!m.isMesh) return;
      const old = m.material; const nm = old.name || '';
      const toRoot = new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld);
      if (old.transparent || /glass|window|transparent|glas/i.test(nm)) { m.material = new THREE.MeshPhysicalMaterial({ color: 0x1a2028, roughness: 0.04, metalness: 0.2, transparent: true, opacity: 0.8, clearcoat: 1, envMapIntensity: 1.6 }); return; }
      if (SKIP_PAINT.test(nm) && !/paint|fuselage|white|body|default/i.test(nm)) { m.material = new THREE.MeshPhysicalMaterial({ map: old.map, color: old.color, side: old.side, roughness: /chrome|metal/i.test(nm) ? (old.roughness != null && /lip|blade/.test(nm) ? old.roughness : 0.18) : 0.5, metalness: /chrome|metal/i.test(nm) ? 0.95 : 0.2 }); return; }
      const mat = new THREE.MeshPhysicalMaterial({ map: old.map, color: old.map ? 0xffffff : old.color, roughness: 0.32, metalness: lv.metal || 0.15, clearcoat: 0.9, clearcoatRoughness: 0.08, envMapIntensity: 1.3, specularIntensity: 0.9 });
      mat.userData.toRoot = { value: toRoot };
      mat.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, uni, { uToRoot: mat.userData.toRoot });
        sh.vertexShader = 'uniform mat4 uToRoot; varying vec3 vAc;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vAc = (uToRoot * vec4(position,1.)).xyz;');
        sh.fragmentShader = `uniform vec3 uBody,uBelly,uCheat,uEng,uWl,uCheat2,uTop,uWrap,uNose; uniform float uHasCheat,uBelt,uY0,uR,uLen,uHasFin,uHasEng,uHasWl,uTip,uHasCheat2,uHasTop,uHasWrap,uHasNose; uniform vec2 uCheatYW; uniform vec4 uFin; uniform sampler2D uTail,uTitle,uEngLogo; uniform float uHasEngLogo,uNacX; uniform vec4 uNac; uniform vec4 uTitleZ; varying vec3 vAc;\n` +
          sh.fragmentShader.replace('#include <map_fragment>', `
          #ifdef USE_MAP
            vec4 texel = texture2D(map, vMapUv);
            vec4 blur = textureLod(map, vMapUv, 7.0);
            float lum = dot(texel.rgb, vec3(.299,.587,.114)), blum = max(dot(blur.rgb, vec3(.299,.587,.114)), 0.08);
            float detail = clamp(lum / blum, 0.22, 1.1);
          #else
            vec4 texel = vec4(diffuseColor.rgb, 1.); float detail = 1.;
          #endif
            vec3 rel = vAc - vec3(0., uY0, 0.);
            float rad = length(rel.xy), ay = rel.y / uR;
            float body = step(rad, uR * 1.28) * step(-uLen*0.52, vAc.z) * step(vAc.z, uLen*0.5);
            vec3 pc = uBody;
            pc = mix(pc, uBelly, smoothstep(uBelt + 0.04, uBelt - 0.04, ay));
            if (uHasTop > 0.5) pc = mix(pc, uTop, smoothstep(0.42, 0.5, ay));
            if (uHasCheat > 0.5) pc = mix(pc, uCheat, 1.0 - smoothstep(uCheatYW.y - 0.006, uCheatYW.y + 0.006, abs(ay - uCheatYW.x)));
            if (uHasCheat2 > 0.5) pc = mix(pc, uCheat2, 1.0 - smoothstep(uCheatYW.y * 0.55 - 0.006, uCheatYW.y * 0.55 + 0.006, abs(ay - uCheatYW.x + uCheatYW.y * 2.1)));
            if (uHasWrap > 0.5) { float wz = (vAc.z - uLen*0.22) / (uLen*0.28); pc = mix(pc, uWrap, step(0., wz) * smoothstep(0.55 - wz * 0.9, 0.62 - wz * 0.9, ay)); }
            if (uHasNose > 0.5) pc = mix(pc, uNose, smoothstep(-uLen*0.455, -uLen*0.47, vAc.z));
            // titles on both sides, read nose->tail on the left and tail->nose on the right
            float side = step(uR*0.45, abs(rel.x));
            float zs = uLen*uTitleZ.x, ze = uLen*uTitleZ.y;
            float tu = vAc.x < 0. ? (vAc.z - zs)/(ze - zs) : (ze - vAc.z)/(ze - zs);
            float tv = (ay - uTitleZ.z) / uTitleZ.w;
            if (side * body > 0.5 && tu > 0. && tu < 1. && tv > 0. && tv < 1.) { vec4 tt = texture2D(uTitle, vec2(tu, tv)); pc = mix(pc, tt.rgb, tt.a); }
            // cabin window row + panel seams
            float sp = uLen * 0.0142;
            if (side * body > 0.5 && vAc.z > -uLen*0.40 && vAc.z < uLen*0.31) {
              float wy = abs(ay - 0.02); float fw = abs(fract(vAc.z / sp) - 0.5);
              float win = (1.0 - smoothstep(0.042, 0.058, wy)) * (1.0 - smoothstep(0.15, 0.21, fw));
              pc = mix(pc, vec3(0.025, 0.03, 0.04), win * 0.93);
            }
            // cockpit windscreen band near the nose
            if (body > 0.5 && vAc.z < -uLen*0.448 && vAc.z > -uLen*0.488 && ay > 0.12 + (vAc.z + uLen*0.468) / uLen * 4.0 && ay < 0.48 && abs(rel.x) < uR*0.98) {
              float post = 1.0 - smoothstep(0.0, 0.04, abs(abs(rel.x) / uR - 0.42)); pc = mix(vec3(0.02, 0.025, 0.035), pc, post * 0.8);
            }
            // passenger doors: thin outlines fore and aft
            if (side * body > 0.5 && abs(ay + 0.05) < 0.42) {
              for (int di = 0; di < 3; di++) { float dz = di == 0 ? -0.425 : di == 1 ? 0.335 : -0.075; float dw = uLen * 0.0115;
                float ez = abs(abs(vAc.z - uLen*dz) - dw); float ey = abs(abs(ay + 0.05) - 0.40);
                float ln = (1.0 - smoothstep(0.0, uLen*0.0009, ez)) * step(abs(ay + 0.05), 0.40) + (1.0 - smoothstep(0.0, 0.012, ey)) * step(abs(vAc.z - uLen*dz), dw);
                if (di == 2 && uLen < 45.) ln = 0.; pc *= 1.0 - 0.32 * clamp(ln, 0., 1.); }
            }
            float fz = fract(vAc.z / (uLen * 0.052)); float seam = smoothstep(0.988, 1.0, fz) + 1.0 - smoothstep(0.0, 0.012, fz);
            float fr = fract((atan(rel.y, rel.x) + 3.1416) / 0.5236); seam += (smoothstep(0.985, 1.0, fr) + 1.0 - smoothstep(0.0, 0.015, fr)) * 0.6;
            pc *= 1.0 - 0.055 * clamp(seam, 0., 1.) * body;
            // soft occlusion toward the belly / wing root
            pc *= mix(0.84, 1.0, smoothstep(-0.95, -0.35, ay)) ;
            vec3 col;
            if (body > 0.5) col = pc * detail; else col = mix(vec3(dot(texel.rgb, vec3(.333))), texel.rgb, 0.25) * 1.05;
            if (uHasEng > 0.5 && body < 0.5 && abs(vAc.x) > uR * 1.3 && vAc.y < uY0 - uR * 0.15 && vAc.z > -uLen * 0.32 && vAc.z < uLen * 0.12 && abs(vAc.x) < uTip * 0.75) col = uEng * clamp(detail * 1.05, 0.4, 1.1);
            if (uHasEngLogo > 0.5 && body < 0.5 && abs(vAc.x) > uNacX && vAc.z > uNac.x && vAc.z < uNac.y && vAc.y > uNac.z && vAc.y < uNac.w) { float eu = (vAc.z - uNac.x) / (uNac.y - uNac.x); if (vAc.x > 0.) eu = 1. - eu; vec4 el = texture2D(uEngLogo, vec2(eu, (vAc.y - uNac.z) / (uNac.w - uNac.z))); col = mix(col, el.rgb, el.a); }
            if (uHasWl > 0.5 && abs(vAc.x) > uTip * 0.955) col = uWl * clamp(detail * 1.05, 0.4, 1.1);
            // fin artwork
            if (uHasFin > 0.5) {
              vec2 fu = vec2((vAc.z - uFin.x)/(uFin.y - uFin.x), (vAc.y - uFin.z)/(uFin.w - uFin.z)); if (vAc.x > 0.) fu.x = 1.0 - fu.x; // read correctly on both sides
              if (fu.x > -0.02 && fu.x < 1.02 && fu.y > 0. && fu.y < 1.04 && abs(vAc.x) < uR*0.6 && vAc.y > uY0 + uR*0.85) { vec4 ta = texture2D(uTail, vec2(clamp(fu.x,0.,1.), clamp(fu.y,0.,1.))); col = mix(col, ta.rgb * detail, ta.a); }
            }
            diffuseColor.rgb = col;
          `);
      };
      mat.customProgramCacheKey = () => 'livery4';
      m.material = mat; m.castShadow = Q.shadows; m.receiveShadow = Q.shadows;
    });
  }

  // ---------------- transparent cut-out preview of a plane (for the flight card) ----------------
  let pv = null;
  async function previewPlane(o, lv) {
    if (!pv) {
      const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true, powerPreference: 'low-power' });
      const PR = Math.min(3, Math.max(2, Math.ceil(devicePixelRatio || 1))); // crisp on Retina: 2-3x
      r.setPixelRatio(PR); r.setSize(880, 400, false); r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05; r.outputColorSpace = THREE.SRGBColorSpace; r.setClearColor(0, 0);
      r.shadowMap.enabled = true; r.shadowMap.type = THREE.VSMShadowMap;
      const { RoomEnvironment } = await import('three/addons/environments/RoomEnvironment.js');
      const pm = new THREE.PMREMGenerator(r); const env = pm.fromScene(new RoomEnvironment(), 0.03).texture;
      const sc = new THREE.Scene(); sc.environment = env; sc.environmentIntensity = 0.85;
      // studio: overhead softbox key (casts the soft contact shadow), cool rim, warm fill
      const key = new THREE.DirectionalLight(0xffffff, 2.6); key.position.set(-2, 10, -1.5); key.castShadow = true;
      key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 14; key.shadow.blurSamples = 25; key.shadow.bias = -0.0004; sc.add(key); sc.add(key.target);
      const rim = new THREE.DirectionalLight(0xd6e4ff, 1.5); rim.position.set(5, 2.5, 6); sc.add(rim);
      const fill = new THREE.DirectionalLight(0xfff1e0, 0.7); fill.position.set(-6, 1, 4); sc.add(fill);
      sc.add(new THREE.HemisphereLight(0xffffff, 0x3a3a3a, 0.55));
      const ground = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShadowMaterial({ opacity: 0.32, transparent: true })); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; sc.add(ground);
      pv = { r, sc, key, ground, cam: new THREE.PerspectiveCamera(22, 880 / 400, 0.5, 5000) };
    }
    const key = modelForType(o.t, o.cat); const tpl = await loadModel(key);
    const inst = tpl.holder.clone(true); const tl = TYPE_LEN[o.t]; const k = tl ? tl / tpl.spec.len : 1; inst.scale.multiplyScalar(k);
    const g = new THREE.Group(); g.add(inst); inst.updateMatrixWorld(true);
    paint(inst, { ...tpl.meta, y0: tpl.meta.y0 * k, R: tpl.meta.R * k, len: tpl.meta.len * k, fin: tpl.meta.fin.map((x) => x * k), tip: tpl.meta.tip.map((x) => x * k), nac: tpl.meta.nac && tpl.meta.nac.map((x) => x * k) }, { ...(lv || CTX.liveryFor(o)), reg: o.r });
    inst.traverse((m) => { if (m.isMesh && m.material) { m.castShadow = true; m.receiveShadow = false; } });
    // 3/4 front view, nose pointing left, slightly from above
    g.rotation.y = -Math.PI * 0.62; pv.sc.add(g); g.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(g); const c = box.getCenter(new THREE.Vector3()); const s = box.getSize(new THREE.Vector3());
    const rad = Math.max(s.x, s.z, s.y * 2) * 0.5;
    const dist = rad / Math.tan(pv.cam.fov * D2R / 2) / Math.min(1, pv.cam.aspect) * 0.5;
    pv.cam.position.set(c.x, c.y + dist * 0.2, c.z + dist); pv.cam.lookAt(c); pv.cam.updateProjectionMatrix();
    // soft contact shadow on an invisible floor just below the gear
    const big = Math.max(s.x, s.z) * 1.6; pv.ground.scale.set(big, big, 1); pv.ground.position.set(c.x, box.min.y - s.y * 0.06, c.z);
    const sc2 = pv.key.shadow.camera; sc2.left = -big / 2; sc2.right = big / 2; sc2.top = big / 2; sc2.bottom = -big / 2; sc2.near = 0.5; sc2.far = s.y * 4 + 60; sc2.updateProjectionMatrix();
    pv.key.position.set(c.x - s.x * 0.05, box.max.y + s.y * 2 + 20, c.z - s.z * 0.04); pv.key.target.position.copy(c); pv.key.target.updateMatrixWorld();
    pv.r.render(pv.sc, pv.cam);
    const url = pv.r.domElement.toDataURL('image/png');
    pv.sc.remove(g); g.traverse((m) => { if (m.isMesh && m.material && m.material !== m.userData.baseMat) m.material.dispose(); });
    return url;
  }
  // nav / beacon / strobe lights
  function glowTex(rgb) { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, `rgba(${rgb},1)`); gr.addColorStop(0.25, `rgba(${rgb},.6)`); gr.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); }
  const GLOW = { red: glowTex('255,40,30'), green: glowTex('40,255,90'), white: glowTex('255,255,255') };
  const lightSprites = [];
  function addLights(group, meta) {
    const mk = (tex, x, y, z, kind) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: false, transparent: true })); s.position.set(x, y, z); s.scale.setScalar(0.022); s.userData.kind = kind; s.renderOrder = 10; group.add(s); lightSprites.push(s); return s; };
    const [tx, ty, tz] = meta.tip;
    mk(GLOW.green, tx, ty, tz, 'nav'); mk(GLOW.red, -tx, ty, tz, 'nav');
    mk(GLOW.white, tx, ty, tz + 0.3, 'strobe'); mk(GLOW.white, -tx, ty, tz + 0.3, 'strobe');
    mk(GLOW.red, 0, meta.y0 + meta.R * 1.02, -meta.len * 0.05, 'beacon'); mk(GLOW.red, 0, meta.y0 - meta.R * 1.02, meta.len * 0.05, 'beacon');
    mk(GLOW.white, 0, meta.y0 + meta.R * 0.3, meta.len * 0.5, 'nav');
  }
  let lightsOn = true; function lightsGroupVisible(v) { lightsOn = v; }

  // ---------------- procedural landing gear (nose + mains: struts, wheels, doors) with extend/retract ----------------
  const gearMetal = new THREE.MeshStandardMaterial({ color: 0xa6a9ae, metalness: 0.85, roughness: 0.32 });
  const gearTyre = new THREE.MeshStandardMaterial({ color: 0x151517, metalness: 0, roughness: 0.92 });
  const gearHub = new THREE.MeshStandardMaterial({ color: 0xc9cbcf, metalness: 0.6, roughness: 0.4 });
  const gearDoor = new THREE.MeshStandardMaterial({ color: 0xdedfe1, metalness: 0.1, roughness: 0.55, side: THREE.DoubleSide });
  function beam(a, b, rad, mat) { if (!Number.isFinite(rad) || rad <= 0) rad = 0.08; const d = b.clone().sub(a), L2 = Number.isFinite(d.length()) ? d.length() : 0.01; const m = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad, L2, 10), mat); m.position.copy(a).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); return m; }
  function wheel(r, w) { if (!Number.isFinite(r) || r <= 0) r = 0.5; if (!Number.isFinite(w) || w <= 0) w = 0.35; const g = new THREE.Group(); const t = new THREE.Mesh(new THREE.CylinderGeometry(r, r, w, 22), gearTyre); t.rotation.z = Math.PI / 2; g.add(t); const h = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.55, r * 0.55, w * 1.04, 16), gearHub); h.rotation.z = Math.PI / 2; g.add(h); return g; }
  function buildGear(meta, key) {
    if (key === 'heli') return null;
    const L2 = meta.len, R = meta.R, y0 = meta.y0, wide = R > 2.4, small = L2 < 20;
    const belly = y0 - R, wr = THREE.MathUtils.clamp(R * 0.27, 0.22, 0.68), ground = Math.min(belly - R * 0.75, -R * 0.22) , clear = -ground;
    const root = new THREE.Group(); root.name = 'gear'; const legs = [];
    const mkLeg = (x, z, topY, nose) => {
      const piv = new THREE.Group(); piv.position.set(x, topY, z); root.add(piv);
      const len = topY - (ground + wr); const ww = wr * 0.62;
      piv.add(beam(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -len, 0), wr * (nose ? 0.16 : 0.22), gearMetal));
      piv.add(beam(new THREE.Vector3(0, -len * 0.25, 0), new THREE.Vector3(0, -len * 0.7, nose ? wr * 1.4 : -wr * 1.6), wr * 0.08, gearMetal)); // drag brace
      const axY = -len;
      if (nose || !wide) { for (const s of [-1, 1]) { const w = wheel(wr * (nose ? 0.8 : 1), ww); w.position.set(s * (ww * 0.62 + wr * 0.12), axY + (nose ? wr * 0.2 : 0), 0); piv.add(w); } piv.add(beam(new THREE.Vector3(-ww, axY, 0), new THREE.Vector3(ww, axY, 0), wr * 0.1, gearMetal)); }
      else { const bog = new THREE.Group(); bog.position.y = axY; piv.add(bog); bog.add(beam(new THREE.Vector3(0, 0, -wr * 1.25), new THREE.Vector3(0, 0, wr * 1.25), wr * 0.13, gearMetal)); for (const zz of [-1.15, 1.15]) for (const s of [-1, 1]) { const w = wheel(wr, ww); w.position.set(s * (ww * 0.62 + wr * 0.12), 0, zz * wr); bog.add(w); } }
      // doors hinged along the fuselage, swing open with the leg
      const dw = nose ? R * 0.28 : R * 0.42, dl = nose ? wr * 3.2 : wr * 3.6; const doors = [];
      for (const s of nose ? [-1, 1] : [x > 0 ? -1 : 1]) { const hg = new THREE.Group(); hg.position.set(x + s * dw * (nose ? 0.55 : 0.1), topY, z); const d = new THREE.Mesh(new THREE.PlaneGeometry(dw, dl), gearDoor); d.rotation.x = Math.PI / 2; d.position.x = s * dw * 0.5; hg.add(d); root.add(hg); doors.push([hg, s]); }
      legs.push({ piv, nose, side: Math.sign(x), doors });
    };
    mkLeg(0, -L2 * 0.5 + L2 * (small ? 0.16 : 0.13), belly + R * 0.12, true);
    const mx = wide ? R * 1.05 : R * (small ? 0.75 : 0.92), mz = L2 * (small ? 0.04 : 0.06), mTop = y0 - R * 0.5;
    mkLeg(mx, mz, mTop, false); mkLeg(-mx, mz, mTop, false);
    if (meta.len > 68 && wide) { mkLeg(R * 0.45, mz + wr * 3, belly + R * 0.1, false); mkLeg(-R * 0.45, mz + wr * 3, belly + R * 0.1, false); } // 747/A380 body gear
    root.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.renderOrder = 10; } });
    for (const l of legs) try { mergeStatic(l.piv); } catch (e) {} // d14: each leg's struts/wheels/bogie move as one, so draw them as 2 meshes instead of ~10
    return { root, clear, set(g) {
      root.visible = g > 0.02; const e = 1 - g, ease = e * e * (3 - 2 * e);
      for (const l of legs) {
        if (l.nose) l.piv.rotation.x = ease * Math.PI * 0.5; else l.piv.rotation.z = -l.side * ease * Math.PI * 0.5;
        const op = Math.min(1, g * 3) * Math.PI * 0.47; for (const [hg, s] of l.doors) hg.rotation.z = -s * op;
      }
    } };
  }
  // ground elevation under any aircraft (DEM, pinned by the airport flats); refreshed every few seconds
  async function groundEst(r, x, z) {
    const [la, lo] = [origin.lat - z / (D2R * RE), origin.lon + x / (D2R * RE * Math.cos(origin.lat * D2R))]; const zz = 12;
    const fx = lon2x(lo, zz), fy = lat2y(la, zz); const d = await dem(zz, Math.floor(fx), Math.floor(fy));
    r.terrH = flatY(x, z, demAt(d, fx - Math.floor(fx), fy - Math.floor(fy)));
  }
  // ---------------- landing model ----------------
  // Live: position, track, ground speed, baro altitude, vertical rate and the on-ground flag from ADS-B.
  // Interpolated: in the last ~300 m above the runway the height is blended onto a 3° glide path to the OSM
  // runway's aiming point, with a flare, a centreline snap and runway-aligned heading during rollout.
  function findRunway(r, p) {
    const trk = (r.o.track || 0) * D2R; const fwd = [Math.sin(trk), -Math.cos(trk)]; let best = null, bs = 1e9;
    for (const w of RWYS) for (const [A, B] of [[w.a, w.b], [w.b, w.a]]) {
      const ux = (B[0] - A[0]) / w.len, uz = (B[1] - A[1]) / w.len; const dot = ux * fwd[0] + uz * fwd[1]; if (dot < 0.93) continue;
      const along = (p.x - A[0]) * ux + (p.z - A[1]) * uz, cross = (p.x - A[0]) * -uz + (p.z - A[1]) * ux;
      if (along < -18000 || along > w.len + 200 || Math.abs(cross) > 120 + Math.max(0, -along) * 0.08) continue;
      const sc = Math.abs(cross) + Math.max(0, -along) * 0.02; if (sc < bs) { bs = sc; best = { w, A, ux, uz }; }
    }
    return best;
  }
  function landingModel(r, p, alt, now) {
    const o = r.o; const gnd = r.terrH != null ? r.terrH : 0; const agl = alt - gnd;
    if (!r.lt || now - r.lt > 1500) { r.lt = now;
      // d17: never fly a departure down a glide path. Airborne, the landing model only engages when descending and (if the route is known)
      // near the feed's destination rather than the origin.
      const rt = o.route, dO = rt && rt.origin ? CTX.hav(o.lat, o.lon, rt.origin.latitude, rt.origin.longitude) : null, dD = rt && rt.destination ? CTX.hav(o.lat, o.lon, rt.destination.latitude, rt.destination.longitude) : null;
      const departing = (o.vr || 0) > 250 || (dO != null && dO < 40000 && (dD == null || dO < dD)) || (r.wasGnd && now - r.wasGnd < 120000 && (o.vr || 0) > -300);
      const arr = o.ground || (!departing && agl < 900 && (o.vr || 0) < 100 && (o.gs || 0) < 230 && (dD == null || dD < 40000));
      r.land = arr && RWYS.length ? findRunway(r, p) : null; }
    const L2 = r.land; if (!L2) { r.flare = 0; return; }
    const { w, A, ux, uz } = L2; const elev = r.groundY != null && Math.abs(r.groundY - w.F.elev) < 30 ? r.groundY : w.F.elev; // d17: real ground under the gear when sampled
    const along = (p.x - A[0]) * ux + (p.z - A[1]) * uz, cross = (p.x - A[0]) * -uz + (p.z - A[1]) * ux;
    const aim = Math.min(380, w.len * 0.18); const toAim = aim - along;
    // glide path with a flare that rounds the last ~12 m into touchdown at the aiming point
    let gh = Math.max(0, toAim) * Math.tan(3 * D2R); const fl = 12; if (gh < fl) gh = fl * Math.pow(gh / fl, 1.7); 
    const liveH = alt - elev; const onRwy = o.ground || along > aim || liveH < 3;
    const w8 = o.ground ? 1 : THREE.MathUtils.smoothstep(300, 60, liveH) ;
    const h = o.ground || (onRwy && along > aim) ? 0 : THREE.MathUtils.lerp(liveH, gh, w8); // on the ground: wheels on the surface, never on the glide slope (take-off rolls used to float)
    const clr = r.gearSys ? r.gearSys.clear : 0; const minY = r.meta ? r.meta.minY : 0;
    if (w8 > 0 || onRwy) p.y = elev + Math.max(0, h) - minY + clr;
    const snap = THREE.MathUtils.smoothstep(-4000, -300, along) * (o.ground || along > -1500 ? 1 : 0.6);
    p.x -= -uz * cross * snap; p.z -= ux * cross * snap;
    r.flare = !onRwy ? THREE.MathUtils.smoothstep(fl, 2, h) : Math.max(0, (r.flare || 0) - 0.02); r.rwyHdg = Math.atan2(ux, -uz) * R2D; r.rwySnap = snap;
  }

  // ---------------- aircraft instances ----------------
  const planes = new Map(); // hex -> {group, o, meta, off, pos}
  // d14: collapse each aircraft's ~35 static meshes into one draw per material (the profile showed ~500 of ORD's ~1,050 draw
  // calls, doubled again by the shadow pass, were aircraft sub-meshes). Mirrored or skinned/morphing parts are left alone.
  const mergeTmp = new THREE.Matrix4();
  function mergeStatic(root) {
    root.updateMatrixWorld(true); const inv = new THREE.Matrix4().copy(root.matrixWorld).invert(); const groups = new Map();
    root.traverse((m) => { if (!m.isMesh || m.isSkinnedMesh || m.isInstancedMesh || Array.isArray(m.material) || !m.visible) return; const g = m.geometry; if (!g || Object.keys(g.morphAttributes || {}).length) return;
      mergeTmp.multiplyMatrices(inv, m.matrixWorld); if (mergeTmp.determinant() <= 0) return;
      const M = m.material; // paint() gives every mesh its own (identical) material; group by what the material actually is
      const ms = M.onBeforeCompile && !M.userData.toRoot ? M.uuid : [M.type, M.map ? M.map.uuid : '', M.color ? M.color.getHex() : '', M.roughness, M.metalness, M.transparent, M.opacity, M.side, M.clearcoat, M.envMapIntensity, M.userData.toRoot ? 'P' : '', M.emissive ? M.emissive.getHex() : ''].join(':');
      const k = ms + '|' + Object.keys(g.attributes).sort().join(',') + (g.index ? '|i' : '|n') + '|' + m.renderOrder + '|' + m.castShadow + '|' + m.receiveShadow;
      if (!groups.has(k)) groups.set(k, []); groups.get(k).push(m); });
    let before = 0, after = 0;
    for (const list of groups.values()) { before += list.length; if (list.length < 2) { after += list.length; continue; }
      const geos = list.map((m) => { const g = m.geometry.clone(); g.applyMatrix4(mergeTmp.multiplyMatrices(inv, m.matrixWorld)); for (const a of Object.keys(g.attributes)) if (g.attributes[a].isInterleavedBufferAttribute) g.setAttribute(a, g.attributes[a].clone()); return g; });
      let mg = null; try { mg = mergeGeometries(geos, false); } catch (e) { mg = null; } geos.forEach((g) => g.dispose());
      if (!mg) { after += list.length; continue; }
      const mat = list[0].material; if (mat.userData.toRoot) mat.userData.toRoot.value = new THREE.Matrix4(); // merged geometry already lives in the aircraft root frame
      const mm = new THREE.Mesh(mg, mat); mm.castShadow = list[0].castShadow; mm.receiveShadow = list[0].receiveShadow; mm.renderOrder = list[0].renderOrder; mm.name = 'merged';
      root.add(mm); for (const m of list) { m.parent && m.parent.remove(m); if (m.material !== mat) m.material.dispose(); } after++; }
    return [before, after];
  }
  async function makePlane(o) {
    const key = modelForType(o.t, o.cat);
    const rec = { o, group: new THREE.Group(), ready: false, off: new THREE.Vector3(), pos: new THREE.Vector3(), lastFix: o.tfix, key, bank: 0, lastTrack: o.track || 0, lastT: performance.now(), trail: [] };
    rec.group.rotation.order = 'YXZ'; rec.group.name = 'plane'; scene.add(rec.group); planes.set(o.hex, rec);
    try {
      const tpl = await loadModel(key);
      if (!planes.has(o.hex)) return rec;
      const inst = tpl.holder.clone(true);
      // per-type length adjustment (e.g. A321 on the A320 model)
      const tl = TYPE_LEN[o.t]; const k = tl ? tl / tpl.spec.len : 1;
      inst.scale.multiplyScalar(k);
      const meta = { ...tpl.meta, len: tpl.meta.len * k, y0: tpl.meta.y0 * k, R: tpl.meta.R * k, minY: tpl.meta.minY * k, fin: tpl.meta.fin.map((v) => v * k), tip: tpl.meta.tip.map((v) => v * k), nac: tpl.meta.nac && tpl.meta.nac.map((v) => v * k), span: tpl.meta.span * k };
      rec.group.add(inst);
      inst.updateMatrixWorld(true);
      const lv = { ...CTX.liveryFor(o), reg: o.r }; rec.livery = lv;
      if (!(tpl.spec.keepLivery && tpl.spec.keepLivery.test(o.flight || ''))) paint(inst, { ...meta, y0: tpl.meta.y0 * k, R: tpl.meta.R * k, len: tpl.meta.len * k }, lv);
      addLights(rec.group, meta);
      inst.traverse((m) => { if (m.isMesh) m.renderOrder = 10; });
      try { rec.merge = mergeStatic(inst); } catch (e) { console.warn('merge', key, e); }
      rec.inst = inst; const gs0 = buildGear(meta, key); if (gs0) { rec.gearSys = gs0; rec.group.add(gs0.root); rec.gearV = o.ground || (o.alt || 0) < 3000 ? 1 : 0; gs0.set(rec.gearV); }
      rec.meta = meta; rec.ready = true; rec.model = tpl.spec;
    } catch (e) { console.warn('model', key, e); rec.failed = true; }
    return rec;
  }
  function removePlane(hex) { const r = planes.get(hex); if (!r) return; scene.remove(r.group); r.group.traverse((m) => { if (m.isMesh && m.material) m.material.dispose(); if (m.isSprite) { const i = lightSprites.indexOf(m); if (i >= 0) lightSprites.splice(i, 1); } }); planes.delete(hex); const tg = tags.get(hex); if (tg) { tg.remove(); tags.delete(hex); } }
  const tmpV = new THREE.Vector3();
  function placePlane(r, dt, now) {
    const o = r.o; const [lon, lat] = C3D.scene === 'ocean' && r === tgt ? [origin.lon, origin.lat] : CTX.predict(o, Date.now());
    // d17: one vertical datum (MSL via EGM96). ADS-B geometric altitude is ellipsoidal (minus geoid N); barometric altitude is pressure altitude,
    // often 100+ ft off true, so when a record arrives without geometric altitude we use baro + this aircraft's filtered (geo - baro) offset
    // instead of switching sources (that switch was the sudden ~100 ft step).
    let alt;
    if (!o.ground) { const gN = geoidN(lat, lon); if (o.altGeom != null && typeof o.alt === 'number' && r.bgFix !== o.tfix) { r.bgFix = o.tfix; const d0 = o.altGeom * FT - gN - o.alt * FT; r.bgOff = r.bgOff == null ? d0 : r.bgOff + (d0 - r.bgOff) * 0.15; }
      alt = o.altGeom != null ? o.altGeom * FT - gN : o.alt * FT + (r.bgOff || 0); } else alt = o.alt * FT;
    if (o.ground) r.wasGnd = now;
    if (C3D.scene === 'ocean' && r === tgt) alt = 620;
    const p = toLocal(lat, lon, alt, tmpV.clone());
    if (o.ground || alt < 30 || (r.groundY != null && alt < r.groundY + 300)) {
      const close = (o.ground || (r.groundY != null && alt < r.groundY + 60)) && (r === tgt || p.distanceToSquared(camera.position) < 3000 * 3000); // d17: sample the surface under the gear 4x/s near the ground (aircraft near the camera)
      if (!r.gt || now - r.gt > (close ? 250 : 1000)) { r.gt = now; const gy = groundAt(p.x, p.z, false, true); // d17: filtered surface under the gear; rejected samples (roof/jet bridge) keep the last good one
        if (gy != null) { r.groundRaw = gy; if (r.groundY == null || Math.abs(gy - r.groundY) > 40) r.groundY = gy; } else if (r.groundY == null && o.ground && WT.tiles && WT.tiles.size) r.groundY = r.groundRaw = 0; }
      if (r.groundRaw != null && r.groundY != null) r.groundY += (r.groundRaw - r.groundY) * Math.min(1, dt * 3); // ~0.3 s low-pass: tiles refining under a taxiing aircraft never jump it
      if (o.ground) p.y = (r.groundY != null ? r.groundY : 0) - (r.meta ? r.meta.minY : 0) + (r.gearSys ? r.gearSys.clear * (r.gearV || 0) : 0);
    }
    if (C3D.scene === 'land') {
      if (!r.tt || now - r.tt > 4000) { r.tt = now; groundEst(r, p.x, p.z).catch(() => {}); }
      if (alt - (r.terrH || 0) < 1500 || o.ground) landingModel(r, p, alt, now); else { r.land = null; r.flare = 0; }
      // gear: down on the ground, on approach (low and not climbing hard) or whenever the landing model is active
      const agl = alt - (r.terrH || 0); const want = o.ground || r.land || (agl < 700 && (o.vr || 0) < 600) || (agl < 250) ? 1 : 0;
      if (!o.ground && r.terrH != null) p.y = Math.max(p.y, r.terrH - (r.meta ? r.meta.minY : 0) + (r.gearSys ? r.gearSys.clear * (r.gearV || 0) : 0));
      if (r.gearSys) { r.gearV = THREE.MathUtils.clamp((r.gearV || 0) + Math.sign(want - (r.gearV || 0)) * dt / 7, 0, 1); r.gearSys.set(r.gearV); }
    }
    { // d17: no vertical steps. A height change faster than the reported climb/descent rate allows is a source/phase switch, not motion:
      // it is absorbed into an offset that bleeds off over ~1 s (no lag on real climbs/descents), and wheels never go below the sampled surface
      if (r.yRaw != null) { const dyR = p.y - r.yRaw, lim = Math.abs((o.vr || 0) * 0.00508) * dt * 1.5 + 0.5; if (Math.abs(dyR) > lim && Math.abs(dyR) < 400) r.yOff = (r.yOff || 0) - (dyR - Math.sign(dyR) * lim); }
      r.yRaw = p.y; r.yOff = (r.yOff || 0) * Math.exp(-dt / (o.ground ? 0.35 : 1.1)); p.y += r.yOff;
      if (r.groundY != null && C3D.scene === 'land' && (o.ground || r.land)) p.y = Math.max(p.y, r.groundY - (r.meta ? r.meta.minY : 0) + (r.gearSys ? r.gearSys.clear * (r.gearV || 0) : 0)); }
    if (r.lastFix !== o.tfix) { r.off.add(r.pos.clone().sub(p)); r.lastFix = o.tfix; if (r.off.length() > 4000) r.off.set(0, 0, 0); }
    r.off.multiplyScalar(Math.exp(-dt / 1.4));
    r.pos.copy(p).add(r.off);
    { // d17: never drift backwards along the track: if a correction would pull the aircraft back, hold position until the live fix catches up
      const tr = (o.track || 0) * D2R, fx = Math.sin(tr), fz = -Math.cos(tr);
      if (r.prevP && (o.gs || 0) > 15 && r.off.lengthSq() < 4000 * 4000) { const back = (r.pos.x - r.prevP.x) * fx + (r.pos.z - r.prevP.z) * fz;
        if (back < 0) { r.pos.x -= back * fx; r.pos.z -= back * fz; r.off.x -= back * fx; r.off.z -= back * fz; } }
      (r.prevP || (r.prevP = new THREE.Vector3())).copy(r.pos); }
    if (C3D.scene === 'ocean' && r === tgt) r.pos.set(0, 620, 0);
    r.group.position.copy(r.pos);
    // attitude: heading from track, pitch from vertical rate, bank from turn rate
    const trk = o.track || 0; let dTrk = ((trk - r.lastTrack + 540) % 360) - 180; const tdt = Math.max(0.05, (now - r.lastT) / 1000);
    if (Math.abs(dTrk) > 0.01) { r.turn = THREE.MathUtils.clamp(dTrk / tdt, -6, 6); r.lastTrack = trk; r.lastT = now; } else if (now - r.lastT > 8000) r.turn = 0;
    const gs = Math.max(30, o.gs || 0) * KT;
    const targetBank = o.ground ? 0 : THREE.MathUtils.clamp(Math.atan(gs * (r.turn || 0) * D2R / 9.81), -0.5, 0.5);
    r.bank += (targetBank - r.bank) * Math.min(1, dt * 0.8);
    const hTrg = r.land && r.rwySnap > 0.5 ? r.rwyHdg : trk;
    r.heading = r.heading == null ? hTrg : r.heading + ((((hTrg - r.heading + 540) % 360) - 180)) * Math.min(1, dt * 1.5);
    let pitch = o.ground ? 0 : THREE.MathUtils.clamp(Math.atan2((o.vr || 0) * FT / 60, gs), -0.2, 0.25) + 0.035;
    if (r.land) { pitch = THREE.MathUtils.lerp(o.ground ? 0 : 0.035, 0.1, r.flare || 0); }
    r.pitchS = r.pitchS == null ? pitch : r.pitchS + (pitch - r.pitchS) * Math.min(1, dt * 1.2); pitch = r.pitchS;
    r.group.rotation.set(pitch, -r.heading * D2R, -r.bank);
  }

  // ---------------- d18: far-aircraft impostors ----------------
  // Beyond ~3 km (governor shrinks it) an aircraft is a few pixels: its full model (tens of draws: merged body, gear, lights,
  // livery parts, shadow pass) is swapped for one shared instanced airliner silhouette - all far aircraft are 1 draw.
  const IMP = { im: null, n: 0, max: 96, D: 3000, m4: new THREE.Matrix4(), q: new THREE.Quaternion(), v: new THREE.Vector3(), s: new THREE.Vector3(), col: new THREE.Color() };
  function impInit() { if (IMP.im) return IMP.im; const P = [];
    P.push(new THREE.CylinderGeometry(0.055, 0.055, 0.78, 10, 1).rotateX(Math.PI / 2)); P.push(new THREE.SphereGeometry(0.055, 10, 6).scale(1, 1, 1.9).translate(0, 0, -0.39));
    P.push(new THREE.ConeGeometry(0.055, 0.22, 10).rotateX(Math.PI / 2).translate(0, 0.012, 0.5)); // tail cone (+z = tail, as in the models)
    const wing = new THREE.BufferGeometry(); wing.setAttribute('position', new THREE.Float32BufferAttribute([0, -0.02, -0.08, 0.5, 0.0, 0.14, 0.5, 0.0, 0.2, 0, -0.02, -0.08, 0.5, 0.0, 0.2, 0, -0.02, 0.12, 0, -0.02, -0.08, -0.5, 0.0, 0.2, -0.5, 0.0, 0.14, 0, -0.02, -0.08, 0, -0.02, 0.12, -0.5, 0.0, 0.2], 3)); wing.computeVertexNormals(); P.push(wing);
    const hs = new THREE.BufferGeometry(); hs.setAttribute('position', new THREE.Float32BufferAttribute([0, 0.03, 0.4, 0.17, 0.035, 0.53, 0.17, 0.035, 0.57, 0, 0.03, 0.4, 0.17, 0.035, 0.57, 0, 0.03, 0.58, 0, 0.03, 0.4, -0.17, 0.035, 0.57, -0.17, 0.035, 0.53, 0, 0.03, 0.4, 0, 0.03, 0.58, -0.17, 0.035, 0.57], 3)); hs.computeVertexNormals(); P.push(hs);
    const fin = new THREE.BufferGeometry(); fin.setAttribute('position', new THREE.Float32BufferAttribute([0, 0.05, 0.36, 0, 0.21, 0.55, 0, 0.21, 0.6, 0, 0.05, 0.36, 0, 0.21, 0.6, 0, 0.05, 0.6], 3)); fin.computeVertexNormals(); P.push(fin);
    P.push(new THREE.CylinderGeometry(0.022, 0.02, 0.1, 8).rotateX(Math.PI / 2).translate(0.17, -0.06, -0.02)); P.push(new THREE.CylinderGeometry(0.022, 0.02, 0.1, 8).rotateX(Math.PI / 2).translate(-0.17, -0.06, -0.02));
    const geo = mergeGeometries(P.map((g) => (g.index ? g.toNonIndexed() : g)).map((g) => { for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k); return g; }), false);
    const mat = curved(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.45, metalness: 0.1, side: THREE.DoubleSide }));
    IMP.im = new THREE.InstancedMesh(geo, mat, IMP.max); IMP.im.count = 0; IMP.im.frustumCulled = false; IMP.im.castShadow = false; IMP.im.receiveShadow = false; IMP.im.name = 'aircraft-impostors';
    IMP.im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(IMP.max * 3), 3); scene.add(IMP.im); return IMP.im; }
  function impUpdate() { const day = L.sunDir.y > -0.04, D = IMP.D * GOV.k.imp, c = camera.position; let n = 0; const ckp = !!CP.g;
    for (const r of planes.values()) { if (!r.group) continue; let far = false;
      if (day && r.ready && r.meta && r !== tgt && n < IMP.max) { const p = r.group.position; far = (p.x - c.x) ** 2 + (p.y - c.y) ** 2 + (p.z - c.z) ** 2 > D * D; }
      if (far) { const im = impInit(), m = r.meta, len = m.len || 40, span = m.span || len; let y0 = m.y0 != null && Math.abs(m.y0) < len * 0.3 ? m.y0 : len * 0.08;
        IMP.v.set(0, y0, 0).applyQuaternion(r.group.quaternion).add(r.group.position); IMP.s.set(span, len, len); IMP.m4.compose(IMP.v, r.group.quaternion, IMP.s); im.setMatrixAt(n, IMP.m4);
        IMP.col.setRGB(0.92, 0.93, 0.95); im.setColorAt(n, IMP.col); n++; }
      if (r.group.visible === far) { r.group.visible = !far; if (r.ta && r.ta.g) r.ta.g.visible = !far; }
      if (!far && r.ready) { const p = r.group.position, sh = r === tgt || (p.x - c.x) ** 2 + (p.z - c.z) ** 2 < 900 * 900; // d18: only nearby aircraft draw into the shadow map
        if (r.shOn !== sh) { r.shOn = sh; r.group.traverse((m) => { if (m.isMesh) { if (m.userData.cs == null) m.userData.cs = m.castShadow; m.castShadow = sh && m.userData.cs; } }); renderer.shadowMap.needsUpdate = true; } } }
    if (IMP.im) { IMP.im.count = n; IMP.im.visible = n > 0 && !ckp; IMP.im.instanceMatrix.needsUpdate = true; if (IMP.im.instanceColor) IMP.im.instanceColor.needsUpdate = true; } IMP.n = n; }
  // d18: standard depth buffer - the near plane follows the camera (cockpit 0.15 m, chase cam a quarter of the way to the
  // aircraft, high views half the height above ground) so 24-bit depth keeps cm precision nearby and < 1 m at many km
  function depthRange() { if (LOGZ) return; let n;
    if (CP.g) n = 0.12; else { const c = camera.position, gy = GD.gy != null ? GD.gy : controls.target.y - 30, agl = Math.max(1, c.y - gy); const dT = c.distanceTo(controls.target);
      n = Math.max(0.3, Math.min(dT * 0.25, agl * 0.5, 400)); if (tgt && tgt.group) n = Math.min(n, Math.max(0.3, c.distanceTo(tgt.group.position) - (tgt.meta ? tgt.meta.len : 60))); }
    if (Math.abs(n - camera.near) > camera.near * 0.08) { camera.near = n; camera.updateProjectionMatrix(); } }

  // ---------------- contrails ----------------
  const trailMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uSunCol: { value: new THREE.Color(1, 1, 1) }, uScale: { value: 600 } },
    vertexShader: `#include <common>
      #include <logdepthbuf_pars_vertex>
      attribute float aAge; varying float vA; uniform float uScale; void main(){ vec4 mv = modelViewMatrix * vec4(position,1.); vA = aAge; gl_PointSize = (6. + aAge*90.) * uScale / -mv.z; gl_Position = projectionMatrix * mv;
      #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `#include <common>
      #include <logdepthbuf_pars_fragment>
      uniform vec3 uSunCol; varying float vA; void main(){
      #include <logdepthbuf_fragment>
      vec2 d = gl_PointCoord - .5; float r = dot(d,d)*4.; if (r > 1.) discard; float a = (1.-r) * (1.-vA) * 0.22 * smoothstep(0., .06, vA); gl_FragColor = vec4(mix(vec3(1.), uSunCol, .35), a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`,
  });
  const TRAIL_N = 360; const trailGeo = new THREE.BufferGeometry();
  trailGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TRAIL_N * 2 * 3), 3)); trailGeo.setAttribute('aAge', new THREE.BufferAttribute(new Float32Array(TRAIL_N * 2), 1));
  const trailPts = new THREE.Points(trailGeo, trailMat); trailPts.frustumCulled = false; trailPts.renderOrder = 4; scene.add(trailPts);
  const trailHist = []; let trailT = 0;
  function updateTrail(now) {
    const r = tgt; const on = Q.contrail && r && r.ready && r.o.alt > 26000 && C3D.scene === 'land';
    trailPts.visible = !!on; if (!on) { trailHist.length = 0; return; }
    if (now - trailT > 70) {
      trailT = now; const m = r.meta; const ex = m.span * 0.17;
      const a = new THREE.Vector3(ex, m.y0 - m.R * 0.6, m.len * 0.1).applyMatrix4(r.group.matrixWorld), b = new THREE.Vector3(-ex, m.y0 - m.R * 0.6, m.len * 0.1).applyMatrix4(r.group.matrixWorld);
      trailHist.unshift([a, b, now]); if (trailHist.length > TRAIL_N) trailHist.pop();
    }
    const P = trailGeo.attributes.position.array, A = trailGeo.attributes.aAge.array;
    for (let i = 0; i < TRAIL_N; i++) {
      const h = trailHist[i];
      for (let s = 0; s < 2; s++) { const j = i * 2 + s; if (h) { P[j * 3] = h[s].x; P[j * 3 + 1] = h[s].y + i * 0.2; P[j * 3 + 2] = h[s].z; A[j] = Math.min(1, (now - h[2]) / 25000); } else { A[j] = 1; } }
    }
    trailGeo.attributes.position.needsUpdate = true; trailGeo.attributes.aAge.needsUpdate = true;
    trailMat.uniforms.uScale.value = renderer.domElement.height / (2 * Math.tan(camera.fov * D2R / 2)) * 0.04;
    trailMat.uniforms.uSunCol.value.copy(sun.color);
  }

  // ---------------- ocean scene: web-ocean (WebGPU) or WebGL fallback ----------------
  let oceanState = 'off'; // off | loading | ready | failed
  const woShots = new Map(); let captureReq = null;
  async function captureComposite() {
    let ocean = null;
    if (C3D.scene === 'ocean' && oceanState === 'ready') { const id = Date.now(); ocean = await new Promise((res) => { woShots.set(id, res); oceanPost({ type: 'wo-shot', id }); setTimeout(() => res({ err: 'timeout' }), 6000); }); }
    const tc = await new Promise((res) => { captureReq = res; setTimeout(() => res(null), 3000); });
    if (!tc) return { err: 'no frame', ocean };
    const c = document.createElement('canvas'); c.width = tc.width; c.height = tc.height; const g = c.getContext('2d');
    if (ocean && ocean.url) { const im = new Image(); await new Promise((ok) => { im.onload = ok; im.onerror = ok; im.src = ocean.url; }); g.drawImage(im, 0, 0, c.width, c.height); }
    else { g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height); }
    g.drawImage(tc, 0, 0);
    return { url: c.toDataURL('image/jpeg', 0.9), ocean: ocean ? { avg: ocean.avg, w: ocean.w, h: ocean.h, err: ocean.err, frame: ocean.frame } : null, oceanState };
  }
  function oceanPost(m) { if (oceanState === 'ready' || oceanState === 'loading') try { iframe.contentWindow.postMessage(m, '*'); } catch (e) { /* */ } }
  addEventListener('message', (e) => {
    if (e.source !== iframe.contentWindow) return;
    if (e.data && e.data.type === 'wo-ready') { oceanState = 'ready'; oceanPost({ type: 'wo-scale', v: Q.oceanScale }); oceanPost({ type: 'wo-params', p: { turbidity: 2.3, windSpeed: 15.5, fetchKm: 700, choppy: 1.65, swellHs: 3.6, swellLength: 230, swellSpread: 36, foam: 2.1, sss: 1.9, clouds: 0.5, veil: 0.12, haze: 2.0 } }); /* d13: much bigger sea (≈ Beaufort 7, 3.6 m swell) */ applyLight(tgt ? tgt.heading || 0 : 0); updateSceneVis(); }
    if (e.data && e.data.type === 'wo-shot') { const r = woShots.get(e.data.id); if (r) { woShots.delete(e.data.id); r(e.data); } }
    if (e.data && e.data.type === 'wo-fail') { oceanState = 'failed'; updateSceneVis(); CTX.toast('WebGPU ocean unavailable here — using the WebGL ocean.'); }
  });
  function startOcean() {
    if (oceanState !== 'off') return;
    if (!navigator.gpu || typeof WEB_OCEAN_HTML !== 'string' || CTX.store.get('ocean', 'auto') === 'webgl') { oceanState = 'failed'; return; }
    oceanState = 'loading';
    iframe.srcdoc = WEB_OCEAN_HTML.replace('<head>', '<head><script>window.WO_EMBED=1<\/script><style>#hud .help{display:none!important}#hud{left:auto!important;right:16px!important;top:auto!important;bottom:16px!important}#fps{font:600 15px -apple-system,BlinkMacSystemFont,"SF Pro Text",system-ui,sans-serif!important;color:#fff!important;background:rgba(12,12,14,.78)!important;padding:7px 12px!important;border-radius:12px!important;letter-spacing:0!important;opacity:1!important;-webkit-backdrop-filter:blur(12px);backdrop-filter:blur(12px)}</style>');
    const my = ++oceanGen;
    setTimeout(() => { if (my === oceanGen && oceanState === 'loading') { oceanState = 'failed'; updateSceneVis(); } }, 15000);
  }
  let oceanGen = 0;
  // free the WebGPU device when the ocean isn't on screen (phones can't afford two GPU contexts)
  function stopOcean() { if (oceanState === 'off') return; oceanGen++; oceanState = 'off'; try { iframe.removeAttribute('srcdoc'); iframe.src = 'about:blank'; } catch (e) { /* */ } updateSceneVis(); }
  // WebGL fallback ocean
  const waterNormals = new THREE.TextureLoader().load('https://cdn.jsdelivr.net/npm/three@0.170.0/examples/textures/waternormals.jpg', (t) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; });
  const oceanMat = new THREE.ShaderMaterial({
    uniforms: { uN: { value: waterNormals }, uT: { value: 0 }, uOff: { value: new THREE.Vector2() }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color(1, 1, 1) },
      uSkyH: { value: new THREE.Color(0.7, 0.75, 0.82) }, uSkyZ: { value: new THREE.Color(0.2, 0.4, 0.8) }, uDeep: { value: new THREE.Color(0x02303c) }, uShallow: { value: new THREE.Color(0x13a6ad) },
      uFog: { value: new THREE.Color(0.7, 0.75, 0.82) }, uFogD: { value: 1.6e-5 }, uDay: { value: 1 }, uWave: { value: 1.7 } },
    vertexShader: `varying vec3 vW; varying float vD;
      #include <common>
      #include <logdepthbuf_pars_vertex>
      void main(){ vec4 w = modelMatrix * vec4(position,1.0); vec2 d2 = w.xz - cameraPosition.xz; float d = length(d2); w.y -= d*d/(2.0*6371000.0); vW = w.xyz; vD = d;
        gl_Position = projectionMatrix * viewMatrix * w;
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `uniform sampler2D uN; uniform float uT; uniform vec2 uOff; uniform vec3 uSunDir, uSunCol, uSkyH, uSkyZ, uDeep, uShallow, uFog; uniform float uFogD, uDay, uWave; varying vec3 vW; varying float vD;
      #include <common>
      #include <logdepthbuf_pars_fragment>
      vec2 nm(vec2 uv){ return texture2D(uN, uv).rg * 2.0 - 1.0; }
      void main(){
        #include <logdepthbuf_fragment>
        vec2 p = vW.xz + uOff;
        vec2 a = nm(p / 210.0 + uT * vec2(0.011, 0.007)) + 0.6 * nm(p / 53.0 - uT * vec2(0.017, 0.023)) + 0.9 * nm(p / 1300.0 + uT * vec2(0.002, -0.003)) + 0.35 * nm(p / 13.0 + uT * vec2(0.05, 0.03));
        float near = 1.0 - smoothstep(300.0, 3000.0, vD); a += near * 0.28 * nm(p / 3.7 - uT * vec2(0.09, 0.06)); // fine capillary ripples close up
        float flat_ = clamp(vD / 45000.0, 0.0, 0.9);
        vec3 n = normalize(mix(vec3(a.x * uWave, 2.6, a.y * uWave), vec3(0.0, 1.0, 0.0), flat_));
        vec3 V = normalize(cameraPosition - vW);
        float nv = max(dot(n, V), 0.0);
        float fres = 0.02 + 0.98 * pow(1.0 - nv, 5.0);
        vec3 R = reflect(-V, n); R.y = abs(R.y);
        vec3 sky = mix(uSkyH, uSkyZ, pow(clamp(R.y, 0.0, 1.0), 0.45));
        float sunUp = clamp(uSunDir.y * 3.0 + 0.15, 0.05, 1.0);
        vec3 water = mix(uDeep, uShallow, 0.25 + 0.75 * pow(nv, 2.5)) * (0.25 + 0.95 * sunUp * uDay);
        float scat = pow(dot(V, -vec3(uSunDir.x, 0.0, uSunDir.z)) * 0.5 + 0.5, 4.0) * max(n.y - 0.9, 0.0) * 6.0;
        water += uShallow * scat * 0.25 * uDay;
        float rs = max(dot(R, uSunDir), 0.0);
        vec3 spec = uSunCol * (pow(rs, 900.0) * 14.0 + pow(rs, 90.0) * 0.6 + pow(rs, 12.0) * 0.06);
        float patchy = smoothstep(0.55, 0.8, texture2D(uN, p / 4100.0 + uT * 0.0015).b); // whitecap patches driven by wave groups
        float foam = (smoothstep(0.55, 0.9, length(a) * 0.5) * (0.35 + 0.65 * patchy)) * (1.0 - flat_) * 0.55;
        water += vec3(0.05, 0.42, 0.38) * max(a.x + a.y, 0.0) * 0.05 * uDay * (1.0 - flat_); // turquoise light through crests
        vec3 col = mix(water, sky, fres) + spec; col = mix(col, vec3(0.93, 0.95, 0.97) * (0.4 + 0.6 * sunUp * uDay), clamp(foam, 0.0, 0.85));
        float f = 1.0 - exp(-pow(uFogD * vD, 2.0));
        col = mix(col, uFog, f);
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  const glOcean = new THREE.Mesh(new THREE.CircleGeometry(160000, 160), oceanMat);
  glOcean.rotation.x = -Math.PI / 2; glOcean.visible = false; glOcean.frustumCulled = false; scene.add(glOcean);
  // ---------------- d13: real water bodies in the land scene (oceans, Great Lakes, Caspian, Victoria, Baikal, …) ----------------
  // OpenMapTiles 'water' polygons (OpenFreeMap) at two zooms: z8 out to ~350 km for the big lakes and coasts seen from
  // cruise, z11 near the camera for accurate shorelines. Each polygon is triangulated and set at its real surface level
  // (sea = 0 m; lakes = median DEM inside the polygon, e.g. Michigan 176 m, Caspian −28 m, Baikal 456 m) and shaded with
  // the animated ocean shader (sun glint, fresnel sky, foam) with stronger, larger waves. Rivers/sloped water stay imagery.
  const WT = { tiles: new Map(), key: '', busy: 0, g: new THREE.Group() }; WT.g.name = 'water'; scene.add(WT.g);
  const wtMat = new THREE.ShaderMaterial({ uniforms: { ...oceanMat.uniforms, uOff: { value: new THREE.Vector2() }, uWave: { value: 1.25 } }, vertexShader: oceanMat.vertexShader, fragmentShader: oceanMat.fragmentShader });
  wtMat.polygonOffset = true;
  async function wtTile(z, x, y) {
    const { VectorTile, Pbf } = await osmInit();
    const [buf, d] = await Promise.all([fetch(osmURL.replace('{z}', z).replace('{x}', x).replace('{y}', y)).then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null), dem(z, x, y)]);
    if (!buf) return null; const vt = new VectorTile(new Pbf(new Uint8Array(buf))); const lay = vt.layers.water; if (!lay) return null;
    const v = new THREE.Vector3(), pos = []; const ext = lay.extent;
    const P = (q) => { toLocal(y2lat(y + q.y / ext, z), x2lon(x + q.x / ext, z), 0, v); return new THREE.Vector2(v.x, v.z); };
    const area = (r) => { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += (r[j].x - r[i].x) * (r[j].y + r[i].y); return a; };
    for (let i = 0; i < lay.length; i++) { const f = lay.feature(i); if (f.type !== 3) continue; const cls = f.properties.class; if (!/^(ocean|lake|pond|dock|reservoir)$/.test(cls || '')) continue;
      const polys = []; let cur = null; for (const r of f.loadGeometry()) { if (r.length < 4) continue; if (area(r) > 0 || !cur) { cur = { outer: r, holes: [] }; polys.push(cur); } else cur.holes.push(r); }
      for (const pg of polys) {
        let lvl = 0; if (cls !== 'ocean') { // surface level: median DEM over interior points; skip sloped water (rivers mis-tagged, dams)
          let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const q of pg.outer) { x0 = Math.min(x0, q.x); y0 = Math.min(y0, q.y); x1 = Math.max(x1, q.x); y1 = Math.max(y1, q.y); }
          if ((x1 - x0) * (y1 - y0) < ext * ext * (z >= 11 ? 4e-4 : 2e-5)) continue; // too small to matter at this zoom
          const s = []; for (let j = 0; j < 7; j++) for (let k = 0; k < 7; k++) { const qx = x0 + (x1 - x0) * (k + 0.5) / 7, qy = y0 + (y1 - y0) * (j + 0.5) / 7; let inside = false;
            const r = pg.outer; for (let a = 0, b = r.length - 1; a < r.length; b = a++) if ((r[a].y > qy) !== (r[b].y > qy) && qx < (r[b].x - r[a].x) * (qy - r[a].y) / (r[b].y - r[a].y) + r[a].x) inside = !inside;
            if (inside) s.push(demAt(d, Math.min(1, Math.max(0, qx / ext)), Math.min(1, Math.max(0, qy / ext)))); }
          if (s.length < 2) continue; s.sort((a, b) => a - b); lvl = s[s.length >> 1]; if (s[Math.floor(s.length * 0.85)] - s[Math.floor(s.length * 0.15)] > 12) continue; }
        const outer = pg.outer.map(P), holes = pg.holes.map((h) => h.map(P)); if (outer.length > 1 && outer[0].equals(outer[outer.length - 1])) outer.pop(); holes.forEach((h) => { if (h.length > 1 && h[0].equals(h[h.length - 1])) h.pop(); });
        let tris; try { tris = THREE.ShapeUtils.triangulateShape(outer, holes); } catch (e) { continue; } const all = outer.concat(...holes);
        const yy = lvl + (z >= 11 ? 0.35 : -0.15); for (const t of tris) for (const k of [t[0], t[2], t[1]]) pos.push(all[k].x, yy, all[k].y);
      } }
    if (!pos.length) return null; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, wtMat); m.renderOrder = 1; m.receiveShadow = false; return m;
  }
  function wtUpdate() {
    if (C3D.scene !== 'land') { WT.g.visible = false; return; } WT.g.visible = true; if (!osmURL && !osmLib) { osmInit().catch(() => {}); return; }
    const f = tgt ? tgt.group.position : controls.target; const [la, lo] = toGeo(f.x, f.z); const want = new Set();
    for (const [z, r] of [[8, 1], [11, 1]]) { const cx = Math.floor(lon2x(lo, z)), cy = Math.floor(lat2y(la, z)); for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) want.add(`${z}/${cx + i}/${cy + j}`); }
    for (const k of want) if (!WT.tiles.has(k) && WT.busy < 3) { const [z, x, y] = k.split('/').map(Number); const t = { mesh: null }; WT.tiles.set(k, t); WT.busy++;
      wtTile(z, x, y).then((m) => { if (WT.tiles.get(k) !== t) { if (m) m.geometry.dispose(); return; } t.mesh = m; if (m) WT.g.add(m); }).catch((e) => console.warn('water tile', k, e && e.message)).finally(() => WT.busy--); }
    for (const [k, t] of WT.tiles) if (!want.has(k)) { if (t.mesh) { WT.g.remove(t.mesh); t.mesh.geometry.dispose(); } WT.tiles.delete(k); }
  }
  function wtClear() { for (const [, t] of WT.tiles) if (t.mesh) { WT.g.remove(t.mesh); t.mesh.geometry.dispose(); } WT.tiles.clear(); }
  // ---------------- distant island ridges for the cinematic ocean scene (CGTrader "Mountains - High detailed") ----------------
  // The ocean scene is not the aircraft's real surroundings, so a couple of hilly islands on the horizon give it scale.
  // They live in ocean-world coordinates (shifted by oceanOff like the WebGPU swell) and respawn ahead once far behind.
  var MT = { g: new THREE.Group(), ready: false, loading: false, isl: [] }; MT.g.visible = false; scene.add(MT.g);
  function mtLoad() { MT.loading = true; const a = LM.cat && LM.cat['mountains-high-detailed']; if (!a || !a.lods) return;
    gltf.loadAsync('assets/' + a.lods[Math.min(1, a.lods.length - 1)].file).then((g) => { const src = g.scene; src.updateMatrixWorld(true); const bb = new THREE.Box3().setFromObject(src); const sz = bb.getSize(new THREE.Vector3()), c = bb.getCenter(new THREE.Vector3());
      src.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); o.material.envMapIntensity = 0.3; o.material.roughness = 0.95; o.material.color.multiplyScalar(0.8); o.frustumCulled = false; } });
      for (let i = 0; i < 3; i++) { const k = (11000 + i * 4000) / Math.max(sz.x, sz.z); const h = new THREE.Group(); const m = src.clone(true); m.position.set(-c.x, -bb.min.y - sz.y * 0.12, -c.z); h.add(m); h.scale.setScalar(k); h.rotation.y = i * 2.1; MT.g.add(h); MT.isl.push({ h, w: new THREE.Vector3(), set: false, R: k * Math.max(sz.x, sz.z) / 2 }); }
      MT.ready = true; console.log('3D: ocean islands ready');
    }).catch((e) => { MT.failed = true; console.warn('3D: islands failed', e); }); }
  function mtUpdate() {
    const on = C3D.scene === 'ocean' && !!Q.grass; MT.g.visible = on && MT.ready; if (!on) return; if (!MT.ready) { if (!MT.loading && LM.cat) mtLoad(); return; }
    const h = (tgt ? tgt.heading || tgt.o.track || 0 : 0) * D2R; const fw = new THREE.Vector3(Math.sin(h), 0, -Math.cos(h)); const cam = new THREE.Vector3(camera.position.x + oceanOff.x, 0, camera.position.z + oceanOff.z);
    MT.isl.forEach((it, i) => { const rel = it.w.clone().sub(cam); if (!it.set || rel.length() > 70000 || (rel.dot(fw) < -it.R * 1.5 && rel.length() > 30000)) { // spawn ahead, off to one side
        const side = new THREE.Vector3(-fw.z, 0, fw.x).multiplyScalar((i % 2 ? 1 : -1) * (9000 + 7000 * i)); it.w.copy(cam).addScaledVector(fw, 32000 + 9000 * i).add(side); it.set = true; }
      const dd = Math.hypot(it.w.x - cam.x, it.w.z - cam.z); it.h.position.set(it.w.x - oceanOff.x, -dd * dd / 12742000, it.w.z - oceanOff.z); });
  }
  function updateSceneVis() {
    const ocean = C3D.scene === 'ocean'; if (!ocean && oceanState !== 'off') { stopOcean(); return; } // d17: never keep the WebGPU ocean running behind the land scene
    const wo = ocean && oceanState === 'ready';
    iframe.style.display = 'block'; iframe.style.visibility = wo ? 'visible' : 'hidden';
    sky.visible = !wo; terrain.visible = !ocean; osmGroup.visible = !ocean; glOcean.visible = ocean && !wo;
    renderer.setClearColor(0x000000, wo ? 0 : 1);
    scene.fog.density = ocean ? 2.5e-5 : scene.fog.density;
    deck.visible = !ocean && L.weather !== 'clear' && !volEnabled();
    const cr = document.getElementById('credits3d');
    cr.innerHTML = (ocean ? (wo ? 'Ocean & sky: web-ocean (MIT) · WebGPU' : 'Ocean: WebGL fallback (web-ocean needs WebGPU)') + ' · cinematic scene, not the aircraft’s real surroundings' : 'Imagery © Esri, Maxar, Earthstar Geographics · Elevation: AWS Terrain Tiles') + (tgt && tgt.model ? ` · Model: ${tgt.model.src === 'A' ? 'amvlab (CC BY 4.0)' : 'FR24/FlightGear (GPL-2.0)'}` : '') + (tgt && tgt.livery ? ` · Livery: ${tgt.livery.generic ? 'generic' : 'stylised ' + CTX.esc(tgt.livery.n)}` : '') + (camMode === 'cockpit' && CK.state === 'ready' ? CK_CREDIT : '');
  }

  // ---------------- ground detail: GPU-instanced grass blades + trees from OSM land cover ----------------
  // Blades live on a toroidal grid around the camera (stable world positions, no CPU work per frame).
  // A canvas mask rasterised from OSM (grass/park/aerodrome minus runways, taxiways, aprons, roads,
  // buildings) decides where blades/trees grow; a small DEM-sampled height texture puts them on the ground.
  const GD = { dirty: true, gy: null, busy: false }; window.__TR = () => TR;
  const fromLocal = (x, z) => [origin.lat - z / (D2R * RE), origin.lon + x / (D2R * RE * Math.cos(origin.lat * D2R))];
  const VEG_BLOCK = -1e5;
  async function heightGrid(cx, cz, S, N, veg = false) {
    const out = new Float32Array(N * N); const z = 14;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const [la, lo] = fromLocal(cx + (i / (N - 1) - 0.5) * S, cz + (j / (N - 1) - 0.5) * S);
      const fx = lon2x(lo, z), fy = lat2y(la, z); const tx = Math.floor(fx), ty = Math.floor(fy);
      const X = cx + (i / (N - 1) - 0.5) * S, Z = cz + (j / (N - 1) - 0.5) * S;
      const d = await dem(z, tx, ty); let v = flatY(X, Z, demAt(d, fx - tx, fy - ty));
      // d14 hybrid world: over Google 3D Tiles, vegetation sits on the photogrammetry ground; where the tile surface is well above
      // the terrain (roofs, bridges, canopy Google already modelled) the cell is blocked (sentinel) so nothing is scattered there.
      if (veg && GT.ready && VF.ready) { const f = vfH(X, Z); if (f != null) v = f; } // d18: from the shared vegetation field (one GPU height render), never a raycast per cell
      out[j * N + i] = v;
    }
    return out;
  }
  async function maskLayer(cx, cz, S, N, kind) {
    if ((kind === 'grass' || kind === 'wood') && vfCovers(cx, cz, S)) { const src = kind === 'grass' ? VF.cg : VF.cw; const k = src.width / VF.S; // d18: crop of the shared field
      const c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingEnabled = true;
      g.drawImage(src, (cx - S / 2 - (VF.cx - VF.S / 2)) * k, (cz - S / 2 - (VF.cz - VF.S / 2)) * k, S * k, S * k, 0, 0, N, N);
      const tx = new THREE.CanvasTexture(c); tx.flipY = false; tx.generateMipmaps = false; tx.minFilter = tx.magFilter = THREE.LinearFilter; return tx; }
    const c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d', { willReadFrequently: true }); // CPU canvas: getImageData must not stall the GPU
    const T = (x, z) => [(x - cx) / S * N + N / 2, (z - cz) / S * N + N / 2];
    const fillRings = (rings) => { g.beginPath(); for (const r of rings) r.forEach(([x, z], i) => { const [a, b] = T(x, z); i ? g.lineTo(a, b) : g.moveTo(a, b); }); g.fill('evenodd'); };
    g.fillStyle = '#000'; g.fillRect(0, 0, N, N); g.fillStyle = '#fff';
    const tilesM = [...osmTiles.values()].map((t) => t.group && t.group.userData.mask).filter(Boolean);
    // d17: over Google tiles, grass may grow anywhere that isn't road/path/building/water/aeroway pavement; the tile-colour check below keeps
    // only what actually reads as vegetation. Without tiles, OSM landuse polygons decide (as before).
    if (kind === 'grass' && GT.ready) g.fillRect(0, 0, N, N); else for (const m of tilesM) { for (const p of m[kind]) fillRings(p); if (kind === 'grass') for (const p of m.aero || []) fillRings(p); }
    g.fillStyle = '#000'; g.strokeStyle = '#000'; g.lineCap = 'round'; g.lineJoin = 'round';
    for (const m of tilesM) { for (const p of m.paved) fillRings(p); if (kind === 'grass') { for (const p of m.water || []) fillRings(p); if (GT.ready) for (const p of m.wood) fillRings(p); } for (const l of m.lines) { g.lineWidth = l.w / S * N; g.beginPath(); l.pts.forEach(([x, z], i) => { const [a, b] = T(x, z); i ? g.lineTo(a, b) : g.moveTo(a, b); }); g.stroke(); } }
    if (GT.ready && (kind === 'grass' || kind === 'wood')) try { await gtVegMask(g, cx, cz, S, N); } catch (e) { console.warn('veg mask', e); }
    const tx = new THREE.CanvasTexture(c); tx.flipY = false; tx.generateMipmaps = false; tx.minFilter = tx.magFilter = THREE.LinearFilter; return tx;
  }
  // d14 hybrid: OSM landuse says where grass/wood may go, but airports' 'aerodrome' polygons also cover car parks and aprons that
  // OSM doesn't map. Over Google tiles we look straight down at the photogrammetry (one small off-screen render of the tiles
  // already loaded, no caching/export) and keep only pixels that actually read as vegetation (green-dominant, not grey).
  const VM = { rt: null, cam: new THREE.PerspectiveCamera(1, 1, 100, 60000), px: null }; window.__VM = VM;
  async function gtVegMask(g, cx, cz, S, N) { // d14: async GPU readback + canvas compositing (no per-pixel JS over the big masks)
    const M = 128; if (!VM.rt) { VM.rt = new THREE.WebGLRenderTarget(M, M); VM.rt.texture.colorSpace = THREE.SRGBColorSpace; VM.px = new Uint8Array(M * M * 4); VM.c = document.createElement('canvas'); VM.c.width = VM.c.height = M; VM.cx2 = VM.c.getContext('2d', { willReadFrequently: true }); } // sRGB target: same values the eye sees
    const D = 30000; VM.cam.fov = 2 * Math.atan(S / 2 / D) / D2R; VM.cam.position.set(cx, D, cz); VM.cam.up.set(0, 0, -1); VM.cam.lookAt(cx, 0, cz); VM.cam.updateProjectionMatrix(); VM.cam.updateMatrixWorld();
    const prevT = renderer.getRenderTarget(), prevC = renderer.getClearColor(new THREE.Color()), prevA = renderer.getClearAlpha(), sh = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false; renderer.setRenderTarget(VM.rt); renderer.setClearColor(0x000000, 0); renderer.clear(); const lit = GT.u.uLit.value.clone(); GT.u.uLit.value.setRGB(1, 1, 1); renderer.render(GT.tiles.group, VM.cam); GT.u.uLit.value.copy(lit);
    renderer.setRenderTarget(prevT); renderer.setClearColor(prevC, prevA); renderer.shadowMap.autoUpdate = sh;
    if (renderer.readRenderTargetPixelsAsync) await renderer.readRenderTargetPixelsAsync(VM.rt, 0, 0, M, M, VM.px); else renderer.readRenderTargetPixels(VM.rt, 0, 0, M, M, VM.px);
    const id = VM.cx2.createImageData(M, M), o = id.data, P = VM.px; let veg = 0, seen = 0;
    for (let r = 0; r < M; r++) for (let i = 0; i < M; i++) { const q = (r * M + i) * 4, k = ((M - 1 - r) * M + i) * 4; o[k] = o[k + 1] = o[k + 2] = 255;
      if (P[q + 3] < 8) { o[k + 3] = 255; continue; } seen++; const R = P[q], G = P[q + 1], B = P[q + 2]; const green = G > R * 1.03 && G > B * 1.04 && G > 34 && G - Math.min(R, B) > 8; // grass/trees; asphalt and concrete are grey
      if (green) veg++; o[k + 3] = green ? 255 : 0; }
    VM.cx2.putImageData(id, 0, 0); g.save(); g.globalCompositeOperation = 'destination-in'; g.imageSmoothingEnabled = false; g.drawImage(VM.c, 0, 0, N, N); g.restore(); VM.last = { veg, seen };
  }
  // ---------------- d18: one shared vegetation field around the camera ----------------
  // Built once per ~450 m of camera travel (not per layer, not per move): OSM masks drawn time-sliced, ONE top-down colour render
  // and ONE top-down height render of the Google tiles (GPU, async readback). Every grass/tuft layer samples these textures
  // directly; clumps, trees and patches crop from the same canvases and heights, so no per-cell raycasts and no per-layer tile renders.
  const VF = { S: 2400, N: 2048, HN: 512, cx: 1e12, cz: 1e12, busy: false, ready: false, gen: 0, gtWas: false, t: 0, cam: new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 30000), sc: new THREE.Scene() };
  window.__VF = () => VF;
  function vfCovers(cx, cz, S) { return VF.ready && Math.abs(cx - VF.cx) + S / 2 <= VF.S / 2 && Math.abs(cz - VF.cz) + S / 2 <= VF.S / 2; }
  function vfH(x, z, ch = 0) { if (!VF.ready) return null; const N = VF.HN, fx = ((x - VF.cx) / VF.S + 0.5) * N - 0.5, fz = ((z - VF.cz) / VF.S + 0.5) * N - 0.5; if (fx < 0 || fz < 0 || fx > N - 1.001 || fz > N - 1.001) return null;
    const i = fx | 0, j = fz | 0, tx = fx - i, tz = fz - j, H = VF.h, a = (j * N + i) * 2 + ch, b = a + 2, c = a + N * 2, d = c + 2; const va = H[a], vb = H[b], vc = H[c], vd = H[d];
    if (!ch && (va < -1e4 || vb < -1e4 || vc < -1e4 || vd < -1e4)) return VEG_BLOCK; return (va * (1 - tx) + vb * tx) * (1 - tz) + (vc * (1 - tx) + vd * tx) * tz; }
  const vfYield = () => new Promise((r) => setTimeout(r, 0));
  async function vfDraw(g, cx, cz, S, N, kind, pos) { // same rules as maskLayer, but time-sliced (<~3 ms per slice)
    const T = (x, z) => [(x - cx) / S * N + N / 2, (z - cz) / S * N + N / 2]; let t0 = performance.now(); const tick = async () => { if (performance.now() - t0 > 3) { await vfYield(); t0 = performance.now(); } };
    const inside = (rings) => { const r = rings[0]; if (!r || !r.length) return false; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const [x, z] of r) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; } return x1 > cx - S / 2 && x0 < cx + S / 2 && z1 > cz - S / 2 && z0 < cz + S / 2; };
    const fillRings = (rings) => { if (!inside(rings)) return; g.beginPath(); for (const r of rings) r.forEach(([x, z], i) => { const [a, b] = T(x, z); i ? g.lineTo(a, b) : g.moveTo(a, b); }); g.fill('evenodd'); };
    g.fillStyle = '#000'; g.fillRect(0, 0, N, N); g.fillStyle = '#fff';
    const tilesM = [...osmTiles.values()].map((t) => t.group && t.group.userData.mask).filter(Boolean);
    if (kind === 'grass' && GT.ready && !pos) g.fillRect(0, 0, N, N); else for (const m of tilesM) { for (const p of m[kind]) fillRings(p); if (kind === 'grass' && !pos) for (const p of m.aero || []) fillRings(p); await tick(); }
    g.fillStyle = '#000'; g.strokeStyle = '#000'; g.lineCap = 'round'; g.lineJoin = 'round';
    for (const m of tilesM) { for (const p of m.paved) fillRings(p); if (kind === 'grass') { for (const p of m.water || []) fillRings(p); if (GT.ready && !pos) for (const p of m.wood) fillRings(p); }
      for (const l of m.lines) { g.lineWidth = Math.max(1, l.w / S * N); g.beginPath(); l.pts.forEach(([x, z], i) => { const [a, b] = T(x, z); i ? g.lineTo(a, b) : g.moveTo(a, b); }); g.stroke(); } await tick(); }
  }
  function vfMats() {
    if (VF.hMat) return; VF.hMat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexShader: `varying float vY;
      #include <common>
      #include <logdepthbuf_pars_vertex>
      void main() { vec4 wp = modelMatrix * vec4(position, 1.0); vY = wp.y + dot(wp.xz, wp.xz) / 12756274.0; gl_Position = projectionMatrix * viewMatrix * wp;
      #include <logdepthbuf_vertex>
      }`, fragmentShader: `varying float vY;
      #include <logdepthbuf_pars_fragment>
      void main() {
      #include <logdepthbuf_fragment>
      gl_FragColor = vec4(vY, 1.0, 0.0, 1.0); }` }); }
  async function vfTiles(cx, cz, S) { // one colour + one height render of the loaded tiles, straight down, async readback
    const M = VF.HN; vfMats();
    if (!VF.rtC) { VF.rtC = new THREE.WebGLRenderTarget(M, M); VF.rtC.texture.colorSpace = THREE.SRGBColorSpace; VF.rtH = new THREE.WebGLRenderTarget(M, M, { type: THREE.FloatType, format: THREE.RGBAFormat }); VF.pc = new Uint8Array(M * M * 4); VF.ph = new Float32Array(M * M * 4); }
    const cam = VF.cam; cam.left = -S / 2; cam.right = S / 2; cam.top = S / 2; cam.bottom = -S / 2; cam.near = 1; cam.far = 30000; cam.position.set(cx, 15000, cz); cam.up.set(0, 0, -1); cam.lookAt(cx, 0, cz); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    const grp = GT.tiles.group, par = grp.parent; const prevT = renderer.getRenderTarget(), prevC = renderer.getClearColor(new THREE.Color()), prevA = renderer.getClearAlpha(), sh = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false; VF.sc.add(grp); const lit = GT.u.uLit.value.clone(); GT.u.uLit.value.setRGB(1, 1, 1);
    try { renderer.setRenderTarget(VF.rtC); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(VF.sc, cam);
      VF.sc.overrideMaterial = VF.hMat; renderer.setRenderTarget(VF.rtH); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(VF.sc, cam); }
    finally { VF.sc.overrideMaterial = null; GT.u.uLit.value.copy(lit); if (par) par.add(grp); renderer.setRenderTarget(prevT); renderer.setClearColor(prevC, prevA); renderer.shadowMap.autoUpdate = sh; }
    const rd = (rt, buf) => renderer.readRenderTargetPixelsAsync ? renderer.readRenderTargetPixelsAsync(rt, 0, 0, M, M, buf) : Promise.resolve(renderer.readRenderTargetPixels(rt, 0, 0, M, M, buf));
    await rd(VF.rtC, VF.pc); await rd(VF.rtH, VF.ph); }
  async function vfBuild(cx, cz) {
    VF.busy = true; const S = VF.S, N = VF.N, M = VF.HN, t0 = performance.now(); const gt = GT.ready && GT.tiles;
    try {
      const cg = document.createElement('canvas'); cg.width = cg.height = N; const gg = cg.getContext('2d', { willReadFrequently: true }); await vfDraw(gg, cx, cz, S, N, 'grass');
      const cw = document.createElement('canvas'); cw.width = cw.height = 1024; const gw = cw.getContext('2d', { willReadFrequently: true }); await vfDraw(gw, cx, cz, S, 1024, 'wood');
      const dem = await heightGrid(cx, cz, S * 65 / 64, 66, false); await vfYield(); // DEM (cached tiles, no raycasts)
      const Dm = (x, z) => { const fx = Math.min(64.999, Math.max(0, ((x - cx) / (S * 65 / 64) + 0.5) * 65)), fz = Math.min(64.999, Math.max(0, ((z - cz) / (S * 65 / 64) + 0.5) * 65)); const i = fx | 0, j = fz | 0, tx = fx - i, tz = fz - j;
        return (dem[j * 66 + i] * (1 - tx) + dem[j * 66 + i + 1] * tx) * (1 - tz) + (dem[(j + 1) * 66 + i] * (1 - tx) + dem[(j + 1) * 66 + i + 1] * tx) * tz; };
      const h = new Float32Array(M * M * 2);
      if (gt) { await vfTiles(cx, cz, S); await vfYield();
        const vc = document.createElement('canvas'); vc.width = vc.height = M; const vx = vc.getContext('2d'); const id = vx.createImageData(M, M), o = id.data, P = VF.pc, H = VF.ph;
        const uc = document.createElement('canvas'); uc.width = uc.height = M; const ux = uc.getContext('2d'); const ud = ux.createImageData(M, M), u = ud.data; let nU = 0; for (let k = 0; k < u.length; k += 4) u[k] = u[k + 1] = u[k + 2] = 255;
        for (let r = 0; r < M; r++) { for (let i = 0; i < M; i++) { const q = (r * M + i) * 4, j = M - 1 - r, k = (j * M + i) * 4; const x = cx + ((i + 0.5) / M - 0.5) * S, z = cz + ((j + 0.5) / M - 0.5) * S; const d = Dm(x, z);
            const hit = H[q + 1] > 0.5, ty = H[q]; const surf = hit ? ty : d; h[(j * M + i) * 2 + 1] = surf; h[(j * M + i) * 2] = hit && ty - d > 3.5 ? VEG_BLOCK : surf; // roofs/canopy above the DEM: no grass
            o[k] = o[k + 1] = o[k + 2] = 255; if (P[q + 3] < 8) { o[k + 3] = 0; u[k + 3] = 255; nU++; continue; } /* no tile here (yet): OSM grass areas only, below */ const R = P[q], G = P[q + 1], B = P[q + 2]; o[k + 3] = G > R * 1.03 && G > B * 1.04 && G > 34 && G - Math.min(R, B) > 8 ? 255 : 0; }
          if ((r & 63) === 63) await vfYield(); }
        vx.putImageData(id, 0, 0); ux.putImageData(ud, 0, 0); VF.cov = 1 - nU / (M * M);
        { // OSM-mapped grass/meadow areas always count (pale winter or low-detail imagery fails the colour test); elsewhere only
          // tile pixels that look green do. Lots and roofs outside the loaded tiles stay bare.
          VF.cp = VF.cp || document.createElement('canvas'); const cp = VF.cp; cp.width = cp.height = N; const gp = cp.getContext('2d', { willReadFrequently: true }); await vfDraw(gp, cx, cz, S, N, 'grass', true); }
        for (const [g2, n2] of [[gg, N], [gw, 1024]]) { g2.save(); g2.globalCompositeOperation = 'destination-in'; g2.imageSmoothingEnabled = true; g2.drawImage(vc, 0, 0, n2, n2); g2.restore(); }
        gg.fillStyle = '#000'; gg.globalCompositeOperation = 'destination-over'; gg.fillRect(0, 0, N, N); gg.globalCompositeOperation = 'lighten'; gg.drawImage(VF.cp, 0, 0); gg.globalCompositeOperation = 'source-over';
        gw.fillStyle = '#000'; gw.globalCompositeOperation = 'destination-over'; gw.fillRect(0, 0, 1024, 1024); gw.globalCompositeOperation = 'source-over';
      } else { for (let j = 0; j < M; j++) { for (let i = 0; i < M; i++) { const v = Dm(cx + ((i + 0.5) / M - 0.5) * S, cz + ((j + 0.5) / M - 0.5) * S); h[(j * M + i) * 2] = h[(j * M + i) * 2 + 1] = v; } if ((j & 127) === 127) await vfYield(); } }
      const mt = new THREE.CanvasTexture(cg); mt.flipY = false; mt.generateMipmaps = false; mt.minFilter = mt.magFilter = THREE.LinearFilter; mt.userData.vf = true;
      const ht = new THREE.DataTexture(h, M, M, THREE.RGFormat, THREE.FloatType); ht.minFilter = ht.magFilter = THREE.LinearFilter; ht.needsUpdate = true; ht.userData.vf = true;
      const old = [VF.maskTex, VF.hgtTex]; Object.assign(VF, { cx, cz, cg, cw, h, maskTex: mt, hgtTex: ht, ready: true, gtWas: !!gt }); VF.gen++; GG.dirty = true;
      setTimeout(() => old.forEach((t) => t && t.dispose()), 3000); // layers switch over on their next update
      VF.ms = Math.round(performance.now() - t0); console.log('PERF vegfield built ' + VF.ms + 'ms wall (time-sliced) tiles=' + !!gt);
    } catch (e) { console.warn('veg field', e); } finally { VF.busy = false; VF.t = performance.now(); }
  }
  function vfUpdate(now) { if (VF.busy) return; const c = camera.position; const far = Math.hypot(c.x - VF.cx, c.z - VF.cz) > 450;
    if (far || (GT.ready && !VF.gtWas && now - VF.t > 1500) || (GT.ready && VF.gtWas && VF.cov < 0.92 && (VF.covN || 0) < 5 && now - VF.t > 12000) || (GD.dirty && now - VF.t > 8000)) { GD.dirty = false; const nx = Math.round(c.x / 50) * 50, nz = Math.round(c.z / 50) * 50; VF.covN = far ? 0 : (VF.covN || 0) + 1; vfBuild(nx, nz); } }
  // ground-level grass shading over the field: one draped grid (1 draw) that gives every grassy pixel real grass texture and colour
  // variation at any distance, so grass reads clearly from 500 ft where individual blades are sub-pixel
  const GG = { mesh: null, dirty: false };
  function ggInit() { if (GG.mesh) return GG.mesh; const geo = new THREE.PlaneGeometry(1, 1, 255, 255).rotateX(-Math.PI / 2);
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: true, uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uMask: { value: null }, uHgt: { value: null }, uC: { value: new THREE.Vector2() }, uS: { value: 1 }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color(1, 1, 1) }, uAmb: { value: new THREE.Color(0.4, 0.45, 0.5) }, uK: { value: 1 } }]),
      vertexShader: `uniform sampler2D uHgt; uniform vec2 uC; uniform float uS; varying vec3 vW; varying float vOk;
        #include <common>
        #include <fog_pars_vertex>
        #include <logdepthbuf_pars_vertex>
        void main() { vec2 w = uC + position.xz * uS; vec2 hv = texture2D(uHgt, (w - uC) / uS + 0.5).rg; vOk = hv.r < -1e4 ? 0.0 : 1.0;
          vec2 dd = w - cameraPosition.xz; float d = length(dd); vec3 p = vec3(w.x, hv.g + 0.12 + d * 0.0016 - dot(dd, dd) / 12742000.0, w.y); vW = vec3(w.x, hv.g, w.y);
          vec4 mvPosition = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mvPosition;
          #include <logdepthbuf_vertex>
          #include <fog_vertex>
        }`,
      fragmentShader: `uniform sampler2D uMask; uniform vec2 uC; uniform float uS, uK; uniform vec3 uSunDir, uSunCol, uAmb; varying vec3 vW; varying float vOk;
        #include <common>
        #include <fog_pars_fragment>
        #include <logdepthbuf_pars_fragment>
        float hs(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hs(i), hs(i + vec2(1, 0)), f.x), mix(hs(i + vec2(0, 1)), hs(i + vec2(1, 1)), f.x), f.y); }
        void main() {
          #include <logdepthbuf_fragment>
          vec2 uv = (vW.xz - uC) / uS + 0.5; float m = texture2D(uMask, uv).r * vOk; vec2 e = min(uv, 1.0 - uv); m *= smoothstep(0.0, 0.06, min(e.x, e.y)); if (m < 0.02) discard;
          vec2 p = vW.xz; float px = length(fwidth(p)); // metres per pixel: fade detail that would alias
          float big = vn(p * 0.035) * 0.6 + vn(p * 0.13) * 0.4, mid = vn(p * 0.9), fine = vn(p * 4.5), blade = vn(vec2(p.x * 22.0, p.y * 7.0) + vn(p * 3.0) * 4.0);
          float fm = 1.0 - smoothstep(0.08, 0.5, px), ff = 1.0 - smoothstep(0.02, 0.12, px);
          vec3 lush = vec3(0.20, 0.36, 0.09), dry = vec3(0.47, 0.45, 0.22), dark = vec3(0.07, 0.13, 0.04);
          vec3 c = mix(lush, dry, clamp(big * 0.9 - 0.15, 0.0, 1.0)); c = mix(c, dark, (1.0 - mid) * 0.35 * mix(0.5, 1.0, fm)); c *= mix(1.0, 0.75 + 0.5 * fine, fm); c *= mix(1.0, 0.7 + 0.6 * blade, ff);
          float dif = max(uSunDir.y, 0.0) * 0.85; vec3 col = c * (uSunCol * dif + min(uAmb, vec3(0.75)) * 0.6);
          gl_FragColor = vec4(col, m * 0.9 * uK);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          #include <fog_fragment>
        }` });
    GG.mesh = new THREE.Mesh(geo, m); GG.mesh.frustumCulled = false; GG.mesh.renderOrder = 2; GG.mesh.name = 'grass-ground'; scene.add(GG.mesh); return GG.mesh; }
  function ggUpdate(on, agl) { const vis = on && VF.ready && !!Q.grass && agl < 2500 && GOV.k.ground > 0; if (!vis) { if (GG.mesh) GG.mesh.visible = false; return; } const m = ggInit(); m.visible = true; const u = m.material.uniforms;
    if (GG.dirty || u.uMask.value !== VF.maskTex) { GG.dirty = false; u.uMask.value = VF.maskTex; u.uHgt.value = VF.hgtTex; u.uC.value.set(VF.cx, VF.cz); u.uS.value = VF.S; }
    u.uSunDir.value.copy(L.sunDir); u.uSunCol.value.copy(sun.color).multiplyScalar(sun.intensity / 3.2); u.uAmb.value.copy(hemi ? hemi.color : new THREE.Color(0.5, 0.55, 0.6)).multiplyScalar(hemi ? hemi.intensity * 0.9 : 0.6); u.uK.value = GOV.k.ground; }
  const GRASS_VS = `
    attribute vec4 aR; uniform vec2 uCam; uniform float uR, uTime, uMS, uHS, uInner, uPx; uniform vec2 uMO, uHO; uniform sampler2D uMask, uHgt; uniform float uKind;
    uniform vec4 uPl[32]; uniform int uPlN;
    varying float vY; varying vec3 vCol; varying vec3 vN; varying vec3 vW; varying float vX; varying vec2 vUv;
    float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); float a = fract(sin(dot(i, vec2(127.1, 311.7))) * 43758.5), b = fract(sin(dot(i + vec2(1, 0), vec2(127.1, 311.7))) * 43758.5), c = fract(sin(dot(i + vec2(0, 1), vec2(127.1, 311.7))) * 43758.5), d = fract(sin(dot(i + vec2(1, 1), vec2(127.1, 311.7))) * 43758.5); return mix(mix(a, b, f.x), mix(c, d, f.x), f.y); }
    #include <common>
    #include <fog_pars_vertex>
    #include <logdepthbuf_pars_vertex>
    void main(){
      vec2 P = aR.xy * 2.0 * uR; vec2 w = uCam + mod(P - uCam, 2.0 * uR) - uR;
      float dist = length(w - uCam);
      vec2 muv = (w - uMO) / uMS + 0.5; float m = (muv.x < 0. || muv.y < 0. || muv.x > 1. || muv.y > 1.) ? 0. : texture2D(uMask, muv).r;
      float keep = step(0.5, m) * step(fract(aR.z * 7.31 + aR.w * 3.7), 1.0 - smoothstep(uR * 0.45, uR, dist));
      if (uKind > 0.5 && dist < uInner) keep = 0.;
      for (int i = 0; i < 32; i++) { if (i >= uPlN) break; vec2 dp = w - uPl[i].xy; if (dot(dp, dp) < uPl[i].z * uPl[i].z) keep = 0.; } // d17: never under/around aircraft
      if (keep < 0.5) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
      float hg = texture2D(uHgt, (w - uHO) / uHS + 0.5).r; if (hg < -1e4) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
      { vec4 cc = projectionMatrix * viewMatrix * vec4(w.x, hg, w.y, 1.0); float mg = uKind > 1.5 ? 3.0 : uKind > 0.5 ? 20.0 : 1.2; // d14: skip blades/trees outside the view (vertex work on ~60% of instances)
        if (cc.w < -mg || abs(cc.x) > cc.w + mg * 2.0 || abs(cc.y) > cc.w + mg * 3.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; } }
      vX = position.x * 2.0; vUv = uv;
      float patchV = vnoise(w * 0.045) * 0.6 + vnoise(w * 0.21) * 0.4; // d17: natural colour variation in drifts, not per-blade noise
      vec3 dryC = vec3(0.50, 0.47, 0.24), lushC = vec3(0.24, 0.40, 0.11);
      float gust = 0.6 + 0.4 * sin(uTime * 0.6 + dot(w, vec2(0.031, 0.023)));
      float ang = aR.w * 6.2831853; vec2 dir = vec2(cos(ang), sin(ang)); vec3 pos;
      if (uKind < 0.5) {
        float h = 0.05 + 0.25 * aR.z * aR.z; float y = position.y; // d17: 5-30 cm (mown airfield / verge grass)
        vec2 wind = vec2(sin(uTime * 1.7 + w.x * 0.21 + w.y * 0.13), cos(uTime * 1.3 + w.y * 0.17 + w.x * 0.07)) * 0.16 * gust + dir.yx * 0.18;
        float bw = max(0.05, dist * uPx * 0.9); // never thinner than ~1 px: no sub-pixel shimmer at distance
        pos = vec3(w.x, hg, w.y) + vec3(dir.x, 0.0, dir.y) * position.x * bw * (1.0 - y * 0.9) + vec3(0.0, y * h, 0.0) + vec3(wind.x, 0.0, wind.y) * y * y * h;
        vN = normalize(vec3(-dir.y, 0.35 + 0.1 * y, dir.x) + vec3(dir.x, 0.0, dir.y) * position.x * 1.2); vY = y; // rounded across the blade, tips catch more sky
        vCol = mix(vec3(0.05, 0.11, 0.025), mix(lushC, dryC, clamp(patchV * 0.8 + aR.x * 0.3 - 0.15, 0.0, 1.0)), y) * (0.8 + 0.4 * aR.z);
      } else if (uKind > 1.5) { // d17: grass tufts for 30 m - 900 m (and from ~500 ft AGL): alpha-tested, mip-mapped blade-cluster cards (2 crossed quads)
        float wdt = 0.7 + 0.9 * aR.z, h = 0.12 + 0.18 * aR.x; float y = position.y; // 12-30 cm tall
        vec2 lxz = vec2(position.x * cos(ang) - position.z * sin(ang), position.x * sin(ang) + position.z * cos(ang)) * wdt;
        vec2 wind = vec2(sin(uTime * 1.5 + w.x * 0.19), cos(uTime * 1.2 + w.y * 0.15)) * 0.12 * gust;
        pos = vec3(w.x + lxz.x, hg + y * h, w.y + lxz.y) + vec3(wind.x, 0.0, wind.y) * y * y * h;
        vN = normalize(vec3(-sin(ang) * 0.2, 1.0, cos(ang) * 0.2)); vY = y;
        vCol = mix(lushC, dryC, clamp(patchV * 0.9 + aR.x * 0.25 - 0.2, 0.0, 1.0)) * (0.8 + 0.35 * aR.w);
      } else {
        float s = 7.0 + 10.0 * aR.z; vec3 lp = vec3(position.x * cos(ang) - position.z * sin(ang), position.y, position.x * sin(ang) + position.z * cos(ang)) * vec3(0.8 + 0.4 * aR.x, 1.0, 0.8 + 0.4 * aR.x) * s;
        pos = vec3(w.x, hg - 0.5, w.y) + lp; vN = normalize(vec3(normal.x * cos(ang) - normal.z * sin(ang), normal.y, normal.x * sin(ang) + normal.z * cos(ang))); vY = position.y;
        vCol = position.y < 0.18 ? vec3(0.22, 0.16, 0.1) : mix(vec3(0.07, 0.15, 0.06), vec3(0.16, 0.25, 0.09), aR.x) * (0.8 + 0.4 * position.y);
      }
      vec2 dd = pos.xz - cameraPosition.xz; pos.y -= dot(dd, dd) / (2.0 * 6371000.0);
      vW = pos; vec4 mvPosition = viewMatrix * vec4(pos, 1.0); gl_Position = projectionMatrix * mvPosition;
      #include <logdepthbuf_vertex>
      #include <fog_vertex>
    }`;
  const GRASS_FS = `
    uniform vec3 uSunDir, uSunCol, uAmb; uniform float uKind; uniform sampler2D uTuft; varying float vY; varying vec3 vCol; varying vec3 vN; varying vec3 vW; varying float vX; varying vec2 vUv;
    #include <common>
    #include <fog_pars_fragment>
    #include <logdepthbuf_pars_fragment>
    void main(){
      #include <logdepthbuf_fragment>
      vec3 tc = vec3(1.0);
      if (uKind > 1.5) { vec4 tx = texture2D(uTuft, vUv); float lod = max(0.0, log2(max(fwidth(vUv.x), fwidth(vUv.y)) * 256.0));
        float a = tx.a * (1.0 + lod * 0.22); a = (a - 0.5) / max(fwidth(a), 1e-4) + 0.5; if (a < 0.5) discard; tc = tx.rgb * 1.9; } // sharpened alpha test: stable coverage across mips, no shimmer
      vec3 V = normalize(cameraPosition - vW); vec3 n = vN; if (uKind < 0.5 && dot(n, V) < 0.0) n = -n;
      float dif = max(dot(n, uSunDir), 0.0); float back = uKind < 0.5 ? pow(max(dot(-V, uSunDir), 0.0), 3.0) * vY * 0.7 : 0.0; // light through blades
      float ao = uKind < 0.5 ? mix(0.35, 1.0, vY) : mix(0.55, 1.0, clamp(vY * 1.4, 0.0, 1.0));
      vec3 amb = min(uAmb, vec3(0.75)) * vec3(0.8, 0.95, 0.75); vec3 col = vCol * tc * (uSunCol * (dif * 0.85 + back) + amb * 0.6) * ao;
      if (uKind < 0.5) { float rib = 1.0 - smoothstep(0.0, 0.22, abs(vX) / max(1.0 - vY * 0.9, 0.1)); vec3 H = normalize(uSunDir + V);
        col *= 0.86 + 0.16 * rib; col += uSunCol * pow(max(dot(n, H), 0.0), 32.0) * 0.06 * vY; } // midrib + waxy sheen
      gl_FragColor = vec4(col, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      #include <fog_fragment>
    }`;
  function gdMaterial(kind) {
    return new THREE.ShaderMaterial({ fog: true, side: kind === 1 ? THREE.FrontSide : THREE.DoubleSide, vertexShader: GRASS_VS, fragmentShader: GRASS_FS,
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uCam: { value: new THREE.Vector2() }, uInner: { value: 0 }, uR: { value: 60 }, uTime: { value: 0 }, uMS: { value: 1 }, uHS: { value: 1 }, uMO: { value: new THREE.Vector2() }, uHO: { value: new THREE.Vector2() }, uMask: { value: null }, uHgt: { value: null }, uKind: { value: kind }, uPx: { value: 0.001 }, uTuft: { value: null }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color(1, 1, 1) }, uAmb: { value: new THREE.Color(0.4, 0.45, 0.5) } }]) });
  }
  let tuftTex = null;
  function tuftTexture() { // procedural blade cluster with alpha, mip-mapped (drawn once)
    if (tuftTex) return tuftTex; const S = 256, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'); let sd = 7; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 70; i++) { const x0 = S * (0.08 + 0.84 * rnd()), h = S * (0.45 + 0.55 * rnd()), lean = (rnd() - 0.5) * S * 0.35, w = 2 + 4 * rnd(); const l = 0.55 + 0.45 * rnd();
      g.fillStyle = `rgb(${Math.round(110 * l + 30 * rnd())},${Math.round(150 * l + 25 * rnd())},${Math.round(60 * l)})`; g.beginPath(); g.moveTo(x0 - w, S); g.quadraticCurveTo(x0 + lean * 0.3, S - h * 0.6, x0 + lean, S - h); g.quadraticCurveTo(x0 + lean * 0.3 + w * 0.3, S - h * 0.6, x0 + w, S); g.closePath(); g.fill(); }
    tuftTex = new THREE.CanvasTexture(c); tuftTex.colorSpace = THREE.SRGBColorSpace; tuftTex.generateMipmaps = true; tuftTex.minFilter = THREE.LinearMipmapLinearFilter; tuftTex.anisotropy = 4; tuftTex.wrapS = tuftTex.wrapT = THREE.ClampToEdgeWrapping; return tuftTex; }
  function gdMesh(kind, count, li = 0) {
    let base;
    if (kind === 2) { base = new THREE.BufferGeometry(); const p = [-0.5, 0, 0, 0.5, 0, 0, -0.5, 1, 0, 0.5, 1, 0, 0, 0, -0.5, 0, 0, 0.5, 0, 1, -0.5, 0, 1, 0.5]; const uv = [0, 0, 1, 0, 0, 1, 1, 1, 0, 0, 1, 0, 0, 1, 1, 1];
      base.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); base.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); base.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(24).fill(0), 3)); base.setIndex([0, 1, 2, 2, 1, 3, 4, 5, 6, 6, 5, 7]); }
    else if (kind !== 1 && li > 0) { base = new THREE.BufferGeometry(); base.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0, 1, 0], 3)); base.setIndex([0, 1, 2]); base.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(9).fill(0), 3)); } // d18: mid/far blades are 1 triangle (were 5)
    else if (kind !== 1) { base = new THREE.BufferGeometry(); const p = [-0.5, 0, 0, 0.5, 0, 0, -0.42, 0.33, 0, 0.42, 0.33, 0, -0.28, 0.66, 0, 0.28, 0.66, 0, 0, 1, 0]; base.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); base.setIndex([0, 1, 2, 2, 1, 3, 2, 3, 4, 4, 3, 5, 4, 5, 6]); base.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(21).fill(0), 3)); }
    else { const trunk = new THREE.CylinderGeometry(0.035, 0.05, 0.25, 5).translate(0, 0.125, 0); const c1 = new THREE.ConeGeometry(0.34, 0.6, 6).translate(0, 0.5, 0); const c2 = new THREE.ConeGeometry(0.25, 0.45, 6).translate(0, 0.78, 0); const sph = new THREE.IcosahedronGeometry(0.33, 0).translate(0, 0.55, 0); base = mergeGeometries([trunk, c1, c2].map((x) => x.toNonIndexed()).concat([sph.toNonIndexed()]).map((x) => { x.deleteAttribute('uv'); return x; })); }
    const g = new THREE.InstancedBufferGeometry(); g.index = base.index; g.attributes.position = base.attributes.position; g.attributes.normal = base.attributes.normal; g.attributes.uv = base.attributes.uv || new THREE.Float32BufferAttribute(new Float32Array(base.attributes.position.count * 2), 2);
    const r = new Float32Array(count * 4); for (let i = 0; i < r.length; i++) r[i] = Math.random(); g.setAttribute('aR', new THREE.InstancedBufferAttribute(r, 4)); g.instanceCount = count;
    const mt = gdMaterial(kind); mt.uniforms.uPl = VEX.uPl; mt.uniforms.uPlN = VEX.uPlN; if (kind === 2) mt.uniforms.uTuft.value = tuftTexture();
    const m = new THREE.Mesh(g, mt); m.frustumCulled = false; m.renderOrder = 3; m.visible = false; scene.add(m); return m;
  }
  function gdLayer(kind, li = 0) {
    const spec = kind === 2 ? Q.tuft : kind ? Q.trees : Q.grass && Q.grass[li]; if (!spec) return null;
    const key = kind === 2 ? 'u' : kind ? 't' : 'g' + li; let L2 = GD[key];
    if (!L2 || L2.n !== spec.n) { if (L2) { scene.remove(L2.mesh); L2.mesh.geometry.dispose(); } L2 = GD[key] = { mesh: gdMesh(kind, spec.n, li), n: spec.n, cx: 1e12, cz: 1e12, S: spec.r * 2.6 }; L2.mesh.material.uniforms.uR.value = spec.r; if (kind === 2) L2.mesh.material.uniforms.uInner.value = 28; }
    return L2;
  }
  async function gdRebuild(L2, cx, cz, kind) {
    if (kind !== 1 && VF.ready) { const u = L2.mesh.material.uniforms; for (const k of ['uMask', 'uHgt']) if (u[k].value && !u[k].value.userData.vf) u[k].value.dispose(); // d18: shared field, no per-layer rebuild
      u.uMask.value = VF.maskTex; u.uHgt.value = VF.hgtTex; u.uMO.value.set(VF.cx, VF.cz); u.uHO.value.set(VF.cx, VF.cz); u.uMS.value = VF.S; u.uHS.value = VF.S; L2.cx = VF.cx; L2.cz = VF.cz; L2.gen = VF.gen; L2.ready = true;
      const gy = vfH(camera.position.x, camera.position.z, 1); if (gy != null) GD.gy = gy; return; }
    const S = L2.S; const N = kind === 1 ? 1024 : L2.S < 60 ? 512 : 2048;
    const mask = await maskLayer(cx, cz, S, N, kind === 1 ? 'wood' : 'grass');
    const hs = await heightGrid(cx, cz, S, 24, true);
    const ht = new THREE.DataTexture(hs, 24, 24, THREE.RedFormat, THREE.FloatType); ht.minFilter = ht.magFilter = THREE.LinearFilter; ht.needsUpdate = true;
    const u = L2.mesh.material.uniforms; if (u.uMask.value) u.uMask.value.dispose(); if (u.uHgt.value) u.uHgt.value.dispose();
    u.uMask.value = mask; u.uHgt.value = ht; u.uMO.value.set(cx, cz); u.uHO.value.set(cx, cz); u.uMS.value = S; u.uHS.value = S * 24 / 23;
    L2.cx = cx; L2.cz = cz; L2.ready = true; if (hs[12 * 24 + 12] > -1e4) GD.gy = hs[12 * 24 + 12];
  }
  async function gdPlace() {
    // drop the ground camera onto open grass near the airport so the close-up shows blades, not concrete
    const cx = controls.target.x, cz = controls.target.z, S = 1600, N = 800, px2m = N / S;
    const g = await maskLayer(cx, cz, S, N, 'grass'); const d = g.image.getContext('2d').getImageData(0, 0, N, N).data; g.dispose();
    const G = (i, j) => i >= 0 && j >= 0 && i < N && j < N && d[((j | 0) * N + (i | 0)) * 4] > 200;
    const open = (i, j, rad) => { if (!G(i, j)) return false; for (let a = 0; a < 12; a++) { const an = a / 12 * 6.283; if (!G(i + Math.cos(an) * rad, j + Math.sin(an) * rad)) return false; } return true; };
    let best = null, bd = 1e12;
    for (let j = 4; j < N - 4; j += 4) for (let i = 4; i < N - 4; i += 4) { const dd = (i - N / 2) ** 2 + (j - N / 2) ** 2; if (dd < bd && open(i, j, 18 * px2m)) { bd = dd; best = [i, j]; } }
    if (!best) return false;
    let dir = 0, bc = -1; for (let a = 0; a < 24; a++) { const an = a / 24 * 6.283; let c = 0; for (let r = 2; r < 160; r += 2) { if (G(best[0] + Math.cos(an) * r * px2m, best[1] + Math.sin(an) * r * px2m)) c++; else break; } if (c > bc) { bc = c; dir = an; } }
    const px = cx + (best[0] / N - 0.5) * S, pz = cz + (best[1] / N - 0.5) * S;
    const h = await heightGrid(px, pz, 30, 2); const gy = (h[0] + h[1] + h[2] + h[3]) / 4;
    if (camMode !== 'ground') return true;
    const an = dir + 0.35; camera.position.set(px, gy + 1.5, pz); controls.target.set(px + Math.cos(an) * 25, gy + 0.3, pz + Math.sin(an) * 25); controls.update(); lastTargetPos.copy(controls.target);
    for (const k of ['g0', 'g1', 'g2', 't']) if (GD[k]) GD[k].cx = 1e12; if (TR) TR.cx = 1e12; if (CL) CL.cx = 1e12; if (GPT) GPT.cx = 1e12;
    return true;
  }

  // ---------------- real tree models (Poly Haven CC0, decimated to LOD0/LOD1 GLBs) near the camera ----------------
  // CPU places trees from the same OSM wood mask; nearest get LOD0 (~80k tris), then LOD1 (~10k), and the cheap
  // procedural GPU layer takes over beyond TR.r (it skips the inner ring so the two never double up).
  const TREE_SPECIES = [{ id: 'island_tree_02', h: [8, 15], kind: 'b' }, { id: 'tree_small_02', h: [9, 17], kind: 'b' }, { id: 'fir_tree_01', h: [14, 26], kind: 'c' }];
  // ---------------- landmarks: real (imported, assets/index.json) or procedural stand-ins, geo-placed ----------------
  // Real models dropped through tools/assets/import-assets.mjs are streamed by distance (lod2 > 6 km > lod1 > 1.5 km > lod0)
  // and auto-scaled to the true height (landmark) or footprint size (district). Until a real file exists, a hand-built
  // procedural model stands in. OSM building extrusions inside each footprint radius are suppressed.
  const LANDMARKS = [
    { id: 'eiffel', name: 'Eiffel Tower', lat: 48.85826, lon: 2.29450, h: 330, r: 75, hd: 43, asset: 'eiffel-tower-413ae06a-6753-47fb-ae88-9e602cbdbe08' },
    { id: 'pyramid', name: 'Louvre Pyramid', lat: 48.86100, lon: 2.33590, h: 21.6, r: 22, hd: -28, asset: 'louvre-museum-pyramid-paris-free-low-poly-3d-model' },
    { id: 'burj', name: 'Burj Khalifa', lat: 25.19720, lon: 55.27440, h: 828, r: 80, hd: 0, asset: 'burj-khalifa-model' },
    { id: 'burjalarab', name: 'Burj Al Arab', lat: 25.14118, lon: 55.18531, h: 321, r: 60, hd: 150 },
    { id: 'gherkin', name: '30 St Mary Axe', lat: 51.51448, lon: -0.08027, h: 180, r: 32, hd: 0, asset: '30-st-mary-axe-gherkin-london' },
    { id: 'shard', name: 'The Shard', lat: 51.50451, lon: -0.08649, h: 310, r: 40, hd: 20 },
    { id: 'bigben', name: 'Elizabeth Tower (Big Ben)', lat: 51.50073, lon: -0.12462, h: 96, r: 14, hd: 7 },
    { id: 'eye', name: 'London Eye', lat: 51.50330, lon: -0.11955, h: 135, r: 30, hd: 125 },
    { id: 'stpeters', name: "St Peter's Basilica", lat: 41.90219, lon: 12.45334, h: 136.6, r: 120, hd: -84, asset: 'vatican-city-3d-model' },
    { id: 'empire', name: 'Empire State Building', lat: 40.74844, lon: -73.98566, h: 443, r: 70, hd: 29 },
    { id: 'onewtc', name: 'One World Trade Center', lat: 40.71274, lon: -74.01338, h: 541, r: 45, hd: 29 },
    { id: 'goldengate', name: 'Golden Gate Bridge', lat: 37.81970, lon: -122.47870, h: 227, r: 0, hd: -4.2, sea: true },
    { id: 'cntower', name: 'CN Tower', lat: 43.64257, lon: -79.38706, h: 553, r: 40, hd: 0 },
    { id: 'needle', name: 'Space Needle', lat: 47.62049, lon: -122.34928, h: 184, r: 25, hd: 0 },
    { id: 'arch', name: 'Gateway Arch', lat: 38.62470, lon: -90.18478, h: 192, r: 0, hd: 30 },
    { id: 'opera', name: 'Sydney Opera House', lat: -33.85678, lon: 151.21530, h: 65, r: 110, hd: -30 },
    { id: 'petronas', name: 'Petronas Towers', lat: 3.15785, lon: 101.71165, h: 452, r: 80, hd: 0 },
    { id: 'taipei101', name: 'Taipei 101', lat: 25.03364, lon: 121.56475, h: 508, r: 55, hd: 0 },
    { id: 'mbs', name: 'Marina Bay Sands', lat: 1.28340, lon: 103.86070, h: 200, r: 170, hd: 20 },
  ];
  var LM = { cat: null, items: [], key: '', skyEnv: null, busy: false };
  fetch('assets/index.json').then((r) => r.ok ? r.json() : null).then((j) => { if (!j) return; LM.cat = j.assets || {}; LM.key = '';
    const sky = Object.values(LM.cat).find((a) => a.role === 'sky' && a.sky && /\.hdr$/.test(a.sky));
    if (sky) import('three/addons/loaders/RGBELoader.js').then(({ RGBELoader }) => new RGBELoader().load('assets/' + sky.sky, (t) => { t.mapping = THREE.EquirectangularReflectionMapping; LM.skyEnv = pmrem.fromEquirectangular(t).texture; t.dispose(); console.log('3D: IBL from', sky.name); }));
  }).catch(() => {});
  const lmTex = {};
  function lmCanvas(key, w, h, draw) { if (lmTex[key]) return lmTex[key]; const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return (lmTex[key] = t); }
  const lmRnd = (s) => () => ((s = (s * 16807) % 2147483647) / 2147483647);
  function lmWin(frame, glass, lit) { // one storey x one bay of curtain wall; tiled per mesh by real size
    return lmCanvas('w' + frame + glass, 128, 128, (g, w, h) => { const r = lmRnd(7); g.fillStyle = frame; g.fillRect(0, 0, w, h);
      for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { const v = r(); g.fillStyle = glass; g.globalAlpha = 0.75 + v * 0.25; g.fillRect(i * 32 + 3, j * 32 + 4, 26, 24); g.globalAlpha = v * 0.25; g.fillStyle = lit; g.fillRect(i * 32 + 3, j * 32 + 4, 26, 12); g.globalAlpha = 1; } }); }
  function lmMat(o) { const m = new THREE.MeshStandardMaterial({ color: o.c || 0xffffff, roughness: o.ro ?? 0.6, metalness: o.me ?? 0, side: o.ds ? THREE.DoubleSide : THREE.FrontSide, transparent: !!o.op, opacity: o.op || 1, alphaTest: o.at || 0 });
    if (o.map) { m.map = o.map.clone(); m.map.needsUpdate = true; m.map.repeat.set(o.rx || 1, o.ry || 1); } return curved(m); }
  const lattice = () => lmCanvas('lat', 128, 128, (g, w, h) => { g.clearRect(0, 0, w, h); g.strokeStyle = '#fff'; g.lineWidth = 9; g.strokeRect(0, 0, w, h); g.lineWidth = 6; g.beginPath(); g.moveTo(0, 0); g.lineTo(w, h); g.moveTo(w, 0); g.lineTo(0, h); g.stroke(); g.lineWidth = 3; g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.moveTo(0, h / 2); g.lineTo(w, h / 2); g.stroke(); });
  function lmBeam(p0, p1, r0, r1, mat, seg = 4) { const d = new THREE.Vector3().subVectors(p1, p0); const L = d.length(); const geo = new THREE.CylinderGeometry(r1, r0, L, seg, 1, true); geo.rotateY(Math.PI / 4); geo.translate(0, L / 2, 0);
    const m = new THREE.Mesh(geo, mat); m.position.copy(p0); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); return m; }
  function box(w, h, d, mat, x = 0, y = 0, z = 0) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y + h / 2, z); return m; }
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const LMB = {
    eiffel(G) { const lat = lattice(); const M = (rx, ry) => lmMat({ c: 0x7a6450, ro: 0.8, me: 0.3, map: lat, rx, ry, at: 0.4, ds: true }); const solid = lmMat({ c: 0x6b5844, ro: 0.7, me: 0.3 });
      for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { let prev = V(sx * 62, 0, sz * 62);
        for (let i = 1; i <= 6; i++) { const t = i / 6, y = 115 * t, o = 62 - 40 * (1 - Math.pow(1 - t, 1.5)); const p = V(sx * o, y, sz * o); G.add(lmBeam(prev, p, 13 - 6 * (i - 1) / 6, 13 - 6 * i / 6, M(2, 3))); prev = p; }
        G.add(lmBeam(V(sx * 20, 115, sz * 20), V(sx * 8, 195, sz * 8), 6.5, 4.5, M(2, 6))); G.add(lmBeam(V(sx * 8, 195, sz * 8), V(sx * 3.5, 276, sz * 3.5), 4.5, 2.6, M(2, 6))); }
      for (let k = 0; k < 4; k++) { const a = new THREE.Mesh(new THREE.TorusGeometry(33, 1.6, 5, 24, Math.PI), M(16, 1)); a.position.set(0, 3, 0); a.rotation.y = k * Math.PI / 2; a.translateZ(47); G.add(a); }
      G.add(box(72, 6, 72, M(12, 1), 0, 54)); G.add(box(42, 5, 42, M(8, 1), 0, 113)); G.add(box(14, 4, 14, M(3, 1), 0, 195)); G.add(box(9, 10, 9, solid, 0, 276)); G.add(lmBeam(V(0, 286, 0), V(0, 330, 0), 1.8, 0.4, solid, 6)); },
    pyramid(G) { const tex = lmCanvas('pyr', 128, 128, (g, w, h) => { g.fillStyle = '#9fb3bd'; g.fillRect(0, 0, w, h); g.strokeStyle = '#3a4248'; g.lineWidth = 4; g.beginPath(); for (let i = -w; i < 2 * w; i += 32) { g.moveTo(i, 0); g.lineTo(i + h, h); g.moveTo(i, h); g.lineTo(i + h, 0); } g.stroke(); });
      const m = new THREE.Mesh(new THREE.ConeGeometry(25, 21.6, 4, 1), lmMat({ c: 0xdde8ee, ro: 0.08, me: 0.6, map: tex, rx: 8, ry: 6, op: 0.88 })); m.rotation.y = Math.PI / 4; m.position.y = 10.8; G.add(m); },
    burj(G) { const gl = lmWin('#aab4bd', '#2c3a48', '#e8eef5'); const mat = (w, h) => lmMat({ c: 0xdfe6ec, ro: 0.15, me: 0.75, map: gl, rx: w / 16, ry: h / 16 });
      let y = 0; for (let i = 0; i < 27; i++) { const th = i < 1 ? 40 : 21; const L = Math.max(0, 70 * (1 - (y + th) / 640) - (i % 3) * 3);
        for (let w = 0; w < 3; w++) { const Lw = Math.max(0, L - ((i + w) % 3 === 0 ? 6 : 0)); if (Lw < 4) continue; const a = w * 2 * Math.PI / 3; const b = box(Lw, th, 30 - i * 0.25, mat(Lw, th)); b.position.set(Math.sin(a) * Lw / 2, y + th / 2, Math.cos(a) * Lw / 2); b.rotation.y = a + Math.PI / 2; G.add(b);
          const c = new THREE.Mesh(new THREE.CylinderGeometry(15 - i * 0.12, 15 - i * 0.12, th, 16), mat(40, th)); c.position.set(Math.sin(a) * Lw, y + th / 2, Math.cos(a) * Lw); G.add(c); }
        const core = new THREE.Mesh(new THREE.CylinderGeometry(19 - i * 0.3, 19 - i * 0.3, th, 6), mat(100, th)); core.position.y = y + th / 2; G.add(core); y += th; }
      G.add(lmBeam(V(0, y, 0), V(0, 828, 0), 10, 0.5, mat(30, 250), 6)); },
    burjalarab(G) { const s = new THREE.Shape(); s.moveTo(0, 0); for (let i = 0; i <= 20; i++) { const t = i / 20; s.lineTo(95 * Math.pow(Math.sin(Math.PI * (0.08 + 0.92 * t) / 1.02), 0.8) * (1 - t * 0.85), 300 * t); } s.lineTo(0, 300); s.lineTo(0, 0);
      const g = new THREE.ExtrudeGeometry(s, { depth: 46, bevelEnabled: false, curveSegments: 4 }); g.translate(0, 0, -23); g.rotateY(-Math.PI / 2); const m = new THREE.Mesh(g, lmMat({ c: 0xf4f4f0, ro: 0.4 })); G.add(m);
      G.add(lmBeam(V(0, 0, -30), V(0, 321, -10), 4, 1, lmMat({ c: 0xe8e8e8, ro: 0.4, me: 0.3 }), 6)); G.add(box(28, 4, 28, lmMat({ c: 0xcccccc }), 0, 200, 40)); },
    gherkin(G) { const pts = []; for (let i = 0; i <= 30; i++) { const y = 180 * i / 30; pts.push(new THREE.Vector2(Math.max(0.5, 28.5 * Math.sin(Math.PI * (0.16 + 0.84 * Math.pow(y / 180, 0.9))) + (y < 60 ? 2.5 * (1 - y / 60) : 0)), y)); }
      const tex = lmCanvas('gh', 256, 256, (g, w, h) => { g.fillStyle = '#7f95a6'; g.fillRect(0, 0, w, h); g.fillStyle = '#25313d'; for (let k = -6; k < 12; k++) { g.beginPath(); g.moveTo(k * 43, h); g.lineTo(k * 43 + 22, h); g.lineTo(k * 43 + 22 + 96, 0); g.lineTo(k * 43 + 96, 0); g.fill(); }
        g.strokeStyle = '#d7dde2'; g.lineWidth = 2.5; g.beginPath(); for (let i = -w; i < 2 * w; i += 16) { g.moveTo(i, 0); g.lineTo(i + h, h); g.moveTo(i, h); g.lineTo(i + h, 0); } g.stroke(); });
      G.add(new THREE.Mesh(new THREE.LatheGeometry(pts, 48), lmMat({ c: 0xffffff, ro: 0.2, me: 0.55, map: tex, rx: 4, ry: 6 }))); },
    shard(G) { const gl = lmWin('#c9d2d8', '#8fa5b5', '#ffffff'); const m = lmMat({ c: 0xeef3f6, ro: 0.1, me: 0.7, map: gl, rx: 5, ry: 18 });
      const c = new THREE.Mesh(new THREE.CylinderGeometry(5, 42, 288, 8, 1), m); c.rotation.y = Math.PI / 8; c.position.y = 144; G.add(c);
      for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + 0.3; G.add(lmBeam(V(Math.sin(a) * 6, 270, Math.cos(a) * 6), V(Math.sin(a) * 2.2, 310 - k * 3, Math.cos(a) * 2.2), 3.5, 0.3, m, 3)); } },
    bigben(G) { const st = lmCanvas('bb', 64, 128, (g, w, h) => { g.fillStyle = '#c9ad74'; g.fillRect(0, 0, w, h); g.fillStyle = '#5d4a2c'; for (let i = 0; i < 4; i++) g.fillRect(6 + i * 15, 10, 6, h - 20); });
      const m = lmMat({ c: 0xffffff, ro: 0.75, map: st, rx: 2, ry: 6 }); G.add(box(12, 55, 12, m)); G.add(box(15, 17, 15, lmMat({ c: 0xc6aa70, ro: 0.7 }), 0, 55)); G.add(box(12.5, 10, 12.5, m, 0, 72));
      const face = lmCanvas('clk', 128, 128, (g) => { g.fillStyle = '#c6aa70'; g.fillRect(0, 0, 128, 128); g.fillStyle = '#f2ead5'; g.beginPath(); g.arc(64, 64, 56, 0, 7); g.fill(); g.strokeStyle = '#222'; g.lineWidth = 3; for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; g.beginPath(); g.moveTo(64 + 46 * Math.sin(a), 64 - 46 * Math.cos(a)); g.lineTo(64 + 54 * Math.sin(a), 64 - 54 * Math.cos(a)); g.stroke(); } g.lineWidth = 5; g.beginPath(); g.moveTo(64, 64); g.lineTo(64, 24); g.moveTo(64, 64); g.lineTo(90, 70); g.stroke(); });
      for (let k = 0; k < 4; k++) { const p = new THREE.Mesh(new THREE.PlaneGeometry(13, 13), lmMat({ map: face })); p.position.y = 63.5; p.rotation.y = k * Math.PI / 2; p.translateZ(7.55); G.add(p); }
      const sp = new THREE.Mesh(new THREE.ConeGeometry(9, 14, 4), lmMat({ c: 0x3d4a3f, ro: 0.5, me: 0.4 })); sp.rotation.y = Math.PI / 4; sp.position.y = 89; G.add(sp); },
    eye(G) { const st = lmMat({ c: 0xf2f2f2, ro: 0.35, me: 0.6 }); const R = 60; const w = new THREE.Mesh(new THREE.TorusGeometry(R, 1.3, 6, 96), st); w.position.y = R + 15; G.add(w);
      const sp = []; for (let k = 0; k < 64; k++) { const a = k * Math.PI * 2 / 64; sp.push(0, R + 15, 0, Math.cos(a) * R, R + 15 + Math.sin(a) * R, 0); } const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3)); G.add(new THREE.LineSegments(lg, curved(new THREE.LineBasicMaterial({ color: 0xdddddd }))));
      const cap = lmMat({ c: 0xcfe3ee, ro: 0.1, me: 0.4, op: 0.9 }); for (let k = 0; k < 32; k++) { const a = k * Math.PI * 2 / 32; const c = new THREE.Mesh(new THREE.SphereGeometry(2.6, 10, 6), cap); c.scale.set(1, 0.8, 1.6); c.position.set(Math.cos(a) * (R + 2.5), R + 15 + Math.sin(a) * (R + 2.5), 0); G.add(c); }
      G.add(lmBeam(V(0, R + 15, 0), V(-30, 0, 18), 2, 3, st, 8)); G.add(lmBeam(V(0, R + 15, 0), V(-30, 0, -18), 2, 3, st, 8)); },
    stpeters(G) { const tv = lmMat({ c: 0xe2d6bd, ro: 0.85 }); const lead = lmMat({ c: 0x8c9a93, ro: 0.5, me: 0.5 });
      G.add(box(186, 45, 50, tv, -30, 0)); G.add(box(50, 45, 140, tv, 20, 0)); G.add(box(10, 50, 116, tv, -125, 0));
      const dr = new THREE.Mesh(new THREE.CylinderGeometry(22, 22, 30, 32), tv); dr.position.set(20, 60, 0); G.add(dr);
      const d = new THREE.Mesh(new THREE.SphereGeometry(21, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), lead); d.scale.y = 1.35; d.position.set(20, 75, 0); G.add(d);
      const ln = new THREE.Mesh(new THREE.CylinderGeometry(3.5, 4.5, 16, 12), tv); ln.position.set(20, 112, 0); G.add(ln); G.add(lmBeam(V(20, 120, 0), V(20, 136.6, 0), 1.6, 0.3, lead, 6)); },
    empire(G) { const lime = lmWin('#cfc5b2', '#3e4650', '#f1e6c8'); const m = (w, h) => lmMat({ c: 0xffffff, ro: 0.7, map: lime, rx: w / 14, ry: h / 15 });
      for (const [y0, y1, w, d] of [[0, 25, 129, 60], [25, 81, 92, 55], [81, 265, 60, 46], [265, 320, 50, 38], [320, 345, 30, 30], [345, 373, 18, 18]]) G.add(box(w, y1 - y0, d, m(w, y1 - y0), 0, y0));
      G.add(lmBeam(V(0, 373, 0), V(0, 443, 0), 2.2, 0.4, lmMat({ c: 0x9a9a9a, me: 0.6, ro: 0.4 }), 6)); },
    onewtc(G) { const gl = lmWin('#b9c3cc', '#4e6273', '#eef5fa'); const m = lmMat({ c: 0xe4ecf2, ro: 0.1, me: 0.8, map: gl, rx: 4, ry: 26 }); G.add(box(61, 56, 61, lmMat({ c: 0xbfc8cf, ro: 0.3, me: 0.6 })));
      const B = [[-30.5, -30.5], [30.5, -30.5], [30.5, 30.5], [-30.5, 30.5]], T = [[0, -21.5], [21.5, 0], [0, 21.5], [-21.5, 0]], p = [], uv = []; const y0 = 56, y1 = 417;
      for (let k = 0; k < 4; k++) { const b0 = B[k], b1 = B[(k + 1) % 4], t1 = T[(k + 1) % 4], t0 = T[k]; p.push(b0[0], y0, b0[1], b1[0], y0, b1[1], t1[0], y1, t1[1]); uv.push(0, 0, 1, 0, 0.5, 1); p.push(t0[0], y1, t0[1], b0[0], y0, b0[1], t1[0], y1, t1[1]); uv.push(0, 1, 0.5, 0, 1, 1); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals(); const t = new THREE.Mesh(g, m); m.side = THREE.DoubleSide; G.add(t);
      G.add(box(36, 6, 36, lmMat({ c: 0xd0d6da, me: 0.5, ro: 0.3 }), 0, 417)); G.add(lmBeam(V(0, 423, 0), V(0, 541, 0), 2.4, 0.6, lmMat({ c: 0xeeeeee, me: 0.5, ro: 0.3 }), 8)); },
    goldengate(G) { const io = lmMat({ c: 0xc0362c, ro: 0.55, me: 0.25 }); const H = 227, Z = 640, DY = 67;
      for (const z of [-Z, Z]) { for (const x of [-14, 14]) G.add(lmBeam(V(x, 0, z), V(x, H, z), 6.5, 4.5, io, 4)); for (const y of [DY + 8, 125, 170, 212]) G.add(box(28, 6, 5, io, 0, y, z)); G.add(box(40, 15, 26, lmMat({ c: 0x9c9890, ro: 0.9 }), 0, -8, z)); }
      G.add(box(27, 7, 2 * Z + 700, io, 0, DY - 7, 0)); const cab = [], sus = [];
      for (const x of [-14, 14]) { const P = []; for (let i = 0; i <= 64; i++) { const z = -Z + 2 * Z * i / 64; const y = DY + 6 + (H - DY - 6) * Math.pow(z / Z, 2); P.push(V(x, y, z)); if (i % 2 === 0) sus.push(x, y, z, x, DY, z); }
        cab.push(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P), 128, 0.6, 5), io));
        for (const s of [-1, 1]) cab.push(lmBeam(V(x, H, s * Z), V(x, DY, s * (Z + 343)), 0.6, 0.6, io, 5)); }
      cab.forEach((c) => G.add(c)); const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(sus, 3)); G.add(new THREE.LineSegments(lg, curved(new THREE.LineBasicMaterial({ color: 0x9c3026 })))); },
    cntower(G) { const co = lmMat({ c: 0xbdb8ae, ro: 0.85 }); for (let k = 0; k < 3; k++) { const a = k * Math.PI * 2 / 3; G.add(lmBeam(V(Math.sin(a) * 18, 0, Math.cos(a) * 18), V(Math.sin(a) * 6, 335, Math.cos(a) * 6), 8, 3, co, 6)); }
      G.add(lmBeam(V(0, 0, 0), V(0, 447, 0), 8, 5, co, 12)); const pod = new THREE.Mesh(new THREE.CylinderGeometry(21, 16, 24, 32), lmMat({ c: 0x8b8f93, ro: 0.4, me: 0.5 })); pod.position.y = 350; G.add(pod);
      const rg = new THREE.Mesh(new THREE.CylinderGeometry(16, 21, 10, 32), co); rg.position.y = 333; G.add(rg); const sp = new THREE.Mesh(new THREE.CylinderGeometry(8, 8, 9, 20), co); sp.position.y = 447; G.add(sp);
      G.add(lmBeam(V(0, 451, 0), V(0, 553, 0), 3.5, 0.6, lmMat({ c: 0xd8d4cc, ro: 0.6 }), 8)); },
    needle(G) { const w = lmMat({ c: 0xf3f3f1, ro: 0.45, me: 0.2 }); for (let k = 0; k < 3; k++) for (const s of [-1, 1]) { const a = k * Math.PI * 2 / 3 + s * 0.3, b = k * Math.PI * 2 / 3 - s * 0.25;
        G.add(lmBeam(V(Math.sin(a) * 20, 0, Math.cos(a) * 20), V(Math.sin(b) * 5, 113, Math.cos(b) * 5), 1.4, 1.1, w, 6)); G.add(lmBeam(V(Math.sin(b) * 5, 113, Math.cos(b) * 5), V(Math.sin(a) * 11, 152, Math.cos(a) * 11), 1.1, 1, w, 6)); }
      G.add(lmBeam(V(0, 0, 0), V(0, 160, 0), 4, 4, lmMat({ c: 0xcfcfcf }), 10)); const h = new THREE.Mesh(new THREE.CylinderGeometry(21, 14, 10, 40), w); h.position.y = 156; G.add(h);
      const gl = new THREE.Mesh(new THREE.CylinderGeometry(20, 20, 4, 40), lmMat({ c: 0x8fa4b0, ro: 0.1, me: 0.6 })); gl.position.y = 163; G.add(gl); const rf = new THREE.Mesh(new THREE.ConeGeometry(20, 6, 40), lmMat({ c: 0xd57a2c, ro: 0.5 })); rf.position.y = 168; G.add(rf); G.add(lmBeam(V(0, 170, 0), V(0, 184, 0), 0.9, 0.2, w, 6)); },
    arch(G) { const P = []; for (let i = 0; i <= 48; i++) { const t = i / 48 * 2 - 1, k = 2.2; P.push(V(t * 96, 192 * (1 - (Math.cosh(k * t) - 1) / (Math.cosh(k) - 1)), 0)); }
      G.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P), 160, 6.5, 3), lmMat({ c: 0xd9dde0, ro: 0.22, me: 0.95 }))); },
    opera(G) { G.add(box(185, 8, 120, lmMat({ c: 0xb79d7f, ro: 0.9 }), 0, 0, 0)); const tile = lmCanvas('op', 128, 128, (g, w, h) => { g.fillStyle = '#f4f1ea'; g.fillRect(0, 0, w, h); g.strokeStyle = '#d6d0c2'; g.lineWidth = 2; g.beginPath(); for (let i = 0; i < w; i += 16) { g.moveTo(i, 0); g.lineTo(i + 8, h); } g.stroke(); });
      const sm = lmMat({ c: 0xffffff, ro: 0.35, map: tile, rx: 6, ry: 6, ds: true });
      for (const [x0, s0] of [[-24, 1], [26, 0.82]]) for (let k = 0; k < 4; k++) { const s = (60 - k * 11) * s0; const m = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 10, -0.5, 1.0, 0, Math.PI / 2), sm); m.scale.set(s * 0.75, s * 1.05, s); m.position.set(x0 + (k % 2 ? -4 : 4) * s0, 8, -55 + k * 28); m.rotation.y = k % 2 ? Math.PI : 0; G.add(m); } },
    petronas(G) { const st = lmWin('#c7ccd1', '#55606b', '#f4f4f4'); const m = (h) => lmMat({ c: 0xffffff, ro: 0.25, me: 0.75, map: st, rx: 8, ry: h / 16 });
      const star = (r) => { const s = new THREE.Shape(); for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8, rr = i % 2 ? r * 0.82 : r; (i ? s.lineTo : s.moveTo).call(s, Math.sin(a) * rr, Math.cos(a) * rr); } return s; };
      for (const x of [-36, 36]) { for (const [y0, y1, r] of [[0, 175, 23], [175, 250, 21], [250, 300, 19], [300, 340, 16], [340, 372, 13], [372, 392, 10]]) { const g = new THREE.ExtrudeGeometry(star(r), { depth: y1 - y0, bevelEnabled: false }); g.rotateX(-Math.PI / 2); const t = new THREE.Mesh(g, m(y1 - y0)); t.position.set(x, y0, 0); G.add(t); }
        G.add(lmBeam(V(x, 392, 0), V(x, 452, 0), 3, 0.3, m(60), 8)); } G.add(box(52, 9, 6, m(9), 0, 170)); },
    taipei101(G) { const gl = lmWin('#4f6e6a', '#24413f', '#d9efe9'); const m = (h) => lmMat({ c: 0xffffff, ro: 0.2, me: 0.6, map: gl, rx: 5, ry: h / 16 }); const fr = (r0, r1, y0, h) => { const c = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, h, 4), m(h)); c.rotation.y = Math.PI / 4; c.position.y = y0 + h / 2; G.add(c); };
      fr(50, 42, 0, 100); for (let i = 0; i < 8; i++) fr(34, 41, 100 + i * 33, 33); fr(31, 24, 364, 30); fr(22, 16, 394, 54); G.add(lmBeam(V(0, 448, 0), V(0, 508, 0), 3.2, 0.5, m(60), 8)); },
    mbs(G) { const gl = lmWin('#c6ced4', '#596773', '#f2f2f2'); const m = lmMat({ c: 0xffffff, ro: 0.2, me: 0.6, map: gl, rx: 3, ry: 13 });
      for (const x of [-120, 0, 120]) { const a = box(40, 194, 24, m, x, 0, -12); a.rotation.x = 0.06; G.add(a); G.add(box(40, 194, 24, m, x, 0, 18)); }
      G.add(box(340, 8, 38, lmMat({ c: 0xe6e6e2, ro: 0.5 }), 37, 194, 0)); },
  };
  const lmLocal = (L) => toLocal(L.lat, L.lon);
  function lmHide(x, z) { for (const it of LM.items) { if (it.r && (x - it.x) ** 2 + (z - it.z) ** 2 < it.r * it.r) return true;
      const F = it.real && it.real.foot; if (F) { const h = (it.hd || 0) * D2R, dx = x - it.x, dz = z - it.z; // footprint half-extents along the model's x / z axes, rotated by heading
        if (Math.abs(dx * Math.cos(h) + dz * Math.sin(h)) < F[0] && Math.abs(dx * Math.sin(h) - dz * Math.cos(h)) < F[1]) return true; } } return false; }
  // Far-field city districts (1:1 georeferenced OSM/Blosm or calibrated Web-Mercator models): drawn only OUTSIDE the
  // area where live OSM buildings are loaded (rect hole) and outside real landmark footprints (circle holes), so the
  // two never double up - near the camera you get the detailed OSM city, beyond it (or above 6.5 km) the district skyline.
  const DH = { uHole: { value: new THREE.Vector4(0, 0, 0, 0) }, uHoleC: { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, 0, 0, 0)) } };
  function dhMat(m, near) { const prev = m.onBeforeCompile; m.onBeforeCompile = (sh, r) => { if (prev) prev(sh, r); Object.assign(sh.uniforms, DH);
      if (near) { // near-only detail model: visible only INSIDE the live-OSM area (it replaces OSM there); the far skyline model takes over outside
        sh.vertexShader = 'varying vec2 vHW;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vHW = (modelMatrix * vec4(transformed, 1.0)).xz;');
        sh.fragmentShader = 'uniform vec4 uHole; varying vec2 vHW;\n' + sh.fragmentShader.replace('void main() {', 'void main() {\n if (!(uHole.z > uHole.x && vHW.x > uHole.x - 40.0 && vHW.x < uHole.z + 40.0 && vHW.y > uHole.y - 40.0 && vHW.y < uHole.w + 40.0)) discard;'); return; }
      sh.vertexShader = 'varying vec2 vHW;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vHW = (modelMatrix * vec4(transformed, 1.0)).xz;');
      sh.fragmentShader = 'uniform vec4 uHole; uniform vec4 uHoleC[8]; varying vec2 vHW;\n' + sh.fragmentShader.replace('void main() {', 'void main() {\n if (uHole.z > uHole.x && vHW.x > uHole.x && vHW.x < uHole.z && vHW.y > uHole.y && vHW.y < uHole.w) discard;\n for (int i = 0; i < 8; i++) { if (uHoleC[i].z > 0.0 && distance(vHW, uHoleC[i].xy) < uHoleC[i].z) discard; }'); };
    m.customProgramCacheKey = () => (near ? 'dnear' : 'dhole'); return m; }
  function dhUpdate() { // hole = union bbox of loaded OSM tiles (local coords); circles = nearest real landmarks
    let x0 = 1e12, z0 = 1e12, x1 = -1e12, z1 = -1e12; const v = new THREE.Vector3();
    for (const [k, t] of osmTiles) { if (!t.group) continue; const [tx, ty] = k.split('/').map(Number); const z = 14;
      toLocal(y2lat(ty, z), x2lon(tx, z), 0, v); x0 = Math.min(x0, v.x); z0 = Math.min(z0, v.z); toLocal(y2lat(ty + 1, z), x2lon(tx + 1, z), 0, v); x1 = Math.max(x1, v.x); z1 = Math.max(z1, v.z); }
    if (x1 > x0) DH.uHole.value.set(x0 + 40, z0 + 40, x1 - 40, z1 - 40); else DH.uHole.value.set(0, 0, 0, 0);
    const cp = camera.position; const lm = LM.items.filter((it) => it.real && !it.real.hole && !(it.real.fit && it.real.fit.mode === 'near') && (it.r || it.real.foot)).map((it) => it.r ? it : { ...it, r: Math.hypot(it.real.foot[0], it.real.foot[1]) * 0.75 }).sort((a, b) => Math.hypot(a.x - cp.x, a.z - cp.z) - Math.hypot(b.x - cp.x, b.z - cp.z));
    for (let i = 0; i < 8; i++) { const it = lm[i]; DH.uHoleC.value[i].set(it ? it.x : 0, it ? it.z : 0, it ? it.r * 1.3 : 0, 0); } }
  function lmItems() { // landmark list for the current origin (real catalog entries take over their procedural twin)
    const k = origin.lat.toFixed(5) + ',' + origin.lon.toFixed(5) + (LM.cat ? 'c' : ''); if (LM.key === k) return; LM.key = k;
    for (const it of LM.items) if (it.obj) { it.obj.parent && it.obj.parent.remove(it.obj); it.obj.traverse((o) => { o.geometry && o.geometry.dispose(); }); }
    const cat = LM.cat || {}; const used = new Set(); const items = [];
    for (const L of LANDMARKS) { const a = L.asset && cat[L.asset] && cat[L.asset].lods ? cat[L.asset] : null; if (a) used.add(L.asset);
      items.push({ ...L, ...(a ? { lat: a.lat, lon: a.lon, hd: a.hd, h: a.h, size: a.size, r: a.r ?? L.r, real: a } : {}) }); }
    for (const [slug, a] of Object.entries(cat)) if (!used.has(slug) && a.lods && (a.lat != null || a.inst) && (a.role === 'landmark' || a.role === 'district')) {
      if (a.inst) a.inst.forEach(([lat, lon, hd], i) => items.push({ id: slug + '#' + i, name: a.name, lat, lon, h: a.h, size: a.size, r: a.r || 0, hd: hd || 0, real: a }));
      else items.push({ id: slug, name: a.name, lat: a.lat, lon: a.lon, h: a.h, size: a.size, r: a.r || 0, hd: a.hd || 0, real: a }); }
    LM.items = items.map((it) => { const p = lmLocal(it); return { ...it, x: p.x, z: p.z, obj: null, lod: -1 }; }).filter((it) => Math.hypot(it.x, it.z) < 400000);
  }
  async function lmGround(x, z) { const g = groundAt(x, z); if (g != null) return g; try { return (await heightGrid(x, z, 1, 2))[0]; } catch { return 0; } }
  // Remove baked terrain from a city model: ground = grey opening (min then max filter) of the vertex height field on a
  // ~25 m grid; triangles that never rise more than 4 m above it are terrain/streets and are dropped (model units).
  function stripTerrain(obj, F) { obj.updateMatrixWorld(true); const cs = 25 / F.s, tol = 4 / (F.vs || F.s); const v = new THREE.Vector3(); const meshes = [];
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    obj.traverse((o) => { if (!o.isMesh || !o.geometry.index) return; const P = o.geometry.attributes.position, W = new Float32Array(P.count * 3);
      for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld); W[i * 3] = v.x; W[i * 3 + 1] = v.y; W[i * 3 + 2] = v.z; x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); z0 = Math.min(z0, v.z); z1 = Math.max(z1, v.z); } meshes.push([o, W]); });
    const nx = Math.ceil((x1 - x0) / cs) + 1, nz = Math.ceil((z1 - z0) / cs) + 1, G = new Float32Array(nx * nz).fill(Infinity), ci = (x, z) => Math.min(nz - 1, Math.floor((z - z0) / cs)) * nx + Math.min(nx - 1, Math.floor((x - x0) / cs));
    for (const [, W] of meshes) for (let i = 0; i < W.length; i += 3) { const k = ci(W[i], W[i + 2]); if (W[i + 1] < G[k]) G[k] = W[i + 1]; }
    const filt = (A, f, R) => { const B = new Float32Array(A.length); for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { let m = f === Math.min ? Infinity : -Infinity;
        for (let dj = -R; dj <= R; dj++) for (let di = -R; di <= R; di++) { const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= nx || b >= nz) continue; const q = A[b * nx + a]; if (q !== Infinity) m = f(m, q); } B[j * nx + i] = m; } return B; };
    const ground = filt(filt(G, Math.min, 2), Math.max, 2);
    for (const [o, W] of meshes) { const I = o.geometry.index.array, keep = []; const up = (i) => W[i * 3 + 1] - ground[ci(W[i * 3], W[i * 3 + 2])];
      for (let t = 0; t < I.length; t += 3) if (Math.max(up(I[t]), up(I[t + 1]), up(I[t + 2])) > tol) keep.push(I[t], I[t + 1], I[t + 2]);
      o.geometry.setIndex(keep); } }
  async function lmPlace(it, lod) {
    let obj; if (it.real) { const f = it.real.lods[Math.min(lod, it.real.lods.length - 1)].file; const g = await gltf.loadAsync('assets/' + f); obj = g.scene;
        const F = it.real.fit; const inner = new THREE.Group();
        const nearM = !!(F && F.mode === 'near'), mergeM = !!(it.real.hole || nearM || it.real.merge), strip = F ? (F.strip || (it.real.hole ? 'flat' : 'none')) : 'none';
        if (F && strip === 'terrain') stripTerrain(obj, F);
        if (F && strip === 'flat') { obj.updateMatrixWorld(true); const v = new THREE.Vector3(), lim = (F.gy || 0) + 2.5 / (F.vs || F.s); // strip flat ground/area sheets (< 2.5 m) so they never cover the terrain
          obj.traverse((o) => { const gm = o.isMesh && o.geometry; if (!gm || !gm.index) return; const P = gm.attributes.position, I = gm.index.array, keep = [];
            const ys = new Float32Array(P.count); for (let i = 0; i < P.count; i++) ys[i] = v.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld).y;
            for (let t = 0; t < I.length; t += 3) if (Math.max(ys[I[t]], ys[I[t + 1]], ys[I[t + 2]]) > lim) keep.push(I[t], I[t + 1], I[t + 2]);
            if (keep.length < I.length) gm.setIndex(keep); }); }
        if (mergeM) { obj.updateMatrixWorld(true); // merge every material/mesh into ONE vertex-coloured, flat-shaded draw call (London alone has ~270 materials)
          const parts = []; const c = new THREE.Color();
          obj.traverse((o) => { if (!o.isMesh || !o.geometry.index || !o.geometry.index.count) return; const m = Array.isArray(o.material) ? o.material[0] : o.material; const n = (m.name || '').toLowerCase();
            c.copy(m.color || c.setHex(0xc4c2bd)); if (it.real.tint) c.set(it.real.tint); else if (n === 'wall') c.setHex(0xcdc6b8); else if (n === 'roof') c.setHex(0x8e8c88); else if (c.r + c.g + c.b > 2.7) c.setHex(0xc4c2bd);
            const P = o.geometry.attributes.position, gm = new THREE.BufferGeometry(), pos = new Float32Array(P.count * 3), col = new Float32Array(P.count * 3), v = new THREE.Vector3();
            for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld); pos.set([v.x, v.y, v.z], i * 3); col.set([c.r, c.g, c.b], i * 3); }
            gm.setAttribute('position', new THREE.BufferAttribute(pos, 3)); gm.setAttribute('color', new THREE.BufferAttribute(col, 3)); gm.setIndex(Array.from(o.geometry.index.array)); parts.push(gm); });
          const mg = parts.length ? mergeGeometries(parts, false) : null; parts.forEach((g) => g.dispose());
          if (mg) { const mm = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.85, metalness: 0, name: 'district' }); obj = new THREE.Group(); obj.add(new THREE.Mesh(mg, mm)); } }
        if (F) { obj.position.set(-F.anchor[0], -(F.gy || 0), -F.anchor[1]); inner.add(obj); inner.scale.set(F.s, F.vs || F.s, F.s); } // georeferenced 1:1 (model point `anchor` = lat/lon)
        else { const bb = new THREE.Box3().setFromObject(obj), sz = bb.getSize(new THREE.Vector3()); const k = it.h ? it.h / Math.max(sz.y, 1e-6) : (it.size || 100) / Math.max(sz.x, sz.z, 1e-6);
          obj.position.set(-(bb.min.x + bb.max.x) / 2, -bb.min.y, -(bb.min.z + bb.max.z) / 2); inner.add(obj); inner.scale.setScalar(k); }
        obj = inner; const far = !!it.real.hole, near = !!(F && F.mode === 'near');
        obj.traverse((o) => { if (o.isMesh) { o.castShadow = !far && !near && !it.real.merge; o.receiveShadow = true; const ms = Array.isArray(o.material) ? o.material : [o.material]; ms.forEach((m) => { if (near) dhMat(m, true); if (it.real.tint && !m.map && m.name !== 'district') { m.color.set(it.real.tint); m.roughness = 0.7; m.metalness = 0.35; } if (far) { dhMat(m); const n = (m.name || '').toLowerCase(); if (n === 'district') {} else if (n === 'wall') m.color.setHex(0xcdc6b8); else if (n === 'roof') m.color.setHex(0x8e8c88); else if (m.color.r + m.color.g + m.color.b > 2.7) m.color.setHex(0xc4c2bd); m.roughness = 0.85; m.metalness = 0; } curved(m); }); } }); }
    else { obj = new THREE.Group(); LMB[it.id](obj); obj.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; }); }
    const G = new THREE.Group(); G.add(obj); G.rotation.y = -(it.hd || 0) * D2R; G.position.set(it.x, it.sea ? 0 : (await lmGround(it.x, it.z)) - (it.real && it.real.hole ? 3 : 0.5), it.z); G.name = 'lm:' + it.id; G.userData.lm = it.name;
    if (it.obj) { scene.remove(it.obj); it.obj.traverse((o) => o.geometry && o.geometry.dispose()); } it.obj = G; it.lod = lod; G.name = 'lm:' + it.id; scene.add(G);
  }
  function lmUpdate() {
    if (C3D.scene !== 'land' || LM.busy) return; lmItems(); const cp = camera.position;
    try { dhUpdate(); } catch (e) {}
    for (const it of LM.items) { const far = it.real && (it.real.hole || (it.real.fit && it.real.fit.mode === 'near')); const d = Math.hypot(cp.x - it.x, cp.z - it.z); const range = far ? 45000 : Math.max(30000, (it.h || 200) * 110);
      if (d > range * 1.2) { if (it.obj) { scene.remove(it.obj); it.obj.traverse((o) => o.geometry && o.geometry.dispose()); it.obj = null; it.lod = -1; } continue; }
      if (d > range) continue; const lod = it.real ? (far ? (d > 22000 ? 2 : d > 10000 ? 1 : 0) : d > 6000 ? 2 : d > 1500 ? 1 : 0) : 0;
      if (it.lod !== lod) { LM.busy = true; lmPlace(it, lod).catch((e) => { console.warn('3D: landmark failed', it.id, e); it.lod = lod; }).finally(() => { LM.busy = false; }); return; } }
  }
  window.__LM = () => LM;
  window.__LMVIEW = (id, d, el = 0.25, az = 0.6) => { lmItems(); const it = LM.items.find((i) => i.id === id); if (!it) return 'none'; const gy = it.obj ? it.obj.position.y : 0; const ty = gy + (it.h || 100) * 0.4;
    controls.target.set(it.x, ty, it.z); camera.position.set(it.x + d * Math.sin(az) * Math.cos(el), ty + d * Math.sin(el), it.z + d * Math.cos(az) * Math.cos(el)); controls.update(); return { id, x: it.x, z: it.z, gy, placed: !!it.obj, real: !!it.real }; };

  // ---------------- real grass/flower clumps (CGTrader grass pack, imported via tools/assets) ----------------
  // Within ~20 m of a ground camera, on the same OSM grass mask as the blade layer, instanced high-poly clumps
  // (grass, wild/dry clumps, clover, daisies, dandelions, weeds) sit among the GPU blades.
  var CL = { ready: false, loading: false, failed: false, sp: [], cx: 1e12, cz: 1e12, busy: false, n: 0 };
  function clCfg() { return Q === QUAL.ultra ? { r: 26, step: 0.75, max: 1200 } : Q.grass ? { r: 18, step: 0.8, max: 600 } : null; }
  function clLoad() {
    const a = LM.cat && Object.values(LM.cat).find((x) => x.clumps); if (!a) return; CL.loading = true;
    gltf.loadAsync('assets/' + a.clumps.file).then((g) => { const C = clCfg();
      for (const node of g.scene.children) { const parts = []; node.updateMatrixWorld(true);
        node.traverse((o) => { if (!o.isMesh) return; const m = o.material.clone(); m.side = THREE.DoubleSide; if (m.map) { m.alphaTest = 0.45; m.transparent = false; } m.envMapIntensity = 0.5; curved(m);
          const geo = o.geometry.clone(); geo.applyMatrix4(o.matrixWorld); const im = new THREE.InstancedMesh(geo, m, C ? C.max : 600); im.count = 0; im.frustumCulled = false; im.castShadow = false; im.receiveShadow = true; im.renderOrder = 3; scene.add(im); parts.push(im); });
        const nm = node.name || ''; const bb = new THREE.Box3().setFromObject(node); CL.sp.push({ name: nm, parts, w: /clump|grass/.test(nm) ? 3 : 1, hm: Math.max(0.05, bb.max.y - bb.min.y) }); }
      return clPatch(C);
    }).then(() => { CL.wsum = CL.sp.reduce((t, x) => t + x.w, 0); CL.ready = true; console.log('3D: grass clumps', CL.sp.map((x) => x.name).join(','));
    }).catch((e) => { CL.failed = true; console.warn('3D: clumps failed', e); });
  }
  // CGTrader "Wild Grass Patch" (grass.fbx, ~1.9 x 0.9 m, untextured): LOD1 joins the near clump mix; LOD2 fills a sparse
  // mid ring (CF) out to ~55 m so the transition from real clumps to GPU blades isn't a hard edge. Tinted per instance.
  const GP_COL = [0x6f8f3a, 0x7c9a40, 0x5f7f34, 0x8b9a4a, 0x93a356];
  function gpMat(base) { const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, metalness: 0, side: THREE.DoubleSide, envMapIntensity: 0.4 }); curved(m); return m; }
  async function clPatch(C) {
    const a = LM.cat && Object.values(LM.cat).find((x) => x.role === 'biome-grass' && x.lods && x.lods.length); if (!a) return;
    const mk = async (file, max) => { const g = await gltf.loadAsync('assets/' + file); g.scene.updateMatrixWorld(true); const parts = [];
      g.scene.traverse((o) => { if (!o.isMesh) return; const geo = o.geometry.clone(); geo.applyMatrix4(o.matrixWorld); const im = new THREE.InstancedMesh(geo, gpMat(), max); im.count = 0; im.frustumCulled = false; im.receiveShadow = true; im.renderOrder = 3;
        im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3); const cc = new THREE.Color(); for (let i = 0; i < max; i++) { cc.setHex(GP_COL[i % GP_COL.length]).multiplyScalar(0.85 + 0.3 * ((i * 0.6180339) % 1)); im.setColorAt(i, cc); } im.instanceColor.needsUpdate = true; scene.add(im); parts.push(im); });
      return parts; };
    const near = await mk(a.lods[Math.min(1, a.lods.length - 1)].file, C ? C.max : 600); CL.sp.push({ name: 'wild_grass_patch', parts: near, w: 4, ky: 0.3 / 0.94, hm: 0.94 }); // d17: 0.94 m model -> ~30 cm
    const far = await mk(a.lods[a.lods.length - 1].file, CF.max()); CF.parts = far; CF.ready = true;
  }
  var CF = { parts: [], ready: false, busy: false, cx: 1e12, cz: 1e12, n: 0, max: () => (Q === QUAL.ultra ? 1600 : 900), rin: () => (clCfg() ? clCfg().r * 0.8 : 18), rout: () => (Q === QUAL.ultra ? 60 : 48) };
  async function cfRebuild(cx, cz) {
    const R = CF.rout(), Rin = CF.rin(), S = R * 2, N = 192, st = Q === QUAL.ultra ? 2.2 : 2.8; const m = await maskLayer(cx, cz, S, N, 'grass'); const d = m.image.getContext('2d').getImageData(0, 0, N, N).data; m.dispose();
    const hs = await heightGrid(cx, cz, S, 8, true); const H = (x, z) => { const fx = Math.min(6.999, Math.max(0, ((x - cx) / S + 0.5) * 7)), fz = Math.min(6.999, Math.max(0, ((z - cz) / S + 0.5) * 7)); const i = fx | 0, j = fz | 0, tx = fx - i, tz = fz - j; return (hs[j * 8 + i] * (1 - tx) + hs[j * 8 + i + 1] * tx) * (1 - tz) + (hs[(j + 1) * 8 + i] * (1 - tx) + hs[(j + 1) * 8 + i + 1] * tx) * tz; };
    const hsh = (x, y) => { let h = (Math.floor(x) * 374761393 + Math.floor(y) * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
    const M = new THREE.Matrix4(), Qt = new THREE.Quaternion(), V = new THREE.Vector3(), Sv = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0); let n = 0; const max = CF.max();
    for (let gz = Math.floor((cz - R) / st); gz <= (cz + R) / st && n < max; gz++) for (let gx = Math.floor((cx - R) / st); gx <= (cx + R) / st && n < max; gx++) {
      const x = (gx + 0.5 * hsh(gx, gz)) * st, z = (gz + 0.5 * hsh(gz + 5, gx + 9)) * st; const dd = Math.hypot(x - cx, z - cz); if (dd > R || dd < Rin) continue;
      const u = ((x - cx) / S + 0.5) * N | 0, v = ((z - cz) / S + 0.5) * N | 0; if (u < 0 || v < 0 || u >= N || v >= N || d[(v * N + u) * 4] < 128) continue;
      const hy = H(x, z); if (hy < -1e4) continue; const r = hsh(gx + 3, gz + 17), k = 1.1 + 0.8 * r; M.compose(V.set(x, hy - 0.05, z), Qt.setFromAxisAngle(up, r * 6.283), Sv.set(k * 0.8, (0.22 + 0.12 * hsh(gz, gx)) / 0.94, k * 0.8)); for (const im of CF.parts) im.setMatrixAt(n, M); n++; }
    for (const im of CF.parts) { im.count = n; im.instanceMatrix.needsUpdate = true; } CF.cx = cx; CF.cz = cz; CF.n = n;
  }
  async function clRebuild(cx, cz) {
    const C = clCfg(); const S = C.r * 2, N = 128; const m = await maskLayer(cx, cz, S, N, 'grass'); const d = m.image.getContext('2d').getImageData(0, 0, N, N).data; m.dispose();
    const HG = GT.ready ? 14 : 6, NN = HG - 1; const hs = await heightGrid(cx, cz, S, HG, true); const H = (x, z) => { const fx = Math.min(NN - 0.001, Math.max(0, ((x - cx) / S + 0.5) * NN)), fz = Math.min(NN - 0.001, Math.max(0, ((z - cz) / S + 0.5) * NN)); const i = fx | 0, j = fz | 0, tx = fx - i, tz = fz - j; return (hs[j * HG + i] * (1 - tx) + hs[j * HG + i + 1] * tx) * (1 - tz) + (hs[(j + 1) * HG + i] * (1 - tx) + hs[(j + 1) * HG + i + 1] * tx) * tz; };
    const hsh = (x, y) => { let h = (Math.floor(x) * 374761393 + Math.floor(y) * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
    const pts = []; const st = C.step;
    for (let gz = Math.floor((cz - C.r) / st); gz <= (cz + C.r) / st; gz++) for (let gx = Math.floor((cx - C.r) / st); gx <= (cx + C.r) / st; gx++) {
      const x = (gx + 0.1 + 0.8 * hsh(gx, gz)) * st, z = (gz + 0.1 + 0.8 * hsh(gz + 7, gx + 3)) * st; const dd = Math.hypot(x - cx, z - cz); if (dd > C.r) continue;
      const u = ((x - cx) / S + 0.5) * N | 0, v = ((z - cz) / S + 0.5) * N | 0; if (u < 0 || v < 0 || u >= N || v >= N || d[(v * N + u) * 4] < 128) continue; pts.push({ x, z, dd, r: hsh(gx + 11, gz + 13), q: hsh(gx * 3 + 1, gz * 5 + 2) }); }
    pts.sort((a, b) => a.dd - b.dd); const cnt = CL.sp.map(() => 0); const M = new THREE.Matrix4(), Qt = new THREE.Quaternion(), V = new THREE.Vector3(), Sv = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0); let n = 0;
    for (const p of pts) { if (n >= C.max) break; let t = p.q * CL.wsum, si = 0; while (si < CL.sp.length - 1 && (t -= CL.sp[si].w) > 0) si++; const sp = CL.sp[si]; const j = cnt[si]; if (j >= C.max) continue;
      const hy = H(p.x, p.z); if (hy < -1e4) continue; const k = 1.0 + 0.7 * p.r; M.compose(V.set(p.x, hy - 0.03, p.z), Qt.setFromAxisAngle(up, p.r * 6.283), Sv.set(k, Math.min(k * (0.85 + 0.3 * ((p.r * 7) % 1)) * (sp.ky || 1), 0.32 / (sp.hm || 0.2)), k)); for (const im of sp.parts) im.setMatrixAt(j, M); cnt[si]++; n++; }
    CL.sp.forEach((sp, si) => sp.parts.forEach((im) => { im.count = cnt[si]; im.instanceMatrix.needsUpdate = true; })); CL.cx = cx; CL.cz = cz; CL.n = n;
  }
  function clUpdate(now, agl, on) {
    const C = clCfg(); const vis = !!C && on && !CL.failed && ((camMode === 'ground' && agl < 120) || (camMode !== 'cockpit' && camMode !== 'airport' && agl < 40)); CL.dbg = { agl: Math.round(agl), camMode, on, C: !!C };
    if (vis && !CL.ready && !CL.loading) clLoad();
    for (const sp of CL.sp) for (const im of sp.parts) im.visible = vis; if (!vis) for (const im of CF.parts) im.visible = false;
    if (!vis || !CL.ready || CL.busy) return;
    if (Math.hypot(camera.position.x - CL.cx, camera.position.z - CL.cz) > C.r * 0.3 || (GD.dirty && now - (CL.t || 0) > 4000)) { CL.busy = true; CL.t = now; clRebuild(camera.position.x, camera.position.z).catch(() => {}).finally(() => { CL.busy = false; }); }
    for (const im of CF.parts) im.visible = vis && CF.ready;
    if (CF.ready && !CF.busy && (Math.hypot(camera.position.x - CF.cx, camera.position.z - CF.cz) > CF.rout() * 0.25 || (GD.dirty && now - (CF.t || 0) > 4000))) { CF.busy = true; CF.t = now; cfRebuild(camera.position.x, camera.position.z).catch(() => {}).finally(() => { CF.busy = false; }); }
  }
  // ---------------- sand dunes (CGTrader 14 m dune patch, decimated to 17k tris) on OSM sand / beach / dune areas ----------------
  // Ground camera only; patches are rotated, slightly scaled and sunk so their edges dip under the terrain instead of tiling.
  var DN = { ready: false, loading: false, failed: false, im: null, cx: 1e12, cz: 1e12, busy: false, n: 0 };
  function dnLoad() { DN.loading = true;
    gltf.loadAsync('assets/desert-dunes/dune.glb').then((g) => { g.scene.updateMatrixWorld(true); let geo = null; g.scene.traverse((o) => { if (o.isMesh && !geo) { geo = o.geometry.clone(); geo.applyMatrix4(o.matrixWorld); } });
      geo.computeBoundingBox(); const c = geo.boundingBox.getCenter(new THREE.Vector3()); geo.translate(-c.x, -geo.boundingBox.min.y, -c.z); if (!geo.attributes.normal) geo.computeVertexNormals();
      const m = new THREE.MeshStandardMaterial({ color: 0xd2b888, roughness: 0.96, metalness: 0, envMapIntensity: 0.35 }); curved(m);
      const im = new THREE.InstancedMesh(geo, m, 80); im.count = 0; im.frustumCulled = false; im.receiveShadow = true; im.castShadow = false; scene.add(im); DN.im = im; DN.ready = true; console.log('3D: sand dunes ready');
    }).catch((e) => { DN.failed = true; console.warn('3D: dunes failed', e); }); }
  async function dnRebuild(cx, cz) {
    const R = Q === QUAL.ultra ? 70 : 50, S = R * 2, N = 96, st = 11; const mk = await maskLayer(cx, cz, S, N, 'sand'); const d = mk.image.getContext('2d').getImageData(0, 0, N, N).data; mk.dispose();
    const hs = await heightGrid(cx, cz, S, 8); const H = (x, z) => { const fx = Math.min(6.999, Math.max(0, ((x - cx) / S + 0.5) * 7)), fz = Math.min(6.999, Math.max(0, ((z - cz) / S + 0.5) * 7)); const i = fx | 0, j = fz | 0, tx = fx - i, tz = fz - j; return (hs[j * 8 + i] * (1 - tx) + hs[j * 8 + i + 1] * tx) * (1 - tz) + (hs[(j + 1) * 8 + i] * (1 - tx) + hs[(j + 1) * 8 + i + 1] * tx) * tz; };
    const M = new THREE.Matrix4(), Qt = new THREE.Quaternion(), V = new THREE.Vector3(), Sv = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0); let n = 0;
    for (let gz = Math.floor((cz - R) / st); gz <= (cz + R) / st; gz++) for (let gx = Math.floor((cx - R) / st); gx <= (cx + R) / st; gx++) { if (n >= 80) break;
      const x = gx * st, z = gz * st; if (Math.hypot(x - cx, z - cz) > R) continue; const u = ((x - cx) / S + 0.5) * N | 0, v = ((z - cz) / S + 0.5) * N | 0; if (u < 0 || v < 0 || u >= N || v >= N || d[(v * N + u) * 4] < 128) continue;
      const r = ((Math.imul(gx, 73856093) ^ Math.imul(gz, 19349663)) >>> 0) / 4294967296; const k = 0.9 + 0.35 * r;
      M.compose(V.set(x, H(x, z) - 0.55 * k, z), Qt.setFromAxisAngle(up, r * 6.283), Sv.set(k, k * (0.7 + 0.6 * ((r * 13) % 1)), k)); DN.im.setMatrixAt(n++, M); }
    DN.im.count = n; DN.im.instanceMatrix.needsUpdate = true; DN.cx = cx; DN.cz = cz; DN.n = n;
  }
  function dnUpdate(now, agl, on) {
    const vis = !!Q.grass && on && camMode === 'ground' && agl < 150 && !DN.failed;
    if (vis && !DN.ready && !DN.loading) dnLoad(); if (DN.im) DN.im.visible = vis && DN.n > 0; if (!vis || !DN.ready || DN.busy) return;
    if (Math.hypot(camera.position.x - DN.cx, camera.position.z - DN.cz) > 20 || (GD.dirty && now - (DN.t || 0) > 4000)) { DN.busy = true; DN.t = now; dnRebuild(camera.position.x, camera.position.z).catch(() => {}).finally(() => { DN.busy = false; }); }
  }
  window.__CL = () => Object.assign(CL, { cf: { ready: CF.ready, n: CF.n } });
  var TR = { ready: false, loading: false, sp: [], busy: false, cx: 1e12, cz: 1e12, r: 0, n: 0 };
  // quantized (KHR_mesh_quantization) GLBs keep the dequantisation in the node transform: bake it (as float) for instancing
  function bakeGeo(m) { const g = m.geometry.clone(); for (const k of Object.keys(g.attributes)) { const a = g.attributes[k]; if (a.isInterleavedBufferAttribute || a.normalized || !(a.array instanceof Float32Array)) { const f = new Float32Array(a.count * a.itemSize);
      for (let i = 0; i < a.count; i++) for (let c = 0; c < a.itemSize; c++) f[i * a.itemSize + c] = a.getComponent ? a.getComponent(i, c) : [a.getX(i), a.getY(i), a.getZ(i), a.getW(i)][c]; g.setAttribute(k, new THREE.BufferAttribute(f, a.itemSize)); } }
    m.updateWorldMatrix(true, false); g.applyMatrix4(m.matrixWorld); return g; }
  // d14 hybrid: CGTrader "untitled-plane-14m" (a 14.5 m displaced earth patch, FBX2glTF → gltf-transform LODs) scattered
  // sparsely on open ground, sunk so only its relief breaks up flat grass. LOD1 near, LOD2 far; instanced (2 draw calls).
  var GPT = { ready: false, loading: false, failed: false, inst: [], cx: 1e12, cz: 1e12, busy: false, n: 0 };
  function gptLoad() { if (!LM.cat) return; const a = Object.values(LM.cat).find((x) => x.role === 'ground-patch' && x.lods && x.lods.length > 2); if (!a) { GPT.failed = true; return; } GPT.loading = true; GPT.a = a;
    Promise.all([1, 2].map((l) => gltf.loadAsync('assets/' + a.lods[l].file))).then((gs) => { GPT.inst = gs.map((g, li) => { const ims = []; g.scene.traverse((m) => { if (!m.isMesh) return; const mat = m.material.clone(); mat.roughness = 0.95; mat.metalness = 0; curved(mat);
      const im = new THREE.InstancedMesh(bakeGeo(m), mat, 160); im.count = 0; im.frustumCulled = false; im.receiveShadow = true; im.castShadow = !li; im.renderOrder = 2; im.name = 'gpatch'; scene.add(im); ims.push(im); }); return ims; }); GPT.ready = true; })
      .catch((e) => { GPT.failed = true; console.warn('ground patches', e); }); }
  async function gptRebuild(cx, cz) { const sc = GPT.a.scatter || {}; const R = sc.maxDist || 650, S = R * 2, N = 256, st = Math.sqrt(10000 / (sc.perHa || 0.5));
    const m = await maskLayer(cx, cz, S, N, sc.mask || 'grass'); const d = m.image.getContext('2d').getImageData(0, 0, N, N).data; m.dispose();
    const hs = await heightGrid(cx, cz, S, 16, true); const H = (x, z) => { const fx = Math.min(14.999, Math.max(0, ((x - cx) / S + 0.5) * 15)), fz = Math.min(14.999, Math.max(0, ((z - cz) / S + 0.5) * 15)); const i = fx | 0, j = fz | 0, tx = fx - i, tz = fz - j; return (hs[j * 16 + i] * (1 - tx) + hs[j * 16 + i + 1] * tx) * (1 - tz) + (hs[(j + 1) * 16 + i] * (1 - tx) + hs[(j + 1) * 16 + i + 1] * tx) * tz; };
    const hsh = (x, y) => { let h = (Math.floor(x) * 374761393 + Math.floor(y) * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
    const M = new THREE.Matrix4(), Qt = new THREE.Quaternion(), V = new THREE.Vector3(), Sv = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0); const cnt = [0, 0];
    for (let gz = Math.floor((cz - R) / st); gz <= (cz + R) / st; gz++) for (let gx = Math.floor((cx - R) / st); gx <= (cx + R) / st; gx++) {
      const x = (gx + 0.1 + 0.8 * hsh(gx * 5 + 1, gz)) * st, z = (gz + 0.1 + 0.8 * hsh(gz + 31, gx * 3)) * st; const dd = Math.hypot(x - cx, z - cz); if (dd > R) continue;
      let ok = true; for (const [ox, oz] of [[0, 0], [7, 0], [-7, 0], [0, 7], [0, -7]]) { const u = ((x + ox - cx) / S + 0.5) * N | 0, v = ((z + oz - cz) / S + 0.5) * N | 0; if (u < 0 || v < 0 || u >= N || v >= N || d[(v * N + u) * 4] < 128) { ok = false; break; } } if (!ok) continue; // whole patch on open ground
      const y = H(x, z); if (y < -1e4) continue; const li = dd < 250 ? 0 : 1; if (cnt[li] >= 160) continue; const r = hsh(gx + 9, gz + 4), k = 0.8 + 0.5 * r, dy = dd * dd / (2 * 6371000);
      M.compose(V.set(x, y - (sc.sink || 0.55) * k - dy, z), Qt.setFromAxisAngle(up, r * 6.283), Sv.set(k, k * (0.6 + 0.5 * hsh(gz, gx)), k)); for (const im of GPT.inst[li]) im.setMatrixAt(cnt[li], M); cnt[li]++; }
    GPT.inst.forEach((L, li) => L.forEach((im) => { im.count = cnt[li]; im.instanceMatrix.needsUpdate = true; })); GPT.cx = cx; GPT.cz = cz; GPT.n = cnt[0] + cnt[1]; }
  function gptUpdate(now, agl, on) { const vis = on && agl < 1500 && Q.trees && !GPT.failed; if (vis && !GPT.ready && !GPT.loading) gptLoad();
    for (const L of GPT.inst) for (const im of L) im.visible = vis && GPT.ready; if (!vis || !GPT.ready || GPT.busy) return;
    if (Math.hypot(camera.position.x - GPT.cx, camera.position.z - GPT.cz) > 150 || (GD.dirty && now - (GPT.t || 0) > 4000)) { GPT.busy = true; GPT.t = now; gptRebuild(camera.position.x, camera.position.z).catch((e) => console.warn('ground patches', e)).finally(() => { GPT.busy = false; }); } }
  // ---------------- d14: aircraft turnarounds (CC0 GSE + ground crew, 1:1, around live parked aircraft) ----------------
  // When a live aircraft has been parked (on ground, < 2 kt), the nearest few get a realistic turnaround around them: tug and
  // marshaller at the nose, GPU, stairs or bridge-side crew at L1, belt loaders + baggage train at the cargo doors, fuel truck
  // under the right wing, catering/lavatory/potable water at the aft doors, chocks and cones, mechanics at the gear, and for
  // widebodies container dollies/ULDs, an air-start unit and a fire-standby engine. Workers with rigs are animated.
  // Positions are in the aircraft frame (nose = −z, right = +x), scaled by the real airframe (length/span/fuselage radius).
  const GSE = 'assets/gse/';
  const TA = { list: new Map(), tpl: new Map(), t: 0, mixers: new Set() };
  const TA_LOD = (slug) => /^tevy-/.test(slug);
  function taTpl(slug, lod = 0) { const k = slug + lod; if (!TA.tpl.has(k)) TA.tpl.set(k, (async () => { if (!gltf.ktx2Set) { gltf.setKTX2Loader(await ktx2()); gltf.ktx2Set = true; }
      const g = await gltf.loadAsync(GSE + slug + '/' + (TA_LOD(slug) ? 'lod' + lod : 'model') + '.glb'); g.scene.traverse((m) => { if (m.isMesh) { m.castShadow = lod === 0; m.receiveShadow = true; if (m.material) { curved(m.material); } } });
      // d17: static models (no animation, no skin) collapse to one draw per material at template level, so every clone shares it
      let sk = false; g.scene.traverse((m) => { if (m.isSkinnedMesh) sk = true; }); if (!sk && !(g.animations && g.animations.length)) { try { mergeStatic(g.scene); } catch (e) { console.warn('gse merge', slug, e); } } return g; })()); return TA.tpl.get(k); }
  async function taItem(slug, opt = {}) { // LOD'd instance (tevy: 3 LODs; others: single) with optional animation clip
    const skinned = /road-worker|quaternius/.test(slug); const lod = new THREE.LOD(); lod.name = 'gse:' + slug;
    const levels = TA_LOD(slug) && !skinned ? [[0, 0], [1, 45], [2, 160]] : [[0, 0]];
    for (const [l, d] of levels) { const g = await taTpl(slug, l); const o = skinned ? SkeletonUtils.clone(g.scene) : g.scene.clone(true); lod.addLevel(o, d);
      if (l === 0 && g.animations && g.animations.length && opt.clip) { const mx = new THREE.AnimationMixer(o); const clip = g.animations.find((a) => new RegExp(opt.clip, 'i').test(a.name)) || g.animations[0];
        const ac = mx.clipAction(clip); if (opt.once) { ac.setLoop(THREE.LoopOnce); ac.clampWhenFinished = true; } ac.time = Math.random() * clip.duration; ac.play(); lod.userData.mixer = mx; } }
    return lod; }
  function taLayout(meta, o) { const L = meta.len, S = meta.span || L, Rf = meta.R || 2, n = -L / 2, wide = L > 50, H = Math.PI / 2;
    const m = new Date().getMonth(), winter = Math.abs(origin.lat) > 35 && (origin.lat > 0 ? (m >= 10 || m <= 2) : (m >= 4 && m <= 8));
    const it = [
      ['tevy-pushback-tug', 0, n - 7.5, 0], ['3dassets-ground-crew-marshaller', 0, n - 22, 0], ['3dassets-marshalling-wand-pair', 0.5, n - 21.6, 0],
      ['3dassets-course-ops-pickup', -10, n - 27, 0.35], ['3dassets-ground-power-unit-cart', 2.6, n + 3.5, H], ['3dassets-ground-power-unit', 5.2, n + 6, H + 0.2],
      ['tevy-road-worker', 3.8, n + 5, -H, { clip: 'idle' }], ['3dassets-lowpoly-builder-hi-vis', 2.4, n - 5.2, 0.4],
      ['tevy-airstair-truck', -(Rf + 3.6), n + L * 0.12, H], ['3dassets-lowpoly-pilot-standing', -(Rf + 8), n + L * 0.12 + 2.5, H + 0.6],
      ['3dassets-belt-loader', Rf + 3.6, n + L * 0.27, -H + 0.35, { clip: 'tilt', once: true }], ['3dassets-belt-loader-boom-raised', Rf + 3.6, L * 0.17, -H + 0.35],
      ['tevy-baggage-tractor', Rf + 11, n + L * 0.22, Math.PI], ['3dassets-seated-forklift-driver', Rf + 11.3, n + L * 0.22 - 5.4, Math.PI],
      ['poly-pizza-quaternius-worker', Rf + 6.2, n + L * 0.27 + 1.2, -H, { clip: 'Interact|Idle' }], ['tevy-road-worker', Rf + 7.5, n + L * 0.3, Math.PI, { clip: 'walk', walk: [Rf + 7.5, n + L * 0.3, Rf + 7.5, L * 0.17] }],
      ['tevy-fuel-truck', S * 0.27, -L * 0.03, Math.PI], ['3dassets-line-worker-torque-tool', S * 0.19, -L * 0.09, -H],
      ['3dassets-catering-truck', Rf + 3.4, L * 0.37, -H, { clip: 'open', once: true }], ['3dassets-lavatory-service-truck', -(Rf + 3.4), L * 0.41, H], ['3dassets-potable-water-truck', -(Rf + 3.4), L * 0.29, H],
      ['3dassets-wheel-chock-and-cone-set', 1.0, n + L * 0.13, 0], ['3dassets-wheel-chock-and-cone-set', S * 0.5 + 1, -L * 0.02, 0], ['3dassets-wheel-chock-and-cone-set', -(S * 0.5 + 1), -L * 0.02, Math.PI],
      ['3dassets-lowpoly-mechanic-crouching', -1.3, n + L * 0.13, H], ['3dassets-maintenance-technician-kneeling', -(Rf + 0.6), L * 0.03, H],
      ['3dassets-de-icing-rig', ...(winter ? [-(S * 0.33), L * 0.12, 0, { clip: 'open', once: true }] : [-(S * 0.5 + 9), L * 0.62, 0.25])],
    ];
    if (wide) it.push(['3dassets-container-dolly', Rf + 9, L * 0.25, Math.PI], ['3dassets-uld-container', Rf + 9, L * 0.25, Math.PI, { y: 0.62 }], ['3dassets-uld-container', Rf + 13, L * 0.27, 0.2], ['3dassets-uld-container', Rf + 13, L * 0.27 + 2, 0.1],
      ['3dassets-air-start-unit', -(S * 0.2), -L * 0.14, H], ['tevy-fire-engine', -(S * 0.5 + 9), -L * 0.32, 0.55], ['3dassets-lowpoly-firefighter-standing', -(S * 0.5 + 5.5), -L * 0.3, 0.9]);
    else it.push(['3dassets-uld-container', Rf + 14, n + L * 0.22, 0.3]); // narrowbodies: a loose ULD by the baggage train; the dolly/fire standby are widebody-only
    return it; }
  async function taBuild(r) { const g = new THREE.Group(); g.name = 'turnaround'; const items = taLayout(r.meta, r.o);
    await Promise.all(items.map(async ([slug, x, z, yaw, opt = {}]) => { try { const o = await taItem(slug, opt); o.position.set(x, opt.y || 0, z); o.rotation.y = yaw; if (opt.walk) { o.userData.walk = opt.walk; (g.userData.walkers = g.userData.walkers || []).push(o); } if (o.userData.mixer) TA.mixers.add(o.userData.mixer); g.add(o); } catch (e) { console.warn('gse', slug, e); } }));
    return g; }
  // d17: turnarounds only close to the camera (governor can shed them): was 4-6 within 1.4 km (~370 draws at ORD)
  const TA_N = () => Math.round((Q === QUAL.ultra ? 4 : 2) * GOV.k.ta), TA_R = () => 700;
  function taUpdate(now, dt) {
    for (const mx of TA.mixers) mx.update(dt);
    for (const t of TA.list.values()) if (t.g && t.g.userData.walkers) for (const o of t.g.userData.walkers) { const w = o.userData.walk; const ph = (now / 1000 / 9 + (o.id % 7) / 7) % 2, f = ph < 1 ? ph : 2 - ph; // walk back and forth along the baggage train
      o.position.set(w[0] + (w[2] - w[0]) * f, 0, w[1] + (w[3] - w[1]) * f); o.rotation.y = ph < 1 ? Math.atan2(w[2] - w[0], w[3] - w[1]) : Math.atan2(w[0] - w[2], w[1] - w[3]); }
    if (now - TA.t < 1000) return; TA.t = now;
    const on = C3D.scene === 'land' && Q.trees && camMode !== 'cockpit'; const cp = camera.position; const cand = [];
    if (on) for (const r of planes.values()) { if (!r.ready || !r.meta || !r.o.ground || (r.o.gs || 0) > 2) { r.parkT = 0; continue; } r.parkT = r.parkT || now; const d = Math.hypot(r.group.position.x - cp.x, r.group.position.z - cp.z); if (d < TA_R() && now - r.parkT > 4000) cand.push([d, r]); }
    cand.sort((a, b) => a[0] - b[0]); const keep = new Set(cand.slice(0, TA_N()).map(([, r]) => r));
    for (const [r, t] of TA.list) if (!keep.has(r) || !planes.has(r.o.hex)) { if (t.g) { scene.remove(t.g); t.g.traverse((o) => { if (o.userData && o.userData.mixer) TA.mixers.delete(o.userData.mixer); }); } t.dead = true; TA.list.delete(r); }
    for (const r of keep) { let t = TA.list.get(r); if (!t) { t = { g: null }; TA.list.set(r, t); taBuild(r).then((g) => { if (t.dead) return; t.g = g; scene.add(g); }); }
      if (t.g) { t.g.position.set(r.group.position.x, r.groundY != null ? r.groundY : r.group.position.y + (r.meta.minY || 0), r.group.position.z); t.g.rotation.set(0, r.group.rotation.y, 0); } }
  }
  // ---------------- d15: Blender-built airport scenes (tools/airports kit: ORD, JAX, SFO, ATL, LAX, JFK) ----------------
  // Over Google tiles: runway/taxiway/stand markings, jet bridges, airfield lighting and GSE parked at the gates sit on the
  // photogrammetry (Google keeps its terminals and pavement). Tiles off: the full scene (pavement, terminals, hangars, tower,
  // apron masts) replaces the vector-tile aeroways and buildings inside the airport. Everything is draped on whatever ground
  // is actually drawn through a per-airport height texture (photogrammetry pavement when tiles are on, our terrain when off).
  const AP = { idx: null, idxP: null, live: new Map(), t: 0, n: 96 };
  function apIndex() { if (!AP.idxP) AP.idxP = fetch('airports/index.json').then((r) => (r.ok ? r.json() : { airports: [] })).catch(() => ({ airports: [] })).then((j) => { AP.idx = j.airports || [];
      for (const a of AP.idx) { a.fb = a.foot.map(([ring, h]) => { let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (const [x, z] of ring) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); } return [x0, z0, x1, z1, ring]; }); }
      console.log('3D: airport scenes', AP.idx.map((a) => a.icao).join(',')); return AP.idx; }); return AP.idxP; }
  apIndex();
  const inPoly = (x, z, r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, zi] = r[i], [xj, zj] = r[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi + 1e-9) + xi) c = !c; } return c; };
  function apLocal(a, x, z) { const o = toLocal(a.ref[0], a.ref[1]); const k = Math.cos(origin.lat * D2R) / Math.cos(a.ref[0] * D2R); return [(x - o.x) / k, z - o.z]; }
  // vector-tile features the airport scene replaces (tiles-off view): buildings inside our footprints, aeroways inside the hull
  function apHide(x, z, aero) { if (!AP.idx) return false;
    for (const a of AP.idx) { const [lx, lz] = apLocal(a, x, z); if (lx * lx + lz * lz > a.r * a.r) continue;
      if (aero) { if (inPoly(lx, lz, a.hull)) return true; continue; }
      for (const f of a.fb) if (lx >= f[0] && lx <= f[2] && lz >= f[1] && lz <= f[3] && inPoly(lx, lz, f[4])) return true; }
    return false; }
  function apDrape(mat, A, lift, key) { const prev = mat.onBeforeCompile;
    mat.onBeforeCompile = (sh, r) => { sh.uniforms.uApH = A.uH; sh.uniforms.uApB = A.uB; sh.uniforms.uApL = lift;
      sh.vertexShader = 'uniform sampler2D uApH; uniform vec4 uApB; uniform float uApL;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        { vec2 hu = (transformed.xz - uApB.xy) / uApB.zw; float gh = texture2D(uApH, clamp(hu, 0.0, 1.0)).r; vec4 wq = modelMatrix * vec4(transformed, 1.0);
          transformed.y += gh + uApL * (1.0 + length(wq.xyz - cameraPosition) * 0.0012); }`);
      if (prev) prev(sh, r); };
    mat.customProgramCacheKey = () => 'ap-' + key; return mat; }
  const AP_COL = { paint_w: 0xe9e9e4, paint_y: 0xf0b21c, asphalt: 0x2b2c2e, concrete: 0x77787a, apron: 0x86878a, bridge: 0xc9ccd0, bridge_glass: 0x1d2730, bridge_dark: 0x35373a, tyre: 0x111111, mast: 0x9a9da1, windsock: 0xf05a10 };
  // d16: per-vertex PBR (colour, roughness/metalness, emissive, map gate) so many materials collapse into one draw
  function apVC(m, key) { const p0 = m.onBeforeCompile; m.vertexColors = true;
    m.onBeforeCompile = (sh, r) => { if (p0) p0(sh, r);
      sh.vertexShader = 'attribute vec2 aRM;\nattribute vec3 aE;\nattribute float aTx;\nvarying vec2 vRM;\nvarying vec3 vE;\nvarying float vTx;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vRM = aRM; vE = aE; vTx = aTx;');
      sh.fragmentShader = 'varying vec2 vRM;\nvarying vec3 vE;\nvarying float vTx;\n' + sh.fragmentShader.replace('#include <map_fragment>', '#ifdef USE_MAP\n diffuseColor *= mix(vec4(1.0), texture2D(map, vMapUv), vTx);\n#endif')
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vRM.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vRM.y;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vE;'); };
    m.customProgramCacheKey = () => 'apvc-' + key; return m; }
  const AP_GRP = (k) => (/^paint/.test(k) ? 'paint' : /asphalt|concrete|apron/.test(k) ? 'pave' : k === 'bld' ? 'bld' : 'solid');
  const AP_RM = (k) => [/^paint/.test(k) ? 0.62 : /asphalt|concrete|apron/.test(k) ? 0.9 : k === 'bridge_glass' ? 0.12 : 0.55, k === 'bridge' || k === 'mast' ? 0.45 : k === 'bridge_glass' ? 0.6 : 0];
  function apCarveMask(A) { // d19: aprons minus (dilated) building footprints, airport-local coords over A.hb
    const lay = A.lay, N = 2048, [x0, z0, sx, sz] = A.hb, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d');
    const T = (q) => [(q[0] - x0) / sx * N, (q[1] - z0) / sz * N]; g.fillStyle = '#000'; g.fillRect(0, 0, N, N);
    const path = (rings) => { g.beginPath(); for (const r of rings) r.forEach((q, i) => { const [a, b] = T(q); i ? g.lineTo(a, b) : g.moveTo(a, b); }); g.closePath(); };
    g.fillStyle = '#fff'; for (const rings of lay.apron || []) { path(rings); g.fill('evenodd'); }
    g.fillStyle = '#000'; g.strokeStyle = '#000'; g.lineJoin = 'round'; g.lineWidth = 5 / sx * N; for (const f of lay.foot || []) { const r = f[0]; if (!r || r.length < 3) continue; path([r]); g.fill(); g.stroke(); }
    const t = new THREE.CanvasTexture(c); t.flipY = false; t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.LinearFilter; A.cvTex = t; A.uCv.value = t; A.hasApron = !!(lay.apron && lay.apron.length); }
  function apCarveSync() { // world-space bounds of each live airport's mask -> tile shader slots (2) and the kit's own pave
    const L = [...AP.live.values()].filter((A) => A.ready && A.hReady && A.cvTex && A.hasApron); const on = GT.ready;
    for (let i = 0; i < 2; i++) { const A = L[i]; const B = GT.u['uApB' + i].value; if (A && on) { const [x0, z0, sx, sz] = A.hb; B.set(A.g.position.x + x0 * A.g.scale.x, A.g.position.z + z0, sx * A.g.scale.x, sz); GT.u['uApC' + i].value = A.cvTex; GT.u.uApH.value.setComponent(i, (A.h0 || 0) + 24); }
      else { GT.u.uApH.value.setComponent(i, -1e9); if (!GT.u['uApC' + i].value && L[0]) GT.u['uApC' + i].value = L[0].cvTex; } }
    for (const A of AP.live.values()) { if (!A.cvTex) continue; const [x0, z0, sx, sz] = A.hb; A.uCvB.value.set(A.g.position.x + x0 * A.g.scale.x, A.g.position.z + z0, sx * A.g.scale.x, sz); A.uCvOn.value = on ? 1 : 0; } }
  function apMats(A) { const M = {}; A.uCv = { value: null }; A.uCvB = { value: new THREE.Vector4(0, 0, 1, 1) }; A.uCvOn = { value: 0 }; A.uL = { paint: { value: 0.25 }, pave: { value: 0.05 }, solid: { value: 0.0 } };
    const paint = curved(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0, envMapIntensity: 0.8 })); paint.polygonOffset = true; paint.polygonOffsetFactor = -2; paint.polygonOffsetUnits = -4; M.paint = apDrape(paint, A, A.uL.paint, 'paint');
    const pave = curved(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0, envMapIntensity: 0.3 })); const p0 = pave.onBeforeCompile;
    pave.onBeforeCompile = (sh, r) => { p0(sh, r); sh.fragmentShader = 'float apN(vec2 p) { return fract(sin(dot(floor(p), vec2(12.9898, 78.233))) * 43758.5453); }\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
          { vec2 wp = vApW.xz; float n = apN(wp * 0.25) * 0.06 + apN(wp * 1.7) * 0.05 + apN(wp * 0.03) * 0.08; float slab = step(0.06, vColor.r) * (step(0.96, fract(wp.x / 7.5)) + step(0.96, fract(wp.y / 7.5)));
            diffuseColor.rgb *= 0.9 + n - min(slab, 1.0) * 0.18; }
          if (uCvOn > 0.5) { vec2 cu = (vApW.xz - uCvB.xy) / uCvB.zw; if (cu.x < 0.0 || cu.y < 0.0 || cu.x > 1.0 || cu.y > 1.0 || texture2D(uCv, cu).r < 0.5) discard; }`); Object.assign(sh.uniforms, { uCv: A.uCv, uCvB: A.uCvB, uCvOn: A.uCvOn }); sh.fragmentShader = 'uniform sampler2D uCv; uniform vec4 uCvB; uniform float uCvOn;\n' + sh.fragmentShader; sh.vertexShader = 'varying vec3 vApW;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vApW = (modelMatrix * vec4(position, 1.0)).xyz;'); sh.fragmentShader = 'varying vec3 vApW;\n' + sh.fragmentShader; };
    M.pave = apDrape(pave, A, A.uL.pave, 'pave');
    M.solid = apDrape(apVC(curved(new THREE.MeshStandardMaterial({ roughness: 1, metalness: 1, envMapIntensity: 0.8 })), 'solid'), A, A.uL.solid, 'solid');
    // terminals/hangars: Contrail's facade shader (curtain-wall glazing, cladding, lit windows at night), draped
    const b = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0.05, envMapIntensity: 0.85, side: THREE.DoubleSide }); b.defines = { USE_CURV: '' }; b.onBeforeCompile = bldMat.onBeforeCompile; M.bld = apDrape(b, A, A.uL.solid, 'bld');
    return M; }
  async function apLoad(a) { const A = { a, g: new THREE.Group(), chunks: [], ready: false, uH: { value: null }, uB: { value: new THREE.Vector4() }, gi: -1, gsePlaced: false, t0: performance.now() };
    A.g.name = 'airport:' + a.icao; AP.live.set(a.icao, A); const t0 = performance.now();
    try {
      const [g, lay, lb] = await Promise.all([gltf.loadAsync('airports/' + a.icao + '/scene.glb'), fetch('airports/' + a.icao + '/layout.json').then((r) => r.json()), fetch('airports/' + a.icao + '/lights.bin').then((r) => r.arrayBuffer())]);
      if (A.dead) return; A.lay = lay; const [bx0, bz0, bx1, bz1] = lay.bounds; const pad = 400; A.hb = [bx0 - pad, bz0 - pad, bx1 - bx0 + 2 * pad, bz1 - bz0 + 2 * pad]; A.uB.value.set(...A.hb); A.gi = 0;
      const N = AP.n; A.h = new Float32Array(N * N); A.h0 = null; A.tex = new THREE.DataTexture(new Uint16Array(N * N), N, N, THREE.RedFormat, THREE.HalfFloatType); A.tex.magFilter = A.tex.minFilter = THREE.LinearFilter; A.tex.needsUpdate = true; A.uH.value = A.tex;
      const M = apMats(A); A.M = M; apCarveMask(A);
      g.scene.updateMatrixWorld(true);
      // d16: the Blender chunks (LAYER|material|cell) are merged into one draw per layer and material group (paint, pave, solid, bld)
      const B = new Map(); const tmp = []; g.scene.traverse((o) => { if (o.isMesh) tmp.push(o); });
      for (const o of tmp) { const [layer0, mat] = (o.name || '').split('|'); const layer = layer0 || 'OVR'; const nm = (o.material && o.material.name) || mat || 'concrete'; const grp = AP_GRP(nm);
        const ge = bakeGeo(o); if (!ge.attributes.normal) ge.computeVertexNormals(); const n = ge.attributes.position.count;
        if (grp === 'bld') { if (ge.attributes._awall) { ge.setAttribute('aWall', ge.attributes._awall); ge.deleteAttribute('_awall'); } if (ge.attributes._ab) { ge.setAttribute('aB', ge.attributes._ab); ge.deleteAttribute('_ab'); } }
        else { const c = new THREE.Color(AP_COL[nm] ?? AP_COL.concrete), col = new Float32Array(n * 3); for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; } ge.setAttribute('color', new THREE.BufferAttribute(col, 3));
          if (grp === 'solid') { const [ro, me] = AP_RM(nm), rm = new Float32Array(n * 2); for (let i = 0; i < n; i++) { rm[i * 2] = ro; rm[i * 2 + 1] = me; } const e = new Float32Array(n * 3); if (nm === 'windsock') for (let i = 0; i < n; i++) { e[i * 3] = 0.08; e[i * 3 + 1] = 0.025; }
            ge.setAttribute('aRM', new THREE.BufferAttribute(rm, 2)); ge.setAttribute('aE', new THREE.BufferAttribute(e, 3)); ge.setAttribute('aTx', new THREE.BufferAttribute(new Float32Array(n), 1)); } }
        const keep = grp === 'bld' ? ['position', 'normal', 'color', 'aWall', 'aB'] : grp === 'solid' ? ['position', 'normal', 'color', 'aRM', 'aE', 'aTx'] : ['position', 'normal', 'color'];
        for (const k of Object.keys(ge.attributes)) if (!keep.includes(k)) ge.deleteAttribute(k); if (!ge.index) { const ix = new Uint32Array(n); for (let i = 0; i < n; i++) ix[i] = i; ge.setIndex(new THREE.BufferAttribute(ix, 1)); }
        const k = layer + '|' + grp; if (!B.has(k)) B.set(k, []); B.get(k).push(ge); o.geometry.dispose(); }
      for (const [k, list] of B) { const [layer, grp] = k.split('|'); const sig = (ge) => Object.keys(ge.attributes).sort().join(','); const bySig = new Map(); for (const ge of list) { const t = sig(ge); if (!bySig.has(t)) bySig.set(t, []); bySig.get(t).push(ge); }
        for (const geos of bySig.values()) { const mg = geos.length > 1 ? mergeGeometries(geos, false) : geos[0]; if (geos.length > 1) geos.forEach((x) => x.dispose()); if (!mg) continue;
          const o = new THREE.Mesh(mg, A.M[grp]); o.name = 'ap:' + k; o.receiveShadow = Q.shadows; o.castShadow = Q.shadows && (grp === 'bld' || grp === 'solid'); o.matrixAutoUpdate = false; o.updateMatrix();
          mg.computeBoundingSphere(); mg.boundingSphere.radius += 60; o.userData.layer = layer; o.renderOrder = layer === 'FULL' ? (grp === 'bld' ? 0 : 1) : grp === 'paint' ? 2 : 0; A.chunks.push(o); A.g.add(o); } }
      // airfield lights: one Points draw for the whole airport (edge, centreline, threshold/end, approach + sequenced flashers,
      // taxiway green/blue, stop bars, runway guard wig-wags, apron floods)
      const dv = new DataView(lb), n = lb.byteLength / 6 | 0, pos = new Float32Array(n * 3), at = new Float32Array(n), ph = new Float32Array(n);
      for (let i = 0; i < n; i++) { pos[i * 3] = dv.getInt16(i * 6, true) / 2; pos[i * 3 + 2] = dv.getInt16(i * 6 + 2, true) / 2; at[i] = dv.getUint8(i * 6 + 4); ph[i] = dv.getUint8(i * 6 + 5); }
      const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); lg.setAttribute('aT', new THREE.BufferAttribute(at, 1)); lg.setAttribute('aPh', new THREE.BufferAttribute(ph, 1)); lg.computeBoundingSphere(); lg.boundingSphere.radius += 100;
      A.lights = new THREE.Points(lg, apLightMat(A)); A.lights.renderOrder = 6; A.lights.frustumCulled = true; A.g.add(A.lights);
      A.g.visible = false; scene.add(A.g); A.ready = true; apPlace(A); // shown once the drape heights are in
      console.log('PERF airport ' + a.icao + ' loaded ' + Math.round(performance.now() - t0) + 'ms chunks=' + A.chunks.length + ' lights=' + n + ' stands=' + lay.stands.length);
      if (!GT.ready) apOsmRefresh();
      apGse(A).catch((e) => console.warn('airport gse', e));
    } catch (e) { console.warn('airport scene failed', a.icao, e); A.failed = true; }
  }
  function apLightMat(A) {
    return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uApH: A.uH, uApB: A.uB, uT: AP.uT || (AP.uT = { value: 0 }), uNight: uNightU, uPx: AP.uPx || (AP.uPx = { value: 800 }) },
      vertexShader: `#include <common>
        #include <logdepthbuf_pars_vertex>
        attribute float aT, aPh; uniform sampler2D uApH; uniform vec4 uApB; uniform float uT, uNight, uPx; varying vec3 vC; varying float vA;
        void main() { vec3 p = position; vec2 hu = (p.xz - uApB.xy) / uApB.zw; p.y += texture2D(uApH, clamp(hu, 0.0, 1.0)).r + (aT > 10.5 ? 30.5 : 0.45);
          vec4 wp = modelMatrix * vec4(p, 1.0); vec2 dd = wp.xz - cameraPosition.xz; wp.y -= dot(dd, dd) / 12756274.0; vec4 mv = viewMatrix * wp; gl_Position = projectionMatrix * mv; float d = -mv.z;
          int t = int(aT + 0.5); vec3 c = vec3(1.0, 0.93, 0.78); float on = 1.0, day = 0.10, sz = 0.9;
          if (t == 2 || t == 4 || t == 7) c = vec3(1.0, 0.12, 0.08); else if (t == 3) c = vec3(0.25, 1.0, 0.45); else if (t == 5) c = vec3(0.3, 1.0, 0.55); else if (t == 6) c = vec3(0.25, 0.42, 1.0);
          else if (t == 8) { c = vec3(1.0, 0.78, 0.15); on = step(0.5, fract(uT * 0.8 + aPh * 0.5)); day = 0.6; }
          else if (t == 10) { c = vec3(1.4); on = step(fract(uT * 2.0 - aPh / 21.0), 0.05); day = 0.8; sz = 1.6; } else if (t == 11) { c = vec3(1.0, 0.86, 0.62); sz = 2.6; day = 0.0; } else if (t == 7) day = 0.3;
          // d17: lens directivity. Runway edge/centreline (bidirectional) and approach lights (toward the approach) are brightest along the axis
          vec3 tc = cameraPosition - wp.xyz; vec2 vh = normalize(tc.xz + 1e-4);
          if ((t <= 2 || t == 9) && aPh > 63.5) { float h = (aPh - 64.0) / 64.0 * 6.2831853; vec2 ax = vec2(sin(h), -cos(h)); float dr = t == 9 ? max(0.0, -dot(vh, ax)) : abs(dot(vh, ax)); on *= 0.3 + 0.7 * pow(dr, 3.0); sz *= 0.8 + 0.5 * pow(dr, 6.0); }
          if (t == 12) { float k = mod(aPh, 4.0); float h = floor(aPh / 4.0) / 64.0 * 6.2831853; vec2 ax = vec2(sin(h), -cos(h)); float ang = degrees(atan(tc.y, length(tc.xz)));
            c = ang > 3.5 - k * 0.3333 ? vec3(1.3, 1.25, 1.15) : vec3(1.3, 0.1, 0.06); on = smoothstep(0.55, 0.85, -dot(vh, ax)); day = 0.75; sz = 1.5; }
          vC = c; vA = on * mix(day, 1.0, uNight) * (1.0 - smoothstep(9000.0, 16000.0, d));
          gl_PointSize = clamp(uPx * sz / max(d, 1.0), 1.4, 16.0 * sz) * (0.6 + 0.4 * uNight);
          if (vA < 0.005) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          #include <logdepthbuf_vertex>
        }`,
      fragmentShader: `#include <common>
        #include <logdepthbuf_pars_fragment>
        varying vec3 vC; varying float vA;
        void main() {
          #include <logdepthbuf_fragment>
          vec2 q = gl_PointCoord - 0.5; float r = dot(q, q) * 4.0; float a = (exp(-r * 4.0) + 0.6 * exp(-r * 18.0)) * vA; if (a < 0.003) discard; gl_FragColor = vec4(vC * a, a); }` }); }
  // the height texture is filled a few hundred samples per frame from groundAt() (photogrammetry pavement within 6 m of
  // the DEM, else our terrain), then low-envelope filtered so parked aircraft / vehicles in the photogrammetry don't lift the paint.
  function apPlace(A) { const o = toLocal(A.a.ref[0], A.a.ref[1]); A.g.position.set(o.x, A.h0 || 0, o.z); A.g.scale.set(Math.cos(origin.lat * D2R) / Math.cos(A.a.ref[0] * D2R), 1, 1); A.g.updateMatrixWorld(true); }
  async function apHeights(A) { if (A.hRun) return; A.hRun = true; const N = AP.n, gt = GT.ready; A.gtMode = gt; const H = new Float32Array(N * N); const [x0, z0, sx, sz] = A.hb; let t0 = performance.now();
    try { for (let i = 0; i < N * N; i++) { const ix = i % N, iz = (i / N) | 0; const lx = x0 + (ix + 0.5) / N * sx, lz = z0 + (iz + 0.5) / N * sz;
        const X = A.g.position.x + lx * A.g.scale.x, Z = A.g.position.z + lz; const [la, lo] = fromLocal(X, Z); const fx = lon2x(lo, 14), fy = lat2y(la, 14), tx = Math.floor(fx), ty = Math.floor(fy);
        const d = await dem(14, tx, ty); let v = flatY(X, Z, demAt(d, fx - tx, fy - ty));
        if (gt && GT.ready) { const g = gtGround(X, Z); if (g != null && g - v < 6) v = g; } // d17: the photogrammetry surface wins even where it sits below the DEM (the kit used to float on the DEM with a cliff at its edge); only roofs / parked aircraft above it fall back
        H[i] = v; if (performance.now() - t0 > 4) { await new Promise((r) => setTimeout(r, 0)); t0 = performance.now(); if (A.dead) return; } }
      // low-envelope (3x3 min) then 3x3 blur: aircraft and vehicles baked into the photogrammetry must not lift the paint
      const mn = new Float32Array(N * N); for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) { let m = 1e9; for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const xx = Math.min(N - 1, Math.max(0, x + dx)), zz = Math.min(N - 1, Math.max(0, z + dz)); m = Math.min(m, H[zz * N + xx]); } mn[z * N + x] = m; }
      let mean = 0; for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) { let a = 0; for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) a += mn[Math.min(N - 1, Math.max(0, z + dz)) * N + Math.min(N - 1, Math.max(0, x + dx))]; A.h[z * N + x] = a / 9; mean += a / 9; }
      mean /= N * N; A.h0 = mean; const td = A.tex.image.data; for (let i = 0; i < N * N; i++) td[i] = THREE.DataUtils.toHalfFloat(A.h[i] - mean); A.tex.needsUpdate = true; apPlace(A);
      A.hT = performance.now(); A.passes = (A.passes || 0) + 1; A.hReady = true; A.g.visible = true; apGsePlace(A);
    } catch (e) { console.warn('airport heights', e); } finally { A.hRun = false; } }
  function apH(A, lx, lz) { const N = AP.n, [x0, z0, sx, sz] = A.hb; const fx = Math.min(N - 1.001, Math.max(0, (lx - x0) / sx * N - 0.5)), fz = Math.min(N - 1.001, Math.max(0, (lz - z0) / sz * N - 0.5)); const ix = fx | 0, iz = fz | 0, tx = fx - ix, tz = fz - iz, H = A.h;
    return (H[iz * N + ix] * (1 - tx) + H[iz * N + ix + 1] * tx) * (1 - tz) + (H[(iz + 1) * N + ix] * (1 - tx) + H[(iz + 1) * N + ix + 1] * tx) * tz; }
  // GSE parked at the gates. d16: each model's parts are merged into one geometry (per-vertex colour/roughness/metalness/emissive,
  // the body texture gated per vertex), so it is ONE instanced draw per model type instead of one per part.
  async function apGseGeo(slug, lod) { const g = await taTpl(slug, lod); g.scene.updateMatrixWorld(true);
    const ms = []; g.scene.traverse((m) => { if (m.isMesh && !m.isSkinnedMesh) ms.push(m); }); if (!ms.length) return null;
    const cnt = new Map(); for (const m of ms) { const t = m.material && m.material.map; if (t) cnt.set(t, (cnt.get(t) || 0) + m.geometry.attributes.position.count); }
    let map = null, best = 0; for (const [t, c] of cnt) if (c > best) { best = c; map = t; }
    const parts = ms.map((m) => { const ge = bakeGeo(m), n = ge.attributes.position.count, mt = m.material || {}; const tx = map && mt.map === map ? 1 : 0;
      if (!ge.attributes.normal) ge.computeVertexNormals(); const c = mt.color ? mt.color.clone() : new THREE.Color(1, 1, 1); if (mt.map && !tx) c.multiplyScalar(0.06);
      const e = mt.emissive ? mt.emissive.clone().multiplyScalar(mt.emissiveIntensity ?? 1) : new THREE.Color(0, 0, 0); const ro = mt.roughness ?? 0.6, me = mt.metalness ?? 0;
      const col = new Float32Array(n * 3), rm = new Float32Array(n * 2), em = new Float32Array(n * 3), t = new Float32Array(n).fill(tx);
      for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; rm[i * 2] = ro; rm[i * 2 + 1] = me; em[i * 3] = e.r; em[i * 3 + 1] = e.g; em[i * 3 + 2] = e.b; }
      ge.setAttribute('color', new THREE.BufferAttribute(col, 3)); ge.setAttribute('aRM', new THREE.BufferAttribute(rm, 2)); ge.setAttribute('aE', new THREE.BufferAttribute(em, 3)); ge.setAttribute('aTx', new THREE.BufferAttribute(t, 1));
      if (map && !ge.attributes.uv) ge.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
      const keep = ['position', 'normal', 'color', 'aRM', 'aE', 'aTx'].concat(map ? ['uv'] : []); for (const k of Object.keys(ge.attributes)) if (!keep.includes(k)) ge.deleteAttribute(k);
      if (!ge.index) { const ix = new Uint32Array(n); for (let i = 0; i < n; i++) ix[i] = i; ge.setIndex(new THREE.BufferAttribute(ix, 1)); } return ge; });
    const geo = parts.length > 1 ? mergeGeometries(parts, false) : parts[0]; if (parts.length > 1) parts.forEach((x) => x.dispose()); return geo ? { geo, map } : null; }
  // GSE parked at the gates: each model's parts merged into one geometry (per-vertex PBR, body texture gated per vertex).
  // d17: distance LOD per instance (re-bucketed as the camera moves): tevy LOD1 < 220 m < LOD2 < 1.4 km; single-LOD models < 900 m.
  // Untextured models share one BatchedMesh (multi-draw) when available. Was: every instance at LOD1 (5.2M tris at ORD).
  const AP_NEAR = 220, AP_FAR = 1400, AP_ONE = 900;
  async function apGse(A) { const by = new Map(); A.lay.stands.forEach((s, si) => s.gse.forEach(([slug, x, z, yaw]) => { if (!by.has(slug)) by.set(slug, []); by.get(slug).push({ x, z, yaw, si, m: new THREE.Matrix4(), on: true }); }));
    const multi = !!(THREE.BatchedMesh && renderer.extensions.has('WEBGL_multi_draw')); const plain = []; A.gse = []; A.gseE = [];
    const mk = (geo, map, n, nm) => { const mat = apVC(curved(new THREE.MeshStandardMaterial({ map, roughness: 1, metalness: 1 })), 'gse' + (map ? 'm' : '')); const im = new THREE.InstancedMesh(geo, mat, n); im.count = 0; im.castShadow = false; im.receiveShadow = true; im.name = nm; A.g.add(im); A.gse.push(im); return im; };
    for (const [slug, list] of by) { try { const lod = TA_LOD(slug); const g1 = await apGseGeo(slug, lod ? 1 : 0); if (A.dead) return; if (!g1) continue;
        if (!lod && !g1.map && multi) { plain.push({ geo: g1.geo, list, slug }); continue; }
        const near = mk(g1.geo, g1.map, list.length, 'apgse:' + slug); let far = null;
        if (lod) { const g2 = await apGseGeo(slug, 2).catch(() => null); if (A.dead) return; if (g2) far = mk(g2.geo, g2.map, list.length, 'apgse2:' + slug); }
        A.gseE.push({ list, near, far, lod }); } catch (e) { console.warn('airport gse', slug, e); } }
    if (plain.length && !A.dead) { let nv = 0, ni = 0, nn = 0; for (const q of plain) { nv += q.geo.attributes.position.count; ni += q.geo.index.count; nn += q.list.length; }
      const bm = new THREE.BatchedMesh(nn, nv, ni, apVC(curved(new THREE.MeshStandardMaterial({ roughness: 1, metalness: 1 })), 'gseb')); const all = [];
      for (const q of plain) { const gid = bm.addGeometry(q.geo); for (const p of q.list) { p.id = bm.addInstance(gid); all.push(p); } q.geo.dispose(); }
      bm.castShadow = false; bm.receiveShadow = true; bm.name = 'apgse:batched'; A.g.add(bm); A.gse.push(bm); A.gseE.push({ list: all, bm }); }
    apGsePlace(A); }
  const apM = new THREE.Matrix4(), apQ = new THREE.Quaternion(), apV = new THREE.Vector3(), apS = new THREE.Vector3(), apUp = new THREE.Vector3(0, 1, 0), apC = new THREE.Vector3();
  function apGsePlace(A, hide) { if (!A.gseE || !A.hReady) return; hide = hide || A.hide || new Set(); A.hide = hide;
    for (const E of A.gseE) for (const p of E.list) { p.on = !hide.has(p.si); p.m.compose(apV.set(p.x, apH(A, p.x, p.z) - (A.h0 || 0) + (GT.ready ? 0.05 : 0.08), p.z), apQ.setFromAxisAngle(apUp, p.yaw), apS.setScalar(1)); if (E.bm) E.bm.setMatrixAt(p.id, p.m); }
    apGseLod(A, true); }
  function apGseLod(A, force) { if (!A.gseE) return; apC.copy(camera.position); A.g.worldToLocal(apC); if (!force && A.lodC && A.lodC.distanceToSquared(apC) < 900) return; A.lodC = (A.lodC || new THREE.Vector3()).copy(apC);
    for (const E of A.gseE) { let n1 = 0, n2 = 0;
      for (const p of E.list) { const d = Math.hypot(p.x - apC.x, p.z - apC.z, apC.y * 0.8);
        if (E.bm) { E.bm.setVisibleAt(p.id, p.on && d < AP_ONE); continue; }
        if (!p.on) continue; if (d < (E.lod ? AP_NEAR : AP_ONE)) E.near.setMatrixAt(n1++, p.m); else if (E.far && d < AP_FAR) E.far.setMatrixAt(n2++, p.m); }
      if (E.near) { E.near.count = n1; E.near.instanceMatrix.needsUpdate = true; E.near.computeBoundingSphere(); E.near.visible = n1 > 0; }
      if (E.far) { E.far.count = n2; E.far.instanceMatrix.needsUpdate = true; E.far.computeBoundingSphere(); E.far.visible = n2 > 0; } } }
  function apOsmRefresh() { // tiles-off: rebuild vector tiles so terminals/aeroways inside a loaded airport come from the Blender scene
    for (const [, t] of osmTiles) if (t.group) { osmGroup.remove(t.group); t.group.traverse((m) => m.geometry && m.geometry.dispose()); } osmTiles.clear(); osmKey = ''; FLAT.length = 0; RWYS.length = 0; }
  function apUnload(A) { A.dead = true; AP.live.delete(A.a.icao); if (A.g.parent) scene.remove(A.g); A.g.traverse((o) => { if (o.geometry) o.geometry.dispose(); if ((o.isInstancedMesh || o.isBatchedMesh) && o.material) o.material.dispose(); if (o.isBatchedMesh) o.dispose(); }); if (A.M) for (const m of Object.values(A.M)) m.dispose(); if (A.tex) A.tex.dispose(); }
  function apUpdate(now) {
    if (AP.uT) AP.uT.value = now / 1000; if (AP.uPx) AP.uPx.value = renderer.domElement.height / (2 * Math.tan(camera.fov * D2R / 2));
    for (const A of AP.live.values()) { if (!A.ready) continue; A.uL.paint.value = GT.ready ? 0.22 : 0.12; A.uL.pave.value = GT.ready ? 0.05 : 0.06;
      if (!A.hRun && (!A.hReady || A.gtMode !== GT.ready || (A.passes < 6 && now - A.hT > 15000) || (GT.ready && now - A.hT > 60000))) apHeights(A); }
    if (now - AP.t < 700 || !AP.idx) return; AP.t = now;
    if (AP.gtWas && !GT.ready && AP.live.size) apOsmRefresh(); AP.gtWas = GT.ready; // tiles just switched off: vector tiles built while they were on still hold the airport
    const land = C3D.scene === 'land'; const f = tgt && tgt.group ? tgt.group.position : controls.target; const cp = camera.position;
    for (const a of AP.idx) { const o = toLocal(a.ref[0], a.ref[1]); const d = Math.hypot(o.x - f.x, o.z - f.z); const A = AP.live.get(a.icao);
      if (!A && land && d < a.r + 22000 && AP.live.size < 2) apLoad(a); else if (A && (!land || d > a.r + 30000)) { apUnload(A); if (!GT.ready) apOsmRefresh(); } }
    // visibility: FULL only with tiles off; FINE paint only near the camera; GSE inside ~5 km; stands with a live turnaround hide their parked GSE
    const parked = []; for (const [r, t] of TA.list) if (t.g && r.group) parked.push(r.group.position);
    apCarveSync();
    for (const A of AP.live.values()) { if (!A.ready) continue; apPlace(A); const show = land;
      for (const o of A.chunks) { const s = o.geometry.boundingSphere; apV.copy(s.center).applyMatrix4(o.matrixWorld); const d = apV.distanceTo(cp) - s.radius;
        o.visible = show && (o.userData.layer === 'FULL' ? (GT.ready ? /\|pave$/.test(o.name) && A.hasApron && d < 12000 : d < 20000) : o.userData.layer === 'FINE' ? d < 3200 : d < 15000); } // d17: over Google tiles only the kit's markings, lights and objects draw (draped on the tiles); its flat pavement slabs don't
      const near = Math.hypot(A.g.position.x - cp.x, A.g.position.z - cp.z) < A.a.r + 2500 && cp.y - (A.h0 || 0) < 3000; const gOn = show && near; if (!gOn) for (const im of A.gse || []) im.visible = false; else { const f = !A.gseWas; if (f) for (const im of A.gse || []) im.visible = true; apGseLod(A, f); } A.gseWas = gOn;
      if (A.gse && A.lay) { const hide = new Set(); if (parked.length) A.lay.stands.forEach((s, si) => { const x = A.g.position.x + s.p[0] * A.g.scale.x, z = A.g.position.z + s.p[1]; for (const p of parked) if ((p.x - x) ** 2 + (p.z - z) ** 2 < 45 * 45) { hide.add(si); break; } });
        const key = [...hide].join(','); if (key !== A.hideKey) { A.hideKey = key; apGsePlace(A, hide); } } }
  }
  window.__AP = () => ({ AP, GT, camera, THREE });
  window.__APCAM = (icao, c, t) => { const A = AP.live.get(icao); if (!A) return 'none'; const W = (q) => new THREE.Vector3(A.g.position.x + q[0] * A.g.scale.x, (A.h0 || 0) + q[1], A.g.position.z + q[2]);
    controls.target.copy(W(t)); camera.position.copy(W(c)); controls.update(); return true; };
  window.__APVIEW = (icao, si = 0, d = 60, el = 0.35, az = 0.8) => { const A = AP.live.get(icao); if (!A || !A.lay) return 'none'; const st = A.lay.stands[si]; const x = A.g.position.x + st.p[0] * A.g.scale.x, z = A.g.position.z + st.p[1], y = (A.h0 || 0) + apH(A, st.p[0], st.p[1]) - (A.h0 || 0) + 3;
    controls.target.set(x, y, z); camera.position.set(x + d * Math.sin(az) * Math.cos(el), y + d * Math.sin(el), z + d * Math.cos(az) * Math.cos(el)); controls.update(); return { x, y, z }; };
  function trCfg() { const c = Q === QUAL.ultra ? { r: 260, near: 70, n0: 48, n1: 520, step: 8 } : Q.trees ? { r: 170, near: 50, n0: 24, n1: 220, step: 9 } : null; if (c) { const k = GOV.k.trees; c.n0 = Math.round(c.n0 * Math.max(0.25, k)); c.n1 = Math.round(c.n1 * k); } return c; }
  function trLoad() {
    if (TR.loading) return; TR.loading = true;
    const leafPatch = (m) => { m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('normal *= faceDirection;', ''); }; m.customProgramCacheKey = () => 'leaf1'; };
    Promise.all(TREE_SPECIES.map(async (sp) => {
      const lods = []; for (const l of [0, 1, 2]) { const g = await gltf.loadAsync(`models/trees/${sp.id}_lod${l}.glb`).catch((e) => { if (l === 2) return null; throw e; }); if (!g) break; // d14: lod2 (instance-ready, ~3k tris) for the outer ring
      const parts = []; g.scene.updateMatrixWorld(true); g.scene.traverse((m) => { if (m.isMesh) { if (m.material.name === 'leaves') leafPatch(m.material); m.material.side = THREE.DoubleSide; parts.push({ geo: bakeGeo(m), mat: m.material }); } }); const b = new THREE.Box3().setFromObject(g.scene); lods.push({ parts, h: b.max.y - b.min.y }); }
      return { ...sp, lods };
    })).then((sp) => { TR.sp = sp; TR.ready = true; for (const s2 of sp) s2.inst = s2.lods.map((L, li) => L.parts.map((pt) => { const im = new THREE.InstancedMesh(pt.geo, pt.mat, li ? 900 : 80); im.count = 0; im.frustumCulled = false; im.castShadow = !li; im.receiveShadow = true; scene.add(im); return im; })); })
      .catch((e) => { console.warn('tree models', e); TR.failed = true; });
  }
  // d17: per-tree foliage tint (individual hue/brightness; a few broadleaves turning yellow-orange, firs from blue-green to olive)
  const trTintC = new THREE.Color();
  function trTint(p, kind) { const a = (p.r * 7.31) % 1, b = (p.r * 3.17 + 0.3) % 1, br = 0.82 + 0.3 * a;
    if (kind === 'c') return trTintC.setRGB(br * (0.88 + 0.16 * b), br, br * (1.04 - 0.14 * b));
    if (p.r > 0.94) return trTintC.setRGB(1.25, 1.02, 0.55); return trTintC.setRGB(br * (0.9 + 0.22 * b), br * (1.0 + 0.06 * a), br * (0.82 + 0.12 * (1 - b))); }
  async function trRebuild(cx, cz) {
    const C = trCfg(); const S = C.r * 2, N = 512; const m = await maskLayer(cx, cz, S, N, window.__TRTEST ? 'grass' : 'wood'); const d = m.image.getContext('2d').getImageData(0, 0, N, N).data; m.dispose();
    const hs = await heightGrid(cx, cz, S, 16, true); const H = (x, z) => { const fx = Math.min(14.999, Math.max(0, ((x - cx) / S + 0.5) * 15)), fz = Math.min(14.999, Math.max(0, ((z - cz) / S + 0.5) * 15)); const i = fx | 0, j = fz | 0, tx = fx - i, tz = fz - j; const a = hs[j * 16 + i], b = hs[j * 16 + i + 1], c = hs[(j + 1) * 16 + i], e = hs[(j + 1) * 16 + i + 1]; return (a * (1 - tx) + b * tx) * (1 - tz) + (c * (1 - tx) + e * tx) * tz; };
    const hsh = (x, y) => { let h = (Math.floor(x) * 374761393 + Math.floor(y) * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
    const pts = []; const st = C.step; const lat = origin.lat; const firF = Math.min(0.85, Math.max(0.12, (Math.abs(lat) - 33) / 22));
    for (let gz = Math.floor((cz - C.r) / st); gz <= (cz + C.r) / st; gz++) for (let gx = Math.floor((cx - C.r) / st); gx <= (cx + C.r) / st; gx++) {
      const x = (gx + 0.15 + 0.7 * hsh(gx, gz)) * st, z = (gz + 0.15 + 0.7 * hsh(gz + 7, gx + 3)) * st; const dd = Math.hypot(x - cx, z - cz); if (dd > C.r) continue;
      const u = ((x - cx) / S + 0.5) * N | 0, v = ((z - cz) / S + 0.5) * N | 0; if (u < 0 || v < 0 || u >= N || v >= N || d[(v * N + u) * 4] < 128) continue;
      const q = hsh(gx * 3 + 1, gz * 5 + 2); const si = q < firF ? 2 : (q * 7 % 1) < 0.5 ? 0 : 1; const y = H(x, z); if (y < -1e4) continue; pts.push({ x, z, dd, si, r: hsh(gx + 11, gz + 13), y }); }
    pts.sort((a, b) => a.dd - b.dd);
    const cnt = TR.sp.map((s2) => s2.inst.map((L) => 0)); const M = new THREE.Matrix4(), Qt = new THREE.Quaternion(), V = new THREE.Vector3(), Sv = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0); let n0 = 0, n1 = 0;
    for (const p of pts) { let li = p.dd < C.near && n0 < C.n0 ? 0 : 1; if (li === 1 && n1 >= C.n1) break; li ? n1++ : n0++; if (li === 1 && p.dd > C.r * 0.5 && TR.sp[p.si].lods[2]) li = 2;
      const sp = TR.sp[p.si], L = sp.lods[li], k = (sp.h[0] + (sp.h[1] - sp.h[0]) * p.r) / sp.lods[0].h; const dy = p.dd * p.dd / (2 * 6371000);
      M.compose(V.set(p.x, p.y - 0.15 - dy, p.z), Qt.setFromAxisAngle(up, p.r * 6.283), Sv.set(k * (0.9 + 0.2 * p.r), k, k * (0.9 + 0.2 * ((p.r * 13) % 1))));
      const j = cnt[p.si][li]++; for (const im of sp.inst[li]) if (j < im.instanceMatrix.count) { im.setMatrixAt(j, M); if (im.material.name === 'leaves') im.setColorAt(j, trTint(p, sp.kind)); } }
    TR.sp.forEach((sp, si) => sp.inst.forEach((L, li) => L.forEach((im) => { im.count = Math.min(cnt[si][li], im.instanceMatrix.count); im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; })));
    TR.cx = cx; TR.cz = cz; TR.n = n0 + n1; TR.n0 = n0; TR.cand = pts.length;
    const t = GD.t; if (t) t.mesh.material.uniforms.uInner.value = C.r * 0.92;
  }
  function trUpdate(now, agl, on) {
    const C = trCfg(); const vis = !!C && on && agl < 1500 && !TR.failed;
    if (vis && !TR.ready) trLoad();
    for (const sp of TR.sp) for (const L of sp.inst || []) for (const im of L) im.visible = vis;
    if (!vis) { if (GD.t) GD.t.mesh.material.uniforms.uInner.value = 0; return; }
    if (!TR.ready || TR.busy) return;
    if (Math.hypot(camera.position.x - TR.cx, camera.position.z - TR.cz) > C.r * 0.2 || (GD.dirty && now - (TR.t || 0) > 4000)) { TR.busy = true; TR.t = now; trRebuild(camera.position.x, camera.position.z).catch((e) => console.warn('trees', e)).finally(() => { TR.busy = false; }); }
  }
  function gdUpdate(now) {
    window.__GD = GD;
    const on = C3D.scene === 'land' && osmTiles.size > 0; // d14 hybrid: Google tiles give buildings/roads/layout; grass, trees and clumps are ours on top
    if (camMode === 'ground' && !GD.placed && !GD.placing && GD.t0 && now - GD.t0 > 1500 && [...osmTiles.values()].filter((t) => t.group).length > 6) { GD.placing = true; gdPlace().then((ok) => { GD.placed = ok; }).catch(() => {}).finally(() => { GD.placing = false; GD.t0 = now; }); }
    const groundY = GD.gy != null ? GD.gy : (isAp() ? controls.target.y : tgt && tgt.groundY != null ? tgt.groundY : 0);
    const agl = camera.position.y - groundY;
    if (on) vfUpdate(now); ggUpdate(on, agl);
    vexUpdate(); const uPx = 2 * Math.tan(camera.fov * D2R / 2) / Math.max(1, renderer.domElement.height);
    if (now - (GD.vexT || 0) > 1000) { GD.vexT = now; const ms = []; for (const sp of CL.sp) for (const im of sp.parts || []) ms.push(im.material); for (const im of CF.parts || []) ms.push(im.material); if (DN.im) ms.push(DN.im.material); for (const L of GPT.inst || []) for (const im of L) ms.push(im.material); for (const m of ms) (Array.isArray(m) ? m : [m]).forEach(vegEx); }
    trUpdate(now, agl, on);
    // d17: the sunk earth patches showed as dark squares on Google's ground; they're only used over the map terrain now
    try { gptUpdate(now, agl, on && !GT.ready); } catch (e) { console.warn('gpatch', e); }
    clUpdate(now, agl, on);
    dnUpdate(now, agl, on);
    for (const [kind, maxAgl, li] of [[0, 60, 0], [2, 650, 0], [0, 200, 1], [0, 450, 2], [1, 4500, 0]]) { // d17: tuft layer keeps grass visible up to ~2,000 ft AGL
      const L2 = gdLayer(kind, li); if (!L2) { const o = GD[kind === 2 ? 'u' : kind ? 't' : 'g' + li]; if (o) o.mesh.visible = false; continue; }
      const gk = kind === 1 ? GOV.k.trees : kind === 2 ? Math.max(0.3, GOV.k.grass) : GOV.k.grass; L2.mesh.geometry.instanceCount = Math.round(L2.n * gk); // governor density (instances are in random order)
      const vis = on && agl < maxAgl && gk > 0; L2.mesh.visible = vis && !!L2.ready;
      if (!vis) continue;
      const u = L2.mesh.material.uniforms; u.uCam.value.set(camera.position.x, camera.position.z); u.uTime.value = now / 1000; u.uPx.value = uPx;
      u.uSunDir.value.copy(L.sunDir); u.uSunCol.value.copy(sun.color).multiplyScalar(sun.intensity / 3.2); u.uAmb.value.copy(hemi ? hemi.color : new THREE.Color(0.5, 0.55, 0.6)).multiplyScalar(hemi ? hemi.intensity * 0.9 : 0.6);
      if (kind !== 1 && VF.ready) { if (L2.gen !== VF.gen) gdRebuild(L2, 0, 0, kind); continue; } // d18: field-driven, instant
      const moved = Math.hypot(camera.position.x - L2.cx, camera.position.z - L2.cz) > L2.S * 0.18;
      if (!GD.busy && (moved || (GD.dirty && now - (GD.t0 || 0) > 2500))) { GD.busy = true; GD.t0 = now; if (!moved) GD.dirty = false; gdRebuild(L2, camera.position.x, camera.position.z, kind).catch((e) => console.warn('ground detail', e)).finally(() => { GD.busy = false; }); }
    }
  }

  // ---------------- cockpit view: 3D flight deck + live-data displays ----------------
  // Live: GS, altitude, vertical rate, track, position, squawk, callsign and nearby traffic (ADS-B).
  // Derived/simulated (labelled on the displays): attitude (pitch from climb gradient, bank from turn rate),
  // engine N1/EGT/fuel figures, and the 'selected' values shown on the autopilot panel.
  const CP = { g: null, hex: null, disp: [], t: 0, zoom: null };
  const isAirbus = (t) => /^A(3|19|20|21)|^A[0-9]{2}N|^BCS|^A2/.test(t || '');
  function cpCanvas(n = 512) { const c = document.createElement('canvas'); c.width = c.height = n; const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 8; return { c, tx }; }
  function cpState(r) {
    const o = r.o; const rot = r.group.rotation;
    const traffic = []; for (const q of CTX.AC.values()) { if (q === o || q.lat == null) continue; const d = CTX.hav(o.lat, o.lon, q.lat, q.lon) / 1852; if (d > 40) continue; const y = Math.cos(q.lat * D2R) * Math.sin((q.lon - o.lon) * D2R), x = Math.cos(o.lat * D2R) * Math.sin(q.lat * D2R) - Math.sin(o.lat * D2R) * Math.cos(q.lat * D2R) * Math.cos((q.lon - o.lon) * D2R); traffic.push({ d, brg: (Math.atan2(y, x) * R2D + 360) % 360, dAlt: q.ground ? null : Math.round(((q.alt || 0) - (o.alt || 0)) / 100), id: q.flight || q.r || q.hex, vr: q.vr || 0 }); }
    const ph = o.ground ? 'gnd' : (o.vr || 0) > 600 ? 'clb' : (o.vr || 0) < -600 ? 'des' : 'crz';
    const n1 = { gnd: 21, clb: 92, crz: 84, des: 38 }[ph] + Math.sin(performance.now() / 3000) * 0.4;
    return { o, alt: o.ground ? 0 : o.alt || 0, gs: o.gs || 0, trk: o.track || 0, vr: o.vr || 0, pitch: rot.x * R2D, bank: -rot.z * R2D, traffic, n1, egt: Math.round(330 + n1 * 5.2), ph, gear: r.gearV || 0, airbus: isAirbus(o.t) };
  }
  const MONO = '"SF Mono", Menlo, ui-monospace, monospace';
  function drawPFD(g, S, s) {
    const W = 512; g.save(); g.scale(S / W, S / W); g.fillStyle = '#05070a'; g.fillRect(0, 0, W, W);
    // attitude
    g.save(); g.beginPath(); g.rect(110, 70, 292, 300); g.clip(); g.translate(256, 220); g.rotate(-s.bank * D2R); const pp = s.pitch * 7;
    g.fillStyle = '#2f7fd6'; g.fillRect(-400, -600 + pp, 800, 600); g.fillStyle = '#8a5a2b'; g.fillRect(-400, pp, 800, 600); g.fillStyle = '#fff'; g.fillRect(-400, pp - 1, 800, 2);
    g.font = `16px ${MONO}`; g.textAlign = 'center'; for (let k = -30; k <= 30; k += 5) { if (!k) continue; const y = pp - k * 7; const w = k % 10 ? 26 : 56; g.fillRect(-w / 2, y - 1, w, 2); if (!(k % 10)) { g.fillText(Math.abs(k), -w / 2 - 18, y + 5); g.fillText(Math.abs(k), w / 2 + 18, y + 5); } }
    g.restore();
    g.strokeStyle = '#ffd400'; g.lineWidth = 6; g.beginPath(); g.moveTo(170, 220); g.lineTo(230, 220); g.lineTo(230, 232); g.moveTo(342, 220); g.lineTo(282, 220); g.lineTo(282, 232); g.stroke(); g.fillStyle = '#ffd400'; g.fillRect(251, 215, 10, 10);
    // speed + altitude tapes
    const tape = (x, w, val, step, fmt, label) => { g.fillStyle = 'rgba(70,75,85,.85)'; g.fillRect(x, 70, w, 300); g.save(); g.beginPath(); g.rect(x, 70, w, 300); g.clip(); g.fillStyle = '#fff'; g.font = `18px ${MONO}`; g.textAlign = 'center'; const base = Math.round(val / step) * step; for (let k = -6; k <= 6; k++) { const vv = base + k * step; const y = 220 - (vv - val) * (36 / step); if (vv >= 0) g.fillText(fmt(vv), x + w / 2, y + 6); } g.restore(); g.fillStyle = '#000'; g.strokeStyle = '#fff'; g.lineWidth = 2; g.fillRect(x - 4, 200, w + 8, 40); g.strokeRect(x - 4, 200, w + 8, 40); g.fillStyle = '#3cff6b'; g.font = `bold 22px ${MONO}`; g.fillText(fmt(Math.round(val)), x + w / 2, 228); g.fillStyle = '#9aa'; g.font = `13px ${MONO}`; g.fillText(label, x + w / 2, 62); };
    tape(20, 80, s.gs, 10, (q) => String(q), 'GS kt'); tape(412, 86, s.alt, 100, (q) => String(q), 'ALT ft');
    g.fillStyle = '#fff'; g.font = `15px ${MONO}`; g.textAlign = 'center'; g.fillText(`V/S ${s.vr > 0 ? '+' : ''}${Math.round(s.vr / 50) * 50}`, 455, 392);
    // heading
    g.fillStyle = 'rgba(70,75,85,.85)'; g.fillRect(110, 400, 292, 50); g.save(); g.beginPath(); g.rect(110, 400, 292, 50); g.clip(); g.fillStyle = '#fff'; g.font = `16px ${MONO}`; for (let k = -40; k <= 40; k += 5) { const hd = Math.round(s.trk / 5) * 5 + k; const x = 256 + (hd - s.trk) * 4.2; g.fillRect(x - 1, 400, 2, hd % 10 ? 8 : 14); if (!(hd % 10)) g.fillText(String(((hd % 360) + 360) % 360 / 10 | 0).padStart(2, '0'), x, 436); } g.restore();
    g.fillStyle = '#ffd400'; g.fillRect(255, 396, 2, 22); g.fillStyle = '#3cff6b'; g.font = `bold 15px ${MONO}`; g.fillText(`TRK ${String(Math.round(s.trk)).padStart(3, '0')}°`, 256, 474);
    g.fillStyle = '#7d8590'; g.font = `12px ${MONO}`; g.textAlign = 'left'; g.fillText('ATT est. from track/VS', 112, 494); g.textAlign = 'right'; g.fillText(s.gear > 0.9 ? 'GEAR DN' : s.gear > 0.05 ? 'GEAR TRANSIT' : 'GEAR UP', 500, 494);
    g.restore();
  }
  function drawND(g, S, s) {
    const W = 512; g.save(); g.scale(S / W, S / W); g.fillStyle = '#05070a'; g.fillRect(0, 0, W, W);
    const cx = 256, cy = 420, Rr = 330, rng = 40; g.strokeStyle = '#e8e8e8'; g.lineWidth = 2; g.beginPath(); g.arc(cx, cy, Rr, Math.PI * 1.18, Math.PI * 1.82); g.stroke();
    g.setLineDash([6, 8]); g.beginPath(); g.arc(cx, cy, Rr / 2, Math.PI * 1.1, Math.PI * 1.9); g.stroke(); g.setLineDash([]);
    g.fillStyle = '#e8e8e8'; g.font = `15px ${MONO}`; g.textAlign = 'center';
    for (let k = -50; k <= 50; k += 10) { const hd = Math.round(s.trk / 10) * 10 + k; const a = (hd - s.trk) * D2R; if (Math.abs(a) > 0.95) continue; const x = cx + Math.sin(a) * Rr, y = cy - Math.cos(a) * Rr; g.fillRect(x - 1, y - 1, 2, 10); if (!(hd % 30)) g.fillText(String((((hd % 360) + 360) % 360) / 10 | 0), x, y - 10); }
    g.fillStyle = '#3cff6b'; g.font = `bold 18px ${MONO}`; g.fillText(`TRK ${String(Math.round(s.trk)).padStart(3, '0')}`, cx, 40);
    g.fillStyle = '#ffd400'; g.beginPath(); g.moveTo(cx, cy - 18); g.lineTo(cx - 14, cy + 14); g.lineTo(cx + 14, cy + 14); g.closePath(); g.fill();
    g.fillStyle = '#9aa'; g.font = `13px ${MONO}`; g.textAlign = 'left'; g.fillText(`${rng / 2}`, cx + 6, cy - Rr / 2 - 4); g.fillText(`GS ${Math.round(s.gs)}`, 14, 30);
    let n = 0; for (const t of s.traffic) { const a = (t.brg - s.trk) * D2R; const rr = t.d / rng * Rr; const x = cx + Math.sin(a) * rr, y = cy - Math.cos(a) * rr; if (y < 40 || y > 500 || x < 6 || x > 506) continue; n++;
      const col = t.dAlt != null && Math.abs(t.dAlt) < 10 && t.d < 6 ? '#ffb000' : '#e8e8e8'; g.fillStyle = col; g.strokeStyle = col; g.beginPath(); g.moveTo(x, y - 7); g.lineTo(x + 7, y); g.lineTo(x, y + 7); g.lineTo(x - 7, y); g.closePath(); Math.abs(t.dAlt || 0) < 27 ? g.fill() : g.stroke();
      g.font = `12px ${MONO}`; g.textAlign = 'center'; if (t.dAlt != null) g.fillText(`${t.dAlt > 0 ? '+' : ''}${String(t.dAlt).padStart(2, '0')}${t.vr > 500 ? '↑' : t.vr < -500 ? '↓' : ''}`, x, t.dAlt > 0 ? y - 11 : y + 20); }
    g.fillStyle = '#7d8590'; g.font = `12px ${MONO}`; g.textAlign = 'right'; g.fillText(`${n} live ADS-B targets · ${rng} NM`, 500, 500);
    g.restore();
  }
  function drawEICAS(g, S, s) {
    const W = 512; g.save(); g.scale(S / W, S / W); g.fillStyle = '#05070a'; g.fillRect(0, 0, W, W);
    const gauge = (x, y, val, max, lbl, txt) => { g.strokeStyle = '#555'; g.lineWidth = 10; g.beginPath(); g.arc(x, y, 58, Math.PI * 0.8, Math.PI * 2.2); g.stroke(); g.strokeStyle = '#e8e8e8'; g.beginPath(); g.arc(x, y, 58, Math.PI * 0.8, Math.PI * 0.8 + Math.PI * 1.4 * Math.min(1, val / max)); g.stroke(); g.fillStyle = '#3cff6b'; g.font = `bold 24px ${MONO}`; g.textAlign = 'center'; g.fillText(txt, x, y + 10); g.fillStyle = '#9aa'; g.font = `13px ${MONO}`; g.fillText(lbl, x, y + 44); };
    gauge(150, 110, s.n1, 110, 'N1 %', s.n1.toFixed(1)); gauge(362, 110, s.n1 - 0.3, 110, 'N1 %', (s.n1 - 0.3).toFixed(1));
    gauge(150, 270, s.egt, 1000, 'EGT °C', String(s.egt)); gauge(362, 270, s.egt + 4, 1000, 'EGT °C', String(s.egt + 4));
    g.fillStyle = '#7d8590'; g.font = `12px ${MONO}`; g.textAlign = 'center'; g.fillText('engine values simulated from flight phase', 256, 352);
    g.textAlign = 'left'; g.font = `16px ${MONO}`; const lines = [[s.airbus ? 'ECAM' : 'EICAS', '#e8e8e8'], [`PHASE ${s.ph.toUpperCase()}`, '#3cff6b'], [`SQWK ${s.o.squawk || '----'}`, ['7500', '7600', '7700'].includes(s.o.squawk) ? '#ff4040' : '#3cff6b'], [`GEAR ${s.gear > 0.9 ? 'DOWN' : s.gear > 0.05 ? 'TRANSIT' : 'UP'}`, s.gear > 0.05 && s.gear < 0.9 ? '#ffb000' : '#3cff6b']];
    lines.forEach(([t, c], i) => { g.fillStyle = c; g.fillText(t, 40 + (i % 2) * 230, 400 + (i >> 1) * 30); });
    g.fillStyle = '#e8e8e8'; g.fillText(`${s.o.flight || s.o.r || s.o.hex}  ${s.o.t || ''}`, 40, 480); g.restore();
  }
  function drawMCP(g, S, s) { // glareshield autopilot panel: shows the live values as 'selected'
    const h = g.canvas.height; g.save(); g.fillStyle = '#121416'; g.fillRect(0, 0, S, h); g.textAlign = 'center';
    const items = [['SPD', Math.round(s.gs)], ['HDG', String(Math.round(s.trk)).padStart(3, '0')], ['ALT', Math.round(s.alt / 100) * 100], ['V/S', Math.round(s.vr / 100) * 100]];
    items.forEach(([k, val], i) => { const x = S * (0.14 + i * 0.24); g.fillStyle = '#05070a'; g.fillRect(x - S * 0.08, h * 0.08, S * 0.16, h * 0.84); g.fillStyle = '#9aa'; g.font = `${h * 0.26}px ${MONO}`; g.fillText(k, x - S * 0.055, h * 0.62); g.fillStyle = '#ffb35c'; g.font = `bold ${h * 0.6}px ${MONO}`; g.fillText(String(val), x + S * 0.02, h * 0.74); });
    g.restore();
  }
  // ---------------- flight-deck detail: procedural PBR texture kit (generated once, cached) ----------------
  // Every texture here is generated in code (value-noise / fbm, drawn scratches, woven threads, leather grain);
  // no image files are downloaded. Colour, roughness and normal maps are produced together so wear lines up.
  const CPK = {};
  function hash2(x, y, s = 0) { let h = (x * 374761393 + y * 668265263 + s * 982451653) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
  function vnoise(n, cell, seed) {
    const gN = Math.max(1, (n / cell) | 0), out = new Float32Array(n * n);
    for (let y = 0; y < n; y++) { const fy = y / cell, y0 = Math.floor(fy), ty = fy - y0, sy = ty * ty * (3 - 2 * ty), ya = y0 % gN, yb = (y0 + 1) % gN;
      for (let x = 0; x < n; x++) { const fx = x / cell, x0 = Math.floor(fx), tx = fx - x0, sx = tx * tx * (3 - 2 * tx), xa = x0 % gN, xb = (x0 + 1) % gN;
        const a = hash2(xa, ya, seed), b = hash2(xb, ya, seed), c = hash2(xa, yb, seed), d = hash2(xb, yb, seed);
        out[y * n + x] = a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy; } }
    return out;
  }
  function fbm(n, seed, oct, base) { const out = new Float32Array(n * n); let amp = 0.5, tot = 0; for (let o = 0; o < oct; o++) { const v = vnoise(n, Math.max(2, base / (1 << o)), seed + o * 17); for (let i = 0; i < out.length; i++) out[i] += v[i] * amp; tot += amp; amp *= 0.5; } for (let i = 0; i < out.length; i++) out[i] /= tot; return out; }
  function lumOf(c) { const d = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, c.width, c.height).data, o = new Float32Array(c.width * c.height); for (let i = 0; i < o.length; i++) o[i] = d[i * 4] / 255; return o; }
  function cnv(w, h = w) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  function mkTex(c, srgb, wrap = true) { const t = new THREE.CanvasTexture(c); if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; }
  function normalFromH(Hf, W, H, str, wrap = true) {
    const c = cnv(W, H), g = c.getContext('2d'), im = g.createImageData(W, H), d = im.data;
    const at = (x, y) => { if (wrap) { x = (x + W) % W; y = (y + H) % H; } else { x = Math.max(0, Math.min(W - 1, x)); y = Math.max(0, Math.min(H - 1, y)); } return Hf[y * W + x]; };
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const nx = (at(x - 1, y) - at(x + 1, y)) * str, ny = (at(x, y + 1) - at(x, y - 1)) * str, k = 1 / Math.hypot(nx, ny, 1), i = (y * W + x) * 4; d[i] = (nx * k * 0.5 + 0.5) * 255; d[i + 1] = (ny * k * 0.5 + 0.5) * 255; d[i + 2] = (k * 0.5 + 0.5) * 255; d[i + 3] = 255; }
    g.putImageData(im, 0, 0); return mkTex(c, false, wrap);
  }
  function scratchLum(n, seed, count, len) { const c = cnv(n), g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, n, n); let r = seed; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647; g.strokeStyle = '#fff'; g.lineCap = 'round';
    for (let i = 0; i < count; i++) { const x = rnd() * n, y = rnd() * n, a = rnd() * 6.283, L = len * (0.2 + rnd()); g.globalAlpha = 0.12 + rnd() * 0.5; g.lineWidth = 0.5 + rnd() * 1.1; for (const ox of [0, -n, n]) for (const oy of [0, -n, n]) { g.beginPath(); g.moveTo(x + ox, y + oy); g.quadraticCurveTo(x + ox + Math.cos(a + 0.3) * L * 0.5, y + oy + Math.sin(a + 0.3) * L * 0.5, x + ox + Math.cos(a) * L, y + oy + Math.sin(a) * L); g.stroke(); } }
    return lumOf(c); }
  function pbrSet(n, f, nstr) {
    const C = new Uint8ClampedArray(n * n * 4), R = new Uint8ClampedArray(n * n * 4), Hh = new Float32Array(n * n), o = [0, 0, 0, 0, 0];
    for (let i = 0; i < n * n; i++) { f(i, i % n, (i / n) | 0, o); const j = i * 4; C[j] = o[0] * 255; C[j + 1] = o[1] * 255; C[j + 2] = o[2] * 255; C[j + 3] = 255; R[j] = R[j + 1] = R[j + 2] = o[3] * 255; R[j + 3] = 255; Hh[i] = o[4]; }
    const toT = (px, srgb) => { const c = cnv(n); c.getContext('2d').putImageData(new ImageData(px, n, n), 0, 0); return mkTex(c, srgb); };
    return { map: toT(C, true), roughnessMap: toT(R, false), normalMap: normalFromH(Hh, n, n, nstr) };
  }
  function cpKit() {
    if (CPK.k) return CPK.k; const t0 = performance.now(); const n = Q === QUAL.ultra ? 512 : 256;
    const f1 = fbm(n, 11, 4, n / 8), f2 = fbm(n, 23, 3, n / 32), grime = fbm(n, 37, 3, n / 4), sc = scratchLum(n, 7, n / 2, n / 7), fine = vnoise(n, 2, 5), fine4 = vnoise(n, 4, 6);
    const rowN = new Float32Array(n); for (let y = 0; y < n; y++) rowN[y] = 0.6 * hash2(y, 3, 9) + 0.4 * hash2(y >> 2, 4, 9);
    const cellA = vnoise(n, n / 64, 41), cellB = vnoise(n, n / 128, 43);
    const K = {
      // worn painted/moulded panel plastic: mottled tone, grime in recesses, polished scratches, fine orange-peel
      plastic: pbrSet(n, (i, x, y, o) => { const gm = Math.max(0, grime[i] - 0.56) * 2.6; const g = 0.83 + 0.1 * f1[i] - 0.12 * gm + 0.14 * sc[i] + 0.025 * fine[i]; o[0] = o[1] = o[2] = Math.min(1, g); o[3] = Math.min(1, Math.max(0.15, 0.66 + 0.16 * f2[i] + 0.12 * gm - 0.32 * sc[i])); o[4] = 0.18 * fine4[i] + 0.25 * f2[i] - 0.35 * sc[i]; }, 2.2),
      // brushed aluminium: horizontal grain, scratches catch light
      metal: pbrSet(n, (i, x, y, o) => { const s = 0.7 * rowN[y] + 0.3 * f2[i]; o[0] = o[1] = o[2] = 0.74 + 0.2 * s + 0.08 * sc[i] - 0.06 * grime[i]; o[3] = 0.24 + 0.2 * s - 0.12 * sc[i] + 0.1 * grime[i]; o[4] = 0.35 * rowN[y] - 0.4 * sc[i]; }, 1.6),
      // pebbled leather with creases, quilted seams with stitching, shiny wear patches
      leather: pbrSet(n, (i, x, y, o) => { const cr = 1 - Math.min(1, Math.abs(cellA[i] - 0.5) * 9); const q = n / 4, sy = y % q, seam = sy < 3 || sy > q - 3; const stitch = (sy === 6 || sy === q - 7) && (x % 10) < 6; const wear = Math.max(0, f1[i] - 0.58) * 2.5;
        let g = 0.86 - 0.16 * cr + 0.05 * cellB[i] + 0.12 * wear; if (seam) g -= 0.25; if (stitch) g += 0.35; o[0] = o[1] = o[2] = Math.min(1, g); o[3] = 0.62 + 0.2 * cellB[i] - 0.3 * wear + 0.15 * cr; o[4] = 0.45 * cellA[i] + 0.2 * cellB[i] - 0.4 * cr - (seam ? 0.9 : 0) + (stitch ? 0.2 : 0); }, 2.6),
      // woven fabric / suede (glareshield, sun-visor rails, seat inserts)
      fabric: pbrSet(n, (i, x, y, o) => { const warp = ((x >> 2) + (y >> 2)) & 1; const th = warp ? Math.sin(((x % 4) + 0.5) / 4 * Math.PI) : Math.sin(((y % 4) + 0.5) / 4 * Math.PI); const g = 0.76 + 0.14 * th + 0.08 * f1[i] - 0.1 * Math.max(0, grime[i] - 0.5); o[0] = o[1] = o[2] = g; o[3] = 0.93 - 0.06 * th; o[4] = 0.55 * th + 0.15 * f2[i]; }, 1.8),
      // cut-pile carpet
      carpet: pbrSet(n, (i, x, y, o) => { const g = 0.68 + 0.26 * fine[i] + 0.1 * f1[i] - 0.12 * grime[i]; o[0] = o[1] = o[2] = g; o[3] = 0.97; o[4] = fine[i] * 0.8 + fine4[i] * 0.3; }, 1.2),
    };
    K.mat = (kind, color, extra = {}) => { const S = K[kind]; return new THREE.MeshStandardMaterial({ map: S.map, roughnessMap: S.roughnessMap, normalMap: S.normalMap, normalScale: new THREE.Vector2(0.7, 0.7), color, roughness: 1, metalness: 0, envMapIntensity: 0.4, ...extra }); };
    CPK.k = K; CPK.ms = Math.round(performance.now() - t0); return K;
  }
  // world-scale UVs so one tiling texture keeps the same physical grain on every box
  function wuv(geo, tile = 0.3) { const p = geo.attributes.position, nn = geo.attributes.normal, uv = geo.attributes.uv; for (let i = 0; i < p.count; i++) { const ax = Math.abs(nn.getX(i)), ay = Math.abs(nn.getY(i)), az = Math.abs(nn.getZ(i)); let u, v; if (ax >= ay && ax >= az) { u = p.getZ(i); v = p.getY(i); } else if (ay >= az) { u = p.getX(i); v = p.getZ(i); } else { u = p.getX(i); v = p.getY(i); } uv.setXY(i, u / tile, v / tile); } uv.needsUpdate = true; return geo; }
  function instOf(geo, mat, list) { if (!list.length) return null; const im = new THREE.InstancedMesh(geo, mat, list.length); const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sv = new THREE.Vector3(); list.forEach((L, i) => { p.set(L[0], L[1], L[2]); q.setFromEuler(e.set(L[3] || 0, L[4] || 0, L[5] || 0)); const k = L[6] || 1; sv.set(k, k, k); im.setMatrixAt(i, m4.compose(p, q, sv)); }); im.instanceMatrix.needsUpdate = true; im.frustumCulled = false; return im; }
  // shared switch hardware: lit push-button caps (dark cockpit: most caps unlit), knobs, toggles, guards
  function cpParts() {
    if (CPK.parts) return CPK.parts; const K = cpKit();
    const cap = (top, bot, lit, col) => { const c = cnv(128), g = c.getContext('2d'); g.fillStyle = lit === undefined ? '#141517' : '#000'; g.fillRect(0, 0, 128, 128); g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '700 30px "Helvetica Neue", Arial, sans-serif';
      if (lit === undefined) { g.strokeStyle = '#2a2c2f'; g.lineWidth = 4; g.strokeRect(6, 6, 116, 116); g.fillStyle = '#4a4c50'; g.fillText(top, 64, 38); g.fillText(bot, 64, 92); } else { g.fillStyle = col; g.fillText(lit === 0 ? top : bot, 64, lit === 0 ? 38 : 92); g.shadowColor = col; }
      return mkTex(c, true, false); };
    const base = cap('FAULT', 'OFF');
    const capM = (lit, col, txt) => new THREE.MeshStandardMaterial({ map: base, roughness: 0.38, metalness: 0, color: 0xffffff, ...(lit !== undefined ? { emissive: 0xffffff, emissiveMap: cap(txt[0], txt[1], lit, col), emissiveIntensity: 1.6 } : {}) });
    const P = {
      gCap: new THREE.BoxGeometry(0.0175, 0.0175, 0.008).translate(0, 0, 0.004),
      gKnob: new THREE.CylinderGeometry(0.0082, 0.0102, 0.013, 24).rotateX(Math.PI / 2).translate(0, 0, 0.0065),
      gSkirt: new THREE.CylinderGeometry(0.0145, 0.0145, 0.0022, 28).rotateX(Math.PI / 2).translate(0, 0, 0.0011),
      gPtr: new THREE.BoxGeometry(0.0016, 0.0074, 0.0012).translate(0, 0.0042, 0.0133),
      gNut: new THREE.CylinderGeometry(0.0045, 0.0045, 0.004, 12).rotateX(Math.PI / 2).translate(0, 0, 0.002),
      gLever: new THREE.CylinderGeometry(0.0013, 0.0019, 0.021, 8).translate(0, 0.0105, 0),
      gGuard: new THREE.BoxGeometry(0.022, 0.03, 0.017).translate(0, 0, 0.0085),
      caps: { dark: capM(), white: capM(1, '#ffffff', ['FAULT', 'OFF']), blue: capM(1, '#33b3ff', ['FAULT', 'ON']), amber: capM(0, '#ffa31a', ['FAULT', 'OFF']), green: capM(1, '#3dff7a', ['', 'AVAIL']) },
      knobM: K.mat('plastic', 0x1c1d20, { roughness: 0.75 }), skirtM: K.mat('metal', 0x7d8187, { metalness: 0.85 }), ptrM: new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.6 }),
      metalM: K.mat('metal', 0xc9ccd1, { metalness: 0.95 }), guardM: new THREE.MeshStandardMaterial({ color: 0xc2161c, transparent: true, opacity: 0.55, roughness: 0.22, metalness: 0, depthWrite: false }),
    };
    P.capM = capM; CPK.parts = P; return P;
  }
  // A panel is one textured plate (colour + backlit-label emissive + bevel/engraving normal map, worn-plastic roughness)
  // plus instanced 3D hardware. Coordinates are metres from the panel's top-left corner.
  function cpPanel(spec) {
    const K = cpKit(), PT = cpParts(); const ppm = Math.min(spec.ppm || (Q.grass ? 1100 : 650), 1800 / Math.max(spec.w, spec.h));
    const W = Math.max(16, Math.round(spec.w * ppm)), H = Math.max(16, Math.round(spec.h * ppm));
    const cC = cnv(W, H), cE = cnv(W, H), cH = cnv(W, H), gC = cC.getContext('2d'), gE = cE.getContext('2d'), gH = cH.getContext('2d');
    gC.fillStyle = spec.gap || '#121316'; gC.fillRect(0, 0, W, H); gE.fillStyle = '#000'; gE.fillRect(0, 0, W, H); gH.fillStyle = '#2a2a2a'; gH.fillRect(0, 0, W, H);
    const P = (v) => v * ppm; const all = [gC, gE, gH];
    const rr = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect(P(x), P(y), P(w), P(h), P(r)); };
    const txt = (t, x, y, sz, col = '#ecebe4', em = '#ffffff', bold = true, hcol = '#6c6c6c') => { if (!t) return; for (const [g, c] of [[gC, col], [gE, em], [gH, hcol]]) { if (!c) continue; g.font = `${bold ? 700 : 500} ${Math.max(5, P(sz))}px "Helvetica Neue", Helvetica, Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = c; g.fillText(t, P(x), P(y)); } };
    const L = { caps: { dark: [], white: [], blue: [], amber: [], green: [] }, knob: [], skirt: [], ptr: [], nut: [], lever: [], guard: [] };
    const lx = (x) => x - spec.w / 2, ly = (y) => spec.h / 2 - y; const base = spec.base || '#5d6670';
    for (const md of spec.modules) {
      gC.fillStyle = md.base || base; rr(gC, md.x + 0.002, md.y + 0.002, md.w - 0.004, md.h - 0.004, 0.003); gC.fill();
      gH.fillStyle = '#8a8a8a'; rr(gH, md.x + 0.002, md.y + 0.002, md.w - 0.004, md.h - 0.004, 0.003); gH.fill();
      gH.fillStyle = '#9a9a9a'; rr(gH, md.x + 0.004, md.y + 0.004, md.w - 0.008, md.h - 0.008, 0.003); gH.fill();
      if (!md.noScrews) for (const [sx, sy] of [[0.006, 0.006], [md.w - 0.006, 0.006], [0.006, md.h - 0.006], [md.w - 0.006, md.h - 0.006]]) { const X = P(md.x + sx), Y = P(md.y + sy), R = Math.max(1.5, P(0.0022)); gC.fillStyle = '#9ea2a6'; gC.beginPath(); gC.arc(X, Y, R, 0, 7); gC.fill(); gC.strokeStyle = '#3a3c40'; gC.lineWidth = Math.max(1, R * 0.35); gC.beginPath(); gC.moveTo(X - R * 0.8, Y - R * 0.3); gC.lineTo(X + R * 0.8, Y + R * 0.3); gC.stroke(); gH.fillStyle = '#d0d0d0'; gH.beginPath(); gH.arc(X, Y, R, 0, 7); gH.fill(); }
      if (md.title) { txt(md.title, md.x + md.w / 2, md.y + 0.0095, 0.0058); if (md.w > 0.08) for (const g of [gC, gE]) { g.strokeStyle = g === gC ? '#e6e5de' : '#fff'; g.lineWidth = Math.max(1, P(0.0007)); const tw = Math.min(md.w * 0.36, md.title.length * 0.0024 + 0.01); g.beginPath(); g.moveTo(P(md.x + 0.01), P(md.y + 0.0095)); g.lineTo(P(md.x + md.w / 2 - tw), P(md.y + 0.0095)); g.moveTo(P(md.x + md.w / 2 + tw), P(md.y + 0.0095)); g.lineTo(P(md.x + md.w - 0.01), P(md.y + 0.0095)); g.stroke(); } }
      for (const it of md.items || []) {
        const x = it.x, y = it.y, X = lx(x), Y = ly(y);
        if (it.t === 'pb') { gC.fillStyle = '#08090a'; rr(gC, x - 0.0122, y - 0.0122, 0.0244, 0.0244, 0.002); gC.fill(); gH.fillStyle = '#404040'; rr(gH, x - 0.0122, y - 0.0122, 0.0244, 0.0244, 0.002); gH.fill(); txt(it.lab, x, y + 0.0185, 0.0042); L.caps[it.c || 'dark'].push([X, Y, 0]); }
        else if (it.t === 'knob') { const pos = it.pos || ['OFF', 'AUTO', 'ON'], n = pos.length, k = it.sz || 1, sel = it.sel ?? (n > 2 ? 1 : 0); for (let i = 0; i < n; i++) { const a = -0.8 + (n === 1 ? 0.8 : 1.6 * i / (n - 1)); for (const g of [gC, gE]) { g.strokeStyle = g === gC ? '#ecebe4' : '#fff'; g.lineWidth = Math.max(1, P(0.0008)); g.beginPath(); g.moveTo(P(x + Math.sin(a) * 0.0155 * k), P(y - Math.cos(a) * 0.0155 * k)); g.lineTo(P(x + Math.sin(a) * 0.019 * k), P(y - Math.cos(a) * 0.019 * k)); g.stroke(); } txt(pos[i], x + Math.sin(a) * 0.026 * k, y - Math.cos(a) * 0.025 * k, 0.0036, '#ecebe4', '#fff', false); if (i === sel) L.ptr.push([X, Y, 0, 0, 0, -a, k]); }
          txt(it.lab, x, y + 0.023 * k, 0.0042); L.knob.push([X, Y, 0, 0, 0, 0, k]); L.skirt.push([X, Y, 0, 0, 0, 0, k]); }
        else if (it.t === 'tog') { gC.fillStyle = '#26282b'; rr(gC, x - 0.007, y - 0.011, 0.014, 0.022, 0.002); gC.fill(); txt('ON', x, y - 0.015, 0.0034, '#ecebe4', '#fff', false); txt('OFF', x, y + 0.015, 0.0034, '#ecebe4', '#fff', false); txt(it.lab, x, y + 0.022, 0.0042); L.nut.push([X, Y, 0]); L.lever.push([X, Y, 0.003, Math.PI / 2 - (it.up === false ? -0.5 : 0.5), 0, 0]); if (it.guard) L.guard.push([X, Y, 0]); }
        else if (it.t === 'ann') { const w = it.w || 0.034, h = it.h || 0.016; gC.fillStyle = '#0a0a0b'; rr(gC, x - w / 2, y - h / 2, w, h, 0.0015); gC.fill(); gH.fillStyle = '#b4b4b4'; rr(gH, x - w / 2, y - h / 2, w, h, 0.0015); gH.fill(); const col = it.col || '#ffa31a';
          if (it.lit) { const gr = gC.createRadialGradient(P(x), P(y), 1, P(x), P(y), P(w * 0.7)); gr.addColorStop(0, col + '55'); gr.addColorStop(1, col + '00'); gC.fillStyle = gr; gC.fillRect(P(x - w / 2), P(y - h / 2), P(w), P(h)); gE.fillStyle = col + '30'; gE.fillRect(P(x - w / 2), P(y - h / 2), P(w), P(h)); }
          (it.lines || [it.lab]).forEach((ln, i, a) => txt(ln, x, y + (i - (a.length - 1) / 2) * h * 0.42, Math.min(0.0046, h * 0.36), it.lit ? col : '#3c3b38', it.lit ? col : null, true, null)); }
        else if (it.t === 'disp') { const w = it.w || 0.05, h = it.h || 0.014; gC.fillStyle = '#030303'; rr(gC, x - w / 2, y - h / 2, w, h, 0.001); gC.fill(); gH.fillStyle = '#303030'; rr(gH, x - w / 2, y - h / 2, w, h, 0.001); gH.fill(); for (const g of [gC, gE]) { g.font = `600 ${Math.max(5, P(h * 0.72))}px "SF Mono", Menlo, monospace`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = it.col || '#ffb02e'; g.fillText(it.v, P(x), P(y + h * 0.04)); } if (it.lab) txt(it.lab, x, y - h / 2 - 0.005, 0.0036, '#ecebe4', '#fff', false); }
        else if (it.t === 'key') { const w = it.w || 0.012, h = it.h || 0.01; gC.fillStyle = it.kc || '#2c2e31'; rr(gC, x - w / 2, y - h / 2, w, h, 0.0014); gC.fill(); gC.fillStyle = 'rgba(255,255,255,.07)'; rr(gC, x - w / 2, y - h / 2, w, h * 0.35, 0.0014); gC.fill(); gH.fillStyle = '#e2e2e2'; rr(gH, x - w / 2, y - h / 2, w, h, 0.0014); gH.fill(); gH.fillStyle = '#f4f4f4'; rr(gH, x - w / 2 + 0.001, y - h / 2 + 0.001, w - 0.002, h - 0.002, 0.0012); gH.fill(); txt(it.lab, x, y, Math.min(0.0038, h * 0.42), it.tc || '#f2f2f2', '#9a9a9a', true, null); }
        else if (it.t === 'cb') { const X0 = P(x), Y0 = P(y), R = Math.max(1.5, P(0.0042)); gC.fillStyle = it.out ? '#f4f4ee' : '#cfd0cc'; gC.beginPath(); gC.arc(X0, Y0, R * (it.out ? 1.45 : 1.25), 0, 7); gC.fill(); gC.fillStyle = '#0c0c0d'; gC.beginPath(); gC.arc(X0, Y0, R, 0, 7); gC.fill(); gC.fillStyle = 'rgba(255,255,255,.18)'; gC.beginPath(); gC.arc(X0 - R * 0.3, Y0 - R * 0.3, R * 0.4, 0, 7); gC.fill(); gH.fillStyle = '#c8c8c8'; gH.beginPath(); gH.arc(X0, Y0, R * 1.25, 0, 7); gH.fill(); gH.fillStyle = '#f0f0f0'; gH.beginPath(); gH.arc(X0, Y0, R, 0, 7); gH.fill(); }
        else if (it.t === 'label') txt(it.lab, x, y, it.sz || 0.0045, it.col || '#ecebe4', it.em === false ? null : '#fff', it.bold !== false);
        else if (it.t === 'line') for (const g of [gC, gE]) { g.strokeStyle = g === gC ? '#e6e5de' : '#fff'; g.lineWidth = Math.max(1, P(0.0007)); g.beginPath(); g.moveTo(P(it.x), P(it.y)); g.lineTo(P(it.x2), P(it.y2)); g.stroke(); }
      }
    }
    // grain: multiply worn-plastic colour over the faceplate
    gC.globalCompositeOperation = 'multiply'; gC.fillStyle = gC.createPattern(K.plastic.map.image, 'repeat'); gC.save(); gC.scale(ppm * 0.3 / K.plastic.map.image.width, ppm * 0.3 / K.plastic.map.image.width); gC.fillRect(0, 0, W * 4, H * 4); gC.restore(); gC.globalCompositeOperation = 'source-over';
    const rough = K.plastic.roughnessMap.clone(); rough.repeat.set(spec.w / 0.3, spec.h / 0.3); rough.needsUpdate = true;
    const mat = new THREE.MeshStandardMaterial({ map: mkTex(cC, true, false), emissive: 0xfff1dc, emissiveMap: mkTex(cE, true, false), emissiveIntensity: spec.em ?? 0.5, normalMap: normalFromH(lumOf(cH), W, H, ppm > 900 ? 2.2 : 1.5, false), normalScale: new THREE.Vector2(0.9, 0.9), roughnessMap: rough, roughness: 1, metalness: 0.04 });
    const grp = new THREE.Group(); const plate = new THREE.Mesh(new THREE.PlaneGeometry(spec.w, spec.h), mat); grp.add(plate);
    const add = (im) => im && grp.add(im);
    for (const [k, list] of Object.entries(L.caps)) add(instOf(PT.gCap, PT.caps[k], list));
    add(instOf(PT.gKnob, PT.knobM, L.knob)); add(instOf(PT.gSkirt, PT.skirtM, L.skirt)); add(instOf(PT.gPtr, PT.ptrM, L.ptr)); add(instOf(PT.gNut, PT.metalM, L.nut)); add(instOf(PT.gLever, PT.metalM, L.lever)); add(instOf(PT.gGuard, PT.guardM, L.guard));
    grp.userData.count = Object.values(L.caps).reduce((a, b) => a + b.length, 0) + L.knob.length + L.lever.length; return grp;
  }
  // fill a module with a believable mix of hardware; labels come from per-family vocabularies
  const CP_VOC = {
    ab: { titles: ['ADIRS', 'FLT CTL', 'EVAC', 'EMER ELEC PWR', 'GPWS', 'RCDR', 'OXYGEN', 'CALLS', 'WIPER', 'FIRE', 'HYD', 'FUEL', 'ELEC', 'AIR COND', 'ANTI ICE', 'CABIN PRESS', 'EXT LT', 'APU', 'SIGNS', 'INT LT', 'VENTILATION', 'CARGO SMOKE', 'ENG', 'PROBE/WINDOW HEAT'],
      pb: ['PACK 1', 'PACK 2', 'ENG 1 BLEED', 'APU BLEED', 'HOT AIR', 'GEN 1', 'GEN 2', 'BAT 1', 'BAT 2', 'EXT PWR', 'L TK PUMP 1', 'CTR TK PUMP', 'MODE SEL', 'X FEED', 'BLUE ELEC PUMP', 'PTU', 'ENG 1 PUMP', 'WING', 'ENG 1', 'PROBE', 'BLOWER', 'EXTRACT', 'MASTER SW', 'START', 'IR 1', 'IR 2', 'IR 3', 'AC ESS FEED', 'GALY & CAB', 'COMMERCIAL', 'IDG 1', 'BUS TIE', 'RAM AIR', 'DITCHING', 'CREW SUPPLY', 'ELAC 1', 'SEC 1', 'FAC 1', 'SYS 1', 'FLAP MODE'],
      knob: ['PACK FLOW', 'CKPT', 'FWD CABIN', 'AFT CABIN', 'X BLEED', 'IR 1', 'IR 2', 'IR 3', 'LDG ELEV', 'MODE', 'STROBE', 'BEACON', 'NAV & LOGO', 'RWY TURN OFF', 'NOSE', 'DOME', 'ANN LT', 'WIPER', 'SEAT BELTS', 'NO SMOKING', 'EMER EXIT LT'],
      pos: [['OFF', 'AUTO', 'ON'], ['LO', 'NORM', 'HI'], ['SHUT', 'AUTO', 'OPEN'], ['OFF', 'NAV', 'ATT'], ['OFF', 'SLOW', 'FAST'], ['TEST', 'BRT', 'DIM'], ['OFF', 'ON']],
      ann: [['FAULT'], ['LO PR'], ['ON BAT'], ['AVAIL'], ['FIRE'], ['SQUIB', 'DISCH']], cap: (r) => r < 0.08 ? 'white' : r < 0.12 ? 'blue' : r < 0.135 ? 'amber' : r < 0.15 ? 'green' : 'dark', mix: [0.62, 0.2, 0.1, 0.08] },
    bo: { titles: ['ELECTRICAL', 'HYDRAULIC', 'FUEL', 'BLEED AIR', 'PRESSURIZATION', 'ANTI-ICE', 'WINDOW HEAT', 'LIGHTS', 'IRS', 'APU', 'ENGINE START', 'FLIGHT CONTROL', 'AIR CONDITIONING', 'PASSENGER SIGNS', 'CARGO FIRE', 'EEC', 'YAW DAMPER', 'WIPERS', 'NAVIGATION', 'EMERGENCY'],
      pb: ['BATTERY', 'APU GEN', 'BUS TIE', 'L UTIL', 'R UTIL', 'IFE/PASS SEATS', 'L FWD', 'L AFT', 'CTR L', 'CTR R', 'ENG 1', 'ELEC 2', 'L PACK', 'R PACK', 'ISOLATION', 'WING', 'ENG', 'L WINDOW', 'FWD', 'SIDE', 'RECIRC', 'TRIM AIR', 'GPWS', 'EEC 1', 'CROSSFEED', 'STBY RUD'],
      knob: ['STANDBY POWER', 'BUS TRANSFER', 'IRS L', 'IRS R', 'L ENG START', 'R ENG START', 'IGNITION', 'FLT ALT', 'LAND ALT', 'TEMP', 'CONT CAB', 'FWD CAB', 'AFT CAB', 'L WIPER', 'R WIPER', 'POSITION', 'DISPLAYS', 'EMER EXIT', 'NO SMOKING', 'FASTEN BELTS'],
      pos: [['OFF', 'AUTO', 'ON'], ['OFF', 'ALIGN', 'NAV', 'ATT'], ['GRD', 'OFF', 'CONT', 'FLT'], ['C', 'AUTO', 'W'], ['OFF', 'INT', 'LOW', 'HIGH'], ['STEADY', 'OFF', 'STROBE']],
      ann: [['LOW', 'PRESSURE'], ['OVERHEAT'], ['VALVE', 'OPEN'], ['OFF'], ['TRANSFER', 'BUS OFF'], ['SOURCE', 'OFF'], ['DRIVE'], ['BAT', 'DISCHARGE'], ['ALIGN'], ['ON DC']], cap: (r) => r < 0.06 ? 'blue' : r < 0.075 ? 'amber' : 'dark', mix: [0.3, 0.27, 0.23, 0.2] },
  };
  function cpFill(md, rnd, voc, opt = {}) {
    const items = md.items || (md.items = []); const top = md.y + (md.title ? 0.02 : 0.008), avail = md.h - (top - md.y) - 0.006;
    const rows = Math.max(1, Math.min(opt.rows || 3, Math.floor(avail / 0.05))), cols = Math.max(1, Math.floor((md.w - 0.01) / (opt.pitch || 0.045)));
    const pick = (a) => a[(rnd() * a.length) | 0]; const mix = opt.mix || voc.mix;
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const x = md.x + (i + 0.5) * md.w / cols, y = top + (j + 0.4) * avail / rows; const q = rnd();
      if (q < mix[0]) items.push({ t: 'pb', x, y, lab: pick(voc.pb), c: voc.cap(rnd()) });
      else if (q < mix[0] + mix[1]) items.push({ t: 'knob', x, y, lab: pick(voc.knob), pos: pick(voc.pos), sel: (rnd() * 3) | 0 });
      else if (q < mix[0] + mix[1] + mix[2]) items.push({ t: 'tog', x, y, lab: pick(voc.pb), guard: rnd() < 0.3, up: rnd() < 0.6 });
      else items.push({ t: 'ann', x, y, lines: pick(voc.ann), lit: rnd() < 0.07, col: rnd() < 0.5 ? '#ffa31a' : '#33b3ff' });
    }
    return md;
  }
  function cpGrid(w, h, cols, rows, voc, seed, opt = {}) {
    let r = seed; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647; const mods = []; const titles = voc.titles.slice();
    for (let j = 0; j < rows; j++) { let x = 0; const ws = []; for (let i = 0; i < cols; i++) ws.push(0.6 + rnd() * 0.8); const tw = ws.reduce((a, b) => a + b, 0);
      for (let i = 0; i < cols; i++) { const mw = ws[i] / tw * w; mods.push(cpFill({ x, y: j * h / rows, w: mw, h: h / rows, title: titles[(j * cols + i + seed) % titles.length] }, rnd, voc, opt)); x += mw; } }
    return mods;
  }
  function cbPanel(w, h, base, seed) { // circuit-breaker field: rows of black breaker caps with white collars
    let r = seed; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647; const mods = []; const cols = Math.max(1, Math.round(w / 0.16)), rows = Math.max(1, Math.round(h / 0.12));
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const md = { x: i * w / cols, y: j * h / rows, w: w / cols, h: h / rows, title: ['FLT CTL', 'NAV', 'FUEL', 'ELEC', 'HYD', 'ICE & RAIN', 'COM', 'AUTO FLT', 'LIGHTING', 'AIR COND', 'ENG', 'APU', 'FWS', 'DOORS'][(i + j * cols + seed) % 14], items: [] };
      for (let yy = md.y + 0.024; yy < md.y + md.h - 0.012; yy += 0.021) for (let xx = md.x + 0.012; xx < md.x + md.w - 0.008; xx += 0.0155) md.items.push({ t: 'cb', x: xx, y: yy, out: rnd() < 0.015 }); mods.push(md); }
    return cpPanel({ w, h, base, modules: mods, em: 0.25, ppm: 900 });
  }
  function glareTex() {
    if (CPK.glare) return CPK.glare; const c = cnv(256), g = c.getContext('2d'); let r = 99; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
    const lg = g.createLinearGradient(0, 256, 256, 0); lg.addColorStop(0.28, 'rgba(255,255,255,0)'); lg.addColorStop(0.42, 'rgba(255,255,255,.22)'); lg.addColorStop(0.47, 'rgba(255,255,255,.06)'); lg.addColorStop(0.55, 'rgba(255,255,255,.14)'); lg.addColorStop(0.7, 'rgba(255,255,255,0)'); g.fillStyle = lg; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 9; i++) { const x = rnd() * 256, y = rnd() * 256, R = 8 + rnd() * 26; const rg = g.createRadialGradient(x, y, 1, x, y, R); rg.addColorStop(0, 'rgba(255,255,255,.07)'); rg.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = rg; g.fillRect(x - R, y - R, R * 2, R * 2); }
    for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(255,255,255,${0.04 + rnd() * 0.1})`; g.fillRect(rnd() * 256, rnd() * 256, 1, 1); }
    const vg = g.createRadialGradient(128, 128, 90, 128, 128, 182); vg.addColorStop(0, 'rgba(255,255,255,0)'); vg.addColorStop(1, 'rgba(255,255,255,.08)'); g.fillStyle = vg; g.fillRect(0, 0, 256, 256);
    return (CPK.glare = mkTex(c, true, false));
  }
  function stripeTex() { if (CPK.stripe) return CPK.stripe; const c = cnv(256, 16), g = c.getContext('2d'); g.fillStyle = '#16171a'; g.fillRect(0, 0, 256, 16); g.fillStyle = '#e8e8e2'; for (let i = 0; i < 16; i++) g.fillRect(i * 16 + 2, 0, 5, 16); return (CPK.stripe = mkTex(c, true)); }
  function drawMCDU(g, S, o, ab, alt, gs) {
    g.fillStyle = '#020403'; g.fillRect(0, 0, S, S * 0.8); const f = (sz) => `${sz * S}px ${MONO}`; const T = (t, x, y, c, al = 'left', sz = 0.062) => { g.font = f(sz); g.textAlign = al; g.fillStyle = c; g.fillText(t, x * S, y * S); };
    const W = '#f2f2f2', C = '#3ad8ff', Gn = '#46e86a', A = '#ffb02e', M = '#e070ff'; const fl = (o.flight || '').trim() || o.r || '';
    T(ab ? 'PROG' : 'PROGRESS', 0.5, 0.08, W, 'center', 0.07); T(fl, 0.96, 0.08, ab ? Gn : W, 'right');
    T(ab ? 'CRZ' : 'FROM', 0.04, 0.17, W, 'left', 0.05); T(o.ground ? 'GND' : 'FL' + String(Math.round(alt / 100)).padStart(3, '0'), 0.04, 0.24, ab ? Gn : M);
    T('GS', 0.96, 0.17, W, 'right', 0.05); T(Math.round(gs) + ' KT', 0.96, 0.24, Gn, 'right');
    T('TRK', 0.04, 0.33, W, 'left', 0.05); T(String(Math.round(o.track || 0)).padStart(3, '0') + '°', 0.04, 0.4, Gn);
    T('SQUAWK', 0.96, 0.33, W, 'right', 0.05); T(o.squawk || '----', 0.96, 0.4, C, 'right');
    T('POSITION', 0.04, 0.49, W, 'left', 0.05); T(o.lat != null ? `${Math.abs(o.lat).toFixed(2)}${o.lat >= 0 ? 'N' : 'S'}/${Math.abs(o.lon).toFixed(2)}${o.lon >= 0 ? 'E' : 'W'}` : '----', 0.04, 0.56, Gn);
    T('ROUTE', 0.04, 0.65, W, 'left', 0.05); T(o.from && o.to ? `${o.from}-${o.to}` : '----/----', 0.04, 0.72, o.from ? C : A); T('ADS-B LIVE', 0.96, 0.72, '#7a8a80', 'right', 0.045);
  }
  // the cockpit sits inside the (hidden) fuselage: real flight decks get little direct sun on the panels, so
  // direct light on cockpit materials is cut to ~25% (sky/env fill stays), which removes the washed-out look.
  function cpShade(G) { G.traverse((o) => { if (!o.isMesh) return; for (const m of Array.isArray(o.material) ? o.material : [o.material]) { if (!m || m.userData.cpShade || !m.isMeshStandardMaterial) continue; m.userData.cpShade = true;
    const prev = m.onBeforeCompile; const key = m.customProgramCacheKey ? m.customProgramCacheKey.bind(m) : () => '';
    m.onBeforeCompile = (sh, r) => { if (prev) prev(sh, r); sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n reflectedLight.directDiffuse *= 0.25; reflectedLight.directSpecular *= 0.35; reflectedLight.indirectDiffuse *= 0.7;'); };
    m.customProgramCacheKey = () => key() + '|cpS'; m.needsUpdate = true; } }); }
  // perf: the procedural flight deck is ~800 small meshes (knobs, switches, panels). Bake every static, opaque mesh into
  // one merged mesh per material (moving levers, displays and their parents are left alone) -> ~800 draw calls become ~60.
  // ---------------- Heidi's cockpit: Boeing 757-200 Icelandair flight deck (VTX, Sketchfab, CC-BY-NC-SA-4.0) ----------------
  // KTX2 (ETC1S) + meshopt GLB. The model's own EFIS/EICAS screens all sample one 1024² atlas (material "Material.066");
  // that atlas is swapped for a live canvas: the original artwork stays for the CDUs/radios and our live PFD/ND/EICAS are
  // painted into their cells, so the data lands exactly on the real screen meshes.
  const CK = { state: 'off', scene: null, atlas: null, base: null, eye: new THREE.Vector3(-0.52, -5.21, -29.16) };
  const CK_CREDIT = ' · Cockpit: “Boeing 757-200 Icelandair Cockpit” by VTX (Sketchfab, CC BY-NC-SA 4.0)';
  const CK_CELLS = { PFD_L: [8, 8, 316, 300], ND_L: [8, 312, 316, 724], PFD_R: [324, 8, 640, 300], ND_R: [324, 312, 640, 724], EICAS: [648, 8, 1016, 360] };
  // the Sketchfab export is rigged (45 skinned meshes in their bind pose): bake the bone transforms into plain static
  // meshes once, so clones can be parented to the aircraft (skinned clones would stay glued to the original skeleton).
  function ckUnskin(s) { s.updateMatrixWorld(true); const sk = []; s.traverse((o) => { if (o.isSkinnedMesh) sk.push(o); });
    const M = new THREE.Matrix4(), T = new THREE.Matrix4(), A = new THREE.Matrix4(), v = new THREE.Vector3(), n = new THREE.Vector3(), N3 = new THREE.Matrix3(), si = new THREE.Vector4(), sw = new THREE.Vector4();
    for (const o of sk) { const g = o.geometry, pa = g.attributes.position, na = g.attributes.normal, I = g.attributes.skinIndex, W = g.attributes.skinWeight, sb = o.skeleton; sb.update();
      const P = new Float32Array(pa.count * 3), Nn = na ? new Float32Array(pa.count * 3) : null;
      for (let i = 0; i < pa.count; i++) { si.fromBufferAttribute(I, i); sw.fromBufferAttribute(W, i); A.set(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0);
        for (let k = 0; k < 4; k++) { const w = sw.getComponent(k); if (!w) continue; T.multiplyMatrices(sb.bones[si.getComponent(k)].matrixWorld, sb.boneInverses[si.getComponent(k)]); for (let e = 0; e < 16; e++) A.elements[e] += T.elements[e] * w; }
        M.multiplyMatrices(o.bindMatrixInverse, A).multiply(o.bindMatrix);
        v.fromBufferAttribute(pa, i).applyMatrix4(M); P[i * 3] = v.x; P[i * 3 + 1] = v.y; P[i * 3 + 2] = v.z;
        if (Nn) { N3.getNormalMatrix(M); n.fromBufferAttribute(na, i).applyMatrix3(N3).normalize(); Nn[i * 3] = n.x; Nn[i * 3 + 1] = n.y; Nn[i * 3 + 2] = n.z; } }
      const ng = new THREE.BufferGeometry(); ng.setAttribute('position', new THREE.BufferAttribute(P, 3)); if (Nn) ng.setAttribute('normal', new THREE.BufferAttribute(Nn, 3));
      for (const k of Object.keys(g.attributes)) if (!/^(position|normal|skinIndex|skinWeight)$/.test(k)) ng.setAttribute(k, g.attributes[k]); if (g.index) ng.setIndex(g.index); for (const gr of g.groups) ng.addGroup(gr.start, gr.count, gr.materialIndex);
      const m = new THREE.Mesh(ng, o.material); m.name = o.name; m.position.copy(o.position); m.quaternion.copy(o.quaternion); m.scale.copy(o.scale); o.parent.add(m); o.parent.remove(o); g.dispose(); }
    const bones = []; s.traverse((o) => { if (o.isBone) bones.push(o); }); return sk.length; }
  function ckLoad() {
    if (CK.state !== 'off') return; CK.state = 'loading'; const t0 = performance.now();
    const im = new Image(); im.src = 'assets/cockpit-757/screens.webp'; im.onload = () => { CK.base = im; };
    gltf.loadAsync('assets/cockpit-757/cockpit.glb').then((g) => {
      const sc = g.scene; const nsk = ckUnskin(sc); sc.updateMatrixWorld(true); console.log('cockpit-757 unskinned ' + nsk);
      sc.traverse((o) => {
        if (!o.isMesh) return; o.frustumCulled = false; const m = o.material; if (!m) return; const n = m.name || '';
        if (m.map) m.map.anisotropy = renderer.capabilities.getMaxAnisotropy();
        if (n === 'generic_glass') { // windscreen: clear glass with sky reflections instead of the tinted mirror it ships as
          m.metalness = 0; m.roughness = 0.03; m.color.set(0xe6f0ec); m.opacity = 0.06; m.envMapIntensity = 1.4; m.depthWrite = false; if ('specularIntensity' in m) m.specularIntensity = 1; o.renderOrder = 20; }
        else if (n === 'glass_t1') { m.map = null; m.color.set(0xdfe9e6); m.opacity = 0.07; m.metalness = 0; m.roughness = 0.02; m.envMapIntensity = 1.4; m.depthWrite = false; o.renderOrder = 19; }
        else if (/glass/.test(n)) { m.depthWrite = false; o.renderOrder = 19; }
        else if (n === 'Material.066') { o.userData.atlas = true; o.userData.disp = { nm: 'ATLAS' }; CK.screenMat = m; m.roughness = 0.08; }
        else if (m.isMeshStandardMaterial) m.envMapIntensity = 0.45;
      });
      CK.scene = sc; CK.state = 'ready'; CP.hex = null; // force the cockpit view to rebuild with the real model
      console.log('PERF cockpit-757 loaded ' + Math.round(performance.now() - t0) + 'ms');
    }).catch((e) => { CK.state = 'failed'; console.warn('cockpit-757 load failed', e); });
  }
  window.__CK = () => ({ CK, CP, cam: camera, THREE, CPW: typeof CPW !== "undefined" ? CPW : null });
  function ckAtlasDraw(g, S, st) {
    if (CK.base) g.drawImage(CK.base, 0, 0, S, S); else { g.fillStyle = '#05070a'; g.fillRect(0, 0, S, S); }
    const k = S / 1024; const cell = (rc, fn) => { const [x0, y0, x1, y1] = rc.map((v) => v * k); const w = x1 - x0, h = y1 - y0, sz = Math.min(w, h);
      g.save(); g.beginPath(); g.rect(x0, y0, w, h); g.clip(); g.fillStyle = '#05070a'; g.fillRect(x0, y0, w, h); g.translate(x0 + (w - sz) / 2, y0 + (h - sz) / 2); fn(g, sz, st); g.restore(); };
    cell(CK_CELLS.PFD_L, drawPFD); cell(CK_CELLS.PFD_R, drawPFD); cell(CK_CELLS.ND_L, drawND); cell(CK_CELLS.ND_R, drawND); cell(CK_CELLS.EICAS, drawEICAS);
  }
  // while the 757 deck streams in (a few seconds on first use) the eye sits at the captain's seat with no cockpit drawn
  function ckPlaceholder(r) { const m = r.meta, s = THREE.MathUtils.clamp(m.R / 2, 0.72, 1.1); const G = new THREE.Group(); G.name = 'cockpitWait'; CP.dyn = {}; CP.mcp = null; CP.disp = [];
    G.userData.eye = new THREE.Vector3(-0.55 * s, m.y0 + m.R * 0.22 - 0.13, -m.len * 0.5 + m.R * 1.35); return G; }
  function ckBuild(r) {
    const m = r.meta, s = THREE.MathUtils.clamp(m.R / 2, 0.72, 1.1);
    const E = new THREE.Vector3(-0.55 * s, m.y0 + m.R * 0.22, -m.len * 0.5 + m.R * 1.35);
    const G = new THREE.Group(); G.name = 'cockpit757'; CP.dyn = {}; CP.mcp = null;
    const sc = CK.scene.clone(true); sc.position.copy(E).sub(CK.eye); G.add(sc);
    if (!CK.atlas) { const c = document.createElement('canvas'); c.width = c.height = 1024; const tx = new THREE.CanvasTexture(c); tx.flipY = false; tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = renderer.capabilities.getMaxAnisotropy(); CK.atlas = { c, tx }; }
    if (CK.screenMat) { CK.screenMat.map = CK.atlas.tx; CK.screenMat.emissiveMap = CK.atlas.tx; CK.screenMat.emissive.set(0xffffff); CK.screenMat.emissiveIntensity = 1.6; CK.screenMat.needsUpdate = true; }
    const holder = new THREE.Object3D(); holder.userData.disp = { c: CK.atlas, draw: ckAtlasDraw, nm: 'ATLAS' }; CP.disp = [holder];
    G.userData.eye = E; G.userData.real = true; return G;
  }
  // ---------------- d15: Boeing 787 Dreamliner flight deck (CGTrader .blend → Blender 5.2 bake) — optional variant ----------------
  // The 757 stays the cockpit for every aircraft; Settings → Cockpit can switch to the 787 deck. Its five display panes
  // (captain PFD + ND, standby, F/O EICAS + PFD) carry the same live canvases; the blend's panel textures weren't in the
  // download, so panels use the model's own materials with Contrail colours.
  const CK7 = { state: 'off', scene: null, eye: new THREE.Vector3(-0.55, 1.13, -1.22), panes: null };
  const CK7_CREDIT = ' · 787 cockpit: CGTrader “Boeing 787 Dreamliner cockpit” (personal use)';
  function ck7Load() { if (CK7.state !== 'off') return; CK7.state = 'loading'; const t0 = performance.now();
    gltf.loadAsync('assets/cockpit-787/cockpit.glb').then((g) => { const sc = g.scene; sc.updateMatrixWorld(true); CK7.panes = [];
      sc.traverse((o) => { if (!o.isMesh) return; o.frustumCulled = false; const m = o.material; const n = (m && m.name) || '';
        if (/^DISP_\d/.test(o.name) || /^DISP_\d/.test(o.parent && o.parent.name || '')) CK7.panes.push(o);
        else if (n === '_787_Glass') { m.transparent = true; m.opacity = 0.07; m.metalness = 0; m.roughness = 0.03; m.color.set(0xe6f0ec); m.envMapIntensity = 1.4; m.depthWrite = false; o.renderOrder = 20; }
        else if (n === 'HMD') { m.transparent = true; m.opacity = 0.1; m.depthWrite = false; o.renderOrder = 19; }
        else if (m && m.isMeshStandardMaterial) m.envMapIntensity = 0.45; });
      CK7.panes.sort((a, b) => a.name.localeCompare(b.name)); CK7.scene = sc; CK7.state = 'ready'; CP.hex = null;
      console.log('PERF cockpit-787 loaded ' + Math.round(performance.now() - t0) + 'ms panes=' + CK7.panes.length);
    }).catch((e) => { CK7.state = 'failed'; console.warn('cockpit-787 load failed', e); }); }
  function ck7Build(r) {
    const m = r.meta, s = THREE.MathUtils.clamp(m.R / 2, 0.72, 1.1);
    const E = new THREE.Vector3(-0.55 * s, m.y0 + m.R * 0.22, -m.len * 0.5 + m.R * 1.35);
    const G = new THREE.Group(); G.name = 'cockpit787'; CP.dyn = {}; CP.mcp = null; CP.disp = [];
    const sc = CK7.scene.clone(true); sc.position.copy(E).sub(CK7.eye); G.add(sc);
    const fns = [['PFD', drawPFD], ['ND', drawND], ['STBY', drawPFD], ['EICAS', drawEICAS], ['PFD', drawPFD]];
    const panes = []; sc.traverse((o) => { if (o.isMesh && /^DISP_\d/.test(o.name)) panes.push(o); }); panes.sort((a, b) => a.name.localeCompare(b.name));
    panes.forEach((o, i) => { const [nm, fn] = fns[i] || fns[0]; const c = document.createElement('canvas'); c.width = 640; c.height = nm === 'STBY' ? 640 : 486;
      const tx = new THREE.CanvasTexture(c); tx.flipY = false; tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = renderer.capabilities.getMaxAnisotropy();
      o.material = new THREE.MeshBasicMaterial({ map: tx, toneMapped: false }); o.material.color.setScalar(0.92);
      const draw = (g, S, st) => { const W = g.canvas.width, H = g.canvas.height, z = Math.min(W, H); g.fillStyle = '#05070a'; g.fillRect(0, 0, W, H); g.save(); g.translate((W - z) / 2, (H - z) / 2); fn(g, z, st); g.restore(); };
      o.userData.disp = { c: { c, tx }, draw, nm }; CP.disp.push(o); });
    G.userData.eye = E; G.userData.real = true; return G; }
  function cpMerge(G) {
    const dyn = new Set([...(CP.dyn.thr || []), CP.dyn.flap, CP.dyn.sb, CP.dyn.gear, ...(CP.disp || [])].filter(Boolean));
    G.updateMatrixWorld(true); const inv = new THREE.Matrix4().copy(G.matrixWorld).invert(); const groups = new Map(); const kill = [];
    const isDyn = (o) => { for (let q = o; q && q !== G; q = q.parent) if (dyn.has(q)) return true; return false; };
    G.traverse((o) => {
      if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || Array.isArray(o.material) || !o.visible) return;
      const m = o.material; if (!m || m.transparent || o.userData.disp || o.geometry.morphAttributes.position || isDyn(o)) return;
      const g = o.geometry; const key = m.uuid + '|' + Object.keys(g.attributes).sort().join(',') + '|' + (g.index ? 'i' : 'n') + '|' + o.castShadow + o.receiveShadow + '|' + o.renderOrder;
      let e = groups.get(key); if (!e) groups.set(key, e = { m, list: [], o }); e.list.push(o);
    });
    let before = 0, after = 0;
    for (const e of groups.values()) {
      before += e.list.length; if (e.list.length < 2) { after += e.list.length; continue; }
      const geos = e.list.map((o) => { const g = o.geometry.clone(); g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld)); for (const k of Object.keys(g.attributes)) if (g.attributes[k].isInterleavedBufferAttribute) g.setAttribute(k, g.attributes[k].clone()); g.groups = []; return g; });
      let mg = null; try { mg = mergeGeometries(geos, false); } catch (err) { mg = null; }
      geos.forEach((g) => g.dispose());
      if (!mg) { after += e.list.length; continue; }
      const mm = new THREE.Mesh(mg, e.m); mm.castShadow = e.o.castShadow; mm.receiveShadow = e.o.receiveShadow; mm.renderOrder = e.o.renderOrder; mm.name = 'cpMerged'; G.add(mm); after++;
      kill.push(...e.list);
    }
    for (const o of kill) { o.parent && o.parent.remove(o); }
    console.log('PERF cockpit merge meshes ' + before + ' -> ' + after);
  }
  function buildCockpit(r) {
    const m = r.meta, s = THREE.MathUtils.clamp(m.R / 2, 0.72, 1.1); const ab = isAirbus(r.o.t); const K = cpKit(), PT = cpParts(); const voc = ab ? CP_VOC.ab : CP_VOC.bo; const t0 = performance.now();
    const E = new THREE.Vector3(-0.55 * s, m.y0 + m.R * 0.22, -m.len * 0.5 + m.R * 1.35);
    const G = new THREE.Group(); G.name = 'cockpit'; const cx = 0, z0 = E.z; CP.dyn = {}; CP.mcp = null;
    // materials: Airbus blue-grey vs Boeing grey panels; everything carries the worn-plastic / leather / fabric / metal PBR sets
    const panelHex = ab ? 0x6c7a88 : 0x62676d, shellHex = ab ? 0xa9b0b6 : 0x8d9196;
    const panelM = K.mat('plastic', panelHex), shellM = K.mat('plastic', shellHex), darkM = K.mat('plastic', 0x2a2c30), blackM = K.mat('plastic', 0x17181b, { roughness: 0.8 });
    const glareM = K.mat('fabric', 0x26282c), floorM = K.mat('carpet', 0x34363b), leatherM = K.mat('leather', ab ? 0x3b4250 : 0x3a332d), fabricM = K.mat('fabric', ab ? 0x4a5566 : 0x45403b), metalM = K.mat('metal', 0xb8bcc2, { metalness: 0.9 }), greyHandle = K.mat('plastic', 0x9aa0a7, { roughness: 0.55 });
    const box = (w, h, d, x, y, z, mat = darkM, rx = 0, par = G) => { const b = new THREE.Mesh(wuv(new THREE.BoxGeometry(w, h, d)), mat); b.position.set(x, y, z); b.rotation.x = rx; par.add(b); return b; };
    const cyl = (rt, rb, h, seg, mat, par = G) => { const c = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat); par.add(c); return c; };
    const V = (x, y, z) => new THREE.Vector3(x, y, z);
    // ---- shell ----
    box(2.2 * s, 0.6, 0.06, cx, E.y - 0.46, z0 - 0.9, panelM, -0.22);                 // main instrument panel
    box(2.3 * s, 0.13, 0.36, cx, E.y - 0.15, z0 - 0.8, glareM);                        // glareshield (fabric covered)
    box(2.3 * s, 0.03, 0.04, cx, E.y - 0.083, z0 - 0.63, blackM);                      // glareshield lip
    box(2.3 * s, 0.9, 0.06, cx, E.y - 0.95, z0 - 0.98, darkM);                         // lower panel / knee area
    box(0.46 * s, 0.42, 0.9, cx, E.y - 0.82, z0 - 0.35, panelM);                       // pedestal
    for (const sx of [-1, 1]) { box(0.06, 1.1, 1.9, sx * 1.08 * s, E.y - 0.68, z0 - 0.05, shellM); box(0.36, 0.08, 1.1, sx * 0.95 * s, E.y - 0.58, z0 - 0.15, panelM); box(0.05, 0.5, 0.67, sx * 1.07 * s, E.y + 0.12, z0 + 0.61, shellM); }
    box(2.3 * s, 0.05, 1.7, cx, E.y + 0.38, z0 + 0.05, shellM);                        // ceiling
    box(2.3 * s, 1.6, 0.05, cx, E.y - 0.4, z0 + 0.95, shellM);                         // aft bulkhead
    box(2.3 * s, 0.05, 2.0, cx, E.y - 1.18, z0, floorM);                               // floor
    // ---- windscreen frame + glass ----
    const post = (a, b, w) => G.add(beam(a, b, w, blackM));
    post(V(0, E.y - 0.1, z0 - 0.92), V(0, E.y + 0.36, z0 - 0.62), 0.035);
    for (const sx of [-1, 1]) { post(V(sx * 0.62 * s, E.y - 0.1, z0 - 0.9), V(sx * 0.66 * s, E.y + 0.36, z0 - 0.6), 0.045); post(V(sx * 1.06 * s, E.y - 0.12, z0 - 0.55), V(sx * 0.95 * s, E.y + 0.36, z0 - 0.3), 0.05); post(V(sx * 1.08 * s, E.y - 0.16, z0 + 0.25), V(sx * 0.98 * s, E.y + 0.36, z0 + 0.25), 0.05); }
    post(V(-1.08 * s, E.y + 0.36, z0 - 0.62), V(1.08 * s, E.y + 0.36, z0 - 0.62), 0.05);
    post(V(-1.08 * s, E.y - 0.12, z0 - 0.88), V(1.08 * s, E.y - 0.12, z0 - 0.88), 0.03);
    const glass = new THREE.MeshPhysicalMaterial({ color: 0x1d3540, transparent: true, opacity: 0.045, roughness: 0.04, metalness: 0, clearcoat: 1, envMapIntensity: 1.4, depthWrite: false, side: THREE.DoubleSide });
    for (const sx of [-1, 1]) { const gq = new THREE.Mesh(new THREE.PlaneGeometry(0.6 * s, 0.5), glass); gq.position.set(sx * 0.31 * s, E.y + 0.13, z0 - 0.77); gq.rotation.x = -0.86; G.add(gq);
      const sw = new THREE.Mesh(new THREE.PlaneGeometry(0.67, 0.46), glass); sw.position.set(sx * 1.035 * s, E.y + 0.11, z0 - 0.09); sw.rotation.y = sx * Math.PI / 2; G.add(sw);           // sliding side window
      G.add(beam(V(sx * 1.04 * s, E.y - 0.12, z0 - 0.42), V(sx * 1.04 * s, E.y - 0.12, z0 + 0.25), 0.012, metalM)); G.add(beam(V(sx * 0.99 * s, E.y + 0.34, z0 - 0.32), V(sx * 0.99 * s, E.y + 0.34, z0 + 0.25), 0.01, metalM)); // window tracks
      box(0.03, 0.07, 0.025, sx * 1.02 * s, E.y + 0.02, z0 + 0.18, metalM); box(0.04, 0.02, 0.1, sx * 1.0 * s, E.y + 0.06, z0 + 0.18, blackM);                     // window crank handle
      // smoked sun visors: one at the windscreen top, one stowed on the side window rail
      const visM = new THREE.MeshStandardMaterial({ color: 0x2b2116, transparent: true, opacity: 0.62, roughness: 0.12, metalness: 0.15, side: THREE.DoubleSide, depthWrite: false });
      const v1 = new THREE.Mesh(new THREE.PlaneGeometry(0.4 * s, 0.17), visM); v1.position.set(sx * 0.34 * s, E.y + 0.27, z0 - 0.6); v1.rotation.x = -0.35; G.add(v1); G.add(beam(V(sx * 0.12 * s, E.y + 0.35, z0 - 0.56), V(sx * 0.56 * s, E.y + 0.35, z0 - 0.56), 0.008, metalM)); box(0.4 * s, 0.012, 0.006, sx * 0.34 * s, E.y + 0.35, z0 - 0.555, blackM);
      const v2 = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.13), visM); v2.position.set(sx * 1.0 * s, E.y + 0.27, z0 - 0.05); v2.rotation.y = sx * Math.PI / 2; G.add(v2);
    }
    // ---- glareshield: FCU / MCP + EFIS control panels + master warning/caution ----
    const fcuW = 0.9 * s; box(fcuW + 0.02, 0.118, 0.05, 0, E.y - 0.148, z0 - 0.645, blackM);
    { const labs = ab ? ['SPD/MACH', 'LOC', 'HDG/TRK', 'AP1', 'AP2', 'A/THR', 'EXPED', 'APPR', 'METRIC', 'ALT'] : ['N1', 'SPEED', 'VNAV', 'LNAV', 'HDG SEL', 'LVL CHG', 'APP', 'ALT HLD', 'V/S', 'CMD A'];
      const fr = [0.03, 0.075, 0.235, 0.285, 0.475, 0.525, 0.715, 0.765, 0.93, 0.975]; const items = fr.map((f, i) => ({ t: 'pb', x: f * fcuW, y: 0.022, lab: labs[i], c: 'dark' }));
      [0.14, 0.38, 0.62, 0.86].forEach((f) => items.push({ t: 'knob', x: f * fcuW, y: 0.024, pos: [''], sel: 0, sz: 1.35 }));
      const p = cpPanel({ w: fcuW, h: 0.05, base: ab ? '#4f5966' : '#3e4247', modules: [{ x: 0, y: 0, w: fcuW, h: 0.05, items, noScrews: true }], em: 0.6 }); p.position.set(0, E.y - 0.178, z0 - 0.619); G.add(p); }
    { const c = cpCanvas(1024); c.c.height = 64; const me = new THREE.Mesh(new THREE.PlaneGeometry(fcuW, fcuW / 16), new THREE.MeshBasicMaterial({ map: c.tx, toneMapped: false })); me.position.set(0, E.y - 0.124, z0 - 0.6185); me.userData.disp = { draw: drawMCP, c, nm: ab ? 'FCU' : 'MCP' }; G.add(me); CP.mcp = me; }
    for (const sx of [-1, 1]) {
      const w = 0.26, items = [];
      const kn = ab ? [['BARO', ['inHg', 'hPa']], ['MODE', ['LS', 'VOR', 'NAV', 'ARC', 'PLAN']], ['RANGE', ['10', '20', '40', '80', '160', '320']]] : [['MINS', ['RADIO', 'BARO']], ['MODE', ['APP', 'VOR', 'MAP', 'PLN']], ['RANGE', ['5', '10', '20', '40', '80', '160']]];
      kn.forEach(([lab, pos], i) => items.push({ t: 'knob', x: 0.05 + i * 0.06, y: 0.04, lab, pos, sel: 1 }));
      (ab ? ['CSTR', 'WPT', 'VOR.D', 'NDB', 'ARPT'] : ['WXR', 'STA', 'WPT', 'ARPT', 'TERR']).forEach((lab, i) => items.push({ t: 'pb', x: 0.03 + i * 0.033, y: 0.088, lab, c: 'dark' }));
      items.push({ t: 'ann', x: 0.23, y: 0.03, w: 0.042, h: 0.026, lines: ab ? ['MASTER', 'WARN'] : ['WARNING'], col: '#ff3b30', lit: false }, { t: 'ann', x: 0.23, y: 0.07, w: 0.042, h: 0.026, lines: ab ? ['MASTER', 'CAUT'] : ['CAUTION'], col: '#ffa31a', lit: false });
      const p = cpPanel({ w, h: 0.115, base: ab ? '#4f5966' : '#3e4247', modules: [{ x: 0, y: 0, w, h: 0.115, items, title: ab ? 'EFIS' : 'EFIS CONTROL' }], em: 0.6 });
      p.position.set(sx * (fcuW / 2 + 0.15), E.y - 0.148, z0 - 0.619); G.add(p); box(w + 0.01, 0.12, 0.05, sx * (fcuW / 2 + 0.15), E.y - 0.148, z0 - 0.645, blackM);
    }
    // ---- overhead panel ----
    { const ohW = 1.2 * s, ohH = 0.9; const oh = cpPanel({ w: ohW, h: ohH, base: ab ? '#66737f' : '#5b6066', modules: cpGrid(ohW, ohH, 5, 4, voc, ab ? 7 : 13), em: 0.55 });
      const og = new THREE.Group(); og.position.set(0, E.y + 0.3, z0 - 0.15); og.rotation.x = Math.PI / 2 + 0.35; oh.rotation.z = Math.PI; og.add(oh); G.add(og); CP.ohCount = oh.userData.count;
      const ex = new THREE.Mesh(wuv(new THREE.BoxGeometry(ohW + 0.04, ohH + 0.04, 0.05)), darkM); ex.position.z = -0.026; og.add(ex); }
    // ---- main panel: display bezels with glare glass, lower switch row, gear lever ----
    CP.disp = CP.mcp ? [CP.mcp] : []; const glM = new THREE.MeshBasicMaterial({ map: glareTex(), transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    const mk = (draw, w, x, y, z, rx, nm, n = 512) => { const c = cpCanvas(n); const me = new THREE.Mesh(new THREE.PlaneGeometry(w, w * c.c.height / c.c.width), new THREE.MeshBasicMaterial({ map: c.tx, toneMapped: false })); me.position.set(x, y, z); me.rotation.x = rx; me.userData.disp = { draw, c, nm };
      const bz = new THREE.Mesh(wuv(new THREE.BoxGeometry(w + 0.034, w + 0.034, 0.02)), blackM); bz.position.z = -0.011; me.add(bz);
      for (const k of [-1, 1]) { const kb = new THREE.Mesh(PT.gKnob, PT.knobM); kb.scale.setScalar(0.6); kb.position.set(k * (w / 2 + 0.008), -w / 2 - 0.006, -0.001); me.add(kb); }
      const gl = new THREE.Mesh(new THREE.PlaneGeometry(w, w), glM); gl.position.z = 0.0015; gl.raycast = () => {}; gl.renderOrder = 13; me.add(gl); G.add(me); CP.disp.push(me); };
    const py = E.y - 0.38, pz = z0 - 0.865, rx = -0.22, dw = 0.235 * s;
    mk(drawPFD, dw, -0.84 * s, py, pz, rx, 'PFD'); mk(drawND, dw, -0.57 * s, py, pz, rx, 'ND'); mk(drawEICAS, dw, 0, py, pz, rx, ab ? 'ECAM' : 'EICAS'); mk(drawND, dw, 0.57 * s, py, pz, rx, 'ND'); mk(drawPFD, dw, 0.84 * s, py, pz, rx, 'PFD');
    { const W = 2.0 * s, H = 0.13, mods = []; const parts = [0.16, 0.16, 0.2, 0.16, 0.16, 0.16]; let x = 0; let rr = ab ? 5 : 9; const rnd = () => (rr = (rr * 16807) % 2147483647) / 2147483647;
      parts.forEach((f, i) => { const md = { x, y: 0, w: f * W, h: H, title: ['LIGHTING', ab ? 'CHRONO' : 'CLOCK', ab ? 'A/BRK' : 'AUTOBRAKE', 'GEAR', ab ? 'ISIS' : 'STBY', 'LIGHTING'][i] }; x += md.w;
        if (i === 2) md.items = ab ? ['LO', 'MED', 'MAX'].map((l, k) => ({ t: 'pb', x: md.x + (k + 0.5) * md.w / 3, y: 0.05, lab: l, c: 'dark' })) : [{ t: 'knob', x: md.x + md.w / 2, y: 0.055, pos: ['RTO', 'OFF', '1', '2', '3', 'MAX'], sel: 1, lab: 'AUTO BRAKE' }];
        else if (i === 1) md.items = [{ t: 'disp', x: md.x + md.w / 2, y: 0.05, w: 0.075, h: 0.02, v: new Date().toISOString().slice(11, 16), col: '#ffb02e', lab: 'UTC' }, { t: 'pb', x: md.x + md.w * 0.3, y: 0.095, lab: 'CHR', c: 'dark' }, { t: 'pb', x: md.x + md.w * 0.7, y: 0.095, lab: 'ET', c: 'dark' }];
        else if (i === 3) md.items = [{ t: 'label', x: md.x + md.w * 0.3, y: 0.11, lab: 'UP / DN', sz: 0.0045 }];
        else cpFill(md, rnd, voc, { rows: 2, pitch: 0.05 }); mods.push(md); });
      const p = cpPanel({ w: W, h: H, base: ab ? '#66737f' : '#5b6066', modules: mods, em: 0.5 }); p.position.set(0, E.y - 0.585, z0 - 0.842); p.rotation.x = -0.22; G.add(p);
      // landing gear lever (wheel-shaped knob) + 3 green 'down and locked' lights, driven by the model's gear state
      const gx = -W / 2 + W * 0.62; const gp = new THREE.Group(); gp.position.set(gx, -0.005, 0.002); p.add(gp);
      gp.add(beam(V(0, 0, 0), V(0, 0, 0.09), 0.006, metalM)); const wheel = cyl(0.026, 0.026, 0.016, 28, K.mat('plastic', 0xe9e9e4, { roughness: 0.5 }), gp); wheel.rotation.x = Math.PI / 2; wheel.position.z = 0.095; const hub = cyl(0.012, 0.012, 0.02, 16, metalM, gp); hub.rotation.x = Math.PI / 2; hub.position.z = 0.096;
      CP.dyn.gear = gp; CP.dyn.gearLt = new THREE.MeshStandardMaterial({ color: 0x0b1a0e, emissive: 0x3dff6a, emissiveIntensity: 0 });
      [[-0.06, 0.03], [-0.075, 0.008], [-0.045, 0.008]].forEach(([dx, dy]) => { const l = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.012, 0.004), CP.dyn.gearLt); l.position.set(gx + dx, dy, 0.002); p.add(l); });
    }
    // ---- flight controls ----
    if (ab) for (const sx of [-1, 1]) { const bx = sx * 0.95 * s, g = new THREE.Group(); g.position.set(bx, E.y - 0.535, z0 - 0.21); G.add(g);
      const boot = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.05, 20, 1, true), K.mat('leather', 0x141517)); boot.position.y = 0.02; g.add(boot);
      g.add(beam(V(0, 0.03, 0), V(0, 0.1, -0.01), 0.011, metalM)); const grip = new THREE.Mesh(new THREE.CapsuleGeometry(0.02, 0.06, 6, 16), K.mat('plastic', 0x1a1b1e, { roughness: 0.65 })); grip.position.set(0, 0.15, -0.015); grip.rotation.x = -0.25; g.add(grip);
      const btn = cyl(0.007, 0.007, 0.008, 12, new THREE.MeshStandardMaterial({ color: 0xc8161c, roughness: 0.4 }), g); btn.position.set(sx * -0.012, 0.19, -0.02); btn.rotation.z = sx * 0.6;
      const trig = box(0.012, 0.025, 0.012, 0, 0.14, -0.04, blackM, 0, g); trig.rotation.x = 0.3;
      box(0.12, 0.04, 0.32, sx * 0.04, 0.03, 0.2, leatherM, 0, g);                                   // armrest
    } else for (const sx of [-1, 1]) { const yx = sx * 0.55 * s; G.add(beam(V(yx, E.y - 1.16, z0 - 0.62), V(yx, E.y - 0.6, z0 - 0.52), 0.042, darkM)); const yoke = new THREE.Group(); yoke.position.set(yx, E.y - 0.58, z0 - 0.5); yoke.rotation.x = -0.25;
      const ym = K.mat('plastic', 0x1c1d20, { roughness: 0.55 }); yoke.add(beam(V(-0.17, 0, 0), V(0.17, 0, 0), 0.02, ym)); for (const e2 of [-1, 1]) { yoke.add(beam(V(e2 * 0.17, 0, 0), V(e2 * 0.15, 0.13, 0), 0.026, K.mat('leather', 0x1d1b1a))); const ptt = cyl(0.006, 0.006, 0.01, 10, new THREE.MeshStandardMaterial({ color: 0x9c1b1b }), yoke); ptt.position.set(e2 * 0.15, 0.14, 0.005); }
      const hubM = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.055, 0.03, 28), metalM); hubM.rotation.x = Math.PI / 2; yoke.add(hubM); const plq = box(0.07, 0.03, 0.004, 0, 0.01, 0.018, blackM, 0, yoke); plq.position.z = 0.017;
      const clip = box(0.12, 0.08, 0.004, 0, -0.06, 0.012, metalM, 0, yoke); clip.rotation.x = 0.1; G.add(yoke); }
    for (const sx of [-1, 1]) for (const k of [-1, 1]) { const pd = box(0.075, 0.2, 0.03, sx * 0.55 * s + k * 0.1, E.y - 1.04, z0 - 0.78, K.mat('metal', 0x3b3d42, { metalness: 0.7 }), -0.5); }   // rudder pedals
    { const t = new THREE.Group(); t.position.set(-0.96 * s, E.y - 0.52, z0 - 0.64); const tw = cyl(0.048, 0.048, 0.014, 26, K.mat('plastic', 0x1c1d20), t); tw.position.y = 0.012; const kn = cyl(0.008, 0.008, 0.03, 10, greyHandle, t); kn.position.set(0.03, 0.035, 0); G.add(t); }   // nose-wheel tiller
    // ---- pedestal ----
    const pW = 0.44 * s;
    for (const sx of [-1, 1]) { const mc = cpPanel({ w: 0.145 * s, h: 0.23, base: '#2e3236', modules: [mcduMods(0.145 * s, 0.23, ab)], em: 0.45 }); const g = new THREE.Group(); g.position.set(sx * 0.11 * s, E.y - 0.56, z0 - 0.66); g.rotation.x = -1.0; g.add(mc); G.add(g);
      const hs = new THREE.Mesh(wuv(new THREE.BoxGeometry(0.15 * s, 0.235, 0.06)), blackM); hs.position.z = -0.031; g.add(hs);
      const c = cpCanvas(256); drawMCDU(c.c.getContext('2d'), 256, r.o, ab, r.o.alt || 0, r.o.gs || 0); c.tx.needsUpdate = true; const sc = new THREE.Mesh(new THREE.PlaneGeometry(0.1 * s, 0.08 * s), new THREE.MeshBasicMaterial({ map: c.tx, toneMapped: false })); sc.position.set(0, 0.115 - 0.012 - 0.04 * s, 0.001); g.add(sc);
      const gl = new THREE.Mesh(new THREE.PlaneGeometry(0.1 * s, 0.08 * s), glM); gl.position.set(0, sc.position.y, 0.0025); gl.raycast = () => {}; g.add(gl); }
    { const H = 0.65, mods = []; let rr = ab ? 3 : 17; const rnd = () => (rr = (rr * 16807) % 2147483647) / 2147483647; const ms = (x, y, w, h, title, items = []) => { const md = { x, y, w, h, title, items }; mods.push(md); return md; };
      if (ab) { const md = ms(0, 0, pW, 0.06, 'ECAM CONTROL'); ['ENG', 'BLEED', 'PRESS', 'ELEC', 'HYD', 'FUEL', 'APU', 'COND', 'DOOR', 'WHEEL', 'F/CTL', 'STS'].forEach((l, i) => md.items.push({ t: 'pb', x: 0.018 + (i % 6) * (pW - 0.03) / 5.4, y: i < 6 ? 0.022 : 0.046, lab: '', c: 'dark' }, { t: 'label', x: 0.018 + (i % 6) * (pW - 0.03) / 5.4, y: (i < 6 ? 0.022 : 0.046) - 0.0005, lab: l, sz: 0.0033 })); }
      else ms(0, 0, pW, 0.06, 'FMC', [{ t: 'ann', x: pW * 0.25, y: 0.032, lines: ['FMC'], lit: false }, { t: 'ann', x: pW * 0.5, y: 0.032, lines: ['A/P', 'P/RST'], lit: false, col: '#ff3b30' }, { t: 'ann', x: pW * 0.75, y: 0.032, lines: ['A/T', 'P/RST'], lit: false, col: '#ff3b30' }]);
      const tq = ms(0, 0.06, pW, 0.25, ab ? '' : ''); tq.base = '#26292d';
      const det = ab ? ['TOGA', 'FLX MCT', 'CL', 'A/THR', 'IDLE', 'REV'] : ['', '', '', '', 'IDLE', 'REV'];
      det.forEach((l, i) => tq.items.push({ t: 'label', x: pW / 2 + (pW * 0.17), y: 0.075 + i * 0.034, lab: l, sz: 0.0042 }));
      tq.items.push({ t: 'disp', x: pW / 2 - 0.018, y: 0.18, w: 0.012, h: 0.2, v: '' }, { t: 'disp', x: pW / 2 + 0.018, y: 0.18, w: 0.012, h: 0.2, v: '' });
      tq.items.push({ t: 'disp', x: pW * 0.12, y: 0.15, w: 0.01, h: 0.12, v: '' }, { t: 'label', x: pW * 0.12, y: 0.075, lab: ab ? 'SPEED BRAKE' : 'SPEED BRAKE', sz: 0.0036 }, ...['RET', '1/2', 'FULL'].map((l, i) => ({ t: 'label', x: pW * 0.2, y: 0.095 + i * 0.05, lab: l, sz: 0.0036 })));
      tq.items.push({ t: 'disp', x: pW * 0.88, y: 0.18, w: 0.01, h: 0.2, v: '' }, { t: 'label', x: pW * 0.88, y: 0.072, lab: 'FLAPS', sz: 0.0038 }, ...(ab ? ['0', '1', '2', '3', 'FULL'] : ['UP', '1', '5', '15', '30']).map((l, i) => ({ t: 'label', x: pW * 0.8, y: 0.095 + i * 0.04, lab: l, sz: 0.0038 })));
      const em = ms(0, 0.31, pW, 0.08, ab ? 'ENG' : 'FUEL CONTROL'); for (const k of [0, 1]) { const x = pW * (0.3 + 0.4 * k); if (ab) em.items.push({ t: 'knob', x, y: 0.355, pos: ['OFF', 'ON'], sel: r.o.ground && (r.o.gs || 0) < 3 ? 1 : 1, lab: `MASTER ${k + 1}`, sz: 1.3 }, { t: 'ann', x: x + 0.045, y: 0.345, w: 0.022, h: 0.014, lines: ['FIRE'], col: '#ff3b30', lit: false }); else em.items.push({ t: 'tog', x, y: 0.355, lab: `ENG ${k + 1}`, up: true }, { t: 'ann', x: x + 0.04, y: 0.35, w: 0.026, h: 0.014, lines: ['ENG VALVE', 'CLOSED'], lit: false, col: '#33b3ff' }); }
      if (ab) em.items.push({ t: 'knob', x: pW / 2, y: 0.35, pos: ['CRANK', 'NORM', 'IGN'], sel: 1, lab: 'MODE' });
      const half = pW / 2; const sq = String(r.o.squawk || '----');
      ms(0, 0.39, half, 0.13, ab ? 'RMP 1' : 'VHF COMM 1', [{ t: 'disp', x: half * 0.3, y: 0.43, w: half * 0.42, h: 0.018, v: '121.800', col: ab ? '#ffb02e' : '#f2f2f2', lab: 'ACTIVE' }, { t: 'disp', x: half * 0.73, y: 0.43, w: half * 0.42, h: 0.018, v: '118.105', col: ab ? '#ffb02e' : '#f2f2f2', lab: 'STBY' }, { t: 'pb', x: half * 0.25, y: 0.47, lab: 'VHF1', c: 'dark' }, { t: 'pb', x: half * 0.5, y: 0.47, lab: '⇄', c: 'dark' }, { t: 'knob', x: half * 0.78, y: 0.475, pos: [''], sel: 0, sz: 1.1 }]);
      ms(half, 0.39, half, 0.13, ab ? 'RMP 2' : 'VHF COMM 2', [{ t: 'disp', x: half * 1.3, y: 0.43, w: half * 0.42, h: 0.018, v: '132.455', col: ab ? '#ffb02e' : '#f2f2f2', lab: 'ACTIVE' }, { t: 'disp', x: half * 1.73, y: 0.43, w: half * 0.42, h: 0.018, v: '124.350', col: ab ? '#ffb02e' : '#f2f2f2', lab: 'STBY' }, { t: 'pb', x: half * 1.25, y: 0.47, lab: 'VHF2', c: 'dark' }, { t: 'pb', x: half * 1.5, y: 0.47, lab: '⇄', c: 'dark' }, { t: 'knob', x: half * 1.78, y: 0.475, pos: [''], sel: 0, sz: 1.1 }]);
      const acp = ms(0, 0.52, half, 0.13, 'AUDIO CONTROL'); ['VHF1', 'VHF2', 'VHF3', 'HF1', 'INT', 'CAB'].forEach((l, i) => acp.items.push({ t: 'pb', x: 0.018 + (i % 3) * (half - 0.03) / 2.2, y: i < 3 ? 0.55 : 0.6, lab: l, c: i === 0 ? (ab ? 'white' : 'dark') : 'dark' }));
      ms(half, 0.52, half, 0.13, 'ATC / TCAS', [{ t: 'disp', x: half * 1.5, y: 0.555, w: half * 0.5, h: 0.02, v: sq, col: ab ? '#ffb02e' : '#f2f2f2', lab: 'XPDR (LIVE)' }, { t: 'knob', x: half * 1.25, y: 0.605, pos: ['STBY', 'AUTO', 'ON'], sel: 1 }, { t: 'knob', x: half * 1.75, y: 0.605, pos: ['STBY', 'TA', 'TA/RA'], sel: 2 }]);
      const p = cpPanel({ w: pW, h: H, base: ab ? '#66737f' : '#5b6066', modules: mods, em: 0.5 }); p.position.set(0, E.y - 0.608, z0 - 0.235); p.rotation.x = -Math.PI / 2; G.add(p);
      // thrust levers (positions follow the flight phase / estimated N1), speed brake and flap lever
      const pz0 = -H / 2 + 0.06 + 0.12; CP.dyn.thr = [];
      for (const k of [-1, 1]) { const pv = new THREE.Group(); pv.position.set(k * 0.018, H / 2 - (0.06 + 0.24), 0); p.add(pv); const arm = new THREE.Group(); arm.rotation.x = Math.PI / 2; pv.add(arm); arm.add(beam(V(0, 0, 0), V(0, 0.17, 0), 0.007, metalM));
        if (ab) { const h = cyl(0.013, 0.013, 0.045, 18, greyHandle, arm); h.rotation.z = Math.PI / 2; h.position.set(-k * 0.012, 0.175, 0); }
        else { const h = cyl(0.017, 0.017, 0.032, 20, K.mat('plastic', 0x141517, { roughness: 0.6 }), arm); h.rotation.z = Math.PI / 2; h.position.set(-k * 0.01, 0.178, 0); arm.add(beam(V(0, 0.15, 0.012), V(0, 0.12, 0.04), 0.004, metalM)); }
        CP.dyn.thr.push(pv); }
      const lever = (x, len, hw, hd, mat) => { const pv = new THREE.Group(); pv.position.set(x, H / 2 - 0.2, 0); p.add(pv); const arm = new THREE.Group(); arm.rotation.x = Math.PI / 2; pv.add(arm); arm.add(beam(V(0, 0, 0), V(0, len, 0), 0.005, metalM)); box(hw, 0.02, hd, 0, len + 0.008, 0, mat, 0, arm); return pv; };
      CP.dyn.sb = lever(-pW * 0.38, 0.1, 0.05, 0.016, ab ? greyHandle : blackM); CP.dyn.flap = lever(pW * 0.38, 0.1, ab ? 0.045 : 0.03, ab ? 0.026 : 0.034, ab ? greyHandle : K.mat('plastic', 0xd9d9d4));
    }
    for (const sx of [-1, 1]) { const tw = cyl(0.095, 0.095, 0.028, 40, new THREE.MeshStandardMaterial({ map: stripeTex(), roughness: 0.45, metalness: 0.3 })); tw.rotation.z = Math.PI / 2; tw.position.set(sx * (pW / 2 + 0.012), E.y - 0.7, z0 - 0.3); }   // pitch-trim wheels
    // ---- side consoles: switch strips, oxygen mask stowage, cup holders ----
    for (const sx of [-1, 1]) { let rr = sx > 0 ? 21 : 33; const rnd = () => (rr = (rr * 16807) % 2147483647) / 2147483647; const md = cpFill({ x: 0, y: 0, w: 0.3, h: 0.24, title: sx < 0 ? 'CAPT' : 'F/O', items: [] }, rnd, voc, { rows: 2, pitch: 0.07 });
      const p = cpPanel({ w: 0.3, h: 0.24, base: ab ? '#66737f' : '#5b6066', modules: [md], em: 0.5 }); p.position.set(sx * 0.95 * s, E.y - 0.539, z0 - 0.62 + 0.2); p.rotation.x = -Math.PI / 2; G.add(p);
      box(0.14, 0.09, 0.16, sx * 1.0 * s, E.y - 0.5, z0 + 0.28, K.mat('plastic', 0xb02a2a, { roughness: 0.5 }));                                    // oxygen mask box
      const cup = cyl(0.04, 0.035, 0.07, 20, blackM); cup.position.set(sx * 0.95 * s, E.y - 0.51, z0 + 0.1); }
    // ---- seats ----
    for (const sx of [-1, 1]) { const g = new THREE.Group(); g.position.set(sx * 0.55 * s, 0, z0 + 0.34); G.add(g);
      const col = cyl(0.035, 0.05, 0.36, 16, metalM, g); col.position.y = E.y - 1.0; box(0.36, 0.03, 0.42, 0, E.y - 1.16, 0.05, metalM, 0, g);
      box(0.5, 0.1, 0.5, 0, E.y - 0.76, 0, leatherM, 0, g); box(0.34, 0.025, 0.4, 0, E.y - 0.705, -0.01, fabricM, 0, g);
      const back = new THREE.Group(); back.position.set(0, E.y - 0.72, 0.25); back.rotation.x = 0.12; g.add(back); box(0.5, 0.78, 0.13, 0, 0.39, 0, leatherM, 0, back); box(0.34, 0.6, 0.02, 0, 0.36, -0.07, fabricM, 0, back); box(0.3, 0.17, 0.11, 0, 0.86, -0.01, leatherM, 0, back);
      for (const k of [-1, 1]) { box(0.06, 0.05, 0.36, k * 0.28, E.y - 0.57, 0.05, leatherM, 0, g); box(0.035, 0.15, 0.04, k * 0.28, E.y - 0.66, 0.2, metalM, 0, g); }
      for (const k of [-1, 1]) G.add(beam(V(sx * 0.55 * s + k * 0.13, E.y - 0.71, z0 + 0.2), V(sx * 0.55 * s + k * 0.07, E.y - 0.12, z0 + 0.56), 0.012, K.mat('fabric', 0x2a2c33)));   // harness straps
    }
    // ---- ceiling: dome lights, gaspers, map lights, grab handles; aft wall: circuit breakers + door ----
    { const domeM = new THREE.MeshStandardMaterial({ color: 0xf2efe6, emissive: 0xfff2d8, emissiveIntensity: 0.35, roughness: 0.4 });
      for (const sx of [-1, 1]) { const d = cyl(0.07, 0.075, 0.012, 28, domeM); d.position.set(sx * 0.4 * s, E.y + 0.35, z0 + 0.5);
        for (const k of [0, 1]) { const gs = cyl(0.018, 0.022, 0.018, 16, metalM); gs.position.set(sx * (0.75 + k * 0.1) * s, E.y + 0.345, z0 + 0.15); const nz = cyl(0.006, 0.008, 0.012, 12, blackM); nz.position.set(sx * (0.75 + k * 0.1) * s, E.y + 0.33, z0 + 0.15); }
        const ml = cyl(0.016, 0.02, 0.05, 14, blackM); ml.position.set(sx * 0.62 * s, E.y + 0.33, z0 + 0.42); ml.rotation.x = 0.6;
        G.add(beam(V(sx * 0.9 * s, E.y + 0.33, z0 + 0.32), V(sx * 0.9 * s, E.y + 0.33, z0 + 0.68), 0.01, metalM)); for (const k of [0.32, 0.68]) G.add(beam(V(sx * 0.9 * s, E.y + 0.33, z0 + k), V(sx * 0.9 * s, E.y + 0.36, z0 + k), 0.008, metalM));
        const cb = cbPanel(0.62, 0.42, ab ? '#5c6874' : '#4f5459', sx > 0 ? 3 : 8); cb.position.set(sx * 1.043 * s, E.y + 0.12, z0 + 0.61); cb.rotation.y = -sx * Math.PI / 2; G.add(cb);
        const cb2 = cbPanel(0.55, 0.5, ab ? '#5c6874' : '#4f5459', sx > 0 ? 5 : 11); cb2.position.set(sx * 0.68 * s, E.y - 0.05, z0 + 0.92); cb2.rotation.y = Math.PI; G.add(cb2); }
      box(0.7, 1.45, 0.03, 0, E.y - 0.42, z0 + 0.915, K.mat('plastic', ab ? 0x9aa2a9 : 0x7c8187)); box(0.1, 0.025, 0.04, 0.25, E.y - 0.45, z0 + 0.89, metalM); const pe = cyl(0.008, 0.008, 0.01, 10, blackM); pe.rotation.x = Math.PI / 2; pe.position.set(0, E.y - 0.05, z0 + 0.897); }
    G.traverse((q) => { if (q.isMesh) q.renderOrder = q.renderOrder || 12; });
    CP.buildMs = Math.round(performance.now() - t0); CP.kitMs = CPK.ms;
    G.userData.eye = E; return G;
  }
  function mcduMods(w, h, ab) { // MCDU / CDU keypad (painted keys with bevel normals); the screen is a separate live canvas
    const it = []; const sw = 0.1 * w / 0.145, top = 0.012, sh = 0.08 * w / 0.145;
    for (let i = 0; i < 6; i++) for (const k of [-1, 1]) it.push({ t: 'key', x: w / 2 + k * (sw / 2 + 0.01), y: top + 0.012 + i * sh / 6.2, w: 0.011, h: 0.006, lab: '' });
    const fk = ab ? ['DIR', 'PROG', 'PERF', 'INIT', 'DATA', '', 'F-PLN', 'RAD NAV', 'FUEL PRED', 'SEC F-PLN', 'ATC COMM', 'MCDU MENU', 'AIRPORT', '', '←', '↑', '→', '↓'] : ['INIT REF', 'RTE', 'CLB', 'CRZ', 'DES', '', 'MENU', 'LEGS', 'DEP ARR', 'HOLD', 'PROG', 'EXEC', 'N1 LIMIT', 'FIX', 'PREV PAGE', 'NEXT PAGE', '', ''];
    const y0 = top + sh + 0.01; fk.forEach((l, i) => { if (l) it.push({ t: 'key', x: 0.012 + (i % 6) * (w - 0.024) / 5, y: y0 + ((i / 6) | 0) * 0.014, w: (w - 0.03) / 6, h: 0.011, lab: l, kc: l === 'EXEC' ? '#3a3d33' : '#2c2e31' }); });
    const y1 = y0 + 0.046; const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ/ '.split('');
    A.forEach((l, i) => it.push({ t: 'key', x: w * 0.42 + (i % 5) * (w * 0.55) / 4.6, y: y1 + ((i / 5) | 0) * 0.0125, w: 0.0105, h: 0.0102, lab: l === ' ' ? 'SP' : l, kc: '#3a3c40' }));
    '123456789.0±'.split('').forEach((l, i) => it.push({ t: 'key', x: 0.016 + (i % 3) * 0.0135, y: y1 + 0.004 + ((i / 3) | 0) * 0.0135, w: 0.0115, h: 0.0115, lab: l, kc: '#3a3c40' }));
    it.push({ t: 'key', x: 0.06, y: y1 + 0.004 + 4 * 0.0135, w: 0.018, h: 0.01, lab: 'CLR', kc: '#3a3c40' }); it.push({ t: 'ann', x: 0.02, y: h - 0.01, w: 0.016, h: 0.008, lines: ['FAIL'], lit: false }, { t: 'ann', x: w - 0.02, y: h - 0.01, w: 0.016, h: 0.008, lines: ['MSG'], lit: false });
    return { x: 0, y: 0, w, h, items: it, noScrews: true };
  }
  function cpUpdate(now) {
    const r = tgt; const on = camMode === 'cockpit' && r && r.ready;
    if (!on) { if (CP.g) { CP.g.parent && CP.g.parent.remove(CP.g); CP.g = null; for (const ch of CP.hidden || []) ch.visible = true; CP.hidden = null; camera.near = 0.3; camera.updateProjectionMatrix(); } return; }
    const ckv = CTX.store.get('ckv', '757') === '787' ? '787' : '757';
    if (!CP.g || CP.hex !== r.o.hex || CP.v !== ckv) { if (CP.g) { CP.g.parent && CP.g.parent.remove(CP.g); for (const ch of CP.hidden || []) ch.visible = true; } CP.v = ckv; if (ckv === '787') ck7Load(); ckLoad();
      if (ckv === '787' && CK7.state === 'ready') { CP.g = ck7Build(r); cpShade(CP.g); const cr = document.getElementById('credits3d'); if (cr && !cr.innerHTML.includes('787 cockpit')) cr.innerHTML += CK7_CREDIT; }
      else if (ckv === '787' && CK7.state === 'loading') { CP.g = ckPlaceholder(r); if (!CK7.toasted) { CK7.toasted = true; CTX.toast('Loading the 787 flight deck…'); } }
      else if (CK.state === 'ready') { CP.g = ckBuild(r); cpShade(CP.g); const cr = document.getElementById('credits3d'); if (cr && !cr.innerHTML.includes('VTX')) cr.innerHTML += CK_CREDIT; } else if (CK.state === 'failed') { CP.g = buildCockpit(r); cpShade(CP.g); try { cpMerge(CP.g); } catch (e) { console.warn('cpMerge', e); } } else { CP.g = ckPlaceholder(r); if (!CK.toasted) { CK.toasted = true; CTX.toast('Loading the 757 flight deck…'); } } CP.hex = r.o.hex; r.group.add(CP.g); CP.g.traverse((m) => { if (m.isMesh || m.isPoints || m.isSprite) m.renderOrder = 40 + (m.renderOrder || 0); }); /* d19: the flight deck draws after the cloud composite (which has no depth), so clouds never show inside it */ camera.near = 0.04; camera.updateProjectionMatrix(); }
    CP.hidden = r.group.children.filter((c) => c !== CP.g); for (const ch of CP.hidden) ch.visible = false;
    if (now - CP.t > 120) { CP.t = now; const st = cpState(r); for (const me of CP.disp) { const d = me.userData.disp; const g = d.c.c.getContext('2d'); if (d.nm === 'MCP') d.draw(g, d.c.c.width, st); else d.draw(g, d.c.c.width, st); d.c.tx.needsUpdate = true; } if (CP.zoom) { const z = CP.zoom; z.draw(z.g, z.S, st); }
      // moving hardware: positions are estimated from live GS / VS / altitude / ground flag (no control inputs are broadcast)
      const d = CP.dyn || {}, o = r.o, roll = o.ground && (o.gs || 0) > 60, agl = (o.alt || 0) - (r.terrH || 0) * 3.281;
      const th = st.airbus ? (roll ? -0.3 : o.ground ? 0.32 : -0.06) : 0.35 - ((roll ? 95 : st.n1) - 20) / 75 * 0.72;
      for (const pv of d.thr || []) pv.rotation.x += (th - pv.rotation.x) * 0.35;
      const fi = o.ground ? ((o.gs || 0) > 3 ? 1 : 0) : agl < 3000 && st.vr < -300 ? (agl < 1500 ? 4 : 3) : agl < 4000 && st.vr > 300 ? 1 : 0;
      if (d.flap) d.flap.rotation.x += ((-0.42 + fi * 0.19) - d.flap.rotation.x) * 0.35; if (d.sb) d.sb.rotation.x = -0.42;
      if (d.gear) { const dn = (r.gearV || 0) > 0.5; d.gear.rotation.x += ((dn ? 0.55 : -0.55) - d.gear.rotation.x) * 0.3; d.gearLt.emissiveIntensity = (r.gearV || 0) > 0.95 ? 2.2 : 0; } }
  }
  function cpZoom(me) {
    const d = me.userData.disp; let ov = document.getElementById('cpzoom'); if (!ov) { ov = document.createElement('div'); ov.id = 'cpzoom'; ov.style.cssText = 'position:absolute;inset:0;display:grid;place-items:center;background:rgba(0,0,0,.55);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);z-index:30;cursor:zoom-out'; document.getElementById('hud3d').appendChild(ov); }
    const S = Math.min(innerWidth, innerHeight) * 0.78 | 0; const isM = d.nm === 'MCP' || d.nm === 'FCU';
    ov.innerHTML = `<div style="text-align:center"><canvas width="${S * 2}" height="${isM ? S / 4 : S * 2}" style="width:${S}px;height:${isM ? S / 8 : S}px;border-radius:18px;box-shadow:0 30px 80px rgba(0,0,0,.6)"></canvas><div style="color:#cfd3d8;font:500 13px -apple-system,system-ui;margin-top:12px;opacity:.8">${d.nm} · live ADS-B where marked; attitude & engine figures are estimates · tap to close</div></div>`;
    ov.style.display = 'grid'; const cv = ov.querySelector('canvas'); CP.zoom = { draw: d.draw, g: cv.getContext('2d'), S: S * 2 };
    ov.onclick = () => { ov.style.display = 'none'; CP.zoom = null; };
  }

  // ---------------- camera modes ----------------
  const isAp = () => camMode === 'airport' || camMode === 'ground';
  let tgt = null, camMode = 'chase', airport = null, wingLook = { yaw: 0, pitch: 0 }, lastTargetPos = new THREE.Vector3();
  const tags = new Map();
  // d14: camera glide: switching views (chase/orbit/top/cockpit/wing/airport/ground) eases from the old pose to the new one
  // over ~0.8 s instead of cutting. The glide is applied on top of the real (controls-driven) pose each frame, so orbit
  // controls and the follow logic never see the blended camera.
  const CG = { on: false, has: false, t0: 0, p0: new THREE.Vector3(), q0: new THREE.Quaternion(), f0: 52, P: new THREE.Vector3(), Q: new THREE.Quaternion(), F: 52, tmp: new THREE.Vector3() };
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const cgFocus = () => (tgt && tgt.group ? tgt.group.position : controls.target);
  function cgStart() { if (reduceMotion.matches || !CG.live) return; CG.p0.copy(camera.position).sub(cgFocus()); if (CG.p0.length() > 30000) return;
    CG.q0.copy(camera.quaternion); CG.f0 = camera.fov; CG.t0 = performance.now(); CG.on = true; CG.has = false; }
  function cgPre() { CG.live = true; if (CG.on && CG.has) { camera.position.copy(CG.P); camera.quaternion.copy(CG.Q); camera.fov = CG.F; } }
  function cgPost(now) { if (!CG.on) return; CG.P.copy(camera.position); CG.Q.copy(camera.quaternion); CG.F = camera.fov; CG.has = true;
    const t = Math.min(1, (now - CG.t0) / 800); if (t >= 1) { CG.on = false; camera.updateProjectionMatrix(); return; } const e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    const f = cgFocus(); CG.tmp.copy(CG.P).sub(f); camera.position.copy(f).add(CG.tmp.lerpVectors(CG.p0, CG.tmp, e)); camera.quaternion.slerpQuaternions(CG.q0, CG.Q, e);
    camera.fov = CG.f0 + (CG.F - CG.f0) * e; camera.updateProjectionMatrix(); }
  function setCam(mode) {
    if (mode !== camMode) cgStart();
    camMode = mode; renderUI();
    const r = tgt;
    controls.enabled = mode !== 'wing' && mode !== 'cockpit'; if (mode === 'cockpit') CPW.off.set(0, 0, 0); if (mode === 'cockpit') wingLook = { yaw: 0, pitch: 0 };
    camera.fov = mode === 'wing' ? 62 : mode === 'cockpit' ? 68 : 52; camera.updateProjectionMatrix();
    if (mode === 'ground') {
      GD.placed = false;
      const ap = airport || (r ? nearestAirport(r.o.lat, r.o.lon) : null); if (!ap) return;
      const c = toLocal(ap[4], ap[5], 0); const gy = groundAt(c.x, c.z); c.y = gy != null ? gy : (GD.gy || 0);
      controls.target.copy(c).add(new THREE.Vector3(0, 6, 0)); camera.position.copy(c).add(new THREE.Vector3(70, 5.5, 95)); controls.minDistance = 3; controls.maxDistance = 4000; controls.update(); lastTargetPos.copy(c);
      updateTerrain(true); setTimeout(() => { if (camMode === 'ground' && GD.gy != null) { const d = GD.gy + 6 - controls.target.y; if (Math.abs(d) > 1) { controls.target.y += d; camera.position.y += d; } } }, 5000); return;
    }
    if (mode === 'airport' || !r) {
      const ap = airport || (r ? nearestAirport(r.o.lat, r.o.lon) : null); if (!ap) return;
      const c = toLocal(ap[4], ap[5], 0); const gy = groundAt(c.x, c.z) || 0; c.y = gy;
      controls.target.copy(c); camera.position.copy(c).add(new THREE.Vector3(1400, 900, 1700)); controls.minDistance = 50; controls.maxDistance = 60000; controls.update(); lastTargetPos.copy(c);
      updateTerrain(true); if (gy === 0) setTimeout(() => { if (isAp()) { const g2 = groundAt(c.x, c.z); if (g2 != null) { const d = g2 - controls.target.y; controls.target.y += d; camera.position.y += d; } } }, 4000); return;
    }
    const m = r.meta || { len: 40, y0: 3, R: 2 }; const h = (r.heading || r.o.track || 0) * D2R;
    const back = new THREE.Vector3(Math.sin(h), 0, -Math.cos(h)).multiplyScalar(-1);
    controls.target.copy(r.group.position); lastTargetPos.copy(r.group.position);
    controls.minDistance = m.len * 0.6; controls.maxDistance = m.len * 60;
    if (mode === 'chase') camera.position.copy(r.group.position).addScaledVector(back, m.len * 1.35).add(new THREE.Vector3(0, m.len * 0.22, 0));
    if (mode === 'orbit') { const side = new THREE.Vector3(Math.cos(h), 0, Math.sin(h)); camera.position.copy(r.group.position).addScaledVector(side, m.len * 1.5).addScaledVector(back, m.len * 0.6).add(new THREE.Vector3(0, r.o.ground || (r.o.alt || 0) < 1500 ? m.len * 0.08 : -m.len * 0.15, 0)); }
    if (mode === 'top') { camera.position.copy(r.group.position).add(new THREE.Vector3(0, m.len * 2.8, 0)).addScaledVector(back, m.len * 0.55); }
    controls.update();
    wingLook = { yaw: 0, pitch: 0 };
  }
  function nearestAirport(lat, lon) { return CTX.AIRPORTS.slice().sort((a, b) => CTX.hav(lat, lon, a[4], a[5]) - CTX.hav(lat, lon, b[4], b[5]))[0]; }
  // wing-cam drag look-around
  let drag = null;
  renderer.domElement.addEventListener('pointerdown', (e) => { if (camMode === 'wing' || camMode === 'cockpit') drag = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, yaw: wingLook.yaw, pitch: wingLook.pitch }; });
  renderer.domElement.addEventListener('pointerup', (e) => { if (camMode !== 'cockpit' || !CP.g || !drag || Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) > 6) return; const rc = renderer.domElement.getBoundingClientRect(); const rr = new THREE.Raycaster(); rr.setFromCamera(new THREE.Vector2((e.clientX - rc.left) / rc.width * 2 - 1, -((e.clientY - rc.top) / rc.height) * 2 + 1), camera); const h = rr.intersectObjects(CP.g.children, true).find((q) => q.object.userData.disp); if (h && h.object.userData.atlas) { if (!h.uv) return; const px = h.uv.x * 1024, py = h.uv.y * 1024; for (const [k, c] of Object.entries(CK_CELLS)) if (px >= c[0] && px <= c[2] && py >= c[1] && py <= c[3]) { cpZoom({ userData: { disp: { draw: k.startsWith('PFD') ? drawPFD : k.startsWith('ND') ? drawND : drawEICAS, nm: k.split('_')[0] } } }); break; } } else if (h) cpZoom(h.object); });
  addEventListener('pointermove', (e) => { if (drag) { wingLook.yaw = drag.yaw - (e.clientX - drag.x) * 0.004; wingLook.pitch = THREE.MathUtils.clamp(drag.pitch - (e.clientY - drag.y) * 0.004, -0.8, 0.6); } });
  addEventListener('pointerup', () => (drag = null));
  // cockpit walk-around: arrow keys move the eye inside the flight deck (Up/Down = forward/back along the look direction,
  // Left/Right = strafe, Shift+Left/Right = turn, Shift+Up/Down = raise/lower). Mouse-drag look keeps working.
  // The offset is clamped to the 757 deck's interior (measured from the model: panel face, rear wall, side walls, floor/ceiling).
  const CPW = { off: new THREE.Vector3(), keys: new Set() };
  const CPW_BOX = { x: [-0.5, 1.55], y: [-0.35, 0.3], z: [-0.32, 1.25] }; // relative to the captain's eye point
  addEventListener('keydown', (e) => {
    if (camMode !== 'cockpit' || !document.body.classList.contains('mode3d')) return; const t = e.target; if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
    if (/^Arrow/.test(e.key)) { CPW.keys.add(e.key); CPW.shift = e.shiftKey; e.preventDefault(); }
    if (e.key === 'Home' || e.key === '0') { CPW.off.set(0, 0, 0); wingLook.yaw = 0; wingLook.pitch = 0; }
  });
  // d14: number keys pick the camera (1 = first button …), S toggles the Scene panel, Esc closes it
  addEventListener('keydown', (e) => {
    if (!document.body.classList.contains('mode3d') || e.metaKey || e.ctrlKey || e.altKey) return; const t = e.target; if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
    if (/^[1-9]$/.test(e.key)) { const b = document.querySelectorAll('#cam3d [data-cam]')[+e.key - 1]; if (b) { b.click(); e.preventDefault(); } }
    else if (e.key === 's' || e.key === 'S') { const b = document.querySelector('#cam3d [data-scn]'); b && b.click(); }
    else if (e.key === 'Escape' && document.body.classList.contains('scn')) { const b = document.querySelector('#cam3d [data-scn]'); b && b.click(); e.stopPropagation(); }
  }, true);
  addEventListener('keyup', (e) => { CPW.keys.delete(e.key); CPW.shift = e.shiftKey; });
  addEventListener('blur', () => CPW.keys.clear());
  function cpWalk(dt) {
    if (!CPW.keys.size) return; const k = CPW.keys, t = Math.min(0.1, dt || 0.016), v = 0.9 * t; // 0.9 m/s
    if (CPW.shift) { if (k.has('ArrowLeft')) wingLook.yaw += 1.4 * t; if (k.has('ArrowRight')) wingLook.yaw -= 1.4 * t; if (k.has('ArrowUp')) CPW.off.y += v * 0.6; if (k.has('ArrowDown')) CPW.off.y -= v * 0.6; }
    else { const fw = new THREE.Vector3(-Math.sin(wingLook.yaw), 0, -Math.cos(wingLook.yaw)), rt = new THREE.Vector3(Math.cos(wingLook.yaw), 0, -Math.sin(wingLook.yaw));
      if (k.has('ArrowUp')) CPW.off.addScaledVector(fw, v); if (k.has('ArrowDown')) CPW.off.addScaledVector(fw, -v); if (k.has('ArrowRight')) CPW.off.addScaledVector(rt, v); if (k.has('ArrowLeft')) CPW.off.addScaledVector(rt, -v); }
    CPW.off.x = THREE.MathUtils.clamp(CPW.off.x, ...CPW_BOX.x); CPW.off.y = THREE.MathUtils.clamp(CPW.off.y, ...CPW_BOX.y); CPW.off.z = THREE.MathUtils.clamp(CPW.off.z, ...CPW_BOX.z);
  }
  function updateCamera(dt) {
    const r = tgt;
    if (camMode === 'cockpit' && r && r.ready && CP.g) {
      cpWalk(dt); const E = CP.g.userData.eye.clone().add(CPW.off); const dir = new THREE.Vector3(0, -0.12, -1).applyAxisAngle(new THREE.Vector3(1, 0, 0), wingLook.pitch).applyAxisAngle(new THREE.Vector3(0, 1, 0), wingLook.yaw);
      r.group.updateMatrixWorld(true); camera.position.copy(E).applyMatrix4(r.group.matrixWorld);
      camera.up.set(0, 1, 0).applyQuaternion(r.group.quaternion); camera.lookAt(E.clone().add(dir).applyMatrix4(r.group.matrixWorld)); return;
    }
    if (camMode === 'wing' && r && r.ready) {
      const m = r.meta; const [tx, ty, tz] = m.tip;
      const local = new THREE.Vector3(m.R * 0.92, m.y0 + m.R * 0.32, tz + m.len * 0.07);
      const look = new THREE.Vector3(tx * 0.9, ty - m.R * 0.2, tz - m.len * 0.42);
      const dir = look.clone().sub(local).normalize().applyAxisAngle(new THREE.Vector3(0, 1, 0), wingLook.yaw);
      dir.y += wingLook.pitch;
      r.group.updateMatrixWorld(true);
      camera.position.copy(local).applyMatrix4(r.group.matrixWorld);
      const wl = local.clone().add(dir).applyMatrix4(r.group.matrixWorld);
      camera.up.set(0, 1, 0).applyQuaternion(r.group.quaternion);
      camera.lookAt(wl);
      return;
    }
    camera.up.set(0, 1, 0);
    if (r && r.terrH != null && camera.position.y < r.terrH + 1.6 && Math.abs(camera.position.y - r.terrH) < 300) { const dy = r.terrH + 1.6 - camera.position.y; camera.position.y += dy; }
    if (r && !isAp()) {
      const d = r.group.position.clone().sub(lastTargetPos); camera.position.add(d); controls.target.add(d); lastTargetPos.copy(r.group.position);
    }
    controls.update();
  }

  // ---------------- HUD ----------------
  function renderUI() {
    const cams = tgt ? [['chase', 'Chase'], ['wing', 'Wing'], ['cockpit', 'Cockpit'], ['top', 'Top'], ['orbit', 'Orbit'], ['airport', 'Airport'], ['ground', 'Ground']] : [['airport', 'Airport'], ['ground', 'Ground']];
    document.getElementById('cam3d').innerHTML = `<div class="seg glass">${cams.map(([k, n], i) => `<button data-cam="${k}" title="${n} (${i + 1})" class="${camMode === k ? 'on' : ''}">${n}</button>`).join('')}</div><div class="seg glass"><button data-scn="1" class="${document.body.classList.contains('scn') ? 'on' : ''}">Scene</button><button data-x="1">Exit 3D</button></div>`;
    const seg = (id, opts, cur) => `<div class="seg glass" data-g="${id}">${opts.map(([k, n]) => `<button data-v="${k}" class="${cur === k ? 'on' : ''}">${n}</button>`).join('')}</div>`;
    document.getElementById('scene3d').innerHTML = seg('scene', [['land', 'Land'], ['ocean', 'Ocean']], C3D.scene) + seg('light', [['live', 'Live sun'], ['golden', 'Golden'], ['day', 'Day'], ['night', 'Night']], L.mode) + seg('weather', [['clear', 'Clear'], ['scattered', 'Scattered'], ['overcast', 'Overcast']], L.weather);
    document.querySelectorAll('#cam3d [data-cam]').forEach((b) => (b.onclick = () => setCam(b.dataset.cam)));
    document.querySelector('#cam3d [data-x]').onclick = () => CTX.exit();
    document.querySelector('#cam3d [data-scn]').onclick = (ev) => { ev.currentTarget.classList.toggle('on', document.body.classList.toggle('scn')); };
    document.querySelectorAll('#scene3d [data-g] button').forEach((b) => (b.onclick = () => {
      const g = b.parentElement.dataset.g, v = b.dataset.v;
      if (g === 'scene') { C3D.scene = v; L.scene = v; if (v === 'ocean') { startOcean(); if (isAp()) camMode = 'top'; } applyWeather(); updateSceneVis(); setCam(camMode); if (v === 'land') { stopOcean(); updateTerrain(true); } }
      if (g === 'light') { L.mode = v; CTX.store.set('light', v); applyLight(tgt ? tgt.heading || 0 : 0); }
      if (g === 'weather') { L.weather = v; CTX.store.set('weather', v); applyWeather(); updateSceneVis(); }
      renderUI();
    }));
  }
  function renderInfo() {
    const el = document.getElementById('info3d');
    if (!tgt) { el.dataset.hex = ''; el.innerHTML = airport ? `<b>${CTX.esc(airport[2])}</b><div class="g"><span>Airport</span><span>${airport[1]} / ${airport[0]}</span><span>City</span><span>${CTX.esc(airport[3])}</span><span>Traffic shown</span><span>${planes.size}</span></div>` : ''; return; }
    const o = tgt.o;
    if (el.dataset.hex !== o.hex) { el.dataset.hex = o.hex; // built once per aircraft; numbers then animate in place
      el.innerHTML = `<b>${CTX.esc(o.flight || o.r || o.hex)}</b><div class="big"><div><small>Altitude</small><span id="i3-alt">—</span><em id="i3-altu">ft</em></div><div><small>Speed</small><span id="i3-gs">—</span><em>kt</em></div></div><div class="g"><span>Phase</span><span id="i3-ph"></span><span>Route</span><span id="i3-rt"></span><span>Heading</span><span id="i3-hdg"></span><span>Vertical</span><span id="i3-vr"></span><span>Type</span><span>${CTX.esc(o.t || '—')}</span></div>`; }
    const $i = (id) => document.getElementById(id), A = $i('i3-alt');
    if (o.ground) { A._v = null; A.textContent = 'GND'; } else CTX.tween(A, o.alt); $i('i3-altu').hidden = !!o.ground; CTX.tween($i('i3-gs'), o.gs);
    $i('i3-hdg').textContent = CTX.fmtInt(o.track) + '° ' + CTX.card(o.track || 0); $i('i3-vr').textContent = o.ground ? '—' : !o.vr || Math.abs(o.vr) < 200 ? 'Level' : (o.vr > 0 ? '↑ ' : '↓ ') + CTX.fmtInt(Math.abs(o.vr)) + ' ft/min';
    const rt = o.route; $i('i3-ph').textContent = CTX.phaseOf(o); $i('i3-rt').textContent = rt && rt.origin && rt.destination ? (rt.origin.iata_code || rt.origin.icao_code) + ' → ' + (rt.destination.iata_code || rt.destination.icao_code) : '—';

  }
  const tagV = new THREE.Vector3();
  function updateTags() { // d13: no per-frame allocations or innerHTML; compositor-only transforms; DOM touched only on change
    const W = renderer.domElement.clientWidth, H = renderer.domElement.clientHeight, land = C3D.scene === 'land';
    for (const [hex, r] of planes) {
      let tg = tags.get(hex);
      if (!tg) { tg = document.createElement('div'); tg.className = 'tag3d'; tg.style.left = tg.style.top = '0px'; tg.onclick = () => { C3D.setTarget(r.o); CTX.select(hex); }; document.getElementById('hud3d').appendChild(tg); tags.set(hex, tg); tg._vis = null; }
      const p = tagV.copy(r.group.position); if (r.meta) p.y += r.meta.y0 + r.meta.R * 2.5;
      const d = p.distanceTo(camera.position);
      p.project(camera);
      const vis = land && p.z < 1 && Math.abs(p.x) < 1.1 && Math.abs(p.y) < 1.1 && (r !== tgt || isAp() || d > 900);
      if (tg._vis !== vis) { tg._vis = vis; tg.style.display = vis ? 'block' : 'none'; }
      if (!vis) continue;
      const x = Math.round((p.x + 1) / 2 * W * 2) / 2, y = Math.round((1 - p.y) / 2 * H * 2) / 2;
      if (x !== tg._x || y !== tg._y) { tg._x = x; tg._y = y; tg.style.transform = `translate3d(${x}px,${y}px,0) translate(-50%,-140%)`; }
      const txt = (r.o.flight || r.o.r || hex) + '|' + (d > 1000 ? (d / 1000).toFixed(1) + ' km' : (Math.round(d / 10) * 10) + ' m');
      if (txt !== tg._t) { tg._t = txt; const [a1, a2] = txt.split('|'); tg.innerHTML = `${CTX.esc(a1)}<small>${a2}</small>`; }
    }
  }

  // ---------------- traffic management ----------------
  function syncTraffic() {
    const [lat, lon] = C3D.center();
    const want = [];
    for (const o of CTX.AC.values()) { if (tgt && o === tgt.o) continue; const d = CTX.hav(lat, lon, o.lat, o.lon); if (d < 70000) want.push([d, o]); }
    want.sort((a, b) => a[0] - b[0]);
    const keep = new Set(want.slice(0, C3D.scene === 'ocean' ? 0 : Math.max(4, Math.round(Q.traffic * GOV.k.traffic))).map(([, o]) => o.hex)); if (tgt) keep.add(tgt.o.hex);
    for (const hex of [...planes.keys()]) if (!keep.has(hex)) removePlane(hex);
    for (const hex of keep) if (!planes.has(hex)) { const o = CTX.AC.get(hex); if (o) makePlane(o); }
    // d17: model always follows the feed's ICAO type. Fill a missing type from the aircraft database, and rebuild the model if the type changes
    for (const [hex, r] of [...planes]) { const o = r.o; if (!o.t && !o._tq && CTX.acdb && hex[0] !== '~') { o._tq = 1; CTX.acdb(hex).then((db) => { if (db && db.icao_type && !o.t) o.t = String(db.icao_type).toUpperCase(); }).catch(() => {}); }
      const k = modelForType(o.t, o.cat); if ((r.ready || r.failed) && k !== r.key && !(r === tgt && camMode === 'cockpit')) { const was = r === tgt; removePlane(hex); makePlane(o); if (was) tgt = planes.get(hex); } }
  }

  // ---------------- main loop ----------------
  const CAMG = { t: 0, y: null };
  // d17: soft contact shadow under every aircraft on or near the ground (one instanced draw) — grounds them visually even with shadows shed
  const CSH = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); const gr = g.createRadialGradient(64, 64, 4, 64, 64, 64);
    gr.addColorStop(0, 'rgba(0,0,0,0.62)'); gr.addColorStop(0.45, 'rgba(0,0,0,0.42)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c); const m = curved(new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, color: 0x000000, fog: true }));
    const im = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), m, 64); im.count = 0; im.frustumCulled = false; im.renderOrder = 4; im.name = 'contact-shadow'; scene.add(im); return im; })();
  const cshM = new THREE.Matrix4(), cshQ = new THREE.Quaternion(), cshS = new THREE.Vector3(), cshP = new THREE.Vector3(), cshE = new THREE.Euler();
  function cshUpdate() { let n = 0; if (C3D.scene === 'land') for (const r of planes.values()) { if (!r.ready || !r.meta || n >= 64) continue; const gy = r.groundY != null ? r.groundY : r.terrH; if (gy == null) continue;
      const wy = r.group.position.y + (r.meta.minY || 0), agl = wy - gy; if (agl > 40) continue; const k = 1 - Math.max(0, agl) / 40;
      cshP.set(r.group.position.x, gy + 0.18, r.group.position.z); cshQ.setFromEuler(cshE.set(0, r.group.rotation.y, 0)); cshS.set((r.meta.span || r.meta.len) * (0.75 + 0.35 * (1 - k)), 1, r.meta.len * (0.9 + 0.3 * (1 - k))).multiplyScalar(Math.max(0.2, k));
      CSH.setMatrixAt(n++, cshM.compose(cshP, cshQ, cshS)); }
    CSH.count = n; CSH.instanceMatrix.needsUpdate = n > 0; CSH.visible = n > 0; }
  let running = false, last = performance.now(), terrT = 0, trafT = 0, infoT = 0, fpsAcc = 0, fpsN = 0;
  let composer = null;
  async function ensureComposer() {
    if (!Q.bloom) { composer = null; return; }
    if (!Bloom) {
      const [{ EffectComposer }, { RenderPass }, { UnrealBloomPass }, { OutputPass }] = await Promise.all([import('three/addons/postprocessing/EffectComposer.js'), import('three/addons/postprocessing/RenderPass.js'), import('three/addons/postprocessing/UnrealBloomPass.js'), import('three/addons/postprocessing/OutputPass.js')]);
      Bloom = { EffectComposer, RenderPass, UnrealBloomPass, OutputPass };
    }
    composer = new Bloom.EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: renderer.capabilities.isWebGL2 ? 4 : 0 })); composer.addPass(new Bloom.RenderPass(scene, camera));
    // bloom only the sun / lights: an HDR threshold well above the bright sky with a wide soft knee,
    // otherwise the sky's circular luminance falloff around the sun turns into a hard-edged ellipse
    { const bp = new Bloom.UnrealBloomPass(new THREE.Vector2(512, 512), 0.28, 0.35, 2.2); bp.highPassUniforms.smoothWidth.value = 1.2; composer.addPass(bp); } composer.addPass(new Bloom.OutputPass());
    resize();
  }
  function resize() {
    const w = host.clientWidth || innerWidth, h = host.clientHeight || innerHeight;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
    if (composer) composer.setSize(w, h);
  }
  addEventListener('resize', () => running && resize());
  // perf: frame-interval EMA + CPU time, logged every 5 s (Mac console.log). Always native resolution (no scaling).
  const PERF = { ema: 16.7, cpu: 0, n: 0, t0: 0, tLog: 0, tAdj: 0, good: 0, pr: Math.min(devicePixelRatio || 1, Q.pr), first: 0 };
  function perfTick(now, cpuMs) {
    const dtm = now - (PERF.last || now); PERF.last = now; if (dtm > 0 && dtm < 250) PERF.ema += (dtm - PERF.ema) * 0.08; PERF.cpu += (cpuMs - PERF.cpu) * 0.08; PERF.n++;
    if (now - PERF.tLog > 5000) { PERF.tLog = now; const i = renderer.info.render; console.log('PERF fps=' + (1000 / PERF.ema).toFixed(1) + ' frame=' + PERF.ema.toFixed(1) + 'ms cpu=' + PERF.cpu.toFixed(1) + 'ms pr=' + PERF.pr.toFixed(2) + ' calls=' + i.calls + ' tris=' + i.triangles + ' scene=' + C3D.scene + ' cam=' + camMode + ' q=' + CTX.S.quality); }
  }
  function applyPR() { renderer.setPixelRatio(PERF.pr); if (composer && composer.setPixelRatio) composer.setPixelRatio(PERF.pr); resize(); }
  window.__PERF = () => PERF;
  // ---------------- d17: quality governor (native resolution always) + perf logger ----------------
  // Holds ~60 FPS by shedding, in order: shadow refresh rate, cloud buffer size, grass/tree density, turnarounds, tile detail,
  // shadows. Pixel ratio is never touched. Level and knobs are logged once a second to serve.py (~/Library/Logs/Contrail/perf.log).
  // d18: every level now cuts real work - cloud ray steps, traffic count, full-detail aircraft radius (impostors beyond),
  // clump/flower density and grass-ground shading join the earlier knobs; 'eff' is the quality you actually get
  const GOV_LV = [
    { shadow: 1, vol: 1, steps: 1, grass: 1, trees: 1, ta: 1, tileErr: 1, traffic: 1, imp: 1, ground: 1, eff: 'ultra' },
    { shadow: 0.5, vol: 0.85, steps: 0.85, grass: 0.8, trees: 1, ta: 1, tileErr: 1, traffic: 1, imp: 0.8, ground: 1, eff: 'ultra-' },
    { shadow: 0.5, vol: 0.75, steps: 0.7, grass: 0.6, trees: 0.7, ta: 1, tileErr: 1.3, traffic: 0.8, imp: 0.6, ground: 1, eff: 'high' },
    { shadow: 0.5, vol: 0.6, steps: 0.6, grass: 0.45, trees: 0.6, ta: 0.5, tileErr: 1.4, traffic: 0.7, imp: 0.5, ground: 1, eff: 'high-' },
    { shadow: 0, vol: 0.55, steps: 0.5, grass: 0.35, trees: 0.5, ta: 0.5, tileErr: 1.6, traffic: 0.6, imp: 0.4, ground: 1, eff: 'medium' },
    { shadow: 0, vol: 0.45, steps: 0.4, grass: 0.2, trees: 0.35, ta: 0.5, tileErr: 1.9, traffic: 0.5, imp: 0.3, ground: 0.9, eff: 'medium-' },
    { shadow: 0, vol: 0.35, steps: 0.35, grass: 0.1, trees: 0.25, ta: 0.25, tileErr: 2.3, traffic: 0.4, imp: 0.2, ground: 0.8, eff: 'low' },
  ];
  var GOV = { on: CTX.store.get('gov', true) !== false, lv: 0, k: { ...GOV_LV[0] }, t: 0, n: 0, hot: 0, cool: 0, wait: 8, lastCh: 0, iv: [], js: [] };
  window.__GOV = () => GOV; window.__GOVSET = (l) => govSet(l, "test");
  function govSet(lv, why) { lv = Math.max(0, Math.min(GOV_LV.length - 1, lv)); if (lv === GOV.lv) return; const up = lv > GOV.lv; GOV.lv = lv; Object.assign(GOV.k, GOV_LV[lv]); GOV.lastCh = performance.now(); GOV.hot = GOV.cool = 0;
    if (GT.tiles) gtErr(); const sh = Q.shadows && GOV.k.shadow > 0; if (sun.castShadow !== sh) { sun.castShadow = sh; renderer.shadowMap.needsUpdate = true; } if (!up) GOV.wait = Math.min(64, GOV.wait); console.log('PERF governor level ' + lv + ' (' + why + ')'); }
  function govSecond(now, ms) { // called once a second with the mean frame interval
    if (!GOV.on || C3D.scene !== 'land' || document.hidden) return; const since = (now - GOV.lastCh) / 1000;
    if (ms > 18.5) { GOV.hot++; GOV.cool = 0; } else if (ms <= 17.4) { GOV.cool++; GOV.hot = 0; } else { GOV.hot = 0; GOV.cool = 0; }
    if (GOV.hot >= 2 && since > 2.5) { if (since < GOV.wait + 3 && GOV.lastDown) GOV.wait = Math.min(64, GOV.wait * 2); GOV.lastDown = false; govSet(GOV.lv + (ms > 40 ? 2 : 1), Math.round(ms) + ' ms'); }
    else if (GOV.cool >= GOV.wait && GOV.lv > 0) { GOV.lastDown = true; govSet(GOV.lv - 1, 'headroom'); } }
  const PL = { t: 0, n: 0, iv: [], js: [], sec: {}, memT: 0, mem: { texMB: 0, geoMB: 0, rtMB: 0 }, gl: null, off: !/^https?:/.test(location.protocol), fails: 0 };
  function plSec(k, dt) { PL.sec[k] = (PL.sec[k] || 0) + dt; }
  function plMem() { const texs = new Set(), geos = new Set(); scene.traverse((o) => { if (o.geometry) geos.add(o.geometry); const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : []; for (const m of ms) { for (const k in m) { const v = m[k]; if (v && v.isTexture) texs.add(v); } if (m.uniforms) for (const u of Object.values(m.uniforms)) if (u && u.value && u.value.isTexture) texs.add(u.value); } });
    let tb = 0; for (const t of texs) { const im = t.image || {}; if (t.isCompressedTexture || t.isCompressedArrayTexture) { const mm = t.mipmaps || []; let b = 0; for (const m of mm) b += m.data ? m.data.byteLength : 0; tb += b || (im.width || 0) * (im.height || 0) * (im.depth || 1); } else if (t.isRenderTargetTexture) continue; else tb += (im.width || 0) * (im.height || 0) * (im.depth || 1) * (t.type === THREE.FloatType ? 16 : t.type === THREE.HalfFloatType ? 8 : 4) * (t.generateMipmaps !== false && !t.isDataTexture ? 1.33 : 1); }
    let gb = 0; for (const g of geos) { for (const a of Object.values(g.attributes || {})) gb += a.array ? a.array.byteLength : a.data && a.data.array ? a.data.array.byteLength : 0; if (g.index) gb += g.index.array.byteLength; }
    const sz = renderer.getDrawingBufferSize(new THREE.Vector2()); let rt = sz.x * sz.y * (4 + 4) * (renderer.getContext().getContextAttributes().antialias ? 4 : 1); for (const r of [volRT, volRTn, VA.a, VA.b, COV.rt]) if (r) rt += r.width * r.height * 8; if (sun.castShadow) rt += sun.shadow.mapSize.x * sun.shadow.mapSize.y * 4;
    PL.mem = { texMB: Math.round(tb / 1048576), geoMB: Math.round(gb / 1048576), rtMB: Math.round(rt / 1048576), nTex: texs.size, nGeo: geos.size }; }
  function plGl() { const gl = renderer.getContext(); const ext = gl.getExtension('WEBGL_debug_renderer_info'); const ca = gl.getContextAttributes() || {};
    return { vendor: ext ? gl.getParameter(ext.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR), renderer: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER), version: gl.getParameter(gl.VERSION),
      antialias: !!ca.antialias, samples: gl.getParameter(gl.SAMPLES), preserveDrawingBuffer: !!ca.preserveDrawingBuffer, powerPreference: ca.powerPreference || '', failIfMajorPerformanceCaveat: !!ca.failIfMajorPerformanceCaveat, dpr: devicePixelRatio, pr: PERF.pr,
      maxTex: gl.getParameter(gl.MAX_TEXTURE_SIZE), astc: !!gl.getExtension('WEBGL_compressed_texture_astc'), bc: !!gl.getExtension('WEBGL_compressed_texture_s3tc'), etc: !!gl.getExtension('WEBGL_compressed_texture_etc'), multiDraw: !!gl.getExtension('WEBGL_multi_draw'), timer: !!gl.getExtension('EXT_disjoint_timer_query_webgl2'), ua: navigator.userAgent }; }
  function plFrame(now, jsMs) { PL.n++; if (PL.last) PL.iv.push(now - PL.last); PL.last = now; PL.js.push(jsMs);
    if (now - PL.t < 1000) return; const dtS = (now - PL.t) / 1000; PL.t = now; const iv = PL.iv.sort((a, b) => a - b), js = PL.js.sort((a, b) => a - b);
    const mean = iv.length ? iv.reduce((a, b) => a + b, 0) / iv.length : 0; govSecond(now, mean);
    if (now - PL.memT > 10000) { PL.memT = now; try { plMem(); } catch (e) {} }
    const i = renderer.info; const T = GT.tiles; const sec = {}; for (const [k, v] of Object.entries(PL.sec)) sec[k] = +(v / Math.max(1, PL.n)).toFixed(2);
    const rec = { v: 'd18a', fps: +(PL.n / dtS).toFixed(1), ms: +mean.toFixed(1), p95: iv.length ? +iv[Math.floor(iv.length * 0.95)].toFixed(1) : 0, js: js.length ? +js[js.length >> 1].toFixed(1) : 0, jsMax: js.length ? +js[js.length - 1].toFixed(1) : 0,
      draws: i.render.calls, tris: i.render.triangles, nTex: i.memory.textures, nGeo: i.memory.geometries, ...PL.mem, sec,
      tiles: T ? { vis: T.visibleTiles.size, loaded: T.lruCache.itemSet.size, mb: Math.round((T.lruCache.cachedBytes || 0) / 1048576), dl: T.stats ? T.stats.downloading : 0, parse: T.stats ? T.stats.parsing : 0, err: +T.errorTarget.toFixed(1) } : null,
      gov: GOV.on ? GOV.lv : -1, q: CTX.S.quality, qEff: GOV.on && GOV.lv ? CTX.S.quality + '>' + GOV.k.eff : CTX.S.quality, depth: LOGZ ? 'log' : 'std', near: +camera.near.toFixed(2), imp: IMP.n, vf: VF.ready ? VF.ms : -1, scene: C3D.scene, cam: camMode, planes: planes.size, buf: (() => { const v = renderer.getDrawingBufferSize(new THREE.Vector2()); return [v.x, v.y]; })(), alt: Math.round(camera.position.y) };
    if (!PL.gl) { try { PL.gl = plGl(); rec.gl = PL.gl; console.log('PERF gl', JSON.stringify(PL.gl)); } catch (e) {} }
    PL.last1 = rec; PL.n = 0; PL.iv.length = 0; PL.js.length = 0; PL.sec = {};
    if (!PL.off && running) fetch('./perf', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(rec), keepalive: true }).then((r) => { if (r.status === 404 || r.status === 501) PL.off = true; }).catch(() => { if (++PL.fails > 5) PL.off = true; }); }
  window.__PL = () => ({ last: PL.last1, gov: { ...GOV, iv: undefined, js: undefined } });
  let shadowN = 0; const shadowFocus = new THREE.Vector3(1e9, 0, 0), shadowSun = new THREE.Vector3();
  function shadowTick(focus) { // d17: shadows follow what moved, not every frame
    if (!renderer.shadowMap.enabled || !sun.castShadow) return; shadowN++; const every = GOV.k.shadow >= 1 ? 2 : 4;
    const moved = focus.distanceToSquared(shadowFocus) > 0.25 || shadowSun.distanceToSquared(L.sunDir) > 1e-6 || planes.size !== PL.np;
    if (moved && shadowN % every === 0) { renderer.shadowMap.needsUpdate = true; shadowFocus.copy(focus); shadowSun.copy(L.sunDir); PL.np = planes.size; }
    else if (shadowN % 30 === 0) renderer.shadowMap.needsUpdate = true; } // slow refresh for animated GSE / walkers
  function frame(now) {
    if (!running) return; requestAnimationFrame(frame); if (document.hidden) return; const cpu0 = performance.now(); renderer.info.autoReset = false; renderer.info.reset();
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    let tS = performance.now(); for (const r of planes.values()) if (r.ready || r === tgt) placePlane(r, dt, now); try { impUpdate(); } catch (e) { console.warn('imp', e); } cshUpdate(); plSec('planes', performance.now() - tS);
    if (tgt && C3D.scene === 'ocean') { // keep the virtual ocean scrolling under the aircraft
      const gs = Math.max(60, tgt.o.gs || 0) * KT * 0.25, h = (tgt.heading || 0) * D2R; oceanOff.x += Math.sin(h) * gs * dt; oceanOff.z -= Math.cos(h) * gs * dt;
      oceanMat.uniforms.uOff.value.set(oceanOff.x, oceanOff.z);
    }
    cgPre(); updateCamera(dt); cgPost(now);
    if (C3D.scene === 'land' && camMode !== 'cockpit') { if (now - (CAMG.t || 0) > 150) { CAMG.t = now; CAMG.y = groundAt(camera.position.x, camera.position.z); } // d17: camera can't sink into the ground
      if (CAMG.y != null && camera.position.y < CAMG.y + 1.5) { const d = CAMG.y + 1.5 - camera.position.y; camera.position.y += d; camera.updateMatrixWorld(); } } tS = performance.now(); try { taUpdate(now, dt); } catch (e) { console.warn('turnaround', e); } try { apUpdate(now); } catch (e) { console.warn('airport', e); } plSec('apt', performance.now() - tS);
    // shadows follow the target
    const focus = tgt ? tgt.group.position : controls.target;
    sun.position.copy(focus).addScaledVector(L.sunDir, 3000); sun.target.position.copy(focus); shadowTick(focus);
    const sc = isAp() ? 1600 : tgt && tgt.meta ? tgt.meta.len * 0.9 : 300; const sCam = sun.shadow.camera; if (sCam.right !== sc) { sCam.left = -sc; sCam.right = sc; sCam.top = sc; sCam.bottom = -sc; sCam.near = 10; sCam.far = 6000; sCam.updateProjectionMatrix(); }
    deck.position.set(camera.position.x, deck.material.uniforms.uAlt.value, camera.position.z); deck.scale.setScalar(deck.material.uniforms.uRad.value);
    deck.material.uniforms.uTime.value = now / 1000;
    glOcean.position.set(camera.position.x, 0, camera.position.z); oceanMat.uniforms.uT.value = now / 1000;
    wrapPuffs(); try { mcUpdate(); } catch (e) {}
    // lights blink
    const tt = now % 1300;
    for (const s of lightSprites) { const k = s.userData.kind; s.visible = lightsOn && (k === 'nav' || (k === 'strobe' && tt < 60) || (k === 'beacon' && (now % 1000) < 120)); }
    updateTrail(now);
    // scene fog thins with altitude
    if (C3D.scene === 'land') scene.fog.density = THREE.MathUtils.lerp(1.6e-5, 4.5e-6, THREE.MathUtils.clamp(camera.position.y / 9000, 0, 1));
    tS = performance.now(); if (now - terrT > 1500 && C3D.scene === 'land') { terrT = now; updateTerrain(); updateOSM(); osmShadows(); lmUpdate(); try { wtUpdate(); } catch (e) { console.warn('water', e); } if (tgt) { const d = Math.hypot(tgt.group.position.x, tgt.group.position.z); if (d > 150000) reorigin(); } }
    plSec('world', performance.now() - tS); if (now - trafT > 3000) { trafT = now; syncTraffic(); }
    if (now - infoT > 1000) { infoT = now; renderInfo(); }
    updateTags();
    mtUpdate();
    if (C3D.scene === 'ocean' && oceanState === 'ready') {
      const e = new THREE.Euler().setFromQuaternion(camera.quaternion, 'YXZ');
      oceanPost({ type: 'wo-cam', x: camera.position.x + oceanOff.x, y: Math.max(1.5, camera.position.y), z: camera.position.z + oceanOff.z, yaw: -e.y, pitch: e.x, fovY: camera.fov * D2R });
    }
    flare.visible = L.el > -1 && CTX.S.quality !== 'low'; flare.position.copy(camera.position).addScaledVector(L.sunDir, 2e5);
    tS = performance.now(); gdUpdate(now); cpUpdate(now); if (flatDirty.size) flatPump(); plSec('veg', performance.now() - tS); tS = performance.now(); try { gtUpdate(now); } catch (e) { console.warn('gt', e); GT.state = 'none'; } plSec('tiles', performance.now() - tS);
    tS = performance.now(); renderVol(now); plSec('vol', performance.now() - tS); tS = performance.now();
    depthRange(); if (composer && C3D.scene === 'land') composer.render(); else renderer.render(scene, camera); plSec('render', performance.now() - tS);
    perfTick(now, performance.now() - cpu0); plFrame(now, performance.now() - cpu0); if (!PERF.first) { setTimeout(() => { try { ckLoad(); } catch (e) { console.warn('ckLoad prefetch', e); } }, 6000); PERF.first = performance.now(); console.log('PERF first-3d-frame t=' + (PERF.first / 1000).toFixed(2) + 's since page start'); }
    if (captureReq) { const c = document.createElement('canvas'); c.width = renderer.domElement.width; c.height = renderer.domElement.height; c.getContext('2d').drawImage(renderer.domElement, 0, 0); const r = captureReq; captureReq = null; r(c); }
    // first frame drawn -> hide loader
    const ld = document.getElementById('load3d'); if (ld.style.opacity !== '0' && (!tgt || tgt.ready || tgt.failed)) ld.style.opacity = '0';
  }
  const oceanOff = { x: 0, z: 0 };
  function reorigin() {
    const p = tgt.group.position; const [la, lo] = toGeo(p.x, p.z);
    const shift = p.clone().setY(0);
    origin = { lat: la, lon: lo };
    camera.position.sub(shift); controls.target.sub(shift); lastTargetPos.sub(shift);
    for (const r of planes.values()) { r.pos.sub(shift); r.group.position.sub(shift); }
    trailHist.length = 0;
    for (const [k, t] of osmTiles) if (t.group) { osmGroup.remove(t.group); t.group.traverse((m) => m.geometry && m.geometry.dispose()); } osmTiles.clear(); osmKey = ''; FLAT.length = 0; RWYS.length = 0; for (const L2 of [GD.g0, GD.g1, GD.t]) if (L2) { L2.cx = L2.cz = 1e12; L2.ready = false; } GD.gy = null;
    for (const [k, t] of tiles) { if (t.mesh) { terrain.remove(t.mesh); t.mesh.geometry.dispose(); t.mesh.material.dispose(); } } tiles.clear(); terrainCenter = null; updateTerrain(true);
    for (const P of MC.parts) { for (const q of P.pts) { q.x -= shift.x; q.z -= shift.z; } } if (MC.parts.length) mcWrite();
    if (GT.tiles) { gtFrame(); GT.calN = 0; GT.calT = 0; } wtClear();
    for (const pl of puffs ? [puffData] : []) { for (let i = 0; i < pl.n; i++) { pl.a[i * 4] -= shift.x; pl.a[i * 4 + 2] -= shift.z; } puffs.geometry.attributes.aP.needsUpdate = true; }
  }

  // ---------------- Google Photorealistic 3D Tiles (Cesium ion asset 2275207) ----------------
  // Switches on by itself when serve.py has a Cesium ion token (env CESIUM_ION_TOKEN or ~/Contrail-src/cesium-token.txt).
  // The token never reaches the page: serve.py swaps it for ion's tileset endpoint on /ion/endpoint (localhost only).
  // Blending: tiles are placed in our east/up/south frame at the current origin, re-curved with the same d^2/2R drop as
  // everything else (so no seam at the horizon), height-calibrated against our DEM ground (geoid vs ellipsoid), lit by
  // our sun/time-of-day and fogged by our atmosphere. Our landmark models cut their footprint out of the photogrammetry
  // so there's never a double Eiffel Tower; our map terrain stays underneath as the fallback while tiles stream.
  const GT = { state: 'off', tiles: null, mod: null, dy: 0, calT: 0, calN: 0, ready: false, hits: 0, attrT: 0, cap: 0,
    u: { uLit: { value: new THREE.Color(1, 1, 1) }, uLmA: { value: Array.from({ length: 24 }, () => new THREE.Vector4()) }, uLmB: { value: Array.from({ length: 24 }, () => new THREE.Vector4()) }, uLmN: { value: 0 }, uApC0: { value: null }, uApC1: { value: null }, uApB0: { value: new THREE.Vector4(0, 0, 1, 1) }, uApB1: { value: new THREE.Vector4(0, 0, 1, 1) }, uApH: { value: new THREE.Vector2(-1e9, -1e9) } } };
  const GT_VS = `
    { vec4 wp = modelMatrix * vec4(transformed, 1.0); wp.y += dot(wp.xz, wp.xz) / 12756274.0; vGW = wp.xyz; // flat-world (our convention)
      vec2 dd = wp.xz - cameraPosition.xz; wp.y -= dot(dd, dd) / 12756274.0; transformed = (inverse(modelMatrix) * wp).xyz; }`;
  function gtMat(m) {
    if (!m || m.userData.gt) return; m.userData.gt = true; m.fog = true; m.toneMapped = false;
    if (m.map) { m.map.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); }
    m.customProgramCacheKey = () => 'gt3d';
    m.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, GT.u);
      sh.vertexShader = 'varying vec3 vGW;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + GT_VS);
      sh.fragmentShader = 'varying vec3 vGW; uniform vec3 uLit; uniform vec4 uLmA[24]; uniform vec4 uLmB[24]; uniform int uLmN; uniform sampler2D uApC0, uApC1; uniform vec4 uApB0, uApB1; uniform vec2 uApH;\n' + sh.fragmentShader
        .replace('void main() {', `void main() {
          // d19: the airport kit replaces the photogrammetry on its aprons (Google's melted jet bridges and baked-in parked jets go;
          // the kit's apron, bridges, stands and equipment show). Terminals stay Google's: the mask excludes building footprints.
          if (vGW.y < uApH.x) { vec2 cu = (vGW.xz - uApB0.xy) / uApB0.zw; if (cu.x > 0.0 && cu.y > 0.0 && cu.x < 1.0 && cu.y < 1.0 && texture2D(uApC0, cu).r > 0.5) discard; }
          if (vGW.y < uApH.y) { vec2 cu = (vGW.xz - uApB1.xy) / uApB1.zw; if (cu.x > 0.0 && cu.y > 0.0 && cu.x < 1.0 && cu.y < 1.0 && texture2D(uApC1, cu).r > 0.5) discard; }
          for (int i = 0; i < 24; i++) { if (i >= uLmN) break; vec2 d = vGW.xz - uLmA[i].xy; vec4 b = uLmB[i]; if (vGW.y < b.z) continue;
            if (b.w > 0.0 ? dot(d, d) < b.w * b.w : (abs(d.x * uLmA[i].z + d.y * uLmA[i].w) < b.x && abs(d.x * uLmA[i].w - d.y * uLmA[i].z) < b.y)) discard; }`)
        .replace('#include <opaque_fragment>', 'outgoingLight *= uLit;\n#include <opaque_fragment>'); };
    m.needsUpdate = true;
  }
  function gtFrame() { // tiles group = inverse(ENU frame at origin) rotated to x=east, z=south, y=up, lifted by the calibrated geoid offset
    const T = GT.tiles; if (!T) return; const M = new THREE.Matrix4();
    GT.mod.WGS84_ELLIPSOID.getObjectFrame(origin.lat * D2R, origin.lon * D2R, 0, 0, 0, 0, M, GT.mod.OBJECT_FRAME);
    M.invert().premultiply(new THREE.Matrix4().makeRotationY(Math.PI)).premultiply(new THREE.Matrix4().makeTranslation(0, GT.dy, 0));
    M.decompose(T.group.position, T.group.quaternion, T.group.scale); T.group.updateMatrixWorld(true);
  }
  function gtErr(T = GT.tiles) { if (T) T.errorTarget = (GT.base || 12) * Math.max(1, PERF.pr) * GOV.k.tileErr; }
  async function gtInit() {
    if (GT.state !== 'off') return; GT.state = 'checking'; if (/no3dtiles/.test(location.hash)) { GT.state = 'none'; return; }
    try {
      if (!/^https?:/.test(location.protocol)) throw new Error('needs serve.py');
      const st = await fetch('./ion/status', { cache: 'no-store' }).then((r) => r.ok ? r.json() : null).catch(() => null);
      if (!st || !st.enabled) { GT.state = 'none'; return; }
      const [mod, { DRACOLoader }, { KTX2Loader }] = await Promise.all([import('./vendor/3d-tiles.mjs'), import('three/addons/loaders/DRACOLoader.js'), import('three/addons/loaders/KTX2Loader.js')]);
      GT.mod = mod; const T = new mod.TilesRenderer(); T.rootURL = new URL('./ion/endpoint', location.href).href;
      T.registerPlugin(new mod.CesiumIonAuthPlugin({ apiToken: 'via-serve.py', autoRefreshToken: true, useRecommendedSettings: false }));
      const draco = new DRACOLoader().setDecoderPath('https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/libs/draco/gltf/');
      const ktx = new KTX2Loader().setTranscoderPath('https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/libs/basis/').detectSupport(renderer);
      T.registerPlugin(new mod.GLTFExtensionsPlugin({ dracoLoader: draco, ktxLoader: ktx }));
      T.registerPlugin(new mod.TileCompressionPlugin()); T.registerPlugin(new mod.TilesFadePlugin({ fadeDuration: 400 })); T.registerPlugin(new mod.UnloadTilesPlugin({ delay: 8000 }));
      // LOD + memory caps: screen-space error target follows the quality preset; GPU/CPU cache capped (~0.7 GB on high)
      // d17: error target in CSS pixels (scaled by the pixel ratio: at DPR 2 the old value asked for ~4x the tiles), governor can coarsen it;
      // LRU capped at 0.5 GB; more parallel downloads, fewer parses per frame (parse/upload is main-thread work)
      GT.base = Q === QUAL.ultra ? 6 : Q.shadows ? 8 : 14; T.maxDepth = 40; GT.tiles0 = T; gtErr(T);
      T.lruCache.minBytesSize = 0.25 * 2 ** 30; T.lruCache.maxBytesSize = 0.4 * 2 ** 30; T.lruCache.maxSize = 4000; // d18: tile memory capped (~400 MB) // a full LRU blocks new loads (tiles stop refining), so leave headroom T.lruCache.unloadPercent = 0.1;
      T.downloadQueue.maxJobs = 24; T.parseQueue.maxJobs = 6;
      // d17: the queues were scheduled on requestAnimationFrame, so at a low frame rate parsing starved (900+ tiles waiting, LOD never refined).
      // Run them on a macrotask instead: decode/parse keeps going between frames; KTX2/Draco/meshopt decode stays in their workers.
      for (const q of [T.parseQueue, T.downloadQueue, T.processNodeQueue]) if (q && '_schedulingCallback' in q) q._schedulingCallback = (f) => setTimeout(f, 0);
      T.addEventListener('load-model', ({ scene: s }) => s.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; (Array.isArray(o.material) ? o.material : [o.material]).forEach(gtMat); } }));
      T.addEventListener('load-error', (e) => console.warn('3D tiles load error', e && e.url ? String(e.url).replace(/key=[^&]+/, 'key=…') : '', e && e.error && e.error.message));
      T.setCamera(camera); T.setResolutionFromRenderer(camera, renderer);
      GT.tiles = T; gtFrame(); scene.add(T.group); GT.state = 'on'; console.log('3D tiles: Google Photorealistic 3D Tiles via Cesium ion on');
      gtAttribution();
    } catch (e) { console.warn('3D tiles unavailable, using map terrain', e && e.message); GT.state = 'none'; }
  }
  const gtRay = new THREE.Raycaster(); gtRay.firstHitOnly = true;
  function gtGround(x, z) { // raw photogrammetry height in our flat-world convention (null if nothing loaded there)
    if (!GT.tiles || !GT.tiles.group.visible) return null; gtRay.set(new THREE.Vector3(x, 9000, z), down); gtRay.far = 12000;
    const h = gtRay.intersectObject(GT.tiles.group, true); return h.length ? h[0].point.y + (x * x + z * z) / 12756274.0 : null;
  }
  function gtCalibrate() { // geoid/ellipsoid + DEM bias: lower quartile of (tiles - our ground) on a 5x5 grid around the focus (roofs/trees skew high)
    const f = tgt ? tgt.group.position : controls.target; const ds = [];
    for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const x = f.x + i * 700, z = f.z + j * 700; const g = groundAt(x, z, true), t = gtGround(x, z); if (g != null && t != null) ds.push(t - GT.dy - g); }
    if (ds.length < 8) return; ds.sort((a, b) => a - b); const off = -ds[Math.floor(ds.length * 0.25)];
    if (Math.abs(off) > 160) return; const dy0 = GT.dy, was = GT.ready; GT.dy = GT.calN ? GT.dy * 0.6 + off * 0.4 : off; GT.calN++; gtFrame(); GT.ready = true; if (!was || (Math.abs(GT.dy - dy0) > 2 && performance.now() - (GT.reseat || 0) > 20000)) { GT.reseat = performance.now(); GD.dirty = true; TR.cx = CL.cx = GPT.cx = 1e12; } // re-seat vegetation on the tiles
  }
  function gtCarve() { // landmark footprints cut out of the photogrammetry (our model shows there instead)
    const f = camera.position; const list = LM.items.filter((it) => it.obj && it.obj.visible && (it.r || (it.real && it.real.foot)));
    list.sort((a, b) => ((a.x - f.x) ** 2 + (a.z - f.z) ** 2) - ((b.x - f.x) ** 2 + (b.z - f.z) ** 2));
    let n = 0; for (const it of list) { if (n >= 24) break; const F = it.real && it.real.foot, h = (it.hd || 0) * D2R, base = (it.obj.position.y || 0) + 2.5;
      GT.u.uLmA.value[n].set(it.x, it.z, Math.cos(h), Math.sin(h)); GT.u.uLmB.value[n].set(F ? F[0] : 0, F ? F[1] : 0, base, F ? 0 : it.r); n++; }
    GT.u.uLmN.value = n;
  }
  function gtUpdate(now) {
    if (CTX.store.get('gt3d', true) === false) { if (GT.tiles && GT.tiles.group.visible) { GT.tiles.group.visible = false; GT.ready = false; GT.calN = 0; terrain.visible = osmGroup.visible = C3D.scene !== 'ocean'; WT.g.position.y = 0; gtAttribution(); } return; }
    if (GT.state === 'off') gtInit(); const T = GT.tiles; if (!T) return;
    const on = C3D.scene === 'land'; T.group.visible = on; if (!on) return;
    // lighting: baked daylight photos dimmed/tinted by our sun, sky and exposure
    const day = THREE.MathUtils.smoothstep(L.el, -6, 10), k = 0.07 + 0.93 * day;
    GT.u.uLit.value.setRGB(1, 1, 1).lerp(sun.color, 0.35 * day).multiplyScalar(k * (L.weather === 'overcast' ? 0.8 : 1)).lerp(new THREE.Color(0.35, 0.42, 0.6), 0.6 * (1 - day) * 0.15);
    camera.updateMatrixWorld(); const ce = camera.matrixWorld.elements, pe = camera.projectionMatrix.elements; GT.cm = GT.cm || new Float32Array(32); let same = true; for (let i = 0; i < 16; i++) { if (Math.abs(GT.cm[i] - ce[i]) > 1e-4 || Math.abs(GT.cm[16 + i] - pe[i]) > 1e-6) { same = false; GT.cm[i] = ce[i]; GT.cm[16 + i] = pe[i]; } }
    let busy = T.stats && (T.stats.downloading > 0 || T.stats.parsing > 0); if (busy) GT.busyT = now; busy = busy || now - (GT.busyT || 0) < 1500; // keep ticking through fade-ins // d17: no traversal while the camera is still and nothing is streaming
    if (!same || busy || now - (GT.upT || 0) > 1000) { GT.upT = now; T.setCamera(camera); T.setResolutionFromRenderer(camera, renderer); T.update(); }
    if (now - GT.calT > (GT.ready ? 6000 : 1200)) { GT.calT = now; gtCalibrate(); gtCarve(); }
    if (now - GT.attrT > 2000) { GT.attrT = now; gtAttribution(); }
    // once the photogrammetry has covered the area, it replaces our map terrain + OSM buildings (kept for ground queries)
    const show = !GT.ready; terrain.visible = true; osmGroup.visible = show; TDROP.value = GT.ready ? 1 : 0; // d17: map terrain + imagery always underneath (sunk a little) so unloaded or refining tiles never leave a gray hole
    { const lmOn = show || CTX.store.get('lmgt', false) === true; for (const it of LM.items) if (it.obj) it.obj.visible = lmOn; } // d14 hybrid: Google supplies the buildings; our city/landmark models are the fallback (Settings can overlay them)
    WT.g.position.y = GT.ready ? 1.6 : 0; // photogrammetry water sits ~1 m proud of the DEM lake level: keep our animated water on top
  }
  function gtAttribution() {
    let el = document.getElementById('gt-attr'); const host = renderer.domElement.parentElement || document.body;
    if (!el) { el = document.createElement('div'); el.id = 'gt-attr'; host.appendChild(el); }
    const on = GT.tiles && GT.tiles.group.visible; el.hidden = !on; if (!on) return;
    const a = []; try { GT.tiles.getAttributions(a); } catch (e) {}
    const txt = a.filter((x) => x.type === 'string').map((x) => x.value).join('; ');
    if (el.dataset.t === txt && el.childNodes.length) return; el.dataset.t = txt;
    el.title = txt; el.innerHTML = `<img alt="Google" src="https://assets.ion.cesium.com/google-credit.png"><a href="https://cesium.com/" target="_blank" rel="noopener"><img alt="Cesium ion" src="https://assets.ion.cesium.com/ion-credit.png"></a><span>${CTX.esc(txt || 'Map data ©Google')}</span>`;
  }

  // d14: OSM building tiles only cast into the shadow map near the focus (the shadow camera spans ±300–1600 m, but a whole
  // ~2.4 km tile was re-drawn into it; London's shadow pass was ~0.9 M extra triangles). Far tiles still receive shadows.
  const osmSV = new THREE.Vector3();
  function osmShadows() { const f = tgt ? tgt.group.position : controls.target; const high = camera.position.y - f.y > 3500;
    for (const [, t] of osmTiles) if (t.group) t.group.traverse((m) => { if (!m.isMesh || !m.geometry) return; const g = m.geometry; if (!g.boundingSphere) g.computeBoundingSphere();
      osmSV.copy(g.boundingSphere.center).applyMatrix4(m.matrixWorld); const near = osmSV.distanceTo(f) - g.boundingSphere.radius < (isAp() ? 1800 : 500); m.castShadow = Q.shadows && near && !high; }); }

  // ---------------- public API ----------------
  const C3D = window.C3D = {
    scene: 'land',
    center() { if (isAp()) { const ap = airport || (tgt ? nearestAirport(tgt.o.lat, tgt.o.lon) : null); if (ap) return [ap[4], ap[5]]; } if (tgt) return [tgt.o.lat, tgt.o.lon]; if (airport) return [airport[4], airport[5]]; return [origin.lat, origin.lon]; },
    async open({ target, airport: ap }) {
      Q = QUAL[CTX.S.quality] || QUAL.high;
      airport = ap || null; running = true; last = performance.now();
      document.getElementById('load3d').style.opacity = 1;
      document.getElementById('load3dtext').textContent = target ? 'Loading aircraft, terrain & sky…' : 'Loading airport…';
      resize();
      const c = target ? [target.lat, target.lon] : [ap[4], ap[5]];
      origin = { lat: c[0], lon: c[1] }; if (GT.tiles) { gtFrame(); GT.calN = 0; GT.calT = 0; GT.ready = false; } wtClear();
      for (const hex of [...planes.keys()]) removePlane(hex);
      for (const [k, t] of tiles) { if (t.mesh) { terrain.remove(t.mesh); t.mesh.geometry.dispose(); t.mesh.material.dispose(); } } tiles.clear(); terrainCenter = null;
      tgt = null;
      if (target) { tgt = await makePlane(target); placePlane(tgt, 0.016, performance.now()); }
      camMode = target ? (target.alt > 3000 ? 'chase' : 'chase') : 'airport';
      camera.position.set(0, (target ? target.alt * FT : 0) + 200, 400);
      if (target) camera.position.copy(tgt.group.position).add(new THREE.Vector3(0, 30, 80));
      updateTerrain(true);
      deck.material.uniforms.uAlt.value = target && target.alt * FT > 4500 ? Math.min(3200, target.alt * FT * 0.35 + 600) : 2400;
      if (C3D.scene === 'ocean') startOcean();
      applyLight(tgt ? (tgt.o.track || 0) : 0); applyWeather(); updateSceneVis(); renderUI(); syncTraffic();
      await ensureComposer();
      setTimeout(() => setCam(camMode), target ? 50 : 1800);
      setCam(camMode);
      requestAnimationFrame(frame);
    },
    close() { running = false; stopOcean(); for (const [, tg] of tags) tg.style.display = 'none'; },
    async setTarget(o) {
      if (!running || (tgt && tgt.o === o)) return;
      if (!planes.has(o.hex)) await makePlane(o);
      if (!planes.get(o.hex)) { console.warn('3D: target not in scene', o.hex); return; } tgt = planes.get(o.hex); airport = null; await loadModel(tgt.key).catch(() => {});
      const wait = () => new Promise((ok) => { const iv = setInterval(() => { if (tgt.ready || tgt.failed) { clearInterval(iv); ok(); } }, 100); });
      await wait(); applyLight(o.track || 0); setCam(isAp() ? 'chase' : camMode); updateSceneVis();
    },
    setQuality(q) { Q = QUAL[q] || QUAL.high; PERF.pr = Math.min(devicePixelRatio || 1, Q.pr); renderer.setPixelRatio(PERF.pr); renderer.shadowMap.enabled = Q.shadows; sun.castShadow = Q.shadows; applyWeather(); resize(); ensureComposer(); oceanPost({ type: 'wo-scale', v: Q.oceanScale }); if (running) updateTerrain(true); },
    preview: (o, lv) => previewPlane(o, lv),
    capture: () => captureComposite(),
    _objs: () => ({ sky, flare, volComp, volCompN, deck, terrain, osmGroup, glOcean, trailPts }),
    _vol: volU, _volComp: volComp,
    debug: () => ({ planes: [...planes.values()].map((r) => ({ hex: r.o.hex, key: r.key, ready: r.ready, failed: r.failed, meta: r.meta })), tiles: tiles.size, osm: osmTiles.size + ':' + osmGroup.children.length, oceanState, cam: camera.position.toArray(), camMode, scene: C3D.scene }),
    _setCam: (m) => setCam(m),
    _veg: () => ({ grass: ['g0', 'g1', 'g2', 't'].map((k) => GD[k] ? [k, GD[k].mesh.visible, !!GD[k].ready] : null), trees: TR.n, treesNear: TR.n0, clumps: CL.n, clumpsVis: CL.sp.length ? CL.sp[0].parts[0].visible : null, patches: GPT.n, patchReady: GPT.ready, patchLoading: GPT.loading, patchFailed: GPT.failed, vm: VM.last, gt: GT.ready, gy: GD.gy, lmVisible: LM.items.filter((i) => i.obj && i.obj.visible).length }),
    _vm: async (S = 160) => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#fff'; g.fillRect(0, 0, 128, 128); await gtVegMask(g, camera.position.x, camera.position.z, S, 128); return { last: VM.last, px: Array.from(VM.px) }; },
    _lookPlane: (d = 60, el = 0.35, az = 0.8, parked = true) => { const r = [...planes.values()].find((q) => q.ready && (!parked || (q.o.ground && (q.o.gs || 0) < 2))); if (!r) return null; const P = r.group.position;
      camMode = 'airport'; controls.enabled = true; controls.target.copy(P); camera.position.set(P.x + d * Math.sin(az) * Math.cos(el), P.y + d * Math.sin(el), P.z + d * Math.cos(az) * Math.cos(el)); controls.update(); lastTargetPos.copy(P); return { key: r.key, t: r.o.t, flight: r.o.flight, gs: r.o.gs }; },
    _ta: () => [...TA.list.values()].map((t) => t.g ? t.g.children.length : -1),
    _planes: () => [...planes.values()].map((r) => { const c = {}; r.group.traverse((m) => { if (!m.visible) return; const t = m.isMesh ? (m.parent === r.inst ? 'inst' : m.name || 'mesh') : m.isSprite ? 'sprite' : m.isPoints ? 'points' : m.isLine ? 'line' : null; if (t) c[t] = (c[t] || 0) + 1; }); let inner = 0; r.inst && r.inst.traverse((m) => { if (m.isMesh && m.visible) inner++; }); return { key: r.key, merge: r.merge, inner, c }; }),
    _tris: () => { const out = {}; const fr = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      for (const c of scene.children) { let n = 0, calls = 0, inv = 0; c.traverseVisible((o) => { if (!o.isMesh && !o.isPoints) return; const g = o.geometry; if (!g) return; if (o.frustumCulled) { if (!g.boundingSphere) g.computeBoundingSphere(); const sp = g.boundingSphere.clone().applyMatrix4(o.matrixWorld); if (!fr.intersectsSphere(sp)) { inv++; return; } }
          const t = (g.index ? g.index.count : g.attributes.position.count) / 3 * (o.isInstancedMesh ? o.count : 1); n += t; calls++; });
        const k = (c.name || c.type) + (c.userData && c.userData.id ? ':' + c.userData.id : ''); if (n) { out[k] = out[k] || { tris: 0, calls: 0, culled: 0 }; out[k].tris += Math.round(n); out[k].calls += calls; out[k].culled += inv; } } return out; },
    _gt: () => ({ state: GT.state, ready: GT.ready, dy: +GT.dy.toFixed(1), cal: GT.calN, vis: GT.tiles ? GT.tiles.visibleTiles.size : 0, loaded: GT.tiles ? GT.tiles.lruCache.itemSet.size : 0, mb: GT.tiles ? Math.round((GT.tiles.lruCache.cachedBytes || 0) / 1048576) : 0, carve: GT.u.uLmN.value, stats: GT.tiles ? { ...GT.tiles.stats } : null, err: GT.tiles ? GT.tiles.errorTarget : null, ground: (() => { const f = tgt ? tgt.group.position : controls.target; return [groundAt(f.x, f.z, true), gtGround(f.x, f.z)]; })() }),
    _gdbg: () => { const p = tgt ? tgt.group.position : camera.position; const li = {}; for (const [k, t] of tiles) if (t.mesh) li[t.mesh.userData.li] = (li[t.mesh.userData.li] || 0) + 1; return { py: p.y, ground: groundAt(p.x, p.z), terrH: tgt && tgt.terrH, groundY: tgt && tgt.groundY, flats: FLAT.map((f) => [Math.round(f.elev), f.rings.length, f.lines.length, f.bb.map(Math.round)]), rwys: RWYS.length, li, minY: tgt && tgt.meta && tgt.meta.minY, clear: tgt && tgt.gearSys && tgt.gearSys.clear, gearV: tgt && tgt.gearV, pos: [Math.round(p.x), Math.round(p.z)] }; },
    _cp: () => ({ on: !!CP.g, type: tgt && tgt.o.t, airbus: tgt && isAirbus(tgt.o.t), kitMs: CP.kitMs, buildMs: CP.buildMs, overheadParts: CP.ohCount, meshes: CP.g ? (() => { let n = 0, inst = 0; CP.g.traverse((q) => { if (q.isMesh) { n++; if (q.isInstancedMesh) inst += q.count; } }); return { n, inst }; })() : null, calls: renderer.info.render.calls, tris: renderer.info.render.triangles }),
    _view: (x, y, z) => { if (!tgt) return; controls.target.copy(tgt.group.position); camera.position.copy(tgt.group.position).add(new THREE.Vector3(x, y, z)); controls.update(); },
  };
}
