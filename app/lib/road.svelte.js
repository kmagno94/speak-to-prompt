/* 📍 Road trip's Use my location (AGT-300): the one place JumblePal ever asks for location, and only from
   start(), which only that button calls. The readings stay in memory, are dropped as soon as there's an
   answer, and never go in the words box, a prompt, the Pocket, recents, a report or a count. The only thing
   that leaves is a rounded spot down the road, in the Google Maps link you tap. The math is in road.js. */
import { Track, compassWord, headingOf, jumpy, nearestTurn } from './road.js';

const NOTE = {
  denied: 'No problem, no location needed. A few quick questions will do it.',
  lost: 'Couldn\'t find your spot. A few quick questions will do it.'
};
const NO_ANSWER = 30000;   /* no reading and no error either: stop waiting */

class Here {
  on = $state(false);       // we're using their spot
  state = $state('');       // 'wait' reading, 'found' a direction, 'ask' them which way
  bearing = $state(null);   // degrees, when the readings gave one
  spot = $state.raw(null);  // where they are, once reading is over
  note = $state('');        // why it isn't on
  denied = $state(false);
  onfail = null;            // set by finds.svelte.js: back to the sign questions
  #track = null;
  #watch = null;
  #tick = 0;
  #patience = 0;
  #seen = () => {
    if (document.hidden || !this.#track) return;
    this.#track.resume(Date.now());   /* iPhone pauses readings while Maps is in front, so ask for them again */
    this.#listen();
  };

  start() {
    this.reset();
    if (!navigator.geolocation) { this.#fail('lost'); return; }
    this.on = true; this.state = 'wait';
    this.#track = new Track();
    document.addEventListener('visibilitychange', this.#seen);
    this.#tick = setInterval(() => this.#look(), 500);
    this.#patience = setTimeout(() => { if (this.#track && !this.#track.reads.length) this.#fail('lost'); }, NO_ANSWER);
    this.#listen();
  }
  #listen() {
    const g = navigator.geolocation, mine = this.#track;
    if (this.#watch != null) g.clearWatch(this.#watch);
    this.#watch = null;
    const id = g.watchPosition((p) => {
      if (this.#track !== mine) return;
      const c = p.coords;
      mine.add({ lat: c.latitude, lng: c.longitude, acc: c.accuracy, heading: c.heading, speed: c.speed }, Date.now());
      this.#look();
    }, (e) => {
      if (this.#track !== mine) return;
      if (e.code === 1) this.#fail('denied'); else if (!mine.reads.length) this.#fail('lost');
    }, { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 });
    if (this.#track === mine) this.#watch = id; else g.clearWatch(id);
  }
  #look() {
    if (!this.#track || document.hidden) return;
    const r = this.#track.check(Date.now());
    if (r.state !== 'wait') this.#end(r);
  }
  #end(r) { this.spot = this.#track.spot; this.bearing = r.bearing ?? null; this.state = r.state; this.stop(); }
  #fail(why) { this.reset(); this.note = NOTE[why]; this.denied = why === 'denied'; this.onfail?.(); }

  /* They picked a direction themselves: no need to keep reading. */
  picked() {
    if (this.state !== 'wait') return;
    if (this.#track?.spot) this.#end({ state: 'ask' }); else this.#fail('lost');
  }
  /* Every way out ends here, so nothing keeps reading. */
  stop() {
    if (this.#watch != null) navigator.geolocation.clearWatch(this.#watch);
    this.#watch = null; this.#track = null;
    clearInterval(this.#tick); clearTimeout(this.#patience);
    document.removeEventListener('visibilitychange', this.#seen);
  }
  reset() { this.stop(); this.on = false; this.state = ''; this.bearing = null; this.spot = null; this.note = ''; this.denied = false; }
}
export const here = new Here();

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
