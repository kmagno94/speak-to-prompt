// 🚗 Car mode (AGT-303): the plain rules in app/lib/car.js. Run: node --test tests/car.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.__DEV_OK__ = false;   // vite fills this in for the real build
const C = await import('../app/lib/car.js');
const SPOT = { lat: 41.0612, lng: -75.5510 };

test('a bearing: the stop is ahead, farther is about twice as far, and the words never say near me', () => {
  const l = C.roadLink('🅿️ Rest area', SPOT, 90, '');
  assert.deepEqual([l.ahead, l.direction, l.label], [true, 'East', 'Rest area ahead']);
  assert.equal(l.url, 'https://www.google.com/maps/search/rest+area/@41.06,-75.17,11z');
  assert.equal(l.far, 'https://www.google.com/maps/search/rest+area/@41.06,-74.78,11z');
  assert.ok(!/41\.0612|75\.551/.test(l.url + l.far), 'your exact spot stays home');
});
test('parked: a tapped direction gives a stop ahead, and wins over an old bearing', () => {
  const l = C.roadLink('⛽ Gas', SPOT, null, 'West');
  assert.deepEqual([l.ahead, l.direction, l.label], [true, 'West', 'Gas ahead']);
  assert.match(l.url, /gas\+station\/@41\.06,-75\.74,11z$/);
  assert.equal(C.roadLink('⛽ Gas', SPOT, 90, 'West').url, l.url);
});
test('no spot, or no direction yet: a near me search, never a dead end', () => {
  for (const l of [C.roadLink('🍔 Food', null, null, ''), C.roadLink('🍔 Food', null, null, 'East'), C.roadLink('🍔 Food', SPOT, null, '')])
    assert.deepEqual([l.ahead, l.label, l.url, l.far], [false, 'Food around me', 'https://www.google.com/maps/search/?api=1&query=food%20near%20me', '']);
  for (const n of C.NEEDS) assert.match(C.roadLink(n, null, null, '').url, /near%20me$/);
});
test('Food, Activity and all six Nearby links are near me searches', () => {
  assert.equal(C.NEARBY.length, 6);
  for (const u of [C.FOOD_LINK, C.FUN_LINK, ...C.NEARBY.map((n) => n.url)]) assert.match(u, /^https:\/\/www\.google\.com\/maps\/search\/\?api=1&query=.*near%20me$/);
});
test('your note goes under what is already there, or stands alone', () => {
  assert.equal(C.addNote('', ' call the vet '), 'call the vet');
  assert.equal(C.addNote('plan a picnic\n', 'and bring ice'), 'plan a picnic\n\nand bring ice');
  assert.equal(C.addNote('plan a picnic', '  '), 'plan a picnic');
  assert.equal(C.addNote(null, undefined), '');
});
