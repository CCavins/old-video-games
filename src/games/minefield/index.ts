import type { Game, GameFactory } from '../../shared/types';
import { bevel, clear, inRect, rect, text } from '../../shared/draw';
import { blit, GLYPHS } from '../klondike/cards';

const W = 640, H = 480;
const MENU_H = 18, FOOT_H = 18, B = 10, HEAD_H = 44;

interface Level { cols: number; rows: number; mines: number; cell: number; name: string; base: number }
const LEVELS: Level[] = [
  { cols: 9, rows: 9, mines: 10, cell: 32, name: 'Beginner', base: 1000 },
  { cols: 16, rows: 16, mines: 40, cell: 22, name: 'Intermediate', base: 4000 },
  { cols: 30, rows: 16, mines: 99, cell: 20, name: 'Expert', base: 10000 },
];

const COVERED = 0, OPEN = 1, FLAG = 2, QUEST = 3;
const NUM_COLORS = ['', '#0000ff', '#008000', '#ff0000', '#000080', '#800000', '#008080', '#000000', '#808080'];

const MINE = [
  '......X......',
  '..X...X...X..',
  '...XXXXXXX...',
  '..XXXXXXXXX..',
  '..XXXXXXXXX..',
  '..XXXXXXXXX..',
  'XXXXXXXXXXXXX',
  '..XXXXXXXXX..',
  '..XXXXXXXXX..',
  '..XXXXXXXXX..',
  '...XXXXXXX...',
  '..X...X...X..',
  '......X......',
];
const FLAG_RED = ['......XX', '....XXXX', '..XXXXXX', '....XXXX', '......XX'];
const FLAG_BLACK = [
  '.............', '.......X.....', '.......X.....', '.......X.....', '.......X.....', '.......X.....',
  '.......X.....', '.......X.....', '.....XXXX....', '...XXXXXXXX..', '...XXXXXXXX..',
];
const QMARK = ['.XXX.', 'X...X', '....X', '...X.', '..X..', '.....', '..X..'];

const SEGS: Record<string, string> = {
  '0': 'abcdef', '1': 'bc', '2': 'abged', '3': 'abgcd', '4': 'fgbc', '5': 'afgcd', '6': 'afgedc', '7': 'abc', '8': 'abcdefg', '9': 'abcdfg', '-': 'g',
};
const SEG_RECTS: Record<string, [number, number, number, number]> = {
  a: [2, 0, 9, 2], b: [11, 2, 2, 9], c: [11, 12, 2, 9], d: [2, 21, 9, 2], e: [0, 12, 2, 9], f: [0, 2, 2, 9], g: [2, 10, 9, 2],
};

interface MState {
  level: number;
  mines: number[] | null;
  cells: number[];
  time: number;
  started: boolean;
}

type Face = 'smile' | 'oh' | 'dead' | 'cool';

function freshState(level: number): MState {
  const L = LEVELS[level];
  return { level, mines: null, cells: new Array(L.cols * L.rows).fill(COVERED), time: 0, started: false };
}

const createMinefield: GameFactory = (host, saved) => {
  const { input, sfx } = host;
  let s: MState = (saved as MState | undefined) ?? freshState(0);
  let over: 0 | 1 | 2 = 0;
  let overT = 0;
  let boom = -1;
  let ended = false;
  let best: (number | null)[] = [null, null, null];
  let newBest = false;
  let faceDown = false;
  let chording = false;
  let lastBoth = false;
  let suppressLeft = false;

  host.store.get<(number | null)[]>('best').then((v) => { if (Array.isArray(v)) best = v; }).catch(() => undefined);
  if (!saved) {
    host.store.get<number>('level').then((v) => {
      if (typeof v === 'number' && v >= 0 && v < 3 && !s.started && v !== s.level) s = freshState(v);
    }).catch(() => undefined);
  }

  const lv = (): Level => LEVELS[s.level];

  function layout(): { px: number; py: number; pw: number; ph: number; gx: number; gy: number; fx: number; fy: number } {
    const L = lv();
    const pw = L.cols * L.cell + B * 2;
    const ph = B + HEAD_H + 8 + L.rows * L.cell + B;
    const px = Math.floor((W - pw) / 2);
    const py = MENU_H + Math.floor((H - MENU_H - FOOT_H - ph) / 2);
    const gx = px + B, gy = py + B + HEAD_H + 8;
    return { px, py, pw, ph, gx, gy, fx: px + Math.floor(pw / 2) - 13, fy: py + B + 9 };
  }

  function neighbors(i: number): number[] {
    const L = lv();
    const x = i % L.cols, y = Math.floor(i / L.cols);
    const out: number[] = [];
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nx = x + dx, ny = y + dy;
      if (nx >= 0 && ny >= 0 && nx < L.cols && ny < L.rows) out.push(ny * L.cols + nx);
    }
    return out;
  }

  function count(i: number): number {
    if (!s.mines) return 0;
    let n = 0;
    for (const j of neighbors(i)) n += s.mines[j];
    return n;
  }

  function placeMines(safe: number): void {
    const L = lv();
    const total = L.cols * L.rows;
    const avoid = new Set([safe, ...neighbors(safe)]);
    const mines = new Array(total).fill(0);
    let placed = 0;
    while (placed < L.mines) {
      const i = Math.floor(Math.random() * total);
      if (mines[i] || avoid.has(i)) continue;
      mines[i] = 1;
      placed++;
    }
    s.mines = mines;
  }

  function cellAt(mx: number, my: number): number {
    const L = lv();
    const { gx, gy } = layout();
    const cx = Math.floor((mx - gx) / L.cell), cy = Math.floor((my - gy) / L.cell);
    if (mx < gx || my < gy || cx >= L.cols || cy >= L.rows) return -1;
    return cy * L.cols + cx;
  }

  function flagsAround(i: number): number {
    return neighbors(i).filter((j) => s.cells[j] === FLAG).length;
  }

  function reveal(i: number): void {
    if (s.cells[i] === OPEN || s.cells[i] === FLAG) return;
    if (!s.mines) {
      placeMines(i);
      s.started = true;
    }
    if (s.mines![i]) {
      lose(i);
      return;
    }
    const stack = [i];
    while (stack.length) {
      const k = stack.pop()!;
      if (s.cells[k] === OPEN || s.cells[k] === FLAG) continue;
      s.cells[k] = OPEN;
      if (count(k) === 0) for (const j of neighbors(k)) if (s.cells[j] !== OPEN && s.cells[j] !== FLAG) stack.push(j);
    }
  }

  function chord(i: number): void {
    if (s.cells[i] !== OPEN) return;
    const n = count(i);
    if (!n || flagsAround(i) !== n) return;
    for (const j of neighbors(i)) {
      if (over) return;
      if (s.cells[j] === COVERED || s.cells[j] === QUEST) reveal(j);
    }
  }

  function lose(i: number): void {
    over = 1;
    overT = 0;
    boom = i;
    sfx.boom();
  }

  function checkWin(): void {
    if (over || !s.mines) return;
    const L = lv();
    let open = 0;
    for (const c of s.cells) if (c === OPEN) open++;
    if (open !== L.cols * L.rows - L.mines) return;
    over = 2;
    overT = 0;
    s.mines.forEach((m, k) => { if (m) s.cells[k] = FLAG; });
    sfx.win();
    const t = finalTime();
    const prev = best[s.level];
    if (prev == null || t < prev) {
      best = best.slice();
      best[s.level] = t;
      newBest = true;
      host.store.set('best', best).catch(() => undefined);
    }
  }

  function finalTime(): number {
    return Math.min(999, Math.max(1, Math.ceil(s.time)));
  }

  function restart(level = s.level): void {
    if (level !== s.level) host.store.set('level', level).catch(() => undefined);
    s = freshState(level);
    over = 0;
    boom = -1;
    newBest = false;
    sfx.select();
  }

  function finish(): void {
    if (ended) return;
    ended = true;
    const L = lv();
    if (over === 2) {
      const t = finalTime();
      host.gameOver({
        won: true,
        score: L.base + Math.max(0, 999 - t) * (s.level + 1) * 5,
        message: `${L.name} cleared in ${t}s${newBest ? ' - new best time!' : ''}`,
      });
    } else {
      const open = s.cells.filter((c) => c === OPEN).length;
      host.gameOver({ won: false, message: `Boom! ${L.name}, ${finalTime()}s \u00b7 ${open} squares cleared` });
    }
  }

  function menuItems(): { x: number; w: number; level: number }[] {
    const out: { x: number; w: number; level: number }[] = [];
    let x = 60;
    LEVELS.forEach((L, i) => {
      const w = (L.name.length + 4) * 8 + 8;
      out.push({ x, w, level: i });
      x += w + 6;
    });
    return out;
  }

  function mouseInput(): void {
    const m = input.mouse;
    const { fx, fy } = layout();
    if (input.clicked()) {
      if (m.y < MENU_H) {
        for (const it of menuItems()) if (m.x >= it.x && m.x < it.x + it.w) restart(it.level);
        return;
      }
      if (inRect(m.x, m.y, fx, fy, 26, 26)) faceDown = true;
    }
    if (faceDown && input.mouseReleased()) {
      faceDown = false;
      if (inRect(m.x, m.y, fx, fy, 26, 26)) restart();
      return;
    }
    if (faceDown || over) return;

    const both = m.down && m.rightDown;
    if (both) chording = true;
    const chordRelease = chording && lastBoth && !both;
    lastBoth = both;
    if (chordRelease) {
      const i = cellAt(m.x, m.y);
      if (i >= 0) chord(i);
      chording = false;
      suppressLeft = m.down;
      checkWin();
      return;
    }
    if (input.mouseReleased() && suppressLeft) {
      suppressLeft = false;
      return;
    }

    if (input.mouseReleased() && !chording) {
      const i = cellAt(m.x, m.y);
      if (i >= 0) {
        if (s.cells[i] === OPEN) chord(i);
        else if (s.cells[i] !== FLAG) {
          reveal(i);
          if (!over) sfx.tone(300, 0.02, 'square', 0.08);
        }
        checkWin();
      }
    }
    if (!m.down && !m.rightDown) chording = false;

    if (input.rightClicked() && !m.down) {
      const i = cellAt(m.x, m.y);
      if (i >= 0) {
        const c = s.cells[i];
        if (c === OPEN) chord(i);
        else {
          s.cells[i] = c === COVERED ? FLAG : c === FLAG ? QUEST : COVERED;
          sfx.tone(c === COVERED ? 660 : 440, 0.03, 'square', 0.1);
        }
        checkWin();
      }
    }
    if (input.doubleClicked()) {
      const i = cellAt(m.x, m.y);
      if (i >= 0 && s.cells[i] === OPEN) {
        chord(i);
        checkWin();
      }
    }
  }

  function drawLed(g: CanvasRenderingContext2D, x: number, y: number, v: number): void {
    rect(g, x, y, 43, 27, '#000');
    rect(g, x, y, 43, 1, '#808080');
    rect(g, x, y, 1, 27, '#808080');
    rect(g, x, y + 26, 43, 1, '#fff');
    rect(g, x + 42, y, 1, 27, '#fff');
    const str = v < 0 ? '-' + String(Math.min(99, -v)).padStart(2, '0') : String(Math.min(999, v)).padStart(3, '0');
    for (let k = 0; k < 3; k++) {
      const dx = x + 2 + k * 13 + k, dy = y + 2;
      const on = SEGS[str[k]] ?? '';
      for (const seg of 'abcdefg') {
        const [sx, sy, sw, sh] = SEG_RECTS[seg];
        rect(g, dx + sx, dy + sy, sw, sh, on.includes(seg) ? '#ff0000' : '#3a0000');
      }
    }
  }

  function drawFace(g: CanvasRenderingContext2D, x: number, y: number, face: Face, pressed: boolean): void {
    bevel(g, x, y, 26, 26, '#c0c0c0', pressed ? '#808080' : '#fff', pressed ? '#fff' : '#808080');
    if (!pressed) {
      rect(g, x + 1, y + 1, 24, 1, '#fff');
      rect(g, x + 1, y + 1, 1, 24, '#fff');
      rect(g, x + 1, y + 24, 24, 1, '#808080');
      rect(g, x + 24, y + 1, 1, 24, '#808080');
    }
    const o = pressed ? 1 : 0;
    const ox = x + o, oy = y + o;
    for (let py = 0; py < 26; py++) for (let px = 0; px < 26; px++) {
      const d = Math.hypot(px + 0.5 - 13, py + 0.5 - 14);
      if (d > 10) continue;
      let c = d > 9 ? '#000' : '#ffff00';
      if (py < 10 && d <= 10) c = d > 9 ? '#000' : '#e07000';
      rect(g, ox + px, oy + py, 1, 1, c);
    }
    rect(g, ox + 2, oy + 9, 22, 2, '#000');
    rect(g, ox + 3, oy + 9, 20, 1, '#ffa040');
    rect(g, ox + 11, oy + 5, 4, 3, '#fff');
    rect(g, ox + 12, oy + 6, 2, 1, '#ffff80');
    const k = '#000';
    if (face === 'dead') {
      for (const ex of [8, 15]) {
        rect(g, ox + ex, oy + 13, 1, 1, k); rect(g, ox + ex + 2, oy + 13, 1, 1, k);
        rect(g, ox + ex + 1, oy + 14, 1, 1, k);
        rect(g, ox + ex, oy + 15, 1, 1, k); rect(g, ox + ex + 2, oy + 15, 1, 1, k);
      }
      rect(g, ox + 10, oy + 19, 6, 1, k);
      rect(g, ox + 9, oy + 20, 1, 1, k);
      rect(g, ox + 16, oy + 20, 1, 1, k);
    } else if (face === 'cool') {
      rect(g, ox + 6, oy + 13, 14, 1, k);
      rect(g, ox + 7, oy + 13, 5, 3, k);
      rect(g, ox + 14, oy + 13, 5, 3, k);
      rect(g, ox + 9, oy + 19, 1, 1, k);
      rect(g, ox + 10, oy + 20, 6, 1, k);
      rect(g, ox + 16, oy + 19, 1, 1, k);
    } else {
      rect(g, ox + 9, oy + 13, 2, 2, k);
      rect(g, ox + 15, oy + 13, 2, 2, k);
      if (face === 'oh') {
        rect(g, ox + 12, oy + 18, 2, 1, k);
        rect(g, ox + 11, oy + 19, 1, 2, k);
        rect(g, ox + 14, oy + 19, 1, 2, k);
        rect(g, ox + 12, oy + 21, 2, 1, k);
      } else {
        rect(g, ox + 8, oy + 18, 1, 1, k);
        rect(g, ox + 9, oy + 19, 1, 1, k);
        rect(g, ox + 10, oy + 20, 6, 1, k);
        rect(g, ox + 16, oy + 19, 1, 1, k);
        rect(g, ox + 17, oy + 18, 1, 1, k);
      }
    }
  }

  function drawCell(g: CanvasRenderingContext2D, i: number, x: number, y: number, sz: number, pressed: boolean): void {
    const c = s.cells[i];
    const sc = sz >= 30 ? 2 : 1;
    const icon = (bm: readonly string[], color: string, w: number, h: number, dy = 0): void =>
      blit(g, bm, x + Math.floor((sz - w * sc) / 2), y + Math.floor((sz - h * sc) / 2) + dy * sc, color, sc);
    const isMine = !!s.mines && s.mines[i] === 1;
    const showOpen = c === OPEN || pressed || (over === 1 && isMine && c !== FLAG);
    if (showOpen) {
      rect(g, x, y, sz, sz, i === boom ? '#ff0000' : '#c0c0c0');
      rect(g, x, y, sz, 1, '#808080');
      rect(g, x, y, 1, sz, '#808080');
      if (c === OPEN) {
        const n = count(i);
        if (n) {
          const gs = sz >= 30 ? 3 : 2;
          const gx = x + Math.floor((sz - 6 * gs) / 2), gy = y + Math.floor((sz - 7 * gs) / 2);
          blit(g, GLYPHS[String(n)], gx, gy, NUM_COLORS[n], gs);
          blit(g, GLYPHS[String(n)], gx + 1, gy, NUM_COLORS[n], gs);
        }
      } else if (over === 1 && isMine) {
        icon(MINE, '#000', 13, 13);
        rect(g, x + Math.floor((sz - 13 * sc) / 2) + 4 * sc, y + Math.floor((sz - 13 * sc) / 2) + 4 * sc, 2 * sc, 2 * sc, '#fff');
      }
      return;
    }
    const t = sz >= 30 ? 3 : 2;
    rect(g, x, y, sz, sz, '#c0c0c0');
    rect(g, x, y, sz, t, '#fff');
    rect(g, x, y, t, sz, '#fff');
    for (let k = 0; k < t; k++) {
      rect(g, x + k + 1, y + sz - 1 - k, sz - k - 1, 1, '#808080');
      rect(g, x + sz - 1 - k, y + k + 1, 1, sz - k - 1, '#808080');
    }
    if (c === FLAG) {
      icon(FLAG_BLACK, '#000', 13, 11);
      icon(FLAG_RED, '#ff0000', 13, 11, 1);
      if (over === 1 && !isMine) {
        const ix = x + Math.floor((sz - 13 * sc) / 2), iy = y + Math.floor((sz - 13 * sc) / 2);
        rect(g, x + 1, y + 1, sz - 2, sz - 2, '#c0c0c0');
        blit(g, MINE, ix, iy, '#000', sc);
        for (let k = 0; k < 13 * sc; k++) {
          rect(g, ix + k, iy + k, sc, sc, '#ff0000');
          rect(g, ix + 13 * sc - sc - k, iy + k, sc, sc, '#ff0000');
        }
      }
    } else if (c === QUEST) {
      const gs = sz >= 30 ? 3 : 2;
      blit(g, QMARK, x + Math.floor((sz - 5 * gs) / 2), y + Math.floor((sz - 7 * gs) / 2), '#000', gs);
    }
  }

  return {
    update(dt) {
      if (over) {
        overT += dt;
        if ((overT > 0.6 && (input.clicked() || input.anyPressed() || input.rightClicked())) || overT > 5) finish();
      } else {
        if (s.started) s.time = Math.min(999, s.time + dt);
        for (let k = 0; k < 3; k++) if (input.pressed(`Digit${k + 1}`) || input.pressed(`Numpad${k + 1}`)) restart(k);
        mouseInput();
      }
      const L = lv();
      const flags = s.cells.filter((c) => c === FLAG).length;
      const b = best[s.level];
      host.setStatus(`${L.name}   Mines ${L.mines - flags}   Time ${s.started ? finalTime() : 0}   Best ${b == null ? '--' : b + 's'}`);
    },

    draw(g) {
      clear(g, '#008080');
      const L = lv();
      const { px, py, pw, ph, gx, gy, fx, fy } = layout();
      // menu bar
      rect(g, 0, 0, W, MENU_H, '#fff');
      rect(g, 0, MENU_H - 1, W, 1, '#000');
      text(g, 'Level:', 6, 5, { color: '#000' });
      for (const it of menuItems()) {
        const on = it.level === s.level;
        if (on) rect(g, it.x, 1, it.w, MENU_H - 2, '#000080');
        text(g, `${it.level + 1} ${LEVELS[it.level].name}`, it.x + 4, 5, { color: on ? '#fff' : '#000' });
      }
      // window panel
      rect(g, px - 1, py - 1, pw + 2, ph + 2, '#000');
      bevel(g, px, py, pw, ph);
      rect(g, px + 1, py + 1, pw - 2, 2, '#fff');
      rect(g, px + 1, py + 1, 2, ph - 2, '#fff');
      // header
      const hx = px + B, hy = py + B;
      const hw = L.cols * L.cell;
      bevel(g, hx - 2, hy - 2, hw + 4, HEAD_H + 2, '#c0c0c0', '#808080', '#fff');
      bevel(g, hx - 1, hy - 1, hw + 2, HEAD_H, '#c0c0c0', '#808080', '#fff');
      const flags = s.cells.filter((c) => c === FLAG).length;
      drawLed(g, hx + 6, hy + 8, L.mines - flags);
      drawLed(g, hx + hw - 49, hy + 8, s.started ? finalTime() : 0);
      const m = input.mouse;
      const face: Face = over === 1 ? 'dead' : over === 2 ? 'cool' : m.down && !faceDown && cellAt(m.x, m.y) >= 0 ? 'oh' : 'smile';
      drawFace(g, fx, fy, face, faceDown && inRect(m.x, m.y, fx, fy, 26, 26));
      // board
      for (let k = 0; k < 3; k++) {
        rect(g, gx - 3 + k, gy - 3 + k, L.cols * L.cell + 6 - k * 2, 1, '#808080');
        rect(g, gx - 3 + k, gy - 3 + k, 1, L.rows * L.cell + 6 - k * 2, '#808080');
        rect(g, gx - 3 + k, gy + L.rows * L.cell + 2 - k, L.cols * L.cell + 6 - k * 2, 1, '#fff');
        rect(g, gx + L.cols * L.cell + 2 - k, gy - 3 + k, 1, L.rows * L.cell + 6 - k * 2, '#fff');
      }
      const pressedSet = new Set<number>();
      if (!over && !faceDown && m.down) {
        const i = cellAt(m.x, m.y);
        if (i >= 0) {
          const group = m.rightDown || chording || s.cells[i] === OPEN ? [i, ...neighbors(i)] : [i];
          for (const j of group) if (s.cells[j] === COVERED || s.cells[j] === QUEST) pressedSet.add(j);
        }
      }
      for (let y = 0; y < L.rows; y++) for (let x = 0; x < L.cols; x++) {
        const i = y * L.cols + x;
        drawCell(g, i, gx + x * L.cell, gy + y * L.cell, L.cell, pressedSet.has(i));
      }
      // footer
      if (over) {
        const msg = over === 2
          ? `Field cleared in ${finalTime()}s!${newBest ? ' New best time!' : ''}  Click to continue`
          : 'BOOM! You hit a mine.  Click to continue';
        text(g, msg, W / 2, H - FOOT_H + 5, { color: '#ffff55', align: 'center', shadow: '#003030' });
      } else {
        const bt = LEVELS.map((lvl, k) => `${lvl.name} ${best[k] == null ? '--' : best[k] + 's'}`).join('   ');
        text(g, `Best: ${bt}`, W / 2, H - FOOT_H + 5, { color: '#fff', align: 'center', shadow: '#003030' });
      }
    },

    save: () => (s.started && !over ? s : undefined),
  } satisfies Game;
};

export default createMinefield;
