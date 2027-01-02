/* My context: reusable pieces of background (a title and some text each) that you pick
   per prompt, so the AI can refer to them without you retyping them.

   In the main app since v2.1.21 (#4, idea mvxaikmmygq5). The hard rule is that the site never
   saves your words, so saving is opt-in, like Remember my key: pieces live in this tab only
   until you turn on "Save in this browser" (KEEP_KEY), which keeps them in this browser
   (localStorage, stp-context) on this browser only. Turning it off deletes what it saved and
   keeps the pieces for this visit. A phone that already had saved pieces from the dev tools
   days counts as opted in. Picks are per visit and never saved.
   Each piece has a CAP of 3,800 characters: you can type past it (up to MAX_TEXT) so nothing
   gets cut off mid-thought, but the editor and the chip say it's over so you can trim it.
   The picked pieces are never tacked onto the prompt: the writer sees them and works in only
   the facts the request needs, so Copy gives the prompt alone (then the core at the end).
   The one planned exception is a 💾 save point (AGT-125, lib/savepoints.svelte.js): the whole thing goes under the prompt while
   "Send the whole save point too" is ticked. Save points have a list and a key of their own (stp-savepoints), so none of the
   rules here touch them: turning Save in this browser off never deletes one, and making one never turns it on.
   The no-key quick version puts them inside the prompt, before the raw thoughts.
   Budget: picks should stay under BUDGET tokens. Past 100%, a build with a key runs one
   Flash-Lite squeeze (app.js) and keeps the shorter version here in memory only, for these
   exact picks: the saved pieces never change, and a reload or a new pick drops it. */
import { homeCard } from './homecard.svelte.js';
import { freeTitle } from './overlap.js';
import { stampAll } from './grab.js';
import { prints } from './prints.js';   /* Build 4: each piece's fingerprint, kept and deleted along with it */

const KEY = 'stp-context';
const KEEP_KEY = 'stp-context-keep';
const MAX_TITLE = 60;
export const CAP = 3800;      /* characters per piece; past it the editor and chip say so */
const MAX_TEXT = 6000;        /* hard stop, well past the cap, so typing never gets cut off */
export const BUDGET = 1500;   /* tokens; about 4 characters per token */
const HEAD = '---\nMY CONTEXT (background I picked for this request; use it and refer to it by title)';
export const tokensOf = (t) => (t ? Math.ceil((t.length + 2) / 4) : 0);
/* What a block with this body would cost, header included (same count as the chip). */
export const blockTokens = (body) => tokensOf(HEAD + '\n\n' + body);

function read() { try { const v = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; } }
function write(v) {
  try {
    const first = v.length && !localStorage.getItem(KEY);
    if (v.length) localStorage.setItem(KEY, JSON.stringify(v)); else localStorage.removeItem(KEY);
    if (first) homeCard.offer('context');   /* #87: the first saved piece offers the Add to Home Screen card, once */
  } catch (e) {}
}
/* Opted in: the flag, or pieces already saved before saving became opt-in. */
function readKeep() { try { return localStorage.getItem(KEEP_KEY) === '1' || !!localStorage.getItem(KEY); } catch (e) { return false; } }
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

class Context {
  list = $state([]);       // [{ id, title, text, src: 'typed' | 'grab', at }] (stamps since v2.1.129)
  picked = $state([]);     // ids picked for the next prompt (memory only)
  open = $state(false);    // the My context editor
  keep = $state(false);    // Save in this browser (opt-in)

  usable = $derived(this.list.filter((c) => c.text.trim()));
  chosen = $derived(this.usable.filter((c) => this.picked.includes(c.id)));
  active = $derived(this.chosen.length > 0);
  /* Pieces past the 3,800 character cap (ids), for the editor counter and the chips. */
  overCap = $derived(this.list.filter((c) => c.text.trim().length > CAP).map((c) => c.id));

  /* Changes whenever the picks or their words change, so an old squeeze can't be reused. */
  sig = $derived(this.chosen.map((c) => c.id + '\u0001' + c.title.trim() + '\u0001' + c.text.trim()).join('\u0002'));
  /* The picked pieces as written: [Title] then the text, one after another. */
  body = $derived(this.chosen.map((c) => '[' + (c.title.trim() || 'Context') + ']\n' + c.text.trim()).join('\n\n'));
  squeeze = $state(null);   // { sig, text, before, after }, memory only, never saved
  squeezed = $derived(this.squeeze && this.squeeze.sig === this.sig ? this.squeeze : null);
  block = $derived(HEAD + '\n\n' + (this.squeezed ? this.squeezed.text : this.body));

  /* The block without the pieces the Read step skipped (#125). A squeezed version keeps its short text
     when every kept piece is still under its [Title] line; otherwise the pieces go in as written. */
  blockWithout(ids) {
    const kept = this.chosen.filter((c) => !(ids || []).includes(c.id));
    if (kept.length === this.chosen.length) return this.active ? this.block : '';
    if (!kept.length) return '';
    const head = (c) => '[' + (c.title.trim() || 'Context') + ']';
    let parts = kept.map((c) => head(c) + '\n' + c.text.trim());
    if (this.squeezed) {
      const found = {};
      let at = '';
      const heads = this.chosen.map(head);
      this.squeezed.text.split('\n').forEach((l) => { if (heads.includes(l.trim())) { at = l.trim(); found[at] = []; } else if (at) found[at].push(l); });
      const unique = new Set(heads).size === heads.length;
      if (unique && kept.every((c) => found[head(c)] && found[head(c)].join('').trim())) parts = kept.map((c) => head(c) + '\n' + found[head(c)].join('\n').trim());
    }
    return HEAD + '\n\n' + parts.join('\n\n');
  }

  /* Rough size of what picking adds (about 4 characters per token), shown under Build and
     logged in run stats, so you can see what context costs. rawTokens is before any squeeze. */
  rawTokens = $derived(this.active ? blockTokens(this.body) : 0);
  tokens = $derived(this.active ? tokensOf(this.block) : 0);
  pct = $derived(Math.round((this.tokens / BUDGET) * 100));
  over = $derived(this.active && !this.squeezed && this.rawTokens > BUDGET);

  /* Recently used first (v2.1.28): pieces carry a `used` time, stamped when a build starts with
     them picked (never on a tap, so chips don't jump around while you pick). Ordered by that,
     then newest first for pieces never used. Only TOP show until you tap +N more. */
  ordered = $derived(this.usable.map((c, i) => [c, i]).sort((a, b) => (b[0].used || 0) - (a[0].used || 0) || a[1] - b[1]).map((x) => x[0]));
  markUsed() {
    if (!this.chosen.length) return;
    const now = Date.now(), ids = this.picked;
    this.list = this.list.map((c) => (ids.includes(c.id) ? { ...c, used: now } : c));
    this.save();
  }

  /* Stamps (AGT-69, v2.1.129): every piece shows 📥 (grabbed from a chat) or ✏️ (typed) and
     "updated MM/DD". Any save resets the date. Pieces saved before stamps get one on first load. */
  constructor() {
    this.keep = readKeep();
    const { list, changed } = stampAll(this.keep ? read() : []);
    this.list = list;
    if (changed) this.save();
  }

  savePrints() { prints.save(this.usable.map((c) => ({ title: c.title.trim() || 'Context', text: c.text })), this.keep); }
  save() { this.savePrints(); if (this.keep) write(this.list.filter((c) => c.title.trim() || c.text.trim())); }
  /* On: saves what's here now. Off: deletes what it saved; the pieces stay for this visit. */
  setKeep(on) {
    this.keep = !!on;
    try { if (on) localStorage.setItem(KEEP_KEY, '1'); else { localStorage.removeItem(KEEP_KEY); localStorage.removeItem(KEY); } } catch (e) {}
    this.save();
  }

  /* A piece you just added picks itself for this prompt the moment it gets its first words
     (v2.1.38, idea mw9q183odo7y), so writing one doesn't end with hunting for its chip. Once
     only: untick it and it stays unticked. */
  fresh = [];
  add() {
    const c = { id: newId(), title: '', text: '', src: 'typed', at: Date.now() };
    this.list = [c, ...this.list];   /* newest first, so the editor opens on it at the top */
    this.fresh.push(c.id);
    return c.id;
  }
  update(id, field, value) {
    const max = field === 'title' ? MAX_TITLE : MAX_TEXT;
    this.list = this.list.map((c) => (c.id === id ? { ...c, [field]: String(value).slice(0, max), at: Date.now() } : c));
    if (field === 'text' && String(value).trim() && this.fresh.includes(id)) {
      this.fresh = this.fresh.filter((f) => f !== id);
      if (!this.picked.includes(id)) this.picked = [...this.picked, id];
    }
    this.save();
  }
  /* Returns what it took out, so the editor can offer Undo (v2.1.48). */
  remove(id) {
    const index = this.list.findIndex((c) => c.id === id);
    const gone = { piece: this.list[index], index, picked: this.picked.includes(id) };
    this.fresh = this.fresh.filter((f) => f !== id);
    this.list = this.list.filter((c) => c.id !== id);
    this.picked = this.picked.filter((p) => p !== id);
    this.save();
    return gone;
  }
  /* Undo a delete: the piece goes back where it was, picked again if it was picked. */
  restore(gone) {
    if (!gone || !gone.piece || this.list.some((c) => c.id === gone.piece.id)) return;
    const at = Math.max(0, Math.min(gone.index, this.list.length));
    this.list = [...this.list.slice(0, at), gone.piece, ...this.list.slice(at)];
    if (gone.picked && !this.picked.includes(gone.piece.id)) this.picked = [...this.picked, gone.piece.id];
    this.save();
  }
  /* Save as context (#50): a finished piece goes in as a normal piece, newest first. */
  addPiece(title, text, src = 'typed', via = '') {
    const c = { id: newId(), title: String(title || '').trim().slice(0, MAX_TITLE), text: String(text || '').slice(0, MAX_TEXT), src: src === 'grab' ? 'grab' : 'typed', ...(src === 'grab' && via === 'fresh' ? { via } : {}), at: Date.now() };
    this.list = [c, ...this.list.filter((x) => x.title.trim() || x.text.trim())];
    this.save();
    return c.id;
  }
  /* A re-grab (AGT-69): new words in place, the title kept, stamped as grabbed today. Returns what
     it replaced so the toast can offer Undo. */
  regrab(id, text, via = '') {
    const old = this.list.find((c) => c.id === id);
    if (!old) return null;
    this.list = this.list.map((c) => (c.id === id ? { ...c, text: String(text || '').slice(0, MAX_TEXT), src: 'grab', via: via === 'fresh' ? via : undefined, at: Date.now() } : c));
    this.save();
    return { id, text: old.text, src: old.src, via: old.via, at: old.at };
  }
  unregrab(was) {
    if (!was) return;
    this.list = this.list.map((c) => (c.id === was.id ? { ...c, text: was.text, src: was.src, via: was.via, at: was.at } : c));
    this.save();
  }
  /* The overlap screen's three answers. Update replaces the old words; Keep both adds the new
     one under a free title; Skip changes nothing. Returns the id the new words ended up in. */
  settle(id, text, how, title) {
    if (how === 'update') { this.update(id, 'text', text); return id; }
    if (how === 'both') return this.addPiece(freeTitle(this.list, title), text);
    return '';
  }
  /* Picked for your next prompt: right away when no prompt is on screen; otherwise it waits for
     New prompt, so saving a piece never turns a finished prompt into "build again". */
  later = [];
  pickNext(id, now) {
    if (!id) return;
    if (now) { if (!this.picked.includes(id)) this.picked = [...this.picked, id]; }
    else if (!this.later.includes(id)) this.later.push(id);
  }
  pickWaiting() {
    const ids = this.later.filter((id) => !this.picked.includes(id) && this.list.some((c) => c.id === id));
    this.later = [];
    if (ids.length) this.picked = [...this.picked, ...ids];
  }
  toggle(id) { this.picked = this.picked.includes(id) ? this.picked.filter((p) => p !== id) : [...this.picked, id]; }

}

export const context = new Context();
