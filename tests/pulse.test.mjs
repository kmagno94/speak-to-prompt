/* Pal's Pulse (AGT-252, 12/15): mood, streak, trophies and the meters on the staging dashboard. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { toolUse, dropOff, newVisits, TOOLS, SCREENS, keyWall, whereGoes, pathRows, PATH_MIN, eastern, mood, streak, trophies, newTrophies, copyRate, regulars, country, todayVsWeek, sum, ago } from '../app/lib/pulse.js';

import { COUNT_TOOLS, COUNT_SCREENS } from '../worker/report-relay.js';

const D = (list) => list.map(([visit, built = 0, copied = 0], i) => ({ d: '2026-12-' + String(i + 1).padStart(2, '0'), visit, built, copied }));

test("Pal's mood: asleep at 0 visits today, waving at a trickle, party at 2x the 7-day average", () => {
  assert.equal(mood(D([[4], [4], [4], [4], [4], [4], [4], [0]])), 'asleep');
  assert.equal(mood(D([[4], [4], [4], [4], [4], [4], [4], [5]])), 'waving');
  assert.equal(mood(D([[4], [4], [4], [4], [4], [4], [4], [8]])), 'party');
  assert.equal(mood(D([[0], [0], [0], [0], [0], [0], [0], [1]])), 'waving', 'one visit after a quiet week is not a party');
  assert.equal(mood(D([[0], [0], [0], [0], [0], [0], [0], [3]])), 'party');
  assert.equal(mood([]), 'asleep');
  const t = todayVsWeek(D([[1], [2], [3], [4], [5], [6], [7], [9]]));
  assert.deepEqual(t, { today: 9, yesterday: 7, avg7: 4 });
});

test('streak: days in a row with a prompt built; today with none yet does not break it; best is the longest run', () => {
  assert.deepEqual(streak(D([[1, 1], [1, 1], [1, 0], [1, 1], [1, 1], [1, 1], [1, 1]])), { now: 4, best: 4 });
  assert.deepEqual(streak(D([[1, 1], [1, 1], [1, 1], [1, 0], [1, 2], [1, 0]])), { now: 1, best: 3 }, 'today has none yet: counts from yesterday');
  assert.deepEqual(streak(D([[1, 1], [1, 0], [1, 0]])), { now: 0, best: 1 });
  assert.deepEqual(streak([]), { now: 0, best: 0 });
});

test('trophies at 10, 50, 100, 500 and 1,000 prompts built; confetti only for new ones', () => {
  assert.deepEqual(trophies(120).map((t) => t.got), [true, true, true, false, false]);
  assert.deepEqual(newTrophies(120, [10]), [50, 100]);
  assert.deepEqual(newTrophies(120, [10, 50, 100]), []);
  assert.deepEqual(newTrophies(5, 'junk'), []);
});

test('copy rate, regulars meter, sums, countries and times', () => {
  assert.equal(copyRate(0, 0), null);
  assert.equal(copyRate(8, 6), 75);
  assert.equal(copyRate(2, 5), 100, 'never over 100');
  const r = regulars({ w1: 6, 'w2-4': 3, 'm2+': 1 });
  assert.equal(r.all, 10);
  assert.deepEqual(r.parts.map((p) => p.pct), [60, 30, 10]);
  assert.equal(regulars(null).all, 0);
  assert.equal(sum(D([[1, 2], [3, 4]]), 'built'), 6);
  assert.equal(sum(D([[1, 2], [3, 4]]), 'visit', 1), 3);
  assert.equal(country('US').flag, '🇺🇸');
  assert.equal(country('US').name, 'United States');
  assert.equal(country('XX').name, 'Unknown');
  assert.equal(country('<b>').flag, '🌐');
  const now = Date.parse('2026-12-15T12:00:00Z');
  assert.equal(ago(now - 20000, now), 'just now');
  assert.equal(ago(now - 3 * 60000, now), '3 min ago');
  assert.equal(ago(now - 3 * 3600000, now), '3 h ago');
});

test('UTC days on Kevin\'s clock: 7 PM to 7 PM EST in winter, 8 PM to 8 PM EDT in summer (12/15)', () => {
  assert.equal(eastern(Date.parse('2026-12-15T18:00:00Z')), '7 PM to 7 PM EST');
  assert.equal(eastern(Date.parse('2027-07-04T12:00:00Z')), '8 PM to 8 PM EDT');
});

test('paths: finish and copy rates, one plain next step each, and nothing said before there are enough starts', () => {
  const say = (d, k) => pathRows(d).find((r) => r.key === k);
  const d = { pal: { start: 100, built: 30, copied: 20 }, play: { start: 100, built: 80, copied: 20 }, big: { start: 30, built: 25, copied: 20 }, regular: { start: 400, built: 300, copied: 240 }, car: { start: 500, built: 4, copied: 3 } };
  assert.deepEqual(pathRows(d).map((r) => r.key), ['pal', 'play', 'big', 'regular', 'car']);
  assert.deepEqual([say(d, 'pal').done, say(d, 'pal').copy], [30, 67]);
  assert.match(say(d, 'pal').say, /^Refine the steps/);
  assert.match(say(d, 'play').say, /^Refine the prompt/);
  assert.match(say(d, 'big').say, /easier to find/);
  assert.match(say(d, 'regular').say, /^Keep: /);
  assert.match(say({ ...d, big: { start: 31, built: 2, copied: 1 } }, 'big').say, /^Could cut/);
  assert.match(say(d, 'car').say, /judge it on opens/, 'Car mode is mostly Maps taps');
  assert.equal(say({ pal: { start: PATH_MIN - 1, built: 0, copied: 0 } }, 'pal').say, 'Too early to say, 29 of 30 starts');
  for (const none of [undefined, null, {}]) assert.ok(pathRows(none).every((r) => r.start === 0 && r.done === null));
});

test('key wall and where prompts go: numbers, shares, and nothing claimed before there are enough prompts', () => {
  const say = (gemini, nokey, failed) => keyWall({ gemini, nokey, failed }).say;
  assert.deepEqual(keyWall({ gemini: 10, nokey: 25, failed: 5 }).rows.map((r) => [r.key, r.n, r.pct]), [['gemini', 10, 25], ['nokey', 25, 63], ['failed', 5, 13]]);
  assert.match(say(10, 25, 5), /^The key is the wall/);
  assert.match(say(30, 5, 5), /^Gemini fails too often/);
  assert.match(say(40, 5, 1), /not the wall/);
  assert.equal(say(20, 9, 0), 'Too early to say, 29 of 30 prompts');
  assert.equal(whereGoes({ copy: 10, claude: 25 }).say, 'Most used: Claude');
  assert.equal(whereGoes({ copy: 2 }).say, 'Too early to say, 2 of 30 copies');
  for (const none of [undefined, null, {}]) assert.ok(keyWall(none).rows.every((r) => r.n === 0 && r.pct === null) && whereGoes(none).rows.length === 6);
});

test('tools, Guide me drop-off and new visits: every label the Worker takes has a row, and nothing is claimed early', () => {
  assert.deepEqual(TOOLS.map((x) => x[0]).sort(), [...COUNT_TOOLS].sort()); assert.deepEqual(SCREENS.map((x) => x[0]).sort(), [...COUNT_SCREENS].sort());
  const all = Object.fromEntries(COUNT_TOOLS.map((t) => [t, 5]));
  assert.equal(toolUse({ ...all, mic: 20, boost: 0 }).say, 'Most used: 🎤 Talk it out. Least used: ✨ Boost');
  assert.equal(toolUse({ mic: 29 }).say, 'Too early to say, 29 of 30 taps');
  assert.equal(dropOff({ ask: 25, tell: 10 }).say, 'Look here first: Pal\'s questions'); assert.equal(dropOff({ ask: 2 }).say, 'Too early to say, 2 of 30 exits');
  assert.match(newVisits({ fresh: 12, all: 40 }), /^12 of 40 visits \(30%\)/); assert.match(newVisits({ fresh: 0, all: 0 }), /^No visits/);
  for (const none of [undefined, null, {}]) assert.ok(toolUse(none).rows.length === COUNT_TOOLS.length && dropOff(none).rows.every((r) => r.n === 0 && r.pct === null) && newVisits(none));
});
