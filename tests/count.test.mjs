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

/* Pal's Pulse (AGT-252, 12/15): a visit carries the referring site's name only. */
import { refHost } from '../app/lib/refhost.js';
test('visits: the referring site is a name only, never a path or query; JumblePal itself and odd input are empty', () => {
  assert.equal(refHost('https://www.tiktok.com/@maya/video/123?lang=en', 'jumblepal.com'), 'tiktok.com');
  assert.equal(refHost('https://l.instagram.com/?u=https%3A%2F%2Fjumblepal.com', 'jumblepal.com'), 'l.instagram.com');
  assert.equal(refHost('https://t.co/abc', 'jumblepal.com'), 't.co');
  assert.equal(refHost('', 'jumblepal.com'), '');
  assert.equal(refHost('https://jumblepal.com/#privacy', 'jumblepal.com'), '');
  assert.equal(refHost('https://www.jumblepal.com/', 'jumblepal.com'), '');
  assert.equal(refHost('https://staging.jumblepal.com/', 'jumblepal.com'), '');
  assert.equal(refHost('http://localhost:5173/', 'jumblepal.com'), '');
  assert.equal(refHost('http://192.168.1.4/', 'jumblepal.com'), '');
  assert.equal(refHost('not a link', 'jumblepal.com'), '');
  assert.equal(refHost('android-app://com.google.android.gm/', 'jumblepal.com'), 'com.google.android.gm', 'an Android app shows as its name');
});
