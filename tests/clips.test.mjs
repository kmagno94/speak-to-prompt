/* #117 🎬 Pal's Picture Show: one clip script per tool belt stop, examples as data (app/lib/clips.js). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CLIPS, CLIP_KEYS, framesFor, keyFrames, FRAME_MS, LEAD_MS } from '../app/lib/clips.js';
import { runBeats } from '../app/lib/beats.js';

const STOPS = ['start', 'find', 'boost', 'context', 'options', 'strip', 'dock', 'belt'];

test('every one of the 8 tour stops has a clip, in tour order', () => {
  assert.deepEqual(CLIP_KEYS, STOPS);
});

test('each clip has 2 or 3 Ways to use it examples and a When you\'d use it line', () => {
  for (const k of STOPS) {
    const c = CLIPS[k];
    assert.ok(c.examples.length >= 2 && c.examples.length <= 3, k + ': ' + c.examples.length + ' examples');
    assert.ok(c.examples.every((e) => typeof e.label === 'string' && e.label.length <= 22), k + ': short chip labels');
    assert.ok(c.use && c.use.length <= 70, k + ': use line');
  }
});

test('Find covers Food, Amazon and YouTube', () => {
  assert.deepEqual(CLIPS.find.examples.map((e) => e.label.replace(/^\S+\s/, '')), ['Food', 'Amazon', 'YouTube']);
});

test('every example gives 3 to 6 frames, each with a short caption, and runs 6 to 10 seconds', () => {
  for (const k of STOPS) CLIPS[k].examples.forEach((_, i) => {
    const f = framesFor(k, i);
    assert.ok(f.length >= 3 && f.length <= 6, k + i + ': ' + f.length + ' frames');
    assert.ok(f.every((x) => x.cap && x.cap.length <= 32), k + i + ': captions ' + f.map((x) => x.cap).join(' | '));
    const secs = (f.length * FRAME_MS) / 1000;
    assert.ok(secs >= 6 && secs <= 10, k + i + ': ' + secs + 's');
  });
});

test('examples change what the clip shows, not just the chip', () => {
  for (const k of STOPS) {
    const a = JSON.stringify(framesFor(k, 0)), b = JSON.stringify(framesFor(k, 1));
    assert.notEqual(a, b, k);
  }
});

test('no em dashes anywhere in the clips', () => {
  const all = JSON.stringify(STOPS.map((k) => [CLIPS[k].use, CLIPS[k].examples, CLIPS[k].examples.map((_, i) => framesFor(k, i))]));
  assert.ok(!/—/.test(all));
});

test('big mode and the Reduce Motion strip get 3 frames: first, middle, last', () => {
  const f = framesFor('dock', 0), k = keyFrames(f);
  assert.equal(k.length, 3);
  assert.equal(k[0], f[0]); assert.equal(k[2], f[f.length - 1]);
  assert.equal(keyFrames(f.slice(0, 3)).length, 3);
});

test('framesFor wraps around and knows nothing about unknown tools', () => {
  assert.deepEqual(framesFor('find', 3), framesFor('find', 0));
  assert.deepEqual(framesFor('nope'), []);
  assert.equal(LEAD_MS, 1000);
});

test('the shared beat runner applies beats in order and stops when asked', async () => {
  const seen = [];
  await new Promise((done) => runBeats([[5, 'a'], [5, 'b']], (b) => seen.push(b[1]), null, done));
  assert.deepEqual(seen, ['a', 'b']);
  const late = [];
  const stop = runBeats([[30, 'x']], (b) => late.push(b[1]));
  stop();
  await new Promise((r) => setTimeout(r, 60));
  assert.deepEqual(late, []);
});
