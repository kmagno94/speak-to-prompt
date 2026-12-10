/* Pal's tours (Package D, SPEC LOCKED 12/08): one tour engine, two doors.
   D1 builds the engine and Door 1, Explore while you wait: tapping "Explore the app while you wait" on the cooking
   screen hands the page back (like before) and Pal hops stop to stop while the prompt keeps cooking. Each stop is a
   spotlight on one real thing on the page, one funny line, Next and Skip. Each stop seen stamps Pal's passport.
   If the prompt lands mid-tour, the card turns into "Order up!" with Jump to my prompt.
   D2 (Door 2, the first-run tutorial) reuses this engine with its own stops.
   The only thing saved is the passport: which stop names were stamped ("stp-passport"), never anything typed.
   PalTour.svelte draws it; CookPot.svelte opens it; back.svelte.js lets Back close it like a pouch. */

const PASSPORT = 'stp-passport';

/* Door 1 stops, in order. sel: what gets the spotlight (the first one on screen wins). A stop with nothing on
   screen is skipped, except the results belt preview, which has no target: the card shows the belt itself. */
export const EXPLORE_STOPS = [
  { key: 'start', sel: ['#startTool'], icon: '🧭', name: 'Start', line: "Blank box, blank brain? I keep ideas in here so you never stare at nothing." },
  { key: 'boost', sel: ['#boostTool'], icon: '✨', name: 'Boost', line: "I turn meh into whoa. Mostly by finishing your sentences, politely." },
  { key: 'context', sel: ['#contextChip'], icon: '📎', name: 'Context', line: "Tell me stuff once and I remember it. Peek under the hood and edit it anytime." },
  { key: 'options', sel: ['#optionsChip'], icon: '⚙️', name: 'Options', line: "Auto picks for you. Control freaks, the knobs are in here too." },
  { key: 'strip', sel: ['#trail'], icon: '🗺️', name: 'Your map', line: "This strip is your map. The lit step is you, right now. Once your prompt lands, tap any step to jump there." },
  { key: 'dock', sel: ['#nextDock:not([aria-hidden="true"])', '#cookPill'], icon: '👇', name: 'The dock', line: "The dock never moves, it just changes outfits: Write my prompt, then this, then Copy prompt. Your thumb always knows where to go." },
  { key: 'belt', sel: [], icon: '🍽️', name: 'Results belt', line: "When your prompt lands, this belt shows up right under it. Tap any of them, nothing's hidden." }
];
export const BELT_PREVIEW = [['🔊', 'Hear'], ['✨', 'Glow'], ['🩻', 'X-ray'], ['🧠', 'Remember'], ['📝', 'Notes']];
const DOORS = { explore: EXPLORE_STOPS };

function loadStamps() {
  try { const v = JSON.parse(localStorage.getItem(PASSPORT) || '[]'); return Array.isArray(v) ? v.filter((k) => typeof k === 'string').slice(0, 40) : []; } catch (e) { return []; }
}

class TourState {
  door = $state('');        // '' (no tour) | 'explore'
  at = $state(0);           // the stop on screen, an index into stops
  paused = $state(false);   // Door 1: the questions took the screen back; tapping Explore again picks up here
  stamps = $state(loadStamps());

  get stops() { return DOORS[this.door] || []; }
  get stop() { return this.stops[this.at] || null; }
  get active() { return !!this.door && !this.paused; }

  /* Open a door. The same door, paused, picks up where it stopped. */
  start(door) {
    if (!DOORS[door]) return;
    if (this.door === door && this.paused) { this.paused = false; return; }
    this.door = door; this.at = 0; this.paused = false;
  }
  stamp(key) {
    if (!key || this.stamps.includes(key)) return;
    this.stamps = [...this.stamps, key];
    try { localStorage.setItem(PASSPORT, JSON.stringify(this.stamps)); } catch (e) {}
  }
  /* Next stop, or the end. Returns false when the tour is over. */
  next() {
    if (this.at < this.stops.length - 1) { this.at++; return true; }
    this.end();
    return false;
  }
  pause() { if (this.door) this.paused = true; }
  end() { this.door = ''; this.at = 0; this.paused = false; }
}

export const tour = new TourState();
