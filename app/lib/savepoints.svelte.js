/* 💾 Save points (AGT-125): the state. The rules are in lib/savepoints.js.
   A save point has the shape of a My context piece (id, title, text, at) with point: true, an icon and its version before, but it
   lives in its own list under its own key, stp-savepoints. Never stp-context: that key being there means Save in this browser is
   on (context.svelte.js, readKeep), so one save point would start saving every other piece too. Turning that switch off leaves
   save points alone. Making one is the tap that says keep it.
   One is on only after Continue, and New prompt turns it off. That's kept in this tab, so a reload mid-thought doesn't lose it. */
import { parsePoints, newest, use, quiet, seen, tidyPoint, writeText, readText, MAX, LIMIT, TITLE_MAX, iconId } from './savepoints.js';
import { swapSecrets } from './grab.js';
import { trail } from './trail.js';

const KEY = 'stp-savepoints', ON = 'stp-point-on', SEND = 'stp-point-send';
const read = () => { try { return parsePoints(localStorage.getItem(KEY)); } catch (e) { return []; } };
const newId = () => 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

class Points {
  list = $state.raw(read());
  on = $state('');                 // the id that's turned on
  send = $state(true);             // Send the whole save point too
  card = $state.raw(null);         // under the prompt on screen: { state, id, n, note, cut }, set by app.js
  result = $state('');             // the save point this prompt was built with
  canMake = $state(false);         // the prompt on screen came from words typed in Regular
  sheet = $state('');              // '' | one | all | edit | icon | drop
  at = $state('');                 // which one the sheet shows
  whole = $state(false);           // See everything
  waking = $state.raw([]);         // ids with a heads-up this visit
  left = $state.raw([]);           // the ones that went this visit, for Undo
  lost = $state(false);            // the browser wouldn't save it
  make = () => {};                 // set by app.js: make one from the prompt on screen
  redo = () => {};                 // set by app.js: try a missed update again
  swept = false;

  sorted = $derived(newest(this.list));
  active = $derived(this.list.find((p) => p.id === this.on) || null);
  cur = $derived(this.list.find((p) => p.id === this.at) || null);
  sending = $derived(this.list.find((p) => p.id === this.result) || null);
  full = $derived(this.list.length >= MAX);

  constructor() {
    try { this.on = sessionStorage.getItem(ON) || ''; this.send = localStorage.getItem(SEND) !== '0'; } catch (e) {}
    if (this.on && !this.list.some((p) => p.id === this.on)) this.on = '';
    /* Another tab changed them: take its list, so the two never write over each other. (Staging puts a word in front of the key.) */
    if (typeof window !== 'undefined') window.addEventListener('storage', (e) => { if (e.key === null || e.key.endsWith(KEY)) this.list = read(); });
  }
  get(id) { return this.list.find((p) => p.id === id) || null; }
  save(list) {
    this.list = list;
    try { if (list.length) localStorage.setItem(KEY, JSON.stringify(list)); else localStorage.removeItem(KEY); this.lost = false; } catch (e) { this.lost = true; }
    if (this.on && !this.get(this.on)) this.turnOff();
  }
  put(id, change) { this.save(this.list.map((p) => (p.id === id ? change(p) : p))); }

  /* Everything that lands here has been through the Secret spotter. */
  add({ title, text, icon }) {
    const now = Date.now(), p = tidyPoint({ id: newId(), title: swapSecrets(title), text: swapSecrets(text), icon, made: now, at: now, used: now, n: 0 });
    if (!p) return '';
    this.save([p, ...this.list]);
    trail.used('sp-made');
    return p.id;
  }
  /* A prompt updated it: the version before stays, one step back. */
  update(id, text) {
    const now = Date.now();
    this.put(id, (p) => use({ ...p, text: swapSecrets(text), at: now, n: p.n + 1, before: { text: p.text, at: p.at, n: p.n } }, now));
  }
  undoUpdate(id) { this.put(id, (p) => { if (!p.before) return p; const q = { ...p, ...p.before }; delete q.before; return q; }); }
  /* Your own edit. Returns what the Secret spotter did, or a reason it can't be saved. */
  edit(id, title, text) {
    const safe = swapSecrets(text), body = writeText(readText(safe)), name = swapSecrets(title).replace(/\s+/g, ' ').trim().slice(0, TITLE_MAX);
    if (!body) return 'empty';
    if (body.length > LIMIT) return 'long';
    const now = Date.now();
    this.put(id, (p) => { const q = use({ ...p, title: name || p.title, text: body, at: now }, now); delete q.before; return q; });
    return safe !== text ? 'secret' : '';
  }
  setIcon(id, icon) { const now = Date.now(); this.put(id, (p) => use({ ...p, icon: iconId(icon) }, now)); }

  turnOn(id) {
    if (!this.get(id)) return;
    this.on = id;
    try { sessionStorage.setItem(ON, id); } catch (e) {}
    this.put(id, (p) => use(p));
    this.wake(id);
    trail.used('sp-cont');
  }
  turnOff() { this.on = ''; try { sessionStorage.removeItem(ON); } catch (e) {} }
  turnBack(id) { if (id && this.get(id)) { this.on = id; try { sessionStorage.setItem(ON, id); } catch (e) {} } }   /* Undo of New prompt */

  /* Gone, and how to put it back. */
  remove(id) {
    const index = this.list.findIndex((p) => p.id === id);
    if (index < 0) return null;
    const gone = { point: this.list[index], index, on: this.on === id };
    this.save(this.list.filter((p) => p.id !== id));
    this.wake(id);
    return gone;
  }
  restore(gone) {
    if (!gone || this.get(gone.point.id)) return;
    const l = [...this.list];
    l.splice(Math.min(gone.index, l.length), 0, use(gone.point));
    this.save(l);
    if (gone.on) this.turnBack(gone.point.id);
  }
  setSend(on) { this.send = !!on; try { if (on) localStorage.removeItem(SEND); else localStorage.setItem(SEND, '0'); } catch (e) {} }

  /* ---- going quiet ---- */
  wake(id) { this.waking = this.waking.filter((x) => x !== id); }
  /* The first screen is really in view: whatever ran out of time goes now, and the 14 days start for what's shown. Once a visit. */
  look(now = Date.now()) {
    if (this.swept) return;
    this.swept = true;
    const state = (p) => quiet(p, now, p.id === this.on).state;
    const out = this.list.filter((p) => state(p) === 'gone'), due = this.list.filter((p) => state(p) === 'due').map((p) => p.id);
    if (!out.length && !due.length) return;
    this.left = out; this.waking = due;
    if (out.length) trail.used('sp-gone');
    this.save(this.list.filter((p) => !out.includes(p)).map((p) => (due.includes(p.id) ? seen(p, now) : p)));
  }
  keep(id) { this.put(id, (p) => use(p)); this.wake(id); trail.used('sp-kept'); }
  /* Undo on "went quiet": they all come back with a fresh 30 days. */
  bringBack() { const l = this.left; this.left = []; this.save([...this.list, ...l.filter((p) => !this.get(p.id)).map((p) => use(p))]); }

  show(id, sheet = 'one') { this.at = id; this.whole = false; this.sheet = sheet; }
  close() { this.sheet = ''; }
}
export const points = new Points();
