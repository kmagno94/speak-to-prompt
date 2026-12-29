// 🛣️ Road trip (AGT-300): the plain rules in app/lib/road.js. Run: node --test tests/road.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.__DEV_OK__ = false;   // vite fills this in for the real build
const R = await import('../app/lib/road.js');
const F = await import('../app/lib/finds.js');
const W = await import('../app/lib/walk.js');

/* Part 1 */
test('exit numbers: even interstates run east and west, odd ones north and south, everything else makes no guess', () => {
  assert.equal(R.directionFrom('I-80', 'up'), 'East');
  assert.equal(R.directionFrom('I-80', 'down'), 'West');
  assert.equal(R.directionFrom('I-95', 'up'), 'North');
  assert.equal(R.directionFrom('interstate 95', 'down'), 'South');
  for (const road of ['I-495', 'I-287', 'Garden State Parkway', 'US-30', 'Route 9', '']) assert.equal(R.directionFrom(road, 'up'), '', road);
});
test('a highway reads the same however it is typed', () => {
  for (const s of ['80', 'i80', 'I 80', 'i-80', 'Interstate 80']) assert.deepEqual(R.splitHighway(s), { highway: 'I-80', direction: '' }, s);
  assert.deepEqual(R.splitHighway('I-80 eastbound'), { highway: 'I-80', direction: 'East' });
  assert.deepEqual(R.splitHighway('us 30'), { highway: 'US-30', direction: '' });
  assert.deepEqual(R.splitHighway('PA Turnpike'), { highway: 'PA Turnpike', direction: '' });
});
test('the search: the highway and direction for rest areas, only the town for the rest', () => {
  const t = { highway: 'I-80', direction: 'East', town: 'Blakeslee PA' };
  assert.equal(R.roadQuery({ ...t, need: R.NEEDS[3] }), 'I-80 East rest area near Blakeslee PA');
  assert.equal(R.roadQuery({ ...t, need: R.NEEDS[1] }), 'food near Blakeslee PA');
  assert.equal(R.roadQuery({ ...t, need: R.NEEDS[2] }), 'gas station near Blakeslee PA');
  assert.equal(R.roadQuery({ ...t, need: 'EV charger' }), 'EV charger near Blakeslee PA');
  assert.equal(R.roadQuery({ ...t, direction: 'West', need: R.NEEDS[3] }), 'I-80 West rest area near Blakeslee PA');
  assert.equal(R.roadQuery({ need: R.NEEDS[3], highway: '', direction: '', town: 'Blakeslee PA' }), 'rest area near Blakeslee PA');
  const links = F.findOf('road').links(R.roadQuery({ ...t, need: R.NEEDS[0] }), { ...t, need: R.NEEDS[0] });
  assert.deepEqual(links.map((l) => decodeURIComponent(l.url.split('query=')[1])), ['I-80 East rest area near Blakeslee PA', 'gas station near Blakeslee PA']);
});
test('Find anything: road words open Road trip with what you said filled in, and the other finds keep theirs', () => {
  assert.equal(F.matchFind('rest stop on I-80').id, 'road');
  assert.deepEqual(F.matchFind('bathroom off the highway near Blakeslee, PA').taps, { need: R.NEEDS[0], town: 'Blakeslee PA' });
  assert.deepEqual(F.matchFind('food at the next exit on I-80 east').taps, { need: R.NEEDS[1], highway: 'I-80', direction: 'East' });
  assert.equal(R.spotRoad('gas on I-77 near Charlotte, heading to North Carolina').direction, undefined);
  for (const [w, id] of [['ramen near me', 'food'], ['lunch in West Virginia', 'food'], ['things to do on a road trip', 'activity'], ['phone charger in stock near me', 'nearby'], ['buy snacks for a road trip', 'amazon'], ['how to change a tire video', 'youtube']]) assert.equal(F.matchFind(w).id, id, w);
});
test('the walk asks 2 questions at most, and one answer covers the road and the town', () => {
  assert.equal(W.findAsks('road', {}).length, 2);
  assert.deepEqual(R.roadAndTown('80 east, Blakeslee PA'), { highway: 'I-80', direction: 'East', town: 'Blakeslee PA' });
  assert.deepEqual(R.roadAndTown('I-80 West, West Hazleton'), { highway: 'I-80', direction: 'West', town: 'West Hazleton' });
  assert.deepEqual(R.roadAndTown('Near me'), {});
  assert.equal(W.findSearch('road', W.findTaps({}, W.findAsks('road', {}), { need: R.NEEDS[1], road: 'I-80 East, Blakeslee PA' }), ''), 'food near Blakeslee PA');
});
test('Read is told about the taps but never asked for a search of its own', () => {
  const out = F.withFindRead('RAW THOUGHTS:\nhi', F.findOf('road'), ['need']);
  assert.ok(/Road trip/.test(out) && /RAW THOUGHTS:\nhi$/.test(out) && !/"maps"/.test(out));
  assert.ok(/"maps"/.test(F.withFindRead('RAW THOUGHTS:\nhi', F.findOf('amazon'), [])));
});
