/* ⚡ Quick Find (#103, 12/10): the card's state, and find mode for the build it starts. One session
   for all six finds (lib/finds.js), grown out of the 🍜 Find food session: same steps, same box fill,
   same link-first finish. Held in memory only, except the last used find's id (so it goes first). */
import { FINDS, findOf, answersFor, catFor, coveredBy, phoneSearch, clean, capLine, capText, compactPrompt, ordered, LAST_KEY } from './finds.js';
import { aheadOf, dirWord, directionFrom, spotRoad, wantsRest } from './road.js';
import { here } from './road.svelte.js';
import { starter } from './starter.svelte.js';
import { CATEGORIES } from './starters.js';
import { recents } from './recents.svelte.js';

const OWN = 'In my own words: ';   /* starter.svelte.js puts your words under this */

function readLast() { try { return localStorage.getItem(LAST_KEY) || ''; } catch (e) { return ''; } }

class FindSession {
  sheet = $state(false);     // the ⚡ Quick Find sheet (the six chips) is showing
  open = $state(false);      // a find's card is showing
  kind = $state('food');     // which find
  last = $state(readLast()); // last used find's id: it goes first
  path = $state('');         // '' = the two buttons, 'guide' = the taps
  step = $state(0);          // which tap question is showing
  taps = $state({});         // key -> what was tapped ('near' or a town for where)
  townOpen = $state(false);  // Somewhere else: the town box is showing
  active = $state(false);    // find mode: the next build gets the link card
  talked = $state(false);    // came in through Talk it out (no taps)
  readMaps = $state('');     // key users, Talk it out: the search Read sent back
  tapped = $state('');       // the search built from the taps
  search = $state('');       // the search on the finish (on-phone first, then the request's)
  writing = $state(false);   // the search request is out
  aiSearch = $state(false);  // the search showing came from the request
  guess = $state('');        // Road trip: the direction the exit numbers point to, until the sign confirms it
  lastHighway = $state('');  // Road trip: asked once, then "Still on I-80?". This open page only, never saved
  words = $state('');        // the words the finish's search was built from
  searcher = null;           // set by app.js: (text, find) => Promise of a search, '' when it can't
  #base = '';                // your own words in the box when Guide me started
  #put = '';                 // what the taps last put in the box (so an edit is never overwritten)
  #edited = false;           // you changed the box yourself: from then on taps only touch their own lines
  #wrote = { kind: '', top: [], lines: [], mine: false };   // the lines the taps put in the box, so answering again swaps them

  find = $derived(findOf(this.kind) || FINDS[0]);
  /* 📍 With their spot, Road trip skips the town, and asks the highway only where the search needs it. */
  steps = $derived(this.find.locate && here.on ? this.find.steps.filter((s) => s.key !== 'town' && (s.key !== 'highway' || wantsRest(this.taps.need))) : this.find.steps);
  aim = $derived(this.find.locate && here.on ? aheadOf(here.spot, here.bearing, this.taps) : null);
  current = $derived(this.steps[this.step]);
  done = $derived(this.step >= this.steps.length);
  chips = $derived(ordered(this.last));

  /* ⚡ Quick Find: the sheet with the six chips. */
  openSheet() { starter.close(); starter.ideas = false; this.open = false; this.sheet = true; }
  closeSheet() { this.sheet = false; }

  /* Open a find's card (a chip, a Launchpad tile, or #start=eat for Food). */
  begin(kind = 'food', guided = true) {
    starter.close(); starter.ideas = false;
    if (findOf(kind)) this.kind = kind;
    this.remember(this.kind, guided);
    this.sheet = false; this.open = true; this.path = ''; this.step = 0; this.taps = {}; this.townOpen = false; this.guess = ''; here.reset();
  }
  /* guided: false when your own words found it (Walk with Pal), so it stays out of recents. */
  remember(id, guided = true) {
    this.last = id; try { localStorage.setItem(LAST_KEY, id); } catch (e) {}
    const f = findOf(id);   /* 🧭 Launchpad (#109): a Quick Find is a guided pick, so it lands in recents */
    if (f && guided) recents.add({ id: 'find:' + f.id, emoji: f.emoji, label: f.label });
  }
  close() { this.open = false; this.#leave(); }
  /* Leaving the card stops any reading. A spot already used for a built prompt stays for its Maps link. */
  #leave() { here.stop(); if (!this.active || here.state === 'wait') here.reset(); }

  /* 📍 Use my location (Road trip). The only caller is that button. They keep tapping while it reads. */
  locate() {
    if (this.path !== 'guide') this.guide();
    const { need, highway } = this.taps;
    this.taps = { ...(need ? { need } : {}), ...(highway ? { highway } : {}) };
    this.guess = '';
    here.start();
    this.step = this.#next();
  }
  constructor() { here.onfail = () => { this.step = this.#next(); }; }
  /* Back from a find's card to the sheet. */
  toSheet() { this.open = false; this.#leave(); this.path = ''; this.sheet = true; }

  /* 🎤 Talk it out: find mode on, straight to the box (and the mic where there is one). */
  talk() {
    here.reset();
    this.open = false;
    this.active = true; this.talked = true; this.tapped = ''; this.readMaps = '';
    this.search = ''; this.aiSearch = false; this.#put = '';
  }
  guide() {
    this.path = 'guide'; this.step = 0; this.taps = {}; this.townOpen = false; this.guess = '';
    const box = typeof document !== 'undefined' && document.getElementById('thoughts');
    this.#base = box ? this.#yours(box.value) : ''; this.#wrote = { kind: this.kind, top: [], lines: [], mine: false }; this.#put = ''; this.#edited = false;
    this.search = ''; this.aiSearch = false;
  }

  #cat() { return catFor(this.find, CATEGORIES); }

  /* Answering the same find again: the box without the lines its taps wrote last time, so only your own words are left. */
  #yours(text) {
    const { kind, top, lines, mine } = this.#wrote, left = text.trim().split('\n');
    if (kind !== this.kind) return text.trim();
    for (const l of new Set([...top, ...lines])) { const i = l ? left.indexOf(l) : -1; if (i !== -1) left.splice(i, 1); }
    const i = mine ? left.findIndex((l) => l.startsWith(OWN)) : -1;
    if (i !== -1) left[i] = left[i].slice(OWN.length);
    return left.join('\n').trim();
  }

  /* The box fills in as you tap, through the starter engine so it reads like a finished starting
     point. If you changed the box yourself, your words stay put: a new answer goes on its own line at
     the end, and a changed answer swaps the line it wrote before. */
  #fill() {
    const box = typeof document !== 'undefined' && document.getElementById('thoughts');
    if (!box) return;
    const now = box.value.trim();
    const cat = this.#cat(), answers = answersFor(this.find, this.taps);
    const lines = cat.questions.map((q, i) => answers[i] ? q.say + ': ' + answers[i].replace(/[.\s]+$/, '') + '.' : '');
    let out;
    if (this.#put && now !== this.#put) this.#edited = true;
    if (!this.#edited) {
      out = starter.useAs(cat, answers, this.#base);
      this.#wrote.top = starter.text.split('\n'); this.#wrote.mine = !!this.#base;
    } else {
      const left = now.split('\n');
      lines.forEach((l, i) => {
        const had = this.#wrote.lines[i] || '';
        if (l === had) return;
        const at = had ? left.indexOf(had) : -1;
        if (at === -1) { if (l) left.push(l); } else if (l) left[at] = l; else left.splice(at, 1);
      });
      out = left.join('\n');
    }
    this.#wrote.lines = lines;
    this.#put = out.trim();
    box.value = out;
    box.dispatchEvent(new Event('input', { bubbles: true }));
  }

  tap(answer) {
    const s = this.current;
    if (!s) return;
    const got = this.find.read ? this.find.read(s, answer) : { [s.key]: answer };
    if (this.find.locate && here.on) {
      if (s.key === 'direction' && !dirWord(got.direction)) return;   /* the map needs a real direction */
      if (got.direction) here.picked();   /* "80 east" answers both, so there's nothing left to work out */
    }
    this.taps = { ...this.taps, ...got };
    if (s.key === 'highway') this.lastHighway = this.taps.highway;
    this.guess = '';
    this.townOpen = false;
    this.step = this.#next();
    this.#fill();
  }
  /* 🛣️ They only know if the exits go up or down: a guess the sign has to confirm. */
  exits(way) { this.guess = directionFrom(this.taps.highway, way); }
  skip() {
    this.guess = '';
    const s = this.current;
    if (!s?.optional) return;
    const had = this.taps[s.key];
    this.taps = { ...this.taps, [s.key]: '' };
    this.step = this.#next();
    if (had) this.#fill();   /* Back, then Not sure: the old answer leaves the box too */
  }
  /* The next step not answered yet (Find anything can answer one ahead of time). */
  #next() { const i = this.steps.findIndex((st) => !(st.key in this.taps)); return i === -1 ? this.steps.length : i; }

  /* 🔎 Find anything (slice 3): open the matched find on Guide me with your words already in its "what"
     step (Food: the craving). A find with no such step (Activity) gets your words in the box instead. */
  prefill(m) {
    const box = typeof document !== 'undefined' && document.getElementById('thoughts');
    const taps = m.taps || (m.key && m.term ? { [m.key]: m.term } : {});
    const last = Object.keys(taps).pop();
    if (box && !last) {
      const had = box.value.trim();
      box.value = had ? had + '\n' + m.words : m.words;
      box.dispatchEvent(new Event('input', { bubbles: true }));
    }
    this.begin(m.id);
    this.guide();
    if (last) {
      this.taps = taps;
      if (taps.highway) this.lastHighway = taps.highway;
      this.step = this.#next();
      this.#fill();
    }
  }
  back() { if (this.guess) { this.guess = ''; return; } if (this.step > 0) { this.step--; this.townOpen = false; this.search = ''; } else this.path = ''; }

  /* The link-first finish: the on-phone search right away, so the main button always works, then the
     request's search on your own key when it comes back. */
  #ask = 0;
  local(text) { this.words = text; this.search = phoneSearch(this.find, this.talked ? {} : this.aim ? { ...this.taps, ahead: true } : this.taps, text); this.aiSearch = false; }
  refresh(text) {
    const mine = ++this.#ask;
    this.local(text);
    if (this.find.exact || !this.searcher || !String(text || '').trim()) { this.writing = false; return; }
    this.writing = true;
    this.searcher(text, this.find).then((q) => {
      if (mine !== this.#ask) return;
      this.writing = false;
      const c = clean(q);
      if (c && c.split(' ').length <= 9) { this.search = c; this.aiSearch = true; }
    });
  }
  stopRefresh() { this.#ask++; this.writing = false; }

  /* Go deeper with AI: find mode on for the build. The box already holds the taps (filled in as you
     tapped), so it is used as it is; the result's link card keeps the finish's search. */
  use(box) {
    this.active = true; this.talked = false; this.readMaps = '';
    this.tapped = this.search || this.find.query(this.taps) || this.find.fallback;
    this.open = false; this.path = '';
    this.stopRefresh();
    return this.#put ? box : starter.useAs(this.#cat(), answersFor(this.find, this.taps), box);
  }

  /* For Read: what the taps covered (none on the Talk it out path). */
  covered() { return this.talked ? [] : coveredBy(this.find, this.taps); }

  /* Each build in find mode asks for the find's answer: a Talk it out note gets the ask line, unless it has one. */
  withFood(sent) {
    const t = String(sent || '');
    if (!this.active || /^What I want back:/im.test(t)) return t;
    return t + '\n' + this.find.ask;
  }
  /* Amazon only: the writer is told the 500 character limit, and the prompt is held to it. */
  withWrite(text) { return this.active ? text + capLine(this.find) : text; }
  cap(text) { return this.active ? capText(this.find, text) : text; }
  /* No key: Amazon's quick version is the short request itself (the wrapper alone runs past 500). */
  compact(raw) { return this.active && this.find.cap ? compactPrompt(this.find, raw) : ''; }

  newBuild() { this.readMaps = ''; }
  setRead(q) { if (this.active && !this.find.exact) this.readMaps = clean(q); }

  /* The search for the result: the taps, else what Read sent, else the on-phone word list. */
  query(raw) { return this.tapped || this.readMaps || (this.talked && this.aiSearch ? this.search : '') || phoneSearch(this.find, {}, raw); }

  /* The buttons for a search. Road trip needs the taps too (or what your own words said): Bathroom has two. */
  links(q, raw) { return this.find.links(q, this.find.id === 'road' && this.talked ? spotRoad(raw ?? this.words) : this.taps, this.aim); }

  clear() { here.reset(); this.guess = ''; this.active = false; this.talked = false; this.tapped = ''; this.readMaps = ''; this.open = false; this.sheet = false; this.search = ''; this.aiSearch = false; this.#put = ''; this.stopRefresh(); }
}

export const finds = new FindSession();
