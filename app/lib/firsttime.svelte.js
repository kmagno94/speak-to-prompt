/* First time? up top (v2.1.117, Kevin 12/6: "so the first timer automatically sees it").
   Once Start here's white halo has played (or right away when it's already been seen),
   First time? pops in as a big button at the top of the input card. It stays there on
   every open until they tap Got it, then it goes back to its small link under
   Not sure where to start? for good. The only thing saved is a yes/no flag
   ("stp-firsttime-got"), never anything typed. FirstTime.svelte draws it.
   v2.1.119 (Kevin 12/6, "reduce friction"): when Start here plays all the way through without a tap,
   the walkthrough opens by itself, once per browser ("stp-firsttime-auto"). Following it all the way
   (since v2.1.120, reaching the guide's Copy prompt step, copied or not) counts as Got it, so the big button tucks itself away.
   F1 (12/10): the button opens Pal's first-run tutorial now and never opens by itself (autoOnce is no longer called);
   finishing the tutorial counts as Got it (FirstRun.svelte). */
const KEY = 'stp-firsttime-got';
const AUTO = 'stp-firsttime-auto';

function got() { try { return localStorage.getItem(KEY) === '1'; } catch (e) { return false; } }

class FirstTimeState {
  big = $state(!got());   // the big button up top (the small link shows once this is false)
  /* The walkthrough opens by itself only once per browser. */
  autoOnce() {
    try { if (localStorage.getItem(AUTO) === '1') return false; localStorage.setItem(AUTO, '1'); } catch (e) { return false; }
    return true;
  }
  dismiss() {
    try { localStorage.setItem(KEY, '1'); } catch (e) {}
    this.big = false;
  }
}

export const firstTime = new FirstTimeState();
