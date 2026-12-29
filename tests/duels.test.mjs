// 🃏 Cards (AGT-159): the deck and its rules, app/lib/duels.js, and the opening moments, app/lib/moments.js. Run: node --test tests/duels.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.__DEV_OK__ = false;   // vite fills this in for the real build
const { DUELS, BASE, SKIP, ASK_ME, MAX, WILD, duelOf, nextDuel, cardCount, kindFor, notesOf, compose } = await import('../app/lib/duels.js');

/* Plays a whole game, giving each side in turn (the last one repeats). */
const game = (words, sides = [null]) => { const run = []; for (let id; (id = nextDuel(words, run));) run.push({ id, side: sides[Math.min(run.length, sides.length - 1)] }); return run; };
const ids = (words, sides) => game(words, sides).map((r) => r.id);

test('the deck is well formed: every card has two samples, every follow-up is real, no em dashes', () => {
  assert.equal(new Set(DUELS.map((d) => d.id)).size, DUELS.length);
  for (const d of DUELS) for (const c of [d.a, d.b]) {
    assert.ok(d.q && c.t && c.say && (c.peek || c.list || c.lines), d.id);
    for (const n of c.next || []) assert.ok(duelOf(n), d.id + ' leads to ' + n);
  }
  for (const l of Object.values(BASE)) for (const id of l) assert.ok(duelOf(id) && !duelOf(id).steer, id);
  assert.ok(!/\u2014|context/i.test(JSON.stringify([DUELS, WILD])));
});
test('no words, or words that do not say: a broad card, then one that narrows it, then that kind', () => {
  assert.deepEqual(ids('', ['a']), ['broad', 'make', 'tone']);
  assert.deepEqual(ids('', ['a', 'b']), ['broad', 'make', 'plan']);
  assert.deepEqual(ids('', ['b', 'a']), ['broad', 'figure', 'steps']);
  assert.deepEqual(ids('dinner with my sister', ['b']), ['broad', 'figure', 'explain']);
  assert.deepEqual(ids('', [null]), ['broad', 'answer', 'depth'], 'Neither still gets somewhere');
});
test('clear words skip the broad card', () => {
  for (const [w, first] of [['plan a birthday for my sister', 'plan'], ['write an email to my boss', 'tone'], ['thank my neighbor for watching the cat', 'tone'], ['my wifi keeps dropping', 'steps'], ['what does this letter mean', 'explain'], ['find a good used car', 'answer']]) assert.equal(ids(w)[0], first, w);
});
test('each pick chooses the next card', () => {
  assert.equal(ids('plan a birthday', ['a'])[1], 'spend'); assert.equal(ids('plan a birthday', ['b'])[1], 'pace');
  assert.equal(ids('write an email to my boss', ['a'])[1], 'smile'); assert.equal(ids('write an email to my boss', ['b'])[1], 'push');
  assert.equal(ids('what does this letter mean', ['a'])[1], 'stick'); assert.equal(ids('what does this letter mean', ['b'])[1], 'use');
});
test('never more than 3 cards, never the same one twice, and the dots know how many', () => {
  const S = ['a', 'b', null], asks = ['', 'plan a trip', 'write a note', 'the sink is leaking', 'explain my bill', 'find a gift', 'stuff'];
  for (const w of asks) for (const x of S) for (const y of S) for (const z of S) {
    const run = game(w, [x, y, z]); assert.ok(run.length <= MAX && new Set(run.map((r) => r.id)).size === run.length, w);
    assert.ok(cardCount(w, run) === run.length && cardCount(w, []) <= MAX, w);
  }
  assert.equal(cardCount('plan a trip'), 3);
});
test('nothing your words already settled gets asked', () => {
  assert.ok(!ids('write a short funny toast for my dad').some((id) => ['tone', 'length', 'who', 'smile'].includes(id)));
  assert.ok(!ids('plan a party on a $100 budget', ['a']).includes('spend'));
  assert.ok(!ids('my slow laptop, need a quick fix').includes('fixhow'));
  assert.ok(!ids('my wifi is dead', ['a']).includes('nerve'), 'nobody feels brave about dead wifi');
});
test('compose: your words first and untouched, a line per pick, then the must-have and the wild card', () => {
  assert.equal(compose({ words: ' plan a birthday, um, for my sister ', run: [{ id: 'plan', side: 'a' }, { id: 'spend', side: null }, { id: 'nerve', side: undefined }], must: 'Saturday, under $150.', wild: 'costs nothing' }),
    'plan a birthday, um, for my sister\nGive it to me as a checklist.\nGet this right: Saturday, under $150.\nAs a bonus, add one extra idea that costs nothing.');
  assert.equal(compose({ words: 'hi' }), 'hi');
});
test('the broad pick steps aside once a narrower one says it better', () => {
  const run = [{ id: 'broad', side: 'a' }, { id: 'make', side: 'b' }];
  assert.deepEqual(notesOf(run).map((n) => n.id), ['make']); assert.equal(kindFor('', run), 'plan');
  assert.deepEqual(notesOf([{ id: 'broad', side: 'a' }, { id: 'make', side: null }]).map((n) => n.id), ['broad']);
});

const { MOMENTS, HAND, hand, fits, momentOf } = await import('../app/lib/moments.js');
const { CATEGORIES } = await import('../app/lib/starters.js');
/* Every way to tap through a moment: a, b or Neither, three times. */
function ways(m) {
  let runs = [[]];
  for (let i = 0; i < MAX; i++) runs = runs.flatMap((run) => { const id = nextDuel(m.line, run, m); return id ? ['a', 'b', null].map((side) => [...run, { id, side }]) : [run]; });
  return runs;
}
test('moments: every one is whole, its starter is real, and it deals exactly 3 pairs whichever way you tap, never a silly one', () => {
  assert.equal(new Set(MOMENTS.map((m) => m.id)).size, MOMENTS.length);
  for (const m of MOMENTS) {
    assert.ok(CATEGORIES.some((c) => c.id === m.from && !c.dev), m.id + ' starter ' + m.from);
    assert.ok(BASE[m.kind] && duelOf(m.first), m.id);
    assert.ok(m.card.length <= 44 && m.line && /[?.]$/.test(m.ask) && !/[\u2013\u2014]/.test(m.card + m.line + m.ask), m.id);
    const no = [...(SKIP[m.kind] || []), ...(m.skip || [])];
    for (const run of ways(m)) {
      assert.equal(run.length, MAX, m.id + ': ' + run.map((r) => r.id)); assert.equal(run[0].id, m.first);
      assert.equal(new Set(run.map((r) => r.id)).size, MAX);
      assert.ok(!run.some((r) => no.includes(r.id) || duelOf(r.id).steer), m.id + ': ' + run.map((r) => r.id));
    }
    assert.equal(cardCount(m.line, [], m), MAX);
  }
});
test('the hand: 3 cards from 3 starters, easy ones on a first visit, then recents, the hour or month, and a wild card', () => {
  const starters = [...new Set(MOMENTS.map((m) => m.from))];
  for (let i = 0; i < 3000; i++) {
    const now = new Date(2026, i % 12, 1 + i % 28, i % 24), tried = starters.filter(() => Math.random() < 0.2), seen = MOMENTS.filter(() => Math.random() < (i % 11) / 10).map((m) => m.id);
    const h = hand({ tried, seen, now }); assert.equal(h.length, HAND); assert.equal(new Set(h.map((m) => m.from)).size, HAND);
    if (!tried.length && !seen.length) assert.ok(h.every((m) => m.easy));
    const left = MOMENTS.filter((m) => !seen.includes(m.id));
    if (new Set(left.map((m) => m.from)).size >= HAND) assert.ok(!h.some((m) => seen.includes(m.id)), 'no repeats while there are enough');
    else assert.ok(!h.some((m) => seen.slice(-HAND).includes(m.id)), 'never the hand on screen');
  }
  const noon = new Date(2026, 6, 4, 12);
  assert.equal(hand({ tried: ['tech', 'food'], now: noon })[0].from, 'tech', 'newest first');
  assert.equal(hand({ tried: ['general', 'food'], now: noon })[0].from, 'food', 'a starter with no moment is passed over');
  assert.ok(fits(hand({ tried: ['tech'], now: noon })[1], noon), 'the second fits right now');
  assert.ok(fits(momentOf('dinner'), new Date(2026, 6, 4, 17)) && !fits(momentOf('dinner'), noon) && !fits(momentOf('heat'), noon));
});
test('compose after a moment: an empty last box asks the AI to ask, a filled one does not', () => {
  assert.equal(compose({ words: 'Help me fix my wifi.', ask: true }), 'Help me fix my wifi.\n' + ASK_ME);
  assert.equal(compose({ words: 'Help me fix my wifi.', must: 'since Monday', ask: true }), 'Help me fix my wifi.\nGet this right: since Monday.');
});
