import type { Game, GameFactory } from '../../shared/types';
import { clear, rect, text } from '../../shared/draw';
import { randInt } from '../../shared/util';

const CELL = 8;
const COLS = 40;
const ROWS = 28;
const TOP = 16;

interface Pt { x: number; y: number }
interface State {
  body: Pt[];
  dir: Pt;
  food: Pt;
  bonus: (Pt & { ttl: number }) | null;
  score: number;
  speed: number;
  walls: Pt[];
  level: number;
  eaten: number;
}

const DIRS: Record<string, Pt> = {
  ArrowUp: { x: 0, y: -1 }, KeyW: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 }, KeyS: { x: 0, y: 1 },
  ArrowLeft: { x: -1, y: 0 }, KeyA: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 }, KeyD: { x: 1, y: 0 },
};

function levelWalls(level: number): Pt[] {
  const w: Pt[] = [];
  if (level % 3 === 1) for (let x = 10; x < 30; x++) w.push({ x, y: 9 }, { x, y: 18 });
  if (level % 3 === 2) for (let y = 6; y < 22; y++) w.push({ x: 13, y }, { x: 26, y });
  return w;
}

const createSerpent: GameFactory = (host, saved) => {
  const { input, sfx } = host;
  let s: State = (saved as State) ?? fresh(0);
  let tick = 0;
  let queue: Pt[] = [];
  let dead = 0;

  function fresh(level: number, score = 0): State {
    const st: State = {
      body: [{ x: 8, y: 14 }, { x: 7, y: 14 }, { x: 6, y: 14 }],
      dir: level % 3 === 2 ? { x: 0, y: -1 } : { x: 1, y: 0 }, food: { x: 0, y: 0 }, bonus: null, score, speed: 9 + level, walls: levelWalls(level), level, eaten: 0,
    };
    st.food = freeCell(st);
    return st;
  }

  function occupied(st: State, p: Pt): boolean {
    return st.body.some((b) => b.x === p.x && b.y === p.y) || st.walls.some((w) => w.x === p.x && w.y === p.y);
  }

  function freeCell(st: State): Pt {
    let p: Pt;
    do p = { x: randInt(1, COLS - 2), y: randInt(1, ROWS - 2) };
    while (occupied(st, p) || (p.x === st.food.x && p.y === st.food.y));
    return p;
  }

  function step(): void {
    const next = queue.shift();
    if (next && !(next.x === -s.dir.x && next.y === -s.dir.y)) s.dir = next;
    const head = s.body[0];
    const nh = { x: head.x + s.dir.x, y: head.y + s.dir.y };
    if (nh.x < 0 || nh.y < 0 || nh.x >= COLS || nh.y >= ROWS || occupied({ ...s, body: s.body.slice(0, -1) }, nh)) {
      sfx.lose();
      dead = 1;
      return;
    }
    s.body.unshift(nh);
    if (nh.x === s.food.x && nh.y === s.food.y) {
      sfx.pickup();
      s.score += 10 * (s.level + 1);
      s.eaten++;
      s.speed = Math.min(22, s.speed + 0.35);
      s.food = freeCell(s);
      if (s.eaten % 5 === 0) s.bonus = { ...freeCell(s), ttl: 60 };
      if (s.eaten >= 20) {
        sfx.win();
        s = fresh(s.level + 1, s.score);
        queue = [];
        return;
      }
    } else {
      s.body.pop();
    }
    if (s.bonus) {
      if (nh.x === s.bonus.x && nh.y === s.bonus.y) {
        sfx.win();
        s.score += 50 + s.bonus.ttl * 2;
        s.bonus = null;
      } else if (--s.bonus.ttl <= 0) s.bonus = null;
    }
  }

  return {
    update(dt) {
      if (dead) {
        dead += dt;
        if (dead > 1) host.gameOver({ score: s.score, message: `Length ${s.body.length} \u00b7 Stage ${s.level + 1}` });
        return;
      }
      for (const code in DIRS) if (input.pressed(code) && queue.length < 3) queue.push(DIRS[code]);
      tick += dt * s.speed;
      while (tick >= 1 && !dead) {
        tick -= 1;
        step();
      }
      host.setStatus(`Score ${s.score}   Stage ${s.level + 1}   Food ${s.eaten}/20   Best ${host.highScore}`);
    },

    draw(g) {
      clear(g, '#0b2410');
      rect(g, 0, 0, 320, TOP, '#04140a');
      text(g, `SCORE ${s.score}`, 4, 4, { color: '#9ef0a8' });
      text(g, `STAGE ${s.level + 1}`, 316, 4, { color: '#9ef0a8', align: 'right' });
      for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
        if ((x + y) % 2) rect(g, x * CELL, TOP + y * CELL, CELL, CELL, '#0d2a13');
      }
      for (const w of s.walls) rect(g, w.x * CELL, TOP + w.y * CELL, CELL, CELL, '#5b6b52');
      rect(g, s.food.x * CELL + 1, TOP + s.food.y * CELL + 1, 6, 6, '#ff4d4d');
      rect(g, s.food.x * CELL + 3, TOP + s.food.y * CELL, 2, 2, '#6fdc6f');
      if (s.bonus && (s.bonus.ttl > 15 || s.bonus.ttl % 2)) rect(g, s.bonus.x * CELL, TOP + s.bonus.y * CELL, 8, 8, '#ffd23f');
      s.body.forEach((b, i) => {
        const c = dead ? '#777' : i === 0 ? '#c8ffb0' : i % 2 ? '#4ade80' : '#3bc46d';
        rect(g, b.x * CELL, TOP + b.y * CELL, CELL - 1, CELL - 1, c);
      });
      const h = s.body[0];
      rect(g, h.x * CELL + 2 + s.dir.x, TOP + h.y * CELL + 2 + s.dir.y, 1, 1, '#000');
      rect(g, h.x * CELL + 5 + s.dir.x, TOP + h.y * CELL + 2 + s.dir.y, 1, 1, '#000');
    },

    save: () => (dead ? undefined : s),
  } satisfies Game;
};

export default createSerpent;
