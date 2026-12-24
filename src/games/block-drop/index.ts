import type { Game, GameFactory } from '../../shared/types';
import { clear, rect, strokeRect, text } from '../../shared/draw';
import { shuffle } from '../../shared/util';

const W = 10;
const H = 22;
const HIDDEN = 2;
const CELL = 10;
const WX = 110;
const WY = 20;

type Cell = [number, number];

const SHAPES: number[][][] = [
  [[0, 0, 0, 0], [1, 1, 1, 1], [0, 0, 0, 0], [0, 0, 0, 0]], // I
  [[1, 1], [1, 1]], // O
  [[0, 1, 0], [1, 1, 1], [0, 0, 0]], // T
  [[0, 1, 1], [1, 1, 0], [0, 0, 0]], // S
  [[1, 1, 0], [0, 1, 1], [0, 0, 0]], // Z
  [[1, 0, 0], [1, 1, 1], [0, 0, 0]], // J
  [[0, 0, 1], [1, 1, 1], [0, 0, 0]], // L
];

// [face, light, dark]
const COLORS: [string, string, string][] = [
  ['#22c5e6', '#a5f3fc', '#0e6e85'],
  ['#facc15', '#fef08a', '#9a7b06'],
  ['#a855f7', '#e9d5ff', '#5b1f99'],
  ['#22c55e', '#bbf7d0', '#14672f'],
  ['#ef4444', '#fecaca', '#8a1c1c'],
  ['#3b6cf6', '#c7d6fe', '#1c348a'],
  ['#f97316', '#fed7aa', '#8f3d07'],
];
const GREY: [string, string, string] = ['#6b7280', '#b8bec8', '#363a42'];

// SRS kick tables, y-up as in the guideline; negated when applied.
const KICK_JLSTZ: Record<string, Cell[]> = {
  '01': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
  '10': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
  '12': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
  '21': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
  '23': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
  '32': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
  '30': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
  '03': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
};
const KICK_I: Record<string, Cell[]> = {
  '01': [[0, 0], [-2, 0], [1, 0], [-2, -1], [1, 2]],
  '10': [[0, 0], [2, 0], [-1, 0], [2, 1], [-1, -2]],
  '12': [[0, 0], [-1, 0], [2, 0], [-1, 2], [2, -1]],
  '21': [[0, 0], [1, 0], [-2, 0], [1, -2], [-2, 1]],
  '23': [[0, 0], [2, 0], [-1, 0], [2, 1], [-1, -2]],
  '32': [[0, 0], [-2, 0], [1, 0], [-2, -1], [1, 2]],
  '30': [[0, 0], [1, 0], [-2, 0], [1, -2], [-2, 1]],
  '03': [[0, 0], [-1, 0], [2, 0], [-1, 2], [2, -1]],
};

const CLEAR_NAMES = ['', 'SINGLE', 'DOUBLE', 'TRIPLE', 'TETRIS!'];
const CLEAR_SCORE = [0, 100, 300, 500, 800];

function rotateCW(m: number[][]): number[][] {
  const n = m.length;
  return m.map((row, i) => row.map((_, j) => m[n - 1 - j][i]));
}

function buildRotations(): Cell[][][] {
  return SHAPES.map((shape) => {
    const rots: Cell[][] = [];
    let m = shape;
    for (let r = 0; r < 4; r++) {
      const cells: Cell[] = [];
      m.forEach((row, y) => row.forEach((v, x) => { if (v) cells.push([x, y]); }));
      rots.push(cells);
      m = rotateCW(m);
    }
    return rots;
  });
}
const ROT = buildRotations();

interface Piece { k: number; r: number; x: number; y: number }
interface State {
  board: number[];
  bag: number[];
  queue: number[];
  hold: number;
  holdUsed: boolean;
  cur: Piece;
  score: number;
  lines: number;
  level: number;
  b2b: boolean;
  combo: number;
}
interface Particle { x: number; y: number; vx: number; vy: number; life: number; color: string }
interface Popup { text: string; sub: string; t: number }

function gravitySeconds(level: number): number {
  const l = Math.min(level, 20);
  return Math.pow(0.8 - (l - 1) * 0.007, l - 1);
}

function drawBlock(g: CanvasRenderingContext2D, x: number, y: number, size: number, c: [string, string, string]): void {
  rect(g, x, y, size, size, c[0]);
  rect(g, x, y, size, 1, c[1]);
  rect(g, x, y, 1, size, c[1]);
  rect(g, x, y + size - 1, size, 1, c[2]);
  rect(g, x + size - 1, y, 1, size, c[2]);
  if (size >= 8) {
    rect(g, x + 2, y + 2, size - 5, 1, c[1]);
    rect(g, x + 2, y + 2, 1, 2, c[1]);
    rect(g, x + 3, y + size - 3, size - 5, 1, c[2]);
  }
}

const createBlockDrop: GameFactory = (host, saved) => {
  const { input, sfx } = host;

  function nextFromBag(st: State): number {
    if (st.bag.length === 0) st.bag = shuffle([0, 1, 2, 3, 4, 5, 6]);
    return st.bag.pop()!;
  }
  function spawnPiece(k: number): Piece {
    return { k, r: 0, x: k === 1 ? 4 : 3, y: 0 };
  }
  function takeNext(st: State): number {
    const k = st.queue.shift()!;
    while (st.queue.length < 3) st.queue.push(nextFromBag(st));
    return k;
  }
  function fresh(): State {
    const st: State = {
      board: new Array(W * H).fill(0), bag: [], queue: [], hold: -1, holdUsed: false,
      cur: spawnPiece(0), score: 0, lines: 0, level: 1, b2b: false, combo: -1,
    };
    while (st.queue.length < 3) st.queue.push(nextFromBag(st));
    st.cur = spawnPiece(takeNext(st));
    return st;
  }

  let s: State = (saved as State | undefined) ?? fresh();
  let fall = 0;
  let lockT = 0;
  let lockResets = 0;
  let lowestY = s.cur.y;
  let dasDir = 0;
  let dasT = 0;
  let arrT = 0;
  let clearAnim: { rows: number[]; t: number; before: number[] } | null = null;
  let parts: Particle[] = [];
  let popup: Popup | null = null;
  let ready = 1.6;
  let dead = 0;
  let over = false;
  let pendingTopOut = false;
  let shake = 0;
  let levelFlash = 0;
  let time = 0;

  function cellsOf(p: Piece): Cell[] {
    return ROT[p.k][p.r].map(([cx, cy]) => [p.x + cx, p.y + cy] as Cell);
  }
  function fits(p: Piece): boolean {
    for (const [x, y] of cellsOf(p)) {
      if (x < 0 || x >= W || y >= H) return false;
      if (y >= 0 && s.board[y * W + x]) return false;
    }
    return true;
  }
  function onGround(): boolean {
    return !fits({ ...s.cur, y: s.cur.y + 1 });
  }
  function resetLock(): void {
    if (lockResets < 15) {
      lockT = 0;
      lockResets++;
    }
  }
  function tryMove(dx: number, dy: number): boolean {
    const p = { ...s.cur, x: s.cur.x + dx, y: s.cur.y + dy };
    if (!fits(p)) return false;
    s.cur = p;
    if (p.y > lowestY) {
      lowestY = p.y;
      lockResets = 0;
      lockT = 0;
    }
    return true;
  }
  function rotate(dir: number): void {
    if (s.cur.k === 1) return;
    const to = (s.cur.r + dir + 4) % 4;
    const table = s.cur.k === 0 ? KICK_I : KICK_JLSTZ;
    for (const [dx, dy] of table[`${s.cur.r}${to}`]) {
      const p = { ...s.cur, r: to, x: s.cur.x + dx, y: s.cur.y - dy };
      if (fits(p)) {
        s.cur = p;
        if (p.y > lowestY) { lowestY = p.y; lockResets = 0; }
        resetLock();
        sfx.tone(520, 0.03, 'square', 0.12, 660);
        return;
      }
    }
  }
  function setCurrent(p: Piece): void {
    s.cur = p;
    lowestY = p.y;
    lockT = 0;
    lockResets = 0;
    fall = 0;
    if (!fits(p)) {
      pendingTopOut = true;
      return;
    }
    tryMove(0, 1);
  }
  function hold(): void {
    if (s.holdUsed) return;
    const k = s.cur.k;
    if (s.hold < 0) {
      s.hold = k;
      setCurrent(spawnPiece(takeNext(s)));
    } else {
      const h = s.hold;
      s.hold = k;
      setCurrent(spawnPiece(h));
    }
    s.holdUsed = true;
    sfx.tone(330, 0.06, 'triangle', 0.2, 440);
  }

  function lock(): void {
    const cells = cellsOf(s.cur);
    let allHidden = true;
    for (const [x, y] of cells) {
      if (y >= 0) s.board[y * W + x] = s.cur.k + 1;
      if (y >= HIDDEN) allHidden = false;
    }
    sfx.tone(140, 0.05, 'square', 0.2, 90);
    const rows: number[] = [];
    for (let y = 0; y < H; y++) {
      let full = true;
      for (let x = 0; x < W; x++) if (!s.board[y * W + x]) { full = false; break; }
      if (full) rows.push(y);
    }
    if (rows.length) {
      const before = s.board.slice();
      const n = rows.length;
      const tetris = n === 4;
      let pts = CLEAR_SCORE[n] * s.level;
      let sub = '';
      if (tetris && s.b2b) { pts = Math.floor(pts * 1.5); sub = 'BACK-TO-BACK'; }
      s.b2b = tetris;
      s.combo++;
      if (s.combo > 0) { pts += 50 * s.combo * s.level; if (!sub) sub = `COMBO x${s.combo}`; }
      s.score += pts;
      const keep: number[] = [];
      for (let y = 0; y < H; y++) if (!rows.includes(y)) keep.push(...s.board.slice(y * W, y * W + W));
      s.board = new Array(n * W).fill(0).concat(keep);
      const oldLevel = s.level;
      s.lines += n;
      s.level = 1 + Math.floor(s.lines / 10);
      clearAnim = { rows, t: 0.42, before };
      popup = { text: CLEAR_NAMES[n], sub, t: 1.4 };
      for (const ry of rows) for (let x = 0; x < W; x++) {
        const c = COLORS[before[ry * W + x] - 1] ?? GREY;
        for (let i = 0; i < 3; i++) {
          parts.push({
            x: WX + x * CELL + 5, y: WY + (ry - HIDDEN) * CELL + 5,
            vx: (Math.random() - 0.5) * 160, vy: -Math.random() * 120 - 20, life: 0.6 + Math.random() * 0.5, color: c[i === 0 ? 1 : 0],
          });
        }
      }
      if (tetris) {
        shake = 0.35;
        sfx.win();
      } else {
        [523, 659, 784].slice(0, n).forEach((f, i) => setTimeout(() => sfx.tone(f, 0.08, 'square', 0.2), i * 60));
      }
      if (s.level > oldLevel) {
        levelFlash = 1.5;
        setTimeout(() => sfx.tone(880, 0.25, 'triangle', 0.25, 1320), 250);
      }
    } else {
      s.combo = -1;
    }
    s.holdUsed = false;
    if (allHidden) pendingTopOut = true;
    else setCurrent(spawnPiece(takeNext(s)));
    if (!clearAnim && pendingTopOut) die();
    host.requestSave();
  }

  function die(): void {
    dead = 0.0001;
    sfx.lose();
    shake = 0.3;
  }

  function hardDrop(): void {
    let n = 0;
    while (tryMove(0, 1)) n++;
    s.score += n * 2;
    shake = Math.max(shake, 0.12);
    for (const [x, y] of cellsOf(s.cur)) {
      parts.push({ x: WX + x * CELL + 5, y: WY + (y - HIDDEN) * CELL + 10, vx: (Math.random() - 0.5) * 50, vy: -Math.random() * 40, life: 0.3, color: '#ffffff' });
    }
    lock();
  }

  function updateFx(dt: number): void {
    time += dt;
    shake = Math.max(0, shake - dt);
    levelFlash = Math.max(0, levelFlash - dt);
    if (popup && (popup.t -= dt) <= 0) popup = null;
    for (const p of parts) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 300 * dt;
      p.life -= dt;
    }
    parts = parts.filter((p) => p.life > 0);
  }

  function horizontal(dt: number): void {
    const l = input.down('ArrowLeft');
    const r = input.down('ArrowRight');
    if (input.pressed('ArrowLeft')) { dasDir = -1; dasT = 0; arrT = 0; if (tryMove(-1, 0)) { resetLock(); sfx.tone(260, 0.015, 'square', 0.06); } }
    if (input.pressed('ArrowRight')) { dasDir = 1; dasT = 0; arrT = 0; if (tryMove(1, 0)) { resetLock(); sfx.tone(260, 0.015, 'square', 0.06); } }
    if ((dasDir === -1 && !l) || (dasDir === 1 && !r)) {
      dasDir = l ? -1 : r ? 1 : 0;
      dasT = 0;
    }
    if (dasDir) {
      dasT += dt;
      if (dasT > 0.17) {
        arrT += dt;
        while (arrT >= 0.033) {
          arrT -= 0.033;
          if (tryMove(dasDir, 0)) resetLock();
        }
      }
    }
  }

  return {
    update(dt) {
      updateFx(dt);
      host.setStatus(`Score ${s.score}   Level ${s.level}   Lines ${s.lines}   Best ${host.highScore}`);
      if (dead) {
        dead += dt;
        if (dead > 1.8 && !over) {
          over = true;
          host.gameOver({ score: s.score, message: `Level ${s.level} \u00b7 ${s.lines} lines` });
        }
        return;
      }
      if (ready > 0) {
        ready -= dt;
        return;
      }
      if (clearAnim) {
        clearAnim.t -= dt;
        if (clearAnim.t <= 0) {
          clearAnim = null;
          if (pendingTopOut) die();
        }
        return;
      }
      if (pendingTopOut) { die(); return; }

      if (input.pressed('KeyC')) hold();
      if (input.pressed('ArrowUp') || input.pressed('KeyX')) rotate(1);
      if (input.pressed('KeyZ')) rotate(-1);
      horizontal(dt);
      if (input.pressed('Space')) { hardDrop(); return; }

      const g = gravitySeconds(s.level);
      const soft = input.down('ArrowDown');
      const rate = soft ? Math.max(1 / g, 30) : 1 / g;
      fall += dt * rate;
      while (fall >= 1) {
        fall -= 1;
        if (tryMove(0, 1)) {
          if (soft) s.score += 1;
        } else {
          fall = 0;
          break;
        }
      }
      if (onGround()) {
        lockT += dt;
        if (lockT >= 0.5) lock();
      } else if (lockT > 0) {
        lockT = 0;
      }
    },

    draw(g) {
      clear(g, '#140a33');
      // backdrop brickwork
      for (let y = 0; y < 240; y += 8) {
        const off = (y / 8) % 2 ? 8 : 0;
        for (let x = -off; x < 320; x += 16) {
          rect(g, x, y, 15, 7, '#1b1042');
        }
      }
      g.save();
      if (shake > 0) g.translate(Math.round((Math.random() - 0.5) * 4 * shake * 6), Math.round((Math.random() - 0.5) * 4 * shake * 6));

      // well
      rect(g, WX - 4, WY - 4, W * CELL + 8, 20 * CELL + 8, '#4b5563');
      rect(g, WX - 3, WY - 3, W * CELL + 6, 1, '#9ca3af');
      rect(g, WX - 3, WY - 3, 1, 20 * CELL + 6, '#9ca3af');
      rect(g, WX - 1, WY - 1, W * CELL + 2, 20 * CELL + 2, '#1f2937');
      rect(g, WX, WY, W * CELL, 20 * CELL, '#05030f');
      for (let x = 1; x < W; x++) rect(g, WX + x * CELL, WY, 1, 20 * CELL, '#0d0a20');
      for (let y = 1; y < 20; y++) rect(g, WX, WY + y * CELL, W * CELL, 1, '#0d0a20');

      const board = clearAnim ? clearAnim.before : s.board;
      const flashOn = clearAnim ? Math.floor(clearAnim.t * 20) % 2 === 0 : false;
      for (let y = HIDDEN; y < H; y++) {
        const isClearing = clearAnim?.rows.includes(y);
        for (let x = 0; x < W; x++) {
          const v = board[y * W + x];
          if (!v) continue;
          const px = WX + x * CELL;
          const py = WY + (y - HIDDEN) * CELL;
          if (isClearing) {
            const shrink = clearAnim ? (1 - clearAnim.t / 0.42) * 5 : 0;
            rect(g, px + shrink, py, CELL - shrink * 2, CELL, flashOn ? '#ffffff' : COLORS[v - 1][1]);
          } else if (dead) {
            drawBlock(g, px, py, CELL, y >= H - Math.floor(dead * 16) ? GREY : COLORS[v - 1]);
          } else {
            drawBlock(g, px, py, CELL, COLORS[v - 1]);
          }
        }
      }

      if (!clearAnim && !dead && ready <= 0) {
        // ghost
        const ghost = { ...s.cur };
        while (fits({ ...ghost, y: ghost.y + 1 })) ghost.y++;
        const c = COLORS[s.cur.k];
        for (const [x, y] of cellsOf(ghost)) {
          if (y < HIDDEN) continue;
          strokeRect(g, WX + x * CELL, WY + (y - HIDDEN) * CELL, CELL, CELL, c[2]);
          rect(g, WX + x * CELL + 1, WY + (y - HIDDEN) * CELL + 1, CELL - 2, CELL - 2, 'rgba(255,255,255,0.05)');
        }
        const lockFade = onGround() ? 0.35 * Math.min(1, lockT / 0.5) : 0;
        for (const [x, y] of cellsOf(s.cur)) {
          if (y < HIDDEN) continue;
          drawBlock(g, WX + x * CELL, WY + (y - HIDDEN) * CELL, CELL, c);
          if (lockFade > 0) rect(g, WX + x * CELL, WY + (y - HIDDEN) * CELL, CELL, CELL, `rgba(0,0,0,${lockFade})`);
        }
      }

      for (const p of parts) rect(g, p.x, p.y, 2, 2, p.color);
      g.restore();

      // left panel
      const panel = (x: number, y: number, w: number, h: number, title: string) => {
        rect(g, x, y, w, h, '#0a0620');
        strokeRect(g, x, y, w, h, '#6d5bd0');
        rect(g, x + 4, y - 4, title.length * 8 + 4, 9, '#140a33');
        text(g, title, x + 6, y - 4, { color: '#c4b5fd' });
      };
      panel(16, 28, 80, 44, 'HOLD');
      if (s.hold >= 0) drawMini(g, s.hold, 56, 50, 10, s.holdUsed);

      panel(16, 88, 80, 136, 'SCORE');
      text(g, String(s.score).padStart(7, '0'), 56, 98, { color: '#ffffff', align: 'center' });
      text(g, 'HI', 22, 116, { color: '#c4b5fd' });
      text(g, String(Math.max(host.highScore, s.score)).padStart(7, '0'), 56, 128, { color: '#fde68a', align: 'center' });
      text(g, 'LEVEL', 22, 148, { color: '#c4b5fd' });
      text(g, String(s.level), 90, 160, { color: levelFlash > 0 && Math.floor(levelFlash * 8) % 2 ? '#ffffff' : '#86efac', align: 'right' });
      text(g, 'LINES', 22, 180, { color: '#c4b5fd' });
      text(g, String(s.lines), 90, 192, { color: '#86efac', align: 'right' });
      // progress to next level
      rect(g, 22, 210, 68, 6, '#1f1747');
      rect(g, 22, 210, Math.round(68 * ((s.lines % 10) / 10)), 6, '#8b5cf6');

      panel(224, 28, 80, 140, 'NEXT');
      s.queue.slice(0, 3).forEach((k, i) => {
        if (i === 0) drawMini(g, k, 264, 54, 10, false);
        else drawMini(g, k, 264, 54 + 22 + i * 30, 8, false);
      });

      text(g, 'BLOCK', 264, 184, { color: '#a78bfa', align: 'center' });
      text(g, 'DROP', 264, 196, { color: '#f0abfc', align: 'center' });

      // banners
      const cx = WX + (W * CELL) / 2;
      if (ready > 0 && !dead) {
        const msg = ready > 0.5 ? 'READY' : 'GO!';
        rect(g, WX, 104, W * CELL, 24, 'rgba(0,0,0,0.7)');
        text(g, msg, cx, 112, { color: ready > 0.5 ? '#fde047' : '#4ade80', align: 'center', shadow: '#000' });
      }
      if (popup && !dead) {
        const a = Math.min(1, popup.t * 2);
        g.globalAlpha = a;
        const big = popup.text === 'TETRIS!';
        const col = big ? (Math.floor(time * 12) % 2 ? '#fde047' : '#f472b6') : '#ffffff';
        text(g, popup.text, cx, 60 - (1.4 - popup.t) * 10, { color: col, align: 'center', shadow: '#000' });
        if (popup.sub) text(g, popup.sub, cx, 72 - (1.4 - popup.t) * 10, { color: '#93c5fd', align: 'center', shadow: '#000' });
        g.globalAlpha = 1;
      }
      if (levelFlash > 0 && !dead) {
        text(g, `LEVEL ${s.level}`, cx, 140, { color: Math.floor(levelFlash * 10) % 2 ? '#fde047' : '#ffffff', align: 'center', shadow: '#000' });
      }
      if (dead) {
        rect(g, WX, 104, W * CELL, 24, 'rgba(0,0,0,0.75)');
        text(g, 'GAME OVER', cx, 112, { color: '#f87171', align: 'center', shadow: '#000' });
      }
    },

    save: () => (dead || pendingTopOut ? undefined : s),
  } satisfies Game;
};

function drawMini(g: CanvasRenderingContext2D, k: number, cx: number, cy: number, size: number, dim: boolean): void {
  const cells = ROT[k][0];
  const xs = cells.map((c) => c[0]);
  const ys = cells.map((c) => c[1]);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const ox = cx - ((maxX - minX + 1) * size) / 2;
  const oy = cy - ((maxY - minY + 1) * size) / 2;
  for (const [x, y] of cells) drawBlock(g, ox + (x - minX) * size, oy + (y - minY) * size, size, dim ? GREY : COLORS[k]);
}

export default createBlockDrop;
