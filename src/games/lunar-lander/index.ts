import type { Game, GameFactory } from '../../shared/types';
import { clear, text } from '../../shared/draw';
import { clamp, lerp, randInt, rng, wrap } from '../../shared/util';

const W = 640;
const H = 480;
const STEP = 12;
const NPTS = 160;
const WW = STEP * NPTS;
const GRAV = 9;
const THRUST = 23;
const ROT = (130 * Math.PI) / 180;
const BURN = 18;
const START_FUEL = 1000;
const FOOT_Y = 8;
const COLOR = '#cbd5e1';

interface Pad { i0: number; i1: number; mult: number }
interface Debris { x: number; y: number; vx: number; vy: number; a: number; va: number; x1: number; y1: number; x2: number; y2: number }
interface Spark { x: number; y: number; vx: number; vy: number; t: number }

type Phase = 'fly' | 'landed' | 'crashed' | 'over';

interface State {
  score: number;
  fuel: number;
  time: number;
  round: number;
  pts: number[];
  pads: Pad[];
  x: number;
  y: number;
  vx: number;
  vy: number;
  a: number;
  thrusting: boolean;
  phase: Phase;
  timer: number;
  msg: string;
  msg2: string;
  camX: number;
  camY: number;
  zoom: number;
  debris: Debris[];
  sparks: Spark[];
}

const BODY: [number, number][] = [[-4, -10], [4, -10], [6, -7], [6, -3], [4, -1], [-4, -1], [-6, -3], [-6, -7]];
const SEGS: [number, number, number, number][] = [
  ...BODY.map((p, i): [number, number, number, number] => [p[0], p[1], BODY[(i + 1) % BODY.length][0], BODY[(i + 1) % BODY.length][1]]),
  [-6, -1, 6, -1], [6, -1, 6, 3], [6, 3, -6, 3], [-6, 3, -6, -1],
  [-5, 3, -9, 8], [5, 3, 9, 8], [-11, 8, -7, 8], [7, 8, 11, 8],
  [-2, 3, -3, 5], [-3, 5, 3, 5], [3, 5, 2, 3],
  [-2, -8, 2, -8], [-2, -8, -2, -5], [2, -8, 2, -5], [-2, -5, 2, -5],
];
const HULL: [number, number][] = [[-6, -7], [6, -7], [0, -10], [-6, 3], [6, 3]];
const FEET: [number, number][] = [[-9, FOOT_Y], [9, FOOT_Y]];

function genTerrain(seed: number): { pts: number[]; pads: Pad[] } {
  const r = rng(seed);
  const pts: number[] = [];
  const p1 = r() * 6.28, p2 = r() * 6.28, p3 = r() * 6.28;
  for (let i = 0; i < NPTS; i++) {
    const t = (i / NPTS) * Math.PI * 2;
    let y = 360 + Math.sin(t * 2 + p1) * 55 + Math.sin(t * 5 + p2) * 30 + Math.sin(t * 11 + p3) * 14;
    y += (r() - 0.5) * 26;
    if (r() < 0.08) y -= 30 + r() * 50;
    pts.push(clamp(y, 200, 462));
  }
  const specs = [
    { mult: 2, len: 6 }, { mult: 2, len: 5 }, { mult: 3, len: 4 }, { mult: 4, len: 3 }, { mult: 5, len: 2 }, { mult: 3, len: 4 },
  ];
  const pads: Pad[] = [];
  const slot = Math.floor(NPTS / specs.length);
  const order = specs.map((s, k) => ({ s, k: r() })).sort((a, b) => a.k - b.k).map((o) => o.s);
  order.forEach((sp, k) => {
    const i0 = k * slot + 3 + Math.floor(r() * (slot - sp.len - 6));
    const i1 = i0 + sp.len;
    let y = pts[i0];
    for (let i = i0; i <= i1; i++) y = Math.max(y, pts[i]);
    if (sp.mult >= 4) y = Math.min(462, y + 10);
    for (let i = i0; i <= i1; i++) pts[i] = y;
    if (sp.mult >= 4) {
      pts[wrap(i0 - 1, NPTS)] = Math.min(pts[wrap(i0 - 1, NPTS)], y - 40 - r() * 30);
      pts[wrap(i1 + 1, NPTS)] = Math.min(pts[wrap(i1 + 1, NPTS)], y - 35 - r() * 30);
    }
    pads.push({ i0, i1, mult: sp.mult });
  });
  return { pts, pads };
}

const createLunarLander: GameFactory = (host, saved) => {
  const { input, sfx } = host;
  let s: State = (saved as State) ?? fresh();
  let anim = 0;
  let thrustSnd = 0;
  let warnT = 0;
  let ended = false;
  const stars: [number, number, number][] = Array.from({ length: 70 }, () => [randInt(0, W - 1), randInt(0, H - 1), Math.random()]);

  function fresh(): State {
    const st: State = {
      score: 0, fuel: START_FUEL, time: 0, round: 0, pts: [], pads: [], x: 0, y: 0, vx: 0, vy: 0, a: 0,
      thrusting: false, phase: 'fly', timer: 0, msg: '', msg2: '', camX: 0, camY: 240, zoom: 1, debris: [], sparks: [],
    };
    newRound(st);
    return st;
  }

  function newRound(st: State): void {
    const t = genTerrain(randInt(1, 1e9));
    st.pts = t.pts;
    st.pads = t.pads;
    st.round++;
    const dir = Math.random() < 0.5 ? 1 : -1;
    st.x = Math.random() * WW;
    st.y = 50;
    st.vx = dir * (30 + Math.random() * 20);
    st.vy = 0;
    st.a = (-dir * Math.PI) / 2;
    st.thrusting = false;
    st.phase = 'fly';
    st.timer = 0;
    st.msg = '';
    st.msg2 = '';
    st.camX = st.x;
    st.camY = 240;
    st.zoom = 1;
    st.debris = [];
  }

  function heightAt(x: number): number {
    const fx = wrap(x, WW) / STEP;
    const i = Math.floor(fx);
    const f = fx - i;
    return lerp(s.pts[i % NPTS], s.pts[(i + 1) % NPTS], f);
  }

  function padUnder(x: number): Pad | undefined {
    const wx = wrap(x, WW);
    return s.pads.find((p) => wx >= p.i0 * STEP && wx <= p.i1 * STEP);
  }

  function local(px: number, py: number): [number, number] {
    const c = Math.cos(s.a), sn = Math.sin(s.a);
    return [s.x + px * c - py * sn, s.y + px * sn + py * c];
  }

  function altitude(): number {
    return heightAt(s.x) - (s.y + FOOT_Y);
  }

  function crash(reason: string): void {
    s.phase = 'crashed';
    s.timer = 4;
    const lost = Math.min(s.fuel, 150);
    s.fuel = Math.max(0, s.fuel - 150);
    s.score += 5;
    s.msg = 'MODULE DESTROYED';
    s.msg2 = `${reason}  \u00b7  FUEL TANKS RUPTURED -${Math.round(lost)} FUEL`;
    sfx.boom();
    sfx.noise(0.8, 0.4, 500);
    const c = Math.cos(s.a), sn = Math.sin(s.a);
    for (const [x1, y1, x2, y2] of SEGS) {
      const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
      const wx = mx * c - my * sn, wy = mx * sn + my * c;
      s.debris.push({
        x: s.x + wx, y: s.y + wy, vx: s.vx * 0.3 + wx * 4 + (Math.random() - 0.5) * 30, vy: Math.min(0, s.vy * -0.2) - 20 - Math.random() * 40 + wy * 2,
        a: s.a, va: (Math.random() - 0.5) * 10, x1: x1 - mx, y1: y1 - my, x2: x2 - mx, y2: y2 - my,
      });
    }
    for (let i = 0; i < 60; i++) {
      const ang = Math.random() * Math.PI * 2;
      const v = 20 + Math.random() * 90;
      s.sparks.push({ x: s.x, y: s.y, vx: Math.cos(ang) * v, vy: Math.sin(ang) * v - 30, t: 0.5 + Math.random() * 1.2 });
    }
    s.vx = 0;
    s.vy = 0;
    host.requestSave();
  }

  function land(pad: Pad): void {
    const vy = s.vy, vx = Math.abs(s.vx);
    let rating: string, pts: number, fuel: number;
    if (vy < 6 && vx < 3) { rating = 'PERFECT LANDING'; pts = 100; fuel = 120; }
    else if (vy < 10 && vx < 6) { rating = 'GOOD LANDING'; pts = 50; fuel = 60; }
    else { rating = 'HARD LANDING'; pts = 15; fuel = 20; }
    const gained = pts * pad.mult;
    s.score += gained;
    s.fuel += fuel;
    s.phase = 'landed';
    s.timer = 4;
    s.msg = rating;
    s.msg2 = `x${pad.mult} PAD  \u00b7  +${gained} POINTS  \u00b7  +${fuel} FUEL`;
    s.y = heightAt(s.x) - FOOT_Y;
    s.a = 0;
    s.vx = 0;
    s.vy = 0;
    s.thrusting = false;
    sfx.win();
    host.requestSave();
  }

  function checkContact(): void {
    for (const [hx, hy] of HULL) {
      const [wx, wy] = local(hx, hy);
      if (wy >= heightAt(wx)) { crash('HULL BREACH'); return; }
    }
    const feet = FEET.map(([fx, fy]) => local(fx, fy));
    if (!feet.some(([wx, wy]) => wy >= heightAt(wx))) return;
    const p0 = padUnder(feet[0][0]);
    const p1 = padUnder(feet[1][0]);
    const deg = Math.abs((Math.atan2(Math.sin(s.a), Math.cos(s.a)) * 180) / Math.PI);
    if (!p0 || p0 !== p1) crash('MISSED THE PAD');
    else if (deg > 12) crash('NOT UPRIGHT');
    else if (s.vy > 15) crash('DESCENT TOO FAST');
    else if (Math.abs(s.vx) > 9) crash('DRIFTING SIDEWAYS');
    else land(p0);
  }

  function updateCamera(dt: number): void {
    const alt = s.phase === 'fly' ? altitude() : 30;
    const zt = alt < 110 ? 2.5 : 1;
    s.zoom += (zt - s.zoom) * Math.min(1, dt * 5);
    const t = (s.zoom - 1) / 1.5;
    const farY = Math.min(240, s.y + 170);
    const nearY = s.y + clamp(alt, 0, 110) * 0.55;
    const ty = lerp(farY, nearY, t);
    s.camY += (ty - s.camY) * Math.min(1, dt * 6);
    const halfW = W / 2 / s.zoom;
    const lead = clamp(s.vx * 0.6, -halfW * 0.5, halfW * 0.5);
    s.camX += (s.x + lead - s.camX) * Math.min(1, dt * 3);
  }

  const toScreen = (wx: number, wy: number): [number, number] => [(wx - s.camX) * s.zoom + W / 2, (wy - s.camY) * s.zoom + H / 2];

  // ---------- drawing ----------
  function glow(g: CanvasRenderingContext2D, color: string, width: number, blur = 6): void {
    g.strokeStyle = color;
    g.lineWidth = width;
    g.shadowColor = color;
    g.shadowBlur = blur;
    g.lineCap = 'round';
    g.lineJoin = 'round';
  }

  function drawTerrain(g: CanvasRenderingContext2D): void {
    const halfW = W / 2 / s.zoom;
    const i0 = Math.floor((s.camX - halfW) / STEP) - 1;
    const i1 = Math.ceil((s.camX + halfW) / STEP) + 1;
    glow(g, COLOR, 1.5);
    g.beginPath();
    for (let i = i0; i <= i1; i++) {
      const [x, y] = toScreen(i * STEP, s.pts[wrap(i, NPTS)]);
      if (i === i0) g.moveTo(x, y); else g.lineTo(x, y);
    }
    g.stroke();
    g.shadowBlur = 0;
    for (const p of s.pads) {
      const base = Math.floor((s.camX - halfW - WW) / WW);
      for (let k = base; k <= base + 2; k++) {
        const wx0 = p.i0 * STEP + k * WW, wx1 = p.i1 * STEP + k * WW;
        if (wx1 < s.camX - halfW - 20 || wx0 > s.camX + halfW + 20) continue;
        const [x0, y0] = toScreen(wx0, s.pts[p.i0]);
        const [x1] = toScreen(wx1, s.pts[p.i0]);
        const hot = s.phase === 'fly' && Math.floor(anim * 3) % 2 === 0 && p.mult >= 4;
        glow(g, hot ? '#fde68a' : '#ffffff', 3, 10);
        g.beginPath();
        g.moveTo(x0, y0);
        g.lineTo(x1, y0);
        g.stroke();
        g.shadowBlur = 0;
        text(g, `x${p.mult}`, (x0 + x1) / 2, y0 + 6, { font: 'term', size: s.zoom > 1.5 ? 28 : 20, align: 'center', color: '#e2e8f0' });
      }
    }
  }

  function drawLander(g: CanvasRenderingContext2D): void {
    const c = Math.cos(s.a), sn = Math.sin(s.a);
    const tr = (px: number, py: number): [number, number] => toScreen(s.x + px * c - py * sn, s.y + px * sn + py * c);
    glow(g, '#f8fafc', 1.3);
    g.beginPath();
    for (const [x1, y1, x2, y2] of SEGS) {
      const a = tr(x1, y1), b = tr(x2, y2);
      g.moveTo(a[0], a[1]);
      g.lineTo(b[0], b[1]);
    }
    g.stroke();
    if (s.thrusting) {
      const len = 7 + Math.random() * 7;
      glow(g, '#fdba74', 1.5, 10);
      g.beginPath();
      const a = tr(-2.5, 5.5), b = tr(0, 5.5 + len), d = tr(2.5, 5.5), e = tr(0, 5.5 + len * 0.6);
      g.moveTo(a[0], a[1]);
      g.lineTo(b[0], b[1]);
      g.lineTo(d[0], d[1]);
      g.moveTo(a[0], a[1]);
      g.lineTo(e[0], e[1]);
      g.lineTo(d[0], d[1]);
      g.stroke();
    }
    g.shadowBlur = 0;
  }

  function drawDebris(g: CanvasRenderingContext2D): void {
    glow(g, '#f8fafc', 1.2);
    g.beginPath();
    for (const d of s.debris) {
      const c = Math.cos(d.a), sn = Math.sin(d.a);
      const a = toScreen(d.x + d.x1 * c - d.y1 * sn, d.y + d.x1 * sn + d.y1 * c);
      const b = toScreen(d.x + d.x2 * c - d.y2 * sn, d.y + d.x2 * sn + d.y2 * c);
      g.moveTo(a[0], a[1]);
      g.lineTo(b[0], b[1]);
    }
    g.stroke();
    g.shadowBlur = 0;
    for (const p of s.sparks) {
      const [x, y] = toScreen(p.x, p.y);
      g.fillStyle = p.t > 0.8 ? '#fff7ed' : p.t > 0.4 ? '#fb923c' : '#7c2d12';
      g.fillRect(x - 1, y - 1, 2, 2);
    }
  }

  function hudLine(g: CanvasRenderingContext2D, label: string, value: string, x: number, y: number, right = false, color = COLOR): void {
    if (right) {
      text(g, label, x - 110, y, { font: 'term', size: 20, color, align: 'right' });
      text(g, value, x, y, { font: 'term', size: 20, color, align: 'right' });
    } else {
      text(g, label, x, y, { font: 'term', size: 20, color });
      text(g, value, x + 110, y, { font: 'term', size: 20, color, align: 'right' });
    }
  }

  function drawHud(g: CanvasRenderingContext2D): void {
    const t = Math.floor(s.time);
    const alt = s.phase === 'fly' ? Math.max(0, Math.round(altitude())) : 0;
    const lowFuel = s.fuel < 150 && Math.floor(anim * 3) % 2 === 0;
    hudLine(g, 'SCORE', String(s.score).padStart(4, '0'), 16, 10);
    hudLine(g, 'TIME', `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`, 16, 30);
    hudLine(g, 'FUEL', String(Math.ceil(s.fuel)).padStart(4, '0'), 16, 50, false, lowFuel ? '#f87171' : COLOR);
    hudLine(g, 'HIGH', String(Math.max(host.highScore, s.score)).padStart(4, '0'), 16, 70, false, '#64748b');
    const hs = Math.round(s.vx), vs = Math.round(s.vy);
    hudLine(g, 'ALTITUDE', String(alt), W - 16, 10, true);
    hudLine(g, 'HORIZONTAL SPEED', `${Math.abs(hs)} ${hs > 0 ? '>' : hs < 0 ? '<' : ' '}`, W - 16, 30, true, Math.abs(s.vx) > 9 ? '#fca5a5' : COLOR);
    hudLine(g, 'VERTICAL SPEED', `${Math.abs(vs)} ${vs > 0 ? 'v' : vs < 0 ? '^' : ' '}`, W - 16, 50, true, s.vy > 15 ? '#fca5a5' : COLOR);
    const fw = 160;
    g.strokeStyle = '#475569';
    g.lineWidth = 1;
    g.strokeRect(16.5, 94.5, fw, 6);
    g.fillStyle = lowFuel ? '#f87171' : '#94a3b8';
    g.fillRect(17, 95, Math.min(fw - 1, (fw - 1) * (s.fuel / START_FUEL)), 5);
    if (s.phase === 'fly' && s.fuel <= 0 && Math.floor(anim * 2) % 2 === 0) {
      text(g, 'OUT OF FUEL', W / 2, 90, { font: 'term', size: 28, align: 'center', color: '#f87171' });
    }
    if (s.phase === 'fly' && roundStart < 2.5) {
      text(g, `DESCENT ${s.round}`, W / 2, 150, { font: 'term', size: 36, align: 'center', color: '#f8fafc' });
      text(g, 'FIND A PAD  \u00b7  LAND SLOW AND UPRIGHT', W / 2, 186, { font: 'term', size: 22, align: 'center', color: '#94a3b8' });
    }
  }

  let roundStart = 0;

  return {
    update(dt) {
      anim += dt;
      for (const p of s.sparks) { p.t -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += GRAV * 2 * dt; }
      s.sparks = s.sparks.filter((p) => p.t > 0);
      for (const d of s.debris) {
        d.vy += GRAV * dt;
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        d.a += d.va * dt;
        const gy = heightAt(d.x);
        if (d.y > gy) { d.y = gy; d.vy *= -0.3; d.vx *= 0.6; d.va *= 0.6; }
      }

      if (s.phase === 'fly') {
        s.time += dt;
        roundStart += dt;
        if (input.down('ArrowLeft')) s.a -= ROT * dt;
        if (input.down('ArrowRight')) s.a += ROT * dt;
        s.thrusting = (input.down('ArrowUp') || input.down('Space')) && s.fuel > 0;
        if (s.thrusting) {
          s.vx += Math.sin(s.a) * THRUST * dt;
          s.vy -= Math.cos(s.a) * THRUST * dt;
          s.fuel = Math.max(0, s.fuel - BURN * dt);
          thrustSnd -= dt;
          if (thrustSnd <= 0) { sfx.noise(0.1, 0.05, 320); thrustSnd = 0.08; }
        }
        s.vy += GRAV * dt;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        if (s.y < -600) { s.y = -600; s.vy = Math.max(0, s.vy); }
        if (s.fuel < 150 && s.fuel > 0) {
          warnT -= dt;
          if (warnT <= 0) { sfx.tone(980, 0.06, 'square', 0.12); warnT = 1; }
        }
        checkContact();
      } else if (s.phase === 'landed' || s.phase === 'crashed') {
        s.thrusting = false;
        s.timer -= dt;
        if (s.timer <= 0) {
          if (s.fuel <= 0) {
            s.phase = 'over';
            s.timer = 1.5;
            sfx.lose();
          } else {
            newRound(s);
            roundStart = 0;
            host.requestSave();
          }
        }
      } else if (s.phase === 'over') {
        s.timer -= dt;
        if (s.timer <= 0 && !ended) {
          ended = true;
          host.gameOver({ score: s.score, message: `Out of fuel after ${s.round} descent${s.round === 1 ? '' : 's'}` });
        }
      }
      updateCamera(dt);
      host.setStatus(`Score ${s.score}   Fuel ${Math.ceil(s.fuel)}   Descent ${s.round}   Best ${host.highScore}`);
    },

    draw(g) {
      clear(g, '#020617');
      for (const [x, y, b] of stars) {
        g.fillStyle = b > 0.8 ? '#94a3b8' : '#334155';
        g.fillRect(x, y, 1, 1);
      }
      drawTerrain(g);
      if (s.phase === 'crashed' || s.phase === 'over') drawDebris(g);
      else drawLander(g);
      drawHud(g);
      if (s.phase === 'landed' || s.phase === 'crashed') {
        const col = s.phase === 'landed' ? '#f8fafc' : '#fca5a5';
        text(g, s.msg, W / 2, 140, { font: 'term', size: 44, align: 'center', color: col });
        text(g, s.msg2, W / 2, 186, { font: 'term', size: 22, align: 'center', color: '#cbd5e1' });
      }
      if (s.phase === 'over') {
        text(g, 'OUT OF FUEL', W / 2, 150, { font: 'term', size: 48, align: 'center', color: '#f87171' });
      }
    },

    save: () => (s.phase === 'over' ? undefined : s),
  } satisfies Game;
};

export default createLunarLander;
