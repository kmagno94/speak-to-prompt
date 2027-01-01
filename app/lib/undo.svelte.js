/* ↩ One Undo toast for the whole app (AGT-305, SPEC LOCKED 12/31). Anything you could lose by accident offers it: ↻ New (your
   last prompt), the words box wiped in one go, a Pocket card, a My context piece, a 🧭 Start tile. Whoever deletes calls
   undo.offer() with what to say and how to put it back; UndoToast.svelte shows it.
   8 seconds, and the clock waits while the mouse is on it or the keyboard is in it. ⌘Z or Ctrl+Z works too. One at a time:
   a new one takes the old one's place. What it holds is in memory only, and gone with the toast. */
export const UNDO_MS = 8000;

class Undo {
  now = $state.raw(null);      // { at, kind, text, undo, gone } while a toast shows
  paused = $state(false);
  typed = false;               // you've typed somewhere since it showed, so ⌘Z belongs to that box again
  #left = UNDO_MS; #since = 0; #t = 0; #n = 0;

  /* undo() puts it back. gone() runs when the chance has passed, so whoever kept a copy can forget it. */
  offer({ kind, text, undo, gone }) {
    this.drop();
    this.typed = this.paused = false;
    this.now = { at: ++this.#n, kind, text, undo, gone };
    this.#left = UNDO_MS;
    this.#run();
  }
  #run() { clearTimeout(this.#t); this.#since = Date.now(); this.#t = setTimeout(() => this.drop(), this.#left); }
  #end() { clearTimeout(this.#t); const n = this.now; this.now = null; this.paused = false; return n; }
  /* How far along it is, so the line under it stays right when the toast moves between the page and the Pocket. */
  spent() { return UNDO_MS - this.#left + (this.paused ? 0 : Date.now() - this.#since); }
  pause() { if (!this.now || this.paused) return; clearTimeout(this.#t); this.#left = Math.max(0, this.#left - (Date.now() - this.#since)); this.paused = true; }
  resume() { if (!this.now || !this.paused) return; this.paused = false; this.#run(); }
  take() { this.#end()?.undo(); }
  drop(kind = '') { if (!kind || this.now?.kind === kind) this.#end()?.gone?.(); }
}
export const undo = new Undo();

export function setWords(box, text) {
  box.value = text;
  box.dispatchEvent(new Event('stp:changed'));
  box.dispatchEvent(new Event('input', { bubbles: true }));
}
export function offerWords(box, words) { undo.offer({ kind: 'box', text: 'Words wiped. Oops?', undo: () => setWords(box, words) }); }

/* ⌘Z, and the words box: a real edit that empties it in one go (select all and delete, or cut) offers the toast. Deleting
   letter by letter is on purpose, so it doesn't. New words in the box mean you moved on. */
const WIPE_MIN = 12;
export function watchUndo(box) {
  let last = box.value;
  const typed = (e) => { if (e.isTrusted) undo.typed = true; };
  const changed = (e) => {
    const was = last;
    last = box.value;
    if (last.trim()) undo.drop('box');
    else if (e.type === 'input' && e.isTrusted && was.trim().length >= WIPE_MIN) offerWords(box, was);
  };
  const keys = (e) => {
    if (!undo.now || e.repeat || e.shiftKey || e.altKey || !(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 'z') return;
    if (undo.typed && e.target?.closest?.('input, textarea')) return;
    e.preventDefault();
    undo.take();
  };
  window.addEventListener('input', typed, true);   /* before the box's own listener, so a wipe doesn't count as typing after its toast */
  box.addEventListener('input', changed);
  box.addEventListener('stp:changed', changed);
  document.addEventListener('keydown', keys);
  return () => { window.removeEventListener('input', typed, true); box.removeEventListener('input', changed); box.removeEventListener('stp:changed', changed); document.removeEventListener('keydown', keys); undo.drop(); };
}
