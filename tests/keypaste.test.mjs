import test from 'node:test';
import assert from 'node:assert/strict';
import { findKey, KEY_LOOKS } from '../app/lib/keypaste.js';

/* Made-up keys, put together here so no scanner mistakes this file for a leak. */
const fresh = 'AQ' + '.' + 'Ab8R' + 'a1B2'.repeat(11) + '_x';
const old = 'AIza' + 'a1B2'.repeat(8) + 'xyz';

test('finds new and old keys, alone or inside other text', () => {
  for (const k of [fresh, old]) for (const t of [k, '  ' + k + '\n', 'Your key: ' + k + ' (copied)', 'key=' + k + '.']) assert.equal(findKey(t), k, t.replace(k, '<key>'));
});
test('a different-looking single word is still tried, words are not', () => {
  assert.equal(findKey('z'.repeat(40)), 'z'.repeat(40));
  for (const no of ['', '   ', 'milk, eggs, and birthday candles', 'AQ.short', 'https://aistudio.google.com/apikey?x=1', 'AIza...x9Kq']) assert.equal(findKey(no), '', no);
});
test('the hint names both kinds', () => { assert.match(KEY_LOOKS, /AQ\./); assert.match(KEY_LOOKS, /AIza/); });
