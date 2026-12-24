import type { Game, GameFactory } from '../../shared/types';
import { clear, rect, text, circle } from '../../shared/draw';
import { clamp, dist, randInt } from '../../shared/util';

const W = 320;
const H = 240;
const GROUND = 224;
const CITY_X = [54, 80, 106, 214, 240, 266];
const BAT_X = [20, 160, 300];
const BAT_TOP = 210;
const AMMO = 10;
const BAT_SPEED = [210, 330, 210];
const FIRE_MAX_Y = 198;

interface Enemy { sx: number; sy: number; x: number; y: number; tx: number; ty: number; v: number; mirv: boolean; splitY: number; smart: boolean }
interface Shot { sx: number; sy: number; x: number; y: number; tx: number; ty: number; v: number }
interface Boom { x: number; y: number; t: number; dur: number; max: number; friendly: boolean }
interface Flyer { x: number; y: number; vx: number; sat: boolean; dropT: number; drops: number }
interface Part { x: number; y: number; vx: number; vy: number; t: number; c: string }

type Phase = 'ready' | 'play' | 'tally' | 'over';

interface State {
  wave: number;
  score: number;
  phase: Phase;
  timer: number;
  cities: boolean[];
  bats: { ammo: number; alive: boolean }[];
  bonusStock: number;
  nextBonus: number;
  toLaunch: number;
  launchT: number;
  flyersLeft: number;
  flyerT: number;
  smartLeft: number;
  enemies: Enemy[];
  shots: Shot[];
  booms: Boom[];
  flyers: Flyer[];
  parts: Part[];
  tally: { stage: number; t: number; ammo: number; cities: number; ci: number; rebuilt: number };
  cx: number;
  cy: number;
}

interface Palette { sky: string; ground: string; groundHi: string; city: string; cityHi: string; enemy: string; shot: string; text: string; star: string }
const PALETTES: Palette[] = [
  { sky: '#000000', ground: '#c8a000', groundHi: '#f0d040', city: '#2f6bff', cityHi: '#7fb2ff', enemy: '#ff3030', shot: '#40a0ff', text: '#ff4040', star: '#333' },
  { sky: '#000018', ground: '#2fa83a', groundHi: '#7fe07f', city: '#e0e040', cityHi: '#ffffa0', enemy: '#ff60ff', shot: '#40ffff', text: '#40ff60', star: '#223' },
  { sky: '#100010', ground: '#9038d0', groundHi: '#c080ff', city: '#ff8020', cityHi: '#ffc080', enemy: '#40ff40', shot: '#ffff40', text: '#ff80ff', star: '#323' },
  { sky: '#001010', ground: '#3080c0', groundHi: '#80c0ff', city: '#ff4040', cityHi: '#ffa0a0', enemy: '#ffff40', shot: '#ff80ff', text: '#40ffff', star: '#233' },
  { sky: '#181000', ground: '#c04020', groundHi: '#ff8060', city: '#40e0e0', cityHi: '#c0ffff', enemy: '#ffffff', shot: '#ff9020', text: '#ffb040', star: '#332' },
  { sky: '#000000', ground: '#808080', groundHi: '#c0c0c0', city: '#40ff40', cityHi: '#c0ffc0', enemy: '#ff8020', shot: '#ff40ff', text: '#e0e0e0', star: '#333' },
];
const FLASH = ['#ffffff', '#ffff40', '#ff40ff', '#40ffff', '#ff4040', '#4080ff'];

const createMissileWatch: GameFactory = (host, saved) => {
  const { input, sfx } = host;
  let s: State = (saved as State) ?? fresh();
  let anim = 0;
  let ended = false;
  let lastMouse = { x: input.mouse.x, y: input.mouse.y };
  const stars: [number, number][] = Array.from({ length: 40 }, () => [randInt(0, W - 1), randInt(14, 180)]);

  function fresh(): State {
    const st: State = {
      wave: 1, score: 0, phase: 'ready', timer: 2.5, cities: [true, true, true, true, true, true],
      bats: [], bonusStock: 0, nextBonus: 10000, toLaunch: 0, launchT: 0, flyersLeft: 0, flyerT: 0, smartLeft: 0,
      enemies: [], shots: [], booms: [], flyers: [], parts: [],
      tally: { stage: 0, t: 0, ammo: 0, cities: 0, ci: 0, rebuilt: 0 }, cx: W / 2, cy: 120,
    };
    setupWave(st);
    return st;
  }

  const mult = (wave = s.wave): number => Math.min(6, Math.floor((wave + 1) / 2));
  const pal = (): Palette => PALETTES[Math.floor((s.wave - 1) / 2) % PALETTES.length];

  function setupWave(st: State): void {
    st.bats = BAT_X.map(() => ({ ammo: AMMO, alive: true }));
    st.toLaunch = Math.min(42, 10 + st.wave * 3);
    st.launchT = 1;
    st.flyersLeft = st.wave >= 2 ? Math.min(6, Math.floor(st.wave / 2) + 1) : 0;
    st.flyerT = 6 + Math.random() * 4;
    st.smartLeft = st.wave >= 5 ? Math.min(8, st.wave - 4) : 0;
    st.enemies = [];
    st.shots = [];
    st.booms = [];
    st.flyers = [];
    st.phase = 'ready';
    st.timer = 2.6;
  }

  function addScore(n: number): void {
    s.score += n;
    while (s.score >= s.nextBonus) {
      s.nextBonus += 10000;
      s.bonusStock++;
      sfx.tone(660, 0.1, 'square', 0.25, 1320);
    }
  }

  function enemySpeed(): number { return Math.min(75, 13 + s.wave * 4.5); }

  function pickTarget(): [number, number] {
    const alive: [number, number][] = [];
    const all: [number, number][] = [];
    CITY_X.forEach((x, i) => { all.push([x, GROUND - 2]); if (s.cities[i]) alive.push([x, GROUND - 2]); });
    BAT_X.forEach((x, i) => { all.push([x, BAT_TOP]); if (s.bats[i].alive) alive.push([x, BAT_TOP]); });
    const src = alive.length && Math.random() < 0.85 ? alive : all;
    const t = src[randInt(0, src.length - 1)];
    return [t[0] + randInt(-3, 3), t[1]];
  }

  function spawnEnemy(sx: number, sy: number, opts: Partial<Enemy> = {}): void {
    const [tx, ty] = pickTarget();
    const mirvChance = s.wave >= 2 ? Math.min(0.35, 0.07 * s.wave) : 0;
    s.enemies.push({
      sx, sy, x: sx, y: sy, tx, ty, v: enemySpeed() * (0.85 + Math.random() * 0.3),
      mirv: sy < 20 && Math.random() < mirvChance, splitY: randInt(60, 130), smart: false, ...opts,
    });
  }

  function fire(bi: number): void {
    const b = s.bats[bi];
    if (!b.alive || b.ammo <= 0) { sfx.tone(110, 0.06, 'square', 0.15); return; }
    const tx = s.cx, ty = Math.min(s.cy, FIRE_MAX_Y);
    b.ammo--;
    s.shots.push({ sx: BAT_X[bi], sy: BAT_TOP - 2, x: BAT_X[bi], y: BAT_TOP - 2, tx, ty, v: BAT_SPEED[bi] });
    sfx.tone(1200, 0.12, 'square', 0.12, 300);
  }

  function fireNearest(): void {
    let best = -1;
    let bd = Infinity;
    s.bats.forEach((b, i) => {
      if (!b.alive || b.ammo <= 0) return;
      const d = Math.abs(BAT_X[i] - s.cx) - (i === 1 ? 20 : 0);
      if (d < bd) { bd = d; best = i; }
    });
    if (best < 0) sfx.tone(110, 0.06, 'square', 0.15);
    else fire(best);
  }

  function addBoom(x: number, y: number, max: number, friendly: boolean, dur = 1.1): void {
    s.booms.push({ x, y, t: 0, dur, max, friendly });
  }

  function debris(x: number, y: number, n: number, c: string): void {
    for (let i = 0; i < n; i++) {
      const a = -Math.PI * Math.random();
      const v = 30 + Math.random() * 70;
      s.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0.6 + Math.random() * 0.6, c });
    }
  }

  function groundHit(e: Enemy): void {
    addBoom(e.x, e.y, 13, false, 0.9);
    sfx.noise(0.35, 0.3, 700);
    CITY_X.forEach((x, i) => {
      if (s.cities[i] && Math.abs(x - e.x) < 11) {
        s.cities[i] = false;
        sfx.boom();
        debris(x, GROUND - 4, 14, pal().city);
      }
    });
    BAT_X.forEach((x, i) => {
      if (s.bats[i].alive && Math.abs(x - e.x) < 13) {
        s.bats[i].alive = false;
        s.bats[i].ammo = 0;
        sfx.boom();
        debris(x, BAT_TOP, 10, pal().groundHi);
      }
    });
  }

  function boomRadius(b: Boom): number {
    return b.max * Math.sin(Math.PI * clamp(b.t / b.dur, 0, 1));
  }

  function updatePlay(dt: number): void {
    const m = mult();
    // launches
    if (s.toLaunch > 0) {
      s.launchT -= dt;
      const cap = 5 + Math.min(8, s.wave);
      if (s.launchT <= 0 && s.enemies.length < cap) {
        const n = Math.min(s.toLaunch, randInt(2, 3 + Math.floor(s.wave / 3)));
        for (let i = 0; i < n; i++) {
          if (s.smartLeft > 0 && Math.random() < 0.25) { s.smartLeft--; spawnEnemy(randInt(10, W - 10), 12, { smart: true, mirv: false, v: enemySpeed() * 0.8 }); }
          else spawnEnemy(randInt(4, W - 4), 12);
        }
        s.toLaunch -= n;
        s.launchT = Math.max(1.4, 4.2 - s.wave * 0.25) * (0.7 + Math.random() * 0.6);
      }
    }
    if (s.flyersLeft > 0 && s.toLaunch > 0) {
      s.flyerT -= dt;
      if (s.flyerT <= 0) {
        s.flyersLeft--;
        const left = Math.random() < 0.5;
        const sat = Math.random() < 0.5;
        s.flyers.push({ x: left ? -12 : W + 12, y: randInt(50, 100), vx: (left ? 1 : -1) * (sat ? 32 : 24), sat, dropT: 1.5 + Math.random() * 1.5, drops: 2 + Math.floor(s.wave / 4) });
        s.flyerT = 7 + Math.random() * 6;
      }
    }

    // flyers
    for (const f of s.flyers) {
      f.x += f.vx * dt;
      f.dropT -= dt;
      if (f.dropT <= 0 && f.drops > 0 && f.x > 30 && f.x < W - 30) {
        f.drops--;
        f.dropT = 2 + Math.random() * 2;
        spawnEnemy(f.x, f.y + 4, { mirv: false });
        sfx.tone(300, 0.05, 'triangle', 0.1);
      }
    }
    s.flyers = s.flyers.filter((f) => f.x > -20 && f.x < W + 20);

    // shots
    for (const sh of s.shots) {
      const dx = sh.tx - sh.x, dy = sh.ty - sh.y;
      const d = Math.hypot(dx, dy);
      const step = sh.v * dt;
      if (d <= step) { sh.x = sh.tx; sh.y = sh.ty; addBoom(sh.x, sh.y, 15, true); sh.v = 0; sfx.noise(0.25, 0.18, 1400); }
      else { sh.x += (dx / d) * step; sh.y += (dy / d) * step; }
    }
    s.shots = s.shots.filter((sh) => sh.v > 0);

    // enemies
    const spawned: Enemy[] = [];
    for (const e of s.enemies) {
      if (e.smart) {
        for (const b of s.booms) {
          const r = boomRadius(b);
          const d = dist(e.x, e.y, b.x, b.y);
          if (d < r + 16 && d > 0.1 && b.y > e.y - 6) {
            e.x += ((e.x - b.x) / d) * 45 * dt;
            e.y -= 8 * dt;
          }
        }
      }
      const dx = e.tx - e.x, dy = e.ty - e.y;
      const d = Math.hypot(dx, dy);
      const step = e.v * dt;
      if (d <= step) { e.x = e.tx; e.y = e.ty; e.v = 0; groundHit(e); continue; }
      e.x += (dx / d) * step;
      e.y += (dy / d) * step;
      if (e.mirv && e.y >= e.splitY) {
        e.mirv = false;
        const n = randInt(1, 2 + (s.wave >= 6 ? 1 : 0));
        for (let i = 0; i < n; i++) {
          const [tx, ty] = pickTarget();
          spawned.push({ sx: e.x, sy: e.y, x: e.x, y: e.y, tx, ty, v: e.v, mirv: false, splitY: 0, smart: false });
        }
        sfx.tone(500, 0.08, 'sawtooth', 0.12, 900);
      }
    }
    s.enemies = s.enemies.filter((e) => e.v > 0).concat(spawned);

    // explosions
    for (const b of s.booms) b.t += dt;
    s.booms = s.booms.filter((b) => b.t < b.dur);
    for (const b of s.booms) {
      const r = boomRadius(b);
      if (r < 1) continue;
      for (const e of s.enemies) {
        if (e.v > 0 && dist(e.x, e.y, b.x, b.y) < r) {
          e.v = 0;
          addBoom(e.x, e.y, e.smart ? 14 : 11, b.friendly, 0.9);
          if (b.friendly) addScore((e.smart ? 125 : 25) * m);
          sfx.noise(0.2, 0.15, 1800);
        }
      }
      for (const f of s.flyers) {
        if (f.drops >= 0 && dist(f.x, f.y, b.x, b.y) < r + 5) {
          addBoom(f.x, f.y, 16, b.friendly, 1);
          debris(f.x, f.y, 10, '#d0d0d0');
          f.drops = -1;
          f.x = -999;
          if (b.friendly) addScore(100 * m);
          sfx.boom();
        }
      }
    }
    s.enemies = s.enemies.filter((e) => e.v > 0);
    s.flyers = s.flyers.filter((f) => f.drops >= 0);

    const done = s.toLaunch <= 0 && !s.enemies.length && !s.flyers.length && !s.booms.length && !s.shots.length;
    if (done) {
      s.phase = 'tally';
      s.tally = { stage: 0, t: 0.8, ammo: 0, cities: 0, ci: 0, rebuilt: 0 };
      host.requestSave();
    }
  }

  function updateTally(dt: number): void {
    const t = s.tally;
    const m = mult();
    t.t -= dt;
    if (t.t > 0) return;
    if (t.stage === 0) {
      const b = s.bats.find((bb) => bb.alive && bb.ammo > 0);
      if (b) {
        b.ammo--;
        t.ammo++;
        addScore(5 * m);
        sfx.tone(880, 0.03, 'square', 0.12);
        t.t = 0.06;
      } else { t.stage = 1; t.t = 0.5; }
    } else if (t.stage === 1) {
      if (t.ci < 6) {
        if (s.cities[t.ci]) {
          t.cities++;
          addScore(100 * m);
          sfx.tone(440 + t.cities * 60, 0.12, 'square', 0.18);
          t.t = 0.3;
        } else t.t = 0.05;
        t.ci++;
      } else { t.stage = 2; t.t = 0.6; }
    } else if (t.stage === 2) {
      const dead = s.cities.map((c, i) => (c ? -1 : i)).filter((i) => i >= 0);
      if (dead.length && s.bonusStock > 0) {
        const i = dead[randInt(0, dead.length - 1)];
        s.cities[i] = true;
        s.bonusStock--;
        t.rebuilt++;
        sfx.pickup();
        t.t = 0.5;
        return;
      }
      t.stage = 3;
      t.t = 1.4;
    } else {
      if (!s.cities.some((c) => c)) {
        s.phase = 'over';
        s.timer = 3.5;
        sfx.lose();
        for (let i = 0; i < 6; i++) addBoom(randInt(20, W - 20), randInt(40, 200), 30 + Math.random() * 20, false, 3);
      } else {
        s.wave++;
        setupWave(s);
        host.requestSave();
      }
    }
  }

  function moveCrosshair(dt: number): void {
    const mo = input.mouse;
    if (mo.inside && (mo.x !== lastMouse.x || mo.y !== lastMouse.y)) { s.cx = mo.x; s.cy = mo.y; }
    lastMouse = { x: mo.x, y: mo.y };
    const v = 160 * dt;
    if (input.down('ArrowLeft')) s.cx -= v;
    if (input.down('ArrowRight')) s.cx += v;
    if (input.down('ArrowUp')) s.cy -= v;
    if (input.down('ArrowDown')) s.cy += v;
    s.cx = clamp(s.cx, 2, W - 3);
    s.cy = clamp(s.cy, 14, FIRE_MAX_Y);
  }

  // ---------- drawing ----------
  function drawGround(g: CanvasRenderingContext2D, p: Palette): void {
    g.fillStyle = p.ground;
    g.beginPath();
    g.moveTo(0, H);
    g.lineTo(0, GROUND);
    for (const bx of BAT_X) {
      g.lineTo(Math.max(0, bx - 22), GROUND);
      g.lineTo(bx - 10, BAT_TOP);
      g.lineTo(bx + 10, BAT_TOP);
      g.lineTo(Math.min(W, bx + 22), GROUND);
    }
    g.lineTo(W, GROUND);
    g.lineTo(W, H);
    g.closePath();
    g.fill();
    rect(g, 0, GROUND, W, 1, p.groundHi);
  }

  function drawCity(g: CanvasRenderingContext2D, x: number, alive: boolean, p: Palette): void {
    const bx = x - 9;
    if (!alive) {
      rect(g, bx + 2, GROUND - 2, 14, 2, '#444');
      rect(g, bx + 5, GROUND - 3, 3, 1, '#555');
      rect(g, bx + 11, GROUND - 4, 2, 2, '#555');
      return;
    }
    const hs = [5, 9, 6, 11, 7, 4];
    hs.forEach((h, i) => {
      rect(g, bx + i * 3, GROUND - h, 3, h, i % 2 ? p.city : p.cityHi);
      for (let wy = GROUND - h + 2; wy < GROUND - 1; wy += 3) if ((i + wy) % 2) rect(g, bx + i * 3 + 1, wy, 1, 1, '#000');
    });
    rect(g, bx + 9, GROUND - 13, 1, 2, p.cityHi);
  }

  function drawBattery(g: CanvasRenderingContext2D, i: number, p: Palette): void {
    const b = s.bats[i];
    const x = BAT_X[i];
    if (!b.alive) {
      rect(g, x - 6, BAT_TOP - 1, 12, 1, '#333');
      return;
    }
    const rows = [4, 3, 2, 1];
    let n = 0;
    rows.forEach((cnt, r) => {
      for (let k = 0; k < cnt; k++) {
        if (n < b.ammo) {
          const mx = x - (cnt - 1) * 2.5 + k * 5;
          const my = BAT_TOP + 10 - r * 3;
          rect(g, mx - 0.5, my - 2, 1, 3, p.shot);
          rect(g, mx - 1.5, my, 3, 1, p.shot);
        }
        n++;
      }
    });
    if (s.phase === 'play' && b.ammo <= 3) {
      const msg = b.ammo === 0 ? 'OUT' : 'LOW';
      if (Math.floor(anim * 3) % 2) text(g, msg, x, GROUND + 4, { align: 'center', color: p.text });
    }
  }

  function drawFlyer(g: CanvasRenderingContext2D, f: Flyer, p: Palette): void {
    const x = Math.round(f.x), y = Math.round(f.y);
    if (f.sat) {
      rect(g, x - 2, y - 2, 4, 4, '#e0e0e0');
      rect(g, x - 8, y - 1, 5, 2, p.shot);
      rect(g, x + 3, y - 1, 5, 2, p.shot);
      if (Math.floor(anim * 8) % 2) rect(g, x - 1, y - 4, 2, 2, p.enemy);
    } else {
      const d = Math.sign(f.vx);
      rect(g, x - 7, y - 1, 14, 3, '#d0d0d0');
      rect(g, x + d * 7 - (d > 0 ? 0 : 2), y, 2, 1, '#d0d0d0');
      rect(g, x - 2, y - 4, 4, 3, '#a0a0a0');
      rect(g, x - d * 6 - 1, y - 4, 2, 3, '#a0a0a0');
      rect(g, x - 2, y + 2, 4, 1, p.enemy);
    }
  }

  function drawLine(g: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, c: string): void {
    g.strokeStyle = c;
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(Math.round(x0) + 0.5, Math.round(y0) + 0.5);
    g.lineTo(Math.round(x1) + 0.5, Math.round(y1) + 0.5);
    g.stroke();
  }

  return {
    update(dt) {
      anim += dt;
      for (const pt of s.parts) { pt.t -= dt; pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.vy += 140 * dt; }
      s.parts = s.parts.filter((pt) => pt.t > 0 && pt.y < GROUND + 4);
      moveCrosshair(dt);

      if (s.phase === 'ready') {
        s.timer -= dt;
        if (s.timer <= 0) { s.phase = 'play'; sfx.select(); }
      } else if (s.phase === 'play') {
        if (input.clicked()) fireNearest();
        if (input.pressed('Digit1') || input.pressed('KeyA')) fire(0);
        if (input.pressed('Digit2') || input.pressed('KeyS')) fire(1);
        if (input.pressed('Digit3') || input.pressed('KeyD')) fire(2);
        if (input.pressed('Space')) fireNearest();
        updatePlay(dt);
      } else if (s.phase === 'tally') {
        updateTally(dt);
      } else {
        for (const b of s.booms) b.t += dt;
        s.timer -= dt;
        if (s.timer <= 0 && !ended) {
          ended = true;
          host.gameOver({ score: s.score, won: false, message: `All cities lost on wave ${s.wave}` });
        }
      }
      const cities = s.cities.filter((c) => c).length;
      host.setStatus(`Score ${s.score}   Wave ${s.wave} (x${mult()})   Cities ${cities}${s.bonusStock ? ` +${s.bonusStock}` : ''}   Best ${host.highScore}`);
    },

    draw(g) {
      const p = pal();
      clear(g, p.sky);
      if (s.phase === 'over' && Math.floor(anim * 10) % 2) clear(g, '#300');
      for (const [x, y] of stars) rect(g, x, y, 1, 1, p.star);

      for (const e of s.enemies) {
        drawLine(g, e.sx, e.sy, e.x, e.y, p.enemy);
        if (e.smart) {
          const c = Math.floor(anim * 12) % 2 ? '#fff' : p.enemy;
          rect(g, e.x - 1, e.y - 3, 2, 6, c);
          rect(g, e.x - 3, e.y - 1, 6, 2, c);
        } else rect(g, e.x - 1, e.y - 1, 2, 2, Math.floor(anim * 15) % 2 ? '#fff' : p.enemy);
      }
      for (const sh of s.shots) {
        drawLine(g, sh.sx, sh.sy, sh.x, sh.y, p.shot);
        rect(g, sh.x - 1, sh.y - 1, 2, 2, '#fff');
        const c = Math.floor(anim * 10) % 2 ? '#fff' : p.shot;
        rect(g, sh.tx - 2, sh.ty - 2, 1, 1, c);
        rect(g, sh.tx + 2, sh.ty - 2, 1, 1, c);
        rect(g, sh.tx - 2, sh.ty + 2, 1, 1, c);
        rect(g, sh.tx + 2, sh.ty + 2, 1, 1, c);
        rect(g, sh.tx, sh.ty, 1, 1, c);
      }
      for (const f of s.flyers) drawFlyer(g, f, p);
      for (let k = 0; k < s.booms.length; k++) {
        const b = s.booms[k];
        const r = boomRadius(b);
        if (r < 0.5) continue;
        circle(g, b.x, b.y, r, FLASH[(Math.floor(anim * 20) + k) % FLASH.length]);
      }

      drawGround(g, p);
      CITY_X.forEach((x, i) => drawCity(g, x, s.cities[i], p));
      for (let i = 0; i < 3; i++) drawBattery(g, i, p);
      for (const pt of s.parts) rect(g, pt.x, pt.y, 1, 1, pt.c);

      text(g, String(s.score).padStart(6, ' '), 60, 2, { color: p.text, align: 'right' });
      text(g, `HI ${Math.max(host.highScore, s.score)}`, W / 2, 2, { color: p.text, align: 'center' });
      text(g, `W${s.wave} x${mult()}`, W - 2, 2, { color: p.text, align: 'right' });
      if (s.bonusStock) for (let i = 0; i < Math.min(5, s.bonusStock); i++) rect(g, 4 + i * 5, 12, 3, 3, p.city);

      if (s.phase === 'play' || s.phase === 'ready') {
        const c = '#fff';
        const x = Math.round(s.cx), y = Math.round(s.cy);
        rect(g, x - 4, y, 3, 1, c);
        rect(g, x + 2, y, 3, 1, c);
        rect(g, x, y - 4, 1, 3, c);
        rect(g, x, y + 2, 1, 3, c);
      }

      if (s.phase === 'ready') {
        text(g, `WAVE ${s.wave}`, W / 2, 70, { size: 16, align: 'center', color: p.text, shadow: '#000' });
        text(g, `${mult()} X POINTS`, W / 2, 96, { align: 'center', color: p.shot });
        text(g, 'DEFEND CITIES', W / 2, 160, { align: 'center', color: p.shot });
        if (Math.floor(anim * 4) % 2) {
          CITY_X.forEach((x, i) => {
            if (!s.cities[i]) return;
            rect(g, x, 190, 1, 12, p.text);
            rect(g, x - 2, 198, 5, 1, p.text);
            rect(g, x - 1, 200, 3, 1, p.text);
          });
        }
      } else if (s.phase === 'tally') {
        const t = s.tally;
        const m = mult();
        text(g, 'BONUS POINTS', W / 2, 70, { size: 16, align: 'center', color: p.text, shadow: '#000' });
        text(g, `${t.ammo * 5 * m}`, 120, 100, { align: 'right', color: p.shot });
        for (let i = 0; i < Math.min(t.ammo, 30); i++) {
          const mx = 130 + i * 4;
          rect(g, mx, 99, 1, 5, p.shot);
          rect(g, mx - 1, 102, 3, 1, p.shot);
        }
        if (t.stage >= 1) {
          text(g, `${t.cities * 100 * m}`, 120, 120, { align: 'right', color: p.shot });
          for (let i = 0; i < t.cities; i++) {
            const bx = 132 + i * 14;
            rect(g, bx, 120, 3, 6, p.city);
            rect(g, bx + 3, 117, 3, 9, p.cityHi);
            rect(g, bx + 6, 121, 3, 5, p.city);
          }
        }
        if (t.rebuilt) text(g, `BONUS CITY x${t.rebuilt}`, W / 2, 144, { align: 'center', color: p.text });
      } else if (s.phase === 'over') {
        text(g, 'THE END', W / 2, 100, { size: 24, align: 'center', color: '#ff3030', shadow: '#000' });
      }
    },

    save: () => (s.phase === 'over' ? undefined : s),
  } satisfies Game;
};

export default createMissileWatch;
