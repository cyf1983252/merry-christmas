/**
 * Hybrid Background Music Player:
 * 1. If a custom MP3 exists at `musicUrl` (e.g. public/music/bgm.mp3), plays it with smooth fade-in.
 * 2. Otherwise plays a warm built-in Web Audio API Celesta / Music Box Christmas medley
 *    (Silent Night + We Wish You a Merry Christmas), requiring zero external files or CDNs.
 * 3. Supports WeChat (`WeixinJSBridgeReady`) & mobile user-gesture audio unlocking.
 */

interface NoteEvent {
  midi: number;
  beats: number;
  harmony?: number;
}

// Gentle music-box medley (MIDI notes, 3/4 waltz feel)
const MELODY: NoteEvent[] = [
  // "Silent Night" opening phrase
  { midi: 67, beats: 1.5, harmony: 48 }, // G4
  { midi: 69, beats: 0.5 },              // A4
  { midi: 67, beats: 1.0 },              // G4
  { midi: 64, beats: 3.0, harmony: 52 }, // E4
  { midi: 67, beats: 1.5, harmony: 48 }, // G4
  { midi: 69, beats: 0.5 },              // A4
  { midi: 67, beats: 1.0 },              // G4
  { midi: 64, beats: 3.0, harmony: 52 }, // E4
  { midi: 74, beats: 2.0, harmony: 55 }, // D5
  { midi: 74, beats: 1.0 },              // D5
  { midi: 71, beats: 3.0, harmony: 55 }, // B4
  { midi: 72, beats: 2.0, harmony: 48 }, // C5
  { midi: 72, beats: 1.0 },              // C5
  { midi: 67, beats: 3.0, harmony: 52 }, // G4

  // "All is calm, all is bright"
  { midi: 69, beats: 2.0, harmony: 53 }, // A4
  { midi: 69, beats: 1.0 },              // A4
  { midi: 72, beats: 1.5, harmony: 53 }, // C5
  { midi: 71, beats: 0.5 },              // B4
  { midi: 69, beats: 1.0 },              // A4
  { midi: 67, beats: 1.5, harmony: 48 }, // G4
  { midi: 69, beats: 0.5 },              // A4
  { midi: 67, beats: 1.0 },              // G4
  { midi: 64, beats: 3.0, harmony: 52 }, // E4

  // "We Wish You a Merry Christmas" gentle music-box bridge
  { midi: 62, beats: 1.0, harmony: 55 }, // D4
  { midi: 67, beats: 1.0, harmony: 55 }, // G4
  { midi: 67, beats: 0.5 },              // G4
  { midi: 69, beats: 0.5 },              // A4
  { midi: 67, beats: 0.5 },              // G4
  { midi: 66, beats: 0.5 },              // F#4
  { midi: 64, beats: 1.0, harmony: 52 }, // E4
  { midi: 64, beats: 1.0 },              // E4
  { midi: 64, beats: 1.0 },              // E4
  { midi: 69, beats: 1.0, harmony: 57 }, // A4
  { midi: 69, beats: 0.5 },              // A4
  { midi: 71, beats: 0.5 },              // B4
  { midi: 69, beats: 0.5 },              // A4
  { midi: 67, beats: 0.5 },              // G4
  { midi: 66, beats: 1.0, harmony: 50 }, // F#4
  { midi: 62, beats: 1.0 },              // D4
  { midi: 62, beats: 1.0 },              // D4
  { midi: 71, beats: 1.0, harmony: 55 }, // B4
  { midi: 71, beats: 0.5 },              // B4
  { midi: 72, beats: 0.5 },              // C5
  { midi: 71, beats: 0.5 },              // B4
  { midi: 69, beats: 0.5 },              // A4
  { midi: 67, beats: 1.0, harmony: 52 }, // G4
  { midi: 64, beats: 1.0 },              // E4
  { midi: 62, beats: 0.5 },              // D4
  { midi: 62, beats: 0.5 },              // D4
  { midi: 64, beats: 1.0, harmony: 48 }, // E4
  { midi: 69, beats: 1.0, harmony: 50 }, // A4
  { midi: 66, beats: 1.0 },              // F#4
  { midi: 67, beats: 3.0, harmony: 55 }  // G4
];

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export class MusicPlayer {
  private musicUrl: string;
  private onStateChange: (playing: boolean) => void;

  private audioEl: HTMLAudioElement | null = null;
  private useCustomAudio = false;
  private checkedCustom = false;
  private playing = false;

  // Web Audio music box synthesizer
  private audioCtx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private delayNode: DelayNode | null = null;
  private synthTimer: number | null = null;
  private noteIndex = 0;

  constructor(musicUrl: string, onStateChange: (playing: boolean) => void) {
    this.musicUrl = musicUrl;
    this.onStateChange = onStateChange;

    // Hook WeChat JSBridge auto-unlock if inside WeChat browser
    document.addEventListener(
      'WeixinJSBridgeReady',
      () => {
        if (this.playing) {
          void this.play();
        }
      },
      false
    );
  }

  private async detectCustomAudio(): Promise<boolean> {
    if (this.checkedCustom) return this.useCustomAudio;
    this.checkedCustom = true;

    if (!this.musicUrl) {
      this.useCustomAudio = false;
      return false;
    }

    try {
      const res = await fetch(this.musicUrl, {
        method: 'HEAD',
        credentials: 'same-origin'
      });
      const contentType = res.headers.get('content-type') ?? '';
      // Avoid Vite dev server returning index.html 200 for missing files
      if (res.ok && !contentType.includes('text/html')) {
        this.useCustomAudio = true;
        this.audioEl = new Audio(this.musicUrl);
        this.audioEl.loop = true;
        this.audioEl.preload = 'auto';
        this.audioEl.volume = 0.72;
        return true;
      }
    } catch {
      // Fallback cleanly to built-in music box
    }

    this.useCustomAudio = false;
    return false;
  }

  private ensureSynth() {
    if (this.audioCtx) return;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.audioCtx = new AudioCtx();

    this.masterGain = this.audioCtx.createGain();
    this.masterGain.gain.value = 0.24;

    // Warm dreamy stereo echo for music-box sparkle
    this.delayNode = this.audioCtx.createDelay(1.0);
    this.delayNode.delayTime.value = 0.34;
    const feedback = this.audioCtx.createGain();
    feedback.gain.value = 0.32;
    const filter = this.audioCtx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 2600;

    this.masterGain.connect(this.audioCtx.destination);
    this.masterGain.connect(this.delayNode);
    this.delayNode.connect(filter);
    filter.connect(feedback);
    feedback.connect(this.delayNode);
    filter.connect(this.audioCtx.destination);
  }

  private playCelestaNote(midi: number, durationSec: number, gainLevel = 0.55) {
    if (!this.audioCtx || !this.masterGain) return;
    const now = this.audioCtx.currentTime;
    const freq = midiToFreq(midi);

    const osc1 = this.audioCtx.createOscillator();
    const osc2 = this.audioCtx.createOscillator();
    const env = this.audioCtx.createGain();

    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, now);

    // Soft bell overtone (2x harmonic)
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(freq * 2, now);

    const harmonicGain = this.audioCtx.createGain();
    harmonicGain.gain.setValueAtTime(0.14, now);
    harmonicGain.gain.exponentialRampToValueAtTime(0.001, now + Math.min(durationSec * 0.7, 0.9));

    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(gainLevel, now + 0.018);
    env.gain.exponentialRampToValueAtTime(0.0008, now + durationSec + 0.65);

    osc1.connect(env);
    osc2.connect(harmonicGain);
    harmonicGain.connect(env);
    env.connect(this.masterGain);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + durationSec + 0.72);
    osc2.stop(now + durationSec + 0.72);
  }

  private scheduleNextNote() {
    if (!this.playing) return;
    const evt = MELODY[this.noteIndex % MELODY.length];
    this.noteIndex = (this.noteIndex + 1) % MELODY.length;

    const beatSec = 0.56;
    const durSec = evt.beats * beatSec;

    this.playCelestaNote(evt.midi, durSec, 0.55);
    if (evt.harmony) {
      this.playCelestaNote(evt.harmony, durSec * 1.4, 0.25);
      // Add warm 5th softly
      this.playCelestaNote(evt.harmony + 7, durSec * 1.2, 0.16);
    }

    this.synthTimer = window.setTimeout(() => {
      this.scheduleNextNote();
    }, durSec * 1000);
  }

  public async play() {
    const hasCustom = await this.detectCustomAudio();
    this.playing = true;

    if (hasCustom && this.audioEl) {
      try {
        await this.audioEl.play();
        this.onStateChange(true);
        return;
      } catch {
        // Fallback to synth if custom mp3 fails to play
      }
    }

    this.ensureSynth();
    if (this.audioCtx && this.audioCtx.state === 'suspended') {
      await this.audioCtx.resume();
    }
    if (this.synthTimer === null) {
      this.scheduleNextNote();
    }
    this.onStateChange(true);
  }

  public pause() {
    this.playing = false;
    if (this.audioEl) {
      this.audioEl.pause();
    }
    if (this.synthTimer !== null) {
      clearTimeout(this.synthTimer);
      this.synthTimer = null;
    }
    this.onStateChange(false);
  }

  public async toggle() {
    if (this.playing) {
      this.pause();
    } else {
      await this.play();
    }
  }

  public isPlaying(): boolean {
    return this.playing;
  }
}
