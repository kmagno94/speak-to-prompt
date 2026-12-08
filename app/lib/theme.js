/* Themes (v2.1.127, Crumple Pal Build 2 Part G). Cosmetic only, one code path: a theme is a token
   block in tokens.css (colors, fonts, mascot level) plus its logo. Adding a theme later means adding a
   token block, a logo, and its name here.
   Saved on this browser only (jp-theme). No saved choice: follow the phone (Paper or Night desk). */
export const THEMES = [
  { id: 'paper', name: 'Paper' },
  { id: 'night', name: 'Night desk' },
  { id: 'classic', name: 'Classic' }
];
const KEY = 'jp-theme';
const ids = THEMES.map((t) => t.id);

export function savedTheme() {
  try { const v = localStorage.getItem(KEY); return ids.includes(v) ? v : ''; } catch (e) { return ''; }
}
/* The theme on screen now: the saved one, else what the phone prefers. */
export function currentTheme() {
  const s = savedTheme();
  if (s) return s;
  try { return matchMedia('(prefers-color-scheme: dark)').matches ? 'night' : 'paper'; } catch (e) { return 'paper'; }
}
function syncBar() {
  /* the browser bar follows the page's own ground */
  const bg = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
  if (!bg) return;
  for (const m of document.querySelectorAll('meta[name=theme-color]')) {
    if (!m.dataset.orig) m.dataset.orig = m.content;
    m.content = savedTheme() ? bg : m.dataset.orig;
  }
}
export function applyTheme() {
  const s = savedTheme(), html = document.documentElement;
  if (s) html.dataset.theme = s; else delete html.dataset.theme;
  syncBar();
}
export function setTheme(id) {
  if (!ids.includes(id)) return;
  try { localStorage.setItem(KEY, id); } catch (e) {}
  applyTheme();
  window.dispatchEvent(new CustomEvent('jp:theme', { detail: { theme: id } }));
}
