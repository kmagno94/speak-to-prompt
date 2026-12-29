/* 🃏 This or That every time (AGT-159, v2.1.210). The Play tab keeps one on or off flag on this phone (localStorage), like the
   other paths; the #play link is for this tab only (sessionStorage). Never any words. Kept in its own small file, with no imports, so
   simple.js and walkkeep.js can clear it: one way in every time, the last one you picked. */
const KEEP = 'stp-play-keep';   // this phone
const TAB = 'stp-play';         // this tab: '1' in the game, 'out:<time>' when another link opened over a kept game
const VISIT_MS = 30 * 60000;
export function isPlayKept() { try { return localStorage.getItem(KEEP) === '1'; } catch (e) { return false; } }
export function keepPlay() { try { localStorage.setItem(KEEP, '1'); } catch (e) {} }
export function dropPlay() { try { localStorage.removeItem(KEEP); } catch (e) {} }
export function playTab(on) { try { if (on) sessionStorage.setItem(TAB, '1'); else sessionStorage.removeItem(TAB); } catch (e) {} }
export function playOut() { try { if (isPlayKept()) sessionStorage.setItem(TAB, 'out:' + Date.now()); else sessionStorage.removeItem(TAB); } catch (e) {} }
/* Is this the path here right now? Read on load, and after ↻ New. */
export function opensInPlay(now = Date.now()) {
  try {
    const tab = sessionStorage.getItem(TAB) || '', out = /^out:(\d+)$/.exec(tab);
    return tab === '1' || (isPlayKept() && !(out && now - out[1] < VISIT_MS));
  } catch (e) { return isPlayKept(); }
}
