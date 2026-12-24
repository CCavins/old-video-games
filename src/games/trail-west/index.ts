import type { Game, GameFactory } from '../../shared/types';
import { circle, clear, inRect, rect, strokeRect, text } from '../../shared/draw';
import { clamp, dist, pick, randInt, shuffle } from '../../shared/util';
import {
  ANIMALS, AMMO, AXLE, C, CLOTH, DISEASES, FOOD, ITEMS, LANDMARKS, LEARN, MONTHS, NAMES, OX, PACES, PROFS,
  RATIONS, TEMPS, TONGUE, TOTAL_MILES, WHEEL, wrapText,
} from './data';
import { drawAnimal, drawHunter, drawLandmark, drawPrairie, drawRaft, drawShopkeeper, drawTomb } from './art';

type Phase =
  | 'title' | 'learn' | 'legends' | 'prof' | 'profinfo' | 'names' | 'month' | 'monthinfo' | 'store'
  | 'travel' | 'menu' | 'supplies' | 'map' | 'pace' | 'rations' | 'rest' | 'trade' | 'talk'
  | 'hunt' | 'river' | 'raft' | 'arrive';

interface Member { name: string; health: number; alive: boolean; ill: string; illDays: number }
interface Msg { text: string; tomb?: string; cause?: string }
interface StoreSt { cart: number[]; sel: number; mult: number; name: string; first: boolean }
interface RiverSt { depth: number; width: number; ferry: number }
interface TradeSt { give: number; giveQty: number; get: number; getQty: number; none: boolean }
interface Animal { kind: number; x: number; y: number; vx: number; vy: number; hp: number; dead: boolean }
interface Bullet { x: number; y: number; vx: number; vy: number; life: number }
interface Obstacle { x: number; y: number; k: number }
interface HuntSt { x: number; y: number; ax: number; ay: number; animals: Animal[]; bullets: Bullet[]; time: number; lbs: number; spawn: number; obs: Obstacle[] }
interface Rock { x: number; y: number; r: number }
interface RaftSt { x: number; time: number; scroll: number; rocks: Rock[]; spawn: number; inv: number; hits: number; note: string; noteT: number }
interface Legend { name: string; score: number; prof: string }

interface S {
  phase: Phase;
  page: number;
  prof: number;
  money: number;
  party: Member[];
  nameIdx: number;
  nameFresh: boolean;
  day: number;
  inv: number[];
  miles: number;
  next: number;
  at: number;
  pace: number;
  rations: number;
  temp: number;
  weather: string;
  prog: number;
  lastMpd: number;
  scroll: number;
  msgs: Msg[];
  after: string;
  store: StoreSt | null;
  river: RiverSt | null;
  trade: TradeSt | null;
  hunt: HuntSt | null;
  raft: RaftSt | null;
  talk: string;
  score: number;
  scoreLines: string[];
}

const DAY_SECONDS = 0.55;
const HUNT_TIME = 30;
const RAFT_TIME = 40;
const RAFT_Y = 160;
const OPT_X = 24;
const OPT_LH = 11;
const PART_NAMES = ['', '', '', '', 'wagon wheel', 'wagon axle', 'wagon tongue'];

function fresh(): S {
  return {
    phase: 'title', page: 0, prof: 0, money: 0, party: [], nameIdx: 0, nameFresh: true, day: 60,
    inv: [0, 0, 0, 0, 0, 0, 0], miles: 0, next: 1, at: 0, pace: 0, rations: 0, temp: 60, weather: 'warm',
    prog: 0, lastMpd: 18, scroll: 0, msgs: [], after: '', store: null, river: null, trade: null, hunt: null,
    raft: null, talk: '', score: 0, scoreLines: [],
  };
}

function qtyName(i: number, q: number): string {
  switch (i) {
    case OX: return `${q} ${q === 1 ? 'ox' : 'oxen'}`;
    case FOOD: return `${q} lbs of food`;
    case CLOTH: return `${q} ${q === 1 ? 'set' : 'sets'} of clothing`;
    case AMMO: return `${q} bullets`;
    default: return `${q} ${PART_NAMES[i]}${q === 1 ? '' : 's'}`;
  }
}

const money$ = (v: number): string => `$${v.toFixed(2)}`;
const healthLabel = (h: number): string => (h >= 70 ? 'good' : h >= 45 ? 'fair' : h >= 20 ? 'poor' : 'very poor');
const bankL = (wy: number): number => 46 + 24 * Math.sin(wy * 0.013) + 10 * Math.sin(wy * 0.037);
const bankR = (wy: number): number => bankL(wy) + 150 + 30 * Math.sin(wy * 0.009);
const mapX = (mile: number): number => 300 - (mile / TOTAL_MILES) * 284;
const mapY = (mile: number): number => 84 + 26 * Math.sin(mile / 230) - 10 * Math.sin(mile / 90);

const createTrailWest: GameFactory = (host, saved) => {
  const { input, sfx } = host;
  const m = input.mouse;
  const s: S = (saved as S) ?? fresh();
  let t = 0;
  let over = false;
  let legends: Legend[] = [];
  void host.store.get<Legend[]>('legends').then((v) => { legends = v ?? []; });

  // ---------- helpers ----------
  const alive = (): Member[] => s.party.filter((p) => p.alive);
  const avgHealth = (): number => {
    const a = alive();
    return a.length ? a.reduce((n, p) => n + p.health, 0) / a.length : 0;
  };
  const date = (): Date => new Date(1848, 0, 1 + s.day);
  const dateStr = (): string => {
    const d = date();
    return `${MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
  };
  const inMountains = (): boolean => (s.miles >= 830 && s.miles < 1000) || (s.miles >= 1550 && s.miles < 1800);
  const inDesert = (): boolean => s.miles >= 1150 && s.miles < 1450;
  const msg = (txt: string): void => { s.msgs.push({ text: txt }); };
  const num = (): number => {
    for (let i = 0; i <= 9; i++) if (input.pressed(`Digit${i}`) || input.pressed(`Numpad${i}`)) return i;
    return -1;
  };
  const ok = (): boolean => input.pressed('Enter') || input.pressed('NumpadEnter') || input.pressed('Space');
  const enter = (): boolean => input.pressed('Enter') || input.pressed('NumpadEnter');

  function choose(n: number, y0: number): number {
    const k = num();
    if (k >= 1 && k <= n) return k - 1;
    if (k === 0 && n >= 10) return 9;
    if (input.clicked()) for (let i = 0; i < n; i++) if (inRect(m.x, m.y, OPT_X - 8, y0 + i * OPT_LH - 2, 284, OPT_LH)) return i;
    return -1;
  }

  function randomName(): string {
    const used = new Set(s.party.map((p) => p.name));
    const pool = NAMES.filter((n) => !used.has(n));
    return pick(pool.length ? pool : NAMES);
  }

  function kill(p: Member, cause: string): void {
    if (!p.alive) return;
    if (cause === 'a broken arm') cause = 'an infected arm';
    p.alive = false;
    p.health = 0;
    p.ill = '';
    s.msgs.push({ text: `${p.name} has ${cause === 'drowning' ? 'drowned' : `died of ${cause}`}.`, tomb: p.name, cause });
    sfx.lose();
  }

  function drown(chance: number): void {
    const a = alive();
    if (a.length && Math.random() < chance) kill(pick(a), 'drowning');
  }

  function loseSupplies(sev: number): string {
    const lost: string[] = [];
    const cand = shuffle([FOOD, CLOTH, AMMO, OX, WHEEL, AXLE, TONGUE].filter((i) => s.inv[i] > 0));
    const n = Math.min(cand.length, 1 + Math.floor(sev * 4 * Math.random()));
    for (let k = 0; k < n; k++) {
      const i = cand[k];
      let q: number;
      if (i === OX) q = Math.random() < sev ? 1 : 0;
      else if (i === FOOD || i === AMMO) q = Math.ceil(s.inv[i] * sev * (0.4 + Math.random() * 0.6));
      else q = randInt(1, Math.max(1, Math.ceil(s.inv[i] * sev)));
      q = Math.min(q, s.inv[i]);
      if (q > 0) {
        s.inv[i] -= q;
        lost.push(qtyName(i, q));
      }
    }
    return lost.length ? `You lost ${lost.join(', ')}.` : 'Luckily, nothing was lost.';
  }

  // ---------- daily simulation ----------
  function newDay(mode: 'travel' | 'rest' | 'idle'): void {
    s.day++;
    const month = date().getMonth();
    const temp = TEMPS[month] - (inMountains() ? 14 : 0) + (inDesert() ? 8 : 0) + randInt(-12, 12);
    let precip = '';
    let heavy = false;
    if (Math.random() < 0.16) {
      precip = temp <= 33 ? 'snow' : 'rain';
      heavy = Math.random() < 0.3;
    }
    s.temp = temp;
    s.weather = precip
      ? `${heavy ? 'heavy ' : ''}${precip}`
      : temp > 90 ? 'very hot' : temp > 72 ? 'hot' : temp > 50 ? 'warm' : temp > 32 ? 'cool' : temp > 12 ? 'cold' : 'very cold';

    const a = alive();
    if (!a.length) return;
    const need = a.length * [3, 2, 1][s.rations];
    const hadFood = s.inv[FOOD] > 0;
    const starving = s.inv[FOOD] < need;
    s.inv[FOOD] = Math.max(0, s.inv[FOOD] - need);
    if (hadFood && s.inv[FOOD] === 0) msg('You have run out of food!');
    const cold = temp < 40 ? Math.max(0, 1 - s.inv[CLOTH] / (a.length * 2)) * 5 : 0;
    const hot = temp > 90 ? 1 : 0;
    for (const p of a) {
      let dh = mode === 'rest' ? 4 : 1.2;
      if (mode === 'travel') dh -= [0, 1.5, 3.5][s.pace];
      dh -= [0, 1.2, 2.8][s.rations] + cold + hot;
      if (starving) dh -= 7;
      if (p.ill) {
        dh -= mode === 'rest' ? 1 : 4;
        p.illDays -= mode === 'rest' ? 2 : 1;
        if (p.illDays <= 0) {
          p.ill = '';
          if (p.health + dh > 0) msg(`${p.name} is feeling better.`);
        }
      }
      p.health = clamp(p.health + dh, 0, 100);
      if (p.health <= 0) kill(p, p.ill || (starving ? 'starvation' : cold > 2 ? 'freezing' : 'exhaustion'));
      else if (p.ill && p.health < 25 && Math.random() < 0.04) kill(p, p.ill);
    }
    const sickChance = 0.018 + ((100 - avgHealth()) / 100) * 0.07 + (mode === 'travel' ? s.pace * 0.01 : -0.01);
    if (Math.random() < sickChance) {
      const well = alive().filter((p) => !p.ill);
      if (well.length) {
        const p = pick(well);
        p.ill = s.pace === 2 && Math.random() < 0.4 ? 'exhaustion' : pick(DISEASES);
        p.illDays = p.ill === 'a broken arm' ? 12 : randInt(4, 10);
        msg(`${p.name} has ${p.ill}.`);
        sfx.hit();
      }
    }
    if (mode === 'travel' && alive().length) travelDay(precip, heavy);
  }

  function loseDays(n: number): void {
    for (let i = 0; i < n && alive().length; i++) newDay('idle');
  }

  function travelDay(precip: string, heavy: boolean): void {
    if (heavy && precip === 'snow' && Math.random() < 0.6) {
      const n = randInt(1, 3);
      msg(`Severe blizzard. You lose ${n} day${n > 1 ? 's' : ''}.`);
      s.lastMpd = 0;
      loseDays(n);
      return;
    }
    if (heavy && precip === 'rain' && Math.random() < 0.3) {
      msg('Heavy rains turn the trail to mud. You lose a day.');
      s.lastMpd = 0;
      loseDays(1);
      return;
    }
    let mpd = [18, 24, 30][s.pace];
    mpd *= s.inv[OX] > 0 ? clamp(s.inv[OX] / 6, 0.35, 1) : 0.2;
    if (avgHealth() < 40) mpd *= 0.8;
    if (precip === 'snow') mpd *= 0.5;
    else if (precip === 'rain') mpd *= 0.85;
    if (inMountains()) mpd *= 0.75;
    mpd = Math.max(1, Math.round(mpd * (0.9 + Math.random() * 0.2)));
    s.lastMpd = mpd;
    travelEvent();
    if (!alive().length) return;
    const L = LANDMARKS[s.next];
    if (s.miles + mpd >= L.mile) {
      s.miles = L.mile;
      arrive(s.next);
    } else s.miles += mpd;
  }

  function travelEvent(): void {
    const r = Math.random();
    const month = date().getMonth();
    if (r < 0.012) {
      const cand = [FOOD, CLOTH, AMMO, OX, WHEEL, AXLE, TONGUE].filter((i) => s.inv[i] > 0);
      if (!cand.length) return;
      const i = pick(cand);
      const q = i === FOOD || i === AMMO ? Math.ceil(s.inv[i] * (0.1 + Math.random() * 0.25)) : 1;
      s.inv[i] -= q;
      msg(`A thief comes during the night and steals ${qtyName(i, q)}.`);
      sfx.hit();
    } else if (r < 0.032) {
      const k = pick([WHEEL, AXLE, TONGUE]);
      const nm = PART_NAMES[k];
      if (s.inv[k] > 0) {
        s.inv[k]--;
        msg(`A ${nm} broke. You replace it with your spare.`);
      } else if (Math.random() < 0.5) {
        msg(`A ${nm} broke. You manage to repair it, losing a day.`);
        loseDays(1);
      } else {
        const n = randInt(3, 6);
        msg(`A ${nm} broke and you have no spare. You spend ${n} days carving a new one.`);
        loseDays(n);
      }
      sfx.hit();
    } else if (r < 0.042) {
      const n = randInt(1, 4);
      msg(`You lose the trail. You lose ${n} day${n > 1 ? 's' : ''} finding it again.`);
      loseDays(n);
    } else if (r < 0.052) {
      for (const p of alive()) p.health = clamp(p.health - 10, 0, 100);
      msg('Bad water. Everyone feels poorly after drinking it.');
    } else if (r < 0.06 && s.inv[OX] > 0) {
      s.inv[OX]--;
      msg(pick(['One of the oxen is injured and must be left behind.', 'An ox has wandered off in the night.']));
      sfx.hit();
    } else if (r < 0.072 && month >= 5 && month <= 8) {
      const n = randInt(15, 45);
      s.inv[FOOD] = Math.min(ITEMS[FOOD].max, s.inv[FOOD] + n);
      msg(`You find wild fruit. You gather ${n} pounds.`);
      sfx.pickup();
    } else if (r < 0.078) {
      const i = pick([FOOD, CLOTH, AMMO, WHEEL, AXLE, TONGUE]);
      const q = i === FOOD ? randInt(30, 80) : i === AMMO ? randInt(1, 3) * 20 : 1;
      s.inv[i] = Math.min(ITEMS[i].max, s.inv[i] + q);
      msg(`You find an abandoned wagon. You salvage ${qtyName(i, q)}.`);
      sfx.pickup();
    } else if (r < 0.086) {
      msg('Heavy fog. You lose a day.');
      loseDays(1);
    } else if (r < 0.092 && inDesert()) {
      msg('Little water. The oxen and your party suffer in the heat.');
      for (const p of alive()) p.health = clamp(p.health - 6, 0, 100);
    }
  }

  function arrive(i: number): void {
    const L = LANDMARKS[i];
    s.at = i;
    s.next = Math.min(i + 1, LANDMARKS.length - 1);
    sfx.select();
    if (L.type === 'river') {
      const month = date().getMonth();
      const mf = month >= 3 && month <= 5 ? 1.3 : month >= 6 && month <= 8 ? 0.85 : 1;
      s.river = {
        depth: Math.round((L.depth ?? 3) * mf * (0.8 + Math.random() * 0.4) * 10) / 10,
        width: Math.round((L.width ?? 500) * (0.9 + Math.random() * 0.2)),
        ferry: L.ferry ?? 5,
      };
      msg(`You have reached ${L.name}.`);
      s.after = 'river';
    } else if (L.type === 'raft') {
      msg(`You have reached ${L.name}. The road ends here. You build a raft and must float your wagon down the rapids. Steer with the arrow keys and avoid the rocks!`);
      s.raft = { x: 160, time: 0, scroll: 0, rocks: [], spawn: 1.5, inv: 0, hits: 0, note: '', noteT: 0 };
      s.after = 'raft';
    } else if (L.type === 'end') {
      computeScore();
      msg(`Congratulations! You have reached the ${L.name}, at the end of the trail!`);
      sfx.win();
      s.after = 'arrive';
    } else {
      msg(`You have reached ${L.name}.${L.type === 'fort' ? ' You may buy supplies here.' : ''}`);
      s.after = 'menu';
    }
    host.requestSave();
  }

  function applyAfter(): void {
    if (s.party.length && !alive().length) {
      over = true;
      host.gameOver({ score: Math.round(s.miles / 4), won: false, message: `Your whole party perished ${s.miles} miles along the trail.` });
      return;
    }
    const a = s.after;
    s.after = '';
    if (a) s.phase = a as Phase;
  }

  function computeScore(): void {
    const lines: string[] = [];
    let total = 0;
    const add = (label: string, pts: number): void => {
      lines.push(`${label}|${pts}`);
      total += pts;
    };
    for (const p of alive()) {
      const h = healthLabel(p.health);
      add(`${p.name} (${h})`, h === 'good' ? 500 : h === 'fair' ? 400 : h === 'poor' ? 300 : 200);
    }
    add('Wagon', 50);
    add(`${s.inv[OX]} oxen`, s.inv[OX] * 4);
    add(`${s.inv[WHEEL] + s.inv[AXLE] + s.inv[TONGUE]} spare parts`, (s.inv[WHEEL] + s.inv[AXLE] + s.inv[TONGUE]) * 2);
    add(`${s.inv[CLOTH]} sets of clothing`, s.inv[CLOTH] * 2);
    add(`${s.inv[AMMO]} bullets`, Math.floor(s.inv[AMMO] / 50));
    add(`${s.inv[FOOD]} lbs of food`, Math.floor(s.inv[FOOD] / 25));
    add(`${money$(s.money)} cash`, Math.floor(s.money / 5));
    const mult = PROFS[s.prof].mult;
    s.score = total * mult;
    lines.push(`x${mult} for the ${PROFS[s.prof].name}|`);
    s.scoreLines = lines;
  }

  function openStore(first: boolean): void {
    let mult = 1;
    let name = 'Kesterton Mercantile';
    if (!first) {
      const forts = LANDMARKS.slice(0, s.at + 1).filter((l) => l.type === 'fort').length;
      mult = 1 + 0.25 * forts;
      name = `${LANDMARKS[s.at].name} Store`;
    }
    s.store = { cart: [0, 0, 0, 0, 0, 0, 0], sel: 0, mult, name, first };
    s.phase = 'store';
  }

  function genTrade(): void {
    newDay('idle');
    if (Math.random() < 0.3) {
      s.trade = { give: 0, giveQty: 0, get: 0, getQty: 0, none: true };
    } else {
      const items = [OX, FOOD, CLOTH, AMMO, WHEEL, AXLE, TONGUE];
      const give = pick(items);
      const get = pick(items.filter((i) => i !== give));
      const amt = (i: number): number =>
        i === OX ? randInt(1, 2) : i === FOOD ? randInt(2, 6) * 25 : i === CLOTH ? randInt(1, 3) : i === AMMO ? randInt(2, 6) * 10 : 1;
      s.trade = { give, giveQty: amt(give), get, getQty: amt(get), none: false };
    }
    s.phase = 'trade';
  }

  function startHunt(): void {
    const obs: Obstacle[] = [];
    for (let i = 0; i < 12; i++) obs.push({ x: randInt(10, 310), y: randInt(24, 190), k: randInt(0, 2) });
    s.hunt = { x: 160, y: 110, ax: 1, ay: 0, animals: [], bullets: [], time: 0, lbs: 0, spawn: 0.4, obs };
    s.phase = 'hunt';
  }

  function endHunt(): void {
    const h = s.hunt;
    if (!h) return;
    const got = Math.min(100, h.lbs, ITEMS[FOOD].max - s.inv[FOOD]);
    s.inv[FOOD] += got;
    if (h.lbs === 0) msg('You were unable to bring down any game.');
    else msg(`From the animals you shot, you got ${h.lbs} pounds of meat.${h.lbs > 100 ? ' However, you were only able to carry 100 pounds back to the wagon.' : ''}`);
    s.hunt = null;
    s.phase = 'menu';
    newDay('idle');
  }

  function menuOpts(): { label: string; act: () => void }[] {
    const o: { label: string; act: () => void }[] = [
      { label: 'Continue on trail', act: () => { s.at = -1; s.phase = 'travel'; } },
      { label: 'Check supplies', act: () => { s.phase = 'supplies'; } },
      { label: 'Look at map', act: () => { s.phase = 'map'; } },
      { label: 'Change pace', act: () => { s.phase = 'pace'; } },
      { label: 'Change food rations', act: () => { s.phase = 'rations'; } },
      { label: 'Stop to rest', act: () => { s.phase = 'rest'; } },
      { label: 'Attempt to trade', act: genTrade },
      {
        label: 'Hunt for food',
        act: () => { if (s.inv[AMMO] <= 0) msg('You have no bullets to hunt with.'); else startHunt(); },
      },
    ];
    if (s.at > 0) {
      const L = LANDMARKS[s.at];
      o.push({ label: 'Talk to people', act: () => { s.talk = pick(L.talk); s.phase = 'talk'; } });
      if (L.type === 'fort') o.push({ label: 'Buy supplies', act: () => openStore(false) });
    }
    return o;
  }

  // ---------- phase updates ----------
  const KB_ROWS = ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'];
  function kbKeys(): { label: string; x: number; y: number; w: number }[] {
    const keys: { label: string; x: number; y: number; w: number }[] = [];
    KB_ROWS.forEach((row, r) => {
      for (let i = 0; i < row.length; i++) keys.push({ label: row[i], x: 40 + r * 12 + i * 24, y: 96 + r * 16, w: 22 });
    });
    keys.push({ label: 'SPACE', x: 40, y: 146, w: 56 }, { label: 'DEL', x: 100, y: 146, w: 40 }, { label: 'RANDOM', x: 144, y: 146, w: 64 }, { label: 'OK', x: 212, y: 146, w: 60 });
    return keys;
  }

  function updateNames(): void {
    const p = s.party[s.nameIdx];
    const add = (c: string): void => {
      if (s.nameFresh) { p.name = ''; s.nameFresh = false; }
      if (p.name.length >= 8) return;
      if (c === ' ' && !p.name) return;
      p.name += p.name.length === 0 ? c.toUpperCase() : c.toLowerCase();
      sfx.blip();
    };
    const del = (): void => {
      p.name = s.nameFresh ? '' : p.name.slice(0, -1);
      s.nameFresh = false;
    };
    const nextName = (): void => {
      p.name = p.name.trim() || randomName();
      s.nameIdx++;
      s.nameFresh = true;
      sfx.select();
      if (s.nameIdx >= 5) s.phase = 'month';
    };
    for (const ch of input.typed) if (/^[a-zA-Z]$/.test(ch)) add(ch);
    if (input.pressed('Backspace')) del();
    if (enter()) { nextName(); return; }
    if (input.clicked()) {
      for (let i = 0; i < 5; i++) {
        if (inRect(m.x, m.y, 8, 18 + i * 12, 304, 12)) { s.nameIdx = i; s.nameFresh = true; return; }
      }
      for (const k of kbKeys()) {
        if (!inRect(m.x, m.y, k.x, k.y, k.w, 14)) continue;
        if (k.label === 'SPACE') add(' ');
        else if (k.label === 'DEL') del();
        else if (k.label === 'RANDOM') { p.name = randomName(); s.nameFresh = true; sfx.blip(); }
        else if (k.label === 'OK') nextName();
        else add(k.label);
        return;
      }
    }
  }

  function updateStore(): void {
    const st = s.store;
    if (!st) return;
    const k = num();
    if (k >= 1 && k <= ITEMS.length) st.sel = k - 1;
    if (input.pressed('ArrowUp')) st.sel = (st.sel + ITEMS.length - 1) % ITEMS.length;
    if (input.pressed('ArrowDown')) st.sel = (st.sel + 1) % ITEMS.length;
    const adjust = (i: number, d: number): void => {
      const it = ITEMS[i];
      st.cart[i] = clamp(st.cart[i] + d * it.step, 0, Math.max(0, it.max - s.inv[i]));
      sfx.blip();
    };
    if (input.pressed('ArrowRight') || input.pressed('Equal') || input.pressed('NumpadAdd')) adjust(st.sel, 1);
    if (input.pressed('ArrowLeft') || input.pressed('Minus') || input.pressed('NumpadSubtract')) adjust(st.sel, -1);
    let leave = enter();
    if (input.clicked()) {
      for (let i = 0; i < ITEMS.length; i++) {
        const y = 80 + i * 12;
        if (inRect(m.x, m.y, 100, y - 2, 12, 11)) { st.sel = i; adjust(i, -1); }
        else if (inRect(m.x, m.y, 196, y - 2, 12, 11)) { st.sel = i; adjust(i, 1); }
        else if (inRect(m.x, m.y, 0, y - 2, 320, 12)) st.sel = i;
      }
      if (inRect(m.x, m.y, 200, 182, 116, 14)) leave = true;
    }
    if (!leave) return;
    const bill = st.cart.reduce((n, q, i) => n + q * ITEMS[i].price * st.mult, 0);
    if (bill > s.money + 1e-6) { msg('Whoa there, you don\'t have enough money for all that.'); sfx.hit(); return; }
    if (st.first && s.inv[OX] + st.cart[OX] < 2) { msg('You\'ll need at least one yoke of oxen to pull your wagon!'); sfx.hit(); return; }
    st.cart.forEach((q, i) => { s.inv[i] += q; });
    s.money = Math.round((s.money - bill) * 100) / 100;
    s.store = null;
    sfx.select();
    if (st.first) {
      msg('Well then, you\'re ready to start. Good luck! You have a long and difficult journey ahead of you.');
      s.at = -1;
      s.phase = 'travel';
    } else {
      msg('Thank you kindly. Safe travels.');
      s.phase = 'menu';
    }
    host.requestSave();
  }

  function cross(method: number): void {
    const r = s.river;
    if (!r) return;
    if (method === 3) {
      newDay('idle');
      r.depth = Math.max(1, Math.round(r.depth * (0.85 + Math.random() * 0.2) * 10) / 10);
      msg('You camp near the river for a day.');
      return;
    }
    if (method === 4) {
      msg('To ford a river means to pull your wagon across a shallow part of the river, with the oxen still attached.');
      msg('To caulk the wagon means to seal it so that no water can get in. The wagon can then be floated across like a boat.');
      msg('To use a ferry means to put your wagon on top of a flat boat that belongs to someone else. The owner will take you across for a fee.');
      return;
    }
    if (method === 2 && s.money < r.ferry) { msg('You cannot afford the ferry.'); sfx.hit(); return; }
    if (method === 0) {
      if (r.depth < 2.5) { msg('You ford the river safely.'); sfx.select(); }
      else if (r.depth < 3.5) { msg(`The wagon was swamped and you lose a day drying out. ${loseSupplies(0.2)}`); sfx.hit(); loseDays(1); }
      else { msg(`The wagon tipped over in the current! ${loseSupplies(0.5)}`); sfx.boom(); drown(0.5); }
    } else if (method === 1) {
      if (r.depth < 1.6) { msg('The river is too shallow to float the wagon. You get stuck in the mud and lose a day.'); loseDays(1); }
      else if (Math.random() < 0.08 + r.width / 8000 + (r.depth > 5 ? 0.05 : 0)) {
        msg(`The wagon tipped while floating! ${loseSupplies(0.35)}`);
        sfx.boom();
        drown(0.3);
      } else { msg('You float the wagon across safely.'); sfx.select(); }
    } else {
      const n = randInt(1, 4);
      s.money -= r.ferry;
      msg(`You wait ${n} day${n > 1 ? 's' : ''} for your turn on the ferry. It costs ${money$(r.ferry)}.`);
      loseDays(n - 1);
      if (Math.random() < 0.04) msg(`The ferry lurches against a snag. ${loseSupplies(0.1)}`);
      else msg('The ferry takes you safely across.');
      sfx.select();
    }
    newDay('idle');
    s.river = null;
    s.at = -1;
    s.phase = 'travel';
    host.requestSave();
  }

  function updateHunt(dt: number): void {
    const h = s.hunt;
    if (!h) return;
    h.time += dt;
    let dx = 0;
    let dy = 0;
    if (input.down('ArrowLeft')) dx--;
    if (input.down('ArrowRight')) dx++;
    if (input.down('ArrowUp')) dy--;
    if (input.down('ArrowDown')) dy++;
    if (dx || dy) {
      const l = Math.hypot(dx, dy);
      h.ax = dx / l;
      h.ay = dy / l;
      h.x = clamp(h.x + h.ax * 40 * dt, 6, 314);
      h.y = clamp(h.y + h.ay * 40 * dt, 20, 192);
    }
    const shoot = (): void => {
      if (s.inv[AMMO] <= 0) { sfx.blip(); return; }
      s.inv[AMMO]--;
      h.bullets.push({ x: h.x + h.ax * 10, y: h.y + h.ay * 10, vx: h.ax * 280, vy: h.ay * 280, life: 0.9 });
      sfx.noise(0.15, 0.5, 2500);
    };
    if (input.pressed('Space')) shoot();
    if (input.clicked() && m.y > 12) {
      const l = Math.hypot(m.x - h.x, m.y - h.y) || 1;
      h.ax = (m.x - h.x) / l;
      h.ay = (m.y - h.y) / l;
      shoot();
    }
    h.spawn -= dt;
    if (h.spawn <= 0 && h.animals.filter((a) => !a.dead).length < 5) {
      h.spawn = 0.8 + Math.random() * 1.4;
      const r = Math.random();
      const kind = r < 0.35 ? 0 : r < 0.65 ? 1 : r < 0.85 ? 2 : 3;
      const fromLeft = Math.random() < 0.5;
      const K = ANIMALS[kind];
      h.animals.push({
        kind, x: fromLeft ? -20 : 340, y: randInt(32, 188),
        vx: (fromLeft ? 1 : -1) * K.spd * (0.8 + Math.random() * 0.4), vy: randInt(-15, 15), hp: K.hp, dead: false,
      });
    }
    for (const a of h.animals) {
      if (a.dead) continue;
      a.x += a.vx * dt;
      a.y += a.vy * dt;
      if (a.y < 30 || a.y > 192) a.vy = -a.vy;
      if (Math.random() < dt * 0.6) a.vy = randInt(-20, 20);
    }
    h.animals = h.animals.filter((a) => a.dead || (a.x > -40 && a.x < 360));
    for (const b of h.bullets) {
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
      for (const a of h.animals) {
        if (a.dead || b.life <= 0) continue;
        const K = ANIMALS[a.kind];
        if (inRect(b.x, b.y, a.x - K.w / 2 - 1, a.y - K.h - 1, K.w + 2, K.h + 3)) {
          b.life = 0;
          a.hp--;
          if (a.hp <= 0) { a.dead = true; h.lbs += K.lbs; sfx.hit(); }
          else { a.vx *= 1.5; sfx.tone(300, 0.05); }
        }
      }
    }
    h.bullets = h.bullets.filter((b) => b.life > 0 && b.x > -5 && b.x < 325 && b.y > 10 && b.y < 205);
    if (h.time >= HUNT_TIME || enter() || (s.inv[AMMO] <= 0 && !h.bullets.length && h.time > 0.5)) endHunt();
  }

  function updateRaft(dt: number): void {
    const R = s.raft;
    if (!R) return;
    R.time += dt;
    const sp = 70 + R.time * 1.5;
    R.scroll += sp * dt;
    if (input.down('ArrowLeft')) R.x -= 110 * dt;
    if (input.down('ArrowRight')) R.x += 110 * dt;
    const wy = RAFT_Y - R.scroll;
    R.x = clamp(R.x, bankL(wy) + 14, bankR(wy) - 14);
    R.spawn -= dt;
    if (R.spawn <= 0 && R.time < RAFT_TIME - 3) {
      R.spawn = Math.max(0.3, 0.9 - R.time * 0.012) * (0.6 + Math.random() * 0.6);
      const ry = -12 - R.scroll;
      R.rocks.push({ x: randInt(Math.round(bankL(ry)) + 10, Math.round(bankR(ry)) - 10), y: -12, r: randInt(5, 10) });
    }
    for (const k of R.rocks) k.y += sp * dt;
    R.rocks = R.rocks.filter((k) => k.y < 215);
    R.inv -= dt;
    R.noteT -= dt;
    if (R.inv <= 0) {
      for (const k of R.rocks) {
        if (dist(k.x, k.y, R.x, RAFT_Y) < k.r + 10) {
          R.inv = 1.4;
          R.hits++;
          sfx.boom();
          if (Math.random() < 0.2) drown(1);
          else { R.note = `CRASH! ${loseSupplies(0.12)}`; R.noteT = 2.5; }
          break;
        }
      }
    }
    if (R.time >= RAFT_TIME) {
      s.miles = TOTAL_MILES;
      s.day += 3;
      s.raft = null;
      s.phase = 'travel';
      arrive(LANDMARKS.length - 1);
    }
  }

  // ---------- main update ----------
  function update(dt: number): void {
    t++;
    if (over) return;
    if (s.msgs.length) {
      if (ok() || input.clicked()) {
        s.msgs.shift();
        sfx.blip();
        if (!s.msgs.length) applyAfter();
      }
      return;
    }
    switch (s.phase) {
      case 'title': {
        const c = choose(3, 136);
        if (c === 0) { s.phase = 'prof'; sfx.select(); }
        else if (c === 1) { s.phase = 'learn'; s.page = 0; }
        else if (c === 2) s.phase = 'legends';
        break;
      }
      case 'learn':
        if (ok() || input.clicked()) { s.page++; sfx.blip(); if (s.page >= LEARN.length) s.phase = 'title'; }
        break;
      case 'legends':
      case 'profinfo':
      case 'monthinfo':
      case 'supplies':
      case 'map':
      case 'talk':
        if (ok() || input.clicked()) {
          sfx.blip();
          s.phase = s.phase === 'legends' ? 'title' : s.phase === 'profinfo' ? 'prof' : s.phase === 'monthinfo' ? 'month' : 'menu';
        }
        break;
      case 'prof': {
        const c = choose(4, 64);
        if (c === 3) s.phase = 'profinfo';
        else if (c >= 0) {
          s.prof = c;
          s.money = PROFS[c].money;
          s.party = [];
          for (let i = 0; i < 5; i++) s.party.push({ name: randomName(), health: 100, alive: true, ill: '', illDays: 0 });
          s.nameIdx = 0;
          s.nameFresh = true;
          s.phase = 'names';
          sfx.select();
        }
        break;
      }
      case 'names':
        updateNames();
        break;
      case 'month': {
        const c = choose(6, 64);
        if (c === 5) s.phase = 'monthinfo';
        else if (c >= 0) {
          s.day = Math.round((new Date(1848, c + 2, 1).getTime() - new Date(1848, 0, 1).getTime()) / 86400000);
          s.temp = TEMPS[c + 2];
          s.weather = s.temp > 50 ? 'warm' : 'cool';
          openStore(true);
          sfx.select();
        }
        break;
      }
      case 'store':
        updateStore();
        break;
      case 'travel':
        if (ok() || input.clicked()) { s.phase = 'menu'; sfx.blip(); break; }
        s.scroll += dt * (10 + s.lastMpd * 1.4);
        s.prog += dt / DAY_SECONDS;
        if (s.prog >= 1) {
          s.prog = 0;
          newDay('travel');
          if (s.msgs.length) host.requestSave();
        }
        break;
      case 'menu': {
        const opts = menuOpts();
        const c = choose(opts.length, 62);
        if (c >= 0) { sfx.select(); opts[c].act(); }
        break;
      }
      case 'pace':
      case 'rations': {
        const c = choose(3, 70);
        if (c >= 0) {
          if (s.phase === 'pace') s.pace = c;
          else s.rations = c;
          sfx.select();
          s.phase = 'menu';
        } else if (enter()) s.phase = 'menu';
        break;
      }
      case 'rest': {
        let n = num();
        if (input.clicked()) for (let i = 0; i < 9; i++) if (inRect(m.x, m.y, 44 + i * 26, 96, 22, 18)) n = i + 1;
        if (n >= 1) {
          msg(`You rest for ${n} day${n > 1 ? 's' : ''}.`);
          s.phase = 'menu';
          for (let i = 0; i < n && alive().length; i++) newDay('rest');
        } else if (enter()) s.phase = 'menu';
        break;
      }
      case 'trade': {
        const tr = s.trade;
        if (!tr || tr.none) {
          if (ok() || input.clicked()) { s.trade = null; s.phase = 'menu'; }
          break;
        }
        const c = choose(2, 110);
        if (c === 0) {
          if (s.inv[tr.give] < tr.giveQty) { msg(`You don't have ${qtyName(tr.give, tr.giveQty)}.`); sfx.hit(); }
          else {
            s.inv[tr.give] -= tr.giveQty;
            s.inv[tr.get] = Math.min(ITEMS[tr.get].max, s.inv[tr.get] + tr.getQty);
            msg('It\'s a deal.');
            sfx.pickup();
          }
          s.trade = null;
          s.phase = 'menu';
        } else if (c === 1) { s.trade = null; s.phase = 'menu'; }
        break;
      }
      case 'hunt':
        updateHunt(dt);
        break;
      case 'river': {
        const c = choose(5, 112);
        if (c >= 0) cross(c);
        break;
      }
      case 'raft':
        updateRaft(dt);
        break;
      case 'arrive':
        if (enter() || input.clicked()) {
          over = true;
          const leader = s.party[0]?.name ?? 'Traveler';
          legends = [...legends, { name: leader, score: s.score, prof: PROFS[s.prof].name }].sort((a, b) => b.score - a.score).slice(0, 5);
          void host.store.set('legends', legends);
          host.gameOver({ score: s.score, won: true, message: `${alive().length} of 5 reached the valley. ${PROFS[s.prof].name} bonus x${PROFS[s.prof].mult}.` });
        }
        break;
    }
    if (s.party.length) {
      host.setStatus(`${dateStr()}   ${s.miles} mi   Food ${s.inv[FOOD]} lbs   Health ${healthLabel(avgHealth())}   ${money$(s.money)}`);
    } else host.setStatus('Trail West, 1848');
  }

  // ---------- drawing ----------
  function drawOpts(g: CanvasRenderingContext2D, labels: string[], y0: number): void {
    labels.forEach((l, i) => {
      const y = y0 + i * OPT_LH;
      if (m.inside && inRect(m.x, m.y, OPT_X - 8, y - 2, 284, OPT_LH)) rect(g, OPT_X - 8, y - 2, 284, OPT_LH, C.blue);
      text(g, `${(i + 1) % 10}. ${l}`, OPT_X, y, { color: C.white });
    });
  }

  function para(g: CanvasRenderingContext2D, s0: string, x: number, y: number, max = 38, color: string = C.white, lh = 10): number {
    const lines = wrapText(s0, max);
    lines.forEach((l, i) => text(g, l, x, y + i * lh, { color }));
    return y + lines.length * lh;
  }

  function sceneOpts(h: number) {
    const L = LANDMARKS[s.next];
    const remaining = L.mile - s.miles - (s.phase === 'travel' ? s.prog * s.lastMpd : 0);
    const lx = 64 - remaining * 2.2;
    return {
      scroll: s.scroll, roll: s.scroll, moving: s.phase === 'travel' && !s.msgs.length,
      snow: s.weather.includes('snow') || s.temp <= 20, desert: inDesert(), mountains: inMountains(),
      landmark: lx > -120 ? { art: L.art, x: lx } : undefined, h,
    };
  }

  function drawTravel(g: CanvasRenderingContext2D): void {
    drawPrairie(g, sceneOpts(112));
    rect(g, 0, 112, 320, 88, C.black);
    rect(g, 0, 112, 320, 2, C.brown);
    const L = LANDMARKS[s.next];
    const rows: [string, string][] = [
      ['Date:', dateStr()],
      ['Weather:', s.weather],
      ['Health:', healthLabel(avgHealth())],
      ['Food:', `${s.inv[FOOD]} pounds`],
      ['Next:', `${L.name}, ${Math.max(0, L.mile - s.miles)} mi`],
      ['Miles traveled:', `${s.miles}`],
    ];
    rows.forEach(([a, b], i) => {
      text(g, a, 8, 118 + i * 10, { color: C.lcyan });
      text(g, b, a.length > 8 ? 136 : 88, 118 + i * 10, { color: C.white });
    });
    if (t % 60 < 45) text(g, 'Press ENTER to size up the situation', 160, 186, { color: C.yellow, align: 'center' });
  }

  function drawMenu(g: CanvasRenderingContext2D): void {
    clear(g, C.black);
    rect(g, 0, 0, 320, 12, C.blue);
    const loc = s.at > 0 ? LANDMARKS[s.at].name : 'On the trail';
    text(g, loc, 160, 2, { color: C.yellow, align: 'center' });
    text(g, dateStr(), 160, 15, { color: C.white, align: 'center' });
    text(g, `Weather: ${s.weather}`, 8, 27, { color: C.lcyan });
    text(g, `Health: ${healthLabel(avgHealth())}`, 8, 37, { color: C.lcyan });
    text(g, `Pace: ${PACES[s.pace]}`, 176, 27, { color: C.lcyan });
    text(g, `Food: ${RATIONS[s.rations]}`, 176, 37, { color: C.lcyan });
    text(g, 'You may:', 8, 50, { color: C.white });
    drawOpts(g, menuOpts().map((o) => o.label), 62);
    text(g, 'What is your choice?', 8, 188, { color: C.yellow });
  }

  function drawStore(g: CanvasRenderingContext2D): void {
    const st = s.store;
    if (!st) return;
    clear(g, C.black);
    rect(g, 0, 0, 320, 11, C.brown);
    text(g, st.name, 4, 2, { color: C.yellow });
    text(g, dateStr(), 316, 2, { color: C.white, align: 'right' });
    drawShopkeeper(g, 4, 14, t);
    para(g, ITEMS[st.sel].advice, 78, 16, 29, C.lgreen);
    if (st.mult > 1) text(g, `Prices here: x${st.mult.toFixed(2)}`, 78, 66, { color: C.lred });
    ITEMS.forEach((it, i) => {
      const y = 80 + i * 12;
      if (i === st.sel) rect(g, 0, y - 2, 320, 11, C.blue);
      text(g, `${i + 1} ${it.name}`, 4, y, { color: C.white });
      rect(g, 100, y - 2, 11, 10, C.dgray);
      text(g, '-', 102, y - 1, { color: C.white });
      rect(g, 196, y - 2, 11, 10, C.dgray);
      text(g, '+', 198, y - 1, { color: C.white });
      const q = st.cart[i];
      const label = i === OX ? `${q / 2} yoke` : i === FOOD ? `${q} lbs` : i === AMMO ? `${q / 20} box` : `${q}`;
      text(g, label, 116, y, { color: C.yellow });
      text(g, money$(q * it.price * st.mult), 316, y, { color: C.white, align: 'right' });
    });
    const bill = st.cart.reduce((n, q, i) => n + q * ITEMS[i].price * st.mult, 0);
    text(g, `Bill ${money$(bill)}`, 4, 168, { color: bill > s.money ? C.lred : C.white });
    text(g, `Cash ${money$(s.money)}`, 316, 168, { color: C.lgreen, align: 'right' });
    text(g, 'UP/DN pick  L/R amount', 4, 186, { color: C.lgray });
    const hov = m.inside && inRect(m.x, m.y, 200, 182, 116, 14);
    rect(g, 200, 182, 116, 14, hov ? C.lred : C.red);
    text(g, 'LEAVE STORE', 258, 185, { color: C.white, align: 'center' });
  }

  function drawNames(g: CanvasRenderingContext2D): void {
    clear(g, C.black);
    text(g, 'Name the members of your party:', 8, 4, { color: C.yellow });
    s.party.forEach((p, i) => {
      const y = 20 + i * 12;
      const cur = i === s.nameIdx;
      if (cur) rect(g, 8, y - 2, 304, 12, C.blue);
      text(g, i === 0 ? 'Leader:' : `Member ${i + 1}:`, 16, y, { color: C.lcyan });
      text(g, p.name + (cur && t % 40 < 20 ? '_' : ''), 120, y, { color: cur && s.nameFresh ? C.lgray : C.white });
    });
    text(g, 'Type a name or click the letters.', 8, 82, { color: C.lgray });
    for (const k of kbKeys()) {
      const hov = m.inside && inRect(m.x, m.y, k.x, k.y, k.w, 14);
      rect(g, k.x, k.y, k.w, 14, hov ? C.lblue : C.dgray);
      strokeRect(g, k.x, k.y, k.w, 14, C.lgray);
      text(g, k.label, k.x + k.w / 2, k.y + 3, { color: C.white, align: 'center' });
    }
    text(g, 'ENTER: accept name, next member', 8, 172, { color: C.yellow });
    text(g, 'BACKSPACE: erase', 8, 184, { color: C.lgray });
  }

  function drawSupplies(g: CanvasRenderingContext2D): void {
    clear(g, C.black);
    rect(g, 0, 0, 320, 12, C.blue);
    text(g, 'Your Supplies', 160, 2, { color: C.yellow, align: 'center' });
    const rows: [string, string][] = [
      ['oxen', `${s.inv[OX]}`], ['sets of clothing', `${s.inv[CLOTH]}`], ['bullets', `${s.inv[AMMO]}`],
      ['wagon wheels', `${s.inv[WHEEL]}`], ['wagon axles', `${s.inv[AXLE]}`], ['wagon tongues', `${s.inv[TONGUE]}`],
      ['pounds of food', `${s.inv[FOOD]}`], ['money left', money$(s.money)],
    ];
    rows.forEach(([a, b], i) => {
      text(g, a, 24, 18 + i * 10, { color: C.lcyan });
      text(g, b, 296, 18 + i * 10, { color: C.white, align: 'right' });
    });
    text(g, 'Your party:', 8, 104, { color: C.yellow });
    s.party.forEach((p, i) => {
      const y = 116 + i * 11;
      text(g, p.name, 24, y, { color: p.alive ? C.white : C.dgray });
      const st = !p.alive ? 'dead' : healthLabel(p.health) + (p.ill ? `, ${p.ill.replace(/^an? /, '')}` : '');
      text(g, st, 120, y, { color: !p.alive ? C.dgray : p.ill ? C.lred : C.lgreen });
    });
    text(g, 'Press ENTER to continue', 160, 188, { color: C.yellow, align: 'center' });
  }

  function drawMap(g: CanvasRenderingContext2D): void {
    clear(g, C.black);
    text(g, 'Trail Map', 160, 2, { color: C.yellow, align: 'center' });
    rect(g, 8, 14, 304, 136, C.green);
    rect(g, 8, 14, 10, 136, C.blue);
    rect(g, mapX(1450), 14, mapX(1150) - mapX(1450), 136, C.yellow);
    for (const [a, b] of [[830, 1000], [1550, 1800]]) {
      for (let mi = a; mi < b; mi += 30) {
        const x = mapX(mi);
        for (const dy of [-26, 24]) {
          const y = mapY(mi) + dy;
          g.fillStyle = C.dgray;
          g.beginPath();
          g.moveTo(x - 7, y + 6);
          g.lineTo(x, y - 6);
          g.lineTo(x + 7, y + 6);
          g.fill();
        }
      }
    }
    for (const L of LANDMARKS) {
      if (L.type !== 'river') continue;
      const x = mapX(L.mile);
      g.strokeStyle = C.lblue;
      g.lineWidth = 2;
      g.beginPath();
      for (let y = 14; y <= 150; y += 4) g.lineTo(x + Math.sin(y * 0.15 + L.mile) * 3, y);
      g.stroke();
    }
    for (let mi = 0; mi < TOTAL_MILES; mi += 10) {
      const done = mi < s.miles;
      if (done || (mi / 10) % 2 === 0) rect(g, mapX(mi) - 1, mapY(mi) - 1, done ? 3 : 2, done ? 3 : 2, done ? C.red : C.brown);
    }
    let hover = '';
    for (const L of LANDMARKS) {
      const x = mapX(L.mile);
      const y = mapY(L.mile);
      if (L.type === 'fort') rect(g, x - 3, y - 3, 6, 6, C.white);
      else circle(g, x, y, 2.5, L.mile <= s.miles ? C.lgray : C.white);
      if (m.inside && dist(m.x, m.y, x, y) < 7) hover = `${L.name} (${L.mile} mi)`;
    }
    const wx = mapX(s.miles);
    const wy = mapY(s.miles);
    if (t % 30 < 20) { rect(g, wx - 4, wy - 8, 8, 5, C.white); rect(g, wx - 4, wy - 3, 8, 2, C.brown); }
    const L = LANDMARKS[s.next];
    text(g, `Traveled ${s.miles} of ${TOTAL_MILES} miles`, 8, 156, { color: C.white });
    text(g, hover || `Next: ${L.name}`, 8, 168, { color: hover ? C.yellow : C.lcyan });
    text(g, 'Press ENTER to continue', 160, 188, { color: C.yellow, align: 'center' });
  }

  function drawHunt(g: CanvasRenderingContext2D): void {
    const h = s.hunt;
    if (!h) return;
    clear(g, C.green);
    for (let i = 0; i < 80; i++) rect(g, (i * 97) % 320, 14 + ((i * 53) % 186), 2, 1, C.lgreen);
    for (const o of h.obs) {
      if (o.k === 0) { rect(g, o.x - 1, o.y - 2, 3, 6, C.brown); circle(g, o.x, o.y - 6, 7, '#006600'); }
      else if (o.k === 1) { circle(g, o.x, o.y, 5, C.dgray); rect(g, o.x - 2, o.y - 3, 3, 2, C.lgray); }
      else circle(g, o.x, o.y, 4, '#228822');
    }
    const f = Math.floor(t / 6);
    for (const a of h.animals) if (a.dead) drawAnimal(g, a.kind, a.x, a.y - ANIMALS[a.kind].h, 1, 0, true);
    for (const a of h.animals) if (!a.dead) drawAnimal(g, a.kind, a.x, a.y, Math.sign(a.vx), f, false);
    for (const b of h.bullets) rect(g, b.x - 1, b.y - 1, 2, 2, C.white);
    drawHunter(g, h.x, h.y, h.ax, h.ay);
    rect(g, 0, 0, 320, 11, C.black);
    text(g, `Bullets ${s.inv[AMMO]}`, 4, 2, { color: C.white });
    text(g, `Meat ${h.lbs} lbs`, 128, 2, { color: C.yellow });
    text(g, `${Math.max(0, Math.ceil(HUNT_TIME - h.time))}s`, 316, 2, { color: C.lcyan, align: 'right' });
    if (h.time < 4) {
      rect(g, 20, 180, 280, 14, C.black);
      text(g, 'Arrows aim  SPACE shoot  ENTER quit', 160, 183, { color: C.white, align: 'center' });
    }
  }

  function drawRiver(g: CanvasRenderingContext2D): void {
    const r = s.river;
    if (!r) return;
    clear(g, C.black);
    drawPrairie(g, { scroll: s.scroll, roll: 0, moving: false, snow: s.temp <= 20, desert: false, mountains: false, landmark: { art: 'river', x: 30 }, h: 70 });
    text(g, LANDMARKS[s.at].name, 160, 74, { color: C.yellow, align: 'center' });
    text(g, `Width: ${r.width} ft   Depth: ${r.depth} ft`, 8, 86, { color: C.lcyan });
    text(g, `Weather: ${s.weather}`, 8, 97, { color: C.lcyan });
    drawOpts(g, ['Attempt to ford the river', 'Caulk wagon and float it', `Take a ferry (${money$(r.ferry)})`, 'Wait to see if it improves', 'Get more information'], 112);
    text(g, 'What is your choice?', 8, 184, { color: C.yellow });
  }

  function drawRaftGame(g: CanvasRenderingContext2D): void {
    const R = s.raft;
    if (!R) return;
    clear(g, C.blue);
    for (let y = 0; y < 200; y += 4) {
      const wy = y - R.scroll;
      const l = bankL(wy);
      const r = bankR(wy);
      rect(g, 0, y, l, 4, C.brown);
      rect(g, l - 3, y, 3, 4, C.lgray);
      rect(g, r, y, 320 - r, 4, C.red);
      rect(g, r, y, 3, 4, C.lgray);
      if (((Math.floor(wy / 4) % 9) + 9) % 9 === 0) rect(g, l + ((Math.floor(wy) * 37) % 120 + 120) % 120 + 10, y, 14, 1, C.lblue);
    }
    for (let i = 0; i < 6; i++) {
      const y = ((i * 41 + R.scroll * 0.6) % 220) - 10;
      rect(g, bankL(y - R.scroll) - 22, y, 6, 6, C.green);
      rect(g, bankR(y - R.scroll) + 14, y + 10, 6, 6, C.green);
    }
    for (const k of R.rocks) {
      circle(g, k.x, k.y, k.r, C.dgray);
      circle(g, k.x - 2, k.y - 2, k.r * 0.5, C.lgray);
      rect(g, k.x - k.r, k.y - k.r - 2, k.r * 2, 2, C.white);
    }
    if (R.inv <= 0 || t % 8 < 4) drawRaft(g, R.x, RAFT_Y);
    rect(g, 0, 0, 320, 11, C.black);
    const togo = Math.max(0, Math.round(120 * (1 - R.time / RAFT_TIME)));
    text(g, 'Thunder Gorge', 4, 2, { color: C.yellow });
    text(g, `${togo} miles to go`, 316, 2, { color: C.white, align: 'right' });
    if (R.noteT > 0) {
      const lines = wrapText(R.note, 38);
      rect(g, 0, 176, 320, lines.length * 10 + 4, C.black);
      lines.forEach((l, i) => text(g, l, 4, 178 + i * 10, { color: C.lred }));
    } else if (R.time < 4) {
      rect(g, 40, 184, 240, 12, C.black);
      text(g, 'Arrows: steer the raft', 160, 186, { color: C.white, align: 'center' });
    }
  }

  function drawArrive(g: CanvasRenderingContext2D): void {
    clear(g, C.black);
    drawLandmark(g, 'valley', 270, 40, 20);
    text(g, 'Points for arriving', 8, 6, { color: C.yellow });
    s.scoreLines.forEach((l, i) => {
      const [a, b] = l.split('|');
      text(g, a, 8, 22 + i * 10, { color: C.lcyan });
      text(g, b, 312, 22 + i * 10, { color: C.white, align: 'right' });
    });
    text(g, `TOTAL: ${s.score}`, 160, 172, { color: C.yellow, align: 'center' });
    text(g, 'Press ENTER', 160, 188, { color: C.white, align: 'center' });
  }

  function drawMsg(g: CanvasRenderingContext2D, ms: { text: string; tomb?: string; cause?: string }): void {
    if (ms.tomb) {
      drawTomb(g, ms.tomb, ms.cause ?? '');
      const lines = wrapText(ms.text, 38);
      rect(g, 0, 150, 320, 50, C.black);
      lines.forEach((l, i) => text(g, l, 160, 156 + i * 10, { color: C.white, align: 'center' }));
      text(g, 'Press ENTER to continue', 160, 188, { color: C.yellow, align: 'center' });
      return;
    }
    const lines = wrapText(ms.text, 34);
    const h = lines.length * 10 + 26;
    const y = Math.round((200 - h) / 2);
    rect(g, 12, y, 296, h, C.black);
    strokeRect(g, 14, y + 2, 292, h - 4, C.white);
    lines.forEach((l, i) => text(g, l, 24, y + 8 + i * 10, { color: C.white }));
    text(g, 'Press ENTER to continue', 160, y + h - 14, { color: C.yellow, align: 'center' });
  }

  function draw(g: CanvasRenderingContext2D): void {
    g.imageSmoothingEnabled = false;
    switch (s.phase) {
      case 'title':
        clear(g, C.black);
        drawPrairie(g, { scroll: t * 0.6, roll: t * 0.6, moving: true, snow: false, desert: false, mountains: false, h: 96 });
        text(g, 'TRAIL WEST', 161, 103, { size: 24, color: C.brown, align: 'center' });
        text(g, 'TRAIL WEST', 160, 102, { size: 24, color: C.yellow, align: 'center' });
        text(g, 'Missouri to the Pacific, 1848', 160, 124, { color: C.lcyan, align: 'center' });
        drawOpts(g, ['Travel the trail', 'Learn about the trail', 'See the Trail Legends'], 136);
        text(g, 'What is your choice?', 8, 188, { color: C.yellow });
        break;
      case 'learn':
        clear(g, C.black);
        text(g, `The Trail (${s.page + 1}/${LEARN.length})`, 160, 10, { color: C.yellow, align: 'center' });
        para(g, LEARN[Math.min(s.page, LEARN.length - 1)], 8, 40, 38, C.white, 12);
        text(g, 'Press ENTER to continue', 160, 188, { color: C.yellow, align: 'center' });
        break;
      case 'legends':
        clear(g, C.black);
        text(g, 'The Trail Legends', 160, 10, { color: C.yellow, align: 'center' });
        if (!legends.length) text(g, 'No one has finished yet.', 160, 60, { color: C.lgray, align: 'center' });
        legends.forEach((l, i) => {
          text(g, `${i + 1}. ${l.name}`, 24, 40 + i * 14, { color: C.white });
          text(g, l.prof, 150, 40 + i * 14, { color: C.lcyan });
          text(g, `${l.score}`, 296, 40 + i * 14, { color: C.yellow, align: 'right' });
        });
        text(g, 'Press ENTER to continue', 160, 188, { color: C.yellow, align: 'center' });
        break;
      case 'prof':
        clear(g, C.black);
        para(g, 'Many kinds of people made the trip west. You may:', 8, 20, 38, C.white);
        drawOpts(g, ['Be a banker from the city', 'Be a carpenter from Ohio', 'Be a farmer from Illinois', 'Find out the differences'], 64);
        text(g, 'What is your choice?', 8, 188, { color: C.yellow });
        break;
      case 'profinfo':
        clear(g, C.black);
        para(g, 'Traveling west isn\'t easy! The more money you have, the easier the trip. The banker starts with $1600, the carpenter with $800, and the farmer with only $400.', 8, 16);
        para(g, 'But at the end, the carpenter earns double points and the farmer triple points.', 8, 110, 38, C.lgreen);
        text(g, 'Press ENTER to continue', 160, 188, { color: C.yellow, align: 'center' });
        break;
      case 'names':
        drawNames(g);
        break;
      case 'month':
        clear(g, C.black);
        para(g, 'It is 1848. Your jumping off place is Kesterton, Missouri. Which month will you leave?', 8, 16);
        drawOpts(g, ['March', 'April', 'May', 'June', 'July', 'Ask for advice'], 64);
        text(g, 'What is your choice?', 8, 188, { color: C.yellow });
        break;
      case 'monthinfo':
        clear(g, C.black);
        para(g, 'Leave too early and there won\'t be grass for the oxen, and the rivers run high with spring melt. Leave too late and winter snow will catch you in the mountains. Most folks set out in April or May.', 8, 16);
        text(g, 'Press ENTER to continue', 160, 188, { color: C.yellow, align: 'center' });
        break;
      case 'store':
        drawStore(g);
        break;
      case 'travel':
        drawTravel(g);
        break;
      case 'menu':
        drawMenu(g);
        break;
      case 'supplies':
        drawSupplies(g);
        break;
      case 'map':
        drawMap(g);
        break;
      case 'pace':
        clear(g, C.black);
        text(g, `Current pace: ${PACES[s.pace]}`, 8, 16, { color: C.yellow });
        para(g, 'Change the pace you travel. Faster means more miles a day but wears your party down.', 8, 32, 38, C.lgray);
        drawOpts(g, ['Steady (8 hours a day)', 'Strenuous (12 hours a day)', 'Grueling (16 hours a day)'], 70);
        text(g, 'ENTER: keep current pace', 8, 188, { color: C.yellow });
        break;
      case 'rations':
        clear(g, C.black);
        text(g, `Current rations: ${RATIONS[s.rations]}`, 8, 16, { color: C.yellow });
        para(g, 'Change how much food your party eats each day. Less food stretches supplies but harms health.', 8, 32, 38, C.lgray);
        drawOpts(g, ['Filling (3 lbs/person)', 'Meager (2 lbs/person)', 'Bare bones (1 lb/person)'], 70);
        text(g, 'ENTER: keep current rations', 8, 188, { color: C.yellow });
        break;
      case 'rest':
        clear(g, C.black);
        para(g, 'How many days would you like to rest? Resting helps the sick recover.', 8, 30);
        for (let i = 0; i < 9; i++) {
          const hov = m.inside && inRect(m.x, m.y, 44 + i * 26, 96, 22, 18);
          rect(g, 44 + i * 26, 96, 22, 18, hov ? C.lblue : C.dgray);
          text(g, `${i + 1}`, 55 + i * 26, 101, { color: C.white, align: 'center' });
        }
        text(g, 'Press 1-9, or ENTER to cancel', 8, 188, { color: C.yellow });
        break;
      case 'trade': {
        clear(g, C.black);
        const tr = s.trade;
        text(g, 'Trading', 160, 10, { color: C.yellow, align: 'center' });
        text(g, dateStr(), 160, 24, { color: C.lgray, align: 'center' });
        if (!tr || tr.none) {
          para(g, 'Nobody wants to trade with you today.', 8, 60);
          text(g, 'Press ENTER to continue', 160, 188, { color: C.yellow, align: 'center' });
        } else {
          para(g, `A fellow traveler would like ${qtyName(tr.give, tr.giveQty)}. In exchange, they offer ${qtyName(tr.get, tr.getQty)}.`, 8, 44);
          text(g, `You have ${qtyName(tr.give, s.inv[tr.give])}.`, 8, 90, { color: C.lcyan });
          drawOpts(g, ['Accept the trade', 'Decline'], 110);
        }
        break;
      }
      case 'talk':
        clear(g, C.black);
        if (s.at >= 0) {
          drawPrairie(g, { scroll: s.scroll, roll: 0, moving: false, snow: false, desert: inDesert(), mountains: inMountains(), landmark: { art: LANDMARKS[s.at].art, x: 30 }, h: 80 });
          text(g, LANDMARKS[s.at].name, 160, 86, { color: C.yellow, align: 'center' });
        }
        para(g, s.talk, 8, 102, 38, C.white);
        text(g, 'Press ENTER to continue', 160, 188, { color: C.yellow, align: 'center' });
        break;
      case 'hunt':
        drawHunt(g);
        break;
      case 'river':
        drawRiver(g);
        break;
      case 'raft':
        drawRaftGame(g);
        break;
      case 'arrive':
        drawArrive(g);
        break;
    }
    if (s.msgs.length) drawMsg(g, s.msgs[0]);
  }

  return {
    update,
    draw,
    save: () => (over || s.phase === 'title' || s.phase === 'learn' || s.phase === 'legends' ? undefined : s),
    wantsText: () => s.phase === 'names',
  } satisfies Game;
};

export default createTrailWest;
