import { compassWord, headingOf, jumpy, nearestTurn } from './road.js';

/* 🧭 Not sure? Use my compass (Part 3). Asks for motion only on that tap, turns the live dial, lights a direction, and stops when the
   direction step goes away (FindCard.svelte). Nothing is saved or sent. */
const EVENTS = ['deviceorientationabsolute', 'deviceorientation'];
class Compass {
  usable = $state(typeof DeviceOrientationEvent !== 'undefined');   // false once it turned out there isn't one
  on = $state(false);
  word = $state('');      // the direction to light up
  jumpy = $state(false);
  deg = $state(null);     // the live dial's reading, 0 to 359
  spin = $state(0);       // the same, unwrapped, so the dial never spins the long way around
  #run = 0;               // which start() is current, so a late permission answer can't restart it
  #last = [];             // { t, deg }, about 2 seconds
  #wait = 0;
  #drawn = 0;
  #read = (e) => {
    const r = headingOf(e), now = Date.now();
    if (!r) return;
    clearTimeout(this.#wait);
    if (this.deg === null || now - this.#drawn >= 50) {   /* the dial moves about 20 times a second */
      this.spin = this.deg === null ? r.deg : nearestTurn(this.spin, r.deg);
      this.deg = Math.round(r.deg) % 360; this.#drawn = now;
    }
    const prev = this.#last[this.#last.length - 1];
    if (prev && now - prev.t < 150) return;
    this.#last = [...this.#last.filter((x) => now - x.t < 2000), { t: now, deg: r.deg }];
    this.jumpy = r.poor || jumpy(this.#last.map((x) => x.deg));
    this.word = this.jumpy ? '' : compassWord(r.deg);
  };

  start() {
    if (this.on) return;
    this.on = true;
    const mine = ++this.#run, gone = () => { if (mine === this.#run) { this.stop(); this.usable = false; } };
    const listen = () => {
      if (mine !== this.#run) return;
      EVENTS.forEach((n) => addEventListener(n, this.#read));
      this.#wait = setTimeout(gone, 3000);
    };
    if (typeof DeviceOrientationEvent.requestPermission !== 'function') { listen(); return; }
    /* iPhone: this has to be called right inside the tap. Some Chromes have it too and answer 'prompt'; the 3 seconds cover those. */
    try { DeviceOrientationEvent.requestPermission().then((s) => s === 'denied' ? gone() : listen(), gone); } catch (e) { gone(); }
  }
  stop() {
    this.#run++;
    clearTimeout(this.#wait);
    EVENTS.forEach((n) => removeEventListener(n, this.#read));
    this.on = false; this.word = ''; this.jumpy = false; this.deg = null; this.#last = [];
  }
}
export const compass = new Compass();
