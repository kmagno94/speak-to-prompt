/* Speak to Prompt report relay (Cloudflare Worker).

   The app's "Send report" button posts here, and this files a GitHub issue
   labeled "report" so the twice-daily review picks it up. People sending a
   report need no account. The GitHub key lives only in this Worker's secret
   settings (GITHUB_TOKEN), never in the app's public code.

   This Worker never talks to Gemini and holds no Gemini key. Every Gemini call
   goes straight from the person's phone to Google with their own key.

   Setup: paste this whole file into a new Worker, then add a Secret named
   GITHUB_TOKEN: a fine-grained GitHub token for kmagno94/speak-to-prompt only,
   with Issues: Read and write and nothing else.

   Updates: GitHub Actions deploys this file after the tests pass (deploy.yml,
   wrangler.toml) once the repo has CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID
   secrets. Until then, paste it by hand. Deploys never touch GITHUB_TOKEN.
   Only a push to main deploys it, so a staging push never changes the live relay.

   Guards (security pass 12/04): only the app's own web addresses (ALLOWED_ORIGINS),
   POST only (plus the browser's OPTIONS check), JSON only, a size cap on every
   request, a per-person (by IP) hourly limit, no @mentions, the label is fixed
   here, and error replies are short and generic (no GitHub codes, no setup hints).

   POST /run: automatic run stats (only from phones with "Show run stats" on, a staging-only
   dev tool). Since AGT-251 every run must carry the run log pass ("pass" in the JSON body),
   which must match the RUN_TOKEN Worker secret. No secret set, or no match: refused. The pass
   is typed once on Kevin's phone and kept there; it is never in the page's code.
   Each run becomes one comment on the locked Run log issue (#2), which is public.
   Metadata only: time, mode, lengths, timings, models, grade, and error kinds.
   Unknown fields, nested data, and any text that isn't a short label are dropped,
   so a person's words can never land there.

   POST /count (AGT-252): anonymous usage counts from every live page, { e, b } and
   sometimes p (started, built or copied, a return bucket worked out on the phone, and the path's label), k on a built (what
   wrote it) and w on a copied (where it went). Also { e: 'tool', b, t } and { e: 'left', b, s }. Fixed labels, and the older shapes still count (open tabs). Written to Workers
   Analytics Engine (the COUNTS binding in wrangler.toml). No words, no IP, no ID.

   POST /idea (v2.1.109): 💡 Ideas jar sends from people testing the app (Send to JumblePal).
   Kept private: they go into the IdeaBox Durable Object (its own SQLite storage, the IDEAS
   binding in wrangler.toml), never GitHub, so nothing lands in the public repo. Only known
   fields, short labels, and the idea text (1,000 characters) are kept; no IP, no device.
   POST /ideas: the owner's mailbox. Needs the run log pass (RUN_TOKEN). { op: 'list' } returns
   what's waiting; { op: 'take', ids } deletes those once Kevin's phone has them. Anything left
   waiting is deleted after 90 days.

   POST /move (v2.1.118): Move to another device. The new device shows a QR code holding a random
   drop id and a lock key; the key never leaves the two screens (it rides in the link's # part,
   which browsers never send). The phone locks the person's stuff with that key in the browser
   and drops the locked copy here: { op: 'put', id, blob }. The new device asks for it with
   { op: 'take', id } and unlocks it. This Worker only ever holds locked bytes it cannot read,
   in the MoveBox Durable Object (the MOVES binding): one drop per id, handed out once and then
   deleted, and anything not picked up is deleted after 10 minutes. No IP or device is kept. */

const REPO = 'kmagno94/speak-to-prompt';

/* Who may call this Worker. Exact addresses, or "https://*.example.com" for every
   subdomain of a site (the bare site itself needs its own line). */
export const ALLOWED_ORIGINS = [
  'https://kmagno94.github.io',
  // Phase 3 (v2.1.88): the new domain, added ahead of switch-over day so reports and the
  // run log keep working the moment the site moves. Exact names only, no wildcard.
  'https://jumblepal.com',
  'https://www.jumblepal.com',
  // Staging's own address (v2.1.116, security pass 12/06): staging moves off jumblepal.com/staging/
  // so its dev tools and saved data no longer share a web address with live. Exact name, no wildcard.
  'https://staging.jumblepal.com',
];

const MAX_REQUEST = 8000;      // bytes, the whole JSON body
const MAX_TITLE = 120;
const MAX_BODY = 4000;
const PER_HOUR = 5;            // reports per person (by IP), best effort
const RUNS_PER_HOUR = 60;      // run stats per person (by IP), best effort
const COUNTS_PER_HOUR = 300;   // usage counts per person (by IP), best effort
const STATS_PER_HOUR = 60;     // Pulse opens per person (by IP), so the pass can't be guessed
const IDEAS_PER_HOUR = 10;     // idea sends per person (by IP), best effort
const INBOX_PER_HOUR = 30;     // mailbox opens per person (by IP), so a pass can't be guessed
const MOVES_PER_HOUR = 600;    // move pickups per person (by IP); a waiting device asks every 4 seconds, so a shared school or office address fits several at once
const MOVE_PUTS_PER_HOUR = 10; // move drops per person (by IP): sending is rare, so flooding the mailbox is slow
const MAX_IDEA_REQUEST = 32000;   // bytes, one send of up to 20 ideas
const RUN_LOG_ISSUE = 2;       // the locked "Run log (automatic)" issue
const hits = new Map();         // key -> [timestamps], lives only in this Worker's memory

/* The only run fields accepted, in the order they're shown. */
const RUN_FIELDS = ['app', 'device', 'mode', 'complexity', 'depth', 'est_intake_s', 'est_s', 'est_from', 'intake_model', 'intake_s', 'intake_tokens', 'write_model', 'thinking',
  'write_s', 'write_tokens', 'thinking_tokens', 'detours', 'words_in', 'questions', 'answered', 'tapped', 'words_out', 'num_flags', 'coach', 'xray_pct', 'xray_dropped', 'xray_stray', 'repair', 'repair_s', 'core', 'outcome', 'action', 'xray_opened', 'hidden_s',
  'lessons_v', 'busy_plan', 'grade', 'grade_pass', 'grade_broke', 'grade_rearranged', 'grade_invented', 'grade_missing', 'grade_model', 'grade_s', 'grade_before', 'label_fix', 'label_fix_s', 'label_fix_tries', 'grade_confirm', 'grade_numcheck', 'ctx_nudge', 'worked'];

/* A run label is short and plain: letters, numbers, spaces and a few marks.
   Longer text (or anything with quotes, brackets, or line breaks) is dropped. */
const LABEL_MAX = 160;
const LABEL_RE = /^[\w .,:;+\-/()%'×x·]*$/u;
export function runLabel(v) {
  const s = String(v).replace(/\s+/g, ' ').trim();
  if (!s || s.length > LABEL_MAX || !LABEL_RE.test(s)) return '';
  return s.replace(/@/g, '');
}

export function originAllowed(origin, list = ALLOWED_ORIGINS) {
  if (!origin || typeof origin !== 'string') return false;
  let u;
  try { u = new URL(origin); } catch (e) { return false; }
  if (u.protocol !== 'https:' || u.origin !== origin) return false;
  return list.some((rule) => {
    if (!rule.includes('*.')) return rule === origin;
    const base = rule.replace('https://*.', '');
    return u.hostname.endsWith('.' + base) && u.hostname.length > base.length + 1;
  });
}

function cors(origin) {
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Max-Age': '86400',
    'Vary': 'Origin'
  };
}

function reply(status, data, origin) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store', ...(origin ? cors(origin) : {}) }
  });
}

/* Generic answers only: nothing about GitHub, secrets, or how the Worker is set up. */
const NOPE = { ok: false, error: 'Not allowed' };
const BAD = { ok: false, error: 'Bad request' };
const BUSY = { ok: false, error: 'Too many tries. Try again in an hour.' };
const DOWN = { ok: false, error: 'Could not send right now. Try again later.' };

/* Edge limits (v2.1.116, security pass 12/06). The hourly limits above live in each Worker copy's
   memory, so a sender spread over many copies or a restart starts over. These per-minute limits use
   Cloudflare's Rate Limiting bindings ([[ratelimits]] in wrangler.toml), counted at Cloudflare's edge
   for every copy in a location. Keyed by route and IP; the IP is never stored. No binding (tests, or
   a plan without it): skipped. A binding that fails never blocks a real send. */
export const EDGE = { report: 'RL_REPORT', run: 'RL_RUN', count: 'RL_COUNT', idea: 'RL_IDEA', inbox: 'RL_INBOX', move: 'RL_MOVE', stats: 'RL_STATS' };
export async function edgeBusy(env, route, ip) {
  const rl = env && env[EDGE[route]];
  if (!rl || typeof rl.limit !== 'function') return false;
  try { const r = await rl.limit({ key: route + ':' + ip }); return !(r && r.success); } catch (e) { return false; }
}

function tooMany(ip, now, limit = PER_HOUR) {
  const recent = (hits.get(ip) || []).filter((t) => now - t < 3600000);
  if (recent.length >= limit) { hits.set(ip, recent); return true; }
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 5000) hits.clear();   // keep memory small
  return false;
}

/* Plain text only: no pings (@name), no hidden HTML, no control characters. */
function clean(text, max) {
  return String(text || '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/<[^>]*>/g, '')
    .replace(/@(?=\w)/g, '@​')
    .slice(0, max)
    .trim();
}

/* One run -> one short comment. Only known fields; values must be numbers,
   true or false, or short labels. Returns '' if nothing usable is left. */
export function runComment(run, now = new Date()) {
  if (!run || typeof run !== 'object' || Array.isArray(run)) return '';
  const rows = [];
  for (const k of RUN_FIELDS) {
    const v = run[k];
    if (v === undefined || v === null || v === '') continue;
    if (typeof v === 'number' && isFinite(v)) rows.push('| ' + k + ' | ' + v + ' |');
    else if (typeof v === 'boolean') rows.push('| ' + k + ' | ' + (v ? 'yes' : 'no') + ' |');
    else if (typeof v === 'string') { const s = runLabel(v); if (s) rows.push('| ' + k + ' | ' + s + ' |'); }
  }
  if (!rows.length || run.mode === undefined) return '';
  return '**Run ' + now.toISOString().replace('T', ' ').slice(0, 16) + ' UTC**\n\n| field | value |\n|---|---|\n' + rows.join('\n');
}

/* Usage counts (AGT-252): exactly { e, b } with known labels, nothing else. A visit (Pal's Pulse,
   12/15) is exactly { e: "visit", b, r }: r is a site name only (letters, numbers, dots and
   dashes, no path), or '' when nobody sent them. Returns the labels, or null. No words, no ID,
   no time: the data point is just these (plus the country, added by the Worker for a visit). */
export const COUNT_EVENTS = ['built', 'copied', 'visit'];
/* The path a prompt came from (12/31): start, built and copied can carry p, one of these. A start needs it. */
export const COUNT_PATHS = ['pal', 'play', 'big', 'regular', 'car'];
export const COUNT_BUCKETS = ['w1', 'w2-4', 'm2+'];
/* Pulse round 2 (12/31): what wrote a built prompt (k), and where a copied one went first (w). Optional, so an older open tab still counts.
   A visit from someone who hasn't built yet says new; built and copied never do. */
export const COUNT_KINDS = ['gemini', 'nokey', 'failed'];
export const COUNT_GOES = ['copy', 'notes', 'chatgpt', 'claude', 'gemini', 'perplexity'];
/* Build 2: a tool tapped, once per visit each (t), and the last Guide me screen before leaving (s, lib/walk.svelte.js's step names;
   build is after Build my prompt, before the prompt). Each is exactly its own three keys. */
export const COUNT_TOOLS = ['mic', 'paste', 'find', 'boost', 'context', 'options', 'pocket', 'rework', 'sp-made', 'sp-cont', 'sp-kept', 'sp-gone'];   /* sp-: save points made, continued, kept, let go (AGT-125) */
export const COUNT_SCREENS = ['home', 'pocket', 'kind', 'tell', 'which', 'places', 'ask', 'more', 'heard', 'found', 'build'];
export const REF_RE = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/;
export function countBody(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
  const keys = Object.keys(data).sort().join();
  const one = data.e === 'tool' ? ['t', COUNT_TOOLS] : data.e === 'left' ? ['s', COUNT_SCREENS] : null;
  if (one) return keys === 'b,e,' + one[0] && COUNT_BUCKETS.includes(data.b) && one[1].includes(data[one[0]]) ? { e: data.e, b: data.b, [one[0]]: data[one[0]] } : null;
  if (!(data.e === 'start' || COUNT_EVENTS.includes(data.e)) || !(COUNT_BUCKETS.includes(data.b) || (data.e === 'visit' && data.b === 'new'))) return null;
  if (data.e === 'visit') {
    if (keys !== 'b,e,r' || typeof data.r !== 'string') return null;
    if (data.r !== '' && (data.r.length > 80 || !REF_RE.test(data.r))) return null;
    return { e: 'visit', b: data.b, r: data.r };
  }
  const out = { e: data.e, b: data.b }, lists = { p: COUNT_PATHS, ...(data.e === 'built' && { k: COUNT_KINDS }), ...(data.e === 'copied' && { w: COUNT_GOES }) };
  for (const key of Object.keys(data)) {
    if (key === 'e' || key === 'b') continue;
    if (!Object.hasOwn(lists, key) || !lists[key].includes(data[key])) return null;
    out[key] = data[key];
  }
  return out.e === 'start' && !out.p ? null : out;
}
/* Two capital letters from Cloudflare, or XX when it doesn't know (or says T1, Tor). */
export function countryOf(request) {
  const c = String((request && request.cf && request.cf.country) || '');
  return /^[A-Z]{2}$/.test(c) && c !== 'T1' ? c : 'XX';
}
/* One Analytics Engine data point: blob1 event, blob2 bucket, blob3 site, blob4 country, blob5 path, blob6 what wrote it,
   blob7 where it went, blob8 tool, blob9 Guide me screen. New ones go at the end and the order never changes: the rows already saved depend on it. */
export function countPoint(c, country) {
  if (c.e === 'visit') return { blobs: [c.e, c.b, c.r, country], indexes: [c.e] };
  const blobs = [c.e, c.b, '', '', c.p || '', c.k || '', c.w || '', c.t || '', c.s || ''];
  while (!blobs[blobs.length - 1]) blobs.pop();
  return { blobs, indexes: [c.e] };
}

/* ---- Pal's Pulse (AGT-252, 12/15) ---- */
export const DATASET = 'jumblepal_counts';
const DAY_MS = 86400000;
export const PULSE_SQL = {
  daily: `SELECT toStartOfInterval(timestamp, INTERVAL '1' DAY) AS day, blob1 AS e, SUM(_sample_interval) AS n FROM ${DATASET} WHERE timestamp > NOW() - INTERVAL '90' DAY GROUP BY day, e ORDER BY day`,
  buckets: `SELECT blob2 AS b, SUM(_sample_interval) AS n FROM ${DATASET} WHERE blob1 = 'built' AND timestamp > NOW() - INTERVAL '30' DAY GROUP BY b`,
  where: `SELECT toStartOfInterval(timestamp, INTERVAL '1' DAY) AS day, blob3 AS r, blob4 AS c, SUM(_sample_interval) AS n FROM ${DATASET} WHERE blob1 = 'visit' AND timestamp > NOW() - INTERVAL '30' DAY GROUP BY day, r, c`,
  paths: `SELECT toStartOfInterval(timestamp, INTERVAL '1' DAY) AS day, blob1 AS e, blob5 AS p, SUM(_sample_interval) AS n FROM ${DATASET} WHERE blob1 != 'visit' AND blob5 != '' AND timestamp > NOW() - INTERVAL '90' DAY GROUP BY day, e, p`,
  how: `SELECT toStartOfInterval(timestamp, INTERVAL '1' DAY) AS day, blob6 AS k, blob7 AS w, SUM(_sample_interval) AS n FROM ${DATASET} WHERE (blob6 != '' OR blob7 != '') AND timestamp > NOW() - INTERVAL '90' DAY GROUP BY day, k, w`,
  use: `SELECT toStartOfInterval(timestamp, INTERVAL '1' DAY) AS day, blob8 AS t, blob9 AS s, SUM(_sample_interval) AS n FROM ${DATASET} WHERE (blob8 != '' OR blob9 != '') AND timestamp > NOW() - INTERVAL '90' DAY GROUP BY day, t, s`,
  fresh: `SELECT blob2 AS v, SUM(_sample_interval) AS n FROM ${DATASET} WHERE blob1 = 'visit' AND timestamp > NOW() - INTERVAL '30' DAY GROUP BY v`
};
const dayKey = (v) => String(v || '').slice(0, 10);
function top(map, n = 8) { return [...map].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, n); }
/* SQL rows -> the page's numbers: 90 days of visit/built/copied (UTC days, oldest first, zeros
   filled in), the return buckets for the last 30 days, and the top sites and countries for 7
   and 30 days. Plain function, so the tests can check it without Cloudflare. */
export function pathFold(rows, now = Date.now()) {
  const today = Math.floor(now / DAY_MS) * DAY_MS, from = (n) => new Date(today - (n - 1) * DAY_MS).toISOString().slice(0, 10);
  const add = (since) => {
    const out = Object.fromEntries(COUNT_PATHS.map((p) => [p, { start: 0, built: 0, copied: 0 }]));
    for (const r of rows) if (out[r.p] && r.e in out[r.p] && dayKey(r.day) >= since) out[r.p][r.e] += Number(r.n) || 0;
    return out;
  };
  return { d30: add(from(30)), d90: add(from(90)) };
}
/* Labels counted for 30 and 90 days: lists is { name: [column, the labels it can hold] }, and anything else is left out. */
function labelFold(rows, lists, now) {
  const today = Math.floor(now / DAY_MS) * DAY_MS, from = (n) => new Date(today - (n - 1) * DAY_MS).toISOString().slice(0, 10);
  const add = (since) => Object.fromEntries(Object.entries(lists).map(([name, [col, labels]]) => {
    const out = Object.fromEntries(labels.map((x) => [x, 0]));
    for (const r of rows) if (dayKey(r.day) >= since && labels.includes(r[col])) out[r[col]] += Number(r.n) || 0;
    return [name, out];
  }));
  return { d30: add(from(30)), d90: add(from(90)) };
}
/* What wrote each prompt and where it went first (Key wall and Where prompts go). */
export const howFold = (rows, now = Date.now()) => labelFold(rows, { kinds: ['k', COUNT_KINDS], goes: ['w', COUNT_GOES] }, now);
/* Tools used, and the last Guide me screen before leaving. */
export const useFold = (rows, now = Date.now()) => labelFold(rows, { tools: ['t', COUNT_TOOLS], screens: ['s', COUNT_SCREENS] }, now);
/* The new visits line: visits from people who haven't built yet, out of all visits, 30 days. */
export function freshFold(rows) {
  const n = (l) => l.reduce((s, r) => s + (Number(r.n) || 0), 0);
  return { fresh: n(rows.filter((r) => r.v === 'new')), all: n(rows) };
}
export function pulseFold({ daily = [], buckets = [], where = [] } = {}, now = Date.now()) {
  const days = [];
  const today = Math.floor(now / DAY_MS) * DAY_MS;
  const at = new Map();
  for (let i = 89; i >= 0; i--) { const d = new Date(today - i * DAY_MS).toISOString().slice(0, 10); const row = { d, visit: 0, built: 0, copied: 0 }; days.push(row); at.set(d, row); }
  for (const r of daily) { const row = at.get(dayKey(r.day)); if (row && COUNT_EVENTS.includes(r.e)) row[r.e] += Number(r.n) || 0; }
  const b = { w1: 0, 'w2-4': 0, 'm2+': 0 };
  for (const r of buckets) if (r.b in b) b[r.b] += Number(r.n) || 0;
  const week = new Date(today - 6 * DAY_MS).toISOString().slice(0, 10);
  const s7 = new Map(), s30 = new Map(), c7 = new Map(), c30 = new Map();
  const add = (m, k, n) => m.set(k, (m.get(k) || 0) + n);
  for (const r of where) {
    const n = Number(r.n) || 0, site = String(r.r || ''), cc = /^[A-Z]{2}$/.test(String(r.c || '')) ? r.c : 'XX';
    add(s30, site, n); add(c30, cc, n);
    if (dayKey(r.day) >= week) { add(s7, site, n); add(c7, cc, n); }
  }
  return { days, buckets: b, sites: { d7: top(s7), d30: top(s30) }, countries: { d7: top(c7), d30: top(c30) } };
}
async function aeSql(env, query) {
  const r = await fetch('https://api.cloudflare.com/client/v4/accounts/' + env.CF_ACCOUNT_ID + '/analytics_engine/sql', {
    method: 'POST', headers: { 'Authorization': 'Bearer ' + env.CF_STATS_TOKEN }, body: query
  });
  if (!r.ok) throw new Error('sql ' + r.status);
  const j = await r.json();
  return Array.isArray(j && j.data) ? j.data : [];
}

/* Health history: one row per 15-minute check, kept 30 days. Same SQLite shape as the mailbox. */
export const HEALTH_KEEP_MS = 30 * DAY_MS;
export function pulsebox(sql) {
  sql.exec('CREATE TABLE IF NOT EXISTS checks (at INTEGER PRIMARY KEY, json TEXT NOT NULL)');
  return {
    add(row, now = Date.now()) {
      sql.exec('DELETE FROM checks WHERE at < ?', now - HEALTH_KEEP_MS);
      sql.exec('INSERT OR REPLACE INTO checks (at, json) VALUES (?, ?)', row.at, JSON.stringify(row));
      return { added: true };
    },
    recent(now = Date.now(), ms = 7 * DAY_MS) {
      return sql.exec('SELECT json FROM checks WHERE at >= ? ORDER BY at', now - ms).toArray().map((r) => JSON.parse(r.json));
    }
  };
}
export class PulseBox {
  constructor(ctx) { this.box = pulsebox(ctx.storage.sql); }
  async fetch(request) {
    const { op, row } = await request.json();
    const out = op === 'add' ? this.box.add(row) : op === 'recent' ? { checks: this.box.recent() } : null;
    return new Response(JSON.stringify(out), { status: out ? 200 : 400, headers: { 'Content-Type': 'application/json' } });
  }
}
async function toPulse(env, payload) {
  const stub = env.PULSE.get(env.PULSE.idFromName('pulse'));
  const r = await stub.fetch('https://pulse/', { method: 'POST', body: JSON.stringify(payload) });
  return r.ok ? r.json() : null;
}

/* What each check looks at. Live's releases.json doubles as its version (its top entry is live). */
export const HEALTH_TARGETS = { live: 'https://jumblepal.com/releases.json', staging: 'https://staging.jumblepal.com/version.json' };
async function ping(url, ms = 10000) {
  const t0 = Date.now();
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(url + '?pulse=' + t0, { signal: ctl.signal, headers: { 'User-Agent': 'jumblepal-pulse' }, cf: { cacheTtl: 0 } });
    const text = await r.text();
    return { ok: r.ok, code: r.status, ms: Date.now() - t0, text };
  } catch (e) { return { ok: false, code: 0, ms: Date.now() - t0, text: '' }; }
  finally { clearTimeout(timer); }
}
/* One health check: live, staging, and the Worker (it ran; plus whether its stats key answers). */
export async function healthCheck(env, now = Date.now()) {
  const [live, stg] = await Promise.all([ping(HEALTH_TARGETS.live), ping(HEALTH_TARGETS.staging)]);
  let ver = '';
  try { const v = JSON.parse(live.text).releases[0].version; if (/^\d+\.\d+\.\d+$/.test(v)) ver = v; } catch (e) {}
  let sql = 'nokey';
  if (env.CF_STATS_TOKEN && env.CF_ACCOUNT_ID) { try { await aeSql(env, `SELECT SUM(_sample_interval) AS n FROM ${DATASET} WHERE timestamp > NOW() - INTERVAL '1' HOUR`); sql = 'ok'; } catch (e) { sql = 'fail'; } }
  return { at: now, live: { ok: live.ok, code: live.code, ms: live.ms }, staging: { ok: stg.ok, code: stg.code, ms: stg.ms }, worker: { ok: true, sql }, ver };
}
/* Health rows -> uptime per target for 24 hours and 7 days, the last 96 checks (a day) as a strip,
   the last check, and the live version. late: no check for 40 minutes (the cron stopped). */
export function healthSummary(rows = [], now = Date.now()) {
  const out = { last: rows.length ? rows[rows.length - 1].at : 0, late: !rows.length || now - rows[rows.length - 1].at > 40 * 60000, ver: '', targets: {} };
  for (let i = rows.length - 1; i >= 0; i--) if (rows[i].ver) { out.ver = rows[i].ver; break; }
  for (const k of ['live', 'staging', 'worker']) {
    const ok = (r) => !!(r[k] && r[k].ok);
    const d1 = rows.filter((r) => now - r.at <= DAY_MS), d7 = rows.filter((r) => now - r.at <= 7 * DAY_MS);
    const pct = (l) => l.length ? Math.round(1000 * l.filter(ok).length / l.length) / 10 : null;
    const lastRow = rows[rows.length - 1];
    out.targets[k] = { up: lastRow ? ok(lastRow) : null, ms: lastRow && lastRow[k] ? lastRow[k].ms || 0 : 0, up24: pct(d1), up7: pct(d7), strip: d1.slice(-96).map((r) => ok(r) ? 1 : 0) };
  }
  out.sql = rows.length ? (rows[rows.length - 1].worker || {}).sql || '' : '';
  return out;
}

/* About 5 minutes, in this Worker copy's memory (and Cloudflare's cache when there is one). */
export const STATS_CACHE_MS = 5 * 60000;
let statsMemo = null;
export function _clearStatsCache() { statsMemo = null; }
async function pulseStats(env, now = Date.now()) {
  if (statsMemo && now - statsMemo.at < STATS_CACHE_MS) return statsMemo.body;
  const [daily, buckets, where] = await Promise.all([aeSql(env, PULSE_SQL.daily), aeSql(env, PULSE_SQL.buckets), aeSql(env, PULSE_SQL.where)]);
  /* Each on its own, so a problem in one never takes the rest of the page down */
  const own = (query, fold) => aeSql(env, query).then((rows) => fold(rows, now)).catch(() => null);
  const [paths, how, use, fresh] = await Promise.all([own(PULSE_SQL.paths, pathFold), own(PULSE_SQL.how, howFold), own(PULSE_SQL.use, useFold), own(PULSE_SQL.fresh, freshFold)]);
  let checks = [];
  try { if (env.PULSE) checks = ((await toPulse(env, { op: 'recent' })) || {}).checks || []; } catch (e) {}
  const body = { ok: true, at: now, ...pulseFold({ daily, buckets, where }, now), paths, how, use, fresh, health: healthSummary(checks, now) };
  statsMemo = { at: now, body };
  return body;
}

/* Idea sends (v2.1.109). The app sends { from, ideas: [...] }; only these fields survive,
   each checked, and anything else is dropped. Returns { from, ideas } or null. */
export const IDEA_KINDS = ['bug', 'idea', 'faster'];
export const IDEA_SOONS = ['now', 'soon', 'someday'];
export const MAX_IDEAS = 20;
const IDEA_ID = /^[a-z0-9]{6,20}$/;
const ideaLabel = (v, max) => {
  const s = String(v == null ? '' : v).replace(/[\u0000-\u001F\u007F<>]/g, ' ').replace(/\s+/g, ' ').trim();
  return s.length <= max ? s : '';
};
export function ideaBatch(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data) || !Array.isArray(data.ideas)) return null;
  if (!data.ideas.length || data.ideas.length > MAX_IDEAS) return null;
  const from = ideaLabel(String(data.from == null ? '' : data.from).replace(/·/g, ' '), 30);
  const ideas = [];
  for (const i of data.ideas) {
    if (!i || typeof i !== 'object' || Array.isArray(i)) return null;
    if (!IDEA_ID.test(String(i.id || ''))) return null;
    const text = String(i.text || '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000B-\u001F\u007F]/g, '').trim();
    if (!text || text.length > 1000) return null;
    if (ideas.some((x) => x.id === i.id)) continue;
    ideas.push({
      id: i.id,
      kind: IDEA_KINDS.includes(i.kind) ? i.kind : 'idea',
      soon: IDEA_SOONS.includes(i.soon) ? i.soon : 'soon',
      where: ideaLabel(i.where, 40) || 'Other',
      topicLabel: ideaLabel(i.topicLabel, 60),
      date: /^\d{4}-\d{2}-\d{2}$/.test(String(i.date || '')) ? i.date : '',
      version: /^\d+\.\d+\.\d+$/.test(String(i.version || '')) ? i.version : '',
      text,
      trail: Array.isArray(i.trail) ? i.trail.slice(0, 5).map((t) => ideaLabel(t, 40)).filter(Boolean) : []
    });
  }
  return { from, ideas };
}

/* The mailbox itself, on top of a SQLite handle shaped like Durable Object storage
   (sql.exec(query, ...binds) returning rows with toArray()). Kept apart from the class so
   the tests can run it on Node's own SQLite. */
export const INBOX_MAX = 500;            // ideas waiting at once; past it, sends are refused
export const INBOX_KEEP_MS = 90 * 86400000;
export function inbox(sql) {
  sql.exec('CREATE TABLE IF NOT EXISTS ideas (id TEXT PRIMARY KEY, got INTEGER NOT NULL, json TEXT NOT NULL)');
  return {
    put(from, list, now = Date.now()) {
      sql.exec('DELETE FROM ideas WHERE got < ?', now - INBOX_KEEP_MS);
      const waiting = sql.exec('SELECT COUNT(*) AS n FROM ideas').toArray()[0].n;
      if (waiting + list.length > INBOX_MAX) return { full: true };
      let added = 0, same = 0;
      for (const i of list) {
        if (sql.exec('SELECT id FROM ideas WHERE id = ?', i.id).toArray().length) { same++; continue; }
        sql.exec('INSERT INTO ideas (id, got, json) VALUES (?, ?, ?)', i.id, now, JSON.stringify({ ...i, from, got: new Date(now).toISOString().slice(0, 10) }));
        added++;
      }
      return { added, same };
    },
    list(now = Date.now()) {
      sql.exec('DELETE FROM ideas WHERE got < ?', now - INBOX_KEEP_MS);
      return sql.exec('SELECT json FROM ideas ORDER BY got, id LIMIT 200').toArray().map((r) => JSON.parse(r.json));
    },
    take(ids) {
      let n = 0;
      for (const id of ids) if (IDEA_ID.test(String(id || ''))) { sql.exec('DELETE FROM ideas WHERE id = ?', id); n++; }
      return { taken: n };
    }
  };
}

/* The Durable Object (the IDEAS binding). One instance, "inbox", holds every waiting idea.
   It only answers this Worker: Durable Objects have no web address of their own. */
export class IdeaBox {
  constructor(ctx) { this.box = inbox(ctx.storage.sql); }
  async fetch(request) {
    const { op, from, ideas, ids } = await request.json();
    const out = op === 'put' ? this.box.put(from, ideas) : op === 'list' ? { ideas: this.box.list() } : op === 'take' ? this.box.take(ids || []) : null;
    return new Response(JSON.stringify(out), { status: out ? 200 : 400, headers: { 'Content-Type': 'application/json' } });
  }
}
async function toInbox(env, payload) {
  const stub = env.IDEAS.get(env.IDEAS.idFromName('inbox'));
  const r = await stub.fetch('https://inbox/', { method: 'POST', body: JSON.stringify(payload) });
  return r.ok ? r.json() : null;
}

/* Move to another device (v2.1.118). A drop id is 16 random bytes and a locked copy is
   base64url, nothing else. The box holds locked bytes only; it can't read them and doesn't try. */
export const MOVE_ID = /^[A-Za-z0-9_-]{22}$/;
export const MOVE_MAX_BLOB = 120000;     // characters of base64url, about 90 KB locked; real drops are compressed and far smaller
export const MOVE_KEEP_MS = 10 * 60000;  // not picked up in 10 minutes: deleted
export const MOVE_MAX_WAITING = 2000;    // drops waiting at once; past it, drops are refused
const MAX_MOVE_REQUEST = MOVE_MAX_BLOB + 200;
export function moveBody(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
  if (!MOVE_ID.test(String(data.id || ''))) return null;
  if (data.op === 'take') return Object.keys(data).length === 2 ? { op: 'take', id: data.id } : null;
  if (data.op !== 'put' || Object.keys(data).length !== 3) return null;
  const blob = data.blob;
  if (typeof blob !== 'string' || blob.length < 24 || blob.length > MOVE_MAX_BLOB || !/^[A-Za-z0-9_-]+$/.test(blob)) return null;
  return { op: 'put', id: data.id, blob };
}
export function movebox(sql) {
  sql.exec('CREATE TABLE IF NOT EXISTS moves (id TEXT PRIMARY KEY, put INTEGER NOT NULL, blob TEXT NOT NULL)');
  const sweep = (now) => sql.exec('DELETE FROM moves WHERE put < ?', now - MOVE_KEEP_MS);
  return {
    /* One drop per id: a second drop on the same id is refused, never overwrites. */
    put(id, blob, now = Date.now()) {
      sweep(now);
      if (sql.exec('SELECT id FROM moves WHERE id = ?', id).toArray().length) return { taken: true };
      if (sql.exec('SELECT COUNT(*) AS n FROM moves').toArray()[0].n >= MOVE_MAX_WAITING) return { full: true };
      sql.exec('INSERT INTO moves (id, put, blob) VALUES (?, ?, ?)', id, now, blob);
      return { put: true };
    },
    /* Handed out once, then gone. */
    take(id, now = Date.now()) {
      sweep(now);
      const row = sql.exec('SELECT blob FROM moves WHERE id = ?', id).toArray()[0];
      if (!row) return { waiting: true };
      sql.exec('DELETE FROM moves WHERE id = ?', id);
      return { blob: row.blob };
    }
  };
}
export class MoveBox {
  constructor(ctx) { this.box = movebox(ctx.storage.sql); }
  async fetch(request) {
    const { op, id, blob } = await request.json();
    const out = op === 'put' ? this.box.put(id, blob) : op === 'take' ? this.box.take(id) : null;
    return new Response(JSON.stringify(out), { status: out ? 200 : 400, headers: { 'Content-Type': 'application/json' } });
  }
}
async function toMoves(env, payload) {
  const stub = env.MOVES.get(env.MOVES.idFromName('moves'));
  const r = await stub.fetch('https://moves/', { method: 'POST', body: JSON.stringify(payload) });
  return r.ok ? r.json() : null;
}

/* Same length, every character checked, so a wrong pass takes the same time however close it is. */
export function samePass(a, b) {
  a = String(a || ''); b = String(b || '');
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function github(env, path, payload) {
  return fetch('https://api.github.com/repos/' + REPO + path, {
    method: 'POST',
    headers: {
      'Authorization': 'Bearer ' + env.GITHUB_TOKEN,
      'Accept': 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'speak-to-prompt-report-relay',
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(payload)
  });
}

/* Reads the body with a hard size cap, whatever Content-Length claims. */
async function readCapped(request, cap = MAX_REQUEST) {
  const said = Number(request.headers.get('Content-Length') || 0);
  if (said > cap) return null;
  const text = await request.text();
  if (text.length > cap) return null;
  try { return JSON.parse(text); } catch (e) { return undefined; }
}

export default {
  /* Health (Pal's Pulse): the Cron Trigger in wrangler.toml, every 15 minutes. */
  async scheduled(event, env, ctx) {
    const row = await healthCheck(env, Date.now());
    if (env.PULSE) { try { await toPulse(env, { op: 'add', row }); } catch (e) {} }
  },
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || '';
    const allowed = originAllowed(origin) ? origin : '';

    if (request.method === 'OPTIONS') {
      return allowed ? new Response(null, { status: 204, headers: cors(allowed) }) : new Response(null, { status: 403 });
    }
    const path0 = new URL(request.url).pathname.replace(/\/+$/, '');

    /* GET /stats: Pal's Pulse (AGT-252, 12/15). Owner only: the run log pass in the
       Authorization header. Totals only, never a single visit. */
    if (request.method === 'GET' && path0 === '/stats') {
      if (!allowed) return reply(403, NOPE, '');
      const sip = request.headers.get('CF-Connecting-IP') || 'unknown';
      if (await edgeBusy(env, 'stats', sip) || tooMany('stats:' + sip, Date.now(), STATS_PER_HOUR)) return reply(429, BUSY, allowed);
      const pass = (/^Bearer (.+)$/.exec(request.headers.get('Authorization') || '') || [])[1];
      if (!samePass(pass, env.RUN_TOKEN)) return reply(403, NOPE, allowed);
      if (!env.CF_STATS_TOKEN || !env.CF_ACCOUNT_ID) return reply(503, { ok: false, error: 'nokey' }, allowed);
      try { return reply(200, await pulseStats(env), allowed); } catch (e) { return reply(502, { ok: false, error: 'sql' }, allowed); }
    }

    if (request.method !== 'POST') return reply(405, NOPE, allowed);
    if (!allowed) return reply(403, NOPE, '');
    if (!/^application\/json\b/i.test(request.headers.get('Content-Type') || '')) return reply(415, BAD, allowed);
    const path = path0;

    /* POST /count: anonymous usage counts from everyone (AGT-252). Needs no GitHub key
       and no run log pass. One Workers Analytics Engine data point with the two labels
       only; the IP is used for the hourly limit in memory and never stored. */
    if (path === '/count') {
      const c = countBody(await readCapped(request));
      if (!c) return reply(400, BAD, allowed);
      const cip = request.headers.get('CF-Connecting-IP') || 'unknown';
      if (await edgeBusy(env, 'count', cip) || tooMany('count:' + cip, Date.now(), COUNTS_PER_HOUR)) return reply(429, BUSY, allowed);
      try { if (env.COUNTS) env.COUNTS.writeDataPoint(countPoint(c, countryOf(request))); } catch (e) {}
      return reply(202, { ok: true }, allowed);
    }

    /* POST /idea: Send to JumblePal from the 💡 Ideas jar (v2.1.109). Private: into the IdeaBox
       mailbox, never GitHub. No pass needed; the hourly limit is by IP, kept in memory only. */
    if (path === '/idea') {
      const data = await readCapped(request, MAX_IDEA_REQUEST);
      if (data === null) return reply(413, BAD, allowed);
      const batch = ideaBatch(data);
      if (!batch) return reply(400, BAD, allowed);
      if (!env.IDEAS) return reply(503, DOWN, allowed);
      const iip = request.headers.get('CF-Connecting-IP') || 'unknown';
      if (await edgeBusy(env, 'idea', iip) || tooMany('idea:' + iip, Date.now(), IDEAS_PER_HOUR)) return reply(429, BUSY, allowed);
      let r = null;
      try { r = await toInbox(env, { op: 'put', ...batch }); } catch (e) {}
      if (!r || r.full) return reply(503, DOWN, allowed);
      return reply(201, { ok: true, added: r.added, same: r.same }, allowed);
    }

    /* POST /move: Move to another device (v2.1.118). Locked bytes in, locked bytes out, once. */
    if (path === '/move') {
      const data = await readCapped(request, MAX_MOVE_REQUEST);
      if (data === null) return reply(413, BAD, allowed);
      const m = moveBody(data);
      if (!m) return reply(400, BAD, allowed);
      if (!env.MOVES) return reply(503, DOWN, allowed);
      const mip = request.headers.get('CF-Connecting-IP') || 'unknown';
      if (await edgeBusy(env, 'move', mip) || tooMany('move:' + mip, Date.now(), MOVES_PER_HOUR)) return reply(429, BUSY, allowed);
      if (m.op === 'put' && tooMany('moveput:' + mip, Date.now(), MOVE_PUTS_PER_HOUR)) return reply(429, BUSY, allowed);
      let r = null;
      try { r = await toMoves(env, m); } catch (e) {}
      if (!r || r.full) return reply(503, DOWN, allowed);
      if (r.taken) return reply(409, BAD, allowed);
      return reply(m.op === 'put' ? 201 : 200, { ok: true, ...r }, allowed);
    }

    /* POST /ideas: the owner's mailbox (v2.1.109). The run log pass opens it. */
    if (path === '/ideas') {
      const bip = request.headers.get('CF-Connecting-IP') || 'unknown';
      if (await edgeBusy(env, 'inbox', bip) || tooMany('inbox:' + bip, Date.now(), INBOX_PER_HOUR)) return reply(429, BUSY, allowed);
      const data = await readCapped(request);
      if (!data || typeof data !== 'object') return reply(400, BAD, allowed);
      if (!samePass(data.pass, env.RUN_TOKEN)) return reply(403, NOPE, allowed);
      if (!env.IDEAS) return reply(503, DOWN, allowed);
      if (data.op !== 'list' && !(data.op === 'take' && Array.isArray(data.ids) && data.ids.length <= 200)) return reply(400, BAD, allowed);
      let r = null;
      try { r = await toInbox(env, data.op === 'list' ? { op: 'list' } : { op: 'take', ids: data.ids }); } catch (e) {}
      if (!r) return reply(503, DOWN, allowed);
      return reply(200, { ok: true, ...r }, allowed);
    }

    if (!env.GITHUB_TOKEN) return reply(503, DOWN, allowed);

    const data = await readCapped(request);
    if (data === null) return reply(413, BAD, allowed);
    if (data === undefined || !data || typeof data !== 'object') return reply(400, BAD, allowed);
    const ip = request.headers.get('CF-Connecting-IP') || 'unknown';

    if (path === '/run') {
      if (!samePass(data.pass, env.RUN_TOKEN)) return reply(403, NOPE, allowed);   /* dev-only: the run log pass (AGT-251) */
      const body = runComment(data.run);
      if (!body || body.length > 4000) return reply(400, BAD, allowed);
      if (await edgeBusy(env, 'run', ip) || tooMany('run:' + ip, Date.now(), RUNS_PER_HOUR)) return reply(429, BUSY, allowed);
      const gh = await github(env, '/issues/' + RUN_LOG_ISSUE + '/comments', { body });
      if (!gh.ok) return reply(502, DOWN, allowed);
      return reply(201, { ok: true }, allowed);
    }
    const title = clean(data.title, MAX_TITLE);
    const body = clean(data.body, MAX_BODY);
    if (!title.startsWith('Report:') || !(body.startsWith('Speak to Prompt report') || body.startsWith('JumblePal report'))) return reply(400, BAD, allowed);

    if (await edgeBusy(env, 'report', ip) || tooMany(ip, Date.now())) return reply(429, BUSY, allowed);

    /* Which address took it (api.jumblepal.com; the old workers.dev address is off since v2.1.95), so every
       report shows whether the custom domain answered, with Cloudflare Logs left off. */
    const via = clean(new URL(request.url).hostname, 80);
    const gh = await github(env, '/issues', { title, body: body + '\n\n_Sent from the app\'s Something went wrong? button, via ' + via + '._', labels: ['report'] });
    if (!gh.ok) return reply(502, DOWN, allowed);
    const issue = await gh.json();
    return reply(201, { ok: true, number: issue.number }, allowed);
  }
};
