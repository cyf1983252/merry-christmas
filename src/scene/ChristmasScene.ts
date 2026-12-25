import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { THEMES, type ThemeId, type ThemePalette } from '../themes';
import { createCuteBackCardTexture, type LoadedPhoto } from '../photoLoader';
import { DynamicSkyClock, getTimeModeLabel, type TimeMode } from './SkySystem';
import { buildSnowWonderland, type SnowWorldHandles } from './SnowWorldBuilder';

export type SceneMode = 'tree' | 'scatter';

export interface SceneCallbacks {
  onFocusChange: (index: number | null, total: number, caption: string) => void;
  onModeChange: (mode: SceneMode) => void;
  onTimeLabelChange?: (label: string) => void;
}

interface OrnamentDatum {
  treePos: THREE.Vector3;
  scatterPos: THREE.Vector3;
  scale: number;
  phase: number;
  rotSpeed: number;
  colorIndex: number;
}

interface PolaroidCard {
  group: THREE.Group;
  frontMesh: THREE.Mesh;
  rimMaterial: THREE.MeshStandardMaterial;
  treePos: THREE.Vector3;
  treeRot: THREE.Euler;
  scatterPos: THREE.Vector3;
  scatterRot: THREE.Euler;
  phase: number;
  photo: LoadedPhoto;
  index: number;
}

const FOLIAGE_VERTEX = /* glsl */ `
  attribute vec3 aScatterPos;
  attribute float aSize;
  attribute float aSeed;
  attribute float aMix;

  uniform float uTime;
  uniform float uScatter;
  uniform float uPixelRatio;
  uniform vec3 uColorPrimary;
  uniform vec3 uColorSecondary;
  uniform vec3 uColorSparkle;

  varying vec3 vColor;
  varying float vAlpha;
  varying float vSparkle;

  void main() {
    float s = smoothstep(0.0, 1.0, uScatter);
    vec3 pos = mix(position, aScatterPos, s);

    float swirl = s * (1.0 - s) * 2.5;
    float cs = cos(swirl + aSeed * 0.5);
    float sn = sin(swirl + aSeed * 0.5);
    pos.xz = mat2(cs, -sn, sn, cs) * pos.xz;

    float breathe = sin(uTime * 1.4 + aSeed * 6.2831) * (0.04 + s * 0.2);
    pos.y += breathe;
    pos.x += cos(uTime * 0.9 + aSeed * 12.0) * (0.02 + s * 0.13);

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPos;

    float twinkle = 0.65 + 0.35 * sin(uTime * (2.2 + aSeed * 2.5) + aSeed * 31.4);
    float sparkleFlag = step(0.88, aMix);
    vec3 baseCol = mix(uColorPrimary, uColorSecondary, aMix);
    float apexFade = 1.0 - smoothstep(4.0, 7.2, position.y) * 0.45 * (1.0 - s);
    vColor = mix(baseCol * 0.92, uColorSparkle * 1.2, sparkleFlag * (0.55 + 0.45 * twinkle)) * apexFade;
    vSparkle = sparkleFlag;
    vAlpha = mix(0.75, 0.96, sparkleFlag) * (0.8 + 0.2 * twinkle) * apexFade;

    float sizeScale = mix(0.92, 1.18, s) * (0.86 + 0.26 * twinkle);
    gl_PointSize = aSize * sizeScale * uPixelRatio * (215.0 / max(-mvPos.z, 1.0));
  }
`;

const FOLIAGE_FRAGMENT = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  varying float vSparkle;

  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float d = length(uv);
    if (d > 0.5) discard;

    float core = smoothstep(0.5, 0.12, d);
    float hot = exp(-d * d * mix(22.0, 34.0, vSparkle));
    vec3 col = vColor * (0.68 + hot * 0.85);
    float alpha = core * vAlpha;

    gl_FragColor = vec4(col, alpha);
  }
`;

const RIBBON_VERTEX = /* glsl */ `
  attribute vec3 aScatterPos;
  attribute float aProgress;
  attribute float aSize;

  uniform float uTime;
  uniform float uScatter;
  uniform float uPixelRatio;
  uniform vec3 uColorA;
  uniform vec3 uColorB;

  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    float s = smoothstep(0.0, 1.0, uScatter);
    vec3 pos = mix(position, aScatterPos, s);

    float wave = sin(aProgress * 28.0 - uTime * 3.4) * 0.5 + 0.5;
    pos.y += sin(uTime * 1.6 + aProgress * 18.0) * 0.035;

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPos;

    vColor = mix(uColorA, uColorB, wave) * (1.05 + wave * 0.55);
    vAlpha = 0.62 + 0.36 * wave;
    gl_PointSize = aSize * (0.78 + 0.42 * wave) * uPixelRatio * (225.0 / max(-mvPos.z, 1.0));
  }
`;

const RIBBON_FRAGMENT = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    float d = length(gl_PointCoord - 0.5);
    if (d > 0.5) discard;
    float glow = exp(-d * d * 24.0);
    gl_FragColor = vec4(vColor * glow * 1.25, glow * vAlpha);
  }
`;

const DUST_VERTEX = /* glsl */ `
  attribute float aSpeed;
  attribute float aPhase;
  attribute float aSize;

  uniform float uTime;
  uniform float uPixelRatio;

  varying float vAlpha;

  void main() {
    vec3 pos = position;
    float rise = mod(pos.y + uTime * aSpeed + 14.0, 26.0) - 8.0;
    pos.y = rise;
    pos.x += sin(uTime * 0.65 + aPhase) * 0.75;
    pos.z += cos(uTime * 0.55 + aPhase * 1.3) * 0.75;

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPos;

    float edgeFade = smoothstep(-8.0, -4.0, rise) * smoothstep(18.0, 13.0, rise);
    vAlpha = edgeFade * (0.35 + 0.45 * sin(uTime * 2.0 + aPhase));
    gl_PointSize = aSize * uPixelRatio * (195.0 / max(-mvPos.z, 1.0));
  }
`;

const DUST_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  varying float vAlpha;

  void main() {
    float d = length(gl_PointCoord - 0.5);
    if (d > 0.5) discard;
    float soft = smoothstep(0.5, 0.14, d);
    gl_FragColor = vec4(uColor, soft * vAlpha);
  }
`;

const GROUND_GLOW_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const GROUND_GLOW_FRAGMENT = /* glsl */ `
  uniform vec3 uGlowColor;
  uniform float uTime;
  uniform float uOpacity;
  varying vec2 vUv;

  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float r = length(p);
    if (r > 1.0) discard;

    float corePool = exp(-r * r * 11.0) * 0.46;
    float midGlow = exp(-r * r * 3.4) * 0.14;
    float ring1 = smoothstep(0.016, 0.0, abs(r - 0.34)) * 0.16;
    float pulse = 0.88 + 0.12 * sin(uTime * 1.5 - r * 9.0);

    float edgeFade = smoothstep(1.0, 0.3, r);
    float alpha = (corePool + midGlow + ring1 * pulse) * edgeFade * uOpacity;
    gl_FragColor = vec4(uGlowColor, alpha);
  }
`;

function createStarHaloTexture(): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const half = size / 2;

  const grad = ctx.createRadialGradient(half, half, 2, half, half, half);
  grad.addColorStop(0, 'rgba(255,252,240,0.92)');
  grad.addColorStop(0.18, 'rgba(255,234,178,0.52)');
  grad.addColorStop(0.48, 'rgba(255,212,128,0.12)');
  grad.addColorStop(1, 'rgba(255,212,128,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  ctx.save();
  ctx.translate(half, half);
  for (let i = 0; i < 2; i++) {
    const rg = ctx.createLinearGradient(-half, 0, half, 0);
    rg.addColorStop(0, 'rgba(255,255,255,0)');
    rg.addColorStop(0.5, 'rgba(255,250,235,0.55)');
    rg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(-half, -1.6, size, 3.2);
    ctx.rotate(Math.PI / 2);
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class ChristmasScene {
  private container: HTMLElement;
  private callbacks: SceneCallbacks;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private composer: EffectComposer;
  private bloomPass: UnrealBloomPass;
  private rootGroup: THREE.Group;

  private isMobile: boolean;
  private pixelRatio: number;
  private clock = new THREE.Clock();
  private rafId = 0;

  // Lights
  private ambientLight: THREE.AmbientLight;
  private keyLight: THREE.DirectionalLight;
  private rimLight: THREE.PointLight;
  private starLight: THREE.PointLight;

  // Dynamic Day-Night Sky & Rich 3D Snowy Wonderland
  private skyClock = new DynamicSkyClock();
  private snowWorld: SnowWorldHandles;
  private groundGlowMat!: THREE.ShaderMaterial;
  private lastEmittedTimeLabel = '';

  // Tree components
  private foliageMat!: THREE.ShaderMaterial;
  private ribbonMat!: THREE.ShaderMaterial;
  private dustMat!: THREE.ShaderMaterial;
  private baubleMesh!: THREE.InstancedMesh;
  private crystalMesh!: THREE.InstancedMesh;
  private baubleData: OrnamentDatum[] = [];
  private crystalData: OrnamentDatum[] = [];
  private starGroup!: THREE.Group;
  private starMeshMat!: THREE.MeshStandardMaterial;
  private starHaloMat!: THREE.SpriteMaterial;
  private polaroids: PolaroidCard[] = [];
  private polaroidFrontMeshes: THREE.Mesh[] = [];
  private polaroidGroup: THREE.Group;
  private polaroidBaseScale = 1.0;

  // State & smooth transitions
  private mode: SceneMode = 'scatter';
  private hasEntered = false;
  private scatterTarget = 1.0;
  private scatterCurrent = 1.0;
  private focusedIndex: number | null = null;

  // Theme interpolation
  private activeTheme: ThemePalette;
  private targetTheme: ThemePalette;
  private currentBackdropTint = new THREE.Color();
  private currentGroundGlow = new THREE.Color();
  private currentFoliagePrimary = new THREE.Color();
  private currentFoliageSecondary = new THREE.Color();
  private currentFoliageSparkle = new THREE.Color();
  private currentRibbonA = new THREE.Color();
  private currentRibbonB = new THREE.Color();
  private currentDust = new THREE.Color();
  private currentStar = new THREE.Color();
  private currentStarEmissive = new THREE.Color();
  private currentFrameRim = new THREE.Color();
  private themeLerp = 1;

  // Dynamic 3D Spatial Exploration Camera (orbit + pitch + pan/roam inside snowy clearing!)
  private orbitTheta = 0.35;
  private orbitPhi = 1.44;
  private orbitRadius = 19.6;
  private targetTheta = 0.35;
  private targetPhi = 1.44;
  private targetRadius = 19.6;
  private baseResponsiveRadius = 19.6;

  private panTarget = new THREE.Vector3(0, 0.7, 0);
  private panCurrent = new THREE.Vector3(0, 0.7, 0);
  private lastUserInteractionAt = -10;
  private pressedKeys = new Set<string>();
  private gestureSpinVelocity = 0;

  // Pointer & touch tracking
  private activePointers = new Map<number, { x: number; y: number }>();
  private isDragging = false;
  private isPanning = false;
  private dragMoved = 0;
  private lastPinchDist = 0;
  private lastMidPoint = { x: 0, y: 0 };
  private lastTapTime = 0;
  private raycaster = new THREE.Raycaster();

  // Scratch math objects
  private dummy = new THREE.Object3D();
  private tmpVecA = new THREE.Vector3();
  private tmpVecB = new THREE.Vector3();
  private tmpQuatA = new THREE.Quaternion();
  private tmpQuatB = new THREE.Quaternion();
  private tmpColor = new THREE.Color();

  constructor(container: HTMLElement, initialTheme: ThemeId, callbacks: SceneCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.isMobile = window.innerWidth < 768 || /Mobi|Android|iPhone/i.test(navigator.userAgent);
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, 2);

    this.activeTheme = THEMES[initialTheme];
    this.targetTheme = THEMES[initialTheme];

    // Renderer
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false
    });
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.02;
    container.appendChild(this.renderer.domElement);

    // Scene & Environment
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x0a1526, 0.0115);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = envTex;
    this.scene.environmentIntensity = 0.9;
    pmrem.dispose();

    // Camera
    this.camera = new THREE.PerspectiveCamera(
      44,
      container.clientWidth / container.clientHeight,
      0.1,
      240
    );

    // 4x Hardware MSAA HDR Post-Processing
    const rt = new THREE.WebGLRenderTarget(
      Math.max(1, Math.floor(container.clientWidth * this.pixelRatio)),
      Math.max(1, Math.floor(container.clientHeight * this.pixelRatio)),
      {
        type: THREE.HalfFloatType,
        samples: 4
      }
    );
    this.composer = new EffectComposer(this.renderer, rt);
    this.composer.setPixelRatio(this.pixelRatio);
    this.composer.setSize(container.clientWidth, container.clientHeight);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(container.clientWidth, container.clientHeight),
      this.activeTheme.bloomStrength,
      this.activeTheme.bloomRadius,
      this.activeTheme.bloomThreshold
    );
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());

    // Lights (dynamically modulated by time of day!)
    this.ambientLight = new THREE.AmbientLight('#466080', 0.95);
    this.scene.add(this.ambientLight);

    this.keyLight = new THREE.DirectionalLight('#ffe8bd', 2.0);
    this.keyLight.position.set(14, 22, 16);
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.PointLight(this.activeTheme.rimLight, 24, 38, 1.4);
    this.rimLight.position.set(-9, 3, -8);
    this.scene.add(this.rimLight);

    this.starLight = new THREE.PointLight(this.activeTheme.starEmissive, 15, 20, 1.6);
    this.starLight.position.set(0, 7.6, 0);
    this.scene.add(this.starLight);

    // Root container & polaroids
    this.rootGroup = new THREE.Group();
    this.rootGroup.position.y = 0.2;
    this.scene.add(this.rootGroup);

    this.polaroidGroup = new THREE.Group();
    this.rootGroup.add(this.polaroidGroup);

    this.initThemeColors(this.activeTheme);
    this.snowWorld = buildSnowWonderland(this.scene, this.rootGroup, this.isMobile, this.pixelRatio);
    this.buildTreeBaseGlow();
    this.buildFoliage();
    this.buildRibbon();
    this.buildOrnaments();
    this.buildCrownStar();
    this.buildMagicDust();
    this.updateResponsiveFraming(true);
    this.bindEvents();

    this.animate();
  }

  private initThemeColors(theme: ThemePalette) {
    this.currentBackdropTint.set(theme.backdropTint);
    this.currentGroundGlow.set(theme.groundGlow);
    this.currentFoliagePrimary.set(theme.foliagePrimary);
    this.currentFoliageSecondary.set(theme.foliageSecondary);
    this.currentFoliageSparkle.set(theme.foliageSparkle);
    this.currentRibbonA.set(theme.ribbonColorA);
    this.currentRibbonB.set(theme.ribbonColorB);
    this.currentDust.set(theme.dustColor);
    this.currentStar.set(theme.starColor);
    this.currentStarEmissive.set(theme.starEmissive);
    this.currentFrameRim.set(theme.frameRimColor);
  }

  private buildTreeBaseGlow() {
    const glowGeo = new THREE.CircleGeometry(13.5, 64);
    this.groundGlowMat = new THREE.ShaderMaterial({
      vertexShader: GROUND_GLOW_VERTEX,
      fragmentShader: GROUND_GLOW_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uGlowColor: { value: this.currentGroundGlow },
        uTime: { value: 0 },
        uOpacity: { value: 0.9 }
      }
    });
    const mesh = new THREE.Mesh(glowGeo, this.groundGlowMat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = -6.22;
    this.rootGroup.add(mesh);
  }

  private sampleTreePoint(uHeight: number, radiusScale = 1.0): THREE.Vector3 {
    const height = 13.4;
    const baseY = -6.1;
    const y = baseY + uHeight * height;

    const maxR = 4.65 * Math.pow(1 - uHeight, 0.92);
    const tierWave = 0.84 + 0.16 * Math.sin(uHeight * Math.PI * 13.0);
    const angle = Math.random() * Math.PI * 2;
    const radialShell = 0.25 + 0.75 * Math.pow(Math.random(), 0.42);
    const r = maxR * tierWave * radialShell * radiusScale;

    return new THREE.Vector3(Math.cos(angle) * r, y, Math.sin(angle) * r);
  }

  private sampleScatterPoint(minR = 5.5, maxR = 14.5): THREE.Vector3 {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    const r = minR + Math.pow(Math.random(), 0.75) * (maxR - minR);
    return new THREE.Vector3(
      r * Math.sin(phi) * Math.cos(theta),
      r * Math.cos(phi) * 0.75 + 0.8,
      r * Math.sin(phi) * Math.sin(theta)
    );
  }

  private buildFoliage() {
    const count = this.isMobile ? 9500 : 17500;
    const treePositions = new Float32Array(count * 3);
    const scatterPositions = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const seeds = new Float32Array(count);
    const mixes = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      const u = Math.pow(Math.random(), 0.82);
      const tp = this.sampleTreePoint(u, 1.0);
      const sp = this.sampleScatterPoint(4.8, 15.5);

      treePositions[i * 3] = tp.x;
      treePositions[i * 3 + 1] = tp.y;
      treePositions[i * 3 + 2] = tp.z;

      scatterPositions[i * 3] = sp.x;
      scatterPositions[i * 3 + 1] = sp.y;
      scatterPositions[i * 3 + 2] = sp.z;

      const isSparkle = Math.random() > 0.88;
      sizes[i] = isSparkle ? 0.24 + Math.random() * 0.22 : 0.13 + Math.random() * 0.19;
      seeds[i] = Math.random();
      mixes[i] = isSparkle ? 0.89 + Math.random() * 0.11 : Math.random() * 0.85;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(treePositions, 3));
    geo.setAttribute('aScatterPos', new THREE.BufferAttribute(scatterPositions, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
    geo.setAttribute('aMix', new THREE.BufferAttribute(mixes, 1));

    this.foliageMat = new THREE.ShaderMaterial({
      vertexShader: FOLIAGE_VERTEX,
      fragmentShader: FOLIAGE_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uScatter: { value: this.scatterCurrent },
        uPixelRatio: { value: this.pixelRatio },
        uColorPrimary: { value: this.currentFoliagePrimary },
        uColorSecondary: { value: this.currentFoliageSecondary },
        uColorSparkle: { value: this.currentFoliageSparkle }
      }
    });

    const points = new THREE.Points(geo, this.foliageMat);
    points.frustumCulled = false;
    this.rootGroup.add(points);
  }

  private buildRibbon() {
    const count = this.isMobile ? 720 : 1200;
    const treePos = new Float32Array(count * 3);
    const scatterPos = new Float32Array(count * 3);
    const progress = new Float32Array(count);
    const sizes = new Float32Array(count);

    const turns = 6.5;
    const height = 13.0;
    const baseY = -5.9;

    for (let i = 0; i < count; i++) {
      const strand = i % 2;
      const t = i / count;
      const angle = t * Math.PI * 2 * turns + strand * Math.PI;
      const r = 4.85 * Math.pow(1 - t, 0.9) + 0.12 + (Math.random() - 0.5) * 0.12;
      const y = baseY + t * height + (Math.random() - 0.5) * 0.1;

      treePos[i * 3] = Math.cos(angle) * r;
      treePos[i * 3 + 1] = y;
      treePos[i * 3 + 2] = Math.sin(angle) * r;

      const ringAngle = t * Math.PI * 4 + strand * Math.PI;
      const ringR = 7.5 + (Math.random() - 0.5) * 4.5;
      scatterPos[i * 3] = Math.cos(ringAngle) * ringR;
      scatterPos[i * 3 + 1] = (Math.random() - 0.5) * 6.5 + 1.0;
      scatterPos[i * 3 + 2] = Math.sin(ringAngle) * ringR;

      progress[i] = t;
      sizes[i] = 0.21 + Math.random() * 0.18;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(treePos, 3));
    geo.setAttribute('aScatterPos', new THREE.BufferAttribute(scatterPos, 3));
    geo.setAttribute('aProgress', new THREE.BufferAttribute(progress, 1));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));

    this.ribbonMat = new THREE.ShaderMaterial({
      vertexShader: RIBBON_VERTEX,
      fragmentShader: RIBBON_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uScatter: { value: this.scatterCurrent },
        uPixelRatio: { value: this.pixelRatio },
        uColorA: { value: this.currentRibbonA },
        uColorB: { value: this.currentRibbonB }
      }
    });

    const points = new THREE.Points(geo, this.ribbonMat);
    points.frustumCulled = false;
    this.rootGroup.add(points);
  }

  private buildOrnaments() {
    const baubleCount = this.isMobile ? 220 : 350;
    const crystalCount = this.isMobile ? 80 : 130;

    const sphereGeo = new THREE.SphereGeometry(0.19, 28, 24);
    const sphereMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      metalness: 0.9,
      roughness: 0.14
    });
    this.baubleMesh = new THREE.InstancedMesh(sphereGeo, sphereMat, baubleCount);
    this.baubleMesh.frustumCulled = false;

    const crystalGeo = new THREE.OctahedronGeometry(0.16, 0);
    const crystalMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      metalness: 0.94,
      roughness: 0.1
    });
    this.crystalMesh = new THREE.InstancedMesh(crystalGeo, crystalMat, crystalCount);
    this.crystalMesh.frustumCulled = false;

    const populate = (count: number, targetArr: OrnamentDatum[], mesh: THREE.InstancedMesh) => {
      for (let i = 0; i < count; i++) {
        const u = 0.04 + Math.pow(Math.random(), 0.88) * 0.91;
        const height = 13.0;
        const y = -5.9 + u * height;
        const maxR = 4.65 * Math.pow(1 - u, 0.92);
        const angle = Math.random() * Math.PI * 2;
        const r = maxR * (0.76 + Math.random() * 0.28);

        const treePos = new THREE.Vector3(Math.cos(angle) * r, y, Math.sin(angle) * r);
        const scatterPos = this.sampleScatterPoint(6.0, 14.8);
        const colorIndex = i % this.activeTheme.ornamentColors.length;

        targetArr.push({
          treePos,
          scatterPos,
          scale: 0.65 + Math.random() * 0.82,
          phase: Math.random() * Math.PI * 2,
          rotSpeed: (Math.random() - 0.5) * 1.4,
          colorIndex
        });

        this.tmpColor.set(this.activeTheme.ornamentColors[colorIndex]);
        mesh.setColorAt(i, this.tmpColor);
      }
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      this.rootGroup.add(mesh);
    };

    populate(baubleCount, this.baubleData, this.baubleMesh);
    populate(crystalCount, this.crystalData, this.crystalMesh);
  }

  private buildCrownStar() {
    this.starGroup = new THREE.Group();
    this.starGroup.position.set(0, 7.65, 0);

    const shape = new THREE.Shape();
    const outerR = 0.86;
    const innerR = 0.35;
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI) / 5 + Math.PI / 2;
      const r = i % 2 === 0 ? outerR : innerR;
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      if (i === 0) shape.moveTo(x, y);
      else shape.lineTo(x, y);
    }
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.16,
      bevelEnabled: true,
      bevelSegments: 2,
      steps: 1,
      bevelSize: 0.06,
      bevelThickness: 0.08
    });
    geo.center();

    this.starMeshMat = new THREE.MeshStandardMaterial({
      color: this.currentStar,
      emissive: this.currentStarEmissive,
      emissiveIntensity: 0.44,
      metalness: 0.92,
      roughness: 0.14
    });

    const starMesh = new THREE.Mesh(geo, this.starMeshMat);
    this.starGroup.add(starMesh);

    this.starHaloMat = new THREE.SpriteMaterial({
      map: createStarHaloTexture(),
      color: this.currentStar,
      transparent: true,
      opacity: 0.28,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const halo = new THREE.Sprite(this.starHaloMat);
    halo.scale.set(2.15, 2.15, 1);
    this.starGroup.add(halo);

    this.rootGroup.add(this.starGroup);
  }

  private buildMagicDust() {
    const dustCount = this.isMobile ? 280 : 520;
    const dustPos = new Float32Array(dustCount * 3);
    const dustSpeed = new Float32Array(dustCount);
    const dustPhase = new Float32Array(dustCount);
    const dustSize = new Float32Array(dustCount);

    for (let i = 0; i < dustCount; i++) {
      const r = 4.0 + Math.random() * 18;
      const a = Math.random() * Math.PI * 2;
      dustPos[i * 3] = Math.cos(a) * r;
      dustPos[i * 3 + 1] = Math.random() * 24 - 7;
      dustPos[i * 3 + 2] = Math.sin(a) * r;
      dustSpeed[i] = 0.22 + Math.random() * 0.48;
      dustPhase[i] = Math.random() * Math.PI * 2;
      dustSize[i] = 0.11 + Math.random() * 0.19;
    }

    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
    dustGeo.setAttribute('aSpeed', new THREE.BufferAttribute(dustSpeed, 1));
    dustGeo.setAttribute('aPhase', new THREE.BufferAttribute(dustPhase, 1));
    dustGeo.setAttribute('aSize', new THREE.BufferAttribute(dustSize, 1));

    this.dustMat = new THREE.ShaderMaterial({
      vertexShader: DUST_VERTEX,
      fragmentShader: DUST_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: this.pixelRatio },
        uColor: { value: this.currentDust }
      }
    });

    const dustPoints = new THREE.Points(dustGeo, this.dustMat);
    dustPoints.frustumCulled = false;
    this.scene.add(dustPoints);
  }

  private updateResponsiveFraming(snap = false) {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    const aspect = w / h;
    const isPortrait = aspect < 0.88;
    const isShortLandscape = !isPortrait && h < 540;

    this.isMobile = w < 768 || h < 540;

    if (isPortrait) {
      this.camera.fov = 48;
      this.baseResponsiveRadius = THREE.MathUtils.clamp(20.0 / Math.pow(aspect, 0.36), 22.0, 28.0);
      this.rootGroup.position.y = 0.35;
    } else if (isShortLandscape) {
      this.camera.fov = 46;
      this.baseResponsiveRadius = 20.0;
      this.rootGroup.position.y = 0.12;
    } else {
      this.camera.fov = 43;
      this.baseResponsiveRadius = 19.2;
      this.rootGroup.position.y = 0.2;
    }

    this.targetRadius = this.baseResponsiveRadius;
    if (snap) {
      this.orbitRadius = this.targetRadius;
    }
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  public setPhotos(photos: LoadedPhoto[]) {
    for (const card of this.polaroids) {
      this.polaroidGroup.remove(card.group);
    }
    this.polaroids = [];
    this.polaroidFrontMeshes = [];

    if (photos.length === 0) return;

    const displayPhotos: LoadedPhoto[] = [];
    const targetSlots = Math.max(photos.length, Math.min(12, photos.length * 2));
    for (let i = 0; i < targetSlots; i++) {
      displayPhotos.push(photos[i % photos.length]);
    }

    const count = displayPhotos.length;
    this.polaroidBaseScale = count > 45 ? 0.64 : count > 24 ? 0.78 : 1.0;

    const backTex = createCuteBackCardTexture();
    const cardW = 1.48;
    const cardH = 1.8;
    const frontGeo = new THREE.PlaneGeometry(cardW, cardH);
    const backGeo = new THREE.PlaneGeometry(cardW, cardH);
    const rimGeo = new THREE.BoxGeometry(cardW + 0.08, cardH + 0.08, 0.045);

    const backMat = new THREE.MeshBasicMaterial({
      map: backTex,
      color: 0xd6d0c8
    });

    const goldenAngle = 2.399963229728653;

    displayPhotos.forEach((photo, idx) => {
      const group = new THREE.Group();

      const rimMat = new THREE.MeshStandardMaterial({
        color: this.currentFrameRim,
        metalness: 0.86,
        roughness: 0.26
      });
      const rimMesh = new THREE.Mesh(rimGeo, rimMat);
      group.add(rimMesh);

      const frontMat = new THREE.MeshBasicMaterial({
        map: photo.texture,
        color: 0xdadada
      });
      const frontMesh = new THREE.Mesh(frontGeo, frontMat);
      frontMesh.position.z = 0.026;
      frontMesh.userData.polaroidIndex = idx;
      group.add(frontMesh);

      const backMesh = new THREE.Mesh(backGeo, backMat);
      backMesh.rotation.y = Math.PI;
      backMesh.position.z = -0.026;
      group.add(backMesh);

      const t = (idx + 0.5) / count;
      const uHeight = count > 24 ? 0.06 + (1 - Math.sqrt(1 - t * 0.96)) * 0.82 : 0.1 + t * 0.74;
      const y = -5.9 + uHeight * 13.0;
      const treeR = 4.65 * Math.pow(1 - uHeight, 0.92) + 0.62 + (idx % 3) * 0.14;
      const angle = idx * goldenAngle;

      const treePos = new THREE.Vector3(Math.cos(angle) * treeR, y, Math.sin(angle) * treeR);

      const lookTarget = new THREE.Vector3(Math.cos(angle) * (treeR + 3), y + 0.35, Math.sin(angle) * (treeR + 3));
      const helper = new THREE.Object3D();
      helper.position.copy(treePos);
      helper.lookAt(lookTarget);
      helper.rotateZ((Math.random() - 0.5) * 0.18);
      const treeRot = helper.rotation.clone();

      const scatterAngle = idx * goldenAngle;
      const scatterR = count > 24 ? 8.2 + (idx % 5) * 1.45 : 8.2 + (idx % 3) * 1.6;
      const scatterY = (t - 0.5) * 2 * (count > 24 ? 6.0 : 3.6) + 1.0 + (Math.random() - 0.5) * 0.6;
      const scatterPos = new THREE.Vector3(
        Math.cos(scatterAngle) * scatterR,
        scatterY,
        Math.sin(scatterAngle) * scatterR
      );
      const scatterHelper = new THREE.Object3D();
      scatterHelper.position.copy(scatterPos);
      scatterHelper.lookAt(0, scatterY * 0.3, 0);
      scatterHelper.rotateY(Math.PI);
      scatterHelper.rotateZ((Math.random() - 0.5) * 0.26);
      const scatterRot = scatterHelper.rotation.clone();

      group.position.copy(this.scatterCurrent > 0.5 ? scatterPos : treePos);
      group.rotation.copy(this.scatterCurrent > 0.5 ? scatterRot : treeRot);

      this.polaroidGroup.add(group);
      this.polaroidFrontMeshes.push(frontMesh);
      this.polaroids.push({
        group,
        frontMesh,
        rimMaterial: rimMat,
        treePos,
        treeRot,
        scatterPos,
        scatterRot,
        phase: Math.random() * Math.PI * 2,
        photo,
        index: idx
      });
    });
  }

  /**
   * Live-swaps an individual Polaroid's texture the millisecond its real photo finishes downloading!
   */
  public updatePhotoAt(photoIndex: number, photo: LoadedPhoto) {
    if (this.polaroids.length === 0) return;
    // Update every card slot mapped to this photo index
    for (const card of this.polaroids) {
      if (card.index === photoIndex) {
        card.photo = photo;
        const mat = card.frontMesh.material;
        if (mat instanceof THREE.MeshBasicMaterial) {
          mat.map = photo.texture;
          mat.needsUpdate = true;
        }
      }
    }
  }

  public enterExperience() {
    this.hasEntered = true;
    this.setMode('tree');
  }

  public setMode(mode: SceneMode) {
    if (this.mode === mode && this.hasEntered) return;
    this.mode = mode;
    this.scatterTarget = mode === 'scatter' ? 1.0 : 0.0;
    // Gently recenter clearing focus when morphing
    this.panTarget.set(0, 0.7, 0);
    this.callbacks.onModeChange(mode);
  }

  public toggleMode() {
    this.setMode(this.mode === 'tree' ? 'scatter' : 'tree');
  }

  public getMode(): SceneMode {
    return this.mode;
  }

  public cycleTimeMode(): { mode: TimeMode; label: string } {
    const mode = this.skyClock.cycleNextMode();
    const label = getTimeModeLabel(mode, this.skyClock.sample.hour);
    this.lastEmittedTimeLabel = label;
    this.callbacks.onTimeLabelChange?.(label);
    return { mode, label };
  }

  public getTimeLabel(): string {
    return getTimeModeLabel(this.skyClock.getMode(), this.skyClock.sample.hour);
  }

  public setTheme(themeId: ThemeId) {
    this.targetTheme = THEMES[themeId];
    this.themeLerp = 0;

    const root = document.documentElement;
    root.style.setProperty('--accent', this.targetTheme.accentCss);
    root.style.setProperty('--accent-glow', this.targetTheme.accentGlowCss);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute('content', this.targetTheme.bgHex);

    const palette = this.targetTheme.ornamentColors;
    for (let i = 0; i < this.baubleData.length; i++) {
      this.tmpColor.set(palette[this.baubleData[i].colorIndex % palette.length]);
      this.baubleMesh.setColorAt(i, this.tmpColor);
    }
    if (this.baubleMesh.instanceColor) this.baubleMesh.instanceColor.needsUpdate = true;

    for (let i = 0; i < this.crystalData.length; i++) {
      this.tmpColor.set(palette[this.crystalData[i].colorIndex % palette.length]);
      this.crystalMesh.setColorAt(i, this.tmpColor);
    }
    if (this.crystalMesh.instanceColor) this.crystalMesh.instanceColor.needsUpdate = true;
  }

  public focusPhoto(index: number | null) {
    if (this.polaroids.length === 0) return;
    if (index === null) {
      this.focusedIndex = null;
      this.callbacks.onFocusChange(null, this.polaroids.length, '');
      return;
    }
    const safeIdx = ((index % this.polaroids.length) + this.polaroids.length) % this.polaroids.length;
    this.focusedIndex = safeIdx;
    const card = this.polaroids[safeIdx];
    const label = [card.photo.caption, card.photo.date].filter(Boolean).join(' · ') || `回忆 #${safeIdx + 1}`;
    this.callbacks.onFocusChange(safeIdx, this.polaroids.length, label);
  }

  public togglePhotoFocus() {
    if (this.focusedIndex !== null) {
      this.clearFocus();
    } else {
      this.focusNextPhoto(1);
    }
  }

  public focusNextPhoto(step = 1) {
    if (this.polaroids.length === 0) return;
    if (this.focusedIndex === null) {
      // Prefer the first already-downloaded real photo so clicking "看照片" shows a crisp real photo instantly!
      const firstReady = this.polaroids.findIndex((c) => c.photo.ready);
      this.focusPhoto(firstReady >= 0 ? firstReady : 0);
      return;
    }

    // Step to the next ready photo if available, otherwise step sequentially
    const total = this.polaroids.length;
    for (let offset = 1; offset <= total; offset++) {
      const candidate = (((this.focusedIndex + step * offset) % total) + total) % total;
      if (this.polaroids[candidate].photo.ready) {
        this.focusPhoto(candidate);
        return;
      }
    }
    this.focusPhoto(this.focusedIndex + step);
  }

  public clearFocus() {
    if (this.focusedIndex !== null) {
      this.focusPhoto(null);
    }
  }

  public applyGestureRotation(normX: number, normY: number) {
    this.lastUserInteractionAt = this.clock.getElapsedTime();
    this.gestureSpinVelocity = -normX * 0.042;
    this.targetPhi = THREE.MathUtils.clamp(1.44 + normY * 0.36, 0.72, 1.88);
  }

  public clearGestureRotation() {
    this.gestureSpinVelocity = 0;
  }

  private panCameraInSpace(dx: number, dy: number) {
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(this.camera.quaternion);
    right.y = 0;
    right.normalize();
    const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion);
    forward.y = 0;
    forward.normalize();

    const panSpeed = 0.024 * (this.orbitRadius / 18);
    this.panTarget.addScaledVector(right, -dx * panSpeed);
    this.panTarget.addScaledVector(forward, dy * panSpeed);

    // Keep free exploration gently bounded inside the snowy wonderland clearing
    const horizLen = Math.hypot(this.panTarget.x, this.panTarget.z);
    if (horizLen > 10.5) {
      this.panTarget.x = (this.panTarget.x / horizLen) * 10.5;
      this.panTarget.z = (this.panTarget.z / horizLen) * 10.5;
    }
  }

  private bindEvents() {
    const dom = this.renderer.domElement;

    const handleResize = () => {
      const w = Math.max(1, this.container.clientWidth);
      const h = Math.max(1, this.container.clientHeight);
      this.pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
      this.renderer.setPixelRatio(this.pixelRatio);
      this.renderer.setSize(w, h);
      this.composer.setPixelRatio(this.pixelRatio);
      this.composer.setSize(w, h);
      this.bloomPass.setSize(w, h);
      this.foliageMat.uniforms.uPixelRatio.value = this.pixelRatio;
      this.ribbonMat.uniforms.uPixelRatio.value = this.pixelRatio;
      this.dustMat.uniforms.uPixelRatio.value = this.pixelRatio;
      this.snowWorld.setPixelRatio(this.pixelRatio);
      this.updateResponsiveFraming(false);
    };

    window.addEventListener('resize', handleResize);
    window.addEventListener('orientationchange', () => {
      window.setTimeout(handleResize, 160);
    });

    dom.addEventListener('contextmenu', (e) => e.preventDefault());

    const onPointerDown = (e: PointerEvent) => {
      dom.setPointerCapture(e.pointerId);
      this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      this.lastUserInteractionAt = this.clock.getElapsedTime();

      if (this.activePointers.size === 1) {
        this.isPanning = e.button === 2 || e.shiftKey;
        this.isDragging = true;
        this.dragMoved = 0;
      } else if (this.activePointers.size === 2) {
        this.isDragging = false;
        this.isPanning = false;
        const pts = Array.from(this.activePointers.values());
        this.lastPinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        this.lastMidPoint = { x: (pts[0].x + pts[1].x) * 0.5, y: (pts[0].y + pts[1].y) * 0.5 };
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      const prev = this.activePointers.get(e.pointerId);
      if (!prev) return;

      const dx = e.clientX - prev.x;
      const dy = e.clientY - prev.y;
      this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      this.lastUserInteractionAt = this.clock.getElapsedTime();

      if (this.activePointers.size === 1 && this.isDragging) {
        this.dragMoved += Math.hypot(dx, dy);
        if (this.focusedIndex === null) {
          if (this.isPanning) {
            this.panCameraInSpace(dx, dy);
          } else {
            this.targetTheta -= dx * 0.0062;
            // Allow sweeping sky views down to snowy ground level without clipping under terrain
            this.targetPhi = THREE.MathUtils.clamp(this.targetPhi - dy * 0.0048, 0.52, 1.86);
          }
        }
      } else if (this.activePointers.size === 2) {
        const pts = Array.from(this.activePointers.values());
        const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        const delta = dist - this.lastPinchDist;
        this.lastPinchDist = dist;
        this.targetRadius = THREE.MathUtils.clamp(this.targetRadius - delta * 0.035, 9.5, 34.0);

        const midX = (pts[0].x + pts[1].x) * 0.5;
        const midY = (pts[0].y + pts[1].y) * 0.5;
        this.panCameraInSpace(midX - this.lastMidPoint.x, midY - this.lastMidPoint.y);
        this.lastMidPoint = { x: midX, y: midY };
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      this.activePointers.delete(e.pointerId);
      if (this.activePointers.size === 0 && this.isDragging) {
        this.isDragging = false;
        this.isPanning = false;
        if (this.dragMoved < 10 && this.hasEntered) {
          this.handleTap(e.clientX, e.clientY);
        }
      }
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      this.lastUserInteractionAt = this.clock.getElapsedTime();
      this.targetRadius = THREE.MathUtils.clamp(this.targetRadius + e.deltaY * 0.013, 9.5, 34.0);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (document.activeElement instanceof HTMLInputElement) return;
      const k = e.key.toLowerCase();
      if (['w', 'a', 's', 'd'].includes(k)) {
        this.pressedKeys.add(k);
        this.lastUserInteractionAt = this.clock.getElapsedTime();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      this.pressedKeys.delete(e.key.toLowerCase());
    };

    dom.addEventListener('pointerdown', onPointerDown);
    dom.addEventListener('pointermove', onPointerMove);
    dom.addEventListener('pointerup', onPointerUp);
    dom.addEventListener('pointercancel', onPointerUp);
    dom.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
  }

  private handleTap(clientX: number, clientY: number) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );

    this.raycaster.setFromCamera(ndc, this.camera);
    const hits = this.raycaster.intersectObjects(this.polaroidFrontMeshes, false);

    if (hits.length > 0) {
      const idx = hits[0].object.userData.polaroidIndex as number;
      if (this.focusedIndex === idx) {
        this.clearFocus();
      } else {
        this.focusPhoto(idx);
      }
      return;
    }

    if (this.focusedIndex !== null) {
      this.clearFocus();
      return;
    }

    const now = performance.now();
    if (now - this.lastTapTime < 300) {
      this.toggleMode();
      this.lastTapTime = 0;
    } else {
      this.lastTapTime = now;
    }
  }

  private updateThemeTransition(dt: number) {
    if (this.themeLerp >= 1) return;
    this.themeLerp = Math.min(1, this.themeLerp + dt * 2.2);
    const k = 1 - Math.pow(1 - this.themeLerp, 3);
    const t = this.targetTheme;

    this.currentBackdropTint.lerp(this.tmpColor.set(t.backdropTint), k);
    this.currentGroundGlow.lerp(this.tmpColor.set(t.groundGlow), k);
    this.currentFoliagePrimary.lerp(this.tmpColor.set(t.foliagePrimary), k);
    this.currentFoliageSecondary.lerp(this.tmpColor.set(t.foliageSecondary), k);
    this.currentFoliageSparkle.lerp(this.tmpColor.set(t.foliageSparkle), k);
    this.currentRibbonA.lerp(this.tmpColor.set(t.ribbonColorA), k);
    this.currentRibbonB.lerp(this.tmpColor.set(t.ribbonColorB), k);
    this.currentDust.lerp(this.tmpColor.set(t.dustColor), k);
    this.currentStar.lerp(this.tmpColor.set(t.starColor), k);
    this.currentStarEmissive.lerp(this.tmpColor.set(t.starEmissive), k);
    this.currentFrameRim.lerp(this.tmpColor.set(t.frameRimColor), k);

    this.rimLight.color.lerp(this.tmpColor.set(t.rimLight), k);
    this.starLight.color.copy(this.currentStarEmissive);

    this.bloomPass.strength = THREE.MathUtils.lerp(this.bloomPass.strength, t.bloomStrength, k);
    this.bloomPass.radius = THREE.MathUtils.lerp(this.bloomPass.radius, t.bloomRadius, k);
    this.bloomPass.threshold = THREE.MathUtils.lerp(this.bloomPass.threshold, t.bloomThreshold, k);

    if (this.themeLerp >= 1) {
      this.activeTheme = t;
    }
  }

  private updateOrnaments(time: number, s: number) {
    const updateGroup = (mesh: THREE.InstancedMesh, data: OrnamentDatum[]) => {
      for (let i = 0; i < data.length; i++) {
        const d = data[i];
        this.tmpVecA.lerpVectors(d.treePos, d.scatterPos, s);

        const swirl = s * (1 - s) * 2.4;
        if (swirl > 0.001) {
          const cs = Math.cos(swirl);
          const sn = Math.sin(swirl);
          const x = this.tmpVecA.x * cs - this.tmpVecA.z * sn;
          const z = this.tmpVecA.x * sn + this.tmpVecA.z * cs;
          this.tmpVecA.x = x;
          this.tmpVecA.z = z;
        }

        this.tmpVecA.y += Math.sin(time * 1.4 + d.phase) * (0.04 + s * 0.16);
        this.dummy.position.copy(this.tmpVecA);
        this.dummy.rotation.set(time * d.rotSpeed, time * d.rotSpeed * 0.7 + d.phase, 0);
        const sc = d.scale * (1 + s * 0.15);
        this.dummy.scale.setScalar(sc);
        this.dummy.updateMatrix();
        mesh.setMatrixAt(i, this.dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    };

    updateGroup(this.baubleMesh, this.baubleData);
    updateGroup(this.crystalMesh, this.crystalData);
  }

  private updatePolaroids(time: number, dt: number, s: number) {
    const damp = 1 - Math.exp(-dt * 6.5);
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    const isShortLandscape = w > h && h < 540;
    const isPortrait = w < h;

    const focusDist = isShortLandscape ? 5.65 : isPortrait ? 5.25 : 4.75;
    const upOffset = isShortLandscape ? 0.24 : isPortrait ? 0.36 : 0.22;
    const targetScale = isShortLandscape ? 1.04 : isPortrait ? 1.2 : 1.28;

    const camDir = new THREE.Vector3();
    this.camera.getWorldDirection(camDir);
    const camUp = new THREE.Vector3(0, 1, 0).applyQuaternion(this.camera.quaternion);
    const focusWorldPos = this.camera.position
      .clone()
      .addScaledVector(camDir, focusDist)
      .addScaledVector(camUp, upOffset);
    const focusLocalPos = this.polaroidGroup.worldToLocal(focusWorldPos.clone());

    const parentWorldQuat = new THREE.Quaternion();
    this.polaroidGroup.getWorldQuaternion(parentWorldQuat);
    const focusLocalQuat = parentWorldQuat.clone().invert().multiply(this.camera.quaternion);

    for (const card of this.polaroids) {
      if (this.focusedIndex === card.index) {
        this.tmpVecA.copy(focusLocalPos);
        this.tmpVecA.y += Math.sin(time * 1.8) * 0.04;
        card.group.position.lerp(this.tmpVecA, damp * 1.35);

        const tiltQ = new THREE.Quaternion().setFromEuler(
          new THREE.Euler(Math.sin(time * 1.1) * 0.022, Math.cos(time * 0.9) * 0.04, 0)
        );
        this.tmpQuatA.copy(focusLocalQuat).multiply(tiltQ);
        card.group.quaternion.slerp(this.tmpQuatA, damp * 1.35);

        card.group.scale.lerp(this.tmpVecB.set(targetScale, targetScale, targetScale), damp * 1.35);
      } else {
        this.tmpVecA.lerpVectors(card.treePos, card.scatterPos, s);
        this.tmpVecA.y += Math.sin(time * 1.3 + card.phase) * (0.06 + s * 0.14);
        card.group.position.lerp(this.tmpVecA, damp);

        this.tmpQuatA.setFromEuler(card.treeRot);
        this.tmpQuatB.setFromEuler(card.scatterRot);
        this.tmpQuatA.slerp(this.tmpQuatB, s);
        card.group.quaternion.slerp(this.tmpQuatA, damp);

        const restScale = this.polaroidBaseScale * (1.0 + s * 0.28);
        const baseScale = this.focusedIndex !== null ? restScale * 0.72 : restScale;
        card.group.scale.lerp(this.tmpVecB.set(baseScale, baseScale, baseScale), damp);
      }
    }
  }

  private animate = () => {
    this.rafId = requestAnimationFrame(this.animate);
    const dt = Math.min(this.clock.getDelta(), 0.05);
    const elapsed = this.clock.getElapsedTime();

    this.updateThemeTransition(dt);

    // 1. Dynamic Time-of-Day Sky, Fog & Scene Lighting
    const sky = this.skyClock.update(dt);
    this.snowWorld.update(elapsed, dt, sky, this.currentBackdropTint, this.scatterCurrent, this.pixelRatio);

    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.copy(sky.fogColor);
    }
    this.ambientLight.color.copy(sky.ambientColor);
    this.ambientLight.intensity = sky.ambientIntensity;
    this.keyLight.color.copy(sky.keyColor);
    this.keyLight.intensity = sky.keyIntensity;
    this.keyLight.position.copy(sky.sunDir).multiplyScalar(32);

    // Emit time label smoothly when phase shifts during realtime/cycle
    const timeLabel = getTimeModeLabel(this.skyClock.getMode(), sky.hour);
    if (timeLabel !== this.lastEmittedTimeLabel) {
      this.lastEmittedTimeLabel = timeLabel;
      this.callbacks.onTimeLabelChange?.(timeLabel);
    }

    const scatterDamp = 1 - Math.exp(-dt * 3.1);
    this.scatterCurrent = THREE.MathUtils.lerp(this.scatterCurrent, this.scatterTarget, scatterDamp);
    const s = this.scatterCurrent;

    this.foliageMat.uniforms.uTime.value = elapsed;
    this.foliageMat.uniforms.uScatter.value = s;
    this.ribbonMat.uniforms.uTime.value = elapsed;
    this.ribbonMat.uniforms.uScatter.value = s;
    this.dustMat.uniforms.uTime.value = elapsed;
    this.groundGlowMat.uniforms.uTime.value = elapsed;
    this.groundGlowMat.uniforms.uOpacity.value = (0.35 + sky.nightFactor * 0.65) * (1.0 - s * 0.72);

    // 2. WASD smooth free-walk inside snowy clearing
    if (this.pressedKeys.size > 0 && this.focusedIndex === null) {
      const movePx = 220 * dt;
      if (this.pressedKeys.has('w')) this.panCameraInSpace(0, movePx);
      if (this.pressedKeys.has('s')) this.panCameraInSpace(0, -movePx);
      if (this.pressedKeys.has('a')) this.panCameraInSpace(movePx, 0);
      if (this.pressedKeys.has('d')) this.panCameraInSpace(-movePx, 0);
    }

    // 3. Organic 3D Spatial Roaming (gliding altitude, radial breathing & gentle clearing drift!)
    const idleDuration = elapsed - this.lastUserInteractionAt;
    if (!this.isDragging && this.focusedIndex === null) {
      if (Math.abs(this.gestureSpinVelocity) > 0.001) {
        this.targetTheta += this.gestureSpinVelocity;
      } else {
        const roamFactor = THREE.MathUtils.smoothstep(idleDuration, 1.5, 5.5);
        // Gentle non-uniform sweeping orbit speed
        const speedWave = 0.13 + 0.045 * Math.sin(elapsed * 0.28);
        this.targetTheta += (this.hasEntered ? speedWave : 0.18) * dt;

        // Smooth 3D altitude swoop & breathing distance through the snowy clearing
        if (roamFactor > 0.01) {
          const desiredPhi = 1.41 + Math.sin(elapsed * 0.24) * 0.2 + Math.cos(elapsed * 0.13) * 0.08;
          const desiredR = this.baseResponsiveRadius + Math.sin(elapsed * 0.21) * 2.6;
          this.targetPhi = THREE.MathUtils.lerp(this.targetPhi, desiredPhi, dt * 0.45 * roamFactor);
          this.targetRadius = THREE.MathUtils.lerp(this.targetRadius, desiredR, dt * 0.38 * roamFactor);

          // Subtle figure-8 spatial drift through the snowy clearing
          const driftX = Math.sin(elapsed * 0.17) * 1.8;
          const driftZ = Math.sin(elapsed * 0.34) * 1.1;
          const driftY = 0.7 + Math.cos(elapsed * 0.22) * 0.55;
          this.panTarget.lerp(this.tmpVecA.set(driftX, driftY, driftZ), dt * 0.32 * roamFactor);
        }
      }
    }

    const camDamp = 1 - Math.exp(-dt * 5.2);
    this.orbitTheta = THREE.MathUtils.lerp(this.orbitTheta, this.targetTheta, camDamp);
    this.orbitPhi = THREE.MathUtils.lerp(this.orbitPhi, this.targetPhi, camDamp);
    this.orbitRadius = THREE.MathUtils.lerp(this.orbitRadius, this.targetRadius, camDamp);
    this.panCurrent.lerp(this.panTarget, camDamp);

    const camX = this.panCurrent.x + this.orbitRadius * Math.sin(this.orbitPhi) * Math.sin(this.orbitTheta);
    const camY = Math.max(-4.4, this.panCurrent.y + this.orbitRadius * Math.cos(this.orbitPhi));
    const camZ = this.panCurrent.z + this.orbitRadius * Math.sin(this.orbitPhi) * Math.cos(this.orbitTheta);
    this.camera.position.set(camX, camY, camZ);
    this.camera.lookAt(this.panCurrent);

    // Animate crisp sculpted crown star
    const starY = THREE.MathUtils.lerp(7.65, 9.6, s) + Math.sin(elapsed * 2.0) * 0.12;
    this.starGroup.position.y = starY;
    this.starGroup.rotation.y = elapsed * 0.72;
    const starScale = 1 + Math.sin(elapsed * 2.4) * 0.04;
    this.starGroup.scale.setScalar(starScale);
    this.starLight.position.y = starY;

    this.updateOrnaments(elapsed, s);
    this.updatePolaroids(elapsed, dt, s);

    this.composer.render();
  };

  public dispose() {
    cancelAnimationFrame(this.rafId);
    this.renderer.dispose();
  }
}
