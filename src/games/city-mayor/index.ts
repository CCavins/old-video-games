import type { Game, GameFactory } from '../../shared/types';
import { bevel, inRect, rect, strokeRect, text } from '../../shared/draw';
import { clamp, rng } from '../../shared/util';
import { buildArt, mk, TS, type Cv } from './art';

const W = 96, H = 96, N = W * H;
const MAPX = 104, MAPY = 16, VW = 536, VH = 448;
const MAXVX = W * TS - VW, MAXVY = H * TS - VH;

// terrain
const LAND = 0, WATER = 1, TREE = 2, RUBBLE = 3, RAD = 4;
// network bits
const ROAD = 1, RAIL = 2, WIRE = 4;
// building types
const ZR = 0, ZC = 1, ZI = 2, POL = 3, FIRE = 4, PARK = 5, COAL = 6, NUKE = 7, STAD = 8, PORT = 9, AIR = 10;
const BSIZE = [3, 3, 3, 3, 3, 1, 4, 4, 4, 4, 6];
const BNAME = ['Residential Zone', 'Commercial Zone', 'Industrial Zone', 'Police Station', 'Fire Station', 'Park',
  'Coal Power Plant', 'Nuclear Power Plant', 'Stadium', 'Seaport', 'Airport'];
const RPOP = [0, 80, 240, 560, 1200];
const JOBS = [0, 40, 120, 280, 600];
const CLASSES = ['Village', 'Town', 'City', 'Capital', 'Metropolis', 'Megalopolis'];
const CLASS_POP = [0, 2000, 10000, 50000, 100000, 500000];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTH_SEC = [Infinity, 10, 5, 2];
const SPEED_NAME = ['Paused', 'Slow', 'Normal', 'Fast'];

type RGB = [number, number, number];
const BCOL: RGB[] = [[60, 176, 67], [58, 123, 213], [224, 176, 32], [40, 60, 150], [190, 40, 30], [80, 170, 60],
  [90, 90, 90], [200, 200, 200], [150, 150, 150], [120, 110, 90], [110, 120, 100]];
const TCOL: RGB[] = [[154, 107, 60], [29, 72, 184], [31, 107, 42], [110, 100, 90], [200, 200, 60]];

type ToolKind = 'query' | 'doze' | 'road' | 'rail' | 'wire' | 'bld';
interface Tool { name: string; cost: number; kind: ToolKind; bt?: number }
const TOOLS: Tool[] = [
  { name: 'Query', cost: 0, kind: 'query' },
  { name: 'Bulldoze', cost: 1, kind: 'doze' },
  { name: 'Road', cost: 10, kind: 'road' },
  { name: 'Rail', cost: 20, kind: 'rail' },
  { name: 'Power Line', cost: 5, kind: 'wire' },
  { name: 'Park', cost: 10, kind: 'bld', bt: PARK },
  { name: 'Residential', cost: 100, kind: 'bld', bt: ZR },
  { name: 'Commercial', cost: 100, kind: 'bld', bt: ZC },
  { name: 'Industrial', cost: 100, kind: 'bld', bt: ZI },
  { name: 'Police', cost: 500, kind: 'bld', bt: POL },
  { name: 'Fire Dept', cost: 500, kind: 'bld', bt: FIRE },
  { name: 'Stadium', cost: 3000, kind: 'bld', bt: STAD },
  { name: 'Coal Plant', cost: 3000, kind: 'bld', bt: COAL },
  { name: 'Nuclear', cost: 5000, kind: 'bld', bt: NUKE },
  { name: 'Seaport', cost: 3000, kind: 'bld', bt: PORT },
  { name: 'Airport', cost: 10000, kind: 'bld', bt: AIR },
];
const BCOST: number[] = [];
for (const t of TOOLS) if (t.bt !== undefined) BCOST[t.bt] = t.cost;

const OVERLAYS = ['None', 'Power', 'Pollution', 'Crime', 'Land Value', 'Traffic', 'Police', 'Fire Cover'];
const DISASTERS = ['Fire', 'Flood', 'Tornado', 'Meltdown', 'Random: '];

interface Bld { id: number; t: number; x: number; y: number; lvl: number; v: number; pw: boolean; acc: boolean }
interface Tornado { x: number; y: number; a: number; life: number; last: number }
interface Settings {
  seed: number; funds: number; year: number; month: number; tax: number;
  fr: number; fp: number; ff: number; speed: number; dis: boolean; ab: boolean;
  rD: number; cD: number; iD: number; bk: number; cls: number; vx: number; vy: number;
  tornado: Tornado | null;
}
interface SaveData {
  v: 1; s: Settings; ter: string; net: string; b: number[][]; fires: number[][]; floods: number[][]; bud?: Budget;
}
interface Budget { taxes: number; road: number; police: number; fire: number; yearEnd: boolean; prev: number }

const enc = (a: Uint8Array): string => {
  let s = '';
  for (let i = 0; i < a.length; i++) s += String.fromCharCode(48 + a[i]);
  return s;
};
const dec = (s: string, a: Uint8Array): void => {
  for (let i = 0; i < a.length; i++) a[i] = (s.charCodeAt(i) || 48) - 48;
};
const money = (n: number): string => (n < 0 ? '-$' : '$') + Math.abs(Math.round(n)).toLocaleString('en-US');

function blur(src: Float32Array, rad: number): Float32Array {
  const tmp = new Float32Array(N), out = new Float32Array(N);
  const k = 1 / (rad * 2 + 1);
  for (let y = 0; y < H; y++) {
    let s = 0;
    for (let x = -rad; x <= rad; x++) s += src[y * W + clamp(x, 0, W - 1)];
    for (let x = 0; x < W; x++) {
      tmp[y * W + x] = s * k;
      s += src[y * W + Math.min(W - 1, x + rad + 1)] - src[y * W + Math.max(0, x - rad)];
    }
  }
  for (let x = 0; x < W; x++) {
    let s = 0;
    for (let y = -rad; y <= rad; y++) s += tmp[clamp(y, 0, H - 1) * W + x];
    for (let y = 0; y < H; y++) {
      out[y * W + x] = s * k;
      s += tmp[Math.min(H - 1, y + rad + 1) * W + x] - tmp[Math.max(0, y - rad) * W + x];
    }
  }
  return out;
}

const createCity: GameFactory = (host, saved) => {
  const { input, sfx } = host;
  const art = buildArt();
  const rnd = Math.random;

  const ter = new Uint8Array(N), net = new Uint8Array(N), bmap = new Int32Array(N);
  const fire = new Uint8Array(N), flood = new Uint8Array(N), powered = new Uint8Array(N);
  const traffic = new Uint8Array(N), pollution = new Uint8Array(N), crime = new Uint8Array(N);
  const landv = new Uint8Array(N), polCov = new Uint8Array(N), fireCov = new Uint8Array(N);
  const blds = new Map<number, Bld>();
  let nextId = 1;
  let fires: number[] = [], floods: number[] = [];

  const S: Settings = {
    seed: Math.floor(Math.random() * 1e9), funds: 20000, year: 1900, month: 0, tax: 7,
    fr: 100, fp: 100, ff: 100, speed: 2, dis: true, ab: false, rD: 0.6, cD: 0.4, iD: 0.5, bk: 0, cls: 0,
    vx: (W * TS - VW) / 2, vy: (H * TS - VH) / 2, tornado: null,
  };

  // census
  let resPop = 0, comPop = 0, indPop = 0, pop = 0, cenX = W / 2, cenY = H / 2;
  let powerCap = 0, powerUsed = 0, brownout = false;
  const cnt = new Array(11).fill(0) as number[];
  let unpowered = 0, noAccess = 0, emptyZ = [0, 0, 0], avgPol = 0, avgCrime = 0, avgLV = 0, avgTraffic = 0;

  // ui state
  let tool = 2, overlay = 0, frame = 0;
  let menu = -1; // 0 disasters, 1 overlay
  let budget: Budget | null = null;
  let query: string[] | null = null;
  let dragLast = -1, panX = -1, panY = -1, miniDrag = false;
  let phase = 0, phaseAcc = 0, over = false, prevSpeed = 2;
  let msgCur: { t: string; c: string; ttl: number; loc: number } | null = null;
  const msgQ: { t: string; c: string; loc: number }[] = [];
  const msgSeen = new Map<string, number>();

  const [mapC, mapG] = mk(W * TS, H * TS);
  const [ovC, ovG] = mk(W, H);
  const [miniC, miniG] = mk(W, H);
  const ovImg = ovG.createImageData(W, H), miniImg = miniG.createImageData(W, H);
  const dirty = new Set<number>();

  // BFS scratch
  const vis = new Int32Array(N), par = new Int32Array(N), dep = new Int16Array(N), q = new Int32Array(N);
  let gen = 1;

  function msg(t: string, c = '#fff', loc = -1, force = false): void {
    const stamp = S.year * 12 + S.month;
    const last = msgSeen.get(t);
    if (!force && last !== undefined && stamp - last < 6) return;
    msgSeen.set(t, stamp);
    if (msgQ.length > 6) msgQ.shift();
    msgQ.push({ t, c, loc });
  }

  // ---------- map helpers ----------
  function touch(i: number): void {
    dirty.add(i);
    const x = i % W;
    if (x > 0) dirty.add(i - 1);
    if (x < W - 1) dirty.add(i + 1);
    if (i >= W) dirty.add(i - W);
    if (i < N - W) dirty.add(i + W);
  }
  function touchBld(b: Bld): void {
    const s = BSIZE[b.t];
    for (let y = b.y; y < b.y + s; y++) for (let x = b.x; x < b.x + s; x++) touch(y * W + x);
  }
  function nbMask(x: number, y: number, test: (j: number) => boolean, oob: boolean): number {
    let m = 0;
    if (y > 0 ? test((y - 1) * W + x) : oob) m |= 1;
    if (x < W - 1 ? test(y * W + x + 1) : oob) m |= 2;
    if (y < H - 1 ? test((y + 1) * W + x) : oob) m |= 4;
    if (x > 0 ? test(y * W + x - 1) : oob) m |= 8;
    return m;
  }
  function bldImg(b: Bld): Cv {
    return b.t < 3 ? art.zone[b.t][b.lvl][b.v] : art.special[b.t];
  }
  function renderTile(i: number): void {
    const x = i % W, y = (i / W) | 0, px = x * TS, py = y * TS;
    const id = bmap[i];
    if (id) {
      const b = blds.get(id)!;
      mapG.drawImage(bldImg(b), (x - b.x) * TS, (y - b.y) * TS, TS, TS, px, py, TS, TS);
      return;
    }
    const t = ter[i];
    let base: Cv;
    if (t === WATER) base = art.water[nbMask(x, y, (j) => ter[j] !== WATER, false)];
    else if (t === TREE) base = art.tree[Math.min(3, Math.max(0, nbMask(x, y, (j) => ter[j] === TREE, true) === 15 ? 3 : ((x * 7 + y * 3) % 3)))];
    else if (t === RUBBLE) base = art.rubble[(x + y) & 1];
    else if (t === RAD) base = art.rad;
    else base = art.land[(x * 13 + y * 7) & 3];
    mapG.drawImage(base, px, py);
    const n = net[i];
    if (n) {
      if (t === WATER && n & (ROAD | RAIL)) mapG.drawImage(art.deck, px, py);
      if (n & RAIL) mapG.drawImage(art.rail[nbMask(x, y, (j) => (net[j] & RAIL) > 0, false)], px, py);
      if (n & ROAD) mapG.drawImage(art.road[nbMask(x, y, (j) => (net[j] & ROAD) > 0, false)], px, py);
      if (n & WIRE) mapG.drawImage(art.wire[nbMask(x, y, (j) => (net[j] & WIRE) > 0 || bmap[j] > 0, false)], px, py);
    }
  }
  function renderAll(): void {
    for (let i = 0; i < N; i++) renderTile(i);
    dirty.clear();
  }

  // ---------- terrain ----------
  function genTerrain(seed: number): void {
    const R = rng(seed);
    ter.fill(LAND);
    const noise = (cell: number): Float32Array => {
      const gw = Math.ceil(W / cell) + 2;
      const grid = new Float32Array(gw * gw).map(() => R());
      const out = new Float32Array(N);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const fx = x / cell, fy = y / cell, ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy;
        const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
        const a = grid[iy * gw + ix], b = grid[iy * gw + ix + 1], c = grid[(iy + 1) * gw + ix], d = grid[(iy + 1) * gw + ix + 1];
        out[y * W + x] = (a + (b - a) * sx) * (1 - sy) + (c + (d - c) * sx) * sy;
      }
      return out;
    };
    const n1 = noise(12), n2 = noise(5);
    const brush = (cx: number, cy: number, rad: number) => {
      for (let y = Math.floor(cy - rad); y <= cy + rad; y++) for (let x = Math.floor(cx - rad); x <= cx + rad; x++) {
        if (x >= 0 && y >= 0 && x < W && y < H && (x - cx) ** 2 + (y - cy) ** 2 <= rad * rad) ter[y * W + x] = WATER;
      }
    };
    if (R() < 0.6) {
      const side = Math.floor(R() * 4);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const d = [y, W - 1 - x, H - 1 - y, x][side];
        if (d < 4 + n1[y * W + x] * 10) ter[y * W + x] = WATER;
      }
    }
    const rivers = 1 + Math.floor(R() * 2);
    for (let k = 0; k < rivers; k++) {
      const vertical = R() < 0.5;
      let p = 15 + R() * (W - 30), drift = 0;
      const width = 1 + R() * 1.2;
      for (let s = 0; s < W; s++) {
        drift = clamp(drift + (R() - 0.5) * 0.6, -1, 1);
        p = clamp(p + drift, 3, W - 4);
        if (vertical) brush(p, s, width); else brush(s, p, width);
      }
    }
    const lakes = 1 + Math.floor(R() * 3);
    for (let k = 0; k < lakes; k++) {
      const cx = 10 + R() * (W - 20), cy = 10 + R() * (H - 20);
      for (let j = 0; j < 6; j++) brush(cx + (R() - 0.5) * 6, cy + (R() - 0.5) * 6, 1.5 + R() * 2.5);
    }
    for (let i = 0; i < N; i++) {
      if (ter[i] !== LAND) continue;
      const v = n1[i] * 0.55 + n2[i] * 0.45;
      if (v > 0.6 || R() < 0.02) ter[i] = TREE;
    }
    // remove single-tile land specks in water
    for (let i = 0; i < N; i++) {
      const x = i % W, y = (i / W) | 0;
      if (ter[i] !== WATER && nbMask(x, y, (j) => ter[j] === WATER, true) === 15) ter[i] = WATER;
    }
  }

  // ---------- buildings ----------
  function addBld(t: number, x: number, y: number, lvl = 0, v = Math.floor(rnd() * 2)): Bld {
    const b: Bld = { id: nextId++, t, x, y, lvl, v, pw: false, acc: true };
    blds.set(b.id, b);
    const s = BSIZE[t];
    for (let yy = y; yy < y + s; yy++) for (let xx = x; xx < x + s; xx++) {
      const i = yy * W + xx;
      bmap[i] = b.id;
      if (ter[i] !== WATER) ter[i] = LAND;
    }
    touchBld(b);
    return b;
  }
  function destroyBld(b: Bld, rubble: boolean): void {
    const s = BSIZE[b.t];
    for (let yy = b.y; yy < b.y + s; yy++) for (let xx = b.x; xx < b.x + s; xx++) {
      const i = yy * W + xx;
      bmap[i] = 0;
      ter[i] = rubble ? RUBBLE : LAND;
    }
    blds.delete(b.id);
    touchBld(b);
  }
  function setLevel(b: Bld, l: number): void {
    if (b.lvl === l) return;
    b.lvl = l;
    if (rnd() < 0.3) b.v = Math.floor(rnd() * 2);
    touchBld(b);
  }
  function canBuild(bt: number, x: number, y: number): boolean {
    const s = BSIZE[bt];
    if (x < 0 || y < 0 || x + s > W || y + s > H) return false;
    for (let yy = y; yy < y + s; yy++) for (let xx = x; xx < x + s; xx++) {
      const i = yy * W + xx;
      if (ter[i] === WATER || ter[i] === RAD || net[i] || bmap[i] || fire[i] || flood[i]) return false;
    }
    if (bt === PORT) {
      let wet = false;
      for (let k = -1; k <= s; k++) {
        for (const [xx, yy] of [[x + k, y - 1], [x + k, y + s], [x - 1, y + k], [x + s, y + k]]) {
          if (xx >= 0 && yy >= 0 && xx < W && yy < H && ter[yy * W + xx] === WATER) wet = true;
        }
      }
      if (!wet) return false;
    }
    return true;
  }
  function spend(c: number): boolean {
    if (S.funds < c) {
      msg('Insufficient funds!', '#ff6b6b', -1, true);
      sfx.tone(120, 0.12, 'square', 0.15);
      return false;
    }
    S.funds -= c;
    return true;
  }
  function placeBld(bt: number, x: number, y: number): void {
    if (!canBuild(bt, x, y)) {
      sfx.tone(150, 0.08, 'square', 0.12);
      return;
    }
    if (!spend(BCOST[bt])) return;
    addBld(bt, x, y);
    sfx.tone(bt < 3 ? 520 : 400, 0.08, 'square', 0.15, bt < 3 ? 700 : 600);
    if (bt === COAL || bt === NUKE) computePower();
  }
  function placeNet(i: number, bit: number): void {
    if (bmap[i] || ter[i] === RAD || fire[i] || flood[i]) return;
    if (net[i] & bit) return;
    const wet = ter[i] === WATER;
    if (wet && net[i]) return;
    const cost = bit === ROAD ? (wet ? 50 : 10) : bit === RAIL ? (wet ? 100 : 20) : wet ? 25 : 5;
    if (!spend(cost)) return;
    if (ter[i] === TREE || ter[i] === RUBBLE) ter[i] = LAND;
    net[i] |= bit;
    touch(i);
    sfx.tone(bit === WIRE ? 900 : 300, 0.03, 'square', 0.08);
  }
  function bulldoze(i: number): void {
    if (fire[i]) return;
    const id = bmap[i];
    if (id) {
      const b = blds.get(id)!;
      const s = BSIZE[b.t];
      if (!spend(s * s)) return;
      destroyBld(b, false);
      sfx.noise(0.2, 0.2, 800);
      if (b.t === COAL || b.t === NUKE) computePower();
    } else if (net[i]) {
      if (!spend(ter[i] === WATER ? 5 : 1)) return;
      net[i] = 0;
      touch(i);
      sfx.noise(0.06, 0.12, 1200);
    } else if (ter[i] === TREE || ter[i] === RUBBLE) {
      if (!spend(1)) return;
      ter[i] = LAND;
      touch(i);
      sfx.noise(0.06, 0.12, 1200);
    }
  }

  // ---------- simulation ----------
  function computePower(): void {
    powered.fill(0);
    let cap = 0, qt = 0, qh = 0;
    for (const b of blds.values()) {
      if (b.t !== COAL && b.t !== NUKE) continue;
      cap += b.t === COAL ? 700 : 2000;
      const s = BSIZE[b.t];
      for (let y = b.y; y < b.y + s; y++) for (let x = b.x; x < b.x + s; x++) {
        const i = y * W + x;
        powered[i] = 1;
        q[qt++] = i;
      }
    }
    let used = 0;
    brownout = false;
    const visit = (n: number) => {
      if (powered[n] || !((net[n] & WIRE) || bmap[n])) return;
      if (bmap[n]) {
        if (used >= cap) { brownout = true; return; }
        used++;
      }
      powered[n] = 1;
      q[qt++] = n;
    };
    while (qh < qt) {
      const i = q[qh++], x = i % W;
      if (x > 0) visit(i - 1);
      if (x < W - 1) visit(i + 1);
      if (i >= W) visit(i - W);
      if (i < N - W) visit(i + W);
    }
    powerCap = cap;
    powerUsed = used;
    for (const b of blds.values()) b.pw = powered[b.y * W + b.x] === 1;
  }

  function adjRoads(b: Bld): number[] {
    const s = BSIZE[b.t], out: number[] = [];
    for (let k = 0; k < s; k++) {
      for (const [x, y] of [[b.x + k, b.y - 1], [b.x + k, b.y + s], [b.x - 1, b.y + k], [b.x + s, b.y + k]]) {
        if (x >= 0 && y >= 0 && x < W && y < H && net[y * W + x] & (ROAD | RAIL)) out.push(y * W + x);
      }
    }
    return out;
  }
  function wants(src: number, dst: number): boolean {
    if (src === ZR) return dst === ZC || dst === ZI || dst === STAD;
    if (src === ZC) return dst === ZR || dst === AIR;
    return dst === ZR || dst === PORT;
  }
  function makeTrip(b: Bld, starts: number[]): boolean {
    gen++;
    let qh = 0, qt = 0;
    for (const s of starts) {
      if (vis[s] === gen) continue;
      vis[s] = gen;
      par[s] = -1;
      dep[s] = 0;
      q[qt++] = s;
    }
    const add = 6 + b.lvl * 5;
    while (qh < qt) {
      const i = q[qh++], x = i % W;
      for (let d = 0; d < 4; d++) {
        let n: number;
        if (d === 0) { if (x === 0) continue; n = i - 1; }
        else if (d === 1) { if (x === W - 1) continue; n = i + 1; }
        else if (d === 2) { if (i < W) continue; n = i - W; }
        else { if (i >= N - W) continue; n = i + W; }
        const id = bmap[n];
        if (id) {
          if (id !== b.id && wants(b.t, blds.get(id)!.t)) {
            let p = i;
            while (p >= 0) {
              traffic[p] = Math.min(255, traffic[p] + add);
              p = par[p];
            }
            return true;
          }
        } else if (net[n] & (ROAD | RAIL) && vis[n] !== gen && dep[i] < 45) {
          vis[n] = gen;
          par[n] = i;
          dep[n] = dep[i] + 1;
          q[qt++] = n;
        }
      }
    }
    return false;
  }

  function updateZone(b: Bld): void {
    if (b.t > ZI) return;
    const roads = adjRoads(b);
    let ok = roads.length > 0;
    if (ok && b.lvl > 0) ok = makeTrip(b, roads);
    b.acc = ok;
    const c = (b.y + 1) * W + b.x + 1;
    const lv = landv[c], pol = pollution[c], cr = crime[c];
    let score: number;
    if (b.t === ZR) score = S.rD + (lv - 90) / 180 - pol / 160 - cr / 220 - Math.max(0, b.lvl * 35 - lv) / 90;
    else if (b.t === ZC) score = S.cD + (lv - 90) / 260 - cr / 260 - Math.max(0, b.lvl * 30 - lv) / 120;
    else score = S.iD - Math.max(0, b.lvl - 2) * 0.05;
    if (!b.pw) score -= 1.5;
    if (!ok) score -= 1.5;
    score += (rnd() - 0.5) * 0.3;
    if (score > 0.05 && b.lvl < 4 && rnd() < 0.25 + score * 0.5) setLevel(b, b.lvl + 1);
    else if (score < -0.25 && b.lvl > 0 && rnd() < 0.35) setLevel(b, b.lvl - 1);
  }

  function computePollution(): void {
    const src = new Float32Array(N);
    for (const b of blds.values()) {
      let v = 0;
      if (b.t === ZI) v = b.lvl ? 30 + b.lvl * 35 : 0;
      else if (b.t === ZC) v = b.lvl * 6;
      else if (b.t === COAL) v = 255;
      else if (b.t === AIR) v = 90;
      else if (b.t === PORT) v = 70;
      if (!v) continue;
      const s = BSIZE[b.t];
      for (let y = b.y; y < b.y + s; y++) for (let x = b.x; x < b.x + s; x++) src[y * W + x] = v;
    }
    for (let i = 0; i < N; i++) {
      if (net[i] & ROAD) src[i] += traffic[i] * 0.45;
      if (ter[i] === TREE) src[i] -= 15;
      else if (ter[i] === RAD) src[i] += 120;
    }
    const out = blur(blur(src, 3), 2);
    let sum = 0;
    for (let i = 0; i < N; i++) {
      pollution[i] = clamp(out[i] * 1.8, 0, 255);
      sum += pollution[i];
    }
    avgPol = sum / N;
  }

  function stamp(arr: Uint8Array, b: Bld, strength: number, rad: number): void {
    const cx = b.x + BSIZE[b.t] / 2, cy = b.y + BSIZE[b.t] / 2;
    for (let y = Math.max(0, Math.floor(cy - rad)); y < Math.min(H, cy + rad); y++) {
      for (let x = Math.max(0, Math.floor(cx - rad)); x < Math.min(W, cx + rad); x++) {
        const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
        if (d >= rad) continue;
        const v = strength * (1 - (d / rad) * 0.7);
        const i = y * W + x;
        if (v > arr[i]) arr[i] = v;
      }
    }
  }

  function computeCrime(): void {
    polCov.fill(0);
    fireCov.fill(0);
    const dens = new Float32Array(N);
    for (const b of blds.values()) {
      if (b.t === POL) stamp(polCov, b, 255 * (b.pw ? 1 : 0.35) * (S.fp / 100), 14);
      else if (b.t === FIRE) stamp(fireCov, b, 255 * (b.pw ? 1 : 0.35) * (S.ff / 100), 14);
      else if (b.t === ZR || b.t === ZC || b.t === STAD) {
        const v = b.t === STAD ? 60 : b.lvl * (b.t === ZR ? 32 : 22);
        const s = BSIZE[b.t];
        for (let y = b.y; y < b.y + s; y++) for (let x = b.x; x < b.x + s; x++) dens[y * W + x] = v;
      }
    }
    const d2 = blur(dens, 4);
    let sum = 0, n = 0;
    for (let i = 0; i < N; i++) {
      if (d2[i] < 2) { crime[i] = 0; continue; }
      crime[i] = clamp(d2[i] * 1.6 + (110 - landv[i]) * 0.3 - polCov[i] * 0.9, 0, 255);
      sum += crime[i];
      n++;
    }
    avgCrime = n ? sum / n : 0;
  }

  function computeLandValue(): void {
    const nice = new Float32Array(N);
    for (let i = 0; i < N; i++) nice[i] = ter[i] === WATER ? 60 : ter[i] === TREE ? 30 : ter[i] === RAD ? -200 : 0;
    for (const b of blds.values()) if (b.t === PARK) nice[b.y * W + b.x] = 160;
    const nb = blur(blur(nice, 3), 2);
    let sum = 0, n = 0;
    for (let i = 0; i < N; i++) {
      if (ter[i] === WATER) { landv[i] = 0; continue; }
      const x = i % W, y = (i / W) | 0;
      const d = Math.hypot(x - cenX, y - cenY);
      const v = 30 + nb[i] * 1.3 + Math.max(0, 100 - d * 3) - pollution[i] * 0.7 - crime[i] * 0.4;
      landv[i] = clamp(v, 0, 255);
      if (bmap[i]) { sum += landv[i]; n++; }
    }
    avgLV = n ? sum / n : 60;
  }

  function census(): void {
    resPop = comPop = indPop = 0;
    cnt.fill(0);
    unpowered = noAccess = 0;
    emptyZ = [0, 0, 0];
    let sx = 0, sy = 0, sw = 0;
    for (const b of blds.values()) {
      cnt[b.t]++;
      if (b.t <= ZI) {
        const p = b.t === ZR ? RPOP[b.lvl] : JOBS[b.lvl];
        if (b.t === ZR) resPop += p; else if (b.t === ZC) comPop += p; else indPop += p;
        if (!b.pw) unpowered++;
        if (!b.acc) noAccess++;
        if (b.lvl === 0) emptyZ[b.t]++;
        sx += (b.x + 1.5) * (p + 1);
        sy += (b.y + 1.5) * (p + 1);
        sw += p + 1;
      }
    }
    if (sw) { cenX = sx / sw; cenY = sy / sw; }
    pop = resPop + comPop + indPop;
    let tsum = 0, tn = 0;
    for (let i = 0; i < N; i++) if (net[i] & ROAD) { tsum += traffic[i]; tn++; }
    avgTraffic = tn ? tsum / tn : 0;

    const R = resPop, C = comPop, I = indPop;
    const taxF = (S.tax - 7) * 0.07;
    let rD = ((C + I) * 1.5 + 300 - R) / (R + 300) - taxF - avgPol / 400 - avgCrime / 500;
    let cD = (R * 0.3 + 100 + cnt[AIR] * 400 - C) / (C + 150) - taxF;
    let iD = (R * 0.35 + 120 + cnt[PORT] * 400 - I) / (I + 150) - taxF;
    if (R > 20000 && !cnt[STAD]) rD = Math.min(rD, -0.3);
    if (C > 6000 && !cnt[AIR]) cD = Math.min(cD, -0.3);
    if (I > 6000 && !cnt[PORT]) iD = Math.min(iD, -0.3);
    S.rD = S.rD * 0.6 + clamp(rD, -1, 1) * 0.4;
    S.cD = S.cD * 0.6 + clamp(cD, -1, 1) * 0.4;
    S.iD = S.iD * 0.6 + clamp(iD, -1, 1) * 0.4;

    let cls = 0;
    while (cls < 5 && pop >= CLASS_POP[cls + 1]) cls++;
    if (cls > S.cls) {
      S.cls = cls;
      msg(`Population ${pop.toLocaleString('en-US')}: you are now a ${CLASSES[cls]}!`, '#7cf29a', -1, true);
      sfx.win();
    }
  }

  function advise(): void {
    const zones = cnt[ZR] + cnt[ZC] + cnt[ZI];
    const list: [string, string][] = [];
    if (zones && !cnt[COAL] && !cnt[NUKE]) list.push(['Residents need power! Build a power plant.', '#ffd23f']);
    else if (brownout) list.push(['Brownouts! Build another power plant.', '#ffd23f']);
    else if (unpowered) list.push([`${unpowered} zone${unpowered > 1 ? 's have' : ' has'} no power. Run power lines.`, '#ffd23f']);
    if (noAccess) list.push(['Zones need road access to grow.', '#ffd23f']);
    if (S.rD > 0.5 && emptyZ[ZR] < 2) list.push(['More residential zones needed.', '#9ef0a8']);
    if (S.cD > 0.5 && emptyZ[ZC] < 2 && resPop > 200) list.push(['More commercial zones needed.', '#8ec8ff']);
    if (S.iD > 0.5 && emptyZ[ZI] < 2) list.push(['More industrial zones needed.', '#ffe08a']);
    if (avgPol > 60) list.push(['Pollution is very high.', '#ff9f6b']);
    if (avgCrime > 70) list.push(['Crime is rampant. Build police stations.', '#ff6b6b']);
    if (pop > 1500 && !cnt[POL]) list.push(['Citizens demand a police station.', '#fff']);
    if (pop > 1500 && !cnt[FIRE]) list.push(['Citizens demand a fire department.', '#fff']);
    if (resPop > 20000 && !cnt[STAD]) list.push(['Residents demand a stadium.', '#9ef0a8']);
    if (comPop > 6000 && !cnt[AIR]) list.push(['Commerce requires an airport.', '#8ec8ff']);
    if (indPop > 6000 && !cnt[PORT]) list.push(['Industry requires a seaport.', '#ffe08a']);
    if (avgTraffic > 110) list.push(['Traffic is heavy. Build more roads or rail.', '#ff9f6b']);
    if (S.funds < 1000) list.push(['City funds are running low.', '#ff6b6b']);
    if (!zones && S.month % 3 === 0) list.push(['Zone land with R, C and I tools, then connect roads and power.', '#fff']);
    if (list.length) {
      const [t, c] = list[Math.floor(rnd() * list.length)];
      msg(t, c);
    }
  }

  // ---------- disasters ----------
  const flammable = (i: number) => ter[i] === TREE || bmap[i] > 0 || (net[i] & WIRE) > 0;
  function ignite(i: number, newList: number[]): void {
    if (fire[i] || ter[i] === WATER || flood[i]) return;
    const id = bmap[i];
    fire[i] = 25 + Math.floor(rnd() * 30);
    newList.push(i);
    if (id) {
      const b = blds.get(id)!;
      const s = BSIZE[b.t];
      destroyBld(b, true);
      if (b.t === COAL || b.t === NUKE) computePower();
      for (let y = b.y; y < b.y + s; y++) for (let x = b.x; x < b.x + s; x++) {
        const j = y * W + x;
        if (!fire[j]) { fire[j] = 20 + Math.floor(rnd() * 30); newList.push(j); }
      }
    }
  }
  function startFire(i: number): void {
    const list: number[] = [];
    ignite(i, list);
    fires.push(...list);
    if (list.length) {
      msg('Fire reported! (click here to view)', '#ff6b6b', i, true);
      sfx.noise(0.5, 0.25, 600);
    }
  }
  function updateFires(): void {
    if (!fires.length) return;
    const next: number[] = [], added: number[] = [];
    for (const i of fires) {
      if (!fire[i]) continue;
      const cov = fireCov[i];
      if (rnd() < (cov / 255) * 0.12) fire[i] = 1;
      fire[i]--;
      if (!fire[i]) {
        ter[i] = ter[i] === TREE ? LAND : RUBBLE;
        net[i] &= ~WIRE;
        touch(i);
        continue;
      }
      next.push(i);
      const x = i % W;
      const nbs = [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W];
      for (const n of nbs) {
        if (n < 0 || n >= N || fire[n] || !flammable(n)) continue;
        if (rnd() < 0.045 * (1 - cov / 300)) ignite(n, added);
      }
    }
    fires = next.concat(added);
  }
  function startFlood(): void {
    const shore: number[] = [];
    for (let i = 0; i < N; i++) {
      if (ter[i] !== WATER) continue;
      const x = i % W, y = (i / W) | 0;
      if (nbMask(x, y, (j) => ter[j] !== WATER, false)) shore.push(i);
    }
    if (!shore.length) return;
    const s = shore[Math.floor(rnd() * shore.length)];
    const x = s % W, y = (s / W) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (nx >= 0 && ny >= 0 && nx < W && ny < H) floodTile(ny * W + nx, 45);
    }
    msg('Flooding reported! (click here to view)', '#6bb8ff', s, true);
    sfx.noise(0.8, 0.2, 300);
  }
  function floodTile(i: number, t: number): void {
    if (ter[i] === WATER || flood[i]) return;
    flood[i] = t;
    floods.push(i);
    fire[i] = 0;
    const id = bmap[i];
    if (id) {
      const b = blds.get(id)!;
      destroyBld(b, true);
      if (b.t === COAL || b.t === NUKE) computePower();
    }
    if (net[i] & WIRE) { net[i] &= ~WIRE; touch(i); }
  }
  function updateFloods(): void {
    if (!floods.length) return;
    const next: number[] = [];
    for (const i of floods) {
      if (!flood[i]) continue;
      flood[i]--;
      if (flood[i] > 10 && rnd() < 0.22 && floods.length < 260) {
        const x = i % W, dirs = [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W];
        const n = dirs[Math.floor(rnd() * 4)];
        if (n >= 0 && n < N) {
          floodTile(n, flood[i] - 3);
          if (flood[n]) next.push(n);
        }
      }
      if (flood[i]) next.push(i); else touch(i);
    }
    floods = Array.from(new Set(next));
  }
  function startTornado(): void {
    const edge = Math.floor(rnd() * 4);
    const p = 10 + rnd() * (W - 20);
    const [x, y, a] = [[p, 1, Math.PI / 2], [W - 2, p, Math.PI], [p, H - 2, -Math.PI / 2], [1, p, 0]][edge];
    S.tornado = { x, y, a: a + (rnd() - 0.5), life: 900, last: -1 };
    msg('Tornado sighted! (click here to view)', '#ffd23f', Math.floor(y) * W + Math.floor(x), true);
    sfx.noise(1, 0.2, 400);
  }
  function wreck(i: number): void {
    const id = bmap[i];
    if (id) {
      const b = blds.get(id)!;
      destroyBld(b, true);
      if (b.t === COAL || b.t === NUKE) computePower();
      sfx.noise(0.25, 0.2, 900);
    } else if (ter[i] !== WATER && (net[i] || ter[i] === TREE)) {
      net[i] = 0;
      ter[i] = RUBBLE;
      touch(i);
    }
  }
  function meltdown(): void {
    const nukes = [...blds.values()].filter((b) => b.t === NUKE);
    if (!nukes.length) {
      msg('No nuclear plant to melt down.', '#aaa', -1, true);
      return;
    }
    const b = nukes[Math.floor(rnd() * nukes.length)];
    const cx = b.x + 2, cy = b.y + 2;
    destroyBld(b, true);
    for (let y = cy - 8; y <= cy + 8; y++) for (let x = cx - 8; x <= cx + 8; x++) {
      if (x < 0 || y < 0 || x >= W || y >= H) continue;
      const i = y * W + x, d = Math.hypot(x - cx, y - cy);
      if (ter[i] === WATER) continue;
      if (d < 5 && rnd() < 0.6) {
        if (bmap[i]) destroyBld(blds.get(bmap[i])!, true);
        ter[i] = RAD;
        net[i] = 0;
        fire[i] = 0;
        touch(i);
      } else if (d < 8 && rnd() < 0.08 && flammable(i)) startFire(i);
    }
    computePower();
    msg('NUCLEAR MELTDOWN! Radiation contaminates the area.', '#ff3b3b', cy * W + cx, true);
    sfx.boom();
  }
  function disaster(k: number): void {
    if (k === 0) {
      const list = [...blds.values()];
      if (list.length) {
        const b = list[Math.floor(rnd() * list.length)];
        startFire(b.y * W + b.x);
      } else {
        for (let t = 0; t < 200; t++) {
          const i = Math.floor(rnd() * N);
          if (ter[i] === TREE) { startFire(i); break; }
        }
      }
    } else if (k === 1) startFlood();
    else if (k === 2) startTornado();
    else if (k === 3) meltdown();
  }

  // ---------- budget ----------
  function computeBudget(yearEnd: boolean): Budget {
    let road = 0;
    for (let i = 0; i < N; i++) {
      const n = net[i];
      if (!(n & (ROAD | RAIL))) continue;
      const m = ter[i] === WATER ? 4 : 1;
      if (n & ROAD) road += m;
      if (n & RAIL) road += 2 * m;
    }
    const lvF = clamp(avgLV / 100, 0.5, 1.6);
    const taxes = Math.round(pop * (S.tax / 100) * 3 * lvF);
    return { taxes, road, police: cnt[POL] * 100, fire: cnt[FIRE] * 100, yearEnd, prev: S.funds };
  }
  const spendOf = (b: Budget) => Math.round((b.road * S.fr) / 100) + Math.round((b.police * S.fp) / 100) + Math.round((b.fire * S.ff) / 100);
  function closeBudget(): void {
    if (!budget) return;
    if (budget.yearEnd) {
      S.funds += budget.taxes - spendOf(budget);
      sfx.pickup();
      if (S.funds < 0) {
        S.bk++;
        msg(`The city is in debt! (${S.bk}/3 years)`, '#ff3b3b', -1, true);
        if (S.bk >= 3) {
          over = true;
          sfx.lose();
          host.gameOver({ score: pop, won: false, message: `The city went bankrupt in ${S.year}. Population ${pop.toLocaleString('en-US')}.` });
        }
      } else S.bk = 0;
      computeCrime();
    }
    budget = null;
  }
  function yearEnd(): void {
    const b = computeBudget(true);
    if (S.ab) {
      budget = b;
      closeBudget();
    } else {
      budget = b;
      sfx.select();
    }
  }

  // ---------- time ----------
  function monthEnd(): void {
    advise();
    if (S.fr < 100) {
      let broke = 0;
      for (let k = 0; k < 150; k++) {
        const i = Math.floor(rnd() * N);
        if (net[i] & ROAD && rnd() < (1 - S.fr / 100) * 0.4) {
          net[i] &= ~ROAD;
          if (ter[i] !== WATER) ter[i] = RUBBLE; else net[i] = 0;
          touch(i);
          broke++;
        }
      }
      if (broke) msg('Roads are deteriorating due to lack of funds.', '#ff9f6b');
    }
    if (S.dis) {
      const r = rnd();
      if (r < 0.012) disaster(0);
      else if (r < 0.016) disaster(1);
      else if (r < 0.019) disaster(2);
      for (const b of blds.values()) if (b.t === NUKE && rnd() < 0.0015) { meltdown(); break; }
      const list = [...blds.values()];
      if (list.length) {
        const b = list[Math.floor(rnd() * list.length)];
        const i = b.y * W + b.x;
        if (fireCov[i] < 30 && rnd() < 0.03 && b.t <= ZI && b.lvl > 0) startFire(i);
      }
    }
    S.month++;
    if (S.month >= 12) {
      S.month = 0;
      S.year++;
      yearEnd();
    }
  }
  function simPhase(p: number): void {
    if (p === 0) {
      for (let i = 0; i < N; i++) if (traffic[i]) traffic[i] = (traffic[i] * 0.7) | 0;
      computePower();
    } else if (p >= 1 && p <= 8) {
      for (const b of blds.values()) if (b.id % 8 === p - 1) updateZone(b);
    } else if (p === 9) computePollution();
    else if (p === 10) computeCrime();
    else if (p === 11) computeLandValue();
    else if (p === 12) census();
    else if (p === 15) monthEnd();
    updateFires();
    updateFloods();
  }

  // ---------- minimap / overlays ----------
  const ramp = (v: number, r0: number, g0: number, b0: number): [number, number, number, number] => [r0, g0, b0, clamp(v, 0, 255)];
  function tileColor(i: number): [number, number, number] {
    if (fire[i]) return [255, 80, 20];
    if (flood[i]) return [60, 100, 220];
    const id = bmap[i];
    if (id) return BCOL[blds.get(id)!.t];
    if (net[i] & ROAD) return [70, 70, 70];
    if (net[i] & RAIL) return [110, 80, 50];
    if (net[i] & WIRE) return [40, 30, 20];
    return TCOL[ter[i]];
  }
  function overlayVal(i: number): [number, number, number, number] {
    switch (overlay) {
      case 1:
        if (bmap[i] || net[i] & WIRE) return powered[i] ? [255, 230, 40, 170] : [255, 30, 30, 200];
        return [0, 0, 0, 90];
      case 2: return ramp(pollution[i] * 1.2, 150, 110, 20);
      case 3: return ramp(crime[i] * 1.3, 255, 20, 20);
      case 4: { const v = landv[i]; return ter[i] === WATER ? [0, 0, 0, 0] : [255 - v, 80 + v * 0.6, 40, 160]; }
      case 5: { const v = traffic[i]; return net[i] & ROAD ? [v * 2 > 255 ? 255 : v * 2, 255 - v, 0, 220] : [0, 0, 0, 80]; }
      case 6: return ramp(polCov[i], 40, 80, 255);
      case 7: return ramp(fireCov[i], 255, 130, 20);
    }
    return [0, 0, 0, 0];
  }
  function refreshMini(): void {
    const md = miniImg.data, od = ovImg.data;
    for (let i = 0; i < N; i++) {
      const c = tileColor(i);
      let [r, g, b] = c;
      if (overlay) {
        const o = overlayVal(i);
        const a = o[3] / 255;
        od[i * 4] = o[0]; od[i * 4 + 1] = o[1]; od[i * 4 + 2] = o[2]; od[i * 4 + 3] = o[3];
        r = r * (1 - a) + o[0] * a; g = g * (1 - a) + o[1] * a; b = b * (1 - a) + o[2] * a;
      }
      md[i * 4] = r; md[i * 4 + 1] = g; md[i * 4 + 2] = b; md[i * 4 + 3] = 255;
    }
    miniG.putImageData(miniImg, 0, 0);
    if (overlay) ovG.putImageData(ovImg, 0, 0);
  }

  // ---------- init / load ----------
  function load(d: SaveData): void {
    Object.assign(S, d.s);
    dec(d.ter, ter);
    dec(d.net, net);
    for (const [t, x, y, lvl, v] of d.b) addBld(t, x, y, lvl, v);
    for (const [i, t] of d.fires) { fire[i] = t; fires.push(i); }
    for (const [i, t] of d.floods) { flood[i] = t; floods.push(i); }
    if (d.bud?.yearEnd) budget = d.bud;
  }
  const sv = saved as SaveData | undefined;
  if (sv && sv.v === 1) load(sv);
  else {
    genTerrain(S.seed);
    msg('Welcome, Mayor! Zone land, then connect roads and power.', '#7cf29a', -1, true);
  }
  computePower();
  computePollution();
  census();
  computeCrime();
  computeLandValue();
  computeCrime();
  for (const b of blds.values()) b.acc = adjRoads(b).length > 0 || b.t > ZI;
  census();
  renderAll();
  refreshMini();

  // ---------- input ----------
  function mouseTile(): { x: number; y: number; i: number } | null {
    const m = input.mouse;
    if (!inRect(m.x, m.y, MAPX, MAPY, VW, VH)) return null;
    const x = Math.floor((m.x - MAPX + S.vx) / TS), y = Math.floor((m.y - MAPY + S.vy) / TS);
    if (x < 0 || y < 0 || x >= W || y >= H) return null;
    return { x, y, i: y * W + x };
  }
  function footprint(bt: number, tx: number, ty: number): [number, number] {
    const s = BSIZE[bt], o = s === 1 ? 0 : Math.floor((s - 1) / 2);
    return [tx - o, ty - o];
  }
  function centerOn(tx: number, ty: number): void {
    S.vx = clamp(tx * TS - VW / 2, 0, MAXVX);
    S.vy = clamp(ty * TS - VH / 2, 0, MAXVY);
  }
  function applyDrag(i: number): void {
    const k = TOOLS[tool].kind;
    if (k === 'doze') bulldoze(i);
    else if (k === 'road') placeNet(i, ROAD);
    else if (k === 'rail') placeNet(i, RAIL);
    else if (k === 'wire') placeNet(i, WIRE);
  }
  function doQuery(i: number): void {
    const x = i % W, y = (i / W) | 0;
    const lvTxt = (v: number) => (v < 50 ? 'Slum' : v < 100 ? 'Lower' : v < 160 ? 'Middle' : 'Upper');
    const lvl = (v: number) => (v < 40 ? 'None' : v < 90 ? 'Low' : v < 160 ? 'Medium' : 'High');
    const lines: string[] = [];
    const id = bmap[i];
    if (id) {
      const b = blds.get(id)!;
      lines.push(BNAME[b.t]);
      if (b.t <= ZI) lines.push(`Density: ${['Empty', 'Low', 'Medium', 'High', 'Very High'][b.lvl]}`);
      if (b.t === ZR) lines.push(`Residents: ${RPOP[b.lvl]}`);
      else if (b.t <= ZI) lines.push(`Jobs: ${JOBS[b.lvl]}`);
      lines.push(`Power: ${b.pw ? 'Yes' : 'NO'}${b.t <= ZI ? `   Transport: ${b.acc ? 'OK' : 'NONE'}` : ''}`);
    } else {
      const names = ['Clear land', 'Water', 'Forest', 'Rubble', 'Radioactive'];
      let nm = names[ter[i]];
      if (net[i] & ROAD) nm = ter[i] === WATER ? 'Bridge' : 'Road';
      else if (net[i] & RAIL) nm = 'Rail';
      else if (net[i] & WIRE) nm = 'Power line';
      if (fire[i]) nm += ' (ON FIRE)';
      if (flood[i]) nm += ' (FLOODED)';
      lines.push(nm);
      if (net[i] & (ROAD | RAIL)) lines.push(`Traffic: ${lvl(traffic[i])}`);
    }
    lines.push(`Land value: ${lvTxt(landv[i])}`);
    lines.push(`Crime: ${lvl(crime[i])}   Pollution: ${lvl(pollution[i])}`);
    lines.push(`Location: ${x},${y}`);
    query = lines;
    sfx.select();
  }

  function setSpeed(s: number): void {
    if (s > 0) prevSpeed = s;
    S.speed = s;
    sfx.blip();
  }

  // Menu bar geometry
  const MENU_ITEMS: [string, number, number][] = [['Disasters', 4, 80], ['Overlay', 88, 64], ['Budget', 156, 56]];
  const SPEED_X = 220;

  function budgetLayout() {
    const x = 170, y = 96, w = 300, h = 270;
    return { x, y, w, h };
  }
  function handleBudgetClick(mx: number, my: number): void {
    if (!budget) return;
    const { x, y } = budgetLayout();
    const rows: [number, (d: number) => void][] = [
      [y + 34, (d) => { S.tax = clamp(S.tax + d, 0, 20); }],
      [y + 84, (d) => { S.fr = clamp(S.fr + d * 10, 0, 100); }],
      [y + 106, (d) => { S.fp = clamp(S.fp + d * 10, 0, 100); }],
      [y + 128, (d) => { S.ff = clamp(S.ff + d * 10, 0, 100); }],
    ];
    for (const [ry, f] of rows) {
      if (inRect(mx, my, x + 190, ry - 3, 16, 14)) { f(-1); sfx.blip(); }
      if (inRect(mx, my, x + 262, ry - 3, 16, 14)) { f(1); sfx.blip(); }
    }
    if (inRect(mx, my, x + 16, y + 216, 150, 14)) { S.ab = !S.ab; sfx.blip(); }
    if (inRect(mx, my, x + 190, y + 236, 90, 22)) closeBudget();
  }

  function handleInput(): void {
    const m = input.mouse;
    const click = input.clicked();

    if (input.pressed('Space')) setSpeed(S.speed ? 0 : prevSpeed);
    if (input.pressed('Digit1')) setSpeed(1);
    if (input.pressed('Digit2')) setSpeed(2);
    if (input.pressed('Digit3')) setSpeed(3);

    if (budget) {
      if (click) handleBudgetClick(m.x, m.y);
      if (input.pressed('Enter')) closeBudget();
      return;
    }
    if (query) {
      if (click || input.anyPressed()) { query = null; return; }
    }

    // scrolling
    const sp = 8;
    if (input.down('ArrowLeft') || input.down('KeyA')) S.vx -= sp;
    if (input.down('ArrowRight') || input.down('KeyD')) S.vx += sp;
    if (input.down('ArrowUp') || input.down('KeyW')) S.vy -= sp;
    if (input.down('ArrowDown') || input.down('KeyS')) S.vy += sp;
    if (m.inside && !m.down && !m.rightDown && menu < 0) {
      if (m.x >= 636) S.vx += sp;
      if (m.x <= 2) S.vx -= sp;
      if (m.y >= 477) S.vy += sp;
      if (m.y <= 1) S.vy -= sp;
    }
    if (m.rightDown && inRect(m.x, m.y, MAPX, MAPY, VW, VH)) {
      if (panX >= 0) { S.vx -= m.x - panX; S.vy -= m.y - panY; }
      panX = m.x;
      panY = m.y;
    } else panX = -1;
    S.vx = clamp(S.vx, 0, MAXVX);
    S.vy = clamp(S.vy, 0, MAXVY);

    // dropdowns
    if (menu >= 0) {
      if (click) {
        const mx = MENU_ITEMS[menu][1];
        const items = menu === 0 ? DISASTERS : OVERLAYS;
        const idx = Math.floor((m.y - 18) / 14);
        if (inRect(m.x, m.y, mx, 18, 150, items.length * 14) && idx >= 0 && idx < items.length) {
          if (menu === 0) {
            if (idx === 4) S.dis = !S.dis;
            else disaster(idx);
          } else {
            overlay = idx;
            refreshMini();
          }
          sfx.select();
        }
        menu = -1;
      }
      return;
    }

    if (click && m.y < 16) {
      MENU_ITEMS.forEach(([, x, w], k) => {
        if (inRect(m.x, m.y, x, 0, w, 16)) {
          if (k === 2) { budget = computeBudget(false); sfx.select(); } else menu = k;
        }
      });
      for (let k = 0; k < 4; k++) if (inRect(m.x, m.y, SPEED_X + k * 20, 1, 18, 14)) setSpeed(k);
      return;
    }
    // toolbar
    if (click && m.x < MAPX) {
      for (let k = 0; k < TOOLS.length; k++) {
        const tx = 4 + (k % 3) * 32, ty = 20 + Math.floor(k / 3) * 32;
        if (inRect(m.x, m.y, tx, ty, 30, 30)) { tool = k; sfx.select(); }
      }
    }
    // minimap
    if (m.down && (miniDrag || (click && inRect(m.x, m.y, 4, 380, W, H)))) {
      miniDrag = true;
      centerOn(clamp(m.x - 4, 0, W - 1), clamp(m.y - 380, 0, H - 1));
    }
    if (!m.down) miniDrag = false;
    // ticker
    if (click && inRect(m.x, m.y, MAPX, 464, VW, 16) && msgCur && msgCur.loc >= 0) {
      centerOn(msgCur.loc % W, Math.floor(msgCur.loc / W));
    }

    const mt = mouseTile();
    const T = TOOLS[tool];
    if (T.kind === 'doze' || T.kind === 'road' || T.kind === 'rail' || T.kind === 'wire') {
      if (m.down && mt && !miniDrag && (click || dragLast >= 0)) {
        if (dragLast < 0) { applyDrag(mt.i); dragLast = mt.i; }
        else if (dragLast !== mt.i) {
          let cx = dragLast % W, cy = Math.floor(dragLast / W);
          while (cx !== mt.x || cy !== mt.y) {
            if (Math.abs(mt.x - cx) >= Math.abs(mt.y - cy)) cx += Math.sign(mt.x - cx); else cy += Math.sign(mt.y - cy);
            applyDrag(cy * W + cx);
          }
          dragLast = mt.i;
        }
      }
      if (!m.down) dragLast = -1;
    } else if (click && mt) {
      if (T.kind === 'query') doQuery(mt.i);
      else if (T.bt !== undefined) {
        const [bx, by] = footprint(T.bt, mt.x, mt.y);
        placeBld(T.bt, bx, by);
      }
    }
  }

  function updateTornado(): void {
    const t = S.tornado;
    if (!t || S.speed === 0) return;
    const spd = [0, 0.5, 1, 2][S.speed];
    t.a += (rnd() - 0.5) * 0.25;
    t.x += Math.cos(t.a) * 0.05 * spd;
    t.y += Math.sin(t.a) * 0.05 * spd;
    t.life -= spd;
    const tx = Math.floor(t.x), ty = Math.floor(t.y);
    if (tx < 0 || ty < 0 || tx >= W || ty >= H || t.life <= 0) { S.tornado = null; return; }
    const i = ty * W + tx;
    if (i !== t.last) {
      t.last = i;
      wreck(i);
      if (rnd() < 0.5) {
        const nx = clamp(tx + Math.floor(rnd() * 3) - 1, 0, W - 1), ny = clamp(ty + Math.floor(rnd() * 3) - 1, 0, H - 1);
        wreck(ny * W + nx);
      }
    }
  }

  // ---------- drawing ----------
  function drawMap(g: CanvasRenderingContext2D): void {
    for (const i of dirty) renderTile(i);
    dirty.clear();
    g.drawImage(mapC, S.vx, S.vy, VW, VH, MAPX, MAPY, VW, VH);
    g.save();
    g.beginPath();
    g.rect(MAPX, MAPY, VW, VH);
    g.clip();
    const ox = MAPX - S.vx, oy = MAPY - S.vy;
    const x0 = Math.floor(S.vx / TS), y0 = Math.floor(S.vy / TS);
    const x1 = Math.min(W - 1, x0 + Math.ceil(VW / TS) + 1), y1 = Math.min(H - 1, y0 + Math.ceil(VH / TS) + 1);
    const carCols = ['#e33', '#fff', '#36c', '#ee3'];
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const i = y * W + x, px = ox + x * TS, py = oy + y * TS;
      if (flood[i]) {
        g.fillStyle = 'rgba(40,80,200,0.75)';
        g.fillRect(px, py, TS, TS);
        rect(g, px + ((frame >> 3) + x * 5) % 12, py + 4 + (y % 3) * 4, 4, 1, '#8fb8ff');
      }
      if (fire[i]) {
        const f = (frame >> 2) + i;
        g.fillStyle = 'rgba(40,20,0,0.5)';
        g.fillRect(px, py, TS, TS);
        for (let k = 0; k < 3; k++) {
          const h = 6 + ((f * (k + 3)) % 7);
          rect(g, px + 2 + k * 4, py + 15 - h, 4, h, '#ff5a1a');
          rect(g, px + 3 + k * 4, py + 15 - h * 0.6, 2, h * 0.6, '#ffd23f');
        }
      } else if (net[i] & ROAD && traffic[i] > 40) {
        const horiz = x > 0 && x < W - 1 && (net[i - 1] & ROAD || net[i + 1] & ROAD);
        const nCars = traffic[i] > 170 ? 3 : traffic[i] > 100 ? 2 : 1;
        for (let k = 0; k < nCars; k++) {
          const p = ((frame >> 1) + k * 6 + i * 3) % 16;
          const col = carCols[(i + k) & 3];
          if (horiz) rect(g, px + (k & 1 ? 15 - p : p), py + (k & 1 ? 4 : 9), 3, 2, col);
          else rect(g, px + (k & 1 ? 4 : 9), py + (k & 1 ? 15 - p : p), 2, 3, col);
        }
      }
    }
    // building adornments
    for (const b of blds.values()) {
      const s = BSIZE[b.t];
      if (b.x + s < x0 || b.x > x1 || b.y + s < y0 || b.y > y1) continue;
      const px = ox + b.x * TS, py = oy + b.y * TS;
      if (!b.pw && b.t !== PARK && b.t !== COAL && b.t !== NUKE && (frame >> 5) & 1) {
        const cx = px + (s * TS) / 2 - 4, cy = py + (s * TS) / 2 - 7;
        rect(g, cx - 1, cy - 1, 10, 16, '#000');
        g.fillStyle = '#ffe600';
        g.beginPath();
        g.moveTo(cx + 5, cy);
        g.lineTo(cx, cy + 8);
        g.lineTo(cx + 4, cy + 8);
        g.lineTo(cx + 2, cy + 14);
        g.lineTo(cx + 8, cy + 5);
        g.lineTo(cx + 4, cy + 5);
        g.closePath();
        g.fill();
      }
      if (b.t === COAL || (b.t === ZI && b.lvl >= 3)) {
        const sx = b.t === COAL ? [px + 51, px + 58] : [px + 38, px + 44];
        for (const [k, sxx] of sx.entries()) {
          for (let p = 0; p < 3; p++) {
            const t = ((frame + k * 20 + p * 27) % 80) / 80;
            g.fillStyle = `rgba(90,90,90,${0.6 * (1 - t)})`;
            g.beginPath();
            g.arc(sxx + t * 10, py + (b.t === COAL ? 4 : 4) - t * 16, 2 + t * 4, 0, Math.PI * 2);
            g.fill();
          }
        }
      }
    }
    if (overlay) {
      g.globalAlpha = 0.55;
      g.imageSmoothingEnabled = false;
      g.drawImage(ovC, ox, oy, W * TS, H * TS);
      g.globalAlpha = 1;
    }
    const t = S.tornado;
    if (t) {
      const tx = ox + t.x * TS, ty = oy + t.y * TS;
      for (let k = 0; k < 10; k++) {
        const w = 3 + k * 1.6, a = frame * 0.4 + k;
        g.fillStyle = k % 2 ? '#6a6a6a' : '#8a8a8a';
        g.fillRect(tx - w / 2 + Math.sin(a) * 3, ty - k * 4, w, 4);
      }
    }
    // cursor footprint
    const mt = mouseTile();
    if (mt && !budget && menu < 0) {
      const T = TOOLS[tool];
      let fx = mt.x, fy = mt.y, s = 1, ok = true;
      if (T.kind === 'bld' && T.bt !== undefined) {
        s = BSIZE[T.bt];
        [fx, fy] = footprint(T.bt, mt.x, mt.y);
        ok = canBuild(T.bt, fx, fy) && S.funds >= T.cost;
      }
      const col = ok ? '#ffffff' : '#ff4040';
      strokeRect(g, ox + fx * TS, oy + fy * TS, s * TS, s * TS, col);
      strokeRect(g, ox + fx * TS + 1, oy + fy * TS + 1, s * TS - 2, s * TS - 2, 'rgba(0,0,0,0.5)');
    }
    g.restore();
  }

  function drawUI(g: CanvasRenderingContext2D): void {
    // menu bar
    rect(g, 0, 0, 640, 16, '#e8e8e8');
    rect(g, 0, 15, 640, 1, '#000');
    MENU_ITEMS.forEach(([name, x, w], k) => {
      if (menu === k) rect(g, x, 0, w, 15, '#000');
      text(g, name, x + 4, 4, { color: menu === k ? '#fff' : '#000' });
    });
    const sym = ['II', '>', '>>', '>>>'];
    for (let k = 0; k < 4; k++) {
      const on = S.speed === k;
      bevel(g, SPEED_X + k * 20, 1, 18, 14, on ? '#303030' : '#c8c8c8', on ? '#000' : '#fff', on ? '#666' : '#808080', on);
      text(g, sym[k], SPEED_X + k * 20 + 9, 4, { color: on ? '#ffe600' : '#000', align: 'center', size: 8 });
    }
    text(g, `${MONTHS[S.month]} ${S.year}`, 312, 4, { color: '#000' });
    text(g, money(S.funds), 636, 4, { color: S.funds < 0 ? '#c00' : '#004000', align: 'right' });

    // toolbar
    rect(g, 0, 16, MAPX, 464, '#b8b8b8');
    rect(g, MAPX - 1, 16, 1, 464, '#000');
    for (let k = 0; k < TOOLS.length; k++) {
      const tx = 4 + (k % 3) * 32, ty = 20 + Math.floor(k / 3) * 32;
      const on = tool === k;
      bevel(g, tx, ty, 30, 30, on ? '#8a8a8a' : '#d0d0d0', '#fff', '#606060', on);
      g.drawImage(art.icons[k], tx + 1 + (on ? 1 : 0), ty + 1 + (on ? 1 : 0));
    }
    const T = TOOLS[tool];
    bevel(g, 2, 214, 100, 30, '#c8c8c8', '#808080', '#fff', true);
    text(g, T.name, 52, 219, { color: '#000', align: 'center' });
    text(g, T.cost ? `$${T.cost}` : '-', 52, 231, { color: '#004000', align: 'center' });

    // RCI meter
    bevel(g, 2, 248, 100, 124, '#c8c8c8', '#808080', '#fff', true);
    text(g, 'DEMAND', 52, 252, { color: '#000', align: 'center' });
    const mid = 316;
    rect(g, 10, mid, 84, 1, '#000');
    const dv = [S.rD, S.cD, S.iD], cols = ['#20a030', '#2a60c0', '#c09010'], lbl = ['R', 'C', 'I'];
    for (let k = 0; k < 3; k++) {
      const bx = 20 + k * 26, hgt = Math.round(dv[k] * 44);
      if (hgt > 0) rect(g, bx, mid - hgt, 14, hgt, cols[k]);
      else rect(g, bx, mid + 1, 14, -hgt, cols[k]);
      text(g, lbl[k], bx + 7, 362, { color: cols[k], align: 'center' });
    }
    // minimap
    rect(g, 3, 379, W + 2, H + 2, '#000');
    g.imageSmoothingEnabled = false;
    g.drawImage(miniC, 4, 380);
    strokeRect(g, 4 + S.vx / TS, 380 + S.vy / TS, VW / TS, VH / TS, '#fff');

    // ticker
    rect(g, MAPX, 464, VW, 16, '#101010');
    rect(g, MAPX, 464, VW, 1, '#444');
    const popTxt = `${CLASSES[S.cls]} ${pop.toLocaleString('en-US')}`;
    text(g, popTxt, 636, 468, { color: '#9ef0a8', align: 'right' });
    if (msgCur) text(g, msgCur.t.slice(0, 66 - popTxt.length - 2), MAPX + 4, 468, { color: msgCur.ttl > 0 ? msgCur.c : '#777' });

    // dropdowns
    if (menu >= 0) {
      const mx = MENU_ITEMS[menu][1];
      const items = menu === 0 ? DISASTERS : OVERLAYS;
      bevel(g, mx, 16, 152, items.length * 14 + 4, '#e8e8e8', '#fff', '#555');
      strokeRect(g, mx, 16, 152, items.length * 14 + 4, '#000');
      items.forEach((it, k) => {
        const hov = inRect(input.mouse.x, input.mouse.y, mx, 18 + k * 14, 150, 14);
        if (hov) rect(g, mx + 1, 18 + k * 14, 150, 14, '#000');
        let label = it;
        if (menu === 0 && k === 4) label = `Random: ${S.dis ? 'ON' : 'OFF'}`;
        if (menu === 1 && k === overlay) label = '* ' + it;
        text(g, label, mx + 8, 21 + k * 14, { color: hov ? '#fff' : '#000' });
      });
    }
    if (query) {
      const w = 300, h = 20 + query.length * 14, x = MAPX + (VW - w) / 2, y = 60;
      bevel(g, x, y, w, h, '#e8e8e8', '#fff', '#555');
      strokeRect(g, x, y, w, h, '#000');
      rect(g, x + 1, y + 1, w - 2, 14, '#000080');
      query.forEach((l, k) => text(g, l, x + 8, y + 4 + k * 14 + (k ? 6 : 0), { color: k ? '#000' : '#fff' }));
    }
    if (budget) drawBudget(g, budget);
  }

  function drawBudget(g: CanvasRenderingContext2D, b: Budget): void {
    const { x, y, w, h } = budgetLayout();
    g.fillStyle = 'rgba(0,0,0,0.4)';
    g.fillRect(0, 0, 640, 480);
    bevel(g, x, y, w, h, '#e8e8e8', '#fff', '#555');
    strokeRect(g, x, y, w, h, '#000');
    rect(g, x + 1, y + 1, w - 2, 18, '#000080');
    text(g, b.yearEnd ? `Annual Budget ${S.year - 1}` : 'Budget (projected)', x + w / 2, y + 6, { color: '#fff', align: 'center' });
    const btn = (bx: number, by: number, s: string) => {
      bevel(g, bx, by - 3, 16, 14, '#d0d0d0');
      text(g, s, bx + 8, by, { color: '#000', align: 'center' });
    };
    const row = (ry: number, label: string, val: string, extra?: string) => {
      text(g, label, x + 12, ry, { color: '#000' });
      if (extra) text(g, extra, x + 120, ry, { color: '#444' });
      btn(x + 190, ry, '-');
      text(g, val, x + 235, ry, { color: '#000080', align: 'center' });
      btn(x + 262, ry, '+');
    };
    row(y + 34, 'Tax rate', `${S.tax}%`);
    text(g, `Taxes collected: ${money(b.taxes)}`, x + 12, y + 54, { color: '#004000' });
    text(g, 'Funding         Requested', x + 12, y + 68, { color: '#555' });
    row(y + 84, 'Roads', `${S.fr}%`, money(b.road));
    row(y + 106, 'Police', `${S.fp}%`, money(b.police));
    row(y + 128, 'Fire', `${S.ff}%`, money(b.fire));
    const sp = spendOf(b), flow = b.taxes - sp;
    text(g, `Expenses:   ${money(sp)}`, x + 12, y + 152, { color: '#800000' });
    text(g, `Cash flow:  ${flow >= 0 ? '+' : ''}${money(flow)}`, x + 12, y + 166, { color: flow >= 0 ? '#004000' : '#800000' });
    text(g, `Current funds: ${money(b.prev)}`, x + 12, y + 180, { color: '#000' });
    text(g, b.yearEnd ? `After budget:  ${money(b.prev + flow)}` : 'Taxes are collected each January', x + 12, y + 194, { color: '#000' });
    strokeRect(g, x + 16, y + 218, 10, 10, '#000');
    if (S.ab) rect(g, x + 18, y + 220, 6, 6, '#000');
    text(g, 'Auto budget', x + 32, y + 220, { color: '#000' });
    bevel(g, x + 190, y + 236, 90, 22, '#d0d0d0');
    text(g, b.yearEnd ? 'Go' : 'Done', x + 235, y + 243, { color: '#000', align: 'center' });
  }

  return {
    update(dt) {
      if (over) return;
      frame++;
      handleInput();
      if (over) return;
      if (!budget && S.speed > 0) {
        phaseAcc += (dt * 16) / MONTH_SEC[S.speed];
        let steps = 0;
        while (phaseAcc >= 1 && steps < 2 && !budget) {
          phaseAcc -= 1;
          steps++;
          simPhase(phase);
          phase = (phase + 1) % 16;
        }
        updateTornado();
      }
      if (frame % 20 === 0) refreshMini();
      // ticker
      if (msgCur) msgCur.ttl -= dt;
      if ((!msgCur || msgCur.ttl < 0) && msgQ.length) {
        const m = msgQ.shift()!;
        msgCur = { ...m, ttl: 5 };
      }
      if (frame % 30 === 0) {
        host.setStatus(`${CLASSES[S.cls]}  Pop ${pop.toLocaleString('en-US')}  ${money(S.funds)}  ${MONTHS[S.month]} ${S.year}  ${SPEED_NAME[S.speed]}  Power ${powerUsed}/${powerCap}`);
      }
    },
    draw(g) {
      g.imageSmoothingEnabled = false;
      rect(g, 0, 0, 640, 480, '#000');
      drawMap(g);
      drawUI(g);
    },
    save() {
      if (over) return undefined;
      const d: SaveData = {
        v: 1, s: { ...S }, ter: enc(ter), net: enc(net),
        b: [...blds.values()].map((b) => [b.t, b.x, b.y, b.lvl, b.v]),
        fires: fires.filter((i) => fire[i]).map((i) => [i, fire[i]]),
        floods: floods.filter((i) => flood[i]).map((i) => [i, flood[i]]),
        bud: budget?.yearEnd ? budget : undefined,
      };
      return d;
    },
  } satisfies Game;
};

export default createCity;
