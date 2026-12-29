/* 🃏 This or That (AGT-159, v2.1.210): where you are in the game. In memory only: the one thing saved is the on or off flag
   in lib/playkeep.js. The cards and their rules are in lib/duels.js.
     start   one messy line (or none yet), then Deal the cards
     play    up to 3 pairs, each picked from what you said and tapped so far
     sheet   Look what you made: your line, your picks, one last box, Write my prompt
   Write my prompt fills the normal words box and runs the normal Build, in the normal page. */
import { nextDuel, cardCount, notesOf, compose, duelOf, WILD } from './duels.js';
import { ui } from './ui.svelte.js';
import { firstRun } from './firstrun.svelte.js';
import { keepPlay, dropPlay, playTab, playOut, opensInPlay } from './playkeep.js';
const byId = (id) => document.getElementById(id);
const hidden = (id) => byId(id)?.hidden !== false;

class Duel {
  on = $state(false);
  step = $state('start');    // start | play | sheet
  line = $state('');         // what's in the box now
  words = $state('');        // the line the cards were dealt for
  run = $state([]);          // [{ id, side, first }], first: which card sits on the left, so neither side always wins
  at = $state(0);
  must = $state(''); wild = $state('');
  late = $state(false);      // dealt with no words, so the sheet asks for them
  #carried = '';             // what the normal box had when the game opened
  #left = null;              // the game as you left it for another tab

  here = $derived(this.run[this.at] || null);
  now = $derived(this.here ? duelOf(this.here.id) : null);
  total = $derived(cardCount(this.words, this.run));
  notes = $derived(notesOf(this.run));
  text = $derived(compose({ words: this.line, run: this.run, must: this.must, wild: this.wild }));

  #clear() { this.step = 'start'; this.line = ''; this.words = ''; this.run = []; this.at = 0; this.must = ''; this.wild = ''; this.late = false; }
  hush() { document.dispatchEvent(new Event('stp:held')); }   /* the mic stops when a screen changes */

  /* keep: the Play tab was tapped, so this browser opens this way next time. The #play link keeps nothing. */
  enter(keep = false) {
    if (keep) keepPlay();
    playTab(true);
    if (this.on) return;
    const box = byId('thoughts');
    this.#carried = box && hidden('result') && hidden('qa') ? box.value.trim() : '';
    this.#clear();
    if (this.#left && this.#left.text === this.#carried) { const { text, ...was } = this.#left; Object.assign(this, was, { step: 'start', at: 0 }); }   /* back from another tab: the same words and picks */
    else this.line = this.#carried;
    this.#left = null;
    firstRun.pending = false; firstRun.open = false;   /* never starts Pal's tour */
    this.on = true;
    document.documentElement.classList.add('duel');
    window.scrollTo({ top: 0 });
  }
  /* Words a reload brought back into the normal box after the game had opened (lib/draft.svelte.js). */
  catchUp() { const t = byId('thoughts')?.value.trim() || ''; if (this.on && t && !this.line && !this.run.length) this.line = this.#carried = t; }
  #fill(text) {
    const box = byId('thoughts');
    if (!box) return;
    box.value = text;
    box.dispatchEvent(new Event('stp:changed'));
    box.dispatchEvent(new Event('input', { bubbles: true }));
  }
  #off() { this.hush(); this.on = false; document.documentElement.classList.remove('duel'); }
  /* Another path: your words and picks go into the normal box. drop: that path is now the one this browser opens. */
  exit(drop = false) {
    if (!this.on) return;
    if (drop) dropPlay();
    playOut();
    if (this.text !== this.#carried) this.#fill(this.text);
    this.#left = this.run.length ? { text: this.text, line: this.line, words: this.words, run: $state.snapshot(this.run), must: this.must, wild: this.wild, late: this.late } : null;
    this.#off();
  }
  #deal() {
    const id = nextDuel(this.words, this.run);
    if (id) { this.run.push({ id, side: undefined, first: Math.random() < 0.5 ? 'a' : 'b' }); this.at = this.run.length - 1; this.step = 'play'; } else this.step = 'sheet';
  }
  start() {
    this.hush();
    const w = this.line.trim();
    if (this.run.length && w === this.words) { this.at = 0; this.step = 'play'; return; }   /* the same line: the same cards, your picks still marked */
    this.words = w; this.late = !w; this.run = []; this.at = 0;
    this.#deal();
  }
  /* side: 'a', 'b', or null for Neither. A changed pick deals new cards after it. */
  pick(side) {
    const r = this.run[this.at];
    if (!r) return;
    if (r.side !== side) { this.run.length = this.at + 1; r.side = side; }
    if (this.at + 1 < this.run.length) this.at++; else this.#deal();
  }
  enough() { if (this.here && this.here.side === undefined) this.run.length = this.at; this.step = 'sheet'; }
  back() {
    this.hush();
    if (this.step === 'sheet' && this.run.length) { this.at = this.run.length - 1; this.step = 'play'; }
    else if (this.step === 'play' && this.at) this.at--;
    else this.step = 'start';
  }
  swap(i) { const r = this.run[i]; r.side = r.side === 'a' ? 'b' : 'a'; }
  roll() { const left = WILD.filter((w) => w !== this.wild); this.wild = left[Math.floor(Math.random() * left.length)]; }
  build() {
    if (!this.line.trim()) return;
    const text = this.text;
    this.#left = null;
    this.#off();
    this.#fill(text);
    byId('form')?.requestSubmit();
  }
  /* ↻ New prompt: a fresh game, if this is the path you're on. Its Undo goes back to the prompt. */
  cleared() { if (!this.on && !ui.simple && opensInPlay()) { this.enter(); this.#clear(); this.#carried = ''; } }
  undone() { if (this.on) { this.#clear(); this.#off(); } }
}
export const duel = new Duel();
