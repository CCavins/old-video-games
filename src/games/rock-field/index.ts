import type { Game, GameFactory } from '../../shared/types';
import { text } from '../../shared/draw';
import { dist, wrap } from '../../shared/util';

const W = 640;
const H = 480;
const SIZES = [40, 21, 11];
const ROCK_PTS = [20, 50, 100];
const LINE = '#e8eefc';
const GLOW = 'rgba(170,200,255,0.9)';

interface Rock { x: number; y: number; vx: number; vy: number; size: number; shape: number[]; rot: number; spin: number }
interface Bullet { x: number; y: number; vx: number; vy: number; life: number }
interface Saucer { x: number; y: number; vx: number; vy: number; small: boolean; fireT: number; turnT: number }
interface Particle { x: number; y: number; vx: number; vy: number; life: number }
interface Debris { x: number; y: number; vx: number; vy: number; a: number; spin: number; len: number; life: number }
interface State { wave: number; score: number; lives: number; nextExtra: number; rocks: Rock[] }

// 7-segment vector digits: a b c d e f g
const SEG: Record<string, string> = {
  '0': 'abcdef', '1': 'bc', '2': 'abged', '3': 'abgcd', '4': 'fgbc', '5': 'afgcd', '6': 'afgedc', '7': 'abc', '8': 'abcdefg', '9': 'abcdfg',
};

function makeShape(): number[] {
  const n = 10 + Math.floor(Math.random() * 3);
  const out: number[] = [];
  for (let i = 0; i < n; i++) out.push(0.72 + Math.random() * 0.4);
  return out;
}

const createRockField: GameFactory = (host, saved) => {
  const { input, sfx } = host;

  const s: State = (saved as State | undefined) ?? { wave: 0, score: 0, lives: 3, nextExtra: 10000, rocks: [] };

  let sx = W / 2;
  let sy = H / 2;
  let svx = 0;
  let svy = 0;
  let sa = -Math.PI / 2;
  let alive = false;
  let respawnT = 1.5;
  let invuln = 0;
  let hyperT = 0;
  let thrusting = false;
  let bullets: Bullet[] = [];
  let sBullets: Bullet[] = [];
  let saucer: Saucer | null = null;
  let saucerTimer = 900;
  let parts: Particle[] = [];
  let debris: Debris[] = [];
  let beatT = 0;
  let beatHi = false;
  let waveFrames = 0;
  let waveDelay = 0;
  let time = 0;
  let over = false;
  let gameOverT = 0;
  let shake = 0;
  let bannerT = 0;
  let thrustSoundT = 0;

  function spawnWave(): void {
    s.wave++;
    const n = Math.min(11, 4 + (s.wave - 1) * 2);
    s.rocks = [];
    for (let i = 0; i < n; i++) {
      let x = 0;
      let y = 0;
      do {
        if (Math.random() < 0.5) { x = Math.random() * W; y = Math.random() < 0.5 ? 0 : H - 1; }
        else { x = Math.random() < 0.5 ? 0 : W - 1; y = Math.random() * H; }
      } while (dist(x, y, sx, sy) < 160);
      s.rocks.push(newRock(x, y, 0));
    }
    waveFrames = 0;
    bannerT = 2;
    saucerTimer = Math.max(420, 1000 - s.wave * 60);
  }

  function newRock(x: number, y: number, size: number): Rock {
    const sp = [0.6, 1.2, 1.8][size] + Math.random() * [0.7, 1.0, 1.4][size] + Math.min(s.wave, 8) * 0.05;
    const a = Math.random() * Math.PI * 2;
    return { x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, size, shape: makeShape(), rot: Math.random() * 6.28, spin: (Math.random() - 0.5) * 0.03 };
  }

  if (!saved || s.rocks.length === 0) spawnWave();
  else bannerT = 1.5;

  function addScore(n: number): void {
    s.score += n;
    while (s.score >= s.nextExtra) {
      s.nextExtra += 10000;
      s.lives++;
      for (let i = 0; i < 6; i++) setTimeout(() => sfx.tone(1760, 0.05, 'square', 0.15), i * 90);
    }
  }

  function burst(x: number, y: number, n: number, sp: number): void {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = Math.random() * sp;
      parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 25 + Math.random() * 30 });
    }
  }

  function breakRock(i: number, scored: boolean): void {
    const r = s.rocks[i];
    s.rocks.splice(i, 1);
    if (scored) addScore(ROCK_PTS[r.size]);
    burst(r.x, r.y, 10 + (2 - r.size) * 6, 2 + r.size * 0.5);
    sfx.noise([0.45, 0.3, 0.18][r.size], [0.45, 0.35, 0.25][r.size], [500, 900, 1600][r.size]);
    if (r.size === 0) shake = Math.max(shake, 4);
    if (r.size < 2) {
      for (let k = 0; k < 2; k++) {
        const nr = newRock(r.x, r.y, r.size + 1);
        nr.vx += r.vx * 0.4;
        nr.vy += r.vy * 0.4;
        s.rocks.push(nr);
      }
    }
  }

  function killShip(): void {
    alive = false;
    s.lives--;
    respawnT = 2.2;
    shake = 12;
    sfx.boom();
    sfx.noise(1.0, 0.4, 700);
    burst(sx, sy, 30, 2.5);
    const pts = shipPoints();
    const segs: [number, number][] = [[0, 1], [0, 2], [3, 4], [1, 3], [2, 4]];
    for (const [p, q] of segs) {
      const [x1, y1] = pts[p];
      const [x2, y2] = pts[q];
      const a = Math.random() * Math.PI * 2;
      debris.push({
        x: (x1 + x2) / 2, y: (y1 + y2) / 2, vx: svx * 0.3 + Math.cos(a) * (0.4 + Math.random()), vy: svy * 0.3 + Math.sin(a) * (0.4 + Math.random()),
        a: Math.atan2(y2 - y1, x2 - x1), spin: (Math.random() - 0.5) * 0.1, len: Math.hypot(x2 - x1, y2 - y1), life: 90 + Math.random() * 40,
      });
    }
    svx = svy = 0;
    thrusting = false;
  }

  function shipPoints(): [number, number][] {
    const c = Math.cos(sa);
    const si = Math.sin(sa);
    const local: [number, number][] = [[14, 0], [-10, -8], [-10, 8], [-6, -6], [-6, 6]];
    return local.map(([x, y]) => [sx + x * c - y * si, sy + x * si + y * c]);
  }

  function safeToSpawn(): boolean {
    for (const r of s.rocks) if (dist(r.x, r.y, W / 2, H / 2) < SIZES[r.size] + 90) return false;
    if (saucer && dist(saucer.x, saucer.y, W / 2, H / 2) < 120) return false;
    return true;
  }

  function spawnSaucer(): void {
    const small = s.score >= 40000 || (s.score > 10000 && Math.random() < 0.3 + s.score / 100000) || (s.wave >= 4 && Math.random() < 0.35);
    const fromLeft = Math.random() < 0.5;
    saucer = {
      x: fromLeft ? -20 : W + 20, y: 40 + Math.random() * (H - 80), vx: (fromLeft ? 1 : -1) * (small ? 2.6 : 1.9), vy: 0,
      small, fireT: 50, turnT: 60,
    };
  }

  function saucerFire(sc: Saucer): void {
    let a: number;
    if (sc.small && alive) {
      // aim, with wrap-aware shortest vector and score-based accuracy
      let dx = sx - sc.x;
      let dy = sy - sc.y;
      if (dx > W / 2) dx -= W; else if (dx < -W / 2) dx += W;
      if (dy > H / 2) dy -= H; else if (dy < -H / 2) dy += H;
      const err = Math.max(0.04, 0.35 - s.score / 150000);
      a = Math.atan2(dy, dx) + (Math.random() - 0.5) * err * 2;
    } else {
      a = Math.random() * Math.PI * 2;
    }
    sBullets.push({ x: sc.x, y: sc.y, vx: Math.cos(a) * 5, vy: Math.sin(a) * 5, life: 60 });
    sfx.tone(sc.small ? 1100 : 700, 0.07, 'square', 0.1, 300);
  }

  function destroySaucer(scored: boolean): void {
    if (!saucer) return;
    if (scored) addScore(saucer.small ? 1000 : 200);
    burst(saucer.x, saucer.y, 30, 3);
    shake = Math.max(shake, 6);
    sfx.noise(0.6, 0.45, 900);
    saucer = null;
    saucerTimer = Math.max(360, 900 - s.wave * 50) + Math.random() * 400;
  }

  function wrapObj(o: { x: number; y: number }): void {
    o.x = wrap(o.x, W);
    o.y = wrap(o.y, H);
  }

  function wrapDist(ax: number, ay: number, bx: number, by: number): number {
    let dx = Math.abs(ax - bx);
    let dy = Math.abs(ay - by);
    if (dx > W / 2) dx = W - dx;
    if (dy > H / 2) dy = H - dy;
    return Math.hypot(dx, dy);
  }

  function updateShip(): void {
    if (hyperT > 0) {
      hyperT--;
      if (hyperT === 0) {
        sx = 40 + Math.random() * (W - 80);
        sy = 40 + Math.random() * (H - 80);
        svx = svy = 0;
        alive = true;
        if (Math.random() < 1 / 6) killShip();
      }
      return;
    }
    if (!alive) return;
    if (input.down('ArrowLeft')) sa -= 0.075;
    if (input.down('ArrowRight')) sa += 0.075;
    thrusting = input.down('ArrowUp');
    if (thrusting) {
      svx += Math.cos(sa) * 0.12;
      svy += Math.sin(sa) * 0.12;
      const sp = Math.hypot(svx, svy);
      if (sp > 7) { svx *= 7 / sp; svy *= 7 / sp; }
      if (--thrustSoundT <= 0) { sfx.noise(0.12, 0.12, 300); thrustSoundT = 7; }
    }
    svx *= 0.992;
    svy *= 0.992;
    sx = wrap(sx + svx, W);
    sy = wrap(sy + svy, H);
    if (input.pressed('Space') && bullets.length < 4) {
      bullets.push({ x: sx + Math.cos(sa) * 14, y: sy + Math.sin(sa) * 14, vx: Math.cos(sa) * 8 + svx, vy: Math.sin(sa) * 8 + svy, life: 55 });
      sfx.tone(1300, 0.08, 'square', 0.12, 250);
    }
    if (input.pressed('ShiftLeft') || input.pressed('ShiftRight')) {
      alive = false;
      hyperT = 35;
      thrusting = false;
      sfx.tone(200, 0.3, 'sine', 0.2, 1600);
      burst(sx, sy, 8, 1);
    }
  }

  function heartbeat(): void {
    if (!s.rocks.length || waveDelay > 0) return;
    const interval = Math.max(14, 56 - Math.floor(waveFrames / 300) * 5 - Math.max(0, 10 - s.rocks.length));
    if (++beatT >= interval) {
      beatT = 0;
      beatHi = !beatHi;
      sfx.tone(beatHi ? 62 : 55, 0.12, 'square', 0.4, beatHi ? 58 : 50);
    }
  }

  function updateSaucer(): void {
    if (!saucer) {
      if (alive && --saucerTimer <= 0) spawnSaucer();
      return;
    }
    const sc = saucer;
    sc.x += sc.vx;
    sc.y = wrap(sc.y + sc.vy, H);
    if (--sc.turnT <= 0) {
      sc.turnT = 50 + Math.random() * 60;
      sc.vy = [-1.2, 0, 1.2][Math.floor(Math.random() * 3)];
    }
    if (--sc.fireT <= 0) {
      sc.fireT = sc.small ? 38 : 55;
      saucerFire(sc);
    }
    if (time % 8 === 0) sfx.tone(sc.small ? (time % 16 ? 1000 : 1250) : (time % 16 ? 500 : 620), 0.07, 'sawtooth', 0.05);
    if (sc.x < -30 || sc.x > W + 30) {
      saucer = null;
      saucerTimer = Math.max(360, 900 - s.wave * 50) + Math.random() * 400;
    }
  }

  function updateBullets(list: Bullet[]): Bullet[] {
    for (const b of list) {
      b.x = wrap(b.x + b.vx, W);
      b.y = wrap(b.y + b.vy, H);
      b.life--;
    }
    return list.filter((b) => b.life > 0);
  }

  function collisions(): void {
    for (const b of bullets) {
      for (let i = s.rocks.length - 1; i >= 0; i--) {
        const r = s.rocks[i];
        if (wrapDist(b.x, b.y, r.x, r.y) < SIZES[r.size]) { breakRock(i, true); b.life = 0; break; }
      }
      if (b.life > 0 && saucer && wrapDist(b.x, b.y, saucer.x, saucer.y) < (saucer.small ? 9 : 15)) {
        destroySaucer(true);
        b.life = 0;
      }
    }
    bullets = bullets.filter((b) => b.life > 0);
    for (const b of sBullets) {
      for (let i = s.rocks.length - 1; i >= 0; i--) {
        const r = s.rocks[i];
        if (wrapDist(b.x, b.y, r.x, r.y) < SIZES[r.size]) { breakRock(i, false); b.life = 0; break; }
      }
      if (b.life > 0 && alive && invuln <= 0 && wrapDist(b.x, b.y, sx, sy) < 10) { b.life = 0; killShip(); }
    }
    sBullets = sBullets.filter((b) => b.life > 0);
    if (saucer) {
      for (let i = s.rocks.length - 1; i >= 0; i--) {
        const r = s.rocks[i];
        if (saucer && wrapDist(saucer.x, saucer.y, r.x, r.y) < SIZES[r.size] + (saucer.small ? 6 : 12)) {
          breakRock(i, false);
          destroySaucer(false);
          break;
        }
      }
    }
    if (alive && invuln <= 0) {
      for (let i = s.rocks.length - 1; i >= 0; i--) {
        const r = s.rocks[i];
        if (wrapDist(sx, sy, r.x, r.y) < SIZES[r.size] * 0.88 + 8) {
          breakRock(i, true);
          killShip();
          return;
        }
      }
      if (saucer && wrapDist(sx, sy, saucer.x, saucer.y) < (saucer.small ? 14 : 20)) {
        destroySaucer(true);
        killShip();
      }
    }
  }

  // ---------- drawing ----------
  function poly(g: CanvasRenderingContext2D, pts: [number, number][], closed = true): void {
    g.beginPath();
    g.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
    if (closed) g.closePath();
    g.stroke();
  }

  function eachWrap(x: number, y: number, r: number, fn: (ox: number, oy: number) => void): void {
    const xs = [0];
    const ys = [0];
    if (x < r) xs.push(W); else if (x > W - r) xs.push(-W);
    if (y < r) ys.push(H); else if (y > H - r) ys.push(-H);
    for (const ox of xs) for (const oy of ys) fn(ox, oy);
  }

  function drawRock(g: CanvasRenderingContext2D, r: Rock): void {
    const rad = SIZES[r.size];
    eachWrap(r.x, r.y, rad, (ox, oy) => {
      const pts: [number, number][] = r.shape.map((m, i) => {
        const a = r.rot + (i / r.shape.length) * Math.PI * 2;
        return [r.x + ox + Math.cos(a) * rad * m, r.y + oy + Math.sin(a) * rad * m];
      });
      poly(g, pts);
    });
  }

  function drawSaucer(g: CanvasRenderingContext2D, sc: Saucer): void {
    const k = sc.small ? 0.55 : 1;
    const P = (x: number, y: number): [number, number] => [sc.x + x * k, sc.y + y * k];
    poly(g, [P(-20, 0), P(-8, -6), P(8, -6), P(20, 0), P(8, 7), P(-8, 7)]);
    poly(g, [P(-20, 0), P(20, 0)], false);
    poly(g, [P(-8, -6), P(-5, -12), P(5, -12), P(8, -6)], false);
  }

  function drawNumber(g: CanvasRenderingContext2D, n: string, x: number, y: number, h: number, alignRight: boolean): void {
    const w = h * 0.55;
    const gap = w * 0.6;
    const total = n.length * (w + gap) - gap;
    let cx = alignRight ? x - total : x;
    for (const ch of n) {
      const segs = SEG[ch] ?? '';
      const half = h / 2;
      const L: Record<string, [number, number, number, number]> = {
        a: [0, 0, w, 0], b: [w, 0, w, half], c: [w, half, w, h], d: [0, h, w, h], e: [0, half, 0, h], f: [0, 0, 0, half], g: [0, half, w, half],
      };
      g.beginPath();
      for (const sg of segs) {
        const [x1, y1, x2, y2] = L[sg];
        g.moveTo(cx + x1, y + y1);
        g.lineTo(cx + x2, y + y2);
      }
      g.stroke();
      cx += w + gap;
    }
  }

  function drawShipIcon(g: CanvasRenderingContext2D, x: number, y: number): void {
    poly(g, [[x, y - 9], [x - 5, y + 6], [x + 5, y + 6]]);
  }

  return {
    update() {
      time++;
      host.setStatus(`Score ${s.score}   Wave ${s.wave}   Ships ${s.lives}   Best ${host.highScore}`);
      shake = Math.max(0, shake - 0.6);
      if (bannerT > 0) bannerT -= 1 / 60;
      if (invuln > 0) invuln--;
      waveFrames++;

      for (const p of parts) { p.x += p.vx; p.y += p.vy; p.vx *= 0.98; p.vy *= 0.98; p.life--; }
      parts = parts.filter((p) => p.life > 0);
      for (const d of debris) { d.x += d.vx; d.y += d.vy; d.a += d.spin; d.life--; }
      debris = debris.filter((d) => d.life > 0);

      for (const r of s.rocks) { r.x += r.vx; r.y += r.vy; r.rot += r.spin; wrapObj(r); }

      if (gameOverT > 0) {
        gameOverT -= 1 / 60;
        updateSaucer();
        sBullets = updateBullets(sBullets);
        if (gameOverT <= 0 && !over) {
          over = true;
          host.gameOver({ score: s.score, message: `Wave ${s.wave}` });
        }
        return;
      }

      if (!alive && hyperT === 0) {
        respawnT -= 1 / 60;
        if (respawnT <= 0) {
          if (s.lives <= 0) {
            gameOverT = 3;
            return;
          }
          if (safeToSpawn()) {
            alive = true;
            sx = W / 2; sy = H / 2; svx = svy = 0; sa = -Math.PI / 2;
            invuln = 90;
            host.requestSave();
          }
        }
      }

      updateShip();
      updateSaucer();
      bullets = updateBullets(bullets);
      sBullets = updateBullets(sBullets);
      collisions();
      heartbeat();

      if (s.rocks.length === 0) {
        if (waveDelay === 0) waveDelay = 120;
        if (--waveDelay <= 0) {
          waveDelay = 0;
          spawnWave();
          host.requestSave();
        }
      }
    },

    draw(g) {
      g.fillStyle = '#000';
      g.fillRect(0, 0, W, H);
      g.save();
      if (shake > 0) g.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
      g.lineJoin = 'round';
      g.lineCap = 'round';
      g.shadowColor = GLOW;
      g.shadowBlur = 8;
      g.strokeStyle = LINE;
      g.lineWidth = 1.4;

      for (const r of s.rocks) drawRock(g, r);
      if (saucer) drawSaucer(g, saucer);

      if (alive && (invuln <= 0 || Math.floor(invuln / 5) % 2)) {
        eachWrap(sx, sy, 16, (ox, oy) => {
          const p = shipPoints().map(([x, y]) => [x + ox, y + oy] as [number, number]);
          poly(g, [p[0], p[1]], false);
          poly(g, [p[0], p[2]], false);
          poly(g, [p[3], p[4]], false);
          if (thrusting && time % 4 < 3) {
            const c = Math.cos(sa);
            const si = Math.sin(sa);
            const len = 14 + Math.random() * 6;
            const L = (x: number, y: number): [number, number] => [sx + ox + x * c - y * si, sy + oy + x * si + y * c];
            poly(g, [L(-6, -3.5), L(-len, 0), L(-6, 3.5)], false);
          }
        });
      }

      g.fillStyle = '#ffffff';
      for (const b of bullets) { g.beginPath(); g.arc(b.x, b.y, 1.5, 0, Math.PI * 2); g.fill(); }
      for (const b of sBullets) { g.beginPath(); g.arc(b.x, b.y, 1.5, 0, Math.PI * 2); g.fill(); }

      g.shadowBlur = 4;
      for (const p of parts) {
        g.globalAlpha = Math.min(1, p.life / 25);
        g.fillRect(p.x, p.y, 1.5, 1.5);
      }
      for (const d of debris) {
        g.globalAlpha = Math.min(1, d.life / 40);
        const dx = (Math.cos(d.a) * d.len) / 2;
        const dy = (Math.sin(d.a) * d.len) / 2;
        poly(g, [[d.x - dx, d.y - dy], [d.x + dx, d.y + dy]], false);
      }
      g.globalAlpha = 1;
      g.restore();

      // HUD (vector)
      g.save();
      g.shadowColor = GLOW;
      g.shadowBlur = 6;
      g.strokeStyle = LINE;
      g.lineWidth = 1.6;
      g.lineCap = 'round';
      drawNumber(g, String(s.score).padStart(2, '0'), 150, 18, 22, true);
      drawNumber(g, String(Math.max(host.highScore, s.score)).padStart(2, '0'), W / 2 + 30, 18, 12, true);
      for (let i = 0; i < Math.min(Math.max(0, s.lives - 1), 10); i++) drawShipIcon(g, 140 - i * 14, 56);
      g.restore();

      if (bannerT > 0 && gameOverT <= 0) {
        text(g, `WAVE ${s.wave}`, W / 2, 150, { size: 16, color: '#e8eefc', align: 'center', shadow: '#3b4a7a' });
      }
      if (!alive && hyperT === 0 && s.lives > 0 && respawnT <= 0 && gameOverT <= 0) {
        text(g, 'STAND BY', W / 2, 300, { size: 8, color: '#9fb0d8', align: 'center' });
      }
      if (gameOverT > 0) {
        text(g, 'GAME OVER', W / 2, 200, { size: 24, color: '#e8eefc', align: 'center', shadow: '#3b4a7a' });
      }
      text(g, '1 COIN 1 PLAY', W / 2, H - 14, { size: 8, color: '#55607a', align: 'center' });
    },

    save: () => (over || gameOverT > 0 || (s.lives <= 0 && !alive) ? undefined : s),
  } satisfies Game;
};

export default createRockField;
