import './styles.css';
import { SITE_CONFIG } from './config';
import { THEMES, THEME_ORDER, type ThemeId } from './themes';
import { streamAllPhotos } from './photoLoader';
import { ChristmasScene, type SceneMode } from './scene/ChristmasScene';
import { MusicPlayer } from './audio/MusicPlayer';
import { HandGestureController } from './gesture/HandGestureController';
import { isSessionUnlocked, markSessionUnlocked, verifyPassword } from './auth/passwordGate';

function byId<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing element #${id}`);
  return el as T;
}

async function bootstrap() {
  document.title = `${SITE_CONFIG.title} ✨`;
  byId('intro-badge').textContent = SITE_CONFIG.badge;
  byId('intro-title').textContent = SITE_CONFIG.title;
  byId('intro-subtitle').textContent = SITE_CONFIG.subtitle;
  byId('hud-title').textContent = SITE_CONFIG.title;
  byId('hud-subtitle').textContent = SITE_CONFIG.hudSubtitle;

  const canvasContainer = byId('canvas-container');
  const introOverlay = byId('intro-overlay');
  const introCard = byId('intro-card');
  const lockForm = byId<HTMLFormElement>('lock-form');
  const lockHint = byId('lock-hint');
  const lockInput = byId<HTMLInputElement>('lock-input');
  const lockError = byId('lock-error');
  const btnTogglePwd = byId<HTMLButtonElement>('btn-toggle-pwd');
  const btnEnterText = byId('btn-enter-text');

  const hudTop = byId('hud-top');
  const hudBottom = byId('hud-bottom');
  const btnTime = byId<HTMLButtonElement>('btn-time');
  const timeLabel = byId('time-label');
  const btnTipsOpen = byId<HTMLButtonElement>('btn-tips-open');
  const tipsCard = byId('tips-card');
  const btnTipsClose = byId<HTMLButtonElement>('btn-tips-close');
  const btnMusic = byId<HTMLButtonElement>('btn-music');
  const btnUiToggle = byId<HTMLButtonElement>('btn-ui-toggle');
  const btnUiRestore = byId<HTMLButtonElement>('btn-ui-restore');
  const btnMode = byId<HTMLButtonElement>('btn-mode');
  const modeIcon = byId('mode-icon');
  const modeLabel = byId('mode-label');
  const btnGallery = byId<HTMLButtonElement>('btn-gallery');
  const btnGesture = byId<HTMLButtonElement>('btn-gesture');
  const gestureLabel = byId('gesture-label');
  const themeSwitcher = byId('theme-switcher');

  const photoControls = byId('photo-controls');
  const photoCaption = byId('photo-caption');
  const photoCounter = byId('photo-counter');
  const btnPhotoPrev = byId<HTMLButtonElement>('btn-photo-prev');
  const btnPhotoNext = byId<HTMLButtonElement>('btn-photo-next');
  const btnPhotoClose = byId<HTMLButtonElement>('btn-photo-close');

  const gesturePanel = byId('gesture-panel');
  const btnGestureClose = byId<HTMLButtonElement>('btn-gesture-close');
  const gestureVideo = byId<HTMLVideoElement>('gesture-video');
  const gestureCanvas = byId<HTMLCanvasElement>('gesture-canvas');
  const gestureStatus = byId('gesture-status');
  const toastEl = byId('toast');

  let toastTimer: number | null = null;
  const showToast = (msg: string, ms = 2400) => {
    toastEl.textContent = msg;
    toastEl.classList.remove('hidden');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      toastEl.classList.add('hidden');
    }, ms);
  };

  // Persistent tips card state (only changes when user clicks ✕ or ?)
  let tipsVisible = true;
  const syncTipsVisibility = () => {
    tipsCard.classList.toggle('hidden', !tipsVisible);
    btnTipsOpen.classList.toggle('active', tipsVisible);
  };

  btnTipsClose.addEventListener('click', () => {
    tipsVisible = false;
    syncTipsVisibility();
  });

  btnTipsOpen.addEventListener('click', () => {
    tipsVisible = !tipsVisible;
    syncTipsVisibility();
  });

  const updateModeButton = (mode: SceneMode) => {
    if (mode === 'tree') {
      modeIcon.textContent = '✨';
      modeLabel.textContent = '散开星河';
    } else {
      modeIcon.textContent = '🎄';
      modeLabel.textContent = '聚成圣诞树';
    }
  };

  // Initialize 3D Snowy Wonderland Scene (renders atmospheric winter sky & snowfall behind lock card)
  const scene = new ChristmasScene(canvasContainer, SITE_CONFIG.defaultTheme, {
    onModeChange: updateModeButton,
    onTimeLabelChange: (label) => {
      timeLabel.textContent = label;
    },
    onFocusChange: (index, total, caption) => {
      if (index === null) {
        photoControls.classList.add('hidden');
        btnGallery.classList.remove('active');
      } else {
        photoCaption.textContent = caption;
        photoCounter.textContent = `${index + 1} / ${total}`;
        photoControls.classList.remove('hidden');
        btnGallery.classList.add('active');
      }
    }
  });

  scene.setTheme(SITE_CONFIG.defaultTheme);
  timeLabel.textContent = scene.getTimeLabel();

  // Time-of-day switcher pill
  btnTime.addEventListener('click', () => {
    const { mode, label } = scene.cycleTimeMode();
    timeLabel.textContent = label;
    if (mode === 'cycle') {
      showToast('已开启「时光流转」：天色将平滑循环演示晨曦→雪昼→黄昏→星夜 ✨', 2800);
    } else if (mode === 'realtime') {
      showToast('已切回「实时天色」：跟随当前真实时间明暗变化', 2200);
    }
  });

  // Build Theme Switcher chips
  let currentTheme: ThemeId = SITE_CONFIG.defaultTheme;
  const themeButtons = new Map<ThemeId, HTMLButtonElement>();

  for (const id of THEME_ORDER) {
    const palette = THEMES[id];
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = `theme-chip${id === currentTheme ? ' active' : ''}`;
    chip.innerHTML = `<span class="theme-dot" style="background:${palette.swatch};color:${palette.swatch}"></span><span>${palette.name}</span>`;
    chip.addEventListener('click', () => {
      if (currentTheme === id) return;
      themeButtons.get(currentTheme)?.classList.remove('active');
      currentTheme = id;
      chip.classList.add('active');
      scene.setTheme(id);
    });
    themeButtons.set(id, chip);
    themeSwitcher.appendChild(chip);
  }

  // Music Player (only plays after password unlock)
  const music = new MusicPlayer(SITE_CONFIG.musicUrl, (isPlaying) => {
    btnMusic.classList.toggle('playing', isPlaying);
  });

  // Configure Password Lock Gate
  const { enabled: lockEnabled, passwordSha256, hint } = SITE_CONFIG.accessControl;
  let unlocked = !lockEnabled || isSessionUnlocked(passwordSha256);
  let photosLoaded = false;

  if (hint) {
    lockHint.textContent = `🔒 ${hint}`;
  } else {
    lockHint.style.display = 'none';
  }

  if (unlocked) {
    lockForm.classList.add('lock-hidden-fields');
    btnEnterText.textContent = '点亮圣诞树 ✨';
  }

  btnTogglePwd.addEventListener('click', () => {
    const isHidden = lockInput.type === 'password';
    lockInput.type = isHidden ? 'text' : 'password';
    btnTogglePwd.textContent = isHidden ? '🙈' : '👁';
  });

  lockInput.addEventListener('input', () => {
    lockError.textContent = '';
  });

  const enterAndReveal = () => {
    introOverlay.classList.add('fade-out');
    hudTop.classList.remove('hidden');
    hudBottom.classList.remove('hidden');
    tipsVisible = true;
    syncTipsVisibility();
    scene.enterExperience();
    void music.play();

    // Stream personal photos progressively AFTER password gate is passed!
    // Cute frames mount immediately (~0.1s), and real photos pop in live as each finishes downloading!
    if (!photosLoaded) {
      photosLoaded = true;
      void streamAllPhotos({
        onInitialSlots: (slots) => {
          scene.setPhotos(slots);
          if (slots.length > 0 && !slots[0].ready) {
            showToast(`正在冲印 ${slots.length} 张回忆照片，已可随时点击查看 ✨`, 2400);
          }
        },
        onPhotoReady: (idx, photo) => {
          scene.updatePhotoAt(idx, photo);
        },
        onAllDone: (loadedCount) => {
          if (loadedCount > 0) {
            showToast(`✨ ${loadedCount} 张专属回忆照片已全部点亮`, 2000);
          }
        }
      });
    }
  };

  lockForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (unlocked) {
      enterAndReveal();
      return;
    }

    const typed = lockInput.value.trim();
    if (!typed) {
      lockError.textContent = '请先输入密码哦 ✨';
      introCard.classList.remove('shake');
      void introCard.offsetWidth;
      introCard.classList.add('shake');
      lockInput.focus();
      return;
    }

    const ok = await verifyPassword(typed, passwordSha256);
    if (!ok) {
      lockError.textContent = '密码不太对哦，再想想我们相恋的日子 ✨';
      introCard.classList.remove('shake');
      void introCard.offsetWidth;
      introCard.classList.add('shake');
      lockInput.select();
      return;
    }

    unlocked = true;
    markSessionUnlocked(passwordSha256);
    lockError.textContent = '';
    enterAndReveal();
  });

  btnMusic.addEventListener('click', () => {
    void music.toggle();
  });

  // Pure view toggle (hide/show HUD)
  btnUiToggle.addEventListener('click', () => {
    hudTop.classList.add('hidden');
    hudBottom.classList.add('hidden');
    tipsCard.classList.add('hidden');
    btnUiRestore.classList.remove('hidden');
  });

  btnUiRestore.addEventListener('click', () => {
    hudTop.classList.remove('hidden');
    hudBottom.classList.remove('hidden');
    syncTipsVisibility();
    btnUiRestore.classList.add('hidden');
  });

  btnMode.addEventListener('click', () => {
    scene.clearFocus();
    scene.toggleMode();
  });

  btnGallery.addEventListener('click', () => {
    scene.focusNextPhoto(1);
  });

  btnPhotoPrev.addEventListener('click', () => scene.focusNextPhoto(-1));
  btnPhotoNext.addEventListener('click', () => scene.focusNextPhoto(1));
  btnPhotoClose.addEventListener('click', () => scene.clearFocus());

  window.addEventListener('keydown', (e) => {
    if (!unlocked || document.activeElement instanceof HTMLInputElement) return;
    if (e.key === 'ArrowRight') scene.focusNextPhoto(1);
    else if (e.key === 'ArrowLeft') scene.focusNextPhoto(-1);
    else if (e.key === 'Escape') scene.clearFocus();
    else if (e.key === ' ') {
      e.preventDefault();
      scene.clearFocus();
      scene.toggleMode();
    }
  });

  // Optional AI Hand Gesture Controller
  const gesture = new HandGestureController(gestureVideo, gestureCanvas, {
    onStatus: (text) => {
      gestureStatus.textContent = text;
    },
    onGesture: (g) => {
      if (g === 'fist') {
        scene.clearFocus();
        scene.setMode('tree');
      } else if (g === 'open') {
        scene.clearFocus();
        scene.setMode('scatter');
      } else if (g === 'pinch') {
        scene.togglePhotoFocus();
      } else if (g === 'victory') {
        scene.focusNextPhoto(1);
      }
    },
    onHandMove: (nx, ny) => {
      scene.applyGestureRotation(nx, ny);
    },
    onHandLost: () => {
      scene.clearGestureRotation();
    },
    onError: (msg) => {
      gesturePanel.classList.add('hidden');
      btnGesture.classList.remove('active');
      gestureLabel.textContent = '开启手势';
      showToast(msg, 3800);
    }
  });

  const stopGestureMode = () => {
    gesture.stop();
    gesturePanel.classList.add('hidden');
    btnGesture.classList.remove('active');
    gestureLabel.textContent = '开启手势';
  };

  btnGestureClose.addEventListener('click', stopGestureMode);

  let gestureBusy = false;
  btnGesture.addEventListener('click', async () => {
    if (gestureBusy) return;
    if (gesture.isActive()) {
      stopGestureMode();
      return;
    }

    gestureBusy = true;
    gestureLabel.textContent = '启动中...';
    gesturePanel.classList.remove('hidden');
    const ok = await gesture.start();
    gestureBusy = false;

    if (ok) {
      btnGesture.classList.add('active');
      gestureLabel.textContent = '关闭手势';
    }
  });
}

void bootstrap();
