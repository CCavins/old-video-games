import type { Game, GameFactory, GameHost, GameMeta, GameResult } from '../shared/types';
import { InputState } from './input';
import { sfx } from '../shared/audio';
import { idb, type SaveRecord } from '../storage/db';
import { getHigh, getPrefs, pushRecent, setPrefs, submitHigh, type DisplayMode } from '../storage/prefs';
import { PIXEL_FONT } from '../shared/draw';
import { icon } from './icons';
import { cover, fallbackCover } from './covers';

type State = 'loading' | 'title' | 'playing' | 'paused' | 'over' | 'error';

const AUTOSAVE_SECONDS = 15;
const STEP = 1 / 60;

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

function timeAgo(at: number): string {
  const s = Math.round((Date.now() - at) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return new Date(at).toLocaleDateString();
}

export class Player {
  private root: HTMLElement;
  private win: HTMLElement;
  private canvas: HTMLCanvasElement;
  private g: CanvasRenderingContext2D;
  private overlay: HTMLElement;
  private statusText: HTMLElement;
  private saveText: HTMLElement;
  private input: InputState;
  private host: GameHost;
  private factory: GameFactory | null = null;
  private game: Game | null = null;
  private state: State = 'loading';
  private saved: SaveRecord | undefined;
  private raf = 0;
  private last = 0;
  private acc = 0;
  private sinceSave = 0;
  private ac = new AbortController();
  private closed = false;

  constructor(private meta: GameMeta, mode: DisplayMode, private onClose: () => void) {
    this.root = document.createElement('div');
    this.root.className = 'player-backdrop';
    this.root.innerHTML = `
      <div class="player-window" role="dialog" aria-label="${esc(meta.title)}" style="--c1:${meta.colors[0]};--c2:${meta.colors[1]}">
        <div class="titlebar">
          <span class="tb-dot"></span>
          <span class="tb-title">${esc(meta.title)}</span>
          <div class="tb-buttons">
            <button data-act="pause" title="Pause (P)">${icon('pause')}</button>
            <button data-act="save" title="Save now">${icon('save')}</button>
            <button data-act="mute" title="Sound">${icon(getPrefs().muted ? 'mute' : 'sound')}</button>
            <button data-act="fullscreen" title="Fullscreen (F2)">${icon('expand')}</button>
            <button data-act="close" class="tb-close" title="Back to library">${icon('close')}</button>
          </div>
        </div>
        <div class="screen">
          <canvas width="${meta.width}" height="${meta.height}" tabindex="0"></canvas>
          <div class="scanlines"></div>
          <div class="overlay"></div>
        </div>
        <div class="statusbar"><span class="st-text">${esc(meta.controls)}</span><span class="st-save"></span></div>
      </div>`;
    this.win = this.root.querySelector('.player-window')!;
    this.canvas = this.root.querySelector('canvas')!;
    this.g = this.canvas.getContext('2d')!;
    this.g.imageSmoothingEnabled = false;
    this.overlay = this.root.querySelector('.overlay')!;
    this.statusText = this.root.querySelector('.st-text')!;
    this.saveText = this.root.querySelector('.st-save')!;
    this.input = new InputState(this.canvas, meta.width, meta.height);
    this.root.classList.toggle('no-scanlines', !getPrefs().scanlines);

    const id = meta.id;
    const self = this;
    this.host = {
      id, width: meta.width, height: meta.height, input: this.input, sfx,
      store: {
        get: <T>(key: string) => idb.get<T>('data', `${id}:${key}`),
        set: (key: string, value: unknown) => idb.set('data', `${id}:${key}`, value),
      },
      get highScore() { return getHigh(id); },
      gameOver: (r?: GameResult) => self.finish(r ?? {}),
      requestSave: () => void self.persist(),
      setStatus: (t: string) => { self.statusText.textContent = t; },
    };

    this.bindUi();
    document.body.appendChild(this.root);
    document.body.classList.add('playing');
    sfx.unlock();
    if (mode === 'fullscreen') this.setFullscreen(true);
    this.fit();
    this.renderOverlay();
    this.raf = requestAnimationFrame(this.frame);
    void this.load();
  }

  private bindUi(): void {
    const signal = this.ac.signal;
    this.root.addEventListener('error', (e) => {
      const img = e.target;
      if (!(img instanceof HTMLImageElement) || !img.dataset.fallback || img.src === img.dataset.fallback) return;
      img.src = img.dataset.fallback;
    }, true);
    this.root.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-act]');
      if (!btn) return;
      sfx.unlock();
      switch (btn.dataset.act) {
        case 'pause': this.togglePause(); break;
        case 'save': void this.persist(true); break;
        case 'mute': {
          const muted = !getPrefs().muted;
          setPrefs({ muted });
          btn.innerHTML = icon(muted ? 'mute' : 'sound');
          break;
        }
        case 'fullscreen': this.setFullscreen(!this.isFullscreen()); break;
        case 'close': void this.close(); break;
        case 'new': void this.start(true); break;
        case 'continue': void this.start(false); break;
        case 'resume': this.setState('playing'); break;
      }
    }, { signal });
    this.root.addEventListener('mousedown', (e) => {
      if (e.target === this.root) void this.close();
    }, { signal });
    window.addEventListener('keydown', (e) => this.onKey(e), { signal });
    window.addEventListener('resize', () => this.fit(), { signal });
    document.addEventListener('fullscreenchange', () => {
      this.root.classList.toggle('is-fullscreen', this.isFullscreen());
      this.fit();
    }, { signal });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.state === 'playing') this.setState('paused');
    }, { signal });
    window.addEventListener('pagehide', () => void this.persist(), { signal });
    let hideTimer = 0;
    this.win.addEventListener('pointermove', () => {
      this.win.classList.add('show-chrome');
      clearTimeout(hideTimer);
      hideTimer = window.setTimeout(() => this.win.classList.remove('show-chrome'), 1800);
    }, { signal });
  }

  private onKey(e: KeyboardEvent): void {
    if (e.code === 'F2') {
      e.preventDefault();
      this.setFullscreen(!this.isFullscreen());
      return;
    }
    if (e.code === 'Escape' && this.win.classList.contains('soft-fs')) {
      e.preventDefault();
      this.setFullscreen(false);
      return;
    }
    if (e.code === 'KeyP' && this.state === 'playing' && this.game?.wantsText?.()) return;
    if (e.code === 'KeyP' || e.code === 'Escape') {
      if (this.state === 'playing' || this.state === 'paused') {
        e.preventDefault();
        this.togglePause();
      } else if (e.code === 'Escape' && !this.isFullscreen()) {
        void this.close();
      }
      return;
    }
    if (e.code === 'Enter' && !e.repeat) {
      if (this.state === 'title') void this.start(!this.saved);
      else if (this.state === 'over') void this.start(true);
      else if (this.state === 'paused') this.setState('playing');
    }
  }

  private async load(): Promise<void> {
    try {
      const [mod, saved] = await Promise.all([this.meta.load(), idb.get<SaveRecord>('saves', this.meta.id).catch(() => undefined)]);
      await document.fonts.load(`8px ${PIXEL_FONT}`).catch(() => undefined);
      this.factory = mod.default;
      this.saved = saved;
      this.setState('title');
    } catch (err) {
      console.error(err);
      this.setState('error');
    }
  }

  private async start(fresh: boolean): Promise<void> {
    if (!this.factory) return;
    sfx.unlock();
    this.game?.destroy?.();
    this.game = null;
    this.input.reset();
    this.statusText.textContent = this.meta.controls;
    let data: unknown;
    if (fresh) {
      this.saved = undefined;
      await idb.del('saves', this.meta.id).catch(() => undefined);
    } else {
      data = this.saved?.data;
    }
    try {
      this.game = this.factory(this.host, data);
    } catch (err) {
      console.error(err);
      if (data === undefined) {
        this.setState('error');
        return;
      }
      this.game = this.factory(this.host, undefined);
    }
    pushRecent(this.meta.id);
    localStorage.setItem('arcade.lastGame', this.meta.id);
    this.sinceSave = 0;
    this.setState('playing');
    this.canvas.focus({ preventScroll: true });
  }

  private finish(r: GameResult): void {
    if (this.state !== 'playing') return;
    const score = r.score ?? 0;
    const record = score > 0 && submitHigh(this.meta.id, score);
    void this.saveThumb();
    this.saved = undefined;
    void idb.del('saves', this.meta.id).catch(() => undefined);
    this.setState('over', { ...r, score, record });
  }

  private togglePause(): void {
    if (this.state === 'playing') {
      this.setState('paused');
      void this.persist();
    } else if (this.state === 'paused') {
      this.setState('playing');
    }
  }

  private setState(s: State, result?: GameResult & { record?: boolean }): void {
    this.state = s;
    this.input.enabled = s === 'playing';
    this.input.reset();
    this.acc = 0;
    this.renderOverlay(result);
    if (s === 'playing') this.canvas.focus({ preventScroll: true });
  }

  private renderOverlay(result?: GameResult & { record?: boolean }): void {
    const m = this.meta;
    const o = this.overlay;
    o.className = `overlay state-${this.state}`;
    const hi = getHigh(m.id);
    switch (this.state) {
      case 'loading':
        o.innerHTML = `<div class="ov-card ov-small"><div class="ov-spinner"></div><p>Loading ${esc(m.title)}\u2026</p></div>`;
        break;
      case 'error':
        o.innerHTML = `<div class="ov-card"><h2 class="ov-title">Couldn\u2019t start</h2><p class="ov-blurb">Something went wrong loading this game.</p><div class="ov-actions"><button class="btn" data-act="close">Back to library</button></div></div>`;
        break;
      case 'title':
        o.innerHTML = `
          <div class="ov-card">
            <img class="ov-art" src="${cover(m)}" alt="" data-fallback="${fallbackCover(m)}" />
            <div class="ov-kicker">${esc(m.year)} \u00b7 ${esc(m.genre)}</div>
            <h2 class="ov-title">${esc(m.title)}</h2>
            <p class="ov-blurb">${esc(m.blurb)}</p>
            <div class="ov-controls"><span>Controls</span>${esc(m.controls)}</div>
            ${hi > 0 ? `<div class="ov-hi">Best score <b>${hi.toLocaleString()}</b></div>` : ''}
            <div class="ov-actions">
              ${this.saved ? `<button class="btn primary" data-act="continue">Continue <small>saved ${timeAgo(this.saved.at)}</small></button><button class="btn" data-act="new">New game</button>`
                : `<button class="btn primary" data-act="new">Start game</button>`}
            </div>
            <div class="ov-hint">Enter to start \u00b7 P pause \u00b7 F2 fullscreen</div>
          </div>`;
        break;
      case 'paused':
        o.innerHTML = `
          <div class="ov-card ov-small">
            <h2 class="ov-title">Paused</h2>
            <div class="ov-actions">
              <button class="btn primary" data-act="resume">Resume</button>
              <button class="btn" data-act="save">Save</button>
              <button class="btn" data-act="new">Restart</button>
              <button class="btn" data-act="close">Save &amp; quit</button>
            </div>
            <div class="ov-hint">Progress saves automatically to this browser.</div>
          </div>`;
        break;
      case 'over': {
        const r = result ?? {};
        const head = r.won ? 'You win!' : 'Game over';
        o.innerHTML = `
          <div class="ov-card ov-small">
            <h2 class="ov-title ${r.won ? 'won' : ''}">${head}</h2>
            ${r.message ? `<p class="ov-blurb">${esc(r.message)}</p>` : ''}
            ${r.score ? `<div class="ov-score">${r.score.toLocaleString()}</div>` : ''}
            ${r.record ? '<div class="ov-record">New high score!</div>' : hi > 0 ? `<div class="ov-hi">Best <b>${hi.toLocaleString()}</b></div>` : ''}
            <div class="ov-actions">
              <button class="btn primary" data-act="new">Play again</button>
              <button class="btn" data-act="close">Library</button>
            </div>
          </div>`;
        break;
      }
      default:
        o.innerHTML = '';
    }
    const pauseBtn = this.root.querySelector<HTMLElement>('[data-act="pause"]');
    if (pauseBtn) pauseBtn.innerHTML = icon(this.state === 'paused' ? 'play' : 'pause');
    o.querySelector<HTMLElement>('.btn.primary')?.focus({ preventScroll: true });
  }

  private frame = (t: number): void => {
    if (this.closed) return;
    const dt = this.last ? Math.min(0.1, (t - this.last) / 1000) : 0;
    this.last = t;
    if (this.state === 'playing' && this.game) {
      this.acc += dt;
      while (this.acc >= STEP && this.state === 'playing') {
        this.game.update(STEP);
        this.input.endFrame();
        this.acc -= STEP;
      }
      this.sinceSave += dt;
      if (this.sinceSave > AUTOSAVE_SECONDS) void this.persist();
    }
    if (this.game) {
      this.g.save();
      this.game.draw(this.g);
      this.g.restore();
    } else {
      this.drawIdle();
    }
    this.raf = requestAnimationFrame(this.frame);
  };

  private drawIdle(): void {
    const { width: w, height: h } = this.meta;
    const grad = this.g.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, this.meta.colors[1]);
    grad.addColorStop(1, '#000');
    this.g.fillStyle = grad;
    this.g.fillRect(0, 0, w, h);
  }

  /** Writes the resume snapshot for this game to IndexedDB. */
  private async persist(announce = false): Promise<void> {
    this.sinceSave = 0;
    if (!this.game?.save || (this.state !== 'playing' && this.state !== 'paused')) {
      if (announce) this.flashSave('Nothing to save yet');
      return;
    }
    try {
      const raw = this.game.save();
      if (raw === undefined) return;
      const rec: SaveRecord = { data: JSON.parse(JSON.stringify(raw)), at: Date.now() };
      await idb.set('saves', this.meta.id, rec);
      this.saved = rec;
      this.flashSave(`Saved ${new Date(rec.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`);
      void this.saveThumb();
    } catch (err) {
      console.error('save failed', err);
      this.flashSave('Save failed');
    }
  }

  private flashSave(text: string): void {
    this.saveText.textContent = text;
    this.saveText.classList.remove('flash');
    void this.saveText.offsetWidth;
    this.saveText.classList.add('flash');
  }

  private async saveThumb(): Promise<void> {
    if (!this.game) return;
    try {
      const w = 320;
      const h = Math.round((w * this.meta.height) / this.meta.width);
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const g = c.getContext('2d')!;
      g.imageSmoothingEnabled = false;
      g.drawImage(this.canvas, 0, 0, w, h);
      await idb.set('thumbs', this.meta.id, c.toDataURL('image/jpeg', 0.8));
    } catch {
      /* thumbnails are optional */
    }
  }

  private isFullscreen(): boolean {
    return document.fullscreenElement === this.win || this.win.classList.contains('soft-fs');
  }

  /** Real fullscreen when the browser allows it, otherwise fill the browser window. */
  private setFullscreen(on: boolean): void {
    const soft = (v: boolean) => {
      this.win.classList.toggle('soft-fs', v);
      this.root.classList.toggle('is-fullscreen', v);
      this.fit();
    };
    if (on && !this.isFullscreen()) {
      if (this.win.requestFullscreen) this.win.requestFullscreen({ navigationUI: 'hide' }).catch(() => soft(true));
      else soft(true);
    } else if (!on) {
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
      soft(false);
    }
  }

  /** Integer scale when it stays reasonably large, otherwise the best fractional fit. */
  private fit(): void {
    const { width: w, height: h } = this.meta;
    const fs = this.isFullscreen();
    const availW = fs ? window.innerWidth : Math.min(window.innerWidth - 48, 1600);
    const availH = fs ? window.innerHeight : window.innerHeight - 120;
    const fitScale = Math.max(0.25, Math.min(availW / w, availH / h));
    const intScale = Math.floor(fitScale);
    const scale = intScale >= 1 && intScale >= fitScale * 0.8 ? intScale : fitScale;
    this.canvas.style.width = `${Math.floor(w * scale)}px`;
    this.canvas.style.height = `${Math.floor(h * scale)}px`;
    this.root.style.setProperty('--scale', String(scale));
  }

  async close(): Promise<void> {
    if (this.closed) return;
    if (this.state === 'playing' || this.state === 'paused') await this.persist();
    this.closed = true;
    cancelAnimationFrame(this.raf);
    if (document.fullscreenElement) await document.exitFullscreen().catch(() => undefined);
    this.ac.abort();
    this.input.dispose();
    this.game?.destroy?.();
    this.root.remove();
    document.body.classList.remove('playing');
    this.onClose();
  }
}
