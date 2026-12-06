/* Move my staging data (app/lib/move.js, v2.1.116): which copy a page is, what gets packed,
   and what a handed-over message or move code may hold. The two-tab flow runs in tests/smoke.mjs. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { side, pack, unpack, toCode, fromCode, MAX_ITEMS, NEW_ORIGIN } from '../app/lib/move.js';

test('side: the new address, the old ones, and everything else', () => {
  assert.equal(side(NEW_ORIGIN), 'new');
  assert.equal(side('https://jumblepal.com'), 'old');
  assert.equal(side('https://kmagno94.github.io'), 'old');
  assert.equal(side('http://localhost:8765'), '');
  assert.equal(side('https://staging.jumblepal.com.evil.example'), '');
  assert.equal(side('http://staging.jumblepal.com'), '');
});

test('pack: only staging (stg:) items, named without the prefix; live items stay behind', () => {
  const items = pack([['stg:stp-ideas', '[1]'], ['stp-key', 'LIVE-KEY'], ['stg:stp-run-pass', 'p'], ['stg:bad name!', 'x'], ['stg:n', 5]]);
  assert.deepEqual(items, { 'stp-ideas': '[1]', 'stp-run-pass': 'p' });
});

test('unpack: plain names to strings, within limits, or nothing', () => {
  assert.deepEqual(unpack({ type: 'stg-move', items: { a: '1' } }), { a: '1' });
  assert.equal(unpack({ type: 'other', items: { a: '1' } }), null);
  assert.equal(unpack({ type: 'stg-move', items: ['a'] }), null);
  assert.equal(unpack({ type: 'stg-move', items: { a: 1 } }), null);
  assert.equal(unpack({ type: 'stg-move', items: { '../x': 'y' } }), null);
  assert.equal(unpack({ type: 'stg-move', items: JSON.parse('{"__proto__":"y"}') }), null, 'a __proto__ name is refused');
  const many = {}; for (let i = 0; i <= MAX_ITEMS; i++) many['k' + i] = '';
  assert.equal(unpack({ type: 'stg-move', items: many }), null);
  assert.equal(unpack({ type: 'stg-move', items: { big: 'x'.repeat(4000001) } }), null);
  assert.equal(unpack(null), null);
});

test('move code: round trip with emoji, and junk is refused', () => {
  const items = { 'stp-ideas': JSON.stringify([{ text: 'Café ☕ idea 💡' }]), 'stp-run-pass': 'pässword' };
  const code = toCode(items);
  assert.ok(code.startsWith('JPMOVE1 '));
  assert.deepEqual(fromCode('  ' + code + '\n'), items);
  assert.equal(fromCode('JPMOVE1 not-base64!!'), null);
  assert.equal(fromCode('hello'), null);
  assert.equal(fromCode(''), null);
});
