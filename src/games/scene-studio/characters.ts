import { artImage } from '../../shared/assets';

type G = CanvasRenderingContext2D;

interface Look {
  skin: string;
  torso: string;
  legs: string;
  arms: string;
  boots: string;
  gloves: string;
  cape?: string;
  mask?: string;
  emblem?: string;
  belt?: string;
  hat?: 'cap' | 'fedora' | 'ears' | 'antenna' | 'goggles';
  coat?: string;
  robot?: boolean;
  tail?: string;
  snout?: boolean;
  pack?: boolean;
}

export interface CharDef {
  name: string;
  anims: string[];
  flies: boolean;
  run: boolean;
  scale: number;
  look: Look | null;
}

export const CHARS: CharDef[] = [
  {
    name: 'Masked Meteor', anims: ['Idle', 'Run', 'Fly', 'Punch'], flies: true, run: true, scale: 1,
    look: { skin: '#f0c090', torso: '#2a5ad0', legs: '#2a5ad0', arms: '#2a5ad0', boots: '#d02a2a', gloves: '#d02a2a', cape: '#d02a2a', mask: '#111111', emblem: '#ffd040', belt: '#ffd040' },
  },
  {
    name: 'Bolt-9', anims: ['Idle', 'Walk', 'Jump', 'Laser'], flies: false, run: false, scale: 1,
    look: { skin: '#a8b0bc', torso: '#8a929e', legs: '#6a727e', arms: '#6a727e', boots: '#4a525e', gloves: '#4a525e', robot: true, hat: 'antenna', emblem: '#40ff70' },
  },
  {
    name: 'Dr. Sprocket', anims: ['Idle', 'Walk', 'Jetpack', 'Zap Ray'], flies: true, run: false, scale: 1,
    look: { skin: '#9ad070', torso: '#6a2a9a', legs: '#3a1a5a', arms: '#6a2a9a', boots: '#222222', gloves: '#222222', coat: '#e8e8f0', hat: 'goggles', pack: true },
  },
  {
    name: 'Penny Scoop', anims: ['Idle', 'Walk', 'Jump', 'Photo'], flies: false, run: false, scale: 0.95,
    look: { skin: '#e8b080', torso: '#ffffff', legs: '#3a3a4a', arms: '#b08a50', boots: '#5a3a1a', gloves: '#e8b080', coat: '#c09a5a', hat: 'fedora' },
  },
  {
    name: 'Krag the Lizard', anims: ['Idle', 'Stomp', 'Leap', 'Roar'], flies: false, run: false, scale: 1.25,
    look: { skin: '#4aa040', torso: '#4aa040', legs: '#3a8a30', arms: '#3a8a30', boots: '#2a6a20', gloves: '#3a8a30', tail: '#3a8a30', snout: true, emblem: '#d8e870' },
  },
  {
    name: 'Velvet Paw', anims: ['Idle', 'Sneak', 'Leap', 'Swipe'], flies: false, run: false, scale: 0.95,
    look: { skin: '#e0b090', torso: '#1a1a22', legs: '#1a1a22', arms: '#1a1a22', boots: '#5a2a6a', gloves: '#5a2a6a', mask: '#5a2a6a', hat: 'ears', tail: '#1a1a22', belt: '#5a2a6a' },
  },
  { name: 'Boo Bixby', anims: ['Idle', 'Float', 'Swoop', 'Boo!'], flies: true, run: false, scale: 1, look: null },
  {
    name: 'Sparky Jr.', anims: ['Idle', 'Run', 'Jump', 'Kick'], flies: false, run: true, scale: 0.78,
    look: { skin: '#f0c090', torso: '#30a050', legs: '#2a50b0', arms: '#f0c090', boots: '#ffffff', gloves: '#f0c090', hat: 'cap', emblem: '#ffd040' },
  },
];

interface Pose { lh: number; lk: number; rh: number; rk: number; ls: number; le: number; rs: number; re: number; lean: number; rot: number; dy: number; cape: number }

const WALK: number[][] = [
  [0.45, -0.1, -0.4, -0.5, -0.4, 0.4],
  [0.1, -0.6, 0.0, -0.1, 0, 0],
  [-0.4, -0.5, 0.45, -0.1, 0.4, -0.4],
  [0.0, -0.1, 0.1, -0.6, 0, 0],
];

function shade(c: string, f = 0.72): string {
  const n = parseInt(c.slice(1, 7), 16);
  const ch = (v: number): string => Math.round(v * f).toString(16).padStart(2, '0');
  return `#${ch((n >> 16) & 255)}${ch((n >> 8) & 255)}${ch(n & 255)}`;
}

function makePose(def: CharDef, anim: number, at: number): { p: Pose; frame: number } {
  const p: Pose = { lh: 0.08, lk: 0, rh: -0.08, rk: 0, ls: 0.12, le: 0.15, rs: -0.1, re: 0.2, lean: 0, rot: 0, dy: 0, cape: 0 };
  let frame = 0;
  if (anim === 0) {
    frame = Math.floor(at * 2.5) % 2;
    p.dy = frame;
    p.le = 0.15 + frame * 0.1;
  } else if (anim === 1) {
    const run = def.run;
    frame = Math.floor(at * (run ? 11 : 7)) % 4;
    const w = WALK[frame];
    const amp = run ? 1.5 : 1;
    p.lh = w[0] * amp; p.lk = w[1] * amp; p.rh = w[2] * amp; p.rk = w[3] * amp;
    p.ls = w[4] * amp; p.rs = w[5] * amp;
    p.le = p.re = run ? 1.3 : 0.35;
    p.lean = run ? 0.22 : 0.04;
    p.dy = frame % 2 ? -2 : 0;
    p.cape = run ? 1 : 0.5;
    if (def.name === 'Velvet Paw') { p.lean = 0.45; p.lk -= 0.4; p.rk -= 0.4; p.ls = 1.0; p.rs = 1.2; p.le = p.re = 1.2; }
  } else if (anim === 2) {
    if (def.flies) {
      frame = Math.floor(at * 6) % 2;
      p.rot = 1.3;
      p.lh = 0.05 + frame * 0.15; p.rh = -0.05 - frame * 0.1; p.lk = -0.2; p.rk = -0.1;
      p.rs = Math.PI; p.re = 0; p.ls = 0.2; p.le = 0.1;
      if (def.name === 'Dr. Sprocket') { p.rs = 1.6; p.ls = 1.4; p.rot = 0.6; }
      p.dy = -10 + Math.sin(at * 6) * 3;
      p.cape = 1;
    } else {
      const ph = (at % 0.8) / 0.8;
      if (ph < 0.15 || ph > 0.9) {
        frame = 0;
        p.lh = 0.7; p.lk = -1.3; p.rh = 0.6; p.rk = -1.2; p.ls = -0.7; p.rs = -0.6; p.le = p.re = 0.3; p.dy = 6;
      } else if (ph < 0.4) {
        frame = 1;
        p.lh = 0.1; p.rh = -0.15; p.rk = -0.3; p.ls = 2.8; p.rs = 2.6; p.le = p.re = 0.1;
        p.dy = -Math.sin(((ph - 0.15) / 0.75) * Math.PI) * 36;
      } else {
        frame = 2;
        p.lh = 1.1; p.lk = -1.7; p.rh = 0.9; p.rk = -1.6; p.ls = 1.2; p.rs = 1.0; p.le = p.re = 0.6;
        p.dy = -Math.sin(((ph - 0.15) / 0.75) * Math.PI) * 36;
      }
      p.cape = 0.8;
    }
  } else {
    frame = Math.floor(at * 7) % 4;
    p.lh = 0.35; p.lk = -0.2; p.rh = -0.3; p.rk = -0.1;
    const kick = def.name === 'Sparky Jr.';
    const roar = def.name === 'Krag the Lizard';
    if (kick) {
      p.ls = 0.6; p.le = 1.2; p.rs = -0.6; p.re = 0.6;
      if (frame === 1) { p.rh = 0.6; p.rk = -1.4; }
      else if (frame >= 2) { p.rh = 1.55; p.rk = 0; p.lean = -0.2; }
    } else if (roar) {
      p.lean = frame >= 1 ? -0.15 : 0.1;
      p.ls = frame >= 1 ? 2.4 : 0.8; p.rs = frame >= 1 ? 2.2 : 0.8; p.le = p.re = 0.6;
    } else if (def.name === 'Penny Scoop') {
      p.rs = 1.5; p.re = 1.2; p.ls = 1.3; p.le = 1.4;
    } else {
      p.ls = 0.9; p.le = 1.8;
      if (frame === 0) { p.rs = 0.9; p.re = 1.6; }
      else if (frame === 1) { p.rs = 0.3; p.re = 2.0; p.lean = -0.08; }
      else { p.rs = Math.PI / 2; p.re = 0; p.lean = 0.15; }
    }
  }
  return { p, frame };
}

function seg(g: G, c: string, w: number, x1: number, y1: number, x2: number, y2: number, cap: CanvasLineCap = 'round'): void {
  g.strokeStyle = c;
  g.lineWidth = w;
  g.lineCap = cap;
  g.beginPath();
  g.moveTo(x1, y1);
  g.lineTo(x2, y2);
  g.stroke();
}

function limb(g: G, x: number, y: number, a1: number, l1: number, rel: number, l2: number, w: number, c1: string, c2: string, cap: CanvasLineCap): [number, number, number] {
  const kx = x + Math.sin(a1) * l1;
  const ky = y + Math.cos(a1) * l1;
  const a2 = a1 + rel;
  const ex = kx + Math.sin(a2) * l2;
  const ey = ky + Math.cos(a2) * l2;
  seg(g, c1, w, x, y, kx, ky, cap);
  seg(g, c2, w, kx, ky, ex, ey, cap);
  return [ex, ey, a2];
}

function disc(g: G, c: string, x: number, y: number, r: number): void {
  g.fillStyle = c;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
}

function drawHumanoid(g: G, def: CharDef, L: Look, anim: number, at: number): void {
  const { p, frame } = makePose(def, anim, at);
  const cap: CanvasLineCap = L.robot ? 'butt' : 'round';
  const lw = L.robot ? 7 : L.snout ? 7 : 6;
  g.translate(0, p.dy);
  if (p.rot) {
    g.translate(0, -30);
    g.rotate(p.rot);
    g.translate(0, 30);
  }
  if (L.tail) {
    g.strokeStyle = L.tail;
    g.lineWidth = L.snout ? 7 : 3;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(-3, -30);
    const sw = Math.sin(at * 5) * 4;
    if (L.snout) g.quadraticCurveTo(-24, -24 + sw, -36, -4);
    else g.quadraticCurveTo(-20, -30 + sw, -22, -52 + sw);
    g.stroke();
  }
  if (L.pack && anim === 2) {
    const fl = 10 + (Math.floor(at * 20) % 2) * 6;
    g.fillStyle = '#ffb030';
    g.beginPath();
    g.moveTo(-14, -34);
    g.lineTo(-8, -34);
    g.lineTo(-11, -34 + fl + 6);
    g.closePath();
    g.fill();
  }
  const foot = (x: number, y: number, a: number, c: string): void => {
    g.save();
    g.translate(x, y);
    g.rotate(-a * 0.6);
    g.fillStyle = c;
    g.fillRect(-3, -2, L.snout ? 12 : 9, 4);
    g.restore();
  };
  const fl = limb(g, 0, -30, p.lh, 15, p.lk, 15, lw, shade(L.legs), shade(L.legs), cap);
  foot(fl[0], fl[1], fl[2], shade(L.boots));

  g.save();
  g.translate(0, -30);
  g.rotate(p.lean);
  if (L.cape) {
    const flow = p.cape;
    const wave = Math.sin(at * 12) * 3 * (flow + 0.3);
    g.fillStyle = shade(L.cape, 0.85);
    g.beginPath();
    g.moveTo(-5, -23);
    g.lineTo(3, -23);
    g.quadraticCurveTo(-6 - flow * 10, 0 + wave, -8 - flow * 22, 26 - flow * 14 + wave);
    g.lineTo(-14 - flow * 24, 22 - flow * 12 - wave);
    g.quadraticCurveTo(-12 - flow * 6, -6, -5, -23);
    g.fill();
  }
  if (L.pack) {
    g.fillStyle = '#888c96';
    g.fillRect(-15, -24, 7, 18);
    g.fillStyle = '#d04040';
    g.fillRect(-14, -26, 5, 3);
  }
  limb(g, 0, -21, p.ls, 12, p.le, 12, lw - 1, shade(L.arms), shade(L.gloves), cap);
  g.restore();

  const fr = limb(g, 0, -30, p.rh, 15, p.rk, 15, lw, L.legs, L.legs, cap);
  foot(fr[0], fr[1], fr[2], L.boots);
  if (anim === 3 && def.name === 'Sparky Jr.' && frame >= 2) {
    for (let i = 0; i < 3; i++) seg(g, '#ffffff', 2, fr[0] + 6, fr[1] - 6 + i * 6, fr[0] + 16, fr[1] - 6 + i * 6);
  }

  g.save();
  g.translate(0, -30);
  g.rotate(p.lean);
  if (L.robot) {
    g.fillStyle = L.torso;
    g.fillRect(-9, -25, 18, 25);
    g.fillStyle = '#5a626e';
    g.fillRect(-6, -20, 12, 8);
    for (let i = 0; i < 3; i++) disc(g, ['#ff4040', '#ffd040', '#40ff70'][(i + Math.floor(at * 3)) % 3], -4 + i * 4, -16, 1.5);
  } else {
    g.fillStyle = L.torso;
    g.beginPath();
    g.roundRect(L.snout ? -9 : -7, -25, L.snout ? 18 : 14, 27, 5);
    g.fill();
    if (L.snout && L.emblem) {
      g.fillStyle = L.emblem;
      g.beginPath();
      g.roundRect(-2, -20, 10, 20, 4);
      g.fill();
    }
  }
  if (L.coat) {
    g.fillStyle = L.coat;
    g.beginPath();
    g.moveTo(-8, -24);
    g.lineTo(8, -24);
    g.lineTo(11, 12);
    g.lineTo(-11, 12);
    g.closePath();
    g.fill();
    g.fillStyle = L.torso;
    g.beginPath();
    g.moveTo(1, -24);
    g.lineTo(6, -24);
    g.lineTo(3, -10);
    g.closePath();
    g.fill();
  }
  if (L.belt) {
    g.fillStyle = L.belt;
    g.fillRect(-7, -4, 14, 3);
  }
  if (L.emblem && !L.robot && !L.snout) {
    g.fillStyle = L.emblem;
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI) / 5 - Math.PI / 2;
      const r = i % 2 ? 2 : 5;
      g.lineTo(1 + Math.cos(a) * r, -16 + Math.sin(a) * r);
    }
    g.fill();
  }
  if (def.name === 'Penny Scoop') {
    g.fillStyle = '#222';
    g.fillRect(-2, -14, 9, 6);
    disc(g, '#88aaff', 5, -11, 2);
  }
  // head
  const hx = 0;
  const hy = -33;
  if (L.robot) {
    g.fillStyle = L.skin;
    g.fillRect(hx - 8, hy - 8, 16, 14);
    g.fillStyle = '#222';
    g.fillRect(hx - 1, hy - 4, 9, 4);
    g.fillStyle = '#ff3030';
    g.fillRect(hx + 2 + (Math.floor(at * 2) % 2) * 2, hy - 3, 3, 2);
    g.fillStyle = '#555';
    g.fillRect(hx - 1, hy - 14, 2, 6);
    disc(g, Math.floor(at * 4) % 2 ? '#ff4040' : '#ffaaaa', hx, hy - 15, 2.5);
  } else if (L.snout) {
    const open = anim === 3 && frame >= 1 ? 6 : 0;
    disc(g, L.skin, hx, hy - 2, 9);
    g.fillStyle = L.skin;
    g.beginPath();
    g.roundRect(hx, hy - 8, 18, 8, 3);
    g.fill();
    g.save();
    g.translate(hx + 2, hy);
    g.rotate(open * 0.06);
    g.fillStyle = shade(L.skin);
    g.fillRect(0, 0, 15, 5);
    g.restore();
    if (open) {
      g.fillStyle = '#7a1010';
      g.beginPath();
      g.moveTo(hx + 3, hy);
      g.lineTo(hx + 18, hy - 1);
      g.lineTo(hx + 16, hy + 4);
      g.closePath();
      g.fill();
    }
    for (let i = 0; i < 3; i++) {
      g.fillStyle = '#ffffff';
      g.fillRect(hx + 6 + i * 4, hy - 1, 2, 2);
    }
    disc(g, '#ffee40', hx + 4, hy - 8, 2.5);
    disc(g, '#000', hx + 5, hy - 8, 1.2);
    g.fillStyle = '#d8e870';
    for (let i = 0; i < 4; i++) {
      g.beginPath();
      g.moveTo(hx - 8 - i * 3, hy - 6 + i * 9);
      g.lineTo(hx - 14 - i * 3, hy - 2 + i * 9);
      g.lineTo(hx - 8 - i * 3, hy + 2 + i * 9);
      g.fill();
    }
  } else {
    disc(g, L.skin, hx, hy, 8);
    if (L.mask) {
      g.fillStyle = L.mask;
      g.fillRect(hx - 6, hy - 4, 15, 5);
    }
    g.fillStyle = '#fff';
    g.fillRect(hx + 3, hy - 3, 3, 3);
    g.fillStyle = '#000';
    g.fillRect(hx + 5, hy - 2, 1, 2);
    g.fillStyle = '#7a2a1a';
    g.fillRect(hx + 3, hy + 3, 4, 1);
    switch (L.hat) {
      case 'cap':
        g.fillStyle = '#d02a2a';
        g.beginPath();
        g.arc(hx, hy - 2, 8.5, Math.PI, 0);
        g.fill();
        g.fillRect(hx + 2, hy - 3, 10, 2);
        break;
      case 'fedora':
        g.fillStyle = '#6a4a2a';
        g.fillRect(hx - 11, hy - 6, 22, 2);
        g.fillRect(hx - 7, hy - 13, 14, 8);
        g.fillStyle = '#ffffff';
        g.fillRect(hx - 6, hy - 11, 5, 3);
        break;
      case 'ears':
        g.fillStyle = L.torso;
        g.beginPath();
        g.arc(hx, hy - 1, 8.5, Math.PI, 0);
        g.fill();
        for (const ex of [-5, 3]) {
          g.beginPath();
          g.moveTo(hx + ex, hy - 6);
          g.lineTo(hx + ex + 2, hy - 14);
          g.lineTo(hx + ex + 5, hy - 6);
          g.fill();
        }
        break;
      case 'goggles':
        g.fillStyle = '#222';
        g.fillRect(hx - 8, hy - 5, 17, 3);
        disc(g, '#ffd040', hx + 5, hy - 3, 3.5);
        disc(g, '#222', hx + 5, hy - 3, 1.5);
        g.fillStyle = '#ffffff';
        g.fillRect(hx - 7, hy - 10, 3, 3);
        g.fillRect(hx - 2, hy - 11, 3, 3);
        break;
    }
  }
  // near arm (and special-move effects tied to the hand)
  const h = limb(g, 0, -21, p.rs, 12, p.re, 12, lw - 1, L.arms, L.gloves, cap);
  disc(g, L.gloves, h[0], h[1], L.robot ? 3.5 : 3);
  if (anim === 3) specialFx(g, def, frame, at, h[0], h[1], hx, hy);
  g.restore();
}

function specialFx(g: G, def: CharDef, frame: number, at: number, hx: number, hy: number, headX: number, headY: number): void {
  switch (def.name) {
    case 'Masked Meteor':
      if (frame >= 2) for (let i = -1; i <= 1; i++) seg(g, '#ffffff', 2, hx - 22, hy + i * 5, hx - 8, hy + i * 5);
      break;
    case 'Bolt-9':
      if (frame >= 2) {
        seg(g, '#ff303088', 6, headX + 6, headY - 2, headX + 170, headY - 2);
        seg(g, '#ffe0e0', 2, headX + 6, headY - 2, headX + 170, headY - 2);
      }
      break;
    case 'Dr. Sprocket': {
      g.fillStyle = '#c0c0d0';
      g.fillRect(hx - 2, hy - 4, 12, 5);
      g.fillStyle = '#40ff70';
      g.fillRect(hx + 9, hy - 3, 3, 3);
      if (frame >= 2) {
        g.strokeStyle = '#fff040';
        g.lineWidth = 3;
        g.beginPath();
        g.moveTo(hx + 12, hy - 2);
        for (let i = 1; i <= 8; i++) g.lineTo(hx + 12 + i * 14, hy - 2 + (i % 2 ? -8 : 8) * (Math.floor(at * 20) % 2 ? 1 : -1));
        g.stroke();
      }
      break;
    }
    case 'Penny Scoop':
      g.fillStyle = '#222';
      g.fillRect(hx - 4, hy - 6, 10, 8);
      if (frame === 2) {
        g.globalAlpha = 0.85;
        disc(g, '#ffffff', hx + 6, hy - 4, 22);
        g.globalAlpha = 1;
        disc(g, '#ffffaa', hx + 6, hy - 4, 8);
      }
      break;
    case 'Krag the Lizard':
      if (frame >= 1) for (let i = -2; i <= 2; i++) {
        const a = i * 0.25;
        seg(g, '#ffffff', 2, headX + 22 + Math.cos(a) * 6, headY + Math.sin(a) * 6, headX + 22 + Math.cos(a) * (18 + frame * 4), headY + Math.sin(a) * (18 + frame * 4));
      }
      break;
    case 'Velvet Paw':
      if (frame >= 2) {
        g.strokeStyle = '#ffffff';
        g.lineWidth = 2;
        for (let i = 0; i < 3; i++) {
          g.beginPath();
          g.arc(hx - 4, hy + 2, 12 + i * 4, -1.2, 0.6);
          g.stroke();
        }
      }
      break;
  }
}

function drawGhost(g: G, anim: number, at: number): void {
  let dy = -10 + Math.sin(at * 3) * 4;
  let rot = 0;
  let sc = 1;
  let hemSpeed = 6;
  if (anim === 1) { rot = 0.12; hemSpeed = 12; }
  if (anim === 2) { rot = 0.6; hemSpeed = 18; dy = -14; }
  const boo = anim === 3;
  const frame = Math.floor(at * 6) % 4;
  if (boo) sc = 1 + (frame >= 1 ? 0.25 : 0);
  g.translate(0, dy);
  g.rotate(rot);
  g.scale(sc, sc);
  g.globalAlpha *= 0.92;
  g.fillStyle = '#f4f8ff';
  g.beginPath();
  g.arc(0, -46, 18, Math.PI, 0);
  g.lineTo(18, -10);
  for (let i = 0; i <= 6; i++) {
    const x = 18 - i * 6;
    g.lineTo(x, -10 + Math.sin(at * hemSpeed + i * 1.6) * 4 + (i % 2 ? 4 : 0));
  }
  g.closePath();
  g.fill();
  g.strokeStyle = '#a8b8d8';
  g.lineWidth = 2;
  g.stroke();
  const armUp = boo && frame >= 1 ? -16 : 0;
  g.fillStyle = '#f4f8ff';
  g.beginPath();
  g.ellipse(14, -28 + armUp, 8, 4, boo ? -0.8 : 0.4, 0, Math.PI * 2);
  g.fill();
  g.beginPath();
  g.ellipse(-14, -28 + armUp, 8, 4, boo ? 0.8 : -0.4, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#111';
  for (const ex of [-1, 9]) {
    g.beginPath();
    g.ellipse(ex, -50, 3, 5, 0, 0, Math.PI * 2);
    g.fill();
  }
  g.beginPath();
  if (boo && frame >= 1) g.ellipse(5, -36, 5, 7, 0, 0, Math.PI * 2);
  else g.ellipse(5, -38, 3, 2, 0, 0, Math.PI * 2);
  g.fill();
  if (anim === 2) for (let i = 0; i < 3; i++) seg(g, '#c8d8ff', 2, -24 - i * 4, -40 + i * 10, -38 - i * 4, -40 + i * 10);
}

/**
 * Draws character `ch` standing at (x, y) (feet), facing right unless `flip`.
 * `at` is the animation clock in seconds.
 */
const CHAR_ART = [
  'scene/chars/masked-meteor.png',
  'scene/chars/bolt-9.png',
  'scene/chars/dr-sprocket.png',
  'scene/chars/penny-scoop.png',
  'scene/chars/krag.png',
  'scene/chars/velvet-paw.png',
  'scene/chars/boo-bixby.png',
  'scene/chars/sparky-jr.png',
];

const CHAR_IDS = [
  'masked-meteor', 'bolt-9', 'dr-sprocket', 'penny-scoop',
  'krag', 'velvet-paw', 'boo-bixby', 'sparky-jr',
];

const ANIM_SLUGS = [
  ['idle', 'run', 'fly', 'punch'],
  ['idle', 'walk', 'jump', 'laser'],
  ['idle', 'walk', 'jetpack', 'zap-ray'],
  ['idle', 'walk', 'jump', 'photo'],
  ['idle', 'stomp', 'leap', 'roar'],
  ['idle', 'sneak', 'leap', 'swipe'],
  ['idle', 'float', 'swoop', 'boo'],
  ['idle', 'run', 'jump', 'kick'],
];

const SHEET_FRAMES = 8;

function sheetPath(ch: number, anim: number): string {
  const id = CHAR_IDS[ch];
  const slug = ANIM_SLUGS[ch]?.[anim];
  return id && slug ? `scene/sheets/${id}-${slug}.webp` : '';
}

function animFps(ch: number, anim: number): number {
  const name = CHARS[ch]?.anims[anim] ?? '';
  if (name === 'Idle') return 6;
  if (name === 'Run') return 12;
  if (name === 'Walk' || name === 'Sneak' || name === 'Stomp' || name === 'Float') return 9;
  return 10;
}

export function drawCharacter(g: G, ch: number, anim: number, at: number, x: number, y: number, s: number, flip: boolean): void {
  const def = CHARS[ch];
  if (!def) return;
  g.save();
  g.translate(x, y);
  const sc = s * def.scale;
  g.scale(flip ? -sc : sc, sc);
  g.fillStyle = 'rgba(0,0,0,0.25)';
  g.beginPath();
  g.ellipse(0, 0, 14, 3, 0, 0, Math.PI * 2);
  g.fill();
  const sheet = artImage(sheetPath(ch, anim));
  if (sheet) {
    const fw = sheet.naturalWidth / SHEET_FRAMES;
    const fh = sheet.naturalHeight;
    const fi = Math.floor(Math.max(0, at) * animFps(ch, anim)) % SHEET_FRAMES;
    const h = 86;
    const w = h * (fw / fh);
    g.imageSmoothingEnabled = true;
    g.drawImage(sheet, fi * fw, 0, fw, fh, -w / 2, -h, w, h);
  } else {
    const img = artImage(CHAR_ART[ch] ?? '');
    if (img) {
      const h = 78;
      const w = h * (img.naturalWidth / img.naturalHeight);
      const bob = Math.sin(at * (anim === 0 ? 3 : 8)) * (anim === 0 ? 1.2 : 2.4);
      const lean = anim === 1 || anim === 2 ? 0.06 : 0;
      g.imageSmoothingEnabled = true;
      g.translate(0, bob);
      g.rotate(lean);
      g.drawImage(img, -w / 2, -h, w, h);
    } else if (def.look) drawHumanoid(g, def, def.look, anim, at);
    else drawGhost(g, anim, at);
  }
  g.restore();
}
