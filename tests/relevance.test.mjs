// The relevance filter (#125 Build 1): style always, facts only when the prompt needs them.
// Fast, no browser: node --test tests/relevance.test.mjs (npm test runs it too).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAX_USED, isStyle, thoughtsIn, sortCore, factList, numbered, pickFacts, skippedPieces } from '../app/lib/relevance.js';
import { withMemory, withContext, gradePrompt, capGrade, ANALYZE } from '../app/lib/prompts.js';
import { tidy, merge } from '../app/lib/carry.js';

const PARTNER = 'I like my partner to be hardworking';

test('the partner line is a fact wherever it was typed in Your core', () => {
  for (const f of ['user', 'soul', 'identity']) assert.equal(isStyle(PARTNER, f), false, f);
  for (const f of ['user', 'soul', 'identity']) {
    const s = sortCore({ user: '', soul: '', role: 'Coach', identity: '', [f]: '- Be direct\n- ' + PARTNER });
    assert.ok(!/partner/.test(s.style), f + ' leaked into style: ' + s.style);
    assert.deepEqual(s.facts, [PARTNER]);
    assert.match(s.style, /Be direct/);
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
  const s = sortCore({ user: "I'm a student. I learn best from visuals.", soul: '', role: '', identity: '' });
  assert.deepEqual(s.facts, ["I'm a student."]);
  assert.match(s.style, /visuals/);
});

test('two facts at most, from both places combined, each once; junk picks are ignored', () => {
  const list = factList(['I use an iPhone 16', 'I have a dog'], ['i have a dog.', 'Student']);
  assert.deepEqual(list.map((f) => f.src), ['memory', 'memory', 'core']);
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

test('the Read step gets the test for each fact, and only asks to remember when Tailored to you is on', () => {
  const both = withMemory(ANALYZE, '1. ' + PARTNER), core = withMemory(ANALYZE, '1. ' + PARTNER, false);
  assert.match(both, /clearly worse result without it/); assert.match(both, /If it is a maybe/); assert.match(both, /2 at most/); assert.match(both, /"remember"/);
  assert.match(core, /"use_memory"/); assert.ok(!/"remember"/.test(core));
  assert.equal(withMemory(ANALYZE, '', false), ANALYZE);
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
