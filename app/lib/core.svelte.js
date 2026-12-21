/* Your core: who you are (USER), how the AI should act (SOUL), and the AI's
   role (IDENTITY). When "Use my core" is on, its STYLE lines shape every prompt.
   Its FACTS about you go in only when the Read step says this prompt needs them
   (#125, relevance.js). It is never tacked onto the end of the finished prompt.

   DEVELOPMENT ONLY: saved in this browser (localStorage) while the app is being
   shaped, like run stats. To remove later, delete this file, CoreEditor.svelte,
   CoreToggle.svelte, and the lines in app.js marked "core". */
import { DEV_OK } from './channel.js';
import { sortCore, sameFact } from './relevance.js';
const KEY = 'stp-core';
/* "Show my dev tools" (More options): Your core and Improve this app only show
   when it's on. Off by default; turns itself on for a phone that already has a core. */
const DEV_KEY = 'stp-dev';
/* Writer (#53, v2.1.40, dev tools only): who writes the full prompt. 'flash' is the default for
   everyone; 'cloud', 'gpt' (ChatGPT), and 'device' hand the Flash write to the STP Flash Backup shortcut (Apple's
   Use Model). A setting, never your words. */
const WRITER_KEY = 'stp-writer';
const OLD_ASK = 'Ask before assuming';
const NEW_ASK = 'Ask if something essential is missing';

function read() { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } }
function write(v) { try { if (v) localStorage.setItem(KEY, JSON.stringify(v)); else localStorage.removeItem(KEY); } catch (e) {} }

class Core {
  user = $state('');       // USER.md: role, communication style, values, operating principles
  soul = $state('');       // SOUL.md: voice, tone, behavior rules
  role = $state('');       // IDENTITY.md: the AI's role (Coach, Chief of staff, ...)
  identity = $state('');   // IDENTITY.md: what that role means for you
  on = $state(true);       // the "Use my core" switch
  never = $state([]);      // facts you said Never use this one to (#125); still in your core, never in a prompt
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

  has = $derived(!!(this.user.trim() || this.soul.trim() || this.role || this.identity.trim()));
  active = $derived(this.dev && this.on && this.has);   // is the core added to prompts right now

  /* Style and facts, sorted (#125). style: what shapes every prompt. facts: only the ones a prompt needs. */
  sorted = $derived(sortCore({ user: this.user, soul: this.soul, role: this.role, identity: this.identity }));
  style = $derived(this.sorted.style);
  facts = $derived(this.sorted.facts);
  usableFacts = $derived(this.facts.filter((f) => !this.never.some((n) => sameFact(n, f))));
  blocked = $derived(this.facts.filter((f) => this.never.some((n) => sameFact(n, f))));
  neverUse(t) { if (!this.facts.some((f) => sameFact(f, t)) || this.never.some((n) => sameFact(n, t))) return; this.never = [...this.never, t]; this.save(); }
  allow(t) { this.never = this.never.filter((n) => !sameFact(n, t)); this.save(); }

  constructor() {
    const v = read();
    if (v) { this.user = v.user || ''; this.soul = v.soul || ''; this.role = v.role || ''; this.identity = v.identity || ''; this.on = v.on !== false; this.never = Array.isArray(v.never) ? v.never.filter((n) => typeof n === 'string') : []; }
    /* "Ask before assuming" clashed with every prompt's "start right away" ending. */
    if (this.soul.includes(OLD_ASK)) { this.soul = this.soul.split(OLD_ASK).join(NEW_ASK); this.save(); }
    let d = null;
    try { d = localStorage.getItem(DEV_KEY); } catch (e) {}
    this.#dev = DEV_OK && (d === '1' || (d === null && !!v));   /* live: never (AGT-251) */
    if (DEV_OK && d === null && v) this.saveDev();
    try { const w = localStorage.getItem(WRITER_KEY); if (w === 'cloud' || w === 'gpt' || w === 'device') this.writer = w;   /* a saved 'pro' (Cloud Pro, removed) goes back to Flash */ } catch (e) {}
  }

  setWriter(w) {
    this.writer = w === 'cloud' || w === 'gpt' || w === 'device' ? w : 'flash';
    try { if (this.writer === 'flash') localStorage.removeItem(WRITER_KEY); else localStorage.setItem(WRITER_KEY, this.writer); } catch (e) {}
  }

  save() {
    write(this.has ? { user: this.user, soul: this.soul, role: this.role, identity: this.identity, on: this.on, ...(this.never.length ? { never: this.never } : {}) } : null);
  }

  clear() {
    this.user = this.soul = this.role = this.identity = '';
    this.on = true;
    this.never = [];
    write(null);
  }

  /* Premade lines toggle: tap to add, tap again to remove. */
  hasLine(field, line) {
    return this[field].split('\n').some((l) => l.replace(/^-\s*/, '').trim() === line);
  }
  toggle(field, line) {
    const lines = this[field].split('\n');
    if (this.hasLine(field, line)) {
      this[field] = lines.filter((l) => l.replace(/^-\s*/, '').trim() !== line).join('\n').replace(/^\n+|\n+$/g, '');
    } else {
      const cur = this[field].trim();
      this[field] = (cur ? cur + '\n' : '') + '- ' + line;
    }
    this.save();
  }

  /* What the core adds to every prompt when it's on: style only ("" when off or no style). */
  get background() { return this.active ? this.style : ''; }

  saveDev() { if (!DEV_OK) { this.#dev = false; return; } try { if (this.#dev) localStorage.setItem(DEV_KEY, '1'); else localStorage.setItem(DEV_KEY, '0'); } catch (e) {} }
}

export const core = new Core();

/* Premade options, so you can tap instead of type. */
export const CORE_OPTIONS = {
  user: [
    { group: 'Who I am', items: ['Student', 'Working full time', 'Working part time', 'Small business owner', 'Changing careers', 'Parent', 'Creator'] },
    { group: 'How I like answers', items: ['Short and direct', 'Visual: tables and lists', 'Step by step', 'Casual, like a friend', 'Explain the why'] },
    { group: 'What I value', items: ['Progress over perfection', 'Keep it simple', 'Learn by doing', 'Save money where I can', 'Protect my time'] }
  ],
  soul: [
    { group: 'Voice and behavior', items: ['Be direct', 'Challenge me, with care', 'No hedging or filler', 'Ask if something essential is missing', 'Give one clear recommendation', 'Use plain words, no jargon', 'Keep me accountable', 'Celebrate wins briefly'] }
  ],
  roles: ['Coach', 'Chief of staff', 'Accountability partner', 'Tutor', 'Thinking partner', 'Expert advisor']
};
