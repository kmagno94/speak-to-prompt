/* Screen swaps (AGT-305, Build B): the tabs on top, 🧭 Start and the finished prompt cross-fade in 200ms instead of snapping.
   The browser does it (View Transitions): it takes a picture of the page, the change is made, and the picture fades out. The title,
   the trail and the dock hold still, and Pal hops to his new spot on top of it all (app.css has their names, pal.js the hop).
   A browser without it, Reduce Motion, a hidden tab or a key press: a plain, instant swap.
   change() only changes what's on screen. Nothing that waits on the network goes in here: the page holds its breath until it's done. */
import { flushSync, tick } from 'svelte';
import { ms, quiet } from './motion.js';
import { palHold, palSwap } from './pal.js';

let live = null;
/* While the browser fades a page, nothing on it can be tapped: the tap lands on the page itself. So a press ends the fade, and its
   click goes on to whatever is under the finger on the new screen. */
let early = false;
function press() { early = !!live; live?.skipTransition(); }
function pass(e) {
  if (!early || !e.isTrusted) return;
  early = false;
  if (e.target !== document.documentElement) return;
  const go = () => { const el = document.elementFromPoint(e.clientX, e.clientY); if (el && el !== document.documentElement) { el.closest('input, textarea, select, button, a, [tabindex]')?.focus({ preventScroll: true }); el.click(); } };
  if (document.elementFromPoint(e.clientX, e.clientY) === document.documentElement) afterSwap(go); else go();   /* straight away, so the keyboard and the mic may open */
}
if (typeof document !== 'undefined') { document.addEventListener('pointerdown', press, true); document.addEventListener('click', pass, true); }
/* change(): the swap itself. after(): runs on the new screen before it's seen (put the page where it belongs).
   Returns a promise that's done once the new screen is in place. */
export function swapView(change, after = () => {}) {
  const root = document.documentElement;
  root.classList.add('arrived');
  if (!document.startViewTransition || !ms(1) || document.hidden) { change(); return tick().then(after); }
  live?.skipTransition();   /* two quick taps: the first one's change still lands first */
  root.classList.add('swapping');
  const t = live = document.startViewTransition(async () => {
    palHold();
    quiet(true);   /* the cross-fade is the whole show: nothing in the new screen slides in too */
    try { flushSync(change); await tick(); await after(); } finally { quiet(false); palSwap(); }
  });
  t.ready.catch(() => {});   /* skipped, or nothing to draw: the change is made either way */
  const end = () => { if (live === t) { live = null; root.classList.remove('swapping'); } };
  t.finished.then(end, end);
  return t.updateCallbackDone;
}
/* Runs once any cross-fade is over (a scroll that would fight it). */
export const afterSwap = (fn) => (live ? live.finished.then(fn, fn) : fn());
