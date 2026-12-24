import type { Game, GameFactory } from '../../shared/types';
import { clear, rect, text } from '../../shared/draw';

const TOP = 24;
const MW = 28;
const MH = 31;
const BASE = 1.26;

// Left half; mirrored to build the full 28-column symmetric maze.
const HALF = [
  '##############',
  '#.............',
  '#.####.#####.#',
  '#o####.#####.#',
  '#.............',
  '#.####.##.####',
  '#.####.##.####',
  '#......##....#',
  '######.#####.#',
  '######.##### #',
  '######.##### #',
  '######.##     ',
  '######.## ###-',
  '######.## #GGG',
  '      .   #GGG',
  '######.## #GGG',
  '######.## ####',
  '######.##     ',
  '######.##### #',
  '######.##### #',
  '#.............',
  '#.##.####.##.#',
  '#o##.####.##.#',
  '#............#',
  '###.##.##.##.#',
  '###.##.##.##.#',
  '#............#',
  '#.####.###.###',
  '#.####.###.###',
  '#.............',
  '##############',
];
const MAZE = HALF.map((h) => h + h.split('').reverse().join(''));

const DIRS = [{ x: 0, y: -1 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 0 }];
const UP = 0;
const LEFT = 1;
const RIGHT = 3;
const KEY_DIR: Record<string, number> = { ArrowUp: 0, ArrowLeft: 1, ArrowDown: 2, ArrowRight: 3 };

const DOOR_X = 112;
const DOOR_Y = 11 * 8 + 4;
const HOUSE_Y = 14 * 8 + 4;
const PAC_START = { x: 112, y: 20 * 8 + 4 };
const FRUIT_POS = { x: 112, y: 17 * 8 + 4 };

const GHOST_COLORS = ['#ff3b3b', '#ffb8ff', '#22e5ff', '#ffb852'];
const SCATTER = [{ x: 25, y: -3 }, { x: 2, y: -3 }, { x: 27, y: 32 }, { x: 0, y: 32 }];
const HOME_X = [112, 112, 96, 128];

const FRUIT_PTS = [100, 300, 500, 700, 1000, 2000, 3000, 5000];
const FRIGHT_SECS = [6, 5, 4, 3, 2, 5, 2, 2, 1, 5, 2, 1, 1, 3, 1, 1, 0, 1, 0];

const GHOST_A = [
  '.....####.....',
  '...########...',
  '..##########..',
  '.############.',
  '.############.',
  '.############.',
  '##############',
  '##############',
  '##############',
  '##############',
  '##############',
  '##############',
  '##.###..###.##',
  '#...##..##...#',
];
const GHOST_B = [...GHOST_A.slice(0, 12), '.###.####.###.', '..#...##...#..'];

type GState = 'house' | 'exit' | 'normal' | 'eyes' | 'enter';
interface Ghost { id: number; x: number; y: number; dir: number; state: GState; fright: boolean; dots: number; bob: number }
interface Popup { x: number; y: number; text: string; t: number; color: string }
interface State { level: number; score: number; lives: number; dots: number[]; extraGiven: boolean; eaten: number }
type Phase = 'ready' | 'play' | 'freeze' | 'dying' | 'clear' | 'over';

function levelSpeeds(level: number): { pac: number; pacF: number; ghost: number; tunnel: number; ghostF: number } {
  if (level === 1) return { pac: 0.8, pacF: 0.9, ghost: 0.75, tunnel: 0.4, ghostF: 0.5 };
  if (level <= 4) return { pac: 0.9, pacF: 0.95, ghost: 0.85, tunnel: 0.45, ghostF: 0.55 };
  if (level <= 20) return { pac: 1, pacF: 1, ghost: 0.95, tunnel: 0.5, ghostF: 0.6 };
  return { pac: 0.9, pacF: 0.9, ghost: 0.95, tunnel: 0.5, ghostF: 0.6 };
}

function modeSchedule(level: number): number[] {
  if (level === 1) return [7, 20, 7, 20, 5, 20, 5, Infinity];
  if (level <= 4) return [7, 20, 7, 20, 5, 1033, 1 / 60, Infinity];
  return [5, 20, 5, 20, 5, 1037, 1 / 60, Infinity];
}

const fruitIndex = (level: number) => Math.min(7, [0, 0, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6][level] ?? 7);

const isOpenChar = (c: string | undefined) => c === '.' || c === 'o' || c === ' ';

function tileChar(tx: number, ty: number): string | undefined {
  if (ty < 0 || ty >= MH) return undefined;
  return MAZE[ty][((tx % MW) + MW) % MW];
}

function renderMaze(color: string): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = MW * 8;
  c.height = MH * 8;
  const g = c.getContext('2d')!;
  const w = c.width;
  const h = c.height;
  const notWall = (tx: number, ty: number) => tx >= 0 && tx < MW && ty >= 0 && ty < MH && MAZE[ty][tx] !== '#';
  const solid = new Uint8Array(w * h);
  for (let py = 0; py < h; py++) {
    for (let px = 0; px < w; px++) {
      const tx = px >> 3;
      const ty = py >> 3;
      if (notWall(tx, ty)) continue;
      let minD = 99;
      const pcx = px + 0.5;
      const pcy = py + 0.5;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!notWall(tx + dx, ty + dy)) continue;
        const x0 = (tx + dx) * 8;
        const y0 = (ty + dy) * 8;
        const ddx = Math.max(x0 - pcx, 0, pcx - (x0 + 8));
        const ddy = Math.max(y0 - pcy, 0, pcy - (y0 + 8));
        minD = Math.min(minD, Math.hypot(ddx, ddy));
      }
      if (minD > 3.5) solid[py * w + px] = 1;
    }
  }
  g.fillStyle = color;
  for (let py = 0; py < h; py++) {
    for (let px = 0; px < w; px++) {
      if (!solid[py * w + px]) continue;
      const edge = (px > 0 && !solid[py * w + px - 1]) || (px < w - 1 && !solid[py * w + px + 1])
        || (py > 0 && !solid[(py - 1) * w + px]) || (py < h - 1 && !solid[(py + 1) * w + px]);
      if (edge) g.fillRect(px, py, 1, 1);
    }
  }
  g.fillStyle = '#ffb8de';
  g.fillRect(13 * 8, 12 * 8 + 3, 16, 2);
  return c;
}

function makeGhostSprite(map: string[], color: string): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 14;
  c.height = 14;
  const g = c.getContext('2d')!;
  g.fillStyle = color;
  map.forEach((row, y) => { for (let x = 0; x < 14; x++) if (row[x] === '#') g.fillRect(x, y, 1, 1); });
  return c;
}

const createMazeChase: GameFactory = (host, saved) => {
  const { input, sfx } = host;
  const mazeBlue = renderMaze('#3b5bff');
  const mazeWhite = renderMaze('#ffffff');
  const ghostSprites = [...GHOST_COLORS, '#2a3bff', '#f0f0ff'].map((c) => [makeGhostSprite(GHOST_A, c), makeGhostSprite(GHOST_B, c)]);

  function allDots(): number[] {
    const out: number[] = [];
    for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) if (MAZE[y][x] === '.' || MAZE[y][x] === 'o') out.push(y * MW + x);
    return out;
  }
  const TOTAL_DOTS = allDots().length;

  const s: State = (saved as State | undefined) ?? { level: 1, score: 0, lives: 3, dots: allDots(), extraGiven: false, eaten: 0 };
  let dotSet = new Set(s.dots);

  let pac = { x: 0, y: 0, dir: LEFT };
  let want = -1;
  let pacStopped = false;
  let pacPause = 0;
  let pacAnim = 0;
  let ghosts: Ghost[] = [];
  let phase: Phase = 'ready';
  let phaseT = saved ? 2.2 : 4.2;
  let modeIdx = 0;
  let modeT = 0;
  let frightT = 0;
  let ghostCombo = 0;
  let deathRelease = false;
  let globalDots = 0;
  let noDotT = 0;
  let fruitT = 0;
  let fruitsShown = 0;
  let popups: Popup[] = [];
  let time = 0;
  let wakaHi = false;
  let sirenT = 0;
  let overDone = false;
  let hiddenGhost = -1;
  let intro = !saved;

  function resetActors(): void {
    pac = { x: PAC_START.x, y: PAC_START.y, dir: LEFT };
    want = -1;
    pacStopped = false;
    ghosts = [0, 1, 2, 3].map((id) => ({
      id, x: HOME_X[id], y: id === 0 ? DOOR_Y : HOUSE_Y, dir: id === 0 ? LEFT : id === 1 ? 2 : UP,
      state: (id === 0 ? 'normal' : 'house') as GState, fright: false, dots: 0, bob: id * 2,
    }));
    modeIdx = 0;
    modeT = 0;
    frightT = 0;
    fruitT = 0;
    noDotT = 0;
    hiddenGhost = -1;
  }
  resetActors();
  if (!saved) playJingle();
  else if (dotSet.size === 0) nextLevel();

  function playJingle(): void {
    const notes = [523, 784, 659, 784, 523, 659, 784, 1047, 988, 784, 659, 587, 523, 659, 784, 1047];
    notes.forEach((f, i) => setTimeout(() => sfx.tone(f, 0.12, 'square', 0.14), i * 230));
  }

  const scatterMode = () => modeIdx % 2 === 0;
  const dotsLeft = () => dotSet.size;
  const tx = (v: number) => Math.floor(v / 8);
  const pacOpen = (x: number, y: number) => isOpenChar(tileChar(x, y));

  function distToCenter(a: { x: number; y: number; dir: number }): number {
    const d = DIRS[a.dir];
    const cx = tx(a.x) * 8 + 4;
    const cy = tx(a.y) * 8 + 4;
    let raw = d.x ? (cx - a.x) * d.x : (cy - a.y) * d.y;
    if (raw < -1e-6) raw += 8;
    return Math.max(0, raw);
  }

  function wrapX(a: { x: number }): void {
    if (a.x < 0) a.x += MW * 8;
    else if (a.x >= MW * 8) a.x -= MW * 8;
  }

  function snap(a: { x: number; y: number; dir: number }): void {
    if (DIRS[a.dir].x) a.x = tx(a.x + 0.001) * 8 + 4;
    else a.y = tx(a.y + 0.001) * 8 + 4;
  }

  function movePac(m: number): void {
    if (want >= 0 && want === (pac.dir + 2) % 4) { pac.dir = want; pacStopped = false; }
    let guard = 0;
    while (m > 1e-6 && guard++ < 12) {
      const cx = tx(pac.x);
      const cy = tx(pac.y);
      let d = distToCenter(pac);
      if (want >= 0 && want !== pac.dir && want !== (pac.dir + 2) % 4) {
        const off = Math.abs(pac.x - (cx * 8 + 4)) + Math.abs(pac.y - (cy * 8 + 4));
        if (off <= 3.5 && pacOpen(cx + DIRS[want].x, cy + DIRS[want].y)) {
          pac.x = cx * 8 + 4;
          pac.y = cy * 8 + 4;
          pac.dir = want;
          pacStopped = false;
          d = 0;
        }
      }
      if (d < 1e-6) {
        if (want >= 0 && pacOpen(cx + DIRS[want].x, cy + DIRS[want].y)) pac.dir = want;
        if (!pacOpen(cx + DIRS[pac.dir].x, cy + DIRS[pac.dir].y)) { pacStopped = true; return; }
        d = 8;
      }
      pacStopped = false;
      const step = Math.min(m, d);
      pac.x += DIRS[pac.dir].x * step;
      pac.y += DIRS[pac.dir].y * step;
      pacAnim += step;
      m -= step;
      if (Math.abs(step - d) < 1e-6) snap(pac);
      wrapX(pac);
    }
  }

  function targetFor(gh: Ghost): { x: number; y: number } {
    const px = tx(pac.x);
    const py = tx(pac.y);
    const pd = DIRS[pac.dir];
    const elroy = gh.id === 0 && dotsLeft() <= 20;
    if (scatterMode() && !elroy) return SCATTER[gh.id];
    switch (gh.id) {
      case 0: return { x: px, y: py };
      case 1: return { x: px + pd.x * 4, y: py + pd.y * 4 };
      case 2: {
        const r = ghosts[0];
        const ax = px + pd.x * 2;
        const ay = py + pd.y * 2;
        return { x: ax * 2 - tx(r.x), y: ay * 2 - tx(r.y) };
      }
      default: {
        const d = Math.hypot(tx(gh.x) - px, tx(gh.y) - py);
        return d > 8 ? { x: px, y: py } : SCATTER[3];
      }
    }
  }

  function chooseDir(gh: Ghost, cx: number, cy: number): number {
    const rev = (gh.dir + 2) % 4;
    const opts: number[] = [];
    for (let k = 0; k < 4; k++) {
      if (k === rev) continue;
      if (pacOpen(cx + DIRS[k].x, cy + DIRS[k].y)) opts.push(k);
    }
    if (!opts.length) return rev;
    if (gh.fright && gh.state === 'normal') return opts[Math.floor(Math.random() * opts.length)];
    const t = gh.state === 'eyes' ? { x: 13, y: 11 } : targetFor(gh);
    let best = opts[0];
    let bestD = Infinity;
    for (const k of opts) {
      const nx = cx + DIRS[k].x;
      const ny = cy + DIRS[k].y;
      const d = (nx - t.x) ** 2 + (ny - t.y) ** 2;
      if (d < bestD) { bestD = d; best = k; }
    }
    return best;
  }

  function ghostSpeed(gh: Ghost): number {
    const sp = levelSpeeds(s.level);
    if (gh.state === 'eyes' || gh.state === 'enter') return 2;
    if (gh.state === 'house') return 0.5;
    if (gh.state === 'exit') return 0.7;
    const cy = tx(gh.y);
    const cx = tx(gh.x);
    if (cy === 14 && (cx <= 5 || cx >= 22)) return sp.tunnel * BASE;
    if (gh.fright) return sp.ghostF * BASE;
    let v = sp.ghost;
    if (gh.id === 0) { if (dotsLeft() <= 10) v += 0.1; else if (dotsLeft() <= 20) v += 0.05; }
    return v * BASE;
  }

  function moveGhost(gh: Ghost): void {
    let m = ghostSpeed(gh);
    switch (gh.state) {
      case 'house': {
        gh.bob += m;
        gh.y = HOUSE_Y + Math.sin(gh.bob / 2.5) * 4;
        return;
      }
      case 'exit': {
        if (Math.abs(gh.x - DOOR_X) > 0.5) {
          gh.x += Math.sign(DOOR_X - gh.x) * Math.min(m, Math.abs(DOOR_X - gh.x));
          gh.dir = gh.x < DOOR_X ? RIGHT : LEFT;
          return;
        }
        if (Math.abs(gh.y - HOUSE_Y) > 0.5 && gh.y > HOUSE_Y) { gh.y -= Math.min(m, gh.y - HOUSE_Y); return; }
        gh.x = DOOR_X;
        gh.dir = UP;
        gh.y -= m;
        if (gh.y <= DOOR_Y) {
          gh.y = DOOR_Y;
          gh.state = 'normal';
          gh.dir = LEFT;
        }
        return;
      }
      case 'enter': {
        if (Math.abs(gh.x - DOOR_X) > 0.5) {
          gh.x += Math.sign(DOOR_X - gh.x) * Math.min(m, Math.abs(DOOR_X - gh.x));
          return;
        }
        gh.x = DOOR_X;
        gh.dir = 2;
        gh.y += m;
        if (gh.y >= HOUSE_Y) {
          gh.y = HOUSE_Y;
          gh.state = 'exit';
          gh.fright = false;
        }
        return;
      }
      default: break;
    }
    let guard = 0;
    while (m > 1e-6 && guard++ < 12) {
      let d = distToCenter(gh);
      if (d < 1e-6) {
        const cx = tx(gh.x);
        const cy = tx(gh.y);
        if (gh.state === 'eyes' && cy === 11 && (cx === 13 || cx === 14)) {
          gh.state = 'enter';
          return;
        }
        gh.dir = chooseDir(gh, cx, cy);
        d = 8;
      }
      const step = Math.min(m, d);
      gh.x += DIRS[gh.dir].x * step;
      gh.y += DIRS[gh.dir].y * step;
      m -= step;
      if (Math.abs(step - d) < 1e-6) snap(gh);
      wrapX(gh);
    }
  }

  function reverseAll(): void {
    for (const gh of ghosts) if (gh.state === 'normal') gh.dir = (gh.dir + 2) % 4;
  }

  function releaseLimits(): number[] {
    if (s.level === 1) return [0, 0, 30, 60];
    if (s.level === 2) return [0, 0, 0, 50];
    return [0, 0, 0, 0];
  }

  function firstHoused(): Ghost | undefined {
    return [1, 2, 3].map((i) => ghosts[i]).find((g) => g.state === 'house');
  }

  function handleRelease(dt: number): void {
    const g = firstHoused();
    if (!g) { deathRelease = false; return; }
    if (deathRelease) {
      const need = [0, 7, 17, 32][g.id];
      if (globalDots >= need) g.state = 'exit';
    } else if (g.dots >= releaseLimits()[g.id]) {
      g.state = 'exit';
    }
    noDotT += dt;
    if (noDotT > (s.level < 5 ? 4 : 3)) {
      noDotT = 0;
      const h = firstHoused();
      if (h) h.state = 'exit';
    }
  }

  function addScore(n: number): void {
    s.score += n;
    if (!s.extraGiven && s.score >= 10000) {
      s.extraGiven = true;
      s.lives++;
      sfx.win();
    }
  }

  function eatAt(): void {
    const cx = tx(pac.x);
    const cy = tx(pac.y);
    const idx = cy * MW + cx;
    if (!dotSet.has(idx)) return;
    dotSet.delete(idx);
    s.eaten++;
    noDotT = 0;
    if (deathRelease) globalDots++;
    else { const g = firstHoused(); if (g) g.dots++; }
    if (MAZE[cy][cx] === 'o') {
      addScore(50);
      pacPause = 3;
      startFright();
      sfx.tone(180, 0.18, 'square', 0.2, 700);
    } else {
      addScore(10);
      pacPause = 1;
      wakaHi = !wakaHi;
      sfx.tone(wakaHi ? 280 : 520, 0.06, 'triangle', 0.22, wakaHi ? 520 : 280);
    }
    if (s.eaten === 70 || s.eaten === 170) { fruitT = 9.5; fruitsShown++; }
    if (dotSet.size === 0) {
      phase = 'clear';
      phaseT = 3;
      sfx.win();
    }
  }

  function startFright(): void {
    const secs = FRIGHT_SECS[s.level - 1] ?? 0;
    ghostCombo = 0;
    reverseAll();
    if (secs <= 0) return;
    frightT = secs;
    for (const g of ghosts) if (g.state !== 'eyes' && g.state !== 'enter') g.fright = true;
  }

  function wrapDist(ax: number, ay: number, bx: number, by: number): number {
    let dx = Math.abs(ax - bx);
    if (dx > MW * 4) dx = MW * 8 - dx;
    return Math.hypot(dx, ay - by);
  }

  function checkCollisions(): void {
    for (const gh of ghosts) {
      if (gh.state !== 'normal') continue;
      if (wrapDist(gh.x, gh.y, pac.x, pac.y) > 6) continue;
      if (gh.fright) {
        ghostCombo++;
        const pts = 200 * 2 ** Math.min(3, ghostCombo - 1);
        addScore(pts);
        gh.fright = false;
        gh.state = 'eyes';
        popups.push({ x: gh.x, y: gh.y, text: String(pts), t: 60, color: '#22e5ff' });
        hiddenGhost = gh.id;
        phase = 'freeze';
        phaseT = 1;
        sfx.tone(220, 0.45, 'square', 0.2, 1800);
        return;
      }
      phase = 'dying';
      phaseT = 3;
      s.lives--;
      setTimeout(() => sfx.tone(880, 1.3, 'square', 0.18, 110), 1000);
      [0, 1].forEach((i) => setTimeout(() => sfx.tone(300, 0.08, 'square', 0.18, 90), 2350 + i * 150));
      return;
    }
  }

  function siren(): void {
    if (--sirenT > 0) return;
    if (ghosts.some((g) => g.state === 'eyes' || g.state === 'enter')) {
      sirenT = 6;
      sfx.tone(1400, 0.08, 'sine', 0.04, 900);
    } else if (frightT > 0) {
      sirenT = 10;
      sfx.tone(260, 0.12, 'square', 0.04, 520);
    } else {
      sirenT = 16;
      const base = 380 + (1 - dotsLeft() / TOTAL_DOTS) * 260;
      sfx.tone(base, 0.25, 'sine', 0.035, base * 1.5);
    }
  }

  function nextLevel(): void {
    s.level++;
    s.dots = allDots();
    dotSet = new Set(s.dots);
    s.eaten = 0;
    fruitsShown = 0;
    deathRelease = false;
    resetActors();
    phase = 'ready';
    phaseT = 2;
    host.requestSave();
  }

  return {
    update(dt) {
      time++;
      host.setStatus(`Score ${s.score}   Level ${s.level}   Lives ${s.lives}   Best ${host.highScore}`);
      for (const p of popups) p.t--;
      popups = popups.filter((p) => p.t > 0);
      for (const k in KEY_DIR) if (input.pressed(k) || input.down(k)) { if (input.pressed(k) || want < 0) want = KEY_DIR[k]; }

      switch (phase) {
        case 'ready':
          phaseT -= dt;
          if (phaseT <= 0) { phase = 'play'; intro = false; }
          return;
        case 'freeze':
          phaseT -= dt;
          if (phaseT <= 0) { phase = 'play'; hiddenGhost = -1; }
          return;
        case 'clear':
          phaseT -= dt;
          if (phaseT <= 0) nextLevel();
          return;
        case 'over':
          phaseT -= dt;
          if (phaseT <= 0 && !overDone) {
            overDone = true;
            host.gameOver({ score: s.score, message: `Reached level ${s.level}` });
          }
          return;
        case 'dying':
          phaseT -= dt;
          if (phaseT <= 0) {
            if (s.lives <= 0) {
              phase = 'over';
              phaseT = 2;
              return;
            }
            resetActors();
            deathRelease = true;
            globalDots = 0;
            phase = 'ready';
            phaseT = 2;
            host.requestSave();
          }
          return;
        default:
          break;
      }

      // mode timer (paused while frightened)
      if (frightT > 0) {
        frightT -= dt;
        if (frightT <= 0) for (const g of ghosts) g.fright = false;
      } else {
        const sched = modeSchedule(s.level);
        modeT += dt;
        if (modeT >= sched[modeIdx]) {
          modeT = 0;
          modeIdx = Math.min(modeIdx + 1, sched.length - 1);
          reverseAll();
        }
      }

      handleRelease(dt);

      const sp = levelSpeeds(s.level);
      if (pacPause > 0) pacPause--;
      else movePac((frightT > 0 ? sp.pacF : sp.pac) * BASE);
      eatAt();
      if (phase !== 'play') return;

      checkCollisions();
      if (phase !== 'play') return;
      for (const gh of ghosts) moveGhost(gh);
      checkCollisions();
      if (phase !== 'play') return;

      if (fruitT > 0) {
        fruitT -= dt;
        if (Math.abs(pac.x - FRUIT_POS.x) < 6 && tx(pac.y) === tx(FRUIT_POS.y)) {
          const pts = FRUIT_PTS[fruitIndex(s.level)];
          addScore(pts);
          fruitT = 0;
          popups.push({ x: FRUIT_POS.x, y: FRUIT_POS.y, text: String(pts), t: 120, color: '#ffb8ff' });
          sfx.pickup();
        }
      }
      siren();
    },

    draw(g) {
      clear(g, '#000');
      const flashWhite = phase === 'clear' && phaseT < 2 && Math.floor(phaseT * 4) % 2 === 0;
      g.drawImage(flashWhite ? mazeWhite : mazeBlue, 0, TOP);

      if (phase !== 'clear') {
        for (const idx of dotSet) {
          const x = (idx % MW) * 8;
          const y = Math.floor(idx / MW) * 8 + TOP;
          if (MAZE[Math.floor(idx / MW)][idx % MW] === 'o') {
            if (Math.floor(time / 10) % 2 === 0 || phase !== 'play') {
              rect(g, x + 1, y + 2, 6, 4, '#ffb8ae');
              rect(g, x + 2, y + 1, 4, 6, '#ffb8ae');
            }
          } else {
            rect(g, x + 3, y + 3, 2, 2, '#ffb8ae');
          }
        }
      }

      if (fruitT > 0 && phase !== 'clear') drawFruit(g, fruitIndex(s.level), FRUIT_POS.x, FRUIT_POS.y + TOP);

      // ghosts
      const introText = intro && phase === 'ready' && phaseT > 2.2;
      const showGhosts = !introText && !(phase === 'dying' && phaseT < 2) && phase !== 'clear' && phase !== 'over';
      if (showGhosts) {
        const frame = Math.floor(time / 8) % 2;
        for (const gh of ghosts) {
          if (gh.id === hiddenGhost && phase === 'freeze') continue;
          const x = Math.round(gh.x) - 7;
          const y = Math.round(gh.y) - 7 + TOP;
          if (gh.state === 'eyes' || gh.state === 'enter') {
            drawEyes(g, x, y, gh.dir);
            continue;
          }
          if (gh.fright) {
            const flashing = frightT < 2 && Math.floor(frightT * 5) % 2 === 0;
            g.drawImage(ghostSprites[flashing ? 5 : 4][frame], x, y);
            const face = flashing ? '#ff3b3b' : '#ffd0b0';
            rect(g, x + 4, y + 5, 2, 2, face);
            rect(g, x + 8, y + 5, 2, 2, face);
            for (let i = 0; i < 5; i++) rect(g, x + 2 + i * 2, y + 9 + (i % 2), 2, 1, face);
          } else {
            g.drawImage(ghostSprites[gh.id][frame], x, y);
            drawEyes(g, x, y, gh.dir);
          }
        }
      }

      // pac
      if (phase !== 'over' && !introText) {
        const cx = Math.round(pac.x);
        const cy = Math.round(pac.y) + TOP;
        g.fillStyle = '#ffe600';
        const rot = [-Math.PI / 2, Math.PI, Math.PI / 2, 0][pac.dir];
        if (phase === 'dying' && phaseT < 2) {
          const t = Math.min(1, (2 - phaseT) / 1.5);
          if (t < 1) {
            const a = 0.1 + t * Math.PI;
            g.beginPath();
            g.moveTo(cx, cy);
            g.arc(cx, cy, 6.5, -Math.PI / 2 + a, -Math.PI / 2 + Math.PI * 2 - a);
            g.closePath();
            g.fill();
          } else if (phaseT > 0.2) {
            for (let i = 0; i < 8; i++) {
              const a = (i / 8) * Math.PI * 2;
              const r = 4 + (0.5 - phaseT) * 10;
              rect(g, cx + Math.cos(a) * r, cy + Math.sin(a) * r, 1, 2, '#ffe600');
            }
          }
        } else if (phase !== 'clear' || phaseT > 0) {
          const mouth = phase === 'ready' ? 0.05 : [0.05, 0.4, 0.8, 0.4][Math.floor(pacAnim / 2) % 4];
          g.beginPath();
          g.moveTo(cx, cy);
          g.arc(cx, cy, 6.5, rot + mouth, rot + Math.PI * 2 - mouth);
          g.closePath();
          g.fill();
        }
      }

      for (const p of popups) text(g, p.text, p.x, p.y + TOP - 4, { color: p.color, align: 'center' });

      // HUD
      if (Math.floor(time / 16) % 2 === 0 || phase !== 'play') text(g, '1UP', 24, 0, { color: '#ffffff' });
      text(g, String(s.score).padStart(2, '0'), 56, 9, { color: '#ffffff', align: 'right' });
      text(g, 'HIGH SCORE', 112, 0, { color: '#ffffff', align: 'center' });
      text(g, String(Math.max(host.highScore, s.score)).padStart(2, '0'), 136, 9, { color: '#ffffff', align: 'right' });

      const by = TOP + MH * 8 + 2;
      for (let i = 0; i < Math.min(s.lives - 1, 5); i++) {
        const lx = 16 + i * 16;
        g.fillStyle = '#ffe600';
        g.beginPath();
        g.moveTo(lx, by + 6);
        g.arc(lx, by + 6, 6, Math.PI + 0.6, Math.PI * 3 - 0.6);
        g.closePath();
        g.fill();
      }
      const first = Math.max(1, s.level - 6);
      for (let l = first, i = 0; l <= s.level; l++, i++) drawFruit(g, fruitIndex(l), 208 - i * 16, by + 6);

      if (phase === 'ready') {
        if (introText) text(g, 'PLAYER ONE', 112, TOP + 11 * 8, { color: '#22e5ff', align: 'center' });
        text(g, 'READY!', 112, TOP + 17 * 8, { color: '#ffe600', align: 'center' });
      }
      if (phase === 'over') text(g, 'GAME  OVER', 112, TOP + 17 * 8, { color: '#ff3b3b', align: 'center' });
    },

    save: () => {
      if (phase === 'over' || s.lives <= 0) return undefined;
      s.dots = [...dotSet];
      return s;
    },
  } satisfies Game;
};

function drawEyes(g: CanvasRenderingContext2D, x: number, y: number, dir: number): void {
  const d = DIRS[dir];
  for (const ex of [2, 8]) {
    const ox = x + ex + d.x;
    const oy = y + 3 + d.y;
    rect(g, ox + 1, oy, 2, 1, '#ffffff');
    rect(g, ox, oy + 1, 4, 3, '#ffffff');
    rect(g, ox + 1, oy + 4, 2, 1, '#ffffff');
    rect(g, ox + 1 + d.x, oy + 1 + d.y + 1, 2, 2, '#2a3bff');
  }
}

function drawFruit(g: CanvasRenderingContext2D, kind: number, cx: number, cy: number): void {
  const x = Math.round(cx) - 6;
  const y = Math.round(cy) - 6;
  const R = (dx: number, dy: number, w: number, h: number, c: string) => rect(g, x + dx, y + dy, w, h, c);
  switch (kind) {
    case 0: // cherries
      R(7, 0, 2, 1, '#8b5a2b'); R(6, 1, 1, 3, '#8b5a2b'); R(9, 1, 1, 5, '#8b5a2b'); R(5, 4, 1, 2, '#8b5a2b');
      R(1, 6, 5, 5, '#ff2020'); R(2, 5, 3, 7, '#ff2020'); R(7, 7, 5, 4, '#ff2020'); R(8, 6, 3, 6, '#ff2020');
      R(2, 7, 1, 1, '#ffffff'); R(8, 8, 1, 1, '#ffffff');
      break;
    case 1: // berry
      R(3, 0, 6, 2, '#22c55e'); R(2, 2, 8, 5, '#ff2a4a'); R(3, 7, 6, 3, '#ff2a4a'); R(5, 10, 2, 2, '#ff2a4a');
      R(4, 3, 1, 1, '#ffffff'); R(7, 4, 1, 1, '#ffffff'); R(5, 6, 1, 1, '#ffffff'); R(8, 7, 1, 1, '#ffffff');
      break;
    case 2: // peach
      R(6, 0, 1, 2, '#8b5a2b'); R(7, 0, 3, 2, '#22c55e');
      R(2, 3, 8, 8, '#ffa040'); R(1, 4, 10, 6, '#ffa040'); R(3, 2, 6, 10, '#ffa040'); R(3, 4, 2, 2, '#ffd8a0');
      break;
    case 3: // apple
      R(6, 0, 1, 3, '#8b5a2b'); R(2, 3, 8, 8, '#e01818'); R(1, 4, 10, 6, '#e01818'); R(3, 2, 2, 1, '#e01818'); R(7, 2, 2, 1, '#e01818');
      R(3, 4, 2, 2, '#ffb0b0'); R(4, 11, 4, 1, '#e01818');
      break;
    case 4: // grapes
      R(6, 0, 1, 2, '#8b5a2b');
      for (const [dx, dy] of [[2, 2], [5, 2], [8, 2], [3, 5], [6, 5], [4, 8], [7, 8], [5, 10]]) { R(dx, dy, 3, 3, '#4ade80'); R(dx, dy, 1, 1, '#d9f99d'); }
      break;
    case 5: // melon
      R(2, 2, 8, 9, '#16a34a'); R(1, 3, 10, 7, '#16a34a'); R(3, 1, 6, 11, '#16a34a');
      R(4, 1, 1, 11, '#86efac'); R(7, 1, 1, 11, '#86efac'); R(1, 6, 10, 1, '#86efac');
      break;
    case 6: // bell
      R(5, 0, 2, 1, '#facc15'); R(4, 1, 4, 2, '#facc15'); R(3, 3, 6, 4, '#facc15'); R(2, 7, 8, 3, '#facc15'); R(1, 10, 10, 1, '#facc15');
      R(5, 11, 2, 1, '#93c5fd'); R(4, 3, 1, 4, '#fff7c2');
      break;
    default: // key
      R(3, 0, 6, 4, '#22e5ff'); R(5, 1, 2, 2, '#000000'); R(5, 4, 2, 8, '#e5e7eb'); R(7, 7, 2, 1, '#e5e7eb'); R(7, 9, 2, 1, '#e5e7eb');
      break;
  }
}

export default createMazeChase;
