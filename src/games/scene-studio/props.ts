import { artImage } from '../../shared/assets';

type G = CanvasRenderingContext2D;

const PROP_ART = [
  'scene/props/crate.png', 'scene/props/barrel.png', 'scene/props/lamppost.png', 'scene/props/car.png',
  'scene/props/tree.png', 'scene/props/rocket.png', 'scene/props/sign.png', 'scene/props/hydrant.png',
  'scene/props/bench.png', 'scene/props/trash-can.png', 'scene/props/cone.png', 'scene/props/mailbox.png',
  'scene/props/treasure.png', 'scene/props/boulder.png', 'scene/props/console.png', 'scene/props/ladder.png',
];

function r(g: G, c: string, x: number, y: number, w: number, h: number): void {
  g.fillStyle = c;
  g.fillRect(x, y, w, h);
}
function d(g: G, c: string, x: number, y: number, rad: number): void {
  g.fillStyle = c;
  g.beginPath();
  g.arc(x, y, rad, 0, Math.PI * 2);
  g.fill();
}
function p(g: G, c: string, pts: number[]): void {
  g.fillStyle = c;
  g.beginPath();
  g.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
  g.closePath();
  g.fill();
}
function outline(g: G, x: number, y: number, w: number, h: number): void {
  g.strokeStyle = '#000';
  g.lineWidth = 2;
  g.strokeRect(x, y, w, h);
}

export interface PropDef { name: string; w: number; h: number; draw: (g: G) => void }

/** Props draw with origin at bottom-center. */
export const PROPS: PropDef[] = [
  {
    name: 'Crate', w: 40, h: 40, draw: (g) => {
      r(g, '#c08a4a', -20, -40, 40, 40);
      r(g, '#8a5a2a', -20, -40, 40, 5); r(g, '#8a5a2a', -20, -5, 40, 5);
      g.strokeStyle = '#8a5a2a'; g.lineWidth = 4;
      g.beginPath(); g.moveTo(-17, -35); g.lineTo(17, -5); g.stroke();
      outline(g, -20, -40, 40, 40);
    },
  },
  {
    name: 'Barrel', w: 32, h: 42, draw: (g) => {
      r(g, '#a05a2a', -16, -42, 32, 42);
      r(g, '#c87a3a', -10, -42, 6, 42);
      r(g, '#555', -16, -36, 32, 4); r(g, '#555', -16, -8, 32, 4);
      outline(g, -16, -42, 32, 42);
    },
  },
  {
    name: 'Lamppost', w: 26, h: 120, draw: (g) => {
      r(g, '#333', -8, -6, 16, 6);
      r(g, '#444', -3, -110, 6, 104);
      r(g, '#333', -12, -114, 24, 6);
      g.fillStyle = '#ffee88aa';
      g.beginPath(); g.moveTo(-10, -108); g.lineTo(10, -108); g.lineTo(30, -10); g.lineTo(-30, -10); g.closePath(); g.globalAlpha = 0.2; g.fill(); g.globalAlpha = 1;
      d(g, '#fff6a0', 0, -104, 7);
    },
  },
  {
    name: 'Car', w: 96, h: 40, draw: (g) => {
      r(g, '#d03030', -48, -26, 96, 18);
      p(g, '#d03030', [-28, -26, -18, -40, 22, -40, 34, -26]);
      p(g, '#a0d8ff', [-22, -27, -15, -37, -2, -37, -2, -27]);
      p(g, '#a0d8ff', [2, -27, 2, -37, 19, -37, 28, -27]);
      r(g, '#ffee66', 42, -22, 6, 5);
      d(g, '#222', -28, -8, 9); d(g, '#aaa', -28, -8, 4);
      d(g, '#222', 28, -8, 9); d(g, '#aaa', 28, -8, 4);
    },
  },
  {
    name: 'Tree', w: 70, h: 110, draw: (g) => {
      r(g, '#6a4424', -7, -50, 14, 50);
      d(g, '#2e8a30', 0, -70, 32); d(g, '#3aa03a', -16, -82, 20); d(g, '#3aa03a', 14, -90, 18); d(g, '#2e8a30', 0, -100, 16);
    },
  },
  {
    name: 'Rocket', w: 40, h: 110, draw: (g) => {
      p(g, '#d03030', [-20, 0, -12, -30, -12, 0]); p(g, '#d03030', [20, 0, 12, -30, 12, 0]);
      r(g, '#e8e8f0', -12, -86, 24, 86);
      p(g, '#d03030', [-12, -86, 0, -110, 12, -86]);
      d(g, '#4aa0ff', 0, -60, 7); d(g, '#c0e8ff', -2, -62, 2);
      r(g, '#888', -12, -20, 24, 3);
    },
  },
  {
    name: 'Sign', w: 64, h: 70, draw: (g) => {
      r(g, '#6a4424', -3, -40, 6, 40);
      r(g, '#f0d050', -32, -70, 64, 32); outline(g, -32, -70, 64, 32);
      g.fillStyle = '#222'; g.font = 'bold 12px "Comic Sans MS", "Chalkboard SE", cursive'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('KEEP OUT', 0, -54);
    },
  },
  {
    name: 'Hydrant', w: 24, h: 34, draw: (g) => {
      r(g, '#d02a2a', -9, -28, 18, 28); r(g, '#d02a2a', -14, -20, 28, 6);
      d(g, '#d02a2a', 0, -28, 9); r(g, '#a01a1a', -12, -4, 24, 4); r(g, '#ffaaaa', -6, -26, 3, 20);
    },
  },
  {
    name: 'Bench', w: 80, h: 34, draw: (g) => {
      r(g, '#333', -36, -16, 4, 16); r(g, '#333', 32, -16, 4, 16);
      r(g, '#9a6a3a', -40, -18, 80, 5); r(g, '#9a6a3a', -40, -34, 80, 5); r(g, '#9a6a3a', -40, -26, 80, 5);
      r(g, '#333', -36, -34, 4, 18); r(g, '#333', 32, -34, 4, 18);
    },
  },
  {
    name: 'Trash Can', w: 30, h: 40, draw: (g) => {
      p(g, '#8a9098', [-13, 0, -15, -36, 15, -36, 13, 0]);
      for (let i = -9; i <= 9; i += 6) r(g, '#6a7078', i, -32, 2, 30);
      r(g, '#a0a8b0', -17, -40, 34, 5); r(g, '#6a7078', -4, -44, 8, 4);
    },
  },
  {
    name: 'Cone', w: 26, h: 34, draw: (g) => {
      r(g, '#ff7a1a', -13, -4, 26, 4);
      p(g, '#ff7a1a', [-10, -4, -2, -34, 2, -34, 10, -4]);
      p(g, '#ffffff', [-7, -14, -5, -22, 5, -22, 7, -14]);
    },
  },
  {
    name: 'Mailbox', w: 30, h: 46, draw: (g) => {
      r(g, '#2a4ab0', -15, -40, 30, 40);
      g.fillStyle = '#2a4ab0'; g.beginPath(); g.arc(0, -40, 15, Math.PI, 0); g.fill();
      r(g, '#111', -9, -40, 18, 3); r(g, '#ffffff', -10, -24, 20, 6);
    },
  },
  {
    name: 'Treasure', w: 44, h: 34, draw: (g) => {
      r(g, '#8a4a1a', -22, -22, 44, 22);
      g.fillStyle = '#a05a24'; g.beginPath(); g.ellipse(0, -22, 22, 12, 0, Math.PI, 0); g.fill();
      r(g, '#ffd040', -22, -24, 44, 3); r(g, '#ffd040', -4, -26, 8, 10);
      d(g, '#ffee88', -12, -30, 3); d(g, '#ffee88', 10, -31, 2);
    },
  },
  {
    name: 'Boulder', w: 60, h: 40, draw: (g) => {
      g.fillStyle = '#7a7a80'; g.beginPath(); g.ellipse(0, -18, 30, 20, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#9a9aa0'; g.beginPath(); g.ellipse(-8, -26, 12, 7, -0.3, 0, Math.PI * 2); g.fill();
      r(g, '#5a5a60', 4, -14, 14, 2);
    },
  },
  {
    name: 'Console', w: 70, h: 60, draw: (g) => {
      r(g, '#555a66', -35, -40, 70, 40);
      p(g, '#666b78', [-35, -40, -28, -60, 28, -60, 35, -40]);
      r(g, '#0a2a10', -22, -57, 44, 14);
      for (let i = 0; i < 5; i++) d(g, ['#ff4040', '#ffd040', '#40ff70'][i % 3], -24 + i * 12, -28, 4);
      r(g, '#333', -26, -16, 52, 6);
    },
  },
  {
    name: 'Ladder', w: 34, h: 110, draw: (g) => {
      r(g, '#b07a3a', -16, -110, 5, 110); r(g, '#b07a3a', 11, -110, 5, 110);
      for (let y = -100; y < 0; y += 16) r(g, '#c88a4a', -12, y, 24, 4);
    },
  },
];

export function drawProp(g: G, kind: number, x: number, y: number, s: number, flip: boolean): void {
  const def = PROPS[kind];
  if (!def) return;
  g.save();
  g.translate(x, y);
  g.scale(flip ? -s : s, s);
  const img = artImage(PROP_ART[kind] ?? '');
  if (img) {
    const h = def.h;
    const w = Math.max(def.w, h * (img.naturalWidth / img.naturalHeight));
    g.imageSmoothingEnabled = true;
    g.drawImage(img, -w / 2, -h, w, h);
  } else def.draw(g);
  g.restore();
}
