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
test('talking messily: the town stops at its state, and filler never joins it', () => {
  const town = (w) => R.spotRoad(w).town;
  assert.equal(town('getting near Blakeslee PA, oh and the kids are hungry too'), 'Blakeslee PA');
  assert.equal(town('getting near Blakeslee PA oh and the kids are hungry too'), 'Blakeslee PA');
  assert.equal(town('gas near Blakeslee um I think'), 'Blakeslee');
  assert.equal(town('food near Columbus, OH'), 'Columbus OH');
  assert.equal(town('food near Truth or Consequences NM'), 'Truth or Consequences NM');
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

/* Part 2. 0.001 degrees of longitude at 40 north is about 85 meters; of latitude, about 111. */
const at = (lat, lng, more) => ({ lat, lng, acc: 10, heading: null, speed: null, ...more });
const track = (...list) => { const t = new R.Track(); list.forEach(([r, now]) => t.add(r, now)); return t; };
const near = (a, b, d = 3) => assert.ok(R.turn(a, b) <= d, `${a} is not near ${b}`);
test('10 miles ahead of 40, -75 going east is 40.00, -74.81', () => {
  assert.deepEqual(R.pointAhead(40, -75, 90, 10), { lat: 40, lng: -74.81 });
  const a = R.aheadOf({ lat: 40, lng: -75 }, 90, { need: 'Food', direction: 'East' }), rest = R.aheadOf({ lat: 40, lng: -75 }, 90, { need: R.NEEDS[3], direction: 'East' });
  assert.deepEqual(a.far, R.pointAhead(40, -75, 90, 20), 'Look farther ahead is twice as far');
  assert.deepEqual(rest.at, R.pointAhead(40, -75, 90, 20), 'rest areas start at 20 miles');
  assert.equal(R.mapsAt('I-80 East rest area', { lat: 41.06, lng: -75.5 }), 'https://www.google.com/maps/search/I-80+East+rest+area/@41.06,-75.50,11z');
});
test('two readings 150 meters apart going east: a bearing near 90, and the second is where you are', () => {
  const t = track([at(40, -75), 0], [at(40, -74.9982), 6000]), r = t.check(6000);
  assert.equal(r.state, 'found'); near(r.bearing, 90);
  assert.deepEqual(t.spot, { lat: 40, lng: -74.9982 });
  assert.equal(track([at(40, -75, { acc: 90 }), 0], [at(40, -74.9982, { acc: 90 }), 3000]).check(3000).state, 'wait', 'not farther than both accuracies together');
});
test('parked: 20 meters of wobble never gives a direction, and 5 seconds is enough to ask', () => {
  const t = track([at(40, -75), 0], [at(40.00015, -75), 2000]);
  assert.equal(t.check(3000).state, 'wait');
  assert.deepEqual(t.check(5000), { state: 'ask' });
  assert.ok(t.spot, 'the spot is kept');
  assert.equal(track([at(40, -75, { speed: 29 }), 0]).check(5000).state, 'wait', 'one reading at highway speed is not parked');
});
test('out of time: the phone\'s heading if it is moving, otherwise ask', () => {
  const slow = [at(40, -75), 0];
  assert.equal(track(slow, [at(40.0005, -75), 9000]).check(14000).state, 'wait');
  assert.deepEqual(track(slow, [at(40.0005, -75), 9000]).check(15000), { state: 'ask' });
  assert.deepEqual(track(slow, [at(40.0005, -75, { heading: 275, speed: 12 }), 9000]).check(15000), { state: 'found', bearing: 275 });
  assert.deepEqual(new R.Track().check(99999), { state: 'wait' }, 'no reading yet is not an answer');
});
test('a bend over 45 degrees gives no answer until the road settles', () => {
  const north = [[at(40, -75), 0], [at(40.0009, -75), 3000]], t = track(...north, [at(40.0009, -74.9988), 6000]);
  assert.equal(t.check(6000).state, 'wait', 'just turned');
  assert.equal(t.check(15000).state, 'ask', 'never settled: ask');
  t.add(at(40.0009, -74.9976), 9000);
  const r = t.check(9000); assert.equal(r.state, 'found'); near(r.bearing, 90);
});
test('back from another app: under 2 minutes keeps the first reading, later starts over', () => {
  const soon = track([at(40, -75), 0]); soon.resume(110000);
  assert.equal(soon.check(111000).state, 'wait', 'the clock starts again');
  soon.add(at(40, -74.98), 112000); assert.equal(soon.check(112000).state, 'found');
  const late = track([at(40, -75), 0]); late.resume(121000); late.add(at(40, -74.98), 122000);
  assert.equal(late.reads.length, 1); assert.equal(late.check(122000).state, 'wait');
});
test('the sign\'s word for a heading: the highway number decides on 1 or 2 digit interstates', () => {
  assert.equal(R.signDirection('I-80', 50), 'East');
  assert.equal(R.signDirection('I-95', 50), 'North');
  assert.equal(R.signDirection('I-80', 200), 'West');
  assert.equal(R.signDirection('Garden State Parkway', 190), 'South');
  /* flipping it by hand turns the map around, whatever the readings said */
  assert.deepEqual(R.aheadOf({ lat: 40, lng: -75 }, 90, { need: 'Food', highway: 'I-80', direction: 'West' }).at, R.pointAhead(40, -75, 270, 10));
  assert.equal(R.aheadOf({ lat: 40, lng: -75 }, 90, { need: 'Food' }), null);
});
test('staging lets its own pages ask for location, and only its own', async () => {
  const { readFileSync } = await import('node:fs');
  assert.match(readFileSync(new URL('../staging-site/_headers', import.meta.url), 'utf8'), /Permissions-Policy: .*geolocation=\(self\)/);
});

/* Part 3 */
test('the compass names the closest direction, on iPhone and Android', () => {
  for (const [deg, word] of [[350, 'North'], [10, 'North'], [80, 'East'], [190, 'South'], [260, 'West']]) assert.equal(R.compassWord(deg), word, String(deg));
  assert.deepEqual(R.headingOf({ type: 'deviceorientation', webkitCompassHeading: 80, webkitCompassAccuracy: 10, alpha: 5 }), { deg: 80, poor: false });
  assert.equal(R.headingOf({ type: 'deviceorientation', webkitCompassHeading: 80, webkitCompassAccuracy: -1 }).poor, true);
  assert.equal(R.headingOf({ type: 'deviceorientationabsolute', alpha: 280 }).deg, 80);
  assert.equal(R.headingOf({ type: 'deviceorientation', alpha: 280, absolute: false }), null, 'a heading with no north in it is no compass');
  assert.equal(R.headingOf({ type: 'deviceorientationabsolute', alpha: null }), null);
});
test('the live dial takes the short way around', () => {
  assert.equal(R.nearestTurn(359, 1), 361);
  assert.equal(R.nearestTurn(361, 350), 350);
  assert.equal(R.nearestTurn(-5, 90), 90);
  assert.equal(R.nearestTurn(720, 10), 730);
});
test('swinging is jumpy, a steady turn or a small wobble is not', () => {
  assert.equal(R.jumpy([10, 80, 5, 90, 20]), true);
  assert.equal(R.jumpy([350, 20, 60, 100, 170]), false);
  assert.equal(R.jumpy([88, 91, 87, 90, 92, 89]), false);
});
