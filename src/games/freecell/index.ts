import type { Game, GameFactory } from '../../shared/types';
import { clear, inRect, rect, text } from '../../shared/draw';
import { randInt, rng, shuffle } from '../../shared/util';
import {
  CH, CW, Cascade, FELT, drawCard, drawSlot, faceUp, invertRegion, isRed, newDeck, rankOf, statusBar, suitOf,
  type Card, type CascadeItem,
} from '../klondike/cards';

const W = 640, H = 480;
const C0 = 0, F0 = 4, T0 = 8, NP = 16;
const TOP_Y = 10, TAB_Y = 122, BAR_Y = 460, OFF = 18;
const isC = (p: number): boolean => p < F0;
const isF = (p: number): boolean => p >= F0 && p < T0;
const isT = (p: number): boolean => p >= T0;

function pileX(p: number): number {
  if (isC(p)) return 6 + p * 74;
  if (isF(p)) return 341 + (p - F0) * 74;
  return 8 + (p - T0) * 79;
}

interface FState { piles: Card[][]; deal: number; moves: number; time: number; started: boolean }
interface Saved { s: FState; undo: FState[] }
interface Sel { p: number; idx: number }
interface Press { p: number; i: number; canDrag: boolean; offX: number; offY: number; sx: number; sy: number; moved: boolean }

const cloneState = (s: FState): FState => ({ ...s, piles: s.piles.map((p) => p.slice()) });

function dealGame(n: number): FState {
  const deck = shuffle(newDeck(), rng(n * 7919 + 17));
  const piles: Card[][] = Array.from({ length: NP }, () => []);
  deck.forEach((c, i) => piles[T0 + (i % 8)].push(faceUp(c)));
  return { piles, deal: n, moves: 0, time: 0, started: false };
}

const createFreeCell: GameFactory = (host, saved) => {
  const { input, sfx } = host;
  const sv = saved as Saved | undefined;
  let s: FState = sv?.s ? cloneState(sv.s) : dealGame(randInt(1, 32000));
  let undo: FState[] = sv?.undo ? sv.undo.map(cloneState) : [];
  let sel: Sel | null = null;
  let press: Press | null = null;
  let clock = 0;
  let lastMove = -10;
  let autoT = 0;
  let autoOn = true;
  let cascade: Cascade | null = null;
  let won = false, ended = false;
  let flash = '', flashT = 0;

  function say(msg: string): void {
    flash = msg;
    flashT = 2.5;
  }

  function colYs(pile: Card[]): number[] {
    const avail = BAR_Y - 4 - TAB_Y - CH;
    const off = pile.length > 1 ? Math.min(OFF, Math.floor(avail / (pile.length - 1))) : OFF;
    return pile.map((_, i) => TAB_Y + i * off);
  }

  function cardPos(p: number, i: number): [number, number] {
    if (isT(p)) return [pileX(p), colYs(s.piles[p])[i] ?? TAB_Y];
    return [pileX(p), TOP_Y];
  }

  function hitTest(mx: number, my: number): { p: number; i: number } | null {
    for (let t = 0; t < 8; t++) {
      const p = T0 + t;
      const x = pileX(p);
      if (mx < x || mx >= x + CW) continue;
      const pile = s.piles[p];
      const ys = colYs(pile);
      for (let i = pile.length - 1; i >= 0; i--) if (inRect(mx, my, x, ys[i], CW, CH)) return { p, i };
      if (my >= TAB_Y) return { p, i: pile.length ? -2 : -1 };
    }
    for (let p = 0; p < T0; p++) if (inRect(mx, my, pileX(p), TOP_Y, CW, CH)) return { p, i: s.piles[p].length - 1 };
    return null;
  }

  function validRun(pile: Card[], idx: number): boolean {
    for (let k = idx; k < pile.length - 1; k++) {
      const a = pile[k], b = pile[k + 1];
      if (rankOf(b) !== rankOf(a) - 1 || isRed(a) === isRed(b)) return false;
    }
    return true;
  }

  function capacity(dst: number): number {
    let free = 0, empty = 0;
    for (let c = 0; c < 4; c++) if (!s.piles[C0 + c].length) free++;
    for (let t = 0; t < 8; t++) if (T0 + t !== dst && !s.piles[T0 + t].length) empty++;
    return (free + 1) * 2 ** empty;
  }

  function fits(c: Card, dst: number): boolean {
    const pile = s.piles[dst];
    const top = pile[pile.length - 1];
    if (isC(dst)) return top === undefined;
    if (isF(dst)) return top === undefined ? rankOf(c) === 1 : suitOf(top) === suitOf(c) && rankOf(c) === rankOf(top) + 1;
    return top === undefined || (rankOf(c) === rankOf(top) - 1 && isRed(c) !== isRed(top));
  }

  function canPlace(src: number, idx: number, dst: number): boolean {
    const n = s.piles[src].length - idx;
    if (n <= 0 || src === dst) return false;
    if (!isT(dst) && n !== 1) return false;
    if (isT(dst) && n > capacity(dst)) return false;
    return fits(s.piles[src][idx], dst);
  }

  function doMove(src: number, idx: number, dst: number, record = true): void {
    if (record) {
      undo.push(cloneState(s));
      if (undo.length > 400) undo.shift();
      s.moves++;
      s.started = true;
      lastMove = clock;
    }
    const cards = s.piles[src].splice(idx);
    s.piles[dst].push(...cards);
    if (isF(dst)) sfx.tone(520 + rankOf(cards[0]) * 30, 0.06, 'square', 0.15);
    else sfx.tone(220, 0.04, 'square', 0.12);
    autoT = 0;
    autoOn = true;
    if (s.piles.slice(F0, T0).every((p) => p.length === 13)) startWin();
  }

  /** Moves the selection onto dst, picking the longest legal tail like the classic game does. */
  function tryMoveTo(src: number, idx: number, dst: number): boolean {
    const pile = s.piles[src];
    const top = pile.length - 1;
    if (src === dst || top < 0) return false;
    if (!isT(dst)) {
      if (canPlace(src, top, dst)) { doMove(src, top, dst); return true; }
      return false;
    }
    if (s.piles[dst].length) {
      for (let k = idx; k <= top; k++) if (canPlace(src, k, dst)) { doMove(src, k, dst); return true; }
      return false;
    }
    const start = Math.max(idx, pile.length - capacity(dst));
    if (canPlace(src, start, dst)) { doMove(src, start, dst); return true; }
    return false;
  }

  function foundRank(suit: number): number {
    for (let f = 0; f < 4; f++) {
      const p = s.piles[F0 + f];
      if (p.length && suitOf(p[0]) === suit) return p.length;
    }
    return 0;
  }

  function isSafe(c: Card): boolean {
    const r = rankOf(c);
    if (r <= 2) return true;
    for (let su = 0; su < 4; su++) {
      if (su === suitOf(c)) continue;
      const opp = (su === 1 || su === 2) !== isRed(c);
      if (foundRank(su) < (opp ? r - 1 : r - 2)) return false;
    }
    return true;
  }

  function autoStep(dry = false): boolean {
    for (let p = 0; p < NP; p++) {
      if (isF(p)) continue;
      const pile = s.piles[p];
      if (!pile.length) continue;
      const c = pile[pile.length - 1];
      if (!isSafe(c)) continue;
      for (let f = 0; f < 4; f++) {
        if (fits(c, F0 + f)) {
          if (dry) return true;
          if (sel && sel.p === p) sel = null;
          doMove(p, pile.length - 1, F0 + f, false);
          return true;
        }
      }
    }
    return false;
  }

  function sendHome(p: number): boolean {
    const pile = s.piles[p];
    if (!pile.length) return false;
    const top = pile.length - 1;
    for (let f = 0; f < 4; f++) if (canPlace(p, top, F0 + f)) { doMove(p, top, F0 + f); return true; }
    if (isT(p)) for (let c = 0; c < 4; c++) if (canPlace(p, top, C0 + c)) { doMove(p, top, C0 + c); return true; }
    return false;
  }

  function startWin(): void {
    if (won) return;
    won = true;
    sel = null;
    press = null;
    sfx.win();
    const items: CascadeItem[] = [];
    for (let r = 13; r >= 1; r--) for (let f = 0; f < 4; f++) items.push({ c: s.piles[F0 + f][r - 1], x: pileX(F0 + f), y: TOP_Y });
    cascade = new Cascade(W, BAR_Y, (g) => drawTable(g), items, () => sfx.tone(700 + Math.random() * 300, 0.03, 'square', 0.06));
  }

  function score(): number {
    return 1000 + Math.max(0, 6000 - Math.floor(s.time) * 10) + Math.max(0, 3000 - s.moves * 15);
  }

  function finish(): void {
    if (ended) return;
    ended = true;
    host.gameOver({ won: true, score: score(), message: `Game #${s.deal} solved in ${Math.floor(s.time)}s, ${s.moves} moves` });
  }

  function onClick(hit: { p: number; i: number } | null): void {
    if (sel) {
      const cur = sel;
      sel = null;
      if (!hit || hit.p === cur.p) return;
      if (tryMoveTo(cur.p, cur.idx, hit.p)) return;
      sfx.tone(110, 0.08, 'square', 0.1);
      say('That move is not allowed.');
      return;
    }
    if (!hit || hit.i < 0 || isF(hit.p)) return;
    const pile = s.piles[hit.p];
    sel = { p: hit.p, idx: validRun(pile, hit.i) ? hit.i : pile.length - 1 };
    sfx.tone(440, 0.02, 'square', 0.08);
  }

  function handleMouse(): void {
    const m = input.mouse;
    if (input.clicked()) {
      const hit = hitTest(m.x, m.y);
      if (hit && hit.i >= 0) {
        const pile = s.piles[hit.p];
        const [x, y] = cardPos(hit.p, hit.i);
        const canDrag = !isF(hit.p) && validRun(pile, hit.i);
        press = { p: hit.p, i: hit.i, canDrag, offX: m.x - x, offY: m.y - y, sx: m.x, sy: m.y, moved: false };
      } else onClick(hit);
    }
    if (press && press.canDrag && !press.moved && Math.hypot(m.x - press.sx, m.y - press.sy) > 3) {
      press.moved = true;
      sel = null;
    }
    if (press && (input.mouseReleased() || !m.down)) {
      const pr = press;
      press = null;
      if (pr.moved) {
        const dx = m.x - pr.offX, dy = m.y - pr.offY;
        let best = -1, bestA = 0;
        for (let p = 0; p < NP; p++) {
          if (p === pr.p) continue;
          const pile = s.piles[p];
          const [px, py] = pile.length ? cardPos(p, pile.length - 1) : [pileX(p), isT(p) ? TAB_Y : TOP_Y];
          const ox = Math.min(dx + CW, px + CW) - Math.max(dx, px);
          const oy = Math.min(dy + CH, py + CH) - Math.max(dy, py);
          if (ox > 0 && oy > 0 && ox * oy > bestA) { bestA = ox * oy; best = p; }
        }
        if (best >= 0 && canPlace(pr.p, pr.i, best)) doMove(pr.p, pr.i, best);
        else if (best >= 0) {
          sfx.tone(110, 0.08, 'square', 0.1);
          const n = s.piles[pr.p].length - pr.i;
          say(isT(best) && n > capacity(best) ? `Not enough free space to move ${n} cards.` : 'That move is not allowed.');
        }
      } else onClick(hitTest(m.x, m.y));
    }
    if (input.doubleClicked() && !press && clock - lastMove > 0.45) {
      const hit = hitTest(m.x, m.y);
      if (hit && hit.i >= 0 && !isF(hit.p) && hit.i === s.piles[hit.p].length - 1) {
        sel = null;
        if (!sendHome(hit.p)) sfx.tone(110, 0.08, 'square', 0.1);
      }
    }
  }

  function drawEmblem(g: CanvasRenderingContext2D): void {
    const x = 308, y = 44;
    const look = input.mouse.x < 300 ? -1 : input.mouse.x > 340 ? 1 : 0;
    rect(g, x + 2, y + 4, 22, 4, '#f0c000');
    rect(g, x + 2, y, 3, 4, '#f0c000');
    rect(g, x + 11, y - 2, 4, 6, '#f0c000');
    rect(g, x + 21, y, 3, 4, '#f0c000');
    rect(g, x + 12, y + 5, 2, 2, '#d00000');
    rect(g, x + 3, y + 8, 20, 14, '#f8c890');
    rect(g, x + 7 + look * 2, y + 12, 3, 2, '#000');
    rect(g, x + 16 + look * 2, y + 12, 3, 2, '#000');
    rect(g, x + 3, y + 18, 20, 8, '#e8e8e8');
    rect(g, x + 10, y + 20, 6, 1, '#d00000');
    rect(g, x, y + 26, 26, 8, '#b00000');
    rect(g, x + 11, y + 26, 4, 8, '#f0c000');
  }

  function drawTable(g: CanvasRenderingContext2D): void {
    clear(g, FELT);
    const dragging = press && press.moved ? press : null;
    drawEmblem(g);
    for (let p = 0; p < T0; p++) {
      const pile = s.piles[p];
      const n = dragging && dragging.p === p ? 0 : pile.length;
      if (n) drawCard(g, pile[n - 1], pileX(p), TOP_Y);
      else drawSlot(g, pileX(p), TOP_Y, isC(p) ? 'free' : 'found');
    }
    for (let t = 0; t < 8; t++) {
      const p = T0 + t;
      const pile = s.piles[p];
      const x = pileX(p);
      if (!pile.length) drawSlot(g, x, TAB_Y);
      const ys = colYs(pile);
      const lim = dragging && dragging.p === p ? dragging.i : pile.length;
      for (let i = 0; i < lim; i++) drawCard(g, pile[i], x, ys[i]);
    }
    if (sel) {
      const pile = s.piles[sel.p];
      const [x, y] = cardPos(sel.p, sel.idx);
      const [, ly] = cardPos(sel.p, pile.length - 1);
      invertRegion(g, x, y, ly - y + CH);
    }
    if (dragging) {
      const m = input.mouse;
      s.piles[dragging.p].slice(dragging.i).forEach((c, k) => drawCard(g, c, m.x - dragging.offX, m.y - dragging.offY + k * OFF));
    }
  }

  function drawBar(g: CanvasRenderingContext2D): void {
    statusBar(g, BAR_Y, W, H - BAR_Y);
    const left = s.piles.slice(F0, T0).reduce((a, p) => a + p.length, 0);
    const msg = flashT > 0 ? flash : `Game #${s.deal}   Cards left: ${52 - left}`;
    text(g, msg, 6, BAR_Y + 7, { color: '#000' });
    text(g, `Moves: ${s.moves}   Time: ${Math.floor(s.time)}`, W - 6, BAR_Y + 7, { color: '#000', align: 'right' });
  }

  if (s.piles.slice(F0, T0).every((p) => p.length === 13)) startWin();

  return {
    update(dt) {
      clock += dt;
      if (flashT > 0) flashT -= dt;
      if (cascade) {
        if (cascade.update() || input.anyPressed()) finish();
        host.setStatus(`Game #${s.deal} solved!   Score ${score()}`);
        return;
      }
      if (s.started) s.time += dt;
      if (input.pressed('KeyN')) {
        s = dealGame(randInt(1, 32000));
        undo = [];
        sel = null;
        press = null;
        autoOn = true;
        say(`Game #${s.deal}`);
        sfx.select();
      } else if (input.pressed('KeyU')) {
        const prev = undo.pop();
        if (prev) {
          const t = s.time;
          s = prev;
          s.time = t;
          sel = null;
          press = null;
          autoOn = false;
          sfx.tone(260, 0.05, 'triangle', 0.15, 180);
        }
      }
      if (autoOn && !press && !autoStep(true)) autoOn = false;
      if (autoOn && !press) {
        autoT += dt;
        if (autoT >= 0.09) {
          autoT = 0;
          if (!autoStep()) autoOn = false;
        }
      }
      if (!autoOn || press) handleMouse();
      host.setStatus(`Game #${s.deal}   Moves ${s.moves}   Time ${Math.floor(s.time)}`);
    },

    draw(g) {
      if (cascade) {
        cascade.draw(g);
        drawBar(g);
        text(g, 'YOU WIN!', W / 2, BAR_Y - 24, { size: 16, color: '#ffff55', align: 'center', shadow: '#000' });
        return;
      }
      drawTable(g);
      drawBar(g);
    },

    save: () => (ended || !s.started ? undefined : { s: cloneState(s), undo: undo.slice(-150).map(cloneState) } satisfies Saved),
  } satisfies Game;
};

export default createFreeCell;
