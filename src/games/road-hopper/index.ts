import type { Game, GameFactory } from '../../shared/types';
import { clear, rect, text } from '../../shared/draw';
import { clamp, randInt, wrap } from '../../shared/util';
import { buildSprites, drawHopper, drawLog, drawTurtle, type VehicleKind } from './sprites';

const W = 224;
const H = 256;
const CELL = 16;
const GY = 32;
const ROW_HOME = 0;
const ROW_MEDIAN = 6;
const ROW_START = 12;
const START_X = 6 * CELL;
const LOOP = 320;
const MARGIN = 96;
const HOP_TIME = 0.12;
const LIFE_TIME = 30;
const BAY_CX = [16, 64, 112, 160, 208];
const TURTLE_PERIOD = 6;

type Kind = VehicleKind | 'log' | 'turtle';
interface LaneDef { row: number; kind: Kind; speed: number; count: number; len: number }

const LANES: LaneDef[] = [
  { row: 1, kind: 'log', speed: 30, count: 3, len: 64 },
  { row: 2, kind: 'turtle', speed: -32, count: 4, len: 32 },
  { row: 3, kind: 'log', speed: 44, count: 2, len: 96 },
  { row: 4, kind: 'log', speed: 20, count: 3, len: 48 },
  { row: 5, kind: 'turtle', speed: -28, count: 4, len: 48 },
  { row: 7, kind: 'truck', speed: -26, count: 2, len: 32 },
  { row: 8, kind: 'racer', speed: 72, count: 2, len: 16 },
  { row: 9, kind: 'coupe', speed: -36, count: 3, len: 16 },
  { row: 10, kind: 'dozer', speed: 22, count: 3, len: 16 },
  { row: 11, kind: 'sedan', speed: -28, count: 3, len: 16 },
];

const DIRS: Record<string, number> = {
  ArrowUp: 0, KeyW: 0, ArrowRight: 1, KeyD: 1, ArrowDown: 2, KeyS: 2, ArrowLeft: 3, KeyA: 3,
};
const DX = [0, 1, 0, -1];
const DY = [-1, 0, 1, 0];

type Phase = 'play' | 'dying' | 'respawn' | 'clear' | 'over';

interface Hop { fx: number; frow: number; tx: number; trow: number; t: number }

interface State {
  v: 1;
  score: number;
  lives: number;
  level: number;
  extraGiven: boolean;
  clock: number;
  lanes: number[][];
  bays: boolean[];
  fly: number;
  flyTtl: number;
  flyWait: number;
  x: number;
  row: number;
  dir: number;
  hop: Hop | null;
  best: number;
  timer: number;
  phase: Phase;
  phaseT: number;
  deathKind: number;
  deathX: number;
  deathY: number;
  msg: string;
  msgT: number;
}

const isRiver = (row: number): boolean => row >= 1 && row <= 5;
const isRoad = (row: number): boolean => row >= 7 && row <= 11;
const laneFor = (row: number): number => LANES.findIndex((l) => l.row === row);

function freshLanes(): number[][] {
  return LANES.map((l, li) => {
    const xs: number[] = [];
    for (let i = 0; i < l.count; i++) xs.push(wrap((i * LOOP) / l.count + li * 37, LOOP));
    return xs;
  });
}

function freshState(): State {
  return {
    v: 1, score: 0, lives: 3, level: 1, extraGiven: false, clock: 0,
    lanes: freshLanes(), bays: [false, false, false, false, false],
    fly: -1, flyTtl: 0, flyWait: 6,
    x: START_X, row: ROW_START, dir: 0, hop: null, best: ROW_START, timer: LIFE_TIME,
    phase: 'play', phaseT: 0, deathKind: 0, deathX: 0, deathY: 0, msg: 'LEVEL 1', msgT: 2,
  };
}

function validSave(v: unknown): v is State {
  if (!v || typeof v !== 'object') return false;
  const s = v as Partial<State>;
  return s.v === 1 && Array.isArray(s.lanes) && s.lanes.length === LANES.length && Array.isArray(s.bays)
    && typeof s.score === 'number' && Number.isFinite(s.x) && Number.isFinite(s.timer);
}

const createRoadHopper: GameFactory = (host, saved) => {
  const { input, sfx } = host;
  const sp = buildSprites();
  let s: State = validSave(saved) ? (JSON.parse(JSON.stringify(saved)) as State) : freshState();
  if (s.phase === 'over') s = freshState();
  let buffered = -1;
  let bufferAge = 0;
  let lastBeep = -1;

  const speedFactor = (): number => Math.min(2.6, 1 + 0.18 * (s.level - 1));
  const laneSpeed = (li: number): number => LANES[li].speed * speedFactor();
  const objX = (x: number): number => x - MARGIN;

  /** Turtle group submerge level: 0 surfaced, 1 half, 2 under. */
  function submerge(li: number, gi: number): number {
    const diving = gi === 0 || (s.level >= 3 && gi === 2);
    if (!diving) return 0;
    const p = wrap(s.clock + li * 1.7 + gi * 2.3, TURTLE_PERIOD);
    if (p < 3.5) return 0;
    if (p < 4.2) return 1;
    if (p < 5.3) return 2;
    return 1;
  }

  function addScore(n: number): void {
    s.score += n;
    if (!s.extraGiven && s.score >= 10000) {
      s.extraGiven = true;
      s.lives++;
      sfx.pickup();
      flash('EXTRA LIFE');
    }
  }

  function flash(m: string, t = 1.5): void {
    s.msg = m;
    s.msgT = t;
  }

  function resetHopper(): void {
    s.x = START_X;
    s.row = ROW_START;
    s.dir = 0;
    s.hop = null;
    s.best = ROW_START;
    s.timer = LIFE_TIME;
    buffered = -1;
    lastBeep = -1;
  }

  function die(kind: number): void {
    if (s.phase !== 'play') return;
    s.deathKind = kind;
    s.deathX = s.hop ? s.hop.tx : s.x;
    s.deathY = GY + (s.hop ? s.hop.trow : s.row) * CELL;
    if (s.hop && s.hop.t < 0.5) {
      s.deathX = s.hop.fx;
      s.deathY = GY + s.hop.frow * CELL;
    }
    s.hop = null;
    s.phase = 'dying';
    s.phaseT = 0;
    s.lives--;
    if (kind === 1) sfx.noise(0.4, 0.3, 900); else sfx.hit();
    sfx.lose();
  }

  /** Platform under the hopper on a river row, or null. */
  function riding(row: number, x: number): number | null {
    const li = laneFor(row);
    if (li < 0) return null;
    const l = LANES[li];
    const cx = x + 8;
    const xs = s.lanes[li];
    for (let gi = 0; gi < xs.length; gi++) {
      const ox = objX(xs[gi]);
      if (cx < ox + 2 || cx > ox + l.len - 2) continue;
      if (l.kind === 'turtle' && submerge(li, gi) >= 2) continue;
      return li;
    }
    return null;
  }

  function hitVehicle(row: number, x: number): boolean {
    const li = laneFor(row);
    if (li < 0) return false;
    const l = LANES[li];
    for (const v of s.lanes[li]) {
      const ox = objX(v);
      if (x + 13 > ox + 1 && x + 3 < ox + l.len - 1) return true;
    }
    return false;
  }

  function land(): void {
    const h = s.hop;
    if (!h) return;
    s.x = h.tx;
    s.row = h.trow;
    s.hop = null;
    if (s.row < s.best) {
      s.best = s.row;
      if (s.row !== ROW_HOME) addScore(10);
    }
    if (s.row === ROW_HOME) {
      const cx = s.x + 8;
      const bi = BAY_CX.findIndex((b) => Math.abs(cx - b) <= 9);
      if (bi < 0 || s.bays[bi]) { die(0); return; }
      s.bays[bi] = true;
      const timeBonus = Math.floor(s.timer * 2) * 10;
      let bonus = 50 + timeBonus;
      if (s.fly === bi) { bonus += 200; s.fly = -1; s.flyWait = randInt(6, 12); sfx.pickup(); }
      addScore(bonus);
      sfx.tone(660, 0.08, 'square', 0.15, 990);
      if (s.bays.every(Boolean)) {
        addScore(1000);
        sfx.win();
        s.phase = 'clear';
        s.phaseT = 0;
        flash(`LEVEL ${s.level} CLEAR`, 2.5);
      } else {
        flash(`TIME ${Math.ceil(LIFE_TIME - s.timer)}   +${bonus}`, 1.5);
        s.phase = 'respawn';
        s.phaseT = 0;
      }
      return;
    }
    if (isRiver(s.row) && riding(s.row, s.x) === null) die(1);
  }

  function startHop(dir: number): boolean {
    s.dir = dir;
    const trow = s.row + DY[dir];
    if (trow > ROW_START || trow < ROW_HOME) return false;
    let tx = s.x + DX[dir] * CELL;
    if (!isRiver(trow) && trow !== ROW_HOME) tx = Math.round(tx / CELL) * CELL;
    tx = clamp(tx, 0, W - CELL);
    if (trow === s.row && Math.abs(tx - s.x) < 1) return false;
    s.hop = { fx: s.x, frow: s.row, tx, trow, t: 0 };
    sfx.tone(320, 0.05, 'square', 0.08, 520);
    return true;
  }

  function updateWorld(dt: number): void {
    s.clock += dt;
    for (let li = 0; li < LANES.length; li++) {
      const v = laneSpeed(li);
      const xs = s.lanes[li];
      for (let i = 0; i < xs.length; i++) xs[i] = wrap(xs[i] + v * dt, LOOP);
    }
    if (s.fly >= 0) {
      s.flyTtl -= dt;
      if (s.flyTtl <= 0 || s.bays[s.fly]) { s.fly = -1; s.flyWait = randInt(6, 12); }
    } else {
      s.flyWait -= dt;
      if (s.flyWait <= 0) {
        const open = s.bays.map((b, i) => (b ? -1 : i)).filter((i) => i >= 0);
        if (open.length) { s.fly = open[randInt(0, open.length - 1)]; s.flyTtl = 5; }
        else s.flyWait = 3;
      }
    }
    if (s.msgT > 0) s.msgT -= dt;
  }

  function updatePlay(dt: number): void {
    for (const code in DIRS) {
      if (input.pressed(code)) { buffered = DIRS[code]; bufferAge = 0; }
    }
    if (buffered >= 0) {
      bufferAge += dt;
      if (bufferAge > 0.3) buffered = -1;
    }

    s.timer -= dt;
    const secs = Math.ceil(s.timer);
    if (secs <= 5 && secs > 0 && secs !== lastBeep) { lastBeep = secs; sfx.tone(880, 0.06, 'square', 0.08); }
    if (s.timer <= 0) { s.timer = 0; die(0); return; }

    if (s.hop) {
      const h = s.hop;
      if (isRiver(h.frow)) {
        const li = laneFor(h.frow);
        if (li >= 0) {
          const dx = laneSpeed(li) * dt;
          h.fx += dx;
          if (h.trow === h.frow || isRiver(h.trow)) h.tx += dx;
        }
      }
      h.t += dt / HOP_TIME;
      const row = h.t > 0.5 ? h.trow : h.frow;
      const x = h.fx + (h.tx - h.fx) * Math.min(1, h.t);
      if (isRoad(row) && hitVehicle(row, x)) { die(0); return; }
      if (h.t >= 1) land();
      if (s.phase !== 'play') return;
    } else {
      if (isRiver(s.row)) {
        const li = riding(s.row, s.x);
        if (li === null) { die(1); return; }
        s.x += laneSpeed(li) * dt;
        if (s.x + 8 < 0 || s.x + 8 > W) { die(1); return; }
      }
      if (isRoad(s.row) && hitVehicle(s.row, s.x)) { die(0); return; }
    }

    if (!s.hop && buffered >= 0) {
      const d = buffered;
      buffered = -1;
      if (startHop(d) && s.hop) {
        const h: Hop = s.hop;
        if (isRoad(h.frow) && hitVehicle(h.frow, h.fx)) die(0);
      }
    }
  }

  function update(dt: number): void {
    if (s.phase === 'over') return;
    updateWorld(dt);
    s.phaseT += dt;
    switch (s.phase) {
      case 'play':
        updatePlay(dt);
        break;
      case 'dying':
        if (s.phaseT > 1.4) {
          if (s.lives <= 0) {
            s.phase = 'over';
            flash('GAME OVER', 99);
            host.gameOver({ score: s.score, message: `Reached level ${s.level}` });
            return;
          }
          resetHopper();
          s.phase = 'respawn';
          s.phaseT = 0;
        }
        break;
      case 'respawn':
        if (s.phaseT > 0.5) {
          resetHopper();
          s.phase = 'play';
          s.phaseT = 0;
        }
        break;
      case 'clear':
        if (s.phaseT > 2.5) {
          s.level++;
          s.bays = [false, false, false, false, false];
          s.fly = -1;
          s.flyWait = randInt(4, 9);
          resetHopper();
          s.phase = 'play';
          s.phaseT = 0;
          flash(`LEVEL ${s.level}`, 2);
          host.requestSave();
        }
        break;
    }
    host.setStatus(`Score ${s.score}   Lives ${Math.max(0, s.lives)}   Level ${s.level}   Best ${Math.max(host.highScore, s.score)}`);
  }

  // ---------- drawing ----------

  function drawBackground(g: CanvasRenderingContext2D): void {
    clear(g, '#000');
    // river
    rect(g, 0, GY + CELL, W, CELL * 5, '#0b2a8a');
    const t = s.clock;
    for (let r = 1; r <= 5; r++) {
      const y = GY + r * CELL;
      for (let i = 0; i < 7; i++) {
        const wx = wrap(i * 37 + r * 19 + t * (r % 2 ? 6 : -6), W + 20) - 10;
        rect(g, wx, y + 4 + ((i + r) % 3) * 4, 6, 1, '#2f5fd0');
      }
    }
    // home hedge
    rect(g, 0, 16, W, 32, '#1f7a2c');
    for (let x = 0; x < W; x += 4) {
      rect(g, x, 16 + ((x / 4) % 2) * 2, 2, 2, '#2fa040');
      rect(g, x + 2, 30 + ((x / 4) % 3) * 4, 1, 1, '#145a1e');
    }
    rect(g, 0, 46, W, 2, '#145a1e');
    for (let i = 0; i < 5; i++) {
      const bx = BAY_CX[i] - 12;
      rect(g, bx, 24, 24, 24, '#0b2a8a');
      rect(g, bx, 24, 24, 2, '#0a1f60');
      rect(g, bx + 4, 38, 16, 6, '#1d6a2a');
      rect(g, bx + 6, 39, 12, 4, '#2d9a3a');
    }
    // median and start pavers
    for (const r of [ROW_MEDIAN, ROW_START]) {
      const y = GY + r * CELL;
      rect(g, 0, y, W, CELL, '#6b3fa0');
      for (let x = 0; x < W; x += 8) {
        rect(g, x, y + ((x / 8) % 2) * 8, 8, 8, '#7d4fb4');
        rect(g, x, y, 1, CELL, '#55307f');
      }
      rect(g, 0, y, W, 1, '#a07ad0');
      rect(g, 0, y + CELL - 1, W, 1, '#3a2060');
    }
    // road
    const ry = GY + 7 * CELL;
    rect(g, 0, ry, W, CELL * 5, '#26262c');
    for (let i = 0; i < 40; i++) rect(g, (i * 53) % W, ry + ((i * 29) % (CELL * 5)), 1, 1, '#34343c');
    for (let r = 8; r <= 11; r++) {
      const y = GY + r * CELL;
      for (let x = 2; x < W; x += 16) rect(g, x, y - 1, 8, 2, '#e8e070');
    }
    rect(g, 0, ry, W, 1, '#c8c8c8');
    rect(g, 0, ry + CELL * 5 - 1, W, 1, '#c8c8c8');
  }

  function drawLanes(g: CanvasRenderingContext2D): void {
    const frame = Math.floor(s.clock * 4) % 2;
    for (let li = 0; li < LANES.length; li++) {
      const l = LANES[li];
      const y = GY + l.row * CELL;
      const xs = s.lanes[li];
      const left = l.speed < 0;
      for (let gi = 0; gi < xs.length; gi++) {
        const ox = objX(xs[gi]);
        if (ox > W || ox + l.len < 0) continue;
        if (l.kind === 'log') drawLog(g, ox, y, l.len);
        else if (l.kind === 'turtle') {
          const sub = submerge(li, gi);
          for (let k = 0; k < l.len / CELL; k++) drawTurtle(g, ox + k * CELL, y, frame, sub, left);
        } else {
          g.drawImage(sp.vehicle[l.kind][left ? 1 : 0], Math.round(ox), y);
        }
      }
    }
  }

  function drawBays(g: CanvasRenderingContext2D): void {
    for (let i = 0; i < 5; i++) {
      const x = BAY_CX[i] - 8;
      if (s.bays[i]) drawHopper(g, sp, x, 30, 2, false);
      else if (s.fly === i && (s.flyTtl > 1.2 || Math.floor(s.clock * 8) % 2)) {
        g.drawImage(sp.fly, x + 3, 34 + Math.round(Math.sin(s.clock * 10)));
      }
    }
  }

  function drawDeath(g: CanvasRenderingContext2D): void {
    const t = s.phaseT;
    const x = Math.round(s.deathX);
    const y = s.deathY;
    if (s.deathKind === 1) {
      const r = Math.min(7, 2 + t * 10);
      const c = t < 0.9 ? '#ffffff' : '#6aa8ff';
      rect(g, x + 8 - r, y + 7, r * 2, 2, c);
      rect(g, x + 7, y + 8 - r, 2, r * 2, c);
      if (t > 0.3) {
        rect(g, x + 2, y + 2, 2, 2, c); rect(g, x + 12, y + 2, 2, 2, c);
        rect(g, x + 2, y + 12, 2, 2, c); rect(g, x + 12, y + 12, 2, 2, c);
      }
    } else {
      const stage = Math.min(3, Math.floor(t / 0.35));
      if (stage === 0) drawHopper(g, sp, x, y, s.dir, false);
      const red = stage < 2 ? '#ff4040' : '#bbbbbb';
      for (let i = 0; i < 6; i++) {
        rect(g, x + 2 + i * 2, y + 2 + i * 2, 2, 2, red);
        rect(g, x + 12 - i * 2, y + 2 + i * 2, 2, 2, red);
      }
      if (stage >= 2) {
        rect(g, x + 4, y + 3, 8, 7, '#e8e8e8');
        rect(g, x + 5, y + 10, 6, 3, '#e8e8e8');
        rect(g, x + 5, y + 5, 2, 2, '#111'); rect(g, x + 9, y + 5, 2, 2, '#111');
        rect(g, x + 7, y + 8, 2, 1, '#111');
      }
    }
  }

  function drawHud(g: CanvasRenderingContext2D): void {
    rect(g, 0, 0, W, 16, '#000');
    text(g, `${s.score}`.padStart(6, '0'), 4, 4, { color: '#ffffff' });
    text(g, 'HI', 96, 4, { color: '#ff5050' });
    text(g, `${Math.max(host.highScore, s.score)}`.padStart(6, '0'), 116, 4, { color: '#ffd23f' });
    text(g, `L${s.level}`, W - 4, 4, { color: '#7cf07c', align: 'right' });

    const by = H - 16;
    rect(g, 0, by, W, 16, '#000');
    const reserve = Math.max(0, s.lives - (s.phase === 'dying' ? 0 : 1));
    for (let i = 0; i < Math.min(reserve, 6); i++) {
      g.save();
      g.translate(4 + i * 10, by + 4);
      g.scale(0.5, 0.5);
      g.drawImage(sp.hopper[0], 0, 0);
      g.restore();
    }
    const frac = clamp(s.timer / LIFE_TIME, 0, 1);
    const bw = 96;
    const bx = W - 40 - bw;
    const col = frac > 0.5 ? '#46d046' : frac > 0.25 ? '#f2c81d' : '#ff4040';
    rect(g, bx - 1, by + 4, bw + 2, 8, '#333');
    rect(g, bx + bw * (1 - frac), by + 5, bw * frac, 6, col);
    text(g, 'TIME', W - 4, by + 4, { color: '#ffd23f', align: 'right' });
  }

  function drawMessage(g: CanvasRenderingContext2D): void {
    if (s.msgT <= 0 && s.phase !== 'over') return;
    const y = GY + ROW_MEDIAN * CELL + 4;
    const w = s.msg.length * 8 + 8;
    rect(g, W / 2 - w / 2, y - 2, w, 12, '#000');
    text(g, s.msg, W / 2, y, { color: s.phase === 'over' ? '#ff5050' : '#ffd23f', align: 'center' });
  }

  function draw(g: CanvasRenderingContext2D): void {
    drawBackground(g);
    drawLanes(g);
    drawBays(g);
    if (s.phase === 'play') {
      if (s.hop) {
        const h = s.hop;
        const t = Math.min(1, h.t);
        const x = h.fx + (h.tx - h.fx) * t;
        const y = GY + (h.frow + (h.trow - h.frow) * t) * CELL - Math.sin(t * Math.PI) * 3;
        drawHopper(g, sp, x, y, s.dir, true);
      } else {
        drawHopper(g, sp, s.x, GY + s.row * CELL, s.dir, false);
      }
    } else if (s.phase === 'dying') {
      drawDeath(g);
    }
    drawHud(g);
    drawMessage(g);
  }

  return {
    update,
    draw,
    save: () => (s.phase === 'over' ? undefined : (JSON.parse(JSON.stringify(s)) as unknown)),
  } satisfies Game;
};

export default createRoadHopper;
