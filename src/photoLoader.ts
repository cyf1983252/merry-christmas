import * as THREE from 'three';
import { SITE_CONFIG, type PhotoItem } from './config';

export interface LoadedPhoto {
  texture: THREE.CanvasTexture;
  caption: string;
  date: string;
  isPlaceholder: boolean;
  ready: boolean;
}

export interface ProgressivePhotoCallbacks {
  /** Called immediately once manifest.json is read (~0.1s) with cute ready-to-mount cards */
  onInitialSlots: (slots: LoadedPhoto[]) => void;
  /** Called immediately as EACH individual real photo finishes downloading & painting */
  onPhotoReady: (index: number, photo: LoadedPhoto, loadedCount: number, total: number) => void;
  /** Called once all photos have finished loading */
  onAllDone?: (loadedCount: number, total: number) => void;
}

interface ManifestResponse {
  photos?: PhotoItem[];
}

type CuteThemeKind =
  | 'ribbon'
  | 'snowman'
  | 'gingerbread'
  | 'reindeer'
  | 'cocoa'
  | 'starry'
  | 'minitree'
  | 'bear';

interface CuteFrameStyle {
  kind: CuteThemeKind;
  bgTop: string;
  bgBottom: string;
  dotColor: string;
  borderColor: string;
  accentColor: string;
  accentSoft: string;
  tagText: string;
}

const CUTE_FRAMES: CuteFrameStyle[] = [
  {
    kind: 'ribbon',
    bgTop: '#fff4f7',
    bgBottom: '#ffe6ee',
    dotColor: 'rgba(242, 148, 178, 0.28)',
    borderColor: '#f2a2bc',
    accentColor: '#e46992',
    accentSoft: '#ffd1e0',
    tagText: 'Sweet Winter ♥'
  },
  {
    kind: 'snowman',
    bgTop: '#f1f9ff',
    bgBottom: '#e1f2ff',
    dotColor: 'rgba(130, 192, 238, 0.28)',
    borderColor: '#94c9f0',
    accentColor: '#4c94cc',
    accentSoft: '#c9e8ff',
    tagText: 'Snowy Magic ❄'
  },
  {
    kind: 'gingerbread',
    bgTop: '#fff8ec',
    bgBottom: '#fcecd6',
    dotColor: 'rgba(218, 152, 92, 0.24)',
    borderColor: '#e0a96d',
    accentColor: '#c95642',
    accentSoft: '#f6d5aa',
    tagText: 'Candy & Joy 🍬'
  },
  {
    kind: 'reindeer',
    bgTop: '#fdf7f0',
    bgBottom: '#f5e7d8',
    dotColor: 'rgba(196, 146, 102, 0.24)',
    borderColor: '#d1a479',
    accentColor: '#b5563b',
    accentSoft: '#edd3b8',
    tagText: 'Jingle Bells 🔔'
  },
  {
    kind: 'cocoa',
    bgTop: '#fff5ee',
    bgBottom: '#fde7dc',
    dotColor: 'rgba(235, 150, 122, 0.26)',
    borderColor: '#eba68d',
    accentColor: '#d6664c',
    accentSoft: '#ffd7c7',
    tagText: 'Warm Cocoa ☕'
  },
  {
    kind: 'starry',
    bgTop: '#f6f3ff',
    bgBottom: '#eae4ff',
    dotColor: 'rgba(164, 144, 232, 0.26)',
    borderColor: '#b5a2f0',
    accentColor: '#7c66c4',
    accentSoft: '#dad0ff',
    tagText: 'Starlight Wish ✦'
  },
  {
    kind: 'minitree',
    bgTop: '#f2fbf5',
    bgBottom: '#e2f4e9',
    dotColor: 'rgba(116, 194, 148, 0.26)',
    borderColor: '#8bcba5',
    accentColor: '#3a8c62',
    accentSoft: '#c8edd6',
    tagText: 'Merry Xmas 🎄'
  },
  {
    kind: 'bear',
    bgTop: '#fffbeb',
    bgBottom: '#fbf0cf',
    dotColor: 'rgba(222, 178, 92, 0.26)',
    borderColor: '#e3bf76',
    accentColor: '#b87735',
    accentSoft: '#f8dfa5',
    tagText: 'Cozy Hugs 🧸'
  }
];

function configureCrispTexture(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}

function drawTinyStar(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const rad = i % 2 === 0 ? r : r * 0.36;
    const px = x + Math.cos(a) * rad;
    const py = y + Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawTinyHeart(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, color: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, s * 0.45);
  ctx.bezierCurveTo(-s, -s * 0.1, -s * 0.85, -s * 0.95, 0, -s * 0.35);
  ctx.bezierCurveTo(s * 0.85, -s * 0.95, s, -s * 0.1, 0, s * 0.45);
  ctx.fill();
  ctx.restore();
}

function drawTinySnowflake(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1.5, r * 0.13);
  ctx.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    ctx.rotate(Math.PI / 3);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -r);
    ctx.moveTo(0, -r * 0.58);
    ctx.lineTo(-r * 0.24, -r * 0.78);
    ctx.moveTo(0, -r * 0.58);
    ctx.lineTo(r * 0.24, -r * 0.78);
    ctx.stroke();
  }
  ctx.restore();
}

function drawCuteRibbonBow(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, color: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = color;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = s * 0.08;
  ctx.beginPath();
  ctx.ellipse(-s * 0.58, -s * 0.06, s * 0.55, s * 0.34, -0.25, 0, Math.PI * 2);
  ctx.ellipse(s * 0.58, -s * 0.06, s * 0.55, s * 0.34, 0.25, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-s * 0.15, s * 0.12);
  ctx.lineTo(-s * 0.52, s * 0.72);
  ctx.lineTo(-s * 0.2, s * 0.58);
  ctx.lineTo(0, s * 0.2);
  ctx.lineTo(s * 0.2, s * 0.58);
  ctx.lineTo(s * 0.52, s * 0.72);
  ctx.lineTo(s * 0.15, s * 0.12);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, 0, s * 0.22, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawCuteSnowman(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#9ac4e2';
  ctx.lineWidth = s * 0.07;
  ctx.beginPath();
  ctx.arc(0, s * 0.38, s * 0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, -s * 0.28, s * 0.36, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#e85b6a';
  ctx.fillRect(-s * 0.34, -s * 0.02, s * 0.68, s * 0.15);
  ctx.fillRect(s * 0.12, s * 0.08, s * 0.14, s * 0.32);
  ctx.fillStyle = '#3b4a62';
  ctx.fillRect(-s * 0.36, -s * 0.63, s * 0.72, s * 0.1);
  ctx.fillRect(-s * 0.22, -s * 0.96, s * 0.44, s * 0.34);
  ctx.fillStyle = '#333b48';
  ctx.beginPath();
  ctx.arc(-s * 0.12, -s * 0.33, s * 0.045, 0, Math.PI * 2);
  ctx.arc(s * 0.12, -s * 0.33, s * 0.045, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f58b3d';
  ctx.beginPath();
  ctx.moveTo(0, -s * 0.28);
  ctx.lineTo(s * 0.24, -s * 0.22);
  ctx.lineTo(0, -s * 0.18);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 138, 165, 0.55)';
  ctx.beginPath();
  ctx.arc(-s * 0.2, -s * 0.22, s * 0.065, 0, Math.PI * 2);
  ctx.arc(s * 0.2, -s * 0.22, s * 0.065, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawCuteBear(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = '#c48a52';
  ctx.beginPath();
  ctx.arc(-s * 0.42, -s * 0.38, s * 0.22, 0, Math.PI * 2);
  ctx.arc(s * 0.42, -s * 0.38, s * 0.22, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, 0, s * 0.56, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f5dfc2';
  ctx.beginPath();
  ctx.ellipse(0, s * 0.15, s * 0.24, s * 0.18, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#3b2819';
  ctx.beginPath();
  ctx.arc(-s * 0.2, -s * 0.08, s * 0.065, 0, Math.PI * 2);
  ctx.arc(s * 0.2, -s * 0.08, s * 0.065, 0, Math.PI * 2);
  ctx.arc(0, s * 0.08, s * 0.075, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(244, 132, 148, 0.55)';
  ctx.beginPath();
  ctx.arc(-s * 0.33, s * 0.1, s * 0.09, 0, Math.PI * 2);
  ctx.arc(s * 0.33, s * 0.1, s * 0.09, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#df4853';
  ctx.beginPath();
  ctx.moveTo(-s * 0.42, -s * 0.42);
  ctx.lineTo(s * 0.06, -s * 1.02);
  ctx.lineTo(s * 0.42, -s * 0.42);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.roundRect(-s * 0.46, -s * 0.52, s * 0.92, s * 0.16, s * 0.08);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(s * 0.08, -s * 1.02, s * 0.12, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawCuteCandyCane(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.25);
  ctx.lineCap = 'round';
  ctx.lineWidth = s * 0.24;
  ctx.strokeStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(0, s * 0.6);
  ctx.lineTo(0, -s * 0.25);
  ctx.arc(s * 0.28, -s * 0.25, s * 0.28, Math.PI, 0, false);
  ctx.stroke();

  ctx.strokeStyle = '#e04850';
  ctx.lineWidth = s * 0.22;
  ctx.setLineDash([s * 0.16, s * 0.16]);
  ctx.beginPath();
  ctx.moveTo(0, s * 0.6);
  ctx.lineTo(0, -s * 0.25);
  ctx.arc(s * 0.28, -s * 0.25, s * 0.28, Math.PI, 0, false);
  ctx.stroke();
  ctx.restore();
}

function drawCuteMiniTree(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = '#8c5a3c';
  ctx.fillRect(-s * 0.12, s * 0.42, s * 0.24, s * 0.26);
  ctx.fillStyle = '#3f9668';
  for (let i = 0; i < 3; i++) {
    const ty = -s * 0.6 + i * s * 0.34;
    const hw = s * (0.28 + i * 0.16);
    ctx.beginPath();
    ctx.moveTo(0, ty);
    ctx.lineTo(-hw, ty + s * 0.44);
    ctx.lineTo(hw, ty + s * 0.44);
    ctx.closePath();
    ctx.fill();
  }
  drawTinyStar(ctx, 0, -s * 0.68, s * 0.18, '#f6c851');
  ctx.fillStyle = '#ef5b67';
  ctx.beginPath();
  ctx.arc(-s * 0.14, s * 0.06, s * 0.07, 0, Math.PI * 2);
  ctx.arc(s * 0.18, s * 0.28, s * 0.07, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawCuteGiftBox(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, boxCol: string, ribCol: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = boxCol;
  ctx.beginPath();
  ctx.roundRect(-s * 0.48, -s * 0.34, s * 0.96, s * 0.8, s * 0.1);
  ctx.fill();
  ctx.fillStyle = ribCol;
  ctx.fillRect(-s * 0.1, -s * 0.34, s * 0.2, s * 0.8);
  ctx.fillRect(-s * 0.48, -s * 0.04, s * 0.96, s * 0.18);
  ctx.beginPath();
  ctx.ellipse(-s * 0.2, -s * 0.44, s * 0.18, s * 0.11, -0.35, 0, Math.PI * 2);
  ctx.ellipse(s * 0.2, -s * 0.44, s * 0.18, s * 0.11, 0.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawCuteCocoa(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = '#df6f58';
  ctx.lineWidth = s * 0.13;
  ctx.beginPath();
  ctx.arc(s * 0.44, s * 0.08, s * 0.22, -Math.PI / 2, Math.PI / 2);
  ctx.stroke();
  ctx.fillStyle = '#df6f58';
  ctx.beginPath();
  ctx.roundRect(-s * 0.46, -s * 0.24, s * 0.92, s * 0.72, s * 0.18);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(-s * 0.2, -s * 0.26, s * 0.2, 0, Math.PI * 2);
  ctx.arc(0, -s * 0.34, s * 0.23, 0, Math.PI * 2);
  ctx.arc(s * 0.2, -s * 0.26, s * 0.2, 0, Math.PI * 2);
  ctx.fill();
  drawTinyHeart(ctx, 0, s * 0.12, s * 0.2, '#fff5ee');
  ctx.restore();
}

function drawCuteReindeer(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = '#7e5233';
  ctx.lineWidth = s * 0.1;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-s * 0.2, -s * 0.42);
  ctx.lineTo(-s * 0.48, -s * 0.88);
  ctx.moveTo(-s * 0.35, -s * 0.66);
  ctx.lineTo(-s * 0.18, -s * 0.8);
  ctx.moveTo(s * 0.2, -s * 0.42);
  ctx.lineTo(s * 0.48, -s * 0.88);
  ctx.moveTo(s * 0.35, -s * 0.66);
  ctx.lineTo(s * 0.18, -s * 0.8);
  ctx.stroke();
  ctx.fillStyle = '#b98253';
  ctx.beginPath();
  ctx.ellipse(0, 0, s * 0.48, s * 0.46, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#332014';
  ctx.beginPath();
  ctx.arc(-s * 0.17, -s * 0.08, s * 0.06, 0, Math.PI * 2);
  ctx.arc(s * 0.17, -s * 0.08, s * 0.06, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e63e4b';
  ctx.beginPath();
  ctx.arc(0, s * 0.12, s * 0.14, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.beginPath();
  ctx.arc(-s * 0.04, s * 0.08, s * 0.04, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawCuteMoonAndCloud(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = '#f6cc5e';
  ctx.beginPath();
  ctx.arc(0, -s * 0.1, s * 0.46, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#eee8ff';
  ctx.beginPath();
  ctx.arc(s * 0.2, -s * 0.2, s * 0.38, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(-s * 0.28, s * 0.34, s * 0.22, 0, Math.PI * 2);
  ctx.arc(0, s * 0.28, s * 0.28, 0, Math.PI * 2);
  ctx.arc(s * 0.3, s * 0.35, s * 0.21, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawPolaroidShell(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  caption: string,
  date: string,
  styleIndex: number
) {
  const style = CUTE_FRAMES[styleIndex % CUTE_FRAMES.length];
  const scale = w / 512;

  const paperGrad = ctx.createLinearGradient(0, 0, w, h);
  paperGrad.addColorStop(0, style.bgTop);
  paperGrad.addColorStop(1, style.bgBottom);
  ctx.fillStyle = paperGrad;
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = style.dotColor;
  const step = 30 * scale;
  for (let row = 0; row * step < h + step; row++) {
    for (let col = 0; col * step < w + step; col++) {
      const ox = (row % 2) * (step * 0.5);
      ctx.beginPath();
      ctx.arc(col * step + ox, row * step, 3.2 * scale, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.save();
  ctx.strokeStyle = style.borderColor;
  ctx.lineWidth = 2.4 * scale;
  ctx.setLineDash([7 * scale, 6 * scale]);
  ctx.beginPath();
  ctx.roundRect(10 * scale, 10 * scale, w - 20 * scale, h - 20 * scale, 16 * scale);
  ctx.stroke();
  ctx.restore();

  const bottomMidY = h - 66 * scale;
  const leftIconX = 64 * scale;
  const rightIconX = w - 64 * scale;
  const iconSize = 24 * scale;

  drawTinyStar(ctx, 20 * scale, 20 * scale, 7.5 * scale, style.accentColor);
  drawTinyStar(ctx, w - 20 * scale, 20 * scale, 7.5 * scale, style.accentColor);

  switch (style.kind) {
    case 'ribbon':
      drawCuteRibbonBow(ctx, leftIconX, bottomMidY, iconSize, style.accentColor);
      drawTinyHeart(ctx, rightIconX - 10 * scale, bottomMidY - 4 * scale, 13 * scale, style.accentColor);
      drawTinyHeart(ctx, rightIconX + 14 * scale, bottomMidY + 10 * scale, 9 * scale, '#f69ab8');
      break;
    case 'snowman':
      drawCuteSnowman(ctx, leftIconX, bottomMidY, iconSize * 0.95);
      drawTinySnowflake(ctx, rightIconX, bottomMidY, 17 * scale, style.accentColor);
      break;
    case 'gingerbread':
      drawCuteCandyCane(ctx, leftIconX, bottomMidY, iconSize);
      drawCuteGiftBox(ctx, rightIconX, bottomMidY + 2 * scale, iconSize * 0.92, '#e25b55', '#ffd876');
      break;
    case 'reindeer':
      drawCuteReindeer(ctx, leftIconX, bottomMidY + 4 * scale, iconSize * 0.95);
      drawTinyStar(ctx, rightIconX - 6 * scale, bottomMidY - 6 * scale, 11 * scale, '#ebb74e');
      drawTinyHeart(ctx, rightIconX + 12 * scale, bottomMidY + 10 * scale, 9 * scale, '#d9554a');
      break;
    case 'cocoa':
      drawCuteCocoa(ctx, leftIconX, bottomMidY + 2 * scale, iconSize * 0.95);
      drawTinyHeart(ctx, rightIconX, bottomMidY, 13 * scale, style.accentColor);
      drawTinyStar(ctx, rightIconX - 18 * scale, bottomMidY - 12 * scale, 7 * scale, '#f2b163');
      break;
    case 'starry':
      drawCuteMoonAndCloud(ctx, leftIconX, bottomMidY, iconSize);
      drawTinyStar(ctx, rightIconX, bottomMidY - 4 * scale, 14 * scale, '#f0be4a');
      drawTinyStar(ctx, rightIconX - 18 * scale, bottomMidY + 12 * scale, 8 * scale, style.accentColor);
      break;
    case 'minitree':
      drawCuteMiniTree(ctx, leftIconX, bottomMidY + 2 * scale, iconSize);
      drawCuteGiftBox(ctx, rightIconX, bottomMidY + 2 * scale, iconSize * 0.9, '#e9646d', '#ffe08a');
      break;
    case 'bear':
      drawCuteBear(ctx, leftIconX, bottomMidY + 6 * scale, iconSize * 0.92);
      drawTinySnowflake(ctx, rightIconX, bottomMidY, 15 * scale, style.accentColor);
      break;
  }

  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  const mainLabel = caption || style.tagText;
  ctx.fillStyle = style.accentColor;
  ctx.font = `600 ${Math.round(22 * scale)}px "Songti SC", "PingFang SC", Georgia, serif`;
  ctx.fillText(mainLabel, w / 2, date ? bottomMidY - 10 * scale : bottomMidY, w - 186 * scale);

  if (date) {
    ctx.fillStyle = '#8b7762';
    ctx.font = `italic ${Math.round(15 * scale)}px Georgia, serif`;
    ctx.fillText(date, w / 2, bottomMidY + 16 * scale);
  }
}

// Lightweight shared loading-card textures (only 8 canvases created once, instant 0ms mount!)
let cachedLoadingTextures: THREE.CanvasTexture[] | null = null;
function getLoadingCardTexture(styleIndex: number): THREE.CanvasTexture {
  if (!cachedLoadingTextures) {
    cachedLoadingTextures = CUTE_FRAMES.map((style, idx) => {
      const w = 320;
      const h = 390;
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d')!;
      drawPolaroidShell(ctx, w, h, '', '', idx);

      const px = 18;
      const py = 18;
      const pw = w - 36;
      const ph = 285;
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(px, py, pw, ph, 10);
      ctx.clip();
      const g = ctx.createLinearGradient(px, py, px, py + ph);
      g.addColorStop(0, style.accentSoft);
      g.addColorStop(1, style.bgTop);
      ctx.fillStyle = g;
      ctx.fillRect(px, py, pw, ph);
      drawTinySnowflake(ctx, px + pw / 2, py + ph * 0.45, 32, style.accentColor);
      ctx.fillStyle = style.accentColor;
      ctx.font = '500 16px "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('正在冲印回忆 ✨', px + pw / 2, py + ph * 0.72);
      ctx.restore();

      return configureCrispTexture(canvas);
    });
  }
  return cachedLoadingTextures[styleIndex % cachedLoadingTextures.length];
}

export function createCuteBackCardTexture(): THREE.CanvasTexture {
  const w = 320;
  const h = 390;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#fdf5eb');
  grad.addColorStop(1, '#f4e4d4');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = 'rgba(218, 134, 146, 0.22)';
  for (let y = 24; y < h; y += 36) {
    for (let x = 22; x < w; x += 36) {
      ctx.beginPath();
      ctx.arc(x + ((y / 36) % 2) * 18, y, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.strokeStyle = 'rgba(202, 154, 92, 0.55)';
  ctx.lineWidth = 3;
  ctx.setLineDash([8, 6]);
  ctx.strokeRect(14, 14, w - 28, h - 28);
  ctx.setLineDash([]);

  drawCuteRibbonBow(ctx, w / 2, 128, 34, '#df6e85');
  drawTinySnowflake(ctx, 74, 86, 16, '#84b2d8');
  drawTinySnowflake(ctx, w - 74, 296, 16, '#84b2d8');
  drawTinyHeart(ctx, w - 72, 92, 12, '#e87e95');
  drawTinyHeart(ctx, 76, 296, 12, '#e87e95');

  ctx.fillStyle = '#9c6b4e';
  ctx.font = '600 22px "Songti SC", Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('欢欢 · 圣诞快乐', w / 2, 214);
  ctx.fillStyle = '#c49666';
  ctx.font = 'italic 16px Georgia, serif';
  ctx.fillText('Our Winter Memories ✦', w / 2, 248);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

const PLACEHOLDER_SCENES: Array<{
  caption: string;
  date: string;
  bgA: string;
  bgB: string;
  accent: string;
}> = [
  { caption: '初遇的那个冬天', date: '12.25', bgA: '#172844', bgB: '#09111f', accent: '#ffd984' },
  { caption: '一起看过最亮的雪', date: 'Winter', bgA: '#2d1834', bgB: '#12081a', accent: '#ffb7d5' },
  { caption: '手心的温度刚刚好', date: 'Warmth', bgA: '#3a1a1c', bgB: '#16090b', accent: '#ffcf86' },
  { caption: '星河滚烫，你是人间理想', date: 'Starlight', bgA: '#0f2d38', bgB: '#07131a', accent: '#9ae6ff' },
  { caption: '每一帧都想珍藏', date: 'Memories', bgA: '#183829', bgB: '#091711', accent: '#f3d078' },
  { caption: '岁岁年年，万喜万般宜', date: 'Always', bgA: '#381e2c', bgB: '#150a11', accent: '#ffc2d9' },
  { caption: '落雪成诗，与你共赏', date: 'Snowfall', bgA: '#162442', bgB: '#080e1d', accent: '#b8e2ff' },
  { caption: '欢欢，平安喜乐不止圣诞', date: 'Merry Xmas', bgA: '#2c2214', bgB: '#120d07', accent: '#ffe091' }
];

function createPlaceholderTexture(scene: (typeof PLACEHOLDER_SCENES)[number], index: number): LoadedPhoto {
  const w = 640;
  const h = 780;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  drawPolaroidShell(ctx, w, h, scene.caption, scene.date, index);

  const px = 36;
  const py = 36;
  const pw = w - 72;
  const ph = 568;

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(px, py, pw, ph, 14);
  ctx.clip();

  const grad = ctx.createRadialGradient(px + pw * 0.5, py + ph * 0.36, 20, px + pw * 0.5, py + ph * 0.5, pw * 0.85);
  grad.addColorStop(0, scene.bgA);
  grad.addColorStop(1, scene.bgB);
  ctx.fillStyle = grad;
  ctx.fillRect(px, py, pw, ph);

  drawTinyStar(ctx, px + pw / 2, py + ph * 0.45, 76, scene.accent);
  ctx.restore();

  return {
    texture: configureCrispTexture(canvas),
    caption: scene.caption,
    date: scene.date,
    isPlaceholder: true,
    ready: true
  };
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = url;
  });
}

function createPhotoPolaroidTexture(
  img: HTMLImageElement,
  caption: string,
  date: string,
  styleIndex: number,
  compact = false
): LoadedPhoto {
  const w = compact ? 512 : 800;
  const h = compact ? 624 : 976;
  const scale = w / 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  drawPolaroidShell(ctx, w, h, caption, date, styleIndex);

  const px = Math.round(28 * scale);
  const py = Math.round(28 * scale);
  const pw = w - px * 2;
  const ph = Math.round(456 * scale);
  const radius = Math.round(12 * scale);

  const imgRatio = img.naturalWidth / img.naturalHeight;
  const boxRatio = pw / ph;
  let sx = 0;
  let sy = 0;
  let sw = img.naturalWidth;
  let sh = img.naturalHeight;

  if (imgRatio > boxRatio) {
    sw = img.naturalHeight * boxRatio;
    sx = (img.naturalWidth - sw) * 0.5;
  } else {
    sh = img.naturalWidth / boxRatio;
    sy = (img.naturalHeight - sh) * 0.32;
  }

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(px, py, pw, ph, radius);
  ctx.clip();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, sx, sy, sw, sh, px, py, pw, ph);

  const vig = ctx.createRadialGradient(px + pw / 2, py + ph / 2, pw * 0.42, px + pw / 2, py + ph / 2, pw * 0.82);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(20,12,8,0.12)');
  ctx.fillStyle = vig;
  ctx.fillRect(px, py, pw, ph);
  ctx.restore();

  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.lineWidth = Math.max(2, 2.5 * scale);
  ctx.beginPath();
  ctx.roundRect(px, py, pw, ph, radius);
  ctx.stroke();
  ctx.restore();

  return {
    texture: configureCrispTexture(canvas),
    caption,
    date,
    isPlaceholder: false,
    ready: true
  };
}

/**
 * Streams photos progressively with a concurrent worker pool:
 * 1. Immediately mounts ALL cute Polaroid frames onto the tree (~0.1s after manifest.json).
 * 2. Downloads & renders each real photo concurrently (8 workers) and live-swaps each frame
 *    the instant it finishes — zero blocking, instant click-to-view!
 */
export async function streamAllPhotos(callbacks: ProgressivePhotoCallbacks): Promise<void> {
  try {
    const res = await fetch('./photos/manifest.json', {
      cache: 'no-cache',
      credentials: 'same-origin'
    });
    if (!res.ok) throw new Error('No manifest');
    const data = (await res.json()) as ManifestResponse;
    const list = data.photos ?? [];

    if (list.length === 0) {
      const placeholders = PLACEHOLDER_SCENES.map((s, idx) => createPlaceholderTexture(s, idx));
      callbacks.onInitialSlots(placeholders);
      callbacks.onAllDone?.(placeholders.length, placeholders.length);
      return;
    }

    // 1. Mount lightweight cute loading cards onto the tree IMMEDIATELY!
    const initialSlots: LoadedPhoto[] = list.map((item, idx) => {
      const filename = item.url.split('/').pop() ?? '';
      const override = SITE_CONFIG.photoCaptions[filename];
      return {
        texture: getLoadingCardTexture(idx),
        caption: override?.caption ?? item.caption ?? '',
        date: override?.date ?? item.date ?? '',
        isPlaceholder: false,
        ready: false
      };
    });
    callbacks.onInitialSlots(initialSlots);

    // 2. Concurrent worker pool (8 simultaneous downloads, never stalled by a single slow request)
    const useCompact = list.length > 24;
    const total = list.length;
    let nextIdx = 0;
    let loadedCount = 0;

    const worker = async () => {
      while (nextIdx < total) {
        const idx = nextIdx++;
        const item = list[idx];
        const filename = item.url.split('/').pop() ?? '';
        const override = SITE_CONFIG.photoCaptions[filename];
        const caption = override?.caption ?? item.caption ?? '';
        const date = override?.date ?? item.date ?? '';

        try {
          const img = await loadImage(item.url);
          const readyPhoto = createPhotoPolaroidTexture(img, caption, date, idx, useCompact);
          loadedCount++;
          callbacks.onPhotoReady(idx, readyPhoto, loadedCount, total);
        } catch {
          // Keep cute frame if an individual photo fails
        }
      }
    };

    const workers = Array.from({ length: Math.min(8, total) }, () => worker());
    await Promise.all(workers);
    callbacks.onAllDone?.(loadedCount, total);
  } catch {
    const placeholders = PLACEHOLDER_SCENES.map((s, idx) => createPlaceholderTexture(s, idx));
    callbacks.onInitialSlots(placeholders);
    callbacks.onAllDone?.(placeholders.length, placeholders.length);
  }
}
