import type { Game, GameFactory } from '../../shared/types';
import { circle, clear, rect, text } from '../../shared/draw';
import { clamp, rng } from '../../shared/util';

const W = 320;
const H = 480;
const R = 5;
const GRAV = 560;
const SUB = 10;
const MAX_V = 1000;
const MU = 0.12;
const LANE_X = 288;
const LANE_TOP = 175;
const OUTER_X = 308;
const PLUNGER_REST = 455;
const PLUNGER_TRAVEL = 15;
const HOME_X = 298;
const ARCH = { cx: 160, cy: 150, rx: 148, ry: 100 };
const BALLS = 3;
const SAVE_TIME = 8;
const BUMPER_R = 13;
const BUMPER_KICK = 330;
const SLING_KICK = 300;
const FLIP_LEN = 44;
const FLIP_UP_SPEED = 22;
const FLIP_DOWN_SPEED = 14;
const FLIP_SWING = 0.49;
const TILT_LIMIT = 3;
const EXTRA_FIRST = 50000;
const EXTRA_STEP = 100000;

type Kind = 'wall' | 'post' | 'sling' | 'drop' | 'stand' | 'gate';
interface Seg { ax: number; ay: number; bx: number; by: number; r: number; e: number; kind: Kind; id: number; oneWay: boolean; nx: number; ny: number }
interface Bumper { x: number; y: number; c: string; d: string }
interface Flipper { px: number; py: number; rest: number; up: number; a: number; w: number; left: boolean }
interface Sensor { x: number; y: number; r: number; kind: 'lane' | 'inlane' | 'outlane'; id: number; inside: boolean }
interface Ball { x: number; y: number; vx: number; vy: number }
interface Spark { x: number; y: number; vx: number; vy: number; life: number; c: string }

interface State {
  score: number;
  ball: number;
  extraBalls: number;
  extraAt: number;
  mult: number;
  bonus: number;
  lanes: boolean[];
  drops: boolean[];
  stands: boolean[];
  bx: number; by: number; bvx: number; bvy: number;
  saveT: number;
  saveArmed: boolean;
  tilted: boolean;
  tiltMeter: number;
  drainT: number;
  drainBonus: number;
}

function seg(ax: number, ay: number, bx: number, by: number, kind: Kind = 'wall', id = 0, e = 0.45, r = 0): Seg {
  const dx = bx - ax;
  const dy = by - ay;
  const l = Math.hypot(dx, dy) || 1;
  return { ax, ay, bx, by, r, e, kind, id, oneWay: false, nx: dy / l, ny: -dx / l };
}

const mx = (x: number): number => 300 - x;

const ARCH_PTS: [number, number][] = [];
for (let i = 0; i <= 28; i++) {
  const t = Math.PI + (i / 28) * Math.PI;
  ARCH_PTS.push([ARCH.cx + ARCH.rx * Math.cos(t), ARCH.cy + ARCH.ry * Math.sin(t)]);
}

const SLING_L = { a: [54, 318], b: [54, 368], c: [84, 388] } as const;

function buildSegs(): Seg[] {
  const s: Seg[] = [];
  for (let i = 0; i < ARCH_PTS.length - 1; i++) {
    s.push(seg(ARCH_PTS[i][0], ARCH_PTS[i][1], ARCH_PTS[i + 1][0], ARCH_PTS[i + 1][1]));
  }
  s.push(seg(12, 150, 12, 490));
  s.push(seg(OUTER_X, 150, OUTER_X, 490));
  s.push(seg(LANE_X, LANE_TOP, LANE_X, 490));
  const gate = seg(LANE_X, LANE_TOP - 3, OUTER_X, 150, 'gate', 0, 0.3);
  gate.oneWay = true;
  s.push(gate);

  // inlane / outlane guides
  s.push(seg(36, 340, 36, 490), seg(36, 384, 92, 412, 'wall', 0, 0.3));
  s.push(seg(mx(36), 340, mx(36), 490), seg(mx(36), 384, mx(92), 412, 'wall', 0, 0.3));

  // slingshots
  const { a, b, c } = SLING_L;
  s.push(seg(a[0], a[1], b[0], b[1], 'wall', 0, 0.5), seg(b[0], b[1], c[0], c[1], 'wall', 0, 0.5));
  s.push(seg(a[0], a[1], c[0], c[1], 'sling', 0, 0.6));
  s.push(seg(mx(a[0]), a[1], mx(b[0]), b[1], 'wall', 0, 0.5), seg(mx(b[0]), b[1], mx(c[0]), c[1], 'wall', 0, 0.5));
  s.push(seg(mx(c[0]), c[1], mx(a[0]), a[1], 'sling', 1, 0.6));

  // top rollover lane guides
  for (const x of [105, 135, 165, 195]) s.push(seg(x, 74, x, 100, 'post', 0, 0.5, 2));

  // drop target bank (left wall)
  s.push(seg(12, 220, 22, 226), seg(15, 226, 15, 282), seg(22, 282, 12, 288));
  for (let i = 0; i < 4; i++) s.push(seg(22, 226 + i * 14, 22, 240 + i * 14, 'drop', i, 0.35));

  // standup bank (right, against lane wall)
  s.push(seg(LANE_X, 222, 278, 228), seg(278, 270, LANE_X, 276));
  for (let i = 0; i < 3; i++) s.push(seg(278, 228 + i * 14, 278, 242 + i * 14, 'stand', i, 0.35));
  return s;
}

const SEGS = buildSegs();

const BUMPERS: Bumper[] = [
  { x: 118, y: 165, c: '#ff3860', d: '#7a1029' },
  { x: 182, y: 165, c: '#3ec1ff', d: '#0f4a6e' },
  { x: 150, y: 208, c: '#ffd23f', d: '#7a5c00' },
];

const LANE_X_POS = [120, 150, 180];

function makeSensors(): Sensor[] {
  return [
    ...LANE_X_POS.map((x, i): Sensor => ({ x, y: 88, r: 8, kind: 'lane', id: i, inside: false })),
    { x: 45, y: 352, r: 7, kind: 'inlane', id: 0, inside: false },
    { x: mx(45), y: 352, r: 7, kind: 'inlane', id: 1, inside: false },
    { x: 24, y: 372, r: 8, kind: 'outlane', id: 0, inside: false },
    { x: mx(24), y: 372, r: 8, kind: 'outlane', id: 1, inside: false },
  ];
}

const STARS: [number, number, number][] = (() => {
  const r = rng(1977);
  const out: [number, number, number][] = [];
  for (let i = 0; i < 90; i++) out.push([12 + r() * 276, 50 + r() * 430, r()]);
  return out;
})();

const fmt = (n: number): string => Math.floor(n).toLocaleString('en-US');

function isState(v: unknown): v is State {
  if (!v || typeof v !== 'object') return false;
  const o = v as Partial<State>;
  return typeof o.score === 'number' && typeof o.ball === 'number' && Array.isArray(o.lanes) && o.lanes.length === 3 &&
    Array.isArray(o.drops) && o.drops.length === 4 && Array.isArray(o.stands) && o.stands.length === 3 &&
    [o.bx, o.by, o.bvx, o.bvy].every((n) => typeof n === 'number' && Number.isFinite(n));
}

const createPinball: GameFactory = (host, saved) => {
  const { input, sfx } = host;

  function fresh(): State {
    return {
      score: 0, ball: 1, extraBalls: 0, extraAt: EXTRA_FIRST, mult: 1, bonus: 0,
      lanes: [false, false, false], drops: [false, false, false, false], stands: [false, false, false],
      bx: HOME_X, by: PLUNGER_REST - R, bvx: 0, bvy: 0,
      saveT: 0, saveArmed: true, tilted: false, tiltMeter: 0, drainT: 0, drainBonus: 0,
    };
  }

  const s: State = isState(saved) ? { ...fresh(), ...saved } : fresh();
  const ball: Ball = { x: s.bx, y: s.by, vx: s.bvx, vy: s.bvy };
  const flippers: Flipper[] = [
    { px: 98, py: 418, rest: FLIP_SWING, up: -FLIP_SWING, a: FLIP_SWING, w: 0, left: true },
    { px: mx(98), py: 418, rest: Math.PI - FLIP_SWING, up: Math.PI + FLIP_SWING, a: Math.PI - FLIP_SWING, w: 0, left: false },
  ];
  const sensors = makeSensors();
  const bumperFlash = [0, 0, 0];
  const bumperCd = [0, 0, 0];
  const slingFlash = [0, 0];
  const laneFlash = [0, 0, 0];
  const sideFlash = [0, 0, 0, 0];
  let sparks: Spark[] = [];
  let pull = 0;
  let plungeHeld = false;
  let mousePlunge = false;
  let prevLeft = false;
  let prevRight = false;
  let msg = isState(saved) ? 'CONTINUE' : 'BALL 1';
  let msgT = 2;
  let stillT = 0;
  let dropResetT = 0;
  let standResetT = 0;
  let shake = 0;
  let gateFlash = 0;
  let wallSndCd = 0;
  let time = 0;
  let over = false;

  const inLane = (): boolean => ball.x > LANE_X && ball.y > LANE_TOP - 4;
  const plungerTop = (): number => PLUNGER_REST + pull * PLUNGER_TRAVEL;

  function showMsg(m: string, t = 2): void { msg = m; msgT = t; }

  function addScore(n: number): void {
    if (s.tilted) return;
    s.score += n;
    if (s.score >= s.extraAt) {
      s.extraAt += EXTRA_STEP;
      s.extraBalls++;
      showMsg('EXTRA BALL', 2.5);
      sfx.win();
    }
  }

  function burst(x: number, y: number, c: string, n: number): void {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = 40 + Math.random() * 90;
      sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.25 + Math.random() * 0.3, c });
    }
  }

  function resetBall(): void {
    ball.x = HOME_X;
    ball.y = PLUNGER_REST - R;
    ball.vx = 0;
    ball.vy = 0;
    stillT = 0;
    for (const sn of sensors) sn.inside = false;
  }

  /** Resolves velocity against a surface moving at (svx, svy); returns approach speed (0 if separating). */
  function resolve(nx: number, ny: number, e: number, svx = 0, svy = 0): number {
    let rvx = ball.vx - svx;
    let rvy = ball.vy - svy;
    const vn = rvx * nx + rvy * ny;
    if (vn >= 0) return 0;
    const ee = -vn < 30 ? 0 : e;
    const jn = -(1 + ee) * vn;
    rvx += jn * nx;
    rvy += jn * ny;
    const tx = -ny;
    const ty = nx;
    const vt = rvx * tx + rvy * ty;
    const f = Math.min(Math.abs(vt), MU * jn) * Math.sign(vt);
    rvx -= f * tx;
    rvy -= f * ty;
    ball.vx = rvx + svx;
    ball.vy = rvy + svy;
    return -vn;
  }

  /** Circle-vs-capsule test; pushes the ball out. Returns contact normal or null. */
  function contact(ax: number, ay: number, bx: number, by: number, rad: number, rad2 = rad): { nx: number; ny: number; cx: number; cy: number } | null {
    const dx = bx - ax;
    const dy = by - ay;
    const len2 = dx * dx + dy * dy || 1;
    const t = clamp(((ball.x - ax) * dx + (ball.y - ay) * dy) / len2, 0, 1);
    const cx = ax + t * dx;
    const cy = ay + t * dy;
    const r = R + rad + (rad2 - rad) * t;
    let nx = ball.x - cx;
    let ny = ball.y - cy;
    const d2 = nx * nx + ny * ny;
    if (d2 >= r * r) return null;
    const d = Math.sqrt(d2);
    if (d < 1e-6) {
      const l = Math.sqrt(len2);
      nx = -dy / l;
      ny = dx / l;
    } else {
      nx /= d;
      ny /= d;
    }
    ball.x = cx + nx * r;
    ball.y = cy + ny * r;
    return { nx, ny, cx, cy };
  }

  function segActive(sg: Seg): boolean {
    if (sg.kind === 'drop') return !s.drops[sg.id];
    return true;
  }

  function collideSegs(): void {
    for (const sg of SEGS) {
      if (!segActive(sg)) continue;
      if (sg.oneWay && (ball.x - sg.ax) * sg.nx + (ball.y - sg.ay) * sg.ny <= 0) continue;
      const c = contact(sg.ax, sg.ay, sg.bx, sg.by, sg.r);
      if (!c) continue;
      const imp = resolve(c.nx, c.ny, sg.e);
      switch (sg.kind) {
        case 'sling':
          if (!s.tilted && imp > 40 && slingFlash[sg.id] < 0.15 && c.nx * sg.nx + c.ny * sg.ny > 0.5) {
            ball.vx += sg.nx * SLING_KICK;
            ball.vy += sg.ny * SLING_KICK;
            slingFlash[sg.id] = 0.25;
            addScore(10);
            sfx.tone(260, 0.06, 'sawtooth', 0.14, 120);
          }
          break;
        case 'drop':
          if (!s.tilted) {
            s.drops[sg.id] = true;
            addScore(250);
            s.bonus++;
            sfx.tone(820, 0.06, 'square', 0.15, 380);
            burst(20, sg.ay + 7, '#ffd23f', 5);
            if (s.drops.every(Boolean)) {
              addScore(5000);
              s.bonus += 3;
              showMsg('DROPS 5,000');
              sfx.tone(523, 0.3, 'square', 0.15, 1046);
              dropResetT = 1.2;
            }
          }
          break;
        case 'stand':
          if (!s.tilted && imp > 30) {
            const isNew = !s.stands[sg.id];
            s.stands[sg.id] = true;
            addScore(isNew ? 500 : 100);
            if (isNew) s.bonus++;
            sfx.tone(isNew ? 980 : 600, 0.05, 'square', 0.14);
            if (isNew && s.stands.every(Boolean)) {
              addScore(10000);
              showMsg('JACKPOT 10,000');
              sfx.win();
              standResetT = 1.5;
            }
          }
          break;
        case 'gate':
          gateFlash = 0.2;
          break;
        case 'post':
          if (c.ny < -0.9 && Math.abs(ball.vx) < 20) ball.vx += c.nx >= 0 ? 25 : -25;
          break;
        default:
          if (imp > 220 && wallSndCd <= 0) {
            sfx.tone(160, 0.02, 'square', 0.05);
            wallSndCd = 0.08;
          }
      }
    }
  }

  function collideBumpers(): void {
    for (let i = 0; i < BUMPERS.length; i++) {
      const bp = BUMPERS[i];
      const dx = ball.x - bp.x;
      const dy = ball.y - bp.y;
      const rr = R + BUMPER_R;
      const d2 = dx * dx + dy * dy;
      if (d2 >= rr * rr) continue;
      const d = Math.sqrt(d2) || 1;
      const nx = d2 > 1e-9 ? dx / d : 0;
      const ny = d2 > 1e-9 ? dy / d : -1;
      ball.x = bp.x + nx * rr;
      ball.y = bp.y + ny * rr;
      resolve(nx, ny, 0.4);
      if (s.tilted) continue;
      const vn = ball.vx * nx + ball.vy * ny;
      if (vn < BUMPER_KICK) {
        ball.vx += nx * (BUMPER_KICK - vn);
        ball.vy += ny * (BUMPER_KICK - vn);
      }
      if (bumperCd[i] <= 0) {
        bumperCd[i] = 0.08;
        bumperFlash[i] = 0.3;
        addScore(100);
        burst(bp.x + nx * BUMPER_R, bp.y + ny * BUMPER_R, bp.c, 6);
        sfx.tone(440 + i * 110, 0.07, 'square', 0.16, 220 + i * 60);
      }
    }
  }

  function collideFlippers(): void {
    for (const f of flippers) {
      const tx = f.px + Math.cos(f.a) * FLIP_LEN;
      const ty = f.py + Math.sin(f.a) * FLIP_LEN;
      const c = contact(f.px, f.py, tx, ty, 6, 3);
      if (!c) continue;
      const rx = c.cx - f.px;
      const ry = c.cy - f.py;
      resolve(c.nx, c.ny, 0.3, -ry * f.w, rx * f.w);
    }
  }

  function collidePlunger(): void {
    if (ball.x <= LANE_X) return;
    const top = plungerTop();
    if (ball.y + R > top) {
      ball.y = top - R;
      if (ball.vy > 0) ball.vy = ball.vy > 60 ? -ball.vy * 0.25 : 0;
    }
  }

  function moveFlippers(dt: number, leftOn: boolean, rightOn: boolean): void {
    for (const f of flippers) {
      const on = f.left ? leftOn : rightOn;
      const target = on ? f.up : f.rest;
      const diff = target - f.a;
      const step = (on ? FLIP_UP_SPEED : FLIP_DOWN_SPEED) * dt;
      if (Math.abs(diff) <= step) {
        f.w = diff / dt;
        f.a = target;
      } else {
        f.w = Math.sign(diff) * (on ? FLIP_UP_SPEED : FLIP_DOWN_SPEED);
        f.a += f.w * dt;
      }
    }
  }

  function checkSensors(): void {
    for (const sn of sensors) {
      const inside = (ball.x - sn.x) ** 2 + (ball.y - sn.y) ** 2 < sn.r * sn.r;
      if (inside && !sn.inside && !s.tilted) {
        if (sn.kind === 'lane') {
          laneFlash[sn.id] = 0.4;
          const fresh = !s.lanes[sn.id];
          s.lanes[sn.id] = true;
          addScore(fresh ? 1000 : 200);
          if (fresh) s.bonus++;
          sfx.tone(1200, 0.06, 'triangle', 0.15, 1600);
          if (s.lanes.every(Boolean)) {
            s.lanes = [false, false, false];
            if (s.mult < 5) {
              s.mult++;
              showMsg(`${s.mult}X BONUS`);
            } else {
              addScore(5000);
              showMsg('LANES 5,000');
            }
            addScore(2000);
            sfx.tone(660, 0.25, 'square', 0.15, 1320);
          }
        } else if (sn.kind === 'inlane') {
          sideFlash[sn.id + 1] = 0.6;
          addScore(500);
          s.bonus++;
          sfx.tone(900, 0.05, 'triangle', 0.12, 1100);
        } else {
          sideFlash[sn.id === 0 ? 0 : 3] = 0.8;
          addScore(2500);
          sfx.tone(300, 0.2, 'triangle', 0.12, 150);
        }
      }
      sn.inside = inside;
    }
  }

  function physicsStep(dt: number, leftOn: boolean, rightOn: boolean): void {
    moveFlippers(dt, leftOn, rightOn);
    ball.vy += GRAV * dt;
    const sp = Math.hypot(ball.vx, ball.vy);
    if (sp > MAX_V) {
      ball.vx *= MAX_V / sp;
      ball.vy *= MAX_V / sp;
    }
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    collideSegs();
    collideBumpers();
    collideFlippers();
    collidePlunger();
    checkSensors();
  }

  function nudge(): void {
    if (s.drainT > 0 || s.tilted) return;
    shake = 0.25;
    if (!inLane()) {
      ball.vx += (Math.random() < 0.5 ? -1 : 1) * (30 + Math.random() * 30);
      ball.vy -= 70;
    }
    s.tiltMeter += 1;
    sfx.noise(0.08, 0.15, 400);
    if (s.tiltMeter > TILT_LIMIT) {
      s.tilted = true;
      s.saveT = 0;
      showMsg('TILT', 99);
      sfx.boom();
    } else if (s.tiltMeter > TILT_LIMIT - 1.2) {
      showMsg('DANGER', 1.2);
      sfx.tone(200, 0.2, 'square', 0.15);
    }
  }

  function startDrain(): void {
    s.drainT = 2.6;
    s.drainBonus = s.tilted ? 0 : s.bonus * 1000 * s.mult;
    s.saveT = 0;
    showMsg(s.tilted ? 'TILT' : `BONUS ${fmt(s.drainBonus)}`, 2.6);
    sfx.lose();
    resetBall();
  }

  function finishDrain(): void {
    s.drainT = 0;
    s.tilted = false;
    addScore(s.drainBonus);
    s.drainBonus = 0;
    s.bonus = 0;
    s.mult = 1;
    s.tiltMeter = 0;
    if (s.extraBalls > 0) {
      s.extraBalls--;
      showMsg('SHOOT AGAIN');
      sfx.pickup();
    } else {
      s.ball++;
      if (s.ball > BALLS) {
        s.ball = BALLS;
        over = true;
        host.gameOver({ score: s.score, message: `Final score ${fmt(s.score)}` });
        return;
      }
      showMsg(`BALL ${s.ball}`);
    }
    s.saveArmed = true;
    resetBall();
    host.requestSave();
  }

  function fire(): void {
    if (pull > 0.04 && inLane() && ball.y + R >= plungerTop() - 4) {
      ball.y = PLUNGER_REST - R;
      ball.vx = 0;
      ball.vy = -(250 + 680 * pull);
      sfx.noise(0.15, 0.2, 1500);
    }
    pull = 0;
  }

  return {
    update(dt) {
      time += dt;
      for (let i = 0; i < 3; i++) {
        bumperFlash[i] = Math.max(0, bumperFlash[i] - dt);
        bumperCd[i] = Math.max(0, bumperCd[i] - dt);
        laneFlash[i] = Math.max(0, laneFlash[i] - dt);
      }
      for (let i = 0; i < 2; i++) slingFlash[i] = Math.max(0, slingFlash[i] - dt);
      for (let i = 0; i < 4; i++) sideFlash[i] = Math.max(0, sideFlash[i] - dt);
      msgT = Math.max(0, msgT - dt);
      shake = Math.max(0, shake - dt);
      gateFlash = Math.max(0, gateFlash - dt);
      wallSndCd -= dt;
      s.tiltMeter = Math.max(0, s.tiltMeter - 0.4 * dt);
      for (const p of sparks) { p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; }
      sparks = sparks.filter((p) => p.life > 0);
      host.setStatus(`Score ${fmt(s.score)}   Ball ${s.ball}/${BALLS}   ${s.mult}X   Best ${fmt(Math.max(host.highScore, s.score))}`);
      if (over) return;

      // input
      const m = input.mouse;
      const playing = s.drainT <= 0;
      if (input.clicked() && playing && inLane()) mousePlunge = true;
      if (!m.down) mousePlunge = false;
      const plungeNow = input.down('ArrowDown') || input.down('Space') || mousePlunge;
      if (plungeNow) pull = Math.min(1, pull + dt * 1.0);
      else if (plungeHeld) fire();
      plungeHeld = plungeNow;

      const live = playing && !s.tilted;
      const leftOn = live && (input.down('ShiftLeft') || input.down('KeyZ') || (m.down && !mousePlunge));
      const rightOn = live && (input.down('ShiftRight') || input.down('Slash') || m.rightDown);
      if (leftOn && !prevLeft) {
        sfx.tone(140, 0.04, 'square', 0.1, 90);
        s.lanes = [s.lanes[1], s.lanes[2], s.lanes[0]];
      }
      if (rightOn && !prevRight) {
        sfx.tone(150, 0.04, 'square', 0.1, 95);
        s.lanes = [s.lanes[2], s.lanes[0], s.lanes[1]];
      }
      prevLeft = leftOn;
      prevRight = rightOn;
      if (input.pressed('KeyT')) nudge();

      if (!playing) {
        const sub = dt / SUB;
        for (let k = 0; k < SUB; k++) moveFlippers(sub, false, false);
        s.drainT -= dt;
        if (s.drainT <= 0) finishDrain();
        return;
      }

      // targets reset
      if (dropResetT > 0) {
        dropResetT -= dt;
        const near = ball.x < 44 && ball.y > 200 && ball.y < 305;
        if (dropResetT <= 0) {
          if (near) dropResetT = 0.1;
          else { s.drops = [false, false, false, false]; sfx.tone(300, 0.1, 'square', 0.1, 600); }
        }
      }
      if (standResetT > 0) {
        standResetT -= dt;
        if (standResetT <= 0) s.stands = [false, false, false];
      }

      const sub = dt / SUB;
      for (let k = 0; k < SUB; k++) physicsStep(sub, leftOn, rightOn);

      // NaN / escape failsafe
      if (![ball.x, ball.y, ball.vx, ball.vy].every(Number.isFinite) || ball.x < 4 || ball.x > W - 4 || ball.y < 40) {
        resetBall();
      }

      const lane = inLane();
      if (!lane && s.saveArmed) {
        s.saveArmed = false;
        s.saveT = SAVE_TIME;
      }
      if (!lane) s.saveT = Math.max(0, s.saveT - dt);

      // anti-stuck: a motionless ball outside the lane gets a kick unless the player is cradling it
      const speed = Math.hypot(ball.vx, ball.vy);
      if (!lane && speed < 12) stillT += dt;
      else stillT = 0;
      if (stillT > 3 && !leftOn && !rightOn) {
        ball.vx = (Math.random() < 0.5 ? -1 : 1) * (60 + Math.random() * 60);
        ball.vy = -220;
        stillT = 0;
        shake = 0.2;
      }

      if (ball.y > H + 10) {
        if (!s.tilted && s.saveT > 0) {
          s.saveT = 0;
          resetBall();
          showMsg('BALL SAVED');
          sfx.pickup();
        } else {
          startDrain();
        }
      }
    },

    draw(g) {
      clear(g, '#05040a');
      g.save();
      if (shake > 0) g.translate(Math.round((Math.random() - 0.5) * 4), Math.round((Math.random() - 0.5) * 3));

      // playfield
      g.beginPath();
      g.moveTo(12, H);
      for (const [x, y] of ARCH_PTS) g.lineTo(x, y);
      g.lineTo(OUTER_X, H);
      g.closePath();
      const grad = g.createLinearGradient(0, 50, 0, H);
      grad.addColorStop(0, '#1d1145');
      grad.addColorStop(0.55, '#120c33');
      grad.addColorStop(1, '#090718');
      g.fillStyle = grad;
      g.fill();
      g.save();
      g.clip();
      for (const [x, y, b] of STARS) {
        const tw = 0.3 + 0.7 * Math.abs(Math.sin(time * (0.5 + b) + b * 9));
        g.globalAlpha = 0.25 + 0.35 * tw * b;
        rect(g, x, y, 1, 1, b > 0.8 ? '#ffe9a8' : '#9fb4ff');
      }
      g.globalAlpha = 1;
      rect(g, LANE_X, LANE_TOP, OUTER_X - LANE_X, H - LANE_TOP, '#07051a');
      // big center ring insert
      g.strokeStyle = 'rgba(120,90,255,0.25)';
      g.lineWidth = 2;
      g.beginPath();
      g.arc(150, 300, 46, 0, Math.PI * 2);
      g.stroke();
      g.restore();

      drawInserts(g);
      drawWalls(g);
      drawSlings(g);
      drawTargets(g);
      for (let i = 0; i < BUMPERS.length; i++) drawBumper(g, i);
      drawPlunger(g);
      for (const f of flippers) drawFlipper(g, f);

      if (s.drainT <= 0 || ball.x > LANE_X) {
        circle(g, ball.x + 2, ball.y + 2, R, 'rgba(0,0,0,0.45)');
        const bg = g.createRadialGradient(ball.x - 2, ball.y - 2, 0.5, ball.x, ball.y, R);
        bg.addColorStop(0, '#ffffff');
        bg.addColorStop(0.4, '#d4dbe8');
        bg.addColorStop(1, '#6b7489');
        g.fillStyle = bg;
        g.beginPath();
        g.arc(ball.x, ball.y, R, 0, Math.PI * 2);
        g.fill();
      }

      for (const p of sparks) {
        g.globalAlpha = clamp(p.life * 3, 0, 1);
        rect(g, p.x, p.y, 2, 2, p.c);
      }
      g.globalAlpha = 1;
      g.restore();

      drawHud(g);

      if (s.tilted) {
        const on = Math.floor(time * 3) % 2 === 0;
        if (on) text(g, 'TILT', 150, 250, { size: 24, color: '#ff3860', align: 'center', shadow: '#000' });
      }
    },

    save() {
      if (over) return undefined;
      s.bx = ball.x;
      s.by = ball.y;
      s.bvx = ball.vx;
      s.bvy = ball.vy;
      return {
        ...s,
        lanes: [...s.lanes], drops: [...s.drops], stands: [...s.stands],
      };
    },
  } satisfies Game;

  // ---------- drawing helpers ----------

  function lamp(g: CanvasRenderingContext2D, x: number, y: number, r: number, on: string, off: string, lit: boolean): void {
    if (lit) {
      g.globalAlpha = 0.25;
      circle(g, x, y, r + 4, on);
      g.globalAlpha = 1;
      circle(g, x, y, r, on);
      circle(g, x - r * 0.3, y - r * 0.3, r * 0.35, 'rgba(255,255,255,0.75)');
    } else {
      circle(g, x, y, r, off);
      circle(g, x - r * 0.3, y - r * 0.3, r * 0.3, 'rgba(255,255,255,0.12)');
    }
  }

  function arrow(g: CanvasRenderingContext2D, x: number, y: number, dx: number, dy: number, color: string): void {
    const px = -dy;
    const py = dx;
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(x + dx * 8, y + dy * 8);
    g.lineTo(x - dx * 5 + px * 6, y - dy * 5 + py * 6);
    g.lineTo(x - dx * 2, y - dy * 2);
    g.lineTo(x - dx * 5 - px * 6, y - dy * 5 - py * 6);
    g.closePath();
    g.fill();
  }

  function drawInserts(g: CanvasRenderingContext2D): void {
    const blink = Math.floor(time * 4) % 2 === 0;
    // rollover lane lamps
    for (let i = 0; i < 3; i++) {
      const x = LANE_X_POS[i];
      lamp(g, x, 112, 4, '#5cff8d', '#123d22', s.lanes[i] || (laneFlash[i] > 0 && blink));
      rect(g, x - 1, 80, 2, 14, 'rgba(255,255,255,0.08)');
    }
    // multiplier lamps
    for (let i = 0; i < 4; i++) {
      const m = i + 2;
      const x = 112 + i * 26;
      const lit = s.mult >= m;
      const col = ['#ffd23f', '#ff9a1f', '#ff5b3a', '#ff3860'][i];
      if (lit) {
        g.globalAlpha = 0.25;
        rect(g, x - 13, 287, 26, 16, col);
        g.globalAlpha = 1;
      }
      rect(g, x - 10, 290, 20, 10, lit ? col : '#33202a');
      text(g, `${m}X`, x + 1, 291, { color: lit ? '#1a0b00' : '#6b4a55', align: 'center' });
    }
    // bonus ladder
    text(g, 'BONUS', 150, 310, { color: '#7d6cff', align: 'center' });
    for (let i = 0; i < 10; i++) {
      lamp(g, 114 + i * 8, 324, 2.5, '#b9a9ff', '#2a2350', s.bonus > i);
    }
    // feature arrows
    const dropsLeft = s.drops.some((d) => !d);
    arrow(g, 44, 254, -1, 0, dropsLeft && blink ? '#ffd23f' : '#4a3b10');
    const standsLeft = s.stands.some((d) => !d);
    arrow(g, 258, 249, 1, 0, standsLeft && !blink ? '#5cff8d' : '#153d22');
    arrow(g, 150, 136, 0, -1, s.lanes.some((l) => !l) && blink ? '#5cff8d' : '#153d22');
    // inlane / outlane lamps
    lamp(g, 24, 395, 3.5, '#ff3860', '#3d1020', sideFlash[0] > 0);
    lamp(g, 45, 330, 3.5, '#3ec1ff', '#0f2c40', sideFlash[1] > 0);
    lamp(g, mx(45), 330, 3.5, '#3ec1ff', '#0f2c40', sideFlash[2] > 0);
    lamp(g, mx(24), 395, 3.5, '#ff3860', '#3d1020', sideFlash[3] > 0);
    // shoot again / ball save
    const shootLit = s.extraBalls > 0 || (s.saveT > 0 && (s.saveT > 2 || blink));
    if (shootLit) {
      g.globalAlpha = 0.3;
      rect(g, 104, 456, 92, 14, '#ff9a1f');
      g.globalAlpha = 1;
    }
    rect(g, 106, 458, 88, 10, shootLit ? '#ff9a1f' : '#2e1c0a');
    text(g, 'SHOOT AGAIN', 150, 459, { color: shootLit ? '#1a0b00' : '#5c3d1c', align: 'center' });
    // table name
    text(g, 'STAR', 150, 248, { color: 'rgba(255,210,63,0.55)', align: 'center' });
    text(g, 'QUEST', 150, 258, { color: 'rgba(255,210,63,0.55)', align: 'center' });
  }

  function drawWalls(g: CanvasRenderingContext2D): void {
    g.lineCap = 'round';
    g.lineJoin = 'round';
    for (const pass of [0, 1]) {
      g.strokeStyle = pass === 0 ? '#1c2340' : '#9fb0d8';
      g.lineWidth = pass === 0 ? 5 : 2;
      g.beginPath();
      for (const sg of SEGS) {
        if (sg.kind !== 'wall') continue;
        if (sg.ax === 15 && sg.bx === 15) continue;
        g.moveTo(sg.ax, sg.ay);
        g.lineTo(sg.bx, sg.by);
      }
      g.stroke();
    }
    // rollover guide posts
    for (const sg of SEGS) {
      if (sg.kind !== 'post') continue;
      g.strokeStyle = '#d6dcf0';
      g.lineWidth = 4;
      g.beginPath();
      g.moveTo(sg.ax, sg.ay);
      g.lineTo(sg.bx, sg.by);
      g.stroke();
      circle(g, sg.ax, sg.ay, 2.5, '#ff3860');
    }
    // gate
    g.strokeStyle = gateFlash > 0 ? '#ffffff' : '#ffd23f';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(LANE_X, LANE_TOP - 3);
    g.lineTo(OUTER_X, 150);
    g.stroke();
  }

  function drawSlings(g: CanvasRenderingContext2D): void {
    const { a, b, c } = SLING_L;
    for (let i = 0; i < 2; i++) {
      const X = (x: number): number => (i === 0 ? x : mx(x));
      const fl = slingFlash[i] > 0;
      g.fillStyle = fl ? '#ffe0e6' : '#c81e4a';
      g.beginPath();
      g.moveTo(X(a[0]), a[1]);
      g.lineTo(X(b[0]), b[1]);
      g.lineTo(X(c[0]), c[1]);
      g.closePath();
      g.fill();
      g.fillStyle = fl ? '#ffffff' : '#ff6b8e';
      g.beginPath();
      g.moveTo(X(a[0] + 4), a[1] + 14);
      g.lineTo(X(a[0] + 4), b[1] - 4);
      g.lineTo(X(c[0] - 12), c[1] - 9);
      g.closePath();
      g.fill();
      g.strokeStyle = '#f4f4f8';
      g.lineWidth = 3;
      g.beginPath();
      const bulge = fl ? 3 : 0;
      const midx = (X(a[0]) + X(c[0])) / 2 + (i === 0 ? bulge : -bulge);
      g.moveTo(X(a[0]), a[1]);
      g.quadraticCurveTo(midx, (a[1] + c[1]) / 2 - bulge, X(c[0]), c[1]);
      g.stroke();
      circle(g, X(a[0]), a[1], 3, '#d6dcf0');
      circle(g, X(b[0]), b[1], 3, '#d6dcf0');
      circle(g, X(c[0]), c[1], 3, '#d6dcf0');
    }
  }

  function drawTargets(g: CanvasRenderingContext2D): void {
    rect(g, 12, 224, 4, 62, '#2a2f4a');
    for (let i = 0; i < 4; i++) {
      const y = 227 + i * 14;
      if (s.drops[i]) rect(g, 15, y + 1, 6, 11, '#141020');
      else {
        rect(g, 15, y, 7, 12, '#ffd23f');
        rect(g, 15, y, 7, 2, '#fff3b0');
        rect(g, 20, y, 2, 12, '#b38900');
      }
    }
    rect(g, 284, 224, 4, 50, '#2a2f4a');
    for (let i = 0; i < 3; i++) {
      const y = 229 + i * 14;
      const lit = s.stands[i];
      rect(g, 278, y, 7, 12, lit ? '#5cff8d' : '#1f6b3a');
      rect(g, 278, y, 2, 12, lit ? '#d4ffe2' : '#2f8a50');
      if (lit) {
        g.globalAlpha = 0.25;
        rect(g, 272, y - 2, 14, 16, '#5cff8d');
        g.globalAlpha = 1;
      }
    }
  }

  function drawBumper(g: CanvasRenderingContext2D, i: number): void {
    const bp = BUMPERS[i];
    const fl = bumperFlash[i] > 0;
    if (fl) {
      g.globalAlpha = 0.35;
      circle(g, bp.x, bp.y, BUMPER_R + 8, bp.c);
      g.globalAlpha = 1;
    }
    circle(g, bp.x + 2, bp.y + 3, BUMPER_R + 1, 'rgba(0,0,0,0.5)');
    circle(g, bp.x, bp.y, BUMPER_R + 1, '#e8ecf8');
    circle(g, bp.x, bp.y, BUMPER_R - 1, fl ? '#ffffff' : bp.d);
    circle(g, bp.x, bp.y, BUMPER_R - 4, fl ? bp.c : bp.c);
    circle(g, bp.x, bp.y, BUMPER_R - 8, fl ? '#ffffff' : '#f4f4f8');
    circle(g, bp.x - 2, bp.y - 2, 1.5, '#ffffff');
  }

  function drawPlunger(g: CanvasRenderingContext2D): void {
    const top = plungerTop();
    const x0 = LANE_X + 3;
    const x1 = OUTER_X - 3;
    rect(g, x0, top, x1 - x0, 4, '#d6dcf0');
    rect(g, x0, top, x1 - x0, 1, '#ffffff');
    rect(g, HOME_X - 1, top + 4, 3, H - top, '#8b93ad');
    g.strokeStyle = '#c0c6d8';
    g.lineWidth = 1;
    g.beginPath();
    const coils = 6;
    const span = H - (top + 4);
    for (let k = 0; k <= coils * 2; k++) {
      const y = top + 4 + (k / (coils * 2)) * span;
      const x = HOME_X + (k % 2 === 0 ? -6 : 6);
      if (k === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.stroke();
    if (pull > 0) {
      rect(g, LANE_X + 2, 300, 3, 100, '#1c1630');
      const h = Math.round(pull * 100);
      rect(g, LANE_X + 2, 400 - h, 3, h, pull > 0.9 ? '#ff3860' : '#ffd23f');
    }
  }

  function drawFlipper(g: CanvasRenderingContext2D, f: Flipper): void {
    const tx = f.px + Math.cos(f.a) * FLIP_LEN;
    const ty = f.py + Math.sin(f.a) * FLIP_LEN;
    const nx = -Math.sin(f.a);
    const ny = Math.cos(f.a);
    const shape = (grow: number, color: string): void => {
      const r0 = 6 + grow;
      const r1 = 3 + grow;
      g.fillStyle = color;
      g.beginPath();
      g.moveTo(f.px + nx * r0, f.py + ny * r0);
      g.lineTo(tx + nx * r1, ty + ny * r1);
      g.lineTo(tx - nx * r1, ty - ny * r1);
      g.lineTo(f.px - nx * r0, f.py - ny * r0);
      g.closePath();
      g.fill();
      circle(g, f.px, f.py, r0, color);
      circle(g, tx, ty, r1, color);
    };
    g.save();
    g.translate(2, 3);
    shape(1, 'rgba(0,0,0,0.45)');
    g.restore();
    shape(1.5, s.tilted ? '#555a6e' : '#e8364f');
    shape(0, '#f4f4f8');
    circle(g, f.px, f.py, 2, '#8b93ad');
  }

  function drawHud(g: CanvasRenderingContext2D): void {
    rect(g, 0, 0, W, 46, '#000');
    rect(g, 4, 3, W - 8, 40, '#1a0b00');
    const showMsgNow = msgT > 0 && (msgT > 0.6 || Math.floor(time * 8) % 2 === 0);
    const big = showMsgNow ? msg : fmt(s.score);
    const size = big.length * 16 <= W - 16 ? 16 : 8;
    text(g, big, W / 2, size === 16 ? 7 : 11, { size, color: showMsgNow ? '#ffd23f' : '#ff8c1a', align: 'center' });
    text(g, `BALL ${s.ball}`, 10, 30, { color: '#ff8c1a' });
    for (let i = 0; i < Math.min(s.extraBalls, 3); i++) circle(g, 80 + i * 8, 34, 2.5, '#ffd23f');
    text(g, `${s.mult}X`, W / 2, 30, { color: s.mult > 1 ? '#ffd23f' : '#a8551a', align: 'center' });
    text(g, `HI ${fmt(Math.max(host.highScore, s.score))}`, W - 10, 30, { color: '#a8551a', align: 'right' });
    for (let y = 3; y < 43; y += 2) rect(g, 4, y, W - 8, 1, 'rgba(0,0,0,0.35)');
    if (s.tiltMeter > TILT_LIMIT - 1.2 && !s.tilted) rect(g, 4, 42, (W - 8) * clamp(s.tiltMeter / TILT_LIMIT, 0, 1), 1, '#ff3860');
  }
};

export default createPinball;
