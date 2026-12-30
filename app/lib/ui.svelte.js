/* Shared, reactive app state. Svelte components read it directly; the original
   page code (app.js) updates it, and the components redraw on their own. */
/* Quick or Normal is remembered on this device (#21). It is a setting, never your words. New prompt
   keeps it (#23). The sliders don't stick: they're for one prompt (tune.svelte.js). */
const MODE_KEY = 'stp-mode';
function savedMode() {
  try { const v = localStorage.getItem(MODE_KEY); return v === 'quick' || v === 'normal' || v === 'auto' ? v : null; } catch (e) { return null; }
}
export function saveMode(m) {
  try { if (m === 'quick' || m === 'normal' || m === 'auto') localStorage.setItem(MODE_KEY, m); } catch (e) {}
}
/* Auto (#56, v2.1.43, SPEC LOCKED 11/15 + 11/17): with a key there is no Quick or Normal to
   pick. Read, then the questions (Skip all at the top), then a Flash-Lite write, and the
   Quality check decides what's next. Quick and Normal stay as manual overrides only with dev
   tools on, and for the smoke tests written before Auto (test-only hook, like __openRows). */
export function manualModes() { return typeof window !== 'undefined' && !!window.__manualModes; }
const mode0 = savedMode();
/* Test-only hook (like __checkMaxMs): the smoke tests written before R4 tap Mode and My context
   directly, so they start with Options open. Nothing sets this on the real site. */
export function rowsOpen() { return typeof window !== 'undefined' && !!window.__openRows; }

const MORE_TAB_KEY = 'stp-more-tab';
export const ui = $state({
  matcher: false,     // Build 4: this key has Gemini Embedding, so the closest context goes to the writer
  sideRoad: false,    // ⚡ Speed lanes (v2.1.182): the warm-up ping found 3.5 Flash-Lite slow, so Pal's taking the side road (3.1 lane)
  mode: mode0 || 'quick',   // 'quick', 'normal' or 'auto' (#56: the only mode with a key). Quick until a key exists (ModePicker), unless picked
  modePicked: !!mode0,      // the person chose a mode themselves (now or on an earlier visit), so it no longer follows the key
  lastAI: '',         // the AI opened last, listed first (this tab only, gone on reload)
  simple: false,      // Big and simple mode (AGT-36): the #simple link or Preview it (this tab), or Keep it on (this phone). lib/simple.js
  simpleKept: false,  // v2.1.76: Keep it on was tapped, so big mode opens on every visit in this browser
  bigTyping: false,
  buildLabel: '',     // B3: the busy label app.js puts on Write my prompt (#build, in the dock) while a build runs; '' when idle
  cookScreen: false,  // B3: the cooking screen covers the page (CookPot.svelte), so the dock shows ⚡ Quick version (or the questions)
  cookQuick: false,
  cookPill: false,
  cookServed: false,   // Tap to serve just landed on the prompt: app.js leaves the page where it is for a second
  trail: null,       // C2: the cooking show's place for the trail strip, from CookPot.svelte: { going, act (1 to 5), intro, asking, ready } or null
  copyBoth: (() => { try { return localStorage.getItem('stp-copy-both') === '1'; } catch (e) { return false; } })(),   // C2 copy both: Copy prompt adds your original note under it (long notes only). A setting, never your words
  resultPouch: '',    // C1 results belt: the open pouch under it ('' | 'remember' | 'notes' | 'hear' when the browser can't read aloud)    // B3: exploring mid-cook, the cooking pill (Back to Pal) holds the bottom, so the dock steps aside   // B3: a ⚡ Quick version switch is on the page for the dock to forward a tap to
  /* Belt hints (Kevin 12/10): the one-line hint under each tool stays on until More options > Show tool hints is
     turned off. A setting on this browser, never your words. */
  beltHints: (() => { try { return localStorage.getItem('stp-belt-hints') !== '0'; } catch (e) { return true; } })(),
  /* #114 More options tabs (SPEC LOCKED 12/11): 'everyday' | 'look' | 'dev', the last one picked, remembered on this browser. */
  moreTab: (() => { try { const t = localStorage.getItem(MORE_TAB_KEY); return t === 'look' || t === 'dev' ? t : 'everyday'; } catch (e) { return 'everyday'; } })(),
  backCook: false,   // C3 Back means back: Back mid-cook went to the words box, so the cooking pill reads Still cooking · Jump back
  exploring: false,   // FIX 12/08: Explore the app while you wait was tapped, so the cooking screen steps aside (CookPot.svelte)
  ready: false,       // FIX 12/08: a finished prompt is on screen (app.js setReady); the tip card waits for it   // v2.1.127: big mode's Type it was tapped, so the box shows (BigGuide.svelte)
  simplePreview: false, // v2.1.76: big mode came from More options > Preview it, so the bar offers Go back
  hasKey: false,      // a Gemini key is typed in or saved
  quickResult: false,      // the prompt on screen is the quick version (KeyNudge on the result card)
  keyNudgeHidden: false,   // "Not now" on the Quick mode key line (KeyNudge.svelte). Memory only, back on refresh
  quickSecs: 15,      // Quick mode's usual time, learned from run stats when on
  /* One message per place ('form' under the thoughts box, 'result' on the prompt card),
     shown by Notice.svelte with the shared Message look. app.js sets them with
     notify(); a button's `act` comes back to app.js as a window 'stp-act' event. */
  notices: { form: null, result: null },
  round: null,        // Rework rounds: { n, stage: edit | ask (v2.1.39, the tip's questions) | writing | built, viewing, from, count, max, scores }. Memory only
  compare: null,      // Compare rounds table (lib/compare.js) once 2+ rounds are built. Memory only
  grade: null,        // the Quality check for the prompt on screen: { score, pass, label, tip, working }
  used: null,         // #125: { facts: [text], skipped: [{ id, title }], busy, note }, what Pal used about you and the picked context it left out. Memory only
  reading: false,     // Read is running on a Normal build, so Switch to Quick can show (v2.1.34)
  goQuick: false,     // Switch to Quick was tapped during Read: this build skips the questions
  /* ⚡ Quick version chip, Build to Ready (#51, v2.1.37). Memory only. */
  build: '',          // which part of a build is running: '' | 'read' | 'write' | 'finish' (Polish and Check)
  quickOn: false,     // this write is already the quick version (Quick mode), so there's nothing to switch to
  switched: false,    // the chip was tapped during Write: the quick model is writing it now
  slow: null,         // from 2:00 on a slow Flash write: { until, total }, the countdown shown on the chip
  statsOn: false,     // Show run stats and daily usage is on (the 👍 Worked great tap only shows then, #5)
  /* R4 Calm first screen (#29, v2.1.42). Starts closed on every load and is never saved. */
  hold: null,         // #56 under 2: the first prompt, kept on screen while a stronger one writes: { text, score }. Memory only
  openCompare: false, // #56: the Stronger version ready note's Compare opens the rounds table
  optionsOpen: rowsOpen(),   // the Options chip under the box is open (Mode, the sliders)
  factsOpen: false,          // #125 Build 2: 🧠 Facts about you, the fold at the bottom of Fine-tune, is open
  contextOpen: rowsOpen()    // the My context chip next to it is open (v2.1.133: its own chip, so you can reach it while exploring)
});

/* kind: 'empty' | 'error' | 'warn' | 'success' | 'info'. actions: [{ label, act, primary }]
   countdown (optional): { until, total, label, done } shows a live m:ss timer and a draining bar. */
export function notify(where, kind, title, text, actions, countdown) {
  ui.notices[where] = kind ? { kind, title, text: text || '', actions: actions || [], countdown: countdown || null, at: Date.now() } : null;
}

/* #114: pick a More options tab. remember=false for doors that jump to a card (No shortcut?, Big mode, the bench
   builder): they show the card's tab without changing the one you left it on. */
export function setMoreTab(t, remember = true) {
  if (t !== 'everyday' && t !== 'look' && t !== 'dev') return;
  ui.moreTab = t;
  if (remember) { try { localStorage.setItem(MORE_TAB_KEY, t); } catch (e) {} }
}
