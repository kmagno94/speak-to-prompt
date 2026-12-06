/* Tip jar nudge (AGT-18, Kevin 12/05, made sturdier 12/06 in v2.1.107): the box above the
   footer (and at the end of the privacy card) is always there for anyone who wants to tip.
   The box under the finished prompt is the nudge, and it stays gentle:
   - It shows on the 10th prompt built on this browser, and once more on the 30th. Then never.
   - Tapping Buy me a coffee doesn't end anything by itself (they may not have tipped). The box
     stays and asks "Did you leave a tip?":
       ☕ Yes, I tipped  -> thanks, and no more nudges (saved). The bottom box stays for a second tip.
       Not yet           -> the question goes away, nothing saved, the 30th still comes.
     No answer counts as Not yet.
   Saved in stp-tip: { c: prompts built, done: 1 once they said they tipped }, numbers only. */
import { TIP_URL } from './tip.js';
import { IS_STAGING } from './channel.js';

const KEY = 'stp-tip';
export const NUDGE_AT = [10, 30];

function read() { try { const v = JSON.parse(localStorage.getItem(KEY) || 'null'); return v && typeof v === 'object' ? v : {}; } catch (e) { return {}; } }
function write(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) {} }

class TipNudge {
  show = $state(false);      // the box under this prompt
  asking = $state(false);    // "Did you leave a tip?" after a tap, this visit only
  thanked = $state(false);   // they said yes, this visit (the thank-you line)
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
  /* Buy me a coffee (any box): ask, don't assume. Nothing saved yet. */
  tapped() { if (!this.thanked) this.asking = true; }
  yes() { write({ ...read(), done: 1 }); this.asking = false; this.thanked = true; }
  notYet() { this.asking = false; }
}

export const tipNudge = new TipNudge();

/* Staging previews (staging's own storage): #tipnudge makes the next prompt the 10th,
   #tipnudge30 the 30th (both keep a "Yes, I tipped"), and #tipreset starts over. They work
   on a fresh load and when pasted into a tab that already has staging open (v2.1.107). */
function preview() {
  const h = location.hash;
  if (!/^#tip(nudge|nudge30|reset)$/.test(h)) return;
  write(h === '#tipreset' ? {} : { ...read(), c: (h === '#tipnudge30' ? NUDGE_AT[1] : NUDGE_AT[0]) - 1 });
  if (h === '#tipreset') { tipNudge.thanked = false; tipNudge.asking = false; }
  history.replaceState(null, '', location.pathname + location.search);
}
if (IS_STAGING && typeof location !== 'undefined') {
  preview();
  window.addEventListener('hashchange', preview);
}
