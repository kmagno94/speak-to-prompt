/* 🧭 Which path a prompt came from (AGT-252, 12/31), so Pal's Pulse can say which ones people finish. Labels only, never words:
     start   once per prompt and path, when someone types in the box (Regular, Simple) or taps past the first screen
             (Guide me, Cards). Car mode's start is opening it.
     built   the path the Build was tapped on, and k: what wrote the prompt
     copied  that same path, on the prompt's first copy, and w: where it went
   Every built has a start. What's already started is kept in this tab, so a reload never counts it twice. */
import { count } from './count.js';
const KEY = 'stp-started-on';
const read = () => { try { return (sessionStorage.getItem(KEY) || '').split(',').filter(Boolean); } catch (e) { return []; } };
const save = (l) => { try { if (l.length) sessionStorage.setItem(KEY, l.join()); else sessionStorage.removeItem(KEY); } catch (e) {} };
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
  copied(w) { count('copied', this.made, { w }); }
};
