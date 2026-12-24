import type { Game, GameFactory } from '../../shared/types';
import { bevel, inRect, rect, strokeRect, text } from '../../shared/draw';
import { clamp, rng } from '../../shared/util';
import { buildArt, mk, BSZ, HOUSE_COL } from './art';

const MW = 64, MH = 64, MN = MW * MH, T = 16;
const VW = 480, VH = 480, SBX = 480;
const MAXVX = MW * T - VW, MAXVY = MH * T - VH;
const SAND = 0, DUNE = 1, ROCK = 2, MOUNT = 3;
const YARD = 0, POWER = 1, REF = 2, BARR = 3, LIGHT = 4, HEAVY = 5, TURRET = 6, SILO = 7;
const INF = 0, TRIKE = 1, TANK = 2, HARV = 3;
const CARGO = 600;
const TURRET_RANGE = 5.5, TURRET_DMG = 22, TURRET_ROF = 1.3;
const HOUSE_NAME = ['House Solari', 'House Karrak'];

interface BDef { name: string; short: string; hp: number; cost: number; pow: number; time: number; req: number; sight: number }
const BD: BDef[] = [
  { name: 'Construction Yard', short: 'Yard', hp: 900, cost: 0, pow: 0, time: 0, req: -1, sight: 5 },
  { name: 'Power Plant', short: 'Power', hp: 400, cost: 300, pow: 100, time: 12, req: -1, sight: 3 },
  { name: 'Refinery', short: 'Refinery', hp: 700, cost: 400, pow: -30, time: 18, req: POWER, sight: 3 },
  { name: 'Barracks', short: 'Barracks', hp: 450, cost: 300, pow: -10, time: 12, req: POWER, sight: 3 },
  { name: 'Light Factory', short: 'Lt.Fact', hp: 500, cost: 400, pow: -20, time: 16, req: REF, sight: 3 },
  { name: 'Heavy Factory', short: 'Hv.Fact', hp: 750, cost: 600, pow: -35, time: 22, req: LIGHT, sight: 3 },
  { name: 'Gun Turret', short: 'Turret', hp: 450, cost: 150, pow: -10, time: 10, req: BARR, sight: 6 },
  { name: 'Crystal Silo', short: 'Silo', hp: 300, cost: 150, pow: -5, time: 8, req: REF, sight: 2 },
];
interface UDef { name: string; hp: number; speed: number; range: number; dmg: number; rof: number; sight: number; cost: number; time: number; from: number; shell: boolean }
const UD: UDef[] = [
  { name: 'Infantry', hp: 60, speed: 0.9, range: 2.5, dmg: 7, rof: 0.8, sight: 3, cost: 60, time: 5, from: BARR, shell: false },
  { name: 'Trike', hp: 110, speed: 2.6, range: 3, dmg: 9, rof: 0.5, sight: 4, cost: 150, time: 8, from: LIGHT, shell: false },
  { name: 'Tank', hp: 320, speed: 1.3, range: 4.5, dmg: 30, rof: 1.6, sight: 4, cost: 300, time: 14, from: HEAVY, shell: true },
  { name: 'Harvester', hp: 450, speed: 1.0, range: 0, dmg: 0, rof: 1, sight: 3, cost: 300, time: 16, from: HEAVY, shell: false },
];
const LINE_FACT = [YARD, BARR, LIGHT, HEAVY];
const lineOf = (k: number) => LINE_FACT.indexOf(UD[k].from);

interface Mission {
  name: string; desc: string; credits: number; aiCredits: number; aiSpeed: number; aiHarvest: number;
  firstWave: number; waveBase: number; waveGrowth: number; interval: number; aiBase: number[];
  player: number[]; ai: number[];
}
const MISSIONS: Mission[] = [
  {
    name: 'Foothold', desc: 'A small Karrak outpost guards the northern crystal. Build a base and wipe it out.',
    credits: 1200, aiCredits: 700, aiSpeed: 0.7, aiHarvest: 1, firstWave: 240, waveBase: 2, waveGrowth: 1, interval: 140,
    aiBase: [], player: [INF, INF, TRIKE, TRIKE], ai: [INF],
  },
  {
    name: 'Crystal War', desc: 'Karrak has dug in and fields trikes and tanks. Hold your ground and push them out.',
    credits: 1000, aiCredits: 1400, aiSpeed: 1, aiHarvest: 1.25, firstWave: 200, waveBase: 3, waveGrowth: 2, interval: 115,
    aiBase: [POWER, REF, BARR], player: [INF, INF, TRIKE, TANK], ai: [INF, INF, TRIKE],
  },
  {
    name: 'The Red Citadel', desc: 'The Karrak stronghold: turrets, heavy armor and relentless waves. Finish the war.',
    credits: 1000, aiCredits: 2400, aiSpeed: 1.3, aiHarvest: 1.5, firstWave: 160, waveBase: 4, waveGrowth: 2, interval: 95,
    aiBase: [POWER, REF, BARR, POWER, LIGHT, TURRET, TURRET], player: [INF, INF, TRIKE, TANK, TANK], ai: [TANK, TRIKE, INF, INF],
  },
];

interface Unit {
  B: 0; id: number; k: number; o: number; x: number; y: number; hp: number; a: number; ta: number;
  path: number[]; tgt: number; ord: number; am: number; cd: number; wait: number; rp: number; scan: number;
  hs: number; cargo: number; ht: number; bn: number;
}
interface Bld { B: 1; id: number; k: number; o: number; x: number; y: number; hp: number; cd: number; ta: number; tgt: number; scan: number }
interface Prod { item: number; prog: number }
interface House { cr: number; lines: (Prod | null)[]; ready: number; q: number[]; kills: number; bkills: number; lastHit: number; hitBy: number }
interface AIState { wave: number; timer: number }
interface SaveData {
  v: 1; mission: number; time: number; nextId: number; houses: House[]; ai: AIState; vx: number; vy: number;
  units: Unit[]; blds: Bld[]; ter: string; crys: number[]; cmax: number[][]; shroud: string;
}
interface Shot { x: number; y: number; tx: number; ty: number; tgt: number; dmg: number; spd: number; shell: boolean; src: number }
interface Fx { x: number; y: number; vx: number; vy: number; life: number; max: number; kind: number; size: number }

// Offsets sorted by distance, for spiral searches.
const OFFS: [number, number][] = [];
for (let dy = -10; dy <= 10; dy++) for (let dx = -10; dx <= 10; dx++) OFFS.push([dx, dy]);
OFFS.sort((a, b) => a[0] ** 2 + a[1] ** 2 - (b[0] ** 2 + b[1] ** 2));
const DIR8: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

function angDiff(a: number, b: number): number {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}
function turn(a: number, b: number, s: number): number {
  const d = angDiff(a, b);
  return Math.abs(d) <= s ? b : a + Math.sign(d) * s;
}

const createSand: GameFactory = (host, saved) => {
  const { input, sfx } = host;
  const art = buildArt();
  const rnd = Math.random;

  const ter = new Uint8Array(MN), crys = new Uint16Array(MN), cmax = new Uint16Array(MN);
  const shroud = new Uint8Array(MN), seen = new Uint8Array(MN), bgrid = new Int32Array(MN), occ = new Int32Array(MN);
  let fieldTiles: number[] = [];
  const units = new Map<number, Unit>();
  const blds = new Map<number, Bld>();
  let shots: Shot[] = [], fx: Fx[] = [];
  let mission = 0, time = 0, nextId = 1;
  let houses: House[] = [];
  let ai: AIState = { wave: 0, timer: 0 };
  let vx = 0, vy = 0;
  let mode: 'menu' | 'play' | 'end' = 'menu';
  let endTimer = 0, won = false;
  let unlocked = 1;
  let frame = 0;
  let sel: number[] = [], selB = 0;
  let placing = -1;
  let drag: { x: number; y: number } | null = null;
  let radarDrag = false;
  const msgs: { t: string; c: string; ttl: number }[] = [];
  const msgStamp = new Map<string, number>();
  const marks: { x: number; y: number; ttl: number; c: string }[] = [];
  let lastShotSfx = 0;

  host.store.get<number>('unlocked').then((v) => { if (v && v > unlocked) unlocked = v; });

  const [terC, terG] = mk(MW * T, MH * T);
  const [radC, radG] = mk(MW, MH);
  const radImg = radG.createImageData(MW, MH);
  const dirty = new Set<number>();

  const M = () => MISSIONS[mission];
  function msg(t: string, c = '#fff', throttle = 0): void {
    const last = msgStamp.get(t) ?? -1e9;
    if (time - last < throttle) return;
    msgStamp.set(t, time);
    msgs.push({ t, c, ttl: 4 });
    if (msgs.length > 4) msgs.shift();
  }

  // ---------- map ----------
  const passable = (i: number) => ter[i] !== MOUNT && !bgrid[i];
  const tileOf = (u: Unit) => Math.floor(u.y / T) * MW + Math.floor(u.x / T);
  const atCenter = (u: Unit) => (u.x - 8) % T === 0 && (u.y - 8) % T === 0;

  function renderTile(i: number): void {
    const x = i % MW, y = (i / MW) | 0, h = (x * 7 + y * 13) & 3;
    const t = ter[i];
    let img;
    if (t === SAND) img = art.sand[h];
    else if (t === DUNE) img = art.dune[h];
    else if (t === MOUNT) img = art.mount[h];
    else {
      let m = 0;
      const rk = (j: number) => ter[j] === ROCK || ter[j] === MOUNT;
      if (y > 0 && !rk(i - MW)) m |= 1;
      if (x < MW - 1 && !rk(i + 1)) m |= 2;
      if (y < MH - 1 && !rk(i + MW)) m |= 4;
      if (x > 0 && !rk(i - 1)) m |= 8;
      img = art.rock[m];
    }
    terG.drawImage(img, x * T, y * T);
    const c = crys[i];
    if (c > 0) terG.drawImage(art.crystal[c > 150 ? 2 : c > 60 ? 1 : 0], x * T, y * T);
  }

  function genMap(seed: number): [number, number, number, number] {
    const R = rng(seed);
    const noise = (cell: number): Float32Array => {
      const gw = Math.ceil(MW / cell) + 2;
      const grid = new Float32Array(gw * gw).map(() => R());
      const out = new Float32Array(MN);
      for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
        const fx2 = x / cell, fy = y / cell, ix = Math.floor(fx2), iy = Math.floor(fy), tx = fx2 - ix, ty = fy - iy;
        const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
        const a = grid[iy * gw + ix], b = grid[iy * gw + ix + 1], c = grid[(iy + 1) * gw + ix], d = grid[(iy + 1) * gw + ix + 1];
        out[y * MW + x] = (a + (b - a) * sx) * (1 - sy) + (c + (d - c) * sx) * sy;
      }
      return out;
    };
    const n1 = noise(9), n2 = noise(4), n3 = noise(6);
    for (let i = 0; i < MN; i++) {
      ter[i] = SAND;
      if (n1[i] > 0.64) ter[i] = n2[i] > 0.7 ? MOUNT : ROCK;
      else if (n3[i] > 0.62) ter[i] = DUNE;
    }
    const flip = R() < 0.5;
    const px = 10 + Math.floor(R() * 3), py = 53 - Math.floor(R() * 3);
    const ex = 53 - Math.floor(R() * 3), ey = 10 + Math.floor(R() * 3);
    const P: [number, number] = flip ? [px, MH - 1 - py] : [px, py];
    const E: [number, number] = flip ? [ex, MH - 1 - ey] : [ex, ey];
    for (const [cx, cy] of [P, E]) {
      for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
        const d = Math.hypot(x - cx, (y - cy) * 1.1) + (n2[y * MW + x] - 0.5) * 3;
        const i = y * MW + x;
        if (d < 8) ter[i] = ROCK;
        else if (d < 10 && ter[i] === MOUNT) ter[i] = ROCK;
      }
    }
    crys.fill(0);
    cmax.fill(0);
    const field = (cx: number, cy: number, rad: number): number => {
      let n = 0;
      for (let y = Math.floor(cy - rad); y <= cy + rad; y++) for (let x = Math.floor(cx - rad); x <= cx + rad; x++) {
        if (x < 0 || y < 0 || x >= MW || y >= MH) continue;
        const i = y * MW + x, d = Math.hypot(x - cx, y - cy) + (n2[i] - 0.5) * 2;
        if (d > rad || ter[i] === ROCK || ter[i] === MOUNT) continue;
        const v = Math.round(80 + (1 - d / rad) * 170);
        crys[i] = cmax[i] = Math.max(cmax[i], v);
        n++;
      }
      return n;
    };
    const mid = MW / 2;
    for (const [cx, cy] of [P, E]) {
      const base = Math.atan2(mid - cy, mid - cx);
      let tries = 0;
      while (tries++ < 20) {
        const a = base + (R() - 0.5) * 2, d = 11 + R() * 3;
        const fx2 = cx + Math.cos(a) * d, fy = cy + Math.sin(a) * d;
        if (fx2 < 3 || fy < 3 || fx2 > MW - 4 || fy > MH - 4) continue;
        if (field(fx2, fy, 3.8) >= 14) break;
      }
    }
    for (let k = 0; k < 7; k++) {
      const fx2 = 6 + R() * (MW - 12), fy = 6 + R() * (MH - 12);
      if (Math.hypot(fx2 - P[0], fy - P[1]) < 10 || Math.hypot(fx2 - E[0], fy - E[1]) < 10) continue;
      field(fx2, fy, 2.5 + R() * 2.5);
    }
    return [P[0], P[1], E[0], E[1]];
  }

  function refreshFields(): void {
    fieldTiles = [];
    for (let i = 0; i < MN; i++) if (cmax[i]) fieldTiles.push(i);
  }

  // ---------- entities ----------
  const getEnt = (id: number): Unit | Bld | undefined => units.get(id) ?? blds.get(id);
  const isBld = (e: Unit | Bld): e is Bld => e.B === 1;
  function entCenter(e: Unit | Bld): [number, number] {
    if (isBld(e)) { const [w, h] = BSZ[e.k]; return [(e.x + w / 2) * T, (e.y + h / 2) * T]; }
    return [e.x, e.y];
  }
  function distTo(px: number, py: number, e: Unit | Bld): number {
    if (isBld(e)) {
      const [w, h] = BSZ[e.k];
      const cx = clamp(px, e.x * T, (e.x + w) * T), cy = clamp(py, e.y * T, (e.y + h) * T);
      return Math.hypot(px - cx, py - cy);
    }
    return Math.hypot(px - e.x, py - e.y);
  }
  const maxHp = (e: Unit | Bld) => (isBld(e) ? BD[e.k].hp : UD[e.k].hp);

  function addBld(o: number, k: number, x: number, y: number): Bld {
    const b: Bld = { B: 1, id: nextId++, k, o, x, y, hp: BD[k].hp, cd: 0, ta: 0, tgt: 0, scan: 0 };
    blds.set(b.id, b);
    const [w, h] = BSZ[k];
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) bgrid[yy * MW + xx] = b.id;
    return b;
  }
  function addUnit(o: number, k: number, tile: number): Unit {
    const u: Unit = {
      B: 0, id: nextId++, k, o, x: (tile % MW) * T + 8, y: Math.floor(tile / MW) * T + 8, hp: UD[k].hp, a: rnd() * 6, ta: 0,
      path: [], tgt: 0, ord: 0, am: -1, cd: 0, wait: 0, rp: 0, scan: rnd(), hs: 0, cargo: 0, ht: 0, bn: 0,
    };
    u.ta = u.a;
    units.set(u.id, u);
    occ[tile] = u.id;
    return u;
  }
  function freeTileNear(x: number, y: number, w: number, h: number): number {
    for (let r = 1; r < 6; r++) {
      let best = -1, bd = 1e9;
      for (let yy = y - r; yy < y + h + r; yy++) for (let xx = x - r; xx < x + w + r; xx++) {
        if (xx < 0 || yy < 0 || xx >= MW || yy >= MH) continue;
        if (xx > x - r && xx < x + w + r - 1 && yy > y - r && yy < y + h + r - 1) continue;
        const i = yy * MW + xx;
        if (!passable(i) || occ[i]) continue;
        const d = Math.hypot(xx - x - w / 2, yy - y - h); // prefer the front (south side)
        if (d < bd) { bd = d; best = i; }
      }
      if (best >= 0) return best;
    }
    return -1;
  }
  function spawnUnit(o: number, k: number, near: Bld): Unit | null {
    const [w, h] = BSZ[near.k];
    const t = freeTileNear(near.x, near.y, w, h);
    if (t < 0) return null;
    return addUnit(o, k, t);
  }
  function countB(o: number, k: number): number {
    let n = 0;
    for (const b of blds.values()) if (b.o === o && b.k === k) n++;
    return n;
  }
  const findB = (o: number, k: number): Bld | undefined => {
    for (const b of blds.values()) if (b.o === o && b.k === k) return b;
    return undefined;
  };
  function power(o: number): [number, number] {
    let s = 0, d = 0;
    for (const b of blds.values()) {
      if (b.o !== o) continue;
      const p = BD[b.k].pow;
      if (p > 0) s += p; else d -= p;
    }
    return [s, d];
  }
  function powerFactor(o: number): number {
    const [s, d] = power(o);
    return d === 0 ? 1 : clamp(s / d, 0.3, 1);
  }
  const storage = (o: number) => 1000 + countB(o, REF) * 1000 + countB(o, SILO) * 1500;

  function canPlace(o: number, k: number, x: number, y: number): boolean {
    const [w, h] = BSZ[k];
    if (x < 0 || y < 0 || x + w > MW || y + h > MH) return false;
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) {
      const i = yy * MW + xx;
      if (ter[i] !== ROCK || bgrid[i] || occ[i] || (o === 0 && !shroud[i])) return false;
    }
    for (let yy = y - 1; yy <= y + h; yy++) for (let xx = x - 1; xx <= x + w; xx++) {
      if (xx < 0 || yy < 0 || xx >= MW || yy >= MH) continue;
      const id = bgrid[yy * MW + xx];
      if (id && blds.get(id)!.o === o) return true;
    }
    return false;
  }
  function placeBld(o: number, k: number, x: number, y: number): Bld {
    const b = addBld(o, k, x, y);
    if (k === REF) {
      const u = spawnUnit(o, HARV, b);
      if (u) u.hs = 0;
    }
    return b;
  }

  // ---------- pathfinding ----------
  const gS = new Float32Array(MN), came = new Int32Array(MN), stampA = new Int32Array(MN), closedA = new Int32Array(MN);
  let aGen = 0;
  const heapI: number[] = [], heapF: number[] = [];
  function hpush(i: number, f: number): void {
    let n = heapI.length;
    heapI.push(i);
    heapF.push(f);
    while (n > 0) {
      const p = (n - 1) >> 1;
      if (heapF[p] <= f) break;
      heapI[n] = heapI[p]; heapF[n] = heapF[p];
      n = p;
    }
    heapI[n] = i; heapF[n] = f;
  }
  function hpop(): number {
    const top = heapI[0];
    const li = heapI.pop()!, lf = heapF.pop()!;
    const len = heapI.length;
    if (len) {
      let n = 0;
      for (;;) {
        const l = n * 2 + 1, r = l + 1;
        let m = n, mf = lf;
        if (l < len && heapF[l] < mf) { m = l; mf = heapF[l]; }
        if (r < len && heapF[r] < mf) { m = r; mf = heapF[r]; }
        if (m === n) break;
        heapI[n] = heapI[m]; heapF[n] = heapF[m];
        n = m;
      }
      heapI[n] = li; heapF[n] = lf;
    }
    return top;
  }
  function stillUnit(id: number): boolean {
    const u = units.get(id);
    return !!u && u.path.length === 0;
  }
  function astar(start: number, goal: number, self: number): number[] {
    if (start === goal) return [];
    aGen++;
    heapI.length = 0;
    heapF.length = 0;
    const gx = goal % MW, gy = (goal / MW) | 0;
    const hf = (i: number) => {
      const dx = Math.abs((i % MW) - gx), dy = Math.abs(((i / MW) | 0) - gy);
      return Math.max(dx, dy) + 0.414 * Math.min(dx, dy);
    };
    stampA[start] = aGen;
    gS[start] = 0;
    came[start] = -1;
    hpush(start, hf(start));
    let best = start, bestH = hf(start), found = false, exp = 0;
    while (heapI.length && exp < 2500) {
      const cur = hpop();
      if (closedA[cur] === aGen) continue;
      closedA[cur] = aGen;
      exp++;
      if (cur === goal) { found = true; break; }
      const hc = hf(cur);
      if (hc < bestH) { bestH = hc; best = cur; }
      const cx = cur % MW, cy = (cur / MW) | 0;
      for (const [dx, dy] of DIR8) {
        const nx = cx + dx, ny = cy + dy;
        if (nx < 0 || ny < 0 || nx >= MW || ny >= MH) continue;
        const n = ny * MW + nx;
        if (closedA[n] === aGen || !passable(n)) continue;
        if (dx && dy && (!passable(cy * MW + nx) || !passable(ny * MW + cx))) continue;
        let cost = dx && dy ? 1.414 : 1;
        if (ter[n] === DUNE) cost += 0.4;
        const o = occ[n];
        if (o && o !== self) cost += stillUnit(o) ? 6 : 1;
        const ng = gS[cur] + cost;
        if (stampA[n] !== aGen || ng < gS[n]) {
          stampA[n] = aGen;
          gS[n] = ng;
          came[n] = cur;
          hpush(n, ng + hf(n));
        }
      }
    }
    const end = found ? goal : best;
    const path: number[] = [];
    for (let p = end; p !== start && p >= 0; p = came[p]) path.push(p);
    return path.reverse();
  }
  function nearestPassable(goal: number, from: number): number {
    if (passable(goal)) return goal;
    const gx = goal % MW, gy = (goal / MW) | 0, fx2 = from % MW, fy = (from / MW) | 0;
    let best = -1, bd = 1e9, bestR = 99;
    for (const [dx, dy] of OFFS) {
      const r = Math.max(Math.abs(dx), Math.abs(dy));
      if (r > bestR) break;
      const x = gx + dx, y = gy + dy;
      if (x < 0 || y < 0 || x >= MW || y >= MH) continue;
      const i = y * MW + x;
      if (!passable(i)) continue;
      const d = Math.hypot(x - fx2, y - fy) + r * 2;
      if (d < bd) { bd = d; best = i; bestR = r + 1; }
    }
    return best < 0 ? from : best;
  }
  function setPath(u: Unit, goal: number): void {
    u.bn = 0;
    if (atCenter(u) || !u.path.length) {
      const st = tileOf(u);
      u.path = astar(st, nearestPassable(goal, st), u.id);
    } else {
      const n = u.path[0];
      u.path = [n, ...astar(n, nearestPassable(goal, n), u.id)];
    }
  }
  function stopUnit(u: Unit): void {
    if (atCenter(u) && occ[u.path[0]] !== u.id) u.path = [];
    else if (u.path.length) u.path = [u.path[0]];
  }

  // ---------- combat ----------
  function nearestEnemy(o: number, x: number, y: number, range: number, buildingsToo = true): Unit | Bld | null {
    let best: Unit | Bld | null = null, bd = range;
    for (const u of units.values()) {
      if (u.o === o) continue;
      const d = Math.hypot(u.x - x, u.y - y);
      if (d < bd) { bd = d; best = u; }
    }
    if (!best && buildingsToo) {
      for (const b of blds.values()) {
        if (b.o === o) continue;
        const d = distTo(x, y, b);
        if (d < bd) { bd = d; best = b; }
      }
    }
    return best;
  }
  const onScreen = (x: number, y: number) => x > vx - 20 && y > vy - 20 && x < vx + VW + 20 && y < vy + VH + 20;
  function fire(sx: number, sy: number, a: number, tg: Unit | Bld, dmg: number, shell: boolean, src: number): void {
    const [tx, ty] = entCenter(tg);
    const mx = sx + Math.cos(a) * 8, my = sy + Math.sin(a) * 8;
    shots.push({ x: mx, y: my, tx: tx + (rnd() - 0.5) * 4, ty: ty + (rnd() - 0.5) * 4, tgt: tg.id, dmg, spd: shell ? 5 : 9, shell, src });
    fx.push({ x: mx, y: my, vx: 0, vy: 0, life: 4, max: 4, kind: 3, size: shell ? 4 : 2 });
    if (onScreen(sx, sy) && frame - lastShotSfx > 3) {
      lastShotSfx = frame;
      if (shell) sfx.tone(140, 0.18, 'sawtooth', 0.1, 50);
      else sfx.noise(0.05, 0.07, 2500);
    }
  }
  function explode(x: number, y: number, big: number): void {
    fx.push({ x, y, vx: 0, vy: 0, life: 12 + big * 6, max: 12 + big * 6, kind: 0, size: 6 + big * 6 });
    for (let k = 0; k < 4 + big * 6; k++) {
      const a = rnd() * Math.PI * 2, s = rnd() * (1 + big);
      fx.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 0.3, life: 20 + rnd() * 30, max: 50, kind: 1, size: 2 + rnd() * 3 });
    }
    if (big) {
      terG.fillStyle = 'rgba(30,20,10,0.35)';
      terG.beginPath();
      terG.arc(x, y, 5 + big * 4, 0, Math.PI * 2);
      terG.fill();
    }
    if (onScreen(x, y)) {
      if (big >= 2) sfx.boom();
      else if (big === 1) sfx.noise(0.35, 0.22, 700);
    }
  }
  function hurt(e: Unit | Bld, dmg: number, src: number): void {
    e.hp -= dmg;
    const h = houses[e.o];
    if (isBld(e)) {
      h.lastHit = time;
      h.hitBy = src;
      if (e.o === 0) msg('Our base is under attack!', '#ff6b6b', 12);
    } else {
      const u = e as Unit;
      if (u.o === 0 && u.k === HARV) msg('Harvester under attack!', '#ffb86b', 12);
      if (u.k !== HARV && u.ord === 0 && !u.tgt && getEnt(src)) u.tgt = src;
      if (u.o === 1) { h.lastHit = time; h.hitBy = src; }
    }
    if (e.hp <= 0) kill(e, src);
  }
  function kill(e: Unit | Bld, src: number): void {
    const killer = getEnt(src);
    if (isBld(e)) {
      const [w, h] = BSZ[e.k];
      for (let yy = e.y; yy < e.y + h; yy++) for (let xx = e.x; xx < e.x + w; xx++) bgrid[yy * MW + xx] = 0;
      blds.delete(e.id);
      const [cx, cy] = entCenter(e);
      explode(cx, cy, 2);
      for (let k = 0; k < w * h; k++) explode(cx + (rnd() - 0.5) * w * T, cy + (rnd() - 0.5) * h * T, 1);
      if (killer) houses[killer.o].bkills++;
      if (selB === e.id) selB = 0;
      if (e.o === 0) msg(`${BD[e.k].name} destroyed!`, '#ff6b6b');
      else msg(`Enemy ${BD[e.k].name} destroyed.`, '#9ef0a8');
      const cap = storage(e.o);
      if (houses[e.o].cr > cap) houses[e.o].cr = cap;
    } else {
      const u = e as Unit;
      units.delete(u.id);
      const t = tileOf(u), tx = t % MW, ty = (t / MW) | 0;
      for (let yy = ty - 1; yy <= ty + 1; yy++) for (let xx = tx - 1; xx <= tx + 1; xx++) {
        if (xx >= 0 && yy >= 0 && xx < MW && yy < MH && occ[yy * MW + xx] === u.id) occ[yy * MW + xx] = 0;
      }
      explode(u.x, u.y, u.k === INF ? 0 : 1);
      if (u.k === INF && onScreen(u.x, u.y)) sfx.tone(300, 0.15, 'square', 0.08, 120);
      if (killer) houses[killer.o].kills++;
      sel = sel.filter((id) => id !== u.id);
      if (u.o === 0 && u.k === HARV) msg('Harvester lost!', '#ff6b6b');
    }
  }

  // ---------- unit logic ----------
  function moveUnit(u: Unit, dt: number): void {
    if (!u.path.length) return;
    const next = u.path[0];
    if (occ[next] !== u.id) {
      if (occ[next] === 0 && passable(next)) {
        occ[next] = u.id;
        u.wait = 0;
      } else {
        u.wait += dt;
        if (u.wait > 0.45) {
          u.wait = 0;
          if (u.path.length === 1 || ++u.bn > 4) { u.path = []; u.bn = 0; return; }
          const goal = u.path[u.path.length - 1];
          const bn = u.bn;
          u.path = astar(tileOf(u), goal, u.id);
          u.bn = bn;
        }
        return;
      }
    }
    const nx = (next % MW) * T + 8, ny = Math.floor(next / MW) * T + 8;
    const dx = nx - u.x, dy = ny - u.y, d = Math.hypot(dx, dy);
    const spd = UD[u.k].speed * T * dt * (ter[tileOf(u)] === DUNE ? 0.75 : 1);
    if (d > 0.01) {
      const want = Math.atan2(dy, dx);
      u.a = turn(u.a, want, u.k === INF ? 1 : 0.2);
      if (u.k !== TANK) u.ta = u.a;
      if (Math.abs(angDiff(u.a, want)) > 0.8 && u.k !== INF) return;
    }
    if (d <= spd) {
      u.x = nx;
      u.y = ny;
      u.path.shift();
      const tx = next % MW, ty = (next / MW) | 0;
      for (let yy = ty - 1; yy <= ty + 1; yy++) for (let xx = tx - 1; xx <= tx + 1; xx++) {
        if (xx < 0 || yy < 0 || xx >= MW || yy >= MH) continue;
        const i = yy * MW + xx;
        if (i !== next && occ[i] === u.id) occ[i] = 0;
      }
    } else {
      u.x += (dx / d) * spd;
      u.y += (dy / d) * spd;
    }
  }

  function findCrystal(u: Unit, maxR = 30): number {
    const t = tileOf(u), tx = t % MW, ty = (t / MW) | 0;
    const claimed = new Set<number>();
    for (const o of units.values()) if (o !== u && o.k === HARV && o.path.length) claimed.add(o.path[o.path.length - 1]);
    for (let r = 0; r <= maxR; r++) {
      let best = -1, bd = 1e9;
      for (let yy = ty - r; yy <= ty + r; yy++) for (let xx = tx - r; xx <= tx + r; xx++) {
        if (Math.max(Math.abs(xx - tx), Math.abs(yy - ty)) !== r) continue;
        if (xx < 0 || yy < 0 || xx >= MW || yy >= MH) continue;
        const i = yy * MW + xx;
        if (crys[i] <= 0 || !passable(i) || (occ[i] && occ[i] !== u.id) || claimed.has(i)) continue;
        const d = Math.hypot(xx - tx, yy - ty) - crys[i] / 400;
        if (d < bd) { bd = d; best = i; }
      }
      if (best >= 0) return best;
    }
    return -1;
  }
  function adjRefinery(u: Unit): Bld | null {
    const t = tileOf(u), tx = t % MW, ty = (t / MW) | 0;
    for (const b of blds.values()) {
      if (b.o !== u.o || b.k !== REF) continue;
      if (tx >= b.x - 1 && tx <= b.x + 3 && ty >= b.y - 1 && ty <= b.y + 2) return b;
    }
    return null;
  }
  function toRefinery(u: Unit): void {
    let best: Bld | null = null, bd = 1e9;
    for (const b of blds.values()) {
      if (b.o !== u.o || b.k !== REF) continue;
      const d = distTo(u.x, u.y, b);
      if (d < bd) { bd = d; best = b; }
    }
    if (!best) { u.hs = 0; u.ht = 3; return; }
    const dock = (best.y + 2) * MW + best.x + 2;
    let goal = dock;
    if (best.y + 2 >= MH || !passable(dock) || (occ[dock] && occ[dock] !== u.id)) goal = freeTileNear(best.x, best.y, 3, 2);
    if (goal < 0) goal = nearestPassable((best.y + 1) * MW + best.x + 1, tileOf(u));
    setPath(u, goal);
    u.hs = 3;
    u.ht = 3;
  }
  function updHarv(u: Unit, dt: number): void {
    u.ht -= dt;
    if (u.ord === 1) {
      if (!u.path.length) { u.ord = 0; u.hs = 0; u.ht = 0; }
      return;
    }
    const t = tileOf(u);
    switch (u.hs) {
      case 0: {
        if (u.ht > 0) break;
        u.ht = 1;
        if (u.cargo >= CARGO) { toRefinery(u); break; }
        const f = findCrystal(u);
        if (f >= 0) { setPath(u, f); u.hs = 1; }
        else if (u.cargo > 0) toRefinery(u);
        break;
      }
      case 1:
        if (!u.path.length) {
          if (crys[t] > 0) { u.hs = 2; u.ht = 0.3; } else { u.hs = 0; u.ht = 0; }
        }
        break;
      case 2: {
        if (u.ht > 0) break;
        u.ht = 0.3;
        if (crys[t] > 0) {
          const take = Math.min(crys[t], 14);
          crys[t] -= take;
          u.cargo += take;
          dirty.add(t);
          fx.push({ x: u.x + Math.cos(u.a) * 8, y: u.y + Math.sin(u.a) * 8, vx: (rnd() - 0.5) * 0.6, vy: -0.3, life: 20, max: 20, kind: 2, size: 3 });
        }
        if (u.cargo >= CARGO) toRefinery(u);
        else if (crys[t] <= 0) {
          const n = findCrystal(u, 4);
          if (n >= 0) { setPath(u, n); u.hs = 1; } else { u.hs = 0; u.ht = 0; }
        }
        break;
      }
      case 3:
        if (!u.path.length) {
          if (adjRefinery(u)) u.hs = 4;
          else if (u.ht <= 0) toRefinery(u);
        }
        break;
      case 4: {
        if (!adjRefinery(u)) { u.hs = 3; u.ht = 0; break; }
        const h = houses[u.o], cap = storage(u.o);
        if (h.cr >= cap) {
          if (u.o === 0) msg('Silos needed to store more crystal.', '#ffd23f', 15);
          break;
        }
        const amt = Math.min(u.cargo, 200 * dt);
        u.cargo -= amt;
        h.cr = Math.min(cap, h.cr + amt * (u.o === 1 ? M().aiHarvest : 1));
        if (u.cargo <= 0.01) { u.cargo = 0; u.hs = 0; u.ht = 0; }
        break;
      }
    }
  }

  function updUnit(u: Unit, dt: number): void {
    const ud = UD[u.k];
    u.cd -= dt;
    u.rp -= dt;
    u.scan -= dt;
    if (u.k === HARV) {
      updHarv(u, dt);
      moveUnit(u, dt);
      return;
    }
    let tg = u.tgt ? getEnt(u.tgt) : undefined;
    if (u.tgt && (!tg || tg.o === u.o)) {
      u.tgt = 0;
      tg = undefined;
      if (u.ord === 2) u.ord = 0;
      if (u.ord === 3) u.rp = 0;
    }
    if (!tg && (u.ord === 0 || u.ord === 3) && u.scan <= 0) {
      u.scan = 0.4 + rnd() * 0.3;
      const e = nearestEnemy(u.o, u.x, u.y, (ud.sight + 0.5) * T);
      if (e && (u.o === 1 || !isBld(e) || u.ord === 3 || distTo(u.x, u.y, e) <= ud.range * T)) {
        u.tgt = e.id;
        tg = e;
      }
    }
    if (tg) {
      const d = distTo(u.x, u.y, tg);
      const [tx, ty] = entCenter(tg);
      const want = Math.atan2(ty - u.y, tx - u.x);
      if (d <= ud.range * T) {
        stopUnit(u);
        if (!u.path.length) {
          if (u.k === TANK) u.ta = turn(u.ta, want, 0.1);
          else { u.a = turn(u.a, want, 0.25); u.ta = u.a; }
          const aim = u.k === TANK ? u.ta : u.a;
          if (u.cd <= 0 && Math.abs(angDiff(aim, want)) < 0.25) {
            u.cd = ud.rof * (0.9 + rnd() * 0.2);
            fire(u.x, u.y, aim, tg, ud.dmg, ud.shell, u.id);
          }
        }
      } else {
        if (u.k === TANK) u.ta = turn(u.ta, want, 0.08);
        if (u.ord === 0 && d > (ud.sight + 4) * T) { u.tgt = 0; stopUnit(u); }
        else if (u.rp <= 0) {
          u.rp = 0.7 + rnd() * 0.5;
          setPath(u, isBld(tg) ? tg.y * MW + tg.x : tileOf(tg as Unit));
        }
      }
    } else if (u.k === TANK) u.ta = turn(u.ta, u.a, 0.05);
    moveUnit(u, dt);
    if (!u.path.length && !u.tgt) {
      if (u.ord === 1) u.ord = 0;
      else if (u.ord === 3 && u.rp <= 0) {
        const t = tileOf(u);
        if (Math.hypot((t % MW) - (u.am % MW), Math.floor(t / MW) - Math.floor(u.am / MW)) < 4) { u.ord = 0; u.am = -1; }
        else { setPath(u, u.am); u.rp = 1.5; }
      }
    }
  }

  function updBld(b: Bld, dt: number): void {
    if (b.k !== TURRET) return;
    b.cd -= dt * powerFactor(b.o);
    b.scan -= dt;
    const [cx, cy] = entCenter(b);
    let tg = b.tgt ? getEnt(b.tgt) : undefined;
    if (tg && (tg.o === b.o || distTo(cx, cy, tg) > TURRET_RANGE * T)) { tg = undefined; b.tgt = 0; }
    if (!tg && b.scan <= 0) {
      b.scan = 0.3;
      const e = nearestEnemy(b.o, cx, cy, TURRET_RANGE * T);
      if (e) { b.tgt = e.id; tg = e; }
    }
    if (tg) {
      const [tx, ty] = entCenter(tg);
      const want = Math.atan2(ty - cy, tx - cx);
      b.ta = turn(b.ta, want, 0.12);
      if (b.cd <= 0 && Math.abs(angDiff(b.ta, want)) < 0.2) {
        b.cd = TURRET_ROF;
        fire(cx, cy, b.ta, tg, TURRET_DMG, true, b.id);
      }
    }
  }

  function updShots(): void {
    const next: Shot[] = [];
    for (const s of shots) {
      const dx = s.tx - s.x, dy = s.ty - s.y, d = Math.hypot(dx, dy);
      if (d > s.spd) {
        s.x += (dx / d) * s.spd;
        s.y += (dy / d) * s.spd;
        next.push(s);
        continue;
      }
      const tg = getEnt(s.tgt);
      if (tg && distTo(s.tx, s.ty, tg) < (s.shell ? 12 : 10)) hurt(tg, s.dmg, s.src);
      if (s.shell) explode(s.tx, s.ty, 0);
      else fx.push({ x: s.tx, y: s.ty, vx: 0, vy: -0.2, life: 8, max: 8, kind: 2, size: 2 });
    }
    shots = next;
  }

  // ---------- production ----------
  function hasFact(o: number, line: number): boolean {
    return countB(o, LINE_FACT[line]) > 0;
  }
  function structAvail(o: number, k: number): boolean {
    return hasFact(o, 0) && (BD[k].req < 0 || countB(o, BD[k].req) > 0);
  }
  const unitAvail = (o: number, k: number) => countB(o, UD[k].from) > 0;
  function updProd(o: number, dt: number): void {
    const h = houses[o];
    const pf = powerFactor(o) * (o === 1 ? M().aiSpeed : 1);
    for (let line = 0; line < 4; line++) {
      if (!hasFact(o, line)) {
        h.lines[line] = null;
        continue;
      }
      let p = h.lines[line];
      if (!p) {
        if (line === 0) continue;
        const k = [INF, TRIKE, TANK, HARV].find((kk) => lineOf(kk) === line && h.q[kk] > 0);
        if (k === undefined) continue;
        h.q[k]--;
        p = h.lines[line] = { item: k, prog: 0 };
      }
      const cost = line === 0 ? BD[p.item].cost : UD[p.item].cost;
      const tm = line === 0 ? BD[p.item].time : UD[p.item].time;
      if (p.prog < 1) {
        const step = Math.min(1 - p.prog, (dt / tm) * pf);
        const c = cost * step;
        if (h.cr >= c) {
          h.cr -= c;
          p.prog += step;
        } else if (o === 0) msg('Insufficient credits.', '#ffd23f', 8);
      }
      if (p.prog >= 0.9999) {
        if (line === 0) {
          h.ready = p.item;
          h.lines[0] = null;
          if (o === 0) { msg('Construction complete.', '#9ef0a8'); sfx.pickup(); }
        } else {
          const f = findB(o, LINE_FACT[line])!;
          const u = spawnUnit(o, p.item, f);
          if (u) {
            h.lines[line] = null;
            if (o === 0) { msg(`${UD[p.item].name} ready.`, '#9ef0a8'); sfx.blip(); }
          }
        }
      }
    }
  }

  // ---------- AI ----------
  const AI_ORDER = [POWER, REF, BARR, POWER, LIGHT, TURRET, HEAVY, REF, POWER, SILO, TURRET, POWER, TURRET, BARR, TURRET, POWER];
  function aiFindSpot(k: number): [number, number] | null {
    const yard = findB(1, YARD) ?? [...blds.values()].find((b) => b.o === 1);
    if (!yard) return null;
    const pb = findB(0, YARD) ?? [...blds.values()].find((b) => b.o === 0);
    const dirX = pb ? Math.sign(pb.x - yard.x) : 0, dirY = pb ? Math.sign(pb.y - yard.y) : 0;
    let best: [number, number] | null = null, bs = 1e9;
    for (let dy = -12; dy <= 12; dy++) for (let dx = -12; dx <= 12; dx++) {
      const x = yard.x + dx, y = yard.y + dy;
      if (!canPlace(1, k, x, y)) continue;
      let s = Math.hypot(dx, dy) + rnd() * 3;
      if (k === TURRET) s -= (dx * dirX + dy * dirY) * 0.8;
      if (s < bs) { bs = s; best = [x, y]; }
    }
    return best;
  }
  function aiThink(): void {
    const h = houses[1];
    const m = M();
    const yard = findB(1, YARD);
    if (yard && !h.lines[0] && h.ready < 0) {
      const have = new Array(8).fill(0) as number[];
      for (const b of blds.values()) if (b.o === 1) have[b.k]++;
      const need = new Array(8).fill(0) as number[];
      let next = -1;
      for (const k of AI_ORDER) {
        need[k]++;
        if (have[k] < need[k]) { next = k; break; }
      }
      const [ps, pd] = power(1);
      if (pd > ps && next !== POWER) next = POWER;
      if (next < 0 && rnd() < 0.2) next = have[TURRET] < 4 + mission * 2 ? TURRET : POWER;
      if (next >= 0 && structAvail(1, next) && h.cr >= BD[next].cost * 0.3) h.lines[0] = { item: next, prog: 0 };
    }
    if (h.ready >= 0) {
      const spot = aiFindSpot(h.ready);
      if (spot) placeBld(1, h.ready, spot[0], spot[1]);
      else h.cr += BD[h.ready].cost;
      h.ready = -1;
    }
    let harvs = 0;
    const army: Unit[] = [];
    for (const u of units.values()) {
      if (u.o !== 1) continue;
      if (u.k === HARV) harvs++; else army.push(u);
    }
    const refs = countB(1, REF);
    const heavyBusy = h.lines[3] !== null || h.q[HARV] > 0 || h.q[TANK] > 0;
    if (refs && harvs < Math.min(4, refs + (mission >= 1 ? 1 : 0)) && unitAvail(1, HARV) && !heavyBusy && h.cr > 300) h.q[HARV] = 1;
    const cap = 6 + ai.wave * 3 + mission * 3;
    if (army.length < cap) {
      for (const k of [TANK, TRIKE, INF]) {
        const line = lineOf(k);
        if (!unitAvail(1, k) || h.lines[line] || h.q[k] > 0) continue;
        if (k === TANK && h.q[HARV] > 0) continue;
        if (h.cr > UD[k].cost + (k === INF ? 0 : 100)) h.q[k] = 1;
      }
    }
    // defend the base
    if (time - h.lastHit < 4 && h.hitBy) {
      const att = getEnt(h.hitBy);
      if (att && att.o === 0) {
        const [ax, ay] = entCenter(att);
        for (const u of army) {
          if (u.ord !== 3 && Math.hypot(u.x - ax, u.y - ay) < 22 * T) { u.tgt = att.id; u.ord = 2; }
        }
      }
    }
    // attack waves
    ai.timer -= 1;
    if (ai.timer <= 0) {
      const idle = army.filter((u) => u.ord === 0 && !u.tgt);
      const size = m.waveBase + ai.wave * m.waveGrowth;
      if (idle.length >= size || (ai.timer < -60 && idle.length >= 2)) {
        const ref = yard ?? [...blds.values()].find((b) => b.o === 1);
        let target: Bld | Unit | null = null, bd = 1e9;
        for (const b of blds.values()) {
          if (b.o !== 0) continue;
          const d = ref ? Math.hypot(b.x - ref.x, b.y - ref.y) : 0;
          if (d < bd) { bd = d; target = b; }
        }
        if (!target) for (const u of units.values()) if (u.o === 0) { target = u; break; }
        if (target) {
          const tt = isBld(target) ? target.y * MW + target.x : tileOf(target as Unit);
          for (const u of idle) {
            u.ord = 3;
            u.am = tt;
            setPath(u, tt);
            u.rp = 1.5;
          }
          ai.wave++;
          ai.timer = m.interval;
          msg('Enemy attack force detected!', '#ff9f6b');
          sfx.tone(440, 0.2, 'square', 0.12, 330);
        }
      }
    }
  }

  // ---------- setup / save ----------
  function startMission(m: number): void {
    mission = m;
    const mm = MISSIONS[m];
    units.clear();
    blds.clear();
    bgrid.fill(0);
    occ.fill(0);
    shroud.fill(0);
    shots = [];
    fx = [];
    sel = [];
    selB = 0;
    placing = -1;
    time = 0;
    nextId = 1;
    const [px, py, ex, ey] = genMap(Math.floor(rnd() * 1e9));
    refreshFields();
    const mkHouse = (cr: number): House => ({ cr, lines: [null, null, null, null], ready: -1, q: [0, 0, 0, 0], kills: 0, bkills: 0, lastHit: -99, hitBy: 0 });
    houses = [mkHouse(mm.credits), mkHouse(mm.aiCredits)];
    ai = { wave: 0, timer: mm.firstWave };
    const py2 = addBld(0, YARD, px - 1, py - 1);
    const ey2 = addBld(1, YARD, ex - 1, ey - 1);
    for (const k of mm.aiBase) {
      const s = aiFindSpot(k);
      if (s) placeBld(1, k, s[0], s[1]);
    }
    for (const k of mm.player) spawnUnit(0, k, py2);
    for (const k of mm.ai) spawnUnit(1, k, ey2);
    vx = clamp(px * T - VW / 2, 0, MAXVX);
    vy = clamp(py * T - VH / 2, 0, MAXVY);
    for (let i = 0; i < MN; i++) renderTile(i);
    reveal();
    mode = 'play';
    msg(`Mission ${m + 1}: ${mm.name}`, '#ffd23f');
    msg('Build a Power Plant, then a Refinery.', '#fff');
    sfx.select();
  }
  function load(d: SaveData): void {
    mission = d.mission;
    time = d.time;
    nextId = d.nextId;
    houses = d.houses;
    ai = d.ai;
    vx = d.vx;
    vy = d.vy;
    for (let i = 0; i < MN; i++) {
      ter[i] = d.ter.charCodeAt(i) - 48;
      shroud[i] = d.shroud.charCodeAt(i) - 48;
      crys[i] = d.crys[i] || 0;
    }
    for (const [i, v] of d.cmax) cmax[i] = v;
    refreshFields();
    for (const b of d.blds) {
      blds.set(b.id, b);
      const [w, h] = BSZ[b.k];
      for (let yy = b.y; yy < b.y + h; yy++) for (let xx = b.x; xx < b.x + w; xx++) bgrid[yy * MW + xx] = b.id;
    }
    for (const u of d.units) {
      u.x = Math.floor(u.x / T) * T + 8;
      u.y = Math.floor(u.y / T) * T + 8;
      const t = tileOf(u);
      if (occ[t]) continue;
      occ[t] = u.id;
      u.path = [];
      u.rp = 0;
      if (u.k === HARV && u.hs > 0 && u.hs < 4) { u.hs = 0; u.ht = 0; }
      units.set(u.id, u);
    }
    for (let i = 0; i < MN; i++) renderTile(i);
    reveal();
    mode = 'play';
  }

  function reveal(): void {
    seen.fill(0);
    const show = (cx: number, cy: number, r: number) => {
      const x0 = Math.max(0, Math.floor(cx - r)), x1 = Math.min(MW - 1, Math.ceil(cx + r));
      const y0 = Math.max(0, Math.floor(cy - r)), y1 = Math.min(MH - 1, Math.ceil(cy + r));
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        if ((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= r * r) {
          const i = y * MW + x;
          shroud[i] = 1;
          seen[i] = 1;
        }
      }
    };
    for (const u of units.values()) if (u.o === 0) show(u.x / T, u.y / T, UD[u.k].sight + 0.5);
    for (const b of blds.values()) {
      if (b.o !== 0) continue;
      const [w, h] = BSZ[b.k];
      show(b.x + w / 2, b.y + h / 2, BD[b.k].sight + Math.max(w, h) / 2);
    }
  }

  const sv = saved as SaveData | undefined;
  if (sv && sv.v === 1) load(sv);

  // ---------- input ----------
  const SX0 = 482, SX1 = 561, IW = 77, IY = 174, IH = 36;
  const RX = 496, RY = 24;
  const UNIT_ORDER = [INF, TRIKE, TANK, HARV];

  function sidebarClick(mx: number, my: number, right: boolean): void {
    const h = houses[0];
    for (let k = 1; k < 8; k++) {
      if (!inRect(mx, my, SX0, IY + (k - 1) * IH, IW, IH - 2)) continue;
      const p = h.lines[0];
      if (h.ready === k) {
        if (right) { h.cr += BD[k].cost; h.ready = -1; placing = -1; sfx.blip(); }
        else { placing = k; sfx.select(); }
      } else if (right) {
        if (p && p.item === k) { h.cr += BD[k].cost * p.prog; h.lines[0] = null; sfx.blip(); }
      } else if (h.ready >= 0) msg('Place the finished structure first.', '#ffd23f');
      else if (p) msg('Construction yard is busy.', '#ffd23f');
      else if (!structAvail(0, k)) msg(findB(0, YARD) ? `Requires ${BD[BD[k].req].name}.` : 'Requires a Construction Yard.', '#ffd23f');
      else { h.lines[0] = { item: k, prog: 0 }; sfx.select(); }
    }
    UNIT_ORDER.forEach((k, j) => {
      if (!inRect(mx, my, SX1, IY + j * IH, IW, IH - 2)) return;
      const line = lineOf(k), p = h.lines[line];
      if (right) {
        if (h.q[k] > 0) h.q[k]--;
        else if (p && p.item === k) { h.cr += UD[k].cost * p.prog; h.lines[line] = null; }
        sfx.blip();
      } else if (!unitAvail(0, k)) msg(`Requires ${BD[UD[k].from].name}.`, '#ffd23f');
      else if (h.q[k] < 9) { h.q[k]++; sfx.select(); }
    });
  }

  function worldMouse(): [number, number] {
    return [input.mouse.x + vx, input.mouse.y + vy];
  }
  function unitAt(wx: number, wy: number, o: number | -1): Unit | null {
    let best: Unit | null = null, bd = 10;
    for (const u of units.values()) {
      if (o >= 0 && u.o !== o) continue;
      if (u.o === 1 && !seen[tileOf(u)]) continue;
      const d = Math.hypot(u.x - wx, u.y - wy);
      if (d < bd) { bd = d; best = u; }
    }
    return best;
  }
  function bldAt(wx: number, wy: number): Bld | null {
    const tx = Math.floor(wx / T), ty = Math.floor(wy / T);
    if (tx < 0 || ty < 0 || tx >= MW || ty >= MH) return null;
    const i = ty * MW + tx;
    if (!shroud[i]) return null;
    const id = bgrid[i];
    return id ? blds.get(id)! : null;
  }
  function command(wx: number, wy: number): void {
    const us = sel.map((id) => units.get(id)).filter((u): u is Unit => !!u && u.o === 0);
    if (!us.length) return;
    const tx = clamp(Math.floor(wx / T), 0, MW - 1), ty = clamp(Math.floor(wy / T), 0, MH - 1), ti = ty * MW + tx;
    const enemy: Unit | Bld | null = unitAt(wx, wy, 1) ?? (() => { const b = bldAt(wx, wy); return b && b.o === 1 ? b : null; })();
    const ownB = bldAt(wx, wy);
    if (enemy) marks.push({ x: wx, y: wy, ttl: 20, c: '#ff4040' });
    else marks.push({ x: wx, y: wy, ttl: 20, c: '#40ff60' });
    sfx.tone(enemy ? 330 : 660, 0.06, 'square', 0.1);
    const movers: Unit[] = [];
    for (const u of us) {
      if (u.k === HARV) {
        if (ownB && ownB.o === 0 && ownB.k === REF) { toRefinery(u); u.ord = 0; continue; }
        if (crys[ti] > 0) { setPath(u, ti); u.ord = 0; u.hs = 1; continue; }
        movers.push(u);
        continue;
      }
      if (enemy) {
        u.tgt = enemy.id;
        u.ord = 2;
        u.am = -1;
        u.rp = 0;
        continue;
      }
      movers.push(u);
    }
    movers.sort((a, b) => Math.hypot(a.x - wx, a.y - wy) - Math.hypot(b.x - wx, b.y - wy));
    const used = new Set<number>();
    let oi = 0;
    for (const u of movers) {
      let goal = ti;
      while (oi < OFFS.length) {
        const [dx, dy] = OFFS[oi++];
        const x = tx + dx, y = ty + dy;
        if (x < 0 || y < 0 || x >= MW || y >= MH) continue;
        const i = y * MW + x;
        if (!passable(i) || used.has(i)) continue;
        if (occ[i] && !movers.some((m2) => m2.id === occ[i]) && stillUnit(occ[i])) continue;
        goal = i;
        break;
      }
      used.add(goal);
      u.tgt = 0;
      u.am = -1;
      u.ord = 1;
      setPath(u, goal);
    }
  }
  function finishSelect(x0: number, y0: number, x1: number, y1: number): void {
    const add = input.down('ShiftLeft') || input.down('ShiftRight');
    if (!add) { sel = []; selB = 0; }
    if (Math.abs(x1 - x0) < 5 && Math.abs(y1 - y0) < 5) {
      const u = unitAt(x1, y1, -1);
      if (u) {
        if (u.o === 0) {
          if (sel.includes(u.id)) sel = sel.filter((i) => i !== u.id); else sel.push(u.id);
          sfx.tone(880, 0.04, 'square', 0.08);
        } else { sel = []; selB = u.id; }
        return;
      }
      const b = bldAt(x1, y1);
      if (b) { sel = []; selB = b.id; sfx.tone(700, 0.04, 'square', 0.08); }
      return;
    }
    const lx = Math.min(x0, x1), hx = Math.max(x0, x1), ly = Math.min(y0, y1), hy = Math.max(y0, y1);
    for (const u of units.values()) {
      if (u.o === 0 && u.x >= lx && u.x <= hx && u.y >= ly && u.y <= hy && !sel.includes(u.id)) sel.push(u.id);
    }
    if (sel.length) sfx.tone(880, 0.04, 'square', 0.08);
  }

  function handleInput(): void {
    const m = input.mouse;
    const sp = 8;
    if (input.down('ArrowLeft')) vx -= sp;
    if (input.down('ArrowRight')) vx += sp;
    if (input.down('ArrowUp')) vy -= sp;
    if (input.down('ArrowDown')) vy += sp;
    if (m.inside && !drag && !radarDrag) {
      if (m.x <= 2) vx -= sp;
      if (m.x >= 637) vx += sp;
      if (m.y <= 2) vy -= sp;
      if (m.y >= 477) vy += sp;
    }
    vx = clamp(vx, 0, MAXVX);
    vy = clamp(vy, 0, MAXVY);
    const click = input.clicked(), rclick = input.rightClicked();
    const inMap = m.x < VW;
    if (m.x >= SBX) {
      if (click && inRect(m.x, m.y, RX, RY, 128, 128)) radarDrag = true;
      else if (click) sidebarClick(m.x, m.y, false);
      if (rclick) {
        if (inRect(m.x, m.y, RX, RY, 128, 128) && sel.length) command((m.x - RX) / 2 * T, (m.y - RY) / 2 * T);
        else sidebarClick(m.x, m.y, true);
      }
    }
    if (radarDrag) {
      if (!m.down) radarDrag = false;
      else {
        vx = clamp(((m.x - RX) / 2) * T - VW / 2, 0, MAXVX);
        vy = clamp(((m.y - RY) / 2) * T - VH / 2, 0, MAXVY);
      }
    }
    const [wx, wy] = worldMouse();
    if (placing >= 0) {
      if (houses[0].ready !== placing) placing = -1;
      else if (click && inMap) {
        const [w, h] = BSZ[placing];
        const x = Math.floor(wx / T - w / 2 + 0.5), y = Math.floor(wy / T - h / 2 + 0.5);
        if (canPlace(0, placing, x, y)) {
          placeBld(0, placing, x, y);
          houses[0].ready = -1;
          placing = -1;
          sfx.tone(220, 0.2, 'square', 0.15, 440);
        } else {
          msg('Cannot build there: needs clear rock next to your base.', '#ffd23f', 2);
          sfx.tone(120, 0.1, 'square', 0.1);
        }
      }
      if (rclick) placing = -1;
      return;
    }
    if (click && inMap) drag = { x: wx, y: wy };
    if (drag && (!m.down || input.mouseReleased())) {
      finishSelect(drag.x, drag.y, wx, wy);
      drag = null;
    }
    if (rclick && inMap) command(wx, wy);
  }

  // ---------- update ----------
  function update(dt: number): void {
    time += dt;
    handleInput();
    updProd(0, dt);
    updProd(1, dt);
    for (const u of units.values()) updUnit(u, dt);
    for (const b of blds.values()) updBld(b, dt);
    updShots();
    if (frame % 60 === 7) aiThink();
    if (frame % 10 === 0) reveal();
    if (frame % 60 === 30 && fieldTiles.length) {
      for (let k = 0; k < 6; k++) {
        const i = fieldTiles[Math.floor(rnd() * fieldTiles.length)];
        if (crys[i] < cmax[i] && !bgrid[i]) {
          crys[i] = Math.min(cmax[i], crys[i] + 20);
          dirty.add(i);
        }
      }
    }
    if (frame % 12 === 0) {
      for (const b of blds.values()) {
        if (b.hp < BD[b.k].hp * 0.5) {
          const [cx, cy] = entCenter(b);
          fx.push({ x: cx + (rnd() - 0.5) * 12, y: cy - 4, vx: 0.1, vy: -0.4, life: 50, max: 50, kind: 1, size: 3 });
          if (b.hp < BD[b.k].hp * 0.25 && rnd() < 0.5) fx.push({ x: cx + (rnd() - 0.5) * 12, y: cy, vx: 0, vy: -0.3, life: 14, max: 14, kind: 4, size: 3 });
        }
      }
    }
    for (const f of fx) {
      f.x += f.vx;
      f.y += f.vy;
      f.life--;
    }
    fx = fx.filter((f) => f.life > 0);
    for (const mk2 of marks) mk2.ttl--;
    while (marks.length && marks[0].ttl <= 0) marks.shift();
    for (const m2 of msgs) m2.ttl -= dt;
    while (msgs.length && msgs[0].ttl <= 0) msgs.shift();
    if (frame % 30 === 0) {
      let eB = 0, pAlive = 0;
      for (const b of blds.values()) { if (b.o === 1) eB++; else pAlive++; }
      for (const u of units.values()) if (u.o === 0) pAlive++;
      if (!eB || !pAlive) {
        won = eB === 0;
        mode = 'end';
        endTimer = 2.5;
        if (won) {
          sfx.win();
          if (mission + 2 > unlocked) {
            unlocked = Math.min(3, mission + 2);
            void host.store.set('unlocked', unlocked);
          }
        } else sfx.lose();
      }
      const [ps, pd] = power(0);
      host.setStatus(`Mission ${mission + 1}  Credits ${Math.floor(houses[0].cr)}  Power ${ps}/${pd}  Units ${[...units.values()].filter((u) => u.o === 0).length}  Kills ${houses[0].kills + houses[0].bkills}`);
    }
  }

  // ---------- drawing ----------
  function drawMenu(g: CanvasRenderingContext2D): void {
    const grd = g.createLinearGradient(0, 0, 0, 480);
    grd.addColorStop(0, '#f0a040');
    grd.addColorStop(0.45, '#c86a28');
    grd.addColorStop(0.46, '#d4a45c');
    grd.addColorStop(1, '#8a5a2a');
    g.fillStyle = grd;
    g.fillRect(0, 0, 640, 480);
    for (let k = 0; k < 6; k++) {
      g.fillStyle = `rgba(120,70,30,${0.15 + k * 0.05})`;
      g.beginPath();
      g.ellipse(100 + k * 110, 230 + (k % 2) * 30, 160, 30, 0, 0, Math.PI * 2);
      g.fill();
    }
    text(g, 'SAND COMMAND', 320, 40, { size: 24, color: '#ffe8a0', align: 'center', shadow: '#5a2a08' });
    text(g, `${HOUSE_NAME[0]} vs ${HOUSE_NAME[1]}`, 320, 78, { color: '#fff', align: 'center', shadow: '#000' });
    text(g, 'Harvest crystal. Build a base. Destroy the enemy.', 320, 96, { color: '#3a1a04', align: 'center' });
    MISSIONS.forEach((mm, k) => {
      const x = 40, y = 130 + k * 100, w = 560, h = 86;
      const locked = k + 1 > unlocked;
      const hov = inRect(input.mouse.x, input.mouse.y, x, y, w, h) && !locked;
      bevel(g, x, y, w, h, locked ? '#5a4a3a' : hov ? '#8a6a3a' : '#6a5030', '#c8a060', '#2a1a08');
      text(g, `MISSION ${k + 1}: ${mm.name.toUpperCase()}`, x + 14, y + 12, { size: 16, color: locked ? '#998' : '#ffe8a0', shadow: '#000' });
      if (locked) text(g, 'LOCKED - win the previous mission', x + 14, y + 42, { color: '#bba' });
      else {
        const words = mm.desc.split(' ');
        let line = '', ly = y + 38;
        for (const w2 of words) {
          if ((line + w2).length > 64) { text(g, line, x + 14, ly, { color: '#fff' }); ly += 12; line = ''; }
          line += w2 + ' ';
        }
        text(g, line, x + 14, ly, { color: '#fff' });
        text(g, `Enemy strength: ${'*'.repeat(k + 1)}`, x + 14, y + 68, { color: '#ffb080' });
        text(g, `Press ${k + 1}`, x + w - 14, y + 68, { color: '#ffe8a0', align: 'right' });
      }
    });
  }

  function drawWorld(g: CanvasRenderingContext2D): void {
    for (const i of dirty) renderTile(i);
    dirty.clear();
    g.drawImage(terC, vx, vy, VW, VH, 0, 0, VW, VH);
    g.save();
    g.beginPath();
    g.rect(0, 0, VW, VH);
    g.clip();
    g.translate(-vx, -vy);
    // buildings
    for (const b of blds.values()) {
      const [w, h] = BSZ[b.k];
      const px = b.x * T, py = b.y * T;
      if (px + w * T < vx || py + h * T < vy || px > vx + VW || py > vy + VH) continue;
      g.drawImage(art.bld[b.o][b.k], px, py);
      if (b.k === TURRET) {
        g.save();
        g.translate(px + 8, py + 8);
        g.rotate(b.ta);
        g.drawImage(art.turret[b.o], -5, -4);
        g.restore();
      }
      if (selB === b.id) {
        strokeRect(g, px, py, w * T, h * T, '#fff');
        hpBar(g, px, py - 4, w * T, b.hp / BD[b.k].hp);
      }
    }
    // units
    for (const u of units.values()) {
      if (u.x < vx - 16 || u.y < vy - 16 || u.x > vx + VW + 16 || u.y > vy + VH + 16) continue;
      if (u.o === 1 && !seen[tileOf(u)]) continue;
      g.save();
      g.translate(Math.round(u.x), Math.round(u.y));
      g.rotate(u.a);
      g.drawImage(art.unit[u.o][u.k], -8, -8);
      if (u.k === HARV && u.cargo > 0) {
        rect(g, -6, -3, Math.ceil((u.cargo / CARGO) * 7), 6, '#d070ff');
      }
      g.restore();
      if (u.k === TANK) {
        g.save();
        g.translate(Math.round(u.x), Math.round(u.y));
        g.rotate(u.ta);
        g.drawImage(art.turret[u.o], -5, -4);
        g.restore();
      }
      const selected = sel.includes(u.id) || selB === u.id;
      if (selected) {
        const c = '#fff';
        rect(g, u.x - 8, u.y - 8, 3, 1, c); rect(g, u.x - 8, u.y - 8, 1, 3, c);
        rect(g, u.x + 5, u.y - 8, 3, 1, c); rect(g, u.x + 7, u.y - 8, 1, 3, c);
        rect(g, u.x - 8, u.y + 7, 3, 1, c); rect(g, u.x - 8, u.y + 5, 1, 3, c);
        rect(g, u.x + 5, u.y + 7, 3, 1, c); rect(g, u.x + 7, u.y + 5, 1, 3, c);
      }
      if (selected || u.hp < UD[u.k].hp) hpBar(g, u.x - 7, u.y - 11, 14, u.hp / UD[u.k].hp);
    }
    for (const s of shots) {
      if (s.shell) { rect(g, s.x - 1, s.y - 1, 3, 3, '#ffb040'); rect(g, s.x, s.y, 1, 1, '#fff'); }
      else rect(g, s.x, s.y, 2, 2, '#ffff80');
    }
    for (const f of fx) {
      const t = f.life / f.max;
      if (f.kind === 0) {
        g.fillStyle = `rgba(255,${Math.floor(120 + 120 * t)},40,${t})`;
        g.beginPath();
        g.arc(f.x, f.y, f.size * (1.3 - t * 0.6), 0, Math.PI * 2);
        g.fill();
      } else if (f.kind === 1) {
        g.fillStyle = `rgba(60,55,50,${t * 0.6})`;
        g.fillRect(f.x - f.size / 2, f.y - f.size / 2, f.size * (2 - t), f.size * (2 - t));
      } else if (f.kind === 2) {
        g.fillStyle = `rgba(210,170,100,${t * 0.8})`;
        g.fillRect(f.x - 1, f.y - 1, f.size * (2 - t), f.size * (2 - t));
      } else if (f.kind === 3) {
        rect(g, f.x - f.size / 2, f.y - f.size / 2, f.size, f.size, '#fff6a0');
      } else {
        rect(g, f.x - 1, f.y - 2, 3, 4, t > 0.5 ? '#ffd23f' : '#ff6020');
      }
    }
    for (const mk2 of marks) {
      const s = mk2.ttl / 3;
      g.fillStyle = mk2.c;
      g.fillRect(mk2.x - s, mk2.y, s * 2 + 1, 1);
      g.fillRect(mk2.x, mk2.y - s, 1, s * 2 + 1);
    }
    // shroud
    const x0 = Math.floor(vx / T), y0 = Math.floor(vy / T);
    for (let y = y0; y <= Math.min(MH - 1, y0 + VH / T); y++) for (let x = x0; x <= Math.min(MW - 1, x0 + VW / T); x++) {
      const i = y * MW + x;
      if (!shroud[i]) { rect(g, x * T, y * T, T, T, '#000'); continue; }
      let m = 0;
      if (y > 0 && !shroud[i - MW]) m |= 1;
      if (x < MW - 1 && !shroud[i + 1]) m |= 2;
      if (y < MH - 1 && !shroud[i + MW]) m |= 4;
      if (x > 0 && !shroud[i - 1]) m |= 8;
      if (m) g.drawImage(art.shroud[m], x * T, y * T);
    }
    // placement ghost
    const [wx, wy] = worldMouse();
    if (placing >= 0 && input.mouse.x < VW) {
      const [w, h] = BSZ[placing];
      const x = Math.floor(wx / T - w / 2 + 0.5), y = Math.floor(wy / T - h / 2 + 0.5);
      const ok = canPlace(0, placing, x, y);
      g.globalAlpha = 0.6;
      g.drawImage(art.bld[0][placing], x * T, y * T);
      g.globalAlpha = 1;
      for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) {
        const i = yy * MW + xx;
        const good = xx >= 0 && yy >= 0 && xx < MW && yy < MH && ter[i] === ROCK && !bgrid[i] && !occ[i] && shroud[i];
        g.fillStyle = good && ok ? 'rgba(60,255,80,0.35)' : 'rgba(255,40,40,0.45)';
        g.fillRect(xx * T, yy * T, T, T);
      }
    }
    if (drag) {
      const lx = Math.min(drag.x, wx), ly = Math.min(drag.y, wy);
      const w = Math.abs(wx - drag.x), h = Math.abs(wy - drag.y);
      if (w > 4 || h > 4) strokeRect(g, lx, ly, w, h, '#fff');
    }
    g.restore();
    // hover hint
    if (sel.length && input.mouse.x < VW && placing < 0) {
      const en = unitAt(wx, wy, 1) ?? (() => { const b = bldAt(wx, wy); return b && b.o === 1 ? b : null; })();
      if (en) {
        const mx = input.mouse.x, my = input.mouse.y;
        strokeRect(g, mx - 6, my - 6, 13, 13, '#ff4040');
        rect(g, mx, my - 9, 1, 19, '#ff4040');
        rect(g, mx - 9, my, 19, 1, '#ff4040');
      }
    }
    msgs.forEach((m2, k) => {
      text(g, m2.t, 6, 6 + k * 12, { color: m2.c, shadow: '#000' });
    });
  }

  function hpBar(g: CanvasRenderingContext2D, x: number, y: number, w: number, f: number): void {
    rect(g, x, y, w, 3, '#000');
    rect(g, x + 1, y + 1, Math.max(0, (w - 2) * f), 1, f > 0.5 ? '#40e040' : f > 0.25 ? '#e0d040' : '#e04040');
  }

  function drawRadar(g: CanvasRenderingContext2D): void {
    if (frame % 15 === 0) {
      const d = radImg.data;
      for (let i = 0; i < MN; i++) {
        let c: [number, number, number];
        if (!shroud[i]) c = [0, 0, 0];
        else if (bgrid[i]) c = blds.get(bgrid[i])!.o === 0 ? [90, 140, 255] : [255, 90, 60];
        else if (crys[i]) c = [190, 80, 210];
        else c = ter[i] === ROCK ? [130, 115, 98] : ter[i] === MOUNT ? [90, 76, 62] : ter[i] === DUNE ? [196, 150, 84] : [212, 164, 92];
        d[i * 4] = c[0]; d[i * 4 + 1] = c[1]; d[i * 4 + 2] = c[2]; d[i * 4 + 3] = 255;
      }
      for (const u of units.values()) {
        const t = tileOf(u);
        if (u.o === 1 && !seen[t]) continue;
        const c = u.o === 0 ? [160, 220, 255] : [255, 40, 40];
        d[t * 4] = c[0]; d[t * 4 + 1] = c[1]; d[t * 4 + 2] = c[2];
      }
      radG.putImageData(radImg, 0, 0);
    }
    rect(g, RX - 1, RY - 1, 130, 130, '#000');
    g.imageSmoothingEnabled = false;
    g.drawImage(radC, RX, RY, 128, 128);
    strokeRect(g, RX + (vx / T) * 2, RY + (vy / T) * 2, (VW / T) * 2, (VH / T) * 2, '#fff');
  }

  function drawSidebar(g: CanvasRenderingContext2D): void {
    const h = houses[0];
    rect(g, SBX, 0, 160, 480, '#3a2c1c');
    rect(g, SBX, 0, 2, 480, '#1a1208');
    bevel(g, 484, 2, 154, 18, '#2a1e10', '#1a1208', '#6a5030', true);
    text(g, 'CR', 490, 7, { color: '#c8a060' });
    text(g, `${Math.floor(h.cr)}`, 632, 7, { color: '#ffe080', align: 'right' });
    drawRadar(g);
    const [ps, pd] = power(0);
    text(g, 'PWR', 486, 158, { color: '#c8a060' });
    rect(g, 514, 157, 120, 10, '#000');
    const frac = pd ? Math.min(1, ps / pd) : 1;
    rect(g, 515, 158, Math.min(118, (ps / Math.max(ps, pd, 1)) * 118), 8, frac >= 1 ? '#40c040' : '#e04040');
    if (pd) rect(g, 515 + Math.min(117, (pd / Math.max(ps, pd, 1)) * 118), 156, 1, 12, '#fff');
    // structures
    for (let k = 1; k < 8; k++) {
      const x = SX0, y = IY + (k - 1) * IH;
      const avail = structAvail(0, k);
      const p = h.lines[0];
      const building = p && p.item === k;
      const ready = h.ready === k;
      const hov = inRect(input.mouse.x, input.mouse.y, x, y, IW, IH - 2);
      bevel(g, x, y, IW, IH - 2, ready ? '#3a6a30' : hov && avail ? '#6a5438' : '#574430', '#8a7050', '#20160a');
      g.globalAlpha = avail ? 1 : 0.35;
      g.drawImage(art.bicon[k], x + 2, y + 2);
      text(g, `${BD[k].cost}`, x + IW - 3, y + 4, { color: '#ffe080', align: 'right' });
      g.globalAlpha = 1;
      if (building) {
        rect(g, x + 2, y + 24, IW - 4, 7, '#000');
        rect(g, x + 3, y + 25, (IW - 6) * p!.prog, 5, '#e0b020');
        text(g, `${Math.floor(p!.prog * 100)}%`, x + IW - 3, y + 14, { color: '#fff', align: 'right' });
      } else if (ready) {
        text(g, (frame >> 4) & 1 ? 'PLACE' : 'READY', x + IW / 2, y + 24, { color: '#b0ff90', align: 'center' });
      } else text(g, BD[k].short, x + 3, y + 24, { color: avail ? '#fff' : '#887' });
      if (placing === k) strokeRect(g, x, y, IW, IH - 2, '#fff');
    }
    // units
    UNIT_ORDER.forEach((k, j) => {
      const x = SX1, y = IY + j * IH;
      const avail = unitAvail(0, k);
      const line = lineOf(k), p = h.lines[line];
      const hov = inRect(input.mouse.x, input.mouse.y, x, y, IW, IH - 2);
      bevel(g, x, y, IW, IH - 2, hov && avail ? '#6a5438' : '#574430', '#8a7050', '#20160a');
      g.globalAlpha = avail ? 1 : 0.35;
      g.drawImage(art.uicon[k], x + 2, y + 2);
      text(g, `${UD[k].cost}`, x + IW - 3, y + 4, { color: '#ffe080', align: 'right' });
      g.globalAlpha = 1;
      if (p && p.item === k) {
        rect(g, x + 2, y + 24, IW - 4, 7, '#000');
        rect(g, x + 3, y + 25, (IW - 6) * Math.min(1, p.prog), 5, '#e0b020');
      } else text(g, UD[k].name.slice(0, 9), x + 3, y + 24, { color: avail ? '#fff' : '#887' });
      if (h.q[k] > 0) text(g, `+${h.q[k]}`, x + IW - 3, y + 14, { color: '#9ef0a8', align: 'right' });
    });
    text(g, 'L:build R:cancel', SX1 + 1, IY + 4 * IH + 4, { color: '#a89070' });
    // selection info
    bevel(g, 484, 428, 154, 50, '#2a1e10', '#1a1208', '#6a5030', true);
    const sb = selB ? getEnt(selB) : undefined;
    if (sel.length === 1 || (sb && sel.length === 0)) {
      const e = sel.length === 1 ? units.get(sel[0]) : sb;
      if (e) {
        const name = isBld(e) ? BD[e.k].name : UD[e.k].name;
        text(g, name, 490, 434, { color: e.o === 0 ? '#8fb6ff' : '#ff9a80' });
        hpBar(g, 490, 448, 140, e.hp / maxHp(e));
        text(g, `HP ${Math.ceil(e.hp)}/${maxHp(e)}`, 490, 456, { color: '#ccc' });
        if (!isBld(e) && e.k === HARV) text(g, `Load ${Math.floor((e.cargo / CARGO) * 100)}%`, 490, 466, { color: '#d070ff' });
        else if (isBld(e) && e.k === YARD) text(g, `Storage ${storage(e.o)}`, 490, 466, { color: '#ccc' });
      }
    } else if (sel.length > 1) {
      text(g, `${sel.length} units selected`, 490, 434, { color: '#8fb6ff' });
      text(g, 'Right click to order', 490, 450, { color: '#ccc' });
    } else {
      text(g, HOUSE_NAME[0], 490, 434, { color: HOUSE_COL[0] });
      text(g, `Kills ${houses[0].kills + houses[0].bkills}`, 490, 448, { color: '#ccc' });
      text(g, `Wave ${ai.wave}`, 490, 460, { color: '#ccc' });
    }
  }

  return {
    update(dt) {
      frame++;
      if (mode === 'menu') {
        for (let k = 0; k < 3; k++) {
          const hit = input.clicked() && inRect(input.mouse.x, input.mouse.y, 40, 130 + k * 100, 560, 86);
          if ((hit || input.pressed(`Digit${k + 1}`)) && k + 1 <= unlocked) { startMission(k); return; }
        }
        return;
      }
      if (mode === 'end') {
        endTimer -= dt;
        for (const f of fx) { f.x += f.vx; f.y += f.vy; f.life--; }
        fx = fx.filter((f) => f.life > 0);
        if (endTimer <= 0) {
          endTimer = 1e9;
          const h = houses[0];
          const score = Math.floor((won ? (mission + 1) * 1000 : 0) + h.kills * 25 + h.bkills * 100 + h.cr / 10);
          host.gameOver({
            score, won,
            message: won ? `Mission ${mission + 1} complete! ${mission < 2 ? `Mission ${mission + 2} unlocked.` : 'The desert is yours.'}`
              : `${HOUSE_NAME[0]} has fallen in mission ${mission + 1}.`,
          });
        }
        return;
      }
      update(dt);
    },
    draw(g) {
      g.imageSmoothingEnabled = false;
      if (mode === 'menu') { drawMenu(g); return; }
      drawWorld(g);
      drawSidebar(g);
      if (mode === 'end') {
        g.fillStyle = 'rgba(0,0,0,0.4)';
        g.fillRect(0, 200, VW, 60);
        text(g, won ? 'VICTORY' : 'DEFEAT', VW / 2, 220, { size: 24, color: won ? '#ffe080' : '#ff6060', align: 'center', shadow: '#000' });
      }
    },
    save() {
      if (mode !== 'play') return undefined;
      const cm: number[][] = [];
      for (let i = 0; i < MN; i++) if (cmax[i]) cm.push([i, cmax[i]]);
      let ts = '', ss = '';
      for (let i = 0; i < MN; i++) { ts += String.fromCharCode(48 + ter[i]); ss += String.fromCharCode(48 + shroud[i]); }
      const d: SaveData = {
        v: 1, mission, time, nextId, houses, ai, vx, vy,
        units: [...units.values()], blds: [...blds.values()], ter: ts, crys: Array.from(crys), cmax: cm, shroud: ss,
      };
      return d;
    },
  } satisfies Game;
};

export default createSand;
