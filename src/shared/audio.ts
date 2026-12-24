import type { Sfx } from './types';
import { getPrefs, onPrefs } from '../storage/prefs';

/** Tiny square/noise synth in the spirit of PC speaker and early sound cards. */
class SfxEngine implements Sfx {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;

  constructor() {
    onPrefs(() => this.applyVolume());
  }

  /** Must be called from a user gesture at least once. */
  unlock(): void {
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.master = this.ctx.createGain();
      this.master.connect(this.ctx.destination);
      this.applyVolume();
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  suspend(): void {
    if (this.ctx?.state === 'running') void this.ctx.suspend();
  }

  private applyVolume(): void {
    if (!this.master) return;
    const p = getPrefs();
    this.master.gain.value = p.muted ? 0 : p.volume * 0.5;
  }

  private ready(): AudioContext | null {
    if (!this.ctx || !this.master || this.ctx.state !== 'running') return null;
    return this.ctx;
  }

  tone(freq: number, dur = 0.08, type: OscillatorType = 'square', vol = 0.3, slideTo?: number): void {
    const ctx = this.ready();
    if (!ctx || !this.master) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(1, slideTo), t + dur);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain).connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  noise(dur = 0.2, vol = 0.3, filterFreq = 2000): void {
    const ctx = this.ready();
    if (!ctx || !this.master) return;
    if (!this.noiseBuf) {
      this.noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(filterFreq, t);
    filter.frequency.exponentialRampToValueAtTime(100, t + dur);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter).connect(gain).connect(this.master);
    src.start(t);
    src.stop(t + dur + 0.02);
  }

  private seq(notes: number[], step: number, type: OscillatorType = 'square'): void {
    notes.forEach((f, i) => setTimeout(() => this.tone(f, step * 1.2, type, 0.25), i * step * 1000));
  }

  blip() { this.tone(880, 0.04); }
  select() { this.tone(660, 0.05, 'square', 0.2, 990); }
  hit() { this.tone(220, 0.08, 'square', 0.3, 110); }
  boom() { this.noise(0.5, 0.5, 1200); }
  pickup() { this.seq([880, 1320], 0.05); }
  jump() { this.tone(300, 0.15, 'square', 0.25, 700); }
  laser() { this.tone(1400, 0.12, 'sawtooth', 0.15, 200); }
  win() { this.seq([523, 659, 784, 1047], 0.1); }
  lose() { this.seq([392, 330, 262, 196], 0.14, 'triangle'); }
}

export const sfx = new SfxEngine();
