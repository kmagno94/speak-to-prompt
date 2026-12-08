/* Crumple Pal (v2.1.125): the handoff sprite, used as-is and never redrawn. The page inlines it once
   (PalSprite.svelte), then every Pal is <svg><use href="#pal-idle"/></svg>. Inline, so it needs no
   extra request and works at any base path. */
import raw from '../pal/crumple-pal-sprite.svg?raw';

export const SPRITE = raw.replace(/<!--[\s\S]*?-->/g, '');

/* Each symbol's own viewBox, so a Pal keeps its proportions wherever it's drawn. */
const BOXES = {};
for (const m of SPRITE.matchAll(/<symbol id="([\w-]+)" viewBox="([^"]+)"/g)) BOXES[m[1]] = m[2];
export const viewBox = (id) => BOXES[id] || '0 0 100 100';

/* A symbol's own drawing, for the one place a part of it moves on its own (pal-coffee's steam,
   tagged with class "steam"). Same paths, same colors: just inlined instead of <use>d. */
export function symbolInner(id) {
  const m = new RegExp('<symbol id="' + id + '"[^>]*>([\\s\\S]*?)</symbol>').exec(SPRITE);
  if (!m) return '';
  return id === 'pal-coffee' ? m[1].replace('<path d="M82 42', '<path class="steam" d="M82 42') : m[1];
}

/* The theme decides how much of Pal shows (tokens.css --mascot): "full", or "cameo" where his hops
   and reactions quietly hide. Read fresh each time, so a theme switch needs no reload. */
export function mascotFull() {
  try { return getComputedStyle(document.documentElement).getPropertyValue('--mascot').trim() !== 'cameo'; } catch (e) { return true; }
}
export function calm() {
  try { return !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; }
}

/* A Pal as a picture, for drawing on a canvas (the saved Glow-Up image). Same sprite drawing, wrapped
   in its own little SVG file, made in the browser. */
export function palImage(id) {
  const inner = SPRITE.replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
  /* 12/08: some Pals reach past their own box (sad Pal's "?", fresh Pal's sparkles). The page lets them
     overflow, so the picture gets a little room on every side and does the same. */
  const [x, y, w, h] = viewBox(id).split(/\s+/).map(Number), m = Math.round(Math.max(w, h) * 0.12);
  const box = [x - m, y - m, w + m * 2, h + m * 2].join(' ');
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="' + box + '" width="240" height="' + Math.round(240 * (h + m * 2) / (w + m * 2)) + '"><style>symbol{overflow:visible}</style>' + inner + '<use href="#' + id + '" xlink:href="#' + id + '" x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" style="overflow:visible"/></svg>';
  return new Promise((res) => {
    const img = new Image();
    img.onload = () => res(img);
    img.onerror = () => res(null);
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  });
}

/* A theme's colors from tokens.css, read off a hidden preview element (the saved image is always Paper). */
export function tokens(theme, names) {
  const el = document.createElement('div');
  el.setAttribute('data-theme-preview', theme);
  el.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
  document.body.appendChild(el);
  const cs = getComputedStyle(el), out = {};
  for (const n of names) out[n] = cs.getPropertyValue('--' + n).trim();
  el.remove();
  return out;
}
