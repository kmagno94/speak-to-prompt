/* Tip jar slice 2 (AGT-18): one soft line after a win, never a popup. Kevin's locked copy:
   "Did that unjumble things? Keep the pal caffeinated ☕".
   - Counts copied prompts on this browser (one per prompt: its first Copy or Open in).
   - Shows on the 10th copied prompt, once more on the 30th if it was only ignored, then never.
   - ✕ or tapping the link ends it for good. Never in Big and simple mode, never while building.
   Saved: { c: copies, s: times shown, done } in stp-tip, numbers only. Off when no TIP_URL. */
import { TIP_URL } from './tip.js';
import { IS_STAGING } from './channel.js';

const KEY = 'stp-tip';
export const NUDGE_AT = [10, 30];

function read() { try { const v = JSON.parse(localStorage.getItem(KEY) || 'null'); return v && typeof v === 'object' ? v : {}; } catch (e) { return {}; } }
function write(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) {} }

class TipNudge {
  show = $state(false);
  /* A new prompt: the line from the last one steps away. */
  reset() { this.show = false; }
  /* The first Copy or Open in for this prompt. */
  copied() {
    if (!TIP_URL) return;
    const v = read();
    if (v.done) return;
    const c = Math.min((v.c | 0) + 1, 999), s = v.s | 0;
    const due = s < NUDGE_AT.length && c >= NUDGE_AT[s];
    write({ c, s: due ? s + 1 : s });
    if (due) this.show = true;
  }
  /* ✕ or the link: never again. */
  end() { this.show = false; write({ ...read(), done: true }); }
}

export const tipNudge = new TipNudge();

/* Staging preview: open #tipnudge and the next copied prompt is the 10th (staging's own storage). */
if (IS_STAGING && typeof location !== 'undefined' && location.hash === '#tipnudge') {
  write({ c: NUDGE_AT[0] - 1, s: 0 });
  history.replaceState(null, '', location.pathname + location.search);
}
