/* 🛣️ Road trip (AGT-300), the 6th ⚡ Quick Find: stops ahead of you, not behind. The plain rules, no page
   code, so the tests can use them: which way a highway runs, and the Google Maps search built from the taps.
   Exit numbers only help work out the direction. They never go in the search (Maps reads them badly). */
export const NEEDS = ['🚻 Bathroom', '🍔 Food', '⛽ Gas', '🅿️ Rest area'];
export const DIRECTIONS = ['North', 'South', 'East', 'West'];
const OTHER_WAY = { North: 'South', South: 'North', East: 'West', West: 'East' };
export const otherWay = (d) => OTHER_WAY[d] || '';

const tidy = (s, n = 60) => String(s || '').replace(/["<>\n\r\t]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n).trim();
/* "🅿️ Rest area" -> "Rest area": the emoji is for the chip, not the box or the search. */
export const plain = (s) => tidy(String(s || '').replace(/^[^\p{L}\p{N}$]+/u, ''));

/* What they're after: 'bathroom', 'rest', 'gas', 'food', or '' for anything else they typed. */
export function needKind(need) {
  const s = String(need || '').toLowerCase();
  if (/\b(?:bathrooms?|restrooms?|toilets?|washrooms?|pee|potty)\b/.test(s)) return 'bathroom';
  if (/\brest (?:area|stop)s?\b|\bservice (?:plaza|area)s?\b/.test(s)) return 'rest';
  if (/\b(?:gas|gas station|fuel|diesel)\b/.test(s)) return 'gas';
  if (/^\W*(?:food|something to eat|a bite)\W*$/.test(s)) return 'food';
  return '';
}
export const wantsRest = (need) => /^(?:rest|bathroom)$/.test(needKind(need));

/* A direction word, however it's said: "East", "eastbound", "E". '' when it isn't one. */
export function dirWord(s) {
  const m = /^\W*(?:(?:going|heading|headed)\s+)?(north|south|east|west|[nsew])(?:\s*-?\s*bound)?\W*$/i.exec(String(s || ''));
  return m ? DIRECTIONS.find((d) => d[0] === m[1][0].toUpperCase()) : '';
}

/* "80", "i80", "Interstate 80 east" -> { highway: 'I-80', direction: 'East' }. Other roads stay as typed. */
export function splitHighway(said) {
  let s = tidy(said, 40).replace(/[.,!?]+$/, ''), direction = '';
  const d = /^(.*\S)\s+((?:north|south|east|west)(?:\s*-?\s*bound)?)$/i.exec(s);
  if (d) { s = d[1]; direction = dirWord(d[2]); }
  const i = /^(?:i|interstate)?[\s-]*(\d{1,3})$/i.exec(s), u = /^u\.?s\.?(?:\s+(?:route|highway|hwy))?[\s-]*(\d{1,3})$/i.exec(s);
  return { highway: i ? 'I-' + Number(i[1]) : u ? 'US-' + Number(u[1]) : s, direction };
}

/* Only 1 or 2 digit interstates follow the rule: even runs east and west, odd runs north and south.
   'ew', 'ns', or '' for every other road, where nobody should guess. */
export function runs(highway) {
  const m = /^I-(\d{1,2})$/.exec(splitHighway(highway).highway);
  return m ? (Number(m[1]) % 2 ? 'ns' : 'ew') : '';
}
/* Exit numbers going up usually means East or North. Always confirmed with the sign: the NY Thruway
   part of I-90 counts up going west. */
export function directionFrom(highway, upOrDown) {
  const way = runs(highway);
  if (!way || !/^(?:up|down)$/.test(upOrDown)) return '';
  return way === 'ew' ? (upOrDown === 'up' ? 'East' : 'West') : (upOrDown === 'up' ? 'North' : 'South');
}

/* The search. Rest areas need the highway and direction in the words ("I-80 East rest area near Blakeslee PA"),
   everything else does better with only the town ("food near Blakeslee PA"). ahead: the map is already centered
   down the road (Part 2), so no "near" at all. */
export function roadQuery(taps) {
  const t = taps || {}, kind = needKind(t.need), town = tidy(t.town), near = town ? 'near ' + town : '';
  if (!t.need || kind === 'rest' || kind === 'bathroom') {
    const road = t.highway ? tidy([splitHighway(t.highway).highway, dirWord(t.direction)].filter(Boolean).join(' ')) : '';
    return [road, 'rest area', near || (road || t.ahead ? '' : 'near me')].filter(Boolean).join(' ');
  }
  return [kind === 'gas' ? 'gas station' : kind === 'food' ? 'food' : plain(t.need), near || (t.ahead ? '' : 'near me')].filter(Boolean).join(' ');
}
/* Bathroom's second link. */
export const gasQuery = (taps) => roadQuery({ ...taps, need: 'Gas' });

/* What your own words already say, as taps. "rest stop on I-80 East near Blakeslee PA" fills all four. */
const HIGHWAY = /\b(?:(?:interstate\s*-?\s*|i-?)\d{1,3}|i \d{2,3}|(?:u\.?s\.?|route|rt|hwy|highway)[\s-]*\d{1,3})\b/i;
const NOT_TOWN = /^(?:near|me|here|us|my|our|the|a|an|this|that|there|it|now|next|exit|where|home|work)\b/i;
export function spotRoad(words) {
  const w = tidy(words, 400), out = {};
  const kind = needKind(w);
  if (kind === 'bathroom') out.need = NEEDS[0];
  else if (kind === 'rest') out.need = NEEDS[3];
  else if (kind === 'gas') out.need = NEEDS[2];
  else if (/\b(?:ev|car) charg(?:er|ers|ing)\b/i.test(w)) out.need = 'EV charger';
  else if (/\bcoffee\b/i.test(w)) out.need = 'Coffee';
  else if (/\b(?:food|eat|hungry|starving|lunch|dinner|breakfast|snacks?)\b/i.test(w)) out.need = NEEDS[1];
  return { ...out, ...spotWhere(w) };
}
function spotWhere(w) {
  const out = {}, h = HIGHWAY.exec(w);
  let rest = w;
  if (h) {
    out.highway = splitHighway(h[0]).highway;
    rest = w.slice(0, h.index) + ' ' + w.slice(h.index + h[0].length);
    const after = /^\W*(?:(?:going|heading|headed)\s+)?(north|south|east|west)(?:\s*-?\s*bound)?\b/i.exec(w.slice(h.index + h[0].length));
    if (after) out.direction = dirWord(after[1]);
  }
  if (!out.direction) {   /* never the North in North Carolina */
    const d = /\b(north|south|east|west)\s*-?\s*bound\b/i.exec(w) || /\b(?:going|heading|headed)\s+(north|south|east|west)\b(?!\s+[A-Z])/i.exec(w);
    if (d) out.direction = dirWord(d[1]);
  }
  const re = /\b(?:near|by|around|towards?|before|past|passing|outside)\s+([^,.;!?]+(?:,\s*[A-Z]{2}\b)?)/gi;
  for (let m; (m = re.exec(rest));) {
    const town = tidy(m[1].replace(/,/g, ' ')).replace(/\s+(?:on|and|with|for|please|right now|now|going|heading|headed|off|at|but|we|i|so|that|um|uh)\b.*$/i, '')
      .replace(/^(.+?\s[A-Z]{2})\s.*$/, '$1').trim();   /* the state ends the town: "Blakeslee PA, oh and..." is not Ohio */
    if (town && !NOT_TOWN.test(town)) { out.town = town; break; }
  }
  return out;
}
/* 🚶 Walk with Pal asks for the road and the town in one go: "I-80 East, Blakeslee PA". */
export function roadAndTown(said) {
  const w = tidy(said, 120).replace(/^(?=\d{1,3}\b)/, 'I-'), out = spotWhere(w);   /* "80 east" */
  if (!out.town) {
    const h = HIGHWAY.exec(w);
    const left = tidy((h ? w.slice(0, h.index) + ' ' + w.slice(h.index + h[0].length).replace(/^\W*(?:(?:going|heading|headed)\s+)?(?:north|south|east|west)(?:\s*-?\s*bound)?\b(?=\W*(?:$|[,.;]|(?:and|near|next|north|south|east|west)\b))/i, ' ') : w)
      .replace(/\b(?:i'?m on|we'?re on|on|the next (?:town|sign) (?:is|says)|next (?:town|sign)(?: is| says)?|and)\b/gi, ' ').replace(/[,.;!?]+/g, ' '));
    if (left && !dirWord(left) && !NOT_TOWN.test(left) && /\p{L}{2}/u.test(left)) out.town = left;
  }
  return out;
}

/* ---- Part 2: 📍 Use my location. Only after a tap, and only to look ahead of you. ----
   Two readings, not one: the second is where you are, and the line from the first to it is your direction. */
const DEG = { North: 0, East: 90, South: 180, West: 270 };
const MILE = 1609.344, EARTH = 6371008.8, rad = (d) => d * Math.PI / 180;
export const turn = (a, b) => Math.abs(((a - b) % 360 + 540) % 360 - 180);   /* degrees between two headings, 0 to 180 */

export function metersBetween(a, b) {
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 2 * EARTH * Math.asin(Math.min(1, Math.sqrt(h)));
}
export function bearingBetween(a, b) {
  const d = rad(b.lng - a.lng), p = rad(a.lat), q = rad(b.lat);
  return (Math.atan2(Math.sin(d) * Math.cos(q), Math.cos(p) * Math.sin(q) - Math.sin(p) * Math.cos(q) * Math.cos(d)) * 180 / Math.PI + 360) % 360;
}
/* A spot down the road, rounded to 2 decimals (about half a mile), so your own never leaves the page. */
export function pointAhead(lat, lng, heading, miles) {
  const d = miles * MILE / EARTH, h = rad(heading), p = rad(lat);
  const q = Math.asin(Math.sin(p) * Math.cos(d) + Math.cos(p) * Math.sin(d) * Math.cos(h));
  const l = lng + Math.atan2(Math.sin(h) * Math.sin(d) * Math.cos(p), Math.cos(d) - Math.sin(p) * Math.sin(q)) * 180 / Math.PI;
  return { lat: Math.round(q * 180 / Math.PI * 100) / 100, lng: Math.round(((l + 540) % 360 - 180) * 100) / 100 };
}
export const compassWord = (degrees) => DIRECTIONS.reduce((best, d) => turn(degrees, DEG[d]) < turn(degrees, DEG[best]) ? d : best);
/* What the highway sign says for that heading: I-80 at 50 degrees is East, I-95 at 50 is North. */
export function signDirection(highway, bearing) {
  const way = runs(highway);
  if (!way) return compassWord(bearing);
  const [a, b] = way === 'ew' ? ['East', 'West'] : ['North', 'South'];
  return turn(bearing, DEG[a]) <= turn(bearing, DEG[b]) ? a : b;
}
/* Where to center the map. The measured heading when it agrees with the direction they confirmed, else that direction. */
export function aheadOf(spot, bearing, taps) {
  const dir = dirWord(taps?.direction);
  if (!spot || !dir) return null;
  const deg = bearing != null && signDirection(taps.highway, bearing) === dir ? bearing : DEG[dir];
  const miles = needKind(taps.need) === 'rest' ? 20 : 10;
  return { at: pointAhead(spot.lat, spot.lng, deg, miles), far: pointAhead(spot.lat, spot.lng, deg, miles * 2) };
}
/* Google's documented search link can't take a spot. This form can, and it opened right on an iPhone (12/29). */
export const mapsAt = (q, at) => 'https://www.google.com/maps/search/' + encodeURIComponent(q).replace(/%20/g, '+') + `/@${at.lat.toFixed(2)},${at.lng.toFixed(2)},11z`;

/* The readings, and what they add up to. Tune these on a real drive. */
export const LIMITS = { apart: 150, bend: 45, parkedMeters: 20, parkedMs: 5000, giveUpMs: 15000, staleMs: 120000 };
const ROUGH = 200;   /* a reading this unsure (meters) can say where you are, never which way */
export class Track {
  reads = [];
  #from = 0;   /* when the clock started: the first reading, or coming back to the app */
  add(r, now) { if (!this.reads.length) this.#from = now; this.reads.push({ ...r, t: now }); }
  /* Back from another app: a first reading under 2 minutes old still counts, an older one starts over. */
  resume(now) {
    if (this.reads.length && now - this.reads[0].t > LIMITS.staleMs) this.reads = [];
    this.#from = now;
  }
  get spot() { const r = this.reads.filter((x) => x.acc <= ROUGH).pop() || this.reads[this.reads.length - 1]; return r ? { lat: r.lat, lng: r.lng } : null; }
  /* The newest straight stretch that is long enough. After a curve or a ramp the old part is dropped. */
  bearing() {
    const g = this.reads.filter((r) => r.acc <= ROUGH), b = g[g.length - 1];
    for (let i = 0; i < g.length - 1; i++) {
      const a = g[i], d = metersBetween(a, b);
      if (d < LIMITS.apart || d <= a.acc + b.acc) continue;
      /* How the stretch starts against how it ends, each over at least 50 meters so wobble doesn't count. */
      const leg = g.slice(i), out = leg.find((r) => metersBetween(a, r) >= 50), back = [...leg].reverse().find((r) => metersBetween(r, b) >= 50);
      if (turn(bearingBetween(a, out), bearingBetween(back, b)) > (i ? 30 : LIMITS.bend)) continue;
      return bearingBetween(a, b);
    }
    return null;
  }
  /* 'wait' for more, 'found' a direction, or 'ask' them (parked, crawling, or out of time). */
  check(now) {
    const last = this.reads[this.reads.length - 1];
    if (!last) return { state: 'wait' };
    const way = this.bearing();
    if (way != null) return { state: 'found', bearing: way };
    const age = now - this.#from, speed = Number(last.speed) || 0;
    if (age >= LIMITS.parkedMs && speed < 3 && metersBetween(this.reads[0], last) < LIMITS.parkedMeters) return { state: 'ask' };
    if (age < LIMITS.giveUpMs) return { state: 'wait' };
    return Number.isFinite(last.heading) && last.heading >= 0 && speed >= 3 ? { state: 'found', bearing: last.heading } : { state: 'ask' };
  }
}

/* ---- Part 3: 🧭 the phone's compass, for when they're parked. A helper only: it reads where the phone points,
   not where the car is going, so it lights a direction and never picks one. compassWord above names it. ---- */
/* One reading: { deg, poor } or null when this event has no real compass in it. */
export function headingOf(e) {
  if (Number.isFinite(e.webkitCompassHeading)) return { deg: e.webkitCompassHeading, poor: e.webkitCompassAccuracy < 0 || e.webkitCompassAccuracy > 30 };   /* iPhone */
  if ((e.type === 'deviceorientationabsolute' || e.absolute) && Number.isFinite(e.alpha)) return { deg: (360 - e.alpha) % 360, poor: false };   /* Android */
  return null;
}
/* 🧭 The dial's next angle, never wrapped back to 0: going from 359 to 1 turns 2 degrees, not all the way around. */
export const nearestTurn = (from, deg) => from + ((deg - from) % 360 + 540) % 360 - 180;
/* Swinging back and forth (car metal, a magnetic mount). Turning the phone one way is fine. */
export function jumpy(list) {
  let total = 0, net = 0;
  for (let i = 1; i < list.length; i++) { const d = ((list[i] - list[i - 1]) % 360 + 540) % 360 - 180; total += Math.abs(d); net += d; }
  return total - Math.abs(net) > 120;
}
