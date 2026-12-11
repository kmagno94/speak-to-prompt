/* "Not sure where to start?" as a short chat: pick a category, answer a couple
   of tap-or-type questions, and get starting text for the main box. */
import { recents } from './recents.svelte.js';
import { CATEGORIES, EXTRA, SLIDERS } from './starters.js';
import { ms } from './motion.js';
import { rotating, SHOW } from './rotate.js';

let nextId = 1;

/* Slider settings are remembered on this device, so they open where you left
   them. Only the four numbers are kept, nothing you typed. */
const TUNE_KEY = 'stp-tune';
function middle() { return Object.fromEntries(SLIDERS.map((s) => [s.key, 3])); }
function savedTune() {
  const t = middle();
  try {
    const got = JSON.parse(localStorage.getItem(TUNE_KEY) || '{}');
    SLIDERS.forEach((s) => { const v = Number(got[s.key]); if (v >= 1 && v <= 5) t[s.key] = Math.round(v); });
  } catch (e) {}
  return t;
}

class StarterSession {
  open = $state(false);
  cat = $state(null);        // the chosen category
  answers = $state([]);      // per question: null = not asked, '' = skipped, text
  messages = $state([]);     // [{ id, from: 'ai' | 'me', text }]
  current = $state(-1);      // -1 = choosing a category; then the question index
  typing = $state(false);
  page = $state(0);          // taps on "More options" for the current question
  tune = $state(savedTune());   // fine-tune sliders, 1 to 5, remembered on this device
  pasted = $state('');       // a starter with its own paste box (the letter): held in memory only
  ideas = $state(false);     // Give me some ideas (the old Not sure what to ask? card, merged in v2.1.113) is open

  questions = $derived(this.cat ? [...this.cat.questions, EXTRA] : []);
  done = $derived(this.cat !== null && this.current >= this.questions.length);
  /* The answer options showing right now: 5 from the question's pool, picked by
     the current 3-hour window. The dev-only category always shows everything. */
  choices = $derived.by(() => {
    const q = this.questions[this.current];
    if (!q) return [];
    return this.cat.dev || q.all ? q.choices.slice() : rotating(q.choices, this.cat.id + ':' + this.current, this.page);
  });
  tuned = $derived(SLIDERS.some((s) => Number(this.tune[s.key]) !== 3));
  /* #29 (v2.1.42): the sliders also sit in Options under the box, so they shape any build, not
     only a starting point. Each slider off the middle is one plain line, the same line the
     starter writes. */
  tuneLines = $derived(SLIDERS.map((s) => { const said = s.steps[this.tune[s.key] - 1]; return said ? { say: s.say, line: s.say + ': ' + said + '.' } : null; }).filter(Boolean));
  canRotate = $derived(!!this.cat && !this.cat.dev && !this.questions[this.current]?.all && (this.questions[this.current]?.choices.length || 0) > SHOW);
  /* The starting text, rebuilt as answers change. */
  text = $derived.by(() => {
    if (!this.cat) return '';
    const lines = ['I need help with ' + this.cat.phrase + '.'].concat(this.cat.context || []);
    this.questions.forEach((q, i) => {
      const a = this.answers[i];
      if (a) lines.push(q.say + ': ' + a.replace(/[.\s]+$/, '') + '.');
      const more = a && (q.choices.includes(a) ? q.also?.[a] : q.typed);
      if (more) lines.push(more);
    });
    SLIDERS.forEach((s) => {
      const said = s.steps[this.tune[s.key] - 1];
      if (said) lines.push(s.say + ': ' + said + '.');
    });
    if (this.cat.ask) lines.push(this.cat.ask);
    return lines.join('\n');
  });
  #timer = 0;
  #put = null;   // { out, mine, kept }: what the starter last put in the box, held in memory only
  #held = {};    // starter id -> a paste not used yet, held in memory only so a stray close loses nothing
  #used = false; // this round's paste already went into the box

  #hold() { if (this.cat?.paste && !this.#used) this.#held[this.cat.id] = this.pasted; }

  /* The starting point never wipes words already in the box: they go under it, then anything
     from the paste box. Using the starter again on its own untouched text swaps the starting
     point and keeps your words and your paste once. */
  withWords(box) {
    const { mine, kept } = this.#parts(box);
    return this.text + (mine ? '\nIn my own words: ' + mine : '') + (kept ? '\n' + kept : '');
  }

  /* The text to put in the box, remembered so a second round doesn't stack on the first. */
  use(box) {
    const parts = this.#parts(box), out = this.withWords(box);
    this.#put = { out: out.trim(), ...parts };
    if (this.cat?.paste) { delete this.#held[this.cat.id]; this.#used = true; }
    return out;
  }

  /* Another door into the same engine (🍜 Find food, #103): its own taps, already answered, go into
     the box the way a finished starting point does (your words kept under it, sliders added),
     without opening this card. answers: one per question, null or '' for none. */
  useAs(cat, answers, box) {
    clearTimeout(this.#timer);
    this.#hold();
    this.open = false; this.ideas = false;
    this.cat = cat; this.pasted = ''; this.#used = false;
    this.answers = this.questions.map((q, i) => answers[i] ?? null);
    return this.use(box);
  }

  /* mine: your own words from the box. kept: the paste, under its label ("The letter:"). */
  #parts(box) {
    const had = String(box || '').trim();
    const again = this.#put && had === this.#put.out ? this.#put : null;
    const say = this.cat?.paste?.say, now = say ? this.pasted.trim() : '';
    return { mine: again ? again.mine : had, kept: now ? say + ':\n' + now : again?.kept || '' };
  }

  begin() {
    clearTimeout(this.#timer);
    this.#hold();
    this.open = true; this.ideas = false; this.cat = null; this.answers = []; this.messages = [];
    this.current = -1; this.typing = false; this.pasted = '';
    const t = savedTune();
    SLIDERS.forEach((s) => { this.tune[s.key] = t[s.key]; });
    this.#say('ai', 'No problem. What do you want help with?', 'q');
    this.#say('ai', 'Pick one, or describe it in your own words.', 'help');
  }

  saveTune() {
    const t = Object.fromEntries(SLIDERS.map((s) => [s.key, Number(this.tune[s.key])]));
    try {
      if (SLIDERS.every((s) => t[s.key] === 3)) localStorage.removeItem(TUNE_KEY);
      else localStorage.setItem(TUNE_KEY, JSON.stringify(t));
    } catch (e) {}
  }

  /* Your words plus one line per slider off the middle. A slider your words already speak to
     (a starting point carries its own Detail: line) is left alone, so nothing is said twice. */
  withTune(raw) {
    const text = String(raw || '');
    const add = this.tuneLines.filter((t) => !new RegExp('^\\s*' + t.say + ':', 'im').test(text)).map((t) => t.line);
    return add.length ? text + '\n' + add.join('\n') : text;
  }

  resetTune() { SLIDERS.forEach((s) => { this.tune[s.key] = 3; }); }

  close() { clearTimeout(this.#timer); this.#hold(); this.open = false; }

  /* One door (v2.1.113): Give me some ideas sits in the category grid and swaps this card for the ideas card in the same spot. */
  openIdeas() { this.close(); this.ideas = true; }

  pick(cat) {
    if (this.typing || this.cat) return;
    this.cat = cat;
    this.pasted = this.#held[cat.id] || '';
    this.#used = false;
    this.answers = this.questions.map(() => null);
    this.#say('me', cat.emoji + ' ' + cat.label);
    this.#ask(0);
    /* 🧭 Launchpad (#109): a guided pick lands in recents (never typed words, never dev-only starters). */
    if (!cat.dev) recents.add({ id: 'starter:' + cat.id, emoji: cat.emoji, label: cat.label });
  }

  reply(text) {
    const t = String(text || '').trim();
    if (!t || this.typing || this.done) return;
    if (!this.cat) {
      /* Typed instead of picking: treat it as "Not sure yet" with that as the topic. */
      this.cat = CATEGORIES.find((c) => c.id === 'general');
      this.answers = this.questions.map(() => null);
      this.answers[1] = t;
      this.#say('me', t);
      this.#ask(0);
      return;
    }
    const q = this.questions[this.current];
    this.answers[this.current] = q.end && t === "That's it" ? '' : t;
    this.#say('me', t);
    this.#ask(this.#nextOpen());
  }

  skip() {
    if (this.typing || !this.cat || this.done) return;
    this.answers[this.current] = '';
    this.#say('me', 'Skip');
    this.#ask(this.#nextOpen());
  }

  #nextOpen() {
    const i = this.answers.findIndex((a) => a === null);
    return i === -1 ? this.questions.length : i;
  }

  more() { if (!this.typing) this.page++; }

  /* "Paste for Improve this app" (dev tools, shortcut banner): wrap a transcript in
     the Improve this app background and your saved sliders, no questions. */
  improveText(transcript) {
    const app = CATEGORIES.find((c) => c.id === 'app');
    const lines = ['I need help with ' + app.phrase + '.'].concat(app.context || []);
    lines.push('My idea, in my own words:', String(transcript || '').trim());
    SLIDERS.forEach((s) => {
      const said = s.steps[this.tune[s.key] - 1];
      if (said) lines.push(s.say + ': ' + said + '.');
    });
    if (app.ask) lines.push(app.ask);
    return lines.join('\n');
  }

  #ask(i) {
    clearTimeout(this.#timer);
    this.current = i;
    this.page = 0;
    this.typing = true;
    this.#timer = setTimeout(() => {
      this.typing = false;
      if (i >= this.questions.length) this.#say('ai', this.cat.paste ? this.cat.paste.now : 'Here\'s your starting point. Slide to dial anything up or down, then build your prompt or put it in the box to add more.', 'help');
      else this.#say('ai', this.questions[i].q, 'q');
    }, ms(400));
  }

  /* kind: 'q' = a question (bold), 'help' = a helper line (small and gray). */
  #say(from, text, kind = '') { this.messages.push({ id: nextId++, from, text, kind }); }
}

export const starter = new StarterSession();
