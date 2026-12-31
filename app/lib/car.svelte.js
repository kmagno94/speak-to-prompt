/* 🚗 Car mode (AGT-303): on or off, for this tab only (sessionStorage), so it never surprises you at home.
   In the first load, so it stays small: the screen itself is CarMode.svelte. */
import { count } from './count.js';
import { trail } from './trail.js';
const TAB = 'stp-car';
export const inCar = () => { try { return sessionStorage.getItem(TAB) === '1'; } catch (e) { return false; } };
class Car {
  on = $state(false);
  back = $state(false);   // dev tools: the Speak to Prompt shortcut just came back (#paste, app.js)
  enter(again) {   /* again: a reload while it was on, not a new opening */
    if (this.on) return;
    if (again !== true) count('start', 'car');
    document.dispatchEvent(new Event('stp:held'));   /* stops any other mic */
    this.on = true;
    try { sessionStorage.setItem(TAB, '1'); } catch (e) {}
  }
  exit() {
    this.on = false;
    try { sessionStorage.removeItem(TAB); } catch (e) {}
  }
  building() { trail.via = 'car'; }   /* its note is on its way to Build */
  /* The #car link opens it, and so does a reload while it was on. The link is cleared before the paths look at the
     address, so the one you were in stays open underneath. */
  sync = (load) => {
    const link = location.hash === '#car';
    if (link) { try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {} }
    if (link || (load === true && inCar())) this.enter(!link);
  };
}
export const car = new Car();
