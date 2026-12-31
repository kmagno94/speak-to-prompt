/* 🚶 Walk with Pal (AGT-297, SPEC LOCKED 12/26), slice 1: where you are in the walk.
   One question per screen, then the normal words box and the normal Build. A way to make a prompt, not onboarding.
     home   Start something new
     kind   What do you need?
     tell   what is it? Tap one, or say it your way (lib/walkstart.js)
     ask    up to 2 leading questions, each picked from what you said so far (lib/walkroute.js)
     more   one last screen after a tapped tile or start: anything else, or the letter or message itself. One tap to pass
     heard  Here's what I heard: Fix it, Build my prompt
   Slice 3: 'pocket' (Pick up where I left off, only with something in Pal's Pocket), and Find something goes to ⚡ Quick
   Find: 'which' when your words fit none of the six, its questions on 'ask', then 'found' with the search to open.
   Slice 5: 'key' (Set it up for them, WalkKey.svelte) talks to whoever is setting up the phone, never to the person who'll
   use it. Opens from the first screen when there's no key, or from the #walk=key link. Nothing is saved until Hand it over.
   Slice 7: ⭐ Your usuals on 'kind' is the 🧭 Start Launchpad's list (lib/recents.js), and Show all starters is under the tiles.
   A tapped choice is saved at Build my prompt or when its search opens. What you say or type never is.
   Slice 9: its own ending (WalkEnd.svelte): Copy it, then a Copied screen that stays until Back, Exit or Make another.
   After Build (phase 'build') the questions, the pot and the prompt wear Big and simple mode's look: this adds the
   same "simple" class, but never its saved flags, so Big and simple mode itself is untouched.
   Ways in: the #walk link, and the door in 🧭 Start. Saved: one on flag for this tab,
   and one for every visit if you turn on Open this way every time (lib/walkkeep.js). Never any words. */
import { ui } from './ui.svelte.js';
import { chat } from './chat.svelte.js';
import { firstRun } from './firstrun.svelte.js';
import { pocket } from './pocket.svelte.js';
import { recents } from './recents.svelte.js';
import { finds } from './finds.svelte.js';
import { findOf, PLACES } from './finds.js';
import { isWalkKept, keepWalk, stepOut, opensInWalk, keptAIs, keepAIs, KEY_HASH, setupStep, keepSetup, setHash, lastOffer, endOffer } from './walkkeep.js';
import { rememberKey } from './keypaste.js';
import { tune } from './tune.svelte.js';
import { titleWords } from './notetitle.js';
import { homeCard, standalone } from './homecard.svelte.js';
import { starterOf } from './walkroute.js';
import { STARTS, moreFor } from './walkstart.js';
import { kindOf, guessKind, askAfter, compose, findFor, findAsks, findTaps, findSearch, savedCards, lastCards, usualOf, choiceOf, usuals } from './walk.js';

const KEY = 'stp-walk';   // this tab (sessionStorage)
const byId = (id) => document.getElementById(id);
/* The saved key, by name only: is there one? (#freshnokey hides it for one load.) */
const hasSavedKey = () => { try { return ui.hasKey || (!!localStorage.getItem('stp-gemini-key') && !(__DEV_OK__ && sessionStorage.getItem('stp-nokey-once') === '1')); } catch (e) { return ui.hasKey; } };
const big = () => document.documentElement.dataset.big || '';

class Walk {
  on = $state(false);
  kept = $state(isWalkKept());   // opens in the walk on every visit
  phase = $state('steps');   // 'steps' (the walk's own screens) | 'build' (the normal Build, big)
  step = $state('home');
  at = $state(0);            // which follow-up
  kind = $state('');
  topic = $state('');        // a real-life starter you tapped (letter, scam...)
  start = $state('');        // what it is, tapped (A thank you note...). words then holds only their own words
  later = $state(false);     // they'll give the letter or message to their AI instead
  picked = $state(false);    // tapped, not guessed from your words
  words = $state('');
  asks = $state([]);
  answers = $state({});
  find = $state('');         // which Quick Find ('' = a normal prompt)
  known = $state({});        // what your words already told it
  chose = $state(false);     // came through 'which'
  byTap = $state(false);     // that find was tapped, not spotted in your words
  spots = $state(false);     // it opened on its page of places, so Back goes there first
  usual = $state(false);     // opened from Your usuals (or its Launchpad tile), so Back goes to "What do you need?"
  all = $state(false);       // Show all starters is open
  saved = $state('');        // the Pocket thought you picked up
  from = $state('');         // 'pocket': the prompt on screen came from the Pocket
  copied = $state(false);    // the ending is on its second screen, Copied! Now go paste it.
  door = $state(false);      // opened from 🧭 Start, so the phone's Back on the first screen returns to the page
  ais = $state(keptAIs());   // the AIs they use: the after Copy buttons and Pal's pick, in the walk only
  unsaved = $state(false);   // a key passed the check in setup, but Hand it over wasn't tapped yet
  checked = $derived(ui.hasKey && this.unsaved);   // setup is on All set
  setup = $derived(!ui.hasKey || this.unsaved);   // the first screen offers Set it up for them
  #link = false;             // came in on #walk=key
  keepBox = null;            // set by Walk.svelte: saves what's in the open box before going back or out
  onleave = null;            // set by App.svelte: leaves the mode and brings the normal page back
  offer = $state(false);     // 🕒 Keep my last 3 prompts on the first screen: a first visit by link, until a prompt finishes
  #kept = '';                // Keep this one handy put it on the list, before any Build
  #carried = '';             // words already in the normal box when the walk opened
  #before = null;            // the walk behind a cleared prompt, for Undo

  ask = $derived(this.asks[this.at] || null);
  info = $derived(kindOf(this.kind));
  moment = $derived(starterOf(this.topic));
  begins = $derived(STARTS[this.info.id]);
  last = $derived(moreFor({ kind: this.kind, topic: this.topic, start: this.start }));   // the 'more' screen
  tapped = $derived(!!(this.topic || this.start));   // taps first, so 'more' comes before 'heard'
  text = $derived(compose({ kind: this.kind, topic: this.topic, start: this.start, later: this.later, picked: this.picked, words: this.words, asks: this.asks, answers: this.answers }));

  /* For the 🎚️ line (AGT-31): what the last screen asked them to paste (a letter, a message) isn't them talking. */
  own = $derived(this.tapped && this.last.need && this.words ? compose({ kind: this.kind, topic: this.topic, start: this.start, picked: this.picked, words: '', asks: this.asks, answers: this.answers }) : null);

  lasts = $derived(lastCards(pocket.last));   // 🕒 My last prompts, newest first (off until the switch is on)
  cards = $derived(savedCards(pocket.data, pocket.last));   // the Pocket's, under them
  taps = $derived(this.find ? findTaps(this.known, this.asks, this.answers) : {});
  search = $derived(this.find ? findSearch(this.find, this.taps, this.words) : '');
  findInfo = $derived(findOf(this.find));
  usuals = $derived(usuals(recents.list));
  choice = $derived(choiceOf({ kind: this.kind, topic: this.topic, start: this.start, find: this.find, byTap: this.byTap }));   // what they tapped, or null for free talk
  handy = $derived(!!this.choice && recents.list.some((r) => r.id === this.choice.id && r.pin));
  end = $derived(this.from === 'pocket' ? 'pocket' : this.find ? 'found' : 'heard');   // the screen a build started from

  #clear() { this.copied = false; this.byTap = false; this.spots = false; this.usual = false; this.all = false; this.#kept = ''; this.find = ''; this.known = {}; this.chose = false; this.saved = ''; this.from = ''; this.step = 'home'; this.phase = 'steps'; this.at = 0; this.kind = ''; this.topic = ''; this.start = ''; this.later = false; this.picked = false; this.words = ''; this.asks = []; this.answers = {}; }

  enter(door = false) {
    const link = this.#link;
    this.#link = false;
    if (this.on) { if (link && this.phase === 'steps' && this.setup) this.openSetup(); return; }
    this.#clear();
    this.door = door;
    /* Words you already typed come along, unless they were already built. */
    const box = byId('thoughts');
    this.#carried = box && byId('result')?.hidden && byId('qa')?.hidden ? box.value.trim() : '';
    this.words = this.#carried;
    this.offer = lastOffer();
    firstRun.pending = false; firstRun.open = false;   /* never starts Pal's tour */
    try { sessionStorage.setItem(KEY, '1'); } catch (e) {}
    document.documentElement.classList.add('simple', 'walk');
    ui.simple = true;
    this.on = true;
    /* The link, or a reload partway through setup. App.svelte opens the walk before app.js has read the saved key, so ask here. */
    if ((link || setupStep()) && !hasSavedKey()) this.openSetup(); else keepSetup('');
    window.scrollTo({ top: 0 });
  }
  asked() { if (this.offer) { this.offer = false; endOffer(); } }
  openSetup() { this.hush(); if (!setupStep()) keepSetup('key'); this.step = 'key'; }
  #leaveSetup() { keepSetup(''); if (location.hash === KEY_HASH) setHash(''); }
  notNow() { this.#leaveSetup(); this.step = 'home'; }
  /* The only place setup saves anything: the three switches and the AIs they use, then the walk's clean first screen. */
  handOver(remember, every, ais, last) {
    rememberKey(remember);
    homeCard.close();   /* setup already covered the Home Screen, and that card names the key */
    this.keepOn(every);
    this.useAIs(ais);
    pocket.keepLast(last);
    this.asked();
    this.unsaved = false;
    this.#leaveSetup();
    this.#clear();
    this.#carried = '';
    this.door = false;
    window.scrollTo({ top: 0 });
  }
  useAIs(list) { this.ais = keepAIs(list); }
  keepOn(yes) { this.kept = yes; keepWalk(yes); }
  /* The link (#walk), a reload while it was on, or every visit if you chose that (only as the page loads). Any other link
     wins, and a reload after it stays on the page it opened. */
  wanted(load = false) {
    /* The Home Screen icon keeps #walk=key for good. Once there's a key it's a normal opening, so Open this way every time decides (AGT-302). */
    if (load && location.hash === KEY_HASH && standalone() && hasSavedKey()) setHash('');
    if (location.hash === '#walk' || location.hash === KEY_HASH) {
      this.#link = location.hash === KEY_HASH;
      setHash('');
      return true;
    }
    if (location.hash) { if (load && this.kept) stepOut(); return false; }
    if (load && opensInWalk()) return true;
    try { return sessionStorage.getItem(KEY) === '1'; } catch (e) { return false; }
  }
  exit() {
    if (!this.on) return;
    stepOut();
    this.#leaveSetup();
    this.hush();
    this.keepBox?.();
    /* Leaving partway: what you said so far goes in the normal box, never over words of your own. */
    const box = byId('thoughts'), now = box ? box.value.trim() : '';
    const some = this.words.trim() || this.start || Object.values(this.answers).some(Boolean);
    if (this.phase === 'steps' && some && box && (!now || now === this.#carried)) {
      this.#fill(this.words && this.words === this.#carried && !this.tapped ? this.words : this.text);
      if (this.saved) pocket.addTo = this.saved;   /* still that same Pocket thought, not a second one */
    }
    this.on = false;
    document.documentElement.classList.remove('simple', 'walk');
    ui.simple = false;
    this.#before = null;
  }
  /* The mic stops when a screen changes (MicButton listens for this). */
  hush() { document.dispatchEvent(new Event('stp:held')); }

  begin() {
    if (this.saved) { this.words = this.#carried; this.saved = ''; }   /* a saved thought isn't something new */
    this.#otherNote();
    this.step = 'kind';
  }
  /* Nothing said yet, so what you picked on the 🎚️ line was for some other note. */
  #otherNote() { if (!this.words.trim()) tune.renew(); }
  /* My last prompts, or Pick up where I left off with only the Pocket's things: a thought comes back as what Pal heard; a kept prompt comes back finished. */
  pickUp() { this.step = 'pocket'; }
  resume(card) {
    if (card.kind === 'thought') {
      if (this.saved !== card.id) tune.renew();
      this.#dropFind(); this.usual = false;
      this.saved = card.id; this.words = card.words; this.kind = 'else'; this.topic = ''; this.start = ''; this.picked = false; this.asks = []; this.answers = {}; this.at = 0;
      this.step = 'heard';
      return;
    }
    const kept = (card.kind === 'last' ? pocket.last : pocket.data)?.prompts.find((p) => p.id === card.id)?.prompt;
    this.phase = 'build'; this.from = 'pocket'; this.copied = false;
    pocket.useAgain(card.id);
    if (!kept || byId('output')?.value !== kept) { this.phase = 'steps'; this.from = ''; }   /* still busy with the last one: stay on the cards */
  }
  pick(id) { if (this.kind !== id) { this.start = ''; this.#otherNote(); } this.usual = false; this.kind = id; this.topic = ''; this.picked = true; this.step = 'tell'; }
  /* Tapped what it is. Words already in the box come along. */
  pickStart(label, text = '') { if (text) this.words = text; this.start = label; this.topic = ''; this.picked = true; this.#dropFind(); this.#ask(); }
  pickFind(id, text = '') { this.words = text; this.start = ''; this.picked = true; this.chose = false; this.#startFind(findFor(text, id), true); if (!text && PLACES[id]) { this.spots = true; this.step = 'places'; } }
  narrow() { this.at = 0; this.step = this.asks.length ? 'ask' : 'found'; }   /* from the page of places to the questions */
  /* A real-life starter: straight to its own questions, and its own ask at the end of the prompt. */
  pickMoment(id) { if (this.topic !== id) this.#otherNote(); this.usual = false; this.kind = 'else'; this.topic = id; this.start = ''; this.picked = true; this.#dropFind(); this.#ask(); }
  /* ⭐ A usual opens fresh at its first question: none of last time's answers. */
  openUsual(id) {
    const u = usualOf(id);
    if (!u) return;
    tune.renew();
    this.answers = {}; this.later = false; this.saved = ''; this.words = this.#carried;
    if (u.type === 'starter') this.pickMoment(u.pick);
    else if (u.type === 'find') { this.kind = 'find'; this.topic = ''; this.pickFind(u.pick); }
    else { this.kind = u.kind; this.pickStart(u.pick); }
    this.usual = true;
  }
  /* ⭐ Keep this one handy: a pin on the shared list. false when a 5th needs a swap first. */
  keepHandy(on, swap = '') {
    const c = this.choice;
    if (!c) return true;
    if (!on) { if (this.#kept === c.id) recents.remove(c.id); else recents.pin(c.id, false); this.#kept = ''; return true; }
    const had = recents.list.some((r) => r.id === c.id);
    if (!recents.keep(c, swap)) return false;
    if (!had) this.#kept = c.id;   /* turned off again before Build, it leaves the list too */
    return true;
  }
  #remember() { this.#kept = ''; if (this.choice) recents.add(this.choice); }
  /* The last screen: their own words, or one tap to pass. */
  finish(text = '') { this.words = text; this.later = !text && !!this.last.need; this.step = 'heard'; }
  /* Said or typed on "What do you need?": that is already telling Pal about it. */
  say(text) { this.usual = false; this.kind = guessKind(text); this.topic = ''; this.start = ''; this.picked = false; this.words = text; this.#afterTell(); }
  tell(text) { this.words = text; this.start = ''; this.#afterTell(); }
  #dropFind() { if (this.find) this.answers = {}; this.find = ''; this.byTap = false; this.known = {}; this.chose = false; }
  /* ⚡ Quick Find, on the phone, no AI call. */
  #startFind(got, byTap = false) {
    this.byTap = byTap; this.spots = false;
    if (got.id !== this.find) this.answers = {};
    this.find = got.id; this.known = got.taps; this.asks = findAsks(got.id, got.taps, this.words); this.at = 0;
    this.step = this.asks.length ? 'ask' : 'found';
  }
  which(id) { this.chose = true; this.#startFind(findFor(this.words, id), true); }
  elsewhere() { this.step = 'which'; }
  notFind() { this.#dropFind(); this.#ask(); }   /* none of the six: a normal prompt */
  opened() { finds.remember(this.find, false); this.#remember(); }
  #afterTell() {
    if (this.kind === 'find' && this.picked) {
      const got = findFor(this.words);
      this.chose = false;
      if (got) this.#startFind(got); else { this.#dropFind(); this.step = 'which'; }
      return;
    }
    this.#dropFind(); this.#ask();
  }
  #next(asked) { return askAfter({ kind: this.kind, topic: this.topic, start: this.start, words: this.words, answers: this.answers, asked }); }
  #ask() { const first = this.#next([]); this.asks = first ? [first] : []; this.at = 0; this.step = first ? 'ask' : this.tapped ? 'more' : 'heard'; }
  answer(text) {
    if (this.ask) this.answers[this.ask.key] = text;
    if (!this.find) {   /* what you just said picks the next question, so going Back and changing it can change the next one too */
      const asked = this.asks.slice(0, this.at + 1), more = this.#next(asked);
      this.asks = more ? [...asked, more] : asked;
    }
    if (this.at + 1 < this.asks.length) this.at++; else this.step = this.tapped ? 'more' : this.end;
  }
  /* What's in the box when you go Back stays with its question. */
  keep(text) {
    if (this.step === 'tell') { if (text || !this.start) { this.words = text; this.start = ''; } }
    else if (this.step === 'more' || (/^(kind|which)$/.test(this.step) && text)) this.words = text;
    else if (this.step === 'ask' && this.ask && text) this.answers[this.ask.key] = text;
  }
  fix() { if (this.topic || this.usual) { this.at = 0; this.step = this.asks.length ? 'ask' : 'more'; } else this.step = 'tell'; }

  get canBack() { return this.phase === 'steps' ? this.step !== 'home' : /^(ask|say|done)$/.test(big()); }
  back() {
    this.hush();
    this.keepBox?.();
    if (this.step === 'key' && this.phase === 'steps') return this.notNow();
    if (this.phase === 'build') return this.#backFromBuild();
    const start = this.spots && this.find ? 'places' : this.chose ? 'which' : this.topic || this.usual ? 'kind' : 'tell';
    if (this.step === 'heard' && this.tapped) this.step = 'more';
    else if (/^(heard|found|more)$/.test(this.step)) { if (this.asks.length) { this.at = this.asks.length - 1; this.step = 'ask'; } else this.step = this.saved ? 'pocket' : start; }
    else if (this.step === 'ask') { if (this.at > 0) this.at--; else this.step = start; }
    else if (this.step === 'places') this.step = this.usual ? 'kind' : 'tell';
    else if (this.step === 'which') this.step = this.usual ? 'kind' : 'tell';
    else if (this.step === 'tell') this.step = this.saved ? 'pocket' : 'kind';
    else this.step = 'home';
  }
  #backFromBuild() {
    if (this.copied) { this.copied = false; window.scrollTo({ top: 0 }); return; }   /* Copied: back to the prompt */
    if (big() === 'ask') {
      if (chat.busy) return;
      const prev = (chat.done ? chat.questions.length : chat.current) - 1;
      if (prev >= 0) { const was = chat.answers[prev] || ''; chat.edit(prev); chat.draft = was; return; }
      /* Before the first question: call the build off (the same reset as New prompt) and show what Pal heard. */
      const had = tune.snap();   /* it's still this note, so an Adjust or a Not this time stays */
      this.#quiet = true;
      byId('reset')?.click();
      this.#quiet = false;
      tune.restore({ ...had, settled: null });
      document.documentElement.classList.add('walk-quiet');   /* nothing was lost, so no "Prompt cleared" */
      setTimeout(() => document.documentElement.classList.remove('walk-quiet'), 6500);
    }
    this.phase = 'steps'; this.step = this.end; this.from = '';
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
    this.from = ''; this.copied = false;
    pocket.hint = titleWords(this.words) || this.start || this.moment?.label || '';
    this.#remember();
    this.#carried = '';   /* built, so a usual opened next doesn't bring those words along */
    finds.clear();
    let text = this.text;
    tune.handOver(text, this.own);   /* before finds.use, which writes slider lines of its own */
    if (this.find) {   /* Go deeper: the normal Build, in that find's own mode, with what you said and picked */
      finds.begin(this.find, false);
      finds.taps = { ...this.taps }; finds.search = this.search;
      text = finds.use(this.words);
    }
    this.#fill(text);
    if (this.saved) pocket.addTo = this.saved;   /* the same as ✨ Build it: the thought leaves, the prompt is kept */
    this.phase = 'build';
    byId('form')?.requestSubmit();
  }
  /* ↻ New prompt clears the walk too; its Undo brings both back. */
  cleared() {
    if (!this.on || this.#quiet || this.phase !== 'build') return;
    this.#before = { kind: this.kind, topic: this.topic, start: this.start, later: this.later, picked: this.picked, words: this.words, asks: this.asks, answers: this.answers, find: this.find, known: this.known, chose: this.chose, saved: this.saved, from: this.from, byTap: this.byTap, spots: this.spots, usual: this.usual, all: this.all, copied: this.copied };
    this.#clear();
    if (this.#more) { this.#carried = ''; this.step = 'kind'; }
  }
  /* Make another, after copying: start again right at "What do you need?" (never a page reload). Undo still works. */
  #more = false;
  another() { this.#more = true; byId('reset')?.click(); this.#more = false; }
  undone() {
    if (!this.on || !this.#before) return;
    Object.assign(this, this.#before);
    this.#before = null;
    this.phase = 'build'; this.step = this.end;
  }
}
export const walk = new Walk();
