import type { ThemeId } from './themes';

export interface PhotoItem {
  /** Relative URL inside public/photos/, e.g. 'photos/01.jpg' */
  url: string;
  /** Optional caption shown on the Polaroid bottom margin and viewer */
  caption?: string;
  /** Optional date string shown subtly on the Polaroid */
  date?: string;
}

export interface SiteConfig {
  /** Main title on intro screen & top-left HUD */
  title: string;
  /** Romantic subtitle on intro screen */
  subtitle: string;
  /** Small top badge on intro screen */
  badge: string;
  /** Signature or small sub-line under top-left HUD title */
  hudSubtitle: string;
  /** Initial visual theme: 'luxury' | 'rose' | 'aurora' | 'hearth' */
  defaultTheme: ThemeId;
  /** Optional custom music URL (put your mp3 in public/music/bgm.mp3) */
  musicUrl: string;
  /**
   * Optional manual caption overrides keyed by filename (without folder),
   * e.g. { "01.jpg": { caption: "第一次一起看雪", date: "2025.12.25" } }
   */
  photoCaptions: Record<string, { caption?: string; date?: string }>;
}

export const SITE_CONFIG: SiteConfig = {
  title: '欢欢，圣诞快乐！',
  subtitle: '愿星河与雪光常伴左右，把我们的回忆点亮成一棵发光的圣诞树',
  badge: 'MERRY CHRISTMAS · 2026',
  hudSubtitle: 'Merry Christmas, Huanhuan ✨',
  defaultTheme: 'luxury',
  musicUrl: './music/bgm.mp3',
  photoCaptions: {}
};
