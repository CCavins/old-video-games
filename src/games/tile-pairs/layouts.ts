export interface Slot {
  gx: number;
  gy: number;
  gz: number;
}

export interface LayoutDef {
  name: string;
  slots: readonly Slot[];
}

function buildTurtle(): Slot[] {
  const s: Slot[] = [];
  const row = (gy: number, xs: number[], gz = 0): void => {
    for (const gx of xs) s.push({ gx, gy, gz });
  };
  const range = (a: number, b: number): number[] => {
    const out: number[] = [];
    for (let x = a; x <= b; x += 2) out.push(x);
    return out;
  };
  // Layer 0 (87 tiles)
  row(0, range(2, 24), 0);   // 12
  row(2, range(6, 20), 0);   // 8
  row(4, range(4, 22), 0);   // 10
  row(6, range(2, 24), 0);   // 12
  row(8, range(2, 24), 0);   // 12
  row(10, range(4, 22), 0);  // 10
  row(12, range(6, 20), 0);  // 8
  row(14, range(2, 24), 0);  // 12
  s.push({ gx: 0, gy: 7, gz: 0 });   // left wing (1)
  s.push({ gx: 26, gy: 7, gz: 0 });  // right wing (2)
  s.push({ gx: 28, gy: 7, gz: 0 });
  // Layer 1 (6x6 = 36 tiles)
  for (let gy = 2; gy <= 12; gy += 2) row(gy, range(8, 18), 1);
  // Layer 2 (4x4 = 16 tiles)
  for (let gy = 4; gy <= 10; gy += 2) row(gy, range(10, 16), 2);
  // Layer 3 (2x2 = 4 tiles)
  for (let gy = 6; gy <= 8; gy += 2) row(gy, range(12, 14), 3);
  // Layer 4 (1 tile)
  s.push({ gx: 13, gy: 7, gz: 4 });
  return s;
}

function buildPyramid(): Slot[] {
  const s: Slot[] = [];
  // Layer 0: 12x8 = 96
  for (let gy = 0; gy <= 14; gy += 2) {
    for (let gx = 2; gx <= 24; gx += 2) s.push({ gx, gy, gz: 0 });
  }
  // Layer 1: 8x4 = 32
  for (let gy = 4; gy <= 10; gy += 2) {
    for (let gx = 6; gx <= 20; gx += 2) s.push({ gx, gy, gz: 1 });
  }
  // Layer 2: 6x2 = 12
  for (let gy = 6; gy <= 8; gy += 2) {
    for (let gx = 8; gx <= 18; gx += 2) s.push({ gx, gy, gz: 2 });
  }
  // Layer 3: 2x2 = 4
  for (let gy = 6; gy <= 8; gy += 2) {
    for (let gx = 12; gx <= 14; gx += 2) s.push({ gx, gy, gz: 3 });
  }
  return s;
}

function buildFortress(): Slot[] {
  const s: Slot[] = [];
  // Layer 0: 14x6 = 84
  for (let gy = 2; gy <= 12; gy += 2) {
    for (let gx = 0; gx <= 26; gx += 2) s.push({ gx, gy, gz: 0 });
  }
  // Layer 1: 10x4 = 40
  for (let gy = 4; gy <= 10; gy += 2) {
    for (let gx = 4; gx <= 22; gx += 2) s.push({ gx, gy, gz: 1 });
  }
  // Layer 2: 4 corner towers (2x2 each = 16) + center 2x2 (4) = 20
  const towers: [number, number][] = [[4, 4], [20, 4], [4, 8], [20, 8], [12, 6]];
  for (const [tx, ty] of towers) {
    for (let dy = 0; dy <= 2; dy += 2) {
      for (let dx = 0; dx <= 2; dx += 2) s.push({ gx: tx + dx, gy: ty + dy, gz: 2 });
    }
  }
  return s;
}

export const LAYOUTS: readonly LayoutDef[] = [
  { name: 'Turtle', slots: buildTurtle() },
  { name: 'Pyramid', slots: buildPyramid() },
  { name: 'Fortress', slots: buildFortress() },
];
