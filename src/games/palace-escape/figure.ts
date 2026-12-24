/**
 * Procedural skeletal figure. A pose is 12 numbers:
 * [hipDrop, torso, head, frontThigh, frontShin, backThigh, backShin, frontArm, frontFore, backArm, backFore, sword]
 * Angles in degrees measured from straight down, positive = towards facing direction.
 * Shin values are knee flex (lower leg swings back), fore values are elbow flex (forearm swings forward/up).
 */
export type Pose = number[];

const D = Math.PI / 180;
const THIGH = 10, SHIN = 10, TORSO = 14, UARM = 8, FARM = 8;

export interface Look {
  skin: string; skinDark: string; pants: string; pantsDark: string; shirt: string; sash: string;
  turban: string; trim: string; feet: string; blade: string;
}

export const PRINCE: Look = {
  skin: '#e8b088', skinDark: '#b07850', pants: '#f4f0e8', pantsDark: '#b8b0a0', shirt: '#2858c8', sash: '#d83838',
  turban: '#f8f8f0', trim: '#e8c040', feet: '#8a5a30', blade: '#e0e8f0',
};

export const GUARD_LOOKS: Look[] = [
  { skin: '#d8a070', skinDark: '#a06840', pants: '#5a8a3a', pantsDark: '#3a5a24', shirt: '#7a5a30', sash: '#c8a040', turban: '#c8c070', trim: '#806020', feet: '#3a2a18', blade: '#c8ccd8' },
  { skin: '#c89060', skinDark: '#906030', pants: '#3a6ac8', pantsDark: '#24448a', shirt: '#8a2a2a', sash: '#e8d050', turban: '#d04040', trim: '#f0d060', feet: '#2a1a10', blade: '#d0d4e0' },
  { skin: '#b88050', skinDark: '#805020', pants: '#8a3ac8', pantsDark: '#5a2488', shirt: '#2a2a3a', sash: '#c03030', turban: '#7a3ab8', trim: '#e0e0e0', feet: '#1a1010', blade: '#e0e4f0' },
  { skin: '#a87040', skinDark: '#704010', pants: '#c83a3a', pantsDark: '#882424', shirt: '#1a1a1a', sash: '#e8c030', turban: '#202020', trim: '#e8c030', feet: '#100808', blade: '#f0f4ff' },
];

// Key poses
export const K = {
  STAND: [0, 3, 0, 4, 6, -4, 6, 4, 14, -4, 14, 0],
  BREATH: [0, 4, -2, 4, 7, -4, 7, 6, 16, -2, 16, 0],
  R0: [0, 14, -6, 38, 12, -32, 45, -35, 40, 40, 50, 0],
  R1: [0, 16, -6, 22, 30, -12, 85, -20, 45, 25, 50, 0],
  R2: [0, 14, -6, 0, 20, 25, 100, 5, 40, 0, 45, 0],
  R3: [0, 12, -5, -28, 25, 48, 60, 30, 45, -30, 40, 0],
  TURN: [0, 0, 0, 2, 4, -2, 4, -10, 30, 10, 30, 0],
  STEP1: [0, 5, 0, 22, 10, -8, 20, 10, 20, -8, 20, 0],
  STEP2: [0, 4, 0, 12, 8, -16, 35, 6, 18, -6, 18, 0],
  CROUCH: [0, 35, -25, 75, 135, 55, 135, 35, 60, 20, 60, 0],
  REACH: [0, 0, -15, 3, 5, -3, 8, 178, 0, 170, 4, 0],
  HANG: [0, 0, -10, 6, 12, -6, 18, 178, 0, 172, 0, 0],
  HANG2: [0, 0, -10, 2, 18, -2, 10, 176, 0, 174, 0, 0],
  CL1: [0, 10, -10, 20, 40, 0, 30, 150, 40, 140, 40, 0],
  CL2: [0, 40, -15, 95, 120, 10, 40, 60, 60, 40, 70, 0],
  FALL1: [0, 5, -10, 30, 60, 10, 70, 150, 30, 120, 40, 0],
  FALL2: [0, 0, -5, 15, 50, 25, 60, 120, 50, 160, 20, 0],
  J0: [0, 20, -8, 45, 15, -40, 25, 70, 30, -50, 20, 0],
  J1: [0, 12, -5, 65, 60, -45, 50, 95, 20, -70, 20, 0],
  J2: [0, 25, -10, 55, 95, 15, 95, 45, 40, -10, 40, 0],
  WIND: [0, 25, -15, 50, 90, 35, 90, -40, 30, -50, 30, 0],
  ENG: [0, 8, -4, 28, 32, -22, 38, 65, 35, -30, 70, 95],
  ENG2: [0, 9, -3, 30, 36, -22, 40, 67, 33, -28, 72, 97],
  ADV: [0, 10, -4, 40, 28, -18, 34, 68, 30, -30, 70, 95],
  STR_W: [0, 2, -4, 24, 30, -24, 36, 30, 110, -35, 70, 100],
  STR_L: [0, 22, -6, 58, 40, -42, 18, 92, 0, -50, 30, 92],
  BLOCK: [0, 2, -6, 22, 30, -26, 38, 110, 50, -30, 70, 170],
  HIT: [0, -14, 10, 12, 25, -30, 30, 40, 40, -50, 20, 60],
  DEAD: [0, 5, 10, 10, 20, -10, 30, 100, 20, 80, 20, 0],
  DRINK: [0, 12, -25, 40, 80, 30, 80, 15, 150, 0, 30, 0],
  CHEER: [0, -4, -10, 4, 6, -4, 6, 160, 20, 150, 20, 0],
} satisfies Record<string, Pose>;

export function mix(a: Pose, b: Pose, t: number): Pose {
  const s = t * t * (3 - 2 * t);
  return a.map((v, i) => v + (b[i] - v) * s);
}

export function mirror(p: Pose): Pose {
  return [p[0], p[1], p[2], p[5], p[6], p[3], p[4], p[9], p[10], p[7], p[8], p[11]];
}

/** Interpolates through `keys`, each lasting `dur` frames. */
export function seq(keys: Pose[], dur: number, t: number, loop: boolean): Pose {
  const n = keys.length;
  let f = t / dur;
  if (loop) f = f % n;
  else if (f >= n - 1) return keys[n - 1];
  const i = Math.floor(f);
  return mix(keys[i], keys[(i + 1) % n], f - i);
}

const RUN_CYCLE: Pose[] = [K.R0, K.R1, K.R2, K.R3, mirror(K.R0), mirror(K.R1), mirror(K.R2), mirror(K.R3)];
export const runPose = (t: number): Pose => seq(RUN_CYCLE, 4, t, true);

export interface FigOpts {
  ground: boolean;
  sword: boolean;
  rot?: number;
  alpha?: number;
  flash?: boolean;
}

function limb(g: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, w: number, c: string): void {
  g.fillStyle = c;
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
  const h = w / 2;
  for (let i = 0; i <= steps; i++) {
    const x = x0 + ((x1 - x0) * i) / steps, y = y0 + ((y1 - y0) * i) / steps;
    g.fillRect(Math.round(x - h), Math.round(y - h), w, w);
  }
}

function disk(g: CanvasRenderingContext2D, cx: number, cy: number, r: number, c: string): void {
  g.fillStyle = c;
  const x0 = Math.round(cx), y0 = Math.round(cy);
  for (let dy = -Math.ceil(r); dy <= Math.ceil(r); dy++) {
    const w = Math.floor(Math.sqrt(Math.max(0, r * r - dy * dy)) + 0.35);
    if (w <= 0 && Math.abs(dy) > 0) continue;
    g.fillRect(x0 - w, y0 + dy, w * 2 + 1, 1);
  }
}

/** Draws a figure with feet at (x, y). Returns the sword tip if drawn. */
export function drawFigure(g: CanvasRenderingContext2D, p: Pose, x: number, y: number, dir: number, look: Look, o: FigOpts): void {
  const [hipDrop, torso, head, aT, aS, bT, bS, aA, aF, bA, bF, sw] = p;
  const legV = (th: number, sh: number): number[] => {
    const kx = Math.sin(th * D) * THIGH, ky = Math.cos(th * D) * THIGH;
    const a2 = (th - sh) * D;
    return [kx, ky, kx + Math.sin(a2) * SHIN, ky + Math.cos(a2) * SHIN];
  };
  const la = legV(aT, aS), lb = legV(bT, bS);
  const hipY = o.ground ? y - Math.max(la[3], lb[3], 0) : y - THIGH - SHIN + hipDrop;
  const rot = (o.rot ?? 0) * D;
  const cr = Math.cos(rot), sr = Math.sin(rot);
  // local coords: dx forward, dy down; transform to screen
  const T = (dx: number, dy: number): [number, number] => {
    const lx = dx * dir, ly = hipY - y + dy;
    return [x + lx * cr - ly * sr, y + lx * sr + ly * cr];
  };
  const sh: [number, number] = [Math.sin(torso * D) * TORSO, -Math.cos(torso * D) * TORSO];
  const hdA = (torso + head) * D;
  const hd: [number, number] = [sh[0] + Math.sin(hdA) * 5, sh[1] - Math.cos(hdA) * 5];
  const arm = (a: number, f: number): number[] => {
    const ex = sh[0] + Math.sin(a * D) * UARM, ey = sh[1] + Math.cos(a * D) * UARM;
    const a2 = (a + f) * D;
    return [ex, ey, ex + Math.sin(a2) * FARM, ey + Math.cos(a2) * FARM];
  };
  const ra = arm(aA, aF), rb = arm(bA, bF);
  const prev = g.globalAlpha;
  if (o.alpha !== undefined) g.globalAlpha = o.alpha;
  const fl = o.flash;
  const L = (a: [number, number], b: [number, number], w: number, c: string): void => limb(g, a[0], a[1], b[0], b[1], w, fl ? '#fff' : c);
  const hip = T(0, 0), shoulder = T(sh[0], sh[1]);

  // back arm
  L(shoulder, T(rb[0], rb[1]), 2, look.skinDark);
  L(T(rb[0], rb[1]), T(rb[2], rb[3]), 2, look.skinDark);
  // back leg
  L(hip, T(lb[0], lb[1]), 4, look.pantsDark);
  L(T(lb[0], lb[1]), T(lb[2], lb[3]), 3, look.pantsDark);
  L(T(lb[2], lb[3]), T(lb[2] + 2, lb[3]), 2, look.feet);
  // torso
  L(hip, shoulder, 5, look.shirt);
  L(hip, T(sh[0] * 0.15, sh[1] * 0.15), 5, look.sash);
  // head + turban
  const hc = T(hd[0], hd[1]);
  disk(g, hc[0], hc[1], 3, fl ? '#fff' : look.skin);
  const tb = T(hd[0] - 0.5, hd[1] - 2.2);
  disk(g, tb[0], tb[1], 3.2, fl ? '#fff' : look.turban);
  const tt = T(hd[0] - 3.5, hd[1] - 0.5);
  limb(g, tb[0], tb[1], tt[0], tt[1], 2, fl ? '#fff' : look.turban);
  const gem = T(hd[0] + 1.5, hd[1] - 3.2);
  g.fillStyle = fl ? '#fff' : look.trim;
  g.fillRect(Math.round(gem[0]), Math.round(gem[1]), 1, 1);
  const eye = T(hd[0] + 1.6, hd[1] - 0.2);
  g.fillStyle = '#201008';
  g.fillRect(Math.round(eye[0]), Math.round(eye[1]), 1, 1);
  // front leg
  L(hip, T(la[0], la[1]), 4, look.pants);
  L(T(la[0], la[1]), T(la[2], la[3]), 3, look.pants);
  L(T(la[2], la[3]), T(la[2] + 2, la[3]), 2, look.feet);
  // front arm
  L(shoulder, T(ra[0], ra[1]), 2, look.skin);
  L(T(ra[0], ra[1]), T(ra[2], ra[3]), 2, look.skin);
  if (o.sword) {
    const hand: [number, number] = [ra[2], ra[3]];
    const sa = sw * D;
    const tip = T(hand[0] + Math.sin(sa) * 17, hand[1] + Math.cos(sa) * 17);
    const hd2 = T(hand[0], hand[1]);
    const g1 = T(hand[0] + Math.sin(sa + Math.PI / 2) * 2, hand[1] + Math.cos(sa + Math.PI / 2) * 2);
    const g2 = T(hand[0] - Math.sin(sa + Math.PI / 2) * 2, hand[1] - Math.cos(sa + Math.PI / 2) * 2);
    limb(g, hd2[0], hd2[1], tip[0], tip[1], 1, fl ? '#fff' : look.blade);
    limb(g, g1[0], g1[1], g2[0], g2[1], 1, '#c8a040');
  }
  g.globalAlpha = prev;
}

/** The captive princess: long gown, dark hair. */
export function drawPrincess(g: CanvasRenderingContext2D, x: number, y: number, dir: number, t: number, arms: number): void {
  const sway = Math.sin(t * 0.08) * 1;
  g.fillStyle = '#e870b0';
  for (let i = 0; i < 22; i++) {
    const w = 3 + Math.floor(i * 0.45);
    g.fillRect(Math.round(x - w + sway * (i / 22)), y - 22 + i, w * 2, 1);
  }
  g.fillStyle = '#f8a0d0';
  g.fillRect(x - 2, y - 30, 5, 9);
  g.fillStyle = '#f0c8a0';
  disk(g, x + dir, y - 34, 3, '#f0c8a0');
  g.fillStyle = '#301810';
  g.fillRect(x - 3 - (dir > 0 ? 1 : -1), y - 38, 6, 3);
  g.fillRect(x - 3 - dir * 2, y - 36, 3, 10);
  g.fillStyle = '#f8e060';
  g.fillRect(x - 1, y - 39, 3, 1);
  const ay = arms > 0.5 ? -8 : 4;
  limb(g, x, y - 28, x + dir * 5, y - 28 + ay, 2, '#f0c8a0');
  limb(g, x, y - 28, x - dir * 3, y - 28 + ay, 2, '#d8a888');
}
