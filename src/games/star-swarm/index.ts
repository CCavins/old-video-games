import type { Game, GameFactory } from '../../shared/types';
import { clear, rect, text } from '../../shared/draw';
import { clamp, pick } from '../../shared/util';

const W = 320;
const H = 240;
const PLAYER_Y = 218;
const ROW_Y = [30, 42, 54, 66, 78, 90];

// Sprites face downward (toward the player) when unrotated.
const DRONE_A = [
  '...a...a...',
  '....a.a....',
  '...bbbbb...',
  '..bcbbbcb..',
  '.abbbbbbba.',
  'aa.bbbbb.aa',
  'a...b.b...a',
  '...b...b...',
];
const DRONE_B = [
  '...a...a...',
  '....a.a....',
  '...bbbbb...',
  '..bcbbbcb..',
  '..bbbbbbb..',
  '.aabbbbbaa.',
  'aa..b.b..aa',
  '...b...b...',
];
const FLAG_A = [
  '..c.c.c.c..',
  '..ccccccc..',
  '...bbbbb...',
  '..bab.bab..',
  '.bbbbbbbbb.',
  'aabbbbbbbaa',
  'a..bb.bb..a',
  '..b.....b..',
];
const FLAG_B = [
  '..c.c.c.c..',
  '..ccccccc..',
  '...bbbbb...',
  '..bab.bab..',
  'abbbbbbbbba',
  '.abbbbbbba.',
  '.a.bb.bb.a.',
  '..b.....b..',
];
const SHIP = [
  '......c......',
  '......c......',
  '.....bab.....',
  '.....bab.....',
  '....bbabb....',
  '.r..babab..r.',
  '.r.bbbabbb.r.',
  '.rbbbbabbbbr.',
  'rrbbbbbbbbbrr',
  'r..bb...bb..r',
  '...r.....r...',
];

const PALETTES: Record<string, string>[] = [
  { a: '#f43f5e', b: '#fde047', c: '#fb923c' }, // flagship
  { a: '#60a5fa', b: '#ef4444', c: '#fde047' }, // escort
  { a: '#22d3ee', b: '#c026d3', c: '#fde047' }, // purple
  { a: '#a3e635', b: '#2563eb', c: '#f8fafc' }, // blue
];
const SHIP_PAL = { a: '#3b82f6', b: '#e5e7eb', c: '#f8fafc', r: '#ef4444' };

const FORM_PTS = [60, 50, 40, 30];
const DIVE_PTS = [150, 100, 80, 60];

function makeSprite(map: string[], pal: Record<string, string>): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = map[0].length;
  c.height = map.length;
  const g = c.getContext('2d')!;
  map.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const col = pal[row[x]];
      if (col) { g.fillStyle = col; g.fillRect(x, y, 1, 1); }
    }
  });
  return c;
}

type AState = 'form' | 'dive' | 'escort' | 'return' | 'dead';
interface Alien {
  type: number; row: number; col: number;
  state: AState; x: number; y: number; ang: number; spd: number; phase: number; turn: number;
  shots: number; shotCD: number; leader: number; offx: number; offy: number;
  escorts: number; escortsKilled: number; appear: number;
}
interface Shot { x: number; y: number; vx: number; vy: number }
interface Particle { x: number; y: number; vx: number; vy: number; life: number; color: string }
interface Popup { x: number; y: number; text: string; t: number }
interface Star { x: number; y: number; v: number; color: string; phase: number }
interface State { wave: number; score: number; lives: number; extraGiven: boolean; alive: boolean[] }

function slotList(): { row: number; col: number; type: number }[] {
  const out: { row: number; col: number; type: number }[] = [];
  for (const col of [3, 6]) out.push({ row: 0, col, type: 0 });
  for (let col = 2; col <= 7; col++) out.push({ row: 1, col, type: 1 });
  for (let col = 1; col <= 8; col++) out.push({ row: 2, col, type: 2 });
  for (let r = 3; r <= 5; r++) for (let col = 0; col <= 9; col++) out.push({ row: r, col, type: 3 });
  return out;
}
const SLOTS = slotList();

const createStarSwarm: GameFactory = (host, saved) => {
  const { input, sfx } = host;
  const sprites = PALETTES.map((p, i) => [makeSprite(i === 0 ? FLAG_A : DRONE_A, p), makeSprite(i === 0 ? FLAG_B : DRONE_B, p)]);
  const shipSprite = makeSprite(SHIP, SHIP_PAL);

  const s: State = (saved as State | undefined) ?? { wave: 1, score: 0, lives: 3, extraGiven: false, alive: SLOTS.map(() => true) };

  let aliens: Alien[] = [];
  let fx = 160;
  let fdir = 1;
  let time = 0;
  let px = 160;
  let missile: { x: number; y: number } | null = null;
  let shots: Shot[] = [];
  let parts: Particle[] = [];
  let popups: Popup[] = [];
  let diveTimer = 0;
  let playerDead = 0;
  let respawnWait = false;
  let banner = 0;
  let bannerText = '';
  let shake = 0;
  let over = false;
  let gameOverT = 0;
  let clearT = 0;
  let invuln = 0;
  const stars: Star[] = [];
  const starCols = ['#ffffff', '#f87171', '#60a5fa', '#facc15', '#4ade80', '#e879f9'];
  for (let i = 0; i < 70; i++) {
    stars.push({ x: Math.random() * W, y: Math.random() * H, v: 0.25 + Math.random() * 0.9, color: pick(starCols), phase: Math.random() * 100 });
  }

  function startWave(fromSave: boolean): void {
    aliens = SLOTS.map((sl, i) => ({
      type: sl.type, row: sl.row, col: sl.col,
      state: (s.alive[i] ? 'form' : 'dead') as AState,
      x: 0, y: 0, ang: Math.PI / 2, spd: 0, phase: 0, turn: 0, shots: 0, shotCD: 0, leader: -1, offx: 0, offy: 0,
      escorts: 0, escortsKilled: 0, appear: (5 - sl.row) * 10 + sl.col * 2,
    }));
    for (const a of aliens) { const p = slotPos(a); a.x = p.x; a.y = p.y; }
    fx = 160;
    diveTimer = 3.2;
    banner = 2.4;
    bannerText = fromSave ? `WAVE ${s.wave}` : `WAVE ${s.wave}`;
    missile = null;
    shots = [];
    [392, 523, 659, 784].forEach((f, i) => setTimeout(() => sfx.tone(f, 0.12, 'square', 0.15), i * 110));
  }

  function slotPos(a: Alien): { x: number; y: number } {
    return { x: fx + (a.col - 4.5) * 16, y: ROW_Y[a.row] + Math.sin(time * 0.05 + a.col * 0.5) * 0.8 };
  }

  const difficulty = () => Math.min(s.wave - 1, 10);
  const diveSpeed = () => 1.55 + difficulty() * 0.09;
  const shotSpeed = () => 2.2 + difficulty() * 0.12;
  const maxDivers = () => Math.min(7, 2 + Math.floor(s.wave / 2));

  function aliveCount(): number {
    return aliens.filter((a) => a.state !== 'dead').length;
  }

  function startDive(a: Alien, dir: number): void {
    a.state = 'dive';
    a.phase = 0;
    a.ang = -Math.PI / 2;
    a.turn = dir * 0.075;
    a.spd = 1.3;
    a.shots = 1 + Math.floor(Math.random() * (2 + Math.min(2, difficulty() / 3)));
    a.shotCD = 30 + Math.random() * 30;
    a.escorts = 0;
    a.escortsKilled = 0;
  }

  function launchDive(): void {
    const inForm = aliens.filter((a) => a.state === 'form');
    if (!inForm.length) return;
    const flags = inForm.filter((a) => a.type === 0);
    if (flags.length && Math.random() < 0.3) {
      const f = pick(flags);
      const dir = f.col < 5 ? -1 : 1;
      startDive(f, dir);
      const reds = inForm.filter((a) => a.type === 1).sort((p, q) => Math.abs(p.col - f.col) - Math.abs(q.col - f.col)).slice(0, 2);
      reds.forEach((r, i) => {
        r.state = 'escort';
        r.leader = aliens.indexOf(f);
        r.offx = reds.length === 1 ? (r.col < f.col ? -13 : 13) : i === 0 ? -13 : 13;
        r.offy = -10;
        r.shots = 1 + Math.floor(Math.random() * 2);
        r.shotCD = 40 + Math.random() * 30;
      });
      f.escorts = reds.length;
      sfx.tone(1200, 0.6, 'triangle', 0.12, 300);
      return;
    }
    // prefer edge aliens of the formation
    const minCol = Math.min(...inForm.map((a) => a.col));
    const maxCol = Math.max(...inForm.map((a) => a.col));
    const edge = inForm.filter((a) => a.col <= minCol + 1 || a.col >= maxCol - 1);
    const pool = edge.length && Math.random() < 0.75 ? edge : inForm;
    const a = pick(pool);
    startDive(a, a.col < 5 ? -1 : 1);
    sfx.tone(900, 0.5, 'triangle', 0.1, 250);
  }

  function fireAt(a: Alien): void {
    const dx = px - a.x;
    shots.push({ x: a.x, y: a.y + 5, vx: clamp(dx / 90, -1.1, 1.1), vy: shotSpeed() });
  }

  function steerDiver(a: Alien): void {
    if (a.phase === 0) {
      a.ang += a.turn;
      a.spd = Math.min(diveSpeed(), a.spd + 0.02);
      const swept = a.turn > 0 ? a.ang >= Math.PI / 2 - 0.3 : a.ang <= -Math.PI * 1.5 + 0.3;
      if (swept || Math.abs(a.ang + Math.PI / 2) > Math.PI + 0.2) {
        a.phase = 1;
        a.ang = ((a.ang % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
      }
    } else if (a.phase === 1) {
      const target = Math.atan2(PLAYER_Y - a.y, px - a.x);
      const tgt = clamp(target, 0.45, Math.PI - 0.45);
      const diff = tgt - a.ang;
      a.ang += clamp(diff, -0.035, 0.035);
      a.ang = clamp(a.ang, 0.35, Math.PI - 0.35);
      if (a.y > 170) a.phase = 2;
    }
    a.x += Math.cos(a.ang) * a.spd;
    a.y += Math.sin(a.ang) * a.spd;
    if (a.x < 6) { a.x = 6; if (a.phase > 0) a.ang = Math.PI - a.ang; }
    if (a.x > W - 6) { a.x = W - 6; if (a.phase > 0) a.ang = Math.PI - a.ang; }
    if (a.y < -30) { a.phase = 1; a.ang = Math.PI / 2; }
    if (a.phase >= 1 && a.y < 170 && a.y > 50 && playerDead <= 0) {
      a.shotCD--;
      if (a.shotCD <= 0 && a.shots > 0) {
        a.shots--;
        a.shotCD = 14 + Math.random() * 20;
        fireAt(a);
      }
    }
    if (a.y > H + 12) {
      a.state = 'return';
      a.y = -12;
      a.x = slotPos(a).x;
      a.leader = -1;
    }
  }

  function updateAliens(): void {
    for (let i = 0; i < aliens.length; i++) {
      const a = aliens[i];
      switch (a.state) {
        case 'form': {
          const p = slotPos(a);
          a.x = p.x;
          a.y = p.y;
          a.ang = Math.PI / 2;
          if (a.appear > 0) a.appear--;
          break;
        }
        case 'dive':
          steerDiver(a);
          break;
        case 'escort': {
          const L = aliens[a.leader];
          if (L && L.state === 'dive') {
            const tx = L.x + Math.cos(L.ang) * a.offy - Math.sin(L.ang) * a.offx;
            const ty = L.y + Math.sin(L.ang) * a.offy + Math.cos(L.ang) * a.offx;
            a.x += (tx - a.x) * 0.2;
            a.y += (ty - a.y) * 0.2;
            a.ang = L.ang;
            a.phase = L.phase;
            if (a.phase >= 1 && a.y > 50 && a.y < 170 && playerDead <= 0 && --a.shotCD <= 0 && a.shots > 0) {
              a.shots--;
              a.shotCD = 20 + Math.random() * 20;
              fireAt(a);
            }
          } else {
            a.state = 'dive';
            a.phase = Math.max(1, L ? L.phase : 1);
            a.spd = L ? L.spd : diveSpeed();
            a.turn = L ? L.turn : 0.07;
          }
          break;
        }
        case 'return': {
          const p = slotPos(a);
          const dx = p.x - a.x;
          const dy = p.y - a.y;
          const d = Math.hypot(dx, dy);
          const sp = 1.4;
          if (d < sp + 0.5) {
            a.state = 'form';
            a.x = p.x;
            a.y = p.y;
          } else {
            a.x += (dx / d) * sp;
            a.y += (dy / d) * sp;
            a.ang = Math.atan2(dy, dx);
          }
          break;
        }
        default:
          break;
      }
    }
  }

  function burst(x: number, y: number, colors: string[], n: number, sp = 2): void {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = Math.random() * sp;
      parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 18 + Math.random() * 22, color: pick(colors) });
    }
  }

  function addScore(n: number): void {
    s.score += n;
    if (!s.extraGiven && s.score >= 10000) {
      s.extraGiven = true;
      s.lives++;
      sfx.win();
      popups.push({ x: px, y: PLAYER_Y - 20, text: '1UP', t: 90 });
    }
  }

  function killAlien(i: number): void {
    const a = aliens[i];
    const diving = a.state !== 'form';
    let pts = diving ? DIVE_PTS[a.type] : FORM_PTS[a.type];
    if (a.type === 0 && a.state === 'dive') {
      if (a.escorts === 0) pts = 150;
      else if (a.escortsKilled >= a.escorts) pts = a.escorts === 2 ? 800 : 300;
      else pts = a.escorts === 2 ? 300 : 200;
      popups.push({ x: a.x, y: a.y, text: String(pts), t: 70 });
    } else if (diving) {
      popups.push({ x: a.x, y: a.y, text: String(pts), t: 40 });
    }
    if (a.state === 'escort') {
      const L = aliens[a.leader];
      if (L) L.escortsKilled++;
    }
    addScore(pts);
    a.state = 'dead';
    s.alive[i] = false;
    const pal = PALETTES[a.type];
    burst(a.x, a.y, [pal.a, pal.b, pal.c, '#ffffff'], 18);
    sfx.noise(0.18, 0.25, 2500);
    sfx.tone(a.type === 0 ? 300 : 500, 0.1, 'square', 0.15, 80);
    if (a.type === 0) shake = 6;
  }

  function killPlayer(): void {
    playerDead = 1;
    respawnWait = true;
    s.lives--;
    shake = 10;
    burst(px, PLAYER_Y, ['#ffffff', '#ef4444', '#facc15', '#3b82f6'], 50, 3);
    sfx.boom();
    sfx.tone(400, 0.8, 'sawtooth', 0.2, 40);
    missile = null;
  }

  function updatePlayer(): void {
    if (playerDead > 0) return;
    const sp = 1.9;
    if (input.down('ArrowLeft')) px -= sp;
    if (input.down('ArrowRight')) px += sp;
    px = clamp(px, 10, W - 10);
    if (!missile && (input.pressed('Space') || input.pressed('KeyZ')) && banner < 1.6) {
      missile = { x: px, y: PLAYER_Y - 8 };
      sfx.tone(1500, 0.09, 'square', 0.1, 500);
    }
    if (missile) {
      missile.y -= 6;
      if (missile.y < 14) missile = null;
    }
  }

  function collisions(): void {
    if (missile) {
      for (let i = 0; i < aliens.length; i++) {
        const a = aliens[i];
        if (a.state === 'dead' || (a.state === 'form' && a.appear > 0)) continue;
        if (Math.abs(missile.x - a.x) < 6 && missile.y < a.y + 5 && missile.y + 6 > a.y - 5) {
          killAlien(i);
          missile = null;
          break;
        }
      }
    }
    if (playerDead > 0 || invuln > 0) return;
    for (const sh of shots) {
      if (Math.abs(sh.x - px) < 5 && Math.abs(sh.y - (PLAYER_Y + 1)) < 6) {
        sh.y = 999;
        killPlayer();
        return;
      }
    }
    for (let i = 0; i < aliens.length; i++) {
      const a = aliens[i];
      if (a.state !== 'dive' && a.state !== 'escort') continue;
      if (Math.abs(a.x - px) < 9 && Math.abs(a.y - PLAYER_Y) < 8) {
        killAlien(i);
        killPlayer();
        return;
      }
    }
  }

  startWave(!!saved);

  return {
    update() {
      time++;
      host.setStatus(`Score ${s.score}   Wave ${s.wave}   Lives ${s.lives}   Best ${host.highScore}`);
      for (const st of stars) { st.y += st.v; if (st.y > H) { st.y = 0; st.x = Math.random() * W; } }
      for (const p of parts) { p.x += p.vx; p.y += p.vy; p.vx *= 0.97; p.vy *= 0.97; p.life--; }
      parts = parts.filter((p) => p.life > 0);
      for (const p of popups) { p.t--; p.y -= 0.2; }
      popups = popups.filter((p) => p.t > 0);
      shake = Math.max(0, shake - 0.5);
      if (banner > 0) banner -= 1 / 60;
      if (invuln > 0) invuln--;

      if (gameOverT > 0) {
        gameOverT -= 1 / 60;
        updateAliens();
        if (gameOverT <= 0 && !over) {
          over = true;
          host.gameOver({ score: s.score, message: `Reached wave ${s.wave}` });
        }
        return;
      }

      // formation sway
      const living = aliens.filter((a) => a.state !== 'dead');
      if (living.length) {
        const minCol = Math.min(...living.map((a) => a.col));
        const maxCol = Math.max(...living.map((a) => a.col));
        fx += fdir * 0.3;
        if (fx + (minCol - 4.5) * 16 < 12) fdir = 1;
        if (fx + (maxCol - 4.5) * 16 > W - 12) fdir = -1;
      }

      updatePlayer();
      updateAliens();

      for (const sh of shots) { sh.x += sh.vx; sh.y += sh.vy; }
      shots = shots.filter((sh) => sh.y < H + 4);

      collisions();

      if (clearT > 0) {
        clearT -= 1 / 60;
        if (clearT <= 0) {
          s.wave++;
          s.alive = SLOTS.map(() => true);
          startWave(false);
          host.requestSave();
        }
        return;
      }
      if (aliveCount() === 0) {
        clearT = 2;
        bannerText = 'WAVE CLEAR';
        banner = 2;
        sfx.win();
        return;
      }

      if (playerDead > 0) {
        playerDead += 1 / 60;
        const busy = aliens.some((a) => a.state === 'dive' || a.state === 'escort' || a.state === 'return') || shots.length > 0;
        if (playerDead > 2.2 && !busy) {
          if (s.lives <= 0) {
            gameOverT = 2.5;
            return;
          }
          playerDead = 0;
          respawnWait = false;
          px = 160;
          invuln = 60;
          banner = 1.2;
          bannerText = 'READY';
          diveTimer = 2;
          host.requestSave();
        }
        return;
      }

      diveTimer -= 1 / 60;
      const divers = aliens.filter((a) => a.state === 'dive' || a.state === 'escort').length;
      const remaining = aliveCount();
      if (diveTimer <= 0 && banner <= 0.5) {
        const charge = remaining <= 6;
        if (divers < (charge ? 10 : maxDivers())) launchDive();
        const base = Math.max(0.55, 2.6 - difficulty() * 0.2);
        diveTimer = charge ? 0.4 : base * (0.6 + Math.random() * 0.8);
      }
    },

    draw(g) {
      clear(g, '#05081a');
      g.imageSmoothingEnabled = false;
      for (const st of stars) {
        if (Math.floor((time + st.phase) / 20) % 4 === 0) continue;
        rect(g, st.x, st.y, 1, 1, st.color);
      }
      g.save();
      if (shake > 0) g.translate(Math.round((Math.random() - 0.5) * shake), Math.round((Math.random() - 0.5) * shake));

      for (const a of aliens) {
        if (a.state === 'dead') continue;
        if (a.state === 'form' && a.appear > 0) continue;
        const frame = a.state === 'form' ? Math.floor(time / 14 + a.col * 0.5) % 2 : Math.floor(time / 6) % 2;
        const spr = sprites[a.type][frame];
        if (a.state === 'form') {
          g.drawImage(spr, Math.round(a.x - spr.width / 2), Math.round(a.y - spr.height / 2));
        } else {
          g.save();
          g.translate(Math.round(a.x), Math.round(a.y));
          const steps = 16;
          const rot = Math.round(((a.ang - Math.PI / 2) / (Math.PI * 2)) * steps) * ((Math.PI * 2) / steps);
          g.rotate(rot);
          g.drawImage(spr, -Math.floor(spr.width / 2), -Math.floor(spr.height / 2));
          g.restore();
        }
      }

      for (const sh of shots) {
        rect(g, sh.x - 0.5, sh.y - 2, 1, 4, '#ffffff');
        rect(g, sh.x - 0.5, sh.y + 1, 1, 1, '#fde047');
      }

      if (playerDead <= 0 && gameOverT <= 0) {
        if (invuln <= 0 || Math.floor(invuln / 4) % 2) {
          g.drawImage(shipSprite, Math.round(px - 6), PLAYER_Y - 5);
        }
        if (!missile) rect(g, px, PLAYER_Y - 7, 1, 3, '#fde047');
      }
      if (missile) {
        rect(g, missile.x, missile.y, 1, 5, '#fde047');
        rect(g, missile.x, missile.y, 1, 1, '#ffffff');
      }

      for (const p of parts) rect(g, p.x, p.y, p.life > 25 ? 2 : 1, p.life > 25 ? 2 : 1, p.color);
      for (const p of popups) text(g, p.text, p.x, p.y - 4, { color: '#22d3ee', align: 'center' });
      g.restore();

      // HUD
      text(g, '1UP', 24, 2, { color: Math.floor(time / 30) % 2 ? '#ef4444' : '#fca5a5' });
      text(g, String(s.score).padStart(6, '0'), 16, 11 - 1, { color: '#ffffff' });
      text(g, 'HI-SCORE', 160, 2, { color: '#ef4444', align: 'center' });
      text(g, String(Math.max(host.highScore, s.score)).padStart(6, '0'), 160, 10, { color: '#ffffff', align: 'center' });
      for (let i = 0; i < Math.min(s.lives - (playerDead > 0 ? 0 : 1), 6); i++) {
        g.drawImage(shipSprite, 4 + i * 15, H - 12);
      }
      for (let i = 0; i < Math.min(s.wave, 10); i++) {
        const x = W - 8 - i * 7;
        rect(g, x, H - 12, 1, 10, '#e5e7eb');
        rect(g, x + 1, H - 12, 4, 4, i % 5 === 4 ? '#facc15' : '#ef4444');
      }

      if (banner > 0) {
        const col = bannerText === 'WAVE CLEAR' ? (Math.floor(time / 6) % 2 ? '#fde047' : '#ffffff') : '#22d3ee';
        text(g, bannerText, 160, 130, { color: col, align: 'center', shadow: '#000' });
        if (bannerText.startsWith('WAVE ') && bannerText !== 'WAVE CLEAR') text(g, 'GET READY', 160, 144, { color: '#fde047', align: 'center', shadow: '#000' });
      }
      if (gameOverT > 0) text(g, 'GAME OVER', 160, 130, { color: '#ef4444', align: 'center', shadow: '#000' });
      void respawnWait;
    },

    save: () => (over || gameOverT > 0 || s.lives <= 0 ? undefined : s),
  } satisfies Game;
};

export default createStarSwarm;
