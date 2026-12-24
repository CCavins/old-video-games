/** Stage size in stage-local pixels. Everything in a Scene is stored in these coordinates. */
export const SW = 544;
export const SH = 306;
/** Cartoon length in seconds. */
export const LEN = 20;

export interface Prop { id: number; kind: number; x: number; y: number; s: number; flip: boolean }
export interface Actor { id: number; ch: number; x1: number; y1: number; x2: number; y2: number; anim: number; t0: number; dur: number; flip: boolean; s: number }
export interface Balloon { id: number; kind: number; text: string; x: number; y: number; t0: number; dur: number }
export interface Fx { id: number; kind: number; x: number; y: number; t0: number; dur: number }

export interface Scene {
  name: string;
  bg: number;
  music: number;
  props: Prop[];
  actors: Actor[];
  balloons: Balloon[];
  fx: Fx[];
  nextId: number;
}

export function emptyScene(): Scene {
  return { name: 'Untitled', bg: 0, music: -1, props: [], actors: [], balloons: [], fx: [], nextId: 1 };
}

export const cloneScene = (s: Scene): Scene => JSON.parse(JSON.stringify(s)) as Scene;

export function demoScene(): Scene {
  return {
    name: 'Rooftop Rumble',
    bg: 0,
    music: 3,
    nextId: 40,
    props: [
      { id: 1, kind: 2, x: 70, y: 262, s: 1, flip: false },
      { id: 2, kind: 0, x: 470, y: 262, s: 1, flip: false },
      { id: 3, kind: 0, x: 500, y: 262, s: 0.8, flip: false },
      { id: 4, kind: 1, x: 120, y: 262, s: 0.9, flip: false },
      { id: 5, kind: 6, x: 300, y: 262, s: 0.9, flip: false },
    ],
    actors: [
      { id: 10, ch: 2, x1: 600, y1: 262, x2: 380, y2: 262, anim: 1, t0: 0.5, dur: 3, flip: true, s: 1.35 },
      { id: 11, ch: 0, x1: -40, y1: 200, x2: 230, y2: 262, anim: 2, t0: 4.5, dur: 2.5, flip: false, s: 1.35 },
      { id: 12, ch: 0, x1: 230, y1: 262, x2: 330, y2: 262, anim: 3, t0: 11, dur: 1.5, flip: false, s: 1.35 },
      { id: 15, ch: 2, x1: 380, y1: 262, x2: 640, y2: 60, anim: 2, t0: 12.6, dur: 1.8, flip: false, s: 1.35 },
      { id: 13, ch: 7, x1: -30, y1: 270, x2: 120, y2: 270, anim: 1, t0: 13.5, dur: 2.2, flip: false, s: 1.35 },
      { id: 14, ch: 3, x1: -40, y1: 262, x2: 40, y2: 262, anim: 1, t0: 14.2, dur: 1.6, flip: false, s: 1.35 },
      { id: 16, ch: 3, x1: 40, y1: 262, x2: 40, y2: 262, anim: 3, t0: 16.5, dur: 1.5, flip: false, s: 1.35 },
    ],
    balloons: [
      { id: 20, kind: 2, text: 'The city is mine!', x: 420, y: 120, t0: 3.4, dur: 2.4 },
      { id: 21, kind: 0, text: 'Not on my watch, Doctor!', x: 220, y: 110, t0: 7.2, dur: 2.6 },
      { id: 22, kind: 1, text: 'Uh oh... time to go!', x: 430, y: 110, t0: 9.6, dur: 1.6 },
      { id: 23, kind: 0, text: 'Wow! You did it!', x: 140, y: 150, t0: 15.8, dur: 2.4 },
      { id: 24, kind: 1, text: 'Front page news!', x: 90, y: 90, t0: 17.5, dur: 2.4 },
    ],
    fx: [
      { id: 30, kind: 2, x: 120, y: 120, t0: 4.6, dur: 1.2 },
      { id: 31, kind: 3, x: 380, y: 170, t0: 12, dur: 1.2 },
      { id: 32, kind: 0, x: 440, y: 120, t0: 12.6, dur: 1.4 },
      { id: 33, kind: 1, x: 90, y: 150, t0: 16.9, dur: 1 },
    ],
  };
}
