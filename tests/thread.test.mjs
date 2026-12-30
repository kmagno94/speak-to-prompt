/* The group chat card (AGT-127) reads "Name: words" as people talking. The app writes lines like that itself. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { looksLikeChat } from '../app/lib/thread.js';

test('no line the app writes itself is ever a person in a group chat', () => {
  const files = ['starters', 'food', 'finds', 'walk', 'walkstart', 'walkroute'];
  const labels = new Set(files.flatMap((f) => [...readFileSync(new URL(`../app/lib/${f}.js`, import.meta.url), 'utf8').matchAll(/\bsay: ?'((?:[^'\\]|\\.)*)'/g)].map((m) => m[1].replace(/\\'/g, "'"))).filter(Boolean));
  assert.ok(labels.size > 60, 'found the labels: ' + labels.size);
  const people = [...labels].filter((l) => looksLikeChat(`Mom: hi\nMom: you there\n${l}: one thing.\n${l}: another.`));
  assert.deepEqual(people, [], 'add these to OUR_LINES in thread.js');
});

test('Road trip answers, even twice over, are not a group chat, and a real one still is', () => {
  assert.equal(looksLikeChat('I need help finding a stop on my road trip.\nNeed: Food.\nDirection: East.\nNeed: Gas.\nNext town: Blakeslee PA.\nHighway: I-80.'), null);
  const chat = looksLikeChat("Mom: I'll do the turkey\nJay: can't do thursday, friday?\nMom: friday works\nSam: who's bringing pie");
  assert.deepEqual(chat.speakers, ['Mom', 'Jay', 'Sam']);
  assert.ok(looksLikeChat('12/1/26, 9:14 PM - Ideas: hi\n12/1/26, 9:15 PM - Bo: hey\n12/1/26, 9:16 PM - Ideas: ok\n12/1/26, 9:17 PM - Bo: yes'), 'a timestamp makes any name a sender');
});
