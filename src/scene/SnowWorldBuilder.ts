import * as THREE from 'three';
import type { SkySample } from './SkySystem';

export interface SnowWorldHandles {
  update: (elapsed: number, dt: number, sky: SkySample, themeTint: THREE.Color, scatter: number, pixelRatio: number) => void;
  setPixelRatio: (pr: number) => void;
}

const SKY_DOME_VERTEX = /* glsl */ `
  varying vec3 vWorldDir;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldDir = normalize(position);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

// Infinite-resolution procedural alpine sky, sun/moon orb, aurora curtains,
// jagged snow-capped mountain ranges & dusk-activated distant village lights!
const SKY_DOME_FRAGMENT = /* glsl */ `
  uniform vec3 uZenith;
  uniform vec3 uHorizon;
  uniform vec3 uGroundTint;
  uniform vec3 uThemeTint;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform float uSunGlow;
  uniform float uNight;
  uniform float uAurora;
  uniform float uLantern;
  uniform float uTime;

  varying vec3 vWorldDir;

  float ridgeWave(float a, float f, float ph) {
    float s = sin(a * f + ph);
    return (1.0 - abs(s)) * (1.0 - abs(s));
  }

  float farMountain(float a) {
    return 0.045
      + ridgeWave(a, 3.0, 0.5) * 0.072
      + ridgeWave(a, 7.0, 1.9) * 0.036
      + ridgeWave(a, 15.0, 0.8) * 0.017
      + ridgeWave(a, 31.0, 2.6) * 0.008;
  }

  float nearMountain(float a) {
    return 0.018
      + ridgeWave(a, 2.0, 2.3) * 0.046
      + ridgeWave(a, 5.0, 0.4) * 0.028
      + ridgeWave(a, 11.0, 3.7) * 0.014
      + ridgeWave(a, 23.0, 1.1) * 0.006;
  }

  void main() {
    vec3 dir = normalize(vWorldDir);
    float y = dir.y;
    float az = atan(dir.z, dir.x);

    // Base atmospheric sky gradient blended harmoniously with active theme tint
    vec3 zenith = mix(uZenith, uZenith * uThemeTint * 1.18, 0.32 * uNight);
    vec3 horizon = mix(uHorizon, uHorizon * uThemeTint * 1.1, 0.22 * uNight);

    float skyT = smoothstep(-0.04, 0.62, y);
    vec3 col = mix(horizon, zenith, pow(skyT, 0.78));

    // Soft atmospheric horizon mist glow
    float horizonBand = exp(-pow((y - 0.02) / 0.14, 2.0));
    col += uSunColor * horizonBand * (0.14 + 0.18 * (1.0 - uNight)) * uSunGlow;

    // Sun / Luminous Moon disc & halo
    float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
    float halo = pow(sunDot, 14.0) * 0.45 + pow(sunDot, 120.0) * 0.9;
    float disc = smoothstep(0.9985, 0.9994, sunDot);
    col += uSunColor * halo * uSunGlow;
    col = mix(col, mix(uSunColor, vec3(1.0), 0.55), disc * (0.55 + 0.45 * uSunGlow));

    // Flowing Northern Lights aurora ribbons at dusk & night
    if (uAurora > 0.01 && y > 0.05) {
      float waveY = 0.30 + 0.07 * sin(az * 2.0 + uTime * 0.14) + 0.03 * cos(az * 5.0 - uTime * 0.1);
      float curtain = exp(-pow((y - waveY) / 0.13, 2.0));
      float streaks = 0.62 + 0.38 * sin(az * 14.0 + uTime * 0.35 + y * 5.0);
      float fadeTop = smoothstep(0.75, 0.36, y);
      float aMask = curtain * streaks * fadeTop * uAurora;
      vec3 auroraCol = mix(vec3(0.16, 0.72, 0.68), mix(vec3(0.42, 0.48, 0.92), uThemeTint, 0.45), 0.5 + 0.5 * sin(az * 3.0 + uTime * 0.1));
      col += auroraCol * aMask * 0.42;
    }

    // Soft winter snow clouds in upper sky during day / dawn / sunset
    if (y > 0.06 && uNight < 0.85) {
      float c1 = sin(az * 4.0 + uTime * 0.03) * cos(y * 12.0 - az * 2.0);
      float c2 = sin(az * 9.0 - uTime * 0.02) * sin(y * 18.0 + az * 3.0);
      float cloud = smoothstep(0.28, 0.85, c1 * 0.6 + c2 * 0.4) * smoothstep(0.06, 0.24, y) * smoothstep(0.68, 0.25, y);
      vec3 cloudCol = mix(horizon * 1.12, uSunColor * 1.05, 0.38);
      col = mix(col, cloudCol, cloud * (1.0 - uNight) * 0.28);
    }

    // Far jagged snow-capped alpine mountains
    float farH = farMountain(az);
    if (y < farH) {
      float ridgeDist = clamp((farH - y) / 0.12, 0.0, 1.0);
      vec3 peakSnow = mix(horizon * 0.95, vec3(0.86, 0.92, 0.98), 0.32 * (1.0 - uNight));
      vec3 valleyDark = mix(uGroundTint * 0.75, uZenith * 1.25, 0.5);
      vec3 farCol = mix(peakSnow, valleyDark, pow(ridgeDist, 0.65));
      // Subtle sun/moon rim highlight on peak crest
      farCol += uSunColor * exp(-ridgeDist * 14.0) * 0.14 * uSunGlow;
      float edgeAA = smoothstep(farH, farH - 0.004, y);
      col = mix(col, farCol, edgeAA);
    }

    // Near mountain foothills
    float nearH = nearMountain(az);
    if (y < nearH) {
      float ridgeDist = clamp((nearH - y) / 0.09, 0.0, 1.0);
      vec3 nearTop = mix(uGroundTint * 0.95, horizon * 0.65, 0.45);
      vec3 nearBot = uGroundTint * 0.55;
      vec3 nearCol = mix(nearTop, nearBot, ridgeDist);
      float edgeAA = smoothstep(nearH, nearH - 0.0035, y);
      col = mix(col, nearCol, edgeAA);
    }

    // Warm distant valley village twinkle lights (turn on automatically at dusk/night)
    if (uLantern > 0.15 && y > -0.025 && y < 0.018) {
      float cell = floor(az * 55.0);
      float h1 = fract(sin(cell * 127.1) * 43758.5453);
      if (h1 > 0.76) {
        float localX = fract(az * 55.0) - 0.5;
        float localY = (y - (-0.008 + fract(h1 * 17.3) * 0.018)) * 45.0;
        float d = length(vec2(localX, localY));
        float twinkle = 0.75 + 0.25 * sin(uTime * 2.5 + h1 * 40.0);
        float lamp = exp(-d * d * 24.0) * twinkle * uLantern;
        col += vec3(1.0, 0.82, 0.48) * lamp * 0.95;
      }
    }

    // Lower hemisphere blends cleanly into snowy ground horizon
    if (y < -0.02) {
      float gT = smoothstep(-0.02, -0.25, y);
      col = mix(col, uGroundTint * 0.72, gT);
    }

    gl_FragColor = vec4(col, 1.0);
  }
`;

const CRYSTAL_SNOW_VERTEX = /* glsl */ `
  attribute float aSpeed;
  attribute float aPhase;
  attribute float aSize;
  attribute float aSpin;

  uniform float uTime;
  uniform float uPixelRatio;

  varying float vAlpha;
  varying float vAngle;

  void main() {
    vec3 pos = position;
    float fall = mod(pos.y - uTime * aSpeed + 20.0, 38.0) - 10.0;
    pos.y = fall;

    // Swirling 3D winter wind gusts (curved organic drift, not rigid vertical drops!)
    float gust = sin(uTime * 0.45 + pos.y * 0.16 + aPhase) * 1.45;
    pos.x += gust + cos(uTime * 0.8 + aPhase * 1.7) * 0.55;
    pos.z += cos(uTime * 0.4 + pos.y * 0.14 + aPhase * 1.3) * 1.35;

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPos;

    float groundFade = smoothstep(-7.5, -4.5, fall);
    float topFade = smoothstep(28.0, 21.0, fall);
    vAlpha = groundFade * topFade * (0.52 + 0.35 * sin(uTime * 1.6 + aPhase));
    vAngle = uTime * aSpin + aPhase;

    gl_PointSize = aSize * uPixelRatio * (260.0 / max(-mvPos.z, 1.5));
  }
`;

const CRYSTAL_SNOW_FRAGMENT = /* glsl */ `
  uniform sampler2D uMap;
  uniform vec3 uColor;
  varying float vAlpha;
  varying float vAngle;

  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float cs = cos(vAngle);
    float sn = sin(vAngle);
    vec2 ruv = mat2(cs, -sn, sn, cs) * uv + 0.5;
    vec4 tex = texture2D(uMap, ruv);
    if (tex.a < 0.04) discard;
    gl_FragColor = vec4(uColor * tex.rgb, tex.a * vAlpha);
  }
`;

const SWIRL_SNOW_VERTEX = /* glsl */ `
  attribute float aSpeed;
  attribute float aPhase;
  attribute float aSize;

  uniform float uTime;
  uniform float uPixelRatio;

  varying float vAlpha;

  void main() {
    vec3 pos = position;
    float fall = mod(pos.y - uTime * aSpeed + 18.0, 34.0) - 9.0;
    pos.y = fall;
    pos.x += sin(uTime * 0.55 + aPhase + fall * 0.12) * 1.15;
    pos.z += cos(uTime * 0.48 + aPhase * 1.4 + fall * 0.11) * 1.15;

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPos;

    float edgeFade = smoothstep(-8.0, -5.0, fall) * smoothstep(25.0, 19.0, fall);
    vAlpha = edgeFade * (0.38 + 0.44 * sin(uTime * 1.9 + aPhase));
    gl_PointSize = aSize * uPixelRatio * (205.0 / max(-mvPos.z, 1.5));
  }
`;

const SWIRL_SNOW_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  varying float vAlpha;

  void main() {
    float d = length(gl_PointCoord - 0.5);
    if (d > 0.5) discard;
    float soft = smoothstep(0.5, 0.1, d);
    gl_FragColor = vec4(uColor, soft * vAlpha);
  }
`;

const SKY_STARS_VERTEX = /* glsl */ `
  attribute float aSize;
  attribute float aPhase;
  attribute vec3 aColor;

  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uNight;

  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPos;

    float twinkle = 0.56 + 0.44 * sin(uTime * (1.2 + aPhase * 0.45) + aPhase * 12.56);
    vColor = aColor;
    vAlpha = twinkle * uNight * 0.95;
    gl_PointSize = aSize * uPixelRatio * (0.85 + 0.25 * twinkle);
  }
`;

const SKY_STARS_FRAGMENT = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    if (vAlpha < 0.02) discard;
    float d = length(gl_PointCoord - 0.5);
    if (d > 0.5) discard;
    float core = exp(-d * d * 24.0);
    gl_FragColor = vec4(vColor, core * vAlpha);
  }
`;

function createSnowflakeSpriteTexture(): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const half = size / 2;

  ctx.translate(half, half);
  ctx.strokeStyle = '#ffffff';
  ctx.lineCap = 'round';
  ctx.shadowColor = 'rgba(220, 240, 255, 0.9)';
  ctx.shadowBlur = 8;

  for (let i = 0; i < 6; i++) {
    ctx.rotate(Math.PI / 3);
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -46);
    ctx.stroke();

    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(0, -18);
    ctx.lineTo(-11, -28);
    ctx.moveTo(0, -18);
    ctx.lineTo(11, -28);

    ctx.moveTo(0, -32);
    ctx.lineTo(-10, -40);
    ctx.moveTo(0, -32);
    ctx.lineTo(10, -40);
    ctx.stroke();
  }

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(0, 0, 6, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createWarmGlowSpriteTexture(): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const half = size / 2;
  const g = ctx.createRadialGradient(half, half, 2, half, half, half);
  g.addColorStop(0, 'rgba(255, 244, 210, 1)');
  g.addColorStop(0.28, 'rgba(255, 210, 130, 0.55)');
  g.addColorStop(0.65, 'rgba(255, 175, 85, 0.14)');
  g.addColorStop(1, 'rgba(255, 160, 60, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function terrainHeightAt(x: number, z: number): number {
  const r = Math.hypot(x, z);
  // Keep inner clearing smoothly flat around the Christmas tree & gifts
  const clearingFlat = THREE.MathUtils.smoothstep(r, 9.2, 22.0);
  const hills =
    Math.sin(x * 0.085) * Math.cos(z * 0.085) * 2.1 +
    Math.sin(x * 0.19 + 1.2) * Math.sin(z * 0.16 - 0.5) * 0.85 +
    Math.max(0, (r - 24) * 0.08);
  return -6.28 + clearingFlat * (hills + 0.55);
}

export function buildSnowWonderland(
  scene: THREE.Scene,
  rootGroup: THREE.Group,
  isMobile: boolean,
  pixelRatio: number
): SnowWorldHandles {
  // 1. Dynamic GLSL Sky Dome (changes smoothly with time of day + theme)
  const skyDomeMat = new THREE.ShaderMaterial({
    vertexShader: SKY_DOME_VERTEX,
    fragmentShader: SKY_DOME_FRAGMENT,
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uZenith: { value: new THREE.Color('#030816') },
      uHorizon: { value: new THREE.Color('#10203a') },
      uGroundTint: { value: new THREE.Color('#1b2c44') },
      uThemeTint: { value: new THREE.Color('#9fb6bf') },
      uSunDir: { value: new THREE.Vector3(0.4, 0.4, -0.8).normalize() },
      uSunColor: { value: new THREE.Color('#fff5dc') },
      uSunGlow: { value: 0.4 },
      uNight: { value: 1.0 },
      uAurora: { value: 0.9 },
      uLantern: { value: 1.0 },
      uTime: { value: 0 }
    }
  });
  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(94, 64, 32), skyDomeMat);
  skyDome.renderOrder = -12;
  scene.add(skyDome);

  // 2. Crisp Real-Time 3D GLSL Twinkling Starfield (fades out gracefully during daylight!)
  const starCount = isMobile ? 1400 : 2500;
  const starPos = new Float32Array(starCount * 3);
  const starSizes = new Float32Array(starCount);
  const starPhases = new Float32Array(starCount);
  const starColors = new Float32Array(starCount * 3);
  const starPalette = [
    new THREE.Color('#fffdf5'),
    new THREE.Color('#d8ecff'),
    new THREE.Color('#ffe5b8'),
    new THREE.Color('#e2f0ff')
  ];
  for (let i = 0; i < starCount; i++) {
    const theta = Math.random() * Math.PI * 2;
    const cosPhi = 0.08 + Math.pow(Math.random(), 0.72) * 0.92;
    const sinPhi = Math.sqrt(Math.max(0, 1 - cosPhi * cosPhi));
    const r = 82;
    starPos[i * 3] = r * sinPhi * Math.cos(theta);
    starPos[i * 3 + 1] = r * cosPhi - 2.0;
    starPos[i * 3 + 2] = r * sinPhi * Math.sin(theta);
    starSizes[i] = Math.random() < 0.88 ? 1.4 + Math.random() * 1.4 : 2.8 + Math.random() * 1.8;
    starPhases[i] = Math.random() * Math.PI * 2;
    const c = starPalette[i % starPalette.length];
    starColors[i * 3] = c.r;
    starColors[i * 3 + 1] = c.g;
    starColors[i * 3 + 2] = c.b;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  starGeo.setAttribute('aSize', new THREE.BufferAttribute(starSizes, 1));
  starGeo.setAttribute('aPhase', new THREE.BufferAttribute(starPhases, 1));
  starGeo.setAttribute('aColor', new THREE.BufferAttribute(starColors, 3));

  const skyStarsMat = new THREE.ShaderMaterial({
    vertexShader: SKY_STARS_VERTEX,
    fragmentShader: SKY_STARS_FRAGMENT,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: pixelRatio },
      uNight: { value: 1.0 }
    }
  });
  const skyStars = new THREE.Points(starGeo, skyStarsMat);
  skyStars.frustumCulled = false;
  skyStars.renderOrder = -9;
  scene.add(skyStars);

  // 3. Sculpted 3D Undulating Snow Ground Terrain (surrounds the clearing with soft snowy hills)
  const worldGroup = new THREE.Group();
  rootGroup.add(worldGroup);

  const terrainGeo = new THREE.PlaneGeometry(148, 148, 84, 84);
  terrainGeo.rotateX(-Math.PI / 2);
  const posAttr = terrainGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    posAttr.setY(i, terrainHeightAt(x, z));
  }
  terrainGeo.computeVertexNormals();

  const snowTerrainMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#dce9f5'),
    roughness: 0.82,
    metalness: 0.04,
    envMapIntensity: 0.22
  });
  const terrainMesh = new THREE.Mesh(terrainGeo, snowTerrainMat);
  worldGroup.add(terrainMesh);

  // 4. Surrounding 3D Snow-Laden Pine Forest Ring (Instanced for silky 60 FPS!)
  const pineCount = isMobile ? 42 : 66;
  const trunkGeo = new THREE.CylinderGeometry(0.18, 0.28, 1.4, 7);
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#3b281c', roughness: 0.9 });
  const tierBottomGeo = new THREE.ConeGeometry(1.58, 2.7, 10);
  const tierMidGeo = new THREE.ConeGeometry(1.22, 2.4, 10);
  const tierTopGeo = new THREE.ConeGeometry(0.84, 2.1, 10);
  // Snug snow cap hugging the top apex seamlessly
  const snowCapGeo = new THREE.ConeGeometry(0.46, 1.05, 10);

  const pineMat = new THREE.MeshStandardMaterial({ color: '#173f31', roughness: 0.88, metalness: 0.02, envMapIntensity: 0.3 });
  const snowCapMat = new THREE.MeshStandardMaterial({ color: '#dce8f5', roughness: 0.76, metalness: 0.04, envMapIntensity: 0.28 });

  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, pineCount);
  const bottomCones = new THREE.InstancedMesh(tierBottomGeo, pineMat, pineCount);
  const midCones = new THREE.InstancedMesh(tierMidGeo, pineMat, pineCount);
  const topCones = new THREE.InstancedMesh(tierTopGeo, pineMat, pineCount);
  const snowCaps = new THREE.InstancedMesh(snowCapGeo, snowCapMat, pineCount);

  const dummy = new THREE.Object3D();
  let seed = 20260919;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < pineCount; i++) {
    const angle = (i / pineCount) * Math.PI * 2 + (rand() - 0.5) * 0.24;
    // Leave a cozy scenic sightline around the wooden cabin
    const ring = i % 3;
    const dist = ring === 0 ? 15.5 + rand() * 6 : ring === 1 ? 23 + rand() * 11 : 35 + rand() * 14;
    const px = Math.cos(angle) * dist;
    const pz = Math.sin(angle) * dist;
    const py = terrainHeightAt(px, pz);
    const sc = 0.85 + rand() * 1.15;
    const tiltX = (rand() - 0.5) * 0.06;
    const tiltZ = (rand() - 0.5) * 0.06;
    const rotY = rand() * Math.PI * 2;

    dummy.position.set(px, py + 0.65 * sc, pz);
    dummy.rotation.set(tiltX, rotY, tiltZ);
    dummy.scale.setScalar(sc);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);

    dummy.position.set(px, py + 2.35 * sc, pz);
    dummy.updateMatrix();
    bottomCones.setMatrixAt(i, dummy.matrix);

    dummy.position.set(px, py + 3.85 * sc, pz);
    dummy.updateMatrix();
    midCones.setMatrixAt(i, dummy.matrix);

    dummy.position.set(px, py + 5.15 * sc, pz);
    dummy.updateMatrix();
    topCones.setMatrixAt(i, dummy.matrix);

    dummy.position.set(px, py + 5.7 * sc, pz);
    dummy.updateMatrix();
    snowCaps.setMatrixAt(i, dummy.matrix);
  }
  worldGroup.add(trunks, bottomCones, midCones, topCones, snowCaps);

  // 5. Cozy Wrapped 3D Gift Boxes clustered warmly under the Christmas Tree
  const giftColors = ['#d93b4b', '#e8b64c', '#3c8c64', '#e07a9c', '#4a85c9', '#d9693b'];
  const ribbonGoldMat = new THREE.MeshStandardMaterial({ color: '#f5d47a', metalness: 0.78, roughness: 0.24 });
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2 + (rand() - 0.5) * 0.28;
    const r = 2.0 + rand() * 2.9;
    const gw = 0.58 + rand() * 0.52;
    const gh = 0.48 + rand() * 0.55;
    const gd = 0.58 + rand() * 0.52;

    const gGroup = new THREE.Group();
    const boxMat = new THREE.MeshStandardMaterial({
      color: giftColors[i % giftColors.length],
      roughness: 0.42,
      metalness: 0.14
    });
    gGroup.add(new THREE.Mesh(new THREE.BoxGeometry(gw, gh, gd), boxMat));
    gGroup.add(new THREE.Mesh(new THREE.BoxGeometry(gw + 0.03, gh + 0.03, 0.09), ribbonGoldMat));
    gGroup.add(new THREE.Mesh(new THREE.BoxGeometry(0.09, gh + 0.03, gd + 0.03), ribbonGoldMat));

    gGroup.position.set(Math.cos(a) * r, -6.28 + gh * 0.5, Math.sin(a) * r);
    gGroup.rotation.y = rand() * Math.PI;
    worldGroup.add(gGroup);
  }

  // 6. Two Adorable 3D Snowmen near the Clearing Edge
  const snowmanSnowMat = new THREE.MeshStandardMaterial({ color: '#f4f8fc', roughness: 0.6 });
  const coalMat = new THREE.MeshStandardMaterial({ color: '#1f252e', roughness: 0.5 });
  const carrotMat = new THREE.MeshStandardMaterial({ color: '#f27f30', roughness: 0.5 });
  const scarfRedMat = new THREE.MeshStandardMaterial({ color: '#d9414e', roughness: 0.7 });
  const scarfBlueMat = new THREE.MeshStandardMaterial({ color: '#4589c9', roughness: 0.7 });

  const createSnowman = (x: number, z: number, facingAngle: number, scale: number, scarfMat: THREE.Material) => {
    const sm = new THREE.Group();
    const baseY = terrainHeightAt(x, z);

    const b1 = new THREE.Mesh(new THREE.SphereGeometry(0.68, 18, 14), snowmanSnowMat);
    b1.position.y = 0.58;
    const b2 = new THREE.Mesh(new THREE.SphereGeometry(0.49, 18, 14), snowmanSnowMat);
    b2.position.y = 1.48;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.36, 18, 14), snowmanSnowMat);
    head.position.y = 2.18;
    sm.add(b1, b2, head);

    // Scarf ring
    const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.09, 10, 20), scarfMat);
    scarf.rotation.x = Math.PI / 2;
    scarf.position.y = 1.88;
    sm.add(scarf);

    // Top hat
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.06, 16), coalMat);
    brim.position.y = 2.5;
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.36, 16), coalMat);
    crown.position.y = 2.7;
    sm.add(brim, crown);

    // Carrot nose & eyes
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.26, 10), carrotMat);
    nose.rotation.x = Math.PI / 2;
    nose.position.set(0, 2.18, 0.42);
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), coalMat);
    eyeL.position.set(-0.12, 2.26, 0.32);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.12;
    sm.add(nose, eyeL, eyeR);

    sm.position.set(x, baseY, z);
    sm.rotation.y = facingAngle;
    sm.scale.setScalar(scale);
    worldGroup.add(sm);
    return sm;
  };

  const snowmanA = createSnowman(6.6, 4.8, -2.3, 1.05, scarfRedMat);
  const snowmanB = createSnowman(7.7, 3.6, -2.1, 0.78, scarfBlueMat);

  // 7. Six Vintage Glowing Snowy Street Lamps ringing the clearing
  const warmGlowTex = createWarmGlowSpriteTexture();
  const ironMat = new THREE.MeshStandardMaterial({ color: '#222830', metalness: 0.72, roughness: 0.38 });
  const lampBulbMat = new THREE.MeshStandardMaterial({
    color: '#fff2cc',
    emissive: '#ffbe55',
    emissiveIntensity: 1.4,
    roughness: 0.2
  });
  const lampHalos: THREE.SpriteMaterial[] = [];

  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.38;
    const r = 11.4;
    const lx = Math.cos(a) * r;
    const lz = Math.sin(a) * r;
    const ly = terrainHeightAt(lx, lz);

    const lamp = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.11, 4.2, 8), ironMat);
    pole.position.y = 2.1;
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.26, 6), ironMat);
    cap.position.y = 4.52;
    const snowRoof = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.14, 6), snowCapMat);
    snowRoof.position.y = 4.62;
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), lampBulbMat);
    bulb.position.y = 4.22;

    const haloMat = new THREE.SpriteMaterial({
      map: warmGlowTex,
      color: '#ffcf78',
      transparent: true,
      opacity: 0.75,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    lampHalos.push(haloMat);
    const halo = new THREE.Sprite(haloMat);
    halo.position.y = 4.22;
    halo.scale.set(2.9, 2.9, 1);

    lamp.add(pole, cap, snowRoof, bulb, halo);
    lamp.position.set(lx, ly, lz);
    worldGroup.add(lamp);
  }

  // 8. Cozy Wooden Alpine Cabin nestled at the edge of the snowy pines
  const cabin = new THREE.Group();
  const cx = -18.5;
  const cz = -16.5;
  const cy = terrainHeightAt(cx, cz);

  const woodMat = new THREE.MeshStandardMaterial({ color: '#5c3c28', roughness: 0.88 });
  const cabinWinMat = new THREE.MeshStandardMaterial({
    color: '#ffe8a8',
    emissive: '#ffb84d',
    emissiveIntensity: 1.5,
    roughness: 0.2
  });
  const body = new THREE.Mesh(new THREE.BoxGeometry(5.2, 3.2, 4.2), woodMat);
  body.position.y = 1.6;
  const roof = new THREE.Mesh(new THREE.ConeGeometry(4.1, 2.3, 4), snowCapMat);
  roof.rotation.y = Math.PI / 4;
  roof.position.y = 4.25;
  const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.8, 0.7), ironMat);
  chimney.position.set(1.4, 4.6, -0.6);

  const win1 = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.95), cabinWinMat);
  win1.position.set(-1.1, 1.75, 2.12);
  const win2 = win1.clone();
  win2.position.x = 1.1;

  const cabinGlowMat = new THREE.SpriteMaterial({
    map: warmGlowTex,
    color: '#ffc66e',
    transparent: true,
    opacity: 0.65,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  lampHalos.push(cabinGlowMat);
  const cabinGlow = new THREE.Sprite(cabinGlowMat);
  cabinGlow.position.set(0, 1.8, 2.6);
  cabinGlow.scale.set(6.5, 4.2, 1);

  cabin.add(body, roof, chimney, win1, win2, cabinGlow);
  cabin.position.set(cx, cy, cz);
  cabin.rotation.y = 0.72;
  worldGroup.add(cabin);

  // 9. Rich Multi-Layer 3D Snowfall (Crystalline 6-pointed flakes + swirling bokeh snow + sparkling ground snow-mist)
  const crystalCount = isMobile ? 240 : 440;
  const cPos = new Float32Array(crystalCount * 3);
  const cSpeed = new Float32Array(crystalCount);
  const cPhase = new Float32Array(crystalCount);
  const cSize = new Float32Array(crystalCount);
  const cSpin = new Float32Array(crystalCount);

  for (let i = 0; i < crystalCount; i++) {
    cPos[i * 3] = (Math.random() - 0.5) * 48;
    cPos[i * 3 + 1] = Math.random() * 36 - 8;
    cPos[i * 3 + 2] = (Math.random() - 0.5) * 48;
    cSpeed[i] = 0.85 + Math.random() * 1.45;
    cPhase[i] = Math.random() * Math.PI * 2;
    cSize[i] = 0.42 + Math.random() * 0.48;
    cSpin[i] = (Math.random() - 0.5) * 1.6;
  }

  const crystalGeo = new THREE.BufferGeometry();
  crystalGeo.setAttribute('position', new THREE.BufferAttribute(cPos, 3));
  crystalGeo.setAttribute('aSpeed', new THREE.BufferAttribute(cSpeed, 1));
  crystalGeo.setAttribute('aPhase', new THREE.BufferAttribute(cPhase, 1));
  crystalGeo.setAttribute('aSize', new THREE.BufferAttribute(cSize, 1));
  crystalGeo.setAttribute('aSpin', new THREE.BufferAttribute(cSpin, 1));

  const crystalSnowMat = new THREE.ShaderMaterial({
    vertexShader: CRYSTAL_SNOW_VERTEX,
    fragmentShader: CRYSTAL_SNOW_FRAGMENT,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uMap: { value: createSnowflakeSpriteTexture() },
      uTime: { value: 0 },
      uPixelRatio: { value: pixelRatio },
      uColor: { value: new THREE.Color('#eef7ff') }
    }
  });
  const crystalSnow = new THREE.Points(crystalGeo, crystalSnowMat);
  crystalSnow.frustumCulled = false;
  scene.add(crystalSnow);

  // Layer 2: Abundant swirling fluffy snowflakes filling the whole 3D winter space
  const swirlCount = isMobile ? 850 : 1650;
  const sPos = new Float32Array(swirlCount * 3);
  const sSpeed = new Float32Array(swirlCount);
  const sPhase = new Float32Array(swirlCount);
  const sSize = new Float32Array(swirlCount);
  for (let i = 0; i < swirlCount; i++) {
    sPos[i * 3] = (Math.random() - 0.5) * 62;
    sPos[i * 3 + 1] = Math.random() * 34 - 8;
    sPos[i * 3 + 2] = (Math.random() - 0.5) * 62;
    sSpeed[i] = 0.65 + Math.random() * 1.55;
    sPhase[i] = Math.random() * Math.PI * 2;
    sSize[i] = 0.14 + Math.random() * 0.25;
  }
  const swirlGeo = new THREE.BufferGeometry();
  swirlGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
  swirlGeo.setAttribute('aSpeed', new THREE.BufferAttribute(sSpeed, 1));
  swirlGeo.setAttribute('aPhase', new THREE.BufferAttribute(sPhase, 1));
  swirlGeo.setAttribute('aSize', new THREE.BufferAttribute(sSize, 1));

  const swirlSnowMat = new THREE.ShaderMaterial({
    vertexShader: SWIRL_SNOW_VERTEX,
    fragmentShader: SWIRL_SNOW_FRAGMENT,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: pixelRatio },
      uColor: { value: new THREE.Color('#f0f7ff') }
    }
  });
  const swirlSnow = new THREE.Points(swirlGeo, swirlSnowMat);
  swirlSnow.frustumCulled = false;
  scene.add(swirlSnow);

  const daySnowCol = new THREE.Color('#e6f0fa');
  const nightSnowCol = new THREE.Color('#273a57');
  const tmpSnowCol = new THREE.Color();
  const dayPineSnowCol = new THREE.Color('#eef5fc');
  const nightPineSnowCol = new THREE.Color('#51688a');

  return {
    update(elapsed, _dt, sky, themeTint, scatter, pr) {
      skyDomeMat.uniforms.uTime.value = elapsed;
      skyDomeMat.uniforms.uZenith.value.copy(sky.zenith);
      skyDomeMat.uniforms.uHorizon.value.copy(sky.horizon);
      skyDomeMat.uniforms.uGroundTint.value.copy(sky.groundTint);
      skyDomeMat.uniforms.uThemeTint.value.copy(themeTint);
      skyDomeMat.uniforms.uSunDir.value.copy(sky.sunDir);
      skyDomeMat.uniforms.uSunColor.value.copy(sky.sunColor);
      skyDomeMat.uniforms.uSunGlow.value = sky.sunGlowStrength;
      skyDomeMat.uniforms.uNight.value = sky.nightFactor;
      skyDomeMat.uniforms.uAurora.value = sky.auroraStrength;
      skyDomeMat.uniforms.uLantern.value = sky.lanternGlow;

      skyStarsMat.uniforms.uTime.value = elapsed;
      skyStarsMat.uniforms.uNight.value = sky.nightFactor;
      skyStarsMat.uniforms.uPixelRatio.value = pr;

      crystalSnowMat.uniforms.uTime.value = elapsed;
      crystalSnowMat.uniforms.uPixelRatio.value = pr;
      swirlSnowMat.uniforms.uTime.value = elapsed;
      swirlSnowMat.uniforms.uPixelRatio.value = pr;

      // Adapt snowy ground & pine snow-cap reflectance smoothly between sunlit day and moonlit night
      tmpSnowCol.copy(daySnowCol).lerp(nightSnowCol, sky.nightFactor * 0.88);
      snowTerrainMat.color.copy(tmpSnowCol);
      snowCapMat.color.copy(dayPineSnowCol).lerp(nightPineSnowCol, sky.nightFactor * 0.78);

      // Street lamps & cabin windows glow warmly as dusk & night fall
      lampBulbMat.emissiveIntensity = 0.25 + sky.lanternGlow * 1.45;
      cabinWinMat.emissiveIntensity = 0.2 + sky.lanternGlow * 1.55;
      for (const h of lampHalos) {
        h.opacity = sky.lanternGlow * 0.68;
      }

      // Cute subtle breathing sway on the two snowmen
      snowmanA.rotation.z = Math.sin(elapsed * 1.5) * 0.035;
      snowmanB.rotation.z = Math.cos(elapsed * 1.8 + 1.0) * 0.04;

      // Gently lower surrounding forest ground slightly when in full Nebula mode so photos shine cleanly
      worldGroup.position.y = -scatter * 2.4;
    },
    setPixelRatio(pr) {
      skyStarsMat.uniforms.uPixelRatio.value = pr;
      crystalSnowMat.uniforms.uPixelRatio.value = pr;
      swirlSnowMat.uniforms.uPixelRatio.value = pr;
    }
  };
}
