export type DisplayMode = 'window' | 'fullscreen';

export interface Prefs {
  volume: number;
  muted: boolean;
  displayMode: DisplayMode;
  scanlines: boolean;
}

const PREFS_KEY = 'arcade.prefs';
const RECENT_KEY = 'arcade.recent';
const HIGH_PREFIX = 'arcade.hi.';
const DEFAULTS: Prefs = { volume: 0.6, muted: false, displayMode: 'window', scanlines: true };

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage full or disabled */
  }
}

const listeners = new Set<(p: Prefs) => void>();

export function getPrefs(): Prefs {
  return { ...DEFAULTS, ...read<Partial<Prefs>>(PREFS_KEY, {}) };
}

export function setPrefs(patch: Partial<Prefs>): Prefs {
  const next = { ...getPrefs(), ...patch };
  write(PREFS_KEY, next);
  listeners.forEach((l) => l(next));
  return next;
}

export function onPrefs(fn: (p: Prefs) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function getRecent(): string[] {
  return read<string[]>(RECENT_KEY, []);
}

export function pushRecent(id: string): void {
  write(RECENT_KEY, [id, ...getRecent().filter((x) => x !== id)].slice(0, 8));
}

export function getHigh(id: string): number {
  return read<number>(HIGH_PREFIX + id, 0);
}

/** Returns true when the score is a new record. */
export function submitHigh(id: string, score: number): boolean {
  if (score > getHigh(id)) {
    write(HIGH_PREFIX + id, score);
    return true;
  }
  return false;
}
