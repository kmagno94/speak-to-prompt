import test from 'node:test';
import assert from 'node:assert/strict';
import { PASS_LINE, WRITER_MAX, packVec, unpackVec, toEmbed, scoreAll, closest, isStylePiece, noRoom, capText, shortList, refRequest, refGrade, withoutAdded } from '../app/lib/referee.js';
import { cosine, pieceText, cbSpread, DG_RUBRIC } from '../app/lib/ctxbench.js';

const P = (id, text, title = id) => ({ id, title, text });
const body = (level, yes = {}) => ({ answers: Object.fromEntries([...DG_RUBRIC.map((q) => [q.id, { score: typeof level === 'object' ? level[q.id] ?? 4 : level }]),
  ...Object.entries({ invented: 0, offtopic: 0, ...yes }).map(([k, v]) => [k, { noul: v }])]) });

test('a packed fingerprint matches like the full one', () => {
  const a = Array.from({ length: 768 }, (_, i) => Math.sin(i)), b = a.map((x, i) => x + Math.cos(i * 3) * 0.5);
  assert.ok(Math.abs(cosine(unpackVec(packVec(a)), unpackVec(packVec(b))) - cosine(a, b)) < 0.01);
  assert.equal(unpackVec(packVec(new Array(3072).fill(0.01))).length, 768);
});
test('one call: your words first, then only what has no fingerprint', () => {
  assert.deepEqual(toEmbed('ask', ['a', 'b', 'b', 'c'], (t) => t === 'a'), ['ask', 'b', 'c']);
  assert.equal(toEmbed('ask', Array.from({ length: 200 }, (_, i) => 't' + i), () => false).length, 90);
});
test('closest first, unknown last', () => {
  assert.deepEqual(closest([0.2, null, 0.9]), [3, 1, 2]);
  const s = scoreAll([1, 0], [P('a', 'One thing here.')], [{ t: 'f' }], (t) => (t === 'f' ? [0, 1] : [1, 0]));
  assert.equal(s.pieces.a, 1); assert.equal(s.facts[0], 0); assert.equal(s.thoughts[0].t, 'One thing here.');
});
test('only a piece that is all style is pinned', () => {
  assert.ok(isStylePiece(P('s', 'Keep answers short. Be direct')));
  assert.ok(!isStylePiece(P('s', 'Keep answers short. I live in Tacoma.')));
  assert.ok(!isStylePiece(P('s', 'Packing list for Oaxaca')));
});
test('the writer never gets more than the cap: closest whole pieces, style first', () => {
  const ps = [P('far', 'x'.repeat(2500)), P('near', 'y'.repeat(2500)), P('style', 'Keep answers short.')];
  assert.deepEqual(noRoom(ps, { far: 0.1, near: 0.9, style: 0 }), ['far']);
  assert.deepEqual(noRoom(ps, null), ['near']);
  assert.ok(capText('A whole sentence. '.repeat(400)).length <= WRITER_MAX);
  assert.ok(capText('A whole sentence. '.repeat(400)).endsWith('sentence.'));
});
test('the short list drops style, skipped pieces, undone facts and what is already in', () => {
  const t = (id, x, s) => ({ id, t: x, s });
  const l = [t('a', 'The router is an eero Pro', 0.5), t('b', 'Someone hardworking and very kind', 0.9), t('a', 'I like answers short and casual', 0.9), t('a', 'The dog is called Biscuit', 0.8), t('a', 'Rent is due on Friday', 0.7)];
  assert.deepEqual(shortList(l, ['b'], ['Rent is due on Friday'], (x) => /Biscuit/.test(x)), ['The router is an eero Pro']);
});
test('grade: the line is one setting, invented and off topic hold it down', () => {
  assert.equal(PASS_LINE, 4.0);
  assert.equal(refGrade(body(3)).pass, true);
  assert.equal(refGrade(body(2.9)).pass, false);
  assert.equal(refGrade(body(4, { invented: 0.8 })).craft, 3);
  assert.equal(refGrade(body(4, { offtopic: 0.8 })).craft, 3.5);
  const g = refGrade(body({ format: 1, tone: 2.5, role: 1.5 }));
  assert.deepEqual(g.missing, ['format', 'role']);
  assert.deepEqual(refGrade(body(2.5)).weak.length, 3);
  assert.equal(refGrade({ answers: {} }), null);
  const half = body(3); delete half.answers.invented; assert.equal(refGrade(half), null);
});
test('skipped facts: needed, not there, no clash, two at most', () => {
  const y = {}; [1, 2, 3, 4].forEach((n) => { y['has_' + n] = 0; y['need_' + n] = 1; y['clash_' + n] = 0; });
  y.clash_1 = 1;
  assert.deepEqual(refGrade(body(4, y), ['a', 'b', 'c', 'd']).add, ['b', 'c']);
});
test('the request keeps left-out context apart, and a missing part leaves no empty heading', () => {
  const q = refRequest({ prompt: 'P', raw: 'R', background: 'B', leftOut: 'L', facts: ['f'] });
  assert.match(q.input, /BACKGROUND[^\n]*\nB\n\nLEFT OUT ON PURPOSE[^\n]*\nL/);
  assert.equal(Object.keys(q.questions).length, 6 + 2 + 3);
  assert.doesNotMatch(refRequest({ prompt: 'P', raw: 'R' }).input, /BACKGROUND|LEFT OUT|TODAY/);
});
test('undo after other edits takes out only the added lines', () => {
  assert.equal(withoutAdded('a\nnew\nb\nmine', 'a\nb', 'a\nnew\nb'), 'a\nb\nmine');
});
test('bench spread: low, middle, high and how many reach the line', () => {
  const r = Object.fromEntries([3.2, 4.0, 4.6, 4.7].map((dg, i) => ['D' + i, { row: 'D', dg }]));
  const d = cbSpread(r, PASS_LINE).find((x) => x.id === 'D');
  assert.deepEqual([d.n, d.min, d.mid, d.max, d.pass], [4, 3.2, 4.3, 4.7, 3]);
  assert.deepEqual(d.bins, { '3.0': 1, '4.0': 1, '4.5': 2 });
  assert.ok(pieceText(P('a', 'b')).startsWith('[a]'));
});
