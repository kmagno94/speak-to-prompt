/* Grab context from a chat (app/lib/grab.js, AGT-69, v2.1.129): the extraction prompt, reading the
   block back, the length check, stamps, the secret check, and stamps riding along with Move.
   The screens run in tests/smoke.mjs. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { grabPrompt, freshPrompt, parseGrab, findBlock, hasMarkers, handoff, counter, tooLong, grabSecrets, swapSecrets,
  stampAll, stampText, stale, mmdd, TRIM_PROMPT, HANDOFF_HEAD, START, END, LIMIT } from '../app/lib/grab.js';
import { accept, merge } from '../app/lib/carry.js';

const BODY = 'Title: Kitchen remodel\nGoal: finish the kitchen by March\nDecided: keep the oak cabinets (they are solid wood)\nFacts to keep (exact): budget $18,400, contractor Dario Pell';

test('prompt: the goal goes in by string replace, with a fallback, and the locked rules line', () => {
  const p = grabPrompt('  planning the kitchen remodel. ');
  assert.ok(p.includes("It's for: planning the kitchen remodel."));
  assert.ok(grabPrompt('').includes("It's for: reusing it later."));
  assert.ok(p.includes(START) && p.includes(END));
  for (const label of ['Title:', 'Goal:', 'Who and what:', 'Decided:', 'Facts to keep (exact):', 'Still open:', 'How I like answers:']) assert.ok(p.includes(label), label);
  assert.ok(p.includes('add up to 3 extra labeled lines'));
  assert.ok(p.includes('Rules: be as detailed as you can while keeping the whole block under 3,800 characters. Spend the space on facts, decisions, and reasons, not filler or repeats. Add nothing that wasn\'t in our chat. Replace any passwords, keys, or account numbers with [removed].'));
  assert.ok(!/\u2014/.test(p + TRIM_PROMPT + HANDOFF_HEAD), 'no em dashes');
});

test('markers: with fences, without fences, chatter outside, missing end, and no markers', () => {
  const fenced = 'Sure! Here you go:\n\n```text\n' + START + '\n' + BODY + '\n' + END + '\n```\n\nWant me to change anything?';
  const a = parseGrab(fenced);
  assert.equal(a.text, BODY);
  assert.equal(a.title, 'Kitchen remodel');
  assert.equal(a.marked, true);
  assert.deepEqual(parseGrab(START + '\n' + BODY + '\n' + END), a);
  assert.equal(parseGrab('**' + START + '**\n' + BODY + '\n**' + END + '**').text, BODY, 'bold markers still count');
  assert.equal(parseGrab('ok\n' + START + '\n' + BODY).text, BODY, 'a cut-off end keeps the rest');
  const plain = parseGrab('```\nMy notes on the remodel\nbudget 18k\n```');
  assert.deepEqual(plain, { text: 'My notes on the remodel\nbudget 18k', title: 'My notes on the remodel', marked: false });
  assert.equal(hasMarkers('hi'), false);
  assert.equal(hasMarkers('x\n' + START + '\ny'), true);
  const b = findBlock('remind me about this\n' + START + '\n' + BODY + '\n' + END + '\nthanks');
  assert.equal(b.text, BODY);
  assert.equal(b.start, 'remind me about this\n'.length);
});

test('hand-off: the same block with the pick-up line on top', () => {
  assert.equal(handoff(BODY), HANDOFF_HEAD + '\n\n' + START + '\n' + BODY + '\n' + END);
});

test('length: N / 3,800 counter, and over 3,800 is too long', () => {
  assert.equal(counter('abc'), '3 / 3,800');
  assert.equal(counter('x'.repeat(4210)), '4,210 / 3,800');
  assert.equal(tooLong('x'.repeat(LIMIT)), false);
  assert.equal(tooLong('x'.repeat(LIMIT + 1)), true);
  assert.equal(TRIM_PROMPT, 'Shorten that block to under 3,800 characters, keep every name, number, and decision, and keep the same layout and markers.');
});

test('secret check: keys, sk- keys, long random tokens, and card numbers; plain text stays quiet', () => {
  const key = 'AIza' + 'Sy'.padEnd(35, 'B7c');
  const t = `Gemini key ${key} and sk-proj1234567890abcdefghij and token Xk29fLq8Zr0pTt7wNb3Vd5Hs6Jm1Qy4Ue and card 4111 1111 1111 1111`;
  assert.equal(grabSecrets(t).length, 4);
  const out = swapSecrets(t);
  assert.equal((out.match(/\[removed\]/g) || []).length, 4);
  assert.ok(!out.includes(key));
  assert.equal(grabSecrets(BODY).length, 0);
  assert.equal(grabSecrets('see kitchen-remodel-plan-for-march-2025-final-version').length, 0, 'a long slug is not a secret');
});

test('stamps: old pieces get one on first load, any save resets it, 30+ days is stale', () => {
  const now = new Date(2026, 11, 8, 10).getTime();
  const { list, changed } = stampAll([{ id: 'a', title: 'A', text: 'x' }, { id: 'b', title: 'B', text: 'y', src: 'grab', at: now - 5 }], now);
  assert.equal(changed, true);
  assert.deepEqual(list[0], { id: 'a', title: 'A', text: 'x', src: 'typed', at: now });
  assert.equal(list[1].at, now - 5);
  assert.equal(stampAll(list, now).changed, false, 'stamped once');
  assert.equal(mmdd(now), '12/08');
  assert.equal(stampText(list[0], now), '✏️ updated 12/08');
  const old = { src: 'grab', at: now - 31 * 86400000 };
  assert.equal(stale(old, now), true);
  assert.equal(stale({ src: 'grab', at: now - 29 * 86400000 }, now), false);
  assert.ok(stampText(old, now).startsWith('🕰️ 📥 updated '));
});

test('move: source and date ride along, and junk stamps are dropped', () => {
  const at = Date.UTC(2026, 9, 1);
  const got = accept({ 'stp-context': JSON.stringify([{ id: 'a', title: 'Kitchen', text: BODY, src: 'grab', at }, { id: 'b', title: 'Junk', text: 'x', src: 'evil', at: 'soon' }]) });
  const list = JSON.parse(got['stp-context']);
  assert.equal(list[0].src, 'grab');
  assert.equal(list[0].at, at);
  assert.ok(!('src' in list[1]) && !('at' in list[1]));
  const merged = JSON.parse(merge({ 'stp-context': '[]' }, got)['stp-context']);
  assert.equal(merged[0].at, at, 'merging keeps the stamp');
});

/* Starting fresh (SPEC LOCKED 12/26) */
const FRESH = `This is a brand new chat, so there's nothing above to read. Look through your saved memory about me, and search my past chats if you can, for this project: the kitchen remodel.

If more than one project could match, list them and ask me which one before you write anything. If your memory is off, empty, or has nothing on this project, tell me that in one line and stop. Don't guess.

If you find it, put everything in one code block with exactly this layout:

=== JUMBLEPAL CONTEXT ===
Title:
Goal:
Who and what:
Decided (with the reason):
Facts to keep (exact):
Still open:
How I like answers:
=== END ===

You can add up to 3 extra labeled lines that matter most for this project.

Rules: be as detailed as you can while keeping the whole block under 3,800 characters. Spend the space on facts, decisions, and reasons, not filler or repeats. Add nothing that isn't in your memory or my past chats. If you have nothing for a label, write "not found". If two things disagree, use the newest and say so. Replace any passwords, keys, or account numbers with [removed].

After the block, tell me in one line what you couldn't find.`;
test('starting fresh: the locked prompt word for word, the project goes in as typed, blank means the most recent one', () => {
  assert.equal(freshPrompt(' the kitchen  remodel. '), FRESH);
  assert.ok(freshPrompt('').includes("for this project: the project I've worked on most recently.\n"));
  assert.ok(freshPrompt('Budget $& and $1').includes('for this project: Budget $& and $1.'), 'dollar signs stay as typed');
  assert.ok(!/wasn't in our chat/.test(freshPrompt('x')) && /wasn't in our chat/.test(grabPrompt('x')), 'that rule stays on I have the chat');
});
test('starting fresh: Claude\'s reply comes back as just the block, "not found" lines and all', () => {
  const body = 'Title: Kitchen remodel\nGoal: finish by March\nDecided (with the reason): keep the oak cabinets, they are solid wood\nStill open: not found';
  const got = parseGrab('Found it in our chats.\n\n```\n' + START + '\n' + body + '\n' + END + '\n```\n\nI couldn\'t find the paint color.');
  assert.deepEqual([got.text, got.marked, got.title], [body, true, 'Kitchen remodel']);
  assert.equal(parseGrab('I have nothing saved about that project.').marked, false);
});
test('starting fresh: the door rides along with Move, only on a grabbed piece', () => {
  const at = Date.UTC(2026, 9, 1);
  const got = accept({ 'stp-context': JSON.stringify([{ id: 'a', title: 'A', text: 'x', src: 'grab', via: 'fresh', at }, { id: 'b', title: 'B', text: 'y', src: 'typed', via: 'fresh', at }, { id: 'c', title: 'C', text: 'z', src: 'grab', via: 'junk', at }]) });
  const list = JSON.parse(got['stp-context']);
  assert.deepEqual(list.map((c) => c.via), ['fresh', undefined, undefined]);
});
