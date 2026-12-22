// Your style and the relevance filter (#125): style always, facts only when the prompt needs them.
// Fast, no browser: node --test tests/relevance.test.mjs (npm test runs it too).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAX_USED, isStyle, thoughtsIn, factList, numbered, pickFacts, skippedPieces } from '../app/lib/relevance.js';
import { withMemory, withContext, gradePrompt, capGrade, ANALYZE } from '../app/lib/prompts.js';
import { tidy, merge } from '../app/lib/carry.js';
import { GROUPS, pick, tidyPicks, clashes, styleText, isOld, fromOld } from '../app/lib/style.js';

const PARTNER = 'I like my partner to be hardworking';

test('the partner line is a fact wherever it was typed in Your core', () => {
  for (const f of ['user', 'soul', 'identity']) assert.equal(isStyle(PARTNER, f), false, f);
  for (const f of ['user', 'soul', 'identity']) {
    const m = fromOld({ user: '', soul: '', role: 'Coach', identity: '', [f]: '- Be direct\n- ' + PARTNER });
    assert.deepEqual(m, { picks: ['direct'], own: ['Be my coach'], old: [{ t: PARTNER }] }, f);
  }
});

test('style and facts sort the way a person would expect', () => {
  const style = [['Short and direct', 'user'], ['Visual: tables and lists', 'user'], ['Keep it simple', 'user'], ['I learn best from visuals.', 'user'], ['Challenge me, with care', 'soul'],
    ["Be honest even when it's not what I want to hear.", 'soul'], ['Talk to me like a good friend', 'soul'], ['Act like my accountability partner', 'soul']];
  const fact = [['Student', 'user'], ['Parent', 'user'], ['Save money where I can', 'user'], ['I work at a coffee shop.', 'user'], ['My wife hates long answers', 'soul'],
    ["I'm dating again", 'soul'], ['Keep me on track with school.', 'identity']];
  style.forEach(([l, f]) => assert.equal(isStyle(l, f), true, 'style: ' + l));
  fact.forEach(([l, f]) => assert.equal(isStyle(l, f), false, 'fact: ' + l));
});

test('one line with a fact and a style splits, and a version number does not', () => {
  assert.deepEqual(thoughtsIn("I'm a student. I learn best from visuals."), ["I'm a student.", 'I learn best from visuals.']);
  assert.deepEqual(thoughtsIn('- I use iOS 27.1 on my phone'), ['I use iOS 27.1 on my phone']);
  assert.deepEqual(fromOld({ user: "I'm a student. I learn best from visuals." }), { picks: [], own: ['I learn best from visuals.'], old: [{ t: "I'm a student." }] });
});

test('two facts at most, each once; junk picks are ignored', () => {
  const list = factList(['I use an iPhone 16', 'I have a dog', 'i have a dog.', '- Student']);
  assert.equal(numbered(list), '1. I use an iPhone 16\n2. I have a dog\n3. Student');
  assert.equal(MAX_USED, 2);
  assert.deepEqual(pickFacts(list, [3, 1, 2]), ['Student', 'I use an iPhone 16']);
  assert.deepEqual(pickFacts(list, [9, 0, 'x', '2', 2]), ['I have a dog']);
  for (const none of [undefined, null, 'all', []]) assert.deepEqual(pickFacts(list, none), []);
});

test('a picked context piece is left out only when the Read step says so', () => {
  const p = [{ id: 'a', title: 'Roastery' }, { id: 'b', title: '' }];
  assert.deepEqual(skippedPieces(p, undefined), []);
  assert.deepEqual(skippedPieces(p, [2, 7]), [{ id: 'b', title: 'Context' }]);
});

test('the Read step gets the test for each fact, and asks what to remember', () => {
  const both = withMemory(ANALYZE, '1. ' + PARTNER);
  assert.match(both, /clearly worse result without it/); assert.match(both, /If it is a maybe/); assert.match(both, /2 at most/); assert.match(both, /"remember"/);
  assert.ok(!/"use_memory"/.test(withMemory(ANALYZE, '')) && /"remember"/.test(withMemory(ANALYZE, '')));
  assert.ok(withMemory(ANALYZE, "1. Budget is $' and $& a week").includes("Budget is $' and $& a week"), 'dollar signs in a fact stay as typed');
  assert.match(withContext(ANALYZE, 'BLOCK', ['Roastery', 'Class']), /1\. Roastery\n2\. Class[\s\S]*"skip_context"/);
});

test('an unrelated personal fact keeps a prompt under the pass bar', () => {
  assert.match(gradePrompt('P', 'raw', [], [], [], '', ''), /offtopic: true if/);
  assert.equal(capGrade(4.9, [], false, false, [], true), 3.5);
  assert.equal(capGrade(4.9, [], false, false, [], false), 4.9);
});

test('Never use this one survives Move to another device, from either side', () => {
  assert.deepEqual(JSON.parse(tidy('stp-memory', JSON.stringify({ on: true, facts: [{ t: PARTNER, at: 1, never: true }] }))).facts, [{ t: PARTNER, at: 1, never: true }]);
  assert.deepEqual(JSON.parse(tidy('stp-core', JSON.stringify({ user: PARTNER, never: [PARTNER, 5] }))).never, [PARTNER]);
  const m = merge({ 'stp-memory': JSON.stringify({ on: true, facts: [{ t: PARTNER, at: 1 }] }) }, { 'stp-memory': JSON.stringify({ on: true, facts: [{ t: PARTNER, at: 2, never: true }] }) });
  assert.deepEqual(JSON.parse(m['stp-memory']).facts, [{ t: PARTNER, at: 1, never: true }]);
});

test('chips: pick one in the first row, pick any in the others, junk ignored', () => {
  assert.deepEqual(pick(pick(['tables'], 'warm'), 'casual'), ['tables', 'casual']);
  assert.deepEqual(pick(['tables'], 'tables'), []);
  assert.deepEqual(pick(['tables'], 'nope'), ['tables']);
  assert.deepEqual(tidyPicks(['steps', 'steps', 'casual', 'warm', 7, null]), ['steps', 'warm']);
  assert.deepEqual(tidyPicks('x'), []);
  assert.equal(GROUPS.length, 3);
});

test('a slider that says the opposite wins, and only that chip sits out', () => {
  const picks = ['casual', 'short', 'tables', 'new'], mid = { detail: 3, tone: 3, level: 3, creative: 3 };
  assert.deepEqual(clashes(picks, mid), []);
  assert.deepEqual(clashes(picks, { ...mid, tone: 1, detail: 1, level: 1 }), [], 'same direction is no clash');
  assert.deepEqual(clashes(picks, { ...mid, detail: '5' }), [{ id: 'short', chip: 'Short answers', slider: 'Detail' }]);
  const t = styleText(picks, ['Be honest'], { ...mid, detail: 5, tone: 4 });
  assert.equal(t, "How I like answers:\n- Tables and lists\n\nHow to work with me:\n- Explain things like I'm new to them\n- Be honest");
  assert.equal(styleText([], [], mid), '');
});

test('the move from the old core drops nothing: every line is a chip, your own line, or a waiting fact', () => {
  const v = { user: '- Casual, like a friend\n- Short and direct\n- Student', soul: '- Be direct\n- Give one clear recommendation\n- Ask before assuming', role: 'Chief of staff', identity: 'Keep me on track with school.', never: ['student'] };
  assert.ok(isOld(v) && !isOld({ picks: ['warm'], own: [] }) && !isOld(null));
  assert.deepEqual(fromOld(v), { picks: ['casual', 'pick'], own: ['Short and direct', 'Be direct', 'Ask if something essential is missing', 'Be my chief of staff'],
    old: [{ t: 'Student', never: true }, { t: 'Keep me on track with school.' }] });
});

test('Your style travels with Move to another device, waiting facts too', () => {
  const v = { picks: ['warm', 5], own: ['Be honest'], on: false, old: [{ t: PARTNER, never: true }, { x: 1 }], junk: 1 };
  assert.deepEqual(JSON.parse(tidy('stp-core', JSON.stringify(v))), { picks: ['warm'], own: ['Be honest'], on: false, old: [{ t: PARTNER, never: true }] });
});
