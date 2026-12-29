import test from 'node:test';
import assert from 'node:assert/strict';
import { guessTune, ownWords, saysSlider, lineOf } from '../app/lib/autotune.js';

const steps = (t) => { const g = guessTune(ownWords(t)); return [g.tone?.step || 0, g.creative?.step || 0].join(); };

test('guessTune: Tone and Ideas, only when the words are clear about it', () => {
  for (const [note, want] of [
    ["ok so I need to email my landlord, the heater's out again, third time this month, um, want it fixed by friday", '4,0'],
    ['write a cover letter for a bakery job', '4,0'],
    ['help me with a complaint about my phone bill', '4,0'],
    ['reply to my professor about the late paper', '4,0'],
    ['text my roommate about the dishes', '2,0'],
    ['message for the group chat about saturday', '2,0'],
    ['themes for a birthday party', '0,4'],
    ['names for my new puppy', '0,4'],
    ['text my friends about the party on saturday', '2,4'],
    /* No guess. */
    ['gift for my teacher', '0,0'],
    ['my manager wants a schedule by monday', '0,0'],
    ['short on money this month, make me a budget', '0,0'],
    ['email my boss and my brother about the trip', '0,0'],
    ['write a warm note to my teacher', '0,0'],
    ['I got a letter from my landlord, what does it mean', '0,0'],
    ['email about a third-party app', '0,0'],
    ['explain what a political party does', '0,0'],
    ['plan my week', '0,0']
  ]) assert.equal(steps(note), want, note);
  assert.deepEqual(Object.keys(guessTune('write my boss some ideas for a party')).sort(), ['creative', 'tone'], 'never Detail or My level');
});

test('ownWords: a paste, and the lines the app adds, are never read as yours', () => {
  assert.equal(steps('what are my options here\n\nThe letter:\nWrite to your landlord. Office party Friday.'), '0,0');
  assert.equal(steps('sum this up\n\nThe group chat:\nMom: email the school'), '0,0');
  const lease = 'Email the landlord about any party.';
  assert.equal(steps('is this fair\n' + lease), '4,4');
  assert.deepEqual(guessTune(ownWords('is this fair\n' + lease, lease)), {}, 'a long paste with no label');
  assert.equal(steps('email my landlord\nWhat I want back: a warm reply.\nAsk me for anything you need to know first.'), '4,0');
});

test('a slider the words already speak to is left alone, and the line reads right', () => {
  assert.ok(saysSlider('email my landlord\n Tone: warm.', 'Tone') && !saysSlider('the tone: hmm', 'Tone'));
  const { tone, creative } = guessTune('text my friends about the party');
  assert.equal(lineOf([{ key: 'tone', ...tone }]), 'Tone: relaxed and friendly, just for this one. Sounds like someone you know.');
  assert.equal(lineOf([{ key: 'creative', ...creative }]), 'Ideas: some creative ideas, just for this one. Sounds like you want ideas.');
  assert.equal(lineOf([{ key: 'tone', ...tone }, { key: 'creative', ...creative }]), 'Tone: relaxed. Ideas: some creative.');
  assert.equal(lineOf([{ key: 'tone', step: 5, why: '' }]), 'Tone: formal and professional, just for this one.');
  assert.equal(lineOf([]), '');
});
