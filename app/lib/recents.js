/* 🧭 Start Launchpad recents (#109, SPEC LOCKED 12/10). Every guided pick (a Not sure where to start?
   starter, or a ⚡ Quick Find) lands here; free talk never does, so none of your words are stored.
   Each recent is { id, emoji, label, t (timestamp), pin } and nothing else, about 60 bytes. Max 8,
   newest first, no dupes, up to 4 pins. 🚶 Walk with Pal shares the list as ⭐ Your usuals (AGT-297 slice 7): a favorite
   there is a pin here, and walk:<pick>-<id> is a tapped start of its own (lib/walkstart.js). Plain JS so the tests can use it too; recents.svelte.js does
   the saving (localStorage jp.recents.v1, every read and write in try/catch). */
export const RECENTS_KEY = 'jp.recents.v1';
export const MAX = 8;
export const MAX_PINS = 4;

const str = (v, n) => typeof v === 'string' ? v.slice(0, n) : '';

/* Whatever was saved, made safe: a list of well-formed recents, no dupes, at most 8, at most 4 pins. */
export function tidy(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set(), out = [];
  let pins = 0;
  for (const r of list) {
    if (!r || typeof r !== 'object') continue;
    const id = str(r.id, 40), emoji = str(r.emoji, 8), label = str(r.label, 40);
    if (!id || !label || seen.has(id) || !/^(?:starter|find|walk):[a-z0-9-]+$/.test(id)) continue;
    seen.add(id);
    const pin = !!r.pin && pins < MAX_PINS;
    if (pin) pins++;
    out.push({ id, emoji, label, t: Number(r.t) || 0, pin });
    if (out.length >= MAX) break;
  }
  return out;
}

/* A new pick goes first (an old copy is moved, keeping its pin). Full: the oldest unpinned one drops. */
export function add(list, item, now = Date.now()) {
  const old = list.find((r) => r.id === item.id);
  const next = [{ id: item.id, emoji: item.emoji || '', label: item.label, t: now, pin: !!old?.pin }, ...list.filter((r) => r.id !== item.id)];
  while (next.length > MAX) {
    let i = next.length - 1;
    while (i > 0 && next[i].pin) i--;
    next.splice(i, 1);
  }
  return tidy(next);
}

export const pinCount = (list) => list.filter((r) => r.pin).length;

/* Pin or unpin. A 5th pin is refused (null back): the Launchpad asks which pin to swap first. */
export function setPin(list, id, on, swap = '') {
  if (on && pinCount(list) >= MAX_PINS && !swap) return null;
  return list.map((r) => r.id === id ? { ...r, pin: !!on } : r.id === swap ? { ...r, pin: false } : r);
}

/* Pin something that may not be on the list yet (the walk's ⭐ Keep this one handy). null: a 5th needs a swap first. */
export function keep(list, item, swap = '', now = Date.now()) {
  const has = list.some((r) => r.id === item.id);
  if (list.some((r) => r.id === item.id && r.pin)) return list;
  if (!swap && pinCount(list) >= MAX_PINS) return null;
  return setPin(has ? list : add(list, item, now), item.id, true, swap);
}

export const remove = (list, id) => list.filter((r) => r.id !== id);

/* What the grid shows: pins fill the top, then the rest, newest first. 8 tiles at most. */
export function tiles(list) {
  const byNew = (a, b) => b.t - a.t;
  return [...list.filter((r) => r.pin).sort(byNew), ...list.filter((r) => !r.pin).sort(byNew)].slice(0, MAX);
}
