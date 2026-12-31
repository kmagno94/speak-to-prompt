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
test('every Food, Activity and Nearby button is a near me search, food is open now, and EV charger is gone', () => {
  for (const [k, l] of Object.entries(C.LISTS)) for (const t of l.tiles) assert.match(t.url, k === 'food' ? /^https:\/\/www\.google\.com\/maps\/search\/\?api=1&query=.*%20open%20now%20near%20me$/ : /query=(?!.*open%20now).*%20near%20me$/, k + ' ' + t.label);
  const names = C.LISTS.nearby.tiles.map((t) => t.label);
  for (const n of ['Target', 'Walmart', 'Grocery store', 'Gas']) assert.ok(names.includes(n), n);
  assert.ok(!names.some((n) => /EV/.test(n)));
  const has = (k) => C.LISTS[k].tiles.map((t) => t.label);
  for (const n of ['Burrito bowls', 'Pho', 'Hot pot', 'Halal']) assert.ok(has('food').includes(n), n);
  for (const n of ['Bar', 'Arcade', 'Gym']) assert.ok(has('fun').includes(n), n);
  assert.ok(![...has('food'), ...has('fun')].some((n) => /Mexican|Playground|Live music/.test(n)));
});
test('your own words: near you unless you named a place, kept once, short, 12 at most, and a broken save is an empty list', () => {
  const q = (u) => decodeURIComponent(u.split('query=')[1]);
  assert.equal(q(C.ownUrl(' ramen ', true)), 'ramen open now near me');
  assert.equal(q(C.ownUrl('go karts')), 'go karts near me');
  assert.equal(q(C.ownUrl('tacos near Hazleton', true)), 'tacos near Hazleton');
  assert.match(q(C.ownUrl('x'.repeat(200), true)), / open now near me$/);
  assert.deepEqual(C.addMine(['Ramen'], 'ramen '), ['Ramen']);
  assert.deepEqual(C.addMine(['Ramen'], '  car  wash '), ['Ramen', 'car wash']);
  assert.deepEqual(C.addMine([], '   '), []);
  assert.equal(C.addMine([], 'y'.repeat(90))[0].length, 40);
  const full = Array.from({ length: 12 }, (_, i) => 'p' + i); assert.equal(C.addMine(full, 'one more'), full);
  assert.deepEqual(C.readMine(null), { food: [], fun: [], nearby: [] });
  assert.deepEqual(C.readMine('{"food":["ramen",7,"RAMEN"],"nearby":"x","other":["a"]}'), { food: ['ramen'], fun: [], nearby: [] });
  assert.deepEqual(C.readMine('{oops'), { food: [], fun: [], nearby: [] });
});
test('your note goes under what is already there, or stands alone', () => {
  assert.equal(C.addNote('', ' call the vet '), 'call the vet');
  assert.equal(C.addNote('plan a picnic\n', 'and bring ice'), 'plan a picnic\n\nand bring ice');
  assert.equal(C.addNote('plan a picnic', '  '), 'plan a picnic');
  assert.equal(C.addNote(null, undefined), '');
});
