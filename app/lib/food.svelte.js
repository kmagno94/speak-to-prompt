/* 🍜 Find food (#103): the card's state, and food mode for the build it starts. Held in memory
   only: nothing is saved, and a reload starts fresh. */
import { FOOD_STEPS, FOOD_ASK, tapAnswers, tapQuery, covered, spotFood, clean } from './food.js';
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
  }
  guide() { this.path = 'guide'; this.step = 0; this.taps = {}; this.townOpen = false; }

  tap(answer) {
    const s = this.current;
    if (!s) return;
    this.taps = { ...this.taps, [s.key]: answer };
    this.townOpen = false;
    this.step++;
  }
  skip() { if (this.current?.optional) { this.taps = { ...this.taps, [this.current.key]: '' }; this.step++; } }
  back() { if (this.step > 0) { this.step--; this.townOpen = false; } else this.path = ''; }

  /* The taps go into the box through the starter engine, and food mode is on for the build. */
  use(box) {
    this.active = true; this.talked = false; this.readMaps = '';
    this.tapped = tapQuery(this.taps);
    this.open = false; this.path = '';
    return starter.useAs(CATEGORIES.find((c) => c.id === 'eat'), tapAnswers(this.taps), box);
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
  query(raw) { return this.tapped || this.readMaps || spotFood(raw); }

  clear() { this.active = false; this.talked = false; this.tapped = ''; this.readMaps = ''; this.open = false; }
}

export const food = new FoodSession();
