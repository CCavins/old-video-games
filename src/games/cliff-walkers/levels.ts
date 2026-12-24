/** Level height in pixels (play area). */
export const LH = 176;

/** Terrain types: 0 empty (erase), 1 dirt, 2 steel. Type 3 (bricks) is only produced by builders. */
export type Shape = ['r' | 'e', number, number, number, number, 0 | 1 | 2];

export interface LevelDef {
  name: string;
  hint: string;
  w: number;
  count: number;
  /** Percent that must be saved. */
  need: number;
  /** Minimum (starting) release rate 1..99. */
  rr: number;
  /** Minutes. */
  time: number;
  hatch: [number, number];
  /** Exit door: x center, y = foot row (surface - 1). */
  exit: [number, number];
  /** climber, floater, bomber, blocker, builder, basher, miner, digger */
  skills: number[];
  pal: number;
  shapes: Shape[];
}

const wallsFor = (w: number, top: number): Shape[] => [
  ['r', 0, top, 6, LH - top, 2],
  ['r', w - 6, top, 6, LH - top, 2],
];

export const LEVELS: LevelDef[] = [
  {
    name: 'Just Dig Down',
    hint: 'The way home lies beneath your feet. Give a walker the DIGGER job.',
    w: 320, count: 10, need: 60, rr: 50, time: 4, pal: 0,
    hatch: [60, 60], exit: [240, 159],
    skills: [0, 0, 0, 0, 0, 0, 0, 4],
    shapes: [
      ['r', 0, 100, 320, 30, 1],
      ['r', 0, 160, 320, 16, 1],
      ['e', 150, 100, 40, 8, 1],
      ...wallsFor(320, 40),
    ],
  },
  {
    name: 'Mind The Gap',
    hint: 'A BUILDER lays twelve bricks. Start close to the edge of the chasm.',
    w: 320, count: 10, need: 70, rr: 30, time: 5, pal: 1,
    hatch: [40, 90], exit: [280, 129],
    skills: [0, 0, 0, 0, 4, 0, 0, 0],
    shapes: [
      ['r', 0, 130, 140, 46, 1],
      ['r', 152, 130, 168, 46, 1],
      ['e', 70, 132, 50, 6, 1],
      ['e', 215, 132, 35, 5, 1],
      ...wallsFor(320, 50),
    ],
  },
  {
    name: 'Tunnel Vision',
    hint: 'Two hills block the road. BASHERS punch straight through dirt.',
    w: 480, count: 20, need: 80, rr: 50, time: 5, pal: 2,
    hatch: [50, 100], exit: [430, 139],
    skills: [0, 0, 0, 0, 1, 3, 0, 0],
    shapes: [
      ['r', 0, 140, 480, 36, 1],
      ['r', 150, 70, 40, 70, 1],
      ['e', 170, 70, 20, 10, 1],
      ['e', 320, 140, 34, 60, 1],
      ...wallsFor(480, 30),
    ],
  },
  {
    name: 'Down The Mine',
    hint: 'That cliff is far too high to jump. A MINER cuts a gentle slope.',
    w: 480, count: 15, need: 80, rr: 50, time: 5, pal: 3,
    hatch: [36, 28], exit: [420, 159],
    skills: [0, 2, 0, 0, 0, 1, 2, 1],
    shapes: [
      ['r', 0, 60, 160, 100, 1],
      ['e', 60, 60, 50, 6, 1],
      ['r', 0, 160, 480, 16, 2],
      ...wallsFor(480, 10),
    ],
  },
  {
    name: 'Up And Over',
    hint: 'Steel cannot be broken. CLIMBERS scale walls, FLOATERS survive drops.',
    w: 400, count: 10, need: 60, rr: 40, time: 5, pal: 4,
    hatch: [60, 100], exit: [340, 149],
    skills: [7, 7, 0, 0, 0, 0, 0, 0],
    shapes: [
      ['r', 0, 150, 400, 26, 1],
      ['r', 190, 60, 10, 90, 2],
      ...wallsFor(400, 20),
    ],
  },
  {
    name: 'Steel Trap',
    hint: 'Bridge the pit (two builders), then dig down and bash UNDER the steel.',
    w: 560, count: 20, need: 70, rr: 25, time: 6, pal: 5,
    hatch: [50, 80], exit: [500, 164],
    skills: [0, 0, 1, 1, 3, 2, 0, 2],
    shapes: [
      ['r', 0, 120, 180, 56, 1],
      ['r', 206, 120, 140, 48, 1],
      ['r', 206, 168, 140, 8, 2],
      ['r', 206, 108, 4, 12, 2],
      ['r', 330, 40, 16, 90, 2],
      ['r', 346, 165, 214, 11, 1],
      ...wallsFor(560, 20),
    ],
  },
  {
    name: 'The Terraces',
    hint: 'Stairs up each terrace. Hold the crowd with a BLOCKER before the final pit.',
    w: 560, count: 20, need: 75, rr: 40, time: 7, pal: 6,
    hatch: [50, 120], exit: [520, 123],
    skills: [0, 0, 1, 1, 6, 0, 0, 0],
    shapes: [
      ['r', 0, 160, 150, 16, 1],
      ['r', 150, 148, 300, 28, 1],
      ['r', 250, 136, 200, 12, 1],
      ['r', 350, 124, 100, 12, 1],
      ['r', 470, 124, 84, 52, 1],
      ...wallsFor(560, 20),
    ],
  },
  {
    name: 'Grand Descent',
    hint: 'Dig onto the ledge, bash the hill, build onto the steel and bash the last wall.',
    w: 640, count: 30, need: 80, rr: 55, time: 8, pal: 7,
    hatch: [30, 20], exit: [560, 149],
    skills: [1, 2, 1, 1, 3, 3, 1, 2],
    shapes: [
      ['r', 6, 50, 174, 14, 1],
      ['r', 6, 50, 54, 14, 2],
      ['r', 60, 105, 110, 10, 1],
      ['r', 6, 150, 628, 26, 1],
      ['r', 240, 70, 60, 80, 1],
      ['e', 270, 70, 30, 12, 1],
      ['r', 400, 138, 80, 12, 2],
      ['r', 440, 60, 40, 78, 1],
      ['e', 460, 60, 20, 10, 1],
      ...wallsFor(640, 10),
    ],
  },
];
