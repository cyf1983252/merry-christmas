import * as THREE from 'three';

export type TimeMode = 'realtime' | 'cycle' | 'dawn' | 'day' | 'sunset' | 'night';

export interface SkySample {
  hour: number;
  phaseLabel: string;
  zenith: THREE.Color;
  horizon: THREE.Color;
  groundTint: THREE.Color;
  fogColor: THREE.Color;
  ambientColor: THREE.Color;
  ambientIntensity: number;
  keyColor: THREE.Color;
  keyIntensity: number;
  sunDir: THREE.Vector3;
  sunColor: THREE.Color;
  sunGlowStrength: number;
  nightFactor: number; // 0 = bright day, 1 = deep starry night
  auroraStrength: number;
  lanternGlow: number; // street lamps & cabin windows brightness
}

interface Keyframe {
  hour: number;
  zenith: string;
  horizon: string;
  groundTint: string;
  fog: string;
  ambient: string;
  ambientInt: number;
  key: string;
  keyInt: number;
  sunColor: string;
  sunGlow: number;
  night: number;
  aurora: number;
  lantern: number;
}

const KEYFRAMES: Keyframe[] = [
  {
    hour: 0.0, // Midnight
    zenith: '#030816',
    horizon: '#10203a',
    groundTint: '#1b2c44',
    fog: '#0a1526',
    ambient: '#334d70',
    ambientInt: 0.78,
    key: '#cfe2ff',
    keyInt: 1.55,
    sunColor: '#e8f1ff',
    sunGlow: 0.25,
    night: 1.0,
    aurora: 0.95,
    lantern: 1.0
  },
  {
    hour: 5.5, // Pre-dawn twilight
    zenith: '#0f1c3d',
    horizon: '#4e3f66',
    groundTint: '#363b59',
    fog: '#262b47',
    ambient: '#585c82',
    ambientInt: 0.88,
    key: '#ffd6c2',
    keyInt: 1.75,
    sunColor: '#ffb59c',
    sunGlow: 0.55,
    night: 0.62,
    aurora: 0.32,
    lantern: 0.72
  },
  {
    hour: 7.2, // Soft Rose-Gold Winter Dawn
    zenith: '#2b538a',
    horizon: '#f0b199',
    groundTint: '#8da1bd',
    fog: '#7f8ca8',
    ambient: '#9ba9c9',
    ambientInt: 1.15,
    key: '#ffe1be',
    keyInt: 2.1,
    sunColor: '#ffcf9e',
    sunGlow: 0.82,
    night: 0.14,
    aurora: 0.0,
    lantern: 0.3
  },
  {
    hour: 12.0, // Crisp Scandinavian Snowy Winter Day
    zenith: '#376fa6',
    horizon: '#bdd8ee',
    groundTint: '#a6c2da',
    fog: '#89accb',
    ambient: '#a8c4e0',
    ambientInt: 1.38,
    key: '#fff8ec',
    keyInt: 2.35,
    sunColor: '#fff5dc',
    sunGlow: 0.88,
    night: 0.0,
    aurora: 0.0,
    lantern: 0.14
  },
  {
    hour: 16.5, // Warm Late-Afternoon Alpine Glow
    zenith: '#2d5585',
    horizon: '#e8b695',
    groundTint: '#899bb5',
    fog: '#78849e',
    ambient: '#9aa5be',
    ambientInt: 1.16,
    key: '#ffd8a8',
    keyInt: 2.15,
    sunColor: '#ffc285',
    sunGlow: 0.9,
    night: 0.12,
    aurora: 0.0,
    lantern: 0.35
  },
  {
    hour: 18.0, // Rose-Gold & Violet Winter Sunset
    zenith: '#18244d',
    horizon: '#cf7468',
    groundTint: '#484866',
    fog: '#3d3a59',
    ambient: '#756485',
    ambientInt: 0.92,
    key: '#ffb88c',
    keyInt: 1.85,
    sunColor: '#ff966b',
    sunGlow: 0.78,
    night: 0.56,
    aurora: 0.25,
    lantern: 0.82
  },
  {
    hour: 20.0, // Deep Starry Winter Night
    zenith: '#050c20',
    horizon: '#142747',
    groundTint: '#1f324d',
    fog: '#0d192e',
    ambient: '#3a5578',
    ambientInt: 0.82,
    key: '#d8e8ff',
    keyInt: 1.65,
    sunColor: '#eef4ff',
    sunGlow: 0.32,
    night: 0.96,
    aurora: 0.88,
    lantern: 1.0
  },
  {
    hour: 24.0, // Wrap back to Midnight
    zenith: '#030816',
    horizon: '#10203a',
    groundTint: '#1b2c44',
    fog: '#0a1526',
    ambient: '#334d70',
    ambientInt: 0.78,
    key: '#cfe2ff',
    keyInt: 1.55,
    sunColor: '#e8f1ff',
    sunGlow: 0.25,
    night: 1.0,
    aurora: 0.95,
    lantern: 1.0
  }
];

const MODE_PRESET_HOUR: Record<Exclude<TimeMode, 'realtime' | 'cycle'>, number> = {
  dawn: 7.0,
  day: 12.2,
  sunset: 17.8,
  night: 22.0
};

export const TIME_MODE_ORDER: TimeMode[] = ['realtime', 'cycle', 'dawn', 'day', 'sunset', 'night'];

export function getTimeModeLabel(mode: TimeMode, hour: number): string {
  const phase = getPhaseName(hour);
  switch (mode) {
    case 'realtime':
      return `🕐 实时·${phase}`;
    case 'cycle':
      return `🔄 时光·${phase}`;
    case 'dawn':
      return '🌅 晨曦';
    case 'day':
      return '☀️ 雪昼';
    case 'sunset':
      return '🌇 黄昏';
    case 'night':
      return '🌌 星夜';
  }
}

export function getPhaseName(hour: number): string {
  const h = ((hour % 24) + 24) % 24;
  if (h >= 5.5 && h < 8.5) return '晨曦';
  if (h >= 8.5 && h < 16.5) return '雪昼';
  if (h >= 16.5 && h < 19.3) return '黄昏';
  return '星夜';
}

export class DynamicSkyClock {
  private mode: TimeMode = 'realtime';
  private currentHour: number;
  private targetHour: number;

  private cA = new THREE.Color();
  private cB = new THREE.Color();

  public readonly sample: SkySample = {
    hour: 22,
    phaseLabel: '星夜',
    zenith: new THREE.Color('#030816'),
    horizon: new THREE.Color('#10203a'),
    groundTint: new THREE.Color('#1b2c44'),
    fogColor: new THREE.Color('#0a1526'),
    ambientColor: new THREE.Color('#334d70'),
    ambientIntensity: 0.82,
    keyColor: new THREE.Color('#d8e8ff'),
    keyIntensity: 1.7,
    sunDir: new THREE.Vector3(0.4, 0.5, -0.7).normalize(),
    sunColor: new THREE.Color('#fff5dc'),
    sunGlowStrength: 0.4,
    nightFactor: 1.0,
    auroraStrength: 0.9,
    lanternGlow: 1.0
  };

  constructor() {
    const h = this.readLocalHour();
    this.currentHour = h;
    this.targetHour = h;
    this.evaluate(h);
  }

  private readLocalHour(): number {
    const now = new Date();
    return now.getHours() + now.getMinutes() / 60 + now.getSeconds() / 3600;
  }

  public getMode(): TimeMode {
    return this.mode;
  }

  public setMode(mode: TimeMode) {
    this.mode = mode;
    if (mode === 'realtime') {
      this.targetHour = this.readLocalHour();
    } else if (mode !== 'cycle') {
      this.targetHour = MODE_PRESET_HOUR[mode];
    }
  }

  public cycleNextMode(): TimeMode {
    const idx = TIME_MODE_ORDER.indexOf(this.mode);
    const next = TIME_MODE_ORDER[(idx + 1) % TIME_MODE_ORDER.length];
    this.setMode(next);
    return next;
  }

  public update(dt: number): SkySample {
    if (this.mode === 'cycle') {
      // Smooth full 24h atmospheric loop every ~72 seconds
      this.currentHour = (this.currentHour + (24 / 72) * dt) % 24;
      this.targetHour = this.currentHour;
    } else {
      if (this.mode === 'realtime') {
        this.targetHour = this.readLocalHour();
      }
      // Shortest circular distance along 24h clock
      let diff = this.targetHour - this.currentHour;
      if (diff > 12) diff -= 24;
      if (diff < -12) diff += 24;
      const step = 1 - Math.exp(-dt * 2.8);
      this.currentHour = (this.currentHour + diff * step + 24) % 24;
    }

    this.evaluate(this.currentHour);
    return this.sample;
  }

  private evaluate(hour: number) {
    const h = ((hour % 24) + 24) % 24;
    let k0 = KEYFRAMES[0];
    let k1 = KEYFRAMES[KEYFRAMES.length - 1];
    for (let i = 0; i < KEYFRAMES.length - 1; i++) {
      if (h >= KEYFRAMES[i].hour && h <= KEYFRAMES[i + 1].hour) {
        k0 = KEYFRAMES[i];
        k1 = KEYFRAMES[i + 1];
        break;
      }
    }

    const span = Math.max(0.0001, k1.hour - k0.hour);
    const rawT = (h - k0.hour) / span;
    const t = rawT * rawT * (3 - 2 * rawT); // smoothstep

    const lerpColor = (out: THREE.Color, hexA: string, hexB: string) => {
      this.cA.set(hexA);
      this.cB.set(hexB);
      out.copy(this.cA).lerp(this.cB, t);
    };

    this.sample.hour = h;
    this.sample.phaseLabel = getPhaseName(h);
    lerpColor(this.sample.zenith, k0.zenith, k1.zenith);
    lerpColor(this.sample.horizon, k0.horizon, k1.horizon);
    lerpColor(this.sample.groundTint, k0.groundTint, k1.groundTint);
    lerpColor(this.sample.fogColor, k0.fog, k1.fog);
    lerpColor(this.sample.ambientColor, k0.ambient, k1.ambient);
    lerpColor(this.sample.keyColor, k0.key, k1.key);
    lerpColor(this.sample.sunColor, k0.sunColor, k1.sunColor);

    this.sample.ambientIntensity = THREE.MathUtils.lerp(k0.ambientInt, k1.ambientInt, t);
    this.sample.keyIntensity = THREE.MathUtils.lerp(k0.keyInt, k1.keyInt, t);
    this.sample.sunGlowStrength = THREE.MathUtils.lerp(k0.sunGlow, k1.sunGlow, t);
    this.sample.nightFactor = THREE.MathUtils.lerp(k0.night, k1.night, t);
    this.sample.auroraStrength = THREE.MathUtils.lerp(k0.aurora, k1.aurora, t);
    this.sample.lanternGlow = THREE.MathUtils.lerp(k0.lantern, k1.lantern, t);

    // Sun / moon orbital arc across the sky
    const sunAngle = ((h - 6) / 24) * Math.PI * 2;
    const elev = Math.sin(sunAngle);
    const azim = Math.cos(sunAngle);
    // Keep orb softly above horizon (sun by day, luminous moon by night)
    const yOrb = Math.abs(elev) * 0.58 + 0.14;
    this.sample.sunDir.set(azim * 0.85, yOrb, -0.52).normalize();
  }
}
