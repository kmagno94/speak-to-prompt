/* 📍 Road trip's Use my location (AGT-300): the one place JumblePal ever asks for location, and only from
   start(), which only that button and a Road trip pick in 🚗 Car mode (CarMode.svelte) call. The readings stay in memory, are dropped as soon as there's an
   answer, and never go in the words box, a prompt, the Pocket, recents, a report or a count. The only thing
   that leaves is a rounded spot down the road, in the Google Maps link you tap. The math is in road.js. */
import { Track } from './road.js';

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
  #early = false;           // they picked a way before the first reading came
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
      if (this.#early) this.#end({ state: 'ask' }); else this.#look();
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

  /* They picked a direction themselves: no need to keep reading. hold: with no reading yet, wait for the first one (🚗 Car mode). */
  picked(hold) {
    if (this.state !== 'wait') return;
    if (this.#track?.spot) this.#end({ state: 'ask' }); else if (hold) this.#early = true; else this.#fail('lost');
  }
  /* Every way out ends here, so nothing keeps reading. */
  stop() {
    if (this.#watch != null) navigator.geolocation.clearWatch(this.#watch);
    this.#watch = null; this.#track = null; this.#early = false;
    clearInterval(this.#tick); clearTimeout(this.#patience);
    document.removeEventListener('visibilitychange', this.#seen);
  }
  reset() { this.stop(); this.on = false; this.state = ''; this.bearing = null; this.spot = null; this.note = ''; this.denied = false; }
}
export const here = new Here();
