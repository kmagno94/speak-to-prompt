/* #114 Ending tool belt: the 📝 Save note's title and body, made on the phone (rounds 3 and 4). */
import test from 'node:test';
import assert from 'node:assert/strict';
import { noteTitle, titleWords, beltNote } from '../app/lib/notetitle.js';

const DEC11 = new Date(2026, 11, 11, 9, 30);

test('title: first few words without the warm-up, plus the date', () => {
  assert.equal(noteTitle('want to start a little herb garden on my balcony, small space, lots of afternoon sun', DEC11), 'Herb garden on my balcony · Dec 11');
  assert.equal(titleWords('So um I need to plan my sister\'s 40th birthday dinner next month for like twelve people'), 'Plan my sister\'s 40th birthday');
  assert.equal(titleWords('Email my landlord about the leaky sink'), 'Email my landlord');
  assert.equal(titleWords('okay so. the car makes a weird noise'), 'Car makes a weird noise');
});

test('title: never ends on a small word, never empty, never too long', () => {
  assert.equal(titleWords('trip to the'), 'Trip');
  assert.equal(noteTitle('', DEC11), 'JumblePal note · Dec 11');
  assert.equal(noteTitle('   ', DEC11), 'JumblePal note · Dec 11');
  assert.ok(titleWords('Supercalifragilisticexpialidocious antidisestablishmentarianism pneumonoultramicroscopic').length <= 40);
});

test('note: title line, the prompt, then the original words under a line', () => {
  const n = beltNote('ROLE: gardener\nTASK: plan', 'want to start a little herb garden on my balcony', DEC11);
  const lines = n.split('\n');
  assert.equal(lines[0], 'Herb garden on my balcony · Dec 11');
  assert.ok(n.indexOf('TASK: plan') < n.indexOf('My original words:'));
  assert.ok(n.trim().endsWith('want to start a little herb garden on my balcony'));
  assert.ok(!beltNote('P', '', DEC11).includes('My original words'));
});
