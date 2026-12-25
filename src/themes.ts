export type ThemeId = 'luxury' | 'rose' | 'aurora' | 'hearth';

export interface ThemePalette {
  id: ThemeId;
  name: string;
  swatch: string;
  swatchSecondary: string;
  bgHex: string;
  fogHex: string;
  /** Subtle color tint applied to the 360° scenic winter panorama dome */
  backdropTint: string;
  /** Reflective snowy ground glow color */
  groundGlow: string;
  accentCss: string;
  accentGlowCss: string;
  /** Foliage base/mid/highlight gradient colors */
  foliagePrimary: string;
  foliageSecondary: string;
  foliageSparkle: string;
  /** PBR ornament palette */
  ornamentColors: string[];
  /** Ribbon spiral light colors */
  ribbonColorA: string;
  ribbonColorB: string;
  /** Top 3D star & halo */
  starColor: string;
  starEmissive: string;
  /** Snow & floating dust */
  snowColor: string;
  dustColor: string;
  /** Polaroid metallic frame rim */
  frameRimColor: string;
  /** Ambient / key lights */
  ambientLight: string;
  keyLight: string;
  rimLight: string;
  /** Surgical HDR Bloom settings (keeps overall sharpness ultra-crisp) */
  bloomStrength: number;
  bloomRadius: number;
  bloomThreshold: number;
}

export const THEMES: Record<ThemeId, ThemePalette> = {
  luxury: {
    id: 'luxury',
    name: '黑金奢华',
    swatch: '#e8c56d',
    swatchSecondary: '#114b36',
    bgHex: '#071014',
    fogHex: '#081217',
    backdropTint: '#9fb6bf',
    groundGlow: '#d9b563',
    accentCss: '#f0cf7b',
    accentGlowCss: 'rgba(240, 207, 123, 0.36)',
    foliagePrimary: '#0e4733',
    foliageSecondary: '#23825c',
    foliageSparkle: '#f7d983',
    ornamentColors: ['#f3cf7a', '#d4a23f', '#b31f33', '#f5e8c8', '#1b7a56'],
    ribbonColorA: '#ffd978',
    ribbonColorB: '#fff4d4',
    starColor: '#f7d982',
    starEmissive: '#d69929',
    snowColor: '#eef6ff',
    dustColor: '#ffd982',
    frameRimColor: '#d9b563',
    ambientLight: '#3b524a',
    keyLight: '#ffe8bd',
    rimLight: '#4cb58a',
    bloomStrength: 0.28,
    bloomRadius: 0.34,
    bloomThreshold: 0.94
  },
  rose: {
    id: 'rose',
    name: '浪漫粉雪',
    swatch: '#f6a8c4',
    swatchSecondary: '#ffe0b5',
    bgHex: '#130914',
    fogHex: '#150a17',
    backdropTint: '#cfa1bc',
    groundGlow: '#e89ab9',
    accentCss: '#f8b4cd',
    accentGlowCss: 'rgba(248, 180, 205, 0.36)',
    foliagePrimary: '#592140',
    foliageSecondary: '#c7618d',
    foliageSparkle: '#ffe3ec',
    ornamentColors: ['#f9b4cf', '#ffd6a5', '#fcecf2', '#e57aa6', '#f2c48d'],
    ribbonColorA: '#ffbfd8',
    ribbonColorB: '#ffe9c6',
    starColor: '#ffd9e7',
    starEmissive: '#d66b96',
    snowColor: '#fff0f6',
    dustColor: '#ffc8de',
    frameRimColor: '#e5a4b8',
    ambientLight: '#59344a',
    keyLight: '#ffe0ec',
    rimLight: '#f5b895',
    bloomStrength: 0.3,
    bloomRadius: 0.36,
    bloomThreshold: 0.94
  },
  aurora: {
    id: 'aurora',
    name: '极光冰蓝',
    swatch: '#7cd8ff',
    swatchSecondary: '#c7e8ff',
    bgHex: '#040d1d',
    fogHex: '#051022',
    backdropTint: '#9ac7e8',
    groundGlow: '#74d2ff',
    accentCss: '#8ae0ff',
    accentGlowCss: 'rgba(138, 224, 255, 0.36)',
    foliagePrimary: '#0e365e',
    foliageSecondary: '#3189bd',
    foliageSparkle: '#d4f5ff',
    ornamentColors: ['#8ce1ff', '#dff4ff', '#62a4e8', '#a5f3dc', '#c9d6ff'],
    ribbonColorA: '#9be7ff',
    ribbonColorB: '#e8fbff',
    starColor: '#d9f6ff',
    starEmissive: '#3faee0',
    snowColor: '#e8f7ff',
    dustColor: '#9ce6ff',
    frameRimColor: '#9acbe0',
    ambientLight: '#284569',
    keyLight: '#d4f0ff',
    rimLight: '#68e8d0',
    bloomStrength: 0.3,
    bloomRadius: 0.35,
    bloomThreshold: 0.94
  },
  hearth: {
    id: 'hearth',
    name: '暖冬红金',
    swatch: '#e04f4f',
    swatchSecondary: '#f7c96e',
    bgHex: '#140809',
    fogHex: '#16090a',
    backdropTint: '#cca491',
    groundGlow: '#e8a258',
    accentCss: '#ffbe6b',
    accentGlowCss: 'rgba(255, 190, 107, 0.36)',
    foliagePrimary: '#134f29',
    foliageSecondary: '#298242',
    foliageSparkle: '#ffd27a',
    ornamentColors: ['#d92b3a', '#f7c96e', '#ff6b57', '#faebd0', '#b81d2b'],
    ribbonColorA: '#ffbf5e',
    ribbonColorB: '#ff7f66',
    starColor: '#ffd982',
    starEmissive: '#d67a29',
    snowColor: '#fff5e8',
    dustColor: '#ffc973',
    frameRimColor: '#dfb05b',
    ambientLight: '#522f28',
    keyLight: '#ffdfb0',
    rimLight: '#e65c4f',
    bloomStrength: 0.28,
    bloomRadius: 0.34,
    bloomThreshold: 0.94
  }
};

export const THEME_ORDER: ThemeId[] = ['luxury', 'rose', 'aurora', 'hearth'];
