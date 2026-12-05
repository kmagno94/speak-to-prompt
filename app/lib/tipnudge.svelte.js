/* Tip jar nudge (AGT-18, Kevin 12/05): the box above the footer (and at the end of the
   privacy card) is always there for anyone who wants to tip. The box under the finished
   prompt is the nudge, and it stays gentle:
   - It shows on the 10th prompt built on this browser.
   - If they have not tapped Buy me a coffee by then, once more on the 30th. Then never.
   - Tapping Buy me a coffee in any of the boxes counts as "already tipped": no more nudges.
   Saved in stp-tip: { c: prompts built, done: 1 once tapped }, numbers only, never words.
   Nothing to close. We cannot see a real tip, so the tap is the signal. */
import { TIP_URL } from './tip.js';
import { IS_STAGING } from './channel.js';

const KEY = 'stp-tip';
export const NUDGE_AT = [10, 30];

function read() { try { const v = JSON.parse(localStorage.getItem(KEY) || 'null'); return v && typeof v === 'object' ? v : {}; } catch (e) { return {}; } }
function write(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) {} }

class TipNudge {
  show = $state(false);
  /* A new finished prompt (a held first prompt and its stronger swap count once). */
  built() {
    this.show = false;
    if (!TIP_URL) return;
    const v = read();
    if (v.done) return;
    const c = Math.min((v.c | 0) + 1, 99999);
    write({ c });
    this.show = NUDGE_AT.includes(c);
  }
  /* Buy me a coffee was tapped (any box): never nudge again. The bottom box stays. */
  tapped() { this.show = false; write({ ...read(), done: 1 }); }
}

export const tipNudge = new TipNudge();

/* Staging previews (staging's own storage): #tipnudge makes the next prompt the 10th,
   #tipnudge30 the 30th (both keep an earlier tap), and #tipreset starts over as if never tapped. */
if (IS_STAGING && typeof location !== 'undefined' && /^#tip(nudge|nudge30|reset)$/.test(location.hash)) {
  const h = location.hash;
  write(h === '#tipreset' ? {} : { ...read(), c: (h === '#tipnudge30' ? NUDGE_AT[1] : NUDGE_AT[0]) - 1 });   /* a tap stays a tap */
  history.replaceState(null, '', location.pathname + location.search);
}
