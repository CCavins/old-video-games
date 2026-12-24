import type { GameMeta, Genre } from '../shared/types';
import { PIXEL_FONT } from '../shared/draw';
import { artUrl } from '../shared/assets';

const cache = new Map<string, string>();
const W = 320;
const H = 180;

type Motif = (g: CanvasRenderingContext2D, c: string) => void;

const px = (g: CanvasRenderingContext2D, rows: string[], x: number, y: number, s: number, color: string) => {
  g.fillStyle = color;
  rows.forEach((row, j) => [...row].forEach((ch, i) => ch !== '.' && g.fillRect(x + i * s, y + j * s, s, s)));
};

const MOTIFS: Record<Genre, Motif> = {
  Cards: (g) => {
    for (let i = 0; i < 4; i++) {
      g.save();
      g.translate(236 + i * 14, 40 + i * 6);
      g.rotate((i - 1.5) * 0.12);
      g.fillStyle = '#f8f8f0';
      g.fillRect(0, 0, 44, 62);
      g.fillStyle = i % 2 ? '#c1121f' : '#111';
      g.font = `12px ${PIXEL_FONT}`;
      g.fillText('AKQJ'[i], 5, 16);
      g.restore();
    }
  },
  Arcade: (g, c) => px(g, ['..x.....x..', '...x...x...', '..xxxxxxx..', '.xx.xxx.xx.', 'xxxxxxxxxxx', 'x.xxxxxxx.x', 'x.x.....x.x', '...xx.xx...'], 222, 34, 7, c),
  Puzzle: (g, c) => {
    for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) {
      g.fillStyle = (x + y) % 3 === 0 ? c : 'rgba(255,255,255,0.15)';
      g.fillRect(224 + x * 16, 30 + y * 16, 14, 14);
    }
  },
  Strategy: (g, c) => {
    px(g, ['x.......', 'xxxx....', 'xxxxxx..', 'xxxx....', 'x.......', 'x.......', 'x.......', 'x.......'], 250, 30, 8, c);
    g.fillStyle = 'rgba(255,255,255,0.2)';
    g.fillRect(210, 100, 110, 6);
  },
  Simulation: (g, c) => {
    const heights = [40, 70, 55, 90, 35, 62, 48];
    heights.forEach((h, i) => {
      g.fillStyle = i % 2 ? c : 'rgba(255,255,255,0.25)';
      g.fillRect(210 + i * 15, 110 - h, 13, h);
    });
  },
  Adventure: (g, c) => {
    g.fillStyle = c;
    g.beginPath();
    g.moveTo(200, 112); g.lineTo(240, 40); g.lineTo(270, 80); g.lineTo(295, 50); g.lineTo(330, 112);
    g.fill();
    g.fillStyle = '#fff8';
    g.fillRect(280, 24, 10, 10);
  },
  Creative: (g, c) => {
    g.fillStyle = c;
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      g.fillRect(262 + Math.cos(a) * 34 - 4, 66 + Math.sin(a) * 34 - 4, 8, 8);
    }
    g.fillStyle = '#fff';
    g.fillRect(256, 60, 12, 12);
  },
};

function wrapLines(g: CanvasRenderingContext2D, s: string, maxW: number): string[] {
  const out: string[] = [];
  let line = '';
  for (const word of s.split(' ')) {
    const next = line ? `${line} ${word}` : word;
    if (g.measureText(next).width > maxW && line) {
      out.push(line);
      line = word;
    } else line = next;
  }
  if (line) out.push(line);
  return out;
}

/** Painted cover art, with a procedural fallback if the image is missing. */
export function cover(meta: GameMeta): string {
  return artUrl(`covers/${meta.id}.webp`);
}

/** Procedural box art used only if a painted cover fails to load. */
export function fallbackCover(meta: GameMeta): string {
  const hit = cache.get(meta.id);
  if (hit) return hit;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  const grad = g.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, meta.colors[0]);
  grad.addColorStop(1, meta.colors[1]);
  g.fillStyle = grad;
  g.fillRect(0, 0, W, H);
  g.fillStyle = 'rgba(255,255,255,0.05)';
  for (let y = 0; y < H; y += 8) for (let x = (y / 8) % 2 ? 0 : 8; x < W; x += 16) g.fillRect(x, y, 8, 8);
  MOTIFS[meta.genre](g, 'rgba(255,255,255,0.85)');
  g.font = `16px ${PIXEL_FONT}`;
  g.textBaseline = 'top';
  const lines = wrapLines(g, meta.title.toUpperCase(), 200);
  lines.forEach((line, i) => {
    const y = H - 24 - (lines.length - i) * 22;
    g.fillStyle = 'rgba(0,0,0,0.55)';
    g.fillText(line, 16 + 2, y + 2);
    g.fillStyle = '#fff';
    g.fillText(line, 16, y);
  });
  g.font = `8px ${PIXEL_FONT}`;
  g.fillStyle = 'rgba(255,255,255,0.75)';
  g.fillText(`${meta.year}  ${meta.genre.toUpperCase()}`, 16, H - 20);
  g.fillStyle = 'rgba(0,0,0,0.18)';
  for (let y = 0; y < H; y += 2) g.fillRect(0, y, W, 1);
  const url = c.toDataURL('image/png');
  cache.set(meta.id, url);
  return url;
}
