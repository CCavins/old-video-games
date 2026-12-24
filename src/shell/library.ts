import { GAMES, GENRES, gameById } from '../games/registry';
import type { GameMeta } from '../shared/types';
import { cover, fallbackCover } from './covers';
import { icon } from './icons';
import { Player } from './player';
import { idb, type SaveRecord } from '../storage/db';
import { getHigh, getPrefs, getRecent, setPrefs, type DisplayMode } from '../storage/prefs';
import { sfx } from '../shared/audio';

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

export class Library {
  private genre: (typeof GENRES)[number] = 'All';
  private query = '';
  private saves = new Map<string, SaveRecord>();
  private thumbs = new Map<string, string>();
  private player: Player | null = null;
  private grid!: HTMLElement;
  private continueRow!: HTMLElement;
  private storageInfo!: HTMLElement;

  constructor(private root: HTMLElement) {
    this.renderShell();
    this.renderGrid();
    void this.refresh();
  }

  private renderShell(): void {
    const p = getPrefs();
    this.root.innerHTML = `
      <header class="topbar">
        <div class="brand">
          <div class="brand-mark" aria-hidden="true"></div>
          <div>
            <h1>Classic Arcade</h1>
            <p>${GAMES.length} games \u00b7 plays offline \u00b7 saves stay in this browser</p>
          </div>
        </div>
        <div class="top-controls">
          <label class="search">${icon('search')}<input type="search" placeholder="Search games" aria-label="Search games" /></label>
          <div class="seg" role="group" aria-label="Open games in">
            <button data-mode="window" class="${p.displayMode === 'window' ? 'on' : ''}">${icon('window')} Window</button>
            <button data-mode="fullscreen" class="${p.displayMode === 'fullscreen' ? 'on' : ''}">${icon('expand')} Fullscreen</button>
          </div>
          <div class="volume">
            <button class="icon-btn" data-mute title="Mute">${icon(p.muted ? 'mute' : 'sound')}</button>
            <input type="range" min="0" max="1" step="0.05" value="${p.volume}" aria-label="Volume" />
          </div>
          <label class="toggle"><input type="checkbox" data-scanlines ${p.scanlines ? 'checked' : ''}/> CRT lines</label>
        </div>
      </header>
      <nav class="chips" aria-label="Genres">
        ${GENRES.map((g) => `<button class="chip ${g === 'All' ? 'on' : ''}" data-genre="${g}">${g}</button>`).join('')}
      </nav>
      <section class="continue" hidden>
        <h2>Continue playing</h2>
        <div class="continue-row"></div>
      </section>
      <section>
        <h2 class="section-title">All games</h2>
        <div class="grid"></div>
        <p class="empty" hidden>No games match that search.</p>
      </section>
      <footer class="footer">
        <span class="storage-info"></span>
        <button class="link-btn" data-clear>Clear all saves</button>
      </footer>`;
    this.grid = this.root.querySelector('.grid')!;
    this.continueRow = this.root.querySelector('.continue-row')!;
    this.storageInfo = this.root.querySelector('.storage-info')!;

    const search = this.root.querySelector<HTMLInputElement>('.search input')!;
    search.addEventListener('input', () => {
      this.query = search.value.trim().toLowerCase();
      this.renderGrid();
    });
    this.root.querySelector('.chips')!.addEventListener('click', (e) => {
      const chip = (e.target as HTMLElement).closest<HTMLElement>('[data-genre]');
      if (!chip) return;
      this.genre = chip.dataset.genre as typeof this.genre;
      this.root.querySelectorAll('.chip').forEach((c) => c.classList.toggle('on', c === chip));
      this.renderGrid();
    });
    this.root.querySelector('.seg')!.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-mode]');
      if (!b) return;
      setPrefs({ displayMode: b.dataset.mode as DisplayMode });
      this.root.querySelectorAll('.seg button').forEach((x) => x.classList.toggle('on', x === b));
    });
    const vol = this.root.querySelector<HTMLInputElement>('.volume input')!;
    const muteBtn = this.root.querySelector<HTMLElement>('[data-mute]')!;
    vol.addEventListener('input', () => {
      setPrefs({ volume: Number(vol.value), muted: false });
      muteBtn.innerHTML = icon('sound');
    });
    vol.addEventListener('change', () => { sfx.unlock(); sfx.blip(); });
    muteBtn.addEventListener('click', () => {
      const muted = !getPrefs().muted;
      setPrefs({ muted });
      muteBtn.innerHTML = icon(muted ? 'mute' : 'sound');
    });
    this.root.querySelector<HTMLInputElement>('[data-scanlines]')!.addEventListener('change', (e) => {
      setPrefs({ scanlines: (e.target as HTMLInputElement).checked });
    });
    this.root.querySelector('[data-clear]')!.addEventListener('click', async () => {
      if (!confirm('Delete every saved game, high score, and screenshot stored in this browser?')) return;
      for (const store of ['saves', 'data', 'thumbs'] as const) {
        for (const k of await idb.keys(store)) await idb.del(store, String(k));
      }
      Object.keys(localStorage).filter((k) => k.startsWith('arcade.') && k !== 'arcade.prefs').forEach((k) => localStorage.removeItem(k));
      void this.refresh();
    });
    this.root.addEventListener('error', (e) => {
      const img = e.target;
      if (!(img instanceof HTMLImageElement) || !img.dataset.fallback || img.src === img.dataset.fallback) return;
      img.src = img.dataset.fallback;
    }, true);
    this.root.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-play]');
      if (!btn) return;
      const id = btn.closest<HTMLElement>('[data-id]')?.dataset.id;
      const meta = id ? gameById(id) : undefined;
      if (!meta) return;
      const mode = (btn.dataset.play as DisplayMode | '') || getPrefs().displayMode;
      this.open(meta, mode);
    });
    this.root.addEventListener('keydown', (e) => {
      const card = (e.target as HTMLElement).closest<HTMLElement>('.card');
      if (e.key === 'Enter' && card && e.target === card) {
        const meta = gameById(card.dataset.id!);
        if (meta) this.open(meta, getPrefs().displayMode);
      }
    });
  }

  private open(meta: GameMeta, mode: DisplayMode): void {
    if (this.player) return;
    sfx.unlock();
    this.player = new Player(meta, mode, () => {
      this.player = null;
      void this.refresh();
      this.root.querySelector<HTMLElement>(`.grid [data-id="${meta.id}"]`)?.focus({ preventScroll: true });
    });
  }

  private async refresh(): Promise<void> {
    try {
      const [saveKeys, thumbKeys] = await Promise.all([idb.keys('saves'), idb.keys('thumbs')]);
      this.saves.clear();
      this.thumbs.clear();
      await Promise.all([
        ...saveKeys.map(async (k) => {
          const rec = await idb.get<SaveRecord>('saves', String(k));
          if (rec) this.saves.set(String(k), rec);
        }),
        ...thumbKeys.map(async (k) => {
          const url = await idb.get<string>('thumbs', String(k));
          if (url) this.thumbs.set(String(k), url);
        }),
      ]);
    } catch {
      /* IndexedDB unavailable: library still works without saves */
    }
    this.renderContinue();
    this.renderGrid();
    void this.renderStorage();
  }

  private coverFor(meta: GameMeta): string {
    return cover(meta);
  }

  private coverFallback(meta: GameMeta): string {
    return this.thumbs.get(meta.id) ?? fallbackCover(meta);
  }

  private renderContinue(): void {
    const section = this.root.querySelector<HTMLElement>('.continue')!;
    const recent = getRecent().map(gameById).filter((m): m is GameMeta => !!m && this.saves.has(m.id)).slice(0, 4);
    section.hidden = recent.length === 0;
    this.continueRow.innerHTML = recent.map((m) => `
      <button class="continue-card" data-id="${m.id}" data-play="">
        <img src="${this.coverFor(m)}" alt="" data-fallback="${this.coverFallback(m)}" />
        <span><b>${esc(m.title)}</b><small>Saved ${new Date(this.saves.get(m.id)!.at).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</small></span>
        <span class="continue-play">${icon('play')}</span>
      </button>`).join('');
  }

  private renderGrid(): void {
    const q = this.query;
    const list = GAMES.filter((g) => (this.genre === 'All' || g.genre === this.genre)
      && (!q || `${g.title} ${g.genre} ${g.blurb}`.toLowerCase().includes(q)));
    this.root.querySelector<HTMLElement>('.empty')!.hidden = list.length > 0;
    this.grid.innerHTML = list.map((m) => {
      const hi = getHigh(m.id);
      const saved = this.saves.has(m.id);
      return `
        <article class="card" tabindex="0" data-id="${m.id}" style="--c1:${m.colors[0]};--c2:${m.colors[1]}">
          <button class="cover" data-play="" tabindex="-1" aria-label="Play ${esc(m.title)}">
            <img src="${this.coverFor(m)}" alt="" loading="lazy" data-fallback="${this.coverFallback(m)}" />
            ${saved ? '<span class="badge">Saved</span>' : ''}
            <span class="cover-play">${icon('play')}</span>
          </button>
          <div class="card-body">
            <div class="card-meta">${esc(m.year)} \u00b7 ${esc(m.genre)}</div>
            <h3>${esc(m.title)}</h3>
            <p>${esc(m.blurb)}</p>
            <div class="card-actions">
              <button class="btn primary sm" data-play="window">${saved ? 'Continue' : 'Play'}</button>
              <button class="btn sm" data-play="fullscreen" title="Play fullscreen">${icon('expand')}</button>
              ${hi > 0 ? `<span class="hi">Best ${hi.toLocaleString()}</span>` : ''}
            </div>
          </div>
        </article>`;
    }).join('');
  }

  private async renderStorage(): Promise<void> {
    let used = '';
    try {
      const est = await navigator.storage?.estimate?.();
      if (est?.usage) used = ` \u00b7 ${(est.usage / 1024 / 1024).toFixed(1)} MB used`;
    } catch {
      /* ignore */
    }
    const n = this.saves.size;
    this.storageInfo.textContent = `${n} saved game${n === 1 ? '' : 's'} in this browser${used}`;
  }
}
