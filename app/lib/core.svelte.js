/* Your core (#125 Build 2): 🧬 Your style, the tap chips in ⚙️ Options, Fine-tune, under the sliders, for everyone.
   Style only, and it shapes every prompt (never tacked onto the end). Starts empty, saves by itself, on
   this browser only (localStorage). Facts about you live in one list, Tailored to you (memory.svelte.js).
   old: facts from a core made before Build 2, each waiting for a Keep or a Toss. They go into no prompt
   while they wait.

   This file also holds the dev tools switch, View as and the writer picker. */
import { DEV_OK } from './channel.js';
import { sameFact } from './relevance.js';
import { tune } from './tune.svelte.js';
import { memory, MAX_FACTS, MAX_LEN } from './memory.svelte.js';
import { pick, tidyPicks, clashes, styleText, isOld, fromOld, MAX_OWN, MAX_OWN_LEN } from './style.js';
const KEY = 'stp-core';
/* "Show my dev tools" (More options): Improve this app, Write with and the rest only show when it's on.
   Off by default; turns itself on for a phone that made a core while Your core was a dev tool. */
const DEV_KEY = 'stp-dev';
/* Writer (#53, v2.1.40, dev tools only): who writes the full prompt. 'flash' is the default for
   everyone; 'cloud', 'gpt' (ChatGPT), and 'device' hand the Flash write to the STP Flash Backup shortcut (Apple's
   Use Model). A setting, never your words. */
const WRITER_KEY = 'stp-writer';

function read() { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } }
function write(v) { try { if (v) localStorage.setItem(KEY, JSON.stringify(v)); else localStorage.removeItem(KEY); } catch (e) {} }

class Core {
  picks = $state([]);      // chip ids, see style.js
  own = $state([]);        // Add your own lines
  old = $state([]);        // [{ t, never? }]: facts from the old core, waiting for Keep or Toss
  on = $state(true);       // the Use my style switch
  #dev = $state(false);    // the real "Show my dev tools" switch (saved as stp-dev)
  /* 👀 View as (AGT-292, 12/16, staging only): 'dev' or 'user'. Memory only, so a reload is back to Dev;
     never saved, never touches stp-dev. In 'user' every dev check below reads off. */
  viewAs = $state('dev');
  writer = $state('flash'); // dev tools: 'flash' | 'cloud' | 'gpt' | 'device' (the Shortcut stand-in, #53)

  /* The one helper every dev check reads: dev tools on AND not viewing as a normal user. */
  get dev() { return this.#dev && this.viewAs !== 'user'; }
  set dev(v) { this.#dev = !!v; if (v) this.viewAs = 'dev'; }
  /* The real switch, for the View as pill itself (it shows while dev tools are on, in either view). */
  get realDev() { return this.#dev; }
  get asUser() { return DEV_OK && this.#dev && this.viewAs === 'user'; }
  setViewAs(v) {
    if (!DEV_OK || !this.#dev) { this.viewAs = 'dev'; return; }
    this.viewAs = v === 'user' ? 'user' : 'dev';
    try { window.dispatchEvent(new CustomEvent('stp-viewas')); } catch (e) {}
  }

  has = $derived(!!(this.picks.length || this.own.length));
  active = $derived(this.on && this.has);   // does the style go into prompts right now
  clash = $derived(clashes(this.picks, tune.now.values));   // chips sitting out because a slider says otherwise
  style = $derived(styleText(this.picks, this.own, tune.settled || tune.now.values));   // a build reads the set it settled on

  constructor() {
    const v = read(), made = isOld(v);
    if (v && typeof v === 'object') {
      const c = made ? fromOld(v) : v;
      this.picks = tidyPicks(c.picks);
      this.own = (Array.isArray(c.own) ? c.own : []).filter((l) => typeof l === 'string' && l.trim());
      this.old = (Array.isArray(c.old) ? c.old : []).filter((o) => o && typeof o.t === 'string' && o.t.trim());
      this.on = v.on !== false;
      if (made) this.save();
    }
    let d = null;
    try { d = localStorage.getItem(DEV_KEY); } catch (e) {}
    this.#dev = DEV_OK && (d === '1' || (d === null && made));   /* live: never (AGT-251) */
    if (DEV_OK && d === null && made) this.saveDev();
    try { const w = localStorage.getItem(WRITER_KEY); if (w === 'cloud' || w === 'gpt' || w === 'device') this.writer = w;   /* a saved 'pro' (Cloud Pro, removed) goes back to Flash */ } catch (e) {}
  }

  setWriter(w) {
    this.writer = w === 'cloud' || w === 'gpt' || w === 'device' ? w : 'flash';
    try { if (this.writer === 'flash') localStorage.removeItem(WRITER_KEY); else localStorage.setItem(WRITER_KEY, this.writer); } catch (e) {}
  }

  save() {
    write(this.has || this.old.length ? { picks: this.picks, own: this.own, on: this.on, ...(this.old.length ? { old: this.old } : {}) } : null);
  }
  toggle(id) { this.picks = pick(this.picks, id); if (!this.has) this.on = true; this.save(); }
  /* '' when it went in, else why not. Facts are the caller's to sort out (relevance.js isStyle). */
  addOwn(line) {
    const l = String(line || '').replace(/\s+/g, ' ').trim().slice(0, MAX_OWN_LEN);
    if (!l) return 'empty';
    if (this.own.some((o) => sameFact(o, l))) return 'same';
    if (this.own.length >= MAX_OWN) return 'full';
    this.own = [...this.own, l]; this.save();
    return '';
  }
  removeOwn(l) { this.own = this.own.filter((o) => o !== l); if (!this.has) this.on = true; this.save(); }
  /* Clears the style. Old facts still waiting stay put: those only go with their own tap. */
  clear() { this.picks = []; this.own = []; this.on = true; this.save(); }

  /* Keep: the fact joins Tailored to you, "Never use this one" and all. '' when it moved, else why it
     stayed: a full list would push an older fact out, and a long one would be cut short. */
  keepOld(o) {
    if (o.t.length > MAX_LEN) return 'long';
    if (!memory.has(o.t)) {
      if (memory.facts.length >= MAX_FACTS) return 'full';
      memory.add(o.t);
    }
    if (o.never) memory.neverUse(o.t);
    this.tossOld(o);
    return '';
  }
  tossOld(o) { this.old = this.old.filter((x) => !sameFact(x.t, o.t)); this.save(); }

  /* What goes into every prompt ("" when off or nothing is set). */
  get background() { return this.active ? this.style : ''; }

  saveDev() { if (!DEV_OK) { this.#dev = false; return; } try { if (this.#dev) localStorage.setItem(DEV_KEY, '1'); else localStorage.setItem(DEV_KEY, '0'); } catch (e) {} }
}

export const core = new Core();
