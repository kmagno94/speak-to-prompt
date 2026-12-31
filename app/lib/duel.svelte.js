/* 🃏 Cards (AGT-159, called This or That until v2.1.211): where you are in the game. In memory only: the one thing saved is the
   on or off flag in lib/playkeep.js, plus a tapped moment's starter in your recents at Write my prompt. The pairs and their rules
   are in lib/duels.js, the opening moments in lib/moments.js.
     hand    Which one's you today? 3 moments, Shuffle, or None of these
     start   None of these: one messy line of your own, then Deal the cards
     play    up to 3 pairs, each picked from the moment (or what you said) and what you tapped so far
     sheet   Look what you made (Make it yours, after a moment): your line, your picks, one last box, Write my prompt
   Write my prompt fills the normal words box and runs the normal Build, in the normal page.
   ✨ With a key and the switch on (slice 3, lib/duelcards.js): card 1 stays built in, and while you look at it one Flash-Lite call
   writes cards 2 and 3 for both of its sides. Late, failed or junk: the built-in cards play, and nobody hears about it. */
import { nextDuel, cardCount, notesOf, compose, cardOf, duelOf, MAX, WILD } from './duels.js';
import { hand, momentOf } from './moments.js';
import { cardsPrompt, readCards } from './duelcards.js';
import { aiOn, keepAi } from './playai.js';
import { findSecrets } from './secrets.js';
import { trail } from './trail.js';
import { recents } from './recents.svelte.js';
import { CATEGORIES } from './starters.js';
import { ui } from './ui.svelte.js';
import { tune } from './tune.svelte.js';
import { firstRun } from './firstrun.svelte.js';
import { keepPlay, dropPlay, playTab, playOut, opensInPlay } from './playkeep.js';
const byId = (id) => document.getElementById(id);
const WAIT_MS = 1200;   /* after the tap on card 1, the longest a late answer can hold up the game */
const hidden = (id) => byId(id)?.hidden !== false;
/* One game: a moment's, or the one for your own line. Each is kept until ↻ New, so trying another card loses nothing. */
const fresh = (line = '') => ({ line, words: '', run: [], must: '', wild: '' });

class Duel {
  on = $state(false);
  step = $state('hand');     // hand | start | play | sheet
  dealt = $state([]);        // the moments in the hand, by id
  key = $state('');          // whose game this is: a moment's id, or '' for your own line
  games = $state({ '': fresh() });   // { line: what's in the box now, words: the line the cards were dealt for, run: [{ id, side, first }], must, wild }
  at = $state(0);            // first (in run): which card sits on the left, so neither side always wins
  ai = $state(aiOn());       // ✨ Write cards about this
  waiting = $state(false);   // Shuffling...: card 1 is picked and the answer isn't in yet
  played = '';               // the last game's stat(), for the run it built
  asker = null;              // set by app.js: () => null with no key, else (text, handle) => Promise<{ text, model }>
  #asks = new Map();         // deal -> { cards, handle }. cards: undefined on its way, { a, b } here. In memory only
  #timer = 0;
  #seen = [];                // moments already dealt on this page, so Shuffle and ↻ New bring new ones
  #carried = '';             // what the normal box had when the game opened
  #left = null;              // the game as you left it for another tab

  game = $derived(this.games[this.key]);
  moment = $derived(momentOf(this.key));
  hand = $derived(this.dealt.map(momentOf));
  here = $derived(this.game.run[this.at] || null);
  now = $derived(this.here ? cardOf(this.here) : null);
  total = $derived(cardCount(this.game.words, this.game.run, this.moment));
  notes = $derived(notesOf(this.game.run));
  built = $derived(this.#text(this.key, !!this.key));   // what Write my prompt puts in the box

  #text(key = this.key, ask = false) { const g = this.games[key]; return compose({ words: g.line, run: g.run, must: g.must, wild: g.wild, ask }); }
  /* What another tab gets. A moment you only peeked at, then backed out of, isn't yours. */
  #carry() { const g = this.game; return this.key && this.step === 'hand' && !this.notes.length && !g.must.trim() && !g.wild && g.line === this.moment.line ? this.#text('') : this.#text(); }
  #clear() { this.#stop(); this.step = 'hand'; this.key = ''; this.games = { '': fresh() }; this.at = 0; this.dealt = []; }
  #dealt() { return this.game.words + '\n' + this.game.run[0]?.id; }   /* one deal: a line and its first card */
  setAi(on) { this.ai = on; keepAi(on); if (!on) { this.#stop(); this.#asks.clear(); } }
  /* Leaving a deal: whatever is still being written for it is called off. */
  #stop(but = '') {
    clearTimeout(this.#timer); this.waiting = false;
    for (const [k, a] of this.#asks) if (k !== but && !a.cards) { this.#asks.delete(k); a.handle.off = true; a.handle.stop?.(); }
  }
  /* The one call for this deal: your line and card 1's words, nothing else. Never with a secret in the line. */
  #ask() {
    const { words, run } = this.game, key = this.#dealt(), first = duelOf(run[0]?.id);
    this.#stop(key);
    if (!this.ai || !first || run.length > 1 || this.#asks.has(key) || findSecrets(words).length) return;
    const send = this.asker?.();
    if (!send) return;
    const a = { cards: undefined, handle: {}, t0: performance.now(), ms: 0, model: '', drops: {}, failed: false };
    this.#asks.set(key, a);
    const done = (cards) => {
      if (this.#asks.get(key) !== a) return;   /* an older deal */
      a.cards = cards || { a: [], b: [] }; a.ms = performance.now() - a.t0;
      if (this.waiting && this.#dealt() === key) this.#go();
    };
    send(cardsPrompt(words, first), a.handle).then((r) => { a.model = r.model || ''; done(readCards(r.text, words, first, a.drops)); }).catch(() => { a.failed = true; done(null); });
  }
  /* The next card about their ask for the side of card 1 they tapped, or null: built-in cards after Neither, or with none ready. */
  #written() {
    const { run } = this.game, cards = this.ai && run.length < MAX && run[0]?.side && this.#asks.get(this.#dealt())?.cards;
    return cards ? cards[run[0].side].find((c) => !run.some((r) => r.id === c.id || cardOf(r).q.toLowerCase() === c.q.toLowerCase())) || null : null;
  }
  #go() { clearTimeout(this.#timer); this.waiting = false; this.#deal(); }
  /* For run stats: labels and numbers only, never the cards' words. */
  stat() {
    const g = this.game, a = this.#asks.get(this.#dealt());
    if (!a) return 'built in, no call';
    const n = g.run.filter((r) => r.card).length;
    const lost = Object.entries(a.drops).map(([why, k]) => k + ' ' + why).join(', ');   /* labels from duelcards.js */
    return n + ' of ' + Math.max(0, g.run.length - 1) + ' written about the ask, ' + (!a.cards ? 'not back in time' : !a.cards.a.length && !a.cards.b.length ? (a.failed ? 'the call failed after ' : 'no usable answer after ') + (a.ms / 1000).toFixed(1) + 's' : 'ready in ' + (a.ms / 1000).toFixed(1) + 's') + (a.model ? ' on ' + a.model : '') + (lost ? ', dropped: ' + lost : '');
  }
  hush() { document.dispatchEvent(new Event('stp:held')); }   /* the mic stops when a screen changes */

  /* A new hand, from what you've used before and the time of day. */
  shuffle() {
    const tried = [...recents.list].sort((a, b) => b.t - a.t).filter((r) => r.id.startsWith('starter:')).map((r) => r.id.slice(8));
    const ids = hand({ tried, seen: this.#seen }).map((m) => m.id);
    this.#seen = ids.some((id) => this.#seen.includes(id)) ? ids : [...this.#seen, ...ids];
    this.dealt = ids;
  }
  /* keep: the Cards tab was tapped, so this browser opens this way next time. The #play link keeps nothing. */
  enter(keep = false) {
    if (keep) keepPlay();
    playTab(true);
    if (this.on) return;
    const box = byId('thoughts');
    this.#carried = box && hidden('result') && hidden('qa') ? box.value.trim() : '';
    this.#clear();
    if (this.#left && this.#left.text === this.#carried) { const { text, ...was } = this.#left; Object.assign(this, was); }   /* back from another tab: the same hand, words and picks */
    else if (this.#carried) { this.game.line = this.#carried; this.step = 'start'; }
    if (!this.dealt.length) this.shuffle();
    this.#left = null;
    firstRun.pending = false; firstRun.open = false;   /* never starts Pal's tour */
    this.on = true;
    document.documentElement.classList.add('duel');
    window.scrollTo({ top: 0 });
  }
  /* Words a reload brought back into the normal box after the game had opened (lib/draft.svelte.js). */
  catchUp() {
    const t = byId('thoughts')?.value.trim() || '';
    if (this.on && t && this.step === 'hand' && !this.key && !this.game.line) { this.game.line = this.#carried = t; this.step = 'start'; }
  }
  #fill(text) {
    const box = byId('thoughts');
    if (!box) return;
    box.value = text;
    box.dispatchEvent(new Event('stp:changed'));
    box.dispatchEvent(new Event('input', { bubbles: true }));
  }
  #off() { this.hush(); this.#stop(); this.on = false; document.documentElement.classList.remove('duel'); }
  /* Another path: your words and picks go into the normal box. drop: that path is now the one this browser opens. */
  exit(drop = false) {
    if (!this.on) return;
    if (drop) dropPlay();
    playOut();
    const text = this.#carry();
    if (text !== this.#carried) this.#fill(text);
    this.#left = { text, step: this.key || !this.game.line.trim() ? 'hand' : 'start', key: this.key, dealt: $state.snapshot(this.dealt), games: $state.snapshot(this.games) };
    this.#off();
  }
  /* A tapped moment goes straight to its first pair. Tapped again, it's the same game with your picks still marked. */
  open(id) {
    this.hush();
    if (!this.games[id]) { const { line } = momentOf(id); this.games[id] = { ...fresh(line), words: line }; }
    if (this.key !== id) tune.renew();   /* another moment is another note */
    this.key = id; this.at = 0;
    if (this.game.run.length) this.step = 'play'; else this.#deal();
    this.#ask();
  }
  /* None of these: your own line. */
  mine() { if (this.key) tune.renew(); this.key = ''; this.at = 0; this.step = 'start'; }
  #deal() {
    const { words, run } = this.game, card = this.#written(), id = card?.id || nextDuel(words, run, this.moment);
    if (id) { run.push({ id, side: undefined, first: Math.random() < 0.5 ? 'a' : 'b', ...(card ? { card } : {}) }); this.at = run.length - 1; this.step = 'play'; } else this.step = 'sheet';
  }
  start() {
    const g = this.game, w = g.line.trim();
    if (!w) return;
    this.hush();
    this.at = 0;
    if (g.run.length && w === g.words) { this.step = 'play'; this.#ask(); return; }   /* the same line: the same cards, your picks still marked */
    g.words = w; g.run = [];
    this.#deal();
    this.#ask();
  }
  /* side: 'a', 'b', or null for Neither. A changed pick deals new cards after it. */
  pick(side) {
    const { run } = this.game, r = run[this.at];
    if (!r || this.waiting) return;
    if (r.side !== side) { run.length = this.at + 1; r.side = side; }
    if (this.at + 1 < run.length) { this.at++; return; }
    const a = this.#asks.get(this.#dealt());
    if (!this.at && side && a && !a.cards) { this.waiting = true; this.#timer = setTimeout(() => this.#go(), WAIT_MS); } else this.#deal();
  }
  enough() { if (this.here && this.here.side === undefined) this.game.run.length = this.at; this.step = 'sheet'; }
  back() {
    this.hush();
    if (this.waiting) { clearTimeout(this.#timer); this.waiting = false; return; }   /* back to card 1, your pick still marked */
    const n = this.game.run.length;
    if (this.step === 'sheet' && n) { this.at = n - 1; this.step = 'play'; }
    else if (this.step === 'play' && this.at) this.at--;
    else this.step = this.step === 'start' || this.key ? 'hand' : 'start';
  }
  swap(i) { const r = this.game.run[i]; r.side = r.side === 'a' ? 'b' : 'a'; }
  roll() { const g = this.game, left = WILD.filter((w) => w !== g.wild); g.wild = left[Math.floor(Math.random() * left.length)]; }
  build() {
    if (!this.game.line.trim()) return;
    const text = this.built, s = this.moment && CATEGORIES.find((c) => c.id === this.moment.from);
    this.played = this.stat();
    if (s) recents.add({ id: 'starter:' + s.id, emoji: s.emoji, label: s.label });   /* the starter's name, like any guided pick, never your words */
    this.#left = null;
    trail.via = 'play';
    this.#off();
    tune.handOver(text);   /* Regular's sliders stay out; the 🎚️ line's guess goes along */
    this.#fill(text);
    byId('form')?.requestSubmit();
  }
  /* ↻ New prompt: a fresh game and a new hand, if this is the path you're on. Its Undo goes back to the prompt. */
  cleared() { if (!this.on && !ui.simple && opensInPlay()) { this.#left = null; this.enter(); this.game.line = this.#carried = ''; this.step = 'hand'; } }
  /* One of the last 3 was opened again: it shows where a build's prompt does. New prompt deals the cards again. */
  reused() { if (this.on) { this.#left = null; this.#off(); } }
  undone() { if (this.on) { this.#clear(); this.#off(); } }
}
export const duel = new Duel();
