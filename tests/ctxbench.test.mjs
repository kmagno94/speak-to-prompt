// Context bench (v2.1.183, AGT-295 step 3): cuts, the Embedding pick, jobs, the summary and the verdict.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CB_ROWS, plainCut, embedPick, cosine, writerSlice, cbJobs, cbSummary, cbVerdict, cbReport, fullBlock, pieceText } from '../app/lib/ctxbench.js';

const bench = JSON.parse(readFileSync(new URL('../contextbench.json', import.meta.url), 'utf8'));

test('contextbench.json: 8 pieces near the 3,800 cap, 6 asks, all distinct ids', () => {
  assert.equal(bench.pieces.length, 8);
  assert.equal(bench.cases.length, 6);
  const n = fullBlock(bench.pieces).length;
  assert.ok(n > 3400 && n <= 3800, 'full context is ' + n + ' chars');
  assert.equal(new Set(bench.cases.map((c) => c.id)).size, 6);
});

test('plain cut keeps saved order and stays under the cap', () => {
  const b = plainCut(bench.pieces, 600), c = plainCut(bench.pieces, 1200);
  assert.ok(b.length <= 600 && c.length <= 1200 && c.startsWith(b.slice(0, 400)));
  assert.ok(b.startsWith('[About me and how I like answers]'));
  assert.equal(plainCut(bench.pieces.slice(0, 1), 5000), pieceText(bench.pieces[0]));
});

test('embedding pick: closest whole pieces first, never over the cap', () => {
  const pieces = [{ title: 'a', text: 'x'.repeat(500) }, { title: 'b', text: 'y'.repeat(500) }, { title: 'c', text: 'z'.repeat(500) }];
  const vecs = [[1, 0, 0], [0, 1, 0], [0.9, 0.1, 0]];
  const pick = embedPick(pieces, vecs, [1, 0, 0], 1200);
  assert.deepEqual(pick.titles, ['a', 'c']);
  assert.ok(pick.block.length <= 1200);
  const tiny = embedPick(pieces, vecs, [0, 1, 0], 100);
  assert.deepEqual(tiny.titles, ['b']);
  assert.ok(tiny.block.length <= 100);
  assert.equal(cosine([1, 0], [0, 1]), 0);
});

test('writer slice per row', () => {
  const row = (id) => CB_ROWS.find((r) => r.id === id);
  assert.equal(writerSlice(row('A'), bench.pieces), '');
  assert.ok(writerSlice(row('B'), bench.pieces).length <= 600);
  assert.equal(writerSlice(row('C2'), bench.pieces, null), null);
  assert.equal(writerSlice(row('C2'), bench.pieces, { block: 'PICK' }), 'PICK');
  assert.equal(writerSlice(row('D'), bench.pieces), fullBlock(bench.pieces));
  assert.equal(writerSlice(row('E'), bench.pieces), fullBlock(bench.pieces));
});

test('jobs: 6 Flash-Lite rows x 6 asks x 3 runs, plus the Flash control once per ask', () => {
  const jobs = cbJobs(bench.cases, 3);
  assert.equal(jobs.length, 6 * 6 * 3 + 6);
  assert.equal(jobs.filter((j) => j.row === 'F').length, 6);
  assert.equal(new Set(jobs.map((j) => j.id)).size, jobs.length);
  assert.equal(jobs[0].run, 1);
});

test('summary and verdict: C2 beats C1 only with a higher grade, as many runs, no more timeouts', () => {
  const r = {};
  const put = (row, i, g, extra) => { r[row + i] = Object.assign({ row, grade: g, secs: 5 }, extra || {}); };
  [3.2, 3.4, 3.6].forEach((g, i) => put('C1', i, g));
  [4.1, 4.3, 4.2].forEach((g, i) => put('C2', i, g));
  [3.0, 3.0].forEach((g, i) => put('D', i, g));
  put('A', 0, 3.9);
  let v = cbVerdict(cbSummary(r));
  assert.equal(v.embed.wins, true);
  assert.equal(v.brief.id, 'A');
  r.C2x = { row: 'C2', timeout: true, err: 'write timed out' };
  v = cbVerdict(cbSummary(r));
  assert.equal(v.embed.wins, false, 'more timeouts than C1 loses');
  const none = cbVerdict(cbSummary({ a: { row: 'C1', grade: 3 } }));
  assert.equal(none.embed.wins, false);
  const text = cbReport(cbSummary(r), v, { writer: 'w', grader: 'g', flash: 'f', embed: 'e', when: 'now' });
  assert.ok(/CONTEXT BENCH/.test(text) && /C2 Writer 1,200 picked by Embedding \| 3\/4/.test(text));
});
