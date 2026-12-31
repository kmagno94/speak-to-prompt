/* 🚗 Car mode (AGT-303): the plain rules, no page code, so the tests can use them. Every search reuses the Quick Find
   and Road trip helpers, so there is one place that knows how to talk to Google Maps. */
import { clean, mapsUrl } from './food.js';
import { NEEDS, aheadOf, compassWord, mapsAt, plain, roadQuery } from './road.js';

/* Food, Activity and Nearby: a page of buttons each, plus your own words. Food only looks for places open now. */
const near = (q, open) => mapsUrl(q + (open ? ' open now' : '') + ' near me');
const tiles = (open, list) => list.map(([emoji, label, q]) => ({ emoji, label, url: near(q || label.toLowerCase(), open) }));
export const LISTS = {
  food: { ask: 'What kind of food?', hint: 'Or type it, like ramen', open: true, tiles: tiles(true, [['🍽️', 'Anything', 'food'], ['🍕', 'Pizza'], ['🍔', 'Burgers'], ['🌯', 'Burrito bowls'],
    ['🍜', 'Pho'], ['🍲', 'Hot pot'], ['🧆', 'Halal', 'halal food'], ['🥢', 'Asian', 'asian food'], ['🍗', 'Chicken', 'fried chicken'], ['🥗', 'Healthy', 'healthy food'], ['🍳', 'Breakfast']]) },
  fun: { ask: 'What sounds fun?', hint: 'Or type it, like go karts', tiles: tiles(false, [['🎯', 'Anything', 'things to do'], ['🌳', 'Park'], ['🎬', 'Movies', 'movie theater'], ['🎳', 'Bowling', 'bowling alley'],
    ['🖼️', 'Museum'], ['⛳', 'Mini golf'], ['🍻', 'Bar'], ['🕹️', 'Arcade'], ['🏋️', 'Gym']]) },
  nearby: { ask: 'What do you need?', hint: 'Or type it, like car wash', tiles: tiles(false, [['⛽', 'Gas', 'gas station'], ['🚻', 'Bathroom', 'public restroom'], ['🛒', 'Grocery store'], ['🎯', 'Target'],
    ['🏬', 'Walmart'], ['☕', 'Coffee'], ['💊', 'Pharmacy'], ['🅿️', 'Parking'], ['📦', 'Costco'], ['🏧', 'ATM', 'atm'], ['🩺', 'Urgent care'], ['🔧', 'Car repair']]) }
};
/* Your own: said with a place ("tacos near Hazleton") it goes as it is, otherwise it's near you. */
export const ownUrl = (text, open) => /\bnear\b/i.test(text) ? mapsUrl(text) : near(clean(text).slice(0, 60), open);
/* ⭐ The ones you keep: short, no repeats, 12 a page. */
export const MINE_MAX = 12;
export const addMine = (list, text) => {
  const t = clean(text).slice(0, 40).trim();
  return !t || list.length >= MINE_MAX || list.some((x) => x.toLowerCase() === t.toLowerCase()) ? list : [...list, t];
};
/* What's saved, whatever state it's in. */
export function readMine(raw) {
  let d = null; try { d = JSON.parse(raw); } catch (e) {}
  return Object.fromEntries(Object.keys(LISTS).map((k) => [k, (Array.isArray(d?.[k]) ? d[k] : []).filter((x) => typeof x === 'string').reduce(addMine, [])]));
}
export { NEEDS };

/* Road trip in the car skips the highway question: need + which way = a spot ahead. No spot or way: around you. */
export function roadLink(need, spot, bearing, way) {
  const direction = way || (bearing != null ? compassWord(bearing) : '');
  const aim = aheadOf(spot, bearing, { need, direction });
  if (!aim) return { ahead: false, direction: '', label: plain(need) + ' around me', url: mapsUrl(roadQuery({ need })), far: '' };
  const q = roadQuery({ need, ahead: true });
  return { ahead: true, direction, label: plain(need) + ' ahead', url: mapsAt(q, aim.at), far: mapsAt(q, aim.far) };
}

/* Your note goes under anything already in the words box. */
export const addNote = (base, note) => [String(base || '').trim(), String(note || '').trim()].filter(Boolean).join('\n\n');
