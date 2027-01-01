// 효과음. gamemaker 로 만든 WAV(assets/sounds)를 쓰고, 아직 못 읽었거나 없으면 짧은 합성음으로 대신한다.

import { assetUrl } from '../assetUrl';

interface Tone { freq: number; duration: number; type?: OscillatorType; volume?: number; delay?: number }
interface Sound { volume: number; fallback: Tone[] }

const SOUNDS = {
  cursor: { volume: 0.18, fallback: [{ freq: 1000, duration: 0.03, volume: 0.04 }] },
  click: { volume: 0.5, fallback: [{ freq: 800, duration: 0.04, volume: 0.08 }] },
  start: { volume: 0.5, fallback: [{ freq: 784, duration: 0.1 }, { freq: 1047, duration: 0.2, delay: 0.09 }] },
  pause: { volume: 0.4, fallback: [{ freq: 494, duration: 0.05 }, { freq: 330, duration: 0.1, delay: 0.05 }] },
  hit_1: { volume: 0.55, fallback: [{ freq: 160, duration: 0.08, type: 'triangle' }] },
  hit_2: { volume: 0.55, fallback: [{ freq: 150, duration: 0.1, type: 'triangle' }] },
  hit_3: { volume: 0.55, fallback: [{ freq: 130, duration: 0.14, type: 'triangle', volume: 0.2 }] },
  combo_1: { volume: 0.5, fallback: [{ freq: 1047, duration: 0.2 }] },
  combo_2: { volume: 0.5, fallback: [{ freq: 1175, duration: 0.2 }] },
  combo_3: { volume: 0.5, fallback: [{ freq: 1319, duration: 0.2 }] },
  combo_4: { volume: 0.5, fallback: [{ freq: 1568, duration: 0.2 }] },
  combo_5: { volume: 0.55, fallback: [{ freq: 1760, duration: 0.25 }] },
  miss: { volume: 0.25, fallback: [{ freq: 180, duration: 0.15, type: 'triangle', volume: 0.12 }] },
  hint: {
    volume: 0.45,
    fallback: [
      { freq: 1200, duration: 0.08, volume: 0.08 }, { freq: 1600, duration: 0.08, volume: 0.06, delay: 0.06 },
      { freq: 2000, duration: 0.1, volume: 0.04, delay: 0.12 },
    ],
  },
  item_time: { volume: 0.4, fallback: [{ freq: 660, duration: 0.1 }, { freq: 1320, duration: 0.2, delay: 0.1 }] },
  item_hint: { volume: 0.45, fallback: [{ freq: 1568, duration: 0.1 }, { freq: 2350, duration: 0.2, delay: 0.1 }] },
  ice: { volume: 0.4, fallback: [{ freq: 2400, duration: 0.05, volume: 0.06 }, { freq: 1800, duration: 0.12, volume: 0.05, delay: 0.04 }] },
  reshuffle: { volume: 0.5, fallback: [{ freq: 300, duration: 0.1 }, { freq: 500, duration: 0.1, delay: 0.08 }] },
  nanhee: { volume: 0.6, fallback: [{ freq: 659, duration: 0.2 }, { freq: 1319, duration: 0.4, delay: 0.2 }] },
  tick: { volume: 0.5, fallback: [{ freq: 880, duration: 0.08, type: 'square', volume: 0.06 }] },
  win: {
    volume: 0.55,
    fallback: [
      { freq: 523, duration: 0.15 }, { freq: 659, duration: 0.15, delay: 0.12 },
      { freq: 784, duration: 0.15, delay: 0.24 }, { freq: 1047, duration: 0.3, volume: 0.18, delay: 0.36 },
    ],
  },
  gameover: {
    volume: 0.55,
    fallback: [
      { freq: 440, duration: 0.25, volume: 0.12 }, { freq: 370, duration: 0.25, volume: 0.12, delay: 0.2 },
      { freq: 330, duration: 0.25, volume: 0.12, delay: 0.4 }, { freq: 262, duration: 0.5, type: 'triangle', volume: 0.1, delay: 0.6 },
    ],
  },
} satisfies Record<string, Sound>;

export type SoundName = keyof typeof SOUNDS;
export const SOUND_NAMES = Object.keys(SOUNDS) as SoundName[];

/** 같은 소리는 이 안에 다시 나지 않는다(초). */
const REPEAT_GUARD = 0.04;
const MUTE_KEY = 'imagematch_muted';

export class SoundManager {
  private ctx: AudioContext | null = null;
  private _muted: boolean = localStorage.getItem(MUTE_KEY) === 'true';
  private buffers = new Map<SoundName, AudioBuffer>();
  private lastAt = new Map<SoundName, number>();

  get muted(): boolean { return this._muted; }

  toggleMute(): void {
    this._muted = !this._muted;
    localStorage.setItem(MUTE_KEY, String(this._muted));
  }

  /** 소리 파일을 읽어 둔다. 못 읽은 것은 합성음이 대신하므로 기다리지 않아도 된다. */
  async load(base = 'assets/sounds/'): Promise<void> {
    if (typeof OfflineAudioContext === 'undefined') return;
    // Decoding here does not need the user gesture a real AudioContext waits for
    const decoder = new OfflineAudioContext(1, 1, 44100);
    await Promise.all(SOUND_NAMES.map(async (name) => {
      try {
        const res = await fetch(assetUrl(`${base}${name}.wav`));
        if (res.ok) this.buffers.set(name, await decoder.decodeAudioData(await res.arrayBuffer()));
      } catch {
        // file:// or offline: keep the tones
      }
    }));
  }

  play(name: SoundName, delay = 0): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const at = ctx.currentTime + delay;
    if (at - (this.lastAt.get(name) ?? -1) < REPEAT_GUARD) return;
    this.lastAt.set(name, at);

    const sound: Sound = SOUNDS[name];
    const buffer = this.buffers.get(name);
    if (!buffer) {
      for (const tone of sound.fallback) this.playTone(ctx, tone, at);
      return;
    }
    const source = ctx.createBufferSource();
    const gain = ctx.createGain();
    source.buffer = buffer;
    gain.gain.value = sound.volume;
    source.connect(gain);
    gain.connect(ctx.destination);
    source.start(at);
  }

  private getCtx(): AudioContext | null {
    if (this._muted) return null;
    if (!this.ctx) {
      try {
        this.ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
      } catch {
        return null;
      }
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx;
  }

  private playTone(ctx: AudioContext, t: Tone, at: number): void {
    const start = at + (t.delay ?? 0);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = t.type ?? 'sine';
    osc.frequency.value = t.freq;
    gain.gain.setValueAtTime(t.volume ?? 0.15, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + t.duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + t.duration);
  }
}
