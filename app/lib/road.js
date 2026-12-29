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
   everything else does better with only the town ("food near Blakeslee PA"). */
export function roadQuery(taps) {
  const t = taps || {}, kind = needKind(t.need), town = tidy(t.town), near = town ? 'near ' + town : '';
  if (!t.need || kind === 'rest' || kind === 'bathroom') {
    const road = t.highway ? tidy([splitHighway(t.highway).highway, dirWord(t.direction)].filter(Boolean).join(' ')) : '';
    return [road, 'rest area', near || (road ? '' : 'near me')].filter(Boolean).join(' ');
  }
  return [kind === 'gas' ? 'gas station' : kind === 'food' ? 'food' : plain(t.need), near || 'near me'].join(' ');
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
    const town = tidy(m[1].replace(/,/g, ' ')).replace(/\s+(?:on|and|with|for|please|right now|now|going|heading|headed|off|at|but|we|i|so|that)\b.*$/i, '').trim();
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
