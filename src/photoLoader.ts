import * as THREE from 'three';
import { SITE_CONFIG, type PhotoItem } from './config';

export interface LoadedPhoto {
  texture: THREE.CanvasTexture;
  caption: string;
  date: string;
  isPlaceholder: boolean;
}

interface ManifestResponse {
  photos?: PhotoItem[];
}

const PLACEHOLDER_SCENES: Array<{
  caption: string;
  date: string;
  bgA: string;
  bgB: string;
  accent: string;
  motif: 'moon' | 'tree' | 'stars' | 'hearts' | 'snowglobe' | 'lantern';
}> = [
  { caption: '初遇的那个冬天', date: '12.25', bgA: '#172844', bgB: '#09111f', accent: '#ffd984', motif: 'moon' },
  { caption: '一起看过最亮的雪', date: 'Winter', bgA: '#2d1834', bgB: '#12081a', accent: '#ffb7d5', motif: 'snowglobe' },
  { caption: '手心的温度刚刚好', date: 'Warmth', bgA: '#3a1a1c', bgB: '#16090b', accent: '#ffcf86', motif: 'lantern' },
  { caption: '星河滚烫，你是人间理想', date: 'Starlight', bgA: '#0f2d38', bgB: '#07131a', accent: '#9ae6ff', motif: 'stars' },
  { caption: '每一帧都想珍藏', date: 'Memories', bgA: '#183829', bgB: '#091711', accent: '#f3d078', motif: 'tree' },
  { caption: '岁岁年年，万喜万般宜', date: 'Always', bgA: '#381e2c', bgB: '#150a11', accent: '#ffc2d9', motif: 'hearts' },
  { caption: '落雪成诗，与你共赏', date: 'Snowfall', bgA: '#162442', bgB: '#080e1d', accent: '#b8e2ff', motif: 'stars' },
  { caption: '欢欢，平安喜乐不止圣诞', date: 'Merry Xmas', bgA: '#2c2214', bgB: '#120d07', accent: '#ffe091', motif: 'lantern' },
  { caption: '把浪漫存进拍立得', date: 'Polaroid', bgA: '#251a3d', bgB: '#0d0919', accent: '#e5b8ff', motif: 'moon' },
  { caption: '未来还有很多个冬天', date: 'Forever', bgA: '#12332c', bgB: '#071613', accent: '#a8f0d8', motif: 'tree' }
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

function drawPolaroidShell(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  caption: string,
  date: string
) {
  const paperGrad = ctx.createLinearGradient(0, 0, w, h);
  paperGrad.addColorStop(0, '#fcfaf4');
  paperGrad.addColorStop(1, '#eee7d8');
  ctx.fillStyle = paperGrad;
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = 'rgba(202, 170, 96, 0.36)';
  ctx.lineWidth = 4;
  ctx.strokeRect(10, 10, w - 20, h - 20);

  ctx.textBaseline = 'middle';
  if (caption) {
    ctx.fillStyle = '#383129';
    ctx.font = '500 34px "Songti SC", "STSong", "PingFang SC", Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText(caption, w / 2, h - 98, w - 92);
  }
  if (date) {
    ctx.fillStyle = '#927c58';
    ctx.font = 'italic 23px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText(date, w / 2, h - 46);
  }
}

function createPlaceholderTexture(scene: (typeof PLACEHOLDER_SCENES)[number]): LoadedPhoto {
  const w = 800;
  const h = 976;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  drawPolaroidShell(ctx, w, h, scene.caption, scene.date);

  const px = 44;
  const py = 44;
  const pw = w - 88;
  const ph = 712;

  ctx.save();
  ctx.beginPath();
  ctx.rect(px, py, pw, ph);
  ctx.clip();

  const grad = ctx.createRadialGradient(px + pw * 0.5, py + ph * 0.36, 24, px + pw * 0.5, py + ph * 0.5, pw * 0.85);
  grad.addColorStop(0, scene.bgA);
  grad.addColorStop(1, scene.bgB);
  ctx.fillStyle = grad;
  ctx.fillRect(px, py, pw, ph);

  let seed = scene.caption.charCodeAt(0) * 131 + scene.bgA.charCodeAt(2) * 17;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < 48; i++) {
    const sx = px + rand() * pw;
    const sy = py + rand() * ph;
    const r = 1.8 + rand() * 6.5;
    ctx.fillStyle = scene.accent;
    ctx.globalAlpha = 0.14 + rand() * 0.45;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  const cx = px + pw / 2;
  const cy = py + ph * 0.46;
  ctx.strokeStyle = scene.accent;
  ctx.fillStyle = scene.accent;

  if (scene.motif === 'moon') {
    ctx.shadowColor = scene.accent;
    ctx.shadowBlur = 38;
    ctx.beginPath();
    ctx.arc(cx, cy, 110, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = scene.bgA;
    ctx.beginPath();
    ctx.arc(cx + 42, cy - 22, 95, 0, Math.PI * 2);
    ctx.fill();
  } else if (scene.motif === 'tree') {
    ctx.shadowColor = scene.accent;
    ctx.shadowBlur = 28;
    ctx.lineWidth = 4;
    for (let tier = 0; tier < 4; tier++) {
      const topY = cy - 144 + tier * 58;
      const halfW = 44 + tier * 38;
      ctx.beginPath();
      ctx.moveTo(cx, topY);
      ctx.lineTo(cx - halfW, topY + 78);
      ctx.lineTo(cx + halfW, topY + 78);
      ctx.closePath();
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(cx, cy - 156, 13, 0, Math.PI * 2);
    ctx.fill();
  } else if (scene.motif === 'hearts') {
    ctx.shadowColor = scene.accent;
    ctx.shadowBlur = 34;
    ctx.beginPath();
    ctx.moveTo(cx, cy + 96);
    ctx.bezierCurveTo(cx - 150, cy + 8, cx - 132, cy - 118, cx, cy - 34);
    ctx.bezierCurveTo(cx + 132, cy - 118, cx + 150, cy + 8, cx, cy + 96);
    ctx.fill();
  } else if (scene.motif === 'snowglobe') {
    ctx.lineWidth = 4;
    ctx.shadowColor = scene.accent;
    ctx.shadowBlur = 26;
    ctx.beginPath();
    ctx.arc(cx, cy, 132, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillRect(cx - 80, cy + 120, 160, 26);
  } else if (scene.motif === 'lantern') {
    ctx.shadowColor = scene.accent;
    ctx.shadowBlur = 44;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 78, 108, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#fff9ea';
    ctx.beginPath();
    ctx.ellipse(cx, cy, 34, 52, 0, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.shadowColor = scene.accent;
    ctx.shadowBlur = 38;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      const r = i % 2 === 0 ? 118 : 32;
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
  }

  ctx.shadowBlur = 0;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.46)';
  ctx.font = '400 22px "PingFang SC", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('放入你们的照片即可替换 ✨', cx, py + ph - 42);

  ctx.strokeStyle = 'rgba(0, 0, 0, 0.24)';
  ctx.lineWidth = 5;
  ctx.strokeRect(px, py, pw, ph);
  ctx.restore();

  return {
    texture: configureCrispTexture(canvas),
    caption: scene.caption,
    date: scene.date,
    isPlaceholder: true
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
  compact = false
): LoadedPhoto {
  const w = compact ? 512 : 800;
  const h = compact ? 624 : 976;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  drawPolaroidShell(ctx, w, h, caption, date);

  const px = compact ? 27 : 42;
  const py = compact ? 27 : 42;
  const pw = w - px * 2;
  const ph = compact ? 458 : 718;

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
  ctx.rect(px, py, pw, ph);
  ctx.clip();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, sx, sy, sw, sh, px, py, pw, ph);

  const vig = ctx.createRadialGradient(px + pw / 2, py + ph / 2, pw * 0.4, px + pw / 2, py + ph / 2, pw * 0.8);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(18,12,6,0.14)');
  ctx.fillStyle = vig;
  ctx.fillRect(px, py, pw, ph);

  ctx.strokeStyle = 'rgba(0, 0, 0, 0.14)';
  ctx.lineWidth = 4;
  ctx.strokeRect(px, py, pw, ph);
  ctx.restore();

  return {
    texture: configureCrispTexture(canvas),
    caption,
    date,
    isPlaceholder: false
  };
}

export async function loadAllPhotos(): Promise<LoadedPhoto[]> {
  try {
    const res = await fetch('./photos/manifest.json', {
      cache: 'no-cache',
      credentials: 'same-origin'
    });
    if (!res.ok) throw new Error('No manifest');
    const data = (await res.json()) as ManifestResponse;
    const list = data.photos ?? [];
    if (list.length === 0) {
      return PLACEHOLDER_SCENES.map(createPlaceholderTexture);
    }

    const useCompact = list.length > 24;
    const loaded: Array<LoadedPhoto | null> = [];
    // Load in gentle batches of 10 so mobile browsers stay responsive and never spike memory
    for (let i = 0; i < list.length; i += 10) {
      const batch = list.slice(i, i + 10);
      const batchRes = await Promise.all(
        batch.map(async (item) => {
          const filename = item.url.split('/').pop() ?? '';
          const override = SITE_CONFIG.photoCaptions[filename];
          const caption = override?.caption ?? item.caption ?? '';
          const date = override?.date ?? item.date ?? '';
          try {
            const img = await loadImage(item.url);
            return createPhotoPolaroidTexture(img, caption, date, useCompact);
          } catch {
            return null;
          }
        })
      );
      loaded.push(...batchRes);
    }

    const valid = loaded.filter((x): x is LoadedPhoto => x !== null);
    if (valid.length === 0) {
      return PLACEHOLDER_SCENES.map(createPlaceholderTexture);
    }
    return valid;
  } catch {
    return PLACEHOLDER_SCENES.map(createPlaceholderTexture);
  }
}
