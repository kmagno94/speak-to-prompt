/* 🚶 Walk with Pal (AGT-297, SPEC LOCKED 12/26), slice 1: where you are in the walk.
   One question per screen, then the normal words box and the normal Build. A way to make a prompt, not onboarding.
     home   Start something new
     kind   What do you need?
     tell   Tell Pal about it
     ask    up to 2 follow-ups (lib/walk.js), none with a key
     heard  Here's what I heard: Fix it, Build my prompt
   After Build (phase 'build') the questions, the pot and the prompt wear Big and simple mode's look: this adds the
   same "simple" class, but never its saved flags, so Big and simple mode itself is untouched.
   Ways in: the #walk link, and the door in 🧭 Start. Saved: one on flag for this tab, never any words. */
import { ui } from './ui.svelte.js';
import { chat } from './chat.svelte.js';
import { firstRun } from './firstrun.svelte.js';
import { kindOf, guessKind, asksFor, compose } from './walk.js';

const KEY = 'stp-walk';   // this tab (sessionStorage)
const byId = (id) => document.getElementById(id);
const big = () => document.documentElement.dataset.big || '';

class Walk {
  on = $state(false);
  phase = $state('steps');   // 'steps' (the walk's own screens) | 'build' (the normal Build, big)
  step = $state('home');
  at = $state(0);            // which follow-up
  kind = $state('');
  picked = $state(false);    // tapped, not guessed from your words
  words = $state('');
  asks = $state([]);
  answers = $state({});
  door = $state(false);      // opened from 🧭 Start, so the phone's Back on the first screen returns to the page
  keepBox = null;            // set by Walk.svelte: saves what's in the open box before going back or out
  onleave = null;            // set by App.svelte: leaves the mode and brings the normal page back
  #carried = '';             // words already in the normal box when the walk opened
  #before = null;            // the walk behind a cleared prompt, for Undo

  ask = $derived(this.asks[this.at] || null);
  info = $derived(kindOf(this.kind));
  text = $derived(compose({ kind: this.kind, picked: this.picked, words: this.words, asks: this.asks, answers: this.answers }));

  #clear() { this.step = 'home'; this.phase = 'steps'; this.at = 0; this.kind = ''; this.picked = false; this.words = ''; this.asks = []; this.answers = {}; }

  enter(door = false) {
    if (this.on) return;
    this.#clear();
    this.door = door;
    /* Words you already typed come along, unless they were already built. */
    const box = byId('thoughts');
    this.#carried = box && byId('result')?.hidden && byId('qa')?.hidden ? box.value.trim() : '';
    this.words = this.#carried;
    firstRun.pending = false; firstRun.open = false;   /* never starts Pal's tour */
    try { sessionStorage.setItem(KEY, '1'); } catch (e) {}
    document.documentElement.classList.add('simple', 'walk');
    ui.simple = true;
    this.on = true;
    window.scrollTo({ top: 0 });
  }
  /* The link (#walk), or a reload while it was on. Any other link wins over a reload. */
  wanted() {
    if (location.hash === '#walk') {
      try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
      return true;
    }
    if (location.hash) return false;
    try { return sessionStorage.getItem(KEY) === '1'; } catch (e) { return false; }
  }
  exit() {
    try { sessionStorage.removeItem(KEY); } catch (e) {}
    if (!this.on) return;
    this.hush();
    this.keepBox?.();
    /* Leaving partway: what you said so far goes in the normal box, never over words of your own. */
    const box = byId('thoughts'), now = box ? box.value.trim() : '';
    if (this.phase === 'steps' && this.words.trim() && box && (!now || now === this.#carried)) this.#fill(this.words === this.#carried ? this.words : this.text);
    this.on = false;
    document.documentElement.classList.remove('simple', 'walk');
    ui.simple = false;
    this.#before = null;
  }
  /* The mic stops when a screen changes (MicButton listens for this). */
  hush() { document.dispatchEvent(new Event('stp:held')); }

  start() { this.step = 'kind'; }
  pick(id) { this.kind = id; this.picked = true; this.step = 'tell'; }
  /* Said or typed on "What do you need?": that is already telling Pal about it. */
  say(text) { this.kind = guessKind(text); this.picked = false; this.words = text; this.#afterTell(); }
  tell(text) { this.words = text; this.#afterTell(); }
  #afterTell() { this.asks = asksFor(this.kind, this.words, ui.hasKey); this.at = 0; this.step = this.asks.length ? 'ask' : 'heard'; }
  answer(text) {
    if (this.ask) this.answers[this.ask.key] = text;
    if (this.at + 1 < this.asks.length) this.at++; else this.step = 'heard';
  }
  /* What's in the box when you go Back stays with its question. */
  keep(text) {
    if (this.step === 'tell' || (this.step === 'kind' && text)) this.words = text;
    else if (this.step === 'ask' && this.ask && text) this.answers[this.ask.key] = text;
  }
  fix() { this.step = 'tell'; }

  get canBack() { return this.phase === 'steps' ? this.step !== 'home' : /^(ask|say|done)$/.test(big()); }
  back() {
    this.hush();
    this.keepBox?.();
    if (this.phase === 'build') return this.#backFromBuild();
    if (this.step === 'heard') { if (this.asks.length) { this.at = this.asks.length - 1; this.step = 'ask'; } else this.step = 'tell'; }
    else if (this.step === 'ask') { if (this.at > 0) this.at--; else this.step = 'tell'; }
    else if (this.step === 'tell') this.step = 'kind';
    else this.step = 'home';
  }
  #backFromBuild() {
    if (big() === 'ask') {
      if (chat.busy) return;
      const prev = (chat.done ? chat.questions.length : chat.current) - 1;
      if (prev >= 0) { const was = chat.answers[prev] || ''; chat.edit(prev); chat.draft = was; return; }
      /* Before the first question: call the build off (the same reset as New prompt) and show what Pal heard. */
      this.#quiet = true;
      byId('reset')?.click();
      this.#quiet = false;
      document.documentElement.classList.add('walk-quiet');   /* nothing was lost, so no "Prompt cleared" */
      setTimeout(() => document.documentElement.classList.remove('walk-quiet'), 6500);
    }
    this.phase = 'steps'; this.step = 'heard';
  }
  #quiet = false;

  #fill(text) {
    const box = byId('thoughts');
    if (!box) return;
    box.value = text;
    box.dispatchEvent(new Event('stp:changed'));
    box.dispatchEvent(new Event('input', { bubbles: true }));
  }
  /* The normal words box, then the normal Build. */
  build() {
    this.hush();
    this.#fill(this.text);
    this.phase = 'build';
    byId('form')?.requestSubmit();
  }
  /* ↻ New prompt clears the walk too; its Undo brings both back. */
  cleared() {
    if (!this.on || this.#quiet || this.phase !== 'build') return;
    this.#before = { kind: this.kind, picked: this.picked, words: this.words, asks: this.asks, answers: this.answers };
    this.#clear();
  }
  undone() {
    if (!this.on || !this.#before) return;
    Object.assign(this, this.#before);
    this.#before = null;
    this.phase = 'build'; this.step = 'heard';
  }
}
export const walk = new Walk();
