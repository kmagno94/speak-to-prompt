/* 🗂️ Pal's Pocket, live state (#121). The rules are in pocket.js; this keeps them in localStorage
   (stp-pocket, every read and write in try/catch) and wires them to the page:
   - off by default: no stp-pocket key means off, and nothing is saved anywhere;
   - storage blocked (private mode, or the browser says no): the switch says this browser can't keep
     things and stays off;
   - while on, every finished prompt is kept (stp:ready, the same moment the draft safety net uses);
   - the 🔗 #pocket=words drop-in link saves a thought (Got it 📌), and the address is cleared right
     after reading. Pocket off: the words go in the box with a turn-on nudge.
   Turning it on also asks the browser to keep this site's storage (#87's persist()). */
import { POCKET_KEY, LAST_KEY, parsePocket, parseLast, addLast, empty, count, addThought, editThought, editText, keepPrompt, touch, toss, putBack, thoughtText, dropWords, PIECE_MAX, MAX_THOUGHTS, MAX_PROMPTS, MAX_LAST } from './pocket.js';
import { persistStorage } from './homecard.svelte.js';
import { titleWords } from './notetitle.js';
import { myNote } from './note.svelte.js';
import { undo } from './undo.svelte.js';

function canStore() {
  try { const k = 'stp-pocket-try'; localStorage.setItem(k, '1'); localStorage.removeItem(k); return true; } catch (e) { return false; }
}

const STARTER = 'plan a birthday dinner for 6, one vegetarian, and not pizza again';

class Pocket {
  data = $state(null);       // the Pocket, or null when it's off
  last = $state(null);       // 🕒 the last 3 prompts, or null when that switch is off (it starts off)
  blocked = $state(false);   // this browser can't keep things
  open = $state(false);      // the sheet
  lasts = $state(false);     // the sheet shows only the last 3 (My last prompts, in Simple and Cards)
  addTo = $state('');        // Add to it: the thought the next Save for later adds to
  toast = $state('');        // a short line by the 🗂️ chip (Got it 📌, Pocket's full)
  nudge = $state('');        // drop-in words that went in the box with the Pocket off
  bad = $state(false);       // that line says something went wrong: it stays until you close it
  focus = $state('');        // 'heads' scrolls the sheet to the heads-up
  hint = '';                 // Guide me names its own builds (its box holds a composed request)
  #hint = '';
  #lastId = '';              // this build's place in the last 3
  #reuse = false;
  #toastT = 0;
  #words = '';
  /* v2.1.176: prompts are kept only when you tap 📌 Keep in Pocket, except one built from a Pocket thought (Build it),
     which you already chose to save. current is the prompt on screen (set a tick after each stp:ready). */
  current = $state('');
  keptFor = $state('');
  /* v2.1.179: 📌 Keep in Pocket with the Pocket off opens it to turn on; turning on then keeps that prompt. */
  keepAsk = $state(false);
  #buildPending = false;
  #fromThought = false;

  get on() { return !!this.data; }
  get n() { return count(this.data); }
  get full() { return !!this.data && this.data.thoughts.length >= MAX_THOUGHTS; }

  load() {
    let raw = null, last = null;
    try { raw = localStorage.getItem(POCKET_KEY); last = localStorage.getItem(LAST_KEY); } catch (e) { this.blocked = true; }
    this.last = parseLast(last);
    this.data = parsePocket(raw);
    if (!this.data && !canStore()) this.blocked = true;
  }
  #save(next) {
    try { localStorage.setItem(POCKET_KEY, JSON.stringify(next)); this.data = next; return true; }
    catch (e) { this.say("Couldn't save to this browser. Copy your words instead.", 0); return false; }
  }
  /* ms 0: something went wrong, so it waits for its ✕ (AGT-305: an error never leaves by itself). */
  say(text, ms = 4000) {
    clearTimeout(this.#toastT);
    if (text) undo.drop();   /* one toast at a time */
    this.toast = text; this.bad = !!text && !ms;
    if (text && ms) this.#toastT = setTimeout(() => { this.toast = ''; }, ms);
  }

  turnOn() {
    if (this.data) return true;
    if (!canStore()) { this.blocked = true; return false; }
    if (!this.#save(empty())) return false;
    persistStorage();
    /* Turned on from a drop-in nudge: those words are still in the box, so they go in the Pocket now. */
    const box = document.getElementById('thoughts');
    if (this.nudge && box && box.value.trim() === this.nudge.trim()) { this.saveThought(box.value, { quiet: true }); clearBox(box); }
    this.nudge = '';
    if (this.keepAsk) {
      this.keepAsk = false;
      if (this.current && this.#keep() === true) this.say('📌 Pocket is on, and this prompt is kept with its note.', 5000);
    }
    return true;
  }
  turnOff() {
    try { localStorage.removeItem(POCKET_KEY); } catch (e) {}
    this.data = null; this.addTo = '';
    undo.drop('pocket');
  }

  /* 🕒 Keep my last 3 prompts: one switch, shown in four places (LastSwitch.svelte). Off deletes them. */
  keepLast(on) {
    if (on === !!this.last) return;
    if (!on) { try { localStorage.removeItem(LAST_KEY); } catch (e) {} this.last = null; return; }
    if (canStore() && this.#saveLast({ on: true, prompts: [] })) persistStorage(); else this.blocked = true;
  }
  #saveLast(next) { try { localStorage.setItem(LAST_KEY, JSON.stringify(next)); this.last = next; return true; } catch (e) { return false; } }
  /* A prompt just finished, on any path (stp-ready). A stronger rewrite of the same build takes its place; one you opened again
     isn't a new one. better: the prompt on screen was improved in place (stp-better), so its kept copy is too. */
  finished(better = false) {
    if (!this.last || this.#reuse || (better && !this.#lastId)) return;
    const out = document.getElementById('output')?.value || '';
    const r = addLast(this.last, { prompt: out, title: this.#title(out), note: this.#note() }, this.#lastId);
    if (r.id && this.#saveLast(r.last)) this.#lastId = r.id;
  }
  /* My last prompts, on the first screen of Simple and Cards, where the Pocket's own door is hidden. */
  showLasts() { this.lasts = true; this.open = true; }
  tossLast(id) {
    const at = this.last ? this.last.prompts.findIndex((p) => p.id === id) : -1;
    if (at < 0) return;
    const was = this.last.prompts[at];
    if (this.#saveLast({ on: true, prompts: this.last.prompts.filter((p) => p.id !== id) })) this.#offer('Prompt tossed. Pal can fetch it.', () => { if (this.last) this.#saveLast({ on: true, prompts: putBack(this.last.prompts, was, at, MAX_LAST) }); });
  }
  /* ↩ The Undo toast (AGT-305), shown in the sheet while it's open. */
  #offer(text, back) { if (!this.bad) this.say(''); undo.offer({ kind: 'pocket', text, undo: back }); }
  /* A built thought's pieces start with their time, "(Wed, Dec 16, 9:05 AM) ...": name it from the words, not the day. */
  #title(out) {
    return document.querySelector('#chatName:not([hidden]) b')?.textContent || this.#hint || titleWords(this.#words.replace(/^\([^)\n]*\d:\d\d [AP]M\) /gm, '')) || titleWords(out) || 'Prompt';
  }
  /* v2.1.175: the same 📝 note the finished prompt shows; just the words when there's no note yet. */
  #note() { return myNote.parts ? $state.snapshot(myNote.parts) : this.#words; }

  /* 📌 Save for later (or Add to it, when one is picked). Returns true when kept. */
  saveThought(words, { quiet = false } = {}) {
    if (!this.data) return false;
    const r = this.addTo ? editThought(this.data, this.addTo, words) : addThought(this.data, words);
    if (!r.ok) {
      if (r.why === 'full') this.say("Pocket's thoughts are full (10). Build or toss one first.", 0);
      else if (r.why === 'long') this.say('That\'s more than the Pocket holds (' + PIECE_MAX.toLocaleString('en-US') + ' characters).', 0);
      else if (r.why === 'gone') { this.addTo = ''; this.say('That thought is gone. Tap 📌 Save for later to start a new one.', 0); }
      return false;
    }
    const added = !!this.addTo;
    if (!this.#save(r.pk)) return false;
    this.addTo = '';
    if (!quiet || r.secret) this.say((added ? 'Saved 📌' : 'Got it 📌') + (r.secret ? ' Pal left out ' + r.secret + '.' : ''), r.secret ? 6000 : 3000);
    return true;
  }

  /* Build it: the words go in the box, the thought leaves the Pocket, and the build starts.
     The finished prompt lands on the prompts side by itself (keepFinished): you chose to save this one already. */
  build(id) {
    const t = this.data && this.data.thoughts.find((x) => x.id === id);
    const box = document.getElementById('thoughts');
    if (!t || !box) return;
    const text = thoughtText(t);
    this.#save(toss(this.data, 'thought', id));
    if (this.addTo === id) this.addTo = '';
    this.open = false;
    this.#buildPending = true;
    setBox(box, text);
    setTimeout(() => {
      const go = document.getElementById('build');
      const form = document.getElementById('form');
      if (go && !go.hidden && !go.disabled) go.click(); else if (form && form.requestSubmit) form.requestSubmit();
    }, 60);
  }
  /* 📌 Add to it. v2.1.177 (Test lab 12/18): the sheet closes, the box comes to the middle of the screen and takes focus
     inside the same tap (so iPhone raises the keyboard), and a toast says what to do next.
     v2.1.180 (Kevin 12/18): the thought's words go back in the box to change or keep typing; 📌 Save to Pocket then
     updates that same thought (one thought, one piece). Words already in the box stay, under the thought's. */
  startAdd(id) {
    const t = this.data && this.data.thoughts.find((x) => x.id === id);
    if (!t) return;
    this.addTo = id; this.open = false;
    const box = document.getElementById('thoughts');
    if (box) {
      /* Words you were typing stay, under the thought's. On a finished prompt the box still holds what was just built,
         so the thought takes its place instead. */
      const mine = editText(t), card = document.getElementById('result');
      const built = !!card && !card.hidden && !!this.current;
      const had = built ? '' : box.value.trim();
      setBox(box, !had || had === mine.trim() ? mine : mine + '\n\n' + had);
      box.scrollIntoView({ block: 'center' });
      try { box.focus({ preventScroll: true }); } catch (e) { box.focus(); }
      try { box.setSelectionRange(box.value.length, box.value.length); } catch (e) {}
    }
    const name = t.parts[0].text.replace(/\s+/g, ' ').trim().split(' ').slice(0, 4).join(' ').replace(/[,.;:!?]+$/, '');
    this.say('✏️ “' + name + '” is back in the box. Change it or keep typing, then tap 📌 Save to Pocket.', 6000);
  }
  /* Write my prompt while a Pocket thought is in the box: same as ✨ Build it (it leaves the thoughts, and the
     prompt is kept by itself). */
  buildingEdit() {
    if (!this.data || !this.addTo) return;
    const box = document.getElementById('thoughts');
    if (!box || !box.value.trim()) return;
    this.#save(toss(this.data, 'thought', this.addTo));
    this.addTo = '';
    this.#buildPending = true;
  }
  touch(kind, id) { if (this.data) this.#save(touch(this.data, kind, id)); }
  toss(kind, id) {
    const list = kind === 'thought' ? 'thoughts' : 'prompts', at = this.data ? this.data[list].findIndex((x) => x.id === id) : -1;
    if (at < 0) return;
    const was = this.data[list][at], editing = kind === 'thought' && this.addTo === id;
    if (!this.#save(toss(this.data, kind, id))) return;
    if (editing) this.addTo = '';
    this.#offer((kind === 'thought' ? 'Thought' : 'Prompt') + ' tossed. Pal can fetch it.', () => {
      if (this.data && this.#save({ ...this.data, [list]: putBack(this.data[list], was, at, kind === 'thought' ? MAX_THOUGHTS : MAX_PROMPTS) }) && editing) this.addTo = id;
    });
  }
  /* An empty Pocket's starter (EmptyPal): one real thought to build, change or toss. */
  starter() { if (this.data) { const r = addThought(this.data, STARTER); if (r.ok) this.#save(r.pk); } }

  /* Use again: the prompt comes back as the result (app.js shows it, no build, nothing counted). */
  useAgain(id) {
    const mine = this.data?.prompts.find((x) => x.id === id), p = mine || this.last?.prompts.find((x) => x.id === id);
    if (!p) return;
    if (mine) this.touch('prompt', id);   /* one of the last 3 stays where it is, no copy made */
    this.open = this.lasts = false;
    this.#fromThought = false;
    this.#lastId = this.#hint = ''; this.#reuse = true;
    undo.drop();   /* before app.js takes its own snapshot */
    window.dispatchEvent(new CustomEvent('jp:pocket-use', { detail: { prompt: p.prompt, title: p.title, note: p.note } }));
    this.#reuse = false;
  }

  /* A tick after stp:ready, once the prompt is on the card: note what's on screen, and keep it only when it was
     built from a Pocket thought. Anything else waits for 📌 Keep in Pocket (keepNow). */
  keepFinished() {
    const out = document.getElementById('output'), card = document.getElementById('result');
    const ok = out && out.value.trim() && !(card && (card.hidden || card.classList.contains('cooking')));
    this.current = ok ? out.value : '';
    this.keepAsk = false;
    if (ok && this.#fromThought) this.#keep();
  }
  /* 📌 Keep in Pocket with the Pocket off: open it at Turn on Pocket, and keep this prompt once it's on. */
  keepOrAsk() {
    if (this.data) return this.keepNow();
    this.keepAsk = true; this.open = true;
    return false;
  }
  /* 📌 Keep in Pocket under a finished prompt. */
  keepNow() {
    if (!this.data || !this.current) return false;
    const done = this.#keep();
    if (done === true) this.say('📌 Kept in your Pocket, with its note.', 4000);
    return done;
  }
  #keep() {
    if (!this.data) return false;
    const out = document.getElementById('output');
    if (!out || !out.value.trim()) return false;
    const r = keepPrompt(this.data, { prompt: out.value, title: this.#title(out.value), note: this.#note() });
    if (r.why === 'long') { this.say("This prompt is too long for the Pocket (over 6,000 characters). Copy it instead.", 0); return false; }
    if (!r.kept || !this.#save(r.pk)) return false;
    this.keptFor = out.value;
    if (r.dropped) { this.say("Pocket's full, oldest one goes: " + (r.dropped.title || 'a kept prompt'), 7000); return 'dropped'; }
    return true;
  }
  /* Is the prompt on screen in the Pocket already? */
  get keptNow() { return !!this.current && !!this.data && (this.keptFor === this.current || this.data.prompts.some((p) => p.prompt === this.current)); }
  rememberWords(w) { this.#lastId = ''; this.#hint = this.hint; this.hint = ''; this.#words = String(w || ''); this.#fromThought = this.#buildPending; this.#buildPending = false; }

  /* 🔗 Drop-in link (round 5). The hash is cleared right after reading, Pocket on or off. */
  dropIn() {
    const words = dropWords(location.hash);
    if (words === null) return;
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
    if (this.data) {
      const before = this.addTo;
      this.addTo = '';
      this.saveThought(words);
      this.addTo = before;
      return;
    }
    const box = document.getElementById('thoughts');
    if (!box) return;
    setBox(box, box.value.trim() ? box.value.replace(/\s+$/, '') + '\n' + words : words);
    this.nudge = box.value;
  }
}

function setBox(box, text) {
  box.value = text;
  box.dispatchEvent(new Event('stp:changed'));
  box.dispatchEvent(new Event('input', { bubbles: true }));
}
function clearBox(box) { setBox(box, ''); }

export const pocket = new Pocket();

/* App.svelte calls this once mounted. Returns the clean-up. */
export function watchPocket() {
  pocket.load();
  const form = document.getElementById('form');
  const box = document.getElementById('thoughts');
  const onBuild = () => { if (box) { pocket.buildingEdit(); pocket.rememberWords(box.value); } };
  const onReady = () => setTimeout(() => pocket.keepFinished(), 0);
  const onHash = () => pocket.dropIn();
  /* Another tab turned it on or off, or changed it. */
  const onStorage = (e) => { if (!e.key || e.key.endsWith(POCKET_KEY) || e.key.endsWith(LAST_KEY)) pocket.load(); };
  form && form.addEventListener('submit', onBuild, true);
  document.addEventListener('stp:ready', onReady);
  const onDone = () => pocket.finished(), onBetter = () => pocket.finished(true);
  window.addEventListener('stp-ready', onDone);
  window.addEventListener('stp-better', onBetter);
  window.addEventListener('hashchange', onHash);
  window.addEventListener('storage', onStorage);
  pocket.dropIn();
  return () => {
    form && form.removeEventListener('submit', onBuild, true);
    document.removeEventListener('stp:ready', onReady);
    window.removeEventListener('stp-ready', onDone);
    window.removeEventListener('stp-better', onBetter);
    window.removeEventListener('hashchange', onHash);
    window.removeEventListener('storage', onStorage);
  };
}
