/* 💾 Save points (AGT-125, app/lib/savepoints.js): the rules on their own. The screens run in tests/smoke.mjs ("save points"). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readText, writeText, numberedLines, numbersSaid, onlySaid, madeFrom, plainFrom, applyChanges, addWords, fitText, sendText, quiet, seen, use, newest, ago, tidyPoint, tidyPoints, parsePoints, mergePoints,
  iconId, iconFor, ICONS, ICON_NAMES, SECTIONS, LIMIT, NEAR, MAX } from '../app/lib/savepoints.js';
import { makePointPrompt, updatePointPrompt, withSavePoint, ANALYZE } from '../app/lib/prompts.js';
import { noRoom, pointShare, WRITER_MAX } from '../app/lib/referee.js';
import { accept, collect, merge, putIn, summary, hasStuff, CARRY_KEYS } from '../app/lib/carry.js';

const DAY = 86400000, NOW = Date.UTC(2027, 0, 2, 18);
const MOVE = writeText({ what: ['Moving from a two bedroom to a smaller place'], now: ['Moving March 14', 'No movers yet'], decided: ['A smaller place, to save on rent'], facts: ['About $900 for movers', 'One big dog'], open: ['Getting the keys early'] });
const js = (x) => JSON.stringify(x);

test('the text layout reads back the same, and empty sections never show', () => {
  assert.equal(writeText(readText(MOVE)), MOVE);
  assert.ok(!/What didn't work|How I like it/.test(MOVE));
  const all = writeText(Object.fromEntries(SECTIONS.map((s) => [s.key, ['one', 'two']])));
  assert.equal(writeText(readText(all)), all);
  const loose = readText("Words first\n**Right now:** booked\n- and packed\nWhat didn’t work:\n* the cheap van\nFacts to keep (exact):\n$900\nDecided:\nsmaller");
  assert.deepEqual([loose.what, loose.now, loose.failed, loose.facts, loose.decided], [['Words first'], ['booked', 'and packed'], ['the cheap van'], ['$900'], ['smaller']]);
  assert.equal(writeText(readText('')), ''); assert.equal(writeText(null), '');
});

test('changes touch only their own lines, and the newest words win', () => {
  const line = (t) => numberedLines(MOVE).find((l) => l.text === t).n;
  const words = "ok it's the 21st now cause the lease ran late. can you help me write the message to the landlord about getting the keys early";
  const r = applyChanges(MOVE, js({ add: [{ section: 'now', text: 'Asking the landlord about early keys' }], replace: [{ line: line('Moving March 14'), text: 'Moving March 21, because the lease ran late' }], remove: [], note: 'Asked about early keys' }), words);
  assert.deepEqual([r.added, r.changed, r.removed, r.note, r.full], [1, 1, 0, 'Asked about early keys', false]);
  assert.ok(/March 21, because the lease ran late/.test(r.text) && !/March 14/.test(r.text));
  const was = numberedLines(MOVE).map((l) => l.text).filter((t) => t !== 'Moving March 14'), now = numberedLines(r.text).map((l) => l.text);
  assert.ok(was.every((t) => now.includes(t)) && now.length === was.length + 2, 'every other line is word for word the same');
});

test('a number never said, a line that is not there, and a repeat are dropped', () => {
  const r = applyChanges(MOVE, js({ add: [{ section: 'facts', text: 'Truck costs $450' }, { section: 'facts', text: 'one big dog.' }, { section: 'nope', text: 'x y' }, { section: 'open', text: 'Who watches the dog' }], replace: [{ line: 99, text: 'hello' }, { line: 2, text: 'Moving April 3' }], remove: [77], note: 'Saved 12 things' }), 'who can watch the dog that day');
  assert.deepEqual([r.added, r.changed, r.removed], [1, 0, 0]);
  assert.ok(!/450|April|hello/.test(r.text) && /Who watches the dog/.test(r.text));
  assert.equal(r.note, 'Who watches the dog', 'a note with an unsaid number gives way to the new line');
  for (const bad of ['', 'not json', '[]', 'null']) assert.equal(applyChanges(MOVE, bad, 'x'), null);
  assert.equal(applyChanges(MOVE, '{"add":null,"replace":"x","remove":{}}', 'x').text, MOVE, 'nothing new leaves it exactly as it was');
  assert.equal(applyChanges(MOVE, js({ add: [null, { section: 'now' }, { section: 'now', text: { a: 1 } }], replace: [null], remove: [null, {}] }), 'x').added, 0);
});

test('Decided, Facts and Still open are never cut or shortened unless the new words say so', () => {
  const at = (t) => numberedLines(MOVE).find((l) => l.text === t).n;
  const cut = applyChanges(MOVE, js({ remove: [at('One big dog'), { line: at('Getting the keys early'), because: 'to make room' }, { line: at('No movers yet') }], replace: [{ line: at('A smaller place, to save on rent'), text: 'Smaller place' }] }), 'write a packing list');
  assert.deepEqual([cut.removed, cut.changed], [1, 0], 'only the finished Right now line went');
  const done = applyChanges(MOVE, js({ remove: [{ line: at('Getting the keys early'), because: 'landlord said yes to the keys' }], add: [{ section: 'decided', text: 'Keys come early, the landlord said yes' }] }), 'the landlord said yes to the keys!');
  assert.ok(done.removed === 1 && !/Getting the keys/.test(done.text));
});

test('numbers: spelled out, in thousands, in dates', () => {
  const said = numbersSaid('two bedroom, nine hundred bucks, 3k saved, march 14, the 21st, twenty five boxes, $1,200');
  for (const t of ['2 bedroom', '$900', '3000 saved', '3/14', '3/21', '25 boxes', '$1,200', 'March 14']) assert.ok(onlySaid(t, said), t);
  for (const t of ['$901', '4/14', '26 boxes', '2027', 'April 14', 'May 14']) assert.ok(!onlySaid(t, said), t);
  assert.ok(onlySaid('v2.1.247 ships', numbersSaid('on v2.1.247 now')) && !onlySaid('v2.1.248', numbersSaid('on v2.1.247 now')));
});

test('the limit holds: a full one says so and nothing is cut', () => {
  const big = writeText({ what: ['A'], facts: Array.from({ length: 40 }, (_, i) => 'fact ' + 'x'.repeat(85) + ' ' + String.fromCharCode(97 + i % 26) + (i > 25 ? 'z' : '')) });
  assert.ok(big.length > NEAR && big.length <= LIMIT, big.length);
  const r = applyChanges(big, js({ add: [{ section: 'now', text: 'word '.repeat(100) }] }), 'word');
  assert.ok(r.full && r.text === big);
  const w = addWords(big, 'word '.repeat(100), '01/02');
  assert.ok(w.full && w.text === big);
  const ok = addWords(MOVE, 'its the 21st now', '01/02');
  assert.ok(!ok.full && numberedLines(ok.text).some((l) => l.key === 'now' && l.text === '01/02: its the 21st now'));
  const p = updatePointPrompt('T', numberedLines(big), 'raw', [], 'today', true);
  assert.ok(/almost full/.test(p) && !/almost full/.test(updatePointPrompt('T', numberedLines(MOVE), 'raw', [], 'today', false)));
});

test('the first version: checked, with a title and an icon; no answer falls back to your own words', () => {
  const words = 'moving march 14, two bedroom, 900 for movers';
  const m = madeFrom('```json\n' + js({ title: '"Moving day."', icon: 'move', what: ['A move'], now: ['Moving March 14'], facts: ['$900 for movers', '$5,000 budget'], open: 'Which movers', failed: [] }) + '\n```', words);
  assert.deepEqual([m.title, m.icon], ['Moving day', 'move']);
  assert.ok(/\$900/.test(m.text) && !/5,000/.test(m.text) && /Still open:\nWhich movers/.test(m.text));
  assert.equal(madeFrom('{"title":"x"}', words), null); assert.equal(madeFrom('oops', words), null);
  const p = plainFrom(words, [{ question: 'When?', answer: 'March' }], '01/02');
  assert.ok(!p.cut && /Right now:\n01\/02: moving march 14/.test(p.text) && /When\? March/.test(p.text));
  const long = plainFrom('word '.repeat(2000), [], '01/02');
  assert.ok(long.cut && long.text.length <= LIMIT, 'too long says so');
});

test('a bad icon id shows the floppy disk; every icon has its art and a name; no key picks by words', () => {
  for (const bad of ['', null, 'nope', '<svg>', 'play', 'constructor']) assert.equal(iconId(bad), 'save');
  const art = readFileSync(new URL('../app/pal/save-point-icons.svg', import.meta.url), 'utf8');
  assert.equal(ICONS.length, 30);
  for (const i of [...ICONS, 'save', 'play']) assert.ok(art.includes('id="sp-' + i + '"'), i);
  assert.ok(ICONS.every((i) => ICON_NAMES[i]));
  assert.equal(iconFor("we're moving march 14, 900 for movers, and a big dog"), 'move');
  assert.equal(iconFor('fixing my github website'), 'build'); assert.equal(iconFor('hmm'), 'save');
});

test('quiet: nothing at 29 days, a heads-up at 30, and the 14 days start only once it was seen', () => {
  const p = { used: NOW - 29 * DAY };
  assert.equal(quiet(p, NOW).state, 'fine');
  assert.deepEqual(quiet({ used: NOW - 30 * DAY }, NOW), { state: 'due', left: 14 });
  assert.equal(quiet({ used: NOW - 95 * DAY }, NOW).state, 'due', 'three months away still gets the heads-up first');
  const s = seen({ used: NOW - 95 * DAY }, NOW);
  assert.equal(s.warned, NOW);
  assert.deepEqual(quiet(s, NOW + DAY), { state: 'marked', left: 13 });
  assert.equal(quiet(s, NOW + 10 * DAY).state, 'marked');
  assert.deepEqual(quiet(s, NOW + 11 * DAY), { state: 'due', left: 3 }, 'back once in the last 3 days');
  assert.equal(quiet(seen(s, NOW + 11 * DAY), NOW + 12 * DAY).state, 'marked', 'and only once');
  assert.equal(quiet(s, NOW + 13.9 * DAY).state, 'due'); assert.equal(quiet(s, NOW + 14 * DAY).state, 'gone');
  assert.equal(quiet(s, NOW + 99 * DAY, true).state, 'fine', 'one that is on never goes');
  const k = use(seen(s, NOW + 11 * DAY), NOW + 12 * DAY);
  assert.ok(!('warned' in k) && !('again' in k) && quiet(k, NOW + 41 * DAY).state === 'fine' && quiet(k, NOW + 42 * DAY).state === 'due', 'any use starts the 30 days over');
  assert.deepEqual(newest([{ used: 1 }, { used: 3 }, { used: 2 }]).map((x) => x.used), [3, 2, 1]);
  assert.deepEqual([0, 1, 3, 8, 15, 21].map((d) => ago(NOW - d * DAY, NOW)), ['today', 'yesterday', '3 days ago', 'last week', '2 weeks ago', '3 weeks ago']);
});

test('broken saved data is safe', () => {
  for (const bad of [null, '', 'nope', '{}', '5', '[null, 1, "x", {}, {"text": 5}, []]']) assert.deepEqual(parsePoints(bad), []);
  const p = tidyPoint({ id: '<b>', title: 5, icon: 'zzz', text: 'hi', at: 'x', used: NOW * 2, warned: -4, before: { text: 7 }, evil: 1 }, false, NOW);
  assert.ok(/^p\w+$/.test(p.id) && p.title === 'Save point' && p.icon === 'save' && p.used <= NOW && p.point === true && !('evil' in p) && !('before' in p) && !('warned' in p));
  assert.ok(tidyPoint({ text: 'y '.repeat(9000) }).text.length <= LIMIT);
  assert.equal(new Set(tidyPoints([{ id: 'a', text: 'x' }, { id: 'a', text: 'y' }]).map((x) => x.id)).size, 2);
});

test('the writer gets the save point first, then the pieces that fit in what is left', () => {
  const big = writeText({ what: ['w'.repeat(500)], now: ['n'.repeat(900)], decided: ['d'.repeat(900)], facts: ['f'.repeat(900)], open: ['o'.repeat(900)] });
  const fit = fitText(big, 2000);
  assert.ok(fit.length <= 2000 && /n{900}/.test(fit) && /f{900}/.test(fit) && !/d{900}|o{900}/.test(fit), 'Right now and Facts first, whole lines only');
  const { text, room } = pointShare({ text: MOVE });
  assert.ok(text === MOVE && room === WRITER_MAX - MOVE.length);
  assert.deepEqual(pointShare(null), { text: '', room: WRITER_MAX });
  const ps = [{ id: 'a', title: 'A', text: 'x'.repeat(3600) }, { id: 'b', title: 'B', text: 'short' }];
  assert.deepEqual(noRoom(ps, null, room, true), ['a'], 'a piece that does not fit beside it stays out');
  assert.deepEqual(noRoom(ps, null, 100), ['b'], 'with no save point the first piece still always goes');
});

test('what gets sent, and the prompts', () => {
  assert.equal(sendText({ title: 'Moving day', text: 'Right now:\nx' }), 'Where things stand:\nMoving day\n\nRight now:\nx');
  const make = makePointPrompt('RAW $& WORDS', [{ question: 'Q1', answer: 'A1' }], ['one fact'], ICONS);
  assert.ok(/^SAVE POINT MAKE STEP\./.test(make) && /RAW \$& WORDS/.test(make) && /Q: Q1\nA: A1/.test(make) && /- one fact/.test(make));
  const up = updatePointPrompt('Moving day', numberedLines(MOVE), 'RAW', [], 'Saturday', false);
  assert.ok(/^SAVE POINT UPDATE STEP\./.test(up) && /\n2\. \(now\) Moving March 14\n/.test(up) && /SAVE POINT: Moving day/.test(up));
  assert.ok(withSavePoint(ANALYZE, 'Moving $& day', 'TEXT $1').includes('Moving $& day') && withSavePoint(ANALYZE, 'T', 'TEXT $1').includes('TEXT $1'));
});

test('Move: save points come along with their times, without the version before; Merge keeps all, newest words win; Replace mirrors', () => {
  const p = (id, x = {}) => ({ id, point: true, title: 'T' + id, icon: 'move', text: 'Right now:\n' + id, made: NOW - 9 * DAY, at: NOW - 5 * DAY, used: NOW - 4 * DAY, n: 2, before: { text: 'Right now:\nold', at: 1, n: 1 }, ...x });
  const items = collect((k) => (k === 'stp-savepoints' ? js([p('a', { warned: NOW - DAY })]) : null));
  assert.ok(CARRY_KEYS.includes('stp-savepoints') && !/before|old/.test(items['stp-savepoints']));
  const got = accept(items), one = JSON.parse(got['stp-savepoints'])[0];
  assert.deepEqual([one.used, one.warned, one.n, one.icon], [NOW - 4 * DAY, NOW - DAY, 2, 'move']);
  assert.ok(/your save points/.test(summary(got)) && hasStuff(got) && !hasStuff({ 'stp-savepoints': '[]' }));
  assert.ok(!('stp-context' in got), 'never mixed in with the context pieces');
  const both = JSON.parse(merge({ 'stp-savepoints': js([p('a'), p('b')]) }, { 'stp-savepoints': js([p('a', { text: 'Right now:\nnewer', at: NOW - DAY, used: NOW - DAY }), p('c')]) })['stp-savepoints']);
  assert.deepEqual(both.map((x) => x.id).sort(), ['a', 'b', 'c']); assert.match(both.find((x) => x.id === 'a').text, /newer/);
  assert.equal(mergePoints([p('a', { at: NOW, used: NOW - 40 * DAY })], [p('a', { at: NOW - DAY, used: NOW - DAY })]).length, 1);
  assert.equal(mergePoints([p('a', { text: 'x', at: NOW, used: NOW - 40 * DAY })], [p('a', { at: NOW - DAY, used: NOW - DAY })])[0].used, NOW - DAY, 'the newest use counts');
  const store = { 'stp-savepoints': '[1]' };
  putIn({}, (k, v) => { store[k] = v; }, (k) => { delete store[k]; });
  assert.ok(!('stp-savepoints' in store)); assert.equal(MAX, 7);
});
