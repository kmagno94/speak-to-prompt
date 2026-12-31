/* 🚗 Car mode (AGT-303): the plain rules, no page code, so the tests can use them. Every search reuses the Quick Find
   and Road trip helpers, so there is one place that knows how to talk to Google Maps. */
import { mapsUrl } from './food.js';
import { NEEDS, aheadOf, compassWord, mapsAt, plain, roadQuery } from './road.js';

export const FOOD_LINK = mapsUrl('food open now near me');
export const FUN_LINK = mapsUrl('things to do near me');
export const NEARBY = [['⛽', 'Gas', 'gas station'], ['🚻', 'Bathroom', 'public restroom'], ['☕', 'Coffee', 'coffee'],
  ['🅿️', 'Parking', 'parking'], ['💊', 'Pharmacy', 'pharmacy'], ['🔌', 'EV charger', 'EV charging station']]
  .map(([emoji, label, q]) => ({ emoji, label, url: mapsUrl(q + ' near me') }));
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
