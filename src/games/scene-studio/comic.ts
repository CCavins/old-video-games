import type { Sfx } from '../../shared/types';

type G = CanvasRenderingContext2D;

export const COMIC_FONT = '"Comic Sans MS", "Chalkboard SE", "Comic Neue", cursive';
export const BALLOON_KINDS = ['Speech', 'Thought', 'Shout'];

export const FX = [
  { word: 'BOOM!', fill: '#ff5a1a', burst: '#ffe040' },
  { word: 'ZAP!', fill: '#40e0ff', burst: '#fff7a0' },
  { word: 'WHOOSH!', fill: '#ffffff', burst: '#80c8ff' },
  { word: 'POW!', fill: '#ff2a4a', burst: '#ffe040' },
  { word: 'BAM!', fill: '#ffd020', burst: '#ff6a3a' },
  { word: 'SPLAT!', fill: '#60e040', burst: '#d8ffb0' },
  { word: 'KRAK!', fill: '#ffffff', burst: '#b080ff' },
];

export function wrapWords(s: string, max: number): string[] {
  const out: string[] = [];
  let line = '';
  for (const w0 of s.split(' ')) {
    let w = w0;
    while (w.length > max) {
      if (line) { out.push(line); line = ''; }
      out.push(w.slice(0, max));
      w = w.slice(max);
    }
    if (!line) line = w;
    else if ((line + ' ' + w).length <= max) line += ' ' + w;
    else { out.push(line); line = w; }
  }
  if (line || !out.length) out.push(line);
  return out;
}

export function balloonLayout(text: string): { lines: string[]; w: number; h: number } {
  const lines = wrapWords(text.toUpperCase(), 16);
  const len = Math.max(3, ...lines.map((l) => l.length));
  return { lines, w: len * 8.5 + 30, h: lines.length * 15 + 22 };
}

export function fxSize(kind: number): { w: number; h: number } {
  const word = FX[kind]?.word ?? 'POW!';
  return { w: word.length * 18 + 30, h: 60 };
}

function twoPass(g: G, paths: (() => void)[]): void {
  g.strokeStyle = '#000';
  g.lineWidth = 4;
  g.lineJoin = 'round';
  for (const p of paths) { g.beginPath(); p(); g.stroke(); }
  g.fillStyle = '#fff';
  for (const p of paths) { g.beginPath(); p(); g.fill(); }
}

/** Draws a word balloon centered at (x, y). `pop` (0..1) scales it in. */
export function drawBalloon(g: G, kind: number, text: string, x: number, y: number, pop = 1, caret = false): void {
  const { lines, w, h } = balloonLayout(text);
  g.save();
  g.translate(x, y);
  const sc = pop < 1 ? 0.4 + pop * 0.6 : 1;
  g.scale(sc, sc);
  const rx = w / 2;
  const ry = h / 2;
  if (kind === 1) {
    const circles: [number, number, number][] = [];
    const n = Math.max(8, Math.round((w + h) / 14));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      circles.push([Math.cos(a) * (rx - 6), Math.sin(a) * (ry - 4), 12 + (i % 2) * 3]);
    }
    const paths = [
      () => g.ellipse(0, 0, rx - 4, ry - 2, 0, 0, Math.PI * 2),
      ...circles.map(([cx, cy, r]) => () => g.arc(cx, cy, r, 0, Math.PI * 2)),
      () => g.arc(-rx * 0.45, ry + 10, 6, 0, Math.PI * 2),
      () => g.arc(-rx * 0.6, ry + 22, 4, 0, Math.PI * 2),
    ];
    twoPass(g, paths);
  } else if (kind === 2) {
    const spikes = 20;
    const star = (): void => {
      for (let i = 0; i < spikes; i++) {
        const a = (i / spikes) * Math.PI * 2;
        const k = i % 2 ? 1.0 : 1.3;
        g.lineTo(Math.cos(a) * (rx + 6) * k, Math.sin(a) * (ry + 6) * k);
      }
      g.closePath();
    };
    const tail = (): void => {
      g.moveTo(-rx * 0.3, ry);
      g.lineTo(-rx * 0.55, ry + 26);
      g.lineTo(-rx * 0.05, ry);
      g.closePath();
    };
    twoPass(g, [tail, star]);
  } else {
    const tail = (): void => {
      g.moveTo(-rx * 0.35, ry - 6);
      g.quadraticCurveTo(-rx * 0.45, ry + 10, -rx * 0.6, ry + 20);
      g.quadraticCurveTo(-rx * 0.15, ry + 8, -rx * 0.05, ry - 6);
      g.closePath();
    };
    twoPass(g, [tail, () => g.ellipse(0, 0, rx + 4, ry + 2, 0, 0, Math.PI * 2)]);
  }
  g.fillStyle = kind === 2 ? '#c01010' : '#111';
  g.font = `bold ${kind === 2 ? 14 : 13}px ${COMIC_FONT}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const y0 = -((lines.length - 1) * 15) / 2;
  lines.forEach((l, i) => g.fillText(l + (caret && i === lines.length - 1 ? '|' : ''), 0, y0 + i * 15));
  g.restore();
}

/** Draws a sound-effect burst; `age` is seconds since it appeared, `dur` its lifetime. */
export function drawFx(g: G, kind: number, x: number, y: number, age: number, dur: number): void {
  const f = FX[kind] ?? FX[0];
  const { w, h } = fxSize(kind);
  let sc = 1;
  if (age < 0.12) sc = (age / 0.12) * 1.3;
  else if (age < 0.25) sc = 1.3 - ((age - 0.12) / 0.13) * 0.3;
  const fade = dur - age < 0.25 ? Math.max(0, (dur - age) / 0.25) : 1;
  g.save();
  g.globalAlpha *= fade;
  g.translate(x, y);
  g.rotate(((kind % 3) - 1) * 0.12);
  g.scale(Math.max(0.01, sc), Math.max(0.01, sc));
  const spikes = 16;
  g.beginPath();
  for (let i = 0; i < spikes; i++) {
    const a = (i / spikes) * Math.PI * 2;
    const k = i % 2 ? 0.62 : 1;
    g.lineTo(Math.cos(a) * (w / 2) * k, Math.sin(a) * (h / 2 + 8) * k);
  }
  g.closePath();
  g.fillStyle = f.burst;
  g.fill();
  g.strokeStyle = '#c01818';
  g.lineWidth = 3;
  g.stroke();
  g.font = `bold 30px Impact, "Arial Black", ${COMIC_FONT}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineWidth = 6;
  g.strokeStyle = '#000';
  g.strokeText(f.word, 0, 2);
  g.fillStyle = f.fill;
  g.fillText(f.word, 0, 2);
  g.restore();
}

export function playFx(sfx: Sfx, kind: number): void {
  switch (kind) {
    case 0: sfx.boom(); sfx.tone(90, 0.5, 'square', 0.3, 40); break;
    case 1: sfx.laser(); sfx.tone(1800, 0.15, 'square', 0.12, 600); break;
    case 2: sfx.noise(0.6, 0.35, 5000); sfx.tone(200, 0.45, 'sine', 0.12, 900); break;
    case 3: sfx.hit(); sfx.noise(0.15, 0.5, 3000); break;
    case 4: sfx.tone(120, 0.2, 'square', 0.35, 60); sfx.noise(0.2, 0.4, 1500); break;
    case 5: sfx.noise(0.3, 0.45, 600); sfx.tone(300, 0.2, 'triangle', 0.2, 80); break;
    default: sfx.noise(0.12, 0.5, 6000); sfx.tone(900, 0.08, 'sawtooth', 0.2, 200);
  }
}
