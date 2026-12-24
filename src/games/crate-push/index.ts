import type { Game, GameFactory } from '../../shared/types';
import { clear, rect, text } from '../../shared/draw';
import { LEVELS } from './levels';

const W = 320, H = 240, T = 16, HUD = 16;

interface Parsed { w: number; h: number; wall: boolean[]; goal: boolean[]; floor: boolean[]; boxes: number[]; player: number }
interface Step { p: number; b: number; from: number; f: number }
interface CState {
  level: number;
  player: number;
  boxes: number[];
  moves: number;
  pushes: number;
  facing: number;
  hist: Step[];
  score: number;
}

/** Facing: 0 down, 1 up, 2 left, 3 right. */
const DIRS: { code: string[]; dx: number; dy: number; f: number }[] = [
  { code: ['ArrowDown', 'KeyS'], dx: 0, dy: 1, f: 0 },
  { code: ['ArrowUp', 'KeyW'], dx: 0, dy: -1, f: 1 },
  { code: ['ArrowLeft', 'KeyA'], dx: -1, dy: 0, f: 2 },
  { code: ['ArrowRight', 'KeyD'], dx: 1, dy: 0, f: 3 },
];

function parse(map: string[]): Parsed {
  const h = map.length, w = Math.max(...map.map((r) => r.length));
  const wall: boolean[] = [], goal: boolean[] = [], boxes: number[] = [];
  let player = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const ch = map[y][x] ?? ' ';
    const i = y * w + x;
    wall[i] = ch === '#';
    goal[i] = ch === '.' || ch === '*' || ch === '+';
    if (ch === '$' || ch === '*') boxes.push(i);
    if (ch === '@' || ch === '+') player = i;
  }
  const floor = new Array<boolean>(w * h).fill(false);
  const stack = [player];
  floor[player] = true;
  while (stack.length) {
    const p = stack.pop()!;
    const x = p % w;
    for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w]) {
      if (q < 0 || q >= w * h || wall[q] || floor[q]) continue;
      floor[q] = true;
      stack.push(q);
    }
  }
  return { w, h, wall, goal, floor, boxes, player };
}

const PAL: Record<string, string> = {
  y: '#ffff55', Y: '#c89800', s: '#ffcc99', k: '#000000', m: '#aa0000', b: '#5555ff',
  o: '#0000aa', d: '#553311', h: '#663300',
};
const HEAD_DOWN = [
  '................',
  '.....yyyyyy.....',
  '....yyyyyyyy....',
  '...YYYYYYYYYY...',
  '....ssssssss....',
  '....skssssks....',
  '....ssssssss....',
  '.....ssmmss.....',
];
const HEAD_UP = [
  '................',
  '.....yyyyyy.....',
  '....yyyyyyyy....',
  '...YYYYYYYYYY...',
  '....hhhhhhhh....',
  '....hhhhhhhh....',
  '....hhhhhhhh....',
  '.....ssssss.....',
];
const BODY_FRONT = [
  '...bbbbbbbbbb...',
  '..sbbbobbobbbs..',
  '..sboooooooobs..',
  '...oooooooooo...',
];
const LEGS_FRONT = [
  ['...oooo..oooo...', '...ooo....ooo...', '..ddd......ddd..'],
  ['...oooo..oooo...', '....ooo..ooo....', '....ddd..ddd....'],
];
const SIDE = [
  '................',
  '.....yyyyyy.....',
  '....yyyyyyyy....',
  '.YYYYYYYYYY.....',
  '....sssssshh....',
  '....skssshhh....',
  '...sssssssh.....',
  '....mssssss.....',
  '....bbbbbbbb....',
  '....bbbobbbb....',
  '...ssbooooob....',
  '....oooooooo....',
];
const LEGS_SIDE = [
  ['....ooo..ooo....', '....ooo..ooo....', '...ddd..ddd.....'],
  ['.....oooooo.....', '.....oooooo.....', '.....ddddd......'],
];

function sprite(g: CanvasRenderingContext2D, rows: string[], x: number, y: number, mirror: boolean): void {
  rows.forEach((row, r) => {
    for (let c = 0; c < 16; c++) {
      const ch = row[mirror ? 15 - c : c];
      if (ch && ch !== '.') rect(g, x + c, y + r, 1, 1, PAL[ch]);
    }
  });
}

function drawWall(g: CanvasRenderingContext2D, x: number, y: number): void {
  rect(g, x, y, T, T, '#4a4a4a');
  for (let row = 0; row < 4; row++) {
    const off = row % 2 ? -4 : 0;
    for (let bx = off; bx < T; bx += 8) {
      const x0 = Math.max(0, bx), x1 = Math.min(T, bx + 7);
      if (x1 <= x0) continue;
      const by = row * 4;
      rect(g, x + x0, y + by, x1 - x0, 3, '#aa3311');
      rect(g, x + x0, y + by, x1 - x0, 1, '#dd6633');
      rect(g, x + x0, y + by + 2, x1 - x0, 1, '#771800');
    }
  }
}

function drawFloor(g: CanvasRenderingContext2D, x: number, y: number, goal: boolean): void {
  rect(g, x, y, T, T, '#24243a');
  rect(g, x, y, T, 1, '#1a1a2c');
  rect(g, x, y, 1, T, '#1a1a2c');
  rect(g, x + 5, y + 4, 1, 1, '#30304c');
  rect(g, x + 11, y + 10, 1, 1, '#30304c');
  if (goal) {
    for (let k = 0; k < 5; k++) {
      rect(g, x + 8 - 5 + k, y + 8 - k - 1, 1, 1, '#ffff55');
      rect(g, x + 8 + 4 - k, y + 8 - k - 1, 1, 1, '#ffff55');
      rect(g, x + 8 - 5 + k, y + 8 + k, 1, 1, '#ffff55');
      rect(g, x + 8 + 4 - k, y + 8 + k, 1, 1, '#ffff55');
    }
    rect(g, x + 7, y + 7, 2, 2, '#ff5555');
  }
}

function drawCrate(g: CanvasRenderingContext2D, x: number, y: number, onGoal: boolean): void {
  const [base, light, shade, brace] = onGoal
    ? ['#d8b040', '#f8e070', '#a08020', '#806010']
    : ['#c8782c', '#e8a050', '#a05a1e', '#6a3510'];
  rect(g, x, y, T, T, '#3a1d06');
  rect(g, x + 1, y + 1, 14, 14, base);
  rect(g, x + 1, y + 1, 14, 2, light);
  rect(g, x + 1, y + 1, 2, 14, light);
  rect(g, x + 1, y + 13, 14, 2, shade);
  rect(g, x + 13, y + 1, 2, 14, shade);
  for (let k = 0; k < 8; k++) {
    rect(g, x + 4 + k, y + 4 + k, 1, 1, brace);
    rect(g, x + 11 - k, y + 4 + k, 1, 1, brace);
  }
  if (onGoal) {
    rect(g, x + 2, y + 2, 2, 1, '#ffffff');
    rect(g, x + 2, y + 2, 1, 2, '#ffffff');
  }
}

const createCratePush: GameFactory = (host, saved) => {
  const { input, sfx } = host;
  let unlocked = 0;
  let lv: Parsed;
  let s: CState;
  let solvedT = -1;
  let ended = false;
  let walkFrame = 0;
  let repeatT = 0;
  let heldDir = -1;
  let best: Record<number, number> = {};
  let touched = false;

  function load(level: number, score: number): void {
    lv = parse(LEVELS[level].map);
    s = { level, player: lv.player, boxes: lv.boxes.slice(), moves: 0, pushes: 0, facing: 0, hist: [], score };
    solvedT = -1;
    heldDir = -1;
  }

  const sv = saved as (CState & { unlocked?: number }) | undefined;
  if (sv && typeof sv.level === 'number' && LEVELS[sv.level]) {
    lv = parse(LEVELS[sv.level].map);
    s = { ...sv, boxes: sv.boxes.slice(), hist: sv.hist.slice() };
    unlocked = sv.unlocked ?? sv.level;
    touched = true;
    if (s.boxes.every((b) => lv.goal[b])) solvedT = 0;
  } else {
    lv = parse(LEVELS[0].map);
    s = { level: 0, player: lv.player, boxes: lv.boxes.slice(), moves: 0, pushes: 0, facing: 0, hist: [], score: 0 };
  }

  host.store.get<number>('unlocked').then((v) => {
    if (typeof v !== 'number') return;
    unlocked = Math.max(unlocked, Math.min(v, LEVELS.length - 1));
    if (!touched && s.level === 0 && s.moves === 0) load(unlocked, s.score);
  }).catch(() => undefined);
  host.store.get<Record<number, number>>('best').then((v) => { if (v && typeof v === 'object') best = v; }).catch(() => undefined);

  const solved = (): boolean => s.boxes.every((b) => lv.goal[b]);

  function tryMove(d: (typeof DIRS)[number]): void {
    touched = true;
    const px = s.player % lv.w, py = Math.floor(s.player / lv.w);
    const nx = px + d.dx, ny = py + d.dy;
    s.facing = d.f;
    if (nx < 0 || ny < 0 || nx >= lv.w || ny >= lv.h) return;
    const n = ny * lv.w + nx;
    if (lv.wall[n]) return;
    const bi = s.boxes.indexOf(n);
    if (bi >= 0) {
      const bx = nx + d.dx, by = ny + d.dy;
      if (bx < 0 || by < 0 || bx >= lv.w || by >= lv.h) return;
      const b2 = by * lv.w + bx;
      if (lv.wall[b2] || s.boxes.includes(b2)) return;
      s.hist.push({ p: s.player, b: bi, from: n, f: d.f });
      s.boxes[bi] = b2;
      s.pushes++;
      sfx.tone(lv.goal[b2] ? 660 : 140, 0.05, lv.goal[b2] ? 'square' : 'triangle', 0.15);
    } else {
      s.hist.push({ p: s.player, b: -1, from: -1, f: d.f });
      sfx.tone(90, 0.015, 'square', 0.05);
    }
    if (s.hist.length > 5000) s.hist.shift();
    s.player = n;
    s.moves++;
    walkFrame ^= 1;
    if (solved()) onSolved();
  }

  function undo(): void {
    const st = s.hist.pop();
    if (!st) return;
    if (st.b >= 0) {
      s.boxes[st.b] = st.from;
      s.pushes--;
    }
    s.player = st.p;
    s.facing = st.f;
    s.moves--;
    walkFrame ^= 1;
    sfx.tone(200, 0.03, 'triangle', 0.1, 150);
  }

  function onSolved(): void {
    solvedT = 0;
    sfx.win();
    s.score += Math.max(100, 500 + s.level * 100 - s.moves);
    const prev = best[s.level];
    if (prev === undefined || s.moves < prev) {
      best = { ...best, [s.level]: s.moves };
      host.store.set('best', best).catch(() => undefined);
    }
    if (s.level + 1 > unlocked) {
      unlocked = Math.min(LEVELS.length - 1, s.level + 1);
      host.store.set('unlocked', s.level + 1).catch(() => undefined);
    }
  }

  function advance(): void {
    if (s.level >= LEVELS.length - 1) {
      if (!ended) {
        ended = true;
        host.gameOver({ won: true, score: s.score, message: `All ${LEVELS.length} warehouses cleared!` });
      }
      return;
    }
    load(s.level + 1, s.score);
    host.requestSave();
  }

  return {
    update(dt) {
      if (ended) return;
      if (solvedT >= 0) {
        solvedT += dt;
        if (solvedT > 1.6 || (solvedT > 0.4 && (input.anyPressed()))) advance();
      } else {
        if (input.pressed('KeyU') || input.pressed('Backspace')) undo();
        if (input.pressed('KeyR') && s.moves > 0) {
          load(s.level, s.score);
          sfx.select();
        }
        if (input.pressed('BracketLeft') && s.level > 0) {
          load(s.level - 1, s.score);
          touched = true;
          sfx.select();
        }
        if (input.pressed('BracketRight')) {
          if (s.level < unlocked) {
            load(s.level + 1, s.score);
            touched = true;
            sfx.select();
          } else sfx.tone(110, 0.08, 'square', 0.1);
        }
        let moved = false;
        for (let k = 0; k < DIRS.length; k++) {
          if (DIRS[k].code.some((c) => input.pressed(c))) {
            tryMove(DIRS[k]);
            heldDir = k;
            repeatT = 0.22;
            moved = true;
            break;
          }
        }
        if (!moved && heldDir >= 0) {
          if (!DIRS[heldDir].code.some((c) => input.down(c))) heldDir = -1;
          else {
            repeatT -= dt;
            if (repeatT <= 0 && solvedT < 0) {
              repeatT = 0.11;
              tryMove(DIRS[heldDir]);
            }
          }
        }
      }
      host.setStatus(`Level ${s.level + 1}/${LEVELS.length}   Moves ${s.moves}   Pushes ${s.pushes}   Score ${s.score}`);
    },

    draw(g) {
      clear(g, '#10101c');
      for (let y = HUD; y < H - HUD; y += 8) for (let x = (y / 8) % 2 ? 4 : 0; x < W; x += 8) rect(g, x, y, 1, 1, '#1c1c30');
      const ox = Math.floor((W - lv.w * T) / 2);
      const oy = HUD + Math.floor((H - HUD * 2 - lv.h * T) / 2);
      for (let y = 0; y < lv.h; y++) for (let x = 0; x < lv.w; x++) {
        const i = y * lv.w + x;
        if (lv.wall[i]) drawWall(g, ox + x * T, oy + y * T);
        else if (lv.floor[i]) drawFloor(g, ox + x * T, oy + y * T, lv.goal[i]);
      }
      for (const b of s.boxes) drawCrate(g, ox + (b % lv.w) * T, oy + Math.floor(b / lv.w) * T, lv.goal[b]);
      const px = ox + (s.player % lv.w) * T, py = oy + Math.floor(s.player / lv.w) * T;
      if (s.facing <= 1) {
        sprite(g, s.facing === 0 ? HEAD_DOWN : HEAD_UP, px, py, false);
        sprite(g, BODY_FRONT, px, py + 8, false);
        sprite(g, LEGS_FRONT[walkFrame], px, py + 12, false);
      } else {
        const mirror = s.facing === 3;
        sprite(g, SIDE, px, py, mirror);
        sprite(g, LEGS_SIDE[walkFrame], px, py + 12, mirror);
      }
      // HUD
      rect(g, 0, 0, W, HUD, '#0000aa');
      rect(g, 0, HUD - 1, W, 1, '#5555ff');
      text(g, `LEVEL ${s.level + 1}`, 4, 4, { color: '#ffff55' });
      text(g, LEVELS[s.level].name.toUpperCase(), W - 4, 4, { color: '#55ffff', align: 'right' });
      rect(g, 0, H - HUD, W, HUD, '#0000aa');
      rect(g, 0, H - HUD, W, 1, '#5555ff');
      text(g, `MOVES ${s.moves}`, 4, H - 12, { color: '#fff' });
      text(g, `PUSHES ${s.pushes}`, 110, H - 12, { color: '#fff' });
      const b = best[s.level];
      text(g, `BEST ${b ?? '--'}`, W - 4, H - 12, { color: '#aaaaaa', align: 'right' });
      if (solvedT >= 0) {
        const last = s.level >= LEVELS.length - 1;
        rect(g, 40, 100, 240, 40, '#000');
        rect(g, 42, 102, 236, 36, '#aa0000');
        rect(g, 44, 104, 232, 32, '#000');
        text(g, last ? 'ALL CLEAR!' : 'LEVEL COMPLETE', W / 2, 108, { size: 8, color: '#ffff55', align: 'center' });
        text(g, `${s.moves} moves  ${s.pushes} pushes`, W / 2, 122, { color: '#fff', align: 'center' });
      }
    },

    save: () => (ended || (!touched && s.level === 0 && s.moves === 0 && s.score === 0)
      ? undefined
      : { ...s, boxes: s.boxes.slice(), hist: s.hist.slice(-2000), unlocked }),
  } satisfies Game;
};

export default createCratePush;
