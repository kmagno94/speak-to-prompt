/* 🚶 Walk with Pal every time (AGT-297, v2.1.199). Kevin 12/26: "let's have it be an option like Big and simple mode so it
   can be a path they use every time". One on or off flag on this phone (localStorage), never any words.
   While it's on, every visit opens in the walk. Exit is only for this visit: a reload within 30 minutes stays on the normal
   page (as long as the words box draft lasts), and the next visit opens in the walk again. */
import { AI_NAMES } from './ais.js';
import { dropPlay } from './playkeep.js';
import { shareLink } from './sharelink.js';

const KEEP = 'stp-walk-keep';   // this phone (localStorage)
const TAB = 'stp-walk';         // this tab (sessionStorage): '1' in the walk, 'out:<time>' after Exit
const VISIT_MS = 30 * 60000;

export function isWalkKept() { try { return localStorage.getItem(KEEP) === '1'; } catch (e) { return false; } }
export function keepWalk(on) {
  if (on) dropPlay();   /* one way in every time: the last one you picked */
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
export function walkLink() { return shareLink('#walk'); }
/* 🔑 The link for whoever is setting up someone's phone (slice 5, v2.1.201). No key there yet: it opens Set it up for them.
   A key already there: the walk's normal first screen. The link never holds a key. */
export const KEY_HASH = '#walk=key';
export function walkKeyLink() { return shareLink(KEY_HASH); }
/* ☑️ The AIs they use, for Walk with Pal only (v2.1.201). Saved as names, like "ChatGPT,Gemini"; nothing saved = all four. */
const USE = 'stp-walk-ais';
export function tidyAIs(text) { const has = String(text || '').split(','), l = AI_NAMES.filter((n) => has.includes(n)); return l.length ? l : [...AI_NAMES]; }
export function keptAIs() { try { return tidyAIs(localStorage.getItem(USE)); } catch (e) { return [...AI_NAMES]; } }
export function keepAIs(list) { const l = tidyAIs(list.join(',')); try { if (l.length < AI_NAMES.length) localStorage.setItem(USE, l.join(',')); else localStorage.removeItem(USE); } catch (e) {} return l; }
/* A reload partway comes back to the setup screen: only the step's name, for this tab. 'paste' = already been to Google. */
const STEP = 'stp-walk-step';
export function setupStep() { try { const s = sessionStorage.getItem(STEP); return s === 'key' || s === 'paste' ? s : ''; } catch (e) { return ''; } }
export function keepSetup(step) { try { if (step) sessionStorage.setItem(STEP, step); else sessionStorage.removeItem(STEP); } catch (e) {} }
/* The page's address, without adding a stop for the phone's Back. */
export function setHash(hash) { try { if (location.hash !== hash) history.replaceState(null, '', location.pathname + location.search + hash); } catch (e) {} }

/* 🕒 Keep my last 3 prompts on Guide me's first screen (slice 9): for someone whose first visit ever is a Guide me link, since they never
   get Pal's hello card. Offered on that one visit (this tab, reloads included), gone once a prompt finishes, never asked again. */
const ASKED = 'stp-last3-asked';
export function lastOffer() {
  try {
    const seen = (k) => localStorage.getItem(k) === '1';
    if (!seen(ASKED)) {
      if (seen('stp-firstrun') || seen('stp-started') || isWalkKept()) return false;
      localStorage.setItem(ASKED, '1'); sessionStorage.setItem(ASKED, '1');
    }
    return sessionStorage.getItem(ASKED) === '1';
  } catch (e) { return false; }
}
export function endOffer() { try { sessionStorage.removeItem(ASKED); } catch (e) {} }
