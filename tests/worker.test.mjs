/* The report relay (worker/report-relay.js), run right here in Node with a fake GitHub.
   Security pass 12/04: allowed origins as a list, POST only, JSON only, a size cap, a
   per-IP limit, generic errors, and run records that keep metadata only. */
import test from 'node:test';
import assert from 'node:assert/strict';
import worker, { originAllowed, runComment, runLabel, samePass, edgeBusy, EDGE } from '../worker/report-relay.js';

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
  assert.equal(originAllowed('https://staging.jumblepal.com'), true);   /* staging's own address (v2.1.116) */
  assert.equal(originAllowed('https://evil.staging.jumblepal.com'), false);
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

/* Ideas mailbox (v2.1.109): Send to JumblePal keeps ideas private in the IdeaBox Durable Object.
   Node's own SQLite stands in for Durable Object storage (same sql.exec shape). */
import { DatabaseSync } from 'node:sqlite';
import { ideaBatch, inbox, IdeaBox, INBOX_MAX, INBOX_KEEP_MS } from '../worker/report-relay.js';
function fakeSql() {
  const db = new DatabaseSync(':memory:');
  return { exec(q, ...b) { const st = db.prepare(q); const rows = /^\s*select/i.test(q) ? st.all(...b) : (st.run(...b), []); return { toArray: () => rows }; } };
}
function fakeIdeasEnv(extra = {}) {
  const box = new IdeaBox({ storage: { sql: fakeSql() } });
  const ns = { idFromName: (n) => n, get: () => ({ fetch: (url, init) => box.fetch(new Request(url, init)) }) };
  return { IDEAS: ns, RUN_TOKEN: PASS, ...extra };
}
const idea = (id, text = 'The prompt should say how long it is', more = {}) => ({ id, kind: 'idea', soon: 'now', where: 'Your prompt', topicLabel: 'Prompt quality', date: '2026-12-06', version: '2.1.109', text, trail: ['Thoughts box', 'Building'], ...more });

test('idea sends: known fields only, checked, and junk refused (v2.1.109)', () => {
  const b = ideaBatch({ from: 'Maria · Lopez', ideas: [idea('abc123xyz', 'line one\nline two', { secret: 'x', kind: 'weird', soon: 'never', where: '<b>hi</b>', trail: ['a', 'b', 'c', 'd', 'e', 'f'] })], extra: 1 });
  assert.equal(b.from, 'Maria Lopez');
  assert.deepEqual(Object.keys(b.ideas[0]).sort(), ['date', 'id', 'kind', 'soon', 'text', 'topicLabel', 'trail', 'version', 'where']);
  assert.equal(b.ideas[0].text, 'line one\nline two');
  assert.equal(b.ideas[0].kind, 'idea'); assert.equal(b.ideas[0].soon, 'soon');
  assert.equal(b.ideas[0].where, 'b hi /b');
  assert.equal(b.ideas[0].trail.length, 5);
  assert.equal(ideaBatch({ ideas: [] }), null);
  assert.equal(ideaBatch({ ideas: [idea('BAD ID!')] }), null);
  assert.equal(ideaBatch({ ideas: [idea('abc123xyz', '')] }), null);
  assert.equal(ideaBatch({ ideas: [idea('abc123xyz', 'x'.repeat(1001))] }), null);
  assert.equal(ideaBatch({ ideas: Array.from({ length: 21 }, (_, n) => idea('idea' + String(n).padStart(4, '0'))) }), null);
  assert.equal(ideaBatch({ ideas: [idea('abc123xyz'), idea('abc123xyz')] }).ideas.length, 1, 'one id once');
});

test('ideas mailbox: send, list with the pass, take, never GitHub (v2.1.109)', async () => {
  const ienv = fakeIdeasEnv();   /* no GITHUB_TOKEN: the mailbox doesn't need it */
  posted = [];
  const r = await worker.fetch(req('/idea', { body: { from: 'Maria', ideas: [idea('abc123xyz'), idea('def456uvw', 'Copy did nothing on my iPad')] } }), ienv);
  assert.equal(r.status, 201);
  assert.deepEqual(await r.json(), { ok: true, added: 2, same: 0 });
  const again = await (await worker.fetch(req('/idea', { body: { from: 'Maria', ideas: [idea('abc123xyz')] } }), ienv)).json();
  assert.deepEqual(again, { ok: true, added: 0, same: 1 }, 'sending twice adds nothing');
  assert.equal(posted.length, 0, 'ideas never touch GitHub');
  /* the owner's mailbox: the run log pass only */
  assert.equal((await worker.fetch(req('/ideas', { body: { op: 'list' } }), ienv)).status, 403);
  assert.equal((await worker.fetch(req('/ideas', { body: { op: 'list', pass: 'run-pass-124' } }), ienv)).status, 403);
  assert.equal((await worker.fetch(req('/ideas', { body: { op: 'list', pass: PASS } }), fakeIdeasEnv({ RUN_TOKEN: '' }))).status, 403, 'no secret set: closed');
  const list = await (await worker.fetch(req('/ideas', { body: { op: 'list', pass: PASS } }), ienv)).json();
  assert.equal(list.ideas.length, 2);
  assert.equal(list.ideas[0].from, 'Maria');
  assert.match(list.ideas[0].got, /^\d{4}-\d{2}-\d{2}$/);
  assert.doesNotMatch(JSON.stringify(list), /10\.0\.0\.|CF-Connecting/, 'no IP kept');
  assert.equal((await worker.fetch(req('/ideas', { body: { op: 'nuke', pass: PASS } }), ienv)).status, 400);
  const took = await (await worker.fetch(req('/ideas', { body: { op: 'take', pass: PASS, ids: ['abc123xyz', 'def456uvw'] } }), ienv)).json();
  assert.equal(took.taken, 2);
  assert.equal((await (await worker.fetch(req('/ideas', { body: { op: 'list', pass: PASS } }), ienv)).json()).ideas.length, 0, 'taken ideas leave the mailbox');
  /* guards */
  assert.equal((await worker.fetch(req('/idea', { body: { from: 'x', ideas: [idea('abc123xyz')] }, origin: 'https://evil.example' }), ienv)).status, 403);
  assert.equal((await worker.fetch(req('/idea', { body: { ideas: [idea('abc123xyz', 'x'.repeat(1001))] } }), ienv)).status, 400);
  assert.equal((await worker.fetch(req('/idea', { body: { ideas: [idea('abc123xyz')] } }), {})).status, 503, 'no mailbox yet: the app falls back to copy');
  const codes = [];
  for (let i = 0; i < 11; i++) codes.push((await worker.fetch(req('/idea', { body: { ideas: [idea('lim' + String(i).padStart(4, '0'))] }, ip: '6.6.6.6' }), ienv)).status);
  assert.equal(codes.filter((c) => c === 429).length, 1, '10 sends an hour per IP, then 429');
  const tries = [];
  for (let i = 0; i < 31; i++) tries.push((await worker.fetch(req('/ideas', { body: { op: 'list', pass: 'guess' + i }, ip: '5.5.5.5' }), ienv)).status);
  assert.equal(tries.at(-1), 429, '30 mailbox opens an hour per IP, so a pass cannot be guessed');
});

test('ideas mailbox: full at the cap, and old ideas go after 90 days (v2.1.109)', () => {
  const box = inbox(fakeSql());
  const now = Date.parse('2026-12-06T12:00:00Z');
  const many = Array.from({ length: INBOX_MAX }, (_, n) => idea('cap' + String(n).padStart(5, '0')));
  assert.equal(box.put('A', many, now - INBOX_KEEP_MS - 1000).added, INBOX_MAX);
  assert.equal(box.put('B', [idea('one000x')], now - INBOX_KEEP_MS - 500).full, true, 'full: refused, not dropped');
  assert.equal(box.put('B', [idea('one000x')], now).added, 1, 'past 90 days the old ones are gone, so it fits');
  assert.equal(box.list(now).length, 1);
});

/* Edge limits (v2.1.116): the Rate Limiting bindings answer first; a no from Cloudflare is a 429
   before anything is posted or stored. No binding or a failing one never blocks. */
function limiter(allow) { const keys = []; return { keys, limit: async ({ key }) => { keys.push(key); return { success: allow(keys.length) }; } }; }
test('edge limits: each route asks its own binding, keyed by route and IP, and a no is a 429', async () => {
  assert.deepEqual(Object.keys(EDGE).sort(), ['count', 'idea', 'inbox', 'move', 'report', 'run']);
  const rl = limiter((n) => n <= 1);
  const e2 = { ...env, RL_REPORT: rl };
  posted = [];
  assert.equal((await worker.fetch(req('/', { body: report, ip: '10.9.0.1' }), e2)).status, 201);
  assert.equal((await worker.fetch(req('/', { body: report, ip: '10.9.0.1' }), e2)).status, 429);
  assert.equal(posted.length, 1, 'the refused report never reached GitHub');
  assert.deepEqual(rl.keys, ['report:10.9.0.1', 'report:10.9.0.1']);
  const no = limiter(() => false);
  assert.equal((await worker.fetch(req('/count', { body: { e: 'built', b: 'w1' } }), { ...env, RL_COUNT: no })).status, 429);
  assert.equal((await worker.fetch(req('/run', { body: { pass: PASS, run } }), { ...env, RL_RUN: no })).status, 429);
  assert.equal((await worker.fetch(req('/ideas', { body: { pass: PASS, op: 'list' } }), { ...env, RL_INBOX: no })).status, 429);
});
test('edge limits: no binding, or a binding that throws, lets the request through', async () => {
  assert.equal(await edgeBusy({}, 'report', '1.2.3.4'), false);
  assert.equal(await edgeBusy({ RL_REPORT: { limit: async () => { throw new Error('down'); } } }, 'report', '1.2.3.4'), false);
  assert.equal(await edgeBusy({ RL_REPORT: { limit: async () => ({ success: true }) } }, 'report', '1.2.3.4'), false);
  assert.equal(await edgeBusy({ RL_REPORT: { limit: async () => ({ success: false }) } }, 'report', '1.2.3.4'), true);
});

/* Move to another device (v2.1.118): locked bytes in, locked bytes out, once. */
import { moveBody, movebox, MoveBox, MOVE_KEEP_MS, MOVE_MAX_BLOB } from '../worker/report-relay.js';
function fakeMovesEnv(extra = {}) {
  const box = new MoveBox({ storage: { sql: fakeSql() } });
  const ns = { idFromName: (n) => n, get: () => ({ fetch: (url, init) => box.fetch(new Request(url, init)) }) };
  return { MOVES: ns, ...extra };
}
const MID = 'AbCdEfGhIjKlMnOpQrStUv';
const BLOB = 'locked_bytes-only_' + 'x'.repeat(40);

test('move: only an id and a locked blob, checked, and junk refused (v2.1.118)', () => {
  assert.deepEqual(moveBody({ op: 'put', id: MID, blob: BLOB }), { op: 'put', id: MID, blob: BLOB });
  assert.deepEqual(moveBody({ op: 'take', id: MID }), { op: 'take', id: MID });
  assert.equal(moveBody({ op: 'take', id: 'short' }), null);
  assert.equal(moveBody({ op: 'take', id: MID, extra: 1 }), null, 'no extra fields');
  assert.equal(moveBody({ op: 'put', id: MID, blob: 'has spaces and {json} ' + 'x'.repeat(30) }), null, 'base64url only');
  assert.equal(moveBody({ op: 'put', id: MID, blob: 'x'.repeat(MOVE_MAX_BLOB + 1) }), null);
  assert.equal(moveBody({ op: 'list', id: MID }), null);
  assert.equal(moveBody(['put']), null);
});

test('move: a drop is handed out once, never overwritten, and gone after 10 minutes (v2.1.118)', () => {
  const box = movebox(fakeSql());
  assert.deepEqual(box.take(MID, 1000), { waiting: true });
  assert.deepEqual(box.put(MID, BLOB, 1000), { put: true });
  assert.deepEqual(box.put(MID, 'other' + BLOB, 1001), { taken: true }, 'a second drop on the same id is refused');
  assert.deepEqual(box.take(MID, 2000), { blob: BLOB });
  assert.deepEqual(box.take(MID, 2001), { waiting: true }, 'handed out once');
  box.put(MID, BLOB, 5000);
  assert.deepEqual(box.take(MID, 5000 + MOVE_KEEP_MS + 1), { waiting: true }, 'old drops are deleted');
});

test('move: the route drops and picks up, needs no GitHub key or pass, and keeps its own limits (v2.1.118)', async () => {
  const menv = fakeMovesEnv();
  const ip = '10.9.9.9';
  let r = await worker.fetch(req('/move', { body: { op: 'take', id: MID }, ip }), menv);
  assert.equal(r.status, 200); assert.deepEqual(await r.json(), { ok: true, waiting: true });
  r = await worker.fetch(req('/move', { body: { op: 'put', id: MID, blob: BLOB }, ip }), menv);
  assert.equal(r.status, 201);
  r = await worker.fetch(req('/move', { body: { op: 'put', id: MID, blob: BLOB }, ip }), menv);
  assert.equal(r.status, 409, 'no overwrite');
  r = await worker.fetch(req('/move', { body: { op: 'take', id: MID }, ip }), menv);
  assert.deepEqual(await r.json(), { ok: true, blob: BLOB });
  assert.equal((await worker.fetch(req('/move', { body: { op: 'take', id: MID }, origin: 'https://evil.example' }), menv)).status, 403);
  assert.equal((await worker.fetch(req('/move', { body: { op: 'take', id: MID } }), {})).status, 503, 'no box bound: down, never a crash');
  const no = { limit: async () => ({ success: false }) };
  assert.equal((await worker.fetch(req('/move', { body: { op: 'take', id: MID } }), { ...menv, RL_MOVE: no })).status, 429);
  let last = 0;
  for (let i = 0; i < 11; i++) last = (await worker.fetch(req('/move', { body: { op: 'put', id: 'Z' + String(i).padStart(21, '0'), blob: BLOB }, ip: '10.7.7.7' }), menv)).status;
  assert.equal(last, 429, 'sending is limited to 10 drops an hour per address');
  const big = await worker.fetch(req('/move', { body: { op: 'put', id: MID, blob: 'x'.repeat(MOVE_MAX_BLOB + 500) } }), menv);
  assert.equal(big.status, 413);
});
