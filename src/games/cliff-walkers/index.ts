import type { Game, GameFactory } from '../../shared/types';
import { bevel, inRect, rect, strokeRect, text } from '../../shared/draw';
import { clamp } from '../../shared/util';
import { LEVELS, LH, type LevelDef } from './levels';
import { Terrain, hash } from './terrain';

const VW = 320;
const HUD_Y = LH;
const FUSE = 100;
const SAFE_FALL = 60;
const SKILL_NAMES = ['CLIMBER', 'FLOATER', 'BOMBER', 'BLOCKER', 'BUILDER', 'BASHER', 'MINER', 'DIGGER'];
const MINI_X = 242, MINI_Y = 189, MINI_W = 76, MINI_H = 49;

type St = 'fall' | 'walk' | 'climb' | 'block' | 'build' | 'shrug' | 'bash' | 'mine' | 'dig' | 'splat' | 'exit' | 'dead';
type Mode = 'select' | 'intro' | 'play' | 'result';

interface Walker {
  x: number; y: number; dir: number; st: St; t: number; fallen: number;
  climber: boolean; floater: boolean; fuse: number; bricks: number; anim: number;
}

interface Play {
  lvl: number; walkers: Walker[]; released: number; saved: number; rr: number; skills: number[];
  time: number; camX: number; nuke: boolean; sel: number; paused: boolean; hatchT: number;
  relTimer: number; fast: boolean;
}

interface SaveData { v: 1; total: number; play: Play; mask: string }
interface Progress { unlocked: number; best: number[] }
interface Particle { x: number; y: number; vx: number; vy: number; life: number; c: string }

const GROUND: St[] = ['walk', 'build', 'shrug', 'bash', 'mine', 'dig'];
const DIGITS = ['111101101101111', '010110010010111', '111001111100111', '111001111001111', '101101111001001',
  '111100111001111', '111100111101111', '111001001001001', '111101111101111', '111101111001111'];

function mini(g: CanvasRenderingContext2D, n: number, x: number, y: number, c: string): void {
  const s = String(n);
  g.fillStyle = c;
  for (let k = 0; k < s.length; k++) {
    const d = DIGITS[s.charCodeAt(k) - 48];
    if (!d) continue;
    for (let i = 0; i < 15; i++) if (d[i] === '1') g.fillRect(x + k * 4 + (i % 3), y + ((i / 3) | 0), 1, 1);
  }
}

const HAIR = '#3ce03c', SKIN = '#f4c8a0', BODY = '#4a5cff';

function drawWalker(g: CanvasRenderingContext2D, w: Walker, sx: number, sy: number): void {
  const d = w.dir;
  const p = (fx: number, fy: number, ww: number, hh: number, c: string): void => {
    g.fillStyle = c;
    g.fillRect(d > 0 ? sx + fx : sx - fx - ww + 1, sy + fy, ww, hh);
  };
  const f = w.anim;
  const head = (dy = 0, nose = true): void => {
    p(-1, -8 + dy, 2, 2, SKIN);
    if (nose) p(1, -8 + dy, 1, 1, SKIN);
    p(-1, -10 + dy, 2, 2, HAIR);
    p(-2, -9 + dy, 1, 2, HAIR);
  };
  switch (w.st) {
    case 'walk': case 'exit': {
      if (w.st === 'exit' && w.t > 6) { head(4, false); p(-2, -14 + (w.t & 1), 1, 3, SKIN); p(1, -14 + (w.t & 1), 1, 3, SKIN); return; }
      const ph = f & 7;
      const a = [0, 1, 2, 1, 0, -1, -1, 0][ph];
      p(-1 + a, -2, 1, 3, BODY);
      p(0 - a, -2, 1, 3, BODY);
      p(-1, -6, 2, 4, BODY);
      head();
      if (w.st === 'exit') { p(-2, -11, 1, 3, SKIN); p(1, -11, 1, 3, SKIN); }
      else p(a > 0 ? 1 : -2, -5, 1, 2, SKIN);
      return;
    }
    case 'fall': {
      const open = w.floater && w.fallen > 16;
      p(-1, -2, 1, 3, BODY); p(0, -2, 1, 3, BODY);
      p(-1, -6, 2, 4, BODY);
      head(0, true);
      if (open) {
        const sw = (f >> 2) & 1;
        p(-2, -12, 1, 4, SKIN); p(1, -12, 1, 4, SKIN);
        p(0, -14, 1, 3, '#d0d0d0');
        p(-4 + sw, -15, 9, 1, '#f8f8f8');
        p(-3 + sw, -16, 7, 1, '#f04040');
        p(-1 + sw, -17, 3, 1, '#f8f8f8');
        p(-4 + sw, -14, 1, 1, '#f04040'); p(4 + sw, -14, 1, 1, '#f04040');
      } else {
        p(-2, -11 + (f & 1), 1, 3, SKIN);
        p(1, -11 + ((f + 1) & 1), 1, 3, SKIN);
      }
      return;
    }
    case 'climb': {
      const k = f & 3;
      p(0, -2 - (k < 2 ? 1 : 0), 1, 2, BODY); p(-1, -2 - (k < 2 ? 0 : 1), 1, 2, BODY);
      p(-1, -7, 2, 5, BODY);
      head(-1, false);
      p(1, -12 + (k < 2 ? 0 : 1), 1, 3, SKIN);
      return;
    }
    case 'block': {
      const b = (f >> 2) & 1;
      p(-2, -2, 1, 3, BODY); p(1, -2, 1, 3, BODY);
      p(-1, -6, 2, 4, BODY);
      g.fillStyle = SKIN; g.fillRect(sx - 1, sy - 8, 2, 2);
      g.fillStyle = HAIR; g.fillRect(sx - 1, sy - 10, 2, 2);
      g.fillStyle = SKIN;
      g.fillRect(sx - 4, sy - 6 - b, 3, 1); g.fillRect(sx + 1, sy - 6 - b, 3, 1);
      return;
    }
    case 'build': case 'shrug': {
      p(-1, -2, 1, 3, BODY); p(0, -2, 1, 3, BODY);
      p(-1, -6, 2, 4, BODY);
      head();
      if (w.st === 'shrug') { p(-3, -9 + (f & 1), 1, 3, SKIN); p(2, -9 + (f & 1), 1, 3, SKIN); }
      else {
        const k = w.t & 3;
        if (k < 2) { p(1, -5, 2, 1, SKIN); p(3, -5, 3, 1, '#e8c890'); } else p(1, -3, 2, 1, SKIN);
      }
      return;
    }
    case 'bash': {
      const k = (w.t >> 1) & 3;
      p(-1, -2, 1, 3, BODY); p(1, -2, 1, 3, BODY);
      p(-1, -6, 2, 4, BODY);
      head();
      const arm = [[1, -9, 1, 3], [2, -7, 2, 1], [2, -5, 3, 1], [1, -4, 2, 1]][k];
      p(arm[0], arm[1], arm[2], arm[3], SKIN);
      return;
    }
    case 'mine': {
      const up = ((w.t / 3) | 0) & 1;
      p(-1, -2, 1, 3, BODY); p(0, -2, 1, 3, BODY);
      p(-1, -6, 2, 4, BODY);
      head();
      if (up) { p(1, -11, 1, 5, '#a06830'); p(0, -12, 4, 1, '#d8d8e0'); }
      else { p(1, -5, 4, 1, '#a06830'); p(5, -6, 1, 4, '#d8d8e0'); }
      return;
    }
    case 'dig': {
      const k = f & 1;
      p(-2, -2, 1, 3, BODY); p(1, -2, 1, 3, BODY);
      p(-1, -6 + k, 2, 4, BODY);
      head(k);
      p(-2, -4 + k, 1, 3, SKIN); p(1, -4 + (1 - k), 1, 3, SKIN);
      return;
    }
    case 'splat': {
      const s = Math.min(w.t, 6);
      g.fillStyle = BODY; g.fillRect(sx - 2 - (s >> 1), sy - 1, 5 + s, 2);
      g.fillStyle = SKIN; g.fillRect(sx - 1 - (s >> 2), sy - 2, 3 + (s >> 1), 1);
      g.fillStyle = HAIR; g.fillRect(sx - 3 - (s >> 1), sy, 2, 1); g.fillRect(sx + 2 + (s >> 1), sy, 2, 1);
      return;
    }
    default: return;
  }
}

function drawSkillIcon(g: CanvasRenderingContext2D, i: number, cx: number, cy: number, f: number): void {
  const w: Walker = { x: 0, y: 0, dir: 1, st: 'walk', t: f, fallen: 0, climber: false, floater: false, fuse: 0, bricks: 0, anim: f };
  switch (i) {
    case 0: w.st = 'climb'; rect(g, cx + 2, cy - 14, 3, 15, '#887766'); break;
    case 1: w.st = 'fall'; w.floater = true; w.fallen = 20; break;
    case 2: mini(g, 5, cx - 1, cy - 18, '#fff'); break;
    case 3: w.st = 'block'; break;
    case 4: w.st = 'build'; rect(g, cx - 4, cy + 1, 6, 1, '#e8c890'); rect(g, cx - 6, cy + 2, 6, 1, '#e8c890'); break;
    case 5: w.st = 'bash'; rect(g, cx + 4, cy - 9, 3, 10, '#996633'); break;
    case 6: w.st = 'mine'; break;
    case 7: w.st = 'dig'; rect(g, cx - 5, cy + 1, 11, 1, '#996633'); break;
  }
  drawWalker(g, w, cx, cy);
}

const createCliffWalkers: GameFactory = (host, saved) => {
  const { input, sfx } = host;
  let mode: Mode = 'select';
  let unlocked = 0;
  let best: number[] = LEVELS.map(() => -1);
  let total = 0;
  let selIdx = 0;
  let introIdx = 0;
  let ps: Play | null = null;
  let T: Terrain | null = null;
  let frame = 0;
  let sub = 0;
  let particles: Particle[] = [];
  let nukeArm = 0;
  let msg = '';
  let msgT = 0;
  let hover: Walker | null = null;
  let result: { pct: number; ok: boolean; saved: number; last: boolean } | null = null;
  let finished = false;
  let introTerrain: Terrain | null = null;
  let lastMx = -1, lastMy = -1;

  host.store.get<Progress>('progress').then((p) => {
    if (!p) return;
    unlocked = Math.max(unlocked, Math.min(LEVELS.length - 1, p.unlocked | 0));
    if (Array.isArray(p.best)) best = LEVELS.map((_, i) => Math.max(best[i], typeof p.best[i] === 'number' ? p.best[i] : -1));
    selIdx = Math.min(unlocked, selIdx);
  }).catch(() => undefined);

  const saveProgress = (): void => { host.store.set('progress', { unlocked, best }).catch(() => undefined); };

  const def = (): LevelDef => LEVELS[ps ? ps.lvl : 0];

  function newPlay(lvl: number): Play {
    const d = LEVELS[lvl];
    return {
      lvl, walkers: [], released: 0, saved: 0, rr: d.rr, skills: d.skills.slice(), time: d.time * 60,
      camX: clamp(d.hatch[0] - VW / 2, 0, d.w - VW), nuke: false, sel: d.skills.findIndex((n) => n > 0),
      paused: false, hatchT: 0, relTimer: 0, fast: false,
    };
  }

  function startLevel(lvl: number): void {
    ps = newPlay(lvl);
    if (ps.sel < 0) ps.sel = 0;
    T = new Terrain(LEVELS[lvl], lvl * 31 + 5);
    particles = [];
    mode = 'play';
    nukeArm = 0;
    msg = '';
    sfx.tone(220, 0.15, 'square', 0.15, 440);
    host.requestSave();
  }

  function openIntro(lvl: number): void {
    introIdx = lvl;
    introTerrain = new Terrain(LEVELS[lvl], lvl * 31 + 5);
    introTerrain.flush();
    mode = 'intro';
    sfx.select();
  }

  // ---- restore ----
  if (saved && typeof saved === 'object' && (saved as SaveData).v === 1) {
    const sd = saved as SaveData;
    const lv = sd.play && LEVELS[sd.play.lvl];
    if (lv) {
      ps = sd.play;
      T = new Terrain(lv, sd.play.lvl * 31 + 5);
      T.decode(sd.mask);
      total = sd.total | 0;
      mode = 'play';
      ps.paused = true;
      selIdx = ps.lvl;
      unlocked = Math.max(unlocked, ps.lvl);
    }
  }

  const releaseTicks = (rr: number): number => Math.round(20 * ((100 - rr) / 30 + 0.25));
  const alive = (w: Walker): boolean => w.st !== 'dead';

  function say(s: string, t = 120): void { msg = s; msgT = t; }

  function burst(x: number, y: number, n: number, colors: string[]): void {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, s = 0.5 + Math.random() * 2.2;
      particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 1.2, life: 40 + Math.random() * 30, c: colors[i % colors.length] });
    }
  }

  // ---- walker logic ----
  function atExit(w: Walker): boolean {
    const [ex, ey] = def().exit;
    return Math.abs(w.x - ex) <= 2 && w.y >= ey - 5 && w.y <= ey + 3;
  }

  function startFall(w: Walker): void { w.st = 'fall'; w.fallen = 0; w.t = 0; }

  function supported(w: Walker): boolean {
    const t = T!;
    for (let d = 1; d <= 3; d++) if (t.solid(w.x, w.y + d)) { w.y += d - 1; return true; }
    return false;
  }

  function blockerAhead(w: Walker, nx: number): boolean {
    for (const b of ps!.walkers) {
      if (b === w || b.st !== 'block') continue;
      if (Math.abs(w.y - b.y) > 8) continue;
      if (Math.abs(nx - b.x) <= 4 && (Math.sign(b.x - nx) === w.dir || nx === b.x) && Math.abs(w.x - b.x) <= 5) return true;
    }
    return false;
  }

  function walk(w: Walker): void {
    const t = T!;
    const nx = w.x + w.dir;
    if (blockerAhead(w, nx)) { w.dir = -w.dir; return; }
    w.x = nx;
    w.anim++;
    if (t.solid(w.x, w.y)) {
      let h = 1;
      while (h <= 6 && t.solid(w.x, w.y - h)) h++;
      if (h <= 6) w.y -= h;
      else {
        w.x -= w.dir;
        if (w.climber) { w.st = 'climb'; w.t = 0; } else w.dir = -w.dir;
        return;
      }
    } else {
      let d = 0;
      while (d < 4 && !t.solid(w.x, w.y + 1 + d)) d++;
      if (d === 4) { startFall(w); return; }
      w.y += d;
    }
    if (atExit(w)) { w.st = 'exit'; w.t = 0; }
  }

  function explode(w: Walker): void {
    const t = T!;
    const cy = w.y - 3;
    for (let dy = -9; dy <= 9; dy++) for (let dx = -9; dx <= 9; dx++) if (dx * dx + dy * dy <= 82) t.clear(w.x + dx, cy + dy);
    burst(w.x, cy, 30, ['#ff4', '#f84', '#fff', HAIR, BODY, SKIN]);
    sfx.boom();
    w.st = 'dead';
  }

  function stepWalker(w: Walker): void {
    const t = T!;
    if (w.fuse > 0 && w.st !== 'exit' && w.st !== 'splat') {
      w.fuse--;
      if (w.fuse === 0) { explode(w); return; }
    }
    w.t++;
    switch (w.st) {
      case 'walk': walk(w); break;
      case 'fall': {
        w.anim++;
        const slow = w.floater && w.fallen > 16;
        const sp = slow ? 1 : 3;
        for (let i = 0; i < sp; i++) {
          if (t.solid(w.x, w.y + 1)) {
            if (w.fallen > SAFE_FALL && !slow) { w.st = 'splat'; w.t = 0; sfx.noise(0.12, 0.25, 900); }
            else { w.st = 'walk'; if (atExit(w)) { w.st = 'exit'; w.t = 0; } }
            return;
          }
          w.y++; w.fallen++;
          if (w.y > LH + 12) { w.st = 'dead'; return; }
        }
        break;
      }
      case 'climb': {
        w.anim++;
        if (!t.solid(w.x + w.dir, w.y)) { w.x += w.dir; w.st = 'walk'; break; }
        if (t.solid(w.x, w.y - 11) || w.y < 12) { w.dir = -w.dir; w.x += w.dir; startFall(w); break; }
        if (w.t % 2 === 0) w.y--;
        break;
      }
      case 'block':
        w.anim++;
        if (!t.solid(w.x, w.y + 1) && !supported(w)) startFall(w);
        break;
      case 'build': {
        if (!t.solid(w.x, w.y + 1) && !supported(w)) { startFall(w); break; }
        if (w.t % 4 !== 0) break;
        for (let k = -1; k <= 4; k++) t.brick(w.x + k * w.dir, w.y);
        w.bricks--;
        if (w.bricks <= 2) sfx.tone(700 + w.bricks * 120, 0.05, 'square', 0.12);
        else sfx.tone(300, 0.02, 'square', 0.05);
        const d = w.dir;
        if (t.solid(w.x + d, w.y - 1) || t.solid(w.x + 2 * d, w.y - 1) || t.solid(w.x + 2 * d, w.y - 9)) {
          w.st = 'walk'; w.dir = -d; break;
        }
        w.x += 2 * d; w.y -= 1;
        if (w.bricks <= 0) { w.st = 'shrug'; w.t = 0; }
        break;
      }
      case 'shrug':
        w.anim++;
        if (w.t > 12) w.st = 'walk';
        break;
      case 'bash': {
        if (w.t % 2 !== 0) break;
        const d = w.dir;
        for (let cx = 1; cx <= 4; cx++) for (let ry = 0; ry <= 9; ry++) {
          if (t.steel(w.x + d * cx, w.y - ry)) { w.st = 'walk'; sfx.tone(140, 0.08, 'square', 0.15); return; }
        }
        let any = false;
        for (let cx = 1; cx <= 12 && !any; cx++) for (let ry = 0; ry <= 9; ry++) if (t.dirt(w.x + d * cx, w.y - ry)) { any = true; break; }
        if (!any) { w.st = 'walk'; break; }
        for (let cx = 1; cx <= 5; cx++) for (let ry = 0; ry <= 9; ry++) {
          if (cx === 5 && (ry === 0 || ry === 9)) continue;
          t.clear(w.x + d * cx, w.y - ry);
        }
        if (w.t % 8 === 0) sfx.noise(0.03, 0.05, 500);
        w.x += d;
        if (!t.solid(w.x, w.y + 1) && !supported(w)) startFall(w);
        break;
      }
      case 'mine': {
        if (w.t % 3 !== 0) break;
        const d = w.dir;
        for (let cx = 0; cx <= 4; cx++) for (let ry = -1; ry <= 9; ry++) {
          if (t.steel(w.x + d * cx, w.y - ry)) { w.st = 'walk'; sfx.tone(140, 0.08, 'square', 0.15); return; }
        }
        for (let cx = 0; cx <= 4; cx++) for (let ry = -1; ry <= 9; ry++) {
          if (cx === 4 && (ry === 9 || ry === -1)) continue;
          t.clear(w.x + d * cx, w.y - ry);
        }
        if (w.t % 6 === 0) sfx.noise(0.03, 0.05, 700);
        w.x += d; w.y += 1;
        if (!t.solid(w.x, w.y + 1)) {
          if (!supported(w)) startFall(w);
        }
        break;
      }
      case 'dig': {
        if (w.t % 2 !== 0) break;
        w.anim++;
        const row = w.y + 1;
        for (let cx = -4; cx <= 4; cx++) if (t.steel(w.x + cx, row) && Math.abs(cx) <= 3) { w.st = 'walk'; sfx.tone(140, 0.08, 'square', 0.15); return; }
        let any = false;
        for (let cx = -4; cx <= 4; cx++) if (t.clear(w.x + cx, row)) any = true;
        if (!any) { startFall(w); break; }
        if (w.t % 6 === 0) sfx.noise(0.02, 0.05, 400);
        w.y += 1;
        if (!t.solid(w.x, w.y + 1)) startFall(w);
        break;
      }
      case 'splat':
        if (w.t > 14) w.st = 'dead';
        break;
      case 'exit':
        if (w.t === 1) sfx.tone(880, 0.08, 'triangle', 0.15, 1320);
        if (w.t > 12) { w.st = 'dead'; ps!.saved++; }
        break;
      default: break;
    }
  }

  function canAssign(w: Walker, s: number): boolean {
    if (w.st === 'splat' || w.st === 'exit' || w.st === 'dead') return false;
    const ground = GROUND.includes(w.st);
    switch (s) {
      case 0: return !w.climber;
      case 1: return !w.floater;
      case 2: return w.fuse === 0;
      case 3: return ground;
      case 4: return ground;
      case 5: return ground && w.st !== 'bash';
      case 6: return ground && w.st !== 'mine';
      case 7: return ground && w.st !== 'dig';
    }
    return false;
  }

  function assign(w: Walker, s: number): void {
    const p = ps!;
    p.skills[s]--;
    sfx.select();
    switch (s) {
      case 0: w.climber = true; break;
      case 1: w.floater = true; break;
      case 2: w.fuse = FUSE; break;
      case 3: w.st = 'block'; w.t = 0; break;
      case 4: w.st = 'build'; w.bricks = 12; w.t = 0; break;
      case 5: w.st = 'bash'; w.t = 0; break;
      case 6: w.st = 'mine'; w.t = 0; break;
      case 7: w.st = 'dig'; w.t = 0; break;
    }
  }

  function endLevel(): void {
    const p = ps!;
    const d = def();
    const pct = Math.floor((p.saved * 100) / d.count);
    const ok = pct >= d.need;
    const last = p.lvl === LEVELS.length - 1;
    best[p.lvl] = Math.max(best[p.lvl], pct);
    if (ok) {
      total += p.saved;
      if (!last) unlocked = Math.max(unlocked, p.lvl + 1);
      sfx.win();
    } else sfx.lose();
    saveProgress();
    result = { pct, ok, saved: p.saved, last };
    mode = 'result';
    host.requestSave();
  }

  function tick(): void {
    const p = ps!;
    const d = def();
    p.hatchT++;
    if (!p.nuke && p.released < d.count && p.hatchT >= 25) {
      if (--p.relTimer <= 0) {
        p.walkers.push({ x: d.hatch[0], y: d.hatch[1] + 4, dir: 1, st: 'fall', t: 0, fallen: 0, climber: false, floater: false, fuse: 0, bricks: 0, anim: 0 });
        p.released++;
        p.relTimer = releaseTicks(p.rr);
      }
    }
    if (p.hatchT === 1) sfx.tone(160, 0.3, 'sawtooth', 0.08, 90);
    for (const w of p.walkers) if (alive(w)) stepWalker(w);
    p.walkers = p.walkers.filter(alive);
    if (p.nuke) {
      const w = p.walkers.find((x) => x.fuse === 0 && x.st !== 'exit' && x.st !== 'splat');
      if (w) w.fuse = FUSE;
    }
    p.time -= 1 / 20;
    if (p.time <= 0) { p.time = 0; endLevel(); return; }
    if ((p.released >= d.count || p.nuke) && p.walkers.length === 0) endLevel();
  }

  // ---- input helpers ----
  function findHover(mx: number, my: number): Walker | null {
    const p = ps!;
    let bestW: Walker | null = null, bestScore = 1e9;
    for (const w of p.walkers) {
      const sx = w.x - p.camX;
      if (Math.abs(mx - sx) > 4 || my < w.y - 12 || my > w.y + 2) continue;
      const sc = Math.abs(mx - sx) + Math.abs(my - (w.y - 5)) * 0.5 - (canAssign(w, p.sel) && p.skills[p.sel] > 0 ? 100 : 0);
      if (sc < bestScore) { bestScore = sc; bestW = w; }
    }
    return bestW;
  }

  function changeRR(delta: number): void {
    const p = ps!;
    const nv = clamp(p.rr + delta, def().rr, 99);
    if (nv !== p.rr) { p.rr = nv; sfx.tone(300 + nv * 6, 0.02, 'square', 0.06); }
  }

  function doNuke(): void {
    const p = ps!;
    if (p.nuke) return;
    if (nukeArm > 0) { p.nuke = true; nukeArm = 0; say('NUKE!', 90); sfx.tone(600, 0.6, 'sawtooth', 0.15, 80); }
    else { nukeArm = 60; say('PRESS NUKE AGAIN TO CONFIRM', 60); sfx.blip(); }
  }

  function updatePlay(): void {
    const p = ps!;
    const d = def();
    const m = input.mouse;
    if (input.pressed('Space')) { p.paused = !p.paused; sfx.blip(); }
    if (input.pressed('KeyF')) { p.fast = !p.fast; sfx.blip(); }
    for (let i = 0; i < 8; i++) if (input.pressed(`Digit${i + 1}`)) { p.sel = i; sfx.blip(); }
    const plus = input.down('Equal') || input.down('NumpadAdd');
    const minus = input.down('Minus') || input.down('NumpadSubtract');
    if (plus && (input.pressed('Equal') || input.pressed('NumpadAdd') || frame % 3 === 0)) changeRR(1);
    if (minus && (input.pressed('Minus') || input.pressed('NumpadSubtract') || frame % 3 === 0)) changeRR(-1);
    if (input.pressed('KeyN')) doNuke();
    if (nukeArm > 0) nukeArm--;
    if (msgT > 0) msgT--;

    let scroll = 0;
    if (input.down('ArrowLeft') || input.down('KeyA')) scroll -= 3;
    if (input.down('ArrowRight') || input.down('KeyD')) scroll += 3;
    if (m.inside && m.y < HUD_Y) { if (m.x < 6) scroll -= 3; else if (m.x > VW - 7) scroll += 3; }
    if (input.wheel) scroll += Math.sign(input.wheel) * 12;
    p.camX = clamp(p.camX + scroll, 0, d.w - VW);

    hover = m.inside && m.y < HUD_Y ? findHover(m.x, m.y) : null;

    if (input.clicked()) {
      if (m.y < HUD_Y) {
        if (hover && p.skills[p.sel] > 0 && canAssign(hover, p.sel)) assign(hover, p.sel);
      } else if (m.y >= 189) {
        const b = Math.floor(m.x / 20);
        if (m.x < 240) {
          if (b === 0) changeRR(-1);
          else if (b === 1) changeRR(1);
          else if (b >= 2 && b <= 9) { p.sel = b - 2; sfx.blip(); }
          else if (b === 10) { p.paused = !p.paused; sfx.blip(); }
          else if (b === 11) doNuke();
        }
      }
    }
    if (m.down && m.y >= 189 && m.x < 40 && frame % 4 === 0 && !input.clicked()) changeRR(m.x < 20 ? -1 : 1);
    if (m.down && inRect(m.x, m.y, MINI_X, MINI_Y, MINI_W, MINI_H)) {
      const sc = MINI_W / d.w;
      p.camX = clamp(Math.round((m.x - MINI_X) / sc - VW / 2), 0, d.w - VW);
    }

    if (!p.paused) {
      sub += p.fast ? 3 : 1;
      while (sub >= 3 && mode === 'play') { sub -= 3; tick(); }
    }
    const out = p.walkers.length;
    host.setStatus(`Level ${p.lvl + 1}: ${d.name}   Out ${out}   In ${Math.floor((p.saved * 100) / d.count)}% / ${d.need}%   Rescued total ${total}`);
  }

  function selectInput(): void {
    const m = input.mouse;
    if (input.pressed('ArrowRight')) selIdx = Math.min(LEVELS.length - 1, selIdx + 1);
    if (input.pressed('ArrowLeft')) selIdx = Math.max(0, selIdx - 1);
    if (input.pressed('ArrowDown')) selIdx = Math.min(LEVELS.length - 1, selIdx + 4);
    if (input.pressed('ArrowUp')) selIdx = Math.max(0, selIdx - 4);
    const moved = m.x !== lastMx || m.y !== lastMy;
    lastMx = m.x; lastMy = m.y;
    for (let i = 0; i < LEVELS.length; i++) {
      const [x, y] = tilePos(i);
      if (inRect(m.x, m.y, x, y, 72, 56)) {
        if (m.inside && (moved || input.clicked())) selIdx = i;
        if (input.clicked() && i <= unlocked) openIntro(i);
      }
    }
    if ((input.pressed('Enter') || input.pressed('Space')) && selIdx <= unlocked) openIntro(selIdx);
    host.setStatus(`Choose a level   Unlocked ${unlocked + 1}/${LEVELS.length}   Rescued this session ${total}`);
  }

  const tilePos = (i: number): [number, number] => [12 + (i % 4) * 76, 64 + Math.floor(i / 4) * 64];

  return {
    update() {
      frame++;
      for (const pt of particles) { pt.x += pt.vx; pt.y += pt.vy; pt.vy += 0.08; pt.life--; }
      particles = particles.filter((pt) => pt.life > 0);
      if (finished) return;
      if (mode === 'select') selectInput();
      else if (mode === 'intro') {
        if (input.clicked() || input.pressed('Enter') || input.pressed('Space')) startLevel(introIdx);
        else if (input.pressed('Backspace')) mode = 'select';
        host.setStatus(`Level ${introIdx + 1}: ${LEVELS[introIdx].name}   Click to start`);
      } else if (mode === 'play') updatePlay();
      else if (mode === 'result' && result) {
        const m = input.mouse;
        const go = input.clicked() || input.pressed('Enter') || input.pressed('Space');
        const toMenu = input.pressed('Backspace') || (input.clicked() && inRect(m.x, m.y, 40, 156, 240, 16));
        if (toMenu && !result.last) { mode = 'select'; selIdx = Math.min(unlocked, ps ? ps.lvl + (result.ok ? 1 : 0) : 0); }
        else if (go) {
          const lv = ps!.lvl;
          if (result.ok && result.last) {
            finished = true;
            host.gameOver({ score: total, won: true, message: `All ${LEVELS.length} levels cleared! ${total} walkers rescued.` });
          } else if (result.ok) openIntro(lv + 1);
          else openIntro(lv);
        }
      }
    },

    draw(g) {
      g.imageSmoothingEnabled = false;
      if (mode === 'select') return drawSelect(g);
      if (mode === 'intro') return drawIntro(g);
      drawPlay(g);
      if (mode === 'result' && result) drawResult(g);
    },

    save(): SaveData | undefined {
      if (mode !== 'play' || !ps || !T) return undefined;
      return { v: 1, total, play: ps, mask: T.encode() };
    },
  } satisfies Game;

  // ---- drawing ----
  function drawSelect(g: CanvasRenderingContext2D): void {
    const grd = g.createLinearGradient(0, 0, 0, 240);
    grd.addColorStop(0, '#08184a'); grd.addColorStop(1, '#000008');
    g.fillStyle = grd; g.fillRect(0, 0, 320, 240);
    for (let i = 0; i < 40; i++) {
      const x = Math.floor(hash(i, 1, 9) * 320), y = Math.floor(hash(i, 2, 9) * 60);
      rect(g, x, y, 1, 1, (frame + i * 7) % 60 < 50 ? '#aab' : '#334');
    }
    text(g, 'CLIFF WALKERS', 160, 14, { size: 16, align: 'center', color: '#7fd0ff', shadow: '#003' });
    text(g, 'SELECT A LEVEL', 160, 38, { align: 'center', color: '#ffe080' });
    for (let i = 0; i < LEVELS.length; i++) {
      const [x, y] = tilePos(i);
      const locked = i > unlocked;
      const sel = i === selIdx;
      bevel(g, x, y, 72, 56, locked ? '#303040' : sel ? '#3a5ab0' : '#283c78', locked ? '#505060' : '#7090e0', '#101830');
      text(g, `${i + 1}`, x + 6, y + 6, { size: 16, color: locked ? '#666' : '#fff' });
      if (locked) {
        rect(g, x + 46, y + 10, 12, 9, '#888'); strokeRect(g, x + 48, y + 5, 8, 7, '#888');
        rect(g, x + 51, y + 13, 2, 3, '#333');
      } else {
        const b = best[i];
        text(g, b >= 0 ? `${b}%` : '--', x + 66, y + 10, { align: 'right', color: b >= LEVELS[i].need ? '#8f8' : '#ccc' });
        const ww: Walker = { x: 0, y: 0, dir: 1, st: 'walk', t: 0, fallen: 0, climber: false, floater: false, fuse: 0, bricks: 0, anim: sel ? frame >> 2 : 0 };
        drawWalker(g, ww, x + 60, y + 50);
      }
      const nm = LEVELS[i].name.toUpperCase().split(' ');
      nm.slice(0, 3).forEach((s, k) => text(g, s, x + 4, y + 26 + k * 9, { color: locked ? '#555' : '#dde' }));
      if (sel) strokeRect(g, x - 2, y - 2, 76, 60, frame % 30 < 20 ? '#fff' : '#88a');
    }
    text(g, 'CLICK OR ENTER TO PLAY', 160, 200, { align: 'center', color: '#9ab' });
    text(g, `RESCUED THIS SESSION: ${total}`, 160, 216, { align: 'center', color: '#8f8' });
  }

  function drawIntro(g: CanvasRenderingContext2D): void {
    const d = LEVELS[introIdx];
    rect(g, 0, 0, 320, 240, '#000814');
    text(g, `LEVEL ${introIdx + 1}`, 160, 8, { align: 'center', color: '#ffe080' });
    text(g, d.name.toUpperCase(), 160, 20, { size: 16, align: 'center', color: '#7fd0ff' });
    const t = introTerrain;
    if (t) {
      const sc = Math.min(300 / d.w, 96 / LH);
      const w = Math.round(d.w * sc), h = Math.round(LH * sc);
      const x0 = 160 - (w >> 1);
      rect(g, x0 - 1, 41, w + 2, h + 2, '#334');
      rect(g, x0, 42, w, h, t.pal.bg);
      g.drawImage(t.cv, 0, 0, d.w, LH, x0, 42, w, h);
      rect(g, x0 + d.hatch[0] * sc - 3, 42 + (d.hatch[1] - 6) * sc, 6, 3, '#c84');
      rect(g, x0 + d.exit[0] * sc - 2, 42 + (d.exit[1] - 8) * sc, 4, 8 * sc, frame % 20 < 10 ? '#ff4' : '#f80');
    }
    const y = 146;
    text(g, `${d.count} WALKERS  SAVE ${d.need}%  RATE ${d.rr}  ${d.time} MIN`, 160, y, { align: 'center', color: '#fff' });
    const sk = d.skills.map((n, i) => (n ? `${SKILL_NAMES[i]} ${n}` : '')).filter(Boolean);
    for (let i = 0; i < sk.length; i += 3) text(g, sk.slice(i, i + 3).join('  '), 160, y + 14 + (i / 3) * 10, { align: 'center', color: '#8f8' });
    const words = d.hint.split(' ');
    const lines: string[] = [];
    let cur = '';
    for (const wd of words) { if ((cur + ' ' + wd).trim().length > 38) { lines.push(cur); cur = wd; } else cur = (cur + ' ' + wd).trim(); }
    if (cur) lines.push(cur);
    lines.forEach((l, i) => text(g, l, 160, 194 + i * 10, { align: 'center', color: '#fc8' }));
    if (frame % 60 < 40) text(g, 'CLICK TO START', 160, 228, { align: 'center', color: '#fff' });
  }

  function drawPlay(g: CanvasRenderingContext2D): void {
    const p = ps!, t = T!, d = def();
    const cam = Math.round(p.camX);
    g.fillStyle = t.pal.bg; g.fillRect(0, 0, VW, HUD_Y);
    for (let i = 0; i < 50; i++) {
      const sx = Math.floor(hash(i, 3, p.lvl) * d.w) - cam, sy = Math.floor(hash(i, 4, p.lvl) * 120);
      if (sx >= 0 && sx < VW) rect(g, sx, sy, 1, 1, (frame + i * 13) % 90 < 80 ? '#556' : '#99b');
    }
    t.flush();
    g.drawImage(t.cv, cam, 0, VW, LH, 0, 0, VW, LH);

    // exit
    const [ex, ey] = d.exit;
    const exs = ex - cam;
    if (exs > -20 && exs < VW + 20) {
      rect(g, exs - 9, ey - 19, 18, 20, '#5a4a3a');
      rect(g, exs - 8, ey - 21, 16, 3, '#7a6a52');
      rect(g, exs - 6, ey - 15, 12, 16, '#000');
      rect(g, exs - 5, ey - 17, 10, 2, '#000');
      for (let i = 0; i < 4; i++) rect(g, exs - 9, ey - 17 + i * 5, 3, 1, '#3a2e24');
      for (let i = 0; i < 4; i++) rect(g, exs + 6, ey - 15 + i * 5, 3, 1, '#3a2e24');
      for (const side of [-11, 10]) {
        const fl = (frame >> 2) + side;
        rect(g, exs + side, ey - 14, 2, 6, '#6a4a2a');
        rect(g, exs + side - 1 + (fl & 1), ey - 19, 3, 4, '#f80');
        rect(g, exs + side, ey - 21 + ((fl >> 1) & 1), 2, 3, '#ff4');
      }
      if (frame % 40 < 20) rect(g, exs - 1, ey - 12, 2, 2, '#ff8');
    }
    // hatch
    const [hx, hy] = d.hatch;
    const hxs = hx - cam;
    if (hxs > -20 && hxs < VW + 20) {
      const open = clamp(p.hatchT / 20, 0, 1);
      rect(g, hxs - 12, hy - 12, 24, 9, '#7a5030');
      rect(g, hxs - 12, hy - 12, 24, 1, '#b07848');
      rect(g, hxs - 10, hy - 10, 20, 5, '#4a2c18');
      for (let i = 0; i < 4; i++) rect(g, hxs - 9 + i * 5, hy - 10, 1, 5, '#2a180c');
      rect(g, hxs - 12, hy - 3, 2, 3, '#7a5030'); rect(g, hxs + 10, hy - 3, 2, 3, '#7a5030');
      const dw = Math.round(10 * (1 - open));
      rect(g, hxs - 10, hy - 3, 20, 3, '#000');
      rect(g, hxs - 10, hy - 3, dw, 2, '#a06838');
      rect(g, hxs + 10 - dw, hy - 3, dw, 2, '#a06838');
      if (open >= 1) { rect(g, hxs - 10, hy - 3, 1, 6, '#a06838'); rect(g, hxs + 9, hy - 3, 1, 6, '#a06838'); }
    }

    for (const w of p.walkers) {
      const sx = w.x - cam;
      if (sx < -10 || sx > VW + 10) continue;
      drawWalker(g, w, sx, w.y);
      if (w.fuse > 0) mini(g, Math.ceil(w.fuse / 20), sx - 1, w.y - 18, '#fff');
    }
    for (const pt of particles) rect(g, pt.x - cam, pt.y, 1, 1, pt.c);

    const m = input.mouse;
    if (m.inside && m.y < HUD_Y && mode === 'play') {
      if (hover) {
        const sx = hover.x - cam;
        const c = canAssign(hover, p.sel) && p.skills[p.sel] > 0 ? '#fff' : '#f66';
        strokeRect(g, sx - 6, hover.y - 13, 13, 16, c);
      } else {
        rect(g, m.x - 5, m.y, 3, 1, '#fff'); rect(g, m.x + 3, m.y, 3, 1, '#fff');
        rect(g, m.x, m.y - 5, 1, 3, '#fff'); rect(g, m.x, m.y + 3, 1, 3, '#fff');
      }
    }
    if (p.paused && mode === 'play') {
      rect(g, 110, 70, 100, 20, 'rgba(0,0,0,0.6)');
      text(g, 'PAUSED', 160, 76, { align: 'center', color: '#ff0' });
    }
    if (msgT > 0) text(g, msg, 160, 8, { align: 'center', color: '#ff8', shadow: '#000' });
    if (p.fast) text(g, '>>', 314, 4, { align: 'right', color: '#8f8', shadow: '#000' });
    drawHud(g);
  }

  function drawHud(g: CanvasRenderingContext2D): void {
    const p = ps!, d = def(), t = T!;
    rect(g, 0, HUD_Y, VW, 240 - HUD_Y, '#20203a');
    rect(g, 0, HUD_Y, VW, 1, '#6060a0');
    const hv = hover;
    let left = '';
    if (hv) {
      const nm: Record<string, string> = { walk: 'WALKER', fall: hv.floater && hv.fallen > 16 ? 'FLOATER' : 'FALLER', climb: 'CLIMBER', block: 'BLOCKER', build: 'BUILDER', shrug: 'BUILDER', bash: 'BASHER', mine: 'MINER', dig: 'DIGGER', exit: 'WALKER', splat: 'FALLER', dead: '' };
      const n = p.walkers.filter((w) => w.st === hv.st).length;
      left = `${nm[hv.st]} ${n}`;
      if (hv.climber || hv.floater) left += hv.climber && hv.floater ? ' A' : hv.climber ? ' C' : ' F';
    }
    text(g, left, 3, HUD_Y + 4, { color: '#8f8' });
    const mm = Math.floor(p.time / 60), ss = Math.floor(p.time % 60);
    const pct = Math.floor((p.saved * 100) / d.count);
    text(g, `OUT ${p.walkers.length}`, 120, HUD_Y + 4, { color: '#8f8' });
    text(g, `IN ${pct}%`, 184, HUD_Y + 4, { color: pct >= d.need ? '#8ff' : '#8f8' });
    text(g, `${mm}-${ss < 10 ? '0' : ''}${ss}`, 317, HUD_Y + 4, { align: 'right', color: p.time < 30 && frame % 30 < 15 ? '#f66' : '#8f8' });

    const by = 189, bh = 50;
    for (let i = 0; i < 12; i++) {
      const x = i * 20;
      const isSel = i >= 2 && i <= 9 && p.sel === i - 2;
      const pressed = (i === 10 && p.paused) || (i === 11 && (p.nuke || nukeArm > 0));
      bevel(g, x, by, 20, bh, isSel ? '#6a6ab8' : '#4a4a80', '#9a9ad0', '#181830', pressed);
      if (i === 0 || i === 1) {
        text(g, i === 0 ? `${d.rr}` : `${p.rr}`, x + 10, by + 4, { align: 'center', color: '#fff' });
        text(g, i === 0 ? '-' : '+', x + 10, by + 26, { size: 16, align: 'center', color: '#ffe080' });
      } else if (i <= 9) {
        const n = p.skills[i - 2];
        text(g, n > 0 ? `${n}` : '', x + 10, by + 4, { align: 'center', color: '#fff' });
        drawSkillIcon(g, i - 2, x + 10, by + 40, isSel ? frame >> 3 : 0);
      } else if (i === 10) {
        rect(g, x + 6, by + 22, 3, 12, '#ffe080'); rect(g, x + 11, by + 22, 3, 12, '#ffe080');
      } else {
        rect(g, x + 7, by + 30, 6, 8, '#a88');
        g.fillStyle = '#f84'; g.beginPath(); g.arc(x + 10, by + 26, 7, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#ff4'; g.beginPath(); g.arc(x + 10, by + 26, 4, 0, Math.PI * 2); g.fill();
      }
      if (isSel) strokeRect(g, x + 1, by + 1, 18, bh - 2, '#fff');
    }
    // minimap
    rect(g, MINI_X - 1, MINI_Y - 1, MINI_W + 2, MINI_H + 2, '#000');
    const sc = MINI_W / d.w;
    const mh = Math.round(LH * sc);
    const my0 = MINI_Y + Math.floor((MINI_H - mh) / 2);
    rect(g, MINI_X, my0, MINI_W, mh, t.pal.bg);
    g.drawImage(t.cv, 0, 0, d.w, LH, MINI_X, my0, MINI_W, mh);
    for (const w of p.walkers) rect(g, MINI_X + Math.floor(w.x * sc), my0 + Math.floor((w.y - 4) * sc), 1, 1, '#ff0');
    rect(g, MINI_X + Math.floor(d.exit[0] * sc) - 1, my0 + Math.floor((d.exit[1] - 4) * sc), 2, 2, frame % 20 < 10 ? '#f0f' : '#fff');
    strokeRect(g, MINI_X + Math.floor(p.camX * sc), my0 - 1, Math.ceil(VW * sc), mh + 2, '#fff');
  }

  function drawResult(g: CanvasRenderingContext2D): void {
    const r = result!, d = def();
    rect(g, 30, 30, 260, 150, 'rgba(0,0,16,0.88)');
    strokeRect(g, 30, 30, 260, 150, '#6080e0');
    text(g, r.ok ? (r.last ? 'ALL LEVELS CLEARED!' : 'LEVEL COMPLETE!') : 'NOT ENOUGH SAVED', 160, 42, { align: 'center', color: r.ok ? '#8f8' : '#f88' });
    text(g, `YOU RESCUED ${r.pct}%`, 160, 66, { align: 'center' });
    text(g, `YOU NEEDED  ${d.need}%`, 160, 80, { align: 'center' });
    text(g, `${r.saved} OF ${d.count} WALKERS`, 160, 98, { align: 'center', color: '#ccc' });
    const quip = r.pct >= 100 ? 'SUPERB! EVERY ONE!' : r.ok ? 'WELL DONE.' : r.pct === 0 ? 'THAT WAS A MASSACRE.' : 'SO CLOSE. TRY AGAIN!';
    text(g, quip, 160, 116, { align: 'center', color: '#fc8' });
    text(g, r.ok ? (r.last ? 'CLICK TO FINISH' : 'CLICK: NEXT LEVEL') : 'CLICK: RETRY LEVEL', 160, 144, { align: 'center', color: frame % 40 < 28 ? '#fff' : '#888' });
    if (!r.last) text(g, 'LEVEL SELECT (BACKSPACE)', 160, 160, { align: 'center', color: '#9ab' });
  }
};

export default createCliffWalkers;
