/* The cooking show (Package E1, SPEC LOCKED 12/08): pure helpers for CookPot.svelte and the recipe card.
   Everything here runs on the phone from the words already in the box. No model calls, nothing saved,
   nothing sent: the spotted words only ever show on this screen, and the recipe card keeps counts only.
   Golden rule: the show follows the real pipeline steps and never holds a finished prompt. */

/* Real cooking step (app.js setSteps) to act: 1 Into the pot (Read, and the questions), 2 Fish out the junk
   (Clean), 3 Steam rises (Write), 4 Taste test (Polish + Check), 5 plated. */
const ACT = { read: 1, ask: 1, clean: 2, write: 3, polish: 4, check: 4, ready: 5 };
export function actFor(step, done) { return done ? 5 : ACT[step] || 1; }

export const ACT_MIN_MS = 1400;   /* each act shows at least this long while the prompt is still cooking */
export const ACT_FAST_MS = 500;   /* prompt done early: the acts left fast-forward at 0.5s each */

export const ACT_NAMES = ['', 'Into the pot', 'Fish out the junk', 'Steam rises', 'Taste test'];

/* Act 1: names, numbers and dates in your words glow as tiles ("Pal spotted: ..."). Up to 3. */
const MONTHS = 'jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?';
const DAYS = 'monday|tuesday|wednesday|thursday|friday|saturday|sunday|today|tomorrow|tonight';
const NOT_NAME = new Set(['I', 'Im', 'Ill', 'Ive', 'Id', 'Ok', 'Okay', 'So', 'And', 'But', 'The', 'A', 'An', 'Um', 'Uh', 'Like', 'Yeah', 'Hey', 'Hi', 'Please', 'Thanks', 'Lol', 'My', 'It', 'This', 'That', 'We', 'You']);
export function spotted(raw, max = 3) {
  const t = String(raw || '').slice(0, 4000), out = [], seen = new Set();
  const add = (s) => { s = s.trim().replace(/[.,!?;:]+$/, ''); const k = s.toLowerCase(); if (s && s.length <= 24 && !seen.has(k)) { seen.add(k); out.push(s); } };
  const dateRe = new RegExp('\\b(?:(?:' + MONTHS + ')\\.? \\d{1,2}(?:st|nd|rd|th)?|\\d{1,2}(?:st|nd|rd|th)? of (?:' + MONTHS + ')|' + DAYS + ')\\b', 'gi');
  const numRe = /\$\d[\d,]*(?:\.\d+)?|\b\d{1,2}(?::\d{2})?\s?(?:am|pm)\b|\b\d[\d,]*(?:\.\d+)?\s?(?:%|percent|k\b)?/gi;
  for (const m of t.matchAll(dateRe)) add(m[0]);
  for (const m of t.matchAll(numRe)) add(m[0]);
  /* Names: a capitalized word that doesn't start a sentence. */
  for (const m of t.matchAll(/(^|[^.!?\n]\s)([A-Z][a-z]{1,15}(?:\s[A-Z][a-z]{1,15})?)\b/g)) {
    const w = m[2].replace(/'/g, '');
    if (!m[1] || NOT_NAME.has(w.split(' ')[0])) continue;
    if (new RegExp('^(?:' + MONTHS + '|' + DAYS + ')$', 'i').test(w)) continue;
    add(m[2]);
  }
  return out.slice(0, max);
}

/* Act 2: the junk Pal flicks into the trash can ("Tossed N ums"). "like" only counts as filler next to a comma. */
const FILLER = /\b(?:u+m+|u+h+m*|erm|lol|lmao|haha+|you know|i mean|so yeah)\b|,\s*like\b|\blike,/gi;
export function fillerCount(raw) { return (String(raw || '').match(FILLER) || []).length; }

export function tossedLine(n) { return n ? 'Tossed ' + n + (n === 1 ? ' um' : ' ums') : 'No ums to toss, clean words!'; }
export function spottedLine(list) { return list.length ? 'Pal spotted: ' + list.join(', ') : 'Pal is reading your words'; }

/* Past a minute: Pal rotates one-line prompt tips. */
export const TIPS = [
  'Tip: say who it\'s for and the AI aims better.',
  'Tip: one example beats three adjectives.',
  'Tip: name the format you want, like a list or a table.',
  'Tip: numbers and dates keep answers honest.',
  'Tip: say what to skip, not just what to do.',
  'Tip: short and specific beats long and vague.'
];
export function tipAt(secs) { return TIPS[Math.floor(Math.max(0, secs - 60) / 6) % TIPS.length]; }
export function secsOf(clock) { const m = /^(\d+):(\d\d)$/.exec(String(clock || '').trim()); return m ? Number(m[1]) * 60 + Number(m[2]) : 0; }

/* The recipe card at plating: real counts only. facts kept = spotted words that made it into the prompt. */
export function recipeFor(raw, prompt, asks) {
  const p = String(prompt || '').toLowerCase(), list = spotted(raw, 12);
  return { facts: list.filter((s) => p.includes(s.toLowerCase())).length, asks: asks || 0, ums: fillerCount(raw) };
}
const n = (k, one, many) => k + ' ' + (k === 1 ? one : many);
export function recipeLine(r) { return [n(r.facts, 'fact kept', 'facts kept'), n(r.asks, 'ask', 'asks'), n(r.ums, 'um tossed', 'ums tossed')].join(', '); }
