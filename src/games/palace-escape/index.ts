import type { Game, GameFactory } from '../../shared/types';
import { rect, text } from '../../shared/draw';
import { clamp } from '../../shared/util';
import { LEVELS } from './levels';
import { GUARD_LOOKS, K, PRINCE, drawFigure, drawPrincess, mix, runPose, seq, type Pose } from './figure';

const TW = 32, TH = 60, SURF = 54, ROOM_W = 320, ROOM_H = 180;
const GAME_SECONDS = 3600;
const TIME_SCALE = GAME_SECONDS / (25 * 60);
const DEATH_PENALTY = 60;
const RUN = 1.7;
const HANG_DY = 50;

const P_WIND = 8, P_WIND_FAST = 4;
const G_WIND = [18, 15, 12, 10];
const G_COOL: [number, number][] = [[75, 115], [55, 90], [40, 70], [28, 50]];
const G_BLOCK = [0.12, 0.3, 0.5, 0.7];
const G_RIPOSTE = [0.15, 0.35, 0.55, 0.8];

type St = 'stand' | 'turn' | 'run' | 'skid' | 'step' | 'crouch' | 'jumpup' | 'hop' | 'hang' | 'climbup' | 'climbdown'
  | 'fall' | 'land' | 'sjump' | 'rjump' | 'engarde' | 'advance' | 'retreat' | 'strike' | 'block' | 'hit' | 'recoil'
  | 'dead' | 'drink' | 'door' | 'sheathe';

interface Actor {
  x: number; y: number; dir: number; st: St; t: number; vx: number; vy: number; fallY: number;
  edgeX: number; ledgeY: number; sx: number; sy: number; ex: number; ey: number;
  hp: number; maxHp: number; ph: number; rip: number; hurt: number; wind: number; flash: number;
}
interface Guard extends Actor { skill: number; alive: boolean; cool: number; plan: number }
interface Gate { open: number; timer: number }
interface Debris { c: number; y: number; vy: number }

interface SaveData {
  v: 1; lvl: number; time: number; hp: number; maxHp: number; cpMax: number; x: number; y: number; dir: number;
  grid: string[]; gates: Record<string, Gate>; stuck: string[]; exitOpen: boolean; exitLift: number;
  guards: { x: number; y: number; dir: number; hp: number; alive: boolean }[];
}

const THEMES = [
  { back: '#1e2846', back2: '#1a2340', mortar: '#111a30', wall: '#4a5a82', wallHi: '#6c7ca6', wallLo: '#2c3858', top: '#8e9ec4', face: '#4c5c84', faceLo: '#303c5e', plate: '#a0aac8' },
  { back: '#4a2e1e', back2: '#42281a', mortar: '#2c1a10', wall: '#a8784a', wallHi: '#d2a272', wallLo: '#6e4a2a', top: '#ecca94', face: '#ac7c4c', faceLo: '#7a5432', plate: '#f0d8a8' },
];

const GROUNDED: St[] = ['stand', 'turn', 'run', 'skid', 'step', 'crouch', 'land', 'engarde', 'advance', 'retreat', 'strike', 'block', 'hit', 'recoil', 'drink', 'sheathe', 'door'];
const COMBAT: St[] = ['engarde', 'advance', 'retreat', 'strike', 'block', 'hit', 'recoil', 'sheathe'];

const rowOf = (y: number): number => Math.floor((y - 1) / TH);
const colOf = (x: number): number => Math.floor(x / TW);
const surf = (r: number): number => r * TH + SURF;
const hash = (a: number, b: number): number => {
  let h = Math.imul(a, 374761393) + Math.imul(b, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const rnd = (lo: number, hi: number): number => lo + Math.floor(Math.random() * (hi - lo + 1));

function newActor(x: number, y: number, dir: number, hp: number): Actor {
  return { x, y, dir, st: 'stand', t: 0, vx: 0, vy: 0, fallY: y, edgeX: 0, ledgeY: 0, sx: 0, sy: 0, ex: 0, ey: 0, hp, maxHp: hp, ph: 0, rip: 0, hurt: 0, wind: P_WIND, flash: 0 };
}

const createPalaceEscape: GameFactory = (host, saved) => {
  const { input, sfx } = host;

  let lvl = 0;
  let grid: string[][] = [];
  let rows = 0, cols = 0;
  let gates: Record<string, Gate> = {};
  let stuck = new Set<string>();
  let exitOpen = false;
  let exitLift = 0;
  let guards: Guard[] = [];
  let pl: Actor = newActor(0, 0, 1, 3);
  let time = GAME_SECONDS;
  let cpMax = 3;
  let lastSafe = { x: 0, y: 0, dir: 1 };
  const spikes = new Map<string, { ext: number; timer: number }>();
  const shaking = new Map<string, number>();
  let debris: Debris[] = [];
  let frame = 0;
  let msg = '';
  let msgT = 0;
  let levelT = 0;
  let lastMinute = -1;
  let mode: 'play' | 'rescue' | 'over' = 'play';
  let rescueT = 0;
  let deathCause = '';
  let fade = 0;
  let shake = 0;
  let upBuf = 0;

  const tile = (c: number, r: number): string => (r < 0 || c < 0 || r >= rows || c >= cols ? '#' : grid[r][c]);
  const isWall = (c: number, r: number): boolean => tile(c, r) === '#';
  const isFloor = (c: number, r: number): boolean => { const t = tile(c, r); return t !== '.' && t !== '#'; };
  const isGate = (t: string): boolean => t >= 'A' && t <= 'D';
  const isPlate = (t: string): boolean => t >= 'a' && t <= 'd';
  const gateBlocks = (c: number, r: number): boolean => { const t = tile(c, r); return isGate(t) && (gates[t]?.open ?? 0) < 0.75; };
  const say = (s: string, t = 150): void => { msg = s; msgT = t; };
  const def = () => LEVELS[lvl];

  function loadLevel(i: number, freshCheckpoint: boolean): void {
    lvl = i;
    const d = LEVELS[i];
    rows = d.map.length;
    cols = d.map[0].length;
    grid = d.map.map((s) => s.split(''));
    gates = {};
    stuck = new Set();
    exitOpen = false;
    exitLift = 0;
    guards = [];
    spikes.clear();
    shaking.clear();
    debris = [];
    let gi = 0;
    if (freshCheckpoint) cpMax = pl.maxHp;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const t = grid[r][c];
      if (t === 'P') {
        const hp = cpMax;
        pl = newActor(c * TW + 16, surf(r), 1, hp);
        pl.maxHp = cpMax;
        grid[r][c] = '_';
      } else if (t === 'g') {
        const gd = d.guards[gi++] ?? { skill: 0, hp: 3 };
        const a = newActor(c * TW + 16, surf(r), -1, gd.hp);
        guards.push({ ...a, st: 'engarde', skill: gd.skill, alive: true, cool: 60, plan: 0 });
        grid[r][c] = '_';
      } else if (isGate(t) && !gates[t]) gates[t] = { open: 0, timer: 0 };
      else if (t === '^') spikes.set(`${c},${r}`, { ext: 0, timer: 0 });
    }
    lastSafe = { x: pl.x, y: pl.y, dir: pl.dir };
    levelT = 0;
    fade = 1;
    msgT = 0;
    lastMinute = -1;
  }

  // ---- restore ----
  const sd = saved as SaveData | undefined;
  if (sd && sd.v === 1 && LEVELS[sd.lvl]) {
    pl.maxHp = sd.cpMax;
    loadLevel(sd.lvl, true);
    cpMax = sd.cpMax;
    time = sd.time;
    if (Array.isArray(sd.grid) && sd.grid.length === rows) grid = sd.grid.map((s) => s.split(''));
    for (const k of Object.keys(gates)) { const sg = sd.gates?.[k]; if (sg) gates[k] = { open: +sg.open || 0, timer: +sg.timer || 0 }; }
    stuck = new Set(sd.stuck ?? []);
    exitOpen = !!sd.exitOpen;
    exitLift = sd.exitLift ?? 0;
    pl = newActor(sd.x, sd.y, sd.dir, sd.hp);
    pl.maxHp = sd.maxHp;
    lastSafe = { x: sd.x, y: sd.y, dir: sd.dir };
    (sd.guards ?? []).forEach((g, i) => {
      const gd = guards[i];
      if (!gd) return;
      gd.x = g.x; gd.y = g.y; gd.dir = g.dir; gd.hp = g.hp; gd.alive = g.alive;
      if (!g.alive) { gd.st = 'dead'; gd.t = 999; }
    });
    spikes.clear();
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) if (grid[r][c] === '^') spikes.set(`${c},${r}`, { ext: 0, timer: 0 });
    say(`LEVEL ${lvl + 1}   ${Math.ceil(time / 60)} MINUTES LEFT`, 150);
  } else {
    loadLevel(0, true);
  }

  // ---- geometry helpers ----
  const bodyRows = (a: Actor): number[] => { const r1 = rowOf(a.y), r2 = rowOf(a.y - 28); return r1 === r2 ? [r1] : [r1, r2]; };

  function moveX(a: Actor, dx: number, isPlayer: boolean): boolean {
    if (dx === 0) return false;
    let nx = a.x + dx;
    let blocked = false;
    for (const r of bodyRows(a)) {
      if (dx > 0) { const c = colOf(nx + 6); if (isWall(c, r)) { nx = Math.min(nx, c * TW - 6.01); blocked = true; } }
      else { const c = colOf(nx - 6); if (isWall(c, r)) { nx = Math.max(nx, (c + 1) * TW + 6.01); blocked = true; } }
      for (let c = colOf(a.x) - 1; c <= colOf(a.x) + 1; c++) {
        if (!gateBlocks(c, r)) continue;
        const b0 = c * TW + 12 - 5, b1 = c * TW + 20 + 5;
        if (dx > 0 && a.x <= b0 + 0.01 && nx > b0) { nx = b0; blocked = true; }
        if (dx < 0 && a.x >= b1 - 0.01 && nx < b1) { nx = b1; blocked = true; }
      }
    }
    const others: Actor[] = isPlayer ? guards.filter((g) => g.alive) : [pl];
    for (const o of others) {
      if (rowOf(o.y) !== rowOf(a.y) || (!isPlayer && pl.st === 'dead')) continue;
      const before = o.x - a.x, after = o.x - nx;
      if (Math.sign(before) === Math.sign(dx) && Math.abs(after) < 14) { nx = o.x - Math.sign(before) * 14; blocked = true; }
    }
    a.x = nx;
    return blocked;
  }

  function edgeAhead(x: number, r: number, dir: number): number {
    const c = colOf(x);
    const bx = dir > 0 ? (c + 1) * TW : c * TW;
    const d0 = Math.abs(bx - x);
    for (let k = 1; k <= 2; k++) {
      const n = c + dir * k;
      if (isWall(n, r) || gateBlocks(n, r)) return Infinity;
      if (!isFloor(n, r)) return d0 + (k - 1) * TW;
    }
    return Infinity;
  }

  function ledgeAbove(a: Actor): { edgeX: number; ledgeY: number; dir: number } | null {
    const r = rowOf(a.y), c = colOf(a.x);
    if (tile(c, r - 1) !== '.') return null;
    for (const f of [a.dir, -a.dir]) {
      if (!isFloor(c + f, r - 1)) continue;
      const ex = f > 0 ? (c + 1) * TW : c * TW;
      if (Math.abs(ex - a.x) <= 26) return { edgeX: ex, ledgeY: surf(r - 1), dir: f };
    }
    return null;
  }

  function edgeBelow(a: Actor): { edgeX: number; d: number } | null {
    const r = rowOf(a.y), c = colOf(a.x);
    for (const d of [-a.dir, a.dir]) {
      const n = c + d;
      if (isFloor(n, r) || isWall(n, r)) continue;
      const ex = d > 0 ? (c + 1) * TW : c * TW;
      if (Math.abs(ex - a.x) <= 16) return { edgeX: ex, d };
    }
    return null;
  }

  const ledgeTileCol = (a: Actor): number => (a.dir > 0 ? colOf(a.edgeX) : colOf(a.edgeX) - 1);

  function landRow(c: number, prevY: number, y: number): number | null {
    for (let rr = Math.max(0, rowOf(prevY)); rr <= rowOf(y) + 1; rr++) {
      const s = surf(rr);
      if (prevY <= s && y >= s && isFloor(c, rr)) return rr;
    }
    return null;
  }

  const supported = (a: Actor): boolean => isFloor(colOf(a.x), rowOf(a.y));
  const roomOf = (a: Actor): [number, number] => [Math.floor(a.x / ROOM_W), Math.floor((a.y - 24) / ROOM_H)];
  const sameRoom = (a: Actor, b: Actor): boolean => { const [ax, ay] = roomOf(a), [bx, by] = roomOf(b); return ax === bx && ay === by; };

  // ---- hazards ----
  function triggerLoose(c: number, r: number, delay = 36): void {
    if (tile(c, r) !== '~') return;
    const k = `${c},${r}`;
    if (shaking.has(k)) { if (delay < (shaking.get(k) ?? 0)) shaking.set(k, delay); return; }
    shaking.set(k, delay);
    sfx.noise(0.15, 0.08, 1200);
  }

  function landDebris(d: Debris, rr: number): void {
    const t = tile(d.c, rr);
    if (t === '^' || t === '_' || t === 'h' || t === 'L' || t === 't') { grid[rr][d.c] = t === 't' ? 't' : 'r'; spikes.delete(`${d.c},${rr}`); }
    else if (isPlate(t)) stuck.add(`${d.c},${rr}`);
    else if (t === 'S') exitOpen = true;
    else if (t === '~') triggerLoose(d.c, rr, 4);
    sfx.noise(0.25, 0.25, 500);
    shake = 6;
    if (colOf(pl.x) === d.c && rowOf(pl.y) === rr && GROUNDED.includes(pl.st)) damagePlayer(1, 'crushed by falling stone');
  }

  function updateHazards(): void {
    for (const [k, left] of shaking) {
      if (left <= 1) {
        shaking.delete(k);
        const [c, r] = k.split(',').map(Number);
        if (tile(c, r) !== '~') continue;
        grid[r][c] = '.';
        debris.push({ c, y: surf(r), vy: 0.5 });
        sfx.noise(0.1, 0.12, 900);
      } else shaking.set(k, left - 1);
    }
    for (const d of debris) {
      const prev = d.y;
      d.vy = Math.min(8, d.vy + 0.3);
      d.y += d.vy;
      const rr = landRow(d.c, prev + 0.5, d.y);
      if (rr !== null) { landDebris(d, rr); d.c = -999; }
      else if (d.y > rows * TH + 60) d.c = -999;
    }
    debris = debris.filter((d) => d.c !== -999);

    const pr = rowOf(pl.y), pc = colOf(pl.x);
    for (const [k, s] of spikes) {
      const [c, r] = k.split(',').map(Number);
      const near = pr === r && Math.abs(pc - c) <= 1 && pl.st !== 'dead';
      if (near) { if (s.ext < 0.05) sfx.tone(900, 0.05, 'square', 0.06, 1400); s.timer = 70; s.ext = Math.min(1, s.ext + 0.25); }
      else if (s.timer > 0) s.timer--;
      else s.ext = Math.max(0, s.ext - 0.04);
    }

    // plates & gates
    const pressed = new Set<string>();
    for (const k of stuck) { const [c, r] = k.split(',').map(Number); pressed.add(tile(c, r)); }
    const onPlate = (a: Actor): void => { const t = tile(colOf(a.x), rowOf(a.y)); if (isPlate(t)) pressed.add(t); };
    if (GROUNDED.includes(pl.st) || pl.st === 'dead') onPlate(pl);
    for (const g of guards) if (g.alive) onPlate(g);
    const gt = def().gateTime;
    for (const L of Object.keys(gates)) {
      const g = gates[L];
      const was = g.open;
      if (pressed.has(L.toLowerCase())) {
        g.timer = gt[L] ?? 600;
        g.open = Math.min(1, g.open + 1 / 30);
      } else if (g.timer > 0) { g.timer--; g.open = Math.min(1, g.open + 1 / 30); }
      else g.open = Math.max(0, g.open - 1 / 110);
      if (was === 0 && g.open > 0) sfx.tone(120, 0.4, 'sawtooth', 0.08, 220);
      if (was > 0 && g.open === 0) sfx.noise(0.15, 0.2, 300);
    }
    // exit switch
    if (GROUNDED.includes(pl.st) && tile(pc, pr) === 'S' && !exitOpen) { exitOpen = true; sfx.tone(200, 0.3, 'square', 0.1, 400); say('YOU HEAR A DOOR GRIND OPEN...', 150); }
    if (exitOpen && exitLift < 1) { exitLift = Math.min(1, exitLift + 1 / 150); if (frame % 12 === 0) sfx.noise(0.05, 0.05, 200); }
    // gates closing on the prince
    for (const r of bodyRows(pl)) for (let c = pc - 1; c <= pc + 1; c++) {
      if (!gateBlocks(c, r)) continue;
      const b0 = c * TW + 12 - 5, b1 = c * TW + 20 + 5;
      if (pl.x > b0 && pl.x < b1) pl.x = pl.x - b0 < b1 - pl.x ? b0 : b1;
    }
  }

  // ---- damage / death ----
  function damagePlayer(n: number, cause: string): void {
    if (pl.st === 'dead') return;
    pl.hp -= n;
    pl.flash = 8;
    sfx.hit();
    if (pl.hp <= 0) killPlayer(cause);
  }

  function killPlayer(cause: string): void {
    if (pl.st === 'dead') return;
    pl.hp = 0;
    pl.st = 'dead';
    pl.t = 0;
    deathCause = cause;
    sfx.lose();
    say(cause.toUpperCase(), 200);
  }

  function restartLevel(): void {
    time -= DEATH_PENALTY;
    if (time <= 0) return;
    pl.maxHp = cpMax;
    loadLevel(lvl, false);
    say(`LEVEL ${lvl + 1}   ${Math.ceil(time / 60)} MINUTES LEFT`, 180);
    host.requestSave();
  }

  function foe(): Guard | null {
    if (!GROUNDED.includes(pl.st)) return null;
    let best: Guard | null = null;
    for (const g of guards) {
      if (!g.alive || rowOf(g.y) !== rowOf(pl.y) || !sameRoom(g, pl)) continue;
      const d = Math.abs(g.x - pl.x);
      if (d < 110 && (!best || d < Math.abs(best.x - pl.x))) best = g;
    }
    return best;
  }

  function resolveStrike(att: Actor, defd: Actor, defIsPlayer: boolean): void {
    const dx = (defd.x - att.x) * att.dir;
    if (dx < 8 || dx > 46 || rowOf(defd.y) !== rowOf(att.y) || defd.st === 'dead') { sfx.tone(500, 0.06, 'triangle', 0.06, 200); return; }
    if (defd.st === 'block' && defd.t <= 12) {
      sfx.tone(1400, 0.08, 'square', 0.12, 900);
      att.st = 'recoil'; att.t = 0;
      defd.rip = 24;
      if (!defIsPlayer) {
        const g = defd as Guard;
        if (Math.random() < G_RIPOSTE[g.skill]) g.cool = 0;
      }
      return;
    }
    if (defIsPlayer) {
      damagePlayer(1, 'slain by the sword');
      if (pl.st !== 'dead') { pl.st = 'hit'; pl.t = 0; pl.vx = att.dir * 0.7; }
    } else {
      const g = defd as Guard;
      g.hp--;
      g.flash = 8;
      g.plan = 0;
      sfx.hit();
      if (g.hp <= 0) { g.alive = false; g.st = 'dead'; g.t = 0; sfx.tone(300, 0.5, 'sawtooth', 0.12, 60); }
      else { g.st = 'hit'; g.t = 0; g.vx = att.dir * 0.7; }
    }
  }

  // ---- player ----
  function startFall(vx: number): void {
    pl.st = 'fall'; pl.t = 0; pl.vx = vx; pl.vy = 0; pl.fallY = pl.y;
  }

  function landPlayer(rr: number, fromJump: boolean, runOn: boolean): void {
    pl.y = surf(rr);
    const floors = Math.round((pl.y - pl.fallY) / TH);
    const c = colOf(pl.x);
    if (tile(c, rr) === '^') { killPlayer('impaled on the spikes'); pl.vx = 0; return; }
    if (tile(c, rr) === '~') triggerLoose(c, rr);
    if (floors >= 3) { sfx.noise(0.3, 0.3, 400); killPlayer('fell to your death'); return; }
    if (floors === 2) { pl.st = 'land'; pl.t = 0; pl.hurt = 1; pl.vx = 0; sfx.noise(0.2, 0.25, 500); damagePlayer(1, 'fell to your death'); return; }
    if (runOn && fromJump) { pl.st = 'run'; pl.t = 6; pl.vx = RUN; sfx.tone(160, 0.05, 'triangle', 0.08); return; }
    pl.st = 'land'; pl.t = 0; pl.hurt = 0; pl.vx = 0;
    sfx.tone(140, 0.06, 'triangle', 0.1);
  }

  function airPhysics(g: number, grab: boolean): void {
    const prevY = pl.y;
    pl.vy = Math.min(7, pl.vy + g);
    if (moveX(pl, pl.vx * pl.dir, true)) pl.vx = 0;
    pl.y += pl.vy;
    if (pl.vy > 0 && grab) {
      const hPrev = prevY - HANG_DY, hNow = pl.y - HANG_DY;
      const r = Math.floor((hNow - SURF) / TH);
      const s = surf(r);
      if (s >= hPrev - 3 && s <= hNow) {
        const c = colOf(pl.x), f = pl.dir;
        if (!isFloor(c, r) && isFloor(c + f, r)) {
          const ex = f > 0 ? (c + 1) * TW : c * TW;
          if (Math.abs(ex - pl.x) <= 16) {
            pl.edgeX = ex; pl.ledgeY = s; pl.x = ex - f * 5; pl.y = s + HANG_DY; pl.st = 'hang'; pl.t = 0; pl.vx = 0; pl.vy = 0;
            sfx.tone(220, 0.05, 'triangle', 0.1);
            return;
          }
        }
      }
    }
    if (pl.vy > 0) {
      const rr = landRow(colOf(pl.x), prevY, pl.y);
      if (rr !== null) {
        const runOn = pl.st === 'rjump' && (input.down(pl.dir > 0 ? 'ArrowRight' : 'ArrowLeft'));
        landPlayer(rr, pl.st === 'rjump' || pl.st === 'sjump', runOn);
        return;
      }
    }
    if (pl.y > rows * TH + 40) killPlayer('fell into the abyss');
  }

  function checkSupport(vx: number): boolean {
    if (!supported(pl)) { startFall(vx); return false; }
    const c = colOf(pl.x), r = rowOf(pl.y);
    if (tile(c, r) === '~') triggerLoose(c, r);
    return true;
  }

  function updatePlayer(): void {
    const L = input.down('ArrowLeft'), R = input.down('ArrowRight');
    const U = input.down('ArrowUp'), Dn = input.down('ArrowDown');
    const SH = input.down('ShiftLeft') || input.down('ShiftRight');
    const SP = input.pressed('Space');
    const held = R && !L ? 1 : L && !R ? -1 : 0;
    const blockPressed = input.pressed('ArrowUp') || input.pressed('ArrowDown');
    if (input.pressed('ArrowUp')) upBuf = 10;
    else if (upBuf > 0) upBuf--;
    const upNow = U && upBuf > 0;
    pl.t++;
    if (pl.flash > 0) pl.flash--;
    if (pl.rip > 0) pl.rip--;
    const f = foe();

    switch (pl.st) {
      case 'stand': {
        lastSafe = tile(colOf(pl.x), rowOf(pl.y)) === '~' ? lastSafe : { x: pl.x, y: pl.y, dir: pl.dir };
        if (!checkSupport(0)) break;
        if (f) { pl.st = 'engarde'; pl.t = 0; pl.dir = f.x >= pl.x ? 1 : -1; sfx.tone(1200, 0.08, 'square', 0.06, 1800); break; }
        if (Dn) {
          const t = tile(colOf(pl.x), rowOf(pl.y));
          const eb = edgeBelow(pl);
          if ((t === 'h' || t === 'L') && Math.abs((pl.x % TW) - 16) < 12) { pl.st = 'drink'; pl.t = 0; }
          else if (eb) {
            pl.st = 'climbdown'; pl.t = 0; pl.dir = -eb.d; pl.edgeX = eb.edgeX; pl.ledgeY = pl.y;
            pl.sx = pl.x; pl.sy = pl.y; pl.ex = eb.edgeX + eb.d * 5; pl.ey = pl.y + HANG_DY;
          } else { pl.st = 'crouch'; pl.t = 0; }
        } else if (upNow) {
          upBuf = 0;
          const t = tile(colOf(pl.x), rowOf(pl.y));
          const la = ledgeAbove(pl);
          if (t === 'E' && exitLift >= 1) { pl.st = 'door'; pl.t = 0; pl.sx = pl.x; sfx.win(); }
          else if (held === pl.dir) { pl.st = 'sjump'; pl.t = 0; }
          else if (la) {
            pl.dir = la.dir; pl.edgeX = la.edgeX; pl.ledgeY = la.ledgeY;
            pl.st = 'jumpup'; pl.t = 0; pl.sx = pl.x; pl.sy = pl.y; pl.ex = la.edgeX - la.dir * 5; pl.ey = la.ledgeY + HANG_DY;
          } else if (held === -pl.dir) { pl.st = 'turn'; pl.t = 0; }
          else { pl.st = 'hop'; pl.t = 0; pl.vy = 0; pl.sy = pl.y; }
        } else if (held) {
          if (held !== pl.dir) { pl.st = 'turn'; pl.t = 0; }
          else if (SH) {
            pl.st = 'step'; pl.t = 0; pl.sx = pl.x;
            const e = edgeAhead(pl.x, rowOf(pl.y), pl.dir);
            pl.ex = pl.x + pl.dir * Math.max(0, Math.min(13, e - 1.5));
          } else { pl.st = 'run'; pl.t = 0; pl.vx = 0.5; }
        }
        break;
      }
      case 'turn':
        if (pl.t === 4) pl.dir = -pl.dir;
        if (pl.t >= 8) {
          pl.st = 'stand'; pl.t = 0;
          if (held === pl.dir && !SH && !upNow) { pl.st = 'run'; pl.vx = 0.8; }
        }
        break;
      case 'run': {
        if (f) { pl.st = 'skid'; pl.t = 0; break; }
        if (upNow) {
          upBuf = 0;
          pl.st = 'rjump'; pl.t = 0; pl.vx = 2.6; pl.vy = -1.8; pl.fallY = pl.y; sfx.jump();
          break;
        }
        if (Dn || held !== pl.dir) { pl.st = 'skid'; pl.t = 0; break; }
        pl.vx = Math.min(RUN, pl.vx + 0.12);
        pl.ph += pl.vx / RUN;
        if (moveX(pl, pl.vx * pl.dir, true)) { pl.st = 'stand'; pl.t = 0; pl.vx = 0; sfx.tone(90, 0.08, 'square', 0.1); break; }
        if (!checkSupport(pl.vx)) break;
        if (tile(colOf(pl.x), rowOf(pl.y)) === '^') { killPlayer('impaled on the spikes'); break; }
        if (pl.t % 16 === 8) sfx.tone(70 + (pl.t & 16), 0.02, 'triangle', 0.05);
        break;
      }
      case 'skid':
        pl.vx *= 0.82;
        pl.ph += pl.vx / RUN;
        if (moveX(pl, pl.vx * pl.dir, true)) pl.vx = 0;
        if (!checkSupport(pl.vx)) break;
        if (pl.vx > 0.6 && tile(colOf(pl.x), rowOf(pl.y)) === '^') { killPlayer('impaled on the spikes'); break; }
        if (pl.t >= 10) {
          pl.st = Dn ? 'crouch' : 'stand'; pl.t = 0; pl.vx = 0;
          if (!Dn && held === -pl.dir) pl.st = 'turn';
        }
        break;
      case 'step': {
        const k = Math.min(1, pl.t / 14);
        const s = k * k * (3 - 2 * k);
        const target = pl.sx + (pl.ex - pl.sx) * s;
        moveX(pl, target - pl.x, true);
        if (pl.t >= 16) { pl.st = 'stand'; pl.t = 0; }
        else if (!supported(pl)) startFall(0);
        break;
      }
      case 'crouch':
        if (!checkSupport(0)) break;
        if (!Dn && pl.t > 6) { pl.st = 'land'; pl.t = 6; pl.hurt = 0; }
        break;
      case 'land':
        if (!checkSupport(0)) break;
        if (pl.t >= (pl.hurt ? 34 : 14)) { pl.st = 'stand'; pl.t = 0; }
        break;
      case 'drink':
        if (pl.t === 22) {
          const c = colOf(pl.x), r = rowOf(pl.y);
          const t = tile(c, r);
          if (t === 'h') { pl.hp = Math.min(pl.maxHp, pl.hp + 1); say('YOU FEEL BETTER', 90); sfx.pickup(); }
          else if (t === 'L') { pl.maxHp = Math.min(10, pl.maxHp + 1); pl.hp = pl.maxHp; say('YOU FEEL STRONGER!', 120); sfx.win(); }
          if (t === 'h' || t === 'L') grid[r][c] = '_';
        }
        if (pl.t >= 44) { pl.st = 'stand'; pl.t = 0; }
        break;
      case 'jumpup': {
        const k = clamp((pl.t - 6) / 12, 0, 1);
        pl.x = pl.sx + (pl.ex - pl.sx) * k;
        pl.y = pl.sy + (pl.ey - pl.sy) * k - Math.sin(k * Math.PI) * 6;
        if (pl.t === 6) sfx.jump();
        if (pl.t >= 18) { pl.st = 'hang'; pl.t = 0; pl.x = pl.ex; pl.y = pl.ey; }
        break;
      }
      case 'hop': {
        if (pl.t < 6) break;
        if (pl.t === 6) { pl.vy = -2.6; sfx.jump(); }
        pl.vy += 0.25;
        pl.y += pl.vy;
        if (pl.t === 12) {
          const c = colOf(pl.x), r = rowOf(pl.sy) - 1;
          if (tile(c, r) === '~') triggerLoose(c, r, 6);
          else sfx.tone(110, 0.05, 'square', 0.08);
        }
        if (pl.y >= pl.sy && pl.vy > 0) { pl.y = pl.sy; pl.st = 'land'; pl.t = 8; pl.hurt = 0; }
        break;
      }
      case 'hang': {
        const lc = ledgeTileCol(pl), lr = rowOf(pl.ledgeY);
        if (!isFloor(lc, lr)) { startFall(0); break; }
        if (U && pl.t > 4 && !gateBlocks(lc, lr) && !isWall(colOf(pl.edgeX + pl.dir * 8), lr)) {
          pl.st = 'climbup'; pl.t = 0; pl.sx = pl.x; pl.sy = pl.y; pl.ex = pl.edgeX + pl.dir * 8; pl.ey = pl.ledgeY;
        } else if (Dn && pl.t > 4) { startFall(0); pl.x -= pl.dir * 2; }
        break;
      }
      case 'climbup': {
        const k = pl.t / 30;
        const ky = clamp(k / 0.7, 0, 1), kx = clamp((k - 0.4) / 0.6, 0, 1);
        pl.y = pl.sy + (pl.ey - pl.sy) * (ky * ky * (3 - 2 * ky));
        pl.x = pl.sx + (pl.ex - pl.sx) * (kx * kx * (3 - 2 * kx));
        if (pl.t >= 30) { pl.x = pl.ex; pl.y = pl.ey; pl.st = 'stand'; pl.t = 0; checkSupport(0); }
        break;
      }
      case 'climbdown': {
        const k = pl.t / 24;
        const ky = clamp((k - 0.3) / 0.7, 0, 1), kx = clamp(k / 0.6, 0, 1);
        pl.y = pl.sy + (pl.ey - pl.sy) * (ky * ky * (3 - 2 * ky));
        pl.x = pl.sx + (pl.ex - pl.sx) * (kx * kx * (3 - 2 * kx));
        if (pl.t >= 24) { pl.x = pl.ex; pl.y = pl.ey; pl.st = 'hang'; pl.t = 0; }
        break;
      }
      case 'fall':
        airPhysics(0.3, SH || U);
        break;
      case 'sjump':
        if (pl.t < 10) break;
        if (pl.t === 10) { pl.vx = 1.7; pl.vy = -2.0; pl.fallY = pl.y; sfx.jump(); }
        airPhysics(0.1, SH || U);
        break;
      case 'rjump':
        airPhysics(0.09, SH || U);
        break;
      case 'engarde': {
        if (!checkSupport(0)) break;
        if (!f) { if (pl.t > 30) { pl.st = 'sheathe'; pl.t = 0; } break; }
        pl.dir = f.x >= pl.x ? 1 : -1;
        if (SP) startStrike(f);
        else if (blockPressed) { pl.st = 'block'; pl.t = 0; }
        else if (held === pl.dir) { pl.st = 'advance'; pl.t = 0; }
        else if (held === -pl.dir) { pl.st = 'retreat'; pl.t = 0; }
        else pl.t = Math.min(pl.t, 5);
        break;
      }
      case 'advance':
      case 'retreat': {
        const d = pl.st === 'advance' ? pl.dir : -pl.dir;
        if (pl.t <= 10) moveX(pl, d * 0.9, true);
        if (!checkSupport(d * 0.6)) break;
        if (SP && pl.t > 4 && f) { startStrike(f); break; }
        if (pl.t >= 12) { pl.st = 'engarde'; pl.t = 0; }
        break;
      }
      case 'strike':
        if (pl.t === pl.wind) { if (f) resolveStrike(pl, f, false); else sfx.tone(500, 0.06, 'triangle', 0.06, 200); }
        if (pl.t >= pl.wind + 12) { pl.st = 'engarde'; pl.t = 6; }
        break;
      case 'block':
        if (SP && pl.t > 3 && f) { startStrike(f); break; }
        if (pl.t >= 16) { pl.st = 'engarde'; pl.t = 6; }
        break;
      case 'hit':
        if (pl.t <= 12) { moveX(pl, pl.vx, true); pl.vx *= 0.9; }
        if (!checkSupport(pl.vx)) break;
        if (pl.t >= 18) { pl.st = f ? 'engarde' : 'stand'; pl.t = 6; }
        break;
      case 'recoil':
        if (pl.t >= 16) { pl.st = 'engarde'; pl.t = 6; }
        break;
      case 'sheathe':
        if (f) { pl.st = 'engarde'; pl.t = 0; break; }
        if (pl.t >= 20) { pl.st = 'stand'; pl.t = 0; }
        break;
      case 'dead':
        if (pl.t === 1) shake = 4;
        if (pl.t >= 120) restartLevel();
        break;
      case 'door': {
        const cx = colOf(pl.sx) * TW + 16;
        pl.x = pl.sx + (cx - pl.sx) * Math.min(1, pl.t / 30);
        if (pl.t >= 80) nextLevel();
        break;
      }
    }
  }

  function startStrike(f: Guard): void {
    pl.wind = pl.rip > 0 ? P_WIND_FAST : P_WIND;
    pl.st = 'strike'; pl.t = 0; pl.rip = 0;
    sfx.tone(700, 0.05, 'triangle', 0.06, 300);
    if ((f.st === 'engarde' || f.st === 'advance' || f.st === 'retreat') && Math.random() < G_BLOCK[f.skill]) {
      f.plan = Math.max(1, pl.wind - rnd(1, 4));
    }
  }

  function nextLevel(): void {
    if (lvl >= LEVELS.length - 1) {
      mode = 'rescue';
      rescueT = 0;
      sfx.win();
      return;
    }
    pl.maxHp = Math.max(pl.maxHp, cpMax);
    cpMax = pl.maxHp;
    loadLevel(lvl + 1, true);
    say(`${Math.ceil(time / 60)} MINUTES LEFT`, 200);
    host.requestSave();
  }

  // ---- guards ----
  function canStep(g: Guard, d: number): boolean {
    const r = rowOf(g.y);
    const nx = g.x + d * 12;
    return isFloor(colOf(nx), r) && !isWall(colOf(nx + d * 6), r) && !gateBlocks(colOf(nx), r);
  }

  function updateGuard(g: Guard): void {
    g.t++;
    if (g.flash > 0) g.flash--;
    if (!g.alive) return;
    if (!sameRoom(g, pl)) return;
    if (g.st === 'fall') {
      const prev = g.y;
      g.vy = Math.min(7, g.vy + 0.3);
      g.y += g.vy;
      const rr = landRow(colOf(g.x), prev, g.y);
      if (rr !== null) {
        g.y = surf(rr);
        const floors = Math.round((g.y - g.fallY) / TH);
        if (floors >= 2 || tile(colOf(g.x), rr) === '^') { g.alive = false; g.st = 'dead'; g.t = 0; sfx.noise(0.3, 0.2, 400); }
        else { g.st = 'engarde'; g.t = 0; }
      } else if (g.y > rows * TH + 40) { g.alive = false; g.st = 'dead'; }
      return;
    }
    if (!isFloor(colOf(g.x), rowOf(g.y))) { g.st = 'fall'; g.vy = 0; g.fallY = g.y; return; }
    const engaged = rowOf(g.y) === rowOf(pl.y) && GROUNDED.includes(pl.st) && pl.st !== 'door';
    const dx = pl.x - g.x, ad = Math.abs(dx);
    const wind = G_WIND[g.skill];
    switch (g.st) {
      case 'engarde':
        if (engaged && ad < 130) g.dir = dx >= 0 ? 1 : -1;
        if (g.plan > 0) { if (--g.plan === 0) { g.st = 'block'; g.t = 0; } break; }
        if (!engaged || ad > 120) break;
        g.cool--;
        if (g.cool <= 0 && ad <= 42) { g.st = 'strike'; g.t = 0; g.plan = 0; const [a, b] = G_COOL[g.skill]; g.cool = rnd(a, b); }
        else if (ad > 32 && g.t > 8 && canStep(g, g.dir)) { g.st = 'advance'; g.t = 0; }
        else if (ad < 18 && g.t > 8 && canStep(g, -g.dir)) { g.st = 'retreat'; g.t = 0; }
        break;
      case 'advance':
      case 'retreat': {
        const d = g.st === 'advance' ? g.dir : -g.dir;
        if (g.t <= 10 && canStep(g, d)) moveX(g, d * 0.9, false);
        if (g.plan > 0) { if (--g.plan === 0) { g.st = 'block'; g.t = 0; break; } }
        if (g.t >= 12) { g.st = 'engarde'; g.t = 0; }
        break;
      }
      case 'strike':
        if (g.t === 1) sfx.tone(600, 0.04, 'triangle', 0.05, 250);
        if (g.t === wind) resolveStrike(g, pl, true);
        if (g.t >= wind + 14) { g.st = 'engarde'; g.t = 0; }
        break;
      case 'block':
        if (g.t >= 14) {
          g.st = 'engarde'; g.t = 9;
          if (g.cool <= 0 && ad <= 44) { g.st = 'strike'; g.t = 0; const [a, b] = G_COOL[g.skill]; g.cool = rnd(a, b); }
        }
        break;
      case 'hit':
        if (g.t <= 12) { if (canStep(g, Math.sign(g.vx))) moveX(g, g.vx, false); g.vx *= 0.9; }
        if (g.t >= 18) { g.st = 'engarde'; g.t = 0; g.cool = Math.min(g.cool, 20); }
        break;
      case 'recoil':
        if (g.t >= 18) { g.st = 'engarde'; g.t = 0; }
        break;
      default:
        g.st = 'engarde';
    }
  }

  // ---- main ----
  function updatePlay(dt: number): void {
    frame++;
    levelT++;
    if (fade > 0) fade = Math.max(0, fade - 0.04);
    if (msgT > 0) msgT--;
    if (shake > 0) shake--;
    if (pl.st !== 'door') time -= dt * TIME_SCALE;
    if (time <= 0) {
      time = 0;
      mode = 'over';
      host.gameOver({ score: 0, won: false, message: 'Time has run out. The princess is lost.' });
      return;
    }
    const mins = Math.ceil(time / 60);
    if (mins !== lastMinute) {
      if (lastMinute !== -1 && (mins % 5 === 0 || mins <= 5)) { say(`${mins} MINUTE${mins === 1 ? '' : 'S'} LEFT`, 180); sfx.tone(330, 0.2, 'triangle', 0.08); }
      lastMinute = mins;
    }
    updatePlayer();
    for (const g of guards) updateGuard(g);
    updateHazards();
    host.setStatus(`Level ${lvl + 1}/${LEVELS.length}: ${def().name}   HP ${pl.hp}/${pl.maxHp}   ${Math.ceil(time / 60)} min left`);
  }

  return {
    update(dt) {
      if (mode === 'play') updatePlay(dt);
      else if (mode === 'rescue') {
        rescueT++;
        frame++;
        if (rescueT > 200 && (input.anyPressed() || input.clicked() || rescueT > 900)) {
          mode = 'over';
          const secs = Math.max(0, Math.ceil(time));
          host.gameOver({ score: secs * 10, won: true, message: `The princess is free! ${Math.floor(secs / 60)} min ${secs % 60} s to spare.` });
        }
      }
    },

    draw(g) {
      g.imageSmoothingEnabled = false;
      if (mode === 'rescue' || (mode === 'over' && rescueT > 0)) { drawRescue(g); return; }
      drawRoom(g);
      drawHud(g);
    },

    save(): SaveData | undefined {
      if (mode !== 'play' || pl.st === 'dead' || pl.st === 'door') return undefined;
      const g2 = grid.map((r) => [...r]), st2 = new Set(stuck);
      let ex2 = exitOpen;
      for (const d of debris) {
        for (let rr = rowOf(d.y) + 1; rr < rows; rr++) {
          if (!isFloor(d.c, rr)) continue;
          const t = g2[rr][d.c];
          if (t === '^' || t === '_' || t === 'h' || t === 'L' || t === 't') g2[rr][d.c] = t === 't' ? 't' : 'r';
          else if (isPlate(t)) st2.add(`${d.c},${rr}`);
          else if (t === 'S') ex2 = true;
          break;
        }
      }
      const grounded = GROUNDED.includes(pl.st) && pl.st !== 'hit';
      const pos = grounded && supported(pl) ? { x: pl.x, y: pl.y, dir: pl.dir } : lastSafe;
      return {
        v: 1, lvl, time, hp: Math.max(1, pl.hp), maxHp: pl.maxHp, cpMax, x: pos.x, y: pos.y, dir: pos.dir,
        grid: g2.map((r) => r.join('')), gates, stuck: [...st2], exitOpen: ex2, exitLift,
        guards: guards.map((gd) => ({ x: gd.x, y: gd.y, dir: gd.dir, hp: gd.hp, alive: gd.alive })),
      };
    },
  } satisfies Game;

  // ---- rendering ----
  function poseOf(a: Actor, isPlayer: boolean): { p: Pose; ground: boolean; sword: boolean; rot: number; alpha: number } {
    const t = a.t;
    let p: Pose = K.STAND, ground = true, sword = !isPlayer, rot = 0, alpha = 1;
    const k01 = (v: number): number => clamp(v, 0, 1);
    switch (a.st) {
      case 'stand': p = mix(K.STAND, K.BREATH, (Math.sin(frame * 0.05) + 1) / 2); break;
      case 'turn': p = t < 4 ? mix(K.STAND, K.TURN, t / 4) : mix(K.TURN, K.STAND, k01((t - 4) / 4)); break;
      case 'run': p = t < 6 ? mix(K.STAND, runPose(a.ph * 8), t / 6) : runPose(a.ph * 8); break;
      case 'skid': p = mix(runPose(a.ph * 8), [0, -12, 4, 40, 10, -10, 30, 60, 40, 50, 40, 0], k01(t / 5)); break;
      case 'step': p = seq([K.STAND, K.STEP1, K.STEP2, K.STAND], 5.3, t, false); break;
      case 'crouch': p = mix(K.STAND, K.CROUCH, k01(t / 6)); break;
      case 'land': p = a.hurt ? (t < 24 ? K.CROUCH : mix(K.CROUCH, K.STAND, k01((t - 24) / 10))) : mix(K.CROUCH, K.STAND, k01((t - 3) / 10)); break;
      case 'drink': p = t < 34 ? mix(K.STAND, K.DRINK, k01(t / 10)) : mix(K.DRINK, K.STAND, k01((t - 34) / 10)); break;
      case 'jumpup':
        if (t < 6) p = mix(K.STAND, K.WIND, t / 6);
        else { p = mix(K.REACH, K.HANG, k01((t - 6) / 12)); ground = false; }
        break;
      case 'hop':
        if (t < 6) p = mix(K.STAND, K.WIND, t / 6);
        else { p = mix(K.REACH, K.FALL2, 0.3); ground = false; }
        break;
      case 'hang': p = mix(K.HANG, K.HANG2, (Math.sin(t * 0.08) + 1) / 2); ground = false; break;
      case 'climbup': {
        p = seq([K.HANG, K.CL1, K.CL2, K.CROUCH, K.STAND], 7.5, t, false);
        ground = t > 22;
        break;
      }
      case 'climbdown': {
        p = seq([K.STAND, K.CROUCH, K.CL2, K.CL1, K.HANG], 6, t, false);
        ground = t < 8;
        break;
      }
      case 'fall': p = mix(K.FALL1, K.FALL2, (Math.sin(t * 0.3) + 1) / 2); ground = false; break;
      case 'sjump':
        if (t < 10) p = mix(K.STAND, K.WIND, t / 10);
        else { p = a.vy < 0 ? mix(K.J0, K.J1, k01((t - 10) / 14)) : mix(K.J1, K.J2, k01(a.vy / 2)); ground = false; }
        break;
      case 'rjump': p = a.vy < 0 ? mix(K.J0, K.J1, k01(t / 14)) : mix(K.J1, K.J2, k01(a.vy / 2)); ground = false; break;
      case 'engarde': p = mix(K.ENG, K.ENG2, (Math.sin(frame * 0.07 + a.x) + 1) / 2); sword = true; break;
      case 'advance': p = seq([K.ENG, K.ADV, K.ENG], 6, t, false); sword = true; break;
      case 'retreat': p = seq([K.ENG, K.ADV, K.ENG], 6, 12 - Math.min(12, t), false); sword = true; break;
      case 'strike': {
        const w = isPlayer ? a.wind : G_WIND[(a as Guard).skill];
        p = t < w ? mix(K.ENG, K.STR_W, t / w) : t < w + 4 ? mix(K.STR_W, K.STR_L, (t - w) / 4) : mix(K.STR_L, K.ENG, k01((t - w - 4) / 8));
        sword = true;
        break;
      }
      case 'block': p = t < 4 ? mix(K.ENG, K.BLOCK, t / 4) : t > 10 ? mix(K.BLOCK, K.ENG, k01((t - 10) / 6)) : K.BLOCK; sword = true; break;
      case 'hit': p = mix(K.HIT, K.ENG, k01(t / 18)); sword = true; break;
      case 'recoil': p = mix(K.HIT, K.ENG, k01(t / 16)); sword = true; break;
      case 'sheathe': p = mix(K.ENG, K.STAND, k01(t / 20)); sword = t < 14; break;
      case 'door': p = seq([K.STAND, K.STEP1, K.STEP2], 8, t, true); alpha = clamp(1 - (t - 30) / 40, 0, 1); break;
      case 'dead': {
        const impaled = isPlayer && deathCause.startsWith('impaled');
        if (impaled) { p = mix(K.HIT, K.CROUCH, 0.6); rot = -a.dir * 20; }
        else { p = mix(K.HIT, K.DEAD, k01(t / 20)); rot = -a.dir * 88 * k01(t / 24); }
        sword = !isPlayer;
        break;
      }
      default: break;
    }
    if (!isPlayer && a.st === 'stand') sword = true;
    return { p, ground, sword, rot, alpha };
  }

  function drawActor(g: CanvasRenderingContext2D, a: Actor, isPlayer: boolean, ox: number, oy: number, look = PRINCE): void {
    const { p, ground, sword, rot, alpha } = poseOf(a, isPlayer);
    drawFigure(g, p, Math.round(a.x - ox), Math.round(a.y - oy), a.dir, look, { ground, sword, rot, alpha, flash: a.flash > 0 && a.flash % 4 < 2 });
  }

  function drawTile(g: CanvasRenderingContext2D, c: number, r: number, x0: number, y0: number): void {
    const th = THEMES[def().theme];
    const t = tile(c, r);
    if (t === '#') {
      rect(g, x0, y0, TW, TH, th.wall);
      for (let k = 0; k < 4; k++) {
        const yy = y0 + k * 15;
        rect(g, x0, yy + 14, TW, 1, th.wallLo);
        rect(g, x0 + ((k + r) & 1 ? 10 : 24), yy, 1, 14, th.wallLo);
        if (hash(c * 4 + k, r) < 0.3) rect(g, x0 + 2, yy + 2, 6, 1, th.wallHi);
      }
      if (!isWall(c, r - 1)) rect(g, x0, y0, TW, 2, th.wallHi);
      if (!isWall(c - 1, r)) rect(g, x0, y0, 2, TH, th.wallHi);
      if (!isWall(c + 1, r)) rect(g, x0 + TW - 2, y0, 2, TH, th.wallLo);
      return;
    }
    // back wall
    rect(g, x0, y0, TW, TH, th.back);
    for (let k = 0; k < 5; k++) {
      const yy = y0 + k * 12;
      rect(g, x0, yy, TW, 1, th.mortar);
      rect(g, x0 + ((k + c) & 1 ? 6 : 22), yy, 1, 12, th.mortar);
      if (hash(c * 5 + k, r * 7) < 0.25) rect(g, x0 + 8, yy + 2, 10, 8, th.back2);
    }
    if (t === '.') return;
    if (t === '|') {
      rect(g, x0 + 9, y0 + 4, 14, 50, th.wallHi);
      rect(g, x0 + 9, y0 + 4, 3, 50, th.top);
      rect(g, x0 + 20, y0 + 4, 3, 50, th.wallLo);
      rect(g, x0 + 7, y0, 18, 4, th.wall);
      rect(g, x0 + 7, y0 + 50, 18, 4, th.wall);
    }
    if (t === 't') {
      const fl = (frame >> 2) + c * 3 + r;
      g.fillStyle = 'rgba(255,170,60,0.10)';
      g.beginPath(); g.arc(x0 + 16, y0 + 16, 16 + (fl % 3), 0, Math.PI * 2); g.fill();
      rect(g, x0 + 15, y0 + 22, 2, 8, '#3a2a1a');
      rect(g, x0 + 12, y0 + 20, 8, 3, '#7a5a30');
      const h = 6 + (hash(fl, c) * 4 | 0);
      const jx = (hash(fl, r) * 3 | 0) - 1;
      rect(g, x0 + 13, y0 + 20 - h + 2, 6, h - 1, '#d83010');
      rect(g, x0 + 14 + jx, y0 + 20 - h, 4, h - 2, '#f88820');
      rect(g, x0 + 15 + jx, y0 + 20 - h + 3, 2, h - 5, '#ffe060');
    }
    if (t === 'E') {
      rect(g, x0 + 1, y0 + 6, 30, 48, th.wallLo);
      rect(g, x0, y0 + 3, TW, 4, th.wallHi);
      rect(g, x0 + 5, y0 + 10, 22, 44, '#050505');
      for (let k = 0; k < 6; k++) rect(g, x0 + 5 + k * 3, y0 + 50 - k * 7, 22 - k * 3, 2, k & 1 ? '#3a3a40' : '#4a4a52');
      const ph = Math.round((1 - exitLift) * 44);
      if (ph > 0) {
        rect(g, x0 + 5, y0 + 10, 22, ph, '#6a4424');
        for (let yy = 4; yy < ph; yy += 6) rect(g, x0 + 5, y0 + 10 + yy, 22, 1, '#40280e');
        rect(g, x0 + 5, y0 + 10 + ph - 2, 22, 2, '#2a1808');
        rect(g, x0 + 15, y0 + 10 + Math.max(0, ph - 12), 2, 2, '#c8a040');
      }
    }
    // floor slab
    const sh = shaking.get(`${c},${r}`);
    const jy = sh !== undefined ? ((frame >> 1) & 1) : 0;
    const top = t === '~' ? th.face : th.top;
    rect(g, x0, y0 + SURF + jy, TW, 2, top);
    rect(g, x0, y0 + SURF + 2 + jy, TW, 4, th.face);
    rect(g, x0, y0 + TH - 1 + jy, TW, 1, th.faceLo);
    rect(g, x0 + TW - 1, y0 + SURF + 2 + jy, 1, 4, th.faceLo);
    if (!isFloor(c - 1, r) && !isWall(c - 1, r)) { rect(g, x0, y0 + SURF + 2, 2, 4, th.faceLo); rect(g, x0 + 2, y0 + TH, 3, 2, th.faceLo); }
    if (!isFloor(c + 1, r) && !isWall(c + 1, r)) { rect(g, x0 + TW - 3, y0 + SURF + 2, 3, 4, th.faceLo); rect(g, x0 + TW - 6, y0 + TH, 4, 2, th.faceLo); }
    if (t === '~') {
      rect(g, x0 + 9, y0 + SURF + 2 + jy, 1, 3, th.faceLo);
      rect(g, x0 + 21, y0 + SURF + jy, 1, 3, th.faceLo);
      rect(g, x0 + 14, y0 + SURF + 4 + jy, 5, 1, th.faceLo);
    }
    if (t === 'r') {
      for (let k = 0; k < 7; k++) {
        const px = x0 + 2 + (hash(c * 9 + k, r) * 27 | 0);
        const sz = 1 + (hash(k, c * r) * 3 | 0);
        rect(g, px, y0 + SURF - sz, sz + 1, sz, k & 1 ? th.face : th.faceLo);
      }
    }
    if (t === '^') {
      const s = spikes.get(`${c},${r}`);
      const h = Math.round((s?.ext ?? 0) * 12);
      for (let k = 0; k < 5; k++) {
        const sx = x0 + 3 + k * 6;
        rect(g, sx, y0 + SURF - 1, 3, 1, '#101010');
        for (let j = 0; j < h; j++) {
          const w = j > h - 3 ? 1 : 2;
          rect(g, sx + (w === 1 ? 1 : 0), y0 + SURF - 1 - j, w, 1, j % 3 === 0 ? '#9aa0b0' : '#d8dce8');
        }
      }
    }
    if (isPlate(t)) {
      const down = stuck.has(`${c},${r}`) || (colOf(pl.x) === c && rowOf(pl.y) === r && GROUNDED.includes(pl.st)) || guards.some((gd) => gd.alive && colOf(gd.x) === c && rowOf(gd.y) === r);
      rect(g, x0 + 5, y0 + SURF - (down ? 0 : 2), 22, down ? 1 : 2, th.plate);
      rect(g, x0 + 5, y0 + SURF - (down ? 0 : 2), 22, 1, '#ffffff');
    }
    if (t === 'S') {
      const yy = exitOpen ? SURF - 1 : SURF - 3;
      rect(g, x0 + 4, y0 + yy, 24, SURF - yy, '#c8a040');
      rect(g, x0 + 4, y0 + yy, 24, 1, '#f8e080');
      rect(g, x0 + 15, y0 + yy, 2, 1, '#e03030');
    }
    if (t === 'h' || t === 'L') {
      const big = t === 'L';
      const col = big ? '#40d070' : '#e03030';
      const bx = x0 + 13, by = y0 + SURF - (big ? 9 : 7);
      rect(g, bx, by, 6, big ? 9 : 7, '#d0e0ff');
      rect(g, bx + 1, by + 2, 4, (big ? 9 : 7) - 3, col);
      rect(g, bx + 2, by - 3, 2, 3, '#d0e0ff');
      rect(g, bx + 2, by - 4, 2, 1, '#8a5a30');
      const b = (frame + c * 13) % 40;
      if (b < 20) rect(g, bx + 2 + ((b >> 3) & 1), by - 4 - (b >> 2), 1, 1, col);
    }
    if (isGate(t)) {
      const o = gates[t]?.open ?? 0;
      const hgt = Math.round((1 - o) * 50);
      rect(g, x0 + 10, y0, 13, 4, th.wallLo);
      if (hgt > 0) {
        for (const bx of [12, 16, 20]) rect(g, x0 + bx, y0 + 4, 1, hgt, '#8a8e9a');
        for (let k = 4; k < hgt; k += 5) rect(g, x0 + 12, y0 + 4 + k, 9, 1, '#5a5e6a');
        rect(g, x0 + 12, y0 + 3 + hgt, 9, 1, '#c0c4d0');
      }
    }
  }

  function drawRoom(g: CanvasRenderingContext2D): void {
    const [rx, ry] = roomOf(pl);
    const ox = rx * ROOM_W, oy = ry * ROOM_H;
    g.save();
    if (shake > 0) g.translate(((frame * 7) % 3) - 1, ((frame * 5) % 3) - 1);
    rect(g, -2, -2, ROOM_W + 4, ROOM_H + 4, '#000');
    for (let r = 0; r < 3; r++) for (let c = 0; c < 10; c++) drawTile(g, rx * 10 + c, ry * 3 + r, c * TW, r * TH);
    const th = THEMES[def().theme];
    for (const d of debris) {
      const x = d.c * TW - ox, y = d.y - oy;
      if (x < -TW || x > ROOM_W || y < -10 || y > ROOM_H + 10) continue;
      rect(g, x + 1, y, TW - 2, 2, th.face);
      rect(g, x + 1, y + 2, TW - 2, 4, th.faceLo);
    }
    for (const gd of guards) {
      if (!sameRoom(gd, pl) && Math.abs(gd.x - pl.x) > 400) continue;
      const [gx, gy] = roomOf(gd);
      if (gx !== rx || gy !== ry) continue;
      drawActor(g, gd, false, ox, oy, GUARD_LOOKS[gd.skill] ?? GUARD_LOOKS[0]);
    }
    drawActor(g, pl, true, ox, oy);
    g.restore();
    if (fade > 0) { g.fillStyle = `rgba(0,0,0,${fade})`; g.fillRect(0, 0, ROOM_W, ROOM_H); }
    if (pl.st === 'door' && pl.t > 40) { g.fillStyle = `rgba(0,0,0,${clamp((pl.t - 40) / 40, 0, 1)})`; g.fillRect(0, 0, ROOM_W, ROOM_H); }
    if (pl.st === 'dead' && pl.t > 60) {
      g.fillStyle = `rgba(0,0,0,${clamp((pl.t - 60) / 50, 0, 0.8)})`;
      g.fillRect(0, 0, ROOM_W, ROOM_H);
      text(g, 'YOU HAVE DIED', 160, 70, { align: 'center', color: '#e04040' });
      text(g, `-${DEATH_PENALTY / 60} MINUTE`, 160, 90, { align: 'center', color: '#c0a080' });
    }
    if (levelT < 160) {
      const a = clamp(Math.min(levelT / 20, (160 - levelT) / 30), 0, 1);
      g.globalAlpha = a;
      rect(g, 40, 64, 240, 34, 'rgba(0,0,0,0.6)');
      text(g, `LEVEL ${lvl + 1}`, 160, 70, { size: 16, align: 'center', color: '#f0d070' });
      text(g, def().name.toUpperCase(), 160, 88, { align: 'center', color: '#e0e0f0' });
      g.globalAlpha = 1;
    }
  }

  function tri(g: CanvasRenderingContext2D, x: number, y: number, filled: boolean, c: string): void {
    for (let i = 0; i < 6; i++) {
      const w = 1 + Math.floor(i * 1.1);
      if (filled || i === 5) rect(g, x + 3 - (w >> 1), y + i, w, 1, c);
      else { rect(g, x + 3 - (w >> 1), y + i, 1, 1, c); rect(g, x + 3 - (w >> 1) + w - 1, y + i, 1, 1, c); }
    }
  }

  function drawHud(g: CanvasRenderingContext2D): void {
    rect(g, 0, ROOM_H, 320, 20, '#000');
    const low = pl.hp <= 1 && frame % 30 < 15;
    for (let i = 0; i < pl.maxHp; i++) tri(g, 4 + i * 8, ROOM_H + 7, i < pl.hp, i < pl.hp ? (low ? '#ff8080' : '#e02020') : '#601010');
    const f = foe();
    const shown = f ?? guards.find((gd) => gd.alive && sameRoom(gd, pl) && rowOf(gd.y) === rowOf(pl.y));
    if (shown) {
      const col = ['#60c040', '#4080f0', '#b060f0', '#f0f0f0'][shown.skill] ?? '#fff';
      for (let i = 0; i < shown.hp; i++) tri(g, 310 - i * 8, ROOM_H + 7, true, col);
    }
    if (msgT > 0) text(g, msg, 160, ROOM_H + 6, { align: 'center', color: msgT < 30 && frame % 8 < 4 ? '#806040' : '#f0d8a0' });
  }

  function drawRescue(g: CanvasRenderingContext2D): void {
    const th = THEMES[1];
    rect(g, 0, 0, 320, 200, '#000');
    for (let c = 0; c < 10; c++) {
      for (let k = 0; k < 15; k++) {
        rect(g, c * TW, k * 12, TW, 12, (c + k) & 1 ? th.back : th.back2);
        rect(g, c * TW, k * 12, TW, 1, th.mortar);
      }
    }
    for (const x of [40, 280]) {
      rect(g, x - 7, 30, 14, 124, th.wallHi);
      rect(g, x - 7, 30, 3, 124, th.top);
      rect(g, x + 4, 30, 3, 124, th.wallLo);
      rect(g, x - 10, 24, 20, 6, th.wall);
    }
    for (const x of [100, 220]) {
      const fl = (frame >> 2) + x;
      rect(g, x - 1, 60, 2, 8, '#3a2a1a');
      rect(g, x - 3, 52 - (fl % 3), 6, 8, '#f88820');
      rect(g, x - 1, 54 - (fl % 2), 2, 4, '#ffe060');
    }
    rect(g, 0, 154, 320, 4, th.top);
    rect(g, 0, 158, 320, 42, th.face);
    for (let x = 0; x < 320; x += 32) rect(g, x, 158, 1, 42, th.faceLo);
    const t = rescueT;
    const meetX = 170;
    const px = Math.min(meetX - 12, -20 + t * 1.2);
    const walking = px < meetX - 12;
    const pose = walking ? runPose(t * 0.6) : t > 260 ? K.CHEER : K.STAND;
    drawFigure(g, pose, Math.round(px), 154, 1, PRINCE, { ground: true, sword: false });
    drawPrincess(g, meetX + 8, 154, -1, t, walking ? 0 : 1);
    if (!walking) {
      for (let i = 0; i < 5; i++) {
        const k = ((t * 0.6 + i * 37) % 100) / 100;
        const hx = meetX - 2 + Math.sin(k * 9 + i) * 10, hy = 120 - k * 70;
        g.globalAlpha = 1 - k;
        rect(g, hx - 2, hy, 2, 2, '#ff4080'); rect(g, hx + 1, hy, 2, 2, '#ff4080'); rect(g, hx - 2, hy + 2, 5, 1, '#ff4080'); rect(g, hx - 1, hy + 3, 3, 1, '#ff4080'); rect(g, hx, hy + 4, 1, 1, '#ff4080');
        g.globalAlpha = 1;
      }
    }
    text(g, 'THE PRINCESS IS FREE!', 160, 14, { align: 'center', color: '#f0d070', shadow: '#000' });
    if (t > 120) {
      const secs = Math.max(0, Math.ceil(time));
      text(g, `TIME REMAINING ${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`, 160, 170, { align: 'center', color: '#fff', shadow: '#000' });
    }
    if (t > 200 && frame % 60 < 40) text(g, 'PRESS ANY KEY', 160, 184, { align: 'center', color: '#c0c0e0' });
  }
};

export default createPalaceEscape;
