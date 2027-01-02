/* Dev tools off the live site (AGT-251): build exactly what the deploy builds for live (no
   APP_CHANNEL, no DEV_TOOLS) into a temp folder and search every file for dev tools code.
   Then build staging the same way and make sure the dev tools are still there. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const vite = path.join(root, 'node_modules', 'vite', 'bin', 'vite.js');

function build(env) {
  const out = mkdtempSync(path.join(tmpdir(), 'stp-build-'));
  const clean = { ...process.env };
  delete clean.APP_CHANNEL; delete clean.DEV_TOOLS; delete clean.GITHUB_SHA;
  execFileSync(process.execPath, [vite, 'build', '--outDir', out, '--logLevel', 'error'], { cwd: root, env: { ...clean, ...env }, stdio: 'pipe' });
  const files = [];
  const walk = (d) => { for (const f of readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isDirectory()) walk(p); else if (/\.(js|html|css)$/.test(f.name)) files.push(p); } };
  walk(out);
  const text = files.map((f) => readFileSync(f, 'utf8')).join('\n');
  /* What a first visit has to download before the app can start (AGT-149): the main script and every script it pulls in by name. */
  const first = new Map(), add = (f) => { if (first.has(f)) return; const b = readFileSync(path.join(out, 'assets', f)); first.set(f, gzipSync(b, { level: 9 }).length); for (const m of b.toString().matchAll(/(?:from|import)\s*["'`]\.\/([\w.-]+\.js)["'`]/g)) add(m[1]); };
  add(/assets\/(index-[^"]+\.js)/.exec(readFileSync(path.join(out, 'index.html'), 'utf8'))[1]);
  const html = readFileSync(path.join(out, 'index.html'), 'utf8');
  rmSync(out, { recursive: true, force: true });
  return { text, html, first, names: files.map((f) => path.basename(f)) };
}

/* Words only dev tools use: their switches, the benches, the Test lab, the Mic log, the grader tools. */
const DEV_MARKERS = ['Show my dev tools', 'Show run stats and daily usage', 'Run grader bench', 'Flow bench', 'Bench builder', 'STP Bench Runner',
  'bench.json', 'flowbench.json', 'benchbuild.json', 'Copy for grader check', 'Copy full result', 'Grader on this device', 'Paste draft link',
  'Mic log', 'Paste for Improve this app', 'Improve this app', 'Write with', 'Run log pass', 'stp-run-pass', '#benchback', 'lowgrade', 'writefail',
  /* Move my staging data (v2.1.116): staging only, never on live */
  'Move my staging data', 'JPMOVE1', 'staging.jumblepal.com',
  /* Pal's Pulse (AGT-252, 12/15): the stats page is staging only */
  "Pal's Pulse", 'stp-pulse-seen', "Taking Pal's pulse",
  /* 12/16: the staging bar and 👀 View as (AGT-292) are staging only too */
  'stageBar', 'Tap to go back to Dev', 'what a normal user sees', 'viewas-user', 'stp-viewas',
  /* AGT-302: the Link lab */
  'Link lab', 'googlegemini:',
  /* AGT-303: Car mode's Voice Memos row */
  'Car%20Memo', 'carMemo', 'Got your transcript copied'];

/* AGT-149: the first load on live was 318.7 KB zipped at v2.1.214 and 291 KB after the trim. If this fails, load the new screen when it's
   first opened (app/LazyPart.svelte) before raising the number.
   Kevin 1/1/2027: 350 for now, so new features have room. Close to it, ask him: trim, or go up another 50. */
const FIRST_LOAD_KB = 350;

test('the live build carries no dev tools code', () => {
  const live = build({});
  const kb = [...live.first.values()].reduce((a, b) => a + b, 0) / 1000;
  assert.ok(kb > 100 && kb <= FIRST_LOAD_KB, `the first load is ${kb.toFixed(1)} KB zipped, the limit is ${FIRST_LOAD_KB}: ` + [...live.first].map(([f, n]) => f + ' ' + n).join(', '));
  assert.ok(live.html.indexOf('rel="stylesheet"') > live.html.indexOf('id="app"'), 'the style sheet comes after the first paint (AGT-149)');
  const found = DEV_MARKERS.filter((m) => live.text.includes(m));
  assert.deepEqual(found, [], 'dev tools code in the live build: ' + found.join(', '));
  assert.ok(!live.names.some((n) => /^(TestLab|MicLog|LinkLab|Pulse|StageBar)-/.test(n)), 'no Test lab, Mic log, Pulse, or staging bar files in live: ' + live.names.join(', '));
  assert.ok(live.text.includes('What you keep in Your style, Tailored to you or Pocket') && live.text.includes('Tailor prompts to me'), 'Tailored to you is for everyone: its switch and privacy line are in the live build (v2.1.96)');
  assert.ok(live.text.includes('How it talks to me') && live.text.includes('Straight to the point'), 'Your style is for everyone (#125 Build 2)');
  assert.ok(live.text.includes('https://ko-fi.com/jumblepal') && !live.text.includes('tip.test'), 'the live build carries the Ko-fi tip link from .env (v2.1.100)');
  assert.ok(!live.text.includes('workers.dev'), 'the live build never names the old workers.dev report address (v2.1.95)');
});

test('AGT-159 slice 3: Write cards about this is on by default, live and staging, and a saved off sends nothing', async () => {
  const { chromium } = await import('playwright'), { createServer } = await import('node:http');
  const pw = '/opt/pw-browsers', shell = existsSync(pw) && readdirSync(pw).filter((d) => d.startsWith('chromium_headless_shell')).flatMap((d) => [`${pw}/${d}/chrome-linux/headless_shell`, `${pw}/${d}/chrome-headless-shell-linux64/chrome-headless-shell`]).find(existsSync);
  const browser = await chromium.launch(shell ? { executablePath: shell } : {});
  let server;
  try {
    for (const [env, on] of [[{}, 'true'], [{ APP_CHANNEL: 'staging' }, 'true'], [{}, 'false']]) {
      const out = mkdtempSync(path.join(tmpdir(), 'stp-run-')), clean = { ...process.env }; delete clean.APP_CHANNEL; delete clean.DEV_TOOLS; delete clean.GITHUB_SHA;
      execFileSync(process.execPath, [vite, 'build', '--outDir', out, '--logLevel', 'error'], { cwd: root, env: { ...clean, ...env }, stdio: 'pipe' });
      const type = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
      server = createServer((q, r) => { const f = path.join(out, path.normalize(new URL(q.url, 'http://x').pathname)), file = f.endsWith(path.sep) ? f + 'index.html' : f; if (!existsSync(file)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': type[path.extname(file)] || 'application/octet-stream' }); r.end(readFileSync(file)); });
      await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
      const at = `http://127.0.0.1:${server.address().port}/`, ctx = await browser.newContext(), p = await ctx.newPage(), sent = []; p.setDefaultTimeout(15000);
      await p.route((u) => !u.href.startsWith(at), (r) => { sent.push(r.request().url()); return r.abort(); });
      await p.addInitScript((on) => { for (const k of ['', 'stg:']) { localStorage.setItem(k + 'stp-firstrun', '1'); localStorage.setItem(k + 'stp-gemini-key', 'FAKE'); if (on === 'false') localStorage.setItem(k + 'stp-play-ai', '0'); } }, on);
      await p.goto(at + '#play'); await p.waitForSelector('#duelAi');
      assert.equal(await p.getAttribute('#duelAi', 'aria-checked'), on, JSON.stringify(env) + ' default');
      await p.waitForTimeout(350);   /* past the double-tap guard */
      sent.length = 0; await p.click('#duelHand [data-moment]'); await p.waitForSelector('#duel[data-step=play]'); await p.waitForTimeout(300);
      assert.equal(sent.some((u) => /generativelanguage/.test(u)), on === 'true', JSON.stringify(env) + ': ' + sent.join());
      await ctx.close(); server.close(); rmSync(out, { recursive: true, force: true });
    }
  } finally { await browser.close(); server?.close(); }   /* a failure must not leave the run hanging */
});

test('the staging build keeps every dev tool', () => {
  const stg = build({ APP_CHANNEL: 'staging' });
  const missing = DEV_MARKERS.filter((m) => !stg.text.includes(m));
  assert.deepEqual(missing, [], 'missing from staging: ' + missing.join(', '));
  assert.ok(stg.names.some((n) => /^TestLab-/.test(n)), 'staging has the Test lab');
  assert.ok(stg.names.some((n) => /^Pulse-/.test(n)), "staging has Pal's Pulse");
  assert.ok(stg.text.includes('What you keep in Your style, Tailored to you or Pocket'), 'the staging privacy card still explains Tailored to you');
});
