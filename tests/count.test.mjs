/* Usage count buckets (AGT-252): the only thing about time a count carries. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { bucket } from '../app/lib/bucket.js';

test('return buckets: week 1, weeks 2 to 4, month 2 and later; odd input is week 1', () => {
  const now = Date.parse('2026-12-05T12:00:00Z');
  assert.equal(bucket('2026-12-05', now), 'w1');
  assert.equal(bucket('2026-11-29', now), 'w1');
  assert.equal(bucket('2026-11-28', now), 'w2-4');
  assert.equal(bucket('2026-11-25', now), 'w2-4');
  assert.equal(bucket('2026-11-07', now), 'm2+');
  assert.equal(bucket('2026-10-21', now), 'm2+');
  assert.equal(bucket('', now), 'w1');
  assert.equal(bucket('not a date', now), 'w1');
  assert.equal(bucket('2027-01-01', now), 'w1');
});
