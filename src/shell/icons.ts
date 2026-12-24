const PATHS: Record<string, string> = {
  pause: '<rect x="4" y="3" width="3" height="10"/><rect x="9" y="3" width="3" height="10"/>',
  play: '<path d="M4 2.5v11l9-5.5z"/>',
  save: '<path d="M2 2h10l2 2v10H2z M4 3v4h7V3z M5 10h6v3H5z" fill-rule="evenodd"/>',
  sound: '<path d="M2 6h3l4-3v10l-4-3H2z"/><path d="M11 5.5c1 .8 1 4.2 0 5M12.5 4c2 1.6 2 6.4 0 8" fill="none" stroke="currentColor" stroke-width="1.3"/>',
  mute: '<path d="M2 6h3l4-3v10l-4-3H2z"/><path d="M11 6l4 4M15 6l-4 4" stroke="currentColor" stroke-width="1.4"/>',
  expand: '<path d="M2 2h5v2H4v3H2zM9 2h5v5h-2V4H9zM2 9h2v3h3v2H2zM12 9h2v5H9v-2h3z"/>',
  close: '<path d="M3 4.4L4.4 3 8 6.6 11.6 3 13 4.4 9.4 8 13 11.6 11.6 13 8 9.4 4.4 13 3 11.6 6.6 8z"/>',
  search: '<circle cx="7" cy="7" r="4.5" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M10.2 10.2L14 14" stroke="currentColor" stroke-width="1.8"/>',
  window: '<path d="M1.5 3h13v10h-13z M3 6v5.5h10V6z" fill-rule="evenodd"/>',
};

export function icon(name: keyof typeof PATHS | string): string {
  return `<svg viewBox="0 0 16 16" width="16" height="16" fill="currentColor" aria-hidden="true">${PATHS[name] ?? ''}</svg>`;
}
