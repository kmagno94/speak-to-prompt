/* Big and simple mode (AGT-36). The class "simple" on the page's root element makes app.css hide everything
   except the title, mic, words box, Build, questions, the prompt and the dock, with bigger text and buttons.
   Ways in:
   - the #simple link, or More options > Big and simple mode > Preview it: this tab only (sessionStorage)
   - Keep it on (v2.1.76, Test lab 12/1: "can this option be available for every user if they choose"):
     this phone, every visit (localStorage)
   Both store one on or off flag, never any words. "Exit big mode" clears both. */
import { dropPlay } from './playkeep.js';
import { shareLink } from './sharelink.js';
const KEY = 'stp-simple';          // this tab (sessionStorage)
const KEEP = 'stp-simple-keep';    // this phone (localStorage), set by Keep it on
export function isSimple() { return document.documentElement.classList.contains('simple'); }
export function isKept() { try { return localStorage.getItem(KEEP) === '1'; } catch (e) { return false; } }
export function enterSimple() {
  document.documentElement.classList.add('simple');
  try { sessionStorage.setItem(KEY, '1'); } catch (e) {}
}
/* Keep it on: big mode opens on every visit in this browser. */
export function keepSimple() {
  enterSimple();
  dropPlay();   /* one way in every time: the last one you picked */
  try { localStorage.setItem(KEEP, '1'); } catch (e) {}
}
export function exitSimple() {
  document.documentElement.classList.remove('simple');
  try { sessionStorage.removeItem(KEY); } catch (e) {}
  try { localStorage.removeItem(KEEP); } catch (e) {}
}
/* True when this visit asks for big mode: the #simple link, the flag from earlier in this tab, or Keep it on. */
export function fromHash() {
  let on = false;
  if (location.hash === '#simple') {
    on = true;
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
  } else {
    try { on = sessionStorage.getItem(KEY) === '1'; } catch (e) {}
    if (!on) on = isKept();
  }
  if (on) enterSimple();
  return on;
}
/* The link to share (a cousin, a parent): this page with #simple on the end. */
export function simpleLink() { return shareLink('#simple'); }
