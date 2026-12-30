// Links handed to someone else open the live site, even when they're made on staging (AGT-302).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shareLink } from '../app/lib/sharelink.js';

test('staging makes live links; live and local keep their own address', () => {
  const from = (u, staging) => shareLink('#walk=key', new URL(u), staging);
  assert.equal(from('https://staging.jumblepal.com/#walk', true), 'https://jumblepal.com/#walk=key');
  assert.equal(from('https://jumblepal.com/staging/', true), 'https://jumblepal.com/#walk=key');
  assert.equal(from('https://jumblepal.com/', false), 'https://jumblepal.com/#walk=key');
  assert.equal(from('http://localhost:5173/', true), 'http://localhost:5173/#walk=key');
  assert.equal(from('http://localhost:5173/', false), 'http://localhost:5173/#walk=key');
});
