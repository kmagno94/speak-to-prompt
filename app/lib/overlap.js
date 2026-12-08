/* My context overlaps (#50): Save as context checks a new piece against the ones already here, and
   Keep both finds a free title. Moved out of contextsync.js when the Notes sync card was retired
   (v2.1.124: 📲 Move to another device carries pieces now). Plain JS, so the tests can use it too. */
const MAX_TITLE = 60;

/* Does a new piece overlap one that's already here? The same title (any case), or mostly the
   same words: 60% or more of the new piece's meaning words are in the old one (8 words at least,
   so two short notes never match by accident). Returns the existing piece, or null. */
const STOP = /^(that|this|with|from|have|want|need|about|they|their|them|then|just|like|some|into|your|will|would|should|could|really|very|also|what|when|there|here|been|were|each|which|because|always|never|what's)$/;
const meaning = (t) => [...new Set((String(t).toLowerCase().match(/[a-z0-9][a-z0-9']{3,}/g) || []).filter((w) => !STOP.test(w)))];
export function findOverlap(list, piece) {
  const key = String(piece.title || '').trim().toLowerCase();
  const text = String(piece.text || '').trim();
  const byTitle = key && list.find((c) => c.title.trim().toLowerCase() === key && c.text.trim());
  if (byTitle) return byTitle.text.trim() === text ? null : byTitle;
  const words = meaning(text);
  if (words.length < 8) return null;
  let best = null, top = 0;
  for (const c of list) {
    if (!c.text.trim()) continue;
    const have = new Set(meaning(c.text));
    const share = words.filter((w) => have.has(w)).length / words.length;
    if (share >= 0.6 && share > top) { best = c; top = share; }
  }
  return best;
}
/* A free title for Keep both: "Title (new)", then "Title (new 2)"... within the 60 character cap. */
export function freeTitle(list, title) {
  const taken = new Set(list.map((c) => c.title.trim().toLowerCase()));
  const base = String(title || 'Untitled').trim();
  for (let i = 1; i < 50; i++) {
    const tail = i === 1 ? ' (new)' : ' (new ' + i + ')';
    const t = base.slice(0, MAX_TITLE - tail.length) + tail;
    if (!taken.has(t.toLowerCase())) return t;
  }
  return base.slice(0, MAX_TITLE);
}
