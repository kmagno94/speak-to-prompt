// 🚶 Walk with Pal (AGT-297): the plain rules in app/lib/walk.js. Run: node --test tests/walk.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.__DEV_OK__ = false;   // vite fills this in for the real build
const { KINDS, MAX_ASKS, allAsks, asksFor, compose, guessKind } = await import('../app/lib/walk.js');

test('the six picks, in order', () => {
  assert.deepEqual(KINDS.map((k) => k.label), ['Write something', 'Understand something', 'Fix or set up something', 'Plan something', 'Find something', 'Something else']);
});

test('every follow-up is a real starter question, with choices to tap', () => {
  for (const a of allAsks()) {
    assert.ok(a.got, `${a.kind}: "${a.want}" is not in starters.js anymore`);
    assert.ok(a.got.choices.length >= 1, `${a.kind}: "${a.want}" has no choices`);
  }
  assert.ok(!JSON.stringify(allAsks()).includes('routine visit'), 'a broken TV is not a routine visit');
});

test('a detailed request gets fewer follow-ups than a vague one, never more than 2, and none with a key', () => {
  const pairs = {
    write: ['a thing', 'a thank you card to my neighbor for watching the cat'],
    understand: ['a letter', 'a letter from my insurance, what does it mean'],
    fix: ['its broken', 'my samsung tv has no sound since monday, already tried unplugging it'],
    plan: ['something', 'a birthday party for my kid on saturday'],
    find: ['shoes', 'cheap running shoes near me under 60'],
    else: ['stuff', 'help me compare two job offers and figure out which one is better']
  };
  for (const [kind, [vague, detailed]] of Object.entries(pairs)) {
    const v = asksFor(kind, vague).length, d = asksFor(kind, detailed).length;
    assert.ok(v >= 1 && v <= MAX_ASKS, `${kind} vague asks ${v}`);
    assert.equal(d, 0, `${kind} detailed asks ${d}`);
    assert.equal(asksFor(kind, vague, true).length, 0, `${kind} with a key asks nothing here`);
  }
});

test('no wording in the walk says "context"', () => {
  const all = JSON.stringify(KINDS) + JSON.stringify(allAsks().map((a) => a.got));
  assert.ok(!/context/i.test(all));
});

test('words said on the first question pick the kind', () => {
  assert.equal(guessKind('my tv remote stopped working'), 'fix');
  assert.equal(guessKind('write an email to my landlord'), 'write');
  assert.equal(guessKind('plan a trip'), 'plan');
  assert.equal(guessKind('blah'), 'else');
});

test('the words box gets the pick, your words, and only the answers you gave', () => {
  const asks = asksFor('write', 'a thing');
  const text = compose({ kind: 'write', words: ' a thing ', asks, answers: { [asks[0].key]: 'My boss' } });
  assert.equal(text, `I need help with writing something.\na thing\n${asks[0].say}: My boss.`);
  assert.equal(compose({ kind: 'fix', picked: false, words: 'tv broke' }), 'tv broke', 'a guess is never put in your mouth');
});
