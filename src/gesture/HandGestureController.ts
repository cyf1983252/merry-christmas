import type { HandLandmarker, NormalizedLandmark } from '@mediapipe/tasks-vision';

export type DetectedGesture = 'none' | 'fist' | 'open' | 'pinch' | 'victory';

export interface GestureCallbacks {
  onStatus: (text: string) => void;
  onGesture: (gesture: DetectedGesture) => void;
  onHandMove: (normX: number, normY: number) => void;
  onHandLost: () => void;
  onError: (msg: string) => void;
}

const HAND_CONNECTIONS: Array<[number, number]> = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17]
];

export class HandGestureController {
  private video: HTMLVideoElement;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private callbacks: GestureCallbacks;

  private landmarker: HandLandmarker | null = null;
  private stream: MediaStream | null = null;
  private active = false;
  private rafId = 0;
  private lastVideoTime = -1;

  // Debounce state to prevent jittery mode switching
  private pendingGesture: DetectedGesture = 'none';
  private pendingFrames = 0;
  private committedGesture: DetectedGesture = 'none';
  private lastPinchAt = 0;
  private lastVictoryAt = 0;

  constructor(
    video: HTMLVideoElement,
    canvas: HTMLCanvasElement,
    callbacks: GestureCallbacks
  ) {
    this.video = video;
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d')!;
    this.callbacks = callbacks;
  }

  public isActive(): boolean {
    return this.active;
  }

  private async ensureModel(): Promise<HandLandmarker> {
    if (this.landmarker) return this.landmarker;

    this.callbacks.onStatus('正在加载 AI 手势模型...');
    const vision = await import('@mediapipe/tasks-vision');

    let wasmBase = './mediapipe/wasm';
    try {
      const checkWasm = await fetch('./mediapipe/wasm/vision_wasm_internal.js', {
        method: 'HEAD',
        credentials: 'same-origin'
      });
      if (!checkWasm.ok || (checkWasm.headers.get('content-type') ?? '').includes('text/html')) {
        wasmBase = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21/wasm';
      }
    } catch {
      wasmBase = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21/wasm';
    }

    const filesetResolver = await vision.FilesetResolver.forVisionTasks(wasmBase);

    const modelCandidates = [
      './mediapipe/hand_landmarker.task',
      'https://cdn.jsdelivr.net/gh/google-ai-edge/mediapipe-samples@main/examples/hand_landmarker/android/app/src/main/assets/hand_landmarker.task',
      'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task'
    ];

    let modelUrl = modelCandidates[modelCandidates.length - 1];
    try {
      const localCheck = await fetch(modelCandidates[0], {
        method: 'HEAD',
        credentials: 'same-origin'
      });
      if (localCheck.ok && !(localCheck.headers.get('content-type') ?? '').includes('text/html')) {
        modelUrl = modelCandidates[0];
      } else {
        modelUrl = modelCandidates[1];
      }
    } catch {
      modelUrl = modelCandidates[1];
    }

    const createWithUrl = async (url: string) =>
      vision.HandLandmarker.createFromOptions(filesetResolver, {
        baseOptions: {
          modelAssetPath: url,
          delegate: 'GPU'
        },
        runningMode: 'VIDEO',
        numHands: 1,
        minHandDetectionConfidence: 0.55,
        minHandPresenceConfidence: 0.55,
        minTrackingConfidence: 0.55
      });

    try {
      this.landmarker = await createWithUrl(modelUrl);
    } catch {
      this.landmarker = await vision.HandLandmarker.createFromOptions(filesetResolver, {
        baseOptions: {
          modelAssetPath: modelCandidates[2],
          delegate: 'CPU'
        },
        runningMode: 'VIDEO',
        numHands: 1
      });
    }

    return this.landmarker;
  }

  public async start(): Promise<boolean> {
    if (this.active) return true;

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      this.callbacks.onError('当前环境不支持摄像头（需 HTTPS 链接），请继续用触屏/鼠标互动 ✨');
      return false;
    }

    try {
      this.callbacks.onStatus('正在请求摄像头权限...');
      this.stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 320 },
          height: { ideal: 240 }
        },
        audio: false
      });

      this.video.srcObject = this.stream;
      await this.video.play();

      this.canvas.width = this.video.videoWidth || 320;
      this.canvas.height = this.video.videoHeight || 240;

      await this.ensureModel();

      this.active = true;
      this.committedGesture = 'none';
      this.callbacks.onStatus('抬手试试 ✊ / 🖐️ / 👌 / ✌️');
      this.loop();
      return true;
    } catch (err) {
      this.stop();
      const message =
        err instanceof DOMException && err.name === 'NotAllowedError'
          ? '未授予摄像头权限，继续使用触屏/鼠标也一样丝滑 ✨'
          : 'AI 手势启动失败，已切回触屏/鼠标模式';
      this.callbacks.onError(message);
      return false;
    }
  }

  public stop() {
    this.active = false;
    cancelAnimationFrame(this.rafId);
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    this.video.srcObject = null;
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    this.callbacks.onHandLost();
  }

  private classifyHand(lm: NormalizedLandmark[]): DetectedGesture {
    const dist = (a: number, b: number) =>
      Math.hypot(lm[a].x - lm[b].x, lm[a].y - lm[b].y, (lm[a].z - lm[b].z) * 0.5);

    const palmScale = Math.max(dist(0, 9), 0.05);

    // Individual finger extension checks (tip farther from wrist than PIP joint)
    const indexUp = dist(8, 0) > dist(6, 0) * 1.14;
    const middleUp = dist(12, 0) > dist(10, 0) * 1.14;
    const ringUp = dist(16, 0) > dist(14, 0) * 1.12;
    const pinkyUp = dist(20, 0) > dist(18, 0) * 1.12;

    // 1. Pinch 👌: thumb tip (4) close to index tip (8)
    const pinchDist = dist(4, 8) / palmScale;
    if (pinchDist < 0.34) {
      return 'pinch';
    }

    // 2. Victory ✌️ (V-sign): index & middle extended, ring & pinky curled, fingers separated
    const vSpread = dist(8, 12) / palmScale;
    if (indexUp && middleUp && !ringUp && !pinkyUp && vSpread > 0.24) {
      return 'victory';
    }

    const extended = Number(indexUp) + Number(middleUp) + Number(ringUp) + Number(pinkyUp);
    if (extended >= 4) return 'open';
    if (extended <= 1) return 'fist';
    return 'none';
  }

  private drawLandmarks(lm: NormalizedLandmark[]) {
    const w = this.canvas.width;
    const h = this.canvas.height;
    this.ctx.clearRect(0, 0, w, h);

    this.ctx.strokeStyle = 'rgba(245, 212, 128, 0.88)';
    this.ctx.lineWidth = 2;
    this.ctx.beginPath();
    for (const [a, b] of HAND_CONNECTIONS) {
      this.ctx.moveTo(lm[a].x * w, lm[a].y * h);
      this.ctx.lineTo(lm[b].x * w, lm[b].y * h);
    }
    this.ctx.stroke();

    this.ctx.fillStyle = '#fff5d6';
    for (const p of lm) {
      this.ctx.beginPath();
      this.ctx.arc(p.x * w, p.y * h, 2.5, 0, Math.PI * 2);
      this.ctx.fill();
    }
  }

  private loop = () => {
    if (!this.active || !this.landmarker) return;
    this.rafId = requestAnimationFrame(this.loop);

    if (this.video.readyState < 2 || this.video.currentTime === this.lastVideoTime) {
      return;
    }
    this.lastVideoTime = this.video.currentTime;

    const result = this.landmarker.detectForVideo(this.video, performance.now());
    const hand = result.landmarks?.[0];

    if (!hand) {
      this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
      this.pendingFrames = 0;
      this.callbacks.onHandLost();
      this.callbacks.onStatus('请将手移入镜头');
      return;
    }

    this.drawLandmarks(hand);

    const palmX = (0.5 - hand[9].x) * 2;
    const palmY = (hand[9].y - 0.5) * 2;
    this.callbacks.onHandMove(palmX, palmY);

    const detected = this.classifyHand(hand);
    if (detected === this.pendingGesture) {
      this.pendingFrames++;
    } else {
      this.pendingGesture = detected;
      this.pendingFrames = 1;
    }

    if (this.pendingFrames >= 5 && detected !== 'none') {
      const now = performance.now();
      if (detected === 'pinch') {
        if (now - this.lastPinchAt > 1100) {
          this.lastPinchAt = now;
          this.committedGesture = 'pinch';
          this.callbacks.onStatus('👌 捏合 · 查看/退出照片');
          this.callbacks.onGesture('pinch');
        }
      } else if (detected === 'victory') {
        if (now - this.lastVictoryAt > 1050) {
          this.lastVictoryAt = now;
          this.committedGesture = 'victory';
          this.callbacks.onStatus('✌️ 比耶 · 切换下一张照片');
          this.callbacks.onGesture('victory');
        }
      } else if (detected !== this.committedGesture) {
        this.committedGesture = detected;
        this.callbacks.onStatus(detected === 'fist' ? '✊ 握拳 · 聚合圣诞树' : '🖐️ 张手 · 漫天星河');
        this.callbacks.onGesture(detected);
      }
    }
  };
}
