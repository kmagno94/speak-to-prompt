// Context bench (v2.1.183, AGT-295 step 3): cuts, the Embedding pick, jobs, the summary and the verdict.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CB_ROWS, plainCut, embedPick, cosine, writerSlice, cbJobs, cbSummary, cbVerdict, cbReport, cbGraders, fullBlock, pieceText, DG_MODEL, DG_RUBRIC, dgRequest, dgGrade } from '../app/lib/ctxbench.js';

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

/* Row G (v2.1.184, fold-in 12/19): Gemini Decision 2 grades the same prompts. */
test('every ask lists the context facts it needs, and they come from the pieces', () => {
  const all = fullBlock(bench.pieces).toLowerCase();
  for (const c of bench.cases) {
    assert.ok(c.facts.length >= 3 && c.facts.length <= 5, c.id + ' has ' + c.facts.length + ' facts');
    for (const f of c.facts) for (const n of (f.match(/\$?[0-9][0-9,.:]*/g) || []).map((x) => x.replace(/[,.:]+$/, ""))) assert.ok(all.includes(n.toLowerCase()), c.id + ': "' + n + '" is not in the context');
  }
});

test('Decision 2 request: 6 rubric scores of 5 levels, one yes/no per fact, none with no background', () => {
  const r = dgRequest('You are a helper. Do X.', 'my ask', 'BG facts', ['fact one', 'fact two']);
  assert.equal(r.model, DG_MODEL);
  assert.deepEqual(Object.keys(r.questions), ['role', 'task', 'context', 'format', 'tone', 'success', 'fact_1', 'fact_2']);
  assert.ok(DG_RUBRIC.every((q) => r.questions[q.id].type === 'score' && r.questions[q.id].criteria.length === 5));
  assert.equal(r.questions.fact_2.type, 'noul');
  assert.ok(/BACKGROUND THE PERSON GAVE/.test(r.input) && r.input.indexOf('my ask') < r.input.indexOf('PROMPT TO GRADE'));
  const e = dgRequest('p', 'ask', '', ['fact one']);
  assert.ok(!e.questions.fact_1 && !/BACKGROUND/.test(e.input), 'row E: no background, no fact questions');
  assert.ok(Object.keys(r.questions).every((k) => /^[A-Za-z0-9_-]{1,64}$/.test(k)), 'keys fit the API rule');
});

test('Decision 2 answers: levels show as 1 to 5, facts as a share, thin items under 3, broken answers are null', () => {
  const answers = { role: { score: 4, confidence: 0.9 }, task: { score: 3 }, context: { score: 1.5 }, format: { score: 2 }, tone: { score: 0.5 }, success: { score: 3 }, fact_1: { noul: 0.9 }, fact_2: { noul: 0.2 } };
  const g = dgGrade({ answers }, 2);
  assert.equal(g.grade, Math.round((5 + 4 + 2.5 + 3 + 1.5 + 4) / 6 * 100) / 100);
  assert.equal(g.facts, 0.5);
  assert.deepEqual(g.thin, ['context', 'tone']);
  assert.equal(dgGrade({ answers: { role: { score: 1 } } }, 0), null);
  assert.equal(dgGrade({}, 0), null);
});

test('grader check: counts the stuck 3.00, compares seconds, and says when G has nothing yet', () => {
  const res = {};
  for (let i = 0; i < 10; i++) res['D:Q1:' + i] = { row: 'D', grade: i < 6 ? 3 : 4.6, gsecs: 3.2, dg: 2 + i * 0.3, dsecs: 0.4 };
  const g = cbGraders(res);
  assert.equal(g.lite.at3, 6);
  assert.ok(g.dec.at3 < 6 && g.wins && /looks better/.test(g.why), g.why);
  const none = cbGraders({ a: { row: 'A', grade: 3, gsecs: 2 } });
  assert.ok(!none.wins && /no grades yet/.test(none.why));
  const slow = cbGraders(Object.fromEntries(Object.entries(res).map(([k, r]) => [k, Object.assign({}, r, { dsecs: 9 })])));
  assert.ok(!slow.wins && /does not clearly win/.test(slow.why), 'slower Decision 2 does not win');
  const text = cbReport(cbSummary(res), cbVerdict(cbSummary(res)), { grader: 'lite', decision: DG_MODEL }, g);
  assert.ok(/G: Decision 2 \(1-5\)/.test(text) && /G grader check/.test(text) && /6 of 10 at exactly 3\.00/.test(text), text);
  assert.ok(!/\u2014/.test(text), 'no em dashes');
});
