/* 📌 Context referee (Build 4, SPEC LOCKED 12/26, AGT-295): who sees how much of My context.
     - Questions and the grader see all of it. The writer gets WRITER_MAX characters at most, and only
       pieces that pass the relevance filter (relevance.js, #125).
     - Gemini Embedding does that filter's first pass: it ranks pieces and facts against the person's
       words, on the phone, from saved fingerprints. The Read step still makes the call on each piece.
     - Gemini Decision 2 grades: the bench's 6-part rubric, plus yes/no on invented facts, unrelated
       personal facts, and context facts the prompt skipped (at most MAX_ADD get added, with one Undo).
   Pure functions (no storage, no page), so the unit tests and the live page share them. app.js runs the calls. */
import { DG_MODEL, DG_RUBRIC, cosine, pieceText } from './ctxbench.js';
import { isStyle, thoughtsIn } from './relevance.js';
import { fitText } from './savepoints.js';

/* THE pass line for Decision 2 (1 to 5). One place to change it: the app and the bench both read it.
   Flash-Lite, the backup grader, keeps its own line on its own scale (GRADE_PASS in prompts.js). */
export const PASS_LINE = 4.0;
export const WRITER_MAX = 3800;   /* characters of My context the writer may get */
export const MAX_ADD = 2;         /* context facts one auto-fix may add */
export const SHORT_FACTS = 8;     /* saved facts that pass the first look; fewer than this skips it */
const SHORT_LIST = 4;             /* skipped context facts Decision 2 double-checks */
const EMBED_MAX = 90;             /* texts per Embedding call */

/* ---------- fingerprints ---------- */
const DIMS = 768;   /* the model's vectors can be cut short: 768 numbers match about as well as 3,072 */
/* Shrinks a vector to 768 whole numbers from -127 to 127, about 1 KB saved. Matching ignores size, so nothing is lost there. */
export function packVec(values) {
  const v = (values || []).slice(0, DIMS), top = v.reduce((m, x) => Math.max(m, Math.abs(x)), 0) || 1;
  return btoa(String.fromCharCode(...v.map((x) => Math.round((x / top) * 127) + 128)));
}
export function unpackVec(s) { try { return Array.from(atob(s), (c) => c.charCodeAt(0) - 128); } catch (e) { return []; } }

/* Every text of a piece that gets a fingerprint: the whole piece, then each fact in it. */
export function pieceTexts(p) { return [pieceText(p)].concat(thoughtsIn(p.text)); }
/* What this Build sends: the person's words, then anything without a fingerprint yet, in one call. */
export function toEmbed(ask, texts, has) {
  return [String(ask || '').slice(0, 8000)].concat([...new Set(texts)].filter((t) => t && !has(t)).slice(0, EMBED_MAX - 1));
}

/* ---------- first pass ---------- */
/* How close each piece and each fact is to the ask. vec(text): its fingerprint, or nothing. */
export function scoreAll(askVec, pieces, facts, vec) {
  const s = (t) => { const v = vec(t); return v ? cosine(v, askVec) : null; };
  return {
    pieces: Object.fromEntries((pieces || []).map((p) => [p.id, s(pieceText(p))])),
    thoughts: (pieces || []).flatMap((p) => thoughtsIn(p.text).map((t) => ({ id: p.id, t, s: s(t) }))).filter((x) => x.s != null),
    facts: (facts || []).map((f) => s(f.t))
  };
}
const byScore = (a, b) => (b.s == null ? -2 : b.s) - (a.s == null ? -2 : a.s);
/* 1-based numbers, closest first. */
export function closest(scores) { return (scores || []).map((s, i) => ({ n: i + 1, s })).sort(byScore).map((x) => x.n); }

/* A piece that is all about how you like answers. It scores low by topic but matters every time, so it's
   always in. Every line has to be style, and at least one has to be about the answers themselves. */
const ANSWERS = /\b(answers?|repl(?:y|ies)|respon(?:d|ses?)|explain(?:ing)?|tone|jargon|filler|hedging|bullet(?:s| points)?|talk to me|be direct|short and direct|step by step)\b/i;
export function isStylePiece(p) {
  const l = thoughtsIn(p && p.text);
  return l.length > 0 && l.every((t) => isStyle(t)) && l.some((t) => ANSWERS.test(t));
}

/* Which of the pieces that passed don't fit in max: style first, then the closest, whole pieces only.
   The first one always goes (capText shortens it if it's too long by itself), unless a save point already took part of the
   room (shared): then a piece that doesn't fit stays out. Returns the ids left out. */
export function noRoom(pieces, scores, max = WRITER_MAX, shared = false) {
  const order = pieces.map((p, i) => ({ p, i, pin: isStylePiece(p), s: scores ? scores[p.id] : null }))
    .sort((a, b) => b.pin - a.pin || (scores ? byScore(a, b) : 0) || a.i - b.i);
  let len = 0;
  const out = [];
  order.forEach(({ p }, i) => {
    const add = pieceText(p).length + (i ? 2 : 0);
    if ((i || shared) && len + add > max) out.push(p.id); else len += add;
  });
  return out;
}
/* 💾 A save point that's on goes to the writer first (AGT-125). room is what's left for the pieces. */
export function pointShare(point, max = WRITER_MAX) {
  const text = point ? fitText(point.text, max) : '';
  return { text, room: max - text.length };
}
/* Too long even alone: stop at the last whole sentence or line that fits. */
export function capText(text, max = WRITER_MAX) {
  const t = String(text || '');
  if (t.length <= max) return t;
  const cut = t.slice(0, max), at = Math.max(cut.lastIndexOf('\n'), cut.lastIndexOf('. ') + 1);
  return (at > max * 0.5 ? cut.slice(0, at) : cut.slice(0, cut.lastIndexOf(' '))).trim();
}

/* ---------- the grader ---------- */
/* Context facts the prompt may have skipped, closest to the ask first, for Decision 2 to double-check.
   skip: ids of pieces that don't belong here. inPrompt(t): the prompt already says it. */
export function shortList(thoughts, skip, never, inPrompt) {
  return (thoughts || []).filter((x) => !(skip || []).includes(x.id) && !(never || []).includes(x.t) && !isStyle(x.t) && x.t.split(/\s+/).length >= 4 && !inPrompt(x.t))
    .sort(byScore).slice(0, SHORT_LIST).map((x) => x.t);
}

const yn = (instructions) => ({ type: 'noul', instructions });
/* o: { prompt, raw, answers, today, background, leftOut, facts } */
export function refRequest(o) {
  const part = (head, body) => (String(body || '').trim() ? head + '\n' + String(body).trim() : '');
  const input = [
    part("PERSON'S REQUEST (their own words):", o.raw),
    part('THEIR ANSWERS TO FOLLOW-UP QUESTIONS:', (o.answers || []).filter((a) => a && a.answer).map((a) => 'Q: ' + a.question + '\nA: ' + a.answer).join('\n\n')),
    part("TODAY'S DATE (counts as something they said):", o.today),
    part('BACKGROUND THE PERSON GAVE (their saved context; every fact here counts as something they said):', o.background),
    part('LEFT OUT ON PURPOSE (true about them, so never invented, but it has nothing to do with this request; the prompt should not mention it):', o.leftOut),
    part('PROMPT TO GRADE (written for an AI from the request):', o.prompt)
  ].filter(Boolean).join('\n\n');
  const questions = {};
  DG_RUBRIC.forEach((q) => { questions[q.id] = { type: 'score', instructions: q.instructions, criteria: q.criteria }; });
  questions.invented = yn("Does the prompt state a fact, person, device, number, date or requirement about this person or their situation that is not in their request, answers, background, or today's date? A role for the AI, a format, a tone, a suggested way to judge the answer, and correct math on their own numbers do not count.");
  questions.offtopic = yn('Does the prompt state a personal fact about the person (relationships, family, health, beliefs, home life, school, job) that this request has nothing to do with, even if it is true? How they like answers never counts.');
  (o.facts || []).forEach((f, i) => {
    const q = ': "' + f + '"', n = i + 1;
    questions['has_' + n] = yn('Does the prompt already include this fact from the background, in any wording' + q + '?');
    questions['need_' + n] = yn('Would the AI give this person a clearly worse result for this request without knowing this fact' + q + '? If it is a maybe, the answer is no.');
    questions['clash_' + n] = yn('Does this fact disagree with anything in the person\'s request or their answers' + q + '?');
  });
  return { model: DG_MODEL, input, questions };
}

/* The answers as a grade: the average rubric level, held down by an invented or an unrelated fact.
   thin: parts under 3 (missing). weak: under the pass line, weakest first. add: skipped facts worth adding.
   null when an answer is missing, so the backup grader takes it. */
export function refGrade(body, facts, line = PASS_LINE) {
  const a = (body && body.answers) || {};
  const yes = (k) => (a[k] && typeof a[k].noul === 'number' ? a[k].noul >= 0.5 : null);
  const parts = DG_RUBRIC.map((q) => ({ id: q.id, s: a[q.id] && typeof a[q.id].score === 'number' ? a[q.id].score + 1 : null }));
  const invented = yes('invented'), offtopic = yes('offtopic');
  if (parts.some((p) => p.s == null) || invented == null || offtopic == null) return null;
  let craft = parts.reduce((t, p) => t + p.s, 0) / parts.length;
  if (invented) craft = Math.min(craft, 3);
  if (offtopic) craft = Math.min(craft, 3.5);
  craft = Math.round(craft * 100) / 100;
  const low = (n) => parts.filter((p) => p.s < n).sort((x, y) => x.s - y.s).map((p) => p.id);
  return {
    by: 'decision', bar: line, craft, pass: craft >= line, invented, offtopic, rearranged: false, broke: [],
    missing: low(3), weak: craft >= line ? [] : low(line).slice(0, 3), judged: DG_RUBRIC.map((q) => q.id),
    add: (facts || []).filter((f, i) => yes('has_' + (i + 1)) === false && yes('need_' + (i + 1)) === true && yes('clash_' + (i + 1)) === false).slice(0, MAX_ADD)
  };
}

/* The auto-fix call: only new lines, only these facts. */
export function addFactsPrompt(prompt, facts, raw, answers) {
  const a = (answers || []).filter((x) => x && x.answer);
  return [
    'ADD FACTS STEP. The prompt below left out something the person already saved about this. Add each fact listed as one short new line, in the same voice as the prompt, where it fits best.',
    "Keep every existing line exactly as written, word for word, in the same order. Add nothing except these facts. If a fact disagrees with the person's own words below, leave it out: their words win. Output only the full prompt: no title, no commentary, and no code fences.",
    '', 'FACTS TO ADD:', ...facts.map((f) => '- ' + f),
    '', "PERSON'S WORDS:", '"""', raw, ...a.map((x) => x.question + ' ' + x.answer), '"""',
    '', 'PROMPT:', '"""', prompt, '"""'
  ].join('\n');
}
/* Undo after the prompt changed again: takes out just the lines the auto-fix added. */
export function withoutAdded(now, before, after) {
  const count = (t) => t.split('\n').reduce((m, l) => m.set(l, (m.get(l) || 0) + 1), new Map());
  const had = count(before), added = count(after);
  had.forEach((n, l) => { if (added.has(l)) added.set(l, added.get(l) - n); });
  return now.split('\n').filter((l) => { const n = l.trim() ? added.get(l) || 0 : 0; if (n > 0) { added.set(l, n - 1); return false; } return true; }).join('\n');
}
