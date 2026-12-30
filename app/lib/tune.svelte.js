/* ✂️ Sliders set themselves (AGT-31): which slider spots go into this prompt. 🧬 Your style is for always,
   sliders are for this prompt. Who wins, per slider:
     1. one you moved for this prompt in Regular (starter.touched), even back to the middle
     2. one you adjusted on the 🎚️ line
     3. the guess from your words (autotune.js), Tone and Ideas only
     4. the middle, which adds nothing
   Guide me, Cards and Simple hide Regular's sliders, so 1 never counts there. In memory only, nothing saved. */
import { starter } from './starter.svelte.js';
import { finds } from './finds.svelte.js';
import { ui } from './ui.svelte.js';
import { SLIDERS } from './starters.js';
import { wordCount } from './pasted.js';
import { guessTune, ownWords, saysSlider, GUESSED, MIN_WORDS } from './autotune.js';

const copy = (o) => (o ? { ...o } : o);

class Tune {
  box = $state('');           // what's in the words box, kept in step by AutoTune.svelte
  paste = $state('');         // the last long paste, so its words are never read as yours
  off = $state(false);        // Not this time: no guess until a new prompt
  adjusted = $state({});      // slider -> the spot you gave it on the line
  settled = $state.raw(null); // the four spots the current build uses, worked out once at submit
  guessed = [];               // the lines that build got from the 🎚️ line, not from you: they stay out of your saved note
  #handed = $state.raw(null); // { text, own }: what Guide me or Cards put in the box, whose last screen showed the line

  /* text: what goes in the box. own: just the person's own words, when the path knows better (a pasted letter).
     path: Guide me's or Cards' last screen. Returns the four spots, and the ones the line talks about. */
  plan(text, { path = false, own = null } = {}) {
    const t = String(text || '').trim(), handed = this.#handed?.text === t ? this.#handed : null;
    const values = Object.fromEntries(SLIDERS.map((s) => [s.key, 3])), shown = [];
    const guess = !t || this.off || finds.active || !(path || handed || wordCount(t) >= MIN_WORDS) ? {} : guessTune(ownWords(own ?? handed?.own ?? t, this.paste));
    for (const s of SLIDERS) {
      const k = s.key, mine = t && !this.off && !finds.active ? this.adjusted[k] : 0;
      if (starter.touched[k] && !path && !ui.simple) { values[k] = starter.tune[k]; continue; }
      if (!GUESSED.includes(k) || !(mine || guess[k]) || saysSlider(t, s.say)) continue;
      values[k] = mine || guess[k].step;
      shown.push({ key: k, step: values[k], why: mine ? '' : guess[k].why });
    }
    return { values, shown };
  }
  /* What Regular and Simple show for the words box. During rounds the box holds a prompt, not your words, so no guess. */
  now = $derived(ui.round ? { values: this.#kept(this.settled), shown: [] } : this.plan(this.box));

  /* A settled set, plus any slider you moved since. */
  #kept(from) {
    const values = { ...(from || this.plan('').values) };
    if (!ui.simple) SLIDERS.forEach((s) => { if (starter.touched[s.key]) values[s.key] = starter.tune[s.key]; });
    return values;
  }

  adjust(key, v) { this.adjusted[key] = Number(v); }
  notThisTime() { this.off = true; this.adjusted = {}; }
  /* Reset to middle, in Options: the middle on purpose, so the guess stays out too. */
  reset() { const { values } = this.now; SLIDERS.forEach((s) => { if (values[s.key] !== 3) starter.move(s.key, 3); }); }

  /* Once per build, at submit. Everything after reads this set: Try again, Rework, your style. */
  settle(raw) {
    if (ui.simple) starter.dropMoved();   /* those sliders were hidden, so they were for some other prompt */
    const { values, shown } = this.plan(raw);
    this.guessed = starter.linesFor(Object.fromEntries(shown.map((s) => [s.key, s.step]))).map((t) => t.line);
    return (this.settled = values);
  }
  /* Rework: the same set as the round it starts from, plus any slider you moved since. */
  again(from) { return (this.settled = this.#kept(from)); }
  /* Guide me and Cards, at their Build tap: Regular's sliders stay behind, and the guess they showed goes along. */
  handOver(text, own = null) { starter.dropMoved(); this.#handed = { text: String(text).trim(), own }; }

  /* A different note in Guide me or Cards. */
  renew() { this.off = false; this.adjusted = {}; }
  /* ↻ New prompt: everything back to the middle. snap and restore are its Undo. */
  fresh() { this.renew(); this.settled = null; this.#handed = null; this.paste = ''; starter.dropMoved(); }
  snap() { return { off: this.off, adjusted: copy(this.adjusted), settled: this.settled, handed: this.#handed, paste: this.paste, tune: copy(starter.tune), touched: copy(starter.touched) }; }
  restore(s) {
    this.off = s.off; this.adjusted = copy(s.adjusted); this.settled = s.settled; this.#handed = s.handed; this.paste = s.paste;
    starter.tune = copy(s.tune); starter.touched = copy(s.touched);
  }
}
export const tune = new Tune();
