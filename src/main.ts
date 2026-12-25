import './styles.css';
import { SITE_CONFIG } from './config';
import { THEMES, THEME_ORDER, type ThemeId } from './themes';
import { loadAllPhotos } from './photoLoader';
import { ChristmasScene, type SceneMode } from './scene/ChristmasScene';
import { MusicPlayer } from './audio/MusicPlayer';
import { HandGestureController } from './gesture/HandGestureController';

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
  const btnEnter = byId<HTMLButtonElement>('btn-enter');
  const hudTop = byId('hud-top');
  const hudBottom = byId('hud-bottom');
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

  // Initialize 3D Scene
  const scene = new ChristmasScene(canvasContainer, SITE_CONFIG.defaultTheme, {
    onModeChange: updateModeButton,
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

  // Load Polaroid photos
  const photos = await loadAllPhotos();
  scene.setPhotos(photos);

  // Music Player
  const music = new MusicPlayer(SITE_CONFIG.musicUrl, (isPlaying) => {
    btnMusic.classList.toggle('playing', isPlaying);
  });

  // Opening Curtain Enter Button
  btnEnter.addEventListener('click', () => {
    introOverlay.classList.add('fade-out');
    hudTop.classList.remove('hidden');
    hudBottom.classList.remove('hidden');
    tipsVisible = true;
    syncTipsVisibility();
    scene.enterExperience();
    void music.play();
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
    if (e.key === 'ArrowRight') scene.focusNextPhoto(1);
    else if (e.key === 'ArrowLeft') scene.focusNextPhoto(-1);
    else if (e.key === 'Escape') scene.clearFocus();
    else if (e.key === ' ') {
      e.preventDefault();
      scene.clearFocus();
      scene.toggleMode();
    }
  });

  // Optional AI Hand Gesture Controller (panel & prompts stay visible until user closes)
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
