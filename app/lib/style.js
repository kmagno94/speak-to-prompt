/* 🧬 Your style (#125 Build 2, SPEC LOCKED 12/21): the tap chips in Fine-tune, under the sliders.
   Style only. Every fact about you lives in one list, Tailored to you (memory.svelte.js), and goes in
   only when a prompt needs it (relevance.js). Sliders win when they clash with a chip.
   Pure functions (no storage, no page), so the unit tests and the live page share them. */
import { isStyle, thoughtsIn } from './relevance.js';

export const GROUPS = [
  { key: 'talk', label: 'How it talks to me', hint: 'pick one', one: true, chips: [
    { id: 'casual', label: 'Casual', line: 'Casual, like a friend' },
    { id: 'direct', label: 'Straight to the point', line: 'Straight to the point, no filler' },
    { id: 'warm', label: 'Warm', line: 'Warm and encouraging' }] },
  { key: 'layout', label: 'How it lays things out', hint: 'pick any', chips: [
    { id: 'steps', label: 'Step by step', line: 'Step by step' },
    { id: 'tables', label: 'Tables and lists', line: 'Tables and lists' },
    { id: 'short', label: 'Short answers', line: 'Short answers' }] },
  { key: 'work', label: 'How it works with me', hint: 'pick any', chips: [
    { id: 'pick', label: 'Give me one pick', line: 'Give me one clear recommendation, not a list of options' },
    { id: 'challenge', label: 'Challenge me', line: 'Challenge me, with care' },
    { id: 'new', label: "Explain like I'm new", line: "Explain things like I'm new to them" }] }
];
const CHIPS = GROUPS.flatMap((g) => g.chips.map((c) => ({ ...c, group: g.key })));
const byId = (id) => CHIPS.find((c) => c.id === id);
export const MAX_OWN = 10;
export const MAX_OWN_LEN = 160;

/* Known chips only, once each, one per pick-one row (the later one wins). */
export function tidyPicks(list) {
  let out = [];
  for (const id of Array.isArray(list) ? list : []) if (byId(id) && !out.includes(id)) out = pick(out, id);
  return out;
}
/* A tap: on, off again, or swapped in a pick-one row. */
export function pick(picks, id) {
  const c = byId(id);
  if (!c) return picks;
  if (picks.includes(id)) return picks.filter((p) => p !== id);
  const one = GROUPS.find((g) => g.key === c.group).one;
  return [...(one ? picks.filter((p) => byId(p).group !== c.group) : picks), id];
}

/* Slider positions (1 to 5) that say the opposite of a chip. */
const CLASH = {
  casual: { key: 'tone', at: [4, 5], label: 'Tone' },
  warm: { key: 'tone', at: [5], label: 'Tone' },
  short: { key: 'detail', at: [4, 5], label: 'Detail' },
  new: { key: 'level', at: [4, 5], label: 'My level' }
};
/* Picked chips that sit out because a slider says otherwise: [{ id, chip, slider }]. */
export function clashes(picks, tune) {
  return picks.filter((id) => CLASH[id] && CLASH[id].at.includes(Number((tune || {})[CLASH[id].key])))
    .map((id) => ({ id, chip: byId(id).label, slider: CLASH[id].label }));
}

/* What the writer reads ('' when nothing is set). */
export function styleText(picks, own, tune) {
  const out = clashes(picks, tune).map((c) => c.id);
  const lines = (keys) => CHIPS.filter((c) => keys.includes(c.group) && picks.includes(c.id) && !out.includes(c.id)).map((c) => c.line);
  const like = lines(['talk', 'layout']), work = [...lines(['work']), ...own];
  return [like.length && 'How I like answers:\n- ' + like.join('\n- '), work.length && 'How to work with me:\n- ' + work.join('\n- ')].filter(Boolean).join('\n\n');
}

/* ---- the one-time move from the old core (USER, SOUL, IDENTITY text boxes) ---- */
const OLD_CHIPS = { 'casual, like a friend': 'casual', 'be direct': 'direct', 'step by step': 'steps', 'visual: tables and lists': 'tables',
  'give one clear recommendation': 'pick', 'challenge me, with care': 'challenge' };
const key = (t) => String(t).trim().toLowerCase().replace(/[.!]+$/, '');
export const isOld = (v) => !!v && ['user', 'soul', 'role', 'identity'].some((f) => typeof v[f] === 'string' && v[f].trim());

/* Style lines become chips where one matches, and your own lines where none does. Facts wait in
   old, each for a Keep or a Toss. Every line lands somewhere, so nothing goes without a tap. */
export function fromOld(v) {
  let picks = [];
  const own = [], old = [];
  const never = (Array.isArray(v.never) ? v.never : []).map(key);
  const keepOwn = (l) => { if (!own.some((o) => key(o) === key(l))) own.push(l); };
  for (const f of ['user', 'soul', 'identity']) {
    /* "Ask before assuming" clashed with every prompt's "start right away" ending. */
    for (const l of thoughtsIn(String(v[f] || '').split('Ask before assuming').join('Ask if something essential is missing'))) {
      if (!isStyle(l, f)) { if (!old.some((o) => key(o.t) === key(l))) old.push(never.includes(key(l)) ? { t: l, never: true } : { t: l }); continue; }
      const id = OLD_CHIPS[key(l)];
      if (id && picks.includes(id)) continue;
      /* Two voices in the old core: the first is the chip, the other stays as your own line. */
      if (id && !(GROUPS[0].chips.some((c) => c.id === id) && picks.some((p) => byId(p).group === 'talk'))) picks = pick(picks, id);
      else keepOwn(l);
    }
  }
  if (typeof v.role === 'string' && v.role.trim()) keepOwn('Be my ' + v.role.trim().toLowerCase());
  return { picks, own, old };
}
