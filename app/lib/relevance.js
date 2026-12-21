/* The relevance filter (#125 Build 1, SPEC LOCKED 12/21): what a prompt may know about you.
   Why: "I like my partner to be hardworking" landed in a prompt about making a Shortcut, because
   Your core went into every prompt whole.

   - Style (how you like answers, how the AI should act, its role) always goes in.
   - A fact about you goes in only if this prompt would be worse without it. A maybe stays out.
     MAX_USED per prompt, from Your core and Tailored to you combined.
   - A My context piece you picked gets the same test. A skipped one is said out loud, with Use it anyway.
   The Read call that already runs does the picking, so there's no extra call. No key: style only.

   Pure functions (no storage, no page), so the unit tests and the live page share them. When this
   can't tell style from a fact it says fact: a fact still gets in when it matters, but a fact
   mistaken for style would land in every prompt. */

export const MAX_USED = 2;

const clean = (l) => String(l || '').replace(/^\s*[-*•]\s*/, '').replace(/\s+/g, ' ').trim();
const key = (l) => clean(l).toLowerCase().replace(/[.!]+$/, '');

/* Tap-to-add lines from Your core that are style, word for word. The rest of the chips
   (Student, Parent, Save money where I can...) are facts about the person. */
const STYLE_CHIPS = new Set(['Short and direct', 'Visual: tables and lists', 'Step by step', 'Casual, like a friend', 'Explain the why',
  'Progress over perfection', 'Keep it simple', 'Learn by doing',
  'Be direct', 'Challenge me, with care', 'No hedging or filler', 'Ask if something essential is missing', 'Give one clear recommendation',
  'Use plain words, no jargon', 'Keep me accountable', 'Celebrate wins briefly'].map(key));
/* Words about the answer itself. */
const ABOUT_ANSWERS = /\b(answers?|repl(?:y|ies)|respon(?:d|ses?)|explain(?:ed|ing)?|explanations?|tone|format(?:ting)?|tables?|lists?|bullets?|bullet points|headings?|visuals?|diagrams?|examples?|step[- ]by[- ]step|jargon|plain (?:words|english|language)|emojis?|filler|hedging|wordy|concise|summar(?:y|ies|ize)|recommendations?|paragraphs?|sentences?|learn best)\b/i;
/* Someone in the person's life: always a fact, whatever else the line says. */
const PEOPLE = /\b(?:my|a|our)\s+(?:\w+\s+)?(?:partner|wife|husband|spouse|girlfriend|boyfriend|fianc[eé]e?|ex|kids?|son|daughter|baby|mom|mum|mother|dad|father|parents?|sister|brother|family|friends?|roommate|boss|coworkers?)\b|\b(?:dating|relationship|married|divorced)\b/i;
const AI_PARTNER = /\b(?:accountability|thinking|study|sparring|writing|planning)[- ]partner\b/gi;
const LIKE_FRIEND = /\blike a (?:\w+ )?friend\b/gi;   /* "Talk to me like a friend" is about the AI */
/* Starts with the person: "I live...", "My job...", "We have...". */
const ABOUT_ME = /^(?:i|i['’](?:m|ve|d|ll)|im|my|we|we['’]re|our|me)\b/i;

/* field: 'user' (About you), 'soul' (How the AI should act), 'identity' (what the AI's role means). */
export function isStyle(line, field) {
  const l = clean(line);
  if (!l) return false;
  if (STYLE_CHIPS.has(key(l))) return true;
  if (PEOPLE.test(l.replace(AI_PARTNER, '').replace(LIKE_FRIEND, ''))) return false;
  if (ABOUT_ANSWERS.test(l)) return true;
  return field === 'soul' && !ABOUT_ME.test(l);   /* "Be honest even when it stings" */
}

/* One thought per item: lines, then sentences ("I'm a student. I learn best from visuals."). */
export function thoughtsIn(text) {
  return String(text || '').split(/\r?\n/).flatMap((l) => clean(l).replace(/([.!?])\s+(?=[A-Z])/g, '$1\n').split('\n')).map(clean).filter(Boolean);
}

/* Your core, sorted: { style: plain text ('' when none), facts: [line] }. */
export function sortCore(c) {
  const like = [], act = [], role = [], facts = [];
  const sort = (text, field, into) => thoughtsIn(text).forEach((l) => (isStyle(l, field) ? into : facts).push(l));
  sort(c.user, 'user', like);
  sort(c.soul, 'soul', act);
  sort(c.identity, 'identity', role);
  const parts = [];
  if (like.length) parts.push('How I like answers:\n- ' + like.join('\n- '));
  if (act.length) parts.push('How to work with me:\n- ' + act.join('\n- '));
  if (c.role || role.length) parts.push('Your role with me:' + (c.role ? ' ' + c.role + '.' : '') + (role.length ? '\n- ' + role.join('\n- ') : ''));
  return { style: parts.join('\n\n'), facts };
}

/* Every fact that could go in, each once: [{ t, src: 'memory' | 'core' }]. */
export function factList(memoryFacts, coreFacts) {
  const seen = new Set(), out = [];
  const add = (src) => (t) => { const k = key(t); if (k && !seen.has(k)) { seen.add(k); out.push({ t: clean(t), src }); } };
  (memoryFacts || []).forEach(add('memory'));
  (coreFacts || []).forEach(add('core'));
  return out;
}
export const numbered = (facts) => (facts || []).map((f, i) => (i + 1) + '. ' + f.t).join('\n');

/* 1-based numbers from the Read answer, in its order, junk and repeats ignored. */
function nums(list, count) {
  return [...new Set((Array.isArray(list) ? list : []).map((n) => parseInt(n, 10)))].filter((n) => n >= 1 && n <= count);
}
export function pickFacts(facts, picked) { return nums(picked, facts.length).slice(0, MAX_USED).map((n) => facts[n - 1].t); }
/* Picked context pieces the Read step says don't matter here. No answer: every piece stays, because the person picked it. */
export function skippedPieces(pieces, skipped) { return nums(skipped, pieces.length).map((n) => ({ id: pieces[n - 1].id, title: String(pieces[n - 1].title || '').trim() || 'Context' })); }

export const sameFact = (a, b) => key(a) === key(b);
