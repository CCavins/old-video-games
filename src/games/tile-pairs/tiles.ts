import { circle, rect, strokeRect, text } from '../../shared/draw';

export type Suit = 'dots' | 'bamboo' | 'chars' | 'wind' | 'dragon' | 'flower' | 'season';

export interface TileKind {
  id: number;
  suit: Suit;
  rank: number;
  group: number;
  label: string;
}

export const TW = 38;
export const TH = 48;
export const DEPTH = 4;

/** Build the 42 distinct tile kinds. */
function buildKinds(): TileKind[] {
  const out: TileKind[] = [];
  let id = 0;
  let group = 0;

  for (let r = 1; r <= 9; r++) out.push({ id: id++, suit: 'dots', rank: r, group: group++, label: `${r} Dots` });
  for (let r = 1; r <= 9; r++) out.push({ id: id++, suit: 'bamboo', rank: r, group: group++, label: `${r} Bamboo` });
  for (let r = 1; r <= 9; r++) out.push({ id: id++, suit: 'chars', rank: r, group: group++, label: `${r} Marks` });

  const winds = ['East', 'South', 'West', 'North'];
  for (let r = 0; r < 4; r++) out.push({ id: id++, suit: 'wind', rank: r, group: group++, label: `${winds[r]} Wind` });

  const dragons = ['Red', 'Green', 'White'];
  for (let r = 0; r < 3; r++) out.push({ id: id++, suit: 'dragon', rank: r, group: group++, label: `${dragons[r]} Dragon` });

  const flowerGroup = group++;
  const flowers = ['Plum', 'Orchid', 'Mum', 'Reed'];
  for (let r = 0; r < 4; r++) out.push({ id: id++, suit: 'flower', rank: r, group: flowerGroup, label: `Flower: ${flowers[r]}` });

  const seasonGroup = group++;
  const seasons = ['Spring', 'Summer', 'Autumn', 'Winter'];
  for (let r = 0; r < 4; r++) out.push({ id: id++, suit: 'season', rank: r, group: seasonGroup, label: `Season: ${seasons[r]}` });

  return out;
}

export const TILE_KINDS: readonly TileKind[] = buildKinds();

/** Returns 72 matching pairs of kind IDs (144 tiles total). */
export function buildDeckPairs(): [number, number][] {
  const pairs: [number, number][] = [];
  // 34 regular kinds x 4 tiles = 2 pairs each (68 pairs)
  for (let k = 0; k < 34; k++) {
    pairs.push([k, k], [k, k]);
  }
  // 4 flowers (ids 34..37): 2 pairs
  pairs.push([34, 35], [36, 37]);
  // 4 seasons (ids 38..41): 2 pairs
  pairs.push([38, 39], [40, 41]);
  return pairs;
}

export function kindsMatch(a: number, b: number): boolean {
  return TILE_KINDS[a].group === TILE_KINDS[b].group;
}

export interface DrawTileOpts {
  selected?: boolean;
  hint?: boolean;
  hovered?: boolean;
  free?: boolean;
  layer?: number;
}

const LAYER_SHADE = ['#f6efe0', '#faf4e6', '#fcf8ee', '#fffcf5', '#ffffff'];

export function drawTile(
  g: CanvasRenderingContext2D,
  kindId: number,
  x: number,
  y: number,
  opts: DrawTileOpts = {},
): void {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const d = DEPTH;
  const layer = opts.layer ?? 0;

  // Drop shadow on board / lower layer
  g.fillStyle = 'rgba(0, 0, 0, 0.28)';
  g.fillRect(rx + d + 2, ry + d + 2, TW, TH);

  // 3D right side (jade green backing + ivory rim)
  rect(g, rx + TW, ry + 1, 2, TH, '#d6ccb4');
  rect(g, rx + TW + 2, ry + 2, d - 2, TH, '#226b52');
  // 3D bottom side
  rect(g, rx + 1, ry + TH, TW, 2, '#c8bca0');
  rect(g, rx + 2, ry + TH + 2, TW, d - 2, '#174f3c');
  // Corner fill
  rect(g, rx + TW, ry + TH, 2, 2, '#c8bca0');
  rect(g, rx + TW + 2, ry + TH + 2, d - 2, d - 2, '#113c2d');

  // Tile face
  const face = opts.selected
    ? '#fff6cc'
    : opts.hint
      ? '#dff8ff'
      : opts.hovered && opts.free
        ? '#fffdf2'
        : (LAYER_SHADE[layer] ?? '#ffffff');
  rect(g, rx, ry, TW, TH, face);

  // Face bevel highlight & border
  rect(g, rx + 1, ry + 1, TW - 2, 1, '#ffffff');
  rect(g, rx + 1, ry + 1, 1, TH - 2, '#ffffff');
  strokeRect(g, rx, ry, TW, TH, '#4a4234');

  // Selection / hint / hover outline
  if (opts.selected) {
    strokeRect(g, rx - 1, ry - 1, TW + 2, TH + 2, '#ffcc00');
    strokeRect(g, rx, ry, TW, TH, '#ff9900');
  } else if (opts.hint) {
    strokeRect(g, rx - 1, ry - 1, TW + 2, TH + 2, '#00e5ff');
    strokeRect(g, rx, ry, TW, TH, '#00a8cc');
  } else if (opts.hovered && opts.free) {
    strokeRect(g, rx, ry, TW, TH, '#d4a017');
  }

  // Draw face art
  const k = TILE_KINDS[kindId];
  switch (k.suit) {
    case 'dots':
      drawDots(g, rx, ry, k.rank);
      break;
    case 'bamboo':
      drawBamboo(g, rx, ry, k.rank);
      break;
    case 'chars':
      drawChars(g, rx, ry, k.rank);
      break;
    case 'wind':
      drawWind(g, rx, ry, k.rank);
      break;
    case 'dragon':
      drawDragon(g, rx, ry, k.rank);
      break;
    case 'flower':
      drawFlower(g, rx, ry, k.rank);
      break;
    case 'season':
      drawSeason(g, rx, ry, k.rank);
      break;
  }
}

function drawDot(g: CanvasRenderingContext2D, cx: number, cy: number, r: number, color: string): void {
  circle(g, cx, cy, r, color);
  circle(g, cx, cy, Math.max(1.2, r - 2), '#faf4e6');
  circle(g, cx, cy, Math.max(0.8, r - 3.2), color);
}

const DOT_LAYOUTS: readonly (readonly [number, number, string][])[] = [
  [],
  // 1: big center medallion
  [[0.5, 0.52, '#c82020']],
  // 2
  [[0.5, 0.3, '#1e6e43'], [0.5, 0.72, '#1d4d8f']],
  // 3
  [[0.28, 0.26, '#1d4d8f'], [0.5, 0.5, '#c82020'], [0.72, 0.74, '#1e6e43']],
  // 4
  [[0.3, 0.3, '#1d4d8f'], [0.7, 0.3, '#1e6e43'], [0.3, 0.72, '#1e6e43'], [0.7, 0.72, '#1d4d8f']],
  // 5
  [[0.28, 0.27, '#1d4d8f'], [0.72, 0.27, '#1e6e43'], [0.5, 0.51, '#c82020'], [0.28, 0.75, '#1e6e43'], [0.72, 0.75, '#1d4d8f']],
  // 6
  [[0.32, 0.25, '#1e6e43'], [0.68, 0.25, '#1e6e43'], [0.32, 0.55, '#c82020'], [0.68, 0.55, '#c82020'], [0.32, 0.78, '#c82020'], [0.68, 0.78, '#c82020']],
  // 7
  [[0.26, 0.22, '#1e6e43'], [0.5, 0.3, '#1e6e43'], [0.74, 0.38, '#1e6e43'], [0.32, 0.6, '#c82020'], [0.68, 0.6, '#c82020'], [0.32, 0.8, '#c82020'], [0.68, 0.8, '#c82020']],
  // 8
  [
    [0.32, 0.22, '#1d4d8f'], [0.68, 0.22, '#1d4d8f'],
    [0.32, 0.42, '#1d4d8f'], [0.68, 0.42, '#1d4d8f'],
    [0.32, 0.62, '#1d4d8f'], [0.68, 0.62, '#1d4d8f'],
    [0.32, 0.82, '#1d4d8f'], [0.68, 0.82, '#1d4d8f'],
  ],
  // 9
  [
    [0.24, 0.24, '#1e6e43'], [0.5, 0.24, '#1e6e43'], [0.76, 0.24, '#1e6e43'],
    [0.24, 0.51, '#c82020'], [0.5, 0.51, '#c82020'], [0.76, 0.51, '#c82020'],
    [0.24, 0.78, '#1d4d8f'], [0.5, 0.78, '#1d4d8f'], [0.76, 0.78, '#1d4d8f'],
  ],
];

function drawDots(g: CanvasRenderingContext2D, x: number, y: number, rank: number): void {
  if (rank === 1) {
    const cx = x + TW / 2;
    const cy = y + TH / 2 + 1;
    circle(g, cx, cy, 12, '#1e6e43');
    circle(g, cx, cy, 9.5, '#faf4e6');
    circle(g, cx, cy, 7.5, '#c82020');
    circle(g, cx, cy, 4, '#f5c542');
    circle(g, cx, cy, 2, '#c82020');
    return;
  }
  const r = rank <= 4 ? 5.2 : rank <= 6 ? 4.4 : 3.8;
  for (const [fx, fy, col] of DOT_LAYOUTS[rank]) {
    drawDot(g, x + fx * TW, y + fy * TH, r, col);
  }
}

function drawStick(g: CanvasRenderingContext2D, x: number, y: number, h: number, color: string): void {
  rect(g, x - 2, y, 4, h, color);
  rect(g, x - 1, y + 1, 1, h - 2, '#ffffff44');
  rect(g, x - 2, y + Math.floor(h / 2), 4, 1, '#faf4e6');
}

function drawBamboo(g: CanvasRenderingContext2D, x: number, y: number, rank: number): void {
  if (rank === 1) {
    // Stylized jade crane/crest emblem
    const cx = x + TW / 2;
    const cy = y + TH / 2;
    circle(g, cx, cy - 6, 6, '#1e6e43');
    rect(g, cx - 2, cy - 11, 4, 2, '#c82020');
    rect(g, cx - 8, cy, 16, 4, '#1e6e43');
    rect(g, cx - 5, cy + 4, 10, 6, '#1d4d8f');
    rect(g, cx - 9, cy + 10, 18, 3, '#c82020');
    return;
  }
  const G = '#1e6e43';
  const B = '#1d4d8f';
  const R = '#c82020';
  const stick = (fx: number, fy: number, h: number, c: string): void => {
    drawStick(g, Math.round(x + fx * TW), Math.round(y + fy * TH), h, c);
  };
  if (rank === 2) {
    stick(0.5, 0.16, 13, B);
    stick(0.5, 0.54, 13, G);
  } else if (rank === 3) {
    stick(0.5, 0.16, 13, B);
    stick(0.32, 0.54, 13, G);
    stick(0.68, 0.54, 13, G);
  } else if (rank === 4) {
    stick(0.32, 0.16, 13, B);
    stick(0.68, 0.16, 13, G);
    stick(0.32, 0.54, 13, G);
    stick(0.68, 0.54, 13, B);
  } else if (rank === 5) {
    stick(0.26, 0.16, 13, G);
    stick(0.74, 0.16, 13, B);
    stick(0.5, 0.36, 13, R);
    stick(0.26, 0.56, 13, B);
    stick(0.74, 0.56, 13, G);
  } else if (rank === 6) {
    for (const fx of [0.26, 0.5, 0.74]) {
      stick(fx, 0.16, 13, G);
      stick(fx, 0.55, 13, B);
    }
  } else if (rank === 7) {
    stick(0.5, 0.11, 10, R);
    for (const fx of [0.26, 0.5, 0.74]) {
      stick(fx, 0.38, 10, G);
      stick(fx, 0.66, 10, B);
    }
  } else if (rank === 8) {
    for (const fx of [0.2, 0.4, 0.6, 0.8]) {
      stick(fx, 0.16, 13, G);
      stick(fx, 0.55, 13, B);
    }
  } else if (rank === 9) {
    for (const [fx, c] of [[0.26, R], [0.5, B], [0.74, G]] as const) {
      stick(fx, 0.11, 10, c);
      stick(fx, 0.39, 10, c);
      stick(fx, 0.67, 10, c);
    }
  }
}

function drawChars(g: CanvasRenderingContext2D, x: number, y: number, rank: number): void {
  // Bold numeral in top half + classic red seal motif in bottom half
  text(g, String(rank), x + TW / 2, y + 6, { size: 16, color: '#1b3158', align: 'center' });
  // Decorative red character-style seal
  const sx = x + 8;
  const sy = y + 27;
  rect(g, sx, sy, 22, 2, '#c82020');
  rect(g, sx + 10, sy, 2, 13, '#c82020');
  rect(g, sx + 3, sy + 5, 16, 2, '#c82020');
  rect(g, sx + 3, sy + 5, 2, 8, '#c82020');
  rect(g, sx + 17, sy + 5, 2, 8, '#c82020');
  rect(g, sx + 5, sy + 11, 12, 2, '#c82020');
}

function drawWind(g: CanvasRenderingContext2D, x: number, y: number, rank: number): void {
  const letters = ['E', 'S', 'W', 'N'];
  const cx = x + TW / 2;
  const cy = y + TH / 2;
  strokeRect(g, x + 5, y + 5, TW - 10, TH - 10, '#2a4d7a');
  text(g, letters[rank], cx, cy - 8, { size: 16, color: '#12284a', align: 'center' });
  // Small compass tick pointing in direction
  if (rank === 0) rect(g, x + TW - 8, cy - 2, 4, 4, '#c82020');
  else if (rank === 1) rect(g, cx - 2, y + TH - 8, 4, 4, '#c82020');
  else if (rank === 2) rect(g, x + 4, cy - 2, 4, 4, '#c82020');
  else rect(g, cx - 2, y + 4, 4, 4, '#c82020');
}

function drawDragon(g: CanvasRenderingContext2D, x: number, y: number, rank: number): void {
  const cx = x + TW / 2;
  const cy = y + TH / 2;
  if (rank === 0) {
    // Red Dragon: crimson emblem
    rect(g, cx - 10, cy - 11, 20, 14, '#c82020');
    rect(g, cx - 7, cy - 8, 14, 8, '#faf4e6');
    rect(g, cx - 2, cy - 16, 4, 32, '#c82020');
  } else if (rank === 1) {
    // Green Dragon: jade double-chevron / crest
    strokeRect(g, x + 6, y + 7, TW - 12, TH - 14, '#1e6e43');
    rect(g, cx - 8, cy - 9, 16, 3, '#1e6e43');
    rect(g, cx - 8, cy - 2, 16, 3, '#1e6e43');
    rect(g, cx - 8, cy + 5, 16, 3, '#1e6e43');
    rect(g, cx - 2, cy - 12, 4, 24, '#1e6e43');
  } else {
    // White Dragon: classic blue ornate frame
    strokeRect(g, x + 5, y + 6, TW - 10, TH - 12, '#1d4d8f');
    strokeRect(g, x + 8, y + 9, TW - 16, TH - 18, '#1d4d8f');
    rect(g, x + 5, y + 6, 4, 4, '#1d4d8f');
    rect(g, x + TW - 9, y + 6, 4, 4, '#1d4d8f');
    rect(g, x + 5, y + TH - 10, 4, 4, '#1d4d8f');
    rect(g, x + TW - 9, y + TH - 10, 4, 4, '#1d4d8f');
  }
}

function drawFlower(g: CanvasRenderingContext2D, x: number, y: number, rank: number): void {
  const colors = ['#d93870', '#8c38c8', '#e07a1a', '#268a5c'];
  const col = colors[rank];
  const cx = x + TW / 2;
  const cy = y + TH / 2 + 3;
  text(g, `F${rank + 1}`, x + 4, y + 4, { size: 8, color: '#9a2050' });
  // 5-petal blossom
  for (let i = 0; i < 5; i++) {
    const a = (i * Math.PI * 2) / 5 - Math.PI / 2;
    circle(g, cx + Math.cos(a) * 6.5, cy + Math.sin(a) * 6.5, 4.2, col);
  }
  circle(g, cx, cy, 3.5, '#f5c542');
}

function drawSeason(g: CanvasRenderingContext2D, x: number, y: number, rank: number): void {
  const cx = x + TW / 2;
  const cy = y + TH / 2 + 3;
  text(g, `S${rank + 1}`, x + 4, y + 4, { size: 8, color: '#1b5a7a' });
  if (rank === 0) {
    // Spring: green sprout
    rect(g, cx - 1, cy - 2, 2, 12, '#1e6e43');
    circle(g, cx - 5, cy - 3, 4.5, '#3aa856');
    circle(g, cx + 5, cy - 5, 4.5, '#3aa856');
  } else if (rank === 1) {
    // Summer: bright sun
    circle(g, cx, cy, 7, '#e69500');
    circle(g, cx, cy, 4.5, '#ffd43b');
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      rect(g, cx + Math.cos(a) * 9 - 1, cy + Math.sin(a) * 9 - 1, 2, 2, '#d95b00');
    }
  } else if (rank === 2) {
    // Autumn: russet leaf
    circle(g, cx, cy - 3, 6, '#c84b18');
    circle(g, cx - 5, cy + 2, 4, '#d97718');
    circle(g, cx + 5, cy + 2, 4, '#d97718');
    rect(g, cx - 1, cy + 5, 2, 7, '#6b3a1a');
  } else {
    // Winter: blue snowflake
    rect(g, cx - 9, cy - 1, 18, 2, '#2a7ab8');
    rect(g, cx - 1, cy - 9, 2, 18, '#2a7ab8');
    for (const dx of [-6, 4]) for (const dy of [-6, 4]) rect(g, cx + dx, cy + dy, 2, 2, '#58a8e0');
    circle(g, cx, cy, 3, '#a8dcff');
  }
}
