import type { Sfx } from '../../shared/types';

export interface Loop { name: string; bpm: number; wave: OscillatorType; mel: number[]; bass: number[] }

const _ = 0;

export const LOOPS: Loop[] = [
  {
    name: 'Hero March', bpm: 132, wave: 'square',
    mel: [72, _, 76, _, 79, _, 84, _, 83, _, 79, _, 76, _, 79, _, 77, _, 81, _, 84, _, 81, _, 79, _, 76, _, 74, _, 71, _],
    bass: [48, _, _, _, 55, _, _, _, 48, _, _, _, 55, _, _, _, 53, _, _, _, 57, _, _, _, 55, _, _, _, 43, _, _, _],
  },
  {
    name: 'Sneaky Steps', bpm: 116, wave: 'square',
    mel: [69, _, _, 72, _, _, 71, _, 69, _, _, _, 64, _, _, _, 69, _, _, 72, _, _, 74, _, 75, _, 74, _, 72, _, 71, _],
    bass: [45, _, 45, _, 52, _, 52, _, 45, _, 45, _, 52, _, 52, _, 41, _, 41, _, 48, _, 48, _, 40, _, 40, _, 47, _, 47, _],
  },
  {
    name: 'Spooky Hall', bpm: 84, wave: 'triangle',
    mel: [69, _, _, _, 68, _, _, _, 69, _, _, _, 65, _, _, _, 64, _, _, _, 65, _, _, _, 68, _, _, _, 71, _, 68, _],
    bass: [45, _, _, _, _, _, _, _, 44, _, _, _, _, _, _, _, 41, _, _, _, _, _, _, _, 40, _, _, _, _, _, _, _],
  },
  {
    name: 'Rooftop Chase', bpm: 168, wave: 'square',
    mel: [76, 79, 83, 79, 76, 79, 83, 79, 74, 77, 81, 77, 74, 77, 81, 77, 72, 76, 79, 76, 72, 76, 79, 76, 71, 74, 78, 74, 71, 74, 79, 83],
    bass: [40, _, 52, _, 40, _, 52, _, 38, _, 50, _, 38, _, 50, _, 36, _, 48, _, 36, _, 48, _, 35, _, 47, _, 35, _, 47, _],
  },
];

const freq = (n: number): number => 440 * Math.pow(2, (n - 69) / 12);

export const stepDur = (loop: Loop): number => 60 / loop.bpm / 4;

/** Plays one 16th-note step of a loop. */
export function playStep(sfx: Sfx, loop: Loop, step: number): void {
  const i = step % loop.mel.length;
  const sd = stepDur(loop);
  const m = loop.mel[i];
  const b = loop.bass[i];
  if (m) sfx.tone(freq(m), sd * 1.6, loop.wave, 0.11);
  if (b) sfx.tone(freq(b), sd * (loop.wave === 'triangle' ? 6 : 1.8), 'triangle', 0.16);
}

/** Simple sequencer driven from the fixed-step update. */
export class Sequencer {
  loop = -1;
  private clock = 0;
  private step = 0;

  start(loop: number): void {
    this.loop = loop;
    this.clock = 0;
    this.step = 0;
  }

  stop(): void {
    this.loop = -1;
  }

  /** Advances by dt; returns false once `maxSteps` (if given) have been played. */
  update(sfx: Sfx, dt: number, maxSteps = Infinity): boolean {
    const L = LOOPS[this.loop];
    if (!L) return false;
    if (this.step >= maxSteps) { this.stop(); return false; }
    if (this.clock <= 0) {
      playStep(sfx, L, this.step++);
      this.clock += stepDur(L);
    }
    this.clock -= dt;
    return true;
  }
}
