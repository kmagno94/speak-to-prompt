/* 🗂️ Pal's Pocket (#121, app/lib/pocket.js): the rules on their own. The screens run in tests/smoke.mjs ("pal's pocket:"). */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { tidyNote, empty, addThought, addPart, editThought, editText, thoughtText, keepPrompt, touch, toss, putBack, ageOf, ago, tidyPocket, parsePocket, mergePocket, dropWords, count,
  addLast, parseLast, tidyLast, mergeLast, MAX_LAST, MAX_THOUGHTS, MAX_PROMPTS, PIECE_MAX, WRINKLE_MS, BALL_MS } from '../app/lib/pocket.js';
import { tidyPoints, MAX as POINTS_MAX, SECTIONS } from '../app/lib/savepoints.js';
import { collect, accept, merge, putIn, summary, hasStuff, sealDrop, openDrop, newDrop, toCode, fromCode, newPin, CARRY_KEYS, NEVER } from '../app/lib/carry.js';

const T0 = Date.UTC(2026, 11, 14, 13, 5);   // Mon Dec 14, 8:05 AM Eastern
const DAY = 86400000;

test('save, add to it, and Build it text: one piece as is, several pieces each with their weekday and time', () => {
  let r = addThought(empty(), '  party for Leo saturday ', T0);
  assert.ok(r.ok);
  const id = r.id;
  assert.equal(thoughtText(r.pk.thoughts[0]), 'party for Leo saturday');
  r = addPart(r.pk, id, '12 kids and one needs gluten free', T0 + DAY);
  assert.ok(r.ok);
  assert.equal(r.pk.thoughts[0].at, T0 + DAY, 'Add to it starts the clock over');
  process.env.TZ = 'America/New_York';
  const text = thoughtText(r.pk.thoughts[0]);
  assert.match(text, /^\(Mon, Dec 14, \d{1,2}:05 [AP]M\) party for Leo saturday\n\(Tue, Dec 15, \d{1,2}:05 [AP]M\) 12 kids/);
  assert.equal(addThought(empty(), '   ').ok, false);
});

test('10 thoughts max, no auto drop; 6,000 characters a piece', () => {
  let pk = empty();
  for (let i = 0; i < MAX_THOUGHTS; i++) pk = addThought(pk, 'thought ' + i, T0 + i).pk;
  const r = addThought(pk, 'one more', T0 + 99);
  assert.equal(r.ok, false); assert.equal(r.why, 'full'); assert.equal(r.pk.thoughts.length, 10);
  assert.equal(addThought(empty(), 'x'.repeat(PIECE_MAX + 1)).why, 'long');
  const one = addThought(empty(), 'x'.repeat(PIECE_MAX - 5)).pk;
  assert.equal(addPart(one, one.thoughts[0].id, 'more words').why, 'long', 'a whole thought stays under the cap');
});

test('the Secret spotter runs before anything is kept', () => {
  const r = addThought(empty(), 'wifi password: Tiger!2291 for the sitter', T0);
  assert.ok(r.ok && r.secret === 'a password');
  assert.ok(!JSON.stringify(r.pk).includes('Tiger!2291') && /\[removed\]/.test(r.pk.thoughts[0].parts[0].text));
  const k = keepPrompt(empty(), { prompt: 'Use key AIza' + 'A'.repeat(35) + ' to test', title: 't' }, T0);
  assert.ok(!JSON.stringify(k.pk).includes('AIzaAAA'), 'kept prompts are cleaned too');
});

test('kept prompts: newest first, the same prompt once, the 13th pushes out the oldest with a heads-up; each keeps its note', () => {
  let pk = empty();
  for (let i = 0; i < MAX_PROMPTS; i++) pk = keepPrompt(pk, { prompt: 'Prompt number ' + i, title: 'P' + i, note: 'note ' + i }, T0 + i * 1000).pk;
  assert.equal(MAX_PROMPTS, 12); assert.equal(pk.prompts.length, 12); assert.equal(pk.prompts[0].title, 'P11');
  assert.equal(pk.prompts[0].note.words, 'note 11', 'the note it came from is kept with it');
  assert.equal(JSON.stringify(keepPrompt(empty(), { prompt: 'p', note: { summary: 'card 4111 1111 1111 1111', words: 'my card 4111 1111 1111 1111 ok', actionItems: ['pay with 4111 1111 1111 1111'] } }).pk.prompts[0].note).includes('4111 1111'), false, 'the note goes through the Secret spotter');
  assert.equal(tidyPocket({ prompts: [{ prompt: 'p', note: 'n'.repeat(PIECE_MAX + 50) }] }).prompts[0].note.words.length, PIECE_MAX, 'notes are capped');
  assert.equal(tidyPocket({ prompts: [{ prompt: 'p' }] }).prompts[0].note, null, 'older prompts with no note still load');
  const again = keepPrompt(pk, { prompt: 'Prompt number 3', title: 'P3' }, T0 + 50000);
  assert.ok(again.again && again.pk.prompts.length === 12 && again.pk.prompts[0].title === 'P3' && again.pk.prompts[0].note.words === 'note 3', 'the same prompt just moves up');
  pk = touch(pk, 'prompt', pk.prompts[11].id, T0 + 60000);   // P0 copied: its clock starts over, but it's still the oldest built
  const r = keepPrompt(pk, { prompt: 'Prompt number 12', title: 'P12' }, T0 + 70000);
  assert.ok(r.kept && r.dropped && r.dropped.title === 'P0', 'the oldest built goes: ' + (r.dropped && r.dropped.title));
  assert.equal(r.pk.prompts.length, 12); assert.equal(r.pk.prompts[0].title, 'P12');
  assert.equal(keepPrompt(empty(), { prompt: 'x'.repeat(PIECE_MAX + 1) }).why, 'long');
});

test('crumple states by age: flat, wrinkled at 3 days, a ball at 7; Keep flattens; Toss deletes; never deletes on its own', () => {
  assert.equal(ageOf(T0, T0 + 2 * DAY), 'flat');
  assert.equal(ageOf(T0, T0 + WRINKLE_MS), 'wrinkled');
  assert.equal(ageOf(T0, T0 + BALL_MS + 1), 'ball');
  let pk = addThought(empty(), 'old idea', T0).pk;
  const later = T0 + 40 * DAY;
  assert.equal(tidyPocket(pk).thoughts.length, 1, 'still there after 40 days');
  pk = touch(pk, 'thought', pk.thoughts[0].id, later);
  assert.equal(ageOf(pk.thoughts[0].at, later), 'flat', 'Keep flattens it');
  assert.equal(toss(pk, 'thought', pk.thoughts[0].id).thoughts.length, 0);
  assert.equal(ago(T0, T0 + DAY + 5), 'yesterday'); assert.equal(ago(T0, T0 + 3 * DAY), '3 days ago');
});

test('tidy: a broken or crafted Pocket is rebuilt in shape, extra fields dropped', () => {
  assert.equal(parsePocket('nope'), null); assert.equal(parsePocket(''), null); assert.equal(tidyPocket([1]), null);
  const pk = tidyPocket({ evil: 1, thoughts: [{ id: 'a', parts: [{ text: 'hi', at: 5, x: 1 }, { text: '' }], hack: 1 }, 'x'], prompts: [{ prompt: 'p', title: 5, at: 'no' }, { prompt: '' }] });
  assert.deepEqual(Object.keys(pk).sort(), ['on', 'prompts', 'thoughts']);
  assert.deepEqual(pk.thoughts[0], { id: 'a', parts: [{ text: 'hi', at: 5 }], at: 5 });
  assert.equal(pk.prompts.length, 1); assert.equal(pk.prompts[0].title, '');
  const big = tidyPocket({ thoughts: Array.from({ length: 30 }, (_, i) => ({ id: 't' + i, parts: [{ text: 'w', at: 1 }] })), prompts: Array.from({ length: 40 }, (_, i) => ({ prompt: 'p' + i })) });
  assert.equal(big.thoughts.length, MAX_THOUGHTS); assert.equal(big.prompts.length, MAX_PROMPTS);
});

test('drop-in link: #pocket=words, plus signs and %20 as spaces, anything else is not one', () => {
  assert.equal(dropWords('#pocket=buy%20milk+and%20eggs'), 'buy milk and eggs');
  assert.equal(dropWords('#pocket='), null);
  assert.equal(dropWords('#privacy'), null);
  assert.equal(dropWords('#pocket=%E0%A4%A'), '%E0%A4%A', 'a broken code is kept as typed');
  assert.equal(dropWords('#pocket=' + 'a'.repeat(9000)).length, PIECE_MAX);
});

/* A full Pocket: 10 thoughts and 12 prompts (each with its note) at the 6,000 character cap each, cut from the repo's own varied
   text (README, releases, app.js) so it compresses like real words, not a repeated phrase. */
/* A note with every part at its own cap: tidyNote trims it to 6,000 characters in all. */
const fullNote = (take) => ({ headline: take(120), summary: take(1500), keyIdeas: Array.from({ length: 12 }, () => take(300)), actionItems: Array.from({ length: 12 }, () => take(300)),
  unknowns: Array.from({ length: 12 }, () => take(300)), answers: Array.from({ length: 12 }, () => ({ q: take(200), a: take(600) })), words: take(PIECE_MAX), clean: true });
const noteSize = (n) => n.headline.length + n.summary.length + n.words.length + [n.keyIdeas, n.actionItems, n.unknowns].reduce((t, l) => t + l.join('').length, 0) + n.answers.reduce((t, a) => t + a.q.length + a.a.length, 0);
function fullPocket() {
  const root = new URL('..', import.meta.url);
  const src = ['README.md', 'releases.json', 'app/lib/app.js'].map((f) => readFileSync(new URL(f, root), 'utf8')).join(' ');
  let off = 0;
  const take = (len) => { const s = src.slice(off, off + len); off += len; return s; };
  let pk = empty();
  for (let i = 0; i < MAX_THOUGHTS; i++) pk = addThought(pk, take(PIECE_MAX), T0 + i).pk;
  for (let i = 0; i < MAX_PROMPTS; i++) pk = keepPrompt(pk, { prompt: take(PIECE_MAX), title: 'Party ' + i, note: fullNote(take) }, T0 + i).pk;
  return pk;
}

test('the kept note is the same note the finished prompt shows, all its parts, under 6,000 characters, extras trimmed before your words', () => {
  const n = { headline: 'Party for Leo', summary: 'A backyard party.', keyIdeas: ['games'], actionItems: ['buy cake'], unknowns: ['how many?'], answers: [{ q: 'Budget?', a: '$100' }], words: 'party for Leo saturday', clean: true };
  const k = keepPrompt(empty(), { prompt: 'Act as a planner', note: n }).pk.prompts[0].note;
  assert.deepEqual(k, n, 'every part kept as is');
  const t = tidyNote({ ...n, words: 'w'.repeat(PIECE_MAX) });
  assert.ok(noteSize(t) <= PIECE_MAX && t.summary === n.summary && t.actionItems.length === 1 && t.answers.length === 1 && t.words.length > 5800, 'too long: the extras go, then just enough of the words; summary, to-dos and answers stay');
  assert.equal(t.unknowns.length + t.keyIdeas.length, 0, 'open questions and key ideas go first');
  assert.deepEqual(tidyNote('just my words').words, 'just my words', 'an older plain-words note still loads');
  assert.equal(tidyNote({}), null);
});

test("Move: the Pocket rides along (never the key), is rebuilt on arrival, and a full Pocket fits Move's locked drop", async () => {
  assert.ok(CARRY_KEYS.includes('stp-pocket') && !NEVER.includes('stp-pocket'));
  const pk = fullPocket();
  const saved = { 'stp-pocket': JSON.stringify(pk), 'stp-gemini-key': 'AIzaSECRET', 'stp-run-pass': 'p' };
  const items = collect((k) => saved[k] ?? null);
  assert.deepEqual(Object.keys(items), ['stp-pocket']);
  assert.match(summary(items), /what's in your Pocket/);
  assert.ok(hasStuff(items) && !hasStuff({ 'stp-pocket': JSON.stringify(empty()) }), 'an empty Pocket is not stuff to merge');
  const got = accept({ 'stp-pocket': JSON.stringify({ ...pk, evil: 1 }), 'stp-gemini-key': 'EVIL' });
  assert.deepEqual(Object.keys(got), ['stp-pocket']);
  assert.ok(!('evil' in JSON.parse(got['stp-pocket'])));
  const drop = newDrop();
  const blob = await sealDrop(items, drop);
  /* MoveDevice.svelte sends by QR only under 120,000 characters (about 90 KB locked). */
  assert.ok(pk.thoughts.length === 10 && pk.prompts.length === 12 && pk.prompts.every((p) => p.prompt.length > 5900 && noteSize(p.note) > 5000 && noteSize(p.note) <= PIECE_MAX), 'really full');
  assert.ok(blob.length < 120000, 'a full Pocket (10 thoughts, 12 prompts with notes, all at 6,000 characters) fits the QR drop: ' + blob.length);
  assert.deepEqual(await openDrop(blob, drop), items);
  const pin = newPin();
  assert.deepEqual((await fromCode(await toCode(items, pin), pin)).items, items, 'and the move code');
});

test('Move: Merge keeps both Pockets (each card once, newest first, within the caps); Replace mirrors', () => {
  const a = addThought(keepPrompt(empty(), { prompt: 'A prompt', title: 'A' }, T0).pk, 'mine', T0 + 1).pk;
  const b = addThought(keepPrompt(empty(), { prompt: 'B prompt', title: 'B' }, T0 + 5).pk, 'mine', T0 + 9).pk;
  const b2 = addThought(b, 'theirs', T0 + 10).pk;
  const out = JSON.parse(merge({ 'stp-pocket': JSON.stringify(a) }, { 'stp-pocket': JSON.stringify(b2) })['stp-pocket']);
  assert.deepEqual(out.thoughts.map((t) => t.parts[0].text), ['theirs', 'mine'], 'the same words once');
  assert.deepEqual(out.prompts.map((p) => p.title), ['B', 'A']);
  assert.equal(count(mergePocket(fullPocket(), fullPocket())), 22);
  const store = { 'stp-pocket': 'x' };
  putIn({}, (k, v) => { store[k] = v; }, (k) => { delete store[k]; });
  assert.ok(!('stp-pocket' in store), 'Replace with a device that has no Pocket clears this one');
});

test('Add to it, v2.1.180: the thought goes back in the box as words only, and saving replaces it with one piece', () => {
  let r = addThought(empty(), 'party for Leo saturday', T0);
  const id = r.id;
  r = addPart(r.pk, id, '12 kids', T0 + 1000);
  r = addThought(r.pk, 'garden plan', T0 + 2000);
  const t = r.pk.thoughts.find((x) => x.id === id);
  assert.equal(editText(t), 'party for Leo saturday\n12 kids', 'pieces on their own lines, no times');
  const e = editThought(r.pk, id, '  party for Leo saturday at 4pm, 12 kids  ', T0 + DAY);
  assert.ok(e.ok);
  assert.equal(e.pk.thoughts.length, 2, 'still two thoughts: edited, not added');
  assert.equal(e.pk.thoughts[0].id, id, 'it moves to the top');
  assert.deepEqual(e.pk.thoughts[0].parts, [{ text: 'party for Leo saturday at 4pm, 12 kids', at: T0 + DAY }], 'one piece, fresh clock');
  assert.equal(e.pk.thoughts[0].at, T0 + DAY);
  assert.equal(editThought(r.pk, id, '   ').why, 'empty');
  assert.equal(editThought(r.pk, 'nope', 'x').why, 'gone');
  assert.equal(editThought(r.pk, id, 'x'.repeat(6001)).why, 'long');
  const sec = editThought(r.pk, id, 'wifi password: Tiger!2291 for the sitter');
  assert.ok(sec.secret === 'a password' && !JSON.stringify(sec.pk).includes('Tiger!2291'), 'runs through the Secret spotter');
});

/* ---- 🕒 Keep my last 3 prompts (AGT-297 slice 9) ---- */
const lastOf = (...names) => names.reduce((l, n, i) => addLast(l, { prompt: 'Prompt ' + n, title: n }, '', T0 + i * 1000).last, { on: true, prompts: [] });

test('last 3: the 4th pushes out the oldest, the same prompt shows once, a rewrite takes its own place, with its note', () => {
  const four = lastOf('A', 'B', 'C', 'D');
  assert.deepEqual(four.prompts.map((p) => p.title), ['D', 'C', 'B']);
  assert.deepEqual(Object.keys(four.prompts[0]).sort(), ['at', 'id', 'note', 'prompt', 'title'], 'nothing else is kept');
  assert.deepEqual(addLast(four, { prompt: 'Prompt B', title: 'B' }, '', T0 + 9000).last.prompts.map((p) => p.title), ['B', 'D', 'C'], 'made again: once, on top');
  const first = addLast({ on: true, prompts: [] }, { prompt: 'weak', title: 'T' }, '', T0);
  const better = addLast(first.last, { prompt: 'strong', title: 'T' }, first.id, T0 + 5);
  assert.deepEqual(better.last.prompts.map((p) => p.prompt), ['strong'], 'a stronger rewrite of the same build is not a second one');
  assert.equal(addLast(four, { prompt: '  ' }).id, ''); assert.equal(addLast(four, { prompt: 'x'.repeat(PIECE_MAX + 1) }).id, '', 'never a cut prompt');
});

test('last 3: the Secret spotter runs on the prompt, the title and the note, and a broken or crafted list is rebuilt or dropped', () => {
  const r = addLast({ on: true, prompts: [] }, { prompt: 'Write a note. wifi password: Tiger!2291 for the sitter', title: 'password: Tiger!2291', note: { headline: 'Sitter', words: 'the wifi password: Tiger!2291 ok' } }, '', T0);
  assert.equal(r.last.prompts[0].note.headline, 'Sitter', 'its note is kept with it');
  assert.ok(r.id && !JSON.stringify(r.last).includes('Tiger!2291'), JSON.stringify(r.last));
  assert.equal(parseLast(''), null); assert.equal(parseLast('nope'), null); assert.equal(tidyLast([1]), null); assert.equal(tidyLast({ on: true }), null);
  const l = tidyLast({ evil: 1, prompts: [{ prompt: 'p', title: 5, at: 'x', hack: 1 }, { prompt: '' }, 'x', { prompt: 'q' }, { prompt: 'r' }, { prompt: 's' }] });
  assert.deepEqual(l.prompts.map((p) => [p.title, p.prompt, p.at]), [['', 'p', 0], ['', 'q', 0], ['', 'r', 0]]);
});

test('last 3 and Move: they come along, Merge keeps the newest 3 of both, Replace mirrors, and a full Pocket plus 3 still fits the QR drop', async () => {
  const a = lastOf('A', 'B'), b = { on: true, prompts: lastOf('C', 'D').prompts.map((p) => ({ ...p, at: p.at + 500 })) }, js = JSON.stringify;
  assert.deepEqual(mergeLast(a, b).prompts.map((p) => p.title), ['D', 'B', 'C']);
  assert.deepEqual(JSON.parse(merge({}, { 'stp-last3': js(b) })['stp-last3']).prompts.length, 2);
  assert.ok(!('stp-last3' in merge({}, {})), 'off on both stays off');
  const store = { 'stp-last3': js(a) }; putIn({}, (k, v) => { store[k] = v; }, (k) => { delete store[k]; }); assert.deepEqual(store, {});
  assert.ok(hasStuff({ 'stp-last3': js(a) }) && !hasStuff({ 'stp-last3': js({ on: true, prompts: [] }) }));
  assert.match(summary({ 'stp-last3': js(a) }), /your last 3 prompts/);
  assert.deepEqual(accept({ 'stp-last3': js({ ...a, evil: 1 }) }), { 'stp-last3': js(a) }); assert.deepEqual(accept({ 'stp-last3': '[1]' }), {});
  const src = readFileSync(new URL('../app/lib/app.js', import.meta.url), 'utf8').slice(-40000);   /* real text, and none of what fullPocket uses */
  let l = { on: true, prompts: [] }; for (let i = 0; i < 3; i++) l = addLast(l, { prompt: src.slice(i * PIECE_MAX, (i + 1) * PIECE_MAX - 10), title: 't' + i, note: { headline: 'h' + i, words: src.slice(18000 + i * 5900, 18000 + (i + 1) * 5900) } }, '', T0 + i).last;
  assert.ok(l.prompts.length === 3 && l.prompts.every((p) => p.prompt.length > 5800 && p.note.words.length > 5000), 'really full');
  const blob = await sealDrop({ 'stp-pocket': js(fullPocket()), 'stp-last3': js(l) }, newDrop());
  assert.ok(blob.length < 120000, 'fits: ' + blob.length);
  /* 💾 And 7 full save points on top (AGT-125), each near 3,800 characters of real text with every time it can carry. */
  const words = ['app/App.svelte', 'app/lib/finds.js'].map((f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8')).join(' ').replace(/\s+/g, ' ');
  let at = 0;
  const points = tidyPoints(Array.from({ length: POINTS_MAX }, (_, i) => ({ id: 'p' + (T0 + i).toString(36) + 'abcd', title: 'Save point number ' + i, icon: 'build', made: T0 + i * 7777, at: T0 + i * 99991, used: T0 + i * 123457, warned: T0 + i * 222222, again: T0 + i * 333333, n: 40 + i,
    text: SECTIONS.map((s) => s.label + ':\n' + [0, 1, 2, 3].map(() => words.slice(at, at += 125).replace(/^[-*•\s]+/, '')).join('\n')).join('\n\n') })), true);
  assert.ok(points.length === POINTS_MAX && points.every((p) => p.text.length > 3300), 'really full: ' + points.map((p) => p.text.length));
  const all = await sealDrop({ 'stp-pocket': js(fullPocket()), 'stp-last3': js(l), 'stp-savepoints': js(points) }, newDrop());
  assert.ok(all.length < 120000, 'a full Pocket, the last 3 and every full save points fit: ' + all.length);
});

test('Undo on a toss (AGT-305): back in its spot, never twice, never past the limit', () => {
  const a = [{ id: 1 }, { id: 2 }, { id: 3 }], left = [a[0], a[2]];
  assert.deepEqual(putBack(left, a[1], 1, 10), a);
  assert.equal(putBack(a, a[1], 1, 10), a);
  assert.equal(putBack(left, a[1], 1, 2), left);
});
