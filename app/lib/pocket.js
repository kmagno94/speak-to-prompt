/* 🗂️ Pal's Pocket (#121, SPEC LOCKED 12/16, all 5 rounds; merges AGT-35 Thought shelf and AGT-74 Prompt drawer).
   One opt-in place on this phone that keeps two things:
     💭 thoughts: words not built yet (📌 Save for later, Add to it, Build it). Up to 10.
     ✨ kept prompts: a finished prompt you keep with 📌 Keep in Pocket (v2.1.176; Build it keeps by itself), with the same 📝 note the finished prompt
        shows (v2.1.175: title, summary, key ideas, to-dos, open questions, your answers, your words), so you get
        the full picture back (Copy, Use again, Delete). Up to 12 (Kevin 12/16: fewer, so people keep what matters);
        the 13th pushes the oldest out, with a heads-up.
   Build it moves a thought to the prompts side (the thought leaves, the finished prompt is kept).
   Off by default: nothing is saved until the person turns it on. No app-side auto-delete: things stay
   until built, tossed or deleted. Cards crumple with age instead (round 4): 3+ days a few wrinkles,
   7+ days a crumpled ball asking Still want this one? (Keep flattens it, Toss deletes it).
   The thought clock starts when saved and resets on Add to it; the prompt clock starts when built
   and resets on Copy or Use again.
   Every piece is capped at My context's 6,000 character hard stop. A kept prompt holds its title, the
   prompt and its note (all of the note's parts together capped at 6,000, your words trimmed first), so a
   full Pocket (10 thoughts and 12 prompts with notes, all at the cap) still fits Move's 120,000 QR drop
   (tests/pocket.test.mjs).
   The Secret spotter (#99) runs before anything is kept.
   Plain JS, so Node runs the tests; pocket.svelte.js holds the live state. */
import { findSecrets, blankOut, secretNames } from './secrets.js';

export const POCKET_KEY = 'stp-pocket';
export const LAST_KEY = 'stp-last3';
export const MAX_LAST = 3;
export const MAX_THOUGHTS = 10;
export const MAX_PROMPTS = 12;
export const PIECE_MAX = 6000;
export const MAX_PARTS = 20;
const DAY = 86400000;
export const WRINKLE_MS = 3 * DAY;
export const BALL_MS = 7 * DAY;

const isObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
const str = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');
const time = (v) => (Number.isFinite(Number(v)) && Number(v) > 0 && Number(v) < 4e12 ? Math.floor(Number(v)) : 0);
let seq = 0;
export const newId = (now = Date.now()) => now.toString(36) + (seq++ % 1296).toString(36).padStart(2, '0') + Math.random().toString(36).slice(2, 5);

export const empty = () => ({ on: true, thoughts: [], prompts: [] });

/* Rebuilt in the exact saved shape. Used on every read, and by Move's safety pass (carry.js tidy). null when it isn't a Pocket. */
export function tidyPocket(x) {
  if (!isObj(x)) return null;
  const thoughts = (Array.isArray(x.thoughts) ? x.thoughts : []).filter(isObj).map((t) => {
    const parts = (Array.isArray(t.parts) ? t.parts : []).filter((p) => isObj(p) && typeof p.text === 'string' && p.text.trim())
      .slice(0, MAX_PARTS).map((p) => ({ text: p.text.slice(0, PIECE_MAX), at: time(p.at) }));
    return parts.length ? { id: str(t.id, 40) || newId(), parts, at: time(t.at) || parts[parts.length - 1].at } : null;
  }).filter(Boolean).slice(0, MAX_THOUGHTS);
  const prompts = (Array.isArray(x.prompts) ? x.prompts : []).filter((p) => isObj(p) && typeof p.prompt === 'string' && p.prompt.trim())
    .slice(0, MAX_PROMPTS).map((p) => ({ id: str(p.id, 40) || newId(), title: str(p.title, 80), prompt: p.prompt.slice(0, PIECE_MAX), note: tidyNote(p.note), made: time(p.made), at: time(p.at) || time(p.made) }));
  return { on: true, thoughts, prompts };
}

export function parsePocket(raw) {
  if (typeof raw !== 'string' || !raw) return null;
  try { return tidyPocket(JSON.parse(raw)); } catch (e) { return null; }
}

/* The 📝 note kept with a prompt: the same parts NoteCard.svelte shows under a finished prompt (lib/note.svelte.js).
   An older Pocket kept the note as plain words (v2.1.173): that becomes { words }. null when there's nothing in it.
   All its text together stays under 6,000 characters (see the trim order below). */
const NOTE_LIST = 12;
const strList = (v, max) => (Array.isArray(v) ? v : []).filter((x) => typeof x === 'string' && x.trim()).slice(0, NOTE_LIST).map((x) => x.slice(0, max));
export function tidyNote(n) {
  if (typeof n === 'string') n = { words: n };
  if (!isObj(n)) return null;
  const out = {
    headline: str(n.headline, 120), summary: str(n.summary, 1500),
    keyIdeas: strList(n.keyIdeas, 300), actionItems: strList(n.actionItems, 300), unknowns: strList(n.unknowns, 300),
    answers: (Array.isArray(n.answers) ? n.answers : []).filter((a) => isObj(a) && typeof a.a === 'string' && a.a.trim()).slice(0, NOTE_LIST)
      .map((a) => ({ q: str(a.q, 200), a: a.a.slice(0, 600) })),
    words: str(n.words, PIECE_MAX), clean: !!n.clean
  };
  const size = () => out.headline.length + out.summary.length + out.words.length
    + [out.keyIdeas, out.actionItems, out.unknowns].reduce((t, l) => t + l.join('').length, 0)
    + out.answers.reduce((t, a) => t + a.q.length + a.a.length, 0);
  /* Too long: the extras go first (open questions, key ideas), then your words down to 2,000, then your answers and
     to-dos, then the rest of your words. The headline and the summary stay. */
  const over = () => size() - PIECE_MAX;
  const pop = (k) => { while (over() > 0 && out[k].length) out[k].pop(); };
  const cut = (keep) => { if (over() > 0) out.words = out.words.slice(0, Math.max(keep, out.words.length - over())); };
  pop('unknowns'); pop('keyIdeas'); cut(2000); pop('answers'); pop('actionItems'); cut(0);
  if (over() > 0) out.summary = out.summary.slice(0, Math.max(0, out.summary.length - over()));
  const any = out.headline || out.summary || out.words || out.keyIdeas.length || out.actionItems.length || out.unknowns.length || out.answers.length;
  return any ? out : null;
}
/* Secret spotter on every bit of the note before it's kept. */
function cleanNote(n) {
  const t = tidyNote(n);
  if (!t) return null;
  const c = (s) => (s ? clean(s).text : s);
  return tidyNote({ ...t, headline: c(t.headline), summary: c(t.summary), words: c(t.words), keyIdeas: t.keyIdeas.map(c), actionItems: t.actionItems.map(c),
    unknowns: t.unknowns.map(c), answers: t.answers.map((a) => ({ q: c(a.q), a: c(a.a) })) });
}

export const count = (pk) => (pk ? pk.thoughts.length + pk.prompts.length : 0);
const thoughtChars = (t) => t.parts.reduce((n, p) => n + p.text.length, 0);

/* Secret spotter first: a password, key, card or SSN is blanked out before anything is kept. */
function clean(text) {
  const found = findSecrets(text);
  return found.length ? { text: blankOut(text, found), secret: secretNames(found) } : { text, secret: '' };
}

/* 📌 Save for later. { pk, ok, why, secret, id }: why is 'empty' | 'full' | 'long'. */
export function addThought(pk, raw, now = Date.now()) {
  const words = String(raw || '').trim();
  if (!words) return { pk, ok: false, why: 'empty' };
  if (pk.thoughts.length >= MAX_THOUGHTS) return { pk, ok: false, why: 'full' };
  const { text, secret } = clean(words);
  if (text.length > PIECE_MAX) return { pk, ok: false, why: 'long' };
  const id = newId(now);
  return { pk: { ...pk, thoughts: [{ id, parts: [{ text, at: now }], at: now }, ...pk.thoughts] }, ok: true, secret, id };
}

/* Add to it: a new piece, with its own time; the thought's clock starts over and it moves to the top. */
export function addPart(pk, id, raw, now = Date.now()) {
  const words = String(raw || '').trim();
  const t = pk.thoughts.find((x) => x.id === id);
  if (!t) return { pk, ok: false, why: 'gone' };
  if (!words) return { pk, ok: false, why: 'empty' };
  const { text, secret } = clean(words);
  if (thoughtChars(t) + text.length > PIECE_MAX || t.parts.length >= MAX_PARTS) return { pk, ok: false, why: 'long' };
  const next = { ...t, parts: [...t.parts, { text, at: now }], at: now };
  return { pk: { ...pk, thoughts: [next, ...pk.thoughts.filter((x) => x.id !== id)] }, ok: true, secret, id };
}

/* v2.1.180 (Kevin 12/18: "just drop the text back into the text box... no need to make it two separate entities"):
   Add to it puts the thought's words back in the box; saving replaces the thought with what the box says now, as one
   piece. It keeps its spot in line (moves to the top) and its clock starts over. An older thought with several pieces
   becomes one. */
export function editThought(pk, id, raw, now = Date.now()) {
  const words = String(raw || '').trim();
  const t = pk.thoughts.find((x) => x.id === id);
  if (!t) return { pk, ok: false, why: 'gone' };
  if (!words) return { pk, ok: false, why: 'empty' };
  const { text, secret } = clean(words);
  if (text.length > PIECE_MAX) return { pk, ok: false, why: 'long' };
  const next = { ...t, parts: [{ text, at: now }], at: now };
  return { pk: { ...pk, thoughts: [next, ...pk.thoughts.filter((x) => x.id !== id)] }, ok: true, secret, id };
}

/* What goes back in the box for editing: the words only, pieces on their own lines, no times. */
export const editText = (t) => (t && t.parts.length ? t.parts.map((p) => p.text).join('\n') : '');

/* "Thu, Dec 4, 8:05 AM": weekday and date, so "tomorrow" in an old piece still reads right. */
export function stamp(at) {
  try { return new Date(at).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }); } catch (e) { return ''; }
}

/* What Build it puts in the box: one piece as is; several pieces each start with their time. */
export function thoughtText(t) {
  if (!t || !t.parts.length) return '';
  if (t.parts.length === 1) return t.parts[0].text;
  return t.parts.map((p) => '(' + stamp(p.at) + ') ' + p.text).join('\n');
}

/* A finished prompt, while the Pocket is on. The same prompt twice just moves to the top with a fresh clock.
   { pk, kept, dropped, why }: dropped is the oldest prompt that made room; why 'long' when over 6,000 characters. */
export function keepPrompt(pk, { prompt, title, note }, now = Date.now()) {
  const p = String(prompt || '').trim();
  if (!p) return { pk, kept: false, why: 'empty' };
  const text = clean(p).text;
  if (text.length > PIECE_MAX) return { pk, kept: false, why: 'long' };
  /* The 📝 note it came from, through the Secret spotter too; trimmed to the cap rather than dropped. */
  const words = cleanNote(note);
  const same = pk.prompts.find((x) => x.prompt === text);
  if (same) return { pk: { ...pk, prompts: [{ ...same, note: same.note || words, at: now }, ...pk.prompts.filter((x) => x !== same)] }, kept: true, again: true };
  let prompts = [{ id: newId(now), title: str(String(title || '').trim(), 80), prompt: text, note: words, made: now, at: now }, ...pk.prompts];
  let dropped = null;
  if (prompts.length > MAX_PROMPTS) {
    /* The oldest by when it was built goes, never one just copied or used again. */
    const oldest = prompts.slice(1).reduce((a, b) => (b.made < a.made ? b : a));
    dropped = oldest;
    prompts = prompts.filter((x) => x !== oldest);
  }
  return { pk: { ...pk, prompts }, kept: true, dropped };
}

/* 🕒 Keep my last 3 prompts (AGT-297 slice 9, SPEC LOCKED 12/29): a safety net for everyone, on every path. The newest 3 finished
   prompts, each with its 📝 note. Its own switch and its own key, so it works with the Pocket off, never counts toward the 12 and
   never pushes out a prompt kept on purpose. A list means on (it can be empty); null means off, and nothing is saved. */
export function tidyLast(x) {
  if (!isObj(x) || !Array.isArray(x.prompts)) return null;
  return { on: true, prompts: x.prompts.filter((p) => isObj(p) && typeof p.prompt === 'string' && p.prompt.trim())
    .slice(0, MAX_LAST).map((p) => ({ id: str(p.id, 40) || newId(), title: str(p.title, 80), prompt: p.prompt.slice(0, PIECE_MAX), note: tidyNote(p.note), at: time(p.at) })) };
}
export function parseLast(raw) {
  if (typeof raw !== 'string' || !raw) return null;
  try { return tidyLast(JSON.parse(raw)); } catch (e) { return null; }
}
/* A finished one goes on top and the 4th falls off. instead: the id this same build already saved (a stronger rewrite takes its place).
   The Secret spotter runs first. Over 6,000 characters it isn't kept, since a cut prompt would be a broken one. { last, id } */
export function addLast(last, { prompt, title, note }, instead = '', now = Date.now()) {
  const text = clean(String(prompt || '').trim()).text;
  if (!text || text.length > PIECE_MAX) return { last, id: '' };
  const id = newId(now);
  const rest = last.prompts.filter((p) => p.id !== instead && p.prompt !== text);
  return { last: { on: true, prompts: [{ id, title: str(clean(String(title || '').trim()).text, 80), prompt: text, note: cleanNote(note), at: now }, ...rest].slice(0, MAX_LAST) }, id };
}
/* Move's Merge: the newest 3 from both phones, the same prompt once. */
export function mergeLast(a, b) {
  const all = [];
  for (const p of [...(tidyLast(a)?.prompts || []), ...(tidyLast(b)?.prompts || [])]) if (!all.some((m) => m.prompt === p.prompt)) all.push(p);
  return { on: true, prompts: all.sort((m, n) => n.at - m.at).slice(0, MAX_LAST) };
}

/* Keep (flattens), Copy and Use again: the clock starts over. */
export function touch(pk, kind, id, now = Date.now()) {
  const list = kind === 'thought' ? 'thoughts' : 'prompts';
  return { ...pk, [list]: pk[list].map((x) => (x.id === id ? { ...x, at: now } : x)) };
}
export function toss(pk, kind, id) {
  const list = kind === 'thought' ? 'thoughts' : 'prompts';
  return { ...pk, [list]: pk[list].filter((x) => x.id !== id) };
}
/* Undo a toss: back in its old spot, unless it's there already or its place has been taken. */
export function putBack(list, item, at, max) {
  return list.length >= max || list.some((x) => x.id === item.id) ? list : [...list.slice(0, at), item, ...list.slice(at)];
}

/* Round 4: flat, wrinkled (3+ days), or a crumpled ball (7+ days). Never deletes on its own. */
export function ageOf(at, now = Date.now()) {
  const d = now - (at || now);
  return d >= BALL_MS ? 'ball' : d >= WRINKLE_MS ? 'wrinkled' : 'flat';
}
export function ago(at, now = Date.now()) {
  const d = Math.max(0, now - at), days = Math.floor(d / DAY);
  if (d < 60000) return 'just now';
  if (d < 3600000) { const m = Math.floor(d / 60000); return m + (m === 1 ? ' minute ago' : ' minutes ago'); }
  if (days < 1) { const h = Math.floor(d / 3600000); return h + (h === 1 ? ' hour ago' : ' hours ago'); }
  return days === 1 ? 'yesterday' : days + ' days ago';
}

/* Move's Merge (keep both): every thought and prompt from each side once, newest first, within the caps. */
export function mergePocket(a, b) {
  const x = tidyPocket(a) || { on: false, thoughts: [], prompts: [] }, y = tidyPocket(b) || { on: false, thoughts: [], prompts: [] };
  const key = (t) => t.parts.map((p) => p.text.trim().toLowerCase()).join('\n');
  const thoughts = x.thoughts.slice();
  for (const t of y.thoughts) if (!thoughts.some((m) => m.id === t.id || key(m) === key(t))) thoughts.push(t);
  const prompts = x.prompts.slice();
  for (const p of y.prompts) if (!prompts.some((m) => m.id === p.id || m.prompt === p.prompt)) prompts.push(p);
  thoughts.sort((m, n) => n.at - m.at);
  prompts.sort((m, n) => n.at - m.at);
  return { on: true, thoughts: thoughts.slice(0, MAX_THOUGHTS), prompts: prompts.slice(0, MAX_PROMPTS) };
}

/* Round 5: the 🔗 drop-in link, jumblepal.com/#pocket=words. The words, or null when the address isn't one. */
export function dropWords(hash) {
  const h = String(hash || '');
  if (!h.startsWith('#pocket=')) return null;
  let w = h.slice(8).replace(/\+/g, ' ');
  try { w = decodeURIComponent(w); } catch (e) {}
  w = w.replace(/\s+\n/g, '\n').trim();
  return w ? w.slice(0, PIECE_MAX) : null;
}
