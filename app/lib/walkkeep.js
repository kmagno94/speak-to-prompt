/* 🚶 Walk with Pal every time (AGT-297, v2.1.199). Kevin 12/26: "let's have it be an option like Big and simple mode so it
   can be a path they use every time". One on or off flag on this phone (localStorage), never any words.
   While it's on, every visit opens in the walk. Exit is only for this visit: a reload within 30 minutes stays on the normal
   page (as long as the words box draft lasts), and the next visit opens in the walk again. */
const KEEP = 'stp-walk-keep';   // this phone (localStorage)
const TAB = 'stp-walk';         // this tab (sessionStorage): '1' in the walk, 'out:<time>' after Exit
const VISIT_MS = 30 * 60000;

export function isWalkKept() { try { return localStorage.getItem(KEEP) === '1'; } catch (e) { return false; } }
export function keepWalk(on) {
  try { if (on) localStorage.setItem(KEEP, '1'); else localStorage.removeItem(KEEP); } catch (e) {}
  try { if (/^out:/.test(sessionStorage.getItem(TAB) || '')) sessionStorage.removeItem(TAB); } catch (e) {}
}
/* Left for this visit. With the switch off there is nothing to remember. */
export function stepOut() {
  try { if (isWalkKept()) sessionStorage.setItem(TAB, 'out:' + Date.now()); else sessionStorage.removeItem(TAB); } catch (e) {}
}
/* Should this visit open in the walk? Not just after Exit, and not in a tab where Big and simple mode was picked. */
export function opensInWalk(now = Date.now()) {
  if (!isWalkKept()) return false;
  try {
    const out = /^out:(\d+)$/.exec(sessionStorage.getItem(TAB) || '');
    return !(out && now - out[1] < VISIT_MS) && sessionStorage.getItem('stp-simple') !== '1';
  } catch (e) { return true; }
}
/* The link to share (a parent, a cousin): this page with #walk on the end. */
export function walkLink() { return location.origin + location.pathname + '#walk'; }
