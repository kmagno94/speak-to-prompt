// Draws the home screen icons (AGT-7) from scripts/icon.svg into app/public/icons/.
// The PNGs are committed, so this only runs when the drawing changes:
//   node scripts/make-icons.mjs
import { chromium } from 'playwright';
import { readFileSync, mkdirSync, existsSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'app', 'public', 'icons');
mkdirSync(out, { recursive: true });
const svg = readFileSync(path.join(root, 'scripts', 'icon.svg'), 'utf8');

/* Same browser lookup as tests/smoke.mjs: a preinstalled one if there is one. */
const dir = '/opt/pw-browsers';
const exe = existsSync(dir) ? readdirSync(dir).filter((d) => d.startsWith('chromium_headless_shell'))
  .flatMap((d) => [`${dir}/${d}/chrome-linux/headless_shell`, `${dir}/${d}/chrome-headless-shell-linux64/chrome-headless-shell`]).find(existsSync) : undefined;
const browser = await chromium.launch({ executablePath: exe });
const page = await browser.newPage();

/* round: rounded corners with see-through outsides (browser tab, Android "any").
   Maskable and Apple icons stay full squares, because the phone cuts its own shape. */
const KINDS = [['192', 192, true], ['512', 512, true], ['maskable-512', 512, false], ['apple-180', 180, false]];
for (const channel of ['live', 'staging']) {
  for (const [name, size, round] of KINDS) {
    await page.setViewportSize({ width: size, height: size });
    await page.setContent(`<style>html,body{margin:0;background:transparent}svg{display:block;width:${size}px;height:${size}px}
      #badge{display:${channel === 'staging' ? 'inline' : 'none'}}#bg{rx:${round ? 112 : 0}px}</style>${svg}`);
    await page.screenshot({ path: path.join(out, `${channel}-${name}.png`), omitBackground: true });
  }
}
await browser.close();
console.log('Icons written to app/public/icons/');
