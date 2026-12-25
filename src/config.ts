import type { ThemeId } from './themes';

export interface PhotoItem {
  /** Relative URL inside public/photos/, e.g. 'photos/01.jpg' */
  url: string;
  /** Optional caption shown on the Polaroid bottom margin and viewer */
  caption?: string;
  /** Optional date string shown subtly on the Polaroid */
  date?: string;
}

export interface AccessControlConfig {
  /** Whether visitors must enter the access password before viewing photos & tree */
  enabled: boolean;
  /** SHA-256 hex digest of the access password (never stores plaintext in repo) */
  passwordSha256: string;
  /** Warm hint displayed on the password lock card */
  hint: string;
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
  /** Password lock configuration */
  accessControl: AccessControlConfig;
  /**
   * Optional manual caption overrides keyed by filename (without folder),
   * e.g. { "01.jpg": { caption: "第一次一起看雪", date: "2026.09.19" } }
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
  accessControl: {
    enabled: true,
    passwordSha256: 'b00f279c3361cd9b924749961fefa68accd8e2c12bc88921ee7d71704c87486e',
    hint: '提示：我们相恋的日子'
  },
  photoCaptions: {}
};
