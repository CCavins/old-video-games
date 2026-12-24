import type { Game, GameFactory } from '../../shared/types';
import { bevel, inRect, rect, strokeRect } from '../../shared/draw';
import { clamp, dist, lerp } from '../../shared/util';
import { artImage } from '../../shared/assets';
import { BACKDROPS, drawBackdrop } from './backdrops';
import { CHARS, drawCharacter } from './characters';
import { BALLOON_KINDS, FX, balloonLayout, drawBalloon, drawFx, fxSize, playFx } from './comic';
import { LEN, SH, SW, cloneScene, demoScene, emptyScene, type Actor, type Scene } from './model';
import { LOOPS, Sequencer } from './music';
import { PROPS, drawProp } from './props';

type G = CanvasRenderingContext2D;
type Tool = 'backdrops' | 'props' | 'characters' | 'actions' | 'balloons' | 'sounds' | 'music' | 'eraser';
type SelType = 'prop' | 'actor' | 'balloon' | 'fx';
interface Sel { type: SelType; id: number }
interface Btn {
  x: number; y: number; w: number; h: number;
  label?: string;
  act: () => void;
  down?: boolean;
  disabled?: boolean;
  icon?: (g: G, cx: number, cy: number) => void;
  paint?: (g: G, b: Btn) => void;
}
interface Label { text: string; x: number; y: number; bold?: boolean; color?: string; align?: CanvasTextAlign }
interface Saved { scene: Scene; tool: Tool; time: number }

const W = 640;
const H = 480;
const SX = 86;
const SY = 80;
const STRIP_X = 80;
const STRIP_Y = 22;
const STRIP_W = 556;
const STRIP_H = 54;
const CELL_W = 60;
const CELL_VIS = 8;
const PN_Y = 390;
const TL_Y = 440;
const TX0 = 160;
const TW = 464;
const FACE = '#c0c0c0';
const UI_FONT = 'Tahoma, "MS Sans Serif", Geneva, Verdana, sans-serif';
const CHAR_COLORS = ['#2a5ad0', '#8a929e', '#6a2a9a', '#c09a5a', '#4aa040', '#5a2a6a', '#c8d8ff', '#30a050'];

const TOOLS: { label: string; tool: Tool }[] = [
  { label: 'Backdrops', tool: 'backdrops' }, { label: 'Props', tool: 'props' }, { label: 'Characters', tool: 'characters' },
  { label: 'Actions', tool: 'actions' }, { label: 'Balloons', tool: 'balloons' }, { label: 'Sounds', tool: 'sounds' },
  { label: 'Music', tool: 'music' }, { label: 'Eraser', tool: 'eraser' },
];

function ui(g: G, s: string, x: number, y: number, o: { color?: string; align?: CanvasTextAlign; bold?: boolean; size?: number } = {}): void {
  g.font = `${o.bold ? 'bold ' : ''}${o.size ?? 11}px ${UI_FONT}`;
  g.textAlign = o.align ?? 'left';
  g.textBaseline = 'middle';
  g.fillStyle = o.color ?? '#000';
  g.fillText(s, Math.round(x), Math.round(y));
}

function dashed(g: G, color: string, fn: () => void): void {
  g.save();
  g.setLineDash([4, 3]);
  g.strokeStyle = color;
  g.lineWidth = 1.5;
  g.beginPath();
  fn();
  g.stroke();
  g.restore();
}

// ---------- toolbar icons ----------
const ICONS: Record<string, (g: G, x: number, y: number) => void> = {
  Backdrops: (g, x, y) => { rect(g, x - 9, y - 7, 18, 13, '#7ac0ff'); rect(g, x - 9, y + 1, 18, 5, '#3a9a3a'); rect(g, x + 3, y - 5, 4, 4, '#ffd040'); strokeRect(g, x - 9, y - 7, 18, 13, '#000'); },
  Props: (g, x, y) => { rect(g, x - 7, y - 7, 14, 13, '#c08a4a'); strokeRect(g, x - 7, y - 7, 14, 13, '#5a3a1a'); rect(g, x - 7, y - 1, 14, 1, '#5a3a1a'); },
  Characters: (g, x, y) => { g.fillStyle = '#f0c090'; g.beginPath(); g.arc(x, y - 4, 4, 0, 7); g.fill(); rect(g, x - 4, y, 8, 7, '#2a5ad0'); rect(g, x - 7, y, 3, 2, '#d02a2a'); },
  Actions: (g, x, y) => { g.strokeStyle = '#000'; g.lineWidth = 2; g.beginPath(); g.moveTo(x - 8, y + 4); g.lineTo(x + 6, y - 4); g.stroke(); g.beginPath(); g.moveTo(x + 7, y - 5); g.lineTo(x + 1, y - 5); g.lineTo(x + 5, y + 1); g.fill(); },
  Balloons: (g, x, y) => { g.fillStyle = '#fff'; g.strokeStyle = '#000'; g.lineWidth = 1; g.beginPath(); g.ellipse(x, y - 2, 9, 6, 0, 0, 7); g.fill(); g.stroke(); g.beginPath(); g.moveTo(x - 4, y + 3); g.lineTo(x - 7, y + 8); g.lineTo(x, y + 3); g.fill(); },
  Sounds: (g, x, y) => { g.fillStyle = '#ffe040'; g.beginPath(); for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; const r = i % 2 ? 4 : 9; g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r * 0.8); } g.fill(); g.strokeStyle = '#c01818'; g.stroke(); },
  Music: (g, x, y) => { rect(g, x + 1, y - 8, 2, 12, '#000'); rect(g, x + 1, y - 8, 7, 2, '#000'); g.fillStyle = '#000'; g.beginPath(); g.ellipse(x - 1, y + 4, 3.5, 2.5, -0.4, 0, 7); g.fill(); },
  Eraser: (g, x, y) => { g.save(); g.translate(x, y); g.rotate(-0.5); rect(g, -9, -4, 18, 8, '#ff8ab0'); rect(g, 3, -4, 6, 8, '#4a6ad0'); strokeRect(g, -9, -4, 18, 8, '#000'); g.restore(); },
  Play: (g, x, y) => { g.fillStyle = '#108010'; g.beginPath(); g.moveTo(x - 5, y - 7); g.lineTo(x + 7, y); g.lineTo(x - 5, y + 7); g.fill(); },
  Stop: (g, x, y) => { rect(g, x - 6, y - 6, 12, 12, '#c01010'); },
  Rewind: (g, x, y) => { g.fillStyle = '#000080'; for (const o of [0, 7]) { g.beginPath(); g.moveTo(x + 4 - o, y - 6); g.lineTo(x - 3 - o, y); g.lineTo(x + 4 - o, y + 6); g.fill(); } rect(g, x - 9, y - 6, 2, 12, '#000080'); },
  New: (g, x, y) => { g.fillStyle = '#fff'; g.beginPath(); g.moveTo(x - 6, y - 8); g.lineTo(x + 3, y - 8); g.lineTo(x + 7, y - 4); g.lineTo(x + 7, y + 8); g.lineTo(x - 6, y + 8); g.fill(); g.strokeStyle = '#000'; g.lineWidth = 1; g.stroke(); },
  Files: (g, x, y) => { rect(g, x - 8, y - 8, 16, 16, '#202060'); rect(g, x - 5, y - 8, 10, 6, '#c0c0c0'); rect(g, x - 6, y + 1, 12, 7, '#fff'); },
};

const createSceneStudio: GameFactory = (host, saved) => {
  const { input, sfx } = host;
  const m = input.mouse;
  const sv = saved as Saved | undefined;
  let s: Scene = sv && sv.scene && Array.isArray(sv.scene.actors) ? sv.scene : demoOrEmpty();
  let tool: Tool = sv?.tool ?? 'backdrops';
  let time = clamp(sv?.time ?? 0, 0, LEN);
  let playing = false;
  let prevTime = 0;
  let armed: number | null = null;
  let placeStart: { x: number; y: number } | null = null;
  let selected: Sel | null = null;
  let drag: { sel: Sel; part: 'body' | 'start' | 'end'; lx: number; ly: number } | null = null;
  let editing: number | null = null;
  let page = 0;
  let dialog: '' | 'files' | 'new' = '';
  let slotSel = 0;
  let slots: (Scene | null)[] = [null, null, null, null, null, null];
  let scrubbing = false;
  let previewing = false;
  let toastText = '';
  let toastT = 0;
  let uiT = 0;
  const seq = new Sequencer();
  const bgCache: HTMLCanvasElement[] = [];

  void host.store.get<(Scene | null)[]>('slots').then((v) => {
    if (Array.isArray(v)) slots = [0, 1, 2, 3, 4, 5].map((i) => v[i] ?? null);
  }).catch(() => undefined);

  function demoOrEmpty(): Scene {
    const d = emptyScene();
    d.name = 'My Cartoon';
    return d;
  }

  function toast(t: string): void {
    toastText = t;
    toastT = 2.8;
  }

  const bgPainted: boolean[] = [];
  function bg(i: number): HTMLCanvasElement {
    const painted = !!artImage([
      'scene/backdrops/city-night.webp', 'scene/backdrops/harbor.webp', 'scene/backdrops/sewer.webp',
      'scene/backdrops/villain-lab.webp', 'scene/backdrops/canyon.webp', 'scene/backdrops/space-station.webp',
      'scene/backdrops/forest.webp', 'scene/backdrops/castle.webp',
    ][i] ?? '');
    if (!bgCache[i] || (painted && !bgPainted[i])) {
      const c = bgCache[i] ?? document.createElement('canvas');
      c.width = SW;
      c.height = SH;
      const cg = c.getContext('2d');
      if (cg) drawBackdrop(cg, i);
      bgCache[i] = c;
      bgPainted[i] = painted;
    }
    return bgCache[i];
  }

  // ---------- model helpers ----------
  const newId = (): number => s.nextId++;
  const snap = (t: number): number => Math.round(t * 2) / 2;

  function actorWindow(a: Actor): [number, number] {
    const same = s.actors.filter((b) => b.ch === a.ch).sort((p, q) => p.t0 - q.t0 || p.id - q.id);
    const i = same.indexOf(a);
    return [i === 0 ? -1 : a.t0, i < same.length - 1 ? same[i + 1].t0 : Infinity];
  }

  function actorState(a: Actor, t: number): { x: number; y: number; anim: number; at: number; visible: boolean } {
    const [from, to] = actorWindow(a);
    const visible = t >= from && t < to;
    if (t < a.t0) return { x: a.x1, y: a.y1, anim: 0, at: t, visible };
    if (t > a.t0 + a.dur) return { x: a.x2, y: a.y2, anim: 0, at: t, visible };
    const u = (t - a.t0) / a.dur;
    let y = lerp(a.y1, a.y2, u);
    if (a.anim === 2 && CHARS[a.ch].flies && (a.x1 !== a.x2 || a.y1 !== a.y2)) y -= Math.sin(u * Math.PI) * 24;
    return { x: lerp(a.x1, a.x2, u), y, anim: a.anim, at: t - a.t0, visible };
  }

  function find(sel: Sel | null): { x: number; y: number } | null {
    if (!sel) return null;
    switch (sel.type) {
      case 'prop': return s.props.find((p) => p.id === sel.id) ?? null;
      case 'actor': return null;
      case 'balloon': return s.balloons.find((p) => p.id === sel.id) ?? null;
      case 'fx': return s.fx.find((p) => p.id === sel.id) ?? null;
    }
  }
  const selActor = (): Actor | null => (selected?.type === 'actor' ? s.actors.find((a) => a.id === selected?.id) ?? null : null);

  function remove(sel: Sel): void {
    if (sel.type === 'prop') s.props = s.props.filter((p) => p.id !== sel.id);
    else if (sel.type === 'actor') s.actors = s.actors.filter((p) => p.id !== sel.id);
    else if (sel.type === 'balloon') s.balloons = s.balloons.filter((p) => p.id !== sel.id);
    else s.fx = s.fx.filter((p) => p.id !== sel.id);
    if (selected && selected.type === sel.type && selected.id === sel.id) selected = null;
    if (sel.type === 'balloon' && editing === sel.id) editing = null;
    sfx.tone(300, 0.12, 'square', 0.2, 80);
  }

  const timeVisible = (t0: number, dur: number): boolean => time >= t0 && time < t0 + dur;

  function hitTest(lx: number, ly: number): { sel: Sel; part: 'body' | 'start' | 'end' } | null {
    const sa = selActor();
    if (sa) {
      if (dist(lx, ly, sa.x1, sa.y1) < 7) return { sel: { type: 'actor', id: sa.id }, part: 'start' };
      if (dist(lx, ly, sa.x2, sa.y2) < 7) return { sel: { type: 'actor', id: sa.id }, part: 'end' };
    }
    const fxHit = (ghost: boolean): Sel | null => {
      for (let i = s.fx.length - 1; i >= 0; i--) {
        const f = s.fx[i];
        if (timeVisible(f.t0, f.dur) === ghost) continue;
        const { w, h } = fxSize(f.kind);
        if (inRect(lx, ly, f.x - w / 2, f.y - h / 2, w, h)) return { type: 'fx', id: f.id };
      }
      return null;
    };
    const balHit = (ghost: boolean): Sel | null => {
      for (let i = s.balloons.length - 1; i >= 0; i--) {
        const b = s.balloons[i];
        if (timeVisible(b.t0, b.dur) === ghost && editing !== b.id) continue;
        const { w, h } = balloonLayout(b.text);
        if (inRect(lx, ly, b.x - w / 2 - 6, b.y - h / 2 - 6, w + 12, h + 12)) return { type: 'balloon', id: b.id };
      }
      return null;
    };
    const live = fxHit(false) ?? balHit(false);
    if (live) return { sel: live, part: 'body' };
    const actors = [...s.actors].sort((a, b) => actorState(b, time).y - actorState(a, time).y);
    for (const a of actors) {
      const st = actorState(a, time);
      if (!st.visible && a !== sa) continue;
      const sc = a.s * CHARS[a.ch].scale;
      if (inRect(lx, ly, st.x - 16 * sc, st.y - 74 * sc, 32 * sc, 76 * sc)) return { sel: { type: 'actor', id: a.id }, part: 'body' };
    }
    for (let i = s.props.length - 1; i >= 0; i--) {
      const p = s.props[i];
      const d = PROPS[p.kind];
      if (inRect(lx, ly, p.x - (d.w * p.s) / 2, p.y - d.h * p.s, d.w * p.s, d.h * p.s)) return { sel: { type: 'prop', id: p.id }, part: 'body' };
    }
    if (selected && (selected.type === 'fx' || selected.type === 'balloon')) {
      const ghost = selected.type === 'fx' ? fxHit(true) : balHit(true);
      if (ghost && ghost.id === selected.id) return { sel: ghost, part: 'body' };
    }
    return null;
  }

  // ---------- playback ----------
  function play(): void {
    if (playing) return;
    if (time >= LEN - 0.05) time = 0;
    playing = true;
    prevTime = time;
    editing = null;
    placeStart = null;
    previewing = false;
    if (s.music >= 0) seq.start(s.music);
    else seq.stop();
    sfx.select();
  }
  function stop(): void {
    playing = false;
    seq.stop();
    previewing = false;
  }
  const togglePlay = (): void => (playing ? stop() : play());

  function setTool(t: Tool): void {
    tool = t;
    armed = null;
    placeStart = null;
    page = 0;
    editing = null;
    if (playing) stop();
    sfx.blip();
  }

  // ---------- UI layout ----------
  function toolbarButtons(): Btn[] {
    const out: Btn[] = TOOLS.map((d, i) => ({
      x: 2, y: 22 + i * 36, w: 74, h: 34, label: d.label, down: tool === d.tool,
      icon: ICONS[d.label], act: () => setTool(d.tool),
    }));
    const extra: [string, string, () => void][] = [
      [playing ? 'Stop' : 'Play', playing ? 'Stop' : 'Play', togglePlay],
      ['Rewind', 'Rewind', () => { stop(); time = 0; sfx.blip(); }],
      ['New', 'New', () => { stop(); dialog = 'new'; }],
      ['Save/Load', 'Files', () => { stop(); editing = null; dialog = 'files'; }],
    ];
    extra.forEach(([label, icon, act], i) => out.push({ x: 2, y: 22 + (8 + i) * 36, w: 74, h: 34, label, icon: ICONS[icon], act }));
    return out;
  }

  interface StripItem { label: string; on: boolean; paint: (g: G, x: number, y: number, w: number, h: number) => void; act: () => void }

  function stripItems(): StripItem[] {
    switch (tool) {
      case 'backdrops':
        return BACKDROPS.map((name, i) => ({
          label: name, on: s.bg === i,
          paint: (g, x, y, w, h) => { g.drawImage(bg(i), x, y, w, h); },
          act: () => { s.bg = i; sfx.select(); },
        }));
      case 'props':
        return PROPS.map((p, i) => ({
          label: p.name, on: armed === i,
          paint: (g, x, y, w, h) => {
            const sc = Math.min((w - 6) / p.w, (h - 4) / p.h, 0.9);
            drawProp(g, i, x + w / 2, y + h - 2, sc, false);
          },
          act: () => { armed = armed === i ? null : i; sfx.blip(); if (armed !== null) toast(`Click the stage to place the ${p.name.toLowerCase()}.`); },
        }));
      case 'characters':
        return CHARS.map((c, i) => ({
          label: c.name, on: armed === i,
          paint: (g, x, y, w, h) => drawCharacter(g, i, 0, uiT + i * 0.3, x + w / 2, y + h - 2, 0.5, false),
          act: () => {
            armed = armed === i ? null : i;
            placeStart = null;
            sfx.blip();
            if (armed !== null) toast(`Click where ${c.name} starts, then where they end up.`);
          },
        }));
      case 'actions': {
        const a = selActor();
        if (!a) return [];
        const items: StripItem[] = CHARS[a.ch].anims.map((name, i) => ({
          label: name, on: a.anim === i,
          paint: (g, x, y, w, h) => drawCharacter(g, a.ch, i, uiT, x + w / 2, y + h - 2, 0.48, false),
          act: () => { a.anim = i; sfx.select(); },
        }));
        items.push(
          { label: 'Face', on: a.flip, paint: (g, x, y, w, h) => ui(g, a.flip ? '\u25c0' : '\u25b6', x + w / 2, y + h / 2, { align: 'center', size: 22 }), act: () => { a.flip = !a.flip; sfx.blip(); } },
          { label: 'Bigger', on: false, paint: (g, x, y, w, h) => ui(g, '+', x + w / 2, y + h / 2, { align: 'center', size: 26, bold: true }), act: () => { a.s = Math.min(2, a.s + 0.15); sfx.blip(); } },
          { label: 'Smaller', on: false, paint: (g, x, y, w, h) => ui(g, '\u2013', x + w / 2, y + h / 2, { align: 'center', size: 26, bold: true }), act: () => { a.s = Math.max(0.5, a.s - 0.15); sfx.blip(); } },
        );
        return items;
      }
      case 'balloons':
        return BALLOON_KINDS.map((name, i) => ({
          label: name, on: armed === i,
          paint: (g, x, y, w, h) => {
            g.save();
            g.translate(x + w / 2, y + h / 2 - 2);
            g.scale(0.45, 0.45);
            drawBalloon(g, i, 'Hi!', 0, 0);
            g.restore();
          },
          act: () => { armed = armed === i ? null : i; sfx.blip(); if (armed !== null) toast('Click the stage to place the balloon, then type.'); },
        }));
      case 'sounds':
        return FX.map((f, i) => ({
          label: f.word, on: armed === i,
          paint: (g, x, y, w, h) => {
            g.save();
            g.translate(x + w / 2, y + h / 2);
            g.scale(0.34, 0.34);
            drawFx(g, i, 0, 0, 1, 10);
            g.restore();
          },
          act: () => { armed = armed === i ? null : i; playFx(sfx, i); if (armed !== null) toast(`Click the stage to place ${f.word}`); },
        }));
      case 'music':
        return [{ name: 'No Music' }, ...LOOPS].map((L, i) => ({
          label: L.name, on: s.music === i - 1,
          paint: (g, x, y, w, h) => {
            if (i === 0) { ui(g, '\u2205', x + w / 2, y + h / 2, { align: 'center', size: 24 }); return; }
            ICONS.Music(g, x + w / 2, y + h / 2);
            for (let k = 0; k < 4; k++) rect(g, x + 8 + k * 12, y + h - 6 - ((k * 7 + i * 3) % 10), 8, 3, ['#d02a2a', '#2a5ad0', '#30a050', '#ffb020'][i - 1]);
          },
          act: () => {
            s.music = i - 1;
            if (i > 0) { seq.start(i - 1); previewing = true; } else { seq.stop(); previewing = false; }
            sfx.select();
          },
        }));
      default:
        return [];
    }
  }

  function stripButtons(): Btn[] {
    const items = stripItems();
    const pages = Math.max(1, Math.ceil(items.length / CELL_VIS));
    page = Math.min(page, pages - 1);
    const out: Btn[] = [];
    items.slice(page * CELL_VIS, page * CELL_VIS + CELL_VIS).forEach((it, k) => {
      out.push({
        x: STRIP_X + 22 + k * (CELL_W + 4), y: STRIP_Y + 2, w: CELL_W, h: STRIP_H - 4, down: it.on, act: it.act,
        paint: (g, b) => {
          g.save();
          g.beginPath();
          g.rect(b.x + 3, b.y + 3, b.w - 6, b.h - 16);
          g.clip();
          if (tool !== 'backdrops') rect(g, b.x + 3, b.y + 3, b.w - 6, b.h - 16, it.on ? '#ffffe0' : '#e8e8e8');
          it.paint(g, b.x + 3, b.y + 3, b.w - 6, b.h - 16);
          g.restore();
          ui(g, it.label.length > 11 ? `${it.label.slice(0, 10)}.` : it.label, b.x + b.w / 2, b.y + b.h - 7, { align: 'center', size: 9 });
        },
      });
    });
    if (pages > 1) {
      out.push(
        { x: STRIP_X + 2, y: STRIP_Y + 2, w: 18, h: STRIP_H - 4, label: '\u25c0', disabled: page === 0, act: () => { page = Math.max(0, page - 1); sfx.blip(); } },
        { x: STRIP_X + STRIP_W - 20, y: STRIP_Y + 2, w: 18, h: STRIP_H - 4, label: '\u25b6', disabled: page >= pages - 1, act: () => { page = Math.min(pages - 1, page + 1); sfx.blip(); } },
      );
    }
    return out;
  }

  function keyboard(x: number, y: number, kw: number, onKey: (c: string) => void, onDel: () => void, onDone?: () => void): Btn[] {
    const out: Btn[] = [];
    const rows = ['ABCDEFGHIJKLM', 'NOPQRSTUVWXYZ'];
    rows.forEach((row, r) => {
      for (let i = 0; i < row.length; i++) out.push({ x: x + i * (kw + 1), y: y + r * 22, w: kw, h: 20, label: row[i], act: () => onKey(row[i]) });
    });
    let x1 = x + 13 * (kw + 1) + 4;
    out.push({ x: x1, y, w: kw * 2 + 14, h: 20, label: 'Space', act: () => onKey(' ') });
    x1 += kw * 2 + 18;
    for (const c of ['!', '?']) { out.push({ x: x1, y, w: kw, h: 20, label: c, act: () => onKey(c) }); x1 += kw + 1; }
    if (onDone) out.push({ x: x1 + 4, y, w: 56, h: 20, label: 'Done', act: onDone });
    let x2 = x + 13 * (kw + 1) + 4;
    for (const c of [',', '.', "'", '-']) { out.push({ x: x2, y: y + 22, w: kw, h: 20, label: c, act: () => onKey(c) }); x2 += kw + 1; }
    out.push({ x: x2 + 4, y: y + 22, w: 44, h: 20, label: 'Del', act: onDel });
    return out;
  }

  function timeCtl(btns: Btn[], labels: Label[], x: number, y: number, label: string, get: () => number, set: (v: number) => void, lo: number, hi: number): void {
    labels.push({ text: label, x, y: y + 9 });
    btns.push({ x: x + 44, y, w: 18, h: 18, label: '\u2013', act: () => { set(clamp(get() - 0.5, lo, hi)); sfx.blip(); } });
    labels.push({ text: `${get().toFixed(1)}s`, x: x + 82, y: y + 9, align: 'center' });
    btns.push({ x: x + 102, y, w: 18, h: 18, label: '+', act: () => { set(clamp(get() + 0.5, lo, hi)); sfx.blip(); } });
  }

  function panelLayout(): { btns: Btn[]; labels: Label[] } {
    const btns: Btn[] = [];
    const labels: Label[] = [];
    const y1 = PN_Y + 3;
    const y2 = PN_Y + 25;
    if (editing !== null) {
      const b = s.balloons.find((q) => q.id === editing);
      if (!b) { editing = null; return { btns, labels }; }
      btns.push(...keyboard(86, y1, 20, (c) => { if (b.text.length < 60) b.text += c; sfx.blip(); }, () => { b.text = b.text.slice(0, -1); }, finishEdit));
      return { btns, labels };
    }
    const delBtn = (x: number, w = 56): void => { if (selected) { const sel = selected; btns.push({ x, y: y2, w, h: 18, label: 'Delete', act: () => remove(sel) }); } };
    if (selected?.type === 'actor') {
      const a = selActor();
      if (!a) { selected = null; return { btns, labels }; }
      labels.push({ text: CHARS[a.ch].name, x: 88, y: y1 + 9, bold: true });
      timeCtl(btns, labels, 220, y1, 'Start', () => a.t0, (v) => { a.t0 = v; }, 0, LEN - 0.5);
      timeCtl(btns, labels, 360, y1, 'Length', () => a.dur, (v) => { a.dur = v; }, 0.5, LEN);
      btns.push({ x: 500, y: y1, w: 60, h: 18, label: 'Go to start', act: () => { time = a.t0; } });
      CHARS[a.ch].anims.forEach((name, i) => btns.push({ x: 86 + i * 62, y: y2, w: 60, h: 18, label: name, down: a.anim === i, act: () => { a.anim = i; sfx.select(); } }));
      btns.push({ x: 340, y: y2, w: 50, h: 18, label: 'Flip', act: () => { a.flip = !a.flip; } });
      btns.push({ x: 394, y: y2, w: 28, h: 18, label: '+', act: () => { a.s = Math.min(2, a.s + 0.15); } });
      btns.push({ x: 424, y: y2, w: 28, h: 18, label: '\u2013', act: () => { a.s = Math.max(0.5, a.s - 0.15); } });
      delBtn(458);
      labels.push({ text: 'Drag dots to change path', x: 520, y: y2 + 9, color: '#404040' });
    } else if (selected?.type === 'balloon') {
      const b = s.balloons.find((q) => q.id === selected?.id);
      if (!b) { selected = null; return { btns, labels }; }
      labels.push({ text: `${BALLOON_KINDS[b.kind]} balloon`, x: 88, y: y1 + 9, bold: true });
      timeCtl(btns, labels, 220, y1, 'Start', () => b.t0, (v) => { b.t0 = v; }, 0, LEN - 0.5);
      timeCtl(btns, labels, 360, y1, 'Length', () => b.dur, (v) => { b.dur = v; }, 0.5, LEN);
      btns.push({ x: 500, y: y1, w: 60, h: 18, label: 'Go to start', act: () => { time = b.t0; } });
      BALLOON_KINDS.forEach((name, i) => btns.push({ x: 86 + i * 62, y: y2, w: 60, h: 18, label: name, down: b.kind === i, act: () => { b.kind = i; sfx.blip(); } }));
      btns.push({ x: 280, y: y2, w: 70, h: 18, label: 'Edit Text', act: () => { editing = b.id; time = clamp(time, b.t0, b.t0 + b.dur - 0.01); } });
      delBtn(356);
    } else if (selected?.type === 'fx') {
      const f = s.fx.find((q) => q.id === selected?.id);
      if (!f) { selected = null; return { btns, labels }; }
      labels.push({ text: `Sound: ${FX[f.kind].word}`, x: 88, y: y1 + 9, bold: true });
      timeCtl(btns, labels, 220, y1, 'Start', () => f.t0, (v) => { f.t0 = v; }, 0, LEN - 0.5);
      timeCtl(btns, labels, 360, y1, 'Length', () => f.dur, (v) => { f.dur = v; }, 0.5, 6);
      btns.push({ x: 500, y: y1, w: 60, h: 18, label: 'Go to start', act: () => { time = f.t0; } });
      btns.push({ x: 86, y: y2, w: 70, h: 18, label: 'Hear it', act: () => playFx(sfx, f.kind) });
      FX.forEach((fx, i) => btns.push({ x: 162 + i * 52, y: y2, w: 50, h: 18, label: fx.word.slice(0, 6), down: f.kind === i, act: () => { f.kind = i; playFx(sfx, i); } }));
      delBtn(530, 56);
    } else if (selected?.type === 'prop') {
      const p = s.props.find((q) => q.id === selected?.id);
      if (!p) { selected = null; return { btns, labels }; }
      labels.push({ text: PROPS[p.kind].name, x: 88, y: y1 + 9, bold: true });
      labels.push({ text: 'Props stay on stage for the whole cartoon.', x: 220, y: y1 + 9, color: '#404040' });
      btns.push({ x: 86, y: y2, w: 60, h: 18, label: 'Bigger', act: () => { p.s = Math.min(3, p.s + 0.15); } });
      btns.push({ x: 150, y: y2, w: 60, h: 18, label: 'Smaller', act: () => { p.s = Math.max(0.3, p.s - 0.15); } });
      btns.push({ x: 214, y: y2, w: 50, h: 18, label: 'Flip', act: () => { p.flip = !p.flip; } });
      btns.push({ x: 268, y: y2, w: 64, h: 18, label: 'To Front', act: () => { s.props = [...s.props.filter((q) => q !== p), p]; } });
      btns.push({ x: 336, y: y2, w: 64, h: 18, label: 'To Back', act: () => { s.props = [p, ...s.props.filter((q) => q !== p)]; } });
      delBtn(404);
    } else {
      labels.push({ text: hint(), x: 88, y: y1 + 9 });
      labels.push({ text: 'Space: play/stop   Del: remove selected   Drag items to move them', x: 88, y: y2 + 9, color: '#404040' });
    }
    return { btns, labels };
  }

  function hint(): string {
    if (placeStart) return 'Now click where the character should end up (same spot = stay put).';
    switch (tool) {
      case 'backdrops': return 'Pick a backdrop from the strip above.';
      case 'props': return armed !== null ? 'Click the stage to stamp the prop. Click it in the strip again to stop.' : 'Pick a prop above, then click the stage.';
      case 'characters': return armed !== null ? 'Click the stage where the character starts.' : 'Pick a character above. Place one again later to give it another move.';
      case 'actions': return 'Select a character on the stage, then pick its action above.';
      case 'balloons': return armed !== null ? 'Click the stage to place the balloon.' : 'Pick a balloon style above. It appears at the play head time.';
      case 'sounds': return armed !== null ? 'Click the stage to place the sound burst.' : 'Pick a sound effect above. It plays at the play head time.';
      case 'music': return 'Pick a music loop. It plays along with your cartoon.';
      case 'eraser': return 'Click anything on the stage to erase it.';
    }
  }

  function filesButtons(): Btn[] {
    const out: Btn[] = [];
    for (let i = 0; i < 6; i++) {
      const c = i % 3;
      const r = Math.floor(i / 3);
      out.push({
        x: 122 + c * 134, y: 98 + r * 100, w: 128, h: 94, down: slotSel === i, act: () => { slotSel = i; sfx.blip(); },
        paint: (g, b) => {
          const sc = slots[i];
          rect(g, b.x + 4, b.y + 4, 120, 68, '#000');
          if (sc) drawThumb(g, sc, b.x + 4, b.y + 4, 120, 68);
          else ui(g, '(empty)', b.x + 64, b.y + 38, { align: 'center', color: '#808080' });
          ui(g, `${i + 1}. ${sc ? sc.name : '---'}`, b.x + 6, b.y + 83, { size: 10, bold: slotSel === i });
        },
      });
    }
    out.push(...keyboard(122, 326, 18, (c) => { if (s.name.length < 18) s.name += c; }, () => { s.name = s.name.slice(0, -1); }));
    out.push(
      { x: 122, y: 380, w: 96, h: 24, label: 'Save to Slot', act: () => saveSlot(slotSel) },
      { x: 226, y: 380, w: 96, h: 24, label: 'Load Slot', disabled: !slots[slotSel], act: () => loadSlot(slotSel) },
      { x: 330, y: 380, w: 96, h: 24, label: 'Demo Cartoon', act: () => loadScene(demoScene(), 'Loaded the demo cartoon. Press Play!') },
      { x: 434, y: 380, w: 84, h: 24, label: 'Close', act: () => { dialog = ''; } },
    );
    return out;
  }

  function newButtons(): Btn[] {
    return [
      { x: 230, y: 250, w: 80, h: 24, label: 'Yes', act: () => { loadScene(demoOrEmpty(), 'Fresh stage. Have fun!'); } },
      { x: 330, y: 250, w: 80, h: 24, label: 'No', act: () => { dialog = ''; } },
    ];
  }

  function allButtons(): Btn[] {
    if (dialog === 'files') return filesButtons();
    if (dialog === 'new') return newButtons();
    return [...toolbarButtons(), ...stripButtons(), ...panelLayout().btns];
  }

  function saveSlot(i: number): void {
    if (!s.name.trim()) s.name = `Cartoon ${i + 1}`;
    slots[i] = cloneScene(s);
    void host.store.set('slots', slots);
    sfx.win();
    toast(`Saved "${s.name}" to slot ${i + 1}.`);
    dialog = '';
  }

  function loadSlot(i: number): void {
    const sc = slots[i];
    if (sc) loadScene(cloneScene(sc), `Loaded "${sc.name}".`);
  }

  function loadScene(sc: Scene, msg: string): void {
    stop();
    s = sc;
    selected = null;
    editing = null;
    armed = null;
    placeStart = null;
    time = 0;
    dialog = '';
    toast(msg);
    sfx.select();
    host.requestSave();
  }

  function finishEdit(): void {
    const b = s.balloons.find((q) => q.id === editing);
    editing = null;
    if (b && !b.text.trim()) remove({ type: 'balloon', id: b.id });
    sfx.select();
  }

  // ---------- stage interaction ----------
  function stageClick(lx: number, ly: number): void {
    if (playing) { stop(); return; }
    if (editing !== null) finishEdit();
    if (tool === 'eraser') {
      const h = hitTest(lx, ly);
      if (h) remove(h.sel);
      return;
    }
    if (tool === 'props' && armed !== null) {
      const id = newId();
      s.props.push({ id, kind: armed, x: Math.round(lx), y: Math.round(ly), s: 1, flip: false });
      selected = { type: 'prop', id };
      sfx.tone(500, 0.06);
      return;
    }
    if (tool === 'characters' && armed !== null) {
      if (!placeStart) {
        placeStart = { x: Math.round(lx), y: Math.round(ly) };
        sfx.blip();
        return;
      }
      const ch = armed;
      const d = dist(placeStart.x, placeStart.y, lx, ly);
      const still = d < 6;
      const dur = still ? 2 : clamp(snap(d / 90), 1, 8);
      const prior = s.actors.filter((a) => a.ch === ch);
      const prevEnd = prior.reduce((n, a) => Math.max(n, a.t0 + a.dur), 0);
      let t0 = snap(time);
      if (prior.length && t0 <= Math.max(...prior.map((a) => a.t0))) t0 = snap(Math.max(t0, prevEnd));
      t0 = clamp(t0, 0, LEN - 0.5);
      const id = newId();
      s.actors.push({
        id, ch, x1: placeStart.x, y1: placeStart.y, x2: still ? placeStart.x : Math.round(lx), y2: still ? placeStart.y : Math.round(ly),
        anim: still ? 0 : 1, t0, dur: Math.min(dur, LEN - t0), flip: !still && lx < placeStart.x, s: 1.35,
      });
      selected = { type: 'actor', id };
      placeStart = null;
      tool = 'actions';
      armed = null;
      page = 0;
      sfx.select();
      toast(`${CHARS[ch].name} moves at ${t0.toFixed(1)}s. Pick an action above!`);
      return;
    }
    if (tool === 'balloons' && armed !== null) {
      const id = newId();
      const t0 = clamp(snap(time), 0, LEN - 0.5);
      s.balloons.push({ id, kind: armed, text: '', x: Math.round(lx), y: Math.round(ly), t0, dur: Math.min(3, LEN - t0) });
      selected = { type: 'balloon', id };
      editing = id;
      time = t0;
      armed = null;
      sfx.select();
      return;
    }
    if (tool === 'sounds' && armed !== null) {
      const id = newId();
      const t0 = clamp(snap(time), 0, LEN - 0.5);
      s.fx.push({ id, kind: armed, x: Math.round(lx), y: Math.round(ly), t0, dur: 1.2 });
      selected = { type: 'fx', id };
      time = t0;
      playFx(sfx, armed);
      armed = null;
      return;
    }
    const h = hitTest(lx, ly);
    selected = h ? h.sel : null;
    if (h) {
      drag = { sel: h.sel, part: h.part, lx, ly };
      if (h.sel.type === 'actor' && tool !== 'actions' && tool !== 'characters') {
        tool = 'actions';
        page = 0;
      }
    }
  }

  function dragTo(lx: number, ly: number): void {
    if (!drag) return;
    const dx = lx - drag.lx;
    const dy = ly - drag.ly;
    drag.lx = lx;
    drag.ly = ly;
    const cx = (v: number): number => clamp(v, -60, SW + 60);
    const cy = (v: number): number => clamp(v, -40, SH + 40);
    if (drag.sel.type === 'actor') {
      const a = s.actors.find((q) => q.id === drag?.sel.id);
      if (!a) return;
      if (drag.part !== 'end') { a.x1 = cx(a.x1 + dx); a.y1 = cy(a.y1 + dy); }
      if (drag.part !== 'start') { a.x2 = cx(a.x2 + dx); a.y2 = cy(a.y2 + dy); }
      if (drag.part === 'start') { a.x1 = cx(lx); a.y1 = cy(ly); }
      if (drag.part === 'end') { a.x2 = cx(lx); a.y2 = cy(ly); }
    } else {
      const o = find(drag.sel);
      if (o) { o.x = cx(o.x + dx); o.y = cy(o.y + dy); }
    }
  }

  function timelineMarker(mx: number, my: number): { sel: Sel; t0: number } | null {
    const tx = (t: number): number => TX0 + (t / LEN) * TW;
    for (const f of s.fx) if (Math.abs(mx - tx(f.t0)) <= 4 && my >= TL_Y + 18 && my <= TL_Y + 26) return { sel: { type: 'fx', id: f.id }, t0: f.t0 };
    for (const b of s.balloons) if (mx >= tx(b.t0) - 2 && mx <= tx(b.t0 + b.dur) && my >= TL_Y + 21 && my <= TL_Y + 28) return { sel: { type: 'balloon', id: b.id }, t0: b.t0 };
    for (let i = 0; i < s.actors.length; i++) {
      const a = s.actors[i];
      const ry = TL_Y + 6 + (i % 4) * 4;
      if (mx >= tx(a.t0) - 2 && mx <= tx(a.t0 + a.dur) && my >= ry - 1 && my <= ry + 4) return { sel: { type: 'actor', id: a.id }, t0: a.t0 };
    }
    return null;
  }

  // ---------- update ----------
  function update(dt: number): void {
    uiT += dt;
    if (toastT > 0) toastT -= dt;
    const typing = editing !== null || dialog === 'files';

    if (editing !== null) {
      const b = s.balloons.find((q) => q.id === editing);
      if (!b) editing = null;
      else {
        for (const c of input.typed) if (b.text.length < 60) b.text += c;
        if (input.pressed('Backspace')) b.text = b.text.slice(0, -1);
        if (input.pressed('Enter') || input.pressed('NumpadEnter')) finishEdit();
      }
    } else if (dialog === 'files') {
      for (const c of input.typed) if (s.name.length < 18) s.name += c;
      if (input.pressed('Backspace')) s.name = s.name.slice(0, -1);
      if (input.pressed('Enter')) saveSlot(slotSel);
    }
    if (!typing && !dialog) {
      if (input.pressed('Space')) togglePlay();
      if ((input.pressed('Delete') || input.pressed('Backspace')) && selected && !playing) remove(selected);
      const o = find(selected);
      if (o && !playing && selected?.type !== 'actor') {
        if (input.pressed('ArrowLeft')) o.x -= 2;
        if (input.pressed('ArrowRight')) o.x += 2;
        if (input.pressed('ArrowUp')) o.y -= 2;
        if (input.pressed('ArrowDown')) o.y += 2;
      }
    }

    const lx = m.x - SX;
    const ly = m.y - SY;
    if (input.clicked()) {
      let used = false;
      for (const b of allButtons()) {
        if (!b.disabled && inRect(m.x, m.y, b.x, b.y, b.w, b.h)) { b.act(); used = true; break; }
      }
      if (!used && !dialog) {
        if (inRect(m.x, m.y, SX, SY, SW, SH)) stageClick(lx, ly);
        else if (inRect(m.x, m.y, TX0 - 6, TL_Y, TW + 12, 38)) {
          stop();
          const mk = timelineMarker(m.x, m.y);
          if (mk) { selected = mk.sel; time = mk.t0; if (mk.sel.type === 'actor') { tool = 'actions'; page = 0; armed = null; placeStart = null; } sfx.blip(); }
          else scrubbing = true;
        }
      }
    }
    if (input.doubleClicked() && !dialog && !playing && inRect(m.x, m.y, SX, SY, SW, SH)) {
      const h = hitTest(lx, ly);
      if (h?.sel.type === 'balloon') { selected = h.sel; editing = h.sel.id; drag = null; }
    }
    if (m.down) {
      if (scrubbing) time = clamp(((m.x - TX0) / TW) * LEN, 0, LEN);
      else if (drag) dragTo(lx, ly);
    } else {
      scrubbing = false;
      drag = null;
    }

    if (playing) {
      prevTime = time;
      time += dt;
      for (const f of s.fx) if (f.t0 >= prevTime && f.t0 < time) playFx(sfx, f.kind);
      for (const b of s.balloons) if (b.t0 >= prevTime && b.t0 < time) sfx.tone(700, 0.05, 'square', 0.12, 900);
      seq.update(sfx, dt);
      if (time >= LEN) {
        time = LEN;
        stop();
      }
    } else if (previewing) {
      previewing = seq.update(sfx, dt, 32);
    }
    host.setStatus(`${s.name}   ${time.toFixed(1)}s / ${LEN}s   ${playing ? 'Playing' : `Tool: ${tool}`}   ${s.actors.length} actors, ${s.props.length} props`);
  }

  // ---------- drawing ----------
  function drawBtn(g: G, b: Btn): void {
    const pressed = !b.disabled && m.down && inRect(m.x, m.y, b.x, b.y, b.w, b.h);
    const sunk = b.down || pressed;
    rect(g, b.x, b.y, b.w, b.h, '#000');
    bevel(g, b.x, b.y, b.w - 1, b.h - 1, b.down ? '#e0e0e0' : FACE, '#ffffff', '#808080', sunk);
    const o = sunk ? 1 : 0;
    if (b.paint) { b.paint(g, b); return; }
    if (b.icon) b.icon(g, b.x + b.w / 2 + o, b.y + (b.label ? 12 : b.h / 2) + o);
    if (b.label) ui(g, b.label, b.x + b.w / 2 + o, (b.icon ? b.y + b.h - 8 : b.y + b.h / 2) + o, { align: 'center', color: b.disabled ? '#808080' : '#000', size: b.icon ? 10 : 11 });
  }

  function drawStageContent(g: G, sc: Scene, t: number, editor: boolean): void {
    g.drawImage(bg(sc.bg), 0, 0);
    for (const p of sc.props) drawProp(g, p.kind, p.x, p.y, p.s, p.flip);
    const list = sc.actors.map((a) => ({ a, st: actorStateFor(sc, a, t) })).sort((p, q) => p.st.y - q.st.y);
    for (const { a, st } of list) {
      const isSel = editor && selected?.type === 'actor' && selected.id === a.id;
      if (!st.visible && !isSel) continue;
      g.save();
      if (!st.visible) g.globalAlpha = 0.3;
      drawCharacter(g, a.ch, st.anim, st.at, st.x, st.y, a.s, a.flip);
      g.restore();
    }
    for (const b of sc.balloons) {
      const vis = t >= b.t0 && t < b.t0 + b.dur;
      const isEdit = editor && editing === b.id;
      const isSel = editor && !playing && selected?.type === 'balloon' && selected.id === b.id;
      if (!vis && !isSel && !isEdit) continue;
      g.save();
      if (!vis && !isEdit) g.globalAlpha = 0.25;
      const pop = vis && playing ? clamp((t - b.t0) / 0.15, 0, 1) : 1;
      drawBalloon(g, b.kind, b.text || (isEdit ? '' : '...'), b.x, b.y, pop, isEdit && uiT % 0.8 < 0.5);
      g.restore();
    }
    for (const f of sc.fx) {
      const vis = t >= f.t0 && t < f.t0 + f.dur;
      const isSel = editor && !playing && selected?.type === 'fx' && selected.id === f.id;
      if (!vis && !isSel) continue;
      g.save();
      if (!vis) g.globalAlpha = 0.25;
      drawFx(g, f.kind, f.x, f.y, vis ? t - f.t0 : 1, vis ? f.dur : 99);
      g.restore();
    }
  }

  function actorStateFor(sc: Scene, a: Actor, t: number): ReturnType<typeof actorState> {
    if (sc === s) return actorState(a, t);
    const prev = s;
    s = sc;
    const r = actorState(a, t);
    s = prev;
    return r;
  }

  function drawThumb(g: G, sc: Scene, x: number, y: number, w: number, h: number): void {
    g.save();
    g.beginPath();
    g.rect(x, y, w, h);
    g.clip();
    g.translate(x, y);
    g.scale(w / SW, h / SH);
    drawStageContent(g, sc, 0.01, false);
    g.restore();
  }

  function drawSelection(g: G): void {
    if (playing || !selected) return;
    const sel = selected;
    if (sel.type === 'actor') {
      const a = selActor();
      if (!a) return;
      dashed(g, '#ffff00', () => { g.moveTo(a.x1, a.y1); g.lineTo(a.x2, a.y2); });
      const ang = Math.atan2(a.y2 - a.y1, a.x2 - a.x1);
      if (a.x1 !== a.x2 || a.y1 !== a.y2) {
        g.fillStyle = '#ffff00';
        g.beginPath();
        g.moveTo(a.x2 - Math.cos(ang) * 9 + Math.cos(ang + 1.8) * 6, a.y2 - Math.sin(ang) * 9 + Math.sin(ang + 1.8) * 6);
        g.lineTo(a.x2 - Math.cos(ang) * 6, a.y2 - Math.sin(ang) * 6);
        g.lineTo(a.x2 - Math.cos(ang) * 9 + Math.cos(ang - 1.8) * 6, a.y2 - Math.sin(ang) * 9 + Math.sin(ang - 1.8) * 6);
        g.fill();
      }
      rect(g, a.x1 - 5, a.y1 - 5, 10, 10, '#000');
      rect(g, a.x1 - 4, a.y1 - 4, 8, 8, '#30e030');
      rect(g, a.x2 - 5, a.y2 - 5, 10, 10, '#000');
      rect(g, a.x2 - 4, a.y2 - 4, 8, 8, '#ff4040');
      const st = actorState(a, time);
      const sc = a.s * CHARS[a.ch].scale;
      dashed(g, '#ffffff', () => g.rect(st.x - 18 * sc, st.y - 76 * sc, 36 * sc, 80 * sc));
      return;
    }
    let bx = 0, by = 0, bw = 0, bh = 0;
    if (sel.type === 'prop') {
      const p = s.props.find((q) => q.id === sel.id);
      if (!p) return;
      const d = PROPS[p.kind];
      bw = d.w * p.s; bh = d.h * p.s; bx = p.x - bw / 2; by = p.y - bh;
    } else if (sel.type === 'balloon') {
      const b = s.balloons.find((q) => q.id === sel.id);
      if (!b) return;
      const L = balloonLayout(b.text);
      bw = L.w + 16; bh = L.h + 16; bx = b.x - bw / 2; by = b.y - bh / 2;
    } else {
      const f = s.fx.find((q) => q.id === sel.id);
      if (!f) return;
      const L = fxSize(f.kind);
      bw = L.w; bh = L.h + 10; bx = f.x - bw / 2; by = f.y - bh / 2;
    }
    dashed(g, '#000', () => g.rect(bx - 2, by - 2, bw + 4, bh + 4));
    dashed(g, '#ffffff', () => g.rect(bx - 3, by - 3, bw + 6, bh + 6));
  }

  function drawStage(g: G): void {
    rect(g, SX - 3, SY - 3, SW + 6, SH + 6, '#808080');
    rect(g, SX - 2, SY - 2, SW + 4, SH + 4, '#000');
    rect(g, SX + SW + 2, SY - 3, 1, SH + 6, '#fff');
    rect(g, SX - 3, SY + SH + 2, SW + 6, 1, '#fff');
    g.save();
    g.beginPath();
    g.rect(SX, SY, SW, SH);
    g.clip();
    g.translate(SX, SY);
    drawStageContent(g, s, time, true);
    drawSelection(g);
    const lx = m.x - SX;
    const ly = m.y - SY;
    const inStage = m.inside && inRect(m.x, m.y, SX, SY, SW, SH);
    if (!playing && inStage && armed !== null) {
      g.save();
      g.globalAlpha = 0.5;
      if (tool === 'props') drawProp(g, armed, lx, ly, 1, false);
      else if (tool === 'characters') drawCharacter(g, armed, 0, uiT, lx, ly, 1, placeStart ? lx < placeStart.x : false);
      else if (tool === 'balloons') drawBalloon(g, armed, 'Hi!', lx, ly);
      else if (tool === 'sounds') drawFx(g, armed, lx, ly, 1, 99);
      g.restore();
    }
    if (placeStart && !playing) {
      rect(g, placeStart.x - 4, placeStart.y - 4, 8, 8, '#30e030');
      if (inStage) dashed(g, '#ffff00', () => { g.moveTo(placeStart!.x, placeStart!.y); g.lineTo(lx, ly); });
    }
    if (inStage && tool === 'eraser' && !playing) {
      g.strokeStyle = '#ff2020';
      g.lineWidth = 2;
      g.beginPath();
      g.arc(lx, ly, 8, 0, Math.PI * 2);
      g.moveTo(lx - 5, ly - 5);
      g.lineTo(lx + 5, ly + 5);
      g.stroke();
    }
    if (toastT > 0) {
      g.font = `11px ${UI_FONT}`;
      const tw = g.measureText(toastText).width + 16;
      g.globalAlpha = Math.min(1, toastT * 2);
      rect(g, SW / 2 - tw / 2, SH - 26, tw, 20, '#ffffe1');
      strokeRect(g, SW / 2 - tw / 2, SH - 26, tw, 20, '#000');
      ui(g, toastText, SW / 2, SH - 16, { align: 'center' });
      g.globalAlpha = 1;
    }
    if (playing) {
      g.fillStyle = 'rgba(0,0,0,0.45)';
      g.fillRect(SW - 74, 6, 68, 18);
      g.fillStyle = uiT % 1 < 0.5 ? '#ff3030' : '#801010';
      g.beginPath();
      g.arc(SW - 64, 15, 5, 0, Math.PI * 2);
      g.fill();
      ui(g, 'PLAYING', SW - 54, 15, { color: '#fff', size: 10, bold: true });
    }
    g.restore();
  }

  function drawTimeline(g: G): void {
    bevel(g, STRIP_X, TL_Y, STRIP_W, 38, FACE, '#fff', '#808080', false);
    const mins = Math.floor(time / 60);
    ui(g, `${mins}:${(time % 60).toFixed(1).padStart(4, '0')}`, 86, TL_Y + 12, { bold: true });
    ui(g, `of 0:${LEN}.0`, 86, TL_Y + 27, { size: 10, color: '#404040' });
    bevel(g, TX0 - 4, TL_Y + 3, TW + 8, 32, '#ffffff', '#fff', '#808080', true);
    for (let sec = 0; sec <= LEN; sec++) {
      const x = TX0 + (sec / LEN) * TW;
      rect(g, x, TL_Y + 28, 1, sec % 5 ? 3 : 6, '#808080');
    }
    const row = (i: number): number => TL_Y + 6 + (i % 4) * 4;
    s.actors.forEach((a, i) => {
      const x = TX0 + (a.t0 / LEN) * TW;
      const w = Math.max(2, (Math.min(a.dur, LEN - a.t0) / LEN) * TW);
      const isSel = selected?.type === 'actor' && selected.id === a.id;
      rect(g, x, row(i), w, 3, isSel ? '#ff8000' : CHAR_COLORS[a.ch]);
    });
    for (const b of s.balloons) {
      const x = TX0 + (b.t0 / LEN) * TW;
      const isSel = selected?.type === 'balloon' && selected.id === b.id;
      rect(g, x, TL_Y + 23, Math.max(2, (b.dur / LEN) * TW), 3, isSel ? '#ff8000' : '#3a3a3a');
    }
    for (const f of s.fx) {
      const x = TX0 + (f.t0 / LEN) * TW;
      const isSel = selected?.type === 'fx' && selected.id === f.id;
      g.fillStyle = isSel ? '#ff8000' : '#e02020';
      g.beginPath();
      g.moveTo(x, TL_Y + 19);
      g.lineTo(x + 3, TL_Y + 22);
      g.lineTo(x, TL_Y + 25);
      g.lineTo(x - 3, TL_Y + 22);
      g.fill();
    }
    const px = TX0 + (time / LEN) * TW;
    rect(g, px, TL_Y + 3, 1, 32, '#e00000');
    g.fillStyle = '#e00000';
    g.beginPath();
    g.moveTo(px - 5, TL_Y + 1);
    g.lineTo(px + 6, TL_Y + 1);
    g.lineTo(px + 0.5, TL_Y + 8);
    g.fill();
  }

  function drawWindow(g: G, x: number, y: number, w: number, h: number, title: string): void {
    rect(g, x + 4, y + 4, w, h, 'rgba(0,0,0,0.35)');
    rect(g, x, y, w, h, '#000');
    bevel(g, x, y, w - 1, h - 1, FACE, '#fff', '#808080', false);
    const gr = g.createLinearGradient(x, 0, x + w, 0);
    gr.addColorStop(0, '#000080');
    gr.addColorStop(1, '#1084d0');
    g.fillStyle = gr;
    g.fillRect(x + 3, y + 3, w - 7, 18);
    ui(g, title, x + 8, y + 12, { color: '#fff', bold: true });
  }

  function draw(g: G): void {
    g.imageSmoothingEnabled = true;
    rect(g, 0, 0, W, H, '#008080');
    rect(g, 0, 0, W, 20, '#000');
    const gr = g.createLinearGradient(0, 0, W, 0);
    gr.addColorStop(0, '#000080');
    gr.addColorStop(1, '#1084d0');
    g.fillStyle = gr;
    g.fillRect(1, 1, W - 2, 18);
    ICONS.Sounds(g, 11, 10);
    ui(g, `Scene Studio - ${s.name || 'Untitled'}`, 24, 10, { color: '#fff', bold: true });
    for (const [i, ch] of ['_', '\u25a1'].entries()) {
      const bx = W - 40 + i * 18;
      bevel(g, bx, 3, 16, 14, FACE, '#fff', '#808080', false);
      ui(g, ch, bx + 8, 10, { align: 'center', size: 10, bold: true });
    }
    rect(g, 0, 20, 78, 460, FACE);
    rect(g, 77, 20, 1, 460, '#808080');
    for (const b of toolbarButtons()) drawBtn(g, b);
    ui(g, playing ? '\u25b6 playing' : 'stopped', 39, 466, { align: 'center', size: 10, color: playing ? '#006000' : '#404040' });

    bevel(g, STRIP_X, STRIP_Y, STRIP_W, STRIP_H, FACE, '#fff', '#808080', true);
    const sb = stripButtons();
    for (const b of sb) drawBtn(g, b);
    if (!sb.length) {
      const msg = tool === 'eraser' ? 'Eraser: click any item on the stage to remove it.' : 'Select a character on the stage to choose its action.';
      ui(g, msg, STRIP_X + STRIP_W / 2, STRIP_Y + STRIP_H / 2, { align: 'center', color: '#404040' });
    }

    drawStage(g);

    bevel(g, STRIP_X, PN_Y, STRIP_W, 46, FACE, '#fff', '#808080', false);
    const pl = panelLayout();
    for (const l of pl.labels) ui(g, l.text, l.x, l.y, { bold: l.bold, color: l.color, align: l.align });
    for (const b of pl.btns) drawBtn(g, b);

    drawTimeline(g);

    if (dialog === 'files') {
      g.fillStyle = 'rgba(0,0,0,0.3)';
      g.fillRect(0, 0, W, H);
      drawWindow(g, 110, 70, 420, 344, 'Open / Save Cartoon');
      for (const b of filesButtons()) drawBtn(g, b);
      ui(g, 'Name:', 122, 309, { bold: true });
      bevel(g, 162, 300, 240, 18, '#fff', '#fff', '#808080', true);
      ui(g, s.name + (uiT % 1 < 0.5 ? '|' : ''), 166, 309);
      ui(g, `Slot ${slotSel + 1} selected`, 412, 309, { size: 10, color: '#404040' });
    } else if (dialog === 'new') {
      g.fillStyle = 'rgba(0,0,0,0.3)';
      g.fillRect(0, 0, W, H);
      drawWindow(g, 200, 180, 240, 110, 'New Cartoon');
      ICONS.New(g, 226, 222);
      ui(g, 'Start over with an empty stage?', 244, 216);
      ui(g, 'Unsaved changes will be lost.', 244, 232, { color: '#404040', size: 10 });
      for (const b of newButtons()) drawBtn(g, b);
    }
  }

  return {
    update,
    draw,
    save: (): Saved => ({ scene: s, tool, time }),
    wantsText: () => editing !== null || dialog === 'files',
    destroy: () => seq.stop(),
  } satisfies Game;
};

export default createSceneStudio;
