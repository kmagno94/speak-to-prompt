/* Tip jar nudge (AGT-18, Kevin 12/05): the box above the footer is always there; the
   one under the finished prompt only shows on every 10th prompt built on this browser
   (10th, 20th, 30th...), so it is never gone for good and never on every prompt.
   Saved: a count of prompts in stp-prompts, a number only. Nothing to close. */
import { TIP_URL } from './tip.js';
import { IS_STAGING } from './channel.js';

const KEY = 'stp-prompts';
export const NUDGE_EVERY = 10;

function read() { try { return Math.max(0, parseInt(localStorage.getItem(KEY) || '0', 10) || 0); } catch (e) { return 0; } }
function write(n) { try { localStorage.setItem(KEY, String(n)); } catch (e) {} }

class TipNudge {
  show = $state(false);
  /* A new finished prompt (a held first prompt and its stronger swap count once). */
  built() {
    if (!TIP_URL) { this.show = false; return; }
    const n = Math.min(read() + 1, 99999);
    write(n);
    this.show = n % NUDGE_EVERY === 0;
  }
}

export const tipNudge = new TipNudge();

/* Staging preview: open #tipnudge and the next finished prompt is the 10th (staging's own storage). */
if (IS_STAGING && typeof location !== 'undefined' && location.hash === '#tipnudge') {
  write(NUDGE_EVERY - 1);
  history.replaceState(null, '', location.pathname + location.search);
}
