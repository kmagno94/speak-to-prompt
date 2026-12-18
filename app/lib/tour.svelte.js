/* Pal's tours (Package D, SPEC LOCKED 12/08): one tour engine, two doors.
   D1 builds the engine and Door 1, Explore while you wait: tapping "Explore the app while you wait" on the cooking
   screen hands the page back (like before) and Pal hops stop to stop while the prompt keeps cooking. Each stop is a
   spotlight on one real thing on the page, one funny line, Next and Skip. Each stop seen stamps Pal's passport.
   If the prompt lands mid-tour, the card turns into "Order up!" with Jump to my prompt.
   D2 (Door 2, the first-run tutorial) reuses this engine with its own stops.
   The only thing saved is the passport: which stop names were stamped ("stp-passport"), never anything typed.
   PalTour.svelte draws it; CookPot.svelte opens it; back.svelte.js lets Back close it like a pouch.
   D3 (SPEC LOCKED 12/10): two more doors to Door 1, 🛂 Tour in the footer (with the stamps, "🛂 Tour 3/7") and
   "Take Pal's tour" in the 🧭 Start pouch, both working before, during and after a cook; stamps carry over.
   Explore on the cooking screen only auto-starts it until every stop is stamped (7 then, 8 since #117).
   #117 🎬 Pal's Picture Show (SPEC LOCKED 12/16): every stop plays a short scripted clip (lib/clips.js, PalClip.svelte)
   about 1s after the spotlight lands, and the stamp is earned when the clip starts. ⚡ Find joins as stop 2, so all
   8 belt stops are covered. Fresh passport for everyone at 0/8 on a new v2 key; the old key is ignored, and anyone
   who had old stamps sees one line once ("Pal got a new camera"), after which the old key is removed.
   takeTour(key) jumps straight to that stop (Field Notes' locked pages). */

const PASSPORT = 'stp-passport-v2';
const OLD_PASSPORT = 'stp-passport';

/* Door 1 stops, in order. sel: what gets the spotlight (the first one on screen wins). A stop with nothing on
   screen is skipped, except the results belt preview, which has no target: the card shows the belt itself. */
export const EXPLORE_STOPS = [
  { key: 'start', sel: ['#startTool'], icon: '🧭', name: 'Start', line: "Know what you need, not how to ask? Pick a starter like a phone call script, tap two answers, and I build it around your details." },
  { key: 'find', sel: ['#findBtn'], icon: '⚡', name: 'Find', line: "Hungry, shopping or bored? Say it and I open Maps, Amazon or YouTube with it filled in." },
  { key: 'boost', sel: ['#boostTool'], icon: '✨', name: 'Boost', line: "I turn meh into whoa. Mostly by finishing your sentences, politely." },
  { key: 'context', sel: ['#contextChip'], icon: '📎', name: 'Context', line: "Tell me stuff once and I remember it. Peek under the hood and edit it anytime." },
  { key: 'options', sel: ['#optionsChip'], icon: '⚙️', name: 'Options', line: "Auto picks for you. Control freaks, the knobs are in here too." },
  { key: 'strip', sel: ['#trail'], icon: '🗺️', name: 'Your map', line: "This strip is your map. The lit step is you, right now. Once your prompt lands, tap any step to jump there." },
  { key: 'dock', sel: ['#nextDock:not([aria-hidden="true"])', '#cookPill'], icon: '👇', name: 'The dock', line: "The dock never moves, it just changes outfits: Write my prompt, then this, then Copy prompt. Your thumb always knows where to go." },
  { key: 'belt', sel: [], icon: '🍽️', name: 'Results belt', line: "When your prompt lands, this belt shows up right under it. Tap any of them, nothing's hidden." }
];
/* Door 2 (D2), the first-run tutorial's last level, "Your turn": after the practice plate Pal hops along the real
   page and lands on the real Jumble box, with the strip showing Jumble lit, then points at the orange Write my
   prompt in the dock (Kevin 12/08: "I still like new users to be pushed to this section in order to learn how to
   actually use the app"). Keys start with fr- so they never stamp Door 1's passport. Finishing stamps 'firstrun',
   passport stamp #1. Big and simple mode gets its own short landing (its box sits behind Talk it out and Type it). */
export const FIRSTRUN_STOPS = [
  { key: 'fr-belt', sel: ['#toolBelt'], icon: '🧰', name: 'Your tool belt', line: "Everything's on this belt, nothing's hidden. Tap one and a pouch opens. The little hint under each one says what it's for." },
  { key: 'fr-box', sel: ['#thoughts'], icon: '✍️', name: 'The real box', line: "Your turn! This is the real box. Talk or type, messy is fine. See Jumble lit up top? That's you, right now." },
  { key: 'fr-go', sel: ['#nextDock:not([aria-hidden="true"]) #build:not([hidden])'], icon: '👇', name: 'Write my prompt', line: "When you're done rambling, tap the orange Write my prompt. I'll take it from there." }
];
export const FIRSTRUN_BIG_STOPS = [
  { key: 'fr-box', sel: ['#voiceRow'], icon: '✍️', name: 'Your turn', line: "Tap Talk it out and say it, or Type it. Messy is fine. Then tap the big orange button." }
];
export const FIRST_STAMP = 'firstrun';
const DOORS = { explore: EXPLORE_STOPS, firstrun: FIRSTRUN_STOPS, firstrunBig: FIRSTRUN_BIG_STOPS };

function loadStamps(key = PASSPORT) {
  try { const v = JSON.parse(localStorage.getItem(key) || '[]'); return Array.isArray(v) ? v.filter((k) => typeof k === 'string').slice(0, 40) : []; } catch (e) { return []; }
}
/* #117: had Door 1 stamps on the old passport (the tutorial's stamp alone doesn't count). */
function hadOldStamps() { return loadStamps(OLD_PASSPORT).some((k) => EXPLORE_STOPS.some((s) => s.key === k)); }

class TourState {
  door = $state('');        // '' (no tour) | 'explore' (Door 1) | 'firstrun' | 'firstrunBig' (Door 2's last level)
  at = $state(0);           // the stop on screen, an index into stops
  paused = $state(false);   // Door 1: Back to Pal took the screen back; tapping Explore again picks up here (D3: questions no longer pause it)
  stamps = $state(loadStamps());
  unread = $state([]);      // F2: Door 1 stamps earned since 📓 Field Notes was last opened (this tab only, never saved)
  camera = $state(hadOldStamps());   // #117: the one-time "Pal got a new camera" line is still owed

  get stops() { return DOORS[this.door] || []; }
  get stop() { return this.stops[this.at] || null; }
  get active() { return !!this.door && !this.paused; }
  /* D3: Door 1's stamps, for the footer's "🛂 Tour 3/7". */
  get exploreStamped() { return EXPLORE_STOPS.filter((s) => this.stamps.includes(s.key)).length; }
  get exploreDone() { return this.exploreStamped >= EXPLORE_STOPS.length; }

  /* Open a door. The same door, paused, picks up where it stopped. at: start on that stop instead (#117). */
  start(door, at = -1) {
    if (!DOORS[door]) return;
    if (this.door === door && this.paused && at < 0) { this.paused = false; return; }
    this.door = door; this.at = Math.max(0, Math.min(at, DOORS[door].length - 1)); this.paused = false;
  }
  /* #117: the camera line shows once. The first place that shows it takes it (true once), and the old key goes. */
  takeCamera() {
    if (!this.camera) return false;
    this.camera = false;
    try { localStorage.removeItem(OLD_PASSPORT); } catch (e) {}
    return true;
  }
  stamp(key) {
    if (!key || this.stamps.includes(key)) return;
    this.stamps = [...this.stamps, key];
    if (EXPLORE_STOPS.some((s) => s.key === key)) this.unread = [...this.unread, key];
    try { localStorage.setItem(PASSPORT, JSON.stringify(this.stamps)); } catch (e) {}
  }
  /* Next stop, or the end. Returns false when the tour is over. */
  next() {
    if (this.at < this.stops.length - 1) { this.at++; return true; }
    this.end();
    return false;
  }
  /* F2: Field Notes opened, so the new pages have been seen. Returns the ones that should play their unfold. */
  readNotes() { const u = this.unread; this.unread = []; return u; }
  pause() { if (this.door) this.paused = true; }
  end() { this.door = ''; this.at = 0; this.paused = false; }
}

export const tour = new TourState();

/* D3: the footer's 🛂 Tour and the Start pouch's "Take Pal's tour" open Door 1 the same way, whenever: before a
   cook, while exploring mid-cook, or after. A paused tour picks up where it was; a running first-run walk ends. */
export function takeTour(key) {
  if (tour.door.startsWith('firstrun')) tour.end();
  /* #117: a stop's key jumps straight there (the footer passes a click event, which just opens the tour). */
  const at = typeof key === 'string' ? EXPLORE_STOPS.findIndex((s) => s.key === key) : -1;
  tour.start('explore', at);
}
