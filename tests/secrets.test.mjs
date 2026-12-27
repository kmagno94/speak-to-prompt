import test from 'node:test';
import assert from 'node:assert/strict';
import { findSecrets, blankOut, secretNames, luhn } from '../app/lib/secrets.js';

const kinds = (t) => findSecrets(t).map((f) => f.kind).join(',');
/* Made-up keys, put together here so no scanner mistakes this file for a leak. */
const google = 'AIza' + 'a1B2'.repeat(8) + 'xyz';
const googleNew = 'AQ' + '.' + 'Ab8R' + 'a1B2'.repeat(11) + 'x';   /* how AI Studio's keys look since 2026 */
const openai = 'sk-' + 'proj-' + 'a1B2'.repeat(8);
const github = 'ghp' + '_' + 'a1B2'.repeat(9);
const aws = 'AKIA' + 'ABCD2345'.repeat(2);

test('finds each kind', () => {
  for (const k of [google, googleNew, openai, github, aws]) assert.equal(kinds('here ' + k + ' ok'), 'key', k);
  for (const p of ['admin password: Tiger!2291 firmware 3.2', 'wifi pw is hunter2', 'Password: sunshine', 'passcode = 99812', 'my PIN is 4821.', 'password: "p@ssword"']) assert.equal(kinds(p), 'password', p);
  for (const c of ['card 4111 1111 1111 1111 exp 04/29', 'amex 3782-822463-10005', '5555555555554444']) assert.equal(kinds(c), 'card', c);
  assert.equal(kinds('ssn 123-45-6789 for the form'), 'ssn');
});

test('stays quiet on ordinary words and numbers', () => {
  for (const no of [
    'call me at 555-010-2233 or (555) 010 2233', 'my password keeps getting rejected, help', 'the password is wrong and I am stuck',
    'password is case-sensitive', 'password is at least 8 characters', 'Password: please help me reset it', 'pin: location on the map',
    'password: [removed]', 'order 1234567890123456 shipped', 'zip 90210-1234, invoice 000-12-3456', 'ask-me-anything-about-sk-learn-pipelines-today',
    'tracking 9400111899223197428490', '4111 1111 1111 1112', 'password: https://example.com/reset',
  ]) assert.equal(kinds(no), '', no);
  assert.equal(luhn('4111 1111 1111 1112'), false);
});

test('blanks only the secret and never names it', () => {
  const t = 'admin password: Tiger!2291, card 4111 1111 1111 1111. phone 555-010-2233';
  assert.equal(blankOut(t), 'admin password: [removed], card [removed]. phone 555-010-2233');
  assert.equal(secretNames(findSecrets(t)), 'a password and a card number');
  assert.equal(blankOut('password: ' + openai), 'password: [removed]');
  assert.equal(findSecrets(blankOut(t)).length, 0);
});
