/* Door 2 of Pal's tours, the first-run tutorial (Package D2, SPEC LOCKED 12/08). Replaces scroll-and-read for new
   people with a short game-style run: Pal pops out, you fake a ramble with Mad Libs chips, answer one question,
   watch a demo cook, see the plated prompt, then Pal hops you along the real page to the box and Write my prompt.
   First visit only: never for someone who already used the app (stp-started), never on a starter link or a
   shortcut hand-off (they know where they're going), never inside an in-app browser card. Skip and I've got this
   are always on screen. Replay any time from 🛟 Help in the footer.
   The only thing saved is a yes/no flag ("stp-firstrun"), never anything picked or typed. FirstRun.svelte draws
   it; its last level hands off to the tour engine (lib/tour.svelte.js, door 'firstrun'). */
import { inApp } from './inapp.svelte.js';
import { isWalkKept } from './walkkeep.js';
import { opensInPlay } from './playkeep.js';
import { inCar } from './car.svelte.js';

const KEY = 'stp-firstrun';
const SKIP_HASH = ['#paste', '#t=', '#start=', '#sendto=', '#cookdemo', '#movein', '#inapp', '#walk', '#play', '#car'];

function flag(k) { try { return localStorage.getItem(k) === '1'; } catch (e) { return true; } }

/* Decided once, when the page loads, before Start here asks (StartHere mounts before App does). */
function wanted() {
  if (typeof location === 'undefined') return false;
  if (flag(KEY) || flag('stp-started')) return false;
  try { if (sessionStorage.getItem('stp-walk') === '1' || inCar()) return false; } catch (e) {}   /* 🚶 Walk with Pal or 🚗 Car mode, reloaded: never starts the tour */
  if (opensInPlay()) return false;   /* 🃏 nor This or That */
  if (isWalkKept()) return false;   /* or opens in it every visit */
  const h = location.hash || '';
  if (SKIP_HASH.some((s) => h.indexOf(s) === 0)) return false;
  return !inApp.show;
}

class FirstRunState {
  pending = $state(wanted());   // a first visit that hasn't seen it yet: it opens once the title snap has played
  open = $state(false);          // the tutorial card is on screen
  replay = $state(false);        // opened from 🛟 Help (no Start here hand-off afterwards)
  #onEnd = [];

  start(replay = false) { this.replay = replay; this.open = true; }
  /* Finished or skipped: never auto-opens again. how: 'done' (reached the end) or 'skip'. */
  end(how) {
    try { localStorage.setItem(KEY, '1'); } catch (e) {}
    const was = this.pending;
    this.pending = false; this.open = false;
    this.#onEnd.forEach((f) => { try { f(how, was); } catch (e) {} });
  }
  onEnd(f) { this.#onEnd.push(f); }
}

export const firstRun = new FirstRunState();
