/* 🧭 Which path a prompt came from (AGT-252, 12/31), so Pal's Pulse can say which ones people finish. Labels only, never words:
     start   once per prompt and path, when someone types in the box (Regular, Simple) or taps past the first screen
             (Guide me, Cards). Car mode's start is opening it.
     built   the path the Build was tapped on, and k: what wrote the prompt
     copied  that same path, on the prompt's first copy, and w: where it went
     tool    t: a tool tapped, once per visit each
     left    s: the Guide me screen someone left on (hid the page or tapped Exit) with a prompt started and not finished. Once per visit
   Every built has a start. What's already started is kept in this tab, so a reload never counts it twice. */
import { count, COUNT_ON } from './count.js';
const KEY = 'stp-started-on';
const read = () => { try { return (sessionStorage.getItem(KEY) || '').split(',').filter(Boolean); } catch (e) { return []; } };
const save = (l) => { try { if (l.length) sessionStorage.setItem(KEY, l.join()); else sessionStorage.removeItem(KEY); } catch (e) {} };
/* The first time this visit? Kept in this tab, labels only. With no storage it never counts, like a visit. */
const first = (x) => {
  try {
    const l = sessionStorage.getItem('stp-used') || '';
    if (!COUNT_ON || l.split(',').includes(x)) return false;
    sessionStorage.setItem('stp-used', l + ',' + x);
    return true;
  } catch (e) { return false; }
};
export const trail = {
  via: '',    // Cards and Car mode close before their Build runs, so they leave their name here
  at: '', made: '',
  here: () => 'regular',   // the lit tab, set by ModeTabs.svelte
  begin(p) {
    const l = read();
    if (l.includes(p)) return;
    save([...l, p]); count('start', p);
  },
  /* again: a rework or Try again stays with the path that made the prompt. */
  build(again) {
    this.at = this.via || (again && this.made) || this.here();
    this.via = '';
    if (this.at !== 'car') this.begin(this.at);
  },
  built(k) { this.made = this.at; save([]); count('built', this.made, { k }); },
  copied(w) { count('copied', this.made, { w }); },
  used(t) { if (first(t)) count('tool', '', { t }); },
  /* '' means they got what they came for, like a store or Maps: nothing is sent, and this visit is settled. */
  left(s) { if (read().includes('pal') && first('left') && s) count('left', '', { s }); }
};
