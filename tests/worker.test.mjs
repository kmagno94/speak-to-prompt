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
  for (const e of ['start', 'built', 'copied']) assert.deepEqual(countBody({ e, b: 'w1', p: 'pal' }), { e, b: 'w1', p: 'pal' });
  assert.equal(countBody({ e: 'start', b: 'w1' }), null, 'a start says which path');
  assert.equal(countBody({ e: 'built', b: 'w1', p: 'my landlord Bob' }), null, 'known paths only');
  assert.equal(countBody({ e: 'visit', b: 'w1', r: '', p: 'pal' }), null, 'a visit has no path');
  assert.equal(countBody(['built', 'w1']), null);
  /* Pulse round 2: what wrote it on a built, where it went on a copied, with or without a path. Fixed lists only. */
  for (const k of ['gemini', 'nokey', 'failed']) assert.deepEqual(countBody({ e: 'built', b: 'w1', p: 'pal', k }), { e: 'built', b: 'w1', p: 'pal', k });
  for (const w of ['copy', 'notes', 'chatgpt', 'claude', 'gemini', 'perplexity']) assert.deepEqual(countBody({ e: 'copied', b: 'm2+', p: 'car', w }), { e: 'copied', b: 'm2+', p: 'car', w });
  assert.deepEqual(countBody({ e: 'built', b: 'w1', k: 'gemini' }), { e: 'built', b: 'w1', k: 'gemini' }, 'a build that came back in a new tab has no path');
  for (const bad of [{ e: 'built', k: 'my landlord Bob' }, { e: 'built', w: 'copy' }, { e: 'copied', k: 'gemini' }, { e: 'copied', w: 'Claude' }, { e: 'copied', w: ['copy'] }, { e: 'start', p: 'pal', k: 'gemini' }, { e: 'visit', r: '', k: 'gemini' }, { e: 'built', k: 'gemini', id: 'abc' }, { e: 'built', k: null }, { e: 'built', toString: 'x' }])
    assert.equal(countBody({ b: 'w1', ...bad }), null, JSON.stringify(bad));
  assert.deepEqual(countBody({ e: 'visit', b: 'new', r: '' }), { e: 'visit', b: 'new', r: '' }, 'a visit before the first build');
  assert.equal(countBody({ e: 'built', b: 'new', p: 'pal' }), null, 'a build is never new');
  /* Build 2: a tool tapped, and the last Guide me screen. Exactly three keys, fixed lists only. */
  for (const t of ['mic', 'paste', 'find', 'boost', 'context', 'options', 'pocket', 'rework']) assert.deepEqual(countBody({ e: 'tool', b: 'w1', t }), { e: 'tool', b: 'w1', t });
  for (const s of ['home', 'pocket', 'kind', 'tell', 'which', 'places', 'ask', 'more', 'heard', 'found', 'build']) assert.deepEqual(countBody({ e: 'left', b: 'm2+', s }), { e: 'left', b: 'm2+', s });
  for (const bad of [{ e: 'tool' }, { e: 'left' }, { e: 'tool', t: 'my landlord Bob' }, { e: 'left', s: 'key' }, { e: 'tool', t: ['mic'] }, { e: 'tool', s: 'ask' }, { e: 'left', t: 'mic' }, { e: 'tool', t: 'mic', p: 'pal' }, { e: 'tool', t: 'mic', id: 'abc' }, { e: 'left', s: 'ask', r: '' }, { e: 'built', t: 'mic' }, { e: 'visit', r: '', t: 'mic' }, { e: 'tool', t: 'mic', b: 'new' }])
    assert.equal(countBody({ b: 'w1', ...bad }), null, JSON.stringify(bad));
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
  assert.deepEqual(Object.keys(EDGE).sort(), ['count', 'idea', 'inbox', 'move', 'report', 'run', 'stats']);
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

/* ---- Pal's Pulse (AGT-252, 12/15) ---- */
import { COUNT_TOOLS, useFold, freshFold, howFold, pathFold, countBody, countPoint, countryOf, pulseFold, healthSummary, healthCheck, pulsebox, PulseBox, PULSE_SQL, HEALTH_TARGETS, _clearStatsCache } from '../worker/report-relay.js';

test('visits: exactly e, b and r (a site name or empty), the Worker adds only the country; nothing else gets in', async () => {
  assert.deepEqual(countBody({ e: 'visit', b: 'w1', r: 'tiktok.com' }), { e: 'visit', b: 'w1', r: 'tiktok.com' });
  assert.deepEqual(countBody({ e: 'visit', b: 'm2+', r: '' }), { e: 'visit', b: 'm2+', r: '' });
  assert.equal(countBody({ e: 'visit', b: 'w1' }), null, 'a visit needs r');
  assert.equal(countBody({ e: 'built', b: 'w1', r: 'tiktok.com' }), null, 'built and copied never carry r');
  assert.equal(countBody({ e: 'visit', b: 'w1', r: 'https://tiktok.com/@maya' }), null, 'never a full link');
  assert.equal(countBody({ e: 'visit', b: 'w1', r: 'tiktok.com/@maya' }), null);
  assert.equal(countBody({ e: 'visit', b: 'w1', r: 'my landlord Bob' }), null, 'never words');
  assert.equal(countBody({ e: 'visit', b: 'w1', r: 'TikTok.com' }), null, 'lower case only');
  assert.equal(countBody({ e: 'visit', b: 'w1', r: 'a'.repeat(78) + '.com' }), null, 'short names only');
  assert.equal(countBody({ e: 'visit', b: 'w1', r: 'tiktok.com', id: 'abc' }), null, 'no ID');
  assert.equal(countBody({ e: 'visit', b: 'w1', r: 'tiktok.com', country: 'US' }), null, 'the app never sends a country');
  assert.equal(countBody({ e: 'visit', b: 'w1', r: 7 }), null);
  assert.equal(countryOf({ cf: { country: 'US' } }), 'US');
  assert.equal(countryOf({ cf: { country: 'T1' } }), 'XX');
  assert.equal(countryOf({ cf: { country: '<x>' } }), 'XX');
  assert.equal(countryOf({}), 'XX');
  assert.deepEqual(countPoint({ e: 'built', b: 'w1' }, 'US'), { blobs: ['built', 'w1'], indexes: ['built'] }, 'built and copied keep just their two labels');
  assert.deepEqual(countPoint({ e: 'start', b: 'w1', p: 'play' }, 'US'), { blobs: ['start', 'w1', '', '', 'play'], indexes: ['start'] }, 'the path sits after the two a visit uses, and no country');
  assert.deepEqual(countPoint({ e: 'built', b: 'w1', p: 'pal', k: 'nokey' }, 'US').blobs, ['built', 'w1', '', '', 'pal', 'nokey'], 'what wrote it is blob6');
  assert.deepEqual(countPoint({ e: 'copied', b: 'w1', p: 'pal', w: 'claude' }, 'US').blobs, ['copied', 'w1', '', '', 'pal', '', 'claude'], 'where it went is blob7');
  assert.deepEqual(countPoint({ e: 'copied', b: 'w1', w: 'copy' }, 'US').blobs, ['copied', 'w1', '', '', '', '', 'copy'], 'no path keeps its place');
  assert.deepEqual(countPoint({ e: 'tool', b: 'w1', t: 'mic' }, 'US'), { blobs: ['tool', 'w1', '', '', '', '', '', 'mic'], indexes: ['tool'] }, 'the tool is blob8, no country');
  assert.deepEqual(countPoint({ e: 'left', b: 'w1', s: 'ask' }, 'US'), { blobs: ['left', 'w1', '', '', '', '', '', '', 'ask'], indexes: ['left'] }, 'the Guide me screen is blob9');
  /* through the route: one point, four labels, no IP anywhere */
  const points = [];
  const cenv = { COUNTS: { writeDataPoint: (d) => points.push(d) } };
  const r = req('/count', { body: { e: 'visit', b: 'w2-4', r: 'reddit.com' }, ip: '9.8.7.6' });
  Object.defineProperty(r, 'cf', { value: { country: 'CA', city: 'Toronto', latitude: '43.6' } });
  assert.equal((await worker.fetch(r, cenv)).status, 202);
  assert.deepEqual(points, [{ blobs: ['visit', 'w2-4', 'reddit.com', 'CA'], indexes: ['visit'] }]);
  assert.doesNotMatch(JSON.stringify(points), /9\.8\.7\.6|Toronto|43\.6/, 'no IP, no city, no location');
});

/* A fake Analytics Engine SQL API and Pulse box. */
function pulseEnv(extra = {}) {
  const box = new PulseBox({ storage: { sql: fakeSql() } });
  const ns = { idFromName: (n) => n, get: () => ({ fetch: (url, init) => box.fetch(new Request(url, init)) }) };
  return { RUN_TOKEN: PASS, CF_STATS_TOKEN: 'cf-read', CF_ACCOUNT_ID: 'acct1', PULSE: ns, ...extra };
}
async function withSql(rows, fn) {
  const was = globalThis.fetch; const asked = [];
  globalThis.fetch = async (url, init) => {
    asked.push({ url: String(url), init });
    if (/analytics_engine\/sql/.test(url)) {
      const q = init.body;
      if (/blob5 AS p/.test(q) && rows.noPaths) return new Response('no', { status: 500 });
      if (/blob6 AS k/.test(q) && rows.noHow) return new Response('no', { status: 500 });
      if (/blob8 AS t/.test(q) && rows.noUse || /blob2 AS v/.test(q) && rows.noFresh) return new Response('no', { status: 500 });
      const data = /blob8 AS t/.test(q) ? rows.use || [] : /blob2 AS v/.test(q) ? rows.fresh || [] : /blob6 AS k/.test(q) ? rows.how || [] : /blob5 AS p/.test(q) ? rows.paths || [] : /blob3 AS r/.test(q) ? rows.where : /blob2 AS b/.test(q) ? rows.buckets : /AS day, blob1/.test(q) ? rows.daily : [{ n: 1 }];
      return rows.fail ? new Response('no', { status: 500 }) : new Response(JSON.stringify({ meta: [], data, rows: data.length }), { status: 200 });
    }
    return new Response(JSON.stringify({ releases: [{ version: '2.1.164' }] }), { status: 200 });
  };
  try { return await fn(asked); } finally { globalThis.fetch = was; }
}
const NOW = Date.parse('2026-12-15T18:00:00Z');
const ROWS = {
  daily: [{ day: '2026-12-15 00:00:00', e: 'visit', n: '7' }, { day: '2026-12-15 00:00:00', e: 'built', n: 3 }, { day: '2026-12-14 00:00:00', e: 'copied', n: 2 }, { day: '2025-01-01 00:00:00', e: 'built', n: 99 }],
  buckets: [{ b: 'w1', n: 5 }, { b: 'm2+', n: '1' }, { b: 'junk', n: 9 }],
  where: [{ day: '2026-12-15 00:00:00', r: 'tiktok.com', c: 'US', n: 4 }, { day: '2026-12-01 00:00:00', r: '', c: 'GB', n: 6 }, { day: '2026-12-14 00:00:00', r: 'tiktok.com', c: '??', n: 1 }]
};

test('path fold: started, built and copied per path for 30 and 90 days, junk left out; a failing path query leaves the rest of the page alone', async () => {
  const rows = [{ day: '2026-12-15 00:00:00', e: 'start', p: 'pal', n: '4' }, { day: '2026-12-14 00:00:00', e: 'built', p: 'pal', n: 2 }, { day: '2026-10-20 00:00:00', e: 'copied', p: 'pal', n: 1 },
    { day: '2026-12-15 00:00:00', e: 'start', p: 'junk', n: 9 }, { day: '2026-12-15 00:00:00', e: 'visit', p: 'car', n: 9 }];
  const f = pathFold(rows, NOW);
  assert.deepEqual(f.d30.pal, { start: 4, built: 2, copied: 0 });
  assert.deepEqual(f.d90.pal, { start: 4, built: 2, copied: 1 });
  assert.deepEqual(f.d90.car, { start: 0, built: 0, copied: 0 });
  assert.deepEqual(Object.keys(f.d30), ['pal', 'play', 'big', 'regular', 'car']);
  const ask = (extra) => { _clearStatsCache(); return withSql({ ...ROWS, ...extra }, async () => (await worker.fetch(new Request('https://api.jumblepal.com/stats', { headers: { Origin: 'https://staging.jumblepal.com', Authorization: 'Bearer ' + PASS } }), pulseEnv())).json()); };
  assert.equal((await ask({ paths: [{ day: new Date().toISOString().slice(0, 10), e: 'built', p: 'big', n: 3 }] })).paths.d30.big.built, 3);
  const bad = await ask({ noPaths: true });
  assert.equal(bad.paths, null); assert.equal(bad.days.length, 90); assert.ok(bad.how, 'a failing path query leaves the new cards alone');
  /* Pulse round 2 */
  const h = howFold([{ day: '2026-12-15 00:00:00', k: 'nokey', w: '', n: '5' }, { day: '2026-10-20 00:00:00', k: 'gemini', w: '', n: 2 }, { day: '2026-12-14 00:00:00', k: '', w: 'claude', n: 3 }, { day: '2026-12-14 00:00:00', k: 'junk', w: 'toString', n: 9 }, { day: '2025-01-01 00:00:00', k: 'failed', w: '', n: 9 }], NOW);
  assert.deepEqual(h.d30, { kinds: { gemini: 0, nokey: 5, failed: 0 }, goes: { copy: 0, notes: 0, chatgpt: 0, claude: 3, gemini: 0, perplexity: 0 } });
  assert.deepEqual(h.d90.kinds, { gemini: 2, nokey: 5, failed: 0 });
  assert.equal((await ask({ how: [{ day: new Date().toISOString().slice(0, 10), k: 'gemini', w: '', n: 4 }] })).how.d30.kinds.gemini, 4);
  const lost = await ask({ noHow: true }); assert.equal(lost.how, null); assert.ok(lost.paths && lost.days.length === 90, 'a failing new query leaves the rest alone');
  /* Build 2 */
  const u = useFold([{ day: '2026-12-15 00:00:00', t: 'mic', s: '', n: '5' }, { day: '2026-10-20 00:00:00', t: 'mic', s: '', n: 2 }, { day: '2026-12-14 00:00:00', t: '', s: 'ask', n: 3 }, { day: '2026-12-14 00:00:00', t: 'junk', s: 'toString', n: 9 }, { day: '2025-01-01 00:00:00', t: 'find', s: '', n: 9 }], NOW);
  assert.deepEqual([u.d30.tools.mic, u.d90.tools.mic, u.d90.tools.find, u.d30.screens.ask], [5, 7, 0, 3]);
  assert.deepEqual([Object.keys(u.d30.tools).length, Object.keys(u.d30.screens).length], [COUNT_TOOLS.length, 11], 'junk adds no row');
  assert.deepEqual(freshFold([{ v: 'new', n: '4' }, { v: 'w1', n: 5 }, { v: 'm2+', n: 1 }]), { fresh: 4, all: 10 });
  const both = await ask({ use: [{ day: new Date().toISOString().slice(0, 10), t: 'boost', s: '', n: 4 }], fresh: [{ v: 'new', n: 2 }] });
  assert.equal(both.use.d30.tools.boost, 4); assert.deepEqual(both.fresh, { fresh: 2, all: 2 });
  const off = await ask({ noUse: true, noFresh: true }); assert.deepEqual([off.use, off.fresh], [null, null]); assert.ok(off.how && off.paths && off.days.length === 90, 'and so do the Build 2 ones');
  _clearStatsCache();
});
test('pulse fold: 90 UTC days with zeros, 30-day buckets, top sites and countries for 7 and 30 days', () => {
  const f = pulseFold(ROWS, NOW);
  assert.equal(f.days.length, 90);
  assert.deepEqual(f.days.at(-1), { d: '2026-12-15', visit: 7, built: 3, copied: 0 });
  assert.deepEqual(f.days.at(-2), { d: '2026-12-14', visit: 0, built: 0, copied: 2 });
  assert.equal(f.days.reduce((s, d) => s + d.built, 0), 3, 'rows outside the 90 days are left out');
  assert.deepEqual(f.buckets, { w1: 5, 'w2-4': 0, 'm2+': 1 });
  assert.deepEqual(f.sites.d7, [['tiktok.com', 5]]);
  assert.deepEqual(f.sites.d30, [['', 6], ['tiktok.com', 5]]);
  assert.deepEqual(f.countries.d7, [['US', 4], ['XX', 1]]);
  assert.deepEqual(f.countries.d30, [['GB', 6], ['US', 4], ['XX', 1]]);
  assert.ok(PULSE_SQL.daily.includes('jumblepal_counts') && !/DELETE|INSERT|DROP/i.test(Object.values(PULSE_SQL).join(' ')), 'read-only queries on jumblepal_counts');
});

test('GET /stats: the run log pass in the Authorization header, from the app only; no secret, a wrong pass or none: refused', async () => {
  _clearStatsCache();
  const get = (h = {}, o = {}) => { const r = req('/stats', { method: 'GET', type: '', ...o }); for (const [k, v] of Object.entries(h)) r.headers.set(k, v); return r; };
  await withSql(ROWS, async (asked) => {
    const penv = pulseEnv();
    assert.equal((await worker.fetch(get(), penv)).status, 403, 'no pass');
    assert.equal((await worker.fetch(get({ Authorization: 'Bearer run-pass-124' }), penv)).status, 403, 'wrong pass');
    assert.equal((await worker.fetch(get({ Authorization: PASS }), penv)).status, 403, 'not a Bearer header');
    assert.equal((await worker.fetch(get({ Authorization: 'Bearer ' + PASS }), pulseEnv({ RUN_TOKEN: '' }))).status, 403, 'no secret set: closed');
    assert.equal((await worker.fetch(get({ Authorization: 'Bearer ' + PASS }, { origin: 'https://evil.example' }), penv)).status, 403, 'other sites: refused');
    assert.equal(asked.length, 0, 'nothing asked of Cloudflare before the pass checks out');
    const nokey = await worker.fetch(get({ Authorization: 'Bearer ' + PASS }), pulseEnv({ CF_STATS_TOKEN: '' }));
    assert.equal(nokey.status, 503);
    assert.deepEqual(await nokey.json(), { ok: false, error: 'nokey' });
    const ok = await worker.fetch(get({ Authorization: 'Bearer ' + PASS }, { origin: 'https://staging.jumblepal.com' }), penv);
    assert.equal(ok.status, 200);
    assert.equal(ok.headers.get('Access-Control-Allow-Origin'), 'https://staging.jumblepal.com');
    const j = await ok.json();
    assert.equal(j.ok, true);
    assert.equal(j.days.length, 90);
    assert.ok(j.health && j.health.targets.live, 'health rides along');
    const sql = asked.filter((a) => /analytics_engine\/sql/.test(a.url));
    assert.equal(sql.length, 7);
    assert.ok(sql.every((a) => a.url === 'https://api.cloudflare.com/client/v4/accounts/acct1/analytics_engine/sql' && a.init.headers.Authorization === 'Bearer cf-read'), 'the read-only token goes to Cloudflare only');
    await worker.fetch(get({ Authorization: 'Bearer ' + PASS }), penv);
    assert.equal(asked.filter((a) => /analytics_engine\/sql/.test(a.url)).length, 7, 'cached about 5 minutes');
    assert.doesNotMatch(JSON.stringify(j), /cf-read|run-pass/, 'no token or pass in the answer');
  });
  _clearStatsCache();
  await withSql({ ...ROWS, fail: true }, async () => {
    const r = req('/stats', { method: 'GET', type: '' }); r.headers.set('Authorization', 'Bearer ' + PASS);
    assert.equal((await worker.fetch(r, pulseEnv())).status, 502);
  });
  const pre = await worker.fetch(req('/stats', { method: 'OPTIONS' }), env);
  assert.match(pre.headers.get('Access-Control-Allow-Methods'), /GET/);
  assert.match(pre.headers.get('Access-Control-Allow-Headers'), /Authorization/);
  assert.equal((await worker.fetch(req('/count', { method: 'GET' }), env)).status, 405, 'GET is for /stats only');
  const tries = [];
  for (let i = 0; i < 61; i++) { const r = req('/stats', { method: 'GET', type: '', ip: '4.4.4.4' }); r.headers.set('Authorization', 'Bearer guess' + i); tries.push((await worker.fetch(r, pulseEnv())).status); }
  assert.equal(tries.at(-1), 429, '60 opens an hour per IP, so the pass cannot be guessed');
});

test('health: every 15 minutes the cron checks live, staging and the Worker, keeps 30 days, and sums up uptime', async () => {
  const toml = (await import('node:fs')).readFileSync(new URL('../worker/wrangler.toml', import.meta.url), 'utf8');
  assert.match(toml, /crons = \["\*\/15 \* \* \* \*"\]/);
  assert.match(toml, /name = "PULSE"\s+class_name = "PulseBox"/);
  assert.match(toml, /new_sqlite_classes = \["PulseBox"\]/);
  assert.deepEqual(HEALTH_TARGETS, { live: 'https://jumblepal.com/releases.json', staging: 'https://staging.jumblepal.com/version.json' });
  const penv = pulseEnv();
  await withSql(ROWS, async (asked) => {
    await worker.scheduled({}, penv, {});
    const pinged = asked.map((a) => a.url.replace(/\?.*$/, ''));
    assert.ok(pinged.includes(HEALTH_TARGETS.live) && pinged.includes(HEALTH_TARGETS.staging), 'pings live and staging: ' + pinged.join(', '));
    const row = await healthCheck(penv, NOW);
    assert.equal(row.ver, '2.1.164', 'live version from its releases.json');
    assert.equal(row.worker.sql, 'ok');
    assert.equal((await healthCheck({}, NOW)).worker.sql, 'nokey');
  });
  /* the box keeps 30 days, the summary looks at 24 hours and 7 days */
  const box = pulsebox(fakeSql());
  const Q = 15 * 60000;
  for (let i = 0; i < 8 * 96; i++) { const at = NOW - i * Q; box.add({ at, live: { ok: i !== 3, ms: 80 }, staging: { ok: true, ms: 90 }, worker: { ok: true, sql: 'ok' }, ver: '2.1.164' }, NOW); }
  box.add({ at: NOW - 31 * 86400000, live: { ok: true } }, NOW);
  const rows = box.recent(NOW);
  assert.ok(rows.length <= 7 * 96 + 1 && rows.every((r) => NOW - r.at <= 7 * 86400000), 'recent is the last 7 days');
  const h = healthSummary(rows, NOW);
  assert.equal(h.ver, '2.1.164');
  assert.equal(h.late, false);
  assert.equal(h.targets.live.up, true);
  assert.equal(h.targets.live.strip.length, 96);
  assert.equal(h.targets.live.strip.filter((x) => !x).length, 1, 'the one down check shows in the strip');
  assert.ok(h.targets.live.up24 < 100 && h.targets.live.up24 > 98);
  assert.equal(h.targets.staging.up7, 100);
  assert.equal(healthSummary([], NOW).late, true, 'no checks yet: late');
  assert.equal(healthSummary([{ at: NOW - 3600000, live: { ok: true } }], NOW).late, true, 'an hour without a check: late');
});
