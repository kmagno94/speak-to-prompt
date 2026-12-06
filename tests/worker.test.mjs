/* The report relay (worker/report-relay.js), run right here in Node with a fake GitHub.
   Security pass 12/04: allowed origins as a list, POST only, JSON only, a size cap, a
   per-IP limit, generic errors, and run records that keep metadata only. */
import test from 'node:test';
import assert from 'node:assert/strict';
import worker, { originAllowed, runComment, runLabel, samePass } from '../worker/report-relay.js';

const APP = 'https://kmagno94.github.io';
const env = { GITHUB_TOKEN: 'test-token', RUN_TOKEN: 'run-pass-123' };
const PASS = 'run-pass-123';
let posted = [];
globalThis.fetch = async (url, init) => { posted.push({ url, body: JSON.parse(init.body) }); return new Response(JSON.stringify({ number: 9 }), { status: 201 }); };

let ipN = 0;
function req(path, { method = 'POST', origin = APP, body, type = 'application/json', ip } = {}) {
  const headers = { 'CF-Connecting-IP': ip || '10.0.0.' + (++ipN) };
  if (origin) headers.Origin = origin;
  if (type) headers['Content-Type'] = type;
  return new Request('https://stp-report.example.dev' + path, { method, headers, body: method === 'POST' ? (typeof body === 'string' ? body : JSON.stringify(body)) : undefined });
}
const run = { mode: 'normal', app: 'abc1234', words_in: 40, outcome: 'ok', grade: 4.6 };
const report = { title: 'Report: Too long', body: 'Speak to Prompt report\n\nWhere: front page' };

test('origins: the list, exact matches, and *. subdomains', () => {
  assert.equal(originAllowed(APP), true);
  assert.equal(originAllowed('https://evil.example'), false);
  assert.equal(originAllowed('http://kmagno94.github.io'), false);
  assert.equal(originAllowed('https://kmagno94.github.io.evil.example'), false);
  assert.equal(originAllowed(''), false);
  assert.equal(originAllowed('https://jumblepal.com'), true);
  assert.equal(originAllowed('https://www.jumblepal.com'), true);
  assert.equal(originAllowed('https://staging.jumblepal.com'), false);
  assert.equal(originAllowed('http://jumblepal.com'), false);
  const later = ['https://jumblepal.com', 'https://*.jumblepal.com'];
  assert.equal(originAllowed('https://jumblepal.com', later), true);
  assert.equal(originAllowed('https://staging.jumblepal.com', later), true);
  assert.equal(originAllowed('https://notjumblepal.com', later), false);
  assert.equal(originAllowed('https://jumblepal.com.evil.example', later), false);
});

test('POST only, from the app only, JSON only', async () => {
  assert.equal((await worker.fetch(req('/', { method: 'GET' }), env)).status, 405);
  assert.equal((await worker.fetch(req('/', { method: 'PUT', body: report }), env)).status, 405);
  assert.equal((await worker.fetch(req('/', { origin: 'https://evil.example', body: report }), env)).status, 403);
  assert.equal((await worker.fetch(req('/', { origin: '', body: report }), env)).status, 403);
  assert.equal((await worker.fetch(req('/', { type: 'text/plain', body: report }), env)).status, 415);
  const pre = await worker.fetch(req('/', { method: 'OPTIONS' }), env);
  assert.equal(pre.status, 204);
  assert.equal(pre.headers.get('Access-Control-Allow-Origin'), APP);
  assert.equal((await worker.fetch(req('/', { method: 'OPTIONS', origin: 'https://evil.example' }), env)).status, 403);
});

test('size cap: a body over 8000 bytes is refused before it is read as JSON', async () => {
  const big = { title: 'Report: x', body: 'Speak to Prompt report ' + 'a'.repeat(9000) };
  assert.equal((await worker.fetch(req('/', { body: big }), env)).status, 413);
  assert.equal((await worker.fetch(req('/', { body: '{not json' }), env)).status, 400);
});

test('errors are generic: no GitHub codes or setup hints', async () => {
  const noKey = await (await worker.fetch(req('/', { body: report }), {})).json();
  assert.doesNotMatch(JSON.stringify(noKey), /github|token|secret|key/i);
  const saved = globalThis.fetch;
  globalThis.fetch = async () => new Response('{}', { status: 401 });
  const r = await worker.fetch(req('/', { body: report }), env);
  globalThis.fetch = saved;
  assert.equal(r.status, 502);
  assert.doesNotMatch(JSON.stringify(await r.json()), /github|401/i);
});

test('per-IP limit: 5 reports an hour, then 429', async () => {
  const codes = [];
  for (let i = 0; i < 6; i++) codes.push((await worker.fetch(req('/', { body: report, ip: '9.9.9.9' }), env)).status);
  assert.deepEqual(codes, [201, 201, 201, 201, 201, 429]);
});

test('reports say which address took them, and both report names pass (v2.1.93)', async () => {
  posted = [];
  const jp = { title: 'Report: Too long', body: 'JumblePal report\n\nWhere: front page' };
  const mk = (host) => new Request('https://' + host + '/', { method: 'POST', headers: { Origin: APP, 'Content-Type': 'application/json', 'CF-Connecting-IP': '10.9.' + (++ipN) + '.1' }, body: JSON.stringify(jp) });
  assert.equal((await worker.fetch(mk('api.jumblepal.com'), env)).status, 201);
  assert.match(posted[0].body.body, /^JumblePal report/);
  assert.match(posted[0].body.body, /button, via api\.jumblepal\.com\._$/);
  assert.equal((await worker.fetch(mk('stp-report.kmagno94.workers.dev'), env)).status, 201);
  assert.match(posted[1].body.body, /via stp-report\.kmagno94\.workers\.dev\._$/);
  assert.equal((await worker.fetch(req('/', { body: report }), env)).status, 201);   /* the old name still files */
});

test('run log: metadata only, never words', async () => {
  posted = [];
  const r = await worker.fetch(req('/run', { body: { pass: PASS, run: { ...run, secret_note: 'my landlord Bob', nested: { a: 1 } } } }), env);
  assert.equal(r.status, 201);
  assert.match(posted[0].url, /\/issues\/2\/comments$/);
  assert.doesNotMatch(posted[0].body.body, /landlord|secret_note|nested/);
  /* a long or odd string in a known field is dropped, short labels stay */
  const c = runComment({ mode: 'normal', outcome: 'He said "call me at 5" and then\nleft', device: 'iPhone (iOS 18 or later), Safari, 393 x 748', action: 'x'.repeat(200) });
  assert.match(c, /\| device \| iPhone \(iOS 18 or later\), Safari, 393 x 748 \|/);
  assert.doesNotMatch(c, /call me|outcome|action/);
  assert.equal(runLabel('write failed: Couldn\'t reach Google. Check your connection and try again.'), 'write failed: Couldn\'t reach Google. Check your connection and try again.');
  assert.equal(runLabel('<b>hi</b>'), '');
  assert.equal((await worker.fetch(req('/run', { body: { pass: PASS, run: { words_in: 3 } } }), env)).status, 400);
});

test('dev-only run log: refused without the pass, refused with a wrong one, refused when no secret is set (AGT-251)', async () => {
  posted = [];
  const noPass = await worker.fetch(req('/run', { body: { run } }), env);
  assert.equal(noPass.status, 403);
  assert.deepEqual(await noPass.json(), { ok: false, error: 'Not allowed' });
  assert.equal((await worker.fetch(req('/run', { body: { pass: 'run-pass-124', run } }), env)).status, 403);
  assert.equal((await worker.fetch(req('/run', { body: { pass: PASS, run } }), { GITHUB_TOKEN: 't' })).status, 403);
  assert.equal((await worker.fetch(req('/run', { body: { pass: '', run } }), { GITHUB_TOKEN: 't', RUN_TOKEN: '' })).status, 403);
  assert.equal(posted.length, 0, 'nothing reaches GitHub without the pass');
  assert.equal((await worker.fetch(req('/run', { body: { pass: PASS, run } }), env)).status, 201);
  assert.equal(samePass('abc', 'abc'), true); assert.equal(samePass('abc', 'abd'), false); assert.equal(samePass('', ''), false);
  /* reports stay open to everyone, no pass needed */
  assert.equal((await worker.fetch(req('/', { body: report }), env)).status, 201);
});

test('reports: both the old and the new app name are accepted (JumblePal rename, v2.1.90)', async () => {
  const jp = { title: 'Report: Too long', body: 'JumblePal report\n\nWhere: front page' };
  assert.equal((await worker.fetch(req('/', { body: jp, origin: 'https://jumblepal.com' }), env)).status, 201);
  assert.equal((await worker.fetch(req('/', { body: report }), env)).status, 201);
  assert.equal((await worker.fetch(req('/', { body: { title: 'Report: x', body: 'Someone else report' } }), env)).status, 400);
});

test('usage counts: e and b only, no GitHub key or pass needed, one data point with just the labels (v2.1.99)', async () => {
  const { countBody } = await import('../worker/report-relay.js');
  assert.deepEqual(countBody({ e: 'built', b: 'w1' }), { e: 'built', b: 'w1' });
  assert.equal(countBody({ e: 'built', b: 'w1', words: 'my landlord Bob' }), null);
  assert.equal(countBody({ e: 'shared', b: 'w1' }), null);
  assert.equal(countBody({ e: 'copied', b: 'week3' }), null);
  assert.equal(countBody({ e: 'built' }), null);
  assert.equal(countBody(['built', 'w1']), null);
  const points = [];
  const cenv = { COUNTS: { writeDataPoint: (d) => points.push(d) } };   /* no GITHUB_TOKEN, no RUN_TOKEN */
  posted = [];
  const ok = await worker.fetch(req('/count', { body: { e: 'copied', b: 'm2+' } }), cenv);
  assert.equal(ok.status, 202);
  assert.deepEqual(points, [{ blobs: ['copied', 'm2+'], indexes: ['copied'] }]);
  assert.equal(posted.length, 0, 'counts never touch GitHub');
  assert.equal((await worker.fetch(req('/count', { body: { e: 'built', b: 'w1', ip: 'x' } }), cenv)).status, 400);
  assert.equal((await worker.fetch(req('/count', { body: { e: 'built', b: 'w1' }, origin: 'https://evil.example' }), cenv)).status, 403);
  assert.equal((await worker.fetch(req('/count', { body: { e: 'built', b: 'w1' } }), {})).status, 202, 'no binding yet: still a quiet 202');
  const codes = [];
  for (let i = 0; i < 301; i++) codes.push((await worker.fetch(req('/count', { body: { e: 'built', b: 'w1' }, ip: '7.7.7.7' }), cenv)).status);
  assert.equal(codes.filter((c) => c === 429).length, 1, '300 an hour per IP, then 429');
});
