/* Pal flight recorder (staging only, with #palog). Records every place Pal goes and every mood he
   wears, with the time, so a "Pal got stuck" report shows which step dropped. Read it from the
   small panel at the bottom left, or type palLog() in the console. Kept in memory only (last 200
   lines), nothing saved or sent, and none of your words are in it. */
import { IS_STAGING } from './channel.js';

const MAX = 200;
const lines = [];
let on = false, t0 = 0, box = null, list = null, title = null, last = '';

export function palRec(kind, detail) {
  if (!on) return;
  const key = kind + ' ' + detail;
  if (key === last && (kind === 'no host' || kind === 'held')) return;   /* these repeat on every re-check */
  last = key;
  const line = ((Date.now() - t0) / 1000).toFixed(2).padStart(7) + 's  ' + kind + '  ' + detail;
  lines.push(line);
  if (lines.length > MAX) lines.shift();
  console.info('[pal] ' + line);
  draw();
}

function draw() {
  if (!box) {
    if (!document.body) return;
    box = document.createElement('details');
    box.id = 'palog';
    box.style.cssText = 'position:fixed;z-index:2147483000;left:6px;bottom:calc(88px + env(safe-area-inset-bottom,0px));max-width:calc(100vw - 12px);background:#111;color:#eee;border-radius:10px;padding:4px 8px;font:11px/1.45 ui-monospace,Menlo,monospace;opacity:.92';
    title = document.createElement('summary');
    title.style.cursor = 'pointer';
    list = document.createElement('pre');
    list.style.cssText = 'margin:4px 0;max-height:40vh;overflow:auto;white-space:pre-wrap;font:inherit';
    box.append(title, list);
    box.addEventListener('toggle', draw);
    document.body.append(box);
  }
  const head = 'Pal log (' + lines.length + ')';
  if (title.textContent !== head) title.textContent = head;
  if (box.open) { list.textContent = lines.join('\n'); list.scrollTop = list.scrollHeight; }
}

function start() {
  if (on || !/palog/.test(location.hash)) return;
  on = true; t0 = Date.now();
  window.palLog = () => lines.join('\n');
  document.addEventListener('visibilitychange', () => palRec('tab', document.hidden ? 'hidden' : 'shown again'));
  setTimeout(() => palRec('start', 'recording'), 0);
}

/* Read the address as soon as this file loads, before another staging switch tidies it away. */
if (IS_STAGING) { start(); window.addEventListener('hashchange', start); }
