// Draws the home screen and tab icons from the Crumple Pal sprite (app/pal/crumple-pal-sprite.svg,
// v2.1.125) into app/public/icons/. Never redrawn: each icon is the sprite's own symbol.
//   pal-app: home screen (192, 512, maskable 512, Apple 180).  pal-tab: the browser tab (tab-192).
// The PNGs are committed, so this only runs when the sprite changes:
//   node scripts/make-icons.mjs
import { chromium } from 'playwright';
import { readFileSync, mkdirSync, existsSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'app', 'public', 'icons');
mkdirSync(out, { recursive: true });
const sprite = readFileSync(path.join(root, 'app', 'pal', 'crumple-pal-sprite.svg'), 'utf8');
const CORAL = '#E8553E';   /* the sprite's own app-tile coral, behind full-square icons */

/* Same browser lookup as tests/smoke.mjs: a preinstalled one if there is one. */
const dir = '/opt/pw-browsers';
const exe = existsSync(dir) ? readdirSync(dir).filter((d) => d.startsWith('chromium_headless_shell'))
  .flatMap((d) => [`${dir}/${d}/chrome-linux/headless_shell`, `${dir}/${d}/chrome-headless-shell-linux64/chrome-headless-shell`]).find(existsSync) : undefined;
const browser = await chromium.launch({ executablePath: exe });
const page = await browser.newPage();

/* Staging only: a small S badge in the corner, so the test copy never gets mixed up with the real one. */
const BADGE = '<svg viewBox="0 0 512 512" style="position:absolute;inset:0;width:100%;height:100%"><circle cx="402" cy="402" r="74" fill="#fbecd3" stroke="#8a5410" stroke-width="14"/><path d="M430 372c-9-14-56-18-58 9-2 23 60 16 58 44-2 28-50 26-60 8" fill="none" stroke="#8a5410" stroke-width="18" stroke-linecap="round"/></svg>';
/* [file, size, symbol, full square (phone cuts its own shape), inset for maskable safe zone] */
const KINDS = [['192', 192, 'pal-app', false, 1], ['512', 512, 'pal-app', false, 1], ['maskable-512', 512, 'pal-app', true, 0.78], ['apple-180', 180, 'pal-app', true, 1], ['tab-192', 192, 'pal-tab', false, 1]];
for (const channel of ['live', 'staging']) {
  for (const [name, size, sym, square, scale] of KINDS) {
    await page.setViewportSize({ width: size, height: size });
    const s = Math.round(size * scale), off = Math.round((size - s) / 2);
    await page.setContent(`<style>html,body{margin:0;background:transparent}#t{position:relative;width:${size}px;height:${size}px;background:${square ? CORAL : 'transparent'}}
      #t>svg.p{position:absolute;left:${off}px;top:${off}px;width:${s}px;height:${s}px}</style>${sprite}
      <div id="t"><svg class="p" viewBox="0 0 100 100"><use href="#${sym}"/></svg>${channel === 'staging' ? BADGE : ''}</div>`);
    await page.screenshot({ path: path.join(out, `${channel}-${name}.png`), omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } });
  }
}
await browser.close();
console.log('Icons written to app/public/icons/');
