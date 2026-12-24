import type { Game, GameFactory } from '../../shared/types';
import { clear, rect, text } from '../../shared/draw';
import { clamp } from '../../shared/util';

const FL = 16;
const FR = 304;
const FT = 24;
const COLS = 18;
const BW = 16;
const BH = 8;
const BY = 40;
const PY = 222;
const PH = 6;
const R = 2;

type Layout = string[] | (() => string[]);

const LAYOUTS: Layout[] = [
  [
    '..................',
    'ssssssssssssssssss',
    'rrrrrrrrrrrrrrrrrr',
    'yyyyyyyyyyyyyyyyyy',
    'bbbbbbbbbbbbbbbbbb',
    'mmmmmmmmmmmmmmmmmm',
    'gggggggggggggggggg',
  ],
  [
    '....r........r....',
    '...rrr......rrr...',
    '..ryyyr....ryyyr..',
    '.ryybyyr..ryybyyr.',
    'ryybbbyyrryybbbyyr',
    'gggggggggggggggggg',
    '..................',
    'GG..GG..GG..GG..GG',
  ],
  [
    's.s.s.s.s.s.s.s.s.',
    '.b.b.b.b.b.b.b.b.b',
    'c.c.c.c.c.c.c.c.c.',
    '.g.g.g.g.g.g.g.g.g',
    'y.y.y.y.y.y.y.y.y.',
    '.r.r.r.r.r.r.r.r.r',
    'm.m.m.m.m.m.m.m.m.',
    '.o.o.o.o.o.o.o.o.o',
  ],
  [
    '........ss........',
    '.......sbbs.......',
    '......sbccbs......',
    '.....sbcggcbs.....',
    '....sbcgyygcbs....',
    '.....sbcggcbs.....',
    '......sbccbs......',
    '.......sbbs.......',
    '........ss........',
  ],
  [
    'GG.GG.GG.GG.GG.GG.',
    'rr.oo.yy.gg.cc.bb.',
    'rr.oo.yy.gg.cc.bb.',
    'rr.oo.yy.gg.cc.bb.',
    'rr.oo.yy.gg.cc.bb.',
    'rr.oo.yy.gg.cc.bb.',
    'rr.oo.yy.gg.cc.bb.',
    '..................',
    '.mmmmmmmmmmmmmmmm.',
  ],
  [
    'GGGGGGG....GGGGGGG',
    'G.....G....G.....G',
    'G.yyy.G....G.yyy.G',
    'G.yyy.G.ss.G.yyy.G',
    'G.....G.rr.G.....G',
    'GGG.GGG.rr.GGG.GGG',
    '........bb........',
    'cccccccccccccccccc',
  ],
  () => {
    const rows: string[] = [];
    const ring = 'sryqc';
    for (let r = 0; r < 10; r++) {
      let row = '';
      for (let c = 0; c < COLS; c++) {
        const d = Math.min(r, c, 9 - r, COLS - 1 - c);
        const ch = ring[Math.min(d, 4)];
        row += ch === 'q' ? 'g' : ch;
      }
      rows.push(row);
    }
    return rows;
  },
  [
    's.......rr.......s',
    '.......rwwr.......',
    '..s....wbbw....s..',
    '.......wbbw.......',
    's......wwww......s',
    '......wwwwww......',
    '.....rw.ww.wr.....',
    '....rr..yy..rr....',
    '..s.....yy.....s..',
    '.......o..o.......',
  ],
  () => {
    const colors = 'mbcgyormbcg';
    const rows: string[] = [];
    for (let r = 0; r < 11; r++) {
      let row = '';
      for (let c = 0; c < COLS; c++) {
        if (r % 4 === 3) row += c % 6 === 2 || c % 6 === 3 ? '.' : 'G';
        else row += colors[r];
      }
      rows.push(row);
    }
    return rows;
  },
  [
    '...rrrr....rrrr...',
    '..rrrrrr..rrrrrr..',
    '.rrmmrrrrrrrrrrrr.',
    '.rmmrrrrrrrrrrrrr.',
    '.rrrrrrrrrrrrrrrr.',
    '..rrrrrrrrrrrrrr..',
    '...rrrrrrrrrrrr...',
    '....rrrrrrrrrr....',
    '.....rrrrrrrr.....',
    '......rrrrrr......',
    '.......rrrr.......',
    '........ss........',
  ],
  [
    'ssssssssssssssssss',
    's.......GG.......s',
    's.ggggg.GG.ggggg.s',
    's.gbbbg.GG.gbbbg.s',
    's.ggggg.GG.ggggg.s',
    's................s',
    'ssssssss..ssssssss',
    '..................',
    'yyyyyyyyyyyyyyyyyy',
  ],
  () => {
    const colors = 'wocgrbmywocg';
    const rows: string[] = [];
    for (let r = 0; r < 12; r++) {
      let row = '';
      for (let c = 0; c < COLS; c++) {
        const a = Math.abs(c - r * 1.45);
        const b = Math.abs(c - (COLS - 1 - r * 1.45));
        if (a < 1 || b < 1) row += 's';
        else if ((r + c) % 2 === 0) row += colors[r];
        else row += '.';
      }
      rows.push(row);
    }
    return rows;
  },
];

const BRICK_COLORS: Record<string, [string, string, string]> = {
  w: ['#e2e8f0', '#ffffff', '#94a3b8'],
  o: ['#fb923c', '#fed7aa', '#c2410c'],
  c: ['#22d3ee', '#a5f3fc', '#0e7490'],
  g: ['#4ade80', '#bbf7d0', '#15803d'],
  r: ['#ef4444', '#fecaca', '#991b1b'],
  b: ['#3b82f6', '#bfdbfe', '#1e40af'],
  m: ['#e879f9', '#fae8ff', '#a21caf'],
  y: ['#facc15', '#fef9c3', '#a16207'],
  s: ['#b8c0cc', '#ffffff', '#5b6472'],
  G: ['#d4a017', '#fff1a8', '#7a5a06'],
};
const BRICK_POINTS: Record<string, number> = { w: 50, o: 60, c: 70, g: 80, r: 90, b: 100, m: 110, y: 120 };

type CapType = 'E' | 'S' | 'C' | 'D' | 'L' | 'P';
const CAP_COLORS: Record<CapType, string> = { E: '#3b82f6', S: '#f97316', C: '#22c55e', D: '#22d3ee', L: '#ef4444', P: '#9ca3af' };
const CAP_WEIGHTS: [CapType, number][] = [['E', 18], ['S', 18], ['C', 16], ['D', 16], ['L', 16], ['P', 6]];

const BG_COLORS = [['#101c4a', '#0b1438'], ['#2b0f3d', '#1e0a2c'], ['#0c3324', '#08251a'], ['#3a1a0a', '#2a1206']];

interface Ball { x: number; y: number; vx: number; vy: number; stuck: boolean; off: number; stickT: number }
interface Cap { x: number; y: number; t: CapType }
interface Bolt { x: number; y: number }
interface Particle { x: number; y: number; vx: number; vy: number; life: number; color: string }
interface State { round: number; score: number; lives: number; kinds: string[]; hits: number[]; extraAt: number }

function buildRound(round: number): { kinds: string[]; hits: number[] } {
  const layout = LAYOUTS[(round - 1) % LAYOUTS.length];
  const rows = typeof layout === 'function' ? layout() : layout;
  const kinds: string[] = [];
  const hits: number[] = [];
  const silverHits = 2 + Math.floor((round - 1) / 6);
  for (let r = 0; r < 13; r++) {
    const row = (rows[r] ?? '').padEnd(COLS, '.').slice(0, COLS);
    for (let c = 0; c < COLS; c++) {
      const k = row[c];
      kinds.push(k);
      hits.push(k === '.' ? 0 : k === 'G' ? -1 : k === 's' ? silverHits : 1);
    }
  }
  return { kinds, hits };
}

const createBrickBreaker: GameFactory = (host, saved) => {
  const { input, sfx } = host;

  function fresh(): State {
    return { round: 1, score: 0, lives: 3, ...buildRound(1), extraAt: 20000 };
  }
  const s: State = (saved as State | undefined) ?? fresh();
  if (!s.hits.some((h) => h > 0)) {
    s.round++;
    Object.assign(s, buildRound(s.round));
  }

  let paddleX = 160;
  let paddleW = 32;
  let targetW = 32;
  let mode: 'none' | 'catch' | 'laser' = 'none';
  let balls: Ball[] = [];
  let caps: Cap[] = [];
  let bolts: Bolt[] = [];
  let parts: Particle[] = [];
  let shine: Map<number, number> = new Map();
  let speed = 0;
  let banner = 0;
  let bannerText = '';
  let clearT = 0;
  let dying = 0;
  let over = false;
  let shake = 0;
  let lastMouseX = -1;
  let useMouse = false;
  let launchT = 0;
  let time = 0;
  let paddleFlash = 0;

  const baseSpeed = () => Math.min(3.2, 2.0 + (s.round - 1) * 0.08);
  const maxSpeed = () => Math.min(5, baseSpeed() + 1.8);

  function resetLife(): void {
    paddleW = targetW = 32;
    mode = 'none';
    caps = [];
    bolts = [];
    speed = baseSpeed();
    balls = [{ x: paddleX, y: PY - R - 1, vx: 0, vy: 0, stuck: true, off: 4, stickT: 0 }];
    launchT = 0;
    banner = 1.8;
    bannerText = `ROUND ${s.round}`;
  }
  resetLife();

  function remaining(): number {
    let n = 0;
    for (const h of s.hits) if (h > 0) n++;
    return n;
  }

  function setVel(b: Ball, angleDeg: number): void {
    const a = (angleDeg * Math.PI) / 180;
    b.vx = Math.sin(a) * speed;
    b.vy = -Math.cos(a) * speed;
  }

  function launch(b: Ball): void {
    if (!b.stuck) return;
    b.stuck = false;
    const t = clamp(b.off / (paddleW / 2), -1, 1);
    setVel(b, t * 55 + (Math.abs(t) < 0.15 ? 20 : 0));
    sfx.tone(600, 0.05, 'square', 0.2, 900);
  }

  function addScore(n: number): void {
    s.score += n;
    if (s.score >= s.extraAt) {
      s.extraAt += 40000;
      s.lives++;
      sfx.win();
    }
  }

  function burst(x: number, y: number, color: string, n: number): void {
    for (let i = 0; i < n; i++) {
      parts.push({ x, y, vx: (Math.random() - 0.5) * 3, vy: (Math.random() - 0.7) * 3, life: 20 + Math.random() * 20, color });
    }
  }

  function hitBrick(i: number): void {
    const k = s.kinds[i];
    const c = i % COLS;
    const r = Math.floor(i / COLS);
    const bx = FL + c * BW + BW / 2;
    const by = BY + r * BH + BH / 2;
    if (s.hits[i] < 0) {
      shine.set(i, 12);
      sfx.tone(1800, 0.05, 'triangle', 0.15, 1500);
      return;
    }
    s.hits[i]--;
    if (s.hits[i] > 0) {
      shine.set(i, 12);
      sfx.tone(1300, 0.05, 'triangle', 0.2, 1100);
      return;
    }
    const pts = k === 's' ? 50 * s.round : BRICK_POINTS[k] ?? 50;
    addScore(pts);
    const col = BRICK_COLORS[k] ?? BRICK_COLORS.w;
    burst(bx, by, col[0], 8);
    burst(bx, by, col[1], 3);
    if (k === 's') shake = Math.max(shake, 6);
    sfx.tone(440 + (r % 8) * 60, 0.05, 'square', 0.18);
    speed = Math.min(maxSpeed(), speed + 0.008);
    if (caps.length === 0 && balls.length === 1 && Math.random() < 0.17) {
      let roll = Math.random() * CAP_WEIGHTS.reduce((a, w) => a + w[1], 0);
      let t: CapType = 'E';
      for (const [ct, w] of CAP_WEIGHTS) {
        if ((roll -= w) < 0) { t = ct; break; }
      }
      caps.push({ x: bx, y: by, t });
    }
    if (remaining() === 0) {
      clearT = 2.4;
      bannerText = `ROUND ${s.round} CLEAR`;
      balls = [];
      caps = [];
      bolts = [];
      sfx.win();
    }
  }

  function brickAt(x: number, y: number): number {
    if (x < FL || x >= FR || y < BY || y >= BY + 13 * BH) return -1;
    const c = Math.floor((x - FL) / BW);
    const r = Math.floor((y - BY) / BH);
    const i = r * COLS + c;
    return s.hits[i] !== 0 ? i : -1;
  }

  function collideBricks(b: Ball): number {
    const pts: [number, number][] = [[b.x - R, b.y - R], [b.x + R - 0.01, b.y - R], [b.x - R, b.y + R - 0.01], [b.x + R - 0.01, b.y + R - 0.01]];
    for (const [x, y] of pts) {
      const i = brickAt(x, y);
      if (i >= 0) return i;
    }
    return -1;
  }

  function applyCap(t: CapType): void {
    addScore(1000);
    sfx.pickup();
    paddleFlash = 20;
    if (t !== 'D' && t !== 'P' && t !== 'S') {
      targetW = 32;
      mode = 'none';
      for (const b of balls) if (b.stuck && launchT > 0) launch(b);
    }
    switch (t) {
      case 'E': targetW = 48; sfx.tone(300, 0.3, 'square', 0.2, 600); break;
      case 'S': speed = Math.max(1.5, baseSpeed() * 0.75); for (const b of balls) normalize(b); break;
      case 'C': mode = 'catch'; break;
      case 'L': mode = 'laser'; break;
      case 'P': s.lives++; sfx.win(); break;
      case 'D': {
        const src = balls.find((b) => !b.stuck) ?? balls[0];
        if (!src) break;
        if (src.stuck) launch(src);
        const base = Math.atan2(src.vx, -src.vy);
        for (const d of [-0.5, 0.5]) {
          const nb: Ball = { ...src, stuck: false };
          const a = base + d;
          nb.vx = Math.sin(a) * speed;
          nb.vy = -Math.cos(a) * speed;
          if (nb.vy > -0.6) nb.vy = -0.6 * Math.sign(speed);
          balls.push(nb);
        }
        break;
      }
    }
  }

  function normalize(b: Ball): void {
    const m = Math.hypot(b.vx, b.vy) || 1;
    b.vx = (b.vx / m) * speed;
    b.vy = (b.vy / m) * speed;
    if (Math.abs(b.vy) < speed * 0.28) {
      b.vy = Math.sign(b.vy || -1) * speed * 0.28;
      b.vx = Math.sign(b.vx || 1) * Math.sqrt(speed * speed - b.vy * b.vy);
    }
  }

  function stepBall(b: Ball): boolean {
    normalize(b);
    const steps = Math.ceil(speed / 1.5);
    for (let k = 0; k < steps; k++) {
      // x axis
      b.x += b.vx / steps;
      if (b.x < FL + R) { b.x = FL + R; b.vx = Math.abs(b.vx); sfx.tone(200, 0.02, 'square', 0.08); }
      if (b.x > FR - R) { b.x = FR - R; b.vx = -Math.abs(b.vx); sfx.tone(200, 0.02, 'square', 0.08); }
      let i = collideBricks(b);
      if (i >= 0) {
        b.x -= b.vx / steps;
        b.vx = -b.vx;
        hitBrick(i);
        if (clearT > 0) return true;
      }
      // y axis
      b.y += b.vy / steps;
      if (b.y < FT + R) { b.y = FT + R; b.vy = Math.abs(b.vy); sfx.tone(200, 0.02, 'square', 0.08); }
      i = collideBricks(b);
      if (i >= 0) {
        b.y -= b.vy / steps;
        b.vy = -b.vy;
        hitBrick(i);
        if (clearT > 0) return true;
      }
      // paddle
      if (b.vy > 0 && b.y + R >= PY && b.y + R <= PY + PH + 2 && b.x >= paddleX - paddleW / 2 - R && b.x <= paddleX + paddleW / 2 + R) {
        const off = b.x - paddleX;
        const t = clamp(off / (paddleW / 2), -1, 1);
        const sign = t === 0 ? Math.sign(b.vx) || 1 : Math.sign(t);
        speed = Math.min(maxSpeed(), speed + 0.03);
        setVel(b, sign * (12 + 50 * Math.abs(t)));
        b.y = PY - R;
        if (mode === 'catch') {
          b.stuck = true;
          b.off = off;
          b.stickT = 180;
          sfx.tone(300, 0.05, 'square', 0.2);
        } else {
          sfx.tone(330, 0.05, 'square', 0.25, 380);
        }
        return true;
      }
    }
    return b.y < 250;
  }

  function loseLife(): void {
    dying = 1.6;
    s.lives--;
    shake = 8;
    sfx.lose();
    burst(paddleX, PY, '#e5e7eb', 20);
    burst(paddleX, PY, '#ef4444', 14);
  }

  function nextRound(): void {
    s.round++;
    Object.assign(s, buildRound(s.round));
    paddleX = 160;
    resetLife();
    host.requestSave();
  }

  return {
    update() {
      time++;
      host.setStatus(`Score ${s.score}   Round ${s.round}   Lives ${s.lives}   Best ${host.highScore}`);
      shake = Math.max(0, shake - 0.5);
      paddleFlash = Math.max(0, paddleFlash - 1);
      for (const [k, v] of shine) { if (v <= 1) shine.delete(k); else shine.set(k, v - 1); }
      for (const p of parts) { p.x += p.vx; p.y += p.vy; p.vy += 0.12; p.life--; }
      parts = parts.filter((p) => p.life > 0);

      if (dying > 0) {
        dying -= 1 / 60;
        if (dying <= 0) {
          if (s.lives <= 0) {
            if (!over) {
              over = true;
              host.gameOver({ score: s.score, message: `Reached round ${s.round}` });
            }
            dying = 0.0001;
            return;
          }
          resetLife();
          host.requestSave();
        }
        return;
      }
      if (clearT > 0) {
        clearT -= 1 / 60;
        if (clearT <= 0) nextRound();
        return;
      }

      // paddle movement
      const m = input.mouse;
      if (m.inside && m.x !== lastMouseX) {
        if (lastMouseX >= 0) useMouse = true;
        lastMouseX = m.x;
      }
      const left = input.down('ArrowLeft');
      const right = input.down('ArrowRight');
      if (left || right) useMouse = false;
      if (useMouse) paddleX = m.x;
      else paddleX += (right ? 4 : 0) - (left ? 4 : 0);
      paddleW += clamp(targetW - paddleW, -1, 1);
      paddleX = clamp(paddleX, FL + paddleW / 2, FR - paddleW / 2);

      banner -= 1 / 60;

      const fire = input.pressed('Space') || input.clicked();
      let launched = false;
      for (const b of balls) {
        if (b.stuck) {
          b.x = paddleX + clamp(b.off, -paddleW / 2, paddleW / 2);
          b.y = PY - R;
          b.stickT--;
          if (fire || (launchT === 0 && banner <= -3) || (launchT > 0 && b.stickT <= 0)) {
            launch(b);
            launchT = 1;
            launched = true;
          }
        }
      }
      if (fire && mode === 'laser' && !launched && bolts.length < 4) {
        bolts.push({ x: paddleX - paddleW / 2 + 3, y: PY - 2 }, { x: paddleX + paddleW / 2 - 3, y: PY - 2 });
        sfx.laser();
      }

      balls = balls.filter((b) => (b.stuck ? true : stepBall(b)));
      if (clearT > 0) return;

      speed = Math.min(maxSpeed(), speed + 0.0005);

      for (const bo of bolts) {
        bo.y -= 6;
        const i = brickAt(bo.x, bo.y);
        if (i >= 0) {
          hitBrick(i);
          bo.y = -100;
          if (clearT > 0) return;
        }
      }
      bolts = bolts.filter((bo) => bo.y > FT);

      for (const c of caps) {
        c.y += 1;
        if (c.y + 4 >= PY && c.y - 4 <= PY + PH && Math.abs(c.x - paddleX) < paddleW / 2 + 8) {
          applyCap(c.t);
          c.y = 999;
        }
      }
      caps = caps.filter((c) => c.y < 245);

      if (balls.length === 0) loseLife();
    },

    draw(g) {
      clear(g, '#000');
      g.save();
      if (shake > 0) g.translate(Math.round((Math.random() - 0.5) * shake), Math.round((Math.random() - 0.5) * shake));

      // playfield backdrop
      const [bg1, bg2] = BG_COLORS[(s.round - 1) % BG_COLORS.length];
      rect(g, FL, FT, FR - FL, 240 - FT, bg1);
      for (let y = FT; y < 240; y += 16) {
        for (let x = FL; x < FR; x += 16) {
          const odd = ((x - FL) / 16 + (y - FT) / 16) % 2;
          if (odd) rect(g, x, y, 16, 16, bg2);
          rect(g, x + 7, y + 7, 2, 2, odd ? bg1 : bg2);
        }
      }

      // pipes
      const pipe = (x: number, y: number, w: number, h: number, vertical: boolean) => {
        rect(g, x, y, w, h, '#6b7280');
        if (vertical) {
          rect(g, x + 1, y, 2, h, '#d1d5db');
          rect(g, x + w - 2, y, 2, h, '#374151');
          for (let yy = y + 20; yy < y + h; yy += 48) { rect(g, x - 1, yy, w + 2, 6, '#9ca3af'); rect(g, x - 1, yy + 5, w + 2, 1, '#374151'); }
        } else {
          rect(g, x, y + 1, w, 2, '#d1d5db');
          rect(g, x, y + h - 2, w, 2, '#374151');
          for (let xx = x + 40; xx < x + w; xx += 64) { rect(g, xx, y - 1, 6, h + 2, '#9ca3af'); rect(g, xx + 5, y - 1, 1, h + 2, '#374151'); }
        }
      };
      pipe(8, 16, 8, 224, true);
      pipe(FR, 16, 8, 224, true);
      pipe(8, 16, 304, 8, false);

      // bricks
      for (let i = 0; i < s.kinds.length; i++) {
        if (s.hits[i] === 0) continue;
        const k = s.kinds[i];
        const c = BRICK_COLORS[k] ?? BRICK_COLORS.w;
        const x = FL + (i % COLS) * BW;
        const y = BY + Math.floor(i / COLS) * BH;
        rect(g, x, y, BW - 1, BH - 1, c[0]);
        rect(g, x, y, BW - 1, 1, c[1]);
        rect(g, x, y, 1, BH - 1, c[1]);
        rect(g, x, y + BH - 2, BW - 1, 1, c[2]);
        rect(g, x + BW - 2, y, 1, BH - 1, c[2]);
        rect(g, x + BW - 1, y + 1, 1, BH, 'rgba(0,0,0,0.5)');
        rect(g, x + 1, y + BH - 1, BW - 1, 1, 'rgba(0,0,0,0.5)');
        const sh = shine.get(i);
        if (sh) {
          const sx = x + Math.round(((12 - sh) / 12) * (BW + 4)) - 4;
          for (let d = 0; d < 3; d++) {
            const px = sx + d;
            if (px >= x && px < x + BW - 1) rect(g, px, y + 1, 1, BH - 3, '#ffffff');
          }
        }
      }

      // capsules
      for (const c of caps) {
        const col = CAP_COLORS[c.t];
        rect(g, c.x - 7, c.y - 3, 14, 7, col);
        rect(g, c.x - 8, c.y - 2, 1, 5, col);
        rect(g, c.x + 7, c.y - 2, 1, 5, col);
        const band = Math.floor(time / 4) % 7;
        rect(g, c.x - 7, c.y - 3 + (band % 7 < 3 ? 0 : 0), 14, 1, 'rgba(255,255,255,0.6)');
        rect(g, c.x - 7, c.y + 3, 14, 1, 'rgba(0,0,0,0.4)');
        text(g, c.t, c.x + 1, c.y - 3, { color: '#000', align: 'center' });
        text(g, c.t, c.x, c.y - 4 + (band > 3 ? 1 : 0), { color: '#fff', align: 'center' });
      }

      // bolts
      for (const bo of bolts) {
        rect(g, bo.x - 1, bo.y - 4, 2, 6, '#fde047');
        rect(g, bo.x - 1, bo.y - 4, 2, 2, '#ffffff');
      }

      // paddle
      if (dying <= 0 || dying > 1.4) {
        const pw = Math.round(paddleW);
        const px = Math.round(paddleX - pw / 2);
        const flash = paddleFlash > 0 && Math.floor(paddleFlash / 3) % 2;
        const body = flash ? '#ffffff' : '#c0c7d1';
        rect(g, px + 5, PY, pw - 10, PH, body);
        rect(g, px + 5, PY, pw - 10, 1, '#ffffff');
        rect(g, px + 5, PY + PH - 1, pw - 10, 1, '#4b5563');
        const endC = mode === 'laser' ? '#fde047' : mode === 'catch' ? '#22c55e' : '#ef4444';
        for (const ex of [px, px + pw - 5]) {
          rect(g, ex, PY, 5, PH, endC);
          rect(g, ex, PY, 5, 1, '#fecaca');
          rect(g, ex, PY + PH - 1, 5, 1, '#7f1d1d');
        }
        rect(g, px + 4, PY + 1, 1, PH - 2, '#1f2937');
        rect(g, px + pw - 5, PY + 1, 1, PH - 2, '#1f2937');
        if (mode === 'laser') {
          rect(g, px + 2, PY - 3, 2, 3, '#9ca3af');
          rect(g, px + pw - 4, PY - 3, 2, 3, '#9ca3af');
        }
        const glow = Math.floor(time / 6) % 2;
        rect(g, Math.round(paddleX) - 2, PY + 2, 4, 2, glow ? '#22d3ee' : '#0891b2');
      }

      // balls
      for (const b of balls) {
        rect(g, b.x - 2, b.y - 1, 4, 2, '#f8fafc');
        rect(g, b.x - 1, b.y - 2, 2, 4, '#f8fafc');
        rect(g, b.x - 1, b.y - 1, 1, 1, '#ffffff');
        rect(g, b.x + 1, b.y, 1, 1, '#94a3b8');
      }

      for (const p of parts) rect(g, p.x, p.y, 2, 2, p.color);
      g.restore();

      // HUD
      rect(g, 0, 0, 320, 16, '#000');
      text(g, '1UP', 8, 0, { color: '#ef4444' });
      text(g, String(s.score).padStart(6, '0'), 8, 8, { color: '#ffffff' });
      text(g, 'HIGH SCORE', 160, 0, { color: '#ef4444', align: 'center' });
      text(g, String(Math.max(host.highScore, s.score)).padStart(6, '0'), 160, 8, { color: '#ffffff', align: 'center' });
      text(g, `RD${s.round}`, 312, 0, { color: '#fde047', align: 'right' });
      for (let i = 0; i < Math.min(s.lives - 1, 6); i++) {
        const x = 312 - 10 - i * 11;
        rect(g, x, 10, 10, 3, '#c0c7d1');
        rect(g, x, 10, 2, 3, '#ef4444');
        rect(g, x + 8, 10, 2, 3, '#ef4444');
      }

      const cx = (FL + FR) / 2;
      if (banner > 0 && dying <= 0) {
        text(g, bannerText, cx, 160, { color: '#ffffff', align: 'center', shadow: '#000' });
        if (banner < 1.2) text(g, 'READY', cx, 176, { color: '#fde047', align: 'center', shadow: '#000' });
      }
      if (clearT > 0) {
        const col = Math.floor(clearT * 8) % 2 ? '#fde047' : '#ffffff';
        text(g, bannerText, cx, 150, { color: col, align: 'center', shadow: '#000' });
      }
      if (dying > 0 && s.lives <= 0 && dying < 0.8) {
        text(g, 'GAME OVER', cx, 150, { color: '#ef4444', align: 'center', shadow: '#000' });
      }
    },

    save: () => (over || s.lives <= 0 ? undefined : s),
  } satisfies Game;
};

export default createBrickBreaker;
