// 🚶 Walk with Pal (AGT-297): the plain rules in app/lib/walk.js. Run: node --test tests/walk.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.__DEV_OK__ = false;   // vite fills this in for the real build
const { KINDS, MAX_ASKS, allAsks, askAfter, compose, guessKind, findFor, findAsks, findTaps, findSearch, savedCards, usualOf, choiceOf, usuals } = await import('../app/lib/walk.js');
const { MOMENTS, MORE_STARTERS, allBranches, starterOf } = await import('../app/lib/walkroute.js');
const { STARTS, startAsks, moreFor, laterLine } = await import('../app/lib/walkstart.js');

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

/* The questions a walk would ask, giving each answer in turn. */
const walkOf = (o, said = []) => { const asked = [], answers = {}; for (let a; (a = askAfter({ ...o, answers, asked }));) { answers[a.key] = said[asked.length] || ''; asked.push(a); } return { asks: asked, qs: asked.map((a) => a.q), answers }; };
test('a detailed request gets fewer questions than a vague one, never more than 2', () => {
  const pairs = {
    write: ['a thing', 'a thank you card to my neighbor for watching the cat'],
    understand: ['a letter', 'a letter from my insurance, what does it mean'],
    fix: ['its broken', 'my samsung tv has no sound since monday, already tried unplugging it'],
    plan: ['something', 'a birthday party for 12 kids on saturday'],
    else: ['stuff', 'help me compare two job offers and figure out which one is better']
  };
  for (const [kind, [vague, detailed]] of Object.entries(pairs)) {
    const v = walkOf({ kind, words: vague }).qs.length, d = walkOf({ kind, words: detailed }).qs.length;
    assert.ok(v >= 1 && v <= MAX_ASKS, `${kind} vague asks ${v}`);
    assert.ok(d < v && d <= 1, `${kind} detailed asks ${d}, vague ${v}`);
  }
});
test('your words pick the topic, and each answer, tapped or typed, picks the next question', () => {
  assert.deepEqual(walkOf({ kind: 'plan', words: 'my money' }).qs, walkOf({ kind: 'plan', words: 'my stuff' }).qs, 'no topic word: the usual questions');
  assert.deepEqual(walkOf({ kind: 'plan', words: 'my spending' }, ['Pay off debt']).qs, ['What\'s the goal?', 'What kind of debt is it?']);
  assert.equal(walkOf({ kind: 'plan', words: 'my spending' }, ['Cut spending']).qs[1], 'What makes it hard?');
  assert.equal(walkOf({ kind: 'plan', words: 'something' }, ['A trip']).qs[1], 'Who\'s going?');
  assert.equal(walkOf({ kind: 'plan', words: 'something' }, ['a little graduation party']).qs[1], 'How many people?', 'typed answers steer it too');
  assert.equal(walkOf({ kind: 'plan', words: 'something' }, ['My week']).qs[1], 'When is it?');
});
test('every branch can be reached and stays clean', () => {
  for (const b of allBranches()) { assert.ok(b.q && b.say && b.why && b.choices.length >= 3 && b.on.length, b.id); assert.ok(!/\u2014|context/i.test(JSON.stringify([b.q, b.say, b.why, b.choices])), b.id); }
  for (const m of MOMENTS) assert.ok(starterOf(m.id)?.questions.length >= 2, m.id);
});
test('a tapped starter asks its own questions and brings its own ask and safety lines', () => {
  const w = walkOf({ kind: 'else', topic: 'scam', words: 'you won a prize' }, ['Not sure', 'I gave info or money']);
  assert.deepEqual(w.qs, ['Who does it say it\'s from?', 'Did you click or reply?']);
  const text = compose({ kind: 'else', topic: 'scam', words: 'you won a prize', asks: w.asks, answers: w.answers });
  assert.match(text, /^I need help with checking if a message is a scam\.\nyou won a prize\n/);
  assert.match(text, /urgent steps first/); assert.match(text, /red flags/);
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
  const asks = walkOf({ kind: 'write', words: 'a thing' }).asks;
  const text = compose({ kind: 'write', words: ' a thing ', asks, answers: { [asks[0].key]: 'My boss' } });
  assert.equal(text, `I need help with writing something.\na thing\n${asks[0].say}: My boss.`);
  assert.equal(compose({ kind: 'fix', picked: false, words: 'tv broke' }), 'tv broke', 'a guess is never put in your mouth');
});

/* Slice 3 */
const seek = (words, answers = {}, id = '') => {
  const got = findFor(words, id);
  if (!got) return null;
  const asks = findAsks(got.id, got.taps, words);
  return { id: got.id, asks: asks.map((a) => a.key).join(','), search: findSearch(got.id, findTaps(got.taps, asks, answers), words) };
};
test('Find something: your words pick the Quick Find, and only what they left out is asked, 2 at most', () => {
  assert.deepEqual(seek('pizza near me', { budget: '$' }), { id: 'food', asks: 'budget', search: 'cheap pizza restaurants near me' });
  assert.deepEqual(seek('something to eat', { craving: 'Mexican', where: 'in Austin.' }), { id: 'food', asks: 'craving,where', search: 'mexican restaurants in Austin' });
  assert.deepEqual(seek('korean bbq delivery', { where: 'Near me' }), { id: 'food', asks: 'where,budget', search: 'korean bbq delivery near me' });
  assert.deepEqual(seek('wireless earbuds under $50'), { id: 'amazon', asks: 'musts', search: 'wireless earbuds under $50' });
  assert.deepEqual(seek('bowling with the grandkids', { where: 'Denver' }), { id: 'activity', asks: 'where', search: 'bowling grandkids in Denver' });
  assert.deepEqual(seek('tylenol today nearby'), { id: 'nearby', asks: '', search: 'tylenol in stock near me' });
  assert.deepEqual(seek('how to tie a tie', { level: 'Beginner' }), { id: 'youtube', asks: 'level,length', search: 'how to tie a tie for beginners' });
});
test('Find something: no match gives null, and a find picked by hand keeps your words', () => {
  for (const w of ['my old army buddy', 'a good book for my mom', '']) assert.equal(findFor(w), null, w);
  assert.equal(seek("I'm looking for a good book for my mom.", {}, 'amazon').search, 'good book for my mom');
  assert.equal(seek('my old army buddy', {}, 'food').asks, 'craving,where');
  for (const id of ['food', 'amazon', 'activity', 'nearby', 'youtube']) { const a = findAsks(id, {}, ''); assert.ok(a.length === MAX_ASKS && a.every((x) => x.q && x.say && x.choices.length && !/optional/.test(x.q)), id); }
});
test('Pick up: thoughts and kept prompts together, newest first; off or empty gives nothing', () => {
  assert.deepEqual(savedCards(null), []);
  assert.deepEqual(savedCards({ thoughts: [], prompts: [] }), []);
  const got = savedCards({ thoughts: [{ id: 't1', at: 5, parts: [{ text: 'herb garden', at: 5 }] }, { id: 't2', at: 1, parts: [{ text: 'old', at: 1 }] }], prompts: [{ id: 'p1', at: 3, title: 'Book club night', prompt: 'You are...' }, { id: 'p2', at: 9, title: '', prompt: 'x '.repeat(200) }] });
  assert.deepEqual(got.map((c) => c.id), ['p2', 't1', 'p1', 't2']);
  assert.equal(got[1].words, 'herb garden');
  assert.ok(got[0].title.length <= 90 && got[2].title === 'Book club night');
});

test('Find something, talked out: a long ramble comes down to the thing itself', () => {
  assert.deepEqual(seek('ok so um me and my sister are starving and we want somewhere with good spicy ramen, nothing fancy'), { id: 'food', asks: 'where,budget', search: 'ramen restaurants near me' });
  assert.equal(seek('um so my dad turns 70 next week and i need to buy him a gift, he likes fishing and old westerns').search, 'gift fishing old westerns');
  assert.equal(seek('ok um i need new headphones for watching tv at night so i dont wake up my husband').search, 'headphones watching tv night');
  assert.equal(seek('i want a video that shows me how to fix the leaky faucet in the upstairs bathroom, its been dripping all week').search, 'how to fix the leaky faucet');
  assert.deepEqual(seek('so my remote died and i need some batteries today, the little skinny ones, triple a i think'), { id: 'nearby', asks: 'where', search: 'batteries in stock near me' });
  assert.equal(seek('the grandkids are coming saturday and i want to take them bowling or something like that', { where: 'Denver' }).search, 'bowling in Denver');
});

/* Slice 6: taps first */
test('every tapped start asks 1 or 2 questions with answers to tap, whatever is tapped, in plain words', () => {
  assert.ok(!/\u2014|context/i.test(JSON.stringify(STARTS)));
  for (const [kind, st] of Object.entries(STARTS)) {
    assert.ok(st.q && KINDS.some((k) => k.id === kind), kind);
    for (const { label, asks } of st.picks) {
      const all = startAsks(kind, label); assert.equal(all.length, asks.length);
      for (const a of all) assert.ok(a.q && a.say && a.choices.length >= 3 && !/\u2014|context/i.test(JSON.stringify(a)), label);
      for (const first of [...all[0].choices, '']) {
        const w = walkOf({ kind, start: label, words: '' }, [first]);
        assert.ok(w.qs.length >= 1 && w.qs.length <= MAX_ASKS && new Set(w.qs).size === w.qs.length, `${label} > ${first}: ${w.qs}`);
        assert.ok(w.asks.every((a) => a.choices.length >= 3), label);
      }
    }
  }
});
test('a tapped start still follows what you say', () => {
  assert.equal(walkOf({ kind: 'plan', start: 'A trip', words: '' }, ['The beach']).qs[1], 'Who\'s going?');
  assert.equal(walkOf({ kind: 'plan', start: 'A birthday or party', words: '' }, ['This month']).qs[1], 'How many people?');
  assert.equal(walkOf({ kind: 'write', start: 'A complaint', words: '' }, ['A company']).qs[1], 'How should it sound?');
});
test('what tapped answers become, and what the AI is told when the letter comes later', () => {
  const w = walkOf({ kind: 'write', start: 'A thank you note', words: '' }, ['A neighbor', 'Their help']);
  assert.equal(compose({ kind: 'write', start: 'A thank you note', words: '', asks: w.asks, answers: w.answers }), 'I need help with writing something.\nWhat it is: A thank you note.\nWho it\'s for: A neighbor.\nThanking them for: Their help.');
  const scam = compose({ topic: 'scam', kind: 'else', words: '', later: true });
  assert.ok(scam.endsWith(laterLine('message')) && /send a photo/.test(scam), scam);
  assert.ok(!compose({ topic: 'scam', kind: 'else', words: 'you won', later: true }).includes('yet'), 'their words win');
  assert.ok(!compose({ topic: 'call', kind: 'else', words: '', later: true }).includes('yet'), 'a call script needs nothing pasted');
  for (const m of MOMENTS) { const l = moreFor({ topic: m.id }); assert.ok(l.q && l.sub && !/\u2014|context/i.test(l.q + l.sub), m.id); }
});

/* Slice 7: all starters and Your usuals */
test('Show all starters has the other 11 in order, and each one has questions to tap', () => {
  assert.deepEqual(MORE_STARTERS.map((c) => c.id), ['health', 'money', 'home', 'food', 'tech', 'shortcut', 'writing', 'plans', 'creative', 'work', 'school']);
  for (const c of MORE_STARTERS) {
    const w = walkOf({ kind: 'else', topic: c.id, words: '' }, [c.questions[0].choices[0]]);
    assert.ok(w.asks.length >= 1 && w.asks.length <= MAX_ASKS && w.asks.every((a) => a.choices.length >= 3), c.id);
    assert.ok(!/context/i.test(JSON.stringify(w.asks.map((a) => [a.q, a.say, a.choices, a.why]))), c.id);
  }
});
test('every tapped start has its own fixed id, and a saved one opens that same start', async () => {
  const { tidy } = await import('../app/lib/recents.js');
  /* Saved on people's phones. A new start gets a new id; an old one is never renamed or reused. */
  assert.deepEqual(Object.fromEntries(Object.entries(STARTS).map(([k, s]) => [k, s.picks.map((p) => p.id).join()])), {
    write: 'thanks,message,card,letter,complaint,post', understand: 'letter,message,doctor,news,word,how', fix: 'phone,computer,wifi,tv,account,home',
    plan: 'trip,party,meals,week,project,move', find: '', else: 'decide,ideas,money,health,learn,fun' });
  for (const [kind, s] of Object.entries(STARTS)) for (const p of s.picks) {
    const c = choiceOf({ kind, topic: '', start: p.label, find: '' });
    assert.equal(c.id, `walk:${kind}-${p.id}`); assert.ok(c.emoji && c.label === p.label);
    assert.equal(tidy([c]).length, 1, c.id);
    assert.equal(usualOf(c.id).pick, p.label);
  }
});
test('only taps are ever a usual, never your own words', () => {
  assert.equal(choiceOf({ kind: 'write', topic: '', start: '', find: '' }), null);
  assert.equal(choiceOf({ kind: 'find', topic: '', start: '', find: 'food', byTap: false }), null, 'a find your words matched');
  assert.equal(choiceOf({ kind: 'find', topic: '', start: '', find: 'food', byTap: true }).id, 'find:food');
  assert.equal(choiceOf({ kind: 'else', topic: 'scam', start: '', find: '' }).id, 'starter:scam');
});
test('Your usuals: favorites first, recents only fill up to 2, and what no longer exists is left out', () => {
  const r = (id, t, pin = false) => ({ id, emoji: 'x', label: 'x', t, pin });
  const ids = (l) => usuals(l).map((u) => u.id);
  assert.deepEqual(ids([]), []);
  assert.deepEqual(ids([r('starter:scam', 1), r('walk:write-message', 3), r('find:food', 2)]), ['walk:write-message', 'find:food']);
  assert.deepEqual(ids([r('starter:scam', 1, true), r('walk:write-message', 3), r('find:food', 2)]), ['starter:scam', 'walk:write-message']);
  assert.deepEqual(ids([r('starter:scam', 1, true), r('starter:call', 2, true), r('starter:money', 3, true), r('find:food', 9)]), ['starter:money', 'starter:call', 'starter:scam']);
  assert.deepEqual(ids([r('starter:gone', 9), r('walk:write-gone', 8), r('walk:nope', 7), r('find:gone', 6), r('starter:letter', 1)]), ['starter:letter']);
  assert.equal(usuals([r('find:food', 1)])[0].label, 'Find food');
});
test('Keep this one handy: pins what isn\'t on the list yet, a 5th needs a swap, and a full list keeps every pin', async () => {
  const R = await import('../app/lib/recents.js');
  const it = (n) => ({ id: 'starter:s' + n, emoji: 'x', label: 'S' + n });
  let l = [];
  for (let i = 0; i < 8; i++) l = R.add(l, it(i), i + 1);
  for (let i = 0; i < 4; i++) l = R.keep(l, it(i));
  assert.equal(R.pinCount(l), 4);
  assert.equal(R.keep(l, it(9)), null);
  assert.equal(R.pinCount(R.keep(l, it(0))), 4, 'already a favorite');
  l = R.keep(l, it(9), 'starter:s0', 99);
  assert.ok(l.length === 8 && R.pinCount(l) === 4 && l.find((x) => x.id === 'starter:s9').pin && !l.find((x) => x.id === 'starter:s0').pin);
});
