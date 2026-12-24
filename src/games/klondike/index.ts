import type { Game, GameFactory } from '../../shared/types';
import { clear, inRect, text } from '../../shared/draw';
import { shuffle } from '../../shared/util';
import {
  CH, CW, Cascade, FELT, drawCard, drawSlot, faceUp, isRed, isUp, newDeck, rankOf, statusBar, suitOf,
  type Card, type CascadeItem,
} from './cards';

const W = 640, H = 480;
const STOCK = 0, WASTE = 1, F0 = 2, T0 = 6, NP = 13;
const TOP_Y = 12, TAB_Y = 124, BAR_Y = 460, FAN = 14;
const DOWN_OFF = 5, UP_OFF = 16;
const colX = (i: number): number => 20 + i * 88;
const isF = (p: number): boolean => p >= F0 && p < T0;
const isT = (p: number): boolean => p >= T0;

interface KState {
  piles: Card[][];
  draw: 1 | 3;
  score: number;
  time: number;
  moves: number;
  passes: number;
  fan: number;
  started: boolean;
}
interface Saved { s: KState; undo: KState[] }
interface Drag { src: number; idx: number; cards: Card[]; offX: number; offY: number; sx: number; sy: number; moved: boolean }

const cloneState = (s: KState): KState => ({ ...s, piles: s.piles.map((p) => p.slice()) });

function deal(draw: 1 | 3): KState {
  const deck = shuffle(newDeck());
  const piles: Card[][] = Array.from({ length: NP }, () => []);
  for (let i = 0; i < 7; i++) {
    for (let j = i; j < 7; j++) {
      const c = deck.pop()!;
      piles[T0 + j].push(j === i ? faceUp(c) : c);
    }
  }
  piles[STOCK] = deck;
  return { piles, draw, score: 0, time: 0, moves: 0, passes: 0, fan: 0, started: false };
}

function pileX(p: number): number {
  if (p === STOCK) return colX(0);
  if (p === WASTE) return colX(1);
  if (isF(p)) return colX(p - F0 + 3);
  return colX(p - T0);
}

const createKlondike: GameFactory = (host, saved) => {
  const { input, sfx } = host;
  const sv = saved as Saved | undefined;
  let s: KState = sv?.s ? cloneState(sv.s) : deal(1);
  let undo: KState[] = sv?.undo ? sv.undo.map(cloneState) : [];
  let drag: Drag | null = null;
  let clock = 0;
  let lastAct = -10, lastActX = 0, lastActY = 0;
  let auto = false, autoT = 0;
  let cascade: Cascade | null = null;
  let ended = false;
  let won = false;
  let flash = '';
  let flashT = 0;

  function say(msg: string): void {
    flash = msg;
    flashT = 2.5;
  }

  function tabYs(pile: Card[]): number[] {
    let downs = 0, ups = 0;
    for (let i = 0; i < pile.length - 1; i++) (isUp(pile[i]) ? ups++ : downs++);
    const avail = BAR_Y - 4 - TAB_Y - CH;
    let uo = UP_OFF;
    if (downs * DOWN_OFF + ups * UP_OFF > avail && ups > 0) uo = Math.max(4, Math.floor((avail - downs * DOWN_OFF) / ups));
    const ys: number[] = [];
    let y = TAB_Y;
    for (const c of pile) {
      ys.push(y);
      y += isUp(c) ? uo : DOWN_OFF;
    }
    return ys;
  }

  function wasteVisible(): number {
    const n = s.piles[WASTE].length;
    return n === 0 ? 0 : Math.min(n, Math.max(1, s.fan));
  }

  function cardPos(p: number, i: number): [number, number] {
    if (isT(p)) return [pileX(p), tabYs(s.piles[p])[i] ?? TAB_Y];
    if (p === WASTE) {
      const n = s.piles[WASTE].length;
      const vis = wasteVisible();
      const k = i - (n - vis);
      return [colX(1) + Math.max(0, k) * FAN, TOP_Y];
    }
    return [pileX(p), TOP_Y];
  }

  interface Hit { p: number; i: number }
  function hitTest(mx: number, my: number): Hit | null {
    for (let t = 0; t < 7; t++) {
      const p = T0 + t;
      const pile = s.piles[p];
      const x = pileX(p);
      if (mx < x || mx >= x + CW) continue;
      const ys = tabYs(pile);
      for (let i = pile.length - 1; i >= 0; i--) if (inRect(mx, my, x, ys[i], CW, CH)) return { p, i };
      if (inRect(mx, my, x, TAB_Y, CW, CH)) return { p, i: -1 };
    }
    if (inRect(mx, my, colX(0), TOP_Y, CW, CH)) return { p: STOCK, i: s.piles[STOCK].length - 1 };
    const wn = s.piles[WASTE].length;
    if (wn) {
      const [x, y] = cardPos(WASTE, wn - 1);
      if (inRect(mx, my, x, y, CW, CH)) return { p: WASTE, i: wn - 1 };
    }
    for (let f = 0; f < 4; f++) {
      const p = F0 + f;
      if (inRect(mx, my, pileX(p), TOP_Y, CW, CH)) return { p, i: s.piles[p].length - 1 };
    }
    return null;
  }

  function canPlace(cards: Card[], dst: number): boolean {
    const c = cards[0];
    const pile = s.piles[dst];
    const top = pile[pile.length - 1];
    if (isF(dst)) {
      if (cards.length !== 1) return false;
      return top === undefined ? rankOf(c) === 1 : suitOf(top) === suitOf(c) && rankOf(c) === rankOf(top) + 1;
    }
    if (isT(dst)) {
      if (top === undefined) return rankOf(c) === 13;
      return isUp(top) && rankOf(c) === rankOf(top) - 1 && isRed(c) !== isRed(top);
    }
    return false;
  }

  function pushUndo(): void {
    undo.push(cloneState(s));
    if (undo.length > 300) undo.shift();
  }

  function addScore(n: number): void {
    s.score = Math.max(0, s.score + n);
  }

  function doMove(src: number, idx: number, dst: number, record = true): void {
    if (record) pushUndo();
    const cards = s.piles[src].splice(idx);
    s.piles[dst].push(...cards);
    if (src === WASTE) s.fan = Math.max(1, s.fan - 1);
    if (isF(dst) && !isF(src)) addScore(10);
    if (src === WASTE && isT(dst)) addScore(5);
    if (isF(src) && isT(dst)) addScore(-15);
    if (isT(src)) {
      const pile = s.piles[src];
      const n = pile.length;
      if (n && !isUp(pile[n - 1])) {
        pile[n - 1] = faceUp(pile[n - 1]);
        addScore(5);
      }
    }
    s.moves++;
    s.started = true;
    if (isF(dst)) sfx.tone(520 + rankOf(cards[0]) * 30, 0.06, 'square', 0.15);
    else sfx.tone(220, 0.04, 'square', 0.12);
    afterMove();
  }

  function drawStock(): void {
    const stock = s.piles[STOCK], waste = s.piles[WASTE];
    if (!stock.length) {
      if (!waste.length) return;
      pushUndo();
      s.piles[STOCK] = waste.reverse().map((c) => c & 63);
      s.piles[WASTE] = [];
      s.passes++;
      s.fan = 0;
      if (s.draw === 1) addScore(-100);
      else if (s.passes > 3) addScore(-20);
      sfx.tone(160, 0.12, 'triangle', 0.2, 90);
    } else {
      pushUndo();
      const n = Math.min(s.draw, stock.length);
      for (let k = 0; k < n; k++) waste.push(faceUp(stock.pop()!));
      s.fan = n;
      sfx.tone(330, 0.03, 'square', 0.1);
    }
    s.started = true;
    s.moves++;
  }

  function clickMove(src: number, idx: number): boolean {
    const cards = s.piles[src].slice(idx);
    if (cards.length === 1 && !isF(src)) {
      for (let f = 0; f < 4; f++) if (canPlace(cards, F0 + f)) { doMove(src, idx, F0 + f); return true; }
    }
    let best = -1;
    for (let t = 0; t < 7; t++) {
      const p = T0 + t;
      if (p === src || !canPlace(cards, p)) continue;
      if (s.piles[p].length) { best = p; break; }
      if (best < 0 && !(isT(src) && idx === 0)) best = p;
    }
    if (best >= 0) { doMove(src, idx, best); return true; }
    return false;
  }

  function toFoundation(src: number): boolean {
    const pile = s.piles[src];
    if (!pile.length || !isUp(pile[pile.length - 1])) return false;
    const cards = [pile[pile.length - 1]];
    for (let f = 0; f < 4; f++) if (canPlace(cards, F0 + f)) { doMove(src, pile.length - 1, F0 + f); return true; }
    return false;
  }

  function isWon(): boolean {
    for (let f = 0; f < 4; f++) if (s.piles[F0 + f].length !== 13) return false;
    return true;
  }

  function canAuto(): boolean {
    if (s.piles[STOCK].length || s.piles[WASTE].length) return false;
    for (let t = 0; t < 7; t++) for (const c of s.piles[T0 + t]) if (!isUp(c)) return false;
    return true;
  }

  function afterMove(): void {
    if (isWon()) startWin();
    else if (!auto && canAuto()) {
      auto = true;
      autoT = 0;
      say('Auto-completing...');
    }
  }

  function startWin(): void {
    if (won) return;
    won = true;
    auto = false;
    drag = null;
    if (s.time >= 30) addScore(Math.floor(700000 / s.time));
    sfx.win();
    const items: CascadeItem[] = [];
    for (let r = 13; r >= 1; r--) for (let f = 0; f < 4; f++) items.push({ c: s.piles[F0 + f][r - 1], x: pileX(F0 + f), y: TOP_Y });
    cascade = new Cascade(W, H - 20, (g) => drawTable(g, false), items, () => sfx.tone(700 + Math.random() * 300, 0.03, 'square', 0.06));
  }

  function finish(): void {
    if (ended) return;
    ended = true;
    host.gameOver({ won: true, score: s.score, message: `Solved in ${Math.floor(s.time)}s, ${s.moves} moves (draw ${s.draw})` });
  }

  function newDeal(draw: 1 | 3): void {
    s = deal(draw);
    undo = [];
    drag = null;
    auto = false;
    say(`New deal - draw ${draw}`);
    sfx.select();
  }

  function autoStep(): void {
    let bestP = -1, bestR = 99;
    for (let t = 0; t < 7; t++) {
      const pile = s.piles[T0 + t];
      if (!pile.length) continue;
      const c = pile[pile.length - 1];
      if (rankOf(c) < bestR && [0, 1, 2, 3].some((f) => canPlace([c], F0 + f))) {
        bestR = rankOf(c);
        bestP = T0 + t;
      }
    }
    if (bestP < 0) { auto = false; return; }
    const pile = s.piles[bestP];
    for (let f = 0; f < 4; f++) if (canPlace([pile[pile.length - 1]], F0 + f)) { doMove(bestP, pile.length - 1, F0 + f, false); return; }
  }

  function handleMouse(): void {
    const m = input.mouse;
    if (input.clicked()) {
      const recent = clock - lastAct < 0.45 && Math.hypot(m.x - lastActX, m.y - lastActY) < 8;
      if (!recent) {
        const hit = hitTest(m.x, m.y);
        if (hit && hit.p === STOCK) {
          drawStock();
          lastAct = clock; lastActX = m.x; lastActY = m.y;
        } else if (hit && hit.i >= 0) {
          const pile = s.piles[hit.p];
          const c = pile[hit.i];
          if (isUp(c)) {
            const [x, y] = cardPos(hit.p, hit.i);
            drag = { src: hit.p, idx: hit.i, cards: pile.slice(hit.i), offX: m.x - x, offY: m.y - y, sx: m.x, sy: m.y, moved: false };
          } else if (isT(hit.p) && hit.i === pile.length - 1) {
            pushUndo();
            pile[hit.i] = faceUp(c);
            addScore(5);
            sfx.blip();
            afterMove();
          }
        }
      }
    }
    if (drag && !drag.moved && Math.hypot(m.x - drag.sx, m.y - drag.sy) > 3) drag.moved = true;
    if (drag && (input.mouseReleased() || !m.down)) {
      const d = drag;
      drag = null;
      if (d.moved) {
        const dx = m.x - d.offX, dy = m.y - d.offY;
        let best = -1, bestA = 0;
        for (let p = F0; p < NP; p++) {
          if (p === d.src || !canPlace(d.cards, p)) continue;
          const pile = s.piles[p];
          const [px, py] = pile.length ? cardPos(p, pile.length - 1) : [pileX(p), isT(p) ? TAB_Y : TOP_Y];
          const ox = Math.min(dx + CW, px + CW) - Math.max(dx, px);
          const oy = Math.min(dy + CH, py + CH) - Math.max(dy, py);
          if (ox > 0 && oy > 0 && ox * oy > bestA) { bestA = ox * oy; best = p; }
        }
        if (best >= 0) doMove(d.src, d.idx, best);
        else sfx.tone(110, 0.05, 'square', 0.08);
      } else if (clickMove(d.src, d.idx)) {
        lastAct = clock; lastActX = m.x; lastActY = m.y;
      }
    }
    if (input.doubleClicked() && !drag && clock - lastAct > 0.45) {
      const hit = hitTest(m.x, m.y);
      if (hit && hit.p !== STOCK && !isF(hit.p) && hit.i === s.piles[hit.p].length - 1 && toFoundation(hit.p)) {
        lastAct = clock; lastActX = m.x; lastActY = m.y;
      }
    }
  }

  function drawTable(g: CanvasRenderingContext2D, withDrag: boolean): void {
    clear(g, FELT);
    const hideFrom = (p: number): number => (withDrag && drag && drag.moved && drag.src === p ? drag.idx : Infinity);
    // stock
    const stock = s.piles[STOCK];
    if (stock.length) {
      const layers = Math.min(3, Math.ceil(stock.length / 8));
      for (let k = layers - 1; k >= 0; k--) drawCard(g, stock[0], colX(0) + k * 2, TOP_Y + k);
    } else drawSlot(g, colX(0), TOP_Y, s.piles[WASTE].length ? 'recycle' : 'none');
    // waste
    const waste = s.piles[WASTE];
    if (!waste.length) drawSlot(g, colX(1), TOP_Y);
    const vis = wasteVisible();
    const hw = hideFrom(WASTE);
    if (waste.length > vis && hw > waste.length - vis - 1) drawCard(g, waste[waste.length - vis - 1], colX(1), TOP_Y);
    for (let i = waste.length - vis; i < waste.length && i < hw; i++) {
      const [x, y] = cardPos(WASTE, i);
      drawCard(g, waste[i], x, y);
    }
    // foundations
    for (let f = 0; f < 4; f++) {
      const p = F0 + f;
      const pile = s.piles[p];
      const n = Math.min(pile.length, hideFrom(p));
      if (n > 0) drawCard(g, pile[n - 1], pileX(p), TOP_Y);
      else drawSlot(g, pileX(p), TOP_Y, 'found');
    }
    // tableau
    for (let t = 0; t < 7; t++) {
      const p = T0 + t;
      const pile = s.piles[p];
      const x = pileX(p);
      if (!pile.length) drawSlot(g, x, TAB_Y);
      const ys = tabYs(pile);
      const hf = hideFrom(p);
      for (let i = 0; i < pile.length && i < hf; i++) drawCard(g, pile[i], x, ys[i]);
    }
    if (withDrag && drag && drag.moved) {
      const m = input.mouse;
      drag.cards.forEach((c, k) => drawCard(g, c, m.x - drag!.offX, m.y - drag!.offY + k * UP_OFF));
    }
  }

  function drawBar(g: CanvasRenderingContext2D): void {
    statusBar(g, BAR_Y, W, H - BAR_Y);
    const msg = flashT > 0 ? flash : `Draw ${s.draw}   D: draw 1/3   U: undo   N: new deal`;
    text(g, msg, 6, BAR_Y + 7, { color: '#000' });
    text(g, `Score: ${s.score}   Time: ${Math.floor(s.time)}`, W - 6, BAR_Y + 7, { color: '#000', align: 'right' });
  }

  if (isWon()) startWin();
  else if (canAuto()) auto = true;

  return {
    update(dt) {
      clock += dt;
      if (flashT > 0) flashT -= dt;
      if (cascade) {
        if (cascade.update() || input.anyPressed()) finish();
        host.setStatus(`You win!   Score ${s.score}   Time ${Math.floor(s.time)}`);
        return;
      }
      if (s.started) {
        const before = Math.floor(s.time / 10);
        s.time += dt;
        if (Math.floor(s.time / 10) > before) addScore(-2);
      }
      if (input.pressed('KeyN')) newDeal(s.draw);
      else if (input.pressed('KeyD')) newDeal(s.draw === 1 ? 3 : 1);
      else if (input.pressed('KeyU') && !auto) {
        const prev = undo.pop();
        if (prev) {
          const t = s.time;
          s = prev;
          s.time = t;
          drag = null;
          sfx.tone(260, 0.05, 'triangle', 0.15, 180);
        }
      }
      if (auto) {
        autoT += dt;
        while (autoT > 0.07 && auto && !won) {
          autoT -= 0.07;
          autoStep();
        }
      } else handleMouse();
      host.setStatus(`Score ${s.score}   Time ${Math.floor(s.time)}   Draw ${s.draw}   Moves ${s.moves}`);
    },

    draw(g) {
      if (cascade) {
        cascade.draw(g);
        drawBar(g);
        text(g, 'YOU WIN!', W / 2, BAR_Y - 24, { size: 16, color: '#ffff55', align: 'center', shadow: '#000' });
        return;
      }
      drawTable(g, true);
      drawBar(g);
    },

    save: () => (ended || !s.started ? undefined : { s: cloneState(s), undo: undo.slice(-100).map(cloneState) } satisfies Saved),
  } satisfies Game;
};

export default createKlondike;
