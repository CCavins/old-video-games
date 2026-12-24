import type { Game, GameFactory } from '../../shared/types';
import { clear, rect, text, circle } from '../../shared/draw';
import { shuffle } from '../../shared/util';

const T = 16;
const COLS = 15;
const ROWS = 13;
const OX = 40;
const OY = 32;
const N = COLS * ROWS;

const FLOOR = 0;
const WALL = 1;
const SOFT = 2;
const BURN = 3;

const P_BOMB = 1;
const P_FIRE = 2;
const P_SPEED = 3;
const P_KICK = 4;

const FUSE = 3;
const FLAME_TIME = 0.55;
const ROUND_TIME = 150;
const HURRY_AT = 60;
const HURRY_STEP = 0.25;
const BASE_SPEED = 3.3;

const COLORS = [
  { body: '#3b82f6', dark: '#1e3a8a', tip: '#facc15' },
  { body: '#ef4444', dark: '#7f1d1d', tip: '#fde047' },
  { body: '#22c55e', dark: '#14532d', tip: '#f472b6' },
  { body: '#eab308', dark: '#713f12', tip: '#60a5fa' },
];
const NAMES = ['YOU', 'RED', 'GREEN', 'GOLD'];
const DIRS: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1]];

interface Bomber {
  id: number;
  x: number;
  y: number;
  alive: boolean;
  dying: number;
  speed: number;
  maxBombs: number;
  range: number;
  kick: boolean;
  face: number;
  walk: number;
  cpu: boolean;
  path: number[];
  wait: number;
  replan: number;
  seenBombs: number;
}

interface Bomb { x: number; y: number; fx: number; fy: number; fuse: number; range: number; owner: number; kdx: number; kdy: number }
interface Part { x: number; y: number; vx: number; vy: number; t: number; c: string; s: number }

type Phase = 'intro' | 'play' | 'roundEnd' | 'matchEnd' | 'over';

interface State {
  stage: number;
  round: number;
  pWins: number;
  pLosses: number;
  score: number;
  grid: number[];
  hidden: number[];
  burn: number[];
  pow: number[];
  flame: number[];
  flameDir: number[];
  flameOwner: number[];
  bombers: Bomber[];
  bombs: Bomb[];
  phase: Phase;
  timer: number;
  clock: number;
  hurryIdx: number;
  hurryT: number;
  settle: number;
  result: '' | 'win' | 'lose' | 'draw';
  parts: Part[];
  heldDirs: number[];
}

const idx = (x: number, y: number): number => y * COLS + x;
const inb = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < COLS && y < ROWS;

function isPillar(x: number, y: number): boolean {
  return x === 0 || y === 0 || x === COLS - 1 || y === ROWS - 1 || (x % 2 === 0 && y % 2 === 0);
}

const HURRY: number[] = (() => {
  const out: number[] = [];
  for (let r = 1; r <= 4; r++) {
    const x0 = r, y0 = r, x1 = COLS - 1 - r, y1 = ROWS - 1 - r;
    for (let x = x0; x <= x1; x++) out.push(idx(x, y0));
    for (let y = y0 + 1; y <= y1; y++) out.push(idx(x1, y));
    for (let x = x1 - 1; x >= x0; x--) out.push(idx(x, y1));
    for (let y = y1 - 1; y > y0; y--) out.push(idx(x0, y));
  }
  return out.filter((i) => !isPillar(i % COLS, Math.floor(i / COLS)));
})();

function aiParams(stage: number) {
  const k = stage - 1;
  return {
    aggr: Math.min(1, 0.25 + 0.2 * k),
    react: Math.max(0.03, 0.32 - 0.07 * k),
    idle: Math.max(0, 0.35 - 0.1 * k),
    greed: Math.min(1.4, 0.6 + 0.2 * k),
  };
}

const createBombGrid: GameFactory = (host, saved) => {
  const { input, sfx } = host;
  let s: State = (saved as State) ?? newMatchState();
  let danger: Float64Array = new Float64Array(N);
  let ended = false;
  let anim = 0;

  function newMatchState(): State {
    const st = {
      stage: 1, round: 1, pWins: 0, pLosses: 0, score: 0,
      grid: [], hidden: [], burn: [], pow: [], flame: [], flameDir: [], flameOwner: [],
      bombers: [], bombs: [], phase: 'intro', timer: 0, clock: ROUND_TIME, hurryIdx: 0, hurryT: 0,
      settle: 0, result: '', parts: [], heldDirs: [],
    } as State;
    setupRound(st);
    return st;
  }

  function setupRound(st: State): void {
    const spawns: [number, number][] = [[1, 1], [COLS - 2, ROWS - 2], [COLS - 2, 1], [1, ROWS - 2]];
    const safe = new Set<number>();
    for (const [x, y] of spawns) {
      safe.add(idx(x, y));
      for (const [dx, dy] of DIRS) if (inb(x + dx, y + dy)) safe.add(idx(x + dx, y + dy));
    }
    const density = Math.min(0.82, 0.66 + 0.04 * st.stage);
    st.grid = [];
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
      const i = idx(x, y);
      st.grid.push(isPillar(x, y) ? WALL : !safe.has(i) && Math.random() < density ? SOFT : FLOOR);
    }
    st.hidden = new Array(N).fill(0);
    const softs = shuffle(st.grid.map((t, i) => (t === SOFT ? i : -1)).filter((i) => i >= 0));
    const bag = [
      ...new Array(9).fill(P_BOMB), ...new Array(9).fill(P_FIRE), ...new Array(4).fill(P_SPEED), ...new Array(2).fill(P_KICK),
    ];
    bag.forEach((p, k) => { if (k < softs.length) st.hidden[softs[k]] = p; });
    st.burn = new Array(N).fill(0);
    st.pow = new Array(N).fill(0);
    st.flame = new Array(N).fill(0);
    st.flameDir = new Array(N).fill(0);
    st.flameOwner = new Array(N).fill(-1);
    st.bombs = [];
    st.parts = [];
    const cpuStart = st.stage >= 3 ? 2 : 1;
    st.bombers = spawns.map(([x, y], id) => ({
      id, x, y, alive: true, dying: 0, speed: BASE_SPEED, maxBombs: id === 0 ? 1 : cpuStart,
      range: id === 0 ? 2 : st.stage >= 4 ? 3 : 2, kick: false, face: 2, walk: 0, cpu: id !== 0,
      path: [], wait: 0.3 + Math.random() * 0.5, replan: 0, seenBombs: 0,
    }));
    st.phase = 'intro';
    st.timer = 2.2;
    st.clock = ROUND_TIME;
    st.hurryIdx = 0;
    st.hurryT = 0;
    st.settle = 0;
    st.result = '';
    st.heldDirs = [];
  }

  const bombAt = (x: number, y: number): Bomb | undefined => s.bombs.find((b) => b.x === x && b.y === y);
  const activeBombs = (id: number): number => s.bombs.reduce((n, b) => n + (b.owner === id ? 1 : 0), 0);
  const tileOf = (b: Bomber): number => idx(Math.round(b.x), Math.round(b.y));

  function blocked(b: Bomber, tx: number, ty: number): boolean {
    if (!inb(tx, ty)) return true;
    if (s.grid[idx(tx, ty)] !== FLOOR) return true;
    return !!bombAt(tx, ty) && tileOf(b) !== idx(tx, ty);
  }

  function burst(x: number, y: number, n: number, colors: string[], spd = 60): void {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = spd * (0.3 + Math.random());
      s.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 20, t: 0.4 + Math.random() * 0.4, c: colors[i % colors.length], s: 1 + Math.floor(Math.random() * 2) });
    }
  }

  // ---------- movement ----------
  function moveBomber(b: Bomber, dx: number, dy: number, dist: number): void {
    const horiz = dx !== 0;
    const d = horiz ? dx : dy;
    const along = horiz ? b.x : b.y;
    const across = horiz ? b.y : b.x;
    const ca = Math.round(along);
    const lane = Math.round(across);
    const off = across - lane;
    const tileFree = (a: number, l: number): boolean => !(horiz ? blocked(b, a, l) : blocked(b, l, a));
    let na = along;
    let nc = across;
    if (tileFree(ca + d, lane)) {
      if (Math.abs(off) > 0.0001) {
        const m = Math.min(Math.abs(off), dist);
        nc -= Math.sign(off) * m;
        dist -= m;
      }
      na += d * dist;
    } else {
      const room = d > 0 ? Math.max(0, ca - along) : Math.max(0, along - ca);
      const m = Math.min(room, dist);
      na += d * m;
      dist -= m;
      if (dist > 0) {
        const side = Math.abs(off) > 0.08 ? Math.sign(off) : 0;
        if (side !== 0 && tileFree(ca, lane + side) && tileFree(ca + d, lane + side)) {
          nc += side * dist;
        } else if (b.kick && Math.abs(off) < 0.1) {
          const tx = horiz ? ca + d : lane;
          const ty = horiz ? lane : ca + d;
          const bomb = bombAt(tx, ty);
          if (bomb && bomb.kdx === 0 && bomb.kdy === 0) {
            bomb.kdx = dx;
            bomb.kdy = dy;
            sfx.tone(180, 0.06, 'square', 0.2, 90);
          }
        }
      }
    }
    if (horiz) { b.x = na; b.y = nc; } else { b.y = na; b.x = nc; }
  }

  // ---------- bombs & flames ----------
  function placeBomb(b: Bomber): boolean {
    const x = Math.round(b.x), y = Math.round(b.y);
    if (activeBombs(b.id) >= b.maxBombs || bombAt(x, y) || s.grid[idx(x, y)] !== FLOOR) return false;
    s.bombs.push({ x, y, fx: x, fy: y, fuse: FUSE, range: b.range, owner: b.id, kdx: 0, kdy: 0 });
    sfx.tone(140, 0.05, 'triangle', 0.25);
    return true;
  }

  function blast(x: number, y: number, range: number, visit: (i: number, dir: number) => boolean | void): void {
    visit(idx(x, y), 4);
    for (const [dx, dy] of DIRS) {
      for (let r = 1; r <= range; r++) {
        const tx = x + dx * r, ty = y + dy * r;
        if (!inb(tx, ty)) break;
        const t = s.grid[idx(tx, ty)];
        if (t === WALL) break;
        if (visit(idx(tx, ty), dx !== 0 ? 1 : 2) === true) break;
        if (t !== FLOOR) break;
      }
    }
  }

  function explode(bomb: Bomb): void {
    const k = s.bombs.indexOf(bomb);
    if (k < 0) return;
    s.bombs.splice(k, 1);
    blast(bomb.x, bomb.y, bomb.range, (i, dir) => {
      const t = s.grid[i];
      if (t === SOFT) {
        s.grid[i] = BURN;
        s.burn[i] = 0.5;
        if (bomb.owner === 0) s.score += 10;
        return true;
      }
      if (t === BURN) return true;
      s.flame[i] = FLAME_TIME;
      s.flameDir[i] |= dir;
      s.flameOwner[i] = bomb.owner;
      const other = s.bombs.find((o) => idx(o.x, o.y) === i);
      if (other) { other.fuse = Math.min(other.fuse, 0.07); return true; }
      if (s.pow[i]) {
        s.pow[i] = 0;
        burst(OX + (i % COLS) * T + 8, OY + Math.floor(i / COLS) * T + 8, 8, ['#fff', '#fde047']);
        return true;
      }
      return false;
    });
    burst(OX + bomb.x * T + 8, OY + bomb.y * T + 8, 10, ['#fff7ae', '#fb923c', '#ef4444'], 80);
    sfx.boom();
  }

  function computeDanger(extra?: { x: number; y: number; range: number }): Float64Array {
    const D = new Float64Array(N).fill(Infinity);
    const list = s.bombs.map((b) => ({ x: b.x, y: b.y, range: b.range, t: b.fuse }));
    if (extra) list.push({ ...extra, t: FUSE });
    for (let pass = 0; pass < 6; pass++) {
      let changed = false;
      for (const a of list) {
        blast(a.x, a.y, a.range, (i) => {
          for (const o of list) {
            if (o !== a && idx(o.x, o.y) === i && o.t > a.t) { o.t = a.t; changed = true; }
          }
        });
      }
      if (!changed) break;
    }
    for (const a of list) blast(a.x, a.y, a.range, (i) => { if (a.t < D[i]) D[i] = a.t; });
    for (let i = 0; i < N; i++) if (s.flame[i] > 0) D[i] = 0;
    if (s.clock <= HURRY_AT) {
      for (let k = s.hurryIdx; k < HURRY.length; k++) {
        const t = (k - s.hurryIdx) * HURRY_STEP + Math.max(0, HURRY_STEP - s.hurryT);
        if (t < D[HURRY[k]]) D[HURRY[k]] = t;
      }
    }
    return D;
  }

  // ---------- AI ----------
  function passable(i: number, start: number): boolean {
    if (s.grid[i] !== FLOOR || s.flame[i] > 0) return false;
    if (i === start) return true;
    const x = i % COLS, y = Math.floor(i / COLS);
    return !bombAt(x, y);
  }

  function bfs(b: Bomber, ok: (i: number, depth: number) => boolean, maxDepth: number): { prev: Int32Array; depth: Int32Array; order: number[] } {
    const start = tileOf(b);
    const prev = new Int32Array(N).fill(-2);
    const depth = new Int32Array(N).fill(-1);
    const order = [start];
    prev[start] = -1;
    depth[start] = 0;
    for (let q = 0; q < order.length; q++) {
      const c = order[q];
      if (depth[c] >= maxDepth) continue;
      const cx = c % COLS, cy = Math.floor(c / COLS);
      for (const [dx, dy] of shuffle(DIRS.slice())) {
        const nx = cx + dx, ny = cy + dy;
        if (!inb(nx, ny)) continue;
        const n = idx(nx, ny);
        if (prev[n] !== -2 || !passable(n, start) || !ok(n, depth[c] + 1)) continue;
        prev[n] = c;
        depth[n] = depth[c] + 1;
        order.push(n);
      }
    }
    return { prev, depth, order };
  }

  function pathTo(prev: Int32Array, goal: number): number[] {
    const p: number[] = [];
    for (let c = goal; prev[c] !== -1; c = prev[c]) p.push(c);
    return p.reverse();
  }

  function flee(b: Bomber, D: Float64Array): number[] | null {
    const st = 1 / b.speed;
    const start = tileOf(b);
    const r = bfs(b, (i, d) => D[i] > (d + 1) * st + 0.12, 14);
    let best = -1;
    for (const i of r.order) if (i !== start && D[i] === Infinity) { best = i; break; }
    if (best < 0) return null;
    return pathTo(r.prev, best);
  }

  function enemiesInBlast(b: Bomber, x: number, y: number, range: number): number {
    let n = 0;
    blast(x, y, range, (i) => {
      for (const o of s.bombers) if (o.alive && o.id !== b.id && tileOf(o) === i) n++;
    });
    return n;
  }

  function softInBlast(x: number, y: number, range: number, D: Float64Array): number {
    let n = 0;
    blast(x, y, range, (i) => { if (s.grid[i] === SOFT && D[i] === Infinity) n++; });
    return n;
  }

  function plan(b: Bomber): void {
    const ai = aiParams(s.stage);
    const start = tileOf(b);
    const cx = start % COLS, cy = Math.floor(start / COLS);
    b.replan = 0;
    if (danger[start] < Infinity) {
      b.path = flee(b, danger) ?? desperate(b);
      return;
    }
    if (activeBombs(b.id) < b.maxBombs && !bombAt(cx, cy)) {
      const soft = softInBlast(cx, cy, b.range, danger);
      const foes = enemiesInBlast(b, cx, cy, b.range);
      const close = s.bombers.some((o) => o.alive && o.id !== b.id && Math.abs(o.x - cx) + Math.abs(o.y - cy) <= 2.5);
      const want = foes > 0 ? Math.random() < 0.35 + 0.65 * ai.aggr
        : close ? Math.random() < 0.15 + 0.5 * ai.aggr
          : soft > 0 && Math.random() < 0.85;
      if (want) {
        const esc = flee(b, computeDanger({ x: cx, y: cy, range: b.range }));
        if (esc && placeBomb(b)) {
          b.path = esc;
          b.seenBombs = s.bombs.length;
          return;
        }
      }
    }
    const canBomb = activeBombs(b.id) < b.maxBombs;
    const r = bfs(b, (i) => danger[i] === Infinity, 24);
    const foes = s.bombers.filter((o) => o.alive && o.id !== b.id);
    let best = start;
    let bestScore = -Infinity;
    for (const i of r.order) {
      const d = r.depth[i];
      const x = i % COLS, y = Math.floor(i / COLS);
      let sc = Math.random() * 0.4;
      let near = 99;
      for (const o of foes) {
        const m = Math.abs(Math.round(o.x) - x) + Math.abs(Math.round(o.y) - y);
        near = Math.min(near, o.id === 0 ? m * 0.8 : m);
      }
      sc -= near * (0.5 + 0.5 * ai.aggr);
      if (s.pow[i]) sc += 9 * ai.greed;
      if (canBomb && d > 0) {
        const soft = softInBlast(x, y, b.range, danger);
        if (soft) sc += 2 + soft * 2;
        if (enemiesInBlast(b, x, y, b.range)) sc += 3 + 6 * ai.aggr;
      }
      sc -= d * 0.45;
      if (d === 0) sc -= 1.5;
      if (sc > bestScore) { bestScore = sc; best = i; }
    }
    if (best === start) {
      b.path = [];
      b.wait = 0.15 + Math.random() * 0.35;
    } else {
      b.path = pathTo(r.prev, best);
      if (Math.random() < ai.idle * 0.3) b.wait = 0.2 + Math.random() * 0.5;
    }
  }

  function desperate(b: Bomber): number[] {
    const start = tileOf(b);
    const cx = start % COLS, cy = Math.floor(start / COLS);
    let best = -1;
    let bt = danger[start];
    for (const [dx, dy] of DIRS) {
      const n = idx(cx + dx, cy + dy);
      if (inb(cx + dx, cy + dy) && passable(n, start) && danger[n] > bt) { bt = danger[n]; best = n; }
    }
    return best >= 0 ? [best] : [];
  }

  function aiUpdate(b: Bomber, dt: number): void {
    const ai = aiParams(s.stage);
    if (s.bombs.length > b.seenBombs && b.replan <= 0) b.replan = ai.react;
    b.seenBombs = s.bombs.length;
    const here = tileOf(b);
    const inDanger = danger[here] < Infinity;
    if (b.replan > 0) {
      b.replan -= dt;
      if (b.replan <= 0) plan(b);
    }
    if (b.wait > 0) {
      b.wait -= dt;
      if (inDanger) { b.wait = 0; plan(b); } else return;
    }
    if (!b.path.length) { plan(b); if (!b.path.length) return; }
    const wp = b.path[0];
    const tx = wp % COLS, ty = Math.floor(wp / COLS);
    if (!passable(wp, here) || (danger[wp] < Infinity && !inDanger && danger[wp] < 0.6)) {
      plan(b);
      return;
    }
    let dist = b.speed * dt;
    for (let guard = 0; guard < 3 && dist > 0; guard++) {
      const ddx = tx - b.x, ddy = ty - b.y;
      const ax = Math.abs(ddx), ay = Math.abs(ddy);
      if (ax < 1e-4 && ay < 1e-4) break;
      const useX = ay < 1e-4 || (ax > 1e-4 && ax <= ay);
      if (useX) {
        const m = Math.min(ax, dist);
        b.x += Math.sign(ddx) * m;
        dist -= m;
        b.face = ddx > 0 ? 0 : 1;
      } else {
        const m = Math.min(ay, dist);
        b.y += Math.sign(ddy) * m;
        dist -= m;
        b.face = ddy > 0 ? 2 : 3;
      }
    }
    b.walk += dt;
    if (Math.abs(tx - b.x) < 1e-4 && Math.abs(ty - b.y) < 1e-4) {
      b.x = tx;
      b.y = ty;
      b.path.shift();
      plan(b);
    }
  }

  // ---------- player ----------
  const KEYS: [string, number, number, number][] = [
    ['ArrowRight', 1, 0, 0], ['ArrowLeft', -1, 0, 1], ['ArrowDown', 0, 1, 2], ['ArrowUp', 0, -1, 3],
  ];

  function playerUpdate(b: Bomber, dt: number): void {
    for (let k = 0; k < 4; k++) if (input.pressed(KEYS[k][0])) { s.heldDirs = s.heldDirs.filter((d) => d !== k); s.heldDirs.push(k); }
    s.heldDirs = s.heldDirs.filter((k) => input.down(KEYS[k][0]));
    if (s.heldDirs.length) {
      const k = s.heldDirs[s.heldDirs.length - 1];
      const [, dx, dy, face] = KEYS[k];
      moveBomber(b, dx, dy, b.speed * dt);
      b.face = face;
      b.walk += dt;
    }
    if (input.pressed('Space') || input.pressed('KeyX')) placeBomb(b);
  }

  // ---------- simulation ----------
  function killBomber(b: Bomber, by: number): void {
    if (!b.alive) return;
    b.alive = false;
    b.dying = 1;
    b.path = [];
    burst(OX + b.x * T + 8, OY + b.y * T + 8, 16, [COLORS[b.id].body, '#fff', COLORS[b.id].tip], 70);
    if (b.id === 0) sfx.lose();
    else {
      sfx.tone(600, 0.3, 'sawtooth', 0.2, 80);
      if (by === 0) s.score += 200 * s.stage;
    }
  }

  function collect(b: Bomber): void {
    const i = tileOf(b);
    const p = s.pow[i];
    if (!p) return;
    s.pow[i] = 0;
    if (p === P_BOMB) b.maxBombs = Math.min(8, b.maxBombs + 1);
    if (p === P_FIRE) b.range = Math.min(8, b.range + 1);
    if (p === P_SPEED) b.speed = Math.min(BASE_SPEED + 2.4, b.speed + 0.6);
    if (p === P_KICK) b.kick = true;
    if (b.id === 0) { s.score += 50; sfx.pickup(); }
  }

  function stepPlay(dt: number): void {
    s.clock -= dt;
    danger = computeDanger();
    for (const b of s.bombers) {
      if (!b.alive) { if (b.dying > 0) b.dying -= dt; continue; }
      if (b.cpu) aiUpdate(b, dt); else playerUpdate(b, dt);
      collect(b);
    }

    for (const bomb of s.bombs) {
      if (bomb.kdx || bomb.kdy) {
        const cx = Math.round(bomb.fx), cy = Math.round(bomb.fy);
        const nx = cx + bomb.kdx, ny = cy + bomb.kdy;
        const nb = !inb(nx, ny) || s.grid[idx(nx, ny)] !== FLOOR || !!s.pow[idx(nx, ny)] || s.bombs.some((o) => o !== bomb && o.x === nx && o.y === ny)
          || s.bombers.some((o) => o.alive && tileOf(o) === idx(nx, ny));
        const v = 9 * dt;
        if (nb) {
          const ex = cx - bomb.fx, ey = cy - bomb.fy;
          const d = Math.hypot(ex, ey);
          if (d <= v) { bomb.fx = cx; bomb.fy = cy; bomb.kdx = 0; bomb.kdy = 0; } else { bomb.fx += (ex / d) * v; bomb.fy += (ey / d) * v; }
        } else { bomb.fx += bomb.kdx * v; bomb.fy += bomb.kdy * v; }
        bomb.x = Math.round(bomb.fx);
        bomb.y = Math.round(bomb.fy);
      }
      bomb.fuse -= dt;
    }
    for (let guard = 0; guard < 20; guard++) {
      const ready = s.bombs.find((b) => b.fuse <= 0 || s.flame[idx(b.x, b.y)] > 0);
      if (!ready) break;
      explode(ready);
    }

    for (let i = 0; i < N; i++) {
      if (s.flame[i] > 0) {
        s.flame[i] -= dt;
        if (s.flame[i] <= 0) { s.flame[i] = 0; s.flameDir[i] = 0; }
      }
      if (s.grid[i] === BURN) {
        s.burn[i] -= dt;
        if (s.burn[i] <= 0) {
          s.grid[i] = FLOOR;
          s.pow[i] = s.hidden[i];
          s.hidden[i] = 0;
          burst(OX + (i % COLS) * T + 8, OY + Math.floor(i / COLS) * T + 8, 5, ['#a16207', '#78350f', '#fbbf24'], 40);
        }
      }
    }
    for (const b of s.bombers) if (b.alive && s.flame[tileOf(b)] > 0) killBomber(b, s.flameOwner[tileOf(b)]);

    if (s.clock <= HURRY_AT && s.hurryIdx < HURRY.length) {
      if (s.hurryIdx === 0 && s.hurryT === 0) sfx.tone(880, 0.4, 'square', 0.25, 440);
      s.hurryT += dt;
      while (s.hurryT >= HURRY_STEP && s.hurryIdx < HURRY.length) {
        s.hurryT -= HURRY_STEP;
        const i = HURRY[s.hurryIdx++];
        const x = i % COLS, y = Math.floor(i / COLS);
        s.grid[i] = WALL;
        s.pow[i] = 0;
        s.hidden[i] = 0;
        s.flame[i] = 0;
        const bomb = bombAt(x, y);
        if (bomb) s.bombs.splice(s.bombs.indexOf(bomb), 1);
        for (const b of s.bombers) if (b.alive && tileOf(b) === i) killBomber(b, -1);
        sfx.tone(90, 0.06, 'square', 0.2);
        burst(OX + x * T + 8, OY + y * T + 14, 4, ['#9ca3af', '#e5e7eb'], 30);
      }
    }

    const player = s.bombers[0];
    const cpus = s.bombers.filter((b) => b.cpu && b.alive).length;
    if (s.settle > 0) {
      s.settle -= dt;
      if (s.settle <= 0) endRound(player.alive && cpus === 0 ? 'win' : !player.alive && cpus === 0 ? 'draw' : player.alive ? 'win' : 'lose');
    } else if (!player.alive || cpus === 0) {
      s.settle = 1.2;
    } else if (s.clock <= 0) {
      endRound('draw');
    }
  }

  function endRound(r: 'win' | 'lose' | 'draw'): void {
    s.result = r;
    s.phase = 'roundEnd';
    s.timer = 2.6;
    if (r === 'win') {
      s.pWins++;
      s.score += 1000 * s.stage + Math.max(0, Math.floor(s.clock)) * 5;
      sfx.win();
    } else if (r === 'lose') s.pLosses++;
    else sfx.tone(300, 0.4, 'triangle', 0.25, 200);
    host.requestSave();
  }

  function finish(): void {
    if (ended) return;
    ended = true;
    host.gameOver({ score: s.score, won: false, message: `Fell in stage ${s.stage} \u00b7 ${s.stage - 1} stage${s.stage === 2 ? '' : 's'} cleared` });
  }

  // ---------- drawing ----------
  function drawFloor(g: CanvasRenderingContext2D): void {
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
      const px = OX + x * T, py = OY + y * T;
      const t = s.grid[idx(x, y)];
      if (t === WALL) continue;
      rect(g, px, py, T, T, (x + y) % 2 ? '#2f7d32' : '#348a37');
      if (y > 0 && s.grid[idx(x, y - 1)] !== FLOOR) rect(g, px, py, T, 3, '#1f5c22');
      if (x > 0 && s.grid[idx(x - 1, y)] !== FLOOR) rect(g, px, py, 2, T, '#25682a');
    }
  }

  function drawWall(g: CanvasRenderingContext2D, px: number, py: number, border: boolean): void {
    rect(g, px, py, T, T, border ? '#4b5563' : '#6b7280');
    rect(g, px, py, T, 2, '#d1d5db');
    rect(g, px, py, 2, T, '#9ca3af');
    rect(g, px, py + T - 2, T, 2, '#374151');
    rect(g, px + T - 2, py, 2, T, '#374151');
    if (!border) {
      rect(g, px + 4, py + 4, 8, 8, '#9ca3af');
      rect(g, px + 5, py + 5, 6, 6, '#7c8592');
    } else {
      rect(g, px + 3, py + 3, 2, 2, '#9ca3af');
      rect(g, px + 11, py + 11, 2, 2, '#9ca3af');
    }
  }

  function drawSoft(g: CanvasRenderingContext2D, px: number, py: number, burnT: number): void {
    if (burnT > 0) {
      const f = Math.floor((0.5 - burnT) * 10);
      rect(g, px, py, T, T, ['#fbbf24', '#f97316', '#b45309', '#7c2d12', '#451a03'][Math.min(4, f >> 1)]);
      for (let i = 0; i < 4; i++) rect(g, px + ((i * 5 + f * 3) % 13), py + ((i * 7 + f) % 13), 3, 3, '#fde68a');
      return;
    }
    rect(g, px, py, T, T, '#b45309');
    for (let r = 0; r < 4; r++) {
      const yy = py + r * 4;
      rect(g, px, yy + 3, T, 1, '#78350f');
      const sh = r % 2 ? 4 : 0;
      for (let c = 0; c < 3; c++) rect(g, px + ((sh + c * 8) % T), yy, 1, 3, '#78350f');
      rect(g, px + 1, yy, T - 2, 1, '#d97706');
    }
  }

  function drawPow(g: CanvasRenderingContext2D, px: number, py: number, p: number): void {
    const flash = Math.floor(anim * 6) % 2;
    rect(g, px + 1, py + 1, 14, 14, flash ? '#1e293b' : '#334155');
    rect(g, px + 1, py + 1, 14, 1, '#94a3b8');
    rect(g, px + 1, py + 14, 14, 1, '#0f172a');
    const cx = px + 8, cy = py + 8;
    if (p === P_BOMB) {
      circle(g, cx, cy + 1, 4, '#111');
      rect(g, cx - 2, cy - 1, 2, 2, '#9ca3af');
      rect(g, cx + 2, cy - 5, 2, 2, '#f97316');
    } else if (p === P_FIRE) {
      rect(g, cx - 3, cy - 1, 6, 6, '#ef4444');
      rect(g, cx - 2, cy - 4, 4, 4, '#f97316');
      rect(g, cx - 1, cy - 6, 2, 3, '#fde047');
      rect(g, cx - 1, cy + 1, 2, 3, '#fef9c3');
    } else if (p === P_SPEED) {
      rect(g, cx - 5, cy - 1, 7, 3, '#38bdf8');
      rect(g, cx + 1, cy - 3, 2, 7, '#38bdf8');
      rect(g, cx + 3, cy - 2, 2, 5, '#38bdf8');
      rect(g, cx - 6, cy - 4, 3, 1, '#e0f2fe');
      rect(g, cx - 6, cy + 3, 3, 1, '#e0f2fe');
    } else {
      rect(g, cx - 3, cy - 5, 4, 7, '#a855f7');
      rect(g, cx - 3, cy + 1, 8, 3, '#a855f7');
      rect(g, cx - 3, cy + 4, 8, 1, '#581c87');
    }
  }

  function drawFlame(g: CanvasRenderingContext2D, px: number, py: number, t: number, dir: number): void {
    const k = Math.min(1, t / FLAME_TIME);
    const w = 4 + Math.round(10 * Math.sin(k * Math.PI));
    const layers: [number, string][] = [[w, '#ef4444'], [Math.max(2, w - 4), '#fb923c'], [Math.max(1, w - 8), '#fef3c7']];
    for (const [lw, c] of layers) {
      const o = (T - lw) / 2;
      if (dir & 1 || dir & 4) rect(g, px, py + o, T, lw, c);
      if (dir & 2 || dir & 4) rect(g, px + o, py, lw, T, c);
      if (dir & 4) rect(g, px + o - 1, py + o - 1, lw + 2, lw + 2, c);
    }
  }

  function drawBomb(g: CanvasRenderingContext2D, b: Bomb): void {
    const px = OX + b.fx * T + 8, py = OY + b.fy * T + 9;
    const pulse = Math.sin((FUSE - b.fuse) * (b.fuse < 1 ? 18 : 8)) * 0.8;
    const r = 5.5 + pulse;
    circle(g, px, py + 5, 5, 'rgba(0,0,0,0.3)');
    circle(g, px, py, r, b.fuse < 0.8 && Math.floor(b.fuse * 12) % 2 ? '#7f1d1d' : '#111827');
    rect(g, px - 3, py - 3, 2, 2, '#9ca3af');
    rect(g, px - 1, py - r - 2, 2, 3, '#a8a29e');
    const sp = Math.floor(anim * 20) % 3;
    rect(g, px - 1 + (sp - 1), py - r - 4, 2, 2, sp === 0 ? '#fff' : '#fb923c');
  }

  function drawBomber(g: CanvasRenderingContext2D, b: Bomber, mini = false, mx = 0, my = 0): void {
    const col = COLORS[b.id];
    let px: number, py: number;
    if (mini) { px = mx; py = my; } else { px = OX + b.x * T; py = OY + b.y * T; }
    if (!mini && !b.alive) {
      if (b.dying <= 0) return;
      if (Math.floor(b.dying * 16) % 2) return;
    }
    const moving = !mini && b.alive && (b.cpu ? b.path.length > 0 && b.wait <= 0 : s.heldDirs.length > 0);
    const step = moving ? Math.floor(b.walk * 8) % 2 : 0;
    const bob = step ? -1 : 0;
    if (!mini) {
      g.fillStyle = 'rgba(0,0,0,0.3)';
      g.fillRect(Math.round(px + 3), Math.round(py + 13), 10, 3);
      rect(g, px + 4, py + 13 - (step ? 1 : 0), 3, 2, col.dark);
      rect(g, px + 9, py + 13 - (step ? 0 : 1), 3, 2, col.dark);
      rect(g, px + 4, py + 9 + bob, 8, 4, col.body);
      rect(g, px + 3, py + 10 + bob, 1, 2, '#f1f5f9');
      rect(g, px + 12, py + 10 + bob, 1, 2, '#f1f5f9');
      rect(g, px + 4, py + 11 + bob, 8, 1, col.dark);
    }
    const hy = py + 1 + bob;
    rect(g, px + 3, hy + 1, 10, 7, '#f1f5f9');
    rect(g, px + 4, hy, 8, 9, '#f1f5f9');
    rect(g, px + 4, hy + 7, 8, 1, '#cbd5e1');
    rect(g, px + 7, hy - 2, 2, 2, col.tip);
    rect(g, px + 7, hy - 1, 2, 1, col.dark);
    if (b.face !== 3 || mini) {
      const sx = mini ? 0 : b.face === 0 ? 1 : b.face === 1 ? -1 : 0;
      rect(g, px + 5 + sx, hy + 3, 6, 4, col.body);
      rect(g, px + 6 + sx, hy + 4, 1, 2, '#fff');
      rect(g, px + 9 + sx, hy + 4, 1, 2, '#fff');
    } else {
      rect(g, px + 5, hy + 3, 6, 2, '#e2e8f0');
    }
  }

  function banner(g: CanvasRenderingContext2D, a: string, b?: string, color = '#fde047'): void {
    const h = b ? 40 : 26;
    const y = OY + 104 - h / 2;
    rect(g, OX, y, COLS * T, h, 'rgba(0,0,0,0.7)');
    rect(g, OX, y, COLS * T, 1, color);
    rect(g, OX, y + h - 1, COLS * T, 1, color);
    text(g, a, 160, y + 5, { size: 16, align: 'center', color, shadow: '#000' });
    if (b) text(g, b, 160, y + 26, { align: 'center', color: '#fff' });
  }

  function drawHud(g: CanvasRenderingContext2D): void {
    rect(g, 0, 0, 320, OY, '#1c0a02');
    rect(g, 0, OY - 2, 320, 2, '#f97316');
    text(g, `SC ${String(s.score).padStart(6, '0')}`, 4, 4, { color: '#fed7aa' });
    text(g, `HI ${String(Math.max(host.highScore, s.score)).padStart(6, '0')}`, 316, 4, { color: '#fed7aa', align: 'right' });
    const t = Math.max(0, Math.ceil(s.clock));
    const tc = s.clock <= HURRY_AT && Math.floor(anim * 4) % 2 ? '#ef4444' : '#fff';
    text(g, `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`, 160, 4, { align: 'center', color: tc });
    text(g, `STAGE ${s.stage}-${s.round}`, 4, 17, { color: '#fdba74' });
    s.bombers.forEach((b, i) => {
      const x = 118 + i * 22;
      drawBomber(g, b, true, x, 14);
      if (!b.alive) {
        rect(g, x + 2, 20, 12, 2, '#ef4444');
      }
    });
    text(g, 'W', 230, 17, { color: '#86efac' });
    for (let i = 0; i < 2; i++) rect(g, 240 + i * 9, 17, 7, 7, i < s.pWins ? '#22c55e' : '#3f3f46');
    text(g, 'L', 262, 17, { color: '#fca5a5' });
    for (let i = 0; i < 2; i++) rect(g, 272 + i * 9, 17, 7, 7, i < s.pLosses ? '#ef4444' : '#3f3f46');
  }

  function drawSides(g: CanvasRenderingContext2D): void {
    for (const sx of [0, 280]) {
      rect(g, sx, OY, 40, 240 - OY, '#2a1205');
      for (let y = OY; y < 240; y += 8) {
        rect(g, sx, y + 7, 40, 1, '#1c0a02');
        for (let x = (y / 8) % 2 ? 0 : 6; x < 40; x += 12) rect(g, sx + x, y, 1, 7, '#1c0a02');
      }
    }
    const p = s.bombers[0];
    const rows: [number, string][] = [[P_BOMB, `${p.maxBombs}`], [P_FIRE, `${p.range}`], [P_SPEED, `${Math.round((p.speed - BASE_SPEED) / 0.6) + 1}`], [P_KICK, p.kick ? 'Y' : '-']];
    rows.forEach(([kind, v], i) => {
      const y = OY + 10 + i * 26;
      drawPow(g, 3, y, kind);
      text(g, v, 22, y + 5, { color: '#fff' });
    });
    for (let i = 1; i < 4; i++) {
      const b = s.bombers[i];
      const y = OY + 10 + (i - 1) * 32;
      text(g, NAMES[i], 300, y, { color: b.alive ? COLORS[i].body : '#52525b', align: 'center' });
      drawBomber(g, b, true, 292, y + 10);
      if (!b.alive) rect(g, 294, y + 16, 12, 2, '#ef4444');
    }
    const ai = aiParams(s.stage);
    text(g, 'AI', 300, 214, { color: '#fdba74', align: 'center' });
    for (let i = 0; i < 4; i++) rect(g, 286 + i * 7, 225, 5, 5, i < Math.round(ai.aggr * 4) ? '#f97316' : '#3f3f46');
  }

  return {
    update(dt) {
      anim += dt;
      for (const p of s.parts) { p.t -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 120 * dt; }
      s.parts = s.parts.filter((p) => p.t > 0);

      if (s.phase === 'intro') {
        s.timer -= dt;
        if (s.timer <= 0.6 && s.timer + dt > 0.6) sfx.select();
        if (s.timer <= 0) s.phase = 'play';
      } else if (s.phase === 'play') {
        stepPlay(dt);
      } else if (s.phase === 'roundEnd') {
        for (const b of s.bombers) if (b.dying > 0) b.dying -= dt;
        for (let i = 0; i < N; i++) if (s.flame[i] > 0) s.flame[i] = Math.max(0, s.flame[i] - dt);
        s.timer -= dt;
        if (s.timer <= 0) {
          if (s.pWins >= 2) {
            s.phase = 'matchEnd';
            s.timer = 3;
            s.score += 5000 * s.stage;
            sfx.win();
          } else if (s.pLosses >= 2) {
            s.phase = 'over';
            s.timer = 2.5;
            sfx.lose();
          } else {
            if (s.result !== 'draw') s.round++;
            setupRound(s);
          }
        }
      } else if (s.phase === 'matchEnd') {
        s.timer -= dt;
        if (s.timer <= 0) {
          s.stage++;
          s.round = 1;
          s.pWins = 0;
          s.pLosses = 0;
          setupRound(s);
          host.requestSave();
        }
      } else if (s.phase === 'over') {
        s.timer -= dt;
        if (s.timer <= 0) finish();
      }
      host.setStatus(`Score ${s.score}   Stage ${s.stage}   Round ${s.round}   Wins ${s.pWins}/2   Best ${host.highScore}`);
    },

    draw(g) {
      clear(g, '#000');
      drawHud(g);
      drawSides(g);
      drawFloor(g);
      for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
        const i = idx(x, y);
        const px = OX + x * T, py = OY + y * T;
        const t = s.grid[i];
        if (t === WALL) drawWall(g, px, py, x === 0 || y === 0 || x === COLS - 1 || y === ROWS - 1);
        else if (t === SOFT || t === BURN) drawSoft(g, px, py, t === BURN ? s.burn[i] : 0);
        else if (s.pow[i]) drawPow(g, px, py, s.pow[i]);
      }
      for (const b of s.bombs) drawBomb(g, b);
      for (let i = 0; i < N; i++) if (s.flame[i] > 0) drawFlame(g, OX + (i % COLS) * T, OY + Math.floor(i / COLS) * T, s.flame[i], s.flameDir[i]);
      const order = s.bombers.slice().sort((a, b) => a.y - b.y);
      for (const b of order) drawBomber(g, b);
      for (const p of s.parts) rect(g, p.x, p.y, p.s, p.s, p.c);

      if (s.phase === 'play' && s.clock <= HURRY_AT && s.clock > HURRY_AT - 2 && Math.floor(anim * 4) % 2) banner(g, 'HURRY UP!', undefined, '#ef4444');
      if (s.phase === 'intro') {
        if (s.timer > 0.6) banner(g, `STAGE ${s.stage}`, `ROUND ${s.round}  \u00b7  BEST OF 3`);
        else banner(g, 'GO!', undefined, '#4ade80');
      } else if (s.phase === 'roundEnd') {
        if (s.result === 'win') banner(g, 'ROUND WON!', 'LAST BOMBER STANDING', '#4ade80');
        else if (s.result === 'lose') banner(g, 'ROUND LOST', `WINS ${s.pWins}  LOSSES ${s.pLosses}`, '#ef4444');
        else banner(g, 'DRAW GAME', 'REPLAY THE ROUND', '#e5e7eb');
      } else if (s.phase === 'matchEnd') {
        banner(g, `STAGE ${s.stage} CLEAR`, `BONUS ${5000 * s.stage}`, '#fde047');
      } else if (s.phase === 'over') {
        banner(g, 'MATCH LOST', `FINAL SCORE ${s.score}`, '#ef4444');
      }
    },

    save: () => (s.phase === 'over' ? undefined : s),
  } satisfies Game;
};

export default createBombGrid;
