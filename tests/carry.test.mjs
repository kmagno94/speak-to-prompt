/* Move to another device (app/lib/carry.js, v2.1.118): what comes along, what never does,
   and that a drop or move code opens only with its own key or PIN. The screens run in tests/smoke.mjs. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { collect, accept, summary, newDrop, linkFor, dropFrom, sealDrop, openDrop, newPin, toCode, fromCode, putIn,
  CARRY_KEYS, NEVER, DROP_MS, CODE_MS, ID_RE, KEY_RE } from '../app/lib/carry.js';

const saved = { 'stp-context': '[{"id":"a","title":"Work","text":"I teach 3rd grade"}]', 'stp-ideas': '[{"id":"i1","text":"one","context":{"trail":[],"signals":[]}}]', 'stp-mode': 'auto', 'stp-gemini-key': 'AIzaSECRET', 'stp-run-pass': 'pass', 'stp-dev': '1', 'stp-mic-deaf': '1' };
const get = (k) => (k in saved ? saved[k] : null);

test('collect: your stuff only, never the key or the run log pass', () => {
  const items = collect(get);
  assert.deepEqual(Object.keys(items).sort(), ['stp-context', 'stp-ideas', 'stp-mode']);
  for (const k of NEVER) assert.ok(!CARRY_KEYS.includes(k), k + ' is never carried');
  assert.ok('stp-dev' in collect(get, true) && !('stp-run-pass' in collect(get, true)), 'staging brings dev tools along, never the pass');
});

test('accept: unknown names are dropped, so a crafted drop can never write the key', () => {
  assert.deepEqual(accept({ 'stp-mode': 'auto', 'stp-gemini-key': 'EVIL', 'stp-run-pass': 'x', __proto__: { a: 1 } }), { 'stp-mode': 'auto' });
  assert.deepEqual([accept({ 'stp-play-ai': '0' }), accept({ 'stp-play-ai': '1' }), accept({ 'stp-play-ai': 'x' })], [{ 'stp-play-ai': '0' }, { 'stp-play-ai': '1' }, {}], 'the Cards switch moves, off too');
  assert.equal(accept({ 'stp-mode': 5 }), null);
  assert.equal(accept(['stp-mode']), null);
  assert.equal(accept({ 'stp-ideas': 'x'.repeat(2000001) }), null);
  assert.deepEqual(accept({ 'stp-dev': '1' }), {}, 'live never takes dev tools');
});

test('summary: plain words', () => {
  assert.equal(summary({ 'stp-context': '[1]', 'stp-ideas': '[1]' }), 'your context, your ideas and your settings');
  assert.equal(summary({ 'stp-mode': 'auto' }), 'your settings');
});

test('QR drop: the link carries a random id and key after #, and only its own key opens it', async () => {
  const drop = newDrop();
  assert.match(drop.id, ID_RE); assert.match(drop.key, KEY_RE);
  assert.notEqual(newDrop().key, drop.key);
  const link = linkFor('https://jumblepal.com', '/', drop);
  assert.equal(link, 'https://jumblepal.com/#sendto=' + drop.id + '.' + drop.key);
  assert.deepEqual(dropFrom(link), drop);
  assert.equal(dropFrom('https://jumblepal.com/#sendto=short.key'), null);
  assert.equal(dropFrom('hello'), null);
  const items = collect(get);
  const blob = await sealDrop(items, drop);
  assert.match(blob, /^[A-Za-z0-9_-]+$/, 'base64url, what the Worker accepts');
  /* The whole phrase, never just '3rd': random base64 holds any 3 letters now and then (v2.1.152), but never a space */
  assert.ok(!blob.includes('3rd grade') && !Buffer.from(blob, 'base64').toString().includes('3rd grade'), 'the Worker sees no words');
  assert.deepEqual(await openDrop(blob, drop), items);
  assert.equal(await openDrop(blob, newDrop()), null, 'another key cannot open it');
  const bad = blob.slice(0, 30) + (blob[30] === 'A' ? 'B' : 'A') + blob.slice(31);
  assert.equal(await openDrop(bad, drop), null, 'changed bytes do not open');
  const old = await sealDrop(items, drop, Date.now() - DROP_MS - 120000);
  assert.equal(await openDrop(old, drop), null, 'too old');
});

test('move code: opens with its PIN only, for 15 minutes', async () => {
  const pin = newPin();
  assert.match(pin, /^\d{6}$/);
  const items = collect(get);
  const code = await toCode(items, pin);
  assert.ok(code.startsWith('JPMOVE2 ') && !code.includes('3rd grade') && !Buffer.from(code.slice(8), 'base64').toString().includes('3rd grade'), 'the code holds no words');
  assert.deepEqual(await fromCode(code, pin), { items });
  assert.deepEqual(await fromCode('  ' + code.replace(' ', ' \n') + '\n', pin), { items }, 'spaces and line breaks from a paste are fine');
  const wrong = pin === '000000' ? '000001' : '000000';
  assert.deepEqual(await fromCode(code, wrong), { error: 'pin' });
  assert.deepEqual(await fromCode(code, '12'), { error: 'pin' });
  assert.deepEqual(await fromCode('JPMOVE1 abc', pin), { error: 'code' }, 'the old staging move code is not this');
  assert.deepEqual(await fromCode(await toCode(items, pin, Date.now() - CODE_MS - 1000), pin), { error: 'old' });
});

test('putIn: replaces carried items, clears your stuff the other device lacks, never touches the key', () => {
  const store = { 'stp-ideas': '[9]', 'stp-memory': '{"a":1}', 'stp-started': '1', 'stp-gemini-key': 'MINE' };
  const n = putIn({ 'stp-mode': 'auto', 'stp-context': '[1]' }, (k, v) => { store[k] = v; }, (k) => { delete store[k]; });
  assert.equal(n, 2);
  assert.deepEqual(store, { 'stp-mode': 'auto', 'stp-context': '[1]', 'stp-started': '1', 'stp-gemini-key': 'MINE' });
});

import { merge, hasStuff } from '../app/lib/carry.js';
test('hasStuff: only your own stuff counts, not settings', () => {
  assert.equal(hasStuff({ 'stp-mode': 'auto', 'stp-started': '1' }), false);
  assert.equal(hasStuff({ 'stp-context': '[]', 'stp-ideas': '[]' }), false);
  assert.equal(hasStuff({ 'stp-context': '[{"id":"a","title":"t","text":"x"}]' }), true);
  assert.equal(hasStuff({ 'stp-memory': '{"on":false,"facts":[]}' }), false);
});

test('merge: keeps both devices\' pieces, ideas and facts, this device\'s settings, and seen flags from either', () => {
  const local = { 'stp-context': '[{"id":"a","title":"Home","text":"Two kids"}]', 'stp-ideas': '[{"id":"i1","text":"one"}]',
    'stp-memory': '{"on":false,"facts":[{"t":"Lives in Ohio","at":2}]}', 'stp-mode': 'quick', 'stp-runs': '2', 'stp-core': '{"me":1}' };
  const incoming = { 'stp-context': '[{"id":"a","title":"Work","text":"Bakery"},{"id":"b","title":"Home","text":"two kids"}]',
    'stp-ideas': '[{"id":"i1","text":"one"},{"id":"i2","text":"two"}]', 'stp-memory': '{"on":true,"facts":[{"t":"lives in ohio","at":1},{"t":"Has a dog","at":3}]}',
    'stp-mode': 'auto', 'stp-runs': '7', 'stp-started': '1', 'stp-core': '{"other":1}', 'stp-writer': 'gemini' };
  const m = merge(local, incoming);
  const ctx = JSON.parse(m['stp-context']);
  assert.equal(ctx.length, 2, 'the same piece (any case) once, a different piece with the same id kept');
  assert.equal(new Set(ctx.map((c) => c.id)).size, 2);
  assert.deepEqual(JSON.parse(m['stp-ideas']).map((i) => i.id), ['i1', 'i2']);
  assert.deepEqual(JSON.parse(m['stp-memory']), { on: true, facts: [{ t: 'Lives in Ohio', at: 2 }, { t: 'Has a dog', at: 3 }] });
  assert.equal(m['stp-mode'], 'quick', 'this device keeps its own mode');
  assert.equal(m['stp-core'], '{"me":1}', 'and its own core');
  assert.equal(m['stp-writer'], 'gemini', 'settings it never had come over');
  assert.equal(m['stp-runs'], '7');
  assert.equal(m['stp-started'], '1');
  assert.deepEqual(merge({ 'stp-context': 'not json' }, { 'stp-context': '[{"id":"z","title":"t","text":"x"}]' })['stp-context'], '[{"id":"z","title":"t","text":"x"}]', 'a broken local list never crashes it');
});

import { tidy } from '../app/lib/carry.js';
test('tidy: a crafted or broken drop is rebuilt in the shape the app saves, or dropped, so it can never leave the app stuck', () => {
  assert.equal(tidy('stp-context', '[{"id":"a","name":"Work","text":5},"junk",null]'), '[{"id":"a","title":"","text":""}]', 'wrong fields become empty strings, junk rows go');
  assert.equal(tidy('stp-context', '{"not":"a list"}'), null);
  assert.equal(tidy('stp-context', 'not json'), null);
  const ideas = JSON.parse(tidy('stp-ideas', '[{"id":"i1","text":"hi","context":{"trail":"oops","signals":[1]},"kind":{"x":1},"evil":"<script>"},{"id":2,"text":"no"}]'));
  assert.deepEqual(ideas, [{ id: 'i1', text: 'hi', context: { trail: [], signals: [] } }]);
  assert.equal(tidy('stp-memory', '{"on":"yes","facts":[{"t":"Ohio","at":"x"},{"t":""},7]}'), '{"on":false,"facts":[{"t":"Ohio","at":0}]}');
  assert.equal(tidy('stp-core', '[1]'), null);
  assert.equal(tidy('stp-tune', '{"tone":4}'), null, 'sliders are for one prompt now (AGT-31), so an older copy never brings its own');
  assert.ok(!CARRY_KEYS.includes('stp-tune'));
  assert.equal(tidy('stp-started', 'true'), null);
  assert.equal(tidy('stp-started', '1'), '1');
  assert.equal(tidy('stp-mode', 'auto'), 'auto');
  assert.equal(tidy('stp-mode', '<img src=x>'), null);
  assert.equal(tidy('stp-runs', '12'), '12');
  assert.equal(tidy('stp-runs', '-1'), null);
});
