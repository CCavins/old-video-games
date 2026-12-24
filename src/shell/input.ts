import type { Input, Mouse } from '../shared/types';

const BLOCK_DEFAULT = new Set([
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab', 'Backspace',
  'F1', 'F3', 'F5', 'F6', 'F7', 'F8', 'F9',
]);

/** Keyboard + mouse state for the active game. Coordinates are mapped into game pixels. */
export class InputState implements Input {
  readonly mouse: Mouse = { x: 0, y: 0, down: false, rightDown: false, inside: false };
  wheel = 0;
  typed: string[] = [];

  private keys = new Set<string>();
  private justDown = new Set<string>();
  private justUp = new Set<string>();
  private click = false;
  private rclick = false;
  private release = false;
  private dbl = false;
  private ac = new AbortController();
  enabled = true;

  constructor(private canvas: HTMLCanvasElement, private w: number, private h: number) {
    const opts = { signal: this.ac.signal };
    window.addEventListener('keydown', (e) => this.onKeyDown(e), opts);
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
      this.justUp.add(e.code);
    }, opts);
    window.addEventListener('blur', () => this.keys.clear(), opts);
    canvas.addEventListener('pointerdown', (e) => {
      this.move(e);
      canvas.setPointerCapture(e.pointerId);
      if (e.button === 2) {
        this.mouse.rightDown = true;
        this.rclick = true;
      } else if (e.button === 0) {
        this.mouse.down = true;
        this.click = true;
      }
      e.preventDefault();
    }, opts);
    canvas.addEventListener('pointermove', (e) => this.move(e), opts);
    canvas.addEventListener('pointerup', (e) => {
      this.move(e);
      if (e.button === 2) this.mouse.rightDown = false;
      else if (e.button === 0) {
        this.mouse.down = false;
        this.release = true;
      }
    }, opts);
    canvas.addEventListener('pointerleave', () => (this.mouse.inside = false), opts);
    canvas.addEventListener('dblclick', (e) => {
      this.move(e);
      this.dbl = true;
    }, opts);
    canvas.addEventListener('contextmenu', (e) => e.preventDefault(), opts);
    canvas.addEventListener('wheel', (e) => {
      this.wheel += Math.sign(e.deltaY);
      e.preventDefault();
    }, { signal: this.ac.signal, passive: false });
  }

  private onKeyDown(e: KeyboardEvent): void {
    if (!this.enabled) return;
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
    if (BLOCK_DEFAULT.has(e.code)) e.preventDefault();
    if (!e.repeat) {
      this.keys.add(e.code);
      this.justDown.add(e.code);
    }
    if (e.key.length === 1 && !e.ctrlKey && !e.metaKey) this.typed.push(e.key);
  }

  private move(e: MouseEvent): void {
    const r = this.canvas.getBoundingClientRect();
    this.mouse.x = ((e.clientX - r.left) / r.width) * this.w;
    this.mouse.y = ((e.clientY - r.top) / r.height) * this.h;
    this.mouse.inside = this.mouse.x >= 0 && this.mouse.y >= 0 && this.mouse.x < this.w && this.mouse.y < this.h;
  }

  down = (code: string) => this.keys.has(code);
  pressed = (code: string) => this.justDown.has(code);
  released = (code: string) => this.justUp.has(code);
  anyPressed = () => this.justDown.size > 0 || this.click;
  clicked = () => this.click;
  rightClicked = () => this.rclick;
  mouseReleased = () => this.release;
  doubleClicked = () => this.dbl;

  endFrame(): void {
    this.justDown.clear();
    this.justUp.clear();
    this.click = this.rclick = this.release = this.dbl = false;
    this.wheel = 0;
    this.typed = [];
  }

  reset(): void {
    this.keys.clear();
    this.mouse.down = this.mouse.rightDown = false;
    this.endFrame();
  }

  dispose(): void {
    this.ac.abort();
  }
}
