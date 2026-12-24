import type { Game, GameFactory } from '../../shared/types';
import { clear, rect, text } from '../../shared/draw';
import { clamp } from '../../shared/util';

const W = 320;
const H = 240;
const PW = 4;
const PH = 24;
const LX = 14;
const RX = W - 14 - PW;
const BS = 4;
const TOPW = 12;
const BOTW = 228;
const FIELD_T = TOPW + 2;
const FIELD_B = BOTW;
const WIN_AT = 11;
const SERVE_SPEED = 125;
const MAX_SPEED = 340;

const DIGITS = [
  '111101101101111', '010110010010111', '111001111100111', '111001111001111', '101101111001001',
  '111100111001111', '111100111101111', '111001001001001', '111101111101111', '111101111001111',
];

type Mode = 'select' | 'serve' | 'play' | 'point' | 'over';

interface State {
  mode: Mode;
  players: 1 | 2;
  score: [number, number];
  py: [number, number];
  bx: number;
  by: number;
  vx: number;
  vy: number;
  speed: number;
  rally: number;
  maxRally: number;
  bonus: number;
  timer: number;
  server: 0 | 1;
  skill: number;
  aimOff: number;
  sel: number;
}

interface Spark { x: number; y: number; vx: number; vy: number; t: number }

function fresh(): State {
  return {
    mode: 'select', players: 1, score: [0, 0], py: [H / 2 - PH / 2, H / 2 - PH / 2],
    bx: W / 2, by: H / 2, vx: 0, vy: 0, speed: SERVE_SPEED, rally: 0, maxRally: 0, bonus: 0,
    timer: 0, server: 0, skill: 0.5, aimOff: 0, sel: 0,
  };
}

function drawDigits(g: CanvasRenderingContext2D, n: number, x: number, y: number, alignRight: boolean): void {
  const s = String(n);
  const cell = 4;
  const dw = 3 * cell + cell;
  const total = s.length * dw - cell;
  let ox = alignRight ? x - total : x;
  for (const ch of s) {
    const bits = DIGITS[Number(ch)];
    for (let i = 0; i < 15; i++) if (bits[i] === '1') rect(g, ox + (i % 3) * cell, y + Math.floor(i / 3) * cell, cell, cell, '#f8fafc');
    ox += dw;
  }
}

const createPaddleDuel: GameFactory = (host, saved) => {
  const { input, sfx } = host;
  let s: State = (saved as State) ?? fresh();
  let useMouse = false;
  let lastMy = input.mouse.y;
  let sparks: Spark[] = [];
  let ended = false;
  let blink = 0;

  function beepPaddle(): void { sfx.tone(459, 0.035, 'square', 0.3); }
  function beepWall(): void { sfx.tone(226, 0.03, 'square', 0.3); }
  function beepScore(): void { sfx.tone(490, 0.26, 'square', 0.3); }

  function startMatch(players: 1 | 2): void {
    s = fresh();
    s.players = players;
    s.mode = 'serve';
    s.server = Math.random() < 0.5 ? 0 : 1;
    s.timer = 1.4;
    resetBall();
    sfx.select();
  }

  function resetBall(): void {
    s.bx = W / 2 - BS / 2;
    s.by = FIELD_T + 20 + Math.random() * (FIELD_B - FIELD_T - 40 - BS);
    s.speed = SERVE_SPEED;
    s.rally = 0;
    const ang = (Math.random() - 0.5) * 0.9;
    const dir = s.server === 0 ? -1 : 1;
    s.vx = Math.cos(ang) * s.speed * dir;
    s.vy = Math.sin(ang) * s.speed;
    s.aimOff = 0;
  }

  function predictY(targetX: number): number {
    const t = (targetX - s.bx) / s.vx;
    if (!(t > 0)) return s.by;
    const lo = FIELD_T;
    const span = FIELD_B - BS - lo;
    let r = (s.by + s.vy * t - lo) % (2 * span);
    if (r < 0) r += 2 * span;
    return (r > span ? lo + 2 * span - r : lo + r) + BS / 2;
  }

  function hit(side: 0 | 1): void {
    const py = s.py[side];
    let off = (s.by + BS / 2 - (py + PH / 2)) / (PH / 2 + BS / 2);
    off = clamp(Math.round(off * 4) / 4, -1, 1);
    const ang = off * 0.95;
    s.speed = Math.min(MAX_SPEED, s.speed + 11);
    const dir = side === 0 ? 1 : -1;
    s.vx = Math.cos(ang) * s.speed * dir;
    s.vy = Math.sin(ang) * s.speed;
    s.bx = side === 0 ? LX + PW : RX - BS;
    s.rally++;
    s.maxRally = Math.max(s.maxRally, s.rally);
    if (side === 0 || s.players === 2) s.bonus += Math.min(10, s.rally);
    if (side === 0 && s.players === 1) {
      const sf = s.speed / MAX_SPEED;
      const err = (0.35 + (1 - s.skill)) * sf * PH * 0.85;
      const angle = s.skill * PH * 0.3;
      const sign = Math.random() < 0.5 ? -1 : 1;
      s.aimOff = (Math.random() * 2 - 1) * err + sign * angle * Math.random();
      if (Math.random() < (0.04 + 0.22 * (1 - s.skill)) * sf) s.aimOff = sign * (PH / 2 + 4 + Math.random() * 8);
    }
    beepPaddle();
    for (let i = 0; i < 6; i++) {
      sparks.push({ x: s.bx + BS / 2, y: s.by + BS / 2, vx: dir * (30 + Math.random() * 60), vy: (Math.random() - 0.5) * 90, t: 0.3 });
    }
  }

  function point(side: 0 | 1): void {
    s.score[side]++;
    beepScore();
    s.mode = 'point';
    s.timer = 1.0;
    s.server = side === 0 ? 1 : 0;
    if (s.players === 1) s.skill = clamp(s.skill + (side === 0 ? 0.08 : -0.06), 0.15, 1);
    host.requestSave();
  }

  function matchOver(): boolean {
    const [a, b] = s.score;
    return (a >= WIN_AT || b >= WIN_AT) && Math.abs(a - b) >= 2;
  }

  function movePaddles(dt: number): void {
    const kspeed = 210 * dt;
    const my = input.mouse.y;
    if (input.mouse.inside && Math.abs(my - lastMy) > 0.5) useMouse = true;
    lastMy = my;
    const p1Up = input.down('KeyW') || (s.players === 1 && input.down('ArrowUp'));
    const p1Dn = input.down('KeyS') || (s.players === 1 && input.down('ArrowDown'));
    if (p1Up || p1Dn) useMouse = false;
    if (useMouse) s.py[0] = my - PH / 2;
    else s.py[0] += (p1Dn ? kspeed : 0) - (p1Up ? kspeed : 0);

    if (s.players === 2) {
      s.py[1] += (input.down('ArrowDown') ? kspeed : 0) - (input.down('ArrowUp') ? kspeed : 0);
    } else {
      let target = H / 2;
      const reactX = W * (0.62 - 0.5 * s.skill);
      if (s.vx > 0 && s.bx > reactX && s.mode === 'play') target = predictY(RX) + s.aimOff;
      else if (s.vx > 0) target = (H / 2 + s.by) / 2;
      const maxV = (80 + s.skill * 190) * dt;
      const c = s.py[1] + PH / 2;
      const d = target - c;
      if (Math.abs(d) > 1.5) s.py[1] += clamp(d, -maxV, maxV);
    }
    for (let i = 0; i < 2; i++) s.py[i] = clamp(s.py[i], FIELD_T, FIELD_B - PH);
  }

  function stepBall(dt: number): void {
    const n = 4;
    for (let k = 0; k < n; k++) {
      const pxPrev = s.bx;
      s.bx += (s.vx * dt) / n;
      s.by += (s.vy * dt) / n;
      if (s.by < FIELD_T) { s.by = FIELD_T; s.vy = Math.abs(s.vy); beepWall(); }
      if (s.by + BS > FIELD_B) { s.by = FIELD_B - BS; s.vy = -Math.abs(s.vy); beepWall(); }
      if (s.vx < 0 && s.bx <= LX + PW && pxPrev + 0.01 >= LX - BS && s.by + BS >= s.py[0] && s.by <= s.py[0] + PH) hit(0);
      else if (s.vx > 0 && s.bx + BS >= RX && pxPrev <= RX + PW && s.by + BS >= s.py[1] && s.by <= s.py[1] + PH) hit(1);
      if (s.bx + BS < -4) { point(1); return; }
      if (s.bx > W + 4) { point(0); return; }
    }
  }

  function finish(): void {
    if (ended) return;
    ended = true;
    const [a, b] = s.score;
    const margin = Math.abs(a - b);
    const score = margin * 100 * (s.players === 1 && a < b ? 0 : 1) + s.bonus;
    if (s.players === 1) {
      host.gameOver({ score, won: a > b, message: a > b ? `You beat the computer ${a}-${b} \u00b7 best rally ${s.maxRally}` : `Computer wins ${b}-${a} \u00b7 best rally ${s.maxRally}` });
    } else {
      host.gameOver({ score, message: `Player ${a > b ? 1 : 2} wins ${Math.max(a, b)}-${Math.min(a, b)} \u00b7 best rally ${s.maxRally}` });
    }
  }

  return {
    update(dt) {
      blink += dt;
      sparks = sparks.filter((p) => (p.t -= dt) > 0);
      for (const p of sparks) { p.x += p.vx * dt; p.y += p.vy * dt; }

      if (s.mode === 'select') {
        if (input.pressed('ArrowUp') || input.pressed('KeyW')) { s.sel = 0; sfx.blip(); }
        if (input.pressed('ArrowDown') || input.pressed('KeyS')) { s.sel = 1; sfx.blip(); }
        const m = input.mouse;
        if (m.inside && m.y >= 120 && m.y < 160) {
          const hover = m.y < 140 ? 0 : 1;
          if (hover !== s.sel && Math.abs(m.y - lastMy) > 0.5) s.sel = hover;
          if (input.clicked()) { startMatch(hover === 0 ? 1 : 2); return; }
        }
        lastMy = m.y;
        if (input.pressed('Digit1') || input.pressed('Numpad1')) startMatch(1);
        else if (input.pressed('Digit2') || input.pressed('Numpad2')) startMatch(2);
        else if (input.pressed('Enter') || input.pressed('Space')) startMatch(s.sel === 0 ? 1 : 2);
        host.setStatus(`Choose 1 or 2 players   Best ${host.highScore}`);
        return;
      }

      if (s.mode === 'over') {
        s.timer -= dt;
        if (s.timer <= 0) finish();
        return;
      }

      movePaddles(dt);

      if (s.mode === 'serve') {
        s.timer -= dt;
        if (s.timer <= 0) s.mode = 'play';
      } else if (s.mode === 'play') {
        stepBall(dt);
      } else if (s.mode === 'point') {
        s.timer -= dt;
        if (s.timer <= 0) {
          if (matchOver()) {
            s.mode = 'over';
            s.timer = 2.5;
            const p1Won = s.score[0] > s.score[1];
            if (s.players === 1 && !p1Won) sfx.lose(); else sfx.win();
          } else {
            s.mode = 'serve';
            s.timer = 0.9;
            resetBall();
          }
        }
      }

      const who = s.players === 1 ? `You ${s.score[0]} - ${s.score[1]} CPU   Skill ${Math.round(s.skill * 10)}` : `P1 ${s.score[0]} - ${s.score[1]} P2`;
      host.setStatus(`${who}   Rally ${s.rally}   Best ${host.highScore}`);
    },

    draw(g) {
      clear(g, '#000');
      if (s.mode === 'select') {
        text(g, 'PADDLE DUEL', W / 2, 44, { size: 24, align: 'center', color: '#f8fafc' });
        text(g, 'FIRST TO 11 \u00b7 WIN BY 2', W / 2, 80, { align: 'center', color: '#9ca3af' });
        const opts = ['1  ONE PLAYER VS CPU', '2  TWO PLAYERS'];
        opts.forEach((o, i) => {
          const y = 126 + i * 20;
          const on = s.sel === i;
          if (on) rect(g, 52, y - 4, 216, 16, '#1f2937');
          text(g, (on ? '> ' : '  ') + o, 60, y, { color: on ? '#fff' : '#9ca3af' });
        });
        text(g, 'P1: W/S OR MOUSE   P2: UP/DOWN', W / 2, 190, { align: 'center', color: '#6b7280' });
        text(g, `HI ${host.highScore}`, W / 2, 214, { align: 'center', color: '#6b7280' });
        if (Math.floor(blink * 2) % 2) text(g, 'PRESS 1 OR 2', W / 2, 104, { align: 'center', color: '#facc15' });
        return;
      }

      rect(g, 0, TOPW, W, 2, '#f8fafc');
      rect(g, 0, BOTW, W, 2, '#f8fafc');
      for (let y = FIELD_T + 2; y < FIELD_B; y += 8) rect(g, W / 2 - 1, y, 2, 4, '#f8fafc');
      drawDigits(g, s.score[0], W / 2 - 20, 22, true);
      drawDigits(g, s.score[1], W / 2 + 20, 22, false);

      text(g, s.players === 1 ? `1P VS CPU  LV${Math.round(s.skill * 10)}` : '2 PLAYERS', 4, 2, { color: '#9ca3af' });
      text(g, `HI ${host.highScore}`, W - 4, 2, { align: 'right', color: '#9ca3af' });
      text(g, `RALLY ${s.rally}`, 4, 231, { color: '#4b5563' });
      text(g, `BONUS ${s.bonus}`, W - 4, 231, { color: '#4b5563', align: 'right' });

      rect(g, LX, s.py[0], PW, PH, '#f8fafc');
      rect(g, RX, s.py[1], PW, PH, '#f8fafc');
      for (const p of sparks) rect(g, p.x, p.y, 1, 1, p.t > 0.15 ? '#fff' : '#6b7280');

      const showBall = s.mode === 'play' || (s.mode === 'serve' && Math.floor(s.timer * 8) % 2 === 0);
      if (showBall) rect(g, s.bx, s.by, BS, BS, '#fff');

      if (s.mode === 'serve' && s.score[0] + s.score[1] === 0 && s.timer > 0.5) {
        text(g, 'READY', W / 2, 120, { align: 'center', size: 16, color: '#facc15', shadow: '#000' });
      }
      if (s.mode === 'point' || s.mode === 'over') {
        const [a, b] = s.score;
        const deuce = a >= WIN_AT - 1 && b >= WIN_AT - 1;
        let msg = '';
        if (s.mode === 'over') msg = s.players === 1 ? (a > b ? 'YOU WIN!' : 'CPU WINS') : `PLAYER ${a > b ? 1 : 2} WINS`;
        else if (deuce && a === b) msg = 'DEUCE';
        else if (deuce || a === WIN_AT - 1 || b === WIN_AT - 1) msg = 'MATCH POINT';
        if (msg) {
          rect(g, 0, 108, W, 24, '#000');
          text(g, msg, W / 2, 112, { align: 'center', size: 16, color: s.mode === 'over' ? '#facc15' : '#f8fafc' });
        }
      }
    },

    save: () => (s.mode === 'select' || s.mode === 'over' ? undefined : s),
  } satisfies Game;
};

export default createPaddleDuel;
