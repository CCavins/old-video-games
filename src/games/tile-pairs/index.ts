import type { Game, GameFactory } from '../../shared/types';
import { bevel, clear, inRect, rect, strokeRect, text } from '../../shared/draw';
import { shuffle } from '../../shared/util';
import { LAYOUTS, type Slot } from './layouts';
import { buildDeckPairs, DEPTH, drawTile, kindsMatch, TH, TILE_KINDS, TW } from './tiles';

const W = 640;
const H = 480;
const TOP_H = 24;
const BOT_H = 22;

interface UndoSnap {
  kinds: number[];
  removed: boolean[];
  score: number;
  shuffles: number;
}

interface TPState {
  layoutIdx: number;
  kinds: number[];
  removed: boolean[];
  score: number;
  time: number;
  started: boolean;
  shuffles: number;
  undo: UndoSnap[];
}

function isFreeInMask(idx: number, slots: readonly Slot[], active: readonly boolean[]): boolean {
  if (!active[idx]) return false;
  const a = slots[idx];
  let leftBlocked = false;
  let rightBlocked = false;
  for (let j = 0; j < slots.length; j++) {
    if (j === idx || !active[j]) continue;
    const b = slots[j];
    if (b.gz > a.gz && Math.abs(b.gx - a.gx) < 2 && Math.abs(b.gy - a.gy) < 2) {
      return false;
    }
    if (b.gz === a.gz && Math.abs(b.gy - a.gy) < 2) {
      if (b.gx === a.gx - 2) leftBlocked = true;
      else if (b.gx === a.gx + 2) rightBlocked = true;
    }
  }
  return !(leftBlocked && rightBlocked);
}

/**
 * Generates a guaranteed-solvable assignment of `pairs` onto `slots`
 * by reverse-removing pairs from currently free positions.
 */
function generateSolvable(slots: readonly Slot[], pairs: readonly [number, number][]): number[] | null {
  const n = slots.length;
  for (let attempt = 0; attempt < 60; attempt++) {
    const active = new Array<boolean>(n).fill(true);
    const kinds = new Array<number>(n).fill(0);
    const deck = shuffle(pairs.slice());
    let ok = true;

    for (let p = 0; p < deck.length; p++) {
      const free: number[] = [];
      for (let i = 0; i < n; i++) {
        if (isFreeInMask(i, slots, active)) free.push(i);
      }
      if (free.length < 2) {
        ok = false;
        break;
      }
      const ia = Math.floor(Math.random() * free.length);
      const a = free[ia];
      free[ia] = free[free.length - 1];
      free.pop();
      const ib = Math.floor(Math.random() * free.length);
      const b = free[ib];

      kinds[a] = deck[p][0];
      kinds[b] = deck[p][1];
      active[a] = false;
      active[b] = false;
    }

    if (ok) return kinds;
  }
  return null;
}

function dealLayout(layoutIdx: number): TPState {
  const slots = LAYOUTS[layoutIdx].slots;
  const pairs = buildDeckPairs();
  let kinds = generateSolvable(slots, pairs);
  if (!kinds) {
    // Fallback (should not happen for 144-tile classic layouts)
    kinds = shuffle(pairs.flat());
  }
  return {
    layoutIdx,
    kinds,
    removed: new Array<boolean>(slots.length).fill(false),
    score: 0,
    time: 0,
    started: false,
    shuffles: 0,
    undo: [],
  };
}

function boardOrigin(slots: readonly Slot[]): [number, number] {
  let maxX = 0;
  let maxY = 0;
  let maxZ = 0;
  for (const sl of slots) {
    if (sl.gx > maxX) maxX = sl.gx;
    if (sl.gy > maxY) maxY = sl.gy;
    if (sl.gz > maxZ) maxZ = sl.gz;
  }
  const boardW = (maxX + 2) * (TW / 2) + DEPTH;
  const boardH = (maxY + 2) * (TH / 2) + DEPTH;
  const bx = Math.floor((W - boardW) / 2) + Math.floor((maxZ * DEPTH) / 2);
  const by = TOP_H + Math.floor((H - TOP_H - BOT_H - boardH) / 2) + Math.floor((maxZ * DEPTH) / 2);
  return [bx, by];
}

function drawOrderIndices(slots: readonly Slot[]): number[] {
  const idxs = slots.map((_, i) => i);
  idxs.sort((ia, ib) => {
    const a = slots[ia];
    const b = slots[ib];
    if (a.gz !== b.gz) return a.gz - b.gz;
    if (a.gy !== b.gy) return a.gy - b.gy;
    return a.gx - b.gx;
  });
  return idxs;
}

const createTilePairs: GameFactory = (host, saved) => {
  const { input, sfx } = host;

  let s: TPState = saved && typeof saved === 'object' && Array.isArray((saved as TPState).kinds)
    ? (saved as TPState)
    : dealLayout(0);

  let selected = -1;
  let hintPair: [number, number] | null = null;
  let hintT = 0;
  let shakeIdx = -1;
  let shakeT = 0;
  let flash = '';
  let flashT = 0;
  let ended = false;
  let won = false;
  let winT = 0;

  let cachedLayoutIdx = -1;
  let order: number[] = [];
  let bx = 0;
  let by = 0;

  function syncLayoutCache(): void {
    if (cachedLayoutIdx === s.layoutIdx) return;
    cachedLayoutIdx = s.layoutIdx;
    const slots = LAYOUTS[s.layoutIdx].slots;
    order = drawOrderIndices(slots);
    [bx, by] = boardOrigin(slots);
  }

  function slots(): readonly Slot[] {
    return LAYOUTS[s.layoutIdx].slots;
  }

  function tileXY(idx: number): [number, number] {
    const sl = slots()[idx];
    let x = bx + sl.gx * (TW / 2) - sl.gz * DEPTH;
    const y = by + sl.gy * (TH / 2) - sl.gz * DEPTH;
    if (idx === shakeIdx && shakeT > 0) {
      x += Math.round(Math.sin(shakeT * 55) * 3);
    }
    return [x, y];
  }

  function isTileFree(idx: number): boolean {
    const sl = slots();
    if (s.removed[idx]) return false;
    const a = sl[idx];
    let leftBlocked = false;
    let rightBlocked = false;
    for (let j = 0; j < sl.length; j++) {
      if (j === idx || s.removed[j]) continue;
      const b = sl[j];
      if (b.gz > a.gz && Math.abs(b.gx - a.gx) < 2 && Math.abs(b.gy - a.gy) < 2) return false;
      if (b.gz === a.gz && Math.abs(b.gy - a.gy) < 2) {
        if (b.gx === a.gx - 2) leftBlocked = true;
        else if (b.gx === a.gx + 2) rightBlocked = true;
      }
    }
    return !(leftBlocked && rightBlocked);
  }

  function findMoves(): [number, number][] {
    const free: number[] = [];
    const n = slots().length;
    for (let i = 0; i < n; i++) {
      if (!s.removed[i] && isTileFree(i)) free.push(i);
    }
    const moves: [number, number][] = [];
    for (let i = 0; i < free.length; i++) {
      for (let j = i + 1; j < free.length; j++) {
        if (kindsMatch(s.kinds[free[i]], s.kinds[free[j]])) {
          moves.push([free[i], free[j]]);
        }
      }
    }
    return moves;
  }

  function remainingCount(): number {
    let n = 0;
    for (const r of s.removed) if (!r) n++;
    return n;
  }

  function say(msg: string): void {
    flash = msg;
    flashT = 2.4;
  }

  function pushUndo(): void {
    s.undo.push({
      kinds: s.kinds.slice(),
      removed: s.removed.slice(),
      score: s.score,
      shuffles: s.shuffles,
    });
    if (s.undo.length > 120) s.undo.shift();
  }

  function hitTest(mx: number, my: number): number {
    syncLayoutCache();
    for (let k = order.length - 1; k >= 0; k--) {
      const idx = order[k];
      if (s.removed[idx]) continue;
      const [x, y] = tileXY(idx);
      if (inRect(mx, my, x, y, TW, TH)) return idx;
    }
    return -1;
  }

  function doUndo(): void {
    const prev = s.undo.pop();
    if (!prev) {
      say('Nothing to undo');
      sfx.tone(150, 0.06, 'square', 0.08);
      return;
    }
    s.kinds = prev.kinds;
    s.removed = prev.removed;
    s.score = prev.score;
    s.shuffles = prev.shuffles;
    selected = -1;
    hintPair = null;
    hintT = 0;
    sfx.tone(260, 0.06, 'triangle', 0.14, 180);
    say('Undid last move');
  }

  function doHint(): void {
    const moves = findMoves();
    if (!moves.length) {
      say('No moves! Press S to shuffle');
      sfx.tone(140, 0.1, 'square', 0.1);
      return;
    }
    hintPair = moves[Math.floor(Math.random() * moves.length)];
    hintT = 3.0;
    s.score = Math.max(0, s.score - 25);
    s.started = true;
    sfx.tone(660, 0.07, 'sine', 0.12, 880);
    say(`Hint: ${TILE_KINDS[s.kinds[hintPair[0]]].label}`);
  }

  function doShuffle(): void {
    const remIdx: number[] = [];
    for (let i = 0; i < s.removed.length; i++) {
      if (!s.removed[i]) remIdx.push(i);
    }
    if (remIdx.length < 2) return;

    pushUndo();
    const sl = slots();
    const remSlots = remIdx.map((i) => sl[i]);

    // Group remaining tile kinds into valid matching pairs
    const byGroup = new Map<number, number[]>();
    for (const i of remIdx) {
      const k = s.kinds[i];
      const grp = TILE_KINDS[k].group;
      const arr = byGroup.get(grp);
      if (arr) arr.push(k);
      else byGroup.set(grp, [k]);
    }
    const pairs: [number, number][] = [];
    for (const arr of byGroup.values()) {
      shuffle(arr);
      for (let i = 0; i + 1 < arr.length; i += 2) {
        pairs.push([arr[i], arr[i + 1]]);
      }
    }

    const solved = generateSolvable(remSlots, pairs);
    if (solved) {
      for (let i = 0; i < remIdx.length; i++) s.kinds[remIdx[i]] = solved[i];
    } else {
      // Fallback: random shuffle until at least 1 move exists
      const flat = remIdx.map((i) => s.kinds[i]);
      for (let t = 0; t < 30; t++) {
        shuffle(flat);
        for (let i = 0; i < remIdx.length; i++) s.kinds[remIdx[i]] = flat[i];
        if (findMoves().length > 0) break;
      }
    }

    s.shuffles++;
    s.score = Math.max(0, s.score - 50);
    s.started = true;
    selected = -1;
    hintPair = null;
    hintT = 0;
    sfx.tone(320, 0.08, 'triangle', 0.14, 520);
    say('Shuffled remaining tiles');
  }

  function newLayout(): void {
    const next = (s.layoutIdx + 1) % LAYOUTS.length;
    s = dealLayout(next);
    selected = -1;
    hintPair = null;
    hintT = 0;
    shakeIdx = -1;
    shakeT = 0;
    won = false;
    winT = 0;
    sfx.select();
    say(`New layout: ${LAYOUTS[next].name}`);
  }

  function giveUp(): void {
    if (ended) return;
    ended = true;
    sfx.lose();
    const rem = remainingCount();
    host.gameOver({
      won: false,
      score: s.score,
      message: `${LAYOUTS[s.layoutIdx].name} \u00b7 ${rem} tiles left in ${Math.floor(s.time)}s`,
    });
  }

  function triggerWin(): void {
    if (won) return;
    won = true;
    winT = 0;
    const bonus = Math.max(0, 600 - Math.floor(s.time)) * 5;
    s.score += bonus;
    sfx.win();
    say(`Board cleared! Time bonus +${bonus}`);
  }

  function finishWin(): void {
    if (ended) return;
    ended = true;
    host.gameOver({
      won: true,
      score: s.score,
      message: `Cleared ${LAYOUTS[s.layoutIdx].name} in ${Math.floor(s.time)}s`,
    });
  }

  function handleTileClick(idx: number): void {
    if (!isTileFree(idx)) {
      shakeIdx = idx;
      shakeT = 0.25;
      sfx.tone(130, 0.08, 'sawtooth', 0.1, 95);
      return;
    }

    s.started = true;
    if (selected === idx) {
      selected = -1;
      sfx.tone(280, 0.04, 'square', 0.08);
      return;
    }

    if (selected < 0) {
      selected = idx;
      sfx.tone(440, 0.04, 'square', 0.1);
      return;
    }

    if (kindsMatch(s.kinds[selected], s.kinds[idx])) {
      pushUndo();
      const sl = slots();
      const pts = 100 + (sl[selected].gz + sl[idx].gz) * 25;
      s.removed[selected] = true;
      s.removed[idx] = true;
      s.score += pts;
      selected = -1;
      hintPair = null;
      hintT = 0;
      sfx.tone(540, 0.06, 'square', 0.12, 780);
      if (remainingCount() === 0) triggerWin();
    } else {
      selected = idx;
      sfx.tone(440, 0.04, 'square', 0.1);
    }
  }

  const BTN_SHUFFLE = { x: W / 2 - 122, y: H / 2 + 12, w: 112, h: 24 };
  const BTN_GIVEUP = { x: W / 2 + 10, y: H / 2 + 12, w: 112, h: 24 };

  syncLayoutCache();

  return {
    update(dt) {
      if (ended) return;
      if (flashT > 0) flashT = Math.max(0, flashT - dt);
      if (hintT > 0) {
        hintT = Math.max(0, hintT - dt);
        if (hintT === 0) hintPair = null;
      }
      if (shakeT > 0) {
        shakeT = Math.max(0, shakeT - dt);
        if (shakeT === 0) shakeIdx = -1;
      }

      if (won) {
        winT += dt;
        if ((winT > 0.6 && (input.clicked() || input.anyPressed())) || winT > 4.5) {
          finishWin();
        }
        host.setStatus(`Cleared!  Score ${s.score}  Time ${Math.floor(s.time)}s`);
        return;
      }

      if (s.started) s.time += dt;

      if (input.pressed('KeyH')) doHint();
      else if (input.pressed('KeyU')) doUndo();
      else if (input.pressed('KeyS')) doShuffle();
      else if (input.pressed('KeyN')) newLayout();

      const rem = remainingCount();
      const moves = findMoves();
      const stuck = rem > 0 && moves.length === 0;

      if (stuck && input.pressed('KeyG')) {
        giveUp();
        return;
      }

      if (input.clicked()) {
        const m = input.mouse;
        if (stuck) {
          if (inRect(m.x, m.y, BTN_SHUFFLE.x, BTN_SHUFFLE.y, BTN_SHUFFLE.w, BTN_SHUFFLE.h)) {
            doShuffle();
          } else if (inRect(m.x, m.y, BTN_GIVEUP.x, BTN_GIVEUP.y, BTN_GIVEUP.w, BTN_GIVEUP.h)) {
            giveUp();
            return;
          }
        } else {
          const hit = hitTest(m.x, m.y);
          if (hit >= 0) handleTileClick(hit);
          else selected = -1;
        }
      }

      host.setStatus(
        `${LAYOUTS[s.layoutIdx].name}  Tiles ${rem}  Moves ${moves.length}  Score ${s.score}  Time ${Math.floor(s.time)}s`,
      );
    },

    draw(g) {
      syncLayoutCache();

      // Rich classic emerald-teal felt background
      clear(g, '#0e4a3d');
      // Subtle table border frame
      strokeRect(g, 4, TOP_H + 4, W - 8, H - TOP_H - BOT_H - 8, '#176654');

      const rem = remainingCount();
      const moves = findMoves();
      const stuck = rem > 0 && moves.length === 0;
      const hovered = !won && !stuck ? hitTest(input.mouse.x, input.mouse.y) : -1;

      // Top HUD bar
      rect(g, 0, 0, W, TOP_H, '#082c24');
      rect(g, 0, TOP_H - 1, W, 1, '#1e7a64');
      text(g, `${LAYOUTS[s.layoutIdx].name.toUpperCase()}`, 10, 8, { size: 8, color: '#f5d76e' });
      text(g, `TILES: ${rem}`, 120, 8, { size: 8, color: '#e8f5f0' });
      text(g, `MOVES: ${moves.length}`, 225, 8, { size: 8, color: moves.length === 0 ? '#ff6b6b' : '#7ef0b8' });
      text(g, `SCORE: ${s.score}`, 345, 8, { size: 8, color: '#ffffff' });
      text(g, `TIME: ${Math.floor(s.time)}s`, W - 10, 8, { size: 8, color: '#cde8df', align: 'right' });

      // Draw all active tiles back-to-front
      const sl = slots();
      for (const idx of order) {
        if (s.removed[idx]) continue;
        const [x, y] = tileXY(idx);
        const isHint = hintPair !== null && (hintPair[0] === idx || hintPair[1] === idx) && Math.floor(hintT * 8) % 2 === 0;
        const isSel = selected === idx;
        const isHov = hovered === idx;
        drawTile(g, s.kinds[idx], x, y, {
          selected: isSel,
          hint: isHint,
          hovered: isHov,
          free: isHov ? isTileFree(idx) : false,
          layer: sl[idx].gz,
        });
      }

      // No moves dialog
      if (stuck) {
        g.fillStyle = 'rgba(0, 0, 0, 0.55)';
        g.fillRect(0, TOP_H, W, H - TOP_H - BOT_H);
        const px = W / 2 - 145;
        const py = H / 2 - 48;
        bevel(g, px, py, 290, 96, '#143d33', '#2a7a66', '#081d18');
        text(g, 'NO MOVES REMAIN', W / 2, py + 16, { size: 16, color: '#ffd43b', align: 'center', shadow: '#000' });
        text(g, 'Shuffle remaining tiles or end?', W / 2, py + 40, { size: 8, color: '#e0f2ec', align: 'center' });

        bevel(g, BTN_SHUFFLE.x, BTN_SHUFFLE.y, BTN_SHUFFLE.w, BTN_SHUFFLE.h, '#1e6e43', '#44b876', '#0e3b22');
        text(g, '[S] SHUFFLE', BTN_SHUFFLE.x + BTN_SHUFFLE.w / 2, BTN_SHUFFLE.y + 8, { size: 8, color: '#fff', align: 'center' });

        bevel(g, BTN_GIVEUP.x, BTN_GIVEUP.y, BTN_GIVEUP.w, BTN_GIVEUP.h, '#8c2828', '#d45858', '#4a1212');
        text(g, '[G] GIVE UP', BTN_GIVEUP.x + BTN_GIVEUP.w / 2, BTN_GIVEUP.y + 8, { size: 8, color: '#fff', align: 'center' });
      }

      // Win banner
      if (won) {
        g.fillStyle = 'rgba(0, 0, 0, 0.45)';
        g.fillRect(0, TOP_H, W, H - TOP_H - BOT_H);
        text(g, 'BOARD CLEARED!', W / 2, H / 2 - 24, { size: 24, color: '#ffe066', align: 'center', shadow: '#000' });
        text(g, `Final Score: ${s.score}  (Click to continue)`, W / 2, H / 2 + 12, { size: 8, color: '#fff', align: 'center', shadow: '#000' });
      }

      // Bottom status bar
      rect(g, 0, H - BOT_H, W, BOT_H, '#082c24');
      rect(g, 0, H - BOT_H, W, 1, '#1e7a64');
      const foot = flashT > 0
        ? flash
        : 'H: Hint   U: Undo   S: Shuffle   N: New Layout';
      text(g, foot, 10, H - BOT_H + 7, { size: 8, color: flashT > 0 ? '#ffe066' : '#a8d8c8' });
      if (selected >= 0) {
        text(g, `Selected: ${TILE_KINDS[s.kinds[selected]].label}`, W - 10, H - BOT_H + 7, { size: 8, color: '#ffd43b', align: 'right' });
      }
    },

    save: () => (ended || won || !s.started ? undefined : s),
  } satisfies Game;
};

export default createTilePairs;
