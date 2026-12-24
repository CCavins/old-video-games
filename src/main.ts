import '@fontsource/press-start-2p/400.css';
import '@fontsource/vt323/400.css';
import './styles.css';
import { Library } from './shell/library';
import { requestPersistentStorage } from './storage/db';
import { GAMES } from './games/registry';

async function boot(): Promise<void> {
  await document.fonts.load('16px "Press Start 2P"').catch(() => undefined);
  new Library(document.getElementById('app')!);
  void requestPersistentStorage();
  if (import.meta.env.PROD && 'serviceWorker' in navigator) {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => undefined);
    // Pull every game through the service worker once so the whole library works offline.
    const idle = window.requestIdleCallback ?? ((fn: () => void) => setTimeout(fn, 2000));
    const warm = () => idle(() => {
      performance.getEntriesByType('resource')
        .map((e) => e.name)
        .filter((u) => u.startsWith(location.origin))
        .forEach((u) => void fetch(u).catch(() => undefined));
      GAMES.forEach((g) => void g.load().catch(() => undefined));
    });
    if (navigator.serviceWorker.controller) warm();
    else navigator.serviceWorker.addEventListener('controllerchange', warm, { once: true });
  }
}

void boot();
