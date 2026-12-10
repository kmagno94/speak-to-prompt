/* D2: the first-run tutorial's practice run is templates only: 81 combos, every pick lands in the note and glows in the prompt, no em dashes. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { ROWS, COMBOS, noteFor, promptParts, promptText, defaults, reactTo, QUESTION } from '../app/lib/firstrun.js';

test('81 combos, each one a messy note and a prompt with every pick glowing', () => {
  assert.equal(COMBOS, 81);
  let n = 0;
  for (const who of ROWS[0].chips) for (const vibe of ROWS[1].chips) for (const budget of ROWS[2].chips) for (const weird of ROWS[3].chips) {
    const p = { who, vibe, budget, weird };
    const note = noteFor(p), parts = promptParts(p, QUESTION.answers[0]), text = promptText(p, QUESTION.answers[0]);
    assert.match(note, /\bum\b/, 'the note rambles');
    assert.ok(note.toLowerCase().includes(who.toLowerCase()), 'who is in the note');
    const glow = parts.filter((x) => x.glow).map((x) => x.t);
    for (const v of [who.toLowerCase(), vibe.toLowerCase(), budget, weird.toLowerCase(), QUESTION.answers[0]]) assert.ok(glow.includes(v), v + ' glows');
    assert.match(text, /^Role: .*\n\nTask: .*\n\nContext: .*\n\nFormat: /s);
    assert.ok(!/—/.test(note + text), 'no em dashes');
    n++;
  }
  assert.equal(n, 81);
});

test('defaults pick the first chip of each row, and every chip gets a reaction', () => {
  assert.deepEqual(Object.values(defaults()), ROWS.map((r) => r.chips[0]));
  for (const r of ROWS) for (const c of r.chips) assert.notEqual(reactTo(c), 'Nice pick!');
});
