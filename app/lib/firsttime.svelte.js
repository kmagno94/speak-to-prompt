/* First time? up top (v2.1.117, Kevin 12/6: "so the first timer automatically sees it").
   Once Start here's white halo has played (or right away when it's already been seen),
   First time? pops in as a big button at the top of the input card. It stays there on
   every open until they tap Got it, then it goes back to its small link under
   Not sure where to start? for good. The only thing saved is a yes/no flag
   ("stp-firsttime-got"), never anything typed. FirstTime.svelte draws it. */
const KEY = 'stp-firsttime-got';

function got() { try { return localStorage.getItem(KEY) === '1'; } catch (e) { return false; } }

class FirstTimeState {
  big = $state(!got());   // the big button up top (the small link shows once this is false)
  dismiss() {
    try { localStorage.setItem(KEY, '1'); } catch (e) {}
    this.big = false;
  }
}

export const firstTime = new FirstTimeState();
