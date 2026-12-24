export type Genre = 'Cards' | 'Puzzle' | 'Arcade' | 'Strategy' | 'Simulation' | 'Adventure' | 'Creative';

export interface Mouse {
  /** Position in game pixels (0..width, 0..height). */
  x: number;
  y: number;
  down: boolean;
  rightDown: boolean;
  inside: boolean;
}

/**
 * Keyboard codes are `KeyboardEvent.code` values ("ArrowLeft", "KeyZ", "Space", "Enter", "Digit1").
 * The shell reserves KeyP and Escape (pause) and F2 (fullscreen); games must not use them.
 * "Pressed"/"clicked" flags are true for exactly one update step.
 */
export interface Input {
  down(code: string): boolean;
  pressed(code: string): boolean;
  released(code: string): boolean;
  anyPressed(): boolean;
  readonly mouse: Mouse;
  clicked(): boolean;
  rightClicked(): boolean;
  mouseReleased(): boolean;
  doubleClicked(): boolean;
  /** Wheel delta accumulated this step (positive = down). */
  readonly wheel: number;
  /** Printable characters typed this step. */
  readonly typed: readonly string[];
}

export interface Sfx {
  tone(freq: number, dur?: number, type?: OscillatorType, vol?: number, slideTo?: number): void;
  noise(dur?: number, vol?: number, filterFreq?: number): void;
  blip(): void;
  select(): void;
  hit(): void;
  boom(): void;
  pickup(): void;
  jump(): void;
  laser(): void;
  win(): void;
  lose(): void;
}

export interface GameStore {
  get<T>(key: string): Promise<T | undefined>;
  set(key: string, value: unknown): Promise<void>;
}

export interface GameResult {
  score?: number;
  won?: boolean;
  message?: string;
}

export interface GameHost {
  readonly id: string;
  readonly width: number;
  readonly height: number;
  readonly input: Input;
  readonly sfx: Sfx;
  /** Per-game persistent key/value store (IndexedDB) for unlocks, libraries, options. */
  readonly store: GameStore;
  /** Best score recorded so far (localStorage). */
  readonly highScore: number;
  /** Ends the session: shows the game-over screen, records the score, clears the resume save. */
  gameOver(result?: GameResult): void;
  /** Ask the shell to write the resume snapshot (`Game.save()`) right away. */
  requestSave(): void;
  /** Short text for the player's status bar, e.g. "Score 1200  Lives 3". */
  setStatus(text: string): void;
}

export interface Game {
  /** Fixed step, dt = 1/60 s. */
  update(dt: number): void;
  draw(g: CanvasRenderingContext2D): void;
  /** JSON-serializable snapshot; passed back as `saved` to the factory on Continue. */
  save?(): unknown;
  /** True while a text field has focus, so the shell lets KeyP through instead of pausing. */
  wantsText?(): boolean;
  destroy?(): void;
}

export type GameFactory = (host: GameHost, saved?: unknown) => Game;

export interface GameModule {
  default: GameFactory;
}

export interface GameMeta {
  id: string;
  title: string;
  year: string;
  genre: Genre;
  blurb: string;
  controls: string;
  width: number;
  height: number;
  colors: [string, string];
  load: () => Promise<GameModule>;
}
