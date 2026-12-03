/* Stick to what I pasted (AGT-170). Run: node --test tests/pasted.test.mjs */
import test from 'node:test';
import assert from 'node:assert/strict';
import { groundedVersion, holds, keepText, labeled, longPaste, TEXT_HEAD, TEXT_RULE } from '../app/lib/pasted.js';
import { goesTo } from '../app/lib/goesTo.js';

const lease = Array.from({ length: 14 }, (_, i) => `Section ${i + 1}. The tenant keeps the carpet clean and pays for damage beyond normal wear.`).join('\r\n');
const ask = 'can my landlord charge me for the carpet';

test('only a long paste counts', () => {
  assert.equal(longPaste('a short note ' .repeat(10)), null);
  assert.ok(longPaste(lease));
  assert.ok(!longPaste(lease).includes('\r'));
});

test('your words stay first, then the rule, then the text', () => {
  const paste = longPaste(lease);
  const out = groundedVersion(ask + '\n' + paste, paste);
  assert.equal(out, [ask, TEXT_RULE, TEXT_HEAD + '\n' + paste].join('\n\n'));
  assert.ok(labeled(out) && holds(out, paste) && !labeled(ask));
  assert.ok(groundedVersion(paste + '\nis that fair', paste).startsWith('is that fair\n\n'));
  assert.ok(groundedVersion(paste, paste).startsWith(TEXT_RULE));
  assert.equal(groundedVersion('something else', paste), 'something else');
});

test('a writer that drops the text or the rule gets them back, once', () => {
  const paste = longPaste(lease);
  const raw = groundedVersion(ask + '\n' + paste, paste) + '\nDetail: keep it very short.';
  const fixed = keepText('Answer my carpet question.', raw);
  assert.equal(fixed, ['Answer my carpet question.', TEXT_RULE, TEXT_HEAD + '\n' + paste].join('\n\n'));
  assert.equal(keepText(fixed, raw), fixed);
  assert.equal(keepText('Q.\n\n' + TEXT_RULE, raw), 'Q.\n\n' + TEXT_RULE + '\n\n' + TEXT_HEAD + '\n' + paste);
  assert.equal(keepText('Q.\n\n' + paste.replace(/\n/g, '\n\n'), raw), 'Q.\n\n' + paste.replace(/\n/g, '\n\n') + '\n\n' + TEXT_RULE);
});

test('without Keep it to my text the prompt is left alone', () => {
  assert.equal(keepText('P', ask), 'P');
  assert.equal(keepText('P', ask + '\nThe text:\nsomething I typed myself'), 'P');
});

test("words inside the pasted text never pick where it's going", () => {
  const paste = longPaste('Tenants should send an email to the office. ' + lease);
  assert.equal(goesTo(groundedVersion(ask + '\n' + paste, paste)), null);
  assert.equal(goesTo(groundedVersion('text my landlord about this\n' + paste, paste)), 'text');
});
