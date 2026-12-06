/* Share JumblePal (v2.1.104): the card's QR is up to date and really scans to jumblepal.com. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import jsQR from 'jsqr';
import { moduleText, SHARE_URL } from '../scripts/make-qr.mjs';
import { QR_ROWS, QR_SIZE, SHARE_URL as APP_URL } from '../app/lib/shareqr.js';

test('app/lib/shareqr.js matches scripts/make-qr.mjs (run node scripts/make-qr.mjs)', () => {
  assert.equal(readFileSync(new URL('../app/lib/shareqr.js', import.meta.url), 'utf8'), moduleText());
  assert.equal(APP_URL, 'https://jumblepal.com/');
  assert.equal(SHARE_URL, APP_URL);
});

test('the QR scans to https://jumblepal.com/ (drawn with a quiet border, 8px a module)', () => {
  const s = 8, q = 4, w = (QR_SIZE + q * 2) * s;
  const px = new Uint8ClampedArray(w * w * 4).fill(255);
  QR_ROWS.forEach((r, y) => [...r].forEach((c, x) => {
    if (c !== '1') return;
    for (let dy = 0; dy < s; dy++) for (let dx = 0; dx < s; dx++) {
      const i = (((y + q) * s + dy) * w + (x + q) * s + dx) * 4;
      px[i] = px[i + 1] = px[i + 2] = 0;
    }
  }));
  const got = jsQR(px, w, w);
  assert.ok(got, 'the QR should decode');
  assert.equal(got.data, 'https://jumblepal.com/');
});
