/* 🍜 Find food (#103): the card's state, and food mode for the build it starts. Held in memory
   only: nothing is saved, and a reload starts fresh. */
import { FOOD_STEPS, FOOD_ASK, tapAnswers, tapQuery, covered, spotFood, clean, phoneQuery } from './food.js';
import { starter } from './starter.svelte.js';
import { CATEGORIES } from './starters.js';

class FoodSession {
  open = $state(false);
  path = $state('');         // '' = the two buttons, 'guide' = the taps
  step = $state(0);          // which tap question is showing
  taps = $state({});         // key -> what was tapped ('near' or a town for where)
  townOpen = $state(false);  // Somewhere else: the town box is showing
  active = $state(false);    // food mode: the next build gets the Maps button
  talked = $state(false);    // came in through Talk it out (no taps)
  readMaps = $state('');     // key users, Talk it out: the Maps search Read sent back
  tapped = $state('');       // the Maps search built from the taps
  /* 12/08 adjustment: the box fills in as you tap, and Maps is the default finish. */
  search = $state('');       // the Maps search on the finish (on-phone first, then the request's)
  writing = $state(false);   // the search request is out
  aiSearch = $state(false);  // the search showing came from the request
  searcher = null;           // set by app.js: (text) => Promise of a search, '' when it can't
  #base = '';                // your own words in the box when Guide me started
  #put = '';                 // what the taps last put in the box (so an edit is never overwritten)
  #edited = false;           // you changed the box yourself: from then on taps only add a line

  current = $derived(FOOD_STEPS[this.step]);
  done = $derived(this.step >= FOOD_STEPS.length);

  begin() {
    starter.close(); starter.ideas = false;
    this.open = true; this.path = ''; this.step = 0; this.taps = {}; this.townOpen = false;
  }
  close() { this.open = false; }

  /* 🎤 Talk it out: food mode on, straight to the box (and the mic where there is one). */
  talk() {
    this.open = false;
    this.active = true; this.talked = true; this.tapped = ''; this.readMaps = '';
    this.search = ''; this.aiSearch = false; this.#put = '';
  }
  guide() {
    this.path = 'guide'; this.step = 0; this.taps = {}; this.townOpen = false;
    const box = typeof document !== 'undefined' && document.getElementById('thoughts');
    this.#base = box ? box.value.trim() : ''; this.#put = ''; this.#edited = false;
    this.search = ''; this.aiSearch = false;
  }

  /* The box fills in as you tap (12/08), through the starter engine so it reads like a finished
     starting point. If you changed the box yourself, your words stay put and only the newest tap
     is added as one line at the end. */
  #fill(lastKey) {
    const box = typeof document !== 'undefined' && document.getElementById('thoughts');
    if (!box) return;
    const now = box.value.trim();
    let out;
    if (this.#put && now !== this.#put) this.#edited = true;
    if (!this.#edited) {
      out = starter.useAs(CATEGORIES.find((c) => c.id === 'eat'), tapAnswers(this.taps), this.#base);
    } else {
      const i = FOOD_STEPS.findIndex((s) => s.key === lastKey), q = CATEGORIES.find((c) => c.id === 'eat').questions[i];
      const a = tapAnswers(this.taps)[i];
      out = a ? now + '\n' + q.say + ': ' + a.replace(/[.\s]+$/, '') + '.' : now;
    }
    this.#put = out.trim();
    box.value = out;
    box.dispatchEvent(new Event('input', { bubbles: true }));
  }

  tap(answer) {
    const s = this.current;
    if (!s) return;
    this.taps = { ...this.taps, [s.key]: answer };
    this.townOpen = false;
    this.step++;
    this.#fill(s.key);
  }
  skip() { if (this.current?.optional) { this.taps = { ...this.taps, [this.current.key]: '' }; this.step++; } }
  back() { if (this.step > 0) { this.step--; this.townOpen = false; this.search = ''; } else this.path = ''; }

  /* The Maps-first finish (12/08): the on-phone search right away, so Open in Maps always works,
     then the request's search on your own key when it comes back. */
  #ask = 0;
  local(text) { this.search = phoneQuery(this.talked ? {} : this.taps, text); this.aiSearch = false; }
  refresh(text) {
    const mine = ++this.#ask;
    this.local(text);
    if (!this.searcher || !String(text || '').trim()) { this.writing = false; return; }
    this.writing = true;
    this.searcher(text).then((q) => {
      if (mine !== this.#ask) return;
      this.writing = false;
      const c = clean(q);
      if (c && c.split(' ').length <= 9) { this.search = c; this.aiSearch = true; }
    });
  }
  stopRefresh() { this.#ask++; this.writing = false; }

  /* Go deeper with AI (12/08): food mode on for the build. The box already holds the taps (filled
     in as you tapped), so it is used as it is; the result's Maps card keeps the finish's search. */
  use(box) {
    this.active = true; this.talked = false; this.readMaps = '';
    this.tapped = this.search || tapQuery(this.taps);
    this.open = false; this.path = '';
    this.stopRefresh();
    return this.#put ? box : starter.useAs(CATEGORIES.find((c) => c.id === 'eat'), tapAnswers(this.taps), box);
  }

  /* For Read: what the taps covered (none on the Talk it out path). */
  covered() { return this.talked ? [] : covered(this.taps); }

  /* Each build in food mode asks for picks: a Talk it out note gets the ask line, unless it has one. */
  withFood(sent) {
    const t = String(sent || '');
    if (!this.active || /^What I want back:/im.test(t)) return t;
    return t + '\n' + FOOD_ASK;
  }

  newBuild() { this.readMaps = ''; }
  setRead(q) { if (this.active) this.readMaps = clean(q); }

  /* The Maps search for the result: the taps, else what Read sent, else the on-phone word list. */
  query(raw) { return this.tapped || this.readMaps || (this.talked && this.aiSearch ? this.search : '') || spotFood(raw); }

  clear() { this.active = false; this.talked = false; this.tapped = ''; this.readMaps = ''; this.open = false; this.search = ''; this.aiSearch = false; this.#put = ''; this.stopRefresh(); }
}

export const food = new FoodSession();
