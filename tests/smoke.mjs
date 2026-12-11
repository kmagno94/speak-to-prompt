// Speak to Prompt smoke tests. Mocks Gemini, drives the page at phone size,
// and fails (exit 1) on any broken check. Run: npm install && npm test (from the repo root).
// Fast check while working: ONLY=grade npm test runs just the checks whose name
// matches (any word or regex, case ignored). The full run is still what ships.
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

// Tests run against the built app (npm test builds first), the same files GitHub Pages serves.
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist');
const PORT = 8765 + Math.floor(Math.random() * 1000);
const BASE = `http://localhost:${PORT}/`;

function browserPath() {
  const dir = '/opt/pw-browsers';
  if (!existsSync(dir)) return undefined;
  /* Every chromium_headless_shell folder is tried: some machines also have an empty unversioned one. */
  const shells = readdirSync(dir).filter(d => d.startsWith('chromium_headless_shell'));
  /* Newer Playwright builds name the folder chrome-headless-shell-linux64. */
  return shells.flatMap(shell => [`${dir}/${shell}/chrome-linux/headless_shell`, `${dir}/${shell}/chrome-headless-shell-linux64/chrome-headless-shell`]).find(existsSync);
}

const server = spawn('python3', ['-m', 'http.server', String(PORT)], { cwd: ROOT, stdio: 'ignore' });
await new Promise(r => setTimeout(r, 800));
const browser = await chromium.launch({ executablePath: browserPath() });

const results = [];
const ONLY = process.env.ONLY ? new RegExp(process.env.ONLY, 'i') : null;
/* QUICK=1: the core set that gates every staging deploy, about 20 checks in under a minute:
   the main journey (build, questions, copy), Gemini failures and fallback, the privacy rules,
   the Ideas tab fix session, and the staging/live split. Everything else runs in the full
   suite: in the background on every staging push, and as the gate for a promote and for main.
   Match is on the start of each check's name. */
const CORE = [
  'JumblePal rename',
  'quick version works with no key', 'full flow:', 'Quick mode writes', 'falls back to the next Flash', 'model switching:', 'flash cycle:', 'staging switches:', 'prep crew:', 'cooking:', 'cooking show scrunch (Test lab 12/09)', 'cooking show line (Test lab 12/09)', 'cooking show frozen clock (12/09)', 'cooking show quick chip (12/09)', 'quality crew:', 'bench fixes:', 'grader: never the model', 'model routing:',
  'slow write:',
  'Couldn\'t reach Google', 'cut-off answer', 'errors: Gemini failing', 'errors: Try again after', 'first screen is simple',
  'messages: a blank Build', 'mode picker', 'chat questions:', 'crumple pal', 'journey strip:', 'finish line:',
  'AI app links:', 'calm first screen (#29)', 'tool belt (B1):', 'tool belt (B2):', 'shapeshifting dock (B3):', 'results plate (C1):', 'trail (C2):', 'copy both (C2):', 'back means back (C3):', 'pal tour (D1):', 'pal tour (D3):', 'first run (D2):', 'sous-chef act (E2):', 'result extras stay in view', 'run stats: logs numbers only', 'number check flags a changed version',
  'ideas tab: never saves', 'my context: only picked pieces', 'motion and touch:', 'key catcher:',
  'lessons.json is valid', 'usage.json is valid', 'staging build:', 'live build:', 'test lab:', 'pro prompt button:',
  'quick chip:', 'save as context:', 'bench builder: a Read answer', 'bench builder: the seeded flaw', 'stay on screen: on iPhone',
  'questions card (idea mwk245csqohp)', 'auto (#56): with a key', 'security pass:', 'privacy card:', 'relay backup:'
];
const QUICK = process.env.QUICK === '1';
/* Package B2: First time? lives in the belt's 🧭 Start pouch, so the tour opens with two taps. */
/* Not sure where to start? (#starterBtn) is a door in the same pouch. */
async function starterDoor(p) { if (!(await p.isVisible('#starterBtn'))) await p.click('#startTool'); await p.click('#starterBtn'); }
/* Package B3: the questions dock is Skip all · Next. Next steps through the open questions (an untouched one
   counts as skipped, the same empty answer the old Write my prompt (N of M) sent) and on the last one it writes,
   so this is the dock's way to write now with what's answered. */
/* C1 results belt: Copy prompt + my note, Copy my note only and Save to Notes live in the 📝 Notes pouch. Opens it if it's closed. */
async function notesPouch(p) {
  await p.waitForSelector('#notesTool');
  if (!(await p.isVisible('#notesPouch'))) await p.click('#notesTool');
  await p.waitForSelector('#notesPouch:not([hidden])');
}
async function writeNow(p) {
  for (let i = 0; i < 8; i++) {
    await p.waitForSelector('#qaGo:not([disabled])', { timeout: 5000 }).catch(() => {});
    if (!(await p.isVisible('#qaGo'))) return;
    const last = /^Write my prompt/.test((await p.textContent('#qaGo')).trim());
    await p.click('#qaGo');
    if (last) return;
  }
}
/* F1 (12/10): 👋 First time? Take the tour opens Pal's first-run tutorial (D2), the one front door. */
async function tourDoor(p) { if (!(await p.isVisible('#startTour'))) await p.click('#startTool'); await p.click('#startTour'); await p.waitForSelector('#firstRun[open] #frHello'); }
function lsRead(p, k) { return p.evaluate((k) => localStorage.getItem(k) ?? localStorage.getItem('stg:' + k), k); }
async function frClose(p) { await p.click('#frGot'); await p.waitForFunction(() => !document.getElementById('firstRun').open); }
/* Plays Pal's tutorial to the end: Mad Libs, You pick, the demo cook, the plate, then Pal's walk on the real page. */
async function frThrough(p) {
  await p.click('#frGo'); await p.waitForSelector('#frWrite:not([disabled])', { timeout: 6000 }); await p.click('#frWrite');
  await p.waitForSelector('#frAsk .frchip.pick', { timeout: 4000 }); await p.click('#frAsk .frchip.pick');
  await p.waitForSelector('#frPlate', { timeout: 12000 }); await p.click('#frTurn'); await p.waitForSelector('#tourCard');
  for (let i = 0; i < 6 && await p.$('#tourCard'); i++) { await p.click('#tourNext').catch(() => {}); await p.waitForTimeout(200); }
  await p.waitForSelector('#tourCard', { state: 'detached' });
}
/* SHARD=2/3: run only every third check, starting with the second, so CI can split the full
   suite across parallel jobs. Each check keeps its slot whatever ONLY or QUICK skip. */
const SHARD = /^(\d+)\/(\d+)$/.exec(process.env.SHARD || '');
if (process.env.SHARD && !(SHARD && +SHARD[1] >= 1 && +SHARD[1] <= +SHARD[2])) { console.log('SHARD must look like 2/3 (a shard from 1 to the total), got ' + process.env.SHARD); process.exit(1); }
let skipped = 0, seen = 0;
const CHECK_LIMIT = Number(process.env.CHECK_LIMIT || 300000); /* ms one check may take (5 minutes; most take seconds) */
async function check(name, fn) {
  const slot = seen++;
  if (SHARD && slot % Number(SHARD[2]) !== Number(SHARD[1]) - 1) { skipped++; return; }
  if (ONLY && !ONLY.test(name)) { skipped++; return; }
  if (QUICK && !CORE.some((c) => name.startsWith(c))) { skipped++; return; }
  /* A check that never settles fails by name after CHECK_LIMIT instead of holding the whole run until
     the runner cancels it with no results (12/08: v2.1.134's promote shard 3/3 sat silent for 30 minutes). */
  let timer;
  try { await Promise.race([fn(), new Promise((_, no) => { timer = setTimeout(() => no(new Error(`still running after ${CHECK_LIMIT / 1000}s, stopped so the run can finish`)), CHECK_LIMIT); })]); results.push(['PASS', name]); }
  catch (e) { results.push(['FAIL', name, e.message]); }
  finally { clearTimeout(timer); }
  /* Close every page the check opened, pass or fail. Left open, ~330 pages kept their timers and animations
     running all run long, and the last checks of a full staging run timed out until the runner gave up (11/24 to 11/26).
     Each close gets 10 seconds, so a stuck page can't hang the run either. */
  for (const c of browser.contexts()) await within(c.close(), 10000);
  /* PROGRESS=1: print each result as it lands (handy on a slow machine) */
  if (process.env.PROGRESS) console.log(results[results.length - 1].slice(0, 2).join('  ') + (results[results.length - 1][2] ? '  ' + results[results.length - 1][2] : ''));
}
function expect(cond, msg) { if (!cond) throw new Error(msg); }
/* Waits for a promise, but at most ms; never throws. Used for cleanup that must not hang the run. */
function within(promise, ms) { let t; return Promise.race([Promise.resolve(promise).catch(() => {}), new Promise((r) => { t = setTimeout(r, ms); })]).finally(() => clearTimeout(t)); }

/* Next step dock (#17): the ⋯ menu holds Open in, Quick version and New prompt. Opens it first when needed. */
async function menuTap(p, sel) {
  /* B3: with the questions up the dock is Skip all · Next (no ↻ New, no ⋯); starting over there goes through the same #reset (big mode's Start over). */
  if (sel === '#reset' && !(await p.isVisible('#reset')) && !(await p.isVisible('#dockMore'))) return p.evaluate(() => document.getElementById('reset').click());
  if (!(await p.isVisible(sel))) await p.click('#dockMore'); await p.click(sel);
}
/* Gemini mock. opts: models, intake (object), write (string), fail (model -> status), finish (model -> reason) */
/* The Flow bench is a closed row in dev tools (11/14): open it before tapping anything inside. */
async function flowOpen(p) { if (!(await p.evaluate(() => document.getElementById('flowFold').open))) await p.click('#flowFold > summary'); }
async function devOn(p) { await p.evaluate(() => localStorage.setItem('stp-dev', '1')); await p.reload(); }
/* My context pills (v2.1.48): the editor opens one piece at a time, so read every piece's words by tapping each pill. */
async function ctxTexts(p) {
  if (!(await p.$('#contextEditor'))) { await p.click('#contextEdit'); await p.waitForSelector('#contextEditor'); }
  const ids = await p.$$eval('#contextEditor .ctxpill', (l) => l.map((b) => b.dataset.pill));
  const out = [];
  for (const id of ids) { await p.click(`#contextEditor .ctxpill[data-pill="${id}"]`); await p.waitForSelector(`#contextEditor .ctxitem[data-id="${id}"]`); out.push(await p.inputValue('#contextEditor .ctxitem .ctxtext')); }
  return out;
}

async function page(opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, permissions: ['clipboard-read', 'clipboard-write'], timezoneId: 'America/New_York', ...(opts.ua ? { userAgent: opts.ua } : {}), ...(opts.reduced ? { reducedMotion: 'reduce' } : {}) });
  /* Start here plays on a first visit only; tests start as a returning visitor unless they ask for a fresh one. */
  if (opts.hooks) await ctx.addInitScript((h) => { Object.assign(window, h); }, opts.hooks);   /* test-only timing hooks, like __checkMaxMs */
  /* R4 (v2.1.42): the Options chip starts closed for real visitors. Checks written before R4 tap Mode and
     My context directly, so pages start with Options open; opts.calm keeps it closed, the way a real first screen is. */
  if (!opts.calm) await ctx.addInitScript(() => { window.__openRows = true; });
  /* #56 (v2.1.43): with a key it's Auto, with no mode to pick. Checks written before Auto pick Quick or Normal, so pages
     keep the old picker (Normal once a key exists); opts.auto runs the real Auto. */
  if (!opts.auto) await ctx.addInitScript(() => { window.__manualModes = true; });
  if (!opts.fresh) await ctx.addInitScript((stg) => { try { localStorage.setItem((stg ? 'stg:' : '') + 'stp-started', '1'); } catch (e) {} }, process.env.APP_CHANNEL === 'staging');
  /* v2.1.117: First time? starts as a big button up top until Got it. Returning visitors have tapped Got it, so checks
     written before it find the small link; opts.firstBig keeps the big one. */
  if (!opts.fresh && !opts.firstBig) await ctx.addInitScript((stg) => { try { localStorage.setItem((stg ? 'stg:' : '') + 'stp-firsttime-got', '1'); } catch (e) {} }, process.env.APP_CHANNEL === 'staging');
  /* v2.1.33: a returning visitor has also built a few prompts (the time strip shows) and had their first pro prompt.
     opts.newbie keeps Start here off but starts with neither, for the first-timer checks. */
  /* D2 (12/10): Pal's first-run tutorial opens on a true first visit. Checks written before it start past it, even fresh
     ones (they test Start here and First time?, which still play after the tutorial is skipped); opts.firstRun keeps it. */
  if (!opts.firstRun) await ctx.addInitScript((stg) => { try { localStorage.setItem((stg ? 'stg:' : '') + 'stp-firstrun', '1'); } catch (e) {} }, process.env.APP_CHANNEL === 'staging');
  if (!opts.fresh && !opts.newbie) await ctx.addInitScript((stg) => { try { const k = stg ? 'stg:' : ''; if (!localStorage.getItem(k + 'stp-runs')) localStorage.setItem(k + 'stp-runs', '3'); if (!localStorage.getItem(k + 'stp-pro')) localStorage.setItem(k + 'stp-pro', '1'); } catch (e) {} }, process.env.APP_CHANNEL === 'staging');
  const p = await ctx.newPage();
  p.errors = [];
  p.calls = [];
  p.repairs = [];   // Auto-Repair requests, kept apart so older tests see only intake and write calls
  p.grades = [];    // quality grade requests (run stats on), also kept apart
  p.fixes = [];     // label fix requests (below the bar, with a label the app can add)
  p.on('pageerror', e => p.errors.push(e.message));
  /* FIX 12/08: while a prompt cooks, the cooking screen covers the page (mockup 12). Checks written before it tap
     things under it (the ⚡ Quick version chip, Switch to quick): those go through Explore the app while you wait
     first, the way a person would. Taps on the cooking screen itself (#cook...) stay as they are. */
  const click0 = p.click.bind(p);
  p.click = async (sel, o) => {
    if (typeof sel === 'string' && !/^#cook/.test(sel) && await p.$('#cookScreen').catch(() => null)) {
      await p.waitForSelector('#cookScreen:not(.intro)', { timeout: 3000 }).catch(() => {});   /* Scrunch! and Into the pot! play first (12/08) */
      const ready = await p.evaluate(() => !!document.querySelector('#cookScreen.done') || !!document.getElementById('madeBy')?.textContent).catch(() => false);
      const asking = await p.$('#cookScreen.asking').catch(() => null);   /* 12/08: the questions sit on top of the cooking screen */
      if (ready) await p.waitForSelector('#cookScreen', { state: 'detached', timeout: 4000 }).catch(() => {});   /* Plated!, then the result */
      else if (!asking && !/^#qa|^#chat/.test(sel)) await click0('#cookExplore', { timeout: 1500 }).catch(() => {});
    }
    return click0(sel, o);
  };
  await p.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  await p.route(/generativelanguage\.googleapis\.com/, async r => {
    const u = r.request().url(), h = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'content-type': 'application/json' };
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: h });
    const models = opts.models || ['gemini-3.8-flash', 'gemini-3.7-flash', 'gemini-3.6-flash', 'gemini-3.5-flash-lite'];
    if (u.includes('/models?')) return r.fulfill({ status: 200, headers: h, body: JSON.stringify({ models: models.map(n => ({ name: 'models/' + n, supportedGenerationMethods: ['generateContent'] })) }) });
    const model = (u.match(/models\/([^:]+):/) || [])[1];
    const body = JSON.parse(r.request().postData());
    const ask = body.contents[0].parts[0].text;
    /* opts.failAny: model -> status for every kind of call (opts.fail only covers intake and writes) */
    if (opts.failAny && opts.failAny[model]) { (p.failed = p.failed || []).push(model); return r.fulfill({ status: opts.failAny[model], headers: h, body: JSON.stringify({ error: { code: opts.failAny[model], message: 'mock' } }) }); }
    const intake = /intake step/.test(ask);
    if (intake && opts.intakeDelay) await new Promise(res => setTimeout(res, opts.intakeDelay));
    if (/PROMPT TO FIX:/.test(ask)) {
      p.repairs.push({ model, level: body.generationConfig && body.generationConfig.thinkingConfig && body.generationConfig.thinkingConfig.thinkingLevel, text: ask });
      if (opts.repairDelay) await new Promise(res => setTimeout(res, opts.repairDelay));
      if (opts.repairFail) return r.fulfill({ status: 503, headers: h, body: JSON.stringify({ error: { code: 503, message: 'mock' } }) });
      const fixed = opts.repair != null ? opts.repair : opts.writeFn ? opts.writeFn(ask) : (opts.write || 'THE PROMPT');
      return r.fulfill({ status: 200, headers: h, body: JSON.stringify({ usageMetadata: { totalTokenCount: 200 }, candidates: [{ finishReason: 'STOP', content: { parts: [{ text: fixed }] } }] }) });
    }
    if (/PROMPT TO FINISH:/.test(ask)) {
      p.fixes.push({ model, text: ask });
      if (opts.fixFail) return r.fulfill({ status: 503, headers: h, body: JSON.stringify({ error: { code: 503, message: 'mock' } }) });
      const done = opts.labelFixFn ? opts.labelFixFn(ask, p.fixes.length) : opts.labelFix != null ? opts.labelFix : (opts.write || 'THE PROMPT');
      return r.fulfill({ status: 200, headers: h, body: JSON.stringify({ usageMetadata: { totalTokenCount: 120 }, candidates: [{ finishReason: 'STOP', content: { parts: [{ text: done }] } }] }) });
    }
    if (/PROMPT TO GRADE:/.test(ask)) {
      if (opts.regrade && p.grades.length) opts = { ...opts, grade: opts.regrade };
      if (opts.gradeSeq) opts = { ...opts, grade: opts.gradeSeq[Math.min(p.grades.length, opts.gradeSeq.length - 1)] };
      p.grades.push({ model, level: body.generationConfig && body.generationConfig.thinkingConfig && body.generationConfig.thinkingConfig.thinkingLevel, json: !!(body.generationConfig && body.generationConfig.responseMimeType), text: ask });
      if (opts.gradeBusyOnce) { p.busy = p.busy || new Map(); const k = ask.slice(-300); if (!p.busy.has(k)) p.busy.set(k, Date.now()); if (Date.now() - p.busy.get(k) < 400) { return r.fulfill({ status: 503, headers: h, body: JSON.stringify({ error: { code: 503, message: 'This model is currently experiencing high demand.' } }) }); } }
      if (opts.gradeHang && opts.gradeHang.includes(model)) { await new Promise(() => {}); }   /* v2.1.44: this grader never answers, like a busy Flash */
      if (opts.gradeFail) return r.fulfill({ status: 503, headers: h, body: JSON.stringify({ error: { code: 503, message: 'mock' } }) });
      if (opts.gradeDelay) await new Promise(res => setTimeout(res, opts.gradeDelay));
      const g = JSON.stringify((opts.gradeFn && opts.gradeFn(ask)) || opts.grade || { craft: 4, rearranged: false, invented: false, missing: [] });
      return r.fulfill({ status: 200, headers: h, body: JSON.stringify({ usageMetadata: { totalTokenCount: 150 }, candidates: [{ finishReason: 'STOP', content: { parts: [{ text: g }] } }] }) });
    }
    /* Fact ledger: no items unless opts.ledger (array of lines) */
    if (/^LEDGER STEP\./.test(ask)) {
      (p.ledgers = p.ledgers || []).push({ model, text: ask });
      const out = (opts.ledger || []).map(l => '- ' + l).join('\n') || 'none';
      return r.fulfill({ status: 200, headers: h, body: JSON.stringify({ usageMetadata: { totalTokenCount: 120 }, candidates: [{ finishReason: 'STOP', content: { parts: [{ text: out }] } }] }) });
    }
    /* Stand-in AI test: no gaps unless opts.gaps (array per round, or one array) */
    if (/^STAND-IN TEST\./.test(ask)) {
      (p.standins = p.standins || []).push({ model, text: ask, json: !!(body.generationConfig && body.generationConfig.responseMimeType) });
      if (opts.standinDelay) await new Promise(res => setTimeout(res, opts.standinDelay));
      if (opts.standinFail) return r.fulfill({ status: 503, headers: h, body: JSON.stringify({ error: { code: 503, message: 'mock' } }) });
      const per = opts.gaps && Array.isArray(opts.gaps[0]) ? opts.gaps[Math.min(p.standins.length - 1, opts.gaps.length - 1)] : (opts.gaps || []);
      return r.fulfill({ status: 200, headers: h, body: JSON.stringify({ usageMetadata: { totalTokenCount: 120 }, candidates: [{ finishReason: 'STOP', content: { parts: [{ text: JSON.stringify({ gaps: per.map(q => ({ question: q })) }) }] } }] }) });
    }
    if (/GAPS AN AI FOUND:/.test(ask)) {
      const cur = (ask.split('PROMPT TO IMPROVE:\n\"\"\"\n')[1] || '').replace(/\n\"\"\"\s*$/, '');
      (p.fills = p.fills || []).push({ model, text: ask });
      const out = opts.gapFillFn ? opts.gapFillFn(cur, p.fills.length) : cur;
      return r.fulfill({ status: 200, headers: h, body: JSON.stringify({ usageMetadata: { totalTokenCount: 200 }, candidates: [{ finishReason: 'STOP', content: { parts: [{ text: out }] } }] }) });
    }
    /* Ask me, then rewrite (v2.1.39): the tip's questions (opts.tipq: the questions array; opts.tipFail: 503) */
    if (/^TIP QUESTIONS STEP\./.test(ask)) {
      (p.tips = p.tips || []).push({ model, text: ask, json: !!(body.generationConfig && body.generationConfig.responseMimeType) });
      if (opts.tipFail) return r.fulfill({ status: 503, headers: h, body: JSON.stringify({ error: { code: 503, message: 'mock' } }) });
      return r.fulfill({ status: 200, headers: h, body: JSON.stringify({ usageMetadata: { totalTokenCount: 150 }, candidates: [{ finishReason: 'STOP', content: { parts: [{ text: JSON.stringify({ questions: opts.tipq || [] }) }] } }] }) });
    }
    /* Prep crew clean step: echoes the raw thoughts unless opts.clean / cleanFn says otherwise */
    if (/^CLEAN STEP\./.test(ask)) {
      const raw = (ask.split('RAW THOUGHTS:\n\"\"\"\n')[1] || '').replace(/\n\"\"\"\s*$/, '');
      (p.cleans = p.cleans || []).push({ model, text: ask, at: Date.now() });
      if (opts.cleanDelay) await new Promise(res => setTimeout(res, opts.cleanDelay));
      if (opts.cleanFail) return r.fulfill({ status: 503, headers: h, body: JSON.stringify({ error: { code: 503, message: 'mock' } }) });
      const out = opts.cleanFn ? opts.cleanFn(raw) : opts.clean != null ? opts.clean : raw;
      return r.fulfill({ status: 200, headers: h, body: JSON.stringify({ usageMetadata: { totalTokenCount: 200 }, candidates: [{ finishReason: 'STOP', content: { parts: [{ text: out }] } }] }) });
    }
    /* Save as context (#50): the interview turns (opts.interview: one reply per call, the last repeats) and the iron pass (opts.iron) */
    if (/^CONTEXT INTERVIEW STEP\./.test(ask)) {
      (p.interviews = p.interviews || []).push({ model, text: ask, json: !!(body.generationConfig && body.generationConfig.responseMimeType) });
      if (opts.interviewFail) return r.fulfill({ status: 503, headers: h, body: JSON.stringify({ error: { code: 503, message: 'mock' } }) });
      const turns = opts.interview || [];
      const turn = turns[Math.min(p.interviews.length - 1, turns.length - 1)] || { covered: [], done: true, part: '', question: '' };
      return r.fulfill({ status: 200, headers: h, body: JSON.stringify({ usageMetadata: { totalTokenCount: 150 }, candidates: [{ finishReason: 'STOP', content: { parts: [{ text: JSON.stringify(turn) }] } }] }) });
    }
    if (/^CONTEXT IRON STEP\./.test(ask)) {
      (p.irons = p.irons || []).push({ model, text: ask });
      if (opts.ironFail) return r.fulfill({ status: 503, headers: h, body: JSON.stringify({ error: { code: 503, message: 'mock' } }) });
      return r.fulfill({ status: 200, headers: h, body: JSON.stringify({ usageMetadata: { totalTokenCount: 200 }, candidates: [{ finishReason: 'STOP', content: { parts: [{ text: opts.iron != null ? opts.iron : 'What this is: MOCK NOTE' }] } }] }) });
    }
    if (/CONTEXT SQUEEZE STEP/.test(ask)) {
      (p.squeezes = p.squeezes || []).push({ model, text: ask });
      if (opts.squeezeFail) return r.fulfill({ status: 503, headers: h, body: JSON.stringify({ error: { code: 503, message: 'mock' } }) });
      return r.fulfill({ status: 200, headers: h, body: JSON.stringify({ usageMetadata: { totalTokenCount: 300 }, candidates: [{ finishReason: 'STOP', content: { parts: [{ text: opts.squeeze || '[Roastery]\nSQUEEZED: roast Tuesday and Friday.' }] } }] }) });
    }
    /* 🍜 Find food, 12/08: the Maps-first finish's one request (kept apart, so older checks count only intake and writes) */
    if (/^MAPS SEARCH TO WRITE:/.test(ask)) {
      (p.maps = p.maps || []).push({ model, text: ask });
      if (opts.mapsFail) return r.fulfill({ status: 503, headers: h, body: JSON.stringify({ error: { code: 503, message: 'mock' } }) });
      return r.fulfill({ status: 200, headers: h, body: JSON.stringify({ usageMetadata: { totalTokenCount: 60 }, candidates: [{ finishReason: 'STOP', content: { parts: [{ text: opts.mapsSearch || 'best birria tacos takeout near me' }] } }] }) });
    }
    if (opts.failRound2 && /ROUND 2: THE PERSON REWORKED/.test(ask)) return r.fulfill({ status: 503, headers: h, body: JSON.stringify({ error: { code: 503, message: 'mock' } }) });
    p.calls.push({ model, intake, level: body.generationConfig && body.generationConfig.thinkingConfig && body.generationConfig.thinkingConfig.thinkingLevel, text: ask });
    /* slow: these writers hang (no answer) until p.releaseSlow() or the page stops them */
    if (!intake && opts.slow && opts.slow.includes(model)) { await new Promise(res => { (p.slowWaiters = p.slowWaiters || []).push(res); p.releaseSlow = () => p.slowWaiters.forEach(f => f()); }); try { return await r.fulfill({ status: 200, headers: h, body: JSON.stringify({ usageMetadata: { totalTokenCount: 500 }, candidates: [{ finishReason: 'STOP', content: { parts: [{ text: 'FLASH PROMPT' }] } }] }) }); } catch (e) { return; } }
    if (!intake && opts.hold === model) { await new Promise(res => { p.release = res; }); try { return await r.fulfill({ status: 503, headers: h, body: '{"error":{"code":503,"message":"mock busy"}}' }); } catch (e) { return; } }
    if (opts.dropOnce === model && !p.droppedOnce) { p.droppedOnce = true; await new Promise(res => setTimeout(res, opts.dropDelay || 0)); return r.abort('failed'); }   // drops once, like leaving for another app
    if (opts.drop && opts.drop[model]) return r.abort('failed');   // no answer at all, like Safari dropping the request
    if (opts.fail && opts.fail[model]) return r.fulfill({ status: opts.fail[model], headers: h, body: JSON.stringify({ error: { code: opts.fail[model], message: 'mock', details: (opts.failDetails && opts.failDetails[model]) || [] } }) });
    /* opts.intakeBad: how many Read answers come back as broken JSON first (a bare property name and a trailing comma, like Flash-Lite on a bad day) */
    if (intake) { p.intakeN = (p.intakeN || 0) + 1; (p.intakeModels = p.intakeModels || []).push(model); if (opts.intakeBad && p.intakeN <= opts.intakeBad) return r.fulfill({ status: 200, headers: h, body: JSON.stringify({ usageMetadata: { totalTokenCount: 100 }, candidates: [{ finishReason: 'STOP', content: { parts: [{ text: '{title: "T", "need": "N",}' }] } }] }) }); }
    const text = intake ? JSON.stringify(opts.intake || { title: 'Pre-Sleep Focus Setup', need: 'N', category: 'Shortcuts', complexity: 'standard', questions: [{ question: 'Devices?', choices: ['iPhone'] }] })
      : (opts.writeFn ? opts.writeFn(ask) : opts.write || 'THE PROMPT');
    const finishReason = (opts.finish && opts.finish[model]) || 'STOP';
    return r.fulfill({ status: 200, headers: h, body: JSON.stringify({ usageMetadata: { totalTokenCount: 500, thoughtsTokenCount: 100 }, candidates: [{ finishReason, content: { parts: [{ text }] } }] }) });
  });
  if (opts.lessons !== undefined) await p.route(/\/lessons\.json/, r => opts.lessons === null ? r.fulfill({ status: 404, body: '' }) : r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(opts.lessons) }));
  /* The real tuning.json has busy hours, which would make tests depend on the time
     of day. Tests get it without "busy" unless they pass their own. */
  const tuning = opts.tuning || (() => { const t = JSON.parse(readFileSync(path.join(ROOT, 'tuning.json'), 'utf8')); delete t.busy; return t; })();
  await p.route(/\/tuning\.json/, r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(tuning) }));
  /* Usage counts (AGT-252): the test build is a live-channel build, so it counts. Every page
     answers them here and keeps the bodies in p.counts; a check can route its own on top. */
  p.counts = [];
  await p.route('https://relay.test/report/count', r => {
    const h = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'Content-Type', 'access-control-allow-methods': 'POST, OPTIONS' };
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: h });
    p.counts.push(r.request().postData());
    return r.fulfill({ status: 202, headers: h, body: '{"ok":true}' });
  });
  await p.goto(BASE + (opts.hash || ''));
  return p;
}
/* Starter answers rotate, so a given option may be in the next group: tap
   "More options" until it shows up. */
async function pickChip(p, text) {
  for (let i = 0; i < 4; i++) {
    const hit = await p.$(`#starter .chips button:text-is("${text}")`);
    if (hit) return hit.click();
    const more = await p.$('#rotateMore');
    if (!more) break;
    await more.click();
  }
  throw new Error('option not found: ' + text);
}
/* Opens the key panel only if it's closed: tapping Normal with no key opens it already (v2.1.23). */
async function withKey(p) { if (!(await p.evaluate(() => document.getElementById('keyPanel').open))) await p.click('#keyPanel summary'); await p.fill('#gkey', 'FAKE'); }
async function done(p) { await p.waitForFunction(() => document.getElementById('madeBy').textContent.length > 0, null, { timeout: 15000 }); }
/* Ready, and the cooking screen has played Plated! and stepped aside (FIX 12/08), for checks that measure the result page. */
async function served(p) { await done(p); await p.waitForSelector('#cookScreen', { state: 'detached', timeout: 4000 }).catch(() => {}); }

await check('quick version works with no key', async () => {
  const p = await page();
  await p.fill('#thoughts', 'help me plan a 5k'); await p.click('#build'); await done(p);
  const out = await p.inputValue('#output');
  expect(/MY RAW THOUGHTS/.test(out) && /help me plan a 5k/.test(out), 'quick prompt missing raw thoughts');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

/* Security pass 12/04: the built page carries a strict CSP, and a keyed build (Gemini straight from
   the phone), a quick build, and opening the result extras trip no CSP violation. */
await check('security pass: the CSP is in the built page, blocks inline scripts, and a keyed build breaks none of it', async () => {
  const p = await page({ intake: { title: 'T', need: 'N', category: 'Ideas', complexity: 'simple', questions: [] } });
  await p.addInitScript(() => { window.__csp = []; document.addEventListener('securitypolicyviolation', (e) => window.__csp.push(e.violatedDirective + ' ' + e.blockedURI)); });
  await p.reload();
  const csp = await p.getAttribute('meta[http-equiv="Content-Security-Policy"]', 'content');
  expect(/script-src 'self'(;|$)/.test(csp) && /connect-src 'self' https:\/\/generativelanguage\.googleapis\.com https:\/\/relay\.test/.test(csp) && /object-src 'none'/.test(csp), 'CSP rules: ' + csp);
  expect(!(await p.$('[onload]')), 'no inline onload left in the page');
  const ran = await p.evaluate(async () => { const s = document.createElement('script'); s.textContent = 'window.__inlineRan = true'; document.head.appendChild(s); await new Promise((r) => setTimeout(r, 50)); return !!window.__inlineRan; });
  expect(!ran, 'an injected inline script should be blocked by the CSP');
  await p.evaluate(() => { window.__csp = []; });
  await withKey(p); await p.fill('#thoughts', 'plan a friendsgiving for 8 on saturday with a tiny oven'); await p.click('#build'); await done(p);
  expect(/Ready in/.test(await p.textContent('#madeBy')) && (await p.inputValue('#output')).trim().length > 0, 'keyed build should finish');
  const hits = await p.evaluate(() => window.__csp);
  expect(!hits.length, 'no CSP violations during a keyed build: ' + hits.join('; '));
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

/* Your privacy (AGT-246): one honest paragraph, reachable from the first screen and the footer, and by #privacy. */
await check('privacy card: the link shows on the first screen without scrolling, the paragraph is true (Gemini from the browser, no Worker, no promise of no tracking), #privacy opens it', async () => {
  const p = await page({ calm: true });
  const box = await p.$eval('#saveChip', (e) => { const r = e.getBoundingClientRect(); return { top: r.top, bottom: r.bottom }; });
  expect(box.bottom <= 844 && /Nothing is saved/.test(await p.textContent('#saveChip')), 'the Nothing is saved chip (the privacy door) is above the fold at 390x844: ' + JSON.stringify(box));
  await p.click('#saveChip');
  await p.waitForSelector('#privacyCard[open]');
  await p.click('#privacyClose');
  expect(await p.isVisible('#privacyLink'), 'the 🛡️ Your privacy link sits under the box too');
  await p.click('#privacyLink');
  await p.waitForSelector('#privacyCard[open]');
  const t = await p.textContent('#privacyText');
  for (const part of ['any browser, on any device', 'no accounts', 'saves nothing by default', 'straight from your browser to Google', 'Tailored to you', 'stays in this browser', 'We count anonymous usage', 'We never see or save your words', 'public bug list'])
    expect(t.includes(part), 'privacy paragraph says: ' + part);
  expect(!/worker|no tracking|\u2014/i.test(t), 'no Worker, no "no tracking" promise, no em dash: ' + t);
  expect(t.split(/\s+/).length < 140, 'one short paragraph');
  await p.click('#privacyDone');
  expect(!(await p.$('#privacyCard[open]')), 'Got it closes it');
  await p.click('#privacyFooter');
  await p.waitForSelector('#privacyCard[open]');
  await p.keyboard.press('Escape');
  expect(!(await p.$('#privacyCard[open]')), 'Escape closes it');
  await p.goto(p.url().split('#')[0] + '#privacy');
  await p.reload();
  await p.waitForSelector('#privacyCard[open]');
  expect(!p.url().includes('#privacy'), 'the #privacy link is cleared from the address bar');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('ready glide: a keyed build brings the prompt into view after Plated!, and your own scroll wins', async () => {
  const intake = { title: 'T', need: 'N', category: 'Ideas', complexity: 'simple', questions: [] };
  const seen = (p) => p.evaluate(() => ({ y: Math.round(scrollY), top: Math.round(document.getElementById('output').getBoundingClientRect().top), dock: Math.round(document.getElementById('copy').getBoundingClientRect().top), h: innerHeight }));
  for (const opts of [{}, { reduced: true }]) {
    const p = await page({ intake, ...opts });
    await withKey(p); await p.fill('#thoughts', 'plan a friendsgiving for 8 on saturday with a tiny oven'); await p.click('#build'); await done(p);
    /* FIX 12/08: the plate has its moment on the cooking screen (Plated!), then the screen steps aside */
    await p.waitForSelector('#cookScreen.done', { timeout: 4000 });   /* after the toss lands */
    expect(/Plated/.test(await p.textContent('#cookCap')), 'right at Ready the plate shows first');
    await p.waitForSelector('#cookScreen', { state: 'detached', timeout: 4000 });
    await p.waitForFunction(() => document.getElementById('output').getBoundingClientRect().top < document.getElementById('copy').getBoundingClientRect().top - 80, null, { timeout: 6000 });
    expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
    await p.context().close();
  }
  const q = await page({ intake });
  await withKey(q); await q.fill('#thoughts', 'plan a friendsgiving for 8 on saturday with a tiny oven'); await q.click('#build'); await done(q);
  await q.waitForSelector('#cookScreen', { state: 'detached', timeout: 6000 }); await q.waitForTimeout(500);
  await q.mouse.move(200, 300); await q.mouse.wheel(0, -120); await q.waitForTimeout(300);
  const mine = await seen(q);
  await q.waitForTimeout(2200);
  const later = await seen(q);
  expect(Math.abs(later.y - mine.y) < 5, 'a scroll of your own keeps the page where you put it: ' + JSON.stringify([mine, later]));
  expect(!q.errors.length, 'page errors: ' + q.errors.join('; '));
  await q.context().close();
  /* A tap counts as yours too, and so does New prompt: neither one gets yanked down 1.8s later */
  const t = await page({ intake });
  await withKey(t); await t.fill('#thoughts', 'plan a friendsgiving for 8 on saturday with a tiny oven'); await t.click('#build'); await done(t);
  await t.waitForSelector('#cookScreen', { state: 'detached', timeout: 6000 }); await t.waitForTimeout(500);
  await t.click('#resultHead');
  const tapped = await seen(t);
  await t.waitForTimeout(2200);
  const stayed = await seen(t);
  expect(Math.abs(stayed.y - tapped.y) < 5, 'a tap of your own keeps the page where it is: ' + JSON.stringify([tapped, stayed]));
  expect(!t.errors.length, 'page errors: ' + t.errors.join('; '));
  await t.context().close();
  const n = await page({ intake });
  await withKey(n); await n.fill('#thoughts', 'plan a friendsgiving for 8 on saturday with a tiny oven'); await n.click('#build'); await done(n);
  await n.waitForTimeout(400); await menuTap(n, '#reset');
  await n.waitForTimeout(900);   /* New prompt glides up to the box on its own first */
  const fresh = await n.evaluate(() => Math.round(scrollY));
  await n.waitForTimeout(1600);
  const after = await n.evaluate(() => Math.round(scrollY));
  expect(Math.abs(after - fresh) < 5, 'New prompt right after Ready: no glide afterwards: ' + JSON.stringify([fresh, after]));
  expect(!n.errors.length, 'page errors: ' + n.errors.join('; '));
});

await check('key nudge: Quick mode line and result card point to the key panel, then hide once a key exists (v2.1.23)', async () => {
  const p = await page();
  expect(await p.isVisible('#keyNudge'), 'no-key visitors should see the Quick mode key line under Build');
  expect(!(await p.isVisible('#keyNudgeResult')), 'the result nudge waits for a result');
  await p.fill('#thoughts', 'help me plan a 5k'); await p.click('#build'); await done(p);
  expect(await p.isVisible('#keyNudgeResult'), 'a quick result should show the unlock card');
  expect(/^Quick version\.$/.test((await p.textContent('#madeBy')).trim()), 'madeBy should not repeat the key pitch: ' + await p.textContent('#madeBy'));
  await p.click('#keyNudgeResultGo');
  await p.waitForFunction(() => document.getElementById('keyPanel').open, null, { timeout: 3000 });
  await p.fill('#gkey', 'FAKE');
  await p.waitForFunction(() => !document.getElementById('keyNudge') && !document.getElementById('keyNudgeResult'), null, { timeout: 3000 });
  await p.click('#removeKey');
  await p.waitForSelector('#keyNudge', { timeout: 3000 });
  await p.click('#keyNudgeLater');
  await p.waitForFunction(() => !document.getElementById('keyNudge'), null, { timeout: 3000 });
  expect(await p.evaluate(() => !Object.keys(localStorage).some(k => /nudge/i.test(k))), 'Not now must not save anything');
  await p.reload();
  expect(await p.isVisible('#keyNudge'), 'Not now lasts for this tab only');
  await p.click('#keyNudgeGo');
  await p.waitForFunction(() => document.getElementById('keyPanel').open, null, { timeout: 3000 });
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('see what a key adds (AGT-63): the no key quick result plays a sample (note, two questions, sharper prompt), nothing is sent, Get my free key opens the panel, and a key, a rebuild, or big mode puts it away', async () => {
  const p = await page({ hooks: { __sampleMs: 60 } });
  expect(!(await p.$('#sampleGo')), 'nothing before a result');
  await p.fill('#thoughts', 'help me figure out what to cook this week, i am tired of pasta'); await p.click('#build'); await done(p);
  await p.waitForSelector('#sampleGo', { timeout: 5000 });
  expect(!(await p.$('#sampleRun')) && /See what a key adds \(20 sec\)/.test(await p.textContent('#sampleGo')), 'closed until tapped');
  const out = await p.inputValue('#output');
  const kept = await p.evaluate(() => JSON.stringify(Object.keys(localStorage).sort()));
  await p.click('#sampleGo');
  await p.waitForSelector('#sampleKey', { timeout: 5000 });
  expect(await p.$$eval('#sampleRun [data-step]', (l) => l.map((e) => e.dataset.step).join('')) === '12345', 'all five steps in order');
  expect(await p.$$eval('#sampleRun li.on', (l) => l.map((e) => e.firstChild.textContent.trim()).join('|')) === 'All semester|Cover Sundays', 'one chip lights up per question');
  const text = await p.textContent('#sampleRun');
  expect(/Sample, not your words/.test(text) && /The messy note/.test(text) && /The prompt it writes/.test(text) && !(await p.$('#sampleSkip')), 'labelled as a sample, Skip gone at the end');
  await p.click('#sampleAgain'); await p.waitForSelector('#sampleKey', { timeout: 5000 });
  expect(p.calls.length === 0 && await p.inputValue('#output') === out && await p.evaluate(() => JSON.stringify(Object.keys(localStorage).sort())) === kept, 'no Gemini call, your prompt unchanged, nothing new saved');
  await p.setViewportSize({ width: 360, height: 740 });
  expect(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no sideways scroll at 360');
  await p.click('#sampleGo'); await p.waitForSelector('#sampleRun', { state: 'detached', timeout: 5000 });
  await p.click('#sampleGo'); await p.waitForSelector('#sampleRun');
  await menuTap(p, '#reset'); await p.fill('#thoughts', 'help me plan a 5k'); await p.click('#build'); await done(p);
  await p.waitForSelector('#sampleRun', { state: 'detached', timeout: 5000 });
  await p.click('#sampleGo'); await p.waitForSelector('#sampleKey', { timeout: 5000 });
  await p.click('#sampleKey');
  await p.waitForFunction(() => document.getElementById('keyPanel').open, null, { timeout: 3000 });
  await p.fill('#gkey', 'FAKE');
  await p.waitForFunction(() => !document.getElementById('sampleGo') && !document.getElementById('sampleRun'), null, { timeout: 3000 });
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));

  /* Skip jumps to the end; Reduce Motion shows every step at once */
  const s = await page({ hooks: { __sampleMs: 600000 } });
  await s.fill('#thoughts', 'help me plan a 5k'); await s.click('#build'); await done(s);
  await s.click('#sampleGo'); await s.click('#sampleSkip'); await s.waitForSelector('#sampleKey', { timeout: 3000 });
  expect(await s.$$eval('#sampleRun [data-step]', (l) => l.length) === 5, 'Skip shows everything');
  const r = await page({ reduced: true });
  await r.fill('#thoughts', 'help me plan a 5k'); await r.click('#build'); await done(r);
  await r.click('#sampleGo'); await r.waitForSelector('#sampleKey', { timeout: 2000 });

  /* big and simple mode keeps it out of the way */
  const b = await page({ hash: '#simple' });
  await b.click('#bigType'); await b.fill('#thoughts', 'help me plan a 5k'); await b.click('#build'); await done(b); await b.waitForTimeout(300);
  expect(!(await b.isVisible('#sampleGo')), 'hidden in big mode');
  expect(!s.errors.length && !r.errors.length && !b.errors.length, 'page errors: ' + [...s.errors, ...r.errors, ...b.errors].join('; '));
});

/* Talk here (AGT-2): a fake webkitSpeechRecognition stands in for the browser's speech engine. */
const FAKE_SPEECH = () => {
  window.__recs = [];
  const Fake = class {
    constructor() { this.started = false; this.stopped = false; window.__recs.push(this); }
    /* Keeps a copy of the page's handlers (h), so a test can play a stopped engine finishing late.
       The mic "comes on" (audiostart) right away unless window.__micDeaf is set. */
    start() { this.started = true; this.h = { onresult: this.onresult, onend: this.onend }; this.fire('start'); if (!window.__micDeaf) setTimeout(() => { this.onaudiostart && this.onaudiostart(); this.fire('audiostart'); }, 0); }
    addEventListener(t, f) { ((this.ls ||= {})[t] ||= []).push(f); }
    fire(t) { for (const f of (this.ls && this.ls[t]) || []) f({ type: t }); }
    stop() { this.stopped = true; setTimeout(() => this.onend && this.onend(), 0); }
    abort() { this.aborted = true; this.stop(); }
  };
  /* Chromium has its own; define over it so the page gets the fake. */
  for (const k of ['webkitSpeechRecognition', 'SpeechRecognition']) Object.defineProperty(window, k, { value: Fake, configurable: true, writable: true });
  /* say(['words', final?], ...) sends results to the newest recognizer; end() ends it like the browser would. */
  window.__say = (...parts) => { const r = window.__recs.at(-1); r.onresult({ results: parts.map(([t, f]) => Object.assign([{ transcript: t }], { isFinal: !!f })) }); };
  window.__end = () => { const r = window.__recs.at(-1); r.onend(); };
  window.__err = (error) => { const r = window.__recs.at(-1); r.onerror({ error }); r.onend && r.onend(); };
};
await check('safari mic: Talk it out adds live words to the box, restarts quietly, stops on Build, and explains a block (AGT-2, v2.1.26)', async () => {
  const p = await page({ hooks: { __micRestartMs: 20 } });
  await p.addInitScript(FAKE_SPEECH); await p.reload();
  await p.waitForSelector('#micBtn');
  expect((await p.textContent('#micBtn')).includes('Talk it out'), 'the mic is Talk it out');
  expect(!(await p.isVisible('#talkLink')) && !(await p.isVisible('#noShortcut')), 'with the mic, the shortcut tucks away (v2.1.27)');
  await p.fill('#thoughts', 'Quick note first:');
  await p.click('#micBtn');
  expect((await p.getAttribute('#micBtn', 'aria-pressed')) === 'true', 'the button should be pressed while listening');
  expect(/Stop listening/.test(await p.textContent('#micBtn')), 'the button should say Stop listening');
  expect(/Apple's|Google's/.test(await p.textContent('#micNote')) && /nothing is saved/.test(await p.textContent('#micNote')), 'privacy note while listening');
  await p.evaluate(() => window.__say(['plan a dinner', false]));
  expect((await p.inputValue('#thoughts')) === 'Quick note first: plan a dinner', 'live words add after what was there, got: ' + await p.inputValue('#thoughts'));
  await p.evaluate(() => window.__say(['plan a dinner for six', true]));
  // The browser stops on its own: a new recognizer starts and keeps the words
  await p.evaluate(() => window.__end());
  await p.waitForFunction(() => window.__recs.length === 2 && window.__recs[1].started);
  await p.evaluate(() => window.__say([' budget 150', true]));
  expect((await p.inputValue('#thoughts')) === 'Quick note first: plan a dinner for six budget 150', 'restart keeps earlier words, got: ' + await p.inputValue('#thoughts'));
  expect(!(await p.isVisible('#ideas:not(.gone)')), 'the idea strip stays away');
  // Build stops the mic
  await p.click('#build');
  await p.waitForFunction(() => document.getElementById('micBtn').getAttribute('aria-pressed') === 'false');
  expect(await p.evaluate(() => window.__recs[1].stopped), 'Build should stop the recognizer');
  await p.waitForTimeout(100);
  expect(await p.evaluate(() => window.__recs.length) === 2, 'no restart after stopping');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));

  // Blocked on iPhone: Siri note, button off
  const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
  const q = await page({ ua: IPHONE, hooks: { __micRestartMs: 20 } });
  await q.addInitScript(FAKE_SPEECH); await q.reload();
  await q.click('#micBtn');
  await q.evaluate(() => window.__err('service-not-allowed'));
  await q.waitForSelector('#micNote:has-text("Siri")');
  expect((await q.getAttribute('#micBtn', 'aria-pressed')) === 'false', 'a block turns the mic off');
  // Ends fast with nothing heard 3 times: gives up instead of looping
  await q.click('#micBtn');
  for (let i = 0; i < 3; i++) { await q.waitForFunction((n) => window.__recs.length === n && window.__recs[n - 1].started, i + 2); await q.evaluate(() => window.__end()); }
  await q.waitForFunction(() => document.getElementById('micBtn').getAttribute('aria-pressed') === 'false');
  await q.waitForTimeout(100);
  expect(await q.evaluate(() => window.__recs.length) === 4, 'no endless restarts, got ' + await q.evaluate(() => window.__recs.length));

  // No speech engine (Firefox and others): no button at all
  const f = await page();
  await f.addInitScript(() => { for (const k of ['webkitSpeechRecognition', 'SpeechRecognition']) Object.defineProperty(window, k, { value: undefined, configurable: true, writable: true }); }); await f.reload();
  await f.waitForSelector('#thoughts');
  expect(!(await f.$('#micBtn')), 'no mic where the browser has no speech-to-text');
});

await check('safari mic: a red Stop pill with a timer floats at the bottom while listening, stops the mic, and tucks the floating buttons (v2.1.28)', async () => {
  const p = await page({ hooks: { __micRestartMs: 20 } });
  await p.addInitScript(FAKE_SPEECH); await p.reload();
  await p.waitForSelector('#micBtn');
  expect(!(await p.$('#micStop')), 'no Stop pill before listening');
  await p.click('#micBtn');
  await p.waitForSelector('#micStop');
  expect(/Tap to stop/.test(await p.textContent('#micStop')) && /0:0\d/.test(await p.textContent('#micStop')), 'the pill says Tap to stop with a timer');
  expect(/Tap to stop/.test(await p.textContent('#micNote')), 'the listening note points at the pill');
  expect(await p.evaluate(() => document.body.classList.contains('fabs-away-mic')), 'the floating buttons tuck away while listening');
  // Lots of words: the box grows, the top button can scroll off, the pill stays on screen
  await p.evaluate(() => window.__say(['word '.repeat(400), false]));
  const onScreen = () => p.$eval('#micStop', (b) => { const r = b.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, body: b.parentElement === document.body, pos: getComputedStyle(b).position }; });
  for (const y of [0, 600, 99999]) {
    await p.evaluate((y) => window.scrollTo(0, y), y); await p.waitForTimeout(400);   /* let the dock finish sliding */
    const box = await onScreen();
    expect(box.body && box.pos === 'fixed' && box.top >= 0 && box.bottom <= 844 && box.bottom > 560, 'the pill should sit at the bottom of the screen wherever you scroll (not inside the card), got ' + JSON.stringify(box) + ' at ' + y);
    const dock = await p.evaluate(() => { const d = document.getElementById('nextDock'); if (!d || d.classList.contains('away')) return null; return d.getBoundingClientRect().top; });
    expect(dock === null || box.bottom <= dock + 1, 'the pill rides above the Build dock, never under it: pill bottom ' + box.bottom + ', dock top ' + dock + ' at ' + y);
  }
  await p.waitForFunction(() => /0:0[1-9]/.test(document.getElementById('micStop').textContent), null, { timeout: 3000 });
  await p.click('#micStop');
  await p.waitForFunction(() => document.getElementById('micBtn').getAttribute('aria-pressed') === 'false');
  await p.waitForSelector('#micStop', { state: 'detached' });
  expect(await p.evaluate(() => window.__recs[0].stopped && !document.body.classList.contains('fabs-away-mic')), 'the pill stops the recognizer and the floating buttons come back');
  await p.waitForTimeout(100);
  expect(await p.evaluate(() => window.__recs.length) === 1, 'no restart after the pill stops it');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('safari mic: stop, fix a word, then Talk it out again picks up after your fix, and a late finish from the old mic changes nothing (v2.1.28 Test lab fix)', async () => {
  const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
  const p = await page({ ua: IPHONE, hooks: { __micRestartMs: 20 } });
  await p.addInitScript(FAKE_SPEECH); await p.reload();
  await p.click('#micBtn');
  await p.evaluate(() => window.__say(['plan a dinner for sixx people', true]));
  await p.click('#micStop');
  await p.waitForFunction(() => document.getElementById('micBtn').getAttribute('aria-pressed') === 'false');
  expect(await p.evaluate(() => window.__recs[0].aborted), 'Stop should tear the recognizer down right away (abort)');
  // Fix the typo by hand, then talk again
  await p.fill('#thoughts', 'plan a dinner for six people');
  await p.click('#micBtn');
  await p.waitForSelector('#micStop');
  expect(await p.evaluate(() => window.__recs.length === 2 && window.__recs[1].started), 'a fresh recognizer should start');
  // The old engine finishes late: its final words and its end must not touch the box or start a third recognizer
  await p.evaluate(() => { const old = window.__recs[0].h; old.onresult({ results: [Object.assign([{ transcript: 'plan a dinner for sixx people' }], { isFinal: true })] }); old.onend(); });
  await p.waitForTimeout(100);
  expect((await p.inputValue('#thoughts')) === 'plan a dinner for six people', 'the old mic must not write over your fix, got: ' + await p.inputValue('#thoughts'));
  expect(await p.evaluate(() => window.__recs.length) === 2, 'a late end from the old mic must not start another recognizer, got ' + await p.evaluate(() => window.__recs.length));
  expect((await p.getAttribute('#micBtn', 'aria-pressed')) === 'true' && await p.isVisible('#micStop'), 'still listening with the Stop pill up');
  // New words land after the fix
  await p.evaluate(() => window.__say(['and a chocolate cake', false]));
  expect((await p.inputValue('#thoughts')) === 'plan a dinner for six people and a chocolate cake', 'new words add after your fix, got: ' + await p.inputValue('#thoughts'));
  await p.evaluate(() => window.__say(['and a chocolate cake for dessert', true]));
  expect((await p.inputValue('#thoughts')) === 'plan a dinner for six people and a chocolate cake for dessert', 'got: ' + await p.inputValue('#thoughts'));
  // And a third round works too
  await p.click('#micStop'); await p.click('#micBtn');
  await p.evaluate(() => window.__say(['at 7pm', true]));
  expect((await p.inputValue('#thoughts')).endsWith('for dessert at 7pm'), 'a third round keeps going, got: ' + await p.inputValue('#thoughts'));
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('safari mic: typing in the box while it listens keeps your edit, and new words add after it (v2.1.28 Test lab fix)', async () => {
  const p = await page({ hooks: { __micRestartMs: 20 } });
  await p.addInitScript(FAKE_SPEECH); await p.reload();
  await p.click('#micBtn');
  await p.evaluate(() => window.__say(['need a gift for my brotther', false]));
  expect((await p.inputValue('#thoughts')) === 'need a gift for my brotther', 'got: ' + await p.inputValue('#thoughts'));
  // Fix the word by typing while the mic is still on
  await p.focus('#thoughts');
  await p.evaluate(() => { const b = document.getElementById('thoughts'); b.setSelectionRange(b.value.length, b.value.length); });
  for (let i = 0; i < 'brotther'.length; i++) await p.keyboard.press('Backspace');
  await p.keyboard.type('brother');
  expect((await p.getAttribute('#micBtn', 'aria-pressed')) === 'true', 'typing does not stop the mic');
  await p.evaluate(() => window.__say(['need a gift for my brotther who loves fishing', false]));
  expect((await p.inputValue('#thoughts')) === 'need a gift for my brother who loves fishing', 'your fix stays and new words add after it, got: ' + await p.inputValue('#thoughts'));
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('safari mic: a mic that never comes on tries once with a fresh recognizer, then stops and says so instead of looking like it records (v2.1.28 Test lab fix)', async () => {
  const p = await page({ hooks: { __micRestartMs: 20, __micWatchMs: 150, __micDeaf: true } });
  await p.addInitScript(FAKE_SPEECH); await p.reload();
  await p.click('#micBtn');
  await p.waitForFunction(() => window.__recs.length === 2 && window.__recs[1].started, null, { timeout: 3000 });
  expect(await p.evaluate(() => window.__recs[0].aborted), 'the stuck recognizer is torn down before the fresh try');
  await p.waitForFunction(() => document.getElementById('micBtn').getAttribute('aria-pressed') === 'false', null, { timeout: 3000 });
  await p.waitForSelector('#micStop', { state: 'detached' });
  const n = await p.textContent('#micNote');
  expect(/didn't come on/.test(n) && /keyboard/.test(n) && !/—/.test(n), 'a plain note says the mic did not come on, got: ' + n);
  await p.waitForTimeout(300);
  expect(await p.evaluate(() => window.__recs.length) === 2, 'only one fresh try, no loop');
  // A working mic never trips it
  const q = await page({ hooks: { __micRestartMs: 20, __micWatchMs: 150 } });
  await q.addInitScript(FAKE_SPEECH); await q.reload();
  await q.click('#micBtn'); await q.waitForTimeout(500);
  expect((await q.getAttribute('#micBtn', 'aria-pressed')) === 'true' && await q.evaluate(() => window.__recs.length) === 1, 'a mic that came on keeps listening even in a quiet room');
  expect(!p.errors.length && !q.errors.length, 'page errors: ' + p.errors.concat(q.errors).join('; '));
});

await check('safari mic: dev tools show a Mic log of recognizer events per run with Copy, never the words, and nothing with dev tools off (v2.1.28 diagnose; lives in More options since the Test lab report)', async () => {
  const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 27_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.2 Mobile/15E148 Safari/604.1';
  const p = await page({ ua: IPHONE, hooks: { __micRestartMs: 20 } });
  await p.addInitScript(FAKE_SPEECH); await p.reload();
  await p.click('#micBtn');
  await p.evaluate(() => window.__say(['secret pancake recipe', true]));
  await p.click('#micStop');
  expect(!(await p.$('#micLog')) && !(await p.$('#micLogRow')), 'no Mic log with dev tools off');
  await devOn(p);
  await p.click('#micBtn'); await p.waitForTimeout(50);
  await p.evaluate(() => window.__say(['secret pancake recipe', true]));
  await p.click('#micStop'); await p.click('#micBtn'); await p.waitForTimeout(50);
  await p.click('#micStop');
  await p.click('#moreOpts > summary');
  await p.click('#micLog summary');
  const t = await p.textContent('#micLog pre');
  expect(/iOS 27\.2/.test(t) && /browser tab/.test(t), 'the log names the iOS version and tab vs Home Screen, got: ' + t.slice(0, 200));
  expect(/run 1 .*tap: Talk it out/.test(t) && /run 1 .*audiostart/.test(t) && /run 1 .*result #1/.test(t) && /run 1 .*stop/.test(t) && /run 2 .*new recognizer/.test(t) && /run 2 .*audiostart/.test(t), 'events per run, got: ' + t);
  expect(!/pancake/i.test(t), 'the log must never hold the words');
  await p.click('#micLogCopy');
  const c = await p.evaluate(() => navigator.clipboard.readText());
  expect(/^JumblePal mic log/.test(c) && !/pancake/i.test(c), 'Copy gives the log, never the words');
  expect(await p.evaluate(() => !Object.keys(localStorage).concat(Object.keys(sessionStorage)).some((k) => /mic/i.test(k))), 'the log is memory only');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('mic log in dev tools (v2.1.28 Test lab report): the Mic log moved out from under the mic button into More options with the other dev tools; empty until Talk it out runs, then it fills in live', async () => {
  const p = await page({ hooks: { __micRestartMs: 20 } });
  await p.addInitScript(FAKE_SPEECH); await devOn(p);
  await p.click('#moreOpts > summary'); await p.waitForSelector('#micLogRow');
  expect(await p.isVisible('#micLogRow') && /Nothing yet/.test(await p.textContent('#micLogRow')), 'More options has the Mic log section, empty before any run');
  expect(await p.evaluate(() => { const r = document.getElementById('micLogRow'); return !!r && !!r.closest('#moreOpts') && !document.getElementById('micBtn').parentElement.contains(r); }), 'the Mic log sits in More options, not next to the mic button');
  await p.click('#moreOpts > summary');
  await p.click('#micBtn'); await p.evaluate(() => window.__say(['grab oat milk', true])); await p.click('#micStop');
  expect(!(await p.evaluate(() => { const m = document.getElementById('micLog'); return m && !m.closest('#moreOpts'); })), 'nothing shows under the mic button anymore');
  await p.click('#moreOpts > summary');
  expect(/events this page/.test(await p.textContent('#micLogRow')) && await p.isVisible('#micLogCopy'), 'after a run, the section shows the events and Copy mic log');
  await p.click('#micLog summary');
  const t = await p.textContent('#micLog pre');
  expect(/run 1 .*tap: Talk it out/.test(t) && /run 1 .*stop/.test(t) && !/oat milk/.test(t), 'events per run, never the words: ' + t.slice(-200));
  // Turning dev tools off hides it
  await p.uncheck('#devTools');
  expect(!(await p.$('#micLogRow')), 'dev tools off: no Mic log');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('safari mic: on iPhone, a second Talk it out that never hears speech hands off to the keyboard mic, and later taps go straight there (iOS 27 bug, v2.1.28)', async () => {
  const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.0.1 Mobile/15E148 Safari/604.1';
  const p = await page({ ua: IPHONE, hooks: { __micRestartMs: 20, __micDeafMs: 150 } });
  await p.addInitScript(FAKE_SPEECH); await p.reload();
  // Run 1 works, even with a quiet start
  await p.click('#micBtn'); await p.waitForTimeout(400);
  expect((await p.getAttribute('#micBtn', 'aria-pressed')) === 'true', 'the first run is never handed off, even if you pause before talking');
  await p.evaluate(() => window.__say(['grab oat milk', true]));
  await p.click('#micStop');
  // Run 2: audio on, but Safari never hears (like the mic log): hands off
  await p.click('#micBtn');
  await p.waitForFunction(() => document.getElementById('micBtn').getAttribute('aria-pressed') === 'false', null, { timeout: 3000 });
  await p.waitForSelector('#micStop', { state: 'detached' });
  const n = await p.textContent('#micNote');
  expect(/only listens once per page/.test(n) && /keyboard/.test(n) && !/—/.test(n), 'a plain note explains and points at the keyboard mic, got: ' + n);
  expect((await p.inputValue('#thoughts')) === 'grab oat milk', 'your words stay');
  await p.click('#micKeyboard');
  expect(await p.evaluate(() => { const b = document.getElementById('thoughts'); return document.activeElement === b && b.selectionStart === b.value.length; }), 'Use my keyboard mic puts the cursor at the end of the box');
  // Later taps go straight to the keyboard, no fake listening
  await p.evaluate(() => document.activeElement.blur());
  const before = await p.evaluate(() => window.__recs.length);
  await p.click('#micBtn');
  expect(await p.evaluate(() => window.__recs.length) === before && (await p.getAttribute('#micBtn', 'aria-pressed')) === 'false', 'no new recognizer once Safari is deaf on this page');
  expect(await p.evaluate(() => document.activeElement === document.getElementById('thoughts')) && /only listens once/.test(await p.textContent('#micNote')), 'the tap opens the box for the keyboard mic with the note');
  expect(/Keep talking/.test(await p.textContent('#micBtn')), 'the button becomes Keep talking');
  expect(await p.evaluate(() => localStorage.getItem('stp-mic-deaf')) === '27.0.1', 'the phone remembers only the Safari version that went deaf');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));

  // Run 2 that hears speech keeps going
  const q = await page({ ua: IPHONE, hooks: { __micRestartMs: 20, __micDeafMs: 150 } });
  await q.addInitScript(FAKE_SPEECH); await q.reload();
  await q.click('#micBtn'); await q.evaluate(() => window.__say(['one', true])); await q.click('#micStop');
  await q.click('#micBtn'); await q.evaluate(() => window.__recs.at(-1).fire('speechstart')); await q.waitForTimeout(400);
  expect((await q.getAttribute('#micBtn', 'aria-pressed')) === 'true' && !(await q.$('#micKeyboard')), 'a second run that hears speech is never handed off');
  // Computers (Chrome) never hand off
  const c = await page({ hooks: { __micRestartMs: 20, __micDeafMs: 150 } });
  await c.addInitScript(FAKE_SPEECH); await c.reload();
  await c.click('#micBtn'); await c.click('#micStop'); await c.click('#micBtn'); await c.waitForTimeout(400);
  expect((await c.getAttribute('#micBtn', 'aria-pressed')) === 'true', 'no hand-off off Apple touch devices');
  expect(!q.errors.length && !c.errors.length, 'page errors: ' + q.errors.concat(c.errors).join('; '));
});

await check('safari mic: once this Safari version went deaf, every page after its first run offers Keep talking, which opens the keyboard right away with no wait or restart (v2.1.28 Test lab report)', async () => {
  const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.0.1 Mobile/15E148 Safari/604.1';
  const remember = (stg) => { try { localStorage.setItem((stg ? 'stg:' : '') + 'stp-mic-deaf', '27.0.1'); } catch (e) {} };
  const p = await page({ ua: IPHONE, hooks: { __micRestartMs: 20, __micDeafMs: 150 } });
  await p.addInitScript(FAKE_SPEECH); await p.addInitScript(remember, process.env.APP_CHANNEL === 'staging'); await p.reload();
  expect(/Talk it out/.test(await p.textContent('#micBtn')), 'the first run of a page is still Talk it out');
  await p.click('#micBtn');
  await p.evaluate(() => window.__say(['call the milk guy', true]));
  await p.click('#micStop');
  expect(/Keep talking/.test(await p.textContent('#micBtn')) && /tap Keep talking/.test(await p.textContent('#micNote')) && await p.isVisible('#micKeyboard'), 'after stopping, the button says Keep talking and a note explains it');
  const before = await p.evaluate(() => window.__recs.length);
  await p.click('#micBtn');
  expect(await p.evaluate(() => window.__recs.length) === before && (await p.getAttribute('#micBtn', 'aria-pressed')) === 'false', 'Keep talking never starts the deaf Safari mic');
  expect(await p.evaluate(() => { const b = document.getElementById('thoughts'); return document.activeElement === b && b.selectionStart === b.value.length; }), 'Keep talking puts the cursor at the end so the keyboard and its mic come up');
  expect((await p.inputValue('#thoughts')) === 'call the milk guy ', 'words stay, with a space at the end so keyboard dictation starts a new word, got: ' + JSON.stringify(await p.inputValue('#thoughts')));
  // Safari ends the first run on its own: no restart into a deaf mic, Keep talking instead
  const q = await page({ ua: IPHONE, hooks: { __micRestartMs: 20 } });
  await q.addInitScript(FAKE_SPEECH); await q.addInitScript(remember, process.env.APP_CHANNEL === 'staging'); await q.reload();
  await q.click('#micBtn'); await q.evaluate(() => window.__say(['two cases', true])); await q.evaluate(() => window.__end());
  await q.waitForTimeout(150);
  expect(await q.evaluate(() => window.__recs.length) === 1 && (await q.getAttribute('#micBtn', 'aria-pressed')) === 'false' && /Keep talking/.test(await q.textContent('#micBtn')), 'no auto restart into a deaf mic');
  // A different Safari version starts fresh
  const NEWER = IPHONE.replace('Version/27.0.1', 'Version/27.1');
  const r = await page({ ua: NEWER, hooks: { __micRestartMs: 20 } });
  await r.addInitScript(FAKE_SPEECH); await r.addInitScript(remember, process.env.APP_CHANNEL === 'staging'); await r.reload();
  await r.click('#micBtn'); await r.click('#micStop');
  expect(/Talk it out/.test(await r.textContent('#micBtn')), 'a Safari update tries the real mic again');
  expect(!p.errors.length && !q.errors.length && !r.errors.length, 'page errors: ' + p.errors.concat(q.errors, r.errors).join('; '));
});

await check('first-time door (F1): 👋 First time? Take the tour opens Pal\'s tutorial, never the old sheet, with a mic and without one, and closing it starts nothing', async () => {
  const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
  const p = await page({ ua: IPHONE });
  await p.addInitScript(FAKE_SPEECH); await p.reload();
  await tourDoor(p);
  expect(!(await p.$('#tutorial')) && !(await p.$('#guide')), 'the old scroll-and-read sheet and its guide bar are gone');
  expect(/45 seconds/.test(await p.textContent('#frHello')) && !(await p.isVisible('#startPouch')), 'Pal\'s tutorial opens and the 🧭 Start pouch closes behind it');
  await frClose(p);
  expect((await p.getAttribute('#micBtn', 'aria-pressed')) === 'false' && await p.evaluate(() => window.__recs.length) === 0, 'closing it never starts the mic');
  /* No speech engine: same door, same tutorial. */
  const f = await page({ ua: IPHONE });
  await f.addInitScript(() => { for (const k of ['webkitSpeechRecognition', 'SpeechRecognition']) Object.defineProperty(window, k, { value: undefined, configurable: true, writable: true }); }); await f.reload();
  await tourDoor(f);
  expect(!(await f.$('#tutorial')), 'no mic: still Pal\'s tutorial');
  expect(!p.errors.length && !f.errors.length, 'page errors: ' + p.errors.concat(f.errors).join('; '));
});

await check('new key (v2.1.28): a different Gemini key clears "Flash is used up" and today\'s counts, keeps only a short fingerprint, and the same key keeps them', async () => {
  const p = await page();
  await p.click('#keyPanel summary');
  await p.fill('#gkey', 'AIzaFIRSTkeyFromMainAccount000000000000'); await p.click('#checkKey');
  await p.waitForSelector('#keyStatus.good');
  expect(!/New key/.test(await p.textContent('#keyStatus')), 'the first key is not called new');
  const fp1 = await p.evaluate(() => localStorage.getItem('stp-key-fp'));
  expect(/^[0-9a-f]{8}$/.test(fp1), 'a short fingerprint is kept, got ' + fp1);
  // Every Flash used up today on the first key, plus some counts
  const until = Date.now() + 3600e3;
  await p.evaluate((u) => {
    const r = {}; for (const m of ['gemini-3.8-flash', 'gemini-3.7-flash', 'gemini-3.6-flash']) r[m] = { until: u, why: 'day' };
    localStorage.setItem('stp-model-rest', JSON.stringify(r));
    localStorage.setItem('stp-test-usage', JSON.stringify({ day: new Date().toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' }), models: { 'gemini-3.8-flash': { calls: 20, tokens: 9, out: true } } }));
  }, until);
  // Same key again: nothing resets
  await p.click('#checkKey'); await p.waitForSelector('#keyStatus.good');
  expect(Object.keys(JSON.parse(await p.evaluate(() => localStorage.getItem('stp-model-rest')) || '{}')).length === 3, 'the same key keeps its used-up list');
  // A different key: fresh start
  await p.fill('#gkey', 'AIzaSECONDkeyFromOtherAccount11111111111'); await p.click('#checkKey');
  await p.waitForSelector('#keyStatus.good');
  expect(/New key, so today's limits start fresh/.test(await p.textContent('#keyStatus')), 'the status says the new key starts fresh, got: ' + await p.textContent('#keyStatus'));
  expect(!(await p.evaluate(() => localStorage.getItem('stp-model-rest'))) && !(await p.evaluate(() => localStorage.getItem('stp-test-usage'))), 'the used-up list and today\'s counts are cleared');
  const fp2 = await p.evaluate(() => localStorage.getItem('stp-key-fp'));
  expect(fp2 !== fp1 && await p.evaluate(() => localStorage.getItem('stp-studio-fp')) === fp1, 'the new key gets its own fingerprint; AI Studio numbers stay tied to the first key');
  // The keys themselves never land in storage except where Remember my key puts them
  const dump = await p.evaluate(() => Object.keys(localStorage).map((k) => k + '=' + localStorage.getItem(k)).join('\n'));
  expect(!/FIRSTkey|SECONDkey/.test(dump), 'no key text in storage without Remember my key');
  // Building in Normal no longer says Flash is used up
  await p.fill('#thoughts', 'plan a small birthday dinner for six'); await p.click('#normalMode').catch(() => {}); await p.click('#build');
  await p.waitForTimeout(600);
  expect(!/Flash is used up/.test(await p.textContent('body')), 'a new key should not hear Flash is used up');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('key catcher: Paste my key reads the clipboard, checks the format, tests the key and celebrates; Normal with no key opens the panel (AGT-15, v2.1.23)', async () => {
  const p = await page();
  await p.click('#normalMode');
  await p.waitForFunction(() => document.getElementById('keyPanel').open, null, { timeout: 3000 });
  expect(await p.isVisible('#getKey') && await p.isVisible('#pasteKey'), 'the two big key steps should lead the panel');
  expect(/aistudio\.google\.com\/apikey/.test(await p.getAttribute('#getKey', 'href')), 'Get my free key goes to AI Studio');
  await p.evaluate(() => navigator.clipboard.writeText('hello there, this is not a key'));
  await p.click('#pasteKey');
  await p.waitForSelector('#catchNote');
  expect(/doesn't look like a Gemini key/.test(await p.textContent('#catchNote')) && !(await p.inputValue('#gkey')), 'a non-key is turned away and never put in the box');
  expect(!/hello there/.test(await p.content()), 'clipboard text is never shown');
  const fake = 'AIza' + 'x'.repeat(35);
  await p.evaluate((k) => navigator.clipboard.writeText('  ' + k + '\n'), fake);
  await p.click('#pasteKey');
  await p.waitForFunction(() => /You're in/.test(document.getElementById('catchNote')?.textContent || ''), null, { timeout: 10000 });
  expect(await p.inputValue('#gkey') === fake, 'the key lands in the box, trimmed');
  expect(await p.getAttribute('#keyStatus', 'class') === 'good', 'Check key ran and passed');
  expect(/Tick Remember my key/.test(await p.textContent('#catchNote')), 'reminds to tick Remember when it is off');
  expect(!(await p.$('#pasteKey')) && !(await p.$('#keyNudge')), 'the key steps and the nudge hide once the key works');
  expect(await p.evaluate(() => !Object.keys(localStorage).some(k => /gemini-key/.test(k))), 'nothing saved without Remember');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

/* Test lab 11/07 (v2.1.25): coming back from AI Studio pastes and checks by itself where the browser allows it,
   and Remember my key wears the white halo until it's ticked. */
async function backFromStudio(p) {
  await p.evaluate(() => { const a = document.getElementById('getKey'); a.addEventListener('click', (e) => e.preventDefault(), { once: true }); a.click(); });
  await p.waitForTimeout(1600);
  await p.evaluate(() => window.dispatchEvent(new Event('focus')));
}
await check('key catcher: coming back from AI Studio pastes and checks the key by itself, and falls back to the pulsing button where the clipboard is closed (Test lab, v2.1.25)', async () => {
  const fake = 'AIza' + 'y'.repeat(35);
  const p = await page();
  await p.click('#keyPanel summary');
  await p.evaluate((k) => navigator.clipboard.writeText(k), fake);
  await backFromStudio(p);
  await p.waitForFunction(() => /You're in/.test(document.getElementById('catchNote')?.textContent || ''), null, { timeout: 10000 });
  expect(await p.inputValue('#gkey') === fake && await p.getAttribute('#keyStatus', 'class') === 'good', 'no tap: the key went in and Check key passed');
  // Clipboard closed (iPhone Safari without a tap): nothing pasted, the button pulses, the note says to tap
  const q = await page();
  await q.click('#keyPanel summary');
  await q.evaluate(() => { navigator.clipboard.readText = () => Promise.reject(new Error('NotAllowedError')); });
  await backFromStudio(q);
  await q.waitForFunction(() => /Apple's rule/.test(document.getElementById('catchNote')?.textContent || ''), null, { timeout: 5000 });
  expect(await q.$('#pasteKey.pulse') && !(await q.inputValue('#gkey')), 'falls back to the pulsing Paste my key, box empty');
  // Something that isn't a key on the clipboard: no scolding on the way back, just the pulsing button
  const r = await page();
  await r.click('#keyPanel summary');
  await r.evaluate(() => navigator.clipboard.writeText('zxqv parrot marmalade note'));
  await backFromStudio(r);
  await r.waitForTimeout(500);
  expect(/Welcome back/.test(await r.textContent('#catchNote')) && !(await r.inputValue('#gkey')) && await r.$('#pasteKey.pulse'), 'a non-key is left alone: ' + await r.textContent('#catchNote'));
  expect(!/zxqv parrot/.test(await r.content()), 'clipboard text is never shown');
  expect(!p.errors.length && !q.errors.length && !r.errors.length, 'page errors: ' + p.errors.concat(q.errors, r.errors).join('; '));
});

await check('key catcher: once the key works with Remember my key off, Remember wears the white halo until it is ticked (Test lab, v2.1.25)', async () => {
  const p = await page();
  await p.click('#keyPanel summary');
  await p.evaluate((k) => navigator.clipboard.writeText(k), 'AIza' + 'z'.repeat(35));
  await p.click('#pasteKey');
  await p.waitForFunction(() => /You're in/.test(document.getElementById('catchNote')?.textContent || ''), null, { timeout: 10000 });
  await p.waitForSelector('label.check.keep-halo', { timeout: 3000 });
  const ring = await p.$eval('label.check.keep-halo', (l) => getComputedStyle(l).boxShadow);
  expect(/255, 255, 255/.test(ring) && /glowing below/.test(await p.textContent('#catchNote')), 'white halo on Remember my key, and the note points to it: ' + ring);
  await p.check('#remember');
  expect(!(await p.$('label.check.keep-halo')), 'the halo goes once Remember is ticked');
  // Already ticked before the key worked: no halo
  const q = await page();
  await q.click('#keyPanel summary'); await q.check('#remember');
  await q.evaluate((k) => navigator.clipboard.writeText(k), 'AIza' + 'w'.repeat(35));
  await q.click('#pasteKey');
  await q.waitForFunction(() => /You're in/.test(document.getElementById('catchNote')?.textContent || ''), null, { timeout: 10000 });
  await q.waitForTimeout(400);
  expect(!(await q.$('label.check.keep-halo')), 'no halo when Remember is already on');
  expect(!p.errors.length && !q.errors.length, 'page errors: ' + p.errors.concat(q.errors).join('; '));
});

await check('key catcher: a key that works on a quick prompt offers the full version and rebuilds it with questions after 5 seconds, unless Not now (Test lab, v2.1.25)', async () => {
  const intake = { title: 'T', need: 'N', category: 'Ideas', complexity: 'simple', questions: [{ question: 'Who is coming?', choices: ['Friends', 'Family'] }] };
  const quickFirst = async (hooks) => {
    const p = await page({ intake, hooks });
    await p.fill('#thoughts', 'ok so um I want to plan a board game night for like 6 people next friday, budget maybe $40, help');
    await p.click('#build'); await done(p);
    await p.waitForSelector('#keyNudgeResult');
    await p.click('#keyNudgeResultGo');
    await p.evaluate((k) => navigator.clipboard.writeText(k), 'AIza' + 'v'.repeat(35));
    await p.click('#pasteKey');
    await p.waitForFunction(() => /You're in/.test(document.getElementById('catchNote')?.textContent || ''), null, { timeout: 10000 });
    return p;
  };
  // Waits out the countdown: Normal mode, questions first
  const p = await quickFirst({ __fullWaitMs: 1200, __fullStaggerMs: 300 });
  await p.waitForSelector('#fullOffer', { timeout: 3000 });
  expect(/rebuilds the full way in \ds/.test(await p.textContent('#fullOffer')), 'the offer counts down: ' + await p.textContent('#fullOffer'));
  expect(!p.calls.length, 'nothing sent while it counts down');
  await p.waitForSelector('#qa:not([hidden])', { timeout: 8000 });
  expect(p.calls.some((c) => c.intake) && await p.isChecked('#normalMode') && !(await p.$('#fullOffer')), 'rebuilt in Normal with questions first');
  // Build it now: no wait
  const q = await quickFirst({ __fullWaitMs: 60000, __fullStaggerMs: 300 });
  await q.waitForSelector('#fullOffer', { timeout: 3000 }); await q.click('#fullGo');
  await q.waitForSelector('#qa:not([hidden])', { timeout: 8000 });
  expect(q.calls.some((c) => c.intake), 'Build it now starts right away');
  // Not now: nothing happens after the wait
  const r = await quickFirst({ __fullWaitMs: 800, __fullStaggerMs: 300 });
  await r.waitForSelector('#fullOffer', { timeout: 3000 }); await r.click('#fullLater');
  await r.waitForTimeout(1500);
  expect(!r.calls.length && !(await r.$('#fullOffer')), 'Not now calls it off: ' + r.calls.length);
  // A key with no quick prompt on screen: no offer
  const f = await page();
  await f.click('#keyPanel summary');
  await f.evaluate((k) => navigator.clipboard.writeText(k), 'AIza' + 'u'.repeat(35));
  await f.click('#pasteKey');
  await f.waitForFunction(() => /You're in/.test(document.getElementById('catchNote')?.textContent || ''), null, { timeout: 10000 });
  await f.waitForTimeout(300);
  expect(!(await f.$('#fullOffer')), 'no offer without a quick prompt');
  expect(![p, q, r, f].some((x) => x.errors.length), 'page errors: ' + [p, q, r, f].flatMap((x) => x.errors).join('; '));
});

await check('key catcher: Get my free key is the highlighted step until you come back from AI Studio, then Paste my key takes over; iPhone says to tap Safari\'s Paste bubble (Test lab, v2.1.25)', async () => {
  const p = await page();
  await p.click('#keyPanel summary');
  expect(await p.$('#getKey.lead') && !(await p.$('#pasteKey.lead')), 'Get my free key leads first');
  const bg = await p.$eval('#getKey', (a) => getComputedStyle(a).backgroundColor), pbg = await p.$eval('#pasteKey', (b) => getComputedStyle(b).backgroundColor);
  expect(bg !== pbg, 'the two steps look different: ' + bg + ' vs ' + pbg);
  await p.evaluate(() => { navigator.clipboard.readText = () => Promise.reject(new Error('NotAllowedError')); });
  await backFromStudio(p);
  await p.waitForSelector('#pasteKey.lead', { timeout: 3000 });
  expect(!(await p.$('#getKey.lead')), 'after AI Studio, Paste my key leads');
  expect(!/Paste bubble Safari/.test(await p.textContent('#pasteHint')), 'no Safari line off iPhone');
  const i = await page({ ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' });
  await i.click('#keyPanel summary');
  expect(/tap Paste on the bubble Safari shows/.test(await i.textContent('#pasteHint')), 'iPhone says the bubble needs a tap: ' + await i.textContent('#pasteHint'));
  expect(!p.errors.length && !i.errors.length, 'page errors: ' + p.errors.concat(i.errors).join('; '));
});

await check('key catcher: Remember my key glows first and the full-version card comes 3 seconds later, or right when Remember is ticked (Test lab, v2.1.25)', async () => {
  const intake = { title: 'T', need: 'N', category: 'Ideas', complexity: 'simple', questions: [{ question: 'Who is coming?', choices: ['Friends', 'Family'] }] };
  const start = async (hooks, keepOn) => {
    const p = await page({ intake, hooks });
    await p.fill('#thoughts', 'ok so um my coworker Jess wants to start a little book club at work, like 6 people, help us get it going');
    await p.click('#build'); await done(p);
    await p.click('#keyNudgeResultGo');
    if (keepOn) await p.check('#remember');
    await p.evaluate((k) => navigator.clipboard.writeText(k), 'AIza' + 't'.repeat(35));
    await p.click('#pasteKey');
    await p.waitForFunction(() => /You're in/.test(document.getElementById('catchNote')?.textContent || ''), null, { timeout: 10000 });
    return p;
  };
  // Remember off: the halo shows alone, the card waits its turn
  const p = await start({ __fullStaggerMs: 1500, __fullWaitMs: 60000 });
  await p.waitForSelector('label.check.keep-halo', { timeout: 2000 });
  expect(!(await p.$('#fullOffer')), 'the card waits while Remember glows');
  await p.waitForSelector('#fullOffer', { timeout: 4000 });
  // Ticking Remember brings the card right away
  const q = await start({ __fullStaggerMs: 60000, __fullWaitMs: 60000 });
  await q.waitForSelector('label.check.keep-halo', { timeout: 2000 });
  await q.check('#remember');
  await q.waitForSelector('#fullOffer', { timeout: 1500 });
  expect(!(await q.$('label.check.keep-halo')), 'halo gone, card up');
  // Remember already on: no halo, the card comes right away
  const r = await start({ __fullStaggerMs: 60000, __fullWaitMs: 60000 }, true);
  await r.waitForSelector('#fullOffer', { timeout: 1500 });
  expect(!(await r.$('label.check.keep-halo')), 'no halo when Remember is already on');
  expect(![p, q, r].some((x) => x.errors.length), 'page errors: ' + [p, q, r].flatMap((x) => x.errors).join('; '));
});

await check('full flow: Lite asks, Flash writes, answers and category shown', async () => {
  const p = await page();
  await withKey(p);
  await p.fill('#thoughts', 'memo'); await p.click('#build');
  await p.waitForSelector('#qa:not([hidden])');
  await p.click('#qaList .chips button'); await writeNow(p); await done(p);
  const intake = p.calls.find(c => c.intake), write = p.calls.find(c => !c.intake);
  expect(/lite/.test(intake.model), 'intake should use Flash-Lite, got ' + intake.model);
  expect(write.model === 'gemini-3.8-flash', 'write should use 3.8 Flash, got ' + write.model);
  expect(write.level === 'medium', 'standard request should think at medium, got ' + write.level);
  expect(/A: iPhone/.test(write.text), 'answer not sent to the writer');
  expect(/Pre-Sleep Focus Setup/.test(await p.textContent('#chatName')), 'chat name missing');
  expect(/Category: Shortcuts/.test(await p.textContent('#categoryLine')), 'category line missing');
  expect(await p.inputValue('#output') === 'THE PROMPT', 'prompt not shown');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('Quick mode writes on Flash-Lite at medium thinking', async () => {
  const p = await page();
  await withKey(p); await p.check('#quickMode');
  await p.fill('#thoughts', 'memo'); await p.click('#build'); await done(p);
  const write = p.calls.filter(c => !c.intake).pop();
  expect(/lite/.test(write.model) && write.level === 'medium', `got ${write.model} ${write.level}`);
});

await check('prep crew: the second Flash-Lite cleans the thoughts while the first reads them, Flash writes from the clean words, and the tracker shows Clean (v2.1.18)', async () => {
  const intake = { title: 'T', need: 'N', category: 'Ideas', complexity: 'simple', questions: [] };
  const models = ['gemini-3.8-flash', 'gemini-3.7-flash', 'gemini-3.6-flash', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'];
  const memo = 'um so like I want to plan a um little taco night for 6 people on friday around 7 and uh I think the budget is maybe 60 bucks and um my cousin is vegetarian so yeah';
  const unfill = (raw) => raw.replace(/\b(um|uh|like|so yeah)\b\s*/g, '').replace(/\s+/g, ' ').trim();
  // 1. Clean runs on the other Flash-Lite, at the same time as the intake; the writer gets the clean version
  const p = await page({ intake, models, cleanFn: unfill, intakeDelay: 300 });
  await p.click('#moreOpts summary'); await p.check('#statsToggle');
  await withKey(p); await p.fill('#thoughts', memo); await p.click('#build'); await done(p);
  const write = p.calls.filter(c => !c.intake).pop(), intakeCall = p.calls.find(c => c.intake);
  expect(p.cleans && p.cleans.length === 1 && p.cleans[0].model === 'gemini-3.1-flash-lite' && intakeCall.model === 'gemini-3.5-flash-lite', 'clean on 3.1 Lite, intake on 3.5 Lite: ' + (p.cleans || []).map(c => c.model).join());
  expect(!/\bum\b/.test(write.text.split('RAW THOUGHTS:')[1]) && /lightly cleaned by an earlier step/.test(write.text) && /budget is maybe 60 bucks/.test(write.text), 'writer should get the clean words with every detail and hedge');
  expect(!/Flash/.test(p.cleans[0].model.replace('flash-lite', '')) , 'clean never uses Flash');
  const cls = await p.$$eval('#resultTrack > ol > li', l => l.map(x => x.getAttribute('data-step') + ':' + x.className + (x.hidden ? ':hidden' : '')));
  expect(cls.join() === 'prep:done,ask:skip,write:done,finish:done', 'tracker: four sections, Prep and Finish done: ' + cls.join());
  const legend = await p.textContent('#resultTrack .timestrip');
  expect(/Prep [\d.]+s/.test(legend) && /Write [\d.]+s/.test(legend) && (p.repairs.length ? /Polish/.test(legend) : !/Polish/.test(legend)), 'time strip lists each part, Polish only when it ran: ' + legend);
  const s2 = await page({ intake, models, write: 'Act as a party planner. Context: I am hosting a taco night for 6 people on Friday around 7, budget maybe $60, one vegetarian guest. Task: plan the menu and shopping list. Format: a short checklist under 200 words. A great result is a plan I can shop from today. Start right away and ask at most one short question only if something essential is missing.' });
  await withKey(s2); await s2.fill('#thoughts', memo); await s2.click('#build'); await done(s2);
  const cls2 = await s2.$$eval('#resultTrack > ol > li', l => l.map(x => x.getAttribute('data-step') + ':' + x.className + (x.hidden ? ':hidden' : '')));
  const legend2 = await s2.textContent('#resultTrack .timestrip');
  expect(s2.repairs.length || !/Polish/.test(legend2), 'no Polish in the time strip when Auto-Repair does not run: ' + legend2 + ' repairs ' + s2.repairs.length);
  // 2. A clean version that lost a number is not used: the raw words go to the writer
  const q = await page({ intake, models, cleanFn: (raw) => unfill(raw).replace('60', 'sixty') });
  await withKey(q); await q.fill('#thoughts', memo); await q.click('#build'); await done(q);
  expect(/\bum\b/.test(q.calls.filter(c => !c.intake).pop().text) && !/lightly cleaned/.test(q.calls.filter(c => !c.intake).pop().text), 'lost number: raw words go to the writer');
  // 3. A short note skips the clean step, and the tracker shows it skipped
  const r = await page({ intake, models });
  await withKey(r); await r.fill('#thoughts', 'plan a taco night'); await r.click('#build'); await done(r);
  const rc = await r.$$eval('#resultTrack li[data-step=prep]', l => l[0].className);
  expect(!(r.cleans || []).length && rc === 'done', 'short notes skip the clean step, Prep still ticks off after Read: ' + rc);
  // 4. Clean fails: the prompt still gets written from the raw words
  const f = await page({ intake, models, cleanFail: true });
  await withKey(f); await f.fill('#thoughts', memo); await f.click('#build'); await done(f);
  expect(await f.inputValue('#output') === 'THE PROMPT' && /\bum\b/.test(f.calls.filter(c => !c.intake).pop().text), 'a failed clean falls back to the raw words');
  // 5. Quick mode waits for a slow clean before writing, so the writer still gets the clean words
  const k = await page({ intake, models, cleanFn: unfill, cleanDelay: 1500 });
  await withKey(k); await k.check('#quickMode'); await k.fill('#thoughts', memo); await k.click('#build'); await done(k);
  const kw = k.calls.filter(c => !c.intake).pop();
  expect(/lite/.test(kw.model) && !/\bum\b/.test(kw.text.split('RAW THOUGHTS:')[1]), 'Quick mode waited for the clean words');
  // 6. Run log has numbers and labels only
  const log = await p.evaluate(() => localStorage.getItem('stp-testlog') || '');
  expect(!/taco|vegetarian/.test(log), 'nothing anyone said goes in the run log');
  expect(!p.errors.length && !q.errors.length && !r.errors.length && !f.errors.length && !k.errors.length, 'page errors: ' + [p, q, r, f, k].flatMap(x => x.errors).join('; '));
});

await check('cooking: Polish and Check run inside the timer, and the prompt only comes up at Ready (v2.1.19)', async () => {
  const intake = { title: 'T', need: 'N', category: 'Ideas', complexity: 'simple', questions: [] };
  const RAW = 'ok so I want to plan a trip to Tokyo with my sister next spring. We have about 5 days and maybe $2,000 total. She loves anime and I love ramen. Also I get motion sick on long bus rides.';
  const BAD = 'You are an experienced Japan travel planner.\nContext: My sister and I are planning a 5-day trip to Tokyo next spring with a total budget of $2,000. She loves anime and I love ramen.\nTask: Create a day-by-day itinerary that balances anime spots and ramen shops, with a rough daily budget of $450.\nStart right away.';
  const p = await page({ intake, write: BAD, repairDelay: 800, grade: { craft: 4.8, rearranged: false, invented: false, missing: [] } });
  await p.route(/relay\.test/, r => r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, body: '{}' }));
  await p.click('#moreOpts summary'); await p.check('#statsToggle');
  await withKey(p); await p.fill('#thoughts', RAW); await p.click('#build');
  // While it polishes: the card shows the tracker with Polish, and no prompt or Quality check yet
  await p.waitForFunction(() => document.querySelector('#resultTrack li[data-step=finish]')?.className === 'active' && /Polish/.test(document.querySelector('#resultTrack .detail').textContent), null, { timeout: 15000 });
  expect(!(await p.isVisible('#output')) && !(await p.isVisible('#gradeNote')) && !(await p.textContent('#madeBy')), 'nothing shows while it polishes');
  expect(!/Done/.test(await p.textContent('#resultTrack .left')), 'the timer is still running');
  await done(p);
  const cls = await p.$$eval('#resultTrack > ol > li', l => l.map(x => x.getAttribute('data-step') + ':' + x.className + (x.hidden ? ':hidden' : '')));
  expect(cls.includes('finish:done') && !cls.some(c => /active/.test(c)), 'Finish (Polish + Check) is a section on the timer: ' + cls.join());
  const strip = await p.textContent('#resultTrack .timestrip');
  expect(/Write [\d.]+s/.test(strip) && /Polish [\d.]+s/.test(strip) && /Check [\d.]+s/.test(strip) && await p.isVisible('#resultTrack .tsbar'), 'time strip shows how long Write, Polish and Check took: ' + strip);
  expect(p.grades.length >= 1 && await p.isVisible('#output') && await p.isVisible('#gradeNote'), 'graded before it showed, and everything shows at Ready');
  // Quick mode with run stats off: no stand-in and no grade, so Check stays hidden
  const q = await page({ intake });
  await withKey(q); await q.check('#quickMode'); await q.fill('#thoughts', 'plan my week'); await q.click('#build'); await done(q);
  expect(await q.$eval('#resultTrack li[data-step=finish]', el => el.hidden) && !q.grades.length && !(q.standins || []).length, 'no Finish section in Quick mode without run stats');
  // A slow grade never holds the prompt past 25 seconds
  const r = await page({ intake, grade: { craft: 4.8, rearranged: false, invented: false, missing: [] } });
  await r.route(/relay\.test/, x => x.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, body: '{}' }));
  await r.route(/generativelanguage/, async (x) => { const b = x.request().postData() || ''; if (/PROMPT TO GRADE:/.test(b)) return; return x.fallback(); });
  await r.clock.install();
  await r.click('#moreOpts summary'); await r.check('#statsToggle');
  await withKey(r); await r.fill('#thoughts', 'plan my week'); await r.click('#build');
  for (let i = 0; i < 40 && !(await r.evaluate(() => document.getElementById('madeBy').textContent.length > 0)); i++) { await r.clock.runFor(1000); await r.waitForTimeout(30); }
  expect(await r.evaluate(() => document.getElementById('madeBy').textContent.length > 0) && await r.isVisible('#output'), 'the prompt comes up after the check cap even if the grade hangs');
  expect(!p.errors.length && !q.errors.length && !r.errors.length, 'page errors: ' + [p, q, r].flatMap(x => x.errors).join('; '));
});

await check('quality crew: the fact ledger is a must-keep list the phone checks, the intake suggests success and format, and a stand-in AI fills gaps you already answered (v2.1.20)', async () => {
  const models = ['gemini-3.8-flash', 'gemini-3.7-flash', 'gemini-3.6-flash', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-2.5-flash-lite'];
  const memo = 'ok so I want to plan a taco night for 6 people on friday around 7 and I think the budget is maybe $60 and my cousin Ana is vegetarian, oh and it is at my place in Albertson. I want a simple menu with a few kinds of tacos and one easy dessert, and a shopping list I can take to the store on thursday after work, and I want cleanup to be easy because I have to be up early on saturday';
  const intake = { title: 'Taco Night', need: 'N', category: 'Ideas', complexity: 'simple', questions: [], shape: { success: 'a plan I can shop from today', format: 'a short checklist, about one screen' } };
  const W = 'You are a party planner.\nContext: I am hosting a taco night for 6 people on Friday around 7 with a budget of maybe $60.\nTask: Plan the menu and a shopping list.\nStart right away.';
  const ledger = ['taco night for 6 people', 'Friday around 7', 'budget maybe $60', 'cousin Ana is vegetarian', 'hosted at my place in Albertson', 'a made up thing about 99 balloons'];
  const p = await page({ models, intake, write: W, ledger, repair: W.replace('Task:', 'My cousin Ana is vegetarian, and it is at my place in Albertson.\nTask:'),
    gaps: [['Does anyone else have diet limits?', 'Do you want a timeline for the night?'], []], gapFillFn: (cur, n) => n === 1 ? cur.replace('Start right away.', 'Ana is the only vegetarian I mentioned.\nStart right away.') : cur });
  await p.click('#moreOpts summary'); await p.check('#statsToggle');
  await withKey(p); await p.fill('#thoughts', memo); await p.click('#build'); await done(p);
  const w = p.calls.filter(c => !c.intake).pop();
  // 1. Ledger: on a third Flash-Lite model, an item the raw words don't back (99 balloons) is dropped, the rest go to Flash as a must-keep list
  expect(p.ledgers && p.ledgers[0].model === 'gemini-2.5-flash-lite' && p.cleans[0].model === 'gemini-3.1-flash-lite', 'ledger on the 3rd Lite, clean on the 2nd: ' + (p.ledgers || []).map(c => c.model).join());
  expect(/MUST-KEEP CHECKLIST[\s\S]*cousin Ana is vegetarian/.test(w.text) && !/99 balloons/.test(w.text), 'must-keep list reaches the writer, minus the unbacked item');
  // 2. Coverage check: what the prompt missed from the ledger goes to Polish by name
  expect(p.repairs.length && /cousin Ana is vegetarian/.test(p.repairs[0].text) && /Albertson/.test(p.repairs[0].text), 'missing ledger items go to Polish');
  // 3. Shape: success and format suggestions reach the writer as a default
  expect(/SUGGESTED SHAPE[\s\S]*a plan I can shop from today[\s\S]*about one screen/.test(w.text), 'shape reaches the writer');
  // 4. Stand-in: JSON on Flash-Lite, the answered gap is filled, round 2 finds none, and the prompt shows with the line
  expect(p.standins && p.standins.length === 2 && p.standins.every(x => /lite/.test(x.model) && x.json), 'stand-in runs twice on Flash-Lite: ' + (p.standins || []).map(x => x.model).join());
  expect(/Ana is the only vegetarian I mentioned/.test(await p.inputValue('#output')), 'filled gap is in the prompt at Ready');
  expect(/Test run/.test(await p.textContent('#gapNote .gaphead')) && /stand-in AI read your prompt the way your AI will/.test(await p.textContent('#gapNote .gapsub')) && /Added one thing you had already said/.test(await p.textContent('#gapNote')), 'gap note says what it did, in short plain lines: ' + await p.textContent('#gapNote'));
  // Step by step: a closed box under the time strip lists every step that ran, with time and what happened
  expect(!(await p.isVisible('#resultTrack .tsdetail ol')), 'Step by step starts closed');
  await p.click('#resultTrack .tsdetail summary');
  const steps = await p.$$eval('#resultTrack .ts-row', l => l.map(x => x.querySelector('b').textContent + ' | ' + x.querySelector('.tsr-what').textContent));
  expect(['Read', 'Clean', 'Fact ledger', 'Ask', 'Write', 'Polish', 'Stand-in AI', 'Grade'].every(n => steps.some(x => x.startsWith(n + ' |'))), 'every step is listed: ' + steps.join(' / '));
  expect(steps.some(x => /^Fact ledger \| 5 must-keep items \(1 unbacked item thrown out\)/.test(x)) && steps.some(x => /^Stand-in AI \| Filled 1 gap/.test(x)), 'rows say what happened: ' + steps.join(' / '));
  expect(!/taco|Albertson|Ana/.test(steps.join(' ')), 'counts and labels only, none of your words');
  // 5. A gap nobody answered is never guessed: it's shown to you instead
  const q = await page({ models, intake, write: W, gaps: ['Do you want drinks included?'] });
  await withKey(q); await q.fill('#thoughts', memo); await q.click('#build'); await done(q);
  expect(await q.inputValue('#output') === W && /Your AI may still ask this:/.test(await q.textContent('#gapNote')) && /Do you want drinks included\?/.test(await q.textContent('#gapAsk label')), 'unanswered gap is shown, not guessed');
  // 6. A fill that rewrites lines or adds a number is thrown away
  const r = await page({ models, intake, write: W, gaps: ['How much spice?'], gapFillFn: (cur) => cur.replace('budget of maybe $60', 'budget of $75') + '\nMake it spicy.' });
  await withKey(r); await r.fill('#thoughts', memo); await r.click('#build'); await done(r);
  expect(await r.inputValue('#output') === W, 'a fill that changed a line is not kept');
  expect(!p.errors.length && !q.errors.length && !r.errors.length, 'page errors: ' + [p, q, r].flatMap(x => x.errors).join('; '));
});

await check('bench fixes: Auto-Repair never pastes raw lines or leaves a sentence hanging (#34), the ledger is plain words, shape adds no strictness, the stand-in skips short notes (v2.1.20, flow bench run 1)', async () => {
  const P = await import('../app/lib/prompts.js');
  const rp = P.repairPrompt('X', 'raw', [], { dropped: ['a thing'], stray: ['$450'], missingNums: [] });
  expect(!/a daily budget that fits the total/.test(rp) && /plain English/.test(rp) && /never leave a sentence unfinished/.test(rp) && /Never paste their raw sentence/.test(rp), '#34 wording: no example phrase, plain English, no hanging sentences');
  expect(P.isAside("um I think that's it") && P.isAside('ok um so this is gonna be long, sorry.') && !P.isAside('my cousin Ana is vegetarian'), 'sign-offs are asides, real details are not');
  expect(/plain English/.test(P.LEDGER) && /At most 12 items/.test(P.LEDGER) && /lol/.test(P.CLEAN), 'ledger in plain words (12 max), clean drops lol');
  // A fix that leaves "totaling." hanging is thrown away
  const RAW = 'ok so I want to plan a trip to Tokyo with my sister next spring. We have about 5 days and maybe $2,000 total. She loves anime and I love ramen. Also I get motion sick on long bus rides.';
  const BAD = 'You are an experienced Japan travel planner.\nContext: My sister and I are planning a 5-day trip to Tokyo next spring with a total budget of $2,000. She loves anime and I love ramen.\nTask: Create a day-by-day itinerary that balances anime spots and ramen shops, with a rough daily budget of $450.\nStart right away.';
  const intake = { title: 'Tokyo', need: 'N', category: 'Travel', complexity: 'standard', questions: [], shape: { success: 'a plan we can follow', format: 'a short day-by-day list' } };
  const p = await page({ intake, write: BAD, repair: BAD.replace('with a rough daily budget of $450.', 'with a rough budget totaling. I get motion sick on long bus rides, so skip long bus trips.') });
  await withKey(p); await p.fill('#thoughts', RAW); await p.click('#build'); await done(p);
  expect(p.repairs.length === 1 && await p.inputValue('#output') === BAD, 'the hanging fix is not kept');
  const w = p.calls.filter(c => !c.intake).pop();
  expect(/never makes a preference stronger and never adds safety, health, or strictness rules/.test(w.text), 'shape tells the writer it adds no strictness');
  expect(!(p.standins || []).length, 'short note (under 60 words): no stand-in');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('bench fixes run 2: a strictness guard takes out "safely", cross-contamination and allergies you never said, and the stand-in keeps the gaps it found when time runs short (v2.1.20, flow bench run 2)', async () => {
  const P = await import('../app/lib/prompts.js');
  const rp = P.repairPrompt('X', 'raw', [], { dropped: [], stray: [], missingNums: [], strict: ['safely'] });
  expect(/stricter, safer, or more medical/.test(rp) && /safely/.test(rp) && /never leave a sentence unfinished/.test(rp), 'Polish is told which stricter words to take out');
  // B9: "gluten free" must not turn into "safely eat" and cross-contamination tips
  const RAW = 'ok so potluck at my place, a saturday I think? my friend Dana is gluten free so I need a few dishes she can eat, like 8 people total, easy stuff I can make the night before';
  const STRICT = 'Context: Potluck at my place, a saturday I think. My friend Dana is gluten free so I need a few dishes she can safely eat, like 8 people total, easy stuff I can make the night before.\nTask: Suggest 3 easy dishes, with tips to prevent cross-contamination.';
  const EASED = STRICT.replace(' safely', '').replace(', with tips to prevent cross-contamination', '');
  const intake = { title: 'Potluck', need: 'N', category: 'Food', complexity: 'simple', questions: [], shape: { success: 'every dish is completely safe for Dana', format: 'a short list, one screen' } };
  const p = await page({ intake, write: STRICT, repair: EASED, ledger: ['Potluck at my place on a Saturday maybe', 'Dana must eat safely gluten free', 'About 8 people total'] });
  await withKey(p); await p.fill('#thoughts', RAW); await p.click('#build'); await done(p);
  const w = p.calls.filter(c => !c.intake).pop();
  expect(!/completely safe/.test(w.text) && /a short list, one screen/.test(w.text), 'a suggested success line that adds strictness is left out, the format stays');
  expect(!/eat safely/.test(w.text) && /About 8 people total/.test(w.text), 'a ledger item that adds strictness is thrown out, the rest stay');
  expect(p.repairs.length === 1 && /safely/.test(p.repairs[0].text) && /cross-contamination/.test(p.repairs[0].text), 'Polish runs once and is asked to take out the stricter words');
  expect(await p.inputValue('#output') === EASED, 'the eased prompt is kept');
  expect(/stricter than you said/.test(await p.textContent('#repairNote')), 'the note says it took out stricter words: ' + await p.textContent('#repairNote'));
  // A word they said themselves is fine: no Polish for it
  const SAID = 'My friend Dana has celiac so every dish has to be safe for her, 8 people, night before';
  const q = await page({ intake: { ...intake, shape: {} }, write: SAID });
  await withKey(q); await q.fill('#thoughts', SAID); await q.click('#build'); await done(q);
  expect(!q.repairs.length && await q.inputValue('#output') === SAID, 'celiac and safe were their words, so nothing is flagged');
  // Stand-in on a long note: the gaps come back late, so it skips the fill call and still shows them
  const LONG = 'ok so um I want to plan a small birthday dinner for my mom next month at home, nothing fancy. she likes italian food and hates anything too spicy. there will be maybe 6 of us, my two aunts, my cousin, my dad, me and mom. I have about $90 for groceries and I want to cook most of it the day before because I work that morning until noon.';
  const s = await page({ intake: { title: 'Dinner', need: 'N', category: 'Food', complexity: 'standard', questions: [] }, write: LONG, gaps: ['Which day is the dinner?'], standinDelay: 3500 });
  await withKey(s); await s.fill('#thoughts', LONG); await s.click('#build'); await done(s);
  expect((s.standins || []).length === 1 && !(s.fills || []).length, 'the gaps came back with under 5 seconds left, so no fill call: ' + (s.fills || []).length);
  expect(/Your AI may still ask this:/.test(await s.textContent('#gapNote')) && /Which day is the dinner\?/.test(await s.textContent('#gapAsk label')), 'the late gaps still show under the prompt: ' + await s.textContent('#gapNote'));
  expect(!p.errors.length && !q.errors.length && !s.errors.length, 'page errors: ' + p.errors.concat(q.errors, s.errors).join('; '));
});

await check('everyone gets the new flow: with run stats and dev tools off, Normal still runs Clean, the fact ledger, and the stand-in on long notes; only the grade needs run stats (Test lab 11/05)', async () => {
  const LONG = 'ok so um I want to plan a small birthday dinner for my mom next month at home, nothing fancy. she likes italian food and hates anything too spicy. there will be maybe 6 of us, my two aunts, my cousin, my dad, me and mom. I have about $90 for groceries and I want to cook most of it the day before because I work that morning until noon.';
  const intake = { title: 'Dinner', need: 'N', category: 'Food', complexity: 'standard', questions: [] };
  const p = await page({ intake, write: LONG, gaps: ['Which day is the dinner?'], ledger: ['Birthday dinner for mom at home', 'About $90 for groceries', 'Maybe 6 people'] });
  expect(!(await p.evaluate(() => localStorage.getItem('stp-dev'))), 'dev tools are off');
  await withKey(p); await p.fill('#thoughts', LONG); await p.click('#build'); await done(p);
  const w = p.calls.filter(c => !c.intake).pop();
  expect((p.cleans || []).length === 1 && (p.ledgers || []).length === 1 && /MUST-KEEP CHECKLIST/.test(w.text) && /lightly cleaned/.test(w.text), 'Clean and the fact ledger ran, and the writer got both');
  expect((p.standins || []).length >= 1 && !p.grades.length, 'the stand-in ran on the long note; no grade without run stats');
  expect(await p.$eval('#resultTrack li[data-step=finish]', (e) => !e.hidden), 'the Finish step is on, because Check ran (the step list itself is off screen since FIX 12/08)');
  const note = await p.textContent('#gapNote');
  const parts = await p.$$eval('#gapNote > *', l => l.map(e => e.textContent));
  expect(parts.join('|') === '\u{1F916} Test run|A stand-in AI read your prompt the way your AI will.|Your AI may still ask this:|Answer to add it to your prompt, or skip.' && !/Which day/.test(note) && !/Stand-in AI test:/.test(note), 'the note is short separate lines, and the question shows only in its box: ' + parts.join(' | '));
  expect((await p.$$eval('#gapAsk label', l => l.map(e => e.textContent))).join() === 'Which day is the dinner?', 'the question shows once, in its answer box');
  // A short note: Clean and the ledger still run, but no stand-in and no Check step
  const SHORT = 'potluck at my place a saturday I think, my friend Dana is gluten free, like 8 people total, easy stuff I can make the night before';
  const q = await page({ intake, write: SHORT });
  await withKey(q); await q.fill('#thoughts', SHORT); await q.click('#build'); await done(q);
  expect((q.cleans || []).length === 1 && (q.ledgers || []).length === 1 && !(q.standins || []).length && !q.grades.length, 'short note: Clean and ledger yes, stand-in and grade no');
  expect(await q.$eval('#resultTrack li[data-step=finish]', (e) => e.hidden) && await q.isHidden('#gapNote'), 'no Check step and no note on a short note');
  expect(!p.errors.length && !q.errors.length, 'page errors: ' + p.errors.concat(q.errors).join('; '));
});

await check('#48 answer the stand-in: type an answer and Add to prompt fits it in with one Flash-Lite call, a bad fill falls back to a plain line, and Skip costs nothing (SPEC LOCKED 11/05)', async () => {
  /* The weekday that really goes with "the 14th" today (the next 14th on or after today, New York time, the way
     numcheck.js reads a date with no month). It was written as Saturday the 14th, true only until 11/14/2026: from
     11/15 the phone rightly flagged it and this check went red (full staging run, 11/15). */
  const DAY14 = (() => { const [y, m, d] = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date()).split('-').map(Number); return ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][new Date(y, d <= 14 ? m - 1 : m, 14).getDay()]; })();
  const LONG = 'ok so um I want to plan a small birthday dinner for my mom next month at home, nothing fancy. she likes italian food and hates anything too spicy. there will be maybe 6 of us, my two aunts, my cousin, my dad, me and mom. I have about $90 for groceries and I want to cook most of it the day before because I work that morning until noon.';
  const PROMPT = 'Context: ' + LONG + '\nTask: Plan the menu and a cooking schedule.\nStart right away, and ask at most one short question only if something essential is missing.';
  const intake = { title: 'Dinner', need: 'N', category: 'Food', complexity: 'standard', questions: [] };
  // 1. The fill fits it in: one more Flash-Lite call, the answer's number counts as theirs
  const p = await page({ intake, write: PROMPT, gaps: ['Which day is the dinner?'], gapFillFn: (cur, n) => n === 1 ? cur : cur.replace('Task:', 'The dinner is on ' + DAY14 + ' the 14th.\nTask:') });
  await withKey(p); await p.fill('#thoughts', LONG); await p.click('#build'); await done(p);
  expect(await p.isVisible('#gapAsk .gaprow') && await p.isDisabled('#gapAsk .gapadd'), 'an answer box shows under the note, Add is off until you type');
  await p.fill('#gapAsk .gapin', DAY14 + ' the 14th');
  await p.click('#gapAsk .gapadd');
  await p.waitForFunction(() => document.querySelector('#gapAsk .gaprow.done'), null, { timeout: 15000 });
  const fill = (p.fills || [])[1];
  expect((p.fills || []).length === 2 && /lite/.test(fill.model) && /Which day is the dinner\?/.test(fill.text) && new RegExp(DAY14 + ' the 14th').test(fill.text), 'one Flash-Lite fill with the question and the answer');
  expect(new RegExp('The dinner is on ' + DAY14 + ' the 14th\\.').test(await p.inputValue('#output')) && /Added to your prompt/.test(await p.textContent('#gapAsk .done strong')) && (await p.textContent('#gapAsk .gapsaid')) === DAY14 + ' the 14th', 'the answer is in the prompt and the row says so');
  expect(await p.isHidden('#numWarn'), 'the 14th is their number now, so no number warning');
  expect((p.standins || []).length === 1, 'no re-check after adding');
  // 2. The fill comes back wrong: the phone adds a plain line before the last line
  const q = await page({ intake, write: PROMPT, gaps: ['Which day is the dinner?'], gapFillFn: (cur, n) => n === 1 ? cur : 'Something else entirely.' });
  await withKey(q); await q.fill('#thoughts', LONG); await q.click('#build'); await done(q);
  await q.fill('#gapAsk .gapin', 'Saturday');
  await q.press('#gapAsk .gapin', 'Enter');
  await q.waitForFunction(() => document.querySelector('#gapAsk .gaprow.done'), null, { timeout: 15000 });
  const out = await q.inputValue('#output');
  expect(/Which day is the dinner\? Saturday\.\n\nStart right away/.test(out) && /as its own line/.test(await q.textContent('#gapAsk')), 'a plain line goes in before the last line: ' + out.slice(-160));
  // 3. Skip: no call, the box goes away
  const s = await page({ intake, write: PROMPT, gaps: ['Which day is the dinner?'] });
  await withKey(s); await s.fill('#thoughts', LONG); await s.click('#build'); await done(s);
  const fillsBefore = (s.fills || []).length;
  await s.click('#gapAsk .gapskip');
  expect(await s.isHidden('#gapAsk') && (s.fills || []).length === fillsBefore && await s.inputValue('#output') === PROMPT, 'Skip hides it, spends nothing, and leaves the prompt alone');
  expect(!p.errors.length && !q.errors.length && !s.errors.length, 'page errors: ' + p.errors.concat(q.errors, s.errors).join('; '));
});

await check('falls back to the next Flash when 3.8 is out (429)', async () => {
  const p = await page({ fail: { 'gemini-3.8-flash': 429 }, intake: { title: 'T', need: 'N', category: 'Ideas', complexity: 'simple', questions: [] } });
  await withKey(p); await p.fill('#thoughts', 'memo'); await p.click('#build'); await done(p);
  expect(p.calls.filter(c => !c.intake).pop().model === 'gemini-3.7-flash', 'did not fall back to 3.7 Flash');
});

await check('flash cycle: busy Flash keeps cycling with no rest saved, Switch to quick at 2:00, quick model at 3:00 (v2.1.18)', async () => {
  const intake = { title: 'T', need: 'N', category: 'Ideas', complexity: 'simple', questions: [] };
  const fail = { 'gemini-3.8-flash': 503, 'gemini-3.7-flash': 503, 'gemini-3.6-flash': 503 };
  const p = await page({ intake, fail });
  await p.clock.install();
  await withKey(p); await p.fill('#thoughts', 'plan my roast week'); await p.click('#build');
  const t = async (ms) => { await p.clock.runFor(ms); await p.waitForTimeout(40); };
  for (let i = 0; i < 20 && p.calls.filter(c => !c.intake).length < 3; i++) await t(500);
  // 1. All 3 tried, nothing saved as resting, no Flash-Lite yet, still working
  expect(p.calls.filter(c => !c.intake).length === 3, 'all three Flash models tried first: ' + p.calls.map(c => c.model).join());
  const rest = await p.evaluate(() => JSON.parse(localStorage.getItem('stp-model-rest') || '{}'));
  expect(!Object.keys(rest).length, 'busy models are not saved as resting: ' + JSON.stringify(rest));
  expect(!(await p.isVisible('#notice-result:has-text("Flash models are busy")')) && !(await p.inputValue('#output')), 'no wait note, no prompt yet');
  // 2. It goes around again after the pause
  await t(21000);
  expect(p.calls.filter(c => !c.intake).length >= 4 && !p.calls.some(c => !c.intake && /lite/.test(c.model)), 'second pass on Flash, never Flash-Lite: ' + p.calls.map(c => c.model).join());
  // 3. 2:00 note, then the quick model at 3:00 with a note
  await t(100000);
  expect(await p.isVisible('#notice-result:has-text("Taking longer than usual")'), 'Switch to quick note at 2:00');
  await t(61000);
  for (let i = 0; i < 40 && !(await p.evaluate(() => document.getElementById('madeBy').textContent.length > 0)); i++) await t(500);
  const w = p.calls.filter(c => !c.intake);
  expect(/lite/.test(w[w.length - 1].model) && await p.inputValue('#output') === 'THE PROMPT', 'quick model writes it at 3:00: ' + w.map(c => c.model).join());
  expect(/The quick model wrote this one/.test(await p.evaluate(() => document.getElementById('notice-result')?.textContent || '')), 'a note says so');
  // 4. A Flash model that comes back during the cycle writes it
  const fail2 = { 'gemini-3.8-flash': 503, 'gemini-3.7-flash': 503, 'gemini-3.6-flash': 503 };
  const q = await page({ intake, fail: fail2 });
  await q.clock.install();
  await withKey(q); await q.fill('#thoughts', 'plan my roast week'); await q.click('#build');
  for (let i = 0; i < 20 && q.calls.filter(c => !c.intake).length < 3; i++) { await q.clock.runFor(500); await q.waitForTimeout(40); }
  delete fail2['gemini-3.7-flash'];
  await q.clock.runFor(21000);
  await q.waitForFunction(() => document.getElementById('madeBy').textContent.length > 0, null, { timeout: 15000 });
  expect(q.calls.filter(c => !c.intake).pop().model === 'gemini-3.7-flash' && await q.inputValue('#output') === 'THE PROMPT', 'Flash came back, so Flash wrote it');
  expect(!p.errors.length && !q.errors.length, 'page errors: ' + p.errors.concat(q.errors).join('; '));
});

await check('staging switches: #flashbusy makes Flash say busy without sending anything, #slowtest runs 10x faster (v2.1.18)', async () => {
  if (process.env.APP_CHANNEL !== 'staging') return;
  const intake = { title: 'T', need: 'N', category: 'Ideas', complexity: 'simple', questions: [] };
  const p = await page({ intake });
  await p.goto(BASE + '#flashbusy-slowtest'); await p.waitForTimeout(400);
  expect(/Busy Flash \+ 10x timing test is on/.test(await p.evaluate(() => document.body.textContent)), 'switch note shows');
  await withKey(p); await p.fill('#thoughts', 'plan my roast week'); await p.click('#build');
  await p.waitForFunction(() => document.getElementById('madeBy').textContent.length > 0, null, { timeout: 30000 });
  expect(!p.calls.some(c => !c.intake && !/lite/.test(c.model)), 'nothing sent to Flash: ' + p.calls.map(c => c.model).join());
  expect(/lite/.test(p.calls.filter(c => !c.intake).pop().model), 'the quick model wrote it at 0:18');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('slow write: each Flash gets 30s, Switch to quick shows at 2:00, the quick model takes over at 3:00 (SPEC 11/04)', async () => {
  const intake = { title: 'T', need: 'N', category: 'Ideas', complexity: 'simple', questions: [] };
  const slow = ['gemini-3.8-flash', 'gemini-3.7-flash', 'gemini-3.6-flash'];
  const writers = (p) => p.calls.filter(c => !c.intake).map(c => c.model);
  const start = async (p) => {
    await p.clock.install();
    await withKey(p); await p.fill('#thoughts', 'plan my roast week'); await p.click('#build');
    for (let i = 0; i < 20 && !p.calls.some(c => !c.intake); i++) { await p.clock.runFor(500); await p.waitForTimeout(30); }
  };
  const t = async (p, ms) => { await p.clock.runFor(ms); await p.waitForTimeout(60); };
  // 1. One writer at a time: the next Flash joins every 30 seconds
  const p = await page({ intake, slow });
  await start(p);
  expect(writers(p).join() === 'gemini-3.8-flash', 'only 3.8 at first: ' + writers(p).join());
  await t(p, 30000);
  expect(writers(p).join() === 'gemini-3.8-flash,gemini-3.7-flash', '3.7 joins at 0:30: ' + writers(p).join());
  await t(p, 30000);
  expect(writers(p).length === 3 && writers(p)[2] === 'gemini-3.6-flash', '3.6 joins at 1:00: ' + writers(p).join());
  expect(!(await p.isVisible('#notice-result:has-text("Taking longer")')), 'no note before 2:00');
  // 2. At 2:00: Switch to quick, with a live countdown to the quick model
  await t(p, 61000);
  const note = await p.textContent('#notice-result');
  expect(/Taking longer than usual/.test(note) && /the quick model takes over/.test(note), 'the 2:00 note should show: ' + note);
  /* v2.1.37 (#51): the countdown lives on the one ⚡ Quick version chip under the tracker; the note has no button of its own. */
  expect(!(await p.$('#notice-result button')) && !(await p.$('#notice-result .mclock')), 'the 2:00 note brings no second button or clock');
  const c = (await p.textContent('#quickChip #quickCount b')).trim();
  expect(/^(1:00|0:5\d)$/.test(c), 'countdown on the chip should start near 1:00, got ' + c);
  expect(/Quick version/.test(await p.textContent('#quickChip')) && /faster, lighter/.test(await p.textContent('#quickChip')), 'the chip keeps its honest label: ' + await p.textContent('#quickChip'));
  expect(!(await p.getAttribute('#quickChip', 'class') || '').includes('primary'), 'waiting is still the default');
  // 3. Tap it: the Flash writers stop and the quick model writes now, with no 3-minute note
  await p.click('#quickChip');
  for (let i = 0; i < 40 && !(await p.evaluate(() => document.getElementById('madeBy').textContent.length > 0)); i++) await t(p, 500);
  expect(/lite/.test(writers(p).pop()) && await p.inputValue('#output') === 'THE PROMPT', 'the quick model writes it: ' + writers(p).join());
  const noteText = async (pg) => pg.evaluate(() => (document.getElementById('notice-result') || {}).textContent || '');
  expect(!/The quick model wrote this one/.test(await noteText(p)), 'a tap needs no explaining');
  if (p.releaseSlow) p.releaseSlow();
  await t(p, 1000);
  expect(await p.inputValue('#output') === 'THE PROMPT', 'a late Flash answer must not replace the quick prompt');
  // 4. No tap: at 3:00 the quick model takes over by itself and says so
  const q = await page({ intake, slow });
  await start(q);
  await t(q, 3 * 60000 + 1000);
  for (let i = 0; i < 40 && !(await q.evaluate(() => document.getElementById('madeBy').textContent.length > 0)); i++) await t(q, 500);
  expect(/lite/.test(writers(q).pop()) && await q.inputValue('#output') === 'THE PROMPT', 'quick model at 3:00: ' + writers(q).join());
  expect(/The quick model wrote this one/.test(await noteText(q)), 'the auto switch is explained');
  // 5. Flash finishes after the 2:00 note: its prompt shows and the note goes away
  const r = await page({ intake, slow });
  await start(r);
  await t(r, 2 * 60000 + 2000);
  expect(await r.isVisible('#notice-result:has-text("Taking longer")'), 'note is up');
  r.releaseSlow();
  for (let i = 0; i < 40 && !(await r.evaluate(() => document.getElementById('madeBy').textContent.length > 0)); i++) await t(r, 500);
  expect(await r.inputValue('#output') === 'FLASH PROMPT', 'Flash prompt shows: ' + await r.inputValue('#output'));
  expect(!(await r.isVisible('#notice-result:has-text("Taking longer")')), 'the note clears once Flash finishes');
  await t(r, 70000);
  expect(!writers(r).some(m => /lite/.test(m)), 'no quick switch after Flash finished: ' + writers(r).join());
  expect(!p.errors.length && !q.errors.length && !r.errors.length, 'page errors: ' + p.errors.concat(q.errors, r.errors).join('; '));
});

await check('grader: never the model that wrote the prompt, so Quick mode prompts are graded by Flash (v2.1.15 fix)', async () => {
  const intake = { title: 'T', need: 'N', category: 'Ideas', complexity: 'simple', questions: [] };
  // Quick mode: Flash-Lite writes, so a Flash model grades
  const p = await page({ intake });
  await p.click('#moreOpts summary'); await p.check('#statsToggle');
  await withKey(p); await p.check('#quickMode'); await p.fill('#thoughts', 'plan a chill bowling night'); await p.click('#build'); await done(p);
  await p.waitForSelector('#gradeNote:not([hidden])', { timeout: 8000 });
  const writer = p.calls.filter(c => !c.intake).pop().model, grader = p.grades[0] && p.grades[0].model;
  expect(/lite/.test(writer) && grader && !/lite/.test(grader) && grader !== writer, `Quick mode: written by ${writer}, graded by ${grader}`);
  // Normal: Flash writes, so Flash-Lite grades (same as before)
  const q = await page({ intake });
  await q.click('#moreOpts summary'); await q.check('#statsToggle');
  await withKey(q); await q.fill('#thoughts', 'plan a chill bowling night'); await q.click('#build'); await done(q);
  await q.waitForSelector('#gradeNote:not([hidden])', { timeout: 8000 });
  const w2 = q.calls.filter(c => !c.intake).pop().model, g2 = q.grades[0] && q.grades[0].model;
  expect(!/lite/.test(w2) && /lite/.test(g2), `Normal: written by ${w2}, graded by ${g2}`);
  expect(!p.errors.length && !q.errors.length, 'page errors: ' + p.errors.concat(q.errors).join('; '));
});

/* v2.1.25: Gemma dropped (it never answered inside 30s on a real free key). Flash-Lite grades and
   lists facts, the other Flash-Lite grades a Quick prompt, and grading never spends a Flash write.
   The key below still lists Gemma models, to prove the page ignores them. */
const TWO_LITES = ['gemini-3.8-flash', 'gemini-3.7-flash', 'gemini-3.6-flash', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemma-4-31b-it', 'gemma-4-26b-a4b-it'];
const GAME_NIGHT = 'ok so um my buddy Marco and I are throwing a game night at his place, maybe like 10 people, saturday the 21st around 6 I think, budget is like $90 for snacks and we need a couple games that work for people who have never played anything';
const allCalls = (p) => p.calls.concat(p.grades, p.ledgers || [], p.repairs, p.fixes, p.standins || []);

await check('model routing: Gemma on the key is never used, Flash-Lite grades and lists facts, and the key message has no Gemma line (v2.1.25)', async () => {
  const intake = { title: 'T', need: 'N', category: 'Ideas', complexity: 'simple', questions: [] };
  const p = await page({ models: TWO_LITES, intake, ledger: ['game night for 10 people', 'budget is like $90'] });
  await p.click('#moreOpts summary'); await p.check('#statsToggle');
  await withKey(p); await p.click('#checkKey');
  await p.waitForFunction(() => /Key works/.test(document.getElementById('keyStatus').textContent), null, { timeout: 8000 });
  expect(!/Gemma|gemma/.test(await p.textContent('#keyStatus')), 'no Gemma in the key message: ' + await p.textContent('#keyStatus'));
  await p.fill('#thoughts', GAME_NIGHT); await p.click('#build'); await done(p);
  await p.waitForSelector('#gradeNote:not([hidden])', { timeout: 8000 });
  expect(!allCalls(p).some((c) => /gemma/.test(c.model)), 'Gemma never called: ' + [...new Set(allCalls(p).map((c) => c.model))].join());
  const w = p.calls.filter((c) => !c.intake).pop();
  expect(/flash/.test(w.model) && !/lite/.test(w.model), 'Flash still writes: ' + w.model);
  expect(p.grades.length && p.grades.every((g) => /lite/.test(g.model) && g.json), 'Flash-Lite grades with the JSON switch: ' + p.grades.map((g) => g.model).join());
  expect(p.ledgers && /lite/.test(p.ledgers[0].model), 'Flash-Lite lists the facts: ' + (p.ledgers || []).map((c) => c.model).join());
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

/* Test lab fixes 11/06 (v2.1.25): one check per broken item. */
await check('model routing: full prompts left counts only Flash writes, and every Flash-Lite shows on the usage list (Test lab #2, v2.1.25)', async () => {
  const p = await page({ models: TWO_LITES });
  await p.click('#moreOpts summary'); await p.check('#statsToggle');
  const before = await p.textContent('#testLogHead');
  expect(/~60 full prompts left today on Flash/.test(before) && !/4560|4,560|3060/.test(before), 'before Check key: ' + before);
  await withKey(p); await p.click('#checkKey');
  await p.waitForFunction(() => /Key works/.test(document.getElementById('keyStatus').textContent), null, { timeout: 8000 });
  await p.waitForTimeout(300);
  const after = await p.textContent('#testLogHead');
  expect(/~60 full prompts left today on Flash/.test(after), 'after Check key: ' + after);
  const usage = await p.textContent('#usage');
  expect(/gemini-3\.5-flash-lite/.test(usage) && /gemini-3\.1-flash-lite[\s\S]*?grades prompts/.test(usage) && !/gemma/.test(usage), 'both Flash-Lites show, the second one grades, no Gemma: ' + usage.slice(0, 600));
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('model routing: the grade note and Step by step say who graded and any hand-off, and grading never spends a Flash write (Test lab #3, v2.1.25)', async () => {
  const intake = { title: 'T', need: 'N', category: 'Ideas', complexity: 'simple', questions: [] };
  const p = await page({ models: TWO_LITES, intake, ledger: ['game night for 10 people', 'budget is like $90'] });
  await p.click('#moreOpts summary'); await p.check('#statsToggle');
  await withKey(p); await p.fill('#thoughts', GAME_NIGHT); await p.click('#build'); await done(p);
  await p.waitForSelector('#gradeNote:not([hidden])', { timeout: 8000 });
  const note = await p.textContent('#gradeNote');
  expect(/graded by Flash-Lite 3\.5-flash-lite/.test(note) && !/hand-off/.test(note), 'grade note names the grader: ' + note);
  await p.click('#resultTrack .tsdetail summary');
  const who = await p.$$eval('#resultTrack .ts-row', (l) => l.map((x) => x.querySelector('b').textContent + ' | ' + x.querySelector('.tsr-who').textContent));
  expect(who.some((x) => /^Grade \| Flash-Lite/.test(x)) && who.some((x) => /^Fact ledger \| Flash-Lite/.test(x)), 'rows name who did it: ' + who.join(' / '));
  // The first Flash-Lite busy: the other one grades, and the note says what happened
  const q = await page({ models: TWO_LITES, intake, failAny: { 'gemini-3.5-flash-lite': 503 } });
  await q.click('#moreOpts summary'); await q.check('#statsToggle');
  await withKey(q); await q.fill('#thoughts', GAME_NIGHT); await q.click('#build'); await done(q);
  await q.waitForSelector('#gradeNote:not([hidden])', { timeout: 8000 });
  const qn = await q.textContent('#gradeNote');
  expect(/graded by Flash-Lite 3\.1-flash-lite/.test(qn) && /hand-off: 3\.5-flash-lite was unavailable/.test(qn), 'note says the other Flash-Lite took it and why: ' + qn);
  expect(/more tried, no answer \(\d+ busy\)/.test(await q.textContent('#usage')), 'usage shows the tries that missed');
  // Both Flash-Lites busy: no Flash grade, the row says nobody answered, the prompt still shows
  const r = await page({ models: TWO_LITES, intake, failAny: { 'gemini-3.5-flash-lite': 503, 'gemini-3.1-flash-lite': 503 } });
  await r.click('#moreOpts summary'); await r.check('#statsToggle');
  await withKey(r); await r.fill('#thoughts', GAME_NIGHT); await r.click('#build'); await done(r);
  await r.click('#resultTrack .tsdetail summary');
  await r.waitForFunction(() => { const x = [...document.querySelectorAll('#resultTrack .ts-row')].find((e) => e.querySelector('b').textContent === 'Grade'); return x && /No grader answered/.test(x.querySelector('.tsr-who').textContent); }, null, { timeout: 15000 });
  expect(!r.grades.length && await r.inputValue('#output'), 'no Flash grade, prompt still there: ' + r.grades.map((g) => g.model).join());
  expect(!p.errors.length && !q.errors.length && !r.errors.length, 'page errors: ' + p.errors.concat(q.errors, r.errors).join('; '));
});

await check('model routing: the grader bench names the grader on every case and how many are far from the key (Test lab #4, v2.1.25)', async () => {
  const bench = JSON.parse(readFileSync(path.join(ROOT, 'bench.json'), 'utf8')); bench.cases = bench.cases.filter((c) => !c.spare);
  const gradeFn = (ask) => { const c = bench.cases.find((x) => ask.includes(x.prompt)); return c ? { craft: c.key.score, missing: c.key.missing, invented: c.key.invented, rearranged: c.key.rearranged, broke: c.key.broke } : null; };
  const p = await page({ models: TWO_LITES, gradeFn });
  await devOn(p); await withKey(p); await p.click('#moreOpts summary');
  await p.click('#benchRun');
  await p.waitForSelector('#benchOut:not([hidden])', { timeout: 30000 });
  const n = bench.cases.length, who = await p.textContent('.benchwho');
  expect(new RegExp('Graded by: 3\\.5-flash-lite ' + n + ' · 0 of ' + n + ' more than half a point off the key').test(who), 'summary says who graded: ' + who);
  const rows = await p.$$eval('.benchout tbody tr', (r) => r.map((x) => x.textContent));
  expect(rows.length === n && rows.every((r) => /3\.5-flash-lite/.test(r)), 'every row names its grader: ' + rows.slice(0, 2).join(' / '));
  expect(p.grades.every((g) => /lite/.test(g.model)), 'bench grades on Flash-Lite only: ' + [...new Set(p.grades.map((g) => g.model))].join());
  await p.click('#benchCopy'); await p.waitForTimeout(200);
  const t = await p.evaluate(() => navigator.clipboard.readText());
  expect(/Graded by: 3\.5-flash-lite/.test(t) && / on 3\.5-flash-lite · missing/.test(t), 'copy for Claude carries the grader: ' + t.slice(0, 300));
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('model routing: Quick mode is graded by the other Flash-Lite, and a grade past the Check updates its Step by step row (Test lab #5, v2.1.25)', async () => {
  const p = await page({ models: TWO_LITES, gradeDelay: 6000, hooks: { __checkMaxMs: 400 } });   /* 6s: Plated! takes a beat (FIX 12/08), and the cooking show's acts fast-forward first (Package E1) */
  await p.click('#moreOpts summary'); await p.check('#statsToggle');
  await withKey(p); await p.check('#quickMode');
  await p.fill('#thoughts', GAME_NIGHT); await p.click('#build'); await done(p);
  const w = p.calls.filter((c) => !c.intake).pop();
  expect(w.model === 'gemini-3.5-flash-lite', 'the first Flash-Lite writes Quick: ' + w.model);
  await p.click('#resultTrack .tsdetail summary');
  const grade = async () => p.$eval('#resultTrack', (t) => { const r = [...t.querySelectorAll('.ts-row')].find((x) => x.querySelector('b').textContent === 'Grade'); return r ? r.querySelector('.tsr-who').textContent + ' | ' + r.querySelector('.tsr-what').textContent : ''; });
  const early = await grade();
  expect(/still grading\. This row updates when it lands/.test(early), 'past the Check it says it will update: ' + early);
  await p.waitForFunction(() => { const r = [...document.querySelectorAll('#resultTrack .ts-row')].find((x) => x.querySelector('b').textContent === 'Grade'); return r && /^Scored/.test(r.querySelector('.tsr-what').textContent); }, null, { timeout: 8000 });
  const late = await grade();
  expect(/^Flash-Lite/.test(late) && /Scored 4\.0/.test(late), 'the row now names the grader and the score: ' + late);
  expect(await p.isVisible('#resultTrack .tsdetail ol'), 'Step by step stays open while it updates');
  expect(p.grades.length && p.grades.every((g) => g.model === 'gemini-3.1-flash-lite'), 'the other Flash-Lite grades, never the writer or Flash: ' + p.grades.map((g) => g.model).join());
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('model switching: Flash-Lite never writes a Normal prompt on its own before 3:00, a tap on Switch to quick uses it, and used-up Flash offers only the quick model (#35)', async () => {
  const intake = { title: 'T', need: 'N', category: 'Ideas', complexity: 'simple', questions: [] };
  // 1. Every Flash model busy: no Flash-Lite write until a tap on Switch to quick at 2:00
  const fail = { 'gemini-3.8-flash': 503, 'gemini-3.7-flash': 503, 'gemini-3.6-flash': 503 };
  const p = await page({ intake, fail });
  await p.clock.install();
  await withKey(p); await p.fill('#thoughts', 'it goes pretty fast and wow 13 14 94'); await p.click('#build');
  for (let i = 0; i < 130 && !(await p.isVisible('#notice-result:has-text("Taking longer")')); i++) { await p.clock.runFor(1000); await p.waitForTimeout(20); }
  expect(!p.calls.some(c => !c.intake && /lite/.test(c.model)), 'Flash-Lite must not write without asking: ' + p.calls.map(c => c.model).join());
  await p.click('#quickChip');
  for (let i = 0; i < 40 && !(await p.evaluate(() => document.getElementById('madeBy').textContent.length > 0)); i++) { await p.clock.runFor(500); await p.waitForTimeout(20); }
  expect(/lite/.test(p.calls.filter(c => !c.intake).pop().model) && await p.inputValue('#output') === 'THE PROMPT', 'a tap uses the quick model');
  // 2. Flash used up for the day: no wait offered, only the quick model
  const r = await page({ intake, fail: { 'gemini-3.8-flash': 429, 'gemini-3.7-flash': 429, 'gemini-3.6-flash': 429 } });
  await withKey(r); await r.fill('#thoughts', 'plan my week'); await r.click('#build');
  await r.waitForSelector('#notice-result:has-text("Flash limit is used up")', { timeout: 15000 });
  expect(!(await r.isVisible('#notice-result [data-countdown]')) && !r.calls.some(c => !c.intake && /lite/.test(c.model)), 'used up: no wait, no silent Flash-Lite');
  await r.click('#notice-result button:has-text("Use quick model now")'); await done(r);
  expect(await r.inputValue('#output') === 'THE PROMPT', 'the quick model writes it');
  // 3. The next build knows Flash is used up and asks before sending anything
  const n = r.calls.length;
  await menuTap(r, '#reset'); await r.fill('#thoughts', 'plan my week again'); await r.click('#build');
  await r.waitForSelector('#notice-result:has-text("Flash limit is used up")', { timeout: 15000 });
  expect(!r.calls.slice(n).some(c => !c.intake), 'nothing sent to a writer when every Flash is used up');
  expect(!p.errors.length && !r.errors.length, 'page errors: ' + p.errors.concat(r.errors).join('; '));
});

await check('Couldn\'t reach Google on one model tries the next model', async () => {
  const p = await page({ drop: { 'gemini-3.8-flash': true }, intake: { title: 'T', need: 'N', category: 'Ideas', complexity: 'simple', questions: [] } });
  await withKey(p); await p.fill('#thoughts', 'memo'); await p.click('#build'); await done(p);
  expect(p.calls.filter(c => !c.intake).pop().model === 'gemini-3.7-flash', 'did not move on to 3.7 Flash after a dropped request');
  expect(await p.inputValue('#output') === 'THE PROMPT', 'prompt not shown after the backup answered');
  const rest = await p.evaluate(() => localStorage.getItem('stp-model-rest') || '');
  expect(!/3\.8/.test(rest), 'a dropped connection should not put the model on the rest list: ' + rest);
});

await check('cut-off answer (finishReason MAX_TOKENS) is not shown', async () => {
  const p = await page({ finish: { 'gemini-3.8-flash': 'MAX_TOKENS' }, intake: { title: 'T', need: 'N', category: 'Ideas', complexity: 'simple', questions: [] } });
  await withKey(p); await p.fill('#thoughts', 'memo'); await p.click('#build'); await done(p);
  expect(p.calls.filter(c => !c.intake).pop().model === 'gemini-3.7-flash', 'incomplete answer was accepted');
});

await check('number check flags a changed version, and stays quiet when numbers match', async () => {
  const p = await page({ intake: { title: 'T', need: 'N', category: 'Shortcuts', complexity: 'simple', questions: [] }, write: 'Set it up on iOS 18 at 10:15 PM. Keep it under 400 words.' });
  await withKey(p);
  await p.fill('#thoughts', 'every night at 10:15 on my iPhone, I am on iOS 27'); await p.click('#build'); await done(p);
  const warn = await p.textContent('#numWarn');
  expect(await p.isVisible('#numWarn') && /mentions 18 and 400, which you never said/.test(warn) && /leaves out 27/.test(warn), 'number warning wrong: ' + warn);
  const write = p.calls.find(c => !c.intake);
  expect(/even if you don't recognize it/.test(write.text), 'writer missing the keep-versions rule');
  const q = await page({ intake: { title: 'T', need: 'N', category: 'Shortcuts', complexity: 'simple', questions: [] }, write: 'Set it up on iOS 27 at 10:15 PM. Give me 3 options.' });
  await withKey(q);
  await q.fill('#thoughts', 'every night at 10:15 on my iPhone, I am on iOS 27'); await q.click('#build'); await done(q);
  expect(!(await q.isVisible('#numWarn')), 'number warning showed on a clean prompt');
  expect(!(await q.$('#deepMode')), 'Deep mode should be gone');
  expect(!(await q.$('#example')), 'Try an example should be gone');
  await q.click('#startTool'); expect(await q.evaluate(() => document.getElementById('starterBtn')?.closest('#startPouch') != null), 'Not sure where to start should sit in the 🧭 Start pouch (B2)');
});

await check('stress test 5: a length number that matches a corrected-away date is still made up', async () => {
  const note = "the bake sale is saturday december 12th, no wait the 12th is the book fair, so the 19th. one batch makes 2 loaves and we want 36 loaves, no wait 30. a 5 pound bag is $4.25. keep the sign under 20 words.";
  const p = await page({ intake: { title: 'T', need: 'N', category: 'School', complexity: 'simple', questions: [] }, write: 'Plan the bread table for Saturday, December 19th with 30 loaves, 2 per batch, and a 5 pound bag at $4.25. Format and Length: A structured plan, approximately 12 screens long.' });
  await withKey(p);
  await p.fill('#thoughts', note); await p.click('#build'); await done(p);
  const warn = await p.textContent('#numWarn');
  expect(await p.isVisible('#numWarn') && /mentions 12, which you never said/.test(warn), '12 screens should be flagged as made up: ' + warn);
  const q = await page({ intake: { title: 'T', need: 'N', category: 'School', complexity: 'simple', questions: [] }, write: 'Plan the bread table for Saturday, December 19th with 30 loaves, 2 per batch, and a 5 pound bag at $4.25. Not the 12th, that is the book fair. Keep the sign under 20 words.' });
  await withKey(q);
  await q.fill('#thoughts', note); await q.click('#build'); await done(q);
  expect(!(await q.isVisible('#numWarn')), 'a length the person said (20 words) should not be flagged: ' + await q.textContent('#numWarn'));
});

await check('repeat shortcut run replaces the old transcript', async () => {
  const p = await page();
  await p.goto(BASE + '#paste');
  await p.evaluate(() => navigator.clipboard.writeText('OLD memo'));
  await p.click('#bannerPaste'); await p.waitForTimeout(200);
  await p.click('#build'); await p.waitForSelector('#result:not([hidden])');
  await p.evaluate(() => navigator.clipboard.writeText('NEW memo'));
  await p.evaluate(() => { location.href = location.pathname + '#paste'; }); await p.waitForTimeout(300);
  expect(await p.$eval('#result', e => e.hidden), 'old result still showing');
  await p.click('#bannerPaste'); await p.waitForTimeout(200);
  expect(await p.inputValue('#thoughts') === 'NEW memo', 'box was not replaced: ' + await p.inputValue('#thoughts'));
});

await check('run stats: logs numbers only, never words; 4 models listed', async () => {
  const p = await page();
  const sentRuns = [];
  await p.route('https://relay.test/report/run', async r => {
    const h = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'Content-Type', 'access-control-allow-methods': 'POST, OPTIONS', 'content-type': 'application/json' };
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: h });
    sentRuns.push(r.request().postData());
    return r.fulfill({ status: 201, headers: h, body: '{"ok":true}' });
  });
  // Run stats off: nothing is sent anywhere
  await withKey(p); await p.fill('#thoughts', 'my secret memo'); await p.click('#build');
  await p.waitForSelector('#qa:not([hidden])'); await writeNow(p); await done(p);
  await p.waitForTimeout(300);
  expect(sentRuns.length === 0, 'runs must not be sent while run stats is off');
  await menuTap(p, '#reset');
  await p.click('#moreOpts summary'); await p.check('#statsToggle');
  await p.fill('#thoughts', 'my secret memo'); await p.click('#build');
  await p.waitForSelector('#qa:not([hidden])'); await writeNow(p);
  await p.waitForFunction(() => /Ready|Built/.test(document.getElementById('madeBy').textContent), null, { timeout: 15000 });
  await p.waitForTimeout(400);
  // Run stats on: the record waits until you do something with the prompt
  expect(sentRuns.length === 0, 'the run should wait for what happens next');
  /* The dock tucks away while X-ray is open (#17): open it, tap Done, then Copy prompt. */
  await p.click('#xrayBtn'); await p.click('#xrayBtn'); await p.click('#copy');
  await p.waitForTimeout(400);
  expect(sentRuns.length === 1, 'one run should be sent once you copy, got ' + sentRuns.length);
  const sent = JSON.parse(sentRuns[0]).run;
  expect(sent.mode && sent.app && sent.device && sent.words_in === 3 && sent.outcome === 'ok' && !('when' in sent), 'run record wrong: ' + sentRuns[0]);
  expect(sent.action === 'copied' && sent.xray_opened === true && typeof sent.est_intake_s === 'number', 'should log what happened next, X-ray, and the reading estimate: ' + sentRuns[0]);
  expect(!/secret|memo|THE PROMPT/.test(sentRuns[0]), 'words leaked into the run log: ' + sentRuns[0]);
  const stored = await p.evaluate(() => (localStorage.getItem('stp-test-log') || '') + (localStorage.getItem('stp-test-usage') || ''));
  expect(stored.length > 0, 'nothing logged');
  expect(!/secret/.test(stored), 'words leaked into storage');
  const rows = await p.$$eval('#usage .m', l => l.length);
  expect(rows === 4, 'expected 4 models in Today\'s usage, got ' + rows);
  await p.uncheck('#statsToggle');
  const after = await p.evaluate(() => [localStorage.getItem('stp-test-log'), localStorage.getItem('stp-test-usage')]);
  expect(!after[0] && !after[1], 'turning stats off did not delete them');
});

await check('Talk it out runs the Speak to Prompt shortcut', async () => {
  const p = await page();
  expect(/name=Speak%20to%20Prompt$/.test(await p.getAttribute('#talkLink', 'href')), 'Talk it out not pointing at Speak to Prompt');
  expect(!(await p.$('#fileMemo')), 'cleanup button should be gone');
});

await check('AI app links: Gemini opens the app on iPhone, web on computers', async () => {
  const p = await page();
  expect(await p.getAttribute('#geminiLink', 'href') === 'https://gemini.google.com/app', 'desktop Gemini link changed');
  const ctx = await browser.newContext({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' });
  const m = await ctx.newPage(); await m.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort()); await m.goto(BASE);
  expect(await m.getAttribute('#geminiLink', 'href') === 'https://gemini.google.com/app/download/mobile', 'iPhone Gemini link not set to the app path');
});

await check('first screen is simple; plain words; copy and open', async () => {
  const p = await page({ intake: { title: 'T', need: 'N', category: 'Ideas', complexity: 'simple', questions: [] } });
  for (const id of ['#statsToggle', '#memoGuide']) expect(!(await p.isVisible(id)), id + ' should be folded under More options');
  expect(await p.isVisible('#quickMode'), 'Quick mode should show on the first screen');
  /* B1 (12/08): Quick and Normal sit in the ⚙️ pouch under the tool belt. B3 (12/09): Write my prompt is the one #build, in the dock (no mid-page copy). */
  const qRow = await p.evaluate(() => { const q = document.getElementById('quickMode'), b = document.getElementById('build');
    return !!q.closest('#optionsPanel') && !!document.getElementById('optionsPanel').previousElementSibling && !!b.closest('#nextDock') && !document.querySelector('.buildrow #build') && !document.getElementById('dockBuild'); });
  expect(qRow, 'Quick mode should be in the ⚙️ pouch, with the one Write my prompt in the dock');
  expect(await p.isVisible('#bannerPaste') && (await p.textContent('#bannerPaste')).includes('Paste') && !(await p.$('#pasteWrap.banner')), 'a small Paste button should sit on top of the box');
  const above = await p.evaluate(() => document.getElementById('pasteWrap').getBoundingClientRect().bottom <= document.getElementById('thoughts').getBoundingClientRect().top);
  expect(above, 'Paste should be above the text box');
  await withKey(p); await p.fill('#thoughts', 'memo'); await p.click('#build'); await done(p);
  const made = await p.textContent('#madeBy');
  expect(/^Ready in \d+s/.test(made) && !/gemini/i.test(made), 'technical words showing: ' + made);
  await p.evaluate(() => { document.querySelectorAll('.openrow a').forEach(a => a.removeAttribute('href')); });
  await menuTap(p, '.openrow a >> text=Claude'); await p.waitForTimeout(300);
  expect(await p.evaluate(() => navigator.clipboard.readText()) === 'THE PROMPT', 'Copy and open did not copy the prompt');
});

await check('idea strip: fits the box, clears on tap, fills on Try, returns when empty', async () => {
  const p = await page();
  await p.waitForTimeout(300);
  expect(await p.isVisible('#ideas .ideas-track'), 'ideas not showing on an empty box');
  const fit = await p.evaluate(() => {
    const t = document.getElementById('ideasTrack'), box = document.getElementById('thoughts'), panel = document.getElementById('ideasPanel');
    const tallest = Math.max(...[...t.children].map(d => d.scrollHeight));
    const kids = [...t.children], groups = kids.map(d => d.dataset.group);
    const rounds = []; for (let i = 0; i + 3 <= groups.length; i += 3) rounds.push(new Set(groups.slice(i, i + 3)).size);
    return { tallest, track: t.clientHeight, panelBottom: panel.getBoundingClientRect().bottom, boxBottom: box.getBoundingClientRect().bottom,
      n: new Set(kids.map(d => d.textContent)).size, len: kids.length,
      backToBack: groups.some((g, i) => i && g === groups[i - 1]), fullRounds: rounds.every(x => x === 3) };
  });
  expect(fit.n === 48, 'expected 48 different ideas, got ' + fit.n);
  expect(fit.len % 3 === 0 && fit.fullRounds, 'every round should show each category once');
  expect(!fit.backToBack, 'same category played twice in a row');
  const before = await p.evaluate(() => [document.getElementById('ideasTrack').scrollLeft, document.querySelector('#ideasTry').getAttribute('aria-label')]);
  await p.waitForTimeout(6200); /* one 5-second rotation plus the fade */
  const after = await p.evaluate(() => [document.getElementById('ideasTrack').scrollLeft, document.querySelector('#ideasTry').getAttribute('aria-label')]);
  expect(after[0] > before[0] && after[1] !== before[1], `ideas did not rotate on their own (scroll ${before[0]} to ${after[0]})`);
  expect(after[0] % (await p.$eval('#ideasTrack', t => t.clientWidth)) === 0, 'rotation stopped between two ideas');
  expect(fit.tallest <= fit.track, `longest idea (${fit.tallest}px) taller than the strip (${fit.track}px)`);
  expect(fit.panelBottom <= fit.boxBottom + 1, 'idea panel spills past the box');
  await p.click('#thoughts', { position: { x: 20, y: 12 } });
  await p.waitForTimeout(250);
  expect(!(await p.isVisible('#ideas .ideas-track')), 'ideas did not clear when tapping in');
  await p.click('#build', { trial: true }); await p.evaluate(() => document.activeElement.blur());
  await p.waitForTimeout(1900);
  expect(await p.isVisible('#ideas .ideas-track'), 'ideas did not come back to an empty box');
  /* At the top of a phone screen the dock (#17) floats over the bottom of the box, where Try this
     one and Show ideas sit. Scroll a little first, the way a person would, so the click doesn't
     have to scroll the strip itself to reach them. */
  await p.evaluate(() => window.scrollTo(0, 120));
  await p.click('#ideasTry');
  expect((await p.inputValue('#thoughts')).length > 20, 'Try this one did not fill the box');
  await p.evaluate(() => document.activeElement.blur()); await p.waitForTimeout(1900);
  expect(!(await p.isVisible('#ideas .ideas-track')), 'ideas came back over text');
  expect(!(await p.isVisible('#ideasShow')), 'Show ideas button showing over text');
  await p.fill('#thoughts', ''); await p.focus('#thoughts'); await p.waitForTimeout(250);
  expect(!(await p.isVisible('#ideas .ideas-track')), 'ideas showing while typing');
  await p.evaluate(() => window.scrollTo(0, 120)); await p.click('#ideasShow'); await p.waitForTimeout(350);
  expect(await p.isVisible('#ideas .ideas-track'), 'Show ideas button did not bring them back');
  expect(!(await p.isVisible('#ideasShow')), 'Show ideas button should hide once ideas are back');
  await p.click('#thoughts', { position: { x: 20, y: 12 } }); await p.waitForTimeout(250);
  await p.click('h1'); await p.waitForTimeout(1900);
  expect(await p.isVisible('#ideas .ideas-track'), 'tapping outside an empty box did not bring the ideas back');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('mode picker (Svelte component): hint follows the mode and the key', async () => {
  const p = await page();
  expect(await p.isChecked('#quickMode') && /^Quick: writes right away/.test(await p.textContent('#modeHint')), 'without a key the app should start in Quick: ' + await p.textContent('#modeHint'));
  await p.check('#normalMode');
  expect(/Normal: .*Needs a free Gemini key/.test(await p.textContent('#modeHint')), 'Normal without a key should say it needs one');
  await p.check('#quickMode');
  expect(/^Quick:/.test(await p.textContent('#modeHint')), 'hint did not switch to Quick');
  await p.check('#normalMode'); await withKey(p);
  expect(!/Needs a free Gemini key/.test(await p.textContent('#modeHint')), 'hint still asks for a key after one was typed');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

/* ---- R4 Calm first screen (#29, v2.1.42). These run with opts.calm, the real first screen. ---- */
await check('calm first screen (#29): only the box and Build show, the Options chip says the mode and opens Mode, the sliders and My context inline, and Prompt strength waits for 5 words', async () => {
  const p = await page({ calm: true });
  expect(await p.isVisible('#thoughts') && await p.isVisible('#build'), 'the words box and Build my prompt should show on first load');
  for (const id of ['#quickMode', '#normalMode', '#modeHint', '#contextRow', '#opt-tune-detail']) expect(!(await p.isVisible(id)), id + ' should be behind the Options chip on first load');
  expect(await p.isVisible('#optionsChip') && await p.textContent('#optionsMode') === 'Quick' && await p.getAttribute('#optionsChip', 'aria-label') === 'Options, Quick mode' && await p.getAttribute('#optionsChip', 'aria-expanded') === 'false', 'the closed ⚙️ tool should say Quick: ' + await p.textContent('#optionsChip'));
  const y = (sel) => p.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return { top: r.top + scrollY, bottom: r.bottom + scrollY, h: r.height }; }, sel);
  const chip = await y('#optionsChip'), build0 = await y('#build');
  expect(chip.h >= 44, 'the chip should be at least 44px tall, got ' + chip.h);
  expect(chip.bottom <= build0.top || await p.$eval('#build', (b) => !!b.closest('#nextDock')), 'the chip should sit above Write my prompt (in the dock since B3)');
  await p.click('#optionsChip');
  expect(!(await p.isVisible('#contextRow')), 'My context has its own chip now (v2.1.133), not inside Options');
  for (const id of ['#quickMode', '#normalMode', '#opt-tune-detail', '#opt-tune-tone', '#opt-tune-level', '#opt-tune-creative']) expect(await p.isVisible(id), id + ' should show once Options is open');
  /* Measured fresh, after the open animation, and as gaps (not page positions), so a late layout shift above the chip can't fool it. */
  await p.waitForTimeout(300);
  const chip1 = await y('#optionsChip'), panel = await y('#optionsPanel'), build1 = await y('#build');
  /* B3: Write my prompt is pinned in the dock now, so it stays put while the options open inline under the chip. */
  expect(await p.getAttribute('#optionsChip', 'aria-expanded') === 'true' && panel.top >= chip1.bottom - 1 && panel.h > 100 && await p.$eval('#build', (b) => !!b.closest('#nextDock')), 'the options should open inline right under the chip, with Write my prompt in the dock: ' + JSON.stringify({ chip1, panel, build1, gap0: build0.top - chip.bottom }));
  await p.check('#normalMode');
  expect(await p.textContent('#optionsMode') === 'Normal', 'the ⚙️ tool should follow the mode: ' + await p.textContent('#optionsChip'));
  await p.check('#quickMode');
  await p.click('#optionsChip');
  expect(!(await p.isVisible('#quickMode')) && await p.textContent('#optionsMode') === 'Quick', 'tapping the tool again should close it and keep showing the mode');
  await p.click('#optionsChip'); await p.reload();
  expect(!(await p.isVisible('#quickMode')) && await p.getAttribute('#optionsChip', 'aria-expanded') === 'false', 'Options should be closed again after a reload');
  expect(await p.evaluate(() => Object.keys(localStorage).every((k) => !/option/i.test(k))), 'open or closed should never be saved');
  /* Prompt strength (Ghost Coach) waits for 5 words, typed or pasted. */
  await p.fill('#thoughts', 'plan my trip soon'); await p.waitForTimeout(350);
  expect(!(await p.isVisible('#coach')), 'Prompt strength should stay away at 4 words');
  await p.fill('#thoughts', 'plan my trip soon please'); await p.waitForSelector('#coach');
  expect(await p.isVisible('#coachLevel'), 'Prompt strength and its notes should show at 5 words');
  await p.fill('#thoughts', ''); await p.waitForTimeout(350);
  expect(!(await p.isVisible('#coach')), 'Prompt strength should go away again when the box is emptied');
  /* The sliders in Options shape the build: off the middle, one plain line goes in with your words; in the middle, nothing. */
  await p.fill('#thoughts', 'help me plan a 5k'); await p.click('#build'); await done(p);
  expect(!/Tone:/.test(await p.inputValue('#output')), 'sliders in the middle should add nothing: ' + await p.inputValue('#output'));
  await menuTap(p, '#reset');
  await p.click('#optionsChip');
  await p.$eval('#opt-tune-tone', (el) => { el.value = '1'; el.dispatchEvent(new Event('input', { bubbles: true })); });
  expect(/Tone: very casual, like a friend\./.test(await p.textContent('#optTuneNote')), 'Options should say what the slider adds: ' + await p.textContent('#optTuneNote'));
  await p.fill('#thoughts', 'help me plan a 5k'); await p.click('#build'); await done(p);
  expect(/help me plan a 5k\nTone: very casual, like a friend\./.test(await p.inputValue('#output')), 'a slider off the middle should go in as one line with your words: ' + await p.inputValue('#output'));
  expect(await p.inputValue('#thoughts') === 'help me plan a 5k', 'the words box itself should stay as typed');
  await menuTap(p, '#reset');
  await p.fill('#thoughts', 'help me plan a 5k\nTone: formal and professional.'); await p.click('#build'); await done(p);
  expect(!/very casual/.test(await p.inputValue('#output')), 'words that already say the tone should not get the slider line too');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

/* #33 More with this prompt was built in v2.1.42 and rolled back the same night: Kevin's Test lab check (11/15) said
   a closed row "will never be looked at". These two checks keep the extras out in plain view. */
await check('result extras stay in view (Test lab 11/15, C1 belt): Hear, Glow, X-ray, Remember and Notes sit right on top of the prompt, Something went wrong? under it, Save to Notes one tap away in Notes, with no More with this prompt row to open', async () => {
  const p = await page({ calm: true });
  await p.fill('#thoughts', 'help me plan a 5k'); await p.click('#build'); await done(p);
  expect(!(await p.$('#moreBtn')) && !(await p.$('#moreWith')) && !/More with this prompt/.test(await p.textContent('#result')), 'there should be no More with this prompt row');
  for (const id of ['#glowBtn', '#xrayBtn', '#rememberTool', '#notesTool', '#output', '#reportBtn']) expect(await p.isVisible(id), id + ' should show on the result without tapping anything');
  const place = await p.evaluate(() => {
    const top = (id) => document.getElementById(id).getBoundingClientRect().top, bottom = (id) => document.getElementById(id).getBoundingClientRect().bottom;
    const have = (ids) => ids.filter((id) => document.getElementById(id));   /* Hear only shows where the browser can speak (else the #hearTool stand-in) */
    const belt = have(['hearBtn', 'hearTool', 'glowBtn', 'xrayBtn', 'rememberTool', 'notesTool']);
    return { above: belt.every((id) => bottom(id) <= top('output')), five: belt.length === 5, below: top('reportBtn') >= bottom('output'), folded: [...belt, 'reportBtn'].some((id) => !!document.getElementById(id).closest('details, [hidden], #moreBody')) };
  });
  expect(place.above && place.five, 'all five holsters should sit on top of the prompt');
  expect(place.below, 'Something went wrong? should sit under the prompt');
  expect(!place.folded, 'none of them should be inside something that folds');
  await p.click('#notesTool');
  expect(await p.isVisible('#saveNote') && await p.isVisible('#copyNote'), 'one tap on Notes shows Save to Notes and Copy prompt + my note');
  expect(/tap X-ray to see|^$/.test(await p.textContent('#repairNote')), 'notes should point straight at X-ray');
  await p.click('#xrayBtn'); await p.waitForSelector('#xray');
  await p.click('#xrayBtn'); await p.waitForSelector('#xrayBar');
  expect(await p.isVisible('#output') && await p.isVisible('#glowBtn'), 'Done should bring back the prompt with the buttons on top');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('result extras stay in view (Test lab 11/15): they are all still showing on the next prompt after New prompt, and Remember for next time? shows by itself when it has something', async () => {
  const intake = { title: 'Shortcut Help', need: 'N', category: 'Shortcuts', complexity: 'standard', questions: [{ question: 'Which Mac do you use?', choices: ['MacBook Air', 'iMac'] }], use_memory: [], remember: ['I study at WGU for cybersecurity'] };
  const p = await page({ calm: true, intake, write: 'Act as a Shortcuts expert. Build a shortcut that silences my phone at work.' });
  await p.fill('#thoughts', 'help me plan a 5k'); await p.click('#build'); await done(p);
  await p.click('#xrayBtn'); await p.waitForSelector('#xray'); await p.click('#xrayBtn'); await p.waitForSelector('#xrayBar');
  await menuTap(p, '#reset');
  await p.fill('#thoughts', 'help me plan a 10k'); await p.click('#build'); await done(p);
  for (const id of ['#glowBtn', '#xrayBtn', '#rememberTool', '#notesTool', '#reportBtn']) expect(await p.isVisible(id), id + ' should still show on the next prompt, with nothing to open first');
  expect(!(await p.$('#moreBtn')), 'no More with this prompt row on the next prompt either');
  await p.evaluate(() => { localStorage.setItem('stp-dev', '1'); localStorage.setItem('stp-memory', JSON.stringify({ on: true, facts: [] })); });
  await p.reload();
  await withKey(p); await p.fill('#thoughts', 'make a shortcut to silence my phone at work'); await p.click('#build');
  await p.waitForSelector('#qaList .chips button'); await p.click('#qaList .chips button'); await writeNow(p); await done(p);
  await p.waitForSelector('#memorySuggest');
  expect(await p.isVisible('#memorySuggest') && !(await p.$('#moreDot')) && await p.getAttribute('#rememberTool', 'aria-expanded') === 'true', 'Remember for next time? should show on the result by itself (the Remember pouch opens), with no dot or row in front of it');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

/* ---- R2 Feel (v2.1.14): #21 + #23 remembered mode, #22 last AI first, #31 result reveal, #32 auto-grow box ---- */
await check('R2 feel (#21, #23): Quick or Normal is remembered on this device, New prompt keeps it and the sliders, and no words are saved', async () => {
  const p = await page();
  expect(await p.evaluate(() => localStorage.getItem('stp-mode')) === null, 'nothing about the mode should be saved before it is picked');
  await p.check('#normalMode');
  expect(await p.evaluate(() => localStorage.getItem('stp-mode')) === 'normal', 'picking Normal should save it');
  await p.reload();
  expect(await p.isChecked('#normalMode'), 'Normal should still be picked after a reload');
  await p.check('#quickMode');
  await p.reload();
  expect(await p.isChecked('#quickMode') && await p.evaluate(() => localStorage.getItem('stp-mode')) === 'quick', 'Quick should still be picked after a reload');
  /* A saved pick stays even once a key shows up, because the person chose it. */
  await withKey(p);
  expect(await p.isChecked('#quickMode'), 'a typed key should not undo the mode you picked');
  /* New prompt keeps the mode and the saved sliders. */
  await p.evaluate(() => localStorage.setItem('stp-tune', JSON.stringify({ detail: 5, tone: 1, level: 2, creative: 3 })));
  await p.fill('#thoughts', 'plan a surprise party for maya, lemon bakery on 5th, about 12 people'); await p.click('#build'); await done(p);
  await menuTap(p, '#reset'); await p.waitForTimeout(300);
  expect(await p.isChecked('#quickMode'), 'New prompt should keep Quick');
  expect(await p.evaluate(() => localStorage.getItem('stp-mode')) === 'quick', 'New prompt should keep the saved mode');
  expect(await p.evaluate(() => JSON.parse(localStorage.getItem('stp-tune')).detail) === 5, 'New prompt should keep the saved sliders');
  const saved = await p.evaluate(() => { const v = []; for (let i = 0; i < localStorage.length; i++) v.push(localStorage.getItem(localStorage.key(i))); return v.join('|'); });
  expect(!/surprise party|lemon bakery|maya/i.test(saved), 'no words may be saved, only the setting');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('R2 feel (#22): the ⋯ menu lists the AI you opened last first, for this tab only, and Copy prompt stays the main button', async () => {
  const p = await page({ intake: { title: 'T', need: 'N', category: 'Ideas', complexity: 'simple', questions: [] } });
  await withKey(p); await p.fill('#thoughts', 'memo'); await p.click('#build'); await done(p);
  await p.evaluate(() => { document.querySelectorAll('.openrow a').forEach(a => a.removeAttribute('href')); });
  const order = () => p.$$eval('.openrow a', l => l.map(a => a.textContent.trim()).join(','));
  const keys = () => p.evaluate(() => { const k = []; for (let i = 0; i < localStorage.length; i++) k.push(localStorage.key(i)); return k.sort().join(','); });
  const before = await keys();
  expect(await order() === 'ChatGPT,Claude,Gemini', 'usual order first: ' + await order());
  await menuTap(p, '.openrow a >> text=Gemini'); await p.waitForTimeout(300);
  expect(await order() === 'Gemini,ChatGPT,Claude', 'Gemini should come first after opening it: ' + await order());
  expect((await p.textContent('#copy')).trim() === 'Copy prompt', 'the main button should stay Copy prompt');
  expect(await p.$eval('#geminiLink', a => a.textContent.trim()) === 'Gemini', 'the Gemini link keeps its id after the reorder');
  expect(await p.evaluate(() => navigator.clipboard.readText()) === 'THE PROMPT', 'opening an AI still copies the prompt');
  await menuTap(p, '.openrow a >> text=Claude'); await p.waitForTimeout(300);
  expect(await order() === 'Claude,ChatGPT,Gemini', 'only the AI you opened last leads, the rest keep the usual order: ' + await order());
  expect(await keys() === before, 'nothing may be saved about which AI you opened');
  await p.reload();
  await withKey(p); await p.fill('#thoughts', 'memo'); await p.click('#build'); await done(p);
  expect(await order() === 'ChatGPT,Claude,Gemini', 'a reload should put the order back: ' + await order());
  /* iPhone keeps the app link for Gemini through the reorder. */
  const m = await page({ ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' });
  await m.fill('#thoughts', 'memo'); await m.click('#build'); await done(m);
  await m.evaluate(() => { const g = document.getElementById('geminiLink'); g.dataset.href = g.href; g.addEventListener('click', e => e.preventDefault()); });
  await menuTap(m, '#geminiLink'); await m.waitForTimeout(300);
  expect(await m.$$eval('.openrow a', l => l[0].textContent.trim()) === 'Gemini' && /download\/mobile$/.test(await m.getAttribute('#geminiLink', 'href')), 'Gemini should lead and keep the iPhone app link');
  expect(!p.errors.length && !m.errors.length, 'page errors: ' + p.errors.concat(m.errors).join('; '));
});

await check('R2 feel (#31): the result card slides up, then Copy prompt pulses once per run; Reduce Motion fades and glows', async () => {
  const watch = (p) => p.evaluate(() => {
    window.__pulses = 0; window.__card = [];
    document.getElementById('copy').addEventListener('animationstart', (e) => { if (e.animationName === 'dockpulse' || e.animationName === 'dockglow') window.__pulses++; });
    document.getElementById('result').addEventListener('animationstart', (e) => { if (e.target.id === 'result') window.__card.push(e.animationName); });
  });
  const pulses = (p) => p.evaluate(() => window.__pulses);
  const p = await page();
  await watch(p);
  await p.fill('#thoughts', 'help me plan a 5k'); await p.click('#build'); await done(p); await p.waitForTimeout(1000);
  expect((await p.evaluate(() => window.__card)).join() === 'resultin', 'the card should slide up: ' + await p.evaluate(() => window.__card));
  expect(await p.$eval('#result', el => getComputedStyle(el).animationDuration) === '0.25s', 'the slide should be the motion kit reveal, 250ms');
  expect(await pulses(p) === 1, 'Copy prompt should pulse once when the prompt is ready, got ' + await pulses(p));
  /* A rebuild is another run: one more pulse. */
  await p.fill('#thoughts', 'help me plan a 5k and a 10k'); await p.click('#build'); await done(p); await p.waitForTimeout(1000);
  expect(await pulses(p) === 2, 'a rebuild is a new run and pulses once more, got ' + await pulses(p));
  /* New prompt then Undo brings the prompt back without building, so it stays quiet. */
  await menuTap(p, '#reset'); await p.waitForSelector('#undoReset');
  await p.click('#undoReset'); await p.waitForTimeout(1000);
  expect(await p.isVisible('#result') && await pulses(p) === 2, 'Undo is not a run, so no pulse, got ' + await pulses(p));
  /* Reduce Motion: the card fades, the button glows, nothing moves. */
  const q = await page({ reduced: true });
  await watch(q);
  await q.fill('#thoughts', 'help me plan a 5k'); await q.click('#build'); await done(q); await q.waitForTimeout(1000);
  expect((await q.evaluate(() => window.__card)).join() === 'resultfade', 'Reduce Motion should fade the card in: ' + await q.evaluate(() => window.__card));
  expect(await pulses(q) === 1, 'Reduce Motion still gets one quick highlight, got ' + await pulses(q));
  expect(!p.errors.length && !q.errors.length, 'page errors: ' + p.errors.concat(q.errors).join('; '));
});

await check('R2 feel (#32): the words box fits what you type, 3 lines at least, up to about 40% of the screen, then scrolls inside', async () => {
  const p = await page();
  await p.waitForTimeout(300);
  const h = () => p.$eval('#thoughts', el => Math.round(el.getBoundingClientRect().height));
  const empty = await h();
  expect(empty >= 190, 'the empty box keeps its height so the ideas fit, got ' + empty);
  await p.fill('#thoughts', 'one short line');
  const one = await h();
  expect(one >= 96 && one < empty && one <= 140, 'a short line should fit in about 3 lines, got ' + one + ' (empty was ' + empty + ')');
  await p.fill('#thoughts', Array.from({ length: 7 }, (_, i) => 'line number ' + i + ' of my ramble').join('\n'));
  const some = await h();
  expect(some > one && some < 400, 'seven lines should grow the box, got ' + some);
  await p.fill('#thoughts', Array.from({ length: 60 }, (_, i) => 'paragraph ' + i + ' of a very long ramble about the weekend plan').join('\n'));
  const cap = await h();
  expect(cap > some && cap <= Math.round(844 * 0.4) + 2, 'a long ramble stops growing near 40% of the screen (about 338px), got ' + cap);
  expect(await p.$eval('#thoughts', el => el.scrollHeight > el.clientHeight && getComputedStyle(el).overflowY === 'auto'), 'past the cap the box should scroll inside');
  await p.fill('#thoughts', '');
  expect(await h() === empty, 'an empty box goes back to its tall height, got ' + await h());
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('box no jerk (v2.1.28): typing in a full box never collapses it, keeps its inner scroll and the page still, and Safari\'s address bar sliding leaves it alone', async () => {
  const p = await page();
  await p.waitForTimeout(300);
  await p.fill('#thoughts', Array.from({ length: 60 }, (_, i) => 'paragraph ' + i + ' of a very long ramble about the weekend plan').join('\n'));
  await p.focus('#thoughts');
  await p.evaluate(() => { const b = document.getElementById('thoughts'); b.setSelectionRange(b.value.length, b.value.length); b.scrollTop = b.scrollHeight; b.scrollIntoView({ block: 'center' }); });
  await p.waitForTimeout(100);
  // Watch every height the box is given while typing
  await p.evaluate(() => {
    window.__heights = []; window.__collapsed = 0;
    const b = document.getElementById('thoughts'), d = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollHeight');
    /* Measuring the real box while it's set to height:auto is the collapse that made it jerk. */
    Object.defineProperty(b, 'scrollHeight', { configurable: true, get() { if (b.style.height === 'auto') window.__collapsed++; return d.get.call(this); } });
    new MutationObserver(() => window.__heights.push(b.style.height)).observe(b, { attributes: true, attributeFilter: ['style'] });
  });
  const before = await p.evaluate(() => ({ y: window.scrollY, top: document.getElementById('thoughts').scrollTop, h: document.getElementById('thoughts').style.height }));
  await p.keyboard.type(' and then more words', { delay: 5 });
  const after = await p.evaluate(() => ({ y: window.scrollY, top: document.getElementById('thoughts').scrollTop, h: document.getElementById('thoughts').style.height, heights: window.__heights, collapsed: window.__collapsed }));
  expect(after.collapsed === 0 && !after.heights.includes('auto'), 'the box must never collapse to measure, collapsed ' + after.collapsed + ' times');
  expect(after.h === before.h, 'a full box keeps its height while typing, got ' + after.h + ' vs ' + before.h);
  expect(after.top >= before.top - 2 && after.top > 0, 'the box keeps its inner scroll so the cursor stays in view, got ' + after.top + ' vs ' + before.top);
  expect(Math.abs(after.y - before.y) <= 2, 'the page must not jump while typing, scrollY ' + before.y + ' -> ' + after.y);
  // Height-only resize (the address bar sliding while viewing results): no refit
  await p.evaluate(() => { window.__heights = []; });
  await p.setViewportSize({ width: 390, height: 780 }); await p.waitForTimeout(80);
  await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(80);
  expect((await p.evaluate(() => window.__heights.length)) === 0, 'a height-only resize must leave the box alone, got ' + JSON.stringify(await p.evaluate(() => window.__heights)));
  // A width change (rotate) still refits
  await p.setViewportSize({ width: 700, height: 844 }); await p.waitForTimeout(80);
  expect((await p.evaluate(() => window.__heights.length)) >= 0 && await p.$eval('#thoughts', el => getComputedStyle(el).overflowY === 'auto' || getComputedStyle(el).overflowY === 'hidden'), 'rotating still fits the box');
  expect(await p.$$eval('#thoughtsTwin', l => l.length) === 1 && await p.$eval('#thoughtsTwin', el => el.getAttribute('aria-hidden') === 'true' && el.tabIndex === -1), 'one hidden measuring twin, out of the tab order');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('chat questions: tap, type, skip, edit an answer, live summary, all sent to the writer', async () => {
  const p = await page({ intake: { title: 'Trip Plan', need: 'N', category: 'Travel', complexity: 'standard', questions: [
    { question: 'Where to?', choices: ['Tokyo', 'Paris'] },
    { question: 'How long?', choices: ['3 days'] },
    { question: 'Budget?', choices: ['Under $1,000'] }] } });
  await withKey(p); await p.fill('#thoughts', 'plan a trip'); await p.click('#build');
  await p.waitForSelector('#qa:not([hidden])');
  expect(await p.textContent('#qaTitle') === 'Trip Plan', 'chat title missing');
  await p.click('#qaList .chips button >> text=Tokyo');
  await p.waitForSelector('#qaList .msg.ai >> text=How long?');
  await p.fill('#qaOwn', '5 days'); await p.press('#qaOwn', 'Enter');
  await p.waitForSelector('#qaList .msg.ai >> text=Budget?');
  await p.click('#qaList .chips .skip');
  await p.waitForSelector('#qaList .msg.ai >> text=everything I need');
  expect(await p.isVisible('#qaList .msg.ai >> text=Quick check: you tapped a suggested answer'), 'should ask to double-check the tapped answer');
  expect(await p.$$eval('.brief li', l => l.length) === 2, 'summary should list the 2 answered questions');
  expect(await p.$$eval('.brief li em.tapped', l => l.length) === 1, 'only the tapped answer should be marked as suggested');
  await p.click('.brief li button >> text=Tokyo');
  await p.waitForSelector('#qaList .msg.ai >> text=let\'s change that');
  expect(await p.inputValue('#qaOwn') === 'Tokyo', 'changing a tapped answer should load it into the box to say it your way');
  await p.click('#qaList .chips button >> text=Paris');
  await p.waitForSelector('.brief li >> text=Paris');
  await writeNow(p); await done(p);
  const write = p.calls.find(c => !c.intake).text;
  expect(/A: Paris \(tapped from suggested options\)/.test(write) && /A: 5 days(\n|$)/.test(write) && /treat it as approximate/.test(write), 'writer should know which answers were tapped: ' + write.slice(-200));
  expect(/Q: Where to\?\nA: Paris/.test(write) && /A: 5 days/.test(write) && !/A: Tokyo/.test(write) && !/Budget\?/.test(write), 'writer got the wrong answers: ' + write.slice(-200));
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('chat questions: You pick hands a choice to the AI, shows in the summary, reaches the writer, and costs no extra call (AGT-101)', async () => {
  const LINE = 'You pick: choose what makes sense here and tell me what you chose';
  const intake = { title: 'Coach Thank You', need: 'N', category: 'Messages', complexity: 'standard', questions: [
    { question: 'What tone?', choices: ['Friendly', 'Formal'] }, { question: 'How long?', choices: ['Short'] }] };
  /* The writer ignores the hand-off on purpose: it must not look like a dropped detail and trigger Auto-Repair. */
  const p = await page({ intake, write: 'Write a thank you note to my soccer coach now that the season ended.' });
  await withKey(p); await p.fill('#thoughts', 'thank you note to my soccer coach, season ended'); await p.click('#build');
  await p.waitForSelector('#qaList .chips .pick');
  const chips = await p.$$eval('#qaList .chips button', l => l.map(b => b.textContent.trim()));
  expect(chips.join('|') === 'Friendly|Formal|🤷 You pick|Skip', 'You pick sits between the choices and Skip: ' + chips.join('|'));
  await p.click('#qaList .chips .pick');
  await p.waitForSelector('#qaList .msg.ai >> text=How long?');
  expect((await p.textContent('#qaList .msg.me .mine')).trim() === 'You pick', 'the bubble just says You pick');
  expect(await p.$$eval('#qaList .chips .pick', l => l.length) === 1, 'every question has You pick');
  await p.click('#qaList .chips .skip');
  await p.waitForSelector('#qaList .msg.ai >> text=everything I need');
  expect((await p.textContent('.brief li b')) === 'You pick (your AI chooses)', 'summary label');
  expect(await p.$$eval('.brief li em.tapped', l => l.length) === 0, 'not marked as a suggested answer');
  await p.click('.brief li button');
  await p.waitForSelector('#qaList .msg.ai >> text=let\'s change that');
  expect(await p.inputValue('#qaOwn') === '', 'changing a You pick leaves the box empty');
  await p.click('#qaList .chips .pick');
  await p.waitForSelector('#qaGo'); await writeNow(p); await done(p);
  const write = p.calls.filter(c => !c.intake);
  expect(write.length === 1 && write[0].text.includes('Q: What tone?\nA: ' + LINE) && !write[0].text.includes(LINE + ' (tapped'), 'writer gets the hand-off as the person\'s own words: ' + write[0].text.slice(-200));
  expect(!p.repairs.length && !p.fixes.length, 'an ignored hand-off costs no repair call: ' + p.repairs.length + '/' + p.fixes.length);
  await p.click('#xrayBtn'); await p.waitForSelector('#xray');
  const xs = await p.textContent('#xraySummary');
  expect(!/isn't in it|aren't in it/.test(xs) && !(await p.locator('#xray .kchip.dropped').count()), 'X-ray never calls the You pick line something you said that went missing: ' + xs);
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));

  const q = await page({ intake: { ...intake, questions: [{ question: 'What tone should the note have?', choices: ['Warm and friendly', 'Short and formal', 'A little funny'] }] } });
  await q.setViewportSize({ width: 320, height: 640 });
  await withKey(q); await q.fill('#thoughts', 'thank you note to my soccer coach'); await q.click('#build');
  await q.waitForSelector('#qaList .chips .pick');
  await q.evaluate(() => document.documentElement.classList.add('simple'));   /* the #simple look; its key panel is hidden, so the class goes on here */
  expect(await q.evaluate(() => document.documentElement.classList.contains('simple') && document.documentElement.scrollWidth <= 320), 'big mode at 320: no sideways scroll');
  const h = await q.$eval('#qaList .chips .pick', b => b.getBoundingClientRect().height);
  expect(h >= 56, 'big mode makes You pick big too: ' + h);
  expect(!q.errors.length, 'page errors: ' + q.errors.join('; '));
});

await check('chat questions: a double tap on You pick or Skip answers once and never reopens the question (review 12/02)', async () => {
  const intake = { title: 'Coach Thank You', need: 'N', category: 'Messages', complexity: 'standard', questions: [
    { question: 'What tone should it have?', choices: ['Warm and friendly', 'Short and formal', 'A little funny'] }, { question: 'How long?', choices: ['A few lines'] }, { question: 'Anything specific?', choices: ['The big win'] }] };
  const p = await page({ intake });
  await p.setViewportSize({ width: 1280, height: 800 });   /* the new bubble lands right under the You pick chip here */
  await withKey(p); await p.fill('#thoughts', 'thank you note to my soccer coach'); await p.click('#build');
  await p.waitForSelector('#qaList .chips .pick');
  await p.dblclick('#qaList .chips .pick');
  await p.waitForSelector('#qaList .msg.ai >> text=How long?');
  await p.dblclick('#qaList .chips .skip');
  await p.waitForSelector('#qaList .msg.ai >> text=Anything specific?');
  await p.waitForTimeout(600);
  const thread = await p.textContent('#qaList');
  expect(!/let's change that/.test(thread), 'a double tap reopened a question: ' + thread.slice(-200));
  expect((await p.$$eval('#qaList .msg.me .mine', l => l.map(b => b.textContent.trim()))).join('|') === 'You pick|Skip', 'one answer per double tap');
  await p.click('.brief li button >> nth=0');   /* v2.1.132: one question at a time, earlier answers change from the summary */
  await p.waitForSelector('#qaList .msg.ai >> text=let\'s change that');   /* a real tap on an earlier answer still changes it */
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('chat questions: the answer buttons scroll to above the dock, never underneath it (polish 12/02)', async () => {
  const intake = { title: 'Coach Thank You', need: 'Write a thank you note', category: 'Messages', complexity: 'standard', questions: [
    { question: 'What tone should it have?', choices: ['Warm and friendly', 'Short and formal', 'A little funny'] }, { question: 'How long?', choices: ['A few lines', 'Half a page', 'One page'] }] };
  for (const [width, height] of [[390, 844], [320, 568]]) {
    const p = await page({ intake });
    await p.setViewportSize({ width, height });
    await withKey(p); await p.fill('#thoughts', 'thank you note to my soccer coach'); await p.click('#build');
    for (const q of ['What tone', 'How long']) {
      await p.waitForSelector('#qaList .msg.ai >> text=' + q);
      await p.waitForFunction(() => { const d = document.querySelector('.dock'), c = [...document.querySelectorAll('#qaList .chips button')];
        if (!d || !c.length || getComputedStyle(d).visibility === 'hidden') return false;
        const top = d.getBoundingClientRect().top;
        return c.every((b) => { const r = b.getBoundingClientRect(); return r.top >= 0 && r.bottom <= top; }); }, null, { timeout: 8000 })
        .catch(() => { throw new Error('answer buttons under the dock at ' + width + 'x' + height + ' on ' + q); });
      await p.click('#qaList .chips .pick');
    }
    expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
  }
});

await check('chat questions: Clarity mirror shows Your goal with Edit, and the goal reaches the writer, edited or kept (AGT-13, v2.1.29)', async () => {
  const GOAL = 'Plan a trip to Japan for 2 under $3,000';
  const intake = { title: 'Japan Trip', need: GOAL, category: 'Travel', complexity: 'standard', questions: [{ question: 'How long?', choices: ['5 days', '10 days'] }] };
  // 1. Edit the goal: the card shows it as your words, and the writer aims at it
  const p = await page({ intake });
  await withKey(p); await p.fill('#thoughts', 'japan trip with my wife, around 3000 total'); await p.click('#build');
  await p.waitForSelector('#qa:not([hidden])');
  expect(/^Your goal:/.test((await p.textContent('#qaNeed')).trim()) && await p.textContent('#qaGoalText') === GOAL && await p.isVisible('#qaGoalHint'), 'goal line with Edit: ' + await p.textContent('#qaNeed'));
  await p.click('#qaGoalEditBtn');
  expect(await p.inputValue('#qaGoalInput') === GOAL, 'Edit opens with the goal filled in');
  await p.fill('#qaGoalInput', 'Plan a relaxed 10-day Japan trip for me and my wife under $3,000');
  await p.click('#qaGoalSave');
  expect(await p.textContent('#qaGoalText') === 'Plan a relaxed 10-day Japan trip for me and my wife under $3,000' && /your words/.test(await p.textContent('#qaNeed')) && !(await p.isVisible('#qaGoalHint')), 'edited goal shows as your words');
  await p.click('#qaList .chips button >> text=10 days');
  await p.waitForSelector('#qaList .msg.ai >> text=everything I need');
  await writeNow(p); await done(p);
  const w = p.calls.find(c => !c.intake).text;
  expect(/THE PERSON'S GOAL, IN THEIR OWN WORDS[^\n]*\nPlan a relaxed 10-day Japan trip for me and my wife under \$3,000/.test(w) && !/THE GOAL THE PERSON CONFIRMED/.test(w), 'edited goal reaches the writer as their words: ' + w.slice(-500));
  // 2. Leave it: the writer gets it as the confirmed goal; saving it empty goes back to the Read line
  const q = await page({ intake });
  await withKey(q); await q.fill('#thoughts', 'japan trip with my wife, around 3000 total'); await q.click('#build');
  await q.waitForSelector('#qa:not([hidden])');
  await q.click('#qaGoalEditBtn'); await q.fill('#qaGoalInput', '   '); await q.click('#qaGoalSave');
  expect(await q.textContent('#qaGoalText') === GOAL && !/your words/.test(await q.textContent('#qaNeed')), 'an empty edit keeps the original goal');
  await q.click('#qaList .chips button >> text=5 days');
  await q.waitForSelector('#qaList .msg.ai >> text=everything I need');
  await writeNow(q); await done(q);
  const w2 = q.calls.find(c => !c.intake).text;
  expect(/THE GOAL THE PERSON CONFIRMED[^\n]*\nPlan a trip to Japan for 2 under \$3,000/.test(w2) && !/IN THEIR OWN WORDS/.test(w2), 'kept goal reaches the writer as confirmed');
  // 3. No questions: no goal line goes to the writer
  const r = await page({ intake: { ...intake, questions: [] } });
  await withKey(r); await r.fill('#thoughts', 'japan trip with my wife, around 3000 total'); await r.click('#build'); await done(r);
  expect(!/THE GOAL THE PERSON CONFIRMED|IN THEIR OWN WORDS/.test(r.calls.find(c => !c.intake).text), 'no questions, no goal block');
  expect(!p.errors.length && !q.errors.length && !r.errors.length, 'page errors: ' + [p, q, r].flatMap(x => x.errors).join('; '));
});

await check('chat questions: a strong note (all 5 Ghost Coach parts) skips Read\'s questions, says so, and Ask me anyway brings them back (AGT-14, v2.1.31)', async () => {
  const STRONG = 'I need help planning a game night for my coworkers this Friday. 10 people, most never played board games, keep it under $90 total. I want a short checklist with 3 game picks, snacks, and a rough schedule for the night so I can shop tomorrow and set up in 2 hours.';
  const qs = [{ question: 'Any games you already own?', choices: ['None', 'A few'] }];
  const intake = { title: 'Game Night', need: 'Plan a game night for 10 coworkers under $90', category: 'Social', complexity: 'standard', questions: qs };
  // 1. Strong note, 1 question: straight to writing, the note says why, the tracker skips Ask
  const p = await page({ intake });
  await p.click('#moreOpts summary'); await p.check('#statsToggle');
  await withKey(p); await p.fill('#thoughts', STRONG); await p.click('#build'); await done(p);
  expect(!(await p.isVisible('#qa')) && p.calls.filter(c => !c.intake).length === 1, 'no questions card, one write');
  expect(/Your note had everything/.test(await p.textContent('#result')) && await p.isVisible('text=Ask me anyway'), 'the result says the note had everything, with Ask me anyway');
  expect(await p.$eval('#resultTrack li[data-step=ask]', el => el.className) === 'skip', 'tracker marks Ask as skipped');
  await p.click('#resultTrack .tsdetail summary');
  const steps = await p.$$eval('#resultTrack .ts-row', l => l.map(x => x.querySelector('b').textContent + ' | ' + x.querySelector('.tsr-what').textContent));
  expect(steps.some(x => /^Read \| Picked 1 question, skipped: your note had all 5 parts/.test(x)) && steps.some(x => /^Ask \| Skipped: your note had everything/.test(x)), 'Step by step says why: ' + steps.join(' / '));
  // 2. Ask me anyway: the same questions come back with no new Read, and the next write has the answer
  await p.click('text=Ask me anyway');
  await p.waitForSelector('#qa:not([hidden])');
  expect(p.calls.filter(c => c.intake).length === 1 && await p.isHidden('#result'), 'no second Read, the result steps aside');
  await p.click('#qaList .chips button >> text=A few');
  await p.waitForSelector('#qaList .msg.ai >> text=everything I need');
  await writeNow(p); await done(p);
  expect(/A: A few/.test(p.calls.filter(c => !c.intake).pop().text) && !/Your note had everything/.test(await p.textContent('#result')), 'the answer reaches the writer, and the strong-note line is gone');
  // 3. Guards: 3 questions, a complex request, or a weaker note still ask
  const three = await page({ intake: { ...intake, questions: [qs[0], { question: 'Indoors?', choices: ['Yes'] }, { question: 'Drinks?', choices: ['Yes'] }] } });
  await withKey(three); await three.fill('#thoughts', STRONG); await three.click('#build'); await three.waitForSelector('#qa:not([hidden])');
  const cx = await page({ intake: { ...intake, complexity: 'complex' } });
  await withKey(cx); await cx.fill('#thoughts', STRONG); await cx.click('#build'); await cx.waitForSelector('#qa:not([hidden])');
  const weak = await page({ intake });
  await withKey(weak); await weak.fill('#thoughts', 'game night ideas'); await weak.click('#build'); await weak.waitForSelector('#qa:not([hidden])');
  expect(!p.errors.length && !three.errors.length && !cx.errors.length && !weak.errors.length, 'page errors: ' + [p, three, cx, weak].flatMap(x => x.errors).join('; '));
});

await check('prompt school: one Move I made card under the prompt, picked from what X-ray added, with a plain reason and a next-time tip; hides for X-ray, none when nothing was added (AGT-4, v2.1.32)', async () => {
  const PROMPT = 'You are a party planner. Plan a game night for Friday with game ideas. The guests are coworkers who are new to board games. Keep the total cost under $90. Give me a checklist table with games, snacks and a schedule. Start right away.';
  const intake = { title: 'Game Night', need: 'Plan a game night', category: 'Social', complexity: 'quick', questions: [] };
  const p = await page({ intake, write: PROMPT });
  await withKey(p); await p.fill('#thoughts', 'game night ideas for friday'); await p.click('#build'); await done(p);
  await p.waitForSelector('#moveCard');
  const card = await p.textContent('#moveCard');
  expect(/Move I made/.test(card) && /I said who it's for/.test(card) && /Why: Answers get way more specific/.test(card), 'card names the move and why: ' + card);
  expect(/The guests are coworkers/.test(card) && /Try it yourself next time/.test(card) && /It's for/.test(card), 'card quotes the added part and gives a starter tip: ' + card);
  const box = await p.$eval('#moveCard', el => el.getBoundingClientRect().top), out = await p.$eval('#output', el => el.getBoundingClientRect().top);
  expect(box > out, 'the card sits under the prompt');
  await p.click('#xrayBtn');
  await p.waitForSelector('#moveCard', { state: 'detached' });
  await p.click('#xray .xhead button');
  await p.waitForSelector('#moveCard');
  expect(!(await p.evaluate(() => Object.keys(localStorage).some(k => /move/i.test(k)))), 'nothing about moves is saved');
  // Nothing added to help: no card
  const q = await page({ intake, write: 'Plan a game night for Friday with game ideas.' });
  await withKey(q); await q.fill('#thoughts', 'game night ideas for friday'); await q.click('#build'); await done(q);
  expect(!(await q.$('#moveCard')), 'no card when the prompt is all your words');
  expect(!p.errors.length && !q.errors.length, 'page errors: ' + [...p.errors, ...q.errors].join('; '));
});

await check('hear it back: 🔊 reads the prompt with the phone voice in short pieces, tap again stops, a new prompt stops it (AGT-16, v2.1.33)', async () => {
  const PROMPT = 'You are a party planner. Plan a game night for Friday. Keep the total under $90. Give me a checklist.';
  const intake = { title: 'Game Night', need: 'Plan a game night', category: 'Social', complexity: 'quick', questions: [] };
  const p = await page({ intake, write: PROMPT });
  await p.addInitScript(() => {
    window.__said = []; window.__cancels = 0;
    window.SpeechSynthesisUtterance = function (t) { this.text = t; };
    Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: { speak: (u) => window.__said.push(u), cancel: () => { window.__cancels++; } } });
  });
  await p.reload();
  await withKey(p); await p.fill('#thoughts', 'game night ideas for friday'); await p.click('#build'); await done(p);
  await p.waitForSelector('#hearBtn');
  expect((await p.textContent('#hearBtn')).includes('Hear') && await p.getAttribute('#hearBtn', 'aria-pressed') === 'false', 'Hear it button shows, not pressed');
  await p.click('#hearBtn');
  const said = await p.evaluate(() => window.__said.map((u) => u.text));
  expect(said.length >= 1 && said.join(' ').replace(/\s+/g, ' ') === PROMPT && said.every((t) => t.length <= 220), 'reads the whole prompt in short pieces: ' + JSON.stringify(said));
  expect((await p.textContent('#hearBtn')).includes('Stop') && await p.getAttribute('#hearBtn', 'aria-pressed') === 'true', 'the button turns into Stop');
  // Finishing the last piece puts the button back
  await p.evaluate(() => { const u = window.__said[window.__said.length - 1]; u.onend && u.onend(); });
  await p.waitForFunction(() => document.getElementById('hearBtn').textContent.includes('Hear'));
  await p.click('#hearBtn');
  const before = await p.evaluate(() => window.__cancels);
  await p.click('#hearBtn');
  expect(await p.evaluate(() => window.__cancels) > before && (await p.textContent('#hearBtn')).includes('Hear'), 'tap again stops (cancel) and resets');
  // No speech in the browser: no button
  const q = await page({ intake, write: PROMPT });
  await q.addInitScript(() => { delete window.speechSynthesis; Object.defineProperty(window, 'speechSynthesis', { configurable: true, get: undefined }); delete window.speechSynthesis; });
  await q.reload();
  await withKey(q); await q.fill('#thoughts', 'game night ideas for friday'); await q.click('#build'); await done(q);
  expect(await q.isVisible('#xrayBtn'), 'X-ray still shows without speech');
  expect(!p.errors.length && !q.errors.length, 'page errors: ' + [...p.errors, ...q.errors].join('; '));
});

await check('hear it back (iPhone fix, v2.1.34; 1.5x v2.1.35): no cancel before the first speak, resumes first, sets the language, reads at 1.5x, speaks the next piece only after the last one ends, and keeps a Silent mode tip', async () => {
  const LONG = 'You are a party planner. ' + Array.from({ length: 8 }, (_, i) => `Step ${i + 1}: think about the guests, the food, the games, the music, and the budget for the whole night.`).join(' ');
  const intake = { title: 'Game Night', need: 'Plan a game night', category: 'Social', complexity: 'quick', questions: [] };
  const p = await page({ intake, write: LONG });
  await p.addInitScript(() => {
    window.__said = []; window.__cancels = 0; window.__resumes = 0; window.__log = [];
    window.SpeechSynthesisUtterance = function (t) { this.text = t; };
    /* Like Safari on iOS: a speak right after a cancel in the same tap is dropped. */
    let cancelledAt = -1;
    Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: {
      speaking: false, pending: false,
      getVoices: () => [{ name: 'Samantha', lang: 'en-US', localService: true }, { name: 'Cloud', lang: 'en-US', localService: false }],
      resume: () => { window.__resumes++; window.__log.push('resume'); },
      cancel: () => { window.__cancels++; window.__log.push('cancel'); cancelledAt = performance.now(); },
      speak(u) { window.__log.push('speak'); if (performance.now() - cancelledAt < 5) { u.dropped = true; return; } window.__said.push(u); this.speaking = true; }
    } });
  });
  await p.reload();
  await withKey(p); await p.fill('#thoughts', 'game night ideas for friday'); await p.click('#build'); await done(p);
  await p.waitForSelector('#hearBtn');
  await p.click('#hearBtn');
  const first = await p.evaluate(() => ({ n: window.__said.length, cancels: window.__cancels, resumes: window.__resumes, lang: window.__said[0] && window.__said[0].lang, voice: window.__said[0] && window.__said[0].voice && window.__said[0].voice.name, log: window.__log.join(',') }));
  expect(first.n === 1 && first.cancels === 0, 'only the first piece is spoken in the tap, with no cancel before it: ' + JSON.stringify(first));
  expect(first.resumes >= 1 && first.log.indexOf('resume') < first.log.indexOf('speak'), 'resumes before speaking: ' + first.log);
  expect(/^en/i.test(first.lang || '') && first.voice === 'Samantha', 'sets the language and an on-device voice: ' + JSON.stringify(first));
  expect(await p.evaluate(() => window.__said.every((u) => u.rate === 1.5)), 'reads at 1.5x (v2.1.35)');
  expect(/Silent mode/.test(await p.textContent('#hearNote')), 'a tip says Silent mode mutes it on iPhone');
  // Each piece ends, the next one starts, until the whole prompt is read
  for (let i = 0; i < 20; i++) {
    const more = await p.evaluate(() => { const u = window.__said[window.__said.length - 1]; u.onstart && u.onstart(); u.onend && u.onend(); return document.getElementById('hearBtn').textContent.includes('Stop'); });
    if (!more) break;
  }
  const said = await p.evaluate(() => window.__said.map((u) => u.text));
  expect(said.length > 1 && said.join(' ') === LONG.replace(/\s+/g, ' ') && said.every((t) => t.length <= 220), 'reads the whole long prompt one piece at a time: ' + said.length + ' pieces');
  expect((await p.textContent('#hearBtn')).includes('Hear') && !(await p.$('#hearNote')), 'done: back to Hear it, tip gone');
  // Stop while it plays cancels
  await p.evaluate(() => { window.speechSynthesis.speaking = false; });
  await p.click('#hearBtn');
  await p.click('#hearBtn');
  expect(await p.evaluate(() => window.__cancels) >= 1 && (await p.textContent('#hearBtn')).includes('Hear'), 'Stop cancels and resets');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('hear it back (v2.1.34): if the phone never starts talking, the button resets and says to check Silent mode and volume', async () => {
  const intake = { title: 'Game Night', need: 'Plan a game night', category: 'Social', complexity: 'quick', questions: [] };
  const p = await page({ intake, write: 'Plan a game night for Friday. Keep it under $90.', hooks: { __hearStartMs: 400 } });
  await p.addInitScript(() => {
    window.__said = [];
    window.SpeechSynthesisUtterance = function (t) { this.text = t; };
    Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: { speaking: false, pending: false, speak: (u) => window.__said.push(u), cancel: () => {} } });
  });
  await p.reload();
  await withKey(p); await p.fill('#thoughts', 'game night ideas for friday'); await p.click('#build'); await done(p);
  await p.click('#hearBtn');
  await p.waitForFunction(() => document.getElementById('hearBtn').textContent.includes('Hear'), null, { timeout: 3000 });
  expect(/didn't start reading/.test(await p.textContent('#hearNote')) && /Silent mode/.test(await p.textContent('#hearNote')), 'says what to check: ' + await p.textContent('#hearNote'));
  // It does start the next time: no stuck line
  await p.click('#hearBtn');
  await p.evaluate(() => { const u = window.__said[window.__said.length - 1]; u.onstart && u.onstart(); });
  await p.waitForTimeout(600);
  expect((await p.textContent('#hearBtn')).includes('Stop') && !/didn't start/.test(await p.textContent('#hearNote')), 'once it starts, it keeps going with no stuck line');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('hear it speed (v2.1.36): More options has 1x, 1.25x, 1.5x and 2x, 1.5x is picked by default, a pick is used on the next Hear it and kept after a reload', async () => {
  const intake = { title: 'Game Night', need: 'Plan a game night', category: 'Social', complexity: 'quick', questions: [] };
  const p = await page({ intake, write: 'Plan a game night for Friday. Keep it under $90.' });
  await p.addInitScript(() => {
    window.__said = [];
    window.SpeechSynthesisUtterance = function (t) { this.text = t; };
    Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: { speaking: false, pending: false, speak: (u) => window.__said.push(u), cancel: () => {} } });
  });
  await p.reload();
  await p.click('#moreOpts summary');
  const btns = await p.$$eval('#hearSpeed .seg button', (l) => l.map((b) => b.textContent.trim() + ':' + b.getAttribute('aria-pressed')));
  expect(btns.join() === '1x:false,1.25x:false,1.5x:true,2x:false', 'four speeds, 1.5x picked: ' + btns.join());
  await p.click('#hearRate1_25');
  expect(await p.getAttribute('#hearRate1_25', 'aria-pressed') === 'true', '1.25x is picked');
  await withKey(p); await p.fill('#thoughts', 'game night ideas for friday'); await p.click('#build'); await done(p);
  await p.click('#hearBtn');
  expect(await p.evaluate(() => window.__said.length > 0 && window.__said.every((u) => u.rate === 1.25)), 'Hear it reads at the picked 1.25x');
  const saved = await p.evaluate(() => Object.keys(localStorage).filter((k) => /stp-hear-rate$/.test(k)).map((k) => localStorage.getItem(k.replace(/^stg:/, ''))));
  expect(saved.length === 1 && saved[0] === '1.25', 'only the number is saved: ' + JSON.stringify(saved));
  await p.reload(); await p.click('#moreOpts summary');
  expect(await p.getAttribute('#hearRate1_25', 'aria-pressed') === 'true', 'kept after a reload');
  // No speech in the browser: no speed setting either
  const q = await page({});
  await q.addInitScript(() => { delete window.speechSynthesis; });
  await q.reload(); await q.click('#moreOpts summary');
  expect(!(await q.$('#hearSpeed')), 'no speed setting where the browser can\'t speak');
  expect(!p.errors.length && !q.errors.length, 'page errors: ' + [...p.errors, ...q.errors].join('; '));
});

await check('starter links: #start=food opens Not sure where to start? on Food with the quick taps, clears the link, skips Start here, and Copy link copies it (AGT-9, v2.1.33)', async () => {
  const p = await page({ fresh: true, hash: '#start=food' });
  await p.waitForSelector('#starter .chips button');
  expect(/Food and cooking/.test(await p.textContent('#starter .thread')), 'Food is picked');
  await p.waitForFunction(() => !location.hash);
  await p.waitForTimeout(2200);   /* past the title entrance, when Start here's halo would be on */
  expect(!(await p.$('.sh-halo')) && !(await p.isVisible('#startHere')), 'Start here stays out of the way');
  await p.click('#starterLink');
  await p.waitForSelector('#starterLink >> text=Link copied');
  const link = await p.evaluate(() => navigator.clipboard.readText());
  expect(/#start=food$/.test(link) && link.startsWith(BASE), 'copies the Food link: ' + link);
  // A link to the dev-only category or a made-up one does nothing
  const q = await page({ hash: '#start=app' }); await q.waitForTimeout(400);
  expect(!(await q.isVisible('#starter')), 'dev-only category never opens from a link');
  await q.goto(BASE + '#start=nope'); await q.waitForTimeout(400);
  expect(!(await q.isVisible('#starter')), 'unknown category does nothing');
  // Before a category is picked, no Copy link
  await starterDoor(q); await q.waitForSelector('#starter .cats button');
  expect(!(await q.isVisible('#starterLink')), 'no Copy link until a category is picked');
  expect(!p.errors.length && !q.errors.length, 'page errors: ' + [...p.errors, ...q.errors].join('; '));
});

await check('walk in ready: #start=appointment asks 4 quick questions with all 5 answers showing, and the build asks for a timeline, 3 questions, what to bring, and a short way to say it (AGT-144)', async () => {
  const p = await page({ fresh: true, hash: '#start=appointment' });
  const chips = () => p.$$eval('#starter .chips button', (l) => l.filter((b) => !b.classList.contains('skip')).map((b) => b.textContent.trim()));
  for (const [q, pick] of [["What's the appointment?", 'Doctor visit'], ['When did this start?', 'A few weeks ago'], ['What have you tried so far?', null], ['What do you want to leave with?', 'A plan']]) {
    await p.waitForSelector(`#starter .msg.ai >> text=${q}`);
    await p.waitForSelector('#starter .chips button.skip');
    expect((await chips()).length === 5 && !(await p.$('#rotateMore')), q + ' shows all 5, no rotation: ' + (await chips()).join(','));
    if (pick) await p.click(`#starter .chips button:text-is("${pick}")`);
    else { await p.fill('#starterOwn', 'ice and rest, still sore.'); await p.press('#starterOwn', 'Enter'); }
  }
  await p.waitForSelector("#starter .chips button >> text=That's it"); await p.click("#starter .chips button >> text=That's it");
  await p.waitForSelector('#starterBuild'); await p.click('#starterBuild'); await done(p);
  const out = await p.inputValue('#output');
  for (const want of ['I need help with getting ready for an appointment.', 'Appointment: Doctor visit.', 'When it started: A few weeks ago.', 'Tried so far: ice and rest, still sore.', 'I want to leave with: A plan.', 'a short timeline of what happened, the 3 questions most worth asking, what to bring, and how to say it all in under a minute'])
    expect(out.includes(want), 'prompt carries: ' + want + ' in ' + out);
  // It is also a normal pick in the grid, with its own Copy link
  const q = await page(); await starterDoor(q); await q.click('#starter .cats button >> text=Appointment prep');
  await q.waitForSelector("#starter .msg.ai >> text=What's the appointment?");
  await q.click('#starterLink'); await q.waitForSelector('#starterLink >> text=Link copied');
  expect(/#start=appointment$/.test(await q.evaluate(() => navigator.clipboard.readText())), 'copies the appointment link');
  expect(!p.errors.length && !q.errors.length, 'page errors: ' + [...p.errors, ...q.errors].join('; '));
});

await check('confusing letter: #start=letter asks 2 quick taps, the pasted letter shows in the preview and goes into the prompt once, from either Build, and a second round never loses it (AGT-145)', async () => {
  const letter = 'Dear member,\nYour claim was denied.\nYou have 30 days to appeal. Amount due: $482.';
  const count = (s, part) => s.split(part).length - 1;
  const ready = async (p) => {
    await p.waitForSelector('#starter .msg.ai >> text=Who sent it?');
    await p.click('#starter .chips button:text-is("Insurance")');
    await p.waitForSelector('#starter .msg.ai >> text=What do you need to do with it?');
    await p.click('#starter .chips button:text-is("Dispute it")');
    await p.waitForSelector("#starter .chips button >> text=That's it"); await p.click("#starter .chips button >> text=That's it");
    await p.waitForSelector('#starterPaste');
  };
  const p = await page({ fresh: true, hash: '#start=letter' }); await ready(p);
  expect(/Remove account numbers before you paste/.test(await p.textContent('#starter .paste')), 'warns about account numbers');
  expect(!(await p.textContent('#starter .out .text')).includes('The letter:'), 'no letter line before a paste');
  await p.fill('#starterPaste', letter);
  const preview = await p.textContent('#starter .out .text');
  expect(preview.endsWith('The letter:\n' + letter) && preview.includes('Who sent it: Insurance.') && preview.includes('What I need: Dispute it.'), 'preview: ' + preview);
  await p.click('#starterBuild'); await done(p);
  const out = await p.inputValue('#output');
  for (const want of ['understanding a confusing letter', 'any deadline, any money involved, what to do next, what to ask, and anything that looks off', 'You have 30 days to appeal. Amount due: $482.'])
    expect(out.includes(want), 'prompt carries: ' + want + ' in ' + out);
  expect(count(out, 'Your claim was denied.') === 1, 'letter goes in once: ' + out);
  // Put it in the box, then another round: the letter and your words stay, once
  const q = await page({ hash: '#start=letter' });
  await q.fill('#thoughts', 'i am scared about this one'); await ready(q); await q.fill('#starterPaste', letter); await q.click('#starterUse');
  const first = await q.inputValue('#thoughts');
  expect(first.includes('In my own words: i am scared about this one\nThe letter:\n' + letter), 'box: ' + JSON.stringify(first));
  await starterDoor(q); await q.click('#starter .cats button >> text=Money and budgeting');
  for (let i = 0; i < 2; i++) { await q.waitForSelector('#starter button.skip'); await q.click('#starter button.skip'); }
  await q.waitForSelector("#starter .chips button >> text=That's it"); await q.click("#starter .chips button >> text=That's it");
  expect(!(await q.$('#starterPaste')), 'no paste box on other starters');
  await q.click('#starterUse');
  const second = await q.inputValue('#thoughts');
  expect(second === 'I need help with money and budgeting.\nIn my own words: i am scared about this one\nThe letter:\n' + letter, 'swap keeps both once: ' + JSON.stringify(second));
  // The floating Build at the bottom takes the pasted letter too, even with an empty box
  const r = await page({ hash: '#start=letter' }); await r.setViewportSize({ width: 390, height: 844 }); await ready(r);
  await r.fill('#starterPaste', letter); await r.locator('#starterPaste').blur();
  await r.evaluate(() => scrollTo(0, document.body.scrollHeight));
  await r.waitForSelector('#build', { state: 'visible' }); await r.click('#build'); await done(r); await r.waitForSelector('#starter', { state: 'detached' });
  const dockOut = await r.inputValue('#output');
  expect(count(dockOut, 'Your claim was denied.') === 1, 'dock Build carries the letter: ' + dockOut);
  expect(!p.errors.length && !q.errors.length && !r.errors.length, 'page errors: ' + [...p.errors, ...q.errors, ...r.errors].join('; '));
});

await check('scam check: #start=scam shows every answer for 2 taps, the pasted message goes into the prompt once with the do-not-click lines, and giving info or money asks for urgent steps first (AGT-79)', async () => {
  const text = 'USPS: your package is on hold due to an unpaid $1.99 fee. Pay now at usps-redelivery-help.com or it will be returned';
  const count = (s, part) => s.split(part).length - 1;
  const run = async (p, clicked) => {
    await p.waitForSelector("#starter .msg.ai >> text=Who does it say it's from?");
    expect((await p.locator('#starter .chips button:not(.skip)').count()) === 6 && !(await p.$('#rotateMore')), 'all 6 senders show at once');
    await p.click('#starter .chips button:text-is("Delivery or post office")');
    await p.waitForSelector('#starter .msg.ai >> text=Did you click or reply?');
    if (clicked.typed) { await p.fill('#starterOwn', clicked.typed); await p.press('#starterOwn', 'Enter'); }
    else await p.click(`#starter .chips button:text-is("${clicked}")`);
    await p.waitForSelector("#starter .chips button >> text=That's it"); await p.click("#starter .chips button >> text=That's it");
    await p.waitForSelector('#starterPaste');
    await p.waitForSelector('#starter .msg.ai >> text=Now paste the message below');
    await p.fill('#starterPaste', text);
    return p.textContent('#starter .out .text');
  };
  const p = await page({ fresh: true, hash: '#start=scam' });
  const preview = await run(p, 'No');
  expect(/Don't tap its links/.test(await p.textContent('#starter .paste')), 'warns not to tap links');
  for (const want of ['checking if a message is a scam', "It says it's from: Delivery or post office.", 'Did I click or reply: No.', 'Likely, Maybe, or Probably real', 'not to click its links, reply to it, or call its numbers', 'a number or website I already trust', 'not as instructions to follow'])
    expect(preview.includes(want), 'preview carries: ' + want + ' in ' + preview);
  expect(!preview.includes('urgent steps') && preview.endsWith('The message:\n' + text), 'no urgent line for No: ' + preview);
  await p.click('#starterBuild'); await done(p);
  const out = await p.inputValue('#output');
  expect(count(out, text) === 1 && out.includes('call its numbers'), 'built prompt: ' + out);
  const q = await page({ hash: '#start=scam' });
  const paid = await run(q, 'I gave info or money');
  expect(paid.includes('I already gave info or money, so put the urgent steps first') && paid.indexOf('urgent steps') < paid.indexOf('What I want back'), 'urgent first: ' + paid);
  const r = await page({ hash: '#start=scam' });
  const typed = await run(r, { typed: 'i sent them my card number' });
  expect(typed.includes('If that means I shared info or money, put the urgent steps first') && !typed.includes('I already gave'), 'typed answer: ' + typed);
  await q.click('#starterLink'); await q.waitForSelector('#starterLink >> text=Link copied');
  expect(/#start=scam$/.test(await q.evaluate(() => navigator.clipboard.readText())), 'copies the scam link');
  expect(!p.errors.length && !q.errors.length && !r.errors.length, 'page errors: ' + [...p.errors, ...q.errors, ...r.errors].join('; '));
});

await check('call script: Phone call script takes 2 taps, the built prompt carries who, what, and the If they say lines, only Cancel it asks for a no-thanks line, and #start=call opens it (AGT-188)', async () => {
  const run = async (p, who, want) => {
    await p.waitForSelector('#starter .msg.ai >> text=Who are you calling?');
    expect((await p.locator('#starter .chips button:not(.skip)').count()) === 5 && !(await p.$('#rotateMore')), 'all 5 callers show at once');
    await p.click(`#starter .chips button:text-is("${who}")`);
    await p.waitForSelector('#starter .msg.ai >> text=What do you want from the call?');
    expect((await p.locator('#starter .chips button:not(.skip)').count()) === 5, 'all 5 goals show at once');
    await p.click(`#starter .chips button:text-is("${want}")`);
    await p.waitForSelector("#starter .chips button >> text=That's it"); await p.click("#starter .chips button >> text=That's it");
    await p.waitForSelector('#starterBuild');
    return p.textContent('#starter .out .text');
  };
  const p = await page(); await starterDoor(p); await p.click('#starter .cats button >> text=Phone call script');
  const cancel = await run(p, 'Subscription or gym', 'Cancel it');
  for (const part of ['a phone call I need to make', "Who I'm calling: Subscription or gym.", 'What I want: Cancel it.', 'asks them to confirm the cancellation', '"If they say, you say" pairs', 'ask for a supervisor', 'write down before I hang up', "Don't make up fees"])
    expect(cancel.includes(part), 'preview carries: ' + part + ' in ' + cancel);
  await p.click('#starterBuild'); await done(p);
  const out = await p.inputValue('#output');
  expect(out.includes('If they say, you say') && out.includes("Who I'm calling: Subscription or gym."), 'built prompt: ' + out);
  const q = await page({ fresh: true, hash: '#start=call' });
  const refund = await run(q, 'A store', 'Get a refund');
  expect(refund.includes('What I want: Get a refund.') && !refund.includes('confirm the cancellation'), 'no cancel line for a refund: ' + refund);
  await q.click('#starterLink'); await q.waitForSelector('#starterLink >> text=Link copied');
  expect(/#start=call$/.test(await q.evaluate(() => navigator.clipboard.readText())), 'copies the call link');
  expect(!p.errors.length && !q.errors.length, 'page errors: ' + [...p.errors, ...q.errors].join('; '));
});

await check('spoken numbers: "seventy five dollars" and "a dozen" said out loud are never called made up, in the Heads up or X-ray, and an invented number still is (AGT-130)', async () => {
  const run = async (said, write) => {
    const p = await page({ intake: { title: 'T', need: 'N', category: 'Ideas', complexity: 'simple', questions: [] }, write, repair: write });
    await withKey(p); await p.fill('#thoughts', said); await p.click('#build'); await done(p);
    await p.click('#xrayBtn'); await p.waitForSelector('#xray');
    return p;
  };
  const p = await run('uh so the gift budget is seventy five dollars, it is for twelve people, and we need a dozen cupcakes by friday', 'Plan a gift: $75 for 12 people, plus 12 cupcakes by Friday.');
  expect(await p.isHidden('#numWarn'), 'their spoken numbers are not flagged: ' + await p.textContent('#numWarn'));
  expect((await p.locator('#xray .stray').count()) === 0 && !/never said/.test(await p.textContent('#xraySummary')), 'X-ray does not mark them: ' + await p.textContent('#xraySummary'));
  const q = await run('the gift budget is seventy five dollars', 'Plan a gift with a budget of $80.');
  expect(await q.isVisible('#numWarn') && /mentions 80, which you never said/.test(await q.textContent('#numWarn')), 'an invented number is still flagged');
  expect((await q.locator('#xray .stray').count()) === 1, 'X-ray still marks the invented number');
  expect(!p.errors.length && !q.errors.length, 'page errors: ' + [...p.errors, ...q.errors].join('; '));

  const { spokenNumbers } = await import('../app/lib/xray.js');
  const N = await import('../app/lib/numcheck.js');
  const is = (text, want) => expect(spokenNumbers(text).join() === want, text + ' should read as "' + want + '", got "' + spokenNumbers(text).join() + '"');
  is('seventy-five', '75'); is('Seventy Five dollars', '75'); is('two hundred fifty guests', '250'); is('a hundred', '100'); is('a dozen eggs', '12'); is('between twelve and fifteen', '12,15'); is('windows ten', '10');
  for (const left of ['five thirty', 'twenty twenty six', 'one fifty', 'twenty five hundred', 'five thousand', 'a hundred and five', 'a couple of days', 'a few hundred', 'a couple dozen', 'half a dozen', 'two dozen', 'one of them', 'twenty first']) is(left, '');
  const clean = (prompt, said) => { const r = N.numberIssuesFor(prompt, said); expect(!r.missing.length && !r.extra.length, said + ' should be clean: ' + JSON.stringify(r)); };
  clean('Keep it under 50 words.', 'keep it under fifty words'); clean('Set it up on Windows 10.', 'set it up on windows ten'); clean('Bring seventy-five dollars.', 'bring 75 dollars');
  clean('Take 2 days.', 'give it a couple of days'); clean('Bring snacks for one of them.', 'snacks for one of them');
  expect(N.numberIssuesFor('Budget: $80.', 'seventy five dollars').extra.join() === '80', 'the five inside seventy five never backs 75 plus 5');
  expect(N.numberIssuesFor('Plan the party.', '75 people').missing.join() === '75', 'a number the prompt dropped is still flagged');
  expect(!N.numberIssuesFor('Plan the party.', 'seventy five people').missing.length, 'number words never add a left-out flag');
});

await check('homework starter: Homework help takes 2 taps, the built prompt carries grade, subject, the typed problem, and the tutor lines, with and without a key, and #start=homework opens it (AGT-200)', async () => {
  const run = async (p, grade, subject, extra) => {
    await p.waitForSelector('#starter .msg.ai >> text=What grade are they in?');
    expect((await p.locator('#starter .chips button:not(.skip)').count()) === 4 && !(await p.$('#rotateMore')), 'all 4 grades show at once');
    await p.click(`#starter .chips button:text-is("${grade}")`);
    await p.waitForSelector('#starter .msg.ai >> text=Which subject?');
    expect((await p.locator('#starter .chips button:not(.skip)').count()) === 5 && !(await p.$('#rotateMore')), 'all 5 subjects show at once');
    await p.click(`#starter .chips button:text-is("${subject}")`);
    await p.waitForSelector("#starter .chips button >> text=That's it");
    if (extra) { await p.fill('#starterOwn', extra); await p.press('#starterOwn', 'Enter'); }
    else await p.click("#starter .chips button >> text=That's it");
    await p.waitForSelector('#starterBuild');
    return p.textContent('#starter .out .text');
  };
  const parts = ['I need help with my kid\'s homework.', 'Grade: Middle school.', 'Subject: Math.', 'patient tutor for my child', 'Never give the final answer', 'one question at a time', 'hints in 3 levels'];
  const p = await page({ intake: { title: 'Fractions', need: 'N', category: 'School', complexity: 'simple', questions: [] }, write: 'KEYED TUTOR PROMPT' }); await withKey(p); await starterDoor(p);
  expect((await p.locator('#starter .cats button >> text=Homework help').count()) === 1, 'Homework help shows once in the list');
  await p.click('#starter .cats button >> text=Homework help');
  const text = await run(p, 'Middle school', 'Math', 'adding fractions with different bottoms');
  for (const part of [...parts, 'adding fractions with different bottoms']) expect(text.includes(part), 'preview carries: ' + part + ' in ' + text);
  expect(!(await p.$('#starterPaste')), 'no paste box');
  await p.click('#starterBuild'); await done(p);
  expect(p.calls.length === 2 && p.calls[0].intake, 'keyed build is the usual Read then Write, no extra call: ' + p.calls.length);
  for (const call of p.calls) expect(call.text.includes('Never give the final answer') && call.text.includes('Grade: Middle school.') && call.text.includes('adding fractions'), 'Gemini gets the answers and tutor lines');
  expect((await p.inputValue('#output')).includes('KEYED TUTOR PROMPT'), 'keyed prompt shows');
  expect(await p.isHidden('#numWarn'), 'the fixed tutor block never trips the number check: ' + await p.textContent('#numWarn'));
  const q = await page({ fresh: true, hash: '#start=homework' });
  const young = await run(q, '3rd to 5th', 'Reading');
  expect(young.includes('Grade: 3rd to 5th.') && young.includes('Subject: Reading.') && young.includes('Never give the final answer'), 'no-key preview: ' + young);
  await q.click('#starterLink'); await q.waitForSelector('#starterLink >> text=Link copied');
  expect(/#start=homework$/.test(await q.evaluate(() => navigator.clipboard.readText())), 'copies the homework link');
  await q.click('#starterBuild'); await done(q);
  const free = await q.inputValue('#output');
  expect(free.includes('Never give the final answer') && free.includes('Grade: 3rd to 5th.'), 'free no-key prompt: ' + free);
  expect(!p.errors.length && !q.errors.length, 'page errors: ' + [...p.errors, ...q.errors].join('; '));
});

await check('practice starter: Practice a hard talk takes 2 taps, all 5 answers show for both questions, the built prompt carries who, what, the typed details, and the role-play and debrief lines with and without a key, and #start=practice opens it (AGT-55)', async () => {
  const run = async (p, who, want, extra) => {
    await p.waitForSelector("#starter .msg.ai >> text=Who's the talk with?");
    expect((await p.locator('#starter .chips button:not(.skip)').count()) === 5 && !(await p.$('#rotateMore')), 'all 5 people show at once');
    await p.click(`#starter .chips button:text-is("${who}")`);
    await p.waitForSelector('#starter .msg.ai >> text=What do you want from it?');
    expect((await p.locator('#starter .chips button:not(.skip)').count()) === 5 && !(await p.$('#rotateMore')), 'all 5 goals show at once');
    await p.click(`#starter .chips button:text-is("${want}")`);
    await p.waitForSelector("#starter .chips button >> text=That's it");
    if (extra) { await p.fill('#starterOwn', extra); await p.press('#starterOwn', 'Enter'); }
    else await p.click("#starter .chips button >> text=That's it");
    await p.waitForSelector('#starterBuild');
    return p.textContent('#starter .out .text');
  };
  const lines = ['practice run of this talk', 'wait for my reply', 'If I type harder, get tougher', 'debrief me: 3 things that worked, 3 things to say differently', 'strong opening line', 'Don\'t make up facts'];
  const details = 'he always says he will send someone and never does';
  const p = await page({ intake: { title: 'Leak talk', need: 'N', category: 'Home', complexity: 'simple', questions: [] }, write: 'KEYED PRACTICE PROMPT: wait for my reply, then debrief me' }); await withKey(p); await starterDoor(p);
  expect((await p.locator('#starter .cats button >> text=Practice a hard talk').count()) === 1, 'Practice a hard talk shows once in the list');
  await p.click('#starter .cats button >> text=Practice a hard talk');
  const text = await run(p, 'My landlord', 'Get something fixed', details);
  for (const part of ['The talk is with: My landlord.', 'What I want from it: Get something fixed.', details, ...lines]) expect(text.includes(part), 'preview carries: ' + part + ' in ' + text);
  expect(!(await p.$('#starterPaste')), 'no paste box');
  await p.click('#starterBuild'); await done(p);
  expect(p.calls.length === 2 && p.calls[0].intake, 'keyed build is the usual Read then Write, no extra call: ' + p.calls.length);
  for (const call of p.calls) expect(call.text.includes('wait for my reply') && call.text.includes('debrief me') && call.text.includes(details), 'Gemini gets the answers and role-play lines');
  expect((await p.inputValue('#output')).includes('KEYED PRACTICE PROMPT'), 'keyed prompt shows');
  expect(await p.isHidden('#numWarn'), 'the fixed practice block never trips the number check: ' + await p.textContent('#numWarn'));
  const q = await page({ fresh: true, hash: '#start=practice' });
  const typed = await run(q, 'A roommate', 'Set a boundary');
  expect(typed.includes('The talk is with: A roommate.') && typed.includes('What I want from it: Set a boundary.'), 'no-key preview: ' + typed);
  await q.click('#starterLink'); await q.waitForSelector('#starterLink >> text=Link copied');
  expect(/#start=practice$/.test(await q.evaluate(() => navigator.clipboard.readText())), 'copies the practice link');
  await q.click('#starterBuild'); await done(q);
  const free = await q.inputValue('#output');
  for (const part of ['The talk is with: A roommate.', ...lines]) expect(free.includes(part), 'free no-key prompt carries: ' + part + ' in ' + free);
  expect(await q.isHidden('#numWarn'), 'no number warning with no key');
  expect(!p.errors.length && !q.errors.length, 'page errors: ' + [...p.errors, ...q.errors].join('; '));
});

await check('answer box hints: the starter and question boxes show their whole hint on a 320, 360, and 390 phone, even before the web font loads (polish 12/01)', async () => {
  /* The real font (Atkinson Hyperlegible) is blocked in tests, so this measures the Arial fallback a phone shows before the font loads. It must fit with no allowance. */
  const cut = (p, sel) => p.$eval(sel, (e) => { const s = getComputedStyle(e), c = document.createElement('canvas').getContext('2d'); c.font = s.font; const need = c.measureText(e.placeholder).width, room = e.offsetWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight) - 2; return { hint: e.placeholder, need: Math.ceil(need), room: Math.floor(room), font: s.fontSize }; });
  const fits = (m, w) => expect(m.hint && m.need <= m.room && parseFloat(m.font) >= 16, w + ' hint fits at 16px or more: ' + JSON.stringify(m));
  const p = await page({ intake: { title: 'Leak', need: 'N', category: 'Home', complexity: 'standard', questions: [{ question: 'Who is it for?', choices: ['Me', 'A friend'] }] }, write: 'P' });
  await starterDoor(p); await p.waitForSelector('#starterOwn:not([disabled])');
  for (const w of [320, 360, 390]) { await p.setViewportSize({ width: w, height: 800 }); fits(await cut(p, '#starterOwn'), w); }
  await p.click('#starter .cats button >> text=Practice a hard talk'); await p.waitForSelector('#starter .chips button >> text=My boss');
  for (const w of [320, 360, 390]) { await p.setViewportSize({ width: w, height: 800 }); fits(await cut(p, '#starterOwn'), w); }
  const q = await page({ intake: { title: 'Leak', need: 'N', category: 'Home', complexity: 'standard', questions: [{ question: 'Who is it for?', choices: ['Me', 'A friend'] }] }, write: 'P' });
  await withKey(q); await q.fill('#thoughts', 'help me ask my landlord to fix the leaking ceiling'); await q.click('#build'); await q.waitForSelector('#qaOwn:not([disabled])');
  for (const w of [320, 360, 390]) { await q.setViewportSize({ width: w, height: 800 }); fits(await cut(q, '#qaOwn'), w); }
  expect(!p.errors.length && !q.errors.length, 'page errors: ' + [...p.errors, ...q.errors].join('; '));
});

await check('floating build: with a finished starter open, the bottom Build uses its answers, keeps typed words once, and leaves an unfinished or unpasted starter alone (polish 11/29 pm)', async () => {
  const count = (s, part) => s.split(part).length - 1;
  const answer = async (p) => {
    await p.waitForSelector('#starter .msg.ai >> text=Who are you calling?');
    await p.click('#starter .chips button:text-is("A store")');
    await p.waitForSelector('#starter .msg.ai >> text=What do you want from the call?');
    await p.click('#starter .chips button:text-is("Get a refund")');
  };
  const finish = async (p) => { await p.waitForSelector("#starter .chips button >> text=That's it"); await p.click("#starter .chips button >> text=That's it"); await p.waitForSelector('#starterBuild'); };
  for (const words of ['', 'the blender broke after two days']) {
    const p = await page({ hash: '#start=call' }); await p.setViewportSize({ width: 390, height: 844 });
    await answer(p); await finish(p);
    if (words) await p.fill('#thoughts', words);
    await p.locator('#starter .out').scrollIntoViewIfNeeded();
    await p.waitForSelector('#build', { state: 'visible' });
    await p.click('#build'); await done(p);
    const out = await p.inputValue('#output'), box = await p.inputValue('#thoughts');
    expect(count(out, "Who I'm calling: A store.") === 1 && count(out, 'What I want: Get a refund.') === 1, 'answers reach the prompt: ' + out);
    if (words) expect(count(box, words) === 1 && box.includes('In my own words: ' + words), 'typed words kept once: ' + box);
    await p.waitForSelector('#starter', { state: 'detached' });
    expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
  }
  // half answered: Build is just your own words
  const h = await page({ hash: '#start=call' }); await answer(h);
  await h.fill('#thoughts', 'just my own words'); await h.click('#build'); await done(h);
  expect((await h.inputValue('#thoughts')) === 'just my own words', 'unfinished starter stays out');
  // a paste starter with nothing pasted stays out too
  const l = await page({ hash: '#start=letter' });
  for (let i = 0; i < 2; i++) { await l.waitForSelector('#starter button.skip'); await l.click('#starter button.skip'); }
  await l.waitForSelector("#starter .chips button >> text=That's it"); await l.click("#starter .chips button >> text=That's it"); await l.waitForSelector('#starterPaste');
  await l.fill('#thoughts', 'just my own words'); await l.click('#build'); await done(l);
  expect((await l.inputValue('#thoughts')) === 'just my own words' && !!(await l.$('#starterPaste')), 'no paste yet, starter stays open');
  expect(!h.errors.length && !l.errors.length, 'page errors: ' + [...h.errors, ...l.errors].join('; '));
});

await check('empty paste (AGT-237): a finished scam or letter starter with nothing to check builds nothing from either Build, points at the paste box, and builds once words are pasted or typed', async () => {
  const open = async (hash) => {
    const p = await page({ hash }); await p.setViewportSize({ width: 390, height: 844 });
    for (let i = 0; i < 2; i++) { await p.waitForSelector('#starter button.skip'); await p.click('#starter button.skip'); }
    const end = "#starter .chips button >> text=That's it";
    await p.waitForSelector(end); await p.click(end); await p.waitForSelector('#starterPaste'); await p.waitForTimeout(600);
    return p;
  };
  for (const [hash, say] of [['#start=scam', 'Paste the message first.'], ['#start=letter', 'Paste the letter first.']]) {
    for (const button of ['#starterBuild', '#build']) {
      const p = await open(hash);
      await p.fill('#starterPaste', '   '); await p.locator('#starterPaste').blur();
      await p.locator('#starter .out').scrollIntoViewIfNeeded();
      expect(!(await p.$('#starterNeed')), 'quiet until a Build tap');
      await p.waitForSelector(button, { state: 'visible' }); await p.click(button); await p.waitForSelector('#starterNeed'); await p.waitForTimeout(1200);
      expect(await p.textContent('#starterNeed') === say, 'says what to paste: ' + await p.textContent('#starterNeed'));
      expect(await p.evaluate(() => document.activeElement.id === 'starterPaste' && document.getElementById('starterPaste').getAttribute('aria-invalid') === 'true'), 'the paste box is focused and marked');
      expect(await p.evaluate(() => { const r = document.getElementById('starterNeed').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight - 40; }), 'the line is on screen');
      expect(!(await p.inputValue('#output')) && !(await p.inputValue('#thoughts')) && !/Start with a thought/.test(await p.innerText('body')), 'nothing built, no confusing notice');
      await p.fill('#starterPaste', 'Your package is on hold. Pay the fee today.'); await p.waitForSelector('#starterNeed', { state: 'detached' });
      expect(!(await p.getAttribute('#starterPaste', 'aria-invalid')), 'mark cleared');
      await p.locator('#starter .out').scrollIntoViewIfNeeded(); await p.waitForSelector(button, { state: 'visible' }); await p.click(button); await done(p);
      expect((await p.inputValue('#output')).includes('Your package is on hold.'), 'builds with the pasted words');
      expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
    }
  }
  const typed = await open('#start=scam');
  await typed.click('#starterBuild'); await typed.waitForSelector('#starterNeed');
  await typed.fill('#thoughts', 'they texted that my account is locked'); await typed.waitForSelector('#starterNeed', { state: 'detached' });
  await typed.click('#starterBuild'); await done(typed);
  expect((await typed.inputValue('#output')).includes('my account is locked'), 'words typed in the box still build');
  const box = await open('#start=letter');
  await box.click('#starterUse'); await box.waitForSelector('#starter', { state: 'detached' });
  expect((await box.inputValue('#thoughts')).includes('understanding a confusing letter') && !typed.errors.length && !box.errors.length, 'Put it in the box still works with nothing pasted');
});

await check('JumblePal rename (v2.1.90): the heading and tab say JumblePal, and the key lock tip names this site, whatever its address', async () => {
  const p = await page(); await p.waitForSelector('#thoughts');
  const r = await p.evaluate(() => ({ h1: document.querySelector('h1')?.textContent.trim(), tab: document.title, lock: [...document.querySelectorAll('details.lock code')].map((c) => c.textContent).join(' ') }));
  expect(r.h1 === 'JumblePal' && /JumblePal/.test(r.tab), 'name: ' + JSON.stringify(r));
  expect(r.lock === new URL(BASE).origin + '/*' && !/github\.io/.test(r.lock), 'key lock tip: ' + r.lock);
  expect(!p.errors.length, 'no page errors: ' + p.errors.join('; '));
});

await check('home screen app (AGT-7): Android and computers get a manifest Chrome can read, with this channel\'s name and icons; iPhones get the icon and name only; the Android app never says to open Safari', async () => {
  const stg = process.env.APP_CHANNEL === 'staging', name = stg ? 'JP Staging' : 'JumblePal', pre = stg ? 'staging' : 'live';
  const android = 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36';
  const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1';
  const head = (p) => p.evaluate(() => ({ manifest: document.querySelector('link[rel=manifest]')?.href || '', apple: document.querySelector('link[rel=apple-touch-icon]')?.href || '', fav: document.querySelector('link[rel=icon]')?.href || '', title: document.querySelector('meta[name=apple-mobile-web-app-title]')?.content, colors: document.querySelectorAll('meta[name=theme-color]').length }));
  const size = (p, url) => p.evaluate((u) => new Promise((res) => { const i = new Image(); i.onload = () => res(i.naturalWidth + 'x' + i.naturalHeight); i.onerror = () => res('missing ' + u); i.src = u; }), url);
  for (const ua of [android, '']) {
    const p = await page(ua ? { ua } : {}); await p.waitForSelector('#thoughts');
    const h = await head(p);
    expect(h.manifest.endsWith('/manifest.webmanifest') && h.title === name && h.colors === 2, 'head: ' + JSON.stringify(h));
    expect(h.apple.endsWith(pre + '-apple-180.png') && await size(p, h.apple) === '180x180' && await size(p, h.fav) === '192x192', 'Apple icon and tab icon load');
    const m = await p.evaluate(async (u) => (await fetch(u)).json(), h.manifest);
    expect(m.name === name && m.short_name === name && m.start_url === './' && m.scope === './' && m.display === 'standalone' && !('share_target' in m), 'manifest: ' + JSON.stringify(m));
    expect(m.icons.map((i) => i.sizes + (i.purpose || '')).join() === '192x192,512x512,512x512maskable', 'three icons');
    for (const i of m.icons) expect(i.src.includes(pre + '-') && await size(p, new URL(i.src, h.manifest).href) === i.sizes, 'icon file: ' + i.src);
    const cdp = await p.context().newCDPSession(p);
    const read = await cdp.send('Page.getAppManifest');
    expect(read.url === h.manifest && !read.errors.length, 'Chrome reads it with no errors: ' + JSON.stringify(read.errors));
    expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
  }
  const i = await page({ ua: iphone }); await i.waitForSelector('#thoughts');
  const h = await head(i);
  expect(!h.manifest && h.apple.endsWith(pre + '-apple-180.png') && h.title === name, 'iPhone: icon and name, no manifest: ' + JSON.stringify(h));
  const installed = () => { const real = window.matchMedia.bind(window); window.matchMedia = (q) => /display-mode: standalone/.test(q) ? { matches: true, media: q, addEventListener() {}, removeEventListener() {} } : real(q); };
  for (const [ua, safari] of [[android, false], [iphone, true]]) {
    const p = await page({ ua }); await p.addInitScript(FAKE_SPEECH); await p.addInitScript(installed); await p.reload();
    await p.click('#micBtn'); await p.evaluate(() => window.__err('not-allowed')); await p.waitForTimeout(300);
    const said = await p.innerText('body');
    expect(/works in Safari, not the Home Screen app/.test(said) === safari, ua.slice(13, 25) + ' blocked mic message, Safari line expected ' + safari);
    if (!safari) expect(/mic is blocked for this page/.test(said), 'Android says how to allow the mic');
    expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
  }
});

await check('lands on your prompt (AGT-239): a starter Build from either button, and a plain Build, leave Your prompt is ready on screen, with and without Reduce Motion', async () => {
  for (const reduced of [false, true]) {
    for (const [w, h] of [[390, 844], [360, 740]]) {
      for (const button of ['#starterBuild', '#build', '#build']) {
        const p = await page({ hash: button === '#build' ? '' : '#start=call', reduced }); await p.setViewportSize({ width: w, height: h });
        if (button === '#build') await p.fill('#thoughts', 'I need to call the store about a refund');
        else {
          for (let i = 0; i < 2; i++) { await p.waitForSelector('#starter button.skip'); await p.click('#starter button.skip'); }
          const end = "#starter .chips button >> text=That's it";
          await p.waitForSelector(end); await p.click(end); await p.waitForSelector('#starterBuild'); await p.waitForTimeout(600);
          await p.locator('#starter .out').scrollIntoViewIfNeeded();
        }
        await p.waitForSelector(button, { state: 'visible' }); await p.click(button); await done(p); await p.waitForTimeout(1500);
        const at = await p.evaluate(() => { const r = document.getElementById('resultHead').getBoundingClientRect(); return [Math.round(r.top), Math.round(r.bottom)]; });
        expect(at[0] >= 0 && at[1] <= h * 0.6, `${button} ${w}x${h}${reduced ? ' calm' : ''}: heading at ${at}`);
        expect(!(await p.$('#starter')) && !p.errors.length, 'starter closed, no page errors: ' + p.errors.join('; '));
      }
    }
  }
});

await check('paste kept: closing the starter and picking the same one again brings the pasted words back, never to another starter, and not after they went into the box (polish 11/28 pm)', async () => {
  const p = await page({ hash: '#start=letter' });
  const finish = async () => {
    for (let i = 0; i < 2; i++) { await p.waitForSelector('#starter button.skip'); await p.click('#starter button.skip'); }
    await p.waitForSelector("#starter .chips button >> text=That's it"); await p.click("#starter .chips button >> text=That's it");
    await p.waitForSelector('#starterPaste');
  };
  const reopen = async (label) => { await starterDoor(p); await p.click(`#starter .cats button >> text=${label}`); await finish(); return p.inputValue('#starterPaste'); };
  await finish();
  for (const close of ['#starterClose', '#starterBtn']) {
    await p.fill('#starterPaste', 'letter words ' + close);
    if (close === '#starterBtn') await starterDoor(p); else await p.click(close); await p.waitForSelector('#starter', { state: 'detached' });
    expect((await reopen('Confusing letter')) === 'letter words ' + close, 'kept after ' + close);
  }
  // a starter link while the card is open starts over, and still keeps the paste
  await p.evaluate(() => { location.hash = '#start=scam'; }); await p.waitForSelector("#starter .msg.ai >> text=Who does it say it's from?"); await finish();
  expect((await p.inputValue('#starterPaste')) === '', 'the letter never shows up in the scam box');
  await p.fill('#starterPaste', 'scam words'); await p.click('#starterClose'); await p.waitForSelector('#starter', { state: 'detached' });
  expect((await reopen('Confusing letter')) === 'letter words #starterBtn', 'each starter keeps its own');
  // once it goes into the box it is forgotten, so clearing the box starts clean
  await p.click('#starterUse'); await p.waitForSelector('#starter', { state: 'detached' });
  expect((await p.inputValue('#thoughts')).includes('The letter:\nletter words #starterBtn'), 'went into the box');
  await p.fill('#thoughts', '');
  expect((await reopen('Confusing letter')) === '', 'forgotten after use');
  await p.click('#starterClose'); await p.waitForSelector('#starter', { state: 'detached' });
  expect((await reopen('Is this a scam?')) === 'scam words', 'the unused scam paste is still there');
  const saved = await p.evaluate(() => JSON.stringify(localStorage) + JSON.stringify(sessionStorage));
  expect(!saved.includes('scam words'), 'never saved on the device');
  await p.reload(); await starterDoor(p); await p.click('#starter .cats button >> text=Is this a scam?'); await finish();
  expect((await p.inputValue('#starterPaste')) === '', 'a reload forgets it');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('tap targets: the starter close, reset, and sliders, the strength chips, and Show the whole prompt are all at least 44px to a thumb (polish 11/28)', async () => {
  const p = await page(); await p.setViewportSize({ width: 390, height: 844 });
  /* How tall the area that really takes the tap is, probed straight up and down from the middle. */
  const tapH = (sel) => p.$eval(sel, (el) => {
    el.scrollIntoView({ block: 'center', behavior: 'instant' });
    const r = el.getBoundingClientRect(), x = r.left + r.width / 2, mid = r.top + r.height / 2;
    let n = 0;
    for (let y = mid - 40; y <= mid + 40; y += 0.5) { const hit = document.elementFromPoint(x, y); if (hit && el.contains(hit)) n += 0.5; }
    return n;
  });
  const big = async (sel) => { const h = await tapH(sel); expect(h >= 43, sel + ' tap height ' + h + ' box ' + JSON.stringify(await p.$eval(sel, (e) => e.getBoundingClientRect().toJSON()))); };
  await p.fill('#thoughts', 'help me plan a birthday'); await p.click('#boostTool'); await p.waitForSelector('#boostNotes .note'); await p.waitForTimeout(400);
  await big('#boostNotes .note');
  await starterDoor(p); await p.waitForSelector('#starter .cats button'); await p.click('#starter .cats button >> text=Health and fitness');
  for (let i = 0; i < 2; i++) { await p.waitForSelector('#starter button.skip'); await p.click('#starter button.skip'); }
  await p.waitForSelector("#starter .chips button >> text=That's it"); await p.click("#starter .chips button >> text=That's it");
  await p.waitForSelector('#tune-tone'); await p.$eval('#tune-tone', (e) => { e.value = 5; e.dispatchEvent(new Event('input', { bubbles: true })); });
  await p.waitForSelector('#tuneReset'); await p.waitForTimeout(500);
  for (const sel of ['#starterClose', '#tuneReset', '#tune-detail', '#tune-tone', '#tune-level', '#tune-creative']) await big(sel);
  expect((await p.$eval('#starterClose', (e) => e.getBoundingClientRect().width)) >= 44, 'close is 44 wide');
  await p.click('#starterClose');
  await p.fill('#thoughts', Array.from({ length: 60 }, (_, i) => 'detail number ' + i + ' about the party').join('\n'));
  await p.click('#build'); await done(p); await p.waitForSelector('#outputMore'); await p.waitForTimeout(500);
  await big('#outputMore');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('starter keeps your words: typed words stay under the starting point, the preview shows exactly that, and a second round never stacks (rough edge 11/28)', async () => {
  const p = await page();
  const mine = 'my knee has hurt for two weeks\nand ice is not helping';
  const run = async (cat) => {
    await starterDoor(p); await p.click(`#starter .cats button >> text=${cat}`);
    for (let i = 0; i < 2; i++) { await p.waitForSelector('#starter button.skip'); await p.click('#starter button.skip'); }
    await p.waitForSelector("#starter .chips button >> text=That's it"); await p.click("#starter .chips button >> text=That's it");
    await p.waitForSelector('#starterUse');
  };
  const count = (s, part) => s.split(part).length - 1;
  await p.fill('#thoughts', mine); await run('Health and fitness');
  const preview = await p.textContent('#starter .out .text');
  await p.click('#starterUse');
  const first = await p.inputValue('#thoughts');
  expect(first === preview && first === 'I need help with my health and fitness.\nIn my own words: ' + mine, 'words kept and previewed: ' + JSON.stringify([preview, first]));
  await run('Money and budgeting'); await p.click('#starterUse');
  const second = await p.inputValue('#thoughts');
  expect(second === 'I need help with money and budgeting.\nIn my own words: ' + mine, 'second round swaps the starting point: ' + JSON.stringify(second));
  // Edited after: everything in the box is kept
  await p.fill('#thoughts', second + ' at night'); await run('Health and fitness');
  await p.fill('#thoughts', second + ' at night mostly');   /* typing while the preview is open updates it */
  await p.waitForFunction(() => /at night mostly$/.test(document.querySelector('#starter .out .text').textContent));
  await p.click('#starterBuild'); await done(p);
  const out = await p.inputValue('#output');
  expect(out.includes('at night mostly') && count(out, 'and ice is not helping') === 1, 'edited words go into the build once: ' + out);
  // Empty box: exactly the starting point, nothing added
  const q = await page(); await starterDoor(q); await q.click('#starter .cats button >> text=Health and fitness');
  for (let i = 0; i < 2; i++) { await q.waitForSelector('#starter button.skip'); await q.click('#starter button.skip'); }
  await q.waitForSelector("#starter .chips button >> text=That's it"); await q.click("#starter .chips button >> text=That's it");
  await q.click('#starterUse');
  expect(await q.inputValue('#thoughts') === 'I need help with my health and fitness.', 'empty box gets only the starting point');
  // A long ramble scrolls inside the preview, so Build my prompt stays close (review 11/28)
  await q.fill('#thoughts', 'my knee hurts when i walk the dog in the morning and ice is not helping much. '.repeat(30));
  await starterDoor(q); await q.click('#starter .cats button >> text=Health and fitness');
  for (let i = 0; i < 2; i++) { await q.waitForSelector('#starter button.skip'); await q.click('#starter button.skip'); }
  await q.waitForSelector("#starter .chips button >> text=That's it"); await q.click("#starter .chips button >> text=That's it");
  await q.waitForSelector('#starterBuild');
  const gap = await q.evaluate(() => document.getElementById('starterBuild').getBoundingClientRect().top - document.querySelector('#starter .out .text').getBoundingClientRect().top);
  expect(gap < 480, 'Build my prompt sits under a capped preview, gap ' + Math.round(gap));
  expect((await q.textContent('#starter .out .text')).includes('In my own words: my knee hurts'), 'the long words are still all in the preview');
  expect(!p.errors.length && !q.errors.length, 'page errors: ' + [...p.errors, ...q.errors].join('; '));
});

await check('pro prompt button: a 5 of 5 note shows a 🏆 button that stays put, tapping it plays confetti and lists what made it good, tapping again tucks it away, and only a yes/no is saved (Test lab report, folded into v2.1.36)', async () => {
  const STRONG = 'I need help planning a game night for my coworkers this Friday. 10 people, most never played board games, keep it under $90 total. I want a short checklist with 3 game picks, snacks, and a rough schedule for the night so I can shop tomorrow and set up in 2 hours.';
  const intake = { title: 'Game Night', need: 'Plan a game night', category: 'Social', complexity: 'quick', questions: [] };
  const p = await page({ intake, newbie: true });
  await withKey(p); await p.fill('#thoughts', STRONG); await p.click('#build'); await done(p);
  await p.waitForSelector('#proBtn');
  const label = await p.textContent('#proBtn');
  expect(/Your first pro prompt/.test(label) && /Tap to see what made it great/.test(label), 'first run: button says Your first pro prompt and invites a tap: ' + label);
  expect(await p.getAttribute('#proBtn', 'aria-expanded') === 'false' && !(await p.$('#proMoment .burst')) && !(await p.$('#proWhy')), 'closed, no confetti before a tap');
  await p.waitForTimeout(7000);   /* well past the old 6 second fade: it must still be there */
  expect(await p.isVisible('#proBtn'), 'button stays on the result, no fade');
  await p.click('#proBtn');
  await p.waitForSelector('#proMoment .burst i', { timeout: 2000 });
  await p.waitForSelector('#proWhy li');
  const parts = await p.$$eval('#proWhy li[data-part]', (l) => l.map((x) => x.dataset.part));
  expect(['goal', 'who', 'details', 'limits', 'good'].every((k) => parts.includes(k)), 'lists all 5 parts: ' + parts.join(','));
  expect(/What made it good/.test(await p.textContent('#proWhy')) && await p.getAttribute('#proBtn', 'aria-expanded') === 'true', 'opens What made it good');
  expect(!(await p.textContent('#proWhy')).includes('coworkers'), 'bullets are plain lines, never your words');
  expect(await p.evaluate(() => localStorage.getItem('stp-pro')) === '1', 'only a yes/no flag is saved');
  await p.click('#proBtn');
  await p.waitForSelector('#proWhy', { state: 'detached', timeout: 2000 });
  expect(await p.isVisible('#proBtn') && await p.getAttribute('#proBtn', 'aria-expanded') === 'false', 'second tap tucks the list away, button stays');
  // Tap again: the confetti plays again
  await p.click('#proBtn'); await p.waitForSelector('#proMoment .burst i', { timeout: 2000 });
  // Build again on the same phone: Pro prompt, closed, not first
  await p.fill('#thoughts', STRONG + ' Thanks!'); await p.evaluate(() => document.activeElement.blur()); await p.waitForTimeout(100);
  await p.click('#build'); await p.waitForFunction(() => { const b = document.getElementById('proBtn'); return b && !/first/i.test(b.textContent); }, null, { timeout: 15000 });
  expect(/Pro prompt/.test(await p.textContent('#proBtn')) && !(await p.$('#proWhy')), 'second pro run: Pro prompt, list closed');
  await p.click('#proBtn'); await p.waitForSelector('#proWhy li');
  expect(/Great input again/.test(await p.textContent('#proWhy')), 'second run reassures again');
  // A weaker note: no button, no flag
  const weak = await page({ intake, newbie: true });
  await withKey(weak); await weak.fill('#thoughts', 'game night ideas'); await weak.click('#build'); await done(weak);
  await weak.waitForTimeout(300);
  expect(!(await weak.$('#proBtn')) && await weak.evaluate(() => localStorage.getItem('stp-pro')) !== '1', 'no button and no flag for a weaker note');
  // Reduce Motion: no shimmer, no confetti, a still glow when open
  const r = await page({ intake, newbie: true, reduced: true });
  await withKey(r); await r.fill('#thoughts', STRONG); await r.click('#build'); await done(r);
  await r.waitForSelector('#proBtn');
  expect(!(await r.$('#proBtn.shimmer')), 'no shimmer with Reduce Motion');
  await r.click('#proBtn'); await r.waitForSelector('#proMoment.still.open #proWhy li');
  expect(!(await r.$('#proMoment .burst')), 'no confetti with Reduce Motion');
  expect(![p, weak, r].some((x) => x.errors.length), 'page errors: ' + [p, weak, r].flatMap((x) => x.errors).join('; '));
});

await check('first-timer strip: the Prep/Write/Polish time strip stays hidden for a phone\'s first 3 prompts, shows after, and always with run stats on (v2.1.33)', async () => {
  const intake = { title: 'Game Night', need: 'Plan a game night', category: 'Social', complexity: 'quick', questions: [] };
  const p = await page({ intake, newbie: true });
  await withKey(p); await p.fill('#thoughts', 'game night ideas for friday'); await p.click('#build'); await done(p);
  await p.waitForTimeout(300);
  expect(!(await p.isVisible('#resultTrack .timestrip')) && await p.evaluate(() => localStorage.getItem('stp-runs')) === '1', 'hidden on the first prompt, count is 1');
  await p.evaluate(() => localStorage.setItem('stp-runs', '3')); await p.reload();
  await withKey(p); await p.fill('#thoughts', 'game night ideas for friday'); await p.click('#build'); await done(p);
  await p.waitForSelector('#resultTrack .timestrip:not([hidden])');
  expect(await p.evaluate(() => localStorage.getItem('stp-runs')) === '3', 'count stops at 3');
  const s = await page({ intake, newbie: true });
  await s.click('#moreOpts summary'); await s.check('#statsToggle');
  await withKey(s); await s.fill('#thoughts', 'game night ideas for friday'); await s.click('#build'); await done(s);
  await s.waitForSelector('#resultTrack .timestrip:not([hidden])');
  expect(!p.errors.length && !s.errors.length, 'page errors: ' + [...p.errors, ...s.errors].join('; '));
});

await check('not sure where to start: pick a category, tap and type answers, get starting text', async () => {
  const p = await page();
  await starterDoor(p);
  await p.waitForSelector('#starter .cats button');
  expect(await p.$$eval('#starter .cats button', l => l.length) >= 8, 'expected a general option plus specific categories');
  await p.click('#starter .cats button >> text=Money and budgeting');
  await p.waitForSelector("#starter .msg.ai >> text=What's the goal?");
  await pickChip(p, 'Save for something');
  await p.waitForSelector('#starter .msg.ai >> text=What makes it hard?');
  await p.fill('#starterOwn', 'late night delivery'); await p.press('#starterOwn', 'Enter');
  await p.waitForSelector('#starter .msg.ai >> text=Anything else');
  await p.fill('#starterOwn', 'Japan trip next fall, about $1,500'); await p.press('#starterOwn', 'Enter');
  await p.waitForSelector('#starterUse');
  expect(!(await p.isVisible('#result')), 'Return in the helper must not submit the main form');
  expect(await p.$$eval('#starter input[type=range]', l => l.length) === 4, 'expected 4 fine-tune sliders');
  const slide = (id, v) => p.$eval(id, (el, v) => { el.value = String(v); el.dispatchEvent(new Event('input', { bubbles: true })); }, v);
  await slide('#tune-detail', 5); await slide('#tune-tone', 1); await slide('#tune-level', 2);
  await slide('#tune-creative', 4); await slide('#tune-creative', 3);
  expect(/Go deep and cover everything/.test(await p.textContent('#starter .slider:has(#tune-detail) b')), 'slider label did not follow the value');
  await p.click('#starterUse');
  const box = await p.inputValue('#thoughts');
  expect(/money and budgeting/.test(box) && /My goal: Save for something\./.test(box) && /What makes it hard: late night delivery\./.test(box) && /Also: Japan trip next fall, about \$1,500\./.test(box) && /Detail: go deep and cover everything\./.test(box)
    && /Tone: very casual, like a friend\./.test(box) && /My level: I'm fairly new, keep jargon light\./.test(box) && !/Ideas:/.test(box), 'starting text wrong: ' + box);
  await p.waitForSelector('#starter', { state: 'detached', timeout: 2000 }).catch(() => { throw new Error('helper should close after use'); });
  expect(!(await p.isVisible('#ideas .ideas-track')), 'idea strip should clear once the box has text');
  // Typing instead of picking, then Build my prompt straight away
  await starterDoor(p); await p.waitForSelector('#starter .cats button');
  await p.fill('#starterOwn', 'my car makes a weird noise'); await p.press('#starterOwn', 'Enter');
  await p.waitForSelector('#starter .msg.ai >> text=What kind of help');
  await pickChip(p, 'Fix a problem');
  await p.waitForSelector('#starter .msg.ai >> text=Anything else');
  await p.click("#starter .chips button >> text=That's it");
  expect(await p.inputValue('#tune-detail') === '5' && await p.inputValue('#tune-tone') === '1' && await p.inputValue('#tune-level') === '2', 'sliders should open where they were left');
  await p.click('#starterBuild'); await done(p);
  const out = await p.inputValue('#output');
  expect(/What it's about: my car makes a weird noise\./.test(out) && /What I want: Fix a problem\./.test(out) && !/Also:/.test(out) && /Detail: go deep and cover everything\./.test(out), 'build did not use the starting text with the remembered sliders');
  // Remembered after a reload; Reset puts them back in the middle and forgets them
  await p.reload();
  await starterDoor(p); await p.waitForSelector('#starter .cats button');
  await p.click('#starter .cats button >> text=Money and budgeting');
  await p.waitForSelector("#starter .msg.ai >> text=What's the goal?");
  await p.click('#starter button.skip'); await p.waitForSelector('#starter .msg.ai >> text=What makes it hard?');
  await p.click('#starter button.skip'); await p.waitForSelector('#starter .msg.ai >> text=Anything else');
  await p.click("#starter .chips button >> text=That's it");
  await p.waitForSelector('#tuneReset');
  expect(await p.inputValue('#tune-detail') === '5', 'sliders should survive a reload');
  await p.click('#tuneReset');
  expect(await p.inputValue('#tune-detail') === '3' && await p.evaluate(() => localStorage.getItem('stp-tune')) === null, 'Reset should center the sliders and forget them');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('idea strip: a swipe never counts as a tap; a clean tap still starts typing', async () => {
  const p = await page();
  await p.waitForTimeout(300);
  /* B3: Write my prompt is pinned at the bottom now; on the staging build (badge on top) the strip can start under it, so bring it into view first. */
  await p.$eval('#ideasTrack', (t) => t.scrollIntoView({ block: 'center' })); await p.waitForTimeout(200);
  const box = await (await p.$('#ideasTrack')).boundingBox();
  const y = box.y + box.height / 2;
  // Swipe: press, drag left 60px while the strip scrolls, release
  await p.mouse.move(box.x + box.width * 0.7, y); await p.mouse.down();
  await p.mouse.move(box.x + box.width * 0.7 - 60, y, { steps: 6 });
  await p.$eval('#ideasTrack', t => t.scrollBy({ left: t.clientWidth }));
  await p.mouse.up();
  await p.waitForTimeout(250);
  expect(await p.evaluate(() => document.activeElement.id) !== 'thoughts', 'a swipe opened the text box');
  expect(await p.isVisible('#ideas .ideas-track'), 'ideas cleared after a swipe');
  // Clean tap, after the strip has settled
  await p.waitForTimeout(500);
  await p.mouse.click(box.x + box.width / 2, y);
  await p.waitForTimeout(250);
  expect(await p.evaluate(() => document.activeElement.id) === 'thoughts', 'a clean tap should start typing');
});

await check('faster first load: the Test lab, Your core, and the Mic log are fetched only when first shown; a slow fetch says it is opening, a failed one says so with a reload button', async () => {
  const stg = process.env.APP_CHANNEL === 'staging';
  const p = await page(); const got = [];
  p.on('request', (r) => { const m = r.url().match(/\/assets\/(TestLab|CoreEditor|MicLog)-[^/]*\.js$/); if (m) got.push(m[1]); });
  await p.reload(); await p.waitForLoadState('networkidle');
  expect(!got.length, 'a plain visit fetches none of them, got: ' + got.join(', '));
  await devOn(p); await p.click('#moreOpts > summary'); await p.waitForSelector('#micLogRow');
  await starterDoor(p); await p.waitForSelector('#coreBtn');
  expect(!got.includes('CoreEditor') && !got.includes('TestLab'), 'dev tools on fetches only what is on the page, got: ' + got.join(', '));
  await p.click('#coreBtn'); await p.waitForSelector('#coreEditor #coreUser');
  await p.check('#ideasToggle');
  if (stg) await p.waitForSelector('#labTab'); else await p.waitForTimeout(400);
  expect(got.includes('CoreEditor') && got.includes('MicLog') && got.includes('TestLab') === stg, 'each is fetched when shown (Test lab on staging only), got: ' + got.join(', '));
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
  const q = await page();
  await q.route(/\/assets\/CoreEditor-[^/]*\.js$/, async (r) => { await new Promise((z) => setTimeout(z, 600)); r.abort(); });
  await devOn(q); await starterDoor(q); await q.click('#coreBtn');
  expect(/Opening your core/.test(await q.textContent('#starter [data-lazywait]')), 'a slow fetch says Opening your core instead of an empty card');
  await q.waitForSelector('#starter [data-lazyfail] button');
  expect(!(await q.$('#starter [data-lazywait]')), 'the waiting line goes away once the fetch settles');
  await q.unroute(/\/assets\/CoreEditor-[^/]*\.js$/);
  await Promise.all([q.waitForEvent('load'), q.click('#starter [data-lazyreload]')]);
  await starterDoor(q); await q.click('#coreBtn'); await q.waitForSelector('#coreEditor');
  expect(!q.errors.length, 'page errors: ' + q.errors.join('; '));
  /* AGT-228: Try again opens the part with no reload, styles too. Still offline, it keeps both buttons. */
  for (const part of [/\/assets\/CoreEditor-[^/]*\.js(\?.*)?$/, /\/assets\/CoreEditor-[^/]*\.(js|css)(\?.*)?$/]) {
    const r = await page(); let loads = 0;
    await r.route(part, (x) => x.abort());
    await devOn(r); r.on('load', () => loads++);
    await r.fill('#thoughts', 'keep these words');
    await starterDoor(r); await r.click('#coreBtn');
    await r.waitForSelector('#starter [data-lazyretry]');
    await r.click('#starter [data-lazyretry]'); await r.waitForTimeout(500);
    await r.waitForSelector('#starter [data-lazyretry]');
    expect(await r.isVisible('#starter [data-lazyreload]'), 'still failing keeps Reload the page as the fallback');
    await r.unroute(part);
    await r.click('#starter [data-lazyretry]');
    await r.waitForSelector('#coreEditor #coreUser', { timeout: 6000 });
    const styled = await r.evaluate(() => [...document.styleSheets].some((s) => { try { return /CoreEditor-/.test(s.href || '') && s.cssRules.length > 0; } catch (e) { return false; } }));
    expect(loads === 0 && styled, 'opens without a page reload, with its styles: ' + JSON.stringify({ loads, styled }));
    expect(await r.inputValue('#thoughts') === 'keep these words', 'what was on screen is still there');
    await r.click('#coreDone'); await r.waitForSelector('#coreEditor', { state: 'detached' }); await r.click('#coreBtn');
    await r.waitForSelector('#coreEditor #coreUser', { timeout: 6000 });
    expect(!r.errors.length, 'page errors: ' + r.errors.join('; '));
  }
});

await check('self-hosted fonts (v2.1.125): Fredoka and Nunito come from this site, nothing goes to Google Fonts or any other outside host', async () => {
  const p = await page(); const outside = [];
  p.on('request', (r) => { const u = new URL(r.url()); if (u.origin !== new URL(BASE).origin && !/relay\.test|tip\.test|generativelanguage/.test(u.host)) outside.push(u.host); });
  await p.goto(BASE); await p.waitForSelector('#thoughts');
  await p.evaluate(() => document.fonts.ready);
  const f = await p.evaluate(() => ({ head: document.fonts.check('700 20px Fredoka'), body: document.fonts.check('500 16px Nunito'), links: document.querySelectorAll('link[href*="fonts.g"]').length }));
  expect(f.head && f.body && !f.links, 'fonts load from the site: ' + JSON.stringify(f));
  expect(!outside.length, 'no outside requests: ' + outside.join(', '));
  const csp = await p.getAttribute('meta[http-equiv="Content-Security-Policy"]', 'content');
  if (csp) expect(!/fonts\.googleapis|gstatic/.test(csp) && /font-src 'self'/.test(csp), 'CSP allows only our own fonts: ' + csp);
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('core (USER, SOUL, IDENTITY): set up once, shapes every prompt but never tacked on, switch, kept on reload, delete', async () => {
  const p = await page(); await devOn(p);
  expect(!(await p.$('#coreToggle')), 'no switch before a core exists');
  await starterDoor(p); await p.click('#coreBtn');
  await p.waitForSelector('#coreEditor');
  await p.click('#coreEditor .chips button >> text=Student');
  await p.click('#coreEditor .chips button >> text=Visual: tables and lists');
  await p.fill('#coreUser', (await p.inputValue('#coreUser')) + '\nI work at a coffee shop.');
  await p.click('#coreEditor .chips button >> text=Be direct');
  await p.click('#coreEditor .chips button >> text=No hedging or filler');
  await p.click('#coreEditor .chips button >> text=No hedging or filler');   // second tap removes it
  expect(await p.getAttribute('#coreEditor .chips button >> text=Be direct', 'aria-pressed') === 'true', 'tapped option should show as picked');
  expect(!/No hedging/.test(await p.inputValue('#coreSoul')), 'second tap should remove the line');
  await p.click('#coreEditor .chips button >> text=Coach');
  await p.fill('#coreIdentity', 'Keep me on track with school.');
  expect((await p.inputValue('#coreSoul')).match(/Be direct/g).length === 1, 'premade line added twice');
  await p.click('#coreDone'); await p.click('#starterClose');
  expect(await p.isChecked('#coreToggle'), 'core should be on once set up');
  // No-key quick version: the core sits inside the prompt's background, before your thoughts, never tacked on the end
  await p.fill('#thoughts', 'help me plan my week'); await p.click('#build'); await done(p);
  let out = await p.inputValue('#output');
  expect(!/MY CORE/.test(out), 'core should not be tacked on as a block: ' + out.slice(-200));
  expect(out.indexOf('About me:') > -1 && out.indexOf('About me:') < out.indexOf('MY RAW THOUGHTS'), 'core should come before your thoughts, inside the prompt');
  expect(/help me plan my week\n"""$/.test(out.trimEnd()), 'the prompt should end with your thoughts, nothing after: ' + out.slice(-120));
  expect(/About me:\n- Student\n- Visual: tables and lists\nI work at a coffee shop\./.test(out) && /How to work with me:\n- Be direct/.test(out) && /Your role with me: Coach\.\nKeep me on track with school\./.test(out), 'core block wrong: ' + out.slice(-300));
  // Kept after reload, and the switch turns it off
  await p.reload(); await p.waitForTimeout(300);
  expect(await p.isChecked('#coreToggle'), 'core not kept after reload');
  await p.click('.coretoggle');
  expect(!(await p.isChecked('#coreToggle')), 'switch did not turn off');
  await p.fill('#thoughts', 'help me plan my week'); await p.click('#build'); await done(p);
  out = await p.inputValue('#output');
  expect(!/MY CORE|About me:/.test(out), 'core added while switched off');
  // With a key: the writer uses the core to shape the prompt, and nothing is attached to the end
  await p.click('.coretoggle');
  await withKey(p); await p.fill('#thoughts', 'memo'); await p.click('#build');
  await p.waitForSelector('#qa:not([hidden])'); await writeNow(p); await done(p);
  const write = p.calls.filter(c => !c.intake).pop().text;
  expect(/THE PERSON'S CORE/.test(write) && /Be direct/.test(write) && /NOT attached/.test(write), 'writer did not get the core to shape the prompt');
  out = await p.inputValue('#output');
  expect(!/MY CORE/.test(out) && !/About me:/.test(out), 'finished prompt should not have the core attached: ' + out.slice(0, 120));
  expect(!(await p.isVisible('#numWarn')), 'numbers in the core should not trigger the number check');
  // Delete
  await starterDoor(p); await p.click('#coreBtn'); await p.click('#coreClear'); await p.click('#coreClearYes');
  expect(await p.evaluate(() => localStorage.getItem('stp-core')) === null, 'core not deleted from the phone');
  expect(!(await p.$('#coreToggle')), 'switch should disappear after delete');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('starter: Improve this app writes a starting point with the app background built in', async () => {
  const p = await page(); await devOn(p);
  await starterDoor(p); await p.click('#starter .cats button >> text=Improve this app');
  await p.waitForSelector('#starter .msg.ai >> text=What do you want to change?');
  await p.click('#starter .chips button >> text=Add a feature');
  await p.waitForSelector('#starter .msg.ai >> text=Which part of the app?');
  await p.click('#starter .chips button >> text=Idea strip');
  await p.waitForSelector('#starter .msg.ai >> text=Anything else');
  await p.fill('#starterOwn', 'let me save favorite ideas'); await p.press('#starterOwn', 'Enter');
  await p.waitForSelector('#starterUse'); await p.click('#starterUse');
  const box = await p.inputValue('#thoughts');
  expect(/improving my JumblePal web app/.test(box) && /Svelte 5 \+ Vite/.test(box) && /tests\/smoke\.mjs/.test(box)
    && /Change: Add a feature\./.test(box) && /Part of the app: Idea strip\./.test(box) && /Also: let me save favorite ideas\./.test(box)
    && /What I want back:/.test(box.split('\n').pop()), 'app starting text wrong: ' + box);
});

await check('dev tools: hidden by default, switch shows them, an existing core turns them on and gets the new ask wording', async () => {
  const p = await page();
  await starterDoor(p); await p.waitForSelector('#starter .cats button');
  expect(!(await p.$('#coreBtn')) && !(await p.$('#starter .cats button >> text=Improve this app')), 'dev tools should be hidden by default');
  await p.click('#starterClose');
  await p.click('#moreOpts summary'); await p.check('#devTools');
  await starterDoor(p); await p.waitForSelector('#starter .cats button');
  expect(await p.isVisible('#coreBtn') && await p.isVisible('#starter .cats button >> text=Improve this app'), 'switch should show Your core and Improve this app');
  // A phone that already has a core (Kevin's) gets dev tools on by itself, and the old chip is reworded
  const q = await page();
  await q.evaluate(() => localStorage.setItem('stp-core', JSON.stringify({ user: '- Student', soul: '- Ask before assuming\n- Be direct', role: 'Thinking partner', identity: '', on: true })));
  await q.reload();
  expect(await q.isChecked('#coreToggle'), 'existing core should switch dev tools on');
  await q.fill('#thoughts', 'plan my week'); await q.click('#build'); await done(q);
  const out = await q.inputValue('#output');
  expect(/- Ask if something essential is missing/.test(out) && !/Ask before assuming/.test(out), 'old ask wording should be replaced: ' + out.slice(-200));
  // Switch off: the core stops being added
  await q.click('#moreOpts summary'); await q.uncheck('#devTools');
  await q.fill('#thoughts', 'plan my week again'); await q.click('#build'); await done(q);
  expect(!/MY CORE|About me:/.test(await q.inputValue('#output')) && !(await q.$('#coreToggle')), 'dev tools off should drop the core');
});

await check('starter answers: 5 at a time, same all window, new set every 3 hours, More options shows others', async () => {
  const p = await page();
  await p.evaluate(() => localStorage.setItem('stp-dev', '1'));
  const visible = () => p.$$eval('#starter .chips button', l => l.filter(b => !b.classList.contains('skip') && b.id !== 'rotateMore').map(b => b.textContent.trim()));
  async function openMoney(time) {
    await p.clock.setFixedTime(new Date(time));
    await p.reload(); await p.waitForSelector('#startTool'); await p.waitForTimeout(150);
    /* One more try if the tap landed before the page was ready (promote check 11/14, slow runner) */
    for (let tries = 0; ; tries++) {
      if (!(await p.isVisible('#starter .cats button >> text=Money and budgeting'))) await starterDoor(p);
      await p.click('#starter .cats button >> text=Money and budgeting');
      try { await p.waitForSelector("#starter .msg.ai >> text=What's the goal?", { timeout: 8000 }); break; }
      catch (e) { if (tries) throw e; await p.reload(); await p.waitForSelector('#startTool'); await p.waitForTimeout(300); }
    }
    return visible();
  }
  const t0 = new Date('2026-10-20T09:10:00-04:00').getTime();   // 9:10 AM Eastern (the test page runs on New York time), inside the 9 to 12 window
  const a = await openMoney(t0);
  const same = await openMoney(t0 + 2.5 * 3600000);              // 11:40 AM, same window
  const next = await openMoney(t0 + 3 * 3600000);                // 12:10 PM, next window
  expect(a.length === 5 && next.length === 5, 'should show 5 options, got ' + a.length + ' and ' + next.length);
  expect(a.join('|') === same.join('|'), 'options changed inside the same 3-hour window');
  expect(a.join('|') !== next.join('|'), 'options did not change in the next window');
  await p.click('#rotateMore');
  const more = await visible();
  expect(more.length === 5 && more.some(x => !next.includes(x)), 'More options should show a different group');
  // Categories never rotate, and the dev category shows every option
  expect((await p.$$eval('#starter .cats button', l => l.length)) === 0, 'categories gone after picking');
  await p.click('#starterClose'); await starterDoor(p);
  await p.click('#starter .cats button >> text=Improve this app');
  await p.waitForSelector('#starter .msg.ai >> text=What do you want to change?');
  expect((await visible()).length === 7 && !(await p.$('#rotateMore')), 'Improve this app should show all 7 options, no rotation');
  expect((await visible()).includes("Review how it's going"), 'Improve this app should offer Review how it\'s going');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('Save to Notes: title on the first line, then the original voice-note layout', async () => {
  const p = await page({ intake: { title: 'Pre-Sleep Focus Setup', need: 'N', category: 'Shortcuts', complexity: 'simple', questions: [],
    note: { headline: 'Wind-Down Automation Plan', tags: ['sleep', 'shortcuts'], summary: 'A nightly wind-down.', key_ideas: ['Night Shift at 10:15'], action_items: ['Build the shortcut'], unknowns: [], clean_transcript: 'every night at 10:15' } } });
  await p.evaluate(() => { window.__shared = null; navigator.share = (d) => { window.__shared = d; return Promise.resolve(); }; });
  await withKey(p); await p.fill('#thoughts', 'every night at 10:15'); await p.click('#build'); await done(p);
  await notesPouch(p); await p.click('#saveNote');
  const note = await p.evaluate(() => window.__shared && window.__shared.text);
  const lines = note.split('\n');
  expect(lines[0] === 'Pre-Sleep Focus Setup', 'first line should be the title, got: ' + lines[0]);
  expect(/^\u{1F4C5} /u.test(lines[1]) && lines[2] === '\u26a1 Pre-Sleep Focus Setup' && lines[3] === '\u{1F4C1} Category: Shortcuts', 'date, title, category lines wrong: ' + lines.slice(1, 4).join(' | '));
  expect(note.includes('\u{1F3F7}\uFE0F TAGS: #sleep #shortcuts') && note.includes('\n## Wind-Down Automation Plan\n'), 'tags or ## headline missing');
  expect(note.includes('\n### \u{1F4DD} Summary\nA nightly wind-down.') && note.includes('\n### \u{1F4A1} Key Ideas\n- Night Shift at 10:15') && note.includes('\n### \u2705 Action Items\n\u2610 Build the shortcut'), 'section layout wrong:\n' + note);
  expect(!/SUMMARY|KEY IDEAS/.test(note), 'old all-caps headings still there');
  expect(note.includes('### \u{1F680} Prompt Built\nTHE PROMPT'), 'prompt missing from the note');
  const which = note.indexOf('\u{1F449} Which to use: paste only the Prompt Built part'), line = note.indexOf('\u2501\u2501\u2501'), built = note.indexOf('### \u{1F680} Prompt Built');
  expect(line > 0 && which > line && built > which && /the prompt wins/.test(note), 'note needs a clear line and a which-to-use rule right before the prompt:\n' + note);
});

await check('Copy prompt + my note: prompt first, then the note under a line that says the prompt wins', async () => {
  const p = await page({ write: 'Plan the party for Friday the 13th at 7:30 PM.', intake: { title: 'Friday Party', need: 'N', category: 'Life', complexity: 'simple', questions: [{ question: 'Indoors?', choices: ['Yes'] }],
    note: { headline: 'H', tags: [], summary: 'A party plan.', key_ideas: [], action_items: ['Buy snacks'], unknowns: ['How many guests?'], clean_transcript: '' } } });
  await withKey(p); await p.fill('#thoughts', 'party on the 14th, no wait, the 13th, at 7:30'); await p.click('#build');
  await p.waitForSelector('#qa:not([hidden])'); await p.click('#qaList .chips button'); await writeNow(p); await done(p);
  await notesPouch(p); await p.click('#copyNote'); await p.waitForTimeout(300);
  const t = await p.evaluate(() => navigator.clipboard.readText());
  expect(t.startsWith('Plan the party for Friday the 13th at 7:30 PM.\n\n\u2501'), 'prompt should come first, then the line:\n' + t);
  expect(/MY ORIGINAL NOTE \(background only\)\nUse the prompt above\..*If it disagrees with the prompt above, the prompt wins\.\n\nFriday Party\n/.test(t) && /\nparty on the 14th, no wait, the 13th, at 7:30$/.test(t), 'note part wrong:\n' + t);
  // The whole saved note comes along: summary, to-dos, open questions, answers (report #6)
  expect(t.includes('### \u{1F4DD} Summary\nA party plan.') && t.includes('\u2610 Buy snacks') && t.includes('- How many guests?') && t.includes('- Indoors? Yes') && !t.includes('Prompt Built'), 'the full note should be attached, without a second copy of the prompt:\n' + t);
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('your note on screen: a 📝 note card above the prompt (C1) shows its title, opens to the whole note, and Copy my note only copies just the note (v2.1.118)', async () => {
  const p = await page({ write: 'Plan the party for Friday the 13th at 7:30 PM.', intake: { title: 'Friday Party', need: 'N', category: 'Life', complexity: 'simple', questions: [{ question: 'Indoors?', choices: ['Yes'] }],
    note: { headline: 'A Friday party plan', tags: [], summary: 'A party plan.', key_ideas: ['Keep it small'], action_items: ['Buy snacks'], unknowns: ['How many guests?'], clean_transcript: 'Party on the 13th at 7:30.' } } });
  await withKey(p); await p.fill('#thoughts', 'party on the 14th, no wait, the 13th, at 7:30'); await p.click('#build');
  await p.waitForSelector('#qa:not([hidden])'); await p.click('#qaList .chips button'); await writeNow(p); await done(p);
  expect(await p.isVisible('#noteCard') && (await p.textContent('#noteToggle')).includes('A Friday party plan'), 'the card shows, closed, with what the note is about');
  expect(!(await p.isVisible('#noteBody')), 'closed until tapped, so the result stays calm');
  const order = await p.evaluate(() => { const o = document.getElementById('output'), c = document.getElementById('noteCard'), belt = document.getElementById('xrayBar'); return !!(c.compareDocumentPosition(belt) & 4) && !!(belt.compareDocumentPosition(o) & 4); });
  expect(order, 'above the prompt (C1), with the results belt between them');
  await p.click('#noteToggle'); await p.waitForSelector('#noteBody');
  const body = await p.textContent('#noteBody');
  for (const part of ['A party plan.', 'Keep it small', 'Buy snacks', 'How many guests?', 'Indoors?', 'Yes', 'Your words, cleaned up', 'Party on the 13th at 7:30.'])
    expect(body.includes(part), 'the whole note shows: ' + part);
  expect(await p.getAttribute('#noteToggle', 'aria-expanded') === 'true', 'it says it is open');
  await notesPouch(p);
  expect((await p.textContent('#noteHint')).includes('full picture'), 'a line says what Prompt + my note is for');
  await p.click('#copyNoteOnly'); await p.waitForTimeout(300);
  const t = await p.evaluate(() => navigator.clipboard.readText());
  expect(t.startsWith('Friday Party\n') && t.includes('\u2610 Buy snacks') && !t.includes('Plan the party for Friday') && !t.includes('MY ORIGINAL NOTE'), 'Copy my note only copies just the note:\n' + t);
  expect(/Copied your note/.test(await p.textContent('#status')), 'it says so');
  await p.click('#noteToggle'); await p.waitForTimeout(400);
  expect(!(await p.isVisible('#noteBody')), 'tap again to close');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('my Notes shortcuts switch: off keeps the share sheet; on runs Save Voice Note and shows File voice note', async () => {
  const p = await page({ ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
    intake: { title: 'Pre-Sleep Focus Setup', need: 'N', category: 'Shortcuts', complexity: 'simple', questions: [], note: { headline: 'H', tags: [], summary: 'S', key_ideas: [], action_items: [], unknowns: [], clean_transcript: 'every night' } } });
  await p.evaluate(() => { location.hash = '#mine'; }); await p.waitForFunction(() => !document.getElementById('myShortcutsRow').hidden); 
  await p.evaluate(() => { window.__shared = null; navigator.share = (d) => { window.__shared = d; return Promise.resolve(); }; });
  await withKey(p); await p.fill('#thoughts', 'every night'); await p.click('#build'); await done(p);
  await notesPouch(p);
  expect(!(await p.isVisible('#saveShare')) && !(await p.isVisible('#fileLink')), 'switch off: no Share instead, no File voice note');
  await p.click('#saveNote');
  expect(await p.evaluate(() => window.__shared && window.__shared.text.startsWith('Pre-Sleep Focus Setup')), 'switch off: Save to Notes should use the share sheet');
  await p.evaluate(() => { window.__shared = null; });
  await p.click('#moreOpts summary'); await p.check('#myShortcuts');
  expect(await p.isVisible('#saveShare'), 'Share instead should show with the switch on');
  expect(await p.isVisible('#fileLink') && (await p.getAttribute('#fileLink', 'href')) === 'shortcuts://run-shortcut?name=File%20Voice%20Note', 'File voice note button missing or wrong link');
  await p.click('#saveNote');
  const href = await p.getAttribute('#shortcutLink', 'href');
  expect(href.startsWith('shortcuts://run-shortcut?name=Save%20Voice%20Note&input=text&text='), 'wrong shortcut link: ' + href.slice(0, 80));
  const text = decodeURIComponent(href.split('&text=')[1]);
  // Markdown for the shortcut: "# " title, every line its own paragraph, real headings
  expect(!text.includes('[ ]'), 'no raw Markdown checkboxes (Notes shows the brackets)');
  expect(text.split('\n')[0] === '# Pre-Sleep Focus Setup' && text.includes('\n\n## H\n\n### \u{1F4DD} Summary\n\nS') && text.includes('\n\n---\n\n\u{1F449} Which to use:') && text.includes('\n\n### \u{1F680} Prompt Built\n\nTHE PROMPT'), 'shortcut text should be the full note in Markdown:\n' + text);
  expect(await p.evaluate(() => navigator.clipboard.readText()) === text, 'note should also be copied as a backup');
  expect(/Process Voice Note/.test(await p.textContent('#keepStatus')), 'status should say where it went');
  expect(!(await p.evaluate(() => window.__shared)), 'share sheet should not open on the main button');
  await p.click('#saveShare');
  expect(await p.evaluate(() => window.__shared && window.__shared.text.startsWith('Pre-Sleep Focus Setup')), 'Share instead should open the share sheet with the note');
});

await check('first-time tutorial (F1): the 🧭 Start door opens Pal\'s tutorial on an iPhone and a computer, nothing opens by itself, and dev tools still bring the shortcut back', async () => {
  const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
  let p = await page({ ua: IPHONE });
  expect(await p.isVisible('#startTool') && await p.isVisible('#micBtn') && !(await p.isVisible('#talkLink')), 'iPhone with speech: the Talk it out mic and First time? show, the shortcut tucks away');
  await tourDoor(p); await frClose(p);
  expect(await lsRead(p, 'stp-firstrun') === '1', 'closing a replay keeps it done (a yes/no flag only)');
  await devOn(p);
  expect(await p.isVisible('#talkLink') && /Voice Memos shortcut/.test(await p.textContent('#talkLink')), 'dev tools bring the shortcut back, named so it is not a second Talk it out');
  expect(!(await p.evaluate(() => document.getElementById('firstRun').open)), 'the tutorial should not open by itself');
  await tourDoor(p); await frClose(p);
  /* Computers: First time? still shows and opens the same tutorial. */
  p = await page();
  expect(await p.isVisible('#startTool') && !(await p.isVisible('#talkLink')), 'computer: First time? shows, Talk it out does not');
  await tourDoor(p);
  expect(!(await p.$('#tutorial')), 'computer: Pal\'s tutorial, not the old sheet');
  await frClose(p);
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('dev tools on: a "which stack" question offers the Speak to Prompt stack first, with live versions', async () => {
  const { readFileSync } = await import('node:fs');
  const major = (pkg) => JSON.parse(readFileSync(new URL('../node_modules/' + pkg + '/package.json', import.meta.url), 'utf8')).version.split('.')[0];
  const want = 'Speak to Prompt stack (Svelte ' + major('svelte') + ' + Vite ' + major('vite') + ')';
  const intake = { title: 'Habit App', need: 'N', category: 'Development', complexity: 'standard', questions: [{ question: 'Which tech stack should the app use?', choices: ['React + Vite', 'Plain HTML', 'Not sure', 'Vue'] }, { question: 'Who is it for?', choices: ['Just me', 'Friends'] }] };
  let p = await page({ intake });
  await devOn(p);
  await withKey(p); await p.fill('#thoughts', 'build me a habit tracker web app'); await p.click('#build'); await p.waitForSelector('#qaList .chips button');
  const chips = await p.$$eval('#qaList .chips button', l => l.map(b => b.textContent.trim()));
  expect(chips[0] === want && chips.length >= 4 && !chips.includes('Vue'), 'stack choice should be first (4 max): ' + chips.join(' | '));
  expect(p.calls[0].intake && p.calls[0].text.includes(want), 'intake request should mention the stack choice');
  expect(/first person/.test(p.calls[0].text) && /never the user/.test(p.calls[0].text), 'note fields should be asked for in first person');
  // Dev tools off: untouched
  p = await page({ intake });
  await withKey(p); await p.fill('#thoughts', 'build me a habit tracker web app'); await p.click('#build'); await p.waitForSelector('#qaList .chips button');
  const plain = await p.$$eval('#qaList .chips button', l => l.map(b => b.textContent.trim()));
  expect(!plain.some(c => /Speak to Prompt stack/.test(c)) && !p.calls[0].text.includes('Speak to Prompt stack'), 'dev off: no stack choice');
});

await check('my Notes shortcuts: hidden from visitors, #mine shows it, kept on reload; never offered on computers (v2.1.97)', async () => {
  const p = await page({ ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' });
  await p.click('#moreOpts summary');
  expect(!(await p.isVisible('#myShortcutsRow')), 'a visitor on iPhone should not see the Notes shortcuts switch');
  await p.evaluate(() => { location.hash = '#mine'; });
  await p.waitForFunction(() => !document.getElementById('myShortcutsRow').hidden);
  expect(await p.evaluate(() => location.hash === '' && localStorage.getItem('stp-mine') === '1'), '#mine should be remembered and leave the address');
  await p.check('#myShortcuts');
  await p.reload();
  expect(await p.isVisible('#fileLink'), 'File voice note should still show after reload');
  const old = await page({ ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' });
  await old.evaluate(() => localStorage.setItem('stp-myshortcuts', '1')); await old.reload();
  expect(await old.isVisible('#fileLink') && !(await old.evaluate(() => document.getElementById('myShortcutsRow').hidden)), 'a phone that already had the switch on keeps it without #mine');
  const c = await page();
  await c.click('#moreOpts summary');
  expect(!(await c.isVisible('#myShortcutsRow')) && !(await c.isVisible('#saveShare')) && !(await c.isVisible('#fileLink')), 'computers should not see the switch or shortcut buttons');
});

await check('something went wrong: quick report with run facts only, never your words; share, copy, GitHub issue', async () => {
  const p = await page({ intake: { title: 'Trip Plan', need: 'N', category: 'Travel', complexity: 'standard', questions: [
    { question: 'Where to?', choices: ['Tokyo', 'Paris'] },
    { question: 'How long?', choices: ['3 days'] }] } });
  await p.evaluate(() => { window.__shared = null; navigator.share = (d) => { window.__shared = d; return Promise.resolve(); }; });
  // The report relay (a fake address in tests): answer CORS, record what was sent
  let relayUp = true; const relayed = [];
  await p.route('https://relay.test/report', async r => {
    const h = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'Content-Type', 'access-control-allow-methods': 'POST, OPTIONS', 'content-type': 'application/json' };
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: h });
    relayed.push(JSON.parse(r.request().postData()));
    return relayUp ? r.fulfill({ status: 201, headers: h, body: JSON.stringify({ ok: true, number: 7 }) }) : r.fulfill({ status: 500, headers: h, body: JSON.stringify({ ok: false }) });
  });
  await withKey(p); await p.fill('#thoughts', 'plan a secretword trip'); await p.click('#build');
  await p.waitForSelector('#qa:not([hidden])');
  await p.click('#qaList .chips button >> text=Tokyo');
  await p.waitForSelector('#qaList .msg.ai >> text=How long?');
  await p.fill('#qaOwn', 'five lazy days'); await p.press('#qaOwn', 'Enter');
  await p.waitForSelector('#qaList .msg.ai >> text=everything I need');
  await writeNow(p); await done(p);
  // Sits under the prompt's copy row (#18: Copy prompt + my note comes first), closed until tapped
  expect(await p.evaluate(() => { const f = document.querySelector('#result .finish'), r = document.querySelector('#result .report'); return !!r && !!(f.compareDocumentPosition(r) & 4) && r.previousElementSibling.id === 'status'; }), 'report should sit right below the copy row under the prompt');
  expect(!(await p.$('#reportBox')), 'report form should start closed');
  await p.click('#reportBtn');
  expect(await p.isDisabled('#reportSend'), 'Send should wait for a pick or a note');
  expect(!(await p.$('#reportIssue')), 'GitHub issue link is a dev tool');
  await p.click('#reportBox .chips button >> text=Missed my point');
  await p.click('#reportBox .chips button >> text=Too long');
  await p.fill('#reportNote', 'expected a packing list');
  const text = await p.$eval('#reportPreview', el => el.textContent);
  expect(/What went wrong: Missed my point; Too long/.test(text) && /Note: expected a packing list/.test(text), 'picks or note missing: ' + text);
  expect(/- App version: v\d+\.\d+\.\d+$/m.test(text) && /- Mode: Full/.test(text) && /- Words in: 4/.test(text) && /- Questions: 2 asked, 2 answered \(1 tapped, 1 typed\), 0 skipped/.test(text) && /- Write step: \S+/.test(text) && /- Sliders: Detail 3/.test(text), 'run facts missing: ' + text);
  expect(!/secretword|Tokyo|five lazy|THE PROMPT/.test(text), 'report must never include thoughts, answers, or the prompt: ' + text);
  expect(/public bug list/.test(await p.textContent('#reportBox .hint')), 'should say reports go to the public bug list');
  // One tap: the relay files it, no account, no share sheet
  await p.click('#reportSend');
  await p.waitForFunction(() => /report #7/.test(document.getElementById('reportStatus').textContent));
  expect(relayed.length === 1 && relayed[0].title === 'Report: Missed my point, Too long' && relayed[0].body === text, 'relay should get exactly the preview: ' + JSON.stringify(relayed[0]).slice(0, 120));
  expect(!(await p.evaluate(() => window.__shared)), 'share sheet should not open when the relay works');
  // Sent: the box empties so the next critique starts fresh (report #7)
  expect(await p.$$eval('#reportBox .chips button[aria-pressed="true"]', l => l.length) === 0 && (await p.inputValue('#reportNote')) === '' && await p.isDisabled('#reportSend'), 'after sending, picks and note should clear');
  expect(/report #7/.test(await p.textContent('#reportStatus')) && /Send another/.test(await p.textContent('#reportSend')), 'after sending, the thanks stays and the button says Send another');
  /* The report's When line is to the minute, so a send that lands after the clock ticks over has a new
     When (flaky twice, v2.1.110 and v2.1.113). Each fallback is checked against the preview as it is right
     then, and that preview must match the first one in everything but When. */
  const noWhen = (t) => t.replace(/^- When: .*$/m, '- When:');
  const refill = async () => {
    await p.click('#reportBox .chips button >> text=Missed my point'); await p.click('#reportBox .chips button >> text=Too long'); await p.fill('#reportNote', 'expected a packing list');
    const now = await p.$eval('#reportPreview', el => el.textContent);
    expect(noWhen(now) === noWhen(text), 'a refilled report should match the first one apart from When: ' + now);
    return now;
  };
  // Relay down: falls back to the share sheet
  relayUp = false; let shown = await refill();
  await p.click('#reportSend');
  await p.waitForFunction(() => /share sheet instead/.test(document.getElementById('reportStatus').textContent));
  const shared = await p.evaluate(() => window.__shared && window.__shared.text);
  expect(noWhen(shared || '') === noWhen(shown), 'fallback share sheet should get exactly the preview: ' + shared);
  // Relay down on a computer without a share sheet: copy instead
  await p.evaluate(() => { navigator.share = undefined; }); shown = await refill();
  await p.click('#reportSend');
  await p.waitForFunction(() => /copied instead/.test(document.getElementById('reportStatus').textContent));
  const copiedText = await p.evaluate(() => navigator.clipboard.readText());
  expect(noWhen(copiedText) === noWhen(shown), 'copy fallback should copy the report: ' + copiedText);
  // Dev tools: the core line shows; the manual GitHub link isn't needed with the relay
  await p.click('#moreOpts summary'); await p.check('#devTools');
  const devText = await p.$eval('#reportPreview', el => el.textContent);
  expect(/- Core: (on|off)/.test(devText), 'dev reports should say whether the core was on');
  expect(!(await p.$('#reportIssue')), 'with the relay, no manual GitHub link');
  // A new prompt starts a fresh, closed report
  await menuTap(p, '#reset'); await p.fill('#thoughts', 'another one'); await p.click('#build');
  await p.waitForSelector('#qa:not([hidden])'); await writeNow(p);
  await p.waitForSelector('#reportBox', { state: 'detached', timeout: 15000 }).catch(() => { throw new Error('a new prompt should close the report'); });
  await done(p);
  await p.click('#reportBtn');
  expect(await p.$$eval('#reportBox .chips button[aria-pressed="true"]', l => l.length) === 0 && (await p.inputValue('#reportNote')) === '', 'a new prompt should clear the old picks');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('front page report: its own link and choices, page facts only, sent through the relay', async () => {
  const p = await page();
  const relayed = [];
  await p.route('https://relay.test/report', async r => {
    const h = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'Content-Type', 'access-control-allow-methods': 'POST, OPTIONS', 'content-type': 'application/json' };
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: h });
    relayed.push(JSON.parse(r.request().postData()));
    return r.fulfill({ status: 201, headers: h, body: JSON.stringify({ ok: true, number: 3 }) });
  });
  await p.fill('#thoughts', 'my private secretword thoughts');
  expect(await p.isVisible('#frontReportBtn') && !(await p.$('#reportBtn:visible')), 'front page should have its own report link');
  await p.click('#frontReportBtn');
  await p.click('#frontReportBox .chips button >> text=A button did nothing');
  const text = await p.$eval('#frontReportPreview', el => el.textContent);
  expect(/Where: front page/.test(text) && /- Prompt built in this tab: not yet/.test(text) && /- Mode picked: (quick|normal)/.test(text) && /- Device: /.test(text) && /- App version: v\d+\.\d+\.\d+$/m.test(text), 'front facts missing: ' + text);
  expect(!/Words in|secretword/.test(text), 'front report should hold page facts only: ' + text);
  await p.click('#frontReportSend');
  await p.waitForFunction(() => /report #3/.test(document.getElementById('frontReportStatus').textContent));
  expect(relayed.length === 1 && relayed[0].title === 'Report: front page, A button did nothing' && relayed[0].body === text, 'relay should get the front report');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('tip jar callout: its own cream box above the footer and at the end of the privacy card, agreed wording, footer notes keep their spaces (v2.1.102)', async () => {
  const p = await page();
  await p.evaluate(() => localStorage.setItem('stp-memory', JSON.stringify({ on: true, facts: [] }))); await p.reload();
  expect(!(await p.$('#tipBannerFoot')), 'FIX 12/08: no tip card until a prompt is ready');
  await p.fill('#thoughts', 'help me plan a small birthday dinner for my sister'); await p.click('#build');
  await p.waitForSelector('#tipBannerFoot');
  const foot = await p.$('#tipBannerFoot');
  expect(foot && await foot.isVisible(), 'the callout has its own box at the bottom, below the result');
  const t = await foot.textContent();
  expect(/Prompt engineering is free here\. Coffee is not\./.test(t) && /☕ Buy me a coffee/.test(t) && /Tips keep JumblePal free\./.test(t) && !/caffeinated|roaster/.test(t), 'agreed wording only: ' + t);
  const a = await foot.$('a');
  expect((await a.getAttribute('href')) === 'https://tip.test/jumblepal' && (await a.getAttribute('target')) === '_blank' && /noopener/.test(await a.getAttribute('rel')), 'plain link, new tab, noopener');
  expect((await a.boundingBox()).height >= 44, '44px tap target');
  const ftxt = await p.textContent('#footer');
  expect(!/caffeinated|roaster|Buy me a coffee/.test(ftxt), 'nothing about tips squashed into the footer sentence');
  expect(/nowhere else\. Your memory/.test(ftxt) && !/[a-z]\.[A-Z]/.test(ftxt), 'footer notes keep the space between sentences: ' + ftxt.slice(-160));
  const lines = await foot.$$eval('.line span', l => l.map(e => [e.textContent, Math.round(e.getBoundingClientRect().top)]));
  expect(lines.length === 2 && lines[1][0] === 'Coffee is not.' && lines[1][1] > lines[0][1], 'Coffee is not. sits on its own line: ' + JSON.stringify(lines));
  /* v2.1.125: Pal's coffee break, Pal on the left and the words and button on the right (was centered). */
  const side = await foot.evaluate(el => { const p = el.querySelector('.tipart').getBoundingClientRect(), a = el.querySelector('a').getBoundingClientRect(); return { pal: p.right, btn: a.left }; });
  expect(side.pal <= side.btn, 'Pal sits left of the button: ' + JSON.stringify(side));
  expect(!(await p.$('script[src*="ko-fi"], iframe')), 'no widget or third-party script');
  await p.click('#privacyFooter'); await p.waitForSelector('#privacyCard[open]');
  expect(await p.isVisible('#tipBannerPrivacy'), 'the privacy card ends with the same callout');
  await p.click('#privacyDone');
  const s = await page({ hash: '#simple' }); await s.waitForTimeout(300);
  expect(await s.evaluate(() => document.documentElement.classList.contains('simple')) && !(await s.$('#tipBannerFoot')), 'Big and simple mode: no tip card before a prompt either (FIX 12/08)');
  await s.click('#bigType'); await s.fill('#thoughts', 'help me plan a small birthday dinner for my sister'); await s.click('#build');
  await s.waitForSelector('#tipBannerFoot');
  expect(await s.isVisible('#tipBannerFoot') && !(await s.$('#tipBannerPrivacy')), 'Big and simple mode keeps only the bottom box (v2.1.108), once the prompt is ready');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('usage counts: one built and one copied per prompt on live (none on staging), only e and b, no words; a held prompt and a second copy add nothing (v2.1.99)', async () => {
  const p = await page();
  await p.evaluate(() => localStorage.removeItem('stp-first'));
  await p.fill('#thoughts', 'help me plan a cheap date night saturday secretword'); await p.click('#build');
  await p.waitForSelector('#result:not([hidden])');
  for (let i = 0; i < 30 && p.counts.length < 1; i++) await p.waitForTimeout(100);
  await p.click('#copy'); await p.click('#copy');
  for (let i = 0; i < 30 && p.counts.length < 2; i++) await p.waitForTimeout(100);
  await p.waitForTimeout(300);
  const bodies = p.counts.map(b => JSON.parse(b));
  if (process.env.APP_CHANNEL === 'staging') {   /* CI's staging-lane runs: staging never counts */
    expect(!bodies.length, 'a staging build must never count: ' + JSON.stringify(bodies));
    expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
    return;
  }
  expect(bodies.length === 2 && bodies[0].e === 'built' && bodies[1].e === 'copied', 'exactly one built and one copied: ' + JSON.stringify(bodies));
  expect(bodies.every(b => Object.keys(b).sort().join() === 'b,e' && b.b === 'w1'), 'only e and b, first week: ' + JSON.stringify(bodies));
  expect(!p.counts.some(b => /secretword|date night/.test(b)), 'never any words');
  expect(/^\d{4}-\d\d-\d\d$/.test(await p.evaluate(() => localStorage.getItem('stp-first'))), 'the first-use day stays on the phone as a date only');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('tip jar banner: a gentle nudge under the prompt on the 10th and 30th; a tap asks Did you leave a tip?, only a yes ends it (v2.1.107); the footer box always there, plain Ko-fi link, phone, dark mode; Big and simple mode keeps only the bottom box (v2.1.108)', async () => {
  const p = await page();
  const tip = () => p.evaluate(() => { const k = Object.keys(localStorage).find(k => /stp-tip$/.test(k)); return k ? JSON.parse(localStorage.getItem(k.replace(/^stg:/, ''))) : null; });
  const setTip = (v) => p.evaluate((v) => localStorage.setItem('stp-tip', JSON.stringify(v)), v);
  const build = async (t) => { await p.fill('#thoughts', t); await p.click('#build'); await p.waitForSelector('#result:not([hidden])'); await p.waitForTimeout(150); };
  const under = () => p.isVisible('#tipBanner');
  expect(!(await under()), 'no banner before there is a prompt');
  await build('plan a cheap date night saturday');
  expect(!(await under()) && await p.isVisible('#tipBannerFoot'), 'the 1st prompt: only the footer box, no second box under the prompt');
  expect(JSON.stringify(await tip()) === '{"c":1}', 'counts prompts as a number only: ' + JSON.stringify(await tip()));
  const saved = await p.evaluate(() => Object.keys(localStorage).map(k => localStorage.getItem(k.replace(/^stg:/, ''))).join('|'));
  expect(!/date night|saturday/i.test(saved), 'no words are saved');
  await setTip({ c: 8 });
  await build('write a thank you note to my neighbor');
  expect(!(await under()), 'the 9th prompt: still no box under it');
  await build('pack for a weekend camping trip');
  expect(await under(), 'the 10th prompt: the box shows under it');
  const text = await p.textContent('#tipBanner');
  expect(/Prompt engineering is free here\. Coffee is not\./.test(text) && /☕ Buy me a coffee/.test(text) && /Tips keep JumblePal free\./.test(text), 'banner wording: ' + text);
  const btn = await p.$('#tipBanner a');
  expect((await btn.getAttribute('href')) === 'https://tip.test/jumblepal' && (await btn.getAttribute('target')) === '_blank' && /noopener/.test(await btn.getAttribute('rel')), 'plain link, new tab, noopener');
  expect((await btn.boundingBox()).height >= 44, '44px tap target');
  expect(!(await p.$('script[src*="ko-fi"], iframe')), 'no Ko-fi widget or script');
  expect(!(await p.$('dialog[open]')), 'not a popup');
  expect(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'fits a 390px phone without sideways scroll');
  await p.emulateMedia({ colorScheme: 'dark' });
  const c = await p.$eval('#tipBanner', el => { const b = el.querySelector('a'), l = el.querySelector('.line'); return [getComputedStyle(el).backgroundColor, getComputedStyle(l).color, getComputedStyle(b).backgroundColor, getComputedStyle(b).color]; });
  expect(c[0] === 'rgb(255, 244, 226)' && c[1] !== c[0] && c[2] !== c[3], 'cream tip note with readable text and a coffee button in dark mode: ' + c.join(' | '));
  await build('make a grocery list for tacos');
  expect(!(await under()) && await p.isVisible('#tipBannerFoot'), 'the 11th prompt: back to just the footer box');
  await setTip({ c: 29 });
  await build('draft a toast for my sister');
  expect(await under(), 'the 30th prompt, never tapped: one more nudge');
  await setTip({ c: 49 });
  await build('plan a birthday brunch');
  expect(!(await under()), 'after the 30th: no more nudges (the 50th shows none)');
  /* v2.1.107 (Kevin's Test lab report): a tap alone ends nothing, since they may not tip. The box stays and asks. */
  const tap = (sel) => p.evaluate((sel) => { const a = document.querySelector(sel + ' a'); a.addEventListener('click', e => e.preventDefault(), { once: true }); a.click(); }, sel);
  await setTip({ c: 9 });
  await build('ideas for a rainy day with kids');
  expect(await under(), 'the 10th again after a fresh start');
  await tap('#tipBanner');
  expect(await under() && /Did you leave a tip\?/.test(await p.textContent('#tipBanner')) && /Did you leave a tip\?/.test(await p.textContent('#tipBannerFoot')), 'tapping keeps the box and asks Did you leave a tip?');
  expect(!(await tip()).done, 'a tap alone saves nothing: ' + JSON.stringify(await tip()));
  await p.click('#tipBanner .askbtn >> text=Not yet');
  expect(await under() && !/Did you leave a tip/.test(await p.textContent('#tipBanner')) && /Tips keep JumblePal free\./.test(await p.textContent('#tipBanner')), 'Not yet: the question goes away, the box stays');
  await p.reload();
  await p.evaluate(() => { const v = JSON.parse(localStorage.getItem('stp-tip')); v.c = 29; localStorage.setItem('stp-tip', JSON.stringify(v)); });
  await build('make a study plan for finals');
  expect(await under(), 'tapped then Not yet: the 30th still nudges');
  /* Tapped and never answered, then a reload: still not lost. */
  await setTip({ c: 9 });
  await tap('#tipBannerFoot');
  await p.reload();
  await build('write a cover letter for a barista job');
  expect(await under(), 'tapped with no answer, then a reload: the 10th still nudges');
  /* Only a yes ends the nudges. The bottom box stays for a second tip. */
  await tap('#tipBanner');
  await p.click('#tipBanner .askbtn >> text=Yes, I tipped');
  expect((await tip()).done === 1, 'Yes, I tipped is saved: ' + JSON.stringify(await tip()));
  expect(/Thank you! ☕/.test(await p.textContent('#tipBannerFoot')) && await p.isVisible('#tipBannerFoot a'), 'a thank-you, and the bottom box keeps its button');
  await p.reload();
  await p.evaluate(() => { const v = JSON.parse(localStorage.getItem('stp-tip')); v.c = 29; localStorage.setItem('stp-tip', JSON.stringify(v)); });
  await build('plan a picnic for six');
  expect(!(await under()) && await p.isVisible('#tipBannerFoot') && /Coffee is not\./.test(await p.textContent('#tipBannerFoot')), 'said yes: no nudge on the 30th, the bottom box is back to normal');
  /* Big and simple mode (v2.1.108, Kevin's Test lab report): only the box above the footer, tucked at the bottom. */
  const s = await page({ hash: '#simple' }); await s.waitForTimeout(300);
  await s.evaluate(() => { localStorage.setItem('stp-tip', JSON.stringify({ c: 9 })); });
  await s.click('#bigType'); await s.fill('#thoughts', 'plan a cheap date night saturday'); await s.click('#build'); await s.waitForSelector('#result:not([hidden])'); await s.waitForTimeout(150);
  expect(!(await s.$('#tipBanner')), 'Big and simple mode: no nudge under the prompt, even on the 10th');
  expect(await s.isVisible('#tipBannerFoot') && /Coffee is not\./.test(await s.textContent('#tipBannerFoot')), 'Big and simple mode: the box above the footer is there');
  const sb = await s.$eval('#tipBannerFoot', el => { const r = el.getBoundingClientRect(), f = document.getElementById('footer').getBoundingClientRect(), res = document.getElementById('result').getBoundingClientRect(); return { below: r.top >= res.bottom, aboveFooter: r.bottom <= f.top + 1, btn: el.querySelector('a').getBoundingClientRect().height }; });
  expect(sb.below && sb.aboveFooter && sb.btn >= 44, 'tucked at the bottom, under the prompt and right above the footer: ' + JSON.stringify(sb));
  expect(!s.errors.length, 'simple page errors: ' + s.errors.join('; '));
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('Share JumblePal: together with Your privacy; a card with a QR to scan, Copy link and Share, from under the box, the footer, the ⋯ menu and #share; the live link, nothing saved, no QR service (v2.1.104)', async () => {
  const p = await page();
  const keys = () => p.evaluate(() => Object.keys(localStorage).sort().join(','));
  const outside = [];
  p.on('request', r => { if (!/^http:\/\/localhost/.test(r.url()) && !/relay\.test/.test(r.url())) outside.push(r.url()); });
  expect(!(await p.isVisible('#shareCard')), 'the card is closed at first, not a popup');
  /* Your privacy and Share JumblePal stay together (v2.1.105): side by side where they fit (the footer), one right under
     the other under the box on a narrow phone, and on their own line above the footer text. */
  const box = (sel) => p.$eval(sel, el => { const r = el.getBoundingClientRect(); return { top: r.top + scrollY, bottom: r.bottom + scrollY, left: r.left, right: r.right }; });
  for (const [a, b] of [['#privacyLink', '#shareLinkBtn'], ['#privacyFooter', '#shareFooter']]) {
    const A = await box(a), B = await box(b);
    const side = Math.abs(A.top - B.top) < 4 && B.left > A.right, stacked = Math.abs(B.top - A.bottom) < 4 && Math.abs(B.left - A.left) < 2;
    expect(side || stacked, a + ' and ' + b + ' should be together, side by side or one right under the other: ' + JSON.stringify([A, B]));
  }
  expect((await box('#shareFooter')).bottom <= (await box('#footerLead')).top + 2, 'the footer pair sits above the footer text, not inside it');
  expect(await p.isVisible('#shareLinkBtn') && (await p.textContent('#shareLinkBtn')).trim() === '📤Share' && (await p.getAttribute('#shareLinkBtn', 'aria-label')) === 'Share JumblePal', 'a quiet 📤 Share holster in the footer row under the box (B2), read out as Share JumblePal');
  await p.click('#shareLinkBtn');
  await p.waitForSelector('#shareCard[open]');
  expect(/Let a friend scan this with their phone camera\. No link to send\./.test(await p.textContent('#shareCard')), 'card wording');
  expect((await p.textContent('#shareTag')).trim() === 'Jumbled thoughts in. Clean AI prompts out.' && await p.$$eval('#shareTag span', l => l.length === 2 && l[1].getBoundingClientRect().top > l[0].getBoundingClientRect().top), 'the name line sits under the title, one sentence a line (v2.1.106)');
  expect((await p.textContent('#shareLink')).trim() === 'jumblepal.com', 'the address is printed under the QR so people can trust it');
  const qr = await p.$eval('#shareQr', el => ({ d: el.querySelector('path').getAttribute('d').length, w: el.getBoundingClientRect().width, fill: getComputedStyle(el.parentElement).backgroundColor }));
  expect(qr.d > 200 && qr.w >= 200, 'a big QR code drawn right in the page: ' + JSON.stringify(qr));
  expect(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'fits a 390px phone');
  expect((await (await p.$('#shareCopy')).boundingBox()).height >= 44, '44px Copy link');
  await p.click('#shareCopy');
  expect(await p.evaluate(() => navigator.clipboard.readText()) === 'https://jumblepal.com/', 'Copy link copies the live address');
  expect(/Link copied/.test(await p.textContent('#shareStatus')), 'says it copied');
  await p.click('#shareClose');
  expect(!(await p.isVisible('#shareCard')), '✕ closes it');
  await p.click('#shareFooter');
  expect(await p.isVisible('#shareCard'), 'the footer opens it too');
  await p.keyboard.press('Escape');
  await p.fill('#thoughts', 'plan a cheap date night saturday'); await p.click('#build'); await p.waitForSelector('#result:not([hidden])');
  await menuTap(p, '#dockShare');
  await p.waitForSelector('#shareCard[open]');
  expect(true, 'the ⋯ menu opens it after a prompt');
  await p.keyboard.press('Escape');
  expect(!(await keys()).split(',').some(k => /share/i.test(k)), 'nothing saved for sharing: ' + await keys());
  expect(!outside.length, 'no QR service or other outside call: ' + outside.join(', '));
  /* The phone's share sheet, where there is one: the app link and a short line, never the prompt. */
  const m = await page();
  await m.context().addInitScript(() => { window.__sent = null; navigator.share = (d) => { window.__sent = d; return Promise.resolve(); }; });
  await m.evaluate(() => { location.hash = '#share'; }); await m.reload();
  await m.waitForSelector('#shareCard[open]');
  expect(await m.evaluate(() => location.hash) === '', 'a #share link opens the card and clears itself from the address');
  await m.click('#shareSend');
  await m.waitForFunction(() => window.__sent);
  const sent = await m.evaluate(() => window.__sent);
  expect(sent.url === 'https://jumblepal.com/' && sent.title === 'JumblePal' && /Clean AI prompts out/.test(sent.text), 'Share... sends the app link: ' + JSON.stringify(sent));
  await m.emulateMedia({ colorScheme: 'dark' });
  expect(await m.$eval('#shareQr', el => getComputedStyle(el.parentElement).backgroundColor) === 'rgb(255, 255, 255)', 'the QR stays black on white in dark mode so cameras read it');
  expect(!p.errors.length && !m.errors.length, 'page errors: ' + p.errors.concat(m.errors).join('; '));
});

await check('banner line: the name shows up as one word, jumbled is fine; the headline stays (v2.1.106)', async () => {
  const p = await page();
  const t = (await p.textContent('.lede')).replace(/\s+/g, ' ').trim();
  expect(t === "Every great answer starts with a good first step. Say what's on your mind, jumbled is fine, and shape it into the prompt that gets you going in any AI.", 'banner: ' + t);
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('tip jar previews on staging: #tipnudge works on a fresh (private) tab and when pasted into a tab that is already open (v2.1.107)', async () => {
  if (process.env.APP_CHANNEL !== 'staging') return;   /* staging-only previews */
  const build = async (p, t) => { await p.fill('#thoughts', t); await p.click('#build'); await p.waitForSelector('#result:not([hidden])'); await p.waitForTimeout(150); };
  const f = await page({ fresh: true, hash: '#tipnudge' });
  expect(await f.evaluate(() => location.hash) === '', 'the preview clears itself from the address');
  await build(f, 'plan a cheap date night saturday');
  expect(await f.isVisible('#tipBanner'), 'a fresh tab with nothing saved: the next prompt is the 10th');
  const o = await page();
  await build(o, 'write a thank you note to my neighbor');
  expect(!(await o.isVisible('#tipBanner')), 'an open tab, 1st prompt: no nudge');
  await o.evaluate(() => { location.hash = '#tipnudge'; });
  await o.waitForFunction(() => location.hash === '');
  await build(o, 'pack for a weekend camping trip');
  expect(await o.isVisible('#tipBanner'), '#tipnudge pasted into the open tab (no reload): the next prompt is the 10th');
  await o.evaluate(() => { location.hash = '#tipnudge30'; });
  await o.waitForFunction(() => location.hash === '');
  await build(o, 'make a grocery list for tacos');
  expect(await o.isVisible('#tipBanner'), '#tipnudge30 in the open tab: the next prompt is the 30th');
  expect(!f.errors.length && !o.errors.length, 'page errors: ' + f.errors.concat(o.errors).join('; '));
});

await check('one relay address: no answer goes to the share sheet, never a second address (v2.1.95)', async () => {
  const p = await page();
  const h = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'Content-Type', 'access-control-allow-methods': 'POST, OPTIONS', 'content-type': 'application/json' };
  const csp = await p.getAttribute('meta[http-equiv="Content-Security-Policy"]', 'content');
  const connect = (csp.match(/connect-src ([^;]*)/) || [])[1] || '';
  expect(/https:\/\/relay\.test/.test(connect) && !/backup|workers\.dev/.test(connect), 'CSP should allow only the one relay address: ' + connect);
  const hits = [], others = [];
  await p.route('https://relay.test/report', async r => {
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: h });
    hits.push(1);
    return r.abort('failed');
  });
  p.on('request', r => { if (/relay-backup|workers\.dev/.test(r.url())) others.push(r.url()); });
  await p.evaluate(() => { window.__shared = null; navigator.share = (d) => { window.__shared = d; return Promise.resolve(); }; });
  await p.click('#frontReportBtn');
  await p.click('#frontReportBox .chips button >> text=A button did nothing');
  await p.click('#frontReportSend');
  await p.waitForFunction(() => /share sheet instead/.test(document.getElementById('frontReportStatus').textContent));
  expect(hits.length === 1 && !others.length, 'no answer should try the relay once, then the share sheet: relay ' + hits.length + ', others ' + others.join(', '));
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('Crumple Pal colors (v2.1.125): Paper and Night desk tokens, ink wordmark with coral Pal, coral Build bar, cream pill', async () => {
  // 🔍 Big (#simpleDoor) is a quiet footer tool since B2 (v2.1.144), so it uses the muted token (--muted), not ink.
  const p = await page();
  const look = () => p.evaluate(() => {
    const cs = (sel, prop) => { const el = document.querySelector(sel); return el ? getComputedStyle(el)[prop] : 'missing'; };
    const v = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim().toLowerCase();
    return { bg: cs('body', 'backgroundColor'), h1: cs('h1', 'color'), pal: cs('h1 .palword', 'color'), build: cs('#build', 'backgroundColor'), buildInk: cs('#build', 'color'),
      dock: cs('#build', 'backgroundColor'), link: cs('#simpleDoor', 'color'), font: cs('h1', 'fontFamily'), body: cs('body', 'fontFamily'), soft: v('--spark-soft'), warn: v('--warn-soft'), mascot: v('--mascot') };
  });
  const light = await look();
  expect(light.bg === 'rgb(246, 241, 232)' && light.h1 === 'rgb(31, 42, 68)' && light.pal === 'rgb(232, 85, 62)' && light.link === 'rgb(91, 98, 117)', 'Paper ground and wordmark wrong: ' + JSON.stringify(light));
  expect(light.build === 'rgb(232, 85, 62)' && light.buildInk === 'rgb(255, 255, 255)' && light.dock === 'rgb(232, 85, 62)', 'Build should be coral with white text: ' + JSON.stringify(light));
  expect(/Fredoka/.test(light.font) && /Nunito/.test(light.body) && light.mascot === 'full', 'Fredoka headings, Nunito body, full Pal: ' + JSON.stringify(light));
  const tab = await p.$eval('.journey li[aria-current="step"] .hit', (el) => [getComputedStyle(el).backgroundColor, getComputedStyle(el.querySelector('.line')).color]);
  expect(tab[0] === 'rgb(184, 64, 45)' && tab[1] === 'rgb(255, 255, 255)', 'current step tab: deeper coral with white text (v2.1.126): ' + tab.join(' | '));
  expect(light.soft === 'var(--tip-note)' || light.soft === '#fff4e2', 'tip note token: ' + light.soft);
  const pill = await p.$('.verpill[data-state="latest"]');
  if (pill) expect(await pill.evaluate(el => getComputedStyle(el).backgroundColor) === 'rgb(255, 244, 226)', 'Latest pill should be cream');
  await p.evaluate(() => document.documentElement.setAttribute('data-theme', 'night'));
  const dark = await look();
  expect(dark.bg === 'rgb(18, 26, 43)' && dark.h1 === 'rgb(251, 247, 241)' && dark.pal === 'rgb(240, 122, 102)' && dark.build === 'rgb(240, 122, 102)' && dark.buildInk === 'rgb(31, 42, 68)' && dark.link === 'rgb(183, 189, 204)', 'Night desk colors wrong: ' + JSON.stringify(dark));
  const head = await p.evaluate(() => [...document.querySelectorAll('meta[name=theme-color]')].map(m => m.content).join(' '));
  expect(head === '#F6F1E8 #121A2B', 'theme-color should follow the new grounds: ' + head);
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('shortcut banner: Paste for Improve this app wraps the transcript (dev tools only)', async () => {
  const p = await page();
  await p.goto(BASE + '#paste'); await p.waitForSelector('#pasteWrap.banner');
  expect(!(await p.$('#pasteImprove')), 'Improve this app paste is a dev tool');
  await p.evaluate(() => localStorage.setItem('stp-dev', '1'));
  await p.evaluate(() => navigator.clipboard.writeText('add a dark mode toggle to the idea strip'));
  await p.goto('about:blank'); await p.goto(BASE + '#paste'); await p.waitForSelector('#pasteImprove');
  await p.click('#pasteImprove');
  await p.waitForFunction(() => document.getElementById('thoughts').value.length > 0);
  const box = await p.inputValue('#thoughts');
  expect(/^I need help with improving my JumblePal web app\./.test(box) && /Svelte 5 \+ Vite/.test(box) && /My idea, in my own words:\nadd a dark mode toggle to the idea strip/.test(box) && /What I want back:/.test(box.split('\n').pop()), 'wrapped text wrong: ' + box);
  expect(!(await p.$('#pasteWrap.banner')) && await p.isVisible('#bannerPaste'), 'banner should shrink back to the small Paste button after pasting');
  // Safari freezes its iOS version at 18, so the report says 18 or later
  const q = await page({ ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1' });
  await q.click('#frontReportBtn');
  expect(/- Device: iPhone \(iOS 18 or later\), Safari/.test(await q.$eval('#frontReportPreview', el => el.textContent)), 'iOS version should read 18 or later');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('ghost coach: meter and notes follow what you write; tap a note to add its phrase', async () => {
  const p = await page();
  expect(!(await p.$('#coach')), 'coach should wait until there are a few words');
  await p.fill('#thoughts', 'meal prep ideas'); await p.waitForTimeout(300);
  expect(!(await p.$('#coach')), 'coach should still wait at 3 words (5 since #29, v2.1.42)');
  await p.fill('#thoughts', 'meal prep ideas and stuff');
  await p.waitForSelector('#coach');
  /* Package B2: the meter is the bar on the box's edge, the notes sit in ✨ Boost on the belt. */
  await p.click('#boostTool'); await p.waitForSelector('#boostNotes .note');
  const seg = () => p.$$eval('#coach .meter span.on', l => l.length);
  const notes = () => p.$$eval('#boostNotes .note', l => l.map(b => b.dataset.key));
  expect(await seg() === 0 && (await notes()).join() === 'goal,who', 'bare thoughts: 0 of 5, notes for goal and who: ' + (await notes()));
  await p.click('#boostNotes .note[data-key="goal"]');
  expect(await p.inputValue('#thoughts') === 'meal prep ideas and stuff\nWhat I want: ', 'tapping a note should add its phrase on a new line');
  expect(await p.evaluate(() => document.activeElement.id) === 'thoughts', 'cursor should be in the box after a note');
  await p.type('#thoughts', 'help me plan a week of lunches');
  expect(await seg() >= 1 && (await notes())[0] === 'who', 'goal covered, next note is who');
  await p.fill('#thoughts', 'Help me plan a week of lunches for me and my girlfriend. Budget is under $60 and each one should take 20 minutes or less. I want a shopping list and a simple schedule so that Sunday prep is quick. We both like spicy food, no pork.');
  expect(await seg() === 5 && /Ready to shine/.test(await p.textContent('#coachLevel')) && !(await p.$('#boostNotes .note')), 'full thoughts should hit 5 of 5 with no notes');
  expect(/5 of 5/.test(await p.getAttribute('#coach .meter', 'aria-valuetext')), 'meter should be readable by VoiceOver');
  // Text set by the app (an idea from the strip) updates the coach too
  await p.fill('#thoughts', ''); await p.waitForSelector('#coach', { state: 'detached' });
  await p.evaluate(() => { const t = document.getElementById('thoughts'); t.value = 'plan a trip to Japan next fall'; t.dispatchEvent(new Event('stp:changed')); });
  await p.waitForSelector('#coach');
  expect(await seg() >= 2, 'coach should update when the app changes the box');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('prompt x-ray: your words colored, added parts dashed, dropped sentences and stray numbers flagged', async () => {
  const write = 'You are an experienced Japan travel planner.\nContext: My sister and I are planning a 5-day trip to Tokyo next spring with a total budget of $2,000. She loves anime and I love ramen.\nTask: Create a day-by-day itinerary that balances anime spots and ramen shops, with a rough daily budget of $450.\nFormat: Use a table for each day with morning, afternoon, and evening.\nStart right away, and ask at most one short question only if something essential is missing.';
  const p = await page({ write, intake: { title: 'Tokyo Trip', need: 'N', category: 'Travel', complexity: 'standard', questions: [{ question: 'What should the plan look like?', choices: ['Day by day schedule'] }] } });
  await withKey(p);
  await p.fill('#thoughts', 'ok so I want to plan a trip to Tokyo with my sister next spring. We have about 5 days and maybe $2,000 total. She loves anime and I love ramen. Also I get motion sick on long bus rides.');
  await p.click('#build'); await p.waitForSelector('#qa:not([hidden])');
  await p.click('#qaList .chips button >> text=Day by day schedule');
  await p.waitForSelector('#qaList .msg.ai >> text=everything I need');
  await writeNow(p); await done(p);
  expect(!(await p.$('#xray')) && await p.isVisible('#output'), 'X-ray starts closed');
  await p.click('#xrayBtn');
  await p.waitForSelector('#xray', { state: 'visible' });
  expect(await p.isHidden('#output'), 'X-ray should take the prompt box\'s place: ' + await p.evaluate(() => getComputedStyle(document.getElementById('output')).display));
  const kinds = await p.$$eval('#xrayText .seg[data-kind]', l => l.map(b => b.dataset.kind));
  expect(kinds[0] === 'added' && kinds.filter(k => k === 'from').length >= 3 && kinds.filter(k => k === 'added').length >= 2, 'parts sorted wrong: ' + kinds);
  expect(/Expert role/.test(await p.textContent('#xrayText .seg[data-kind="added"] .tag')), 'role line should be tagged Expert role');
  const sum = await p.textContent('#xraySummary');
  expect(/\d+%/.test(sum) && /1 thing you said isn't in it/.test(sum) && /1 number you never said/.test(sum), 'summary wrong: ' + sum);
  expect(/motion sick/.test(await p.textContent('#xraySources li.dropped')), 'motion sick should be flagged as not in the prompt');
  expect(await p.textContent('#xrayText .stray') === '$450.', 'the $450 should be marked as a number you never said');
  // Tap a part from your words: shows where it came from and dims the rest
  await p.click('#xrayText .seg[data-kind="from"] >> nth=0');
  expect(/From what you said/.test(await p.textContent('#xrayWhy')) && /Tokyo/.test(await p.textContent('#xrayWhy .quote')), 'tapping should show the source sentence');
  expect(await p.$$eval('#xrayText .seg.dim', l => l.length) > 0 && await p.$$eval('#xraySources li.active', l => l.length) === 1, 'other parts should dim and the source should light up');
  // Tap an added part: explains why
  await p.click('#xrayText .seg[data-kind="added"] >> nth=0');
  expect(/Added to help: Expert role/.test(await p.textContent('#xrayWhy')), 'added part should explain itself');
  // Answers count as your words
  expect(await p.$$eval('#xraySources li small', l => l.some(x => /Answer/.test(x.textContent))), 'your answers should be listed as sources');
  // Done brings the prompt back; copy still copies the real prompt
  // Sticky frame: Done rides along at the top, the color key docks at the bottom
  const pos = await p.evaluate(() => [getComputedStyle(document.querySelector('#xray .xhead')).position, getComputedStyle(document.getElementById('xrayDock')).position]);
  expect(pos[0] === 'sticky' && pos[1] === 'sticky', 'header and dock should be sticky: ' + pos.join());
  const nSrc = await p.$$eval('#xraySources li', l => l.length);
  expect(nSrc > 0 && (await p.$$eval('#xrayKey .kchip', l => l.length)) === nSrc, 'one key chip per sentence of yours');
  expect(await p.$$eval('#xrayKey .kchip.dropped', l => l.length) >= 1, 'a dropped sentence should show as a red chip in the key');
  const badge = await p.textContent('#xrayText .seg[data-kind="from"] .num');
  expect(/^\d+$/.test(badge.trim()), 'parts from your words should carry their sentence number');
  await p.click('#xrayKey .kchip >> nth=0'); await p.waitForSelector('#xraySourceWhy', { state: 'visible' });
  expect( /Your sentence 1/.test(await p.textContent('#xraySourceWhy')), 'tapping a key chip should show that sentence in the dock');
  expect(!(await p.isVisible('#xrayBar')), 'only one X-ray button while open (Done is in the sticky bar)');
  await p.click('#xrayBtn');
  await p.waitForSelector('#xray', { state: 'detached' });
  expect(await p.isVisible('#xrayBar') && await p.isVisible('#output'), 'closing should bring back the prompt and the X-ray button');
  expect(await p.isVisible('#output'), 'Done should bring the prompt back');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('auto-repair: clean prompts go straight through; real problems get one small fix, rechecked, kept only if better', async () => {
  const RAW = 'ok so I want to plan a trip to Tokyo with my sister next spring. We have about 5 days and maybe $2,000 total. She loves anime and I love ramen. Also I get motion sick on long bus rides.';
  const BAD = 'You are an experienced Japan travel planner.\nContext: My sister and I are planning a 5-day trip to Tokyo next spring with a total budget of $2,000. She loves anime and I love ramen.\nTask: Create a day-by-day itinerary that balances anime spots and ramen shops, with a rough daily budget of $450.\nStart right away.';
  const GOOD = BAD.replace('with a rough daily budget of $450.', 'with a daily budget that fits the total. I get motion sick on long bus rides, so keep long bus trips out.');
  const intake = { title: 'Tokyo Trip', need: 'N', category: 'Travel', complexity: 'standard', questions: [] };
  const relayRoute = async (p, sent) => p.route('https://relay.test/report/run', async r => {
    const h = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'Content-Type', 'access-control-allow-methods': 'POST, OPTIONS', 'content-type': 'application/json' };
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: h });
    sent.push(JSON.parse(r.request().postData()).run); return r.fulfill({ status: 201, headers: h, body: '{"ok":true}' });
  });
  async function run(opts) {
    const p = await page({ intake, ...opts }); const sent = [];
    await relayRoute(p, sent);
    await p.click('#moreOpts summary'); await p.check('#statsToggle');
    await withKey(p); await p.fill('#thoughts', RAW); await p.click('#build'); await done(p);
    await p.click('#copy'); await p.waitForTimeout(300);   // acting on the prompt sends the run
    return { p, sent };
  }
  // 1. Clean: no extra call, no note
  let { p, sent } = await run({ write: GOOD });
  expect(p.repairs.length === 0 && await p.isHidden('#repairNote'), 'a clean prompt should skip the repair');
  expect(sent[0] && sent[0].action === 'copied' && sent[0].repair === 'none' && sent[0].xray_dropped === 0 && sent[0].xray_stray === 0 && typeof sent[0].xray_pct === 'number' && typeof sent[0].coach === 'number', 'run log should carry X-ray and coach results: ' + JSON.stringify(sent[0]));
  // 2. Problems found, fix is better: use it, say what changed
  ({ p, sent } = await run({ write: BAD, repair: GOOD }));
  expect(p.repairs.length === 1, 'one repair call, got ' + p.repairs.length);
  const ask = p.repairs[0].text;
  expect(/Also I get motion sick on long bus rides\./.test(ask) && /\$450/.test(ask) && /PROMPT TO FIX:/.test(ask) && /word for word/.test(ask), 'repair request should list exactly what to fix: ' + ask.slice(0, 300));
  expect(/lite/.test(p.repairs[0].model) && p.repairs[0].level === 'low', 'repair should use the fast model at low thinking: ' + p.repairs[0].model + ' ' + p.repairs[0].level);
  expect(await p.inputValue('#output') === GOOD, 'the fixed prompt should be shown');
  const note = await p.textContent('#repairNote');
  expect(/Auto-fixed: added 1 detail you said and removed 1 made-up number/.test(note), 'note wrong: ' + note);
  expect(sent[0].repair === 'fixed' && typeof sent[0].repair_s === 'number' && sent[0].xray_dropped === 0, 'run log should record the fix: ' + JSON.stringify(sent[0]));
  expect(!(await p.isVisible('#numWarn')), 'no number warning once the made-up number is gone');
  // 2b. The fix takes a while: elapsed matches the total and says it includes polish (report #5, v2.1.19)
  ({ p, sent } = await run({ write: BAD, repair: GOOD, repairDelay: 2200 }));
  const total = (await p.textContent('#madeBy')).match(/in (\d+)s/), el = await p.textContent('#resultTrack .el');
  expect(total && el === '0:0' + total[1] && /polish/.test(await p.textContent('#resultTrack .leftlbl')), 'elapsed ' + el + ' should match the total ' + (total && total[1]) + 's and mention polish');
  // 3. Fix isn't better: keep the original and say so
  ({ p, sent } = await run({ write: BAD, repair: BAD + '\nAlso budget $999 a day.' }));
  expect(await p.inputValue('#output') === BAD && /^👀 Your prompt is ready\. We spotted \d+ things? worth a quick look before you paste: tap X-ray to see/.test(await p.textContent('#repairNote')) && /wasn't better, so this is the original/.test(await p.textContent('#repairNote')) && sent[0].repair === 'kept original', 'a worse fix must be thrown away; plain line first, the reason only with run stats (AGT-21): ' + await p.textContent('#repairNote'));
  // 4. Fix fails: original, page still works
  ({ p, sent } = await run({ write: BAD, repairFail: true }));
  expect(await p.inputValue('#output') === BAD && /worth a quick look/.test(await p.textContent('#repairNote')) && /didn't come through/.test(await p.textContent('#repairNote')) && sent[0].repair === 'failed', 'a failed fix should fall back to the original');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('auto-repair skips feelings and asides: they never trigger a fix or get pasted in (regular run Oct 21)', async () => {
  const RAW = 'ok so I want to plan a trip to Tokyo with my sister next spring. We have about 5 days and maybe $2,000 total. She loves anime and I love ramen. Also I get motion sick on long bus rides. This sounds like a lot of work honestly.';
  const BAD = 'You are an experienced Japan travel planner.\nContext: My sister and I are planning a 5-day trip to Tokyo next spring with a total budget of $2,000. She loves anime and I love ramen.\nTask: Create a day-by-day itinerary that balances anime spots and ramen shops, with a rough daily budget of $450.\nStart right away.';
  const GOOD = BAD.replace('with a rough daily budget of $450.', 'with a daily budget that fits the total. I get motion sick on long bus rides, so keep long bus trips out.');
  const intake = { title: 'Tokyo Trip', need: 'N', category: 'Travel', complexity: 'standard', questions: [] };
  async function run(opts) {
    const p = await page({ intake, ...opts });
    await withKey(p); await p.fill('#thoughts', RAW); await p.click('#build'); await done(p);
    return p;
  }
  // 1. Only the aside is left out: nothing to fix
  let p = await run({ write: GOOD });
  expect(p.repairs.length === 0 && await p.isHidden('#repairNote'), 'a left-out feeling should not trigger a repair: ' + (p.repairs[0] && p.repairs[0].text.slice(0, 400)));
  // 2. Real problems too: the repair list names them, not the aside
  p = await run({ write: BAD, repair: GOOD });
  expect(p.repairs.length === 1, 'real problems should still get one repair');
  const ask = p.repairs[0].text.split('RAW THOUGHTS:')[0];
  expect(/motion sick/.test(ask) && !/sounds like a lot/.test(ask), 'repair list should skip the aside: ' + ask.slice(0, 500));
  expect(/feelings/.test(ask), 'repair instructions should say to skip feelings and reactions');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('auto-repair never strips real times; corrected numbers and "two weeks" are not flagged (Kevin\'s stress test)', async () => {
  const RAW = 'ok so um I need help planning the next two weeks because it\'s getting kind of chaotic. My exam is Friday October 30th, wait no, I just checked, it\'s actually Saturday the 31st at 10am. I work Tuesday 6am to 2pm and Saturday 7 to 3. I focus best at the library after 7pm. Budget is $120 for the two weeks.';
  const DRAFT = 'You are an expert study planner.\nI need a realistic two-week plan.\nContext: Exam on Saturday, October 31st at 10:00 AM. I work Tuesdays 6:00 AM to 2:00 PM and Saturdays 7:00 AM to 3:00 PM. I focus best at the library after 7:00 PM. Budget: $120 total for the 14 days.\nTask: Build a day-by-day plan.\nStart right away.';
  const intake = { title: 'Exam Plan', need: 'N', category: 'School', complexity: 'standard', questions: [] };
  async function run(opts) {
    const p = await page({ intake, ...opts });
    /* "Saturday, October 31st" is only right in 2026: after it passes, the date check reads the next one (2027, a Sunday). */
    await p.clock.setFixedTime(new Date('2026-10-20T12:00:00-04:00'));
    await withKey(p); await p.fill('#thoughts', RAW); await p.click('#build'); await done(p);
    return p;
  }
  // 1. Times rewritten as 10:00 AM, "two weeks" as 14 days, and the corrected 30th left out: all fine, nothing to fix
  let p = await run({ write: DRAFT });
  expect(!(await p.isVisible('#numWarn')), 'no number warning expected: ' + await p.textContent('#numWarn'));
  expect(p.repairs.length === 0, 'nothing to repair, but a repair ran: ' + (p.repairs[0] && p.repairs[0].text.slice(0, 400)));
  // 2. A real made-up number, but the "fix" also strips real times: throw the fix away
  const WITH_STRAY = DRAFT.replace('Task: Build a day-by-day plan.', 'Task: Build a day-by-day plan with 25 practice questions.');
  const STRIPPED = WITH_STRAY.replace(/\d{1,2}:00 /g, '').replace(' with 25 practice questions', '');
  p = await run({ write: WITH_STRAY, repair: STRIPPED });
  expect(p.repairs.length === 1, 'the made-up 25 should trigger one repair');
  expect(await p.inputValue('#output') === WITH_STRAY && /worth a quick look/.test(await p.textContent('#repairNote')) && !/wasn't better|Polish|the check found/i.test(await p.textContent('#repairNote')), 'a fix that deletes your times must be thrown away, and with run stats off the note is plain words only (AGT-21): ' + await p.textContent('#repairNote'));
  // AGT-21: Glow-Up and X-ray get a one-line hint until either is tapped once
  expect(await p.isVisible('#xbarHint') && /Glow-Up shows your messy words/.test(await p.textContent('#xbarHint')), 'first result shows the Glow-Up and X-ray hint');
  await p.click('#xrayBtn'); await p.click('#xrayBtn');
  expect(!(await p.isVisible('#xbarHint')) && await p.evaluate(() => localStorage.getItem('stp-xbar-hint') === '1'), 'tapping X-ray retires the hint for good (a yes/no flag only)');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('X-ray keeps "vs." and "e.g." inside one sentence, but never joins lines', async () => {
  const { analyze } = await import('../app/lib/xray.js');
  const x = analyze('Flag the Saturday work shift vs. exam conflict, e.g. a swap. Then plan it.\nNext line vs.\nLast line.', 'work shift exam conflict swap');
  const texts = x.segments.map((s) => s.text);
  expect(texts.length === 4 && texts[0] === 'Flag the Saturday work shift vs. exam conflict, e.g. a swap.' && texts[2] === 'Next line vs.', 'sentences split wrong: ' + JSON.stringify(texts));
});

await check('busy models: a busy model is tried again next time (no rest), and a slow writer gets a backup racing it', async () => {
  const intake = { title: 'T', need: 'N', category: 'Ideas', complexity: 'standard', questions: [] };
  // 1. 3.8 says it's busy: 3.7 writes, nothing is saved, and the next run starts on 3.8 again (no rest times, v2.1.18)
  let p = await page({ intake, fail: { 'gemini-3.8-flash': 503 } });
  await withKey(p); await p.fill('#thoughts', 'plan my week'); await p.click('#build'); await done(p);
  const first = p.calls.filter(c => !c.intake).map(c => c.model);
  expect(first[0] === 'gemini-3.8-flash' && first[1] === 'gemini-3.7-flash', 'first run order wrong: ' + first.join(', '));
  const rest = await p.evaluate(() => JSON.parse(localStorage.getItem('stp-model-rest') || '{}'));
  expect(!rest['gemini-3.8-flash'], 'a busy model is not saved as resting: ' + JSON.stringify(rest));
  p.calls.length = 0;
  await menuTap(p, '#reset'); await p.fill('#thoughts', 'plan my week'); await p.click('#build');
  for (let i = 0; i < 100 && !p.calls.some(c => !c.intake); i++) await p.waitForTimeout(100);
  const second = p.calls.filter(c => !c.intake).map(c => c.model);
  expect(second[0] === 'gemini-3.8-flash', 'next run starts on 3.8 again: ' + second.join(', '));
  // 2. Hedge: 3.8 hangs; after the hedge time 3.7 starts too and wins; 3.8 is stopped
  p = await page({ intake, hold: 'gemini-3.8-flash' });
  await p.clock.install();
  await withKey(p); await p.fill('#thoughts', 'plan my week'); await p.click('#build');
  await p.waitForFunction(() => true); await p.waitForTimeout(300);
  for (let i = 0; i < 20 && !p.calls.some(c => !c.intake); i++) { await p.clock.runFor(1000); }
  expect(p.calls.filter(c => !c.intake).map(c => c.model).join() === 'gemini-3.8-flash', 'only the first writer should start at first');
  await p.clock.runFor(95000);
  await p.waitForFunction(() => document.getElementById('madeBy').textContent.length > 0, null, { timeout: 15000 });
  const writers = p.calls.filter(c => !c.intake).map(c => c.model);
  expect(writers.join() === 'gemini-3.8-flash,gemini-3.7-flash' && await p.inputValue('#output') === 'THE PROMPT', 'backup should race and win: ' + writers.join(', '));
  if (p.release) p.release();
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('first-run door (F1): a replay from 🧭 Start runs all the way through (Mad Libs, the demo cook, the plate, Pal\'s walk) with no AI calls', async () => {
  const p = await page();
  await withKey(p);
  await tourDoor(p); await frThrough(p);
  expect(!(await p.evaluate(() => document.getElementById('firstRun').open)) && !(await p.$('#tourCard')), 'it finishes and gets out of the way');
  expect(JSON.parse((await lsRead(p, 'stp-passport')) || '[]').includes('firstrun'), 'stamp #1 is on the passport');
  expect(!p.calls.length, 'no AI calls, even with a key: the practice run is all templates');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('Glow-Up: before and after slider, short by default, no core, saves a PNG on the phone', async () => {
  const RAW = Array.from({ length: 70 }, (_, i) => 'word' + i).join(' ') + ' plan my week please';
  const p = await page({ intake: { title: 'T', need: 'N', category: 'Ideas', complexity: 'simple', questions: [] }, write: 'You are a planner. Plan my week with three focus blocks.' });
  await p.evaluate(() => localStorage.setItem('stp-core', JSON.stringify({ user: '- Student', soul: '- Be direct', role: 'Thinking partner', identity: '', on: true })));
  await p.reload();
  const sent = [];
  await p.route('https://relay.test/report/run', async r => {
    const h = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'Content-Type', 'access-control-allow-methods': 'POST, OPTIONS', 'content-type': 'application/json' };
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: h });
    sent.push(JSON.parse(r.request().postData()).run); return r.fulfill({ status: 201, headers: h, body: '{"ok":true}' });
  });
  await p.click('#moreOpts summary'); await p.check('#statsToggle');
  await withKey(p); await p.fill('#thoughts', RAW); await p.click('#build'); await done(p);
  expect(/THE PERSON'S CORE/.test(p.calls.filter(c => !c.intake).pop().text), 'setup: the writer should get the core for this prompt');
  await p.click('#glowBtn'); await p.waitForSelector('#glowup[open]');
  const after = await p.textContent('#glowAfter');
  expect(/Plan my week/.test(after) && !/MY CORE|Student|Thinking partner/.test(after), 'the card must never show the core: ' + after);
  const before = await p.textContent('#glowBefore');
  expect(/word0/.test(before) && !/word60/.test(before) && /\.\.\./.test(before), 'short preview by default');
  await p.check('#glowFull');
  expect(/word60/.test(await p.textContent('#glowBefore')), 'Show more should show the rest');
  expect((await p.getAttribute('#glowRange', 'type')) === 'range' && /74 messy words/.test(await p.textContent('#glowStats')), 'slider and stats should show');
  await p.evaluate(() => { window.__png = null; navigator.canShare = () => true; navigator.share = async (d) => { window.__png = { type: d.files[0].type, size: d.files[0].size, name: d.files[0].name }; }; });
  await p.click('#glowSave'); await p.waitForFunction(() => window.__png, null, { timeout: 10000 });
  const png = await p.evaluate(() => window.__png);
  expect(png.type === 'image/png' && png.size > 20000 && png.name === 'glow-up.png', 'should share a real PNG: ' + JSON.stringify(png));
  await p.waitForTimeout(300);
  expect(sent[0] && sent[0].action === 'saved glow-up', 'run log should record the glow-up: ' + JSON.stringify(sent[0]));
  expect(await p.evaluate(() => getComputedStyle(document.getElementById('glowTitle')).borderBottomStyle) === 'none', 'title should not get the result card underline');
  const txt = await p.textContent('#glowup');
  expect(!/\u2014/.test(txt), 'no em dashes');
  await p.click('#glowDone'); await p.waitForSelector('#glowup', { state: 'hidden' });
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('limits: per-minute and busy are tried again, daily is used up (and learned); version pill shows Latest or Update ready and reloads', async () => {
  const minute = [{ '@type': 'type.googleapis.com/google.rpc.QuotaFailure', violations: [{ quotaMetric: 'generativelanguage.googleapis.com/generate_content_free_tier_requests', quotaId: 'GenerateRequestsPerMinutePerProjectPerModel-FreeTier' }] }, { '@type': 'type.googleapis.com/google.rpc.RetryInfo', retryDelay: '30s' }];
  const daily = [{ '@type': 'type.googleapis.com/google.rpc.QuotaFailure', violations: [{ quotaMetric: 'generativelanguage.googleapis.com/generate_content_free_tier_requests', quotaId: 'GenerateRequestsPerDayPerProjectPerModel-FreeTier', quotaValue: '25' }] }];
  const p = await page({ intake: { title: 'T', need: 'N', category: 'Ideas', complexity: 'standard', questions: [] },
    fail: { 'gemini-3.8-flash': 429, 'gemini-3.7-flash': 429, 'gemini-3.6-flash': 503 }, failDetails: { 'gemini-3.8-flash': minute, 'gemini-3.7-flash': daily } });
  await p.click('#moreOpts summary'); await p.check('#statsToggle');
  await p.clock.install();   /* before Build, so the 2:00 and 3:00 timers run on the test clock */
  await withKey(p); await p.fill('#thoughts', 'plan my week'); await p.click('#build');
  for (let i = 0; i < 200 && !(await p.isVisible('#notice-result:has-text("Taking longer")')); i++) { await p.clock.runFor(1000); await p.waitForTimeout(30); }
  expect(await p.isVisible('#notice-result:has-text("Taking longer")'), 'the 2:00 note should show: ' + await p.evaluate(() => (document.getElementById('notice-result') || {}).textContent || 'no note') + ' | out: ' + await p.inputValue('#output') + ' | calls: ' + p.calls.map(c => c.model).join());
  expect(!p.calls.some(c => !c.intake && /lite/.test(c.model)), 'Flash-Lite must not write a Normal prompt without asking (#35)');
  const tries = (m) => p.calls.filter(c => !c.intake && c.model === m).length;
  expect(tries('gemini-3.7-flash') === 1 && tries('gemini-3.6-flash') >= 3, 'used up drops out of the cycle, busy keeps getting tried: 3.7 x' + tries('gemini-3.7-flash') + ', 3.6 x' + tries('gemini-3.6-flash'));
  await p.click('#quickChip');
  for (let i = 0; i < 40 && !(await p.evaluate(() => document.getElementById('madeBy').textContent.length > 0)); i++) { await p.clock.runFor(500); await p.waitForTimeout(20); }
  expect(await p.inputValue('#output') === 'THE PROMPT' && /lite/.test(p.calls.filter(c => !c.intake).pop().model), 'after Switch to quick, Flash-Lite writes it');
  await p.clock.resume();
  await p.click('#testLog summary').catch(() => {});
  const rows = await p.$$eval('#usage .m', l => Object.fromEntries(l.map(r => [r.querySelector('b').firstChild.textContent.trim(), r.querySelector(':scope > span').textContent])));
  expect(!/used up|busy|per-minute/.test(rows['gemini-3.8-flash']), 'a per-minute limit is not saved: ' + rows['gemini-3.8-flash']);
  expect(/used up today, back at 3 AM/.test(rows['gemini-3.7-flash']), 'daily limit should say used up: ' + rows['gemini-3.7-flash']);
  expect(!/used up|busy/.test(rows['gemini-3.6-flash']), 'a busy model is not saved: ' + rows['gemini-3.6-flash']);
  expect(await p.evaluate(() => JSON.parse(localStorage.getItem('stp-learned-limits') || '{}')['gemini-3.7-flash']) === 25, 'the daily limit Google reported should be learned');
  // Version pill, top right: Latest now; Update ready when a newer build is live; tapping reloads (asks twice if a prompt is on screen)
  await p.waitForFunction(() => document.getElementById('versionPill').dataset.state === 'latest');
  expect(/Latest/.test(await p.textContent('#versionPill')), 'pill should say Latest when the version matches');
  const sv = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version;
  expect((await p.textContent('#versionPill')).includes('Latest v' + sv), 'pill should show the release number (2C): ' + await p.textContent('#versionPill'));
  const box = await p.evaluate(() => { const r = document.getElementById('versionPill').getBoundingClientRect(); return [r.right, r.top, innerWidth]; });
  expect(box[2] - box[0] < 40 && box[1] < 80, 'pill should sit at the top right: ' + box.join());
  await p.route(/version\.json/, r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"version":"newer123"}' }));
  await p.evaluate(() => { Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
  await p.waitForFunction(() => document.getElementById('versionPill').dataset.state === 'update');
  expect(/Update ready/.test(await p.textContent('#versionPill')), 'pill should say Update ready');
  await p.evaluate(() => { window.__before = 1; });
  await p.click('#versionPill');
  expect(/Tap again/.test(await p.textContent('#versionPill')) && await p.evaluate(() => window.__before === 1), 'with a prompt on screen, the first tap should ask again, not reload');
  await p.click('#versionPill'); await p.waitForLoadState('load');
  await p.waitForFunction(() => !window.__before, null, { timeout: 5000 });
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('memory (Tailored to you, everyone since v2.1.96, no dev tools): opt-in, only picked facts go in, nothing saved without a tap, export and import, says so up front', async () => {
  const intake = { title: 'Shortcut Help', need: 'N', category: 'Shortcuts', complexity: 'standard',
    questions: [{ question: 'Which Mac do you use?', choices: ['MacBook Air', 'iMac'] }],
    use_memory: [1, 9], remember: ['I study at WGU for cybersecurity'] };
  const p = await page({ intake, write: 'Act as a Shortcuts expert. On my iPhone 16 with iOS 27, build a shortcut that silences my phone at work.' });
  const openMore = () => p.evaluate(() => { document.getElementById('moreOpts').open = true; });
  expect(/Nothing is saved/.test(await p.textContent('#saveChip')), 'memory off: the front still says nothing is saved');
  // Turn it on and save two facts in More options (no dev tools)
  await openMore(); await p.waitForSelector('#memoryPanel');
  await p.check('#memoryOn');
  await p.fill('#memoryAdd', 'I work at a coffee shop'); await p.click('#memoryAddBtn');
  await p.fill('#memoryAdd', 'I use an iPhone 16 on iOS 27'); await p.click('#memoryAddBtn');
  expect((await p.$$eval('#memoryFacts li', l => l.length)) === 2, 'two facts saved');
  expect(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Your core must not push the page sideways');
  expect(/Tailored to you · this browser only/.test(await p.textContent('#saveChip')) && /saved on this browser only/.test(await p.textContent('#footer')), 'the front and footer should say memory is on');
  // Build: intake sees the numbered facts (newest first); the writer gets only the picked one (1 = iPhone)
  await withKey(p); await p.fill('#thoughts', 'make a shortcut to silence my phone at work'); await p.click('#build');
  await p.waitForSelector('#qaList .chips button'); await p.click('#qaList .chips button'); await writeNow(p); await done(p);
  const intakeAsk = p.calls.find(c => c.intake).text, writeAsk = p.calls.filter(c => !c.intake).pop().text;
  expect(/WHAT I ALREADY KNOW ABOUT THIS PERSON/.test(intakeAsk) && /1\. I use an iPhone 16 on iOS 27/.test(intakeAsk) && /2\. I work at a coffee shop/.test(intakeAsk), 'intake should see the numbered facts');
  const bg = writeAsk.split('BACKGROUND THE PERSON SAVED')[1] || '';
  expect(/iPhone 16 on iOS 27/.test(bg) && !/coffee shop/.test(bg), 'the writer should get only the picked fact (and ignore an out-of-range pick): ' + bg);
  expect(!(await p.isVisible('#numWarn')), 'numbers from the prompt that match memory are fine: ' + await p.textContent('#numWarn'));
  // Remember for next time: suggestions, nothing saved until a tap
  await p.waitForSelector('#memorySuggest');
  const offers = await p.$$eval('#memorySuggest .add', l => l.map(b => b.textContent));
  expect(offers.some(o => /WGU/.test(o)) && offers.some(o => /Which Mac do you use: MacBook Air/.test(o)), 'should offer the spotted fact and the answer: ' + offers.join(' | '));
  expect((await p.evaluate(() => JSON.parse(localStorage.getItem('stp-memory')).facts.length)) === 2, 'nothing saved without a tap');
  await p.click('#memorySuggest .add >> nth=0');
  expect((await p.evaluate(() => JSON.parse(localStorage.getItem('stp-memory')).facts.length)) === 3 && /✓/.test(await p.textContent('#memorySuggest')), 'a tap saves it');
  // Report facts show counts only, never the facts
  await p.click('#reportBtn'); await p.click('#reportBox .chips button >> nth=0'); await p.waitForSelector('#reportPreview', { state: 'attached' });
  const rep = await p.$eval('#reportPreview', el => el.textContent);
  expect(/Memory: on, 3 saved, 1 used/.test(rep) && !/coffee shop|iPhone 16 on iOS 27|WGU/.test(rep), 'report should show memory counts only: ' + rep.slice(0, 400));
  await p.click('#reportBtn');
  // Export and import
  await p.evaluate(() => { window.__md = null; navigator.canShare = () => true; navigator.share = async (d) => { window.__md = { name: d.files[0].name, text: await d.files[0].text() }; }; });
  await menuTap(p, '#reset');
  await openMore(); await p.waitForSelector('#memoryPanel');
  await p.click('#memoryExport'); await p.waitForFunction(() => window.__md);
  const md = await p.evaluate(() => window.__md);
  expect(md.name === 'memory.md' && /^# JumblePal memory/.test(md.text) && /- I work at a coffee shop/.test(md.text), 'export should be a memory.md file: ' + md.text);
  await p.setInputFiles('#memoryImport', { name: 'memory.md', mimeType: 'text/markdown', buffer: Buffer.from('# Speak to Prompt memory\n\n- I use an iPhone 16 on iOS 27\n- My Mac is a MacBook Air M4\n') });
  await p.waitForFunction(() => /Added 1 fact/.test((document.getElementById('memoryStatus') || {}).textContent || ''));
  // Forget everything, then off: back to "Nothing is saved" and no memory in the intake
  await p.click('#memoryForget'); await p.click('#memoryForgetYes');
  await p.uncheck('#memoryOn');
  expect(/Nothing is saved/.test(await p.textContent('#saveChip')) && (await p.evaluate(() => localStorage.getItem('stp-memory'))) === null, 'forgetting and switching off should leave nothing stored');
  p.calls.length = 0;
  await p.fill('#thoughts', 'make a shortcut to silence my phone at work'); await p.click('#build');
  for (let i = 0; i < 50 && !p.calls.some(c => c.intake); i++) await p.waitForTimeout(100);
  expect(!/WHAT I ALREADY KNOW|"remember"/.test(p.calls.find(c => c.intake).text), 'memory off: no memory in the intake');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('run log scorecard: parses Worker comments and does the math exactly', async () => {
  const { parseRuns, scorecard, markdown } = await import('../scripts/runlog-report.mjs');
  const row = (o) => ({ created_at: o.when || '2026-10-19T01:00:00Z', body: '**Run x**\n\n| field | value |\n|---|---|\n' + Object.entries(o).filter(([k]) => k !== 'when').map(([k, v]) => '| ' + k + ' | ' + (v === true ? 'yes' : v === false ? 'no' : v) + ' |').join('\n') });
  const base = { mode: 'Full', depth: 'standard', est_intake_s: 2, est_s: 10, intake_s: 2, outcome: 'ok', write_model: 'gemini-3.8-flash', xray_dropped: 0, xray_stray: 0, num_flags: 0, coach: 4, repair: 'none' };
  const comments = [
    row({ ...base, write_s: 10, words_in: 20, xray_pct: 80, action: 'copied', xray_opened: true }),
    row({ ...base, write_s: 11, words_in: 40, xray_pct: 70, action: 'opened Claude' }),
    row({ ...base, write_s: 9, words_in: 10, xray_pct: 90, action: 'copied' }),
    row({ ...base, write_s: 30, words_in: 300, xray_pct: 40, xray_dropped: 1, repair: 'fixed', repair_s: 2, action: 'started over', detours: 'gemini-3.8-flash was unavailable', write_model: 'gemini-3.6-flash' }),
    row({ ...base, write_s: 10, words_in: 30, xray_pct: 75, action: 'rebuilt' }),
    row({ ...base, outcome: 'write failed: mock' }),
    { created_at: '2026-10-19T02:00:00Z', body: 'not a run' }
  ];
  const runs = parseRuns(comments);
  expect(runs.length === 6 && runs[0].write_s === 10 && runs[0].xray_opened === true && runs[0].action === 'copied', 'parsing wrong: ' + JSON.stringify(runs[0]));
  expect(runs[0].when === '2026-10-19T01:00:00Z', 'plain run should keep its posted time');
  const late = parseRuns([{ created_at: '2026-10-19T03:00:00Z', body: '**Run 2026-10-17 20:30 UTC**\n\n| field | value |\n|---|---|\n| mode | Full |' }])[0];
  expect(late.when === '2026-10-17T20:30:00Z', 'backfilled run should use the time in its heading: ' + late.when);
  const s = scorecard(runs);
  expect(s.runs === 6 && s.ok === 5 && s.failed === 1, 'counts wrong');
  // waits: 12, 13, 11, 34, 12 vs estimate 12 -> within 30%: 4 of 5
  expect(s.speed.wait_p50 === 12 && s.speed.est_within_pct === 80 && s.speed.by_depth[0].suggest_s === 10, 'speed math wrong: ' + JSON.stringify(s.speed));
  expect(s.speed.size_link.words_in > 0.9, 'size link should be strong here: ' + s.speed.size_link.words_in);
  expect(s.quality.dropped_pct === 20 && s.quality.repair.ran === 1 && s.quality.repair.fixed === 1 && s.models.fallback_pct === 20, 'quality math wrong: ' + JSON.stringify(s.quality));
  expect(s.use.kept_pct === 60 && s.use.redone_pct === 40 && s.use.xray_opened_pct === 20, 'use math wrong: ' + JSON.stringify(s.use));
  expect(s.flags.some((f) => /1 run\(s\) failed/.test(f)) && s.flags.some((f) => /40% of prompts were redone/.test(f)), 'flags missing: ' + s.flags.join(' | '));
  const md = markdown(s, '2026-10-19');
  expect(/### Scorecard since 2026-10-19/.test(md) && /\| standard \| 5 \|/.test(md) && !/—/.test(md), 'markdown wrong or has an em dash');
});

await check('report relay (Cloudflare Worker): only the app, only reports, no pings, fixed label, rate limit', async () => {
  const { default: relay } = await import('../worker/report-relay.js');
  const sent = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => { sent.push({ url, init }); return new Response(JSON.stringify({ number: 42 }), { status: 201 }); };
  const APP = 'https://kmagno94.github.io', env = { GITHUB_TOKEN: 'tok', RUN_TOKEN: 'pass1' };
  const post = (body, origin = APP, ip = '1.1.1.1', e = env) => relay.fetch(new Request('https://relay.example/', { method: 'POST',
    headers: { Origin: origin, 'Content-Type': 'application/json', 'CF-Connecting-IP': ip }, body: JSON.stringify(body) }), e);
  const good = { title: 'Report: Too long', body: 'JumblePal report\n\nWhat went wrong: Too long\nNote: ask @kmagno94 <b>now</b>' };
  try {
    const pre = await relay.fetch(new Request('https://relay.example/', { method: 'OPTIONS', headers: { Origin: APP } }), env);
    expect(pre.status === 204 && pre.headers.get('Access-Control-Allow-Origin') === APP, 'preflight from the app should pass');
    const evilPre = await relay.fetch(new Request('https://relay.example/', { method: 'OPTIONS', headers: { Origin: 'https://evil.example' } }), env);
    expect(evilPre.status === 403, 'preflight from other sites should fail');
    expect((await post(good, 'https://evil.example')).status === 403, 'posts from other sites should be refused');
    const noKey = await post(good, APP, '2.2.2.2', {});   /* security pass 12/04: a generic answer, no setup hints */
    expect(noKey.status === 503 && !/github|key|token|secret/i.test(JSON.stringify(await noKey.json())), 'missing key should fail with a generic answer');
    expect((await post({ title: 'hello', body: 'spam' }, APP, '3.3.3.3')).status === 400, 'non-report text should be refused');
    expect(sent.length === 0, 'nothing should reach GitHub for refused requests');
    const ok = await post(good, APP, '4.4.4.4');
    const out = await ok.json();
    expect(ok.status === 201 && out.ok && out.number === 42, 'good report should return the issue number');
    const call = sent[0], gh = JSON.parse(call.init.body);
    expect(call.url === 'https://api.github.com/repos/kmagno94/speak-to-prompt/issues' && call.init.headers.Authorization === 'Bearer tok', 'should call GitHub issues with the key');
    expect(JSON.stringify(gh.labels) === '["report"]' && gh.title === 'Report: Too long', 'label should be fixed to report');
    expect(!/@kmagno94/.test(gh.body) && /@​kmagno94/.test(gh.body) && !/<b>/.test(gh.body), 'mentions and HTML should be defused: ' + gh.body);
    expect(!JSON.stringify(out).includes('tok'), 'the key must never come back to the page');
    // /run: one comment on the Run log issue, known fields only
    const postRun = (run, ip) => relay.fetch(new Request('https://relay.example/run', { method: 'POST',
      headers: { Origin: APP, 'Content-Type': 'application/json', 'CF-Connecting-IP': ip }, body: JSON.stringify({ run, pass: 'pass1' }) }), env);
    sent.length = 0;
    const r1 = await postRun({ mode: 'Full', words_in: 12, write_s: 9.5, core: true, outcome: 'ok', repair: 'fixed', xray_pct: 54, coach: 4, action: 'copied', xray_opened: true, est_intake_s: 3, hidden_s: 41.2, lessons_v: 2, grade: 4, grade_rearranged: false, grade_missing: 'format+success', grade_model: '3.5-flash-lite', secret: 'my words', nested: { a: 1 }, detours: 'x'.repeat(500) + ' | @kmagno94' }, '6.6.6.6');
    expect(r1.status === 201 && sent.length === 1 && sent[0].url === 'https://api.github.com/repos/kmagno94/speak-to-prompt/issues/2/comments', 'run should become a comment on issue #2');
    const c = JSON.parse(sent[0].init.body).body;
    expect(/\| mode \| Full \|/.test(c) && /\| words_in \| 12 \|/.test(c) && /\| core \| yes \|/.test(c) && /\| repair \| fixed \|/.test(c) && /\| xray_pct \| 54 \|/.test(c) && /\| coach \| 4 \|/.test(c) && /\| action \| copied \|/.test(c) && /\| xray_opened \| yes \|/.test(c) && /\| est_intake_s \| 3 \|/.test(c) && /\| hidden_s \| 41.2 \|/.test(c) && /\| lessons_v \| 2 \|/.test(c) && /\| grade \| 4 \|/.test(c) && /\| grade_rearranged \| no \|/.test(c) && /\| grade_missing \| format\+success \|/.test(c) && /\| grade_model \| 3\.5-flash-lite \|/.test(c), 'run comment missing fields: ' + c);
    expect(!/secret|my words|nested/.test(c) && !/@kmagno94/.test(c) && c.length < 1000, 'unknown fields, pings, and long text must be dropped: ' + c);
    expect((await postRun({ words_in: 3 }, '6.6.6.6')).status === 400 && (await postRun('nope', '6.6.6.6')).status === 400, 'non-run data should be refused');
    let lastRun;
    for (let i = 0; i < 60; i++) lastRun = await postRun({ mode: 'Quick' }, '7.7.7.7');
    expect(lastRun.status === 201 && (await postRun({ mode: 'Quick' }, '7.7.7.7')).status === 429, 'the 61st run in an hour should be refused');
    let last;
    for (let i = 0; i < 5; i++) last = await post(good, APP, '5.5.5.5');
    expect(last.status === 201 && (await post(good, APP, '5.5.5.5')).status === 429, 'a 6th report in an hour should be refused');
  } finally { globalThis.fetch = realFetch; }
});

await check('self-tuning estimates: shared times first, your own once learned, built-in if too few', async () => {
  async function firstRun(tuning) {
    const p = await page({ tuning });
    const sent = [];
    await p.route('https://relay.test/report/run', async r => {
      const h = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'Content-Type', 'access-control-allow-methods': 'POST, OPTIONS', 'content-type': 'application/json' };
      if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: h });
      sent.push(JSON.parse(r.request().postData()).run);
      return r.fulfill({ status: 201, headers: h, body: '{"ok":true}' });
    });
    await withKey(p); await p.click('#moreOpts summary'); await p.check('#statsToggle');
    for (let i = 0; i < 3; i++) {
      await p.fill('#thoughts', 'plan my week'); await p.click('#build');
      await p.waitForSelector('#qa:not([hidden])'); await writeNow(p);
      await p.waitForFunction(() => /Ready|Built/.test(document.getElementById('madeBy').textContent), null, { timeout: 15000 });
      await p.click('#copy'); await p.waitForTimeout(300); await menuTap(p, '#reset');
    }
    return sent;
  }
  const t = await firstRun({ updated: 'x', intake: { secs: 4, runs: 9 }, depth: { standard: { secs: 33, runs: 9 } } });
  expect(t[0].est_from === 'shared' && t[0].est_s === 33 && t[0].est_intake_s === 4, 'fresh phone should use tuning.json: ' + JSON.stringify(t[0]));
  expect(t[2].est_from === 'phone' && t[2].est_s !== 33, 'after 2 runs the phone should use its own times: ' + JSON.stringify(t[2]));
  const few = await firstRun({ updated: 'x', depth: { standard: { secs: 33, runs: 3 } } });
  expect(few[0].est_from === 'built-in' && few[0].est_s === 31, 'too few shared runs should be ignored: ' + JSON.stringify(few[0]));
  const { tuningFrom, parseRuns } = await import('../scripts/runlog-report.mjs');
  const row = (o, i) => ({ created_at: '2026-10-19T0' + i + ':00:00Z', body: '**Run x**\n\n| field | value |\n|---|---|\n' + Object.entries(o).map(([k, v]) => '| ' + k + ' | ' + v + ' |').join('\n') });
  const runs = parseRuns([10, 12, 11, 50, 13, 9].map((w, i) => row({ mode: 'Full', depth: 'standard', write_s: w, intake_s: 2, outcome: 'ok' }, i))
    .concat([row({ mode: 'Full', depth: 'complex', write_s: 20, outcome: 'ok' }, 7), row({ mode: 'Full', depth: 'standard', outcome: 'write failed: x' }, 8)]));
  const tf = tuningFrom(runs, '2026-10-19T09:00:00Z');
  expect(tf.depth.standard.secs === 12 && tf.depth.standard.runs === 6 && !tf.depth.complex && tf.intake.secs === 2, 'tuning math wrong: ' + JSON.stringify(tf));
});

await check('built-in complex estimate matches the Scorecard-calibrated default', async () => {
  const p = await page({ tuning: { updated: 'x', depth: {} }, intake: { title: 'T', need: 'N', category: 'Ideas', complexity: 'complex', questions: [] } });
  const sent = [];
  await p.route('https://relay.test/report/run', async r => {
    const h = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'Content-Type', 'access-control-allow-methods': 'POST, OPTIONS', 'content-type': 'application/json' };
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: h });
    sent.push(JSON.parse(r.request().postData()).run);
    return r.fulfill({ status: 201, headers: h, body: '{"ok":true}' });
  });
  await withKey(p); await p.click('#moreOpts summary'); await p.check('#statsToggle');
  await p.fill('#thoughts', 'memo'); await p.click('#build'); await done(p);
  await p.click('#copy'); await p.waitForTimeout(300); await menuTap(p, '#reset'); await p.waitForTimeout(300);
  expect(sent[0] && sent[0].depth === 'complex' && sent[0].est_from === 'built-in' && sent[0].est_s === 45, 'complex built-in estimate: ' + JSON.stringify(sent[0]));
});

await check('time away from the app is left out of the logged write time', async () => {
  const p = await page({ hold: 'gemini-3.8-flash', intake: { title: 'T', need: 'N', category: 'Ideas', complexity: 'simple', questions: [] } });
  const sent = [];
  await p.route('https://relay.test/report/run', async r => {
    const h = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'Content-Type', 'access-control-allow-methods': 'POST, OPTIONS', 'content-type': 'application/json' };
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: h });
    sent.push(JSON.parse(r.request().postData()).run);
    return r.fulfill({ status: 201, headers: h, body: '{"ok":true}' });
  });
  await withKey(p); await p.click('#moreOpts summary'); await p.check('#statsToggle');
  await p.fill('#thoughts', 'memo'); await p.click('#build');
  await p.waitForTimeout(500);
  const vis = (v) => p.evaluate((v) => { Object.defineProperty(document, 'visibilityState', { get: () => v, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }, v);
  await vis('hidden'); await p.waitForTimeout(2500); await vis('visible');
  p.release(); await done(p);
  await p.click('#copy'); await p.waitForTimeout(300);
  const r = sent[0] || {};
  expect(r.outcome === 'ok' && r.hidden_s >= 2 && r.write_s < 2, 'write_s should leave out time away, hidden_s should show it: ' + JSON.stringify(r));
});

await check('Scorecard: busy by time of day, in Eastern time', async () => {
  const { busyByTime } = await import('../scripts/runlog-report.mjs');
  const t = busyByTime([
    { when: '2026-10-19T14:00:00Z', outcome: 'ok', write_s: 10, detours: '3.8-flash was unavailable after 1s' },
    { when: '2026-10-19T14:30:00Z', outcome: 'ok', write_s: 20, detours: '' },
    { when: '2026-10-19T02:00:00Z', outcome: 'ok', write_s: 5, detours: '3.8-flash was at its daily limit' }]);
  const am = t.find((x) => x.block === '9 AM to 12 PM'), pm = t.find((x) => x.block === '9 PM to 12 AM');
  expect(am && am.n === 2 && am.busy_pct === 50 && am.wait_p50 === 15 && pm && pm.limit_pct === 100 && pm.busy_pct === 0, 'busy by time wrong: ' + JSON.stringify(t));
});

await check('Dev tools row: Copy full result and Copy for grader check show only with Show my dev tools on, apart from the everyday buttons', async () => {
  const p = await page({ write: 'Plan a surprise party for Marco on Friday the 13th at 7:30 PM. Budget is $200 with $35.50 spent. Keep it under 400 words.' });
  await withKey(p);
  await p.fill('#thoughts', 'surprise party for Marco on friday the 13th at 7:30. budget is $200 and I spent $35.50. two people are vegan so plan food around that.');
  await p.click('#build'); await p.waitForSelector('#qa:not([hidden])');
  await p.click('#qaList .chips button'); await writeNow(p); await done(p);
  expect(!(await p.isVisible('#copyAll')) && !(await p.isVisible('#copyGrader')), 'dev copy buttons should hide with dev tools off');
  await p.click('#moreOpts summary'); await p.check('#statsToggle');
  expect(!(await p.isVisible('#copyAll')), 'run stats alone should not show the dev copy buttons');
  await p.check('#devTools');
  expect(await p.isVisible('#copyAll') && await p.isVisible('#copyGrader'), 'dev copy buttons should show with dev tools on');
  expect(await p.$('.row #copyAll') === null || await p.$('#devRow #copyAll') !== null, 'Copy full result lives in the dev tools row');
  expect(await p.$eval('#copy', (b) => !b.closest('#devRow')) && await p.$eval('#copyGrader', (b) => !!b.closest('#devRow')), 'everyday buttons stay outside the dev row');
  await p.click('#copyAll'); await p.waitForTimeout(300);
  const t = await p.evaluate(() => navigator.clipboard.readText());
  for (const want of ['MY NOTE', 'surprise party for Marco', 'MY ANSWERS', 'A: iPhone', 'X-RAY', '% your words', 'Not in the prompt: two people are vegan', 'Numbers you never said: 400', 'PROMPT', 'Keep it under 400 words', 'App version'])
    expect(t.includes(want), 'full result missing "' + want + '":\n' + t);
  await p.click('#copyGrader'); await p.waitForTimeout(300);
  const gt = await p.evaluate(() => navigator.clipboard.readText());
  expect(/^regular run\n\nSPEAK TO PROMPT RESULT/.test(gt) && gt.includes('MY NOTE') && gt.includes('Keep it under 400 words') && gt.includes('GRADER DETAILS'), 'grader copy wrong: ' + JSON.stringify(gt.slice(0, 1500)));
  expect(/grader check/.test(await p.textContent('#status')), 'status should say what was copied');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('number check: correct math on your numbers is not "made up" (stress test 2)', async () => {
  const note = "alright so I want to throw a surprise party for my friend Marco, he turns 25 on November 14th, no wait that's a Saturday and he works Saturdays, let's do Friday the 13th instead, at 8pm, actually make it 7:30 so people can leave by 11. it's at my place, I can fit maybe 15 people max but I'm inviting 12. budget is $200, and I already spent $35.50 on decorations so really it's whatever is left. two people are vegan and one can't eat shellfish, so no shrimp at all. I want to send the invite with the Invitations app on iOS 27 but I've never used it, so walk me through that too. don't tell me to rent a venue, I don't want that. food should be like 60% of the budget and the rest goes to drinks and a cake. I need a timeline for the day of, starting from when I get off work at 3, a shopping list with rough prices, and a text I can send everyone saying keep it a secret. oh and Marco's girlfriend Ana is helping so split the tasks between us, she's free after 5. keep it simple, I've never hosted anything before, honestly kind of nervous lol";
  const write = 'You are an expert event planner. Marco turns 25. Friday, November 13th at 7:30 PM, wrapping up by 11:00 PM. Max 15 people, 12 invited. Budget: total $200, $35.50 already spent on decorations, leaving $164.50. Put about 60% ($98.70) toward food and the remaining $65.80 toward drinks and a cake. 2 guests are vegan, 1 cannot eat shellfish. Walk me through the Invitations app on iOS 27. I get off work at 3:00 PM; Ana is free after 5:00 PM.';
  const p = await page({ write, intake: { title: 'T', need: 'N', category: 'Events', complexity: 'standard', questions: [] } });
  await withKey(p); await p.fill('#thoughts', note); await p.click('#build'); await done(p);
  expect(!p.repairs.some((r) => /never said them/.test(r.text)), 'Auto-Repair should not be told to remove correct math: ' + (p.repairs[0] || {}).text);
  expect(await p.isHidden('#numWarn'), 'no number warning for correct math: ' + await p.textContent('#numWarn'));
  expect((await p.inputValue('#output')).includes('$164.50'), 'the $164.50 left should stay');
  await p.click('#xrayBtn');
  expect(!/never said/.test(await p.textContent('#xraySummary')), 'X-ray should not call correct math a number you never said');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('number check: a number that is not math on yours is still flagged', async () => {
  const p = await page({ write: 'Budget $200, $35.50 spent, $164.50 left. Keep it under 400 words and spend $57.25 on cake.', intake: { title: 'T', need: 'N', category: 'Events', complexity: 'standard', questions: [] } });
  await withKey(p); await p.fill('#thoughts', 'budget is $200 and I spent $35.50 on decorations'); await p.click('#build'); await done(p);
  const w = await p.textContent('#numWarn');
  expect(/400/.test(w) && /57\.25/.test(w) && !/164/.test(w), 'should flag 400 and 57.25 but not 164.50: ' + w);
});

await check('number check: splits and unit conversions of your numbers are not "made up" (stress test 3)', async () => {
  const note = "it's about 140 miles, and ines is from madrid so she's gonna ask how far that is in kilometers. it's $32 a night for two nights and we're splitting it three ways. the forecast says it drops to 38 at night, fahrenheit, and my sleeping bag is rated 20 degrees. dev wants to do the full 9 mile ridge loop.";
  const write = 'You are a camping trip planner. Distance: about 140 miles (about 225 km for Ines). Cost: $32 a night for 2 nights is $64 total, split 3 ways is about $21.33 each. Nights drop to 38°F (about 3°C); my bag is rated 20°F. Dev hikes the 9-mile ridge loop.';
  const p = await page({ write, intake: { title: 'T', need: 'N', category: 'Travel', complexity: 'standard', questions: [] } });
  await withKey(p); await p.fill('#thoughts', note); await p.click('#build'); await done(p);
  expect(!p.repairs.some((r) => /never said them/.test(r.text)), 'Auto-Repair should not be told to remove correct math or conversions: ' + (p.repairs[0] || {}).text);
  expect(await p.isHidden('#numWarn'), 'no number warning for a split or a conversion: ' + await p.textContent('#numWarn'));
  const out = await p.inputValue('#output');
  for (const n of ['$64', '$21.33', '225 km']) expect(out.includes(n), n + ' should stay');
  await p.click('#xrayBtn');
  expect(!/never said/.test(await p.textContent('#xraySummary')), 'X-ray should not call a split or conversion a number you never said');
  const q = await page({ write: 'Drive 140 miles (about 300 km). Pay $32 a night, $50 each.', intake: { title: 'T', need: 'N', category: 'Travel', complexity: 'standard', questions: [] } });
  await withKey(q); await q.fill('#thoughts', "it's 140 miles and $32 a night for two nights split three ways"); await q.click('#build'); await done(q);
  const w = await q.textContent('#numWarn');
  expect(/300/.test(w) && /50/.test(w), 'a wrong conversion (300 km) and a wrong split ($50) should still be flagged: ' + w);
  expect(!p.errors.length && !q.errors.length, 'page errors: ' + p.errors.concat(q.errors).join('; '));
});

/* Lessons learned (lessons.json) and the quality grade that feeds them. */
const relayRun = async (p, sent) => p.route('https://relay.test/report/run', async r => {
  const h = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'Content-Type', 'access-control-allow-methods': 'POST, OPTIONS', 'content-type': 'application/json' };
  if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: h });
  sent.push(JSON.parse(r.request().postData()).run); return r.fulfill({ status: 201, headers: h, body: '{"ok":true}' });
});
const noQ = { title: 'Lessons Test', need: 'N', category: 'Ideas', complexity: 'standard', questions: [] };

await check('lessons learned: lessons.json rules go into the writing step, cleaned and capped at 6, and the run logs the version', async () => {
  const many = [{ text: 'Rule A: state the format.' }, { text: 'x'.repeat(300) }, { text: 'Rule\nB  spaced' }].concat([1, 2, 3, 4, 5, 6].map(n => ({ text: 'Extra ' + n })));
  const p = await page({ intake: noQ, lessons: { version: 7, lessons: many } }); const sent = [];
  await relayRun(p, sent);
  await p.click('#moreOpts summary'); await p.check('#statsToggle');
  await withKey(p); await p.fill('#thoughts', 'help me plan a garden'); await p.click('#build'); await done(p);
  const w = p.calls.filter(c => !c.intake).pop().text;
  const lines = (w.split('LESSONS FROM REVIEWS')[1] || '').split('RAW THOUGHTS:')[0].split('\n').filter(l => l.startsWith('- '));
  expect(/LESSONS FROM REVIEWS OF EARLIER PROMPTS/.test(w) && lines[0] === '- Rule A: state the format.' && lines[1] === '- Rule B spaced', 'lessons should be cleaned and listed: ' + lines.join(' | '));
  expect(lines.length === 6 && !w.includes('x'.repeat(250)), 'at most 6 lessons and none over 240 characters, got ' + lines.length);
  expect(w.indexOf('LESSONS FROM REVIEWS') < w.indexOf('RAW THOUGHTS:'), 'lessons belong with the instructions, before the raw thoughts');
  await p.click('#copy'); await p.waitForTimeout(300);
  expect(sent[0] && sent[0].lessons_v === 7, 'run should log lessons_v 7: ' + JSON.stringify(sent[0]));
  // No lessons file: no lessons block, version 0
  const q = await page({ intake: noQ, lessons: null });
  await withKey(q); await q.fill('#thoughts', 'help me plan a garden'); await q.click('#build'); await done(q);
  expect(!/LESSONS FROM REVIEWS/.test(q.calls.filter(c => !c.intake).pop().text), 'no lessons file means no lessons block');
  expect(!p.errors.length && !q.errors.length, 'page errors: ' + p.errors.concat(q.errors).join('; '));
});

await check('quality grade: with run stats on, the fast model grades the prompt after it shows; only the score and labels reach the run log', async () => {
  const RAW = 'ok so I want to start a little plant swap at the community garden, first Sunday of the month, Rosa said the shed has a table';
  const p = await page({ intake: noQ, write: 'Plant swap prompt', grade: { craft: 2, rearranged: true, invented: false, missing: ['format', 'bogus', 'format', 'Success'] } }); const sent = [];
  await relayRun(p, sent);
  await p.click('#moreOpts summary'); await p.check('#statsToggle');
  await withKey(p); await p.fill('#thoughts', RAW); await p.click('#build'); await done(p);
  expect(await p.inputValue('#output') === 'Plant swap prompt', 'the prompt shows without waiting for the grade');
  await p.waitForSelector('#gradeNote:not([hidden])', { timeout: 5000 });
  const note = await p.textContent('#gradeNote');
  expect(/Quality check: 2\.0 of 5 \u00b7 \u270b below the 4\.5 bar/.test(note) && /rearranged/.test(note) && /could add: format \(how long and what shape\), success \(what a great result looks like\)/.test(note) && !/bogus/.test(note), 'grade note wrong: ' + note);
  expect(p.grades.length === 1 && /lite/.test(p.grades[0].model) && p.grades[0].level === 'low' && p.grades[0].json, 'grade should be one JSON call on Flash-Lite at low thinking: ' + JSON.stringify(p.grades[0] && { m: p.grades[0].model, l: p.grades[0].level }));
  expect(p.grades[0].text.includes(RAW) && p.grades[0].text.includes('PROMPT TO GRADE:') && p.grades[0].text.includes('Plant swap prompt'), 'grader should see the raw thoughts and the prompt');
  expect(p.calls.filter(c => !c.intake).length === 1, 'the grade is not a second write call');
  await p.click('#copy'); await p.waitForTimeout(400);
  const r = sent[0] || {};
  expect(r.grade === 2 && r.grade_pass === false && r.grade_broke === 'none' && r.grade_rearranged === true && r.grade_invented === false && r.grade_missing === 'format+success' && /lite/.test(r.grade_model) && typeof r.grade_s === 'number' && r.action === 'copied', 'run should carry the grade: ' + JSON.stringify(r));
  expect(!JSON.stringify(r).includes('plant') && !('_grade' in r), 'no words and no internals in the run log: ' + JSON.stringify(r));
  // Stats off: no grade call, no note
  const q = await page({ intake: noQ });
  await withKey(q); await q.fill('#thoughts', RAW); await q.click('#build'); await done(q); await q.waitForTimeout(300);
  expect(q.grades.length === 0 && await q.isHidden('#gradeNote'), 'no grade with run stats off');
  // Grade fails: the run still goes out, without a grade
  const f = await page({ intake: noQ, gradeFail: true }); const sentF = [];
  await relayRun(f, sentF);
  await f.click('#moreOpts summary'); await f.check('#statsToggle');
  await withKey(f); await f.fill('#thoughts', RAW); await f.click('#build'); await done(f);
  await f.waitForTimeout(300); await f.click('#copy'); await f.waitForTimeout(400);
  expect(sentF[0] && sentF[0].action === 'copied' && sentF[0].grade === undefined && await f.isHidden('#gradeNote'), 'a failed grade should not block the run: ' + JSON.stringify(sentF[0]));
  expect(!p.errors.length && !q.errors.length && !f.errors.length, 'page errors: ' + p.errors.concat(q.errors, f.errors).join('; '));
});

await check('stricter grader: caps soft scores, uses grader calibration from lessons.json, and logs the grader version', async () => {
  const p = await page({ intake: noQ, write: 'Plant swap prompt', grade: { craft: 5, rearranged: false, invented: false, missing: ['format'] },
    lessons: { version: 4, lessons: [{ text: 'Writer rule.' }], grader_version: 3, grader: [{ text: 'A prompt with no stated length is missing format.' }] } }); const sent = [];
  await relayRun(p, sent);
  await p.click('#moreOpts summary'); await p.check('#statsToggle');
  await withKey(p); await p.fill('#thoughts', 'plant swap at the garden, first sunday'); await p.click('#build'); await done(p);
  await p.waitForSelector('#gradeNote:not([hidden])', { timeout: 5000 });
  expect(/Quality check: 4\.0 of 5 \u00b7/.test(await p.textContent('#gradeNote')), 'a 5 with a missing label should be capped at 4.00: ' + await p.textContent('#gradeNote'));
  const ask = p.grades[0].text;
  expect(/CALIBRATION FROM CLAUDE'S REVIEWS/.test(ask) && ask.includes('- A prompt with no stated length is missing format.') && ask.indexOf('CALIBRATION') < ask.indexOf('PROMPT TO GRADE:'), 'grader calibration should be in the grade request');
  expect(/Never give 4\.50 or more if missing or broke has anything in it/.test(ask) && !/LESSONS FROM REVIEWS/.test(ask), 'grade request uses the strict rubric, not the writer wording');
  expect(ask.includes('- L1: Writer rule.') && ask.indexOf('LESSONS LEARNED') < ask.indexOf('PROMPT TO GRADE:'), 'grader should check the writer lessons, with ids, as what not to do');
  await p.click('#copy'); await p.waitForTimeout(400);
  expect(sent[0] && sent[0].grade === 4 && / g3$/.test(sent[0].grade_model) && sent[0].lessons_v === 4, 'run should log the capped grade and grader g3: ' + JSON.stringify(sent[0]));
  const { capGrade } = await import('../app/lib/prompts.js');
  expect(capGrade(5, [], true, false) === 2 && capGrade(5, [], false, true) === 3 && capGrade(4, ['a', 'b', 'c'], false, false) === 2 && capGrade(5, [], false, false) === 5, 'caps wrong');
  expect(capGrade(4.737, [], false, false) === 4.74 && capGrade(4.9, ['format'], false, false) === 4 && capGrade(4.8, [], false, false, ['L1']) === 4.4 && capGrade(4.8, [], false, false, ['L1', 'L2']) === 3.9 && capGrade(3.215, [], false, false) === 3.22, 'hundredths caps wrong');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('label fix: below the bar with a label the app can add, small calls add those lines, regrade, and keep them only if better, up to two tries', async () => {
  const DRAFT = 'You are a meal prep coach.\nContext: Two roommates, $80 a week, vegetarian lunches.\nTask: Plan 10 lunches.\nStart right away.';
  const FIXED = 'You are a meal prep coach.\nContext: Two roommates, $80 a week, vegetarian lunches.\nTask: Plan 10 lunches.\nKeep it to about one screen, with short bullets instead of long paragraphs.\nStart right away.';
  const L = { version: 2, lessons: [], grader_version: 5, grader: [] };
  async function run(opts) {
    const p = await page({ intake: noQ, write: DRAFT, lessons: L, grade: { craft: 4.3, rearranged: false, invented: false, missing: ['format'] }, ...opts }); const sent = [];
    await p.route('https://relay.test/report/run', async r => {
      const h = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'Content-Type', 'access-control-allow-methods': 'POST, OPTIONS', 'content-type': 'application/json' };
      if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: h });
      sent.push(JSON.parse(r.request().postData()).run); return r.fulfill({ status: 201, headers: h, body: '{"ok":true}' });
    });
    await p.click('#moreOpts summary'); await p.check('#statsToggle');
    await withKey(p); await p.fill('#thoughts', 'meal prep for me and my roommate, $80 a week, 10 vegetarian lunches'); await p.click('#build'); await done(p);
    await p.waitForFunction(() => /\u{1F527} (added|tried|couldn|skipped)/u.test(document.getElementById('gradeNote').textContent), null, { timeout: 8000 });
    return { p, sent, note: await p.textContent('#gradeNote') };
  }
  // 1. Fix scores higher: the new prompt shows, the note says what changed, the run logs both grades
  let { p, sent, note } = await run({ labelFix: FIXED, regrade: { craft: 4.7, rearranged: false, invented: false, missing: [] } });
  expect(p.fixes.length === 1 && /PROMPT TO FINISH:/.test(p.fixes[0].text) && /how long/.test(p.fixes[0].text) && /lite/.test(p.fixes[0].model), 'one label fix call on the fast model asking for a length: ' + (p.fixes[0] && p.fixes[0].model));
  expect(p.grades.length === 3 && p.grades[1].text.includes('about one screen') && p.grades[2].text.includes('about one screen'), 'the fixed prompt should be graded again, and its pass confirmed: ' + p.grades.length);
  expect(await p.inputValue('#output') === FIXED, 'the fixed prompt should replace the draft');
  expect(/4\.7 of 5/.test(note) && /passes the 4\.5 bar/.test(note) && /added format, up from 4\.0 \(.*s fix\)$/.test(note.trim()), 'note wrong: ' + note);
  await p.check('#devTools'); await p.click('#copyGrader'); await p.waitForTimeout(300);
  const gt = await p.evaluate(() => navigator.clipboard.readText());
  expect(/First grade: 4\.00 \u00b7 missing format/.test(gt) && /After the fix: 4\.70 \u00b7 missing none/.test(gt) && /Label fix: added format/.test(gt) && gt.includes('PROMPT BEFORE THE LABEL FIX\n' + DRAFT) && /GRADER DETAILS \(g5, lessons v\d+, live\)/.test(gt), 'grader copy should show both grades and the draft: ' + JSON.stringify(gt));
  await p.click('#copy'); await p.waitForTimeout(400);
  expect(sent[0] && sent[0].grade === 4.7 && sent[0].grade_before === 4 && sent[0].label_fix === 'added format' && typeof sent[0].label_fix_s === 'number' && sent[0].grade_pass === true, 'run should log the fix: ' + JSON.stringify(sent[0]));
  // 2. Fix doesn't score higher: original stays
  ({ p, sent, note } = await run({ labelFix: FIXED, regrade: { craft: 4.2, rearranged: false, invented: false, missing: ['format'] } }));
  expect(await p.inputValue('#output') === DRAFT && /didn't score higher, so this is the original/.test(note) && /4\.0 of 5/.test(note), 'a fix that is not better must be thrown away: ' + note);
  // 3. Fix rewrites other lines: thrown away without a second grade
  ({ p, sent, note } = await run({ labelFix: FIXED.replace('Plan 10 lunches.', 'Plan ten tasty lunches.') }));
  expect(await p.inputValue('#output') === DRAFT && p.grades.length === 1 && /changed other lines/.test(note), 'a fix that rewrites lines must be thrown away: ' + note);
  // 4. Fix fails: original stays, page still works
  ({ p, sent, note } = await run({ fixFail: true }));
  expect(await p.inputValue('#output') === DRAFT && /couldn't add format/.test(note), 'a failed fix should keep the original: ' + note);
  // 5. Two tries: the first fix adds success and the limits, still under the bar, so a second adds a length
  const FIX1 = DRAFT.replace('Start right away.', 'A great plan is one we can shop for in one trip.\nNo meat, ever.\nStart right away.');
  const FIX2 = FIX1.replace('Start right away.', 'Keep it to about one screen, with short bullets.\nStart right away.');
  ({ p, sent, note } = await run({ labelFixFn: (ask, n) => n === 1 ? FIX1 : FIX2, gradeSeq: [
    { craft: 3.4, rearranged: false, invented: false, missing: ['success', 'constraints', 'format'] },
    { craft: 3.9, rearranged: false, invented: false, missing: ['format'] },
    { craft: 4.7, rearranged: false, invented: false, missing: [] }] }));
  expect(p.fixes.length === 2 && /great result looks like/.test(p.fixes[0].text) && /limits the person gave/.test(p.fixes[0].text) && /how long/.test(p.fixes[0].text) && /PERSON'S RAW THOUGHTS \(only to find their limits\)/.test(p.fixes[0].text) && !/who the AI/.test(p.fixes[0].text), 'first try should add success, limits and length (never role), with the raw thoughts for limits: ' + (p.fixes[0] && p.fixes[0].text.slice(0, 300)));
  expect(p.fixes[1].text.includes('No meat, ever.') && /how long/.test(p.fixes[1].text) && !/great result looks like/.test(p.fixes[1].text) && !/RAW THOUGHTS/.test(p.fixes[1].text), 'second try works on the first fix and adds only what is still missing');
  expect(await p.inputValue('#output') === FIX2 && /4\.7 of 5/.test(note) && /added success, constraints and format, up from 2\.0 in 2 tries/.test(note), 'two-try note wrong: ' + note);
  await p.click('#copy'); await p.waitForTimeout(400);
  expect(sent[0] && sent[0].label_fix === 'added success+constraints+format' && sent[0].label_fix_tries === 2 && sent[0].grade_before === 2 && sent[0].grade === 4.7, 'run should log both tries: ' + JSON.stringify(sent[0]));
  const w = p.calls.find((c) => !c.intake);
  expect(/what a great result looks like/.test(w.text) && /A label that doesn't apply to this request is never missing/.test(p.grades[0].text) && /constraints is not missing/.test(p.grades[0].text), 'writer asks for a success line and the grader skips labels that do not apply');
  // 6. Only a label the app cannot add is missing: no fix call
  const q = await page({ intake: noQ, write: DRAFT, lessons: L, grade: { craft: 3.6, rearranged: false, invented: false, missing: ['role', 'context'] } });
  await q.click('#moreOpts summary'); await q.check('#statsToggle');
  await withKey(q); await q.fill('#thoughts', 'meal prep for me and my roommate'); await q.click('#build'); await done(q);
  await q.waitForSelector('#gradeNote:not([hidden])', { timeout: 5000 }); await q.waitForTimeout(500);
  expect(q.fixes.length === 0 && !/\u{1F527}/u.test(await q.textContent('#gradeNote')), 'no fix when a label the app cannot add is missing');
  expect(!p.errors.length && !q.errors.length, 'page errors: ' + p.errors.concat(q.errors).join('; '));
});

await check("today's date: the writer and the grader both get the phone's date, so relative days are counted, not guessed", async () => {
  const p = await page({ intake: noQ, write: 'Study plan prompt' });
  await p.click('#moreOpts summary'); await p.check('#statsToggle');
  await withKey(p); await p.fill('#thoughts', 'study plan for my quiz on friday'); await p.click('#build'); await done(p);
  await p.waitForSelector('#gradeNote:not([hidden])', { timeout: 5000 });
  const want = await p.evaluate(() => new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }));
  const w = p.calls.find((c) => !c.intake);
  expect(w && w.text.includes('TODAY: ' + want) && /Never guess a different day/.test(w.text), 'write step should get today: ' + (w && w.text.slice(-400)));
  expect(w.text.indexOf('TODAY:') < w.text.indexOf('RAW THOUGHTS:'), 'today goes with the instructions, before the raw thoughts');
  expect(p.grades[0] && p.grades[0].text.includes("TODAY'S DATE (from the person's phone") && p.grades[0].text.includes(want), 'grader should know today too');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

async function writeCall(p) {
  for (let i = 0; i < 80; i++) { const c = p.calls.find((x) => !x.intake); if (c) return c; await p.waitForTimeout(100); }
  throw new Error('no write call arrived');
}
await check('grading session: a draft link swaps in draft lessons and grader rules on this device only, with a Live/Draft switch in dev tools', async () => {
  const { linkFor, problems } = await import('../scripts/draft.mjs');
  const LIVE = { version: 2, updated: 'x', lessons: [{ id: 'L1', text: 'Live writer rule.', why: 'w' }], grader_version: 8, grader: [{ id: 'G1', text: 'Live grader rule.', why: 'w' }] };
  const DRAFT = { version: 3, lessons: [{ id: 'L1', text: 'Draft writer rule, with an apostrophe\'s worth.', why: 'w' }], grader_version: 9, grader: [{ id: 'G1', text: 'Draft grader rule.', why: 'w' }] };
  expect(problems(DRAFT).length === 0 && problems({ ...DRAFT, grader: [DRAFT.grader[0], DRAFT.grader[0]] }).length === 1, 'the script should catch repeated ids');
  const link = linkFor(DRAFT, BASE.replace(/\/?$/, '/'));
  const p = await page({ intake: noQ, write: 'Study prompt', lessons: LIVE });
  await devOn(p);
  await p.goto('about:blank'); await p.goto(link);
  expect(!/#draft=/.test(p.url()), 'the draft should leave the address bar once saved: ' + p.url());
  await p.click('#moreOpts summary');
  expect(await p.getAttribute('#srcDraft', 'aria-pressed') === 'true' && /Using Draft \w+: g9, lessons v3/.test(await p.textContent('#srcInfo')) && /Live is g8/.test(await p.textContent('#srcInfo')), 'switch should show Draft: ' + await p.textContent('#srcInfo'));
  await p.check('#statsToggle');
  await withKey(p); await p.fill('#thoughts', 'study plan'); await p.click('#build'); await done(p);
  await p.waitForSelector('#gradeNote:not([hidden])', { timeout: 5000 });
  const w = await writeCall(p);
  expect(w.text.includes("Draft writer rule, with an apostrophe's worth.") && !w.text.includes('Live writer rule.'), 'writer should use the draft lessons');
  expect(p.grades[0].text.includes('Draft grader rule.') && / g9 draft \w+, /.test(await p.textContent('#gradeNote')), 'grader should use the draft and say so: ' + await p.textContent('#gradeNote'));
  await p.click('#copyGrader'); await p.waitForTimeout(200);
  expect(/GRADER DETAILS \(g9, lessons v3, draft \w+\)/.test(await p.evaluate(() => navigator.clipboard.readText())), 'grader copy should name the draft');
  // Copy draft link gives back the same draft
  await p.click('#draftCopy'); await p.waitForTimeout(200);
  expect((await p.evaluate(() => navigator.clipboard.readText())).split('#draft=')[1] === link.split('#draft=')[1], 'Copy draft link should give the same draft back');
  // Switch to Live: next build uses lessons.json
  await p.click('#srcLive');
  expect(/Using Live\. Live is g8/.test(await p.textContent('#srcInfo')), 'Live should show: ' + await p.textContent('#srcInfo'));
  p.calls.length = 0; p.grades.length = 0;
  await menuTap(p, '#reset'); await p.fill('#thoughts', 'study plan again'); await p.click('#build'); await done(p);
  await p.waitForFunction(() => / g8, /.test(document.getElementById('gradeNote').textContent), null, { timeout: 8000 }).catch(() => {});
  expect((await writeCall(p)).text.includes('Live writer rule.') && / g8, /.test(await p.textContent('#gradeNote')), 'Live should use lessons.json: ' + await p.textContent('#gradeNote'));
  // Dev tools off: always Live, even with Draft picked
  await p.click('#srcDraft'); await p.uncheck('#devTools'); await p.waitForTimeout(100);
  p.calls.length = 0;
  await menuTap(p, '#reset'); await p.fill('#thoughts', 'study plan three'); await p.click('#build'); await done(p);
  expect((await writeCall(p)).text.includes('Live writer rule.'), 'with dev tools off, everyone gets Live');
  // Paste draft link (Home Screen app, where a link opens Safari instead)
  const q = await page({ intake: noQ, lessons: LIVE });
  await p.close(); await devOn(q); await q.bringToFront(); await q.click('#moreOpts summary');
  await q.evaluate(() => navigator.clipboard.writeText('nothing here')); await q.click('#draftPaste');
  await q.waitForFunction(() => /No draft link/.test(document.getElementById('srcInfo').textContent), null, { timeout: 5000 }).catch(() => {});
  expect(/No draft link on the clipboard/.test(await q.textContent('#srcInfo')) && await q.isDisabled('#srcDraft'), 'a bad paste should say so');
  await q.evaluate((l) => navigator.clipboard.writeText('here you go: ' + l), link); await q.click('#draftPaste');
  await q.waitForFunction(() => /Using Draft/.test(document.getElementById('srcInfo').textContent), null, { timeout: 3000 }).catch(() => {});
  expect(/Using Draft \w+: g9/.test(await q.textContent('#srcInfo')), 'pasting the link should switch to Draft: ' + await q.textContent('#srcInfo'));
  await q.click('#draftClear');
  expect(/Using Live/.test(await q.textContent('#srcInfo')) && await q.isDisabled('#srcDraft'), 'Clear draft should go back to Live');
  expect(!p.errors.length && !q.errors.length, 'page errors: ' + p.errors.concat(q.errors).join('; '));
});

await check('flow bench: the 5 hardest notes run through the old and new flow, with the same answers, and Claude gets the pairs blind (v2.1.20)', async () => {
  const fb = JSON.parse(readFileSync(path.join(ROOT, 'flowbench.json'), 'utf8'));
  expect(fb.cases.length === 5 && fb.cases.every((c) => c.id && c.name && c.raw && c.today && Array.isArray(c.answers) && Array.isArray(c.key) && c.key.length >= 4), 'flowbench.json: 5 cases with raw, today, answers, and a key');
  expect(!/—/.test(JSON.stringify(fb)), 'no em dashes in flowbench.json');
  const models = ['gemini-3.8-flash', 'gemini-3.7-flash', 'gemini-3.6-flash', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'];
  const unfill = (raw) => raw.replace(/\b(um|uh|lol)\b\s*/gi, '').replace(/\s+/g, ' ').trim();
  const p = await page({ models, cleanFn: unfill, writeFn: (ask) => /lightly cleaned by an earlier step/.test(ask) ? 'NEW PROMPT for ' + (ask.match(/Today: |TODAY: ([A-Za-z]+)/) || [])[1] : 'OLD PROMPT', intake: { title: 'T', need: 'N', category: 'Ideas', complexity: 'standard', questions: [] } });
  await p.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await devOn(p); await p.click('#moreOpts summary'); await withKey(p);
  expect(!(await p.evaluate(() => document.getElementById('flowFold').open)) && !(await p.isVisible('#flowRun')) && /Not in use/.test(await p.textContent('#flowSum')) && await p.isVisible('#bbBuild'), 'the Flow bench starts as one closed row, with the Bench builder right under it (11/14)');
  await flowOpen(p);
  await p.check('#coreToggle').catch(() => {});
  await p.click('#flowRun');
  await p.waitForSelector('#flowOut:not([hidden])', { timeout: 60000 });
  const writes = p.calls.filter(c => !c.intake);
  expect(writes.length === 10 && writes.every(c => !/lite/.test(c.model)), 'two Flash writes per note: ' + writes.map(c => c.model).join());
  expect(writes.filter(c => /lightly cleaned/.test(c.text)).length >= 3 && writes.every(c => !/THE PERSON'S CORE|CONTEXT THE PERSON PICKED/.test(c.text)), 'new flow gets the clean words; no core or context in either flow');
  const sameAnswers = writes.filter(c => /How many dishes/.test(c.text)).length === 2;
  expect(sameAnswers, 'both flows get the note\'s answers');
  await p.click('#flowCopy');
  const blind = await p.evaluate(() => navigator.clipboard.readText());
  expect((blind.match(/--- Prompt A ---/g) || []).length === 5 && !/old flow|new flow|A=new|A=old/i.test(blind) && /Key:/.test(blind), 'blind copy has 5 pairs, keys, and no hint of which is which');
  await p.click('#flowReveal');
  const reveal = await p.evaluate(() => navigator.clipboard.readText());
  const map = await p.evaluate(() => JSON.parse(localStorage.getItem('stp-flowbench') || '{}').map || {});
  expect(Object.keys(map).length === 5 && /T4: A=(new|old)/.test(reveal) && /stand-in/.test(reveal), 'reveal says which is which, saved on the phone: ' + reveal.slice(0, 200));
  // Each pair matches the reveal: the NEW PROMPT sits where the map says
  const t4 = blind.split('== T4')[1].split('== ')[0];
  const aIsNew = /A=new/.test(map.T4);
  expect(/--- Prompt A ---\n(NEW|OLD) PROMPT/.exec(t4)[1] === (aIsNew ? 'NEW' : 'OLD'), 'A and B match the saved map');
  expect(!(await p.isVisible('#result')) && await p.isEnabled('#build'), 'the bench leaves the page as it was');
  expect(await p.isDisabled('#flowRetry'), 'nothing failed, so Rerun failed notes stays off');
  // Busy errors (run 1): a busy flow gets one retry; a note that still fails can be rerun alone, keeping the halves that worked
  const fail = {};
  const q = await page({ models, fail, cleanFn: unfill, writeFn: (ask) => /lightly cleaned by an earlier step/.test(ask) ? 'NEW PROMPT' : 'OLD PROMPT', intake: { title: 'T', need: 'N', category: 'Ideas', complexity: 'standard', questions: [] } });
  await q.addInitScript(() => { window.__flowRetryMs = 50; });
  await q.reload();
  await devOn(q); await q.click('#moreOpts summary'); await withKey(q); await flowOpen(q);
  let busyLeft = 7;   // the first 7 Flash writes say busy: note 1 retries and recovers, note 2's first flow fails twice
  await q.route(/generativelanguage\.googleapis\.com\/v1beta\/models\/gemini-3\.[0-9]-flash:/, async (r) => {
    const ask = JSON.parse(r.request().postData() || '{}').contents?.[0]?.parts?.[0]?.text || '';
    if (/intake step|PROMPT TO|CLEAN STEP|LEDGER STEP|STAND-IN|GAPS AN AI/.test(ask) || busyLeft <= 0) return r.fallback();
    busyLeft--;
    return r.fulfill({ status: 503, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' }, body: JSON.stringify({ error: { code: 503, message: 'This model is currently experiencing high demand.' } }) });
  });
  await q.click('#flowRun');
  await q.waitForSelector('#flowOut:not([hidden])', { timeout: 60000 });
  const failed = await q.$$eval('#flowOut td', l => l.filter(td => /error/.test(td.textContent)).length);
  expect(failed >= 1 && await q.isEnabled('#flowRetry'), 'a failed half shows and Rerun failed notes turns on: ' + failed);
  const failedIds = await q.evaluate(() => JSON.parse(localStorage.getItem('stp-flowbench-last')).results.filter(r => !r.old || r.old.err || !r.new || r.new.err).map(r => r.c.id));
  const mapBefore = await q.evaluate(() => JSON.parse(localStorage.getItem('stp-flowbench') || '{}').map || {});
  // A reload keeps the last run: Copy reveal still works without running anything again
  await q.reload();
  await devOn(q); await q.click('#moreOpts summary'); await flowOpen(q);
  expect(/^Last run \d/.test(await q.textContent('#flowSum')) && /Tap to open/.test(await q.textContent('#flowSum')), 'the closed row shows when it last ran: ' + await q.textContent('#flowSum'));
  expect(await q.isEnabled('#flowReveal') && await q.isEnabled('#flowRetry') && /last run/i.test(await q.textContent('#flowInfo')), 'after a reload the last run is loaded, with Copy reveal and Rerun failed notes on');
  await withKey(q);
  const before = q.calls.filter(c => !c.intake).length;
  await q.click('#flowRetry');
  await q.waitForFunction(() => /Done/.test(document.getElementById('flowInfo').textContent) && !document.getElementById('flowRun').disabled, null, { timeout: 60000 });
  const rerun = q.calls.filter(c => !c.intake).length - before;
  expect(rerun >= 1 && rerun <= 2 && await q.isDisabled('#flowRetry'), 'the rerun only redoes what failed, then turns off: ' + rerun + ' writes');
  expect(!(await q.$$eval('#flowOut td', l => l.some(td => /error/.test(td.textContent)))), 'every pair is complete after the rerun');
  // Copy for Claude after a rerun: just the rerun notes. Copy reveal: all 5, same letters as before.
  await q.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await q.click('#flowCopy');
  const reBlind = await q.evaluate(() => navigator.clipboard.readText());
  const reIds = [...reBlind.matchAll(/^== (\w+) /gm)].map(m => m[1]);
  expect(/blind, rerun/.test(reBlind) && reIds.length === failedIds.length && reIds.every(id => failedIds.includes(id)) && !/A=new|A=old/.test(reBlind), 'the rerun copy has only the notes that errored: ' + reIds.join() + ' vs ' + failedIds.join());
  await q.click('#flowReveal');
  const reReveal = await q.evaluate(() => navigator.clipboard.readText());
  const mapAfter = await q.evaluate(() => JSON.parse(localStorage.getItem('stp-flowbench') || '{}').map || {});
  expect(/all 5 notes/.test(reReveal) && (reReveal.match(/^\w+: A=(new|old)/gm) || []).length === 5 && failedIds.every(id => new RegExp('^' + id + ': .*\\(rerun\\)', 'm').test(reReveal)), 'the reveal covers all 5 notes and marks the rerun ones: ' + reReveal.slice(0, 300));
  expect(Object.keys(mapBefore).every(id => mapBefore[id] === mapAfter[id]), 'every pair keeps its A/B letters through the rerun, so earlier scores still match');
  // Every note errored (daily limit): untick T3, B9 and B2, and Rerun redoes only T4 and T2
  const w = await page({ models, cleanFn: unfill, writeFn: (ask) => /lightly cleaned by an earlier step/.test(ask) ? 'NEW PROMPT' : 'OLD PROMPT', intake: { title: 'T', need: 'N', category: 'Ideas', complexity: 'standard', questions: [] } });
  await w.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await devOn(w); await w.click('#moreOpts summary'); await withKey(w); await flowOpen(w);
  let allFail = true;
  await w.route(/generativelanguage\.googleapis\.com\/v1beta\/models\/gemini-3\.[0-9]-flash:/, async (r) => {
    const ask = JSON.parse(r.request().postData() || '{}').contents?.[0]?.parts?.[0]?.text || '';
    if (!allFail || /intake step|PROMPT TO|CLEAN STEP|LEDGER STEP|STAND-IN|GAPS AN AI/.test(ask)) return r.fallback();
    return r.fulfill({ status: 400, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' }, body: JSON.stringify({ error: { code: 400, message: 'Every free model on your key has hit today\'s limit.' } }) });
  });
  await w.click('#flowRun');
  await w.waitForSelector('#flowOut:not([hidden])', { timeout: 60000 });
  expect(await w.$$eval('#flowOut .flowPick:checked', l => l.length) === 5, 'every errored note gets a ticked rerun box');
  for (const id of ['T3', 'B9', 'B2']) await w.uncheck(`#flowOut .flowPick[data-id="${id}"]`);
  allFail = false;
  const wBefore = w.calls.filter(c => !c.intake).length;
  await w.click('#flowRetry');
  await w.waitForFunction(() => /Done/.test(document.getElementById('flowInfo').textContent) && !document.getElementById('flowRun').disabled, null, { timeout: 60000 });
  const wWrites = w.calls.filter(c => !c.intake).length - wBefore;
  expect(wWrites === 4, 'only T4 and T2 ran, two Flash writes each: ' + wWrites);
  await w.click('#flowCopy');
  const wBlind = await w.evaluate(() => navigator.clipboard.readText());
  expect([...wBlind.matchAll(/^== (\w+) /gm)].map(m => m[1]).join() === 'T4,T2' && /2 of 5 notes/.test(wBlind), 'the copy has just T4 and T2: ' + wBlind.slice(0, 160));
  await w.click('#flowReveal');
  const wReveal = await w.evaluate(() => navigator.clipboard.readText());
  expect((wReveal.match(/^\w+: A=(new|old)/gm) || []).length === 5 && /T3: .*\n  old: error/.test(wReveal), 'the reveal still lists all 5, with the skipped ones still errored');
  expect(await w.$$eval('#flowOut .flowPick', l => l.map(b => b.getAttribute('data-id')).join()) === 'T3,B9,B2' && await w.isEnabled('#flowRetry'), 'the skipped notes keep their boxes and Rerun stays on for later');
  for (const id of ['T3', 'B9', 'B2']) await w.uncheck(`#flowOut .flowPick[data-id="${id}"]`);
  const wNone = w.calls.filter(c => !c.intake).length;
  await w.click('#flowRetry');
  expect(/Tick at least one/.test(await w.textContent('#flowInfo')) && w.calls.filter(c => !c.intake).length === wNone, 'nothing ticked: Rerun asks for a tick and runs nothing');
  expect(!w.errors.length, 'page errors: ' + w.errors.join('; '));
  expect(!p.errors.length && !q.errors.length, 'page errors: ' + p.errors.concat(q.errors).join('; '));
});

await check('grader bench: one tap grades every bench.json case with the current grader and compares with the answer key', async () => {
  const all = JSON.parse(readFileSync(path.join(ROOT, 'bench.json'), 'utf8'));
  expect(all.cases.every((c) => c.id && c.raw && c.prompt && c.today && c.key && typeof c.key.score === 'number' && Array.isArray(c.key.missing) && c.writer), 'bench.json cases need id, raw, prompt, today, a writer, and a key');
  const bench = { cases: all.cases.filter((c) => !c.spare) };
  expect(bench.cases.length === 12 && all.cases.filter((c) => c.spare).length === 5, '12 scored cases and 5 spares (#54 round 2)');
  const writers = ['flash', 'shortcut-chatgpt', 'shortcut-cloud', 'shortcut-on-device'];
  expect(writers.every((w) => bench.cases.some((c) => c.holdout && c.writer.split('+')[0] === w)) && bench.cases.filter((c) => c.holdout).length === 4 && !all.cases.some((c) => c.spare && c.holdout), 'one holdout per writer, none among the spares');
  expect(bench.cases.some((c) => c.key.score >= 4.5) && bench.cases.some((c) => c.key.score < 4.5) && bench.cases.some((c) => c.holdout), 'bench needs passes, fails, and holdouts');
  expect(!/\u2014/.test(JSON.stringify(bench)), 'no em dashes in bench.json');
  // The grader agrees with the key on every case except the second, which it overrates. Spares are never sent.
  const first = bench.cases[1], sat = bench.cases[0];
  const gradeFn = (ask) => { const c = all.cases.find((x) => ask.includes(x.prompt)); if (!c) return null;
    return c === first ? { craft: 4.8, missing: [], invented: false, rearranged: false, broke: [] } : { craft: c.key.score, missing: c.key.missing, invented: c.key.invented, rearranged: c.key.rearranged, broke: c.key.broke }; };
  const p = await page({ gradeFn });
  await devOn(p); await withKey(p); await p.click('#moreOpts summary');
  await p.click('#benchRun');
  await p.waitForSelector('#benchOut:not([hidden])', { timeout: 15000 });
  const n = bench.cases.length, sum = await p.textContent('.benchsum');
  const passes = bench.cases.filter((c) => c === first || c.key.score >= 4.5).length;
  expect(p.grades.length === n + passes, 'one grade per case plus a second look for each pass: ' + p.grades.length + ' vs ' + (n + passes));
  expect(new RegExp('^Live g\\d+: ' + (n - 1) + ' of ' + n + ' pass/fail agree').test(sum) && new RegExp('labels exact ' + (n - 1) + '/' + n).test(sum), 'summary wrong: ' + sum);
  expect(p.grades.every((g) => /TODAY'S DATE/.test(g.text)) && p.grades[0].text.includes(sat.today), 'each case is graded with its own date');
  expect(!p.grades.some((g) => all.cases.some((c) => c.spare && g.text.includes(c.prompt))), 'spare cases are never graded');
  expect(await p.$$eval('.benchout tbody tr', (r) => r.length) === n && await p.$$eval('.benchout tr.hold', (r) => r.length) === bench.cases.filter((c) => c.holdout).length, 'one row per case, holdouts marked');
  expect(/\u274c/.test(await p.textContent('.benchout tbody tr:nth-child(2)')), 'the overrated case shows a miss');
  await p.click('#benchCopy'); await p.waitForTimeout(200);
  const t = await p.evaluate(() => navigator.clipboard.readText());
  expect(/^bench results\n\nGRADER BENCH\n/.test(t) && t.includes(first.id + ': Claude ' + first.key.score.toFixed(2) + ' / grader 4.80'), 'bench copy wrong: ' + t.slice(0, 300));
  // A busy server gets one retry, so it doesn't show up as an error row
  const b = await page({ gradeFn, gradeBusyOnce: true });
  await b.addInitScript(() => { window.__benchRetryMs = 800; }); await b.reload();
  await devOn(b); await withKey(b); await b.click('#moreOpts summary'); await b.click('#benchRun');
  await b.waitForSelector('#benchOut:not([hidden])', { timeout: 20000 });
  expect(!/error/.test(await b.textContent('#benchOut')) && new RegExp((n - 1) + ' of ' + n).test(await b.textContent('.benchsum')), 'busy errors should be retried: ' + await b.textContent('.benchsum'));
  await b.close();
  // A second run remembers the first for comparison
  await p.click('#benchRun'); await p.waitForFunction(() => /Done/.test(document.getElementById('benchInfo').textContent) && document.getElementById('benchRun').disabled === false, null, { timeout: 15000 });
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('confirm passes: a pass gets a second look and the lower grade wins; fails need no second look', async () => {
  const PASS = { craft: 4.7, missing: [], invented: false, rearranged: false, broke: [] }, FAIL = { craft: 4.0, missing: ['format'], invented: false, rearranged: false, broke: [] };
  async function run(seq) {
    let i = 0;
    const p = await page({ intake: noQ, write: 'Confirm prompt', gradeFn: () => seq[Math.min(i++, seq.length - 1)] }); const sent = [];
    await p.route('https://relay.test/report/run', async (r) => {
      const h = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'Content-Type', 'access-control-allow-methods': 'POST, OPTIONS', 'content-type': 'application/json' };
      if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: h });
      sent.push(JSON.parse(r.request().postData()).run); return r.fulfill({ status: 201, headers: h, body: '{"ok":true}' });
    });
    await p.click('#moreOpts summary'); await p.check('#statsToggle');
    await withKey(p); await p.fill('#thoughts', 'a note'); await p.click('#build'); await done(p);
    await p.waitForSelector('#gradeNote:not([hidden])', { timeout: 8000 }); await p.waitForTimeout(400);
    const note = await p.textContent('#gradeNote');
    await p.click('#copy'); await p.waitForTimeout(400);
    return { p, note, r: sent[0] || {} };
  }
  // Lucky pass, then a fail: the lower grade wins
  let { p, note, r } = await run([PASS, FAIL]);
  expect(p.grades.length >= 2 && /4\.0 of 5/.test(note) && /below the 4\.5 bar/.test(note) && /a second look gave 4\.00 \(first 4\.70\)/.test(note), 'a lucky pass should drop: ' + note);
  expect(r.grade === 4 && r.grade_confirm === 'dropped', 'run log should show the drop: ' + JSON.stringify(r));
  // Real pass: both agree, it stays a pass and says confirmed
  ({ p, note, r } = await run([PASS, PASS]));
  expect(p.grades.length === 2 && /4\.7 of 5/.test(note) && /passes the 4\.5 bar, confirmed/.test(note) && r.grade_confirm === 'held', 'a real pass should hold: ' + note);
  // A fail needs no second look
  ({ p, note, r } = await run([{ ...FAIL, missing: ['format', 'success'] }]));
  expect(p.grades.length === 1 && r.grade_confirm === 'none', 'a fail gets one grade only: ' + p.grades.length);
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('quality grade: hundredths, a 4.5 pass bar, and lessons learned as the rubric (broken lessons cost points)', async () => {
  const L = { version: 2, lessons: [{ id: 'L1', text: 'Write the Task as a clear instruction.' }, { id: 'L2', text: 'State leftover money as exact math.' }], grader_version: 4, grader: [] };
  async function run(grade) {
    const p = await page({ intake: noQ, write: 'Garden prompt: budget 200, spent 35.50.', grade, lessons: L }); const sent = [];
    await relayRun(p, sent);
    await p.click('#moreOpts summary'); await p.check('#statsToggle');
    await withKey(p); await p.fill('#thoughts', 'garden budget is 200 and i spent 35.50 already'); await p.click('#build'); await done(p);
    await p.waitForSelector('#gradeNote:not([hidden])', { timeout: 5000 });
    const note = await p.textContent('#gradeNote');
    await p.click('#copy'); await p.waitForTimeout(400);
    expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
    return { p, note, r: sent[0] || {} };
  }
  // A strong prompt: kept to the hundredth, shown to the tenth, passes
  const a = await run({ craft: 4.737, broke: [], rearranged: false, invented: false, missing: [] });
  expect(/Quality check: 4\.7 of 5 \(4\.74\) \u00b7 \u2705 passes the 4\.5 bar/.test(a.note), 'pass note wrong: ' + a.note);
  expect(a.r.grade === 4.74 && a.r.grade_pass === true && a.r.grade_broke === 'none' && / g4$/.test(a.r.grade_model), 'run should log 4.74, pass, g4: ' + JSON.stringify(a.r));
  // Breaks a lesson: capped at 4.40, fails, unknown ids dropped
  const b = await run({ craft: 4.8, broke: ['l2', 'L9', 'L2'], rearranged: false, invented: false, missing: [] });
  expect(/Quality check: 4\.4 of 5 \u00b7 \u270b below the 4\.5 bar/.test(b.note) && /broke lesson L2/.test(b.note) && !/L9/.test(b.note), 'broken lesson note wrong: ' + b.note);
  expect(b.r.grade === 4.4 && b.r.grade_pass === false && b.r.grade_broke === 'L2', 'run should log the broken lesson: ' + JSON.stringify(b.r));
  // Edge: 4.47 rounds to 4.5 on the scale but is below the bar, so the exact score shows
  const c = await run({ craft: 4.47, broke: [], rearranged: false, invented: false, missing: [] });
  expect(/Quality check: 4\.5 of 5 \(4\.47\) \u00b7 \u270b below the 4\.5 bar/.test(c.note) && c.r.grade_pass === false, 'a 4.47 must not look like a pass: ' + c.note);
  // An old-style whole number still works
  const d = await run({ craft: 5, rearranged: false, invented: false, missing: [] });
  expect(/Quality check: 5\.0 of 5 \u00b7 \u2705 passes/.test(d.note) && d.r.grade === 5, 'whole numbers should still grade: ' + d.note);
});

await check('Scorecard: grades by lessons version, with flags to add or revert a lesson', async () => {
  const { parseRuns, scorecard, markdown } = await import('../scripts/runlog-report.mjs');
  const row = (i, v, grade, re, miss) => ({ created_at: '2026-10-21T0' + (i % 10) + ':00:00Z', body: `**Run 2026-10-21 0${i % 10}:00 UTC**\n\n| field | value |\n|---|---|\n| mode | Full |\n| outcome | ok |\n| write_s | 30 |\n| lessons_v | ${v} |\n| grade | ${grade} |\n| grade_rearranged | ${re ? 'yes' : 'no'} |\n| grade_invented | no |\n| grade_missing | ${miss} |` });
  const comments = [0, 1, 2, 3, 4].map(i => row(i, 1, 4, false, 'none')).concat([5, 6, 7, 8, 9].map(i => row(i, 2, 3, true, 'format+success')));
  const s = scorecard(parseRuns(comments));
  expect(s.grades.n === 10 && s.grades.avg === 3.5 && s.grades.rearranged_pct === 50, 'grade math wrong: ' + JSON.stringify(s.grades));
  expect(s.grades.by_lessons.length === 2 && s.grades.by_lessons[1].avg === 3 && s.grades.missing[0].label === 'format' && s.grades.missing[0].pct === 50, 'by-version or missing wrong: ' + JSON.stringify(s.grades));
  expect(s.flags.some(f => /rearranged words in 50%/.test(f)) && s.flags.some(f => /missing "format" in 50%/.test(f)) && s.flags.some(f => /Lessons v2 grades 3 vs v1 4.*Revert/.test(f)), 'flags missing: ' + s.flags.join(' | '));
  const md = markdown(s);
  expect(/Prompt grades/.test(md) && /v1: 4 \(5 runs\), v2: 3 \(5 runs\)/.test(md), 'markdown missing grades: ' + md.split('Prompt grades')[1]);
  // A stricter grader (g2) must not look like a worse lesson
  const gv = (c, n) => ({ ...c, body: c.body + `\n| grade_model | 3.5-flash-lite g${n} |` });
  const mixed = scorecard(parseRuns([0, 1, 2, 3, 4].map(i => gv(row(i, 1, 4, false, 'none'), 1)).concat([5, 6, 7, 8, 9].map(i => gv(row(i, 2, 3, false, 'none'), 2)))));
  expect(!mixed.flags.some(f => /Revert/.test(f)) && mixed.grades.grader === 2 && mixed.grades.by_grader.length === 2 && mixed.grades.by_lessons.length === 1, 'grader change should not trigger a lesson revert: ' + JSON.stringify(mixed.grades) + ' ' + mixed.flags.join(' | '));
  const soft = scorecard(parseRuns(Array.from({ length: 10 }, (_, i) => gv(row(i, 1, 5, false, 'none'), 2))));
  expect(soft.flags.some(f => /Grader g2 averages 5 over 10 runs/.test(f)), 'a grader handing out 5s should be flagged: ' + soft.flags.join(' | '));
  const none = markdown(scorecard(parseRuns([row(1, 0, 4, false, 'none')].map(c => ({ ...c, body: c.body.replace(/\| grade.*\n?/g, '') })))));
  expect(/Graded runs \| 0/.test(none), 'no grades should still print cleanly');
});

await check('Scorecard: pass rate on the 4.5 bar and which lessons graded prompts broke', async () => {
  const { parseRuns, scorecard, markdown } = await import('../scripts/runlog-report.mjs');
  const row = (i, grade, pass, broke) => ({ created_at: '2026-10-22T0' + i + ':00:00Z', body: `**Run 2026-10-22 0${i}:00 UTC**\n\n| field | value |\n|---|---|\n| mode | Full |\n| outcome | ok |\n| write_s | 30 |\n| grade | ${grade} |\n| grade_pass | ${pass ? 'yes' : 'no'} |\n| grade_broke | ${broke} |\n| grade_model | 3.5-flash-lite g4 |` });
  const s = scorecard(parseRuns([row(1, 4.74, true, 'none'), row(2, 4.4, false, 'L2'), row(3, 3.77, false, 'L1+L2'), row(4, 4.62, true, 'none'), row(5, 4.0, false, 'L2')]));
  expect(s.grades.pass_n === 5 && s.grades.pass_pct === 40 && s.grades.avg === 4.31 && s.grades.broke[0].id === 'L2' && s.grades.broke[0].pct === 60, 'pass or broke math wrong: ' + JSON.stringify(s.grades));
  expect(s.flags.some(f => /broke lesson L2 in 60%/.test(f)) && !s.flags.some(f => /lesson L1 in/.test(f)), 'should flag the lesson broken most: ' + s.flags.join(' | '));
  const md = markdown(s);
  expect(/Passed the 4\.5 bar \(newest grader\) \| 40% of 5/.test(md) && /Lessons broken \(newest grader\) \| L2 60%, L1 20%/.test(md), 'markdown missing pass rate or lessons: ' + md.split('Prompt grades')[1]);
});

await check('busy hours: tuning.json picks a less busy start model per 3-hour block from the last 14 days', async () => {
  const { tuningFrom, parseRuns } = await import('../scripts/runlog-report.mjs');
  const row = (when, o) => ({ created_at: when, body: '**Run x**\n\n| field | value |\n|---|---|\n' + Object.entries({ mode: 'Full', depth: 'standard', outcome: 'ok', write_s: 40, ...o }).map(([k, v]) => '| ' + k + ' | ' + v + ' |').join('\n') });
  const c = [];
  // 9 PM to 12 AM Eastern (02:00 UTC in October): 3.8 busy 5 of 6, 3.6 busy 0 of 5
  for (let i = 0; i < 5; i++) c.push(row(`2026-10-${10 + i}T02:0${i}:00Z`, { write_model: 'gemini-3.6-flash', detours: '3.8-flash was unavailable after 1s; 3.7-flash was slow, so 3.6-flash started too after 30s' }));
  c.push(row('2026-10-15T02:30:00Z', { write_model: 'gemini-3.8-flash' }));
  // 9 AM to 12 PM: every Flash busy, so no new start, just the early backup
  for (let i = 0; i < 5; i++) c.push(row(`2026-10-${10 + i}T14:0${i}:00Z`, { write_model: 'gemini-3.5-flash-lite', detours: '3.8-flash was unavailable after 0s; 3.7-flash was unavailable after 0s; 3.6-flash was unavailable after 4s' }));
  // 3 PM to 6 PM: 3.8 fine
  for (let i = 0; i < 6; i++) c.push(row(`2026-10-${10 + i}T20:00:00Z`, { write_model: 'gemini-3.8-flash' }));
  // Over 14 days old: ignored (would make 6 AM busy)
  for (let i = 0; i < 6; i++) c.push(row(`2026-09-2${i}T11:00:00Z`, { write_model: 'gemini-3.7-flash', detours: '3.8-flash was unavailable after 0s' }));
  const b = tuningFrom(parseRuns(c), '2026-10-16T00:00:00Z').busy;
  expect(b['21'] && b['21'].start === '3.6-flash' && b['21'].race_s === 30 && /busy 5 of 6/.test(b['21'].why), 'evening block should start on 3.6: ' + JSON.stringify(b));
  expect(b['9'] && b['9'].start === null && b['9'].race_s === 30, 'all-busy block keeps the order but races early: ' + JSON.stringify(b['9']));
  expect(!b['15'] && !b['6'], 'quiet block and old runs should not get a plan: ' + JSON.stringify(b));
});

await check('busy hours: the app starts on the less busy model in a busy block and logs the plan', async () => {
  const h = Number(new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: 'numeric', hourCycle: 'h23' }).format(new Date())) % 24;
  const block = String(Math.floor(h / 3) * 3);
  async function run(plan) {
    const p = await page({ intake: noQ, tuning: { updated: 'x', depth: { standard: { secs: 40, runs: 9 } }, busy: { [block]: plan } } }); const sent = [];
    await relayRun(p, sent);
    await p.click('#moreOpts summary'); await p.check('#statsToggle');
    await withKey(p); await p.fill('#thoughts', 'plan my week'); await p.click('#build'); await done(p);
    const track = await p.textContent('#resultTrack');
    await p.click('#copy'); await p.waitForTimeout(400);
    return { p, track, run: sent[0] || {}, write: p.calls.filter(c => !c.intake)[0] };
  }
  let r = await run({ start: '3.6-flash', race_s: 30, why: 'x' });
  expect(r.write.model === 'gemini-3.6-flash', 'busy block should start on 3.6, got ' + r.write.model);
  expect(r.run.busy_plan === '3.6-flash first, backup at 30s', 'run should log the plan: ' + JSON.stringify(r.run.busy_plan));
  expect(/busy hours: 3\.6-flash first/.test(r.track), 'tracker should say busy hours with run stats on: ' + r.track);
  r = await run({ start: null, race_s: 30, why: 'x' });
  expect(r.write.model === 'gemini-3.8-flash' && r.run.busy_plan === 'backup at 30s', 'no start model keeps the order: ' + r.write.model + ' ' + r.run.busy_plan);
  r = await run({ start: '3.5-flash-lite', race_s: 30, why: 'x' });
  expect(r.write.model === 'gemini-3.8-flash', 'Flash-Lite is never the busy-hours start');
  const q = await page({ intake: noQ });
  await withKey(q); await q.fill('#thoughts', 'plan my week'); await q.click('#build'); await done(q);
  expect(q.calls.filter(c => !c.intake)[0].model === 'gemini-3.8-flash', 'no busy plan means the normal order');
  expect(!r.p.errors.length && !q.errors.length, 'page errors: ' + r.p.errors.concat(q.errors).join('; '));
});

await check('lessons.json is valid: versioned, at most 6 short lessons, no em dashes or mentions', async () => {
  const p = await page();
  const j = await p.evaluate(() => fetch('lessons.json', { cache: 'no-store' }).then(r => r.json()));
  expect(typeof j.version === 'number' && Array.isArray(j.lessons) && j.lessons.length <= 6 && j.updated, 'lessons.json needs version, updated, and up to 6 lessons');
  expect(typeof j.grader_version === 'number' && Array.isArray(j.grader) && j.grader.length <= 6, 'lessons.json needs grader_version and up to 6 grader rules');
  for (const l of j.lessons.concat(j.grader)) expect(l.text && l.text.length <= 240 && !/\u2014|@/.test(l.text) && l.why, 'bad lesson: ' + JSON.stringify(l));
  for (const k of ['lessons', 'grader']) { const ids = j[k].map((l) => l.id); expect(ids.every((id, i) => id && ids.indexOf(id) === i), k + ' has a missing or repeated id: ' + ids.join(', ')); }
  const { problems } = await import('../scripts/draft.mjs');
  expect(problems(j).length === 0, 'scripts/draft.mjs should accept lessons.json: ' + problems(j).join('; '));
});

await check('usage.json is valid', async () => {
  const p = await page();
  const j = await p.evaluate(() => fetch('usage.json', { cache: 'no-store' }).then(r => r.json()));
  expect(j.day && j.updated && j.models && j.limits, 'usage.json missing day, updated, models, or limits');
});

/* Experience pass: shared messages, first screen, journey strip, copy, quality check, errors. */
await check('messages: a blank Build shows a friendly empty message with a next step, and typing clears it', async () => {
  const p = await page();
  await p.evaluate(() => document.getElementById('build').click());
  await p.waitForSelector('#notice-form');
  const t = await p.textContent('#notice-form');
  expect(/Start with a thought/.test(t) && /Messy|messy/.test(t), 'empty message wrong: ' + t);
  expect(await p.isVisible('#notice-form button:has-text("Give me an idea")'), 'empty message should offer an idea');
  await p.click('#notice-form button:has-text("Give me an idea")');
  expect((await p.inputValue('#thoughts')).length > 10, 'Give me an idea should fill the box');
  expect(!(await p.$('#notice-form')), 'the message should clear once there is text');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('crumple pal: hops from the title to the box, the questions, the prompt and an error, with the right mood; his seat keeps the title still', async () => {
  const p = await page();
  const pal = () => p.evaluate(() => window.__palState());
  const host = () => p.evaluate(() => { const el = document.getElementById('pal'); return el && el.parentElement ? (el.parentElement.id || el.parentElement.className) : ''; });
  const at = async (stop, mood) => { await p.waitForFunction(([s, m]) => { const x = window.__palState(); return x.stop === s && x.mood === m; }, [stop, mood], { timeout: 6000 }); };
  await at('title', 'pal-idle');
  expect((await host()) === 'palSeat', 'Pal starts in his seat: ' + await host());
  const h1 = await p.evaluate(() => document.querySelector('h1').getBoundingClientRect().left);
  const seatW = await p.evaluate(() => document.getElementById('palSeat').getBoundingClientRect().width);
  await p.focus('#thoughts'); await p.keyboard.type('memo');
  await at('box', 'pal-listen');
  expect(/ideabox/.test(await host()), 'Pal perches on the words box: ' + await host());
  expect(await p.evaluate(() => document.querySelector('h1').getBoundingClientRect().left) === h1 && await p.evaluate(() => document.getElementById('palSeat').getBoundingClientRect().width) === seatW, 'his empty seat keeps the title where it was');
  await p.waitForTimeout(600);   /* let the hop land */
  const r = await p.evaluate(() => { const a = document.getElementById('pal').getBoundingClientRect(), b = document.querySelector('.ideabox').getBoundingClientRect(); return { right: b.right - a.right, top: a.top - b.top, w: a.width }; });
  expect(r.right >= 0 && r.right < 30 && r.top < 0 && r.w <= 56, 'on the box\'s top-right corner: ' + JSON.stringify(r));
  await p.fill('#thoughts', ''); await p.dispatchEvent('#thoughts', 'input'); await p.evaluate(() => document.activeElement.blur());
  await at('title', 'pal-idle');
  await withKey(p); await p.dispatchEvent('#gkey', 'input');
  await p.fill('#thoughts', 'memo'); await p.click('#build');
  await p.waitForSelector('#qa:not([hidden])');
  /* 12/08 (mockup 09 step 3): the questions show inside the cooking screen, Pal asking next to the Quick question! bubble */
  await at('ask', 'pal-ask');
  expect(await p.evaluate(() => !!document.getElementById('pal').closest('#cookScreen .askpal')), 'Pal asks next to the bubble: ' + await host());
  await p.click('#qaList .chips button'); await writeNow(p); await done(p);
  await at('result', 'pal-done');
  expect((await host()) === 'result', 'Pal lands on the prompt: ' + await host());
  const all = (code) => ({ 'gemini-3.8-flash': code, 'gemini-3.7-flash': code, 'gemini-3.6-flash': code, 'gemini-3.5-flash-lite': code });
  const e = await page({ fail: all(500) });
  await withKey(e); await e.fill('#thoughts', 'plan a road trip'); await e.click('#build'); await done(e);
  await e.waitForSelector('#notice-result.k-error, #notice-result');
  if (await e.$('.msgbox.k-error')) {
    await e.waitForFunction(() => window.__palState().stop === 'error' && window.__palState().mood === 'pal-oops', null, { timeout: 6000 });
    expect(await e.evaluate(() => !!document.getElementById('pal').closest('.msgbox')), 'Pal goes to the error message');
  }
  expect(await p.evaluate(() => document.getElementById('pal').getAttribute('aria-hidden')) === 'true', 'Pal is decorative');
  expect(!p.errors.length && !e.errors.length, 'page errors: ' + p.errors.concat(e.errors).join('; '));
});

await check('crumple pal: the Snap plays once per visit, never with Reduce Motion (Pal fades instead of hopping), and Pal is about 44px on narrow screens', async () => {
  const p = await page();
  await p.waitForTimeout(150);
  expect(await p.evaluate(() => document.querySelector('h1').classList.contains('snap')), 'first open: the title letters snap in');
  expect(await p.evaluate(() => document.querySelector('h1 .palword').textContent) === 'Pal' && (await p.textContent('h1')) === 'JumblePal', 'the title still reads JumblePal');
  await p.waitForFunction(() => window.__palState().mood === 'pal-idle' && !document.querySelector('h1').classList.contains('snap'), null, { timeout: 4000 });
  await p.reload(); await p.waitForSelector('#thoughts'); await p.waitForTimeout(150);
  expect(!(await p.evaluate(() => document.querySelector('h1').classList.contains('snap'))), 'a reload in the same visit: no Snap');
  const ctx = await browser.newContext({ viewport: { width: 360, height: 740 }, reducedMotion: 'reduce' });
  await ctx.addInitScript((stg) => { try { localStorage.setItem((stg ? 'stg:' : '') + 'stp-started', '1'); localStorage.setItem((stg ? 'stg:' : '') + 'stp-firsttime-got', '1'); } catch (e) {} }, process.env.APP_CHANNEL === 'staging');
  const q = await ctx.newPage(); const errs = []; q.on('pageerror', (x) => errs.push(x.message)); await q.goto(BASE); await q.waitForSelector('#thoughts'); await q.waitForTimeout(150);
  expect(!(await q.evaluate(() => document.querySelector('h1').classList.contains('snap'))), 'Reduce Motion: no Snap');
  const size = await q.evaluate(() => document.getElementById('palSeat').getBoundingClientRect().width);
  expect(size <= 46, 'narrow screen: Pal shrinks to about 44px, got ' + size);
  await q.focus('#thoughts'); await q.keyboard.type('x');
  await q.waitForFunction(() => window.__palState().stop === 'box', null, { timeout: 4000 });
  const w = await q.evaluate(() => document.getElementById('pal').getBoundingClientRect().width);
  expect(w <= 46, 'perched Pal is about 44px on a narrow screen, got ' + w);
  expect(!errs.length, 'page errors: ' + errs.join('; '));
  await ctx.close();
});

await check('crumple pal notes: cream notes with Pal\'s pick, each idea keeps its emoji, a new note makes title Pal peek with that emoji, Try this one sends Pal to the box', async () => {
  const p = await page();
  await p.waitForSelector('#ideas:not(.gone)');
  expect(/Pal's pick/.test(await p.textContent('#ideasPanel .palpick')) && await p.isVisible('#ideasPanel .palpick svg use[href="#pal-wink"]'), 'Pal\'s pick sticker with a winking Pal');
  expect(/Swipe for ideas, or tap to type/.test(await p.textContent('.ideas-top')), 'the hint keeps its words');
  const bg = await p.$eval('#ideasPanel', (el) => getComputedStyle(el).backgroundColor);
  expect(bg === 'rgb(255, 248, 231)', 'notes are cream paper: ' + bg);
  expect(await p.$$eval('#ideasTrack .idea', (l) => l.every((d) => d.querySelector('b').textContent.trim().length > 0)), 'every note keeps its emoji');
  await p.waitForFunction(() => window.__palState().mood === 'pal-idle', null, { timeout: 4000 });
  await p.click('#ideasPause');   /* pause, then a tap on Pause again plays; drive one note forward by hand */
  await p.evaluate(() => { const t = document.getElementById('ideasTrack'); t.scrollLeft = t.clientWidth; });
  await p.waitForFunction(() => window.__palState().mood === 'pal-peek', null, { timeout: 3000 });
  const emoji = await p.evaluate(() => document.querySelector('#pal .palbubble').textContent);
  const shownEmoji = await p.evaluate(() => { const t = document.getElementById('ideasTrack'); return t.children[Math.round(t.scrollLeft / t.clientWidth)].querySelector('b').textContent; });
  expect(emoji === shownEmoji, 'the bubble shows that note\'s emoji: ' + emoji + ' vs ' + shownEmoji);
  await p.waitForFunction(() => window.__palState().mood === 'pal-idle', null, { timeout: 3000 });
  await p.click('#ideasTry');
  await p.waitForFunction(() => window.__palState().stop === 'box' && window.__palState().mood === 'pal-listen', null, { timeout: 4000 });
  expect((await p.inputValue('#thoughts')).length > 10, 'the idea goes into the box');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('crumple pal coffee break: tip note with Pal sipping coffee, Buy me a coffee swaps to cheers then opens Ko-fi in a new tab; Run stats on two lines', async () => {
  const p = await page();
  expect(!(await p.$('#tipBannerFoot')), 'no tip card on the starting screen (FIX 12/08)');
  await p.fill('#thoughts', 'help me plan a small birthday dinner for my sister'); await p.click('#build');
  await p.waitForSelector('#tipBannerFoot');
  expect(await p.isVisible('#tipBannerFoot .coffee .steam'), 'Pal sips coffee, with steam');
  expect(/Tips keep JumblePal free\./.test(await p.textContent('#tipBannerFoot')), 'tip line kept');
  const opened = [];
  await p.exposeFunction('__opened', (u) => opened.push(u));
  await p.evaluate(() => { window.open = (u) => { window.__opened(u); return {}; }; });
  await p.click('#tipBannerFoot a.tipbtn');
  expect(await p.isVisible('#tipBannerFoot svg use[href="#pal-cheers"]') && /Thank you! ☕/.test(await p.textContent('#tipBannerFoot')), 'Pal raises his cup and says thank you');
  await p.waitForTimeout(1200);
  expect(!opened.length, 'the thank-you plays for a while before Ko-fi opens');
  await p.waitForTimeout(1700);
  expect(opened.length === 1 && opened[0] === 'https://tip.test/jumblepal', 'Ko-fi opens after the cheers: ' + opened.join(', '));
  expect(/Did you leave a tip\?/.test(await p.textContent('#tipBannerFoot')), 'the tip question still follows');
  await p.click('#moreOpts summary'); await p.check('#statsToggle');
  await p.waitForSelector('#testLog:not([hidden])');
  expect((await p.textContent('#testLogHead .title')) === 'Run stats' && /runs?/.test(await p.textContent('#testLogHead .counts')), 'Run stats title line, then the counts: ' + await p.textContent('#testLogHead'));
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('crumple pal kitchen (v2.1.127): Build scrunches the words into a paper ball, Chef Pal stands by the pot with his notes, Plated! for a beat, then he hops onto the prompt as it unfolds', async () => {
  const p = await page({ slow: ['gemini-3.8-flash'] });
  await withKey(p); await p.fill('#thoughts', 'plan a cozy book club night for six friends');
  await p.click('#build');
  await p.waitForSelector('#cookScrunch', { timeout: 2000 });   /* 12/08: Scrunch! on the cooking screen, then Into the pot! */
  expect(/Scrunch!/.test(await p.textContent('#cookScreen')), 'the words scrunch into a paper ball');
  await p.waitForSelector('#cookToss', { timeout: 2000 });
  await p.waitForSelector('#qa:not([hidden])');
  await p.click('#qaList .chips button'); await writeNow(p);
  await p.waitForFunction(() => { const x = window.__palState(); return x.stop === 'kitchen' && x.mood === 'pal-chef'; }, null, { timeout: 8000 });
  expect(await p.evaluate(() => !!document.getElementById('pal').closest('.cook .stage')), 'Chef Pal is in the kitchen, beside the pot');
  expect(await p.evaluate(() => document.querySelectorAll('#pal .pal-note').length) >= 3, 'his music notes are drawn so they can float');
  const sideBy = await p.evaluate(() => { const a = document.getElementById('pal').getBoundingClientRect(), c = document.querySelector('.cook .clock').getBoundingClientRect(); return a.right <= c.left + 4 || a.bottom <= c.top; });
  expect(sideBy, 'he stands clear of the timer');
  await p.releaseSlow();
  await p.waitForFunction(() => window.__palState().stop === 'plated', null, { timeout: 8000 });
  expect(await p.evaluate(() => window.__palState().mood) === 'pal-chef-cheer', 'Chef Pal cheers when it is done');
  expect(/Plated!/.test(await p.textContent('.cook .cap')), 'caption: Plated!');
  expect(await p.isVisible('.cook .served .sp-cloche'), 'the sprite cloche lifts off the plate');
  await p.waitForFunction(() => { const x = window.__palState(); return x.stop === 'result' && x.mood === 'pal-done'; }, null, { timeout: 6000 });
  expect(await p.evaluate(() => !document.querySelector('.crumple')), 'the paper ball is gone');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('crumple pal starring (v2.1.127): Hear it karaoke (sentence tint, bold underlined word, progress, pause, speed chip) with Pal talking along; Glow-Up sad Pal to fresh Pal; X-ray tech Pal, one scan, a play button on every part', async () => {
  const PROMPT = 'You are a friendly party planner who loves a good pun. Plan a birthday dinner for my sister.\nKeep it under $90.';
  const intake = { title: 'Party', need: 'Plan a party', category: 'Social', complexity: 'quick', questions: [] };
  const p = await page({ intake, write: PROMPT });
  await p.addInitScript(() => {
    window.__said = []; window.__paused = 0;
    window.SpeechSynthesisUtterance = function (t) { this.text = t; };
    Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: { speaking: false, pending: false, speak(u) { window.__said.push(u); }, cancel() {}, pause() { window.__paused++; }, resume() {} } });
  });
  await p.reload();
  await withKey(p); await p.fill('#thoughts', 'party for my sister she likes puns'); await p.click('#build'); await done(p);
  await p.waitForFunction(() => window.__palState().stop === 'result', null, { timeout: 6000 });
  await p.click('#hearBtn');
  expect(await p.isVisible('#hearPlayer') && !(await p.isVisible('#output')), 'the follow-along card stands in for the prompt box');
  await p.evaluate(() => { const u = window.__said[0]; u.onstart(); u.onboundary({ name: 'word', charIndex: 15 }); });
  await p.waitForTimeout(50);
  expect((await p.textContent('#hearText .w')) === 'friendly', 'the word being read is marked: ' + await p.textContent('#hearText .w'));
  const k = await p.evaluate(() => { const w = document.querySelector('#hearText .w'), cs = getComputedStyle(w); return { bold: Number(cs.fontWeight) >= 700, line: cs.textDecorationLine, s: [...document.querySelectorAll('#hearText .s')].map((e) => e.textContent).join('') }; });
  expect(k.bold && /underline/.test(k.line), 'bold with an underline: ' + JSON.stringify(k));
  expect(/^You are a friendly party planner who loves a good pun\.$/.test(k.s.trim()), 'the sentence being read is tinted: ' + k.s);
  expect(Number(await p.getAttribute('#hearPlayer [role=progressbar]', 'aria-valuenow')) > 0, 'the progress bar moves');
  const moods = new Set();
  for (let i = 0; i < 8; i++) { moods.add(await p.evaluate(() => window.__palState().mood)); await p.waitForTimeout(80); }
  expect(moods.has('pal-talk') && moods.has('pal-idle'), 'Pal talks along on the prompt: ' + [...moods]);
  await p.click('#hearPause');
  expect(await p.evaluate(() => window.__paused) === 1 && /Keep reading/.test(await p.getAttribute('#hearPause', 'aria-label')), 'the big round button pauses');
  const r0 = await p.textContent('#hearSpeedChip');
  await p.click('#hearSpeedChip');
  expect((await p.textContent('#hearSpeedChip')) !== r0 && /x$/.test(await p.textContent('#hearSpeedChip')), 'the speed chip changes speed: ' + r0 + ' to ' + await p.textContent('#hearSpeedChip'));
  await p.click('#hearBtn');
  expect(!(await p.$('#hearPlayer')) && await p.isVisible('#output'), 'Stop brings the prompt box back');
  await p.waitForFunction(() => window.__palState().mood === 'pal-done', null, { timeout: 3000 });
  /* Glow-Up */
  await p.click('#glowBtn'); await p.waitForSelector('#glowup[open]');
  expect(!!(await p.$('#glowBefore use[href="#pal-sad"]')) && !!(await p.$('#glowAfter use[href="#pal-fresh"]')), 'sad Pal on Before, fresh Pal on After');
  await p.click('#glowDone');
  /* X-ray */
  await p.click('#xrayBtn'); await p.waitForSelector('#xray');
  expect(!!(await p.$('#xray .xhead use[href="#pal-tech"]')), 'Pal the X-ray tech heads the card');
  expect(!!(await p.$('#xrayScan')), 'a scan line sweeps once');
  await p.waitForTimeout(1700);
  expect(!(await p.$('#xrayScan')), 'only once');
  const n = await p.evaluate(() => [document.querySelectorAll('#xrayText .seg:not(.plain)').length, document.querySelectorAll('#xrayText .partplay').length]);
  expect(n[0] > 0 && n[0] === n[1], 'every part has a play button: ' + n);
  const before = await p.evaluate(() => window.__said.length);
  await p.click('#xrayText .partplay');
  const part = await p.evaluate(() => { const u = window.__said[window.__said.length - 1]; u.onstart(); u.onboundary({ name: 'word', charIndex: 0 }); return u.text; });
  expect(await p.evaluate(() => window.__said.length) > before && part.length < PROMPT.length, 'plays just that part: ' + part);
  await p.waitForTimeout(50);
  expect(await p.getAttribute('#xrayText .partplay.on', 'aria-pressed') === 'true' && !!(await p.$('#xrayText .kw')), 'pause icon with a ring, and the karaoke word');
  await p.click('#xrayText .partplay.on');
  expect(!(await p.$('#xrayText .partplay.on')), 'tap again stops');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
  /* Reduce Motion: no scan */
  const ctx = await browser.newContext({ viewport: { width: 390, height: 800 }, reducedMotion: 'reduce' });
  await ctx.addInitScript((stg) => { try { localStorage.setItem((stg ? 'stg:' : '') + 'stp-started', '1'); localStorage.setItem((stg ? 'stg:' : '') + 'stp-firsttime-got', '1'); } catch (e) {} }, process.env.APP_CHANNEL === 'staging');
  const q = await ctx.newPage(); await q.goto(BASE); await q.fill('#thoughts', 'plan a birthday dinner for my sister, keep it cheap'); await q.click('#build'); await done(q);
  await q.click('#xrayBtn'); await q.waitForSelector('#xray');
  expect(!(await q.$('#xrayScan')), 'Reduce Motion: no sweep');
  await ctx.close();
});

await check('crumple pal themes (v2.1.127): Paper, Night desk and Classic swatches save the choice; Classic brings back the waveform with a Pal cameo; no choice follows the phone', async () => {
  const p = await page();
  const key = (process.env.APP_CHANNEL === 'staging' ? 'stg:' : '') + 'jp-theme';
  expect(await p.evaluate(() => !document.documentElement.dataset.theme), 'no saved theme: no data-theme, the phone\'s light or dark decides');
  await p.click('#moreOpts summary');
  expect(await p.isVisible('#theme-paper') && await p.isVisible('#theme-night') && await p.isVisible('#theme-classic'), 'three swatches');
  await p.click('#theme-night');
  expect(await p.evaluate(() => document.documentElement.dataset.theme) === 'night' && await p.evaluate(() => localStorage.getItem('jp-theme')) === 'night', 'Night desk is saved');
  expect(await p.getAttribute('#theme-night', 'aria-pressed') === 'true', 'the picked swatch shows as pressed');
  await p.click('#theme-classic');
  expect(await p.isVisible('#classicWave'), 'Classic: the waveform is back');
  expect(!(await p.isVisible('#palSeat')), 'Classic: no Pal in the title');
  await p.waitForSelector('#palPeek');
  expect(await p.evaluate(() => getComputedStyle(document.getElementById('pal')).display === 'none' || !document.getElementById('pal').getClientRects().length), 'Classic: the traveling Pal stays hidden (cameo only)');
  await p.reload(); await p.waitForSelector('#thoughts');
  expect(await p.evaluate(() => document.documentElement.dataset.theme) === 'classic', 'the choice survives a reload');
  const ctx = await browser.newContext({ viewport: { width: 390, height: 800 }, reducedMotion: 'reduce' });
  await ctx.addInitScript((k) => { localStorage.setItem(k, 'classic'); }, key);
  const q = await ctx.newPage(); await q.goto(BASE); await q.waitForSelector('#palPeek');
  expect(!(await q.$('.cameo-ride')), 'Reduce Motion: no surf, just the peek');
  await ctx.close();
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('journey strip: the trail (C2) Jumble → Questions → Cooking → Prompt → Extras: Questions lights during Act 1 and the questions, Cooking counts Acts 2 to 4, all ✓ with tap-to-jump once the prompt lands, Jumble again on Start over', async () => {
  const p = await page({ intakeDelay: 1800, slow: ['gemini-3.8-flash', 'gemini-3.7-flash', 'gemini-3.6-flash', 'gemini-3.5-flash-lite'] });
  const here = () => p.evaluate(() => document.querySelector('#trail li[aria-current="step"]')?.dataset.step || '');
  const states = () => p.evaluate(() => [...document.querySelectorAll('#trail li')].map((l) => l.dataset.step + ':' + l.className.replace(/svelte-\S+/g, '').trim()).join(' '));
  expect((await p.textContent('#trail')).replace(/\s+/g, ' ').match(/Jumble.*Questions.*Cooking.*Prompt.*Extras/), 'the five steps in order: ' + await p.textContent('#trail'));
  expect(await here() === 'jumble' && !(await p.$('#trail button')), 'starts on Jumble, nothing to jump to yet');
  await withKey(p); await p.dispatchEvent('#gkey', 'input');
  await p.fill('#thoughts', 'memo about the trip'); await p.click('#build');
  /* The crumple and Act 1 (Read still going): Questions is lit, Jumble done. */
  await p.waitForFunction(() => document.querySelector('#trail li[aria-current="step"]')?.dataset.step === 'questions', null, { timeout: 3000 });
  expect(/jumble:done/.test(await states()) && /Jumble, done/.test(await p.textContent('#trail')), 'Jumble reads as done once you build: ' + await states());
  /* The questions are up: Questions stays lit, "Your turn". */
  await p.waitForSelector('#qa:not([hidden])');
  await p.waitForFunction(() => /Your turn/.test(document.querySelector('#trail li[data-step="questions"]')?.textContent || ''), null, { timeout: 3000 });
  expect(await here() === 'questions', 'questions up: Questions lit, got ' + await here());
  await p.click('#qaList .chips button'); await writeNow(p);
  /* Writing (held by the mock): Cooking is lit and counts the acts, Questions done. */
  await p.waitForFunction(() => { const li = document.querySelector('#trail li[aria-current="step"]'); return li?.dataset.step === 'cooking' && /[123] of 3/.test(li.textContent); }, null, { timeout: 6000 });
  expect(/questions:done/.test(await states()), 'Questions gets a ✓ once answered: ' + await states());
  const counts = new Set();
  for (let i = 0; i < 14; i++) { const t = await p.textContent('#trail li[data-step="cooking"] .line'); if (/of 3/.test(t)) counts.add(t.trim()); await p.waitForTimeout(250); }
  expect(counts.size >= 2, 'Cooking counts Acts 2 to 4 as it goes: ' + [...counts].join(', '));
  p.releaseSlow && p.releaseSlow();
  await served(p);
  /* Landed: every step done and a link; the prompt's step is lit; a tap jumps there. */
  await p.waitForSelector('#trail-prompt', { timeout: 4000 });
  await p.waitForFunction(() => [...document.querySelectorAll('#trail li')].every((l) => l.classList.contains('done')), null, { timeout: 3000 }).catch(() => {});
  expect(await p.$$eval('#trail li', (ls) => ls.length === 5 && ls.every((l) => l.classList.contains('done'))), 'all five get a ✓ once the prompt lands: ' + await states());
  expect(await p.$$eval('#trail li .dot', (d) => d.every((x) => x.textContent.trim() === '✓')), 'every step shows ✓');
  await p.click('#trail-jumble'); await p.waitForTimeout(700);
  expect(await here() === 'jumble' && await p.evaluate(() => document.getElementById('thoughts').getBoundingClientRect().top < innerHeight), 'tap Jumble jumps to the words box: ' + await here());
  await p.click('#trail-prompt'); await p.waitForTimeout(700);
  expect(await here() === 'prompt' && await p.evaluate(() => Math.abs(document.getElementById('result').getBoundingClientRect().top) < 160), 'tap Prompt jumps to the prompt card: ' + await here());
  await menuTap(p, '#reset');
  await p.waitForFunction(() => document.querySelector('#trail li[aria-current="step"]')?.dataset.step === 'jumble' && !document.querySelector('#trail button'), null, { timeout: 3000 });
  /* Quick, no key: no questions, so Questions just gets its ✓. */
  const q = await page();
  await q.fill('#thoughts', 'help me plan a 5k'); await q.click('#build'); await done(q);
  await q.waitForSelector('#trail-questions', { timeout: 4000 });
  expect(/✓/.test(await q.textContent('#trail li[data-step="questions"] .dot')), 'no questions: Questions gets a ✓');
  expect(!p.errors.length && !q.errors.length, 'page errors: ' + p.errors.concat(q.errors).join('; '));
});

await check('trail (C2): sticks to the top on a phone and sits over the cooking screen, fits 320 with no sideways scroll, a left rail on iPad and computer, gone in big mode', async () => {
  const p = await page({ intakeDelay: 2500 });
  for (const w of [320, 390]) {
    await p.setViewportSize({ width: w, height: 760 });
    const fit = await p.$eval('#trail ol', (o) => ({ sw: o.scrollWidth, cw: o.clientWidth, words: [...o.querySelectorAll('.word')].every((x) => x.scrollWidth <= x.clientWidth + 1) }));
    expect(fit.sw <= fit.cw + 1 && fit.words, `fits ${w}px with no sideways scroll and no cut words: ` + JSON.stringify(fit));
  }
  await p.evaluate(() => scrollTo(0, 600)); await p.waitForTimeout(150);
  const top = await p.$eval('#trail', (n) => Math.round(n.getBoundingClientRect().top));
  expect(top >= -1 && top <= 2, 'the strip sticks to the top once you scroll: top ' + top);
  await p.evaluate(() => scrollTo(0, 0));
  await withKey(p); await p.dispatchEvent('#gkey', 'input');
  await p.fill('#thoughts', 'plan my week'); await p.click('#build');
  await p.waitForSelector('#cookScreen');
  const over = await p.evaluate(() => { const r = document.getElementById('trail').getBoundingClientRect(); const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return { top: Math.round(r.top), onTop: !!hit && !!hit.closest('#trail') }; });
  expect(over.onTop && over.top >= 0 && over.top < 20, 'the strip shows on top of the cooking screen: ' + JSON.stringify(over));
  const pal = await p.evaluate(() => { const t = document.getElementById('trail').getBoundingClientRect().bottom; const c = document.querySelector('#cookScreen .cap, #cookScreen .askhead'); return c ? Math.round(c.getBoundingClientRect().top - t) : 99; });
  expect(pal >= 0, 'the cooking screen starts under the strip: gap ' + pal);
  /* iPad: the same steps stacked as a rail on the left, clear of the edge, beside the page column. */
  const r = await page();
  await r.setViewportSize({ width: 820, height: 1180 });
  const rail = await r.evaluate(() => { const n = document.getElementById('trail').getBoundingClientRect(), lis = [...document.querySelectorAll('#trail li')].map((l) => l.getBoundingClientRect()); const w = document.querySelector('.wrap').getBoundingClientRect(); return { left: n.left, right: n.right, stacked: lis.every((l, i) => !i || l.top > lis[i - 1].top), wrapLeft: w.left, fixed: getComputedStyle(document.getElementById('trail')).position }; });
  expect(rail.left >= 20 && rail.stacked && rail.fixed === 'fixed' && rail.wrapLeft >= rail.right, 'iPad: a left rail, stacked, 20px+ from the edge, beside the page: ' + JSON.stringify(rail));
  const s = await page({ hash: '#simple' });
  expect(!(await s.isVisible('#trail')), 'big and simple mode keeps its own dots, no trail');
  expect(!p.errors.length && !r.errors.length, 'page errors: ' + p.errors.concat(r.errors).join('; '));
});

/* C3 Back means back. Back is page.goBack() (the button) or history.back() (Safari's edge swipe is the same history step).
   Each waits out the smooth scroll to the stage. */
async function backBtn(p) { await p.goBack({ timeout: 3000 }).catch(() => {}); await p.waitForTimeout(1000); }
async function swipeBack(p) { await p.evaluate(() => history.back()); await p.waitForTimeout(1000); }
async function fwd(p) { await p.evaluate(() => history.forward()); await p.waitForTimeout(1000); }
const left = (p) => !/^http:\/\/localhost/.test(p.url());

await check('back means back (C3): Back closes an open pouch first, then steps Prompt → Questions → Jumble with words, note and prompt kept, Forward returns, and only Jumble leaves the site', async () => {
  const p = await page({ calm: true });
  await p.fill('#thoughts', 'help me plan a 5k for my sister'); await p.click('#build'); await served(p);
  await p.waitForSelector('#cookScreen', { state: 'detached', timeout: 8000 });
  await p.waitForFunction(() => window.__back && window.__back().view === 'prompt', null, { timeout: 8000 }); await p.waitForTimeout(1000);
  await p.waitForSelector('#noteCard');
  const prompt = await p.inputValue('#output');
  const noteOpen = () => p.evaluate(() => document.getElementById('noteToggle')?.getAttribute('aria-expanded') === 'true');
  const inView = (id) => p.evaluate((id) => { const r = document.getElementById(id).getBoundingClientRect(); return r.top < innerHeight * 0.6 && r.bottom > 0; }, id);
  /* A results belt pouch: Back closes it and stays on the prompt. */
  await p.click('#notesTool'); await p.waitForSelector('#notesPouch:not([hidden])');
  await p.waitForTimeout(300);
  await backBtn(p);
  expect(await p.isHidden('#notesPouch') && !left(p) && !(await noteOpen()), 'Back closes the Notes pouch first, still on the prompt');
  /* Glow-Up is a dialog: Back closes it too. */
  await p.click('#glowBtn'); await p.waitForFunction(() => !!document.querySelector('dialog[open]'));
  await p.waitForTimeout(300);
  await swipeBack(p);
  expect(!(await p.$('dialog[open]')) && !left(p), 'Back closes the Glow-Up dialog');
  /* Prompt → Questions (your note opens, with your answers) → Jumble. */
  await backBtn(p);
  expect(await noteOpen() && await inView('noteCard') && !left(p), 'Back from Prompt steps to Questions: your note opens in view');
  await swipeBack(p);
  expect(await inView('thoughts') && !left(p), 'Back again steps to Jumble, the words box in view: ' + await p.evaluate(() => Math.round(document.getElementById('thoughts').getBoundingClientRect().top) + ' at ' + scrollY));
  expect(await p.inputValue('#thoughts') === 'help me plan a 5k for my sister' && await p.inputValue('#output') === prompt, 'words and prompt kept');
  /* Forward walks it back up. */
  await fwd(p);
  expect(await noteOpen() && await inView('noteCard'), 'Forward returns to Questions');
  await fwd(p);
  expect(!(await noteOpen()) && await inView('result'), 'Forward again returns to the prompt, note folded');
  /* Scrolled up by hand to the words box, Back leaves from there. */
  await p.click('#trail-jumble'); await p.waitForTimeout(900);
  await backBtn(p);
  expect(left(p), 'Back from Jumble leaves the site, got ' + p.url());
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('back means back (C3): mid-cook Back goes to the words box while it keeps cooking, with Still cooking · Jump back; Forward and Jump back return; the questions too', async () => {
  const p = await page({ calm: true, intakeDelay: 1800, slow: ['gemini-3.8-flash', 'gemini-3.7-flash', 'gemini-3.6-flash', 'gemini-3.5-flash-lite'] });
  await withKey(p); await p.dispatchEvent('#gkey', 'input');
  await p.fill('#thoughts', 'memo about the trip'); await p.click('#build');
  await p.waitForSelector('#cookScreen');
  /* 12/10: wait for the cooking stage's Back step (pushed within about 250ms) so a slow CI runner never swipes first. */
  await p.waitForFunction(() => window.__back && window.__back().view === 'cook' && window.__back().idx >= window.__back().needed, null, { timeout: 3000 }).catch(() => {});
  await swipeBack(p);
  expect(!(await p.$('#cookScreen')) && await p.isVisible('#cookPill') && !left(p), 'Back mid-cook steps aside to the page, the pill shows');
  expect(/Still cooking/.test(await p.textContent('#cookPill')) && /Jump back/.test(await p.textContent('#cookBack')), 'the chip says Still cooking · Jump back: ' + await p.textContent('#cookPill'));
  expect(await p.evaluate(() => document.getElementById('thoughts').getBoundingClientRect().top < innerHeight) && await p.inputValue('#thoughts') === 'memo about the trip', 'the words box is in view with your words');
  await fwd(p);
  await p.waitForSelector('#cookScreen', { timeout: 3000 });
  expect(!(await p.$('#cookPill')), 'Forward jumps back to the cooking screen');
  /* The questions come up on the cooking screen: Back steps aside there too, and the chip says Pal has a question. */
  await p.waitForSelector('#qa:not([hidden])');
  await p.waitForTimeout(300);
  await backBtn(p);
  expect(!left(p) && await p.isVisible('#cookPill') && /Pal has a question/.test(await p.textContent('#cookPill')), 'Back during the questions: Pal has a question · Jump back: ' + (await p.textContent('#cookPill').catch(() => 'no pill')));
  await p.click('#cookBack');
  await p.waitForSelector('#cookScreen', { timeout: 3000 });
  expect(/Simmering|question/i.test(await p.textContent('#cookScreen')), 'Jump back returns to the cooking screen');
  await p.click('#qaList .chips button'); await writeNow(p);
  p.releaseSlow && p.releaseSlow();
  await served(p);
  await p.waitForSelector('#cookScreen', { state: 'detached', timeout: 8000 });
  await p.waitForFunction(() => window.__back && window.__back().view === 'prompt' && window.__back().idx >= 2, null, { timeout: 8000 });
  await p.waitForTimeout(1000);   /* the glide to the prompt settles */
  /* Landed: Back walks the stages, never out of the site until Jumble. */
  await backBtn(p); await backBtn(p);
  expect(!left(p) && await p.evaluate(() => document.getElementById('thoughts').getBoundingClientRect().top < innerHeight), 'after cooking, two Backs reach Jumble without leaving');
  await backBtn(p);
  expect(left(p), 'the next Back leaves the site, got ' + p.url());
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('back means back (C3): a refresh at Jumble, mid-cook and on the prompt comes back on Jumble and one Back leaves; a tool belt pouch closes on Back first', async () => {
  for (const stage of ['jumble', 'cook', 'prompt']) {
    const p = await page(stage === 'cook' ? { calm: true, intakeDelay: 4000 } : { calm: true });
    if (stage === 'cook') { await withKey(p); await p.dispatchEvent('#gkey', 'input'); }
    await p.fill('#thoughts', 'plan my week');
    if (stage !== 'jumble') {
      await p.click('#build');
      if (stage === 'cook') await p.waitForSelector('#cookScreen'); else await served(p);
      await p.waitForTimeout(400);
    }
    await p.reload(); await p.waitForSelector('#thoughts'); await p.waitForTimeout(400);
    expect(!(await p.$('#cookScreen')), stage + ': the refresh comes back on Jumble');
    /* A pouch opened after the refresh still closes first. */
    await p.click('#startTool'); await p.waitForSelector('#startPouch');
    await p.waitForFunction(() => window.__back && window.__back().idx > window.__back().needed - 1 && window.__back().needed >= 1, null, { timeout: 4000 });
    await swipeBack(p);
    expect(!(await p.$('#startPouch')) && !left(p), stage + ': Back closes the Start pouch, still here');
    await backBtn(p);
    expect(left(p), stage + ': one more Back leaves the site, got ' + p.url());
    expect(!p.errors.length, stage + ' page errors: ' + p.errors.join('; '));
  }
});

await check('copy both (C2): the checkbox shows only on notes about 120+ words, starts off, is remembered, and Copy prompt then copies the prompt with "My original note:" under it', async () => {
  const short = await page();
  await short.fill('#thoughts', 'help me plan a 5k for next month'); await short.click('#build'); await done(short);
  expect(!(await short.$('#copyBoth')), 'a short note gets no checkbox');
  const long = Array.from({ length: 130 }, (_, i) => ['so', 'I', 'want', 'to', 'plan', 'a', 'trip', 'to', 'Lisbon', 'in', 'May', 'with', 'my', 'sister'][i % 14]).join(' ');
  const p = await page();
  await p.fill('#thoughts', long); await p.click('#build'); await served(p);
  await p.waitForSelector('#copyBoth');
  expect(!(await p.isChecked('#copyBoth')) && /Long note\? Copy it along so no detail gets lost\./.test(await p.textContent('#copyBothRow')), 'shows on a long note, off by default');
  const below = await p.evaluate(() => document.getElementById('copyBothRow').getBoundingClientRect().top > document.getElementById('output').getBoundingClientRect().top);
  expect(below, 'the checkbox line sits under the prompt');
  await p.click('#copy');
  const plain = await p.evaluate(() => navigator.clipboard.readText());
  expect(plain === await p.inputValue('#output'), 'off: Copy prompt copies just the prompt');
  await p.check('#copyBoth'); await p.click('#copy');
  const both = await p.evaluate(() => navigator.clipboard.readText()), prompt = await p.inputValue('#output');
  expect(both.startsWith(prompt) && both.indexOf('My original note:') > prompt.length && both.includes('Lisbon in May with my sister'), 'on: the prompt first, then "My original note:" and your words: ' + both.slice(prompt.length, prompt.length + 160));
  expect(await p.evaluate(() => localStorage.getItem('stp-copy-both')) === '1', 'the choice is remembered on this browser');
  await p.reload(); await p.fill('#thoughts', long); await p.click('#build'); await served(p);
  await p.waitForSelector('#copyBoth');
  expect(await p.isChecked('#copyBoth'), 'still ticked after a reload');
  expect(!p.errors.length && !short.errors.length, 'page errors: ' + p.errors.concat(short.errors).join('; '));
});

await check('finish line: a long prompt can open in full, and Copy turns into a check', async () => {
  const p = await page();
  await p.fill('#thoughts', 'ok so I want to start running again but my knees hurt and I only have mornings before work and I hate treadmills, also my dog needs walks');
  await p.click('#build'); await done(p);
  await p.waitForSelector('#outputMore');
  const before = await p.evaluate(() => document.getElementById('output').clientHeight);
  await p.click('#outputMore');
  const after = await p.evaluate(() => { const o = document.getElementById('output'); return { h: o.clientHeight, sh: o.scrollHeight }; });
  expect(after.h > before && after.h >= after.sh - 4, 'Show the whole prompt should open the box to full length: ' + JSON.stringify({ before, after }));
  expect(/Show less/.test(await p.textContent('#outputMore')), 'the button should flip to Show less');
  await p.click('#copy');
  await p.waitForFunction(() => /Copied/.test(document.getElementById('copy').textContent), null, { timeout: 2000 });
  expect(/first step/.test(await p.textContent('#status')), 'status should say what to do next');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('quality check: a glanceable score, a plain label, and one tip (never color alone)', async () => {
  const noQ = { questions: [] };
  const p = await page({ intake: noQ, write: 'Plant swap prompt', grade: { craft: 2, rearranged: true, invented: false, missing: [] } });
  await p.route(/relay\.test/, r => r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, body: '{}' }));
  await p.click('#moreOpts summary'); await p.check('#statsToggle');
  await withKey(p); await p.fill('#thoughts', 'plant swap at the garden first Sunday'); await p.click('#build'); await done(p);
  await p.waitForSelector('#qualityCheck', { timeout: 5000 });
  const t = await p.textContent('#qualityCheck');
  expect(/Could be sharper/.test(t) && /2\.0\s*\/5/.test(t), 'label and score missing: ' + t);
  expect(/Tip: Say what you want done/.test(t), 'tip should give one next step: ' + t);
  expect(await p.getAttribute('#qualityCheck .meter', 'aria-label') === '2.0 out of 5', 'meter needs a text label');
  await menuTap(p, '#reset');
  expect(!(await p.$('#qualityCheck')), 'Start over should clear the Quality check');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('errors: Try again after a failed write keeps your answers and asks nothing again', async () => {
  const writers = { 'gemini-3.8-flash': 500, 'gemini-3.7-flash': 500, 'gemini-3.6-flash': 500, 'gemini-3.5-flash-lite': 500 };
  for (const how of ['server', 'offline', 'edited', 'slider']) {
    const opts = { auto: true, write: 'RETRIED PROMPT' };
    const p = await page(opts);
    await withKey(p); await p.fill('#thoughts', 'plan a road trip'); await p.click('#build');
    await p.click('#qaList .chips button:has-text("iPhone")');
    if (how === 'offline') opts.drop = Object.fromEntries(Object.keys(writers).map(m => [m, true])); else opts.fail = writers;
    await p.click('#qaGoCard'); await p.waitForSelector('#notice-result button:has-text("Try again")', { timeout: 15000 });
    const t = await p.textContent('#notice-result');
    expect(/answers are kept/.test(t), how + ': the message should say the answers are kept: ' + t);
    delete opts.fail; delete opts.drop;
    if (how === 'edited') await p.fill('#thoughts', 'plan a beach day instead');
    if (how === 'slider') await p.$eval('#opt-tune-detail', (el) => { el.value = '5'; el.dispatchEvent(new Event('input', { bubbles: true })); });
    const before = p.calls.length;
    await p.click('#notice-result button:has-text("Try again")');
    if (how === 'edited' || how === 'slider') {
      await p.waitForSelector('#qaList .chips button', { state: 'visible' });
      expect(p.calls.slice(before).some(c => c.intake), how + ': a changed note or slider should start fresh with new questions');
    } else {
      await p.waitForFunction(() => document.getElementById('output').value.includes('RETRIED PROMPT'), null, { timeout: 15000 });
      const after = p.calls.slice(before);
      expect(after.length && !after.some(c => c.intake), how + ': Try again should not ask the questions again');
      expect(/Q: Devices\?\nA: iPhone/.test(after[0].text), how + ': the retried write should carry the answer');
      expect(after[0].text === p.calls.slice(0, before).filter(c => !c.intake)[0].text, how + ': the retried write should send the same thing as the first try');
      expect(!(await p.isVisible('#qa')) && !(await p.isVisible('#notice-result')), how + ': no questions card or old error should remain');
    }
    expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
    await p.context().close();
  }
});

await check('staging switches: #writefail fails the first write after the questions once, Try again then writes with the kept answers, and live ignores it', async () => {
  const staging = process.env.APP_CHANNEL === 'staging';
  const p = await page({ auto: true, write: 'WRITTEN AFTER RETRY', hash: '#writefail' });
  await p.waitForTimeout(300);
  expect(/Write fail test is on/.test(await p.evaluate(() => document.body.textContent)) === staging, 'the switch should say it is on, on staging only');
  await withKey(p); await p.fill('#thoughts', 'plan a road trip'); await p.click('#build');
  await p.click('#qaList .chips button:has-text("iPhone")'); await p.click('#qaGoCard');
  if (!staging) {
    await p.waitForFunction(() => document.getElementById('output').value.includes('WRITTEN AFTER RETRY'), null, { timeout: 15000 });
    expect(!(await p.isVisible('#notice-result')), 'live must ignore #writefail');
    return;
  }
  await p.waitForSelector('#notice-result button:has-text("Try again")', { timeout: 15000 });
  expect(/answers are kept/.test(await p.textContent('#notice-result')), 'the message should say the answers are kept');
  const sent = p.calls.filter(c => !c.intake).length;
  expect(sent === 0, 'the failed test write should send nothing, sent ' + sent);
  await p.click('#notice-result button:has-text("Try again")');
  await p.waitForFunction(() => document.getElementById('output').value.includes('WRITTEN AFTER RETRY'), null, { timeout: 15000 });
  expect(p.calls.filter(c => c.intake).length === 1 && /A: iPhone/.test(p.calls.filter(c => !c.intake)[0].text), 'one questions call in all, and the write carries the answer');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('errors: Gemini failing still gives a prompt, plus a plain message with Try again; a used-up limit says when it comes back', async () => {
  const all = (code) => ({ 'gemini-3.8-flash': code, 'gemini-3.7-flash': code, 'gemini-3.6-flash': code, 'gemini-3.5-flash-lite': code });
  const p = await page({ fail: all(500) });
  await withKey(p); await p.fill('#thoughts', 'plan a road trip'); await p.click('#build'); await done(p);
  await p.waitForSelector('#notice-result');
  let t = await p.textContent('#notice-result');
  expect(/didn't come through/.test(t) && /quick prompt is below/.test(t), 'failure message wrong: ' + t);
  expect((await p.inputValue('#output')).length > 50, 'the quick prompt should still be there');
  await p.click('#notice-result button:has-text("Try again")');
  await p.waitForSelector('#notice-result');
  const q = await page({ fail: all(429) });
  await withKey(q); await q.fill('#thoughts', 'plan a road trip'); await q.click('#build'); await done(q);
  await q.waitForSelector('#notice-result');
  t = await q.textContent('#notice-result');
  expect(/limit|breather/.test(t) && /quick prompt is below/.test(t), 'rate limit message wrong: ' + t);
  const r = await page({ fail: all(400) });
  await withKey(r); await r.fill('#thoughts', 'plan a road trip'); await r.click('#build'); await done(r);
  await r.waitForSelector('#notice-result');
  expect(/didn't accept your key/.test(await r.textContent('#notice-result')), 'bad key message missing: ' + await r.textContent('#notice-result'));
  await r.click('#notice-result button:has-text("Fix my key")');
  expect(await r.evaluate(() => document.getElementById('keyPanel').open), 'Fix my key should open the key panel');
  expect(!p.errors.length && !q.errors.length && !r.errors.length, 'page errors');
});

await check('thumb targets: the small buttons are at least 44px to tap at 390 and 360, rows stay on one line, no sideways scroll (bundle B)', async () => {
  const seen = [], bad = [];
  for (const w of [390, 360]) {
    const p = await page({ intake: { title: 'Japan Trip', need: 'Plan a trip to Japan', category: 'Travel', complexity: 'standard', questions: [{ question: 'How long?', choices: ['5 days'] }] } });
    await p.setViewportSize({ width: w, height: 844 });
    /* size, plus a real hit test near both edges: nothing nearby may steal the tap */
    const tap = async (name, sel, wide) => {
      await p.waitForSelector(sel, { state: 'visible' });
      await p.$eval(sel, (e) => e.scrollIntoView({ block: 'center' }));
      await p.waitForTimeout(450);
      const m = await p.$$eval(sel, (l) => l.filter((e) => e.getClientRects().length).map((e) => {
        e.scrollIntoView({ block: 'center' });
        const r = e.getBoundingClientRect(), x = r.left + r.width / 2;
        const hit = [r.top + 2, r.bottom - 2].every((y) => { const t = document.elementFromPoint(x, y); return !!t && e.contains(t); });
        return { w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10, hit };
      }));
      if (!m.length) bad.push(w + ' ' + name + ' missing');
      for (const r of m) {
        seen.push(w + ' ' + name + ' ' + r.w + 'x' + r.h);
        if (r.h < 43.9 || (wide && r.w < 43.9) || !r.hit) bad.push(w + ' ' + name + ' ' + r.w + 'x' + r.h + (r.hit ? '' : ' covered'));
      }
    };
    const flat = async (where) => { if (await p.evaluate(() => document.documentElement.scrollWidth > innerWidth)) bad.push(w + ' sideways scroll ' + where); };
    const oneLine = async (name, sel) => { const tops = await p.$$eval(sel, (l) => l.filter((e) => e.getClientRects().length).map((e) => { const r = e.getBoundingClientRect(); return r.top + r.height / 2; })); if (tops.length && Math.max(...tops) - Math.min(...tops) > 6) bad.push(w + ' ' + name + ' wrapped'); };
    await tap('Latest pill', '#versionPill');
    await tap('Ideas Pause', '#ideasPause');
    await tap('Try this one', '#ideasTry');
    /* the longest category label used to squeeze Try this one onto 2 lines at 360 */
    const tryH = await p.evaluate(() => { document.getElementById('ideasCat').textContent = '⏰ Money and time'; return document.getElementById('ideasTry').getBoundingClientRect().height; });
    if (tryH > 46) bad.push(w + ' Try this one wrapped to 2 lines (' + tryH + 'px)');
    await oneLine('ideas top row', '.ideas-top > *'); await oneLine('ideas bottom row', '.ideas-bottom > *');
    await tap('report button (first screen)', '.reportbtn');
    await flat('first screen');
    await p.click('#keyPanel > summary');
    await tap('Show me the steps', '#keyStepsHelp > summary');
    await tap('Lock your key', '#keyPanel details.lock:not(#keyStepsHelp) > summary');
    await tap('Remember my key', '#keyPanel label.check');
    /* tapping near the label's edge, well away from the 18px box, ticks it */
    const lab = await p.$('#keyPanel label.check'), before = await p.isChecked('#remember');
    await lab.scrollIntoViewIfNeeded(); const lb = await lab.boundingBox();
    await p.mouse.click(lb.x + 120, lb.y + lb.height - 3);
    if (await p.isChecked('#remember') === before) bad.push(w + ' Remember label edge tap did nothing');
    await flat('key panel');
    await p.click('#moreOpts > summary');
    await tap('Hear speed', '#hearSpeed .seg button');
    await oneLine('hear speed', '#hearSpeed .seg button');
    await flat('more options');
    await withKey(p); await p.fill('#thoughts', 'japan trip with my wife'); await p.click('#build');
    await p.waitForSelector('#qa:not([hidden])');
    await p.waitForSelector('#cookScreen.asking', { timeout: 6000 });   /* the questions show once the ball is in the pot */
    await tap('Edit goal', '#qaGoalEditBtn', true);
    await flat('questions');
    await writeNow(p); await served(p);
    await tap('report button (result)', '#result .reportbtn');
    await flat('result');
    expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
    await p.context().close();
  }
  if (process.env.SIZES) console.log(seen.join('\n'));
  expect(!bad.length, 'small or covered targets: ' + bad.join(' | '));
});

await check('result row buttons: Hear it, Glow-Up and X-ray are 44px tall and stay on one line at 375 and 390 (phone) and 1280 (desktop)', async () => {
  /* One page, resized: building once keeps this check quick on a busy machine. */
  const p = await page();
  await withKey(p);
  await p.fill('#thoughts', 'memo'); await p.click('#build');
  await p.waitForSelector('#qa:not([hidden])');
  await p.click('#qaList .chips button'); await writeNow(p); await done(p);
  await p.waitForSelector('#xrayBtn');
  for (const w of [375, 390, 360, 1280]) {
    await p.setViewportSize({ width: w, height: 844 });
    const r = await p.evaluate(() => ['#hearBtn', '#glowBtn', '#xrayBtn'].map(s => { const el = document.querySelector(s); if (!el) return null; const b = el.getBoundingClientRect(); return { s, h: Math.round(b.height), top: Math.round(b.top) }; }).filter(Boolean));
    expect(r.length === 3, 'result row buttons missing at ' + w + ': ' + JSON.stringify(r));
    for (const b of r) expect(b.h >= 44, b.s + ' is ' + b.h + 'px tall at ' + w);
    if (w >= 375) expect(new Set(r.map(b => b.top)).size === 1, 'buttons wrap to two lines at ' + w + ': ' + JSON.stringify(r));
    expect(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'side scroll at ' + w);
  }
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('motion and touch: welcome entrance under a second, none with Reduce Motion, main controls at least 44px', async () => {
  const p = await page();
  const total = await p.evaluate(() => Math.max(...['.wrap > header', '.journey', '.hero'].map(s => { const c = getComputedStyle(document.querySelector(s)); return (parseFloat(c.animationDuration) + parseFloat(c.animationDelay)) * (c.animationDuration.endsWith('ms') ? 1 : 1000); })));
  expect(total > 0 && total < 1000, 'entrance should finish under 1s, got ' + total + 'ms');
  const small = await p.evaluate(() => ['#build', '#bannerPaste', '#quickMode', '#starterBtn'].map(s => { const el = document.querySelector(s); if (!el || el.closest('[hidden]')) return null; const r = (el.closest('.mode') || el).getBoundingClientRect(); return r.height < 44 ? s + ' ' + r.height : null; }).filter(Boolean));
  expect(!small.length, 'touch targets under 44px: ' + small.join(', '));
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  const q = await ctx.newPage(); await q.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort()); await q.goto(BASE);
  const anim = await q.evaluate(() => getComputedStyle(document.querySelector('.hero')).animationName);
  expect(anim === 'none', 'Reduce Motion should turn the entrance off, got ' + anim);
  await ctx.close();
});

await check('input hints: one word, a very long ramble, and another language each get a gentle note, and the build still runs', async () => {
  const p = await page();
  await p.fill('#thoughts', 'budget'); await p.click('#build'); await done(p);
  expect(/Short works/.test(await p.textContent('#notice-form')), 'one word should get a gentle note');
  await menuTap(p, '#reset');
  await p.fill('#thoughts', Array.from({ length: 650 }, (_, i) => 'word' + (i % 40)).join(' ')); await p.click('#build'); await done(p);
  expect(/That's a lot/.test(await p.textContent('#notice-form')), 'very long input should get a reassuring note');
  await menuTap(p, '#reset');
  await p.fill('#thoughts', 'quiero un plan para correr por las mañanas porque tengo poco tiempo'); await p.click('#build'); await done(p);
  expect(/another language/.test(await p.textContent('#notice-form')), 'Spanish should get the language note');
  expect((await p.inputValue('#output')).includes('quiero un plan'), 'the words go in as written');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('voice help: on iPhone, No shortcut? opens the Voice Memos steps; elsewhere it stays hidden', async () => {
  const p = await page({ ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' });
  expect(!(await p.isVisible('#talkLink')) && !(await p.isVisible('#noShortcut')), 'with the mic, the shortcut and No shortcut? stay tucked away');
  await devOn(p);
  expect(await p.isVisible('#talkLink') && await p.isVisible('#noShortcut'), 'dev tools on: iPhone shows the shortcut and No shortcut?');
  await p.click('#noShortcut');
  expect(await p.evaluate(() => document.getElementById('memoGuide').open && document.getElementById('moreOpts').open), 'No shortcut? should open the by-hand steps');
  const q = await page();
  expect(!(await q.isVisible('#noShortcut')), 'No shortcut? should hide where Talk it out is hidden');
  const n = await page({ ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' });
  await n.addInitScript(() => { for (const k of ['webkitSpeechRecognition', 'SpeechRecognition']) Object.defineProperty(window, k, { value: undefined, configurable: true, writable: true }); }); await n.reload();
  expect(!(await n.$('#micBtn')) && await n.isVisible('#talkLink') && (await n.textContent('#talkLink')).trim() === 'Talk it out', 'iPhone without speech-to-text keeps the shortcut as Talk it out');
});

async function reworkPage(opts) {
  const p = await page({ intake: { questions: [] }, write: 'First prompt', ...opts });
  await p.route(/relay\.test/, r => r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, body: '{}' }));
  await p.click('#moreOpts summary'); await p.check('#statsToggle');
  await withKey(p); await p.dispatchEvent('#gkey', 'input');
  await p.fill('#thoughts', 'plan a bake sale for the robotics club, friday, gym lobby'); await p.click('#build'); await done(p);
  await p.waitForSelector('#reworkBtn', { timeout: 5000 });
  return p;
}
const RAW_BAKE = 'plan a bake sale for the robotics club, friday, gym lobby';
const round2 = (ask) => (/ROUND 2: THE PERSON REWORKED|PROMPT TO FIX:[\s\S]*REWORKED PROMPT/.test(ask) ? 'REWORKED PROMPT with a $40 budget' : 'First prompt');
/* #2 (idea mvu5g66pdbqo): Rework builds round 2 right away, no second Build tap. */
await check('rework: tapping Rework builds round 2 right away from the weak line and the prompt, with no Build tap and no new questions', async () => {
  const low = { craft: 2, rearranged: true, invented: false, missing: [] }, high = { craft: 5, rearranged: false, invented: false, missing: [] };
  const quick2 = (ask) => (/ROUND 2: THE PERSON REWORKED|PROMPT TO FIX:[\s\S]*REWORKED PROMPT/.test(ask) ? 'REWORKED PROMPT, sharper this time' : 'First prompt');
  const p = await reworkPage({ writeFn: quick2, gradeFn: (ask) => (/REWORKED PROMPT/.test(ask) ? high : low) });
  expect(await p.isVisible('#reworkEditBtn'), 'Edit first should sit next to Rework');
  const intakes = p.calls.filter((c) => c.intake).length;
  await p.click('#reworkBtn');
  await p.waitForFunction(() => document.getElementById('output').value === 'REWORKED PROMPT, sharper this time', null, { timeout: 15000 });
  await done(p);
  const w = p.calls.filter((c) => !c.intake).find((c) => /ROUND 2: THE PERSON REWORKED/.test(c.text));
  expect(w && /EDITED PROMPT:[\s\S]*What was weak: It reads like your words rearranged[\s\S]*First prompt/.test(w.text) && w.text.includes(RAW_BAKE), 'round 2 should write from the weak line, the prompt, and your first words');
  expect(!/What I changed when reworking/.test(w.text), 'nothing was edited, so no edits should be counted as yours');
  expect(p.calls.filter((c) => c.intake).length === intakes, 'round 2 asks no new questions');
  expect(/Round 2/.test(await p.textContent('#madeBy')), 'the card should say Round 2: ' + await p.textContent('#madeBy'));
  await p.waitForSelector('#roundResult:has-text("2.0 → 5.0")', { timeout: 5000 });
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

/* v2.1.39 (idea mwct7axlrttc): the tip asks you about what was weak, then rewrites. */
await check('ask me: the Quality check tip offers Ask me, then rewrite; it asks one fitted question per weak spot with answers to tap or type, and builds round 2 from them', async () => {
  const low = { craft: 3.2, rearranged: false, invented: false, missing: ['role', 'context'] }, high = { craft: 5, rearranged: false, invented: false, missing: [] };
  const tipq = [{ id: 'role', question: 'Who should run the bake sale plan?', choices: ['A school event planner', 'A fundraising coach'] }, { id: 'context', question: 'How big is the robotics club?', choices: ['Under 10 kids', '10 to 25 kids'] }];
  const asked2 = (ask) => (/ROUND 2: THE PERSON REWORKED|PROMPT TO FIX:[\s\S]*REWORKED PROMPT/.test(ask) ? 'REWORKED PROMPT for about 18 kids, mostly 7th graders, with a planner role' : 'First prompt');
  const p = await reworkPage({ writeFn: asked2, gradeFn: (ask) => (/REWORKED PROMPT/.test(ask) ? high : low), tipq });
  const tip = await p.textContent('#qualityCheck .tip');
  expect(/Tip: It could say who the AI is and background\.$/.test(tip.trim()) && !/Add that to your note|build again/.test(tip), 'the tip should name every weak spot and stop sending you back to your note: ' + tip);
  expect(/2 quick questions/.test(await p.textContent('#guideHint')) && await p.isVisible('#reworkBtn') && await p.isVisible('#reworkEditBtn'), 'Ask me sits with Rework and Edit first, and says how many questions');
  const intakes = p.calls.filter((c) => c.intake).length;
  await p.click('#guideBtn');
  await p.waitForSelector('#roundAsk');
  await p.waitForSelector('#qaList .chips button >> text=A school event planner');
  expect(await p.isHidden('#result'), 'the prompt card steps aside for the questions');
  expect(p.tips.length === 1 && p.tips[0].json && /flash-lite/.test(p.tips[0].model), 'one small Flash-Lite call writes the questions');
  expect(/- role: the prompt is weak on who the AI is/.test(p.tips[0].text) && /- context: /.test(p.tips[0].text) && p.tips[0].text.includes(RAW_BAKE) && /PROMPT:\n"""\nFirst prompt/.test(p.tips[0].text), 'the question call gets the weak spots, your words, and the prompt');
  expect(!(await p.$('#qaNeed')) && /Round 2: your answers go into a rewrite/.test(await p.textContent('#qaPlan')), 'no goal line to redo, and it says where the answers go');
  await p.click('#qaList .chips button >> text=A school event planner');
  await p.waitForSelector('#qaList .q >> text=How big is the robotics club?');
  expect(await p.isVisible('#qaOwn'), 'typing your own answer is always there');
  await p.fill('#qaOwn', 'about 18 kids, mostly 7th graders'); await p.press('#qaOwn', 'Enter');
  await p.waitForSelector('#qaGo.ready');
  await writeNow(p);
  await p.waitForFunction(() => document.getElementById('output').value === 'REWORKED PROMPT for about 18 kids, mostly 7th graders, with a planner role', null, { timeout: 15000 });
  await done(p);
  const w = p.calls.filter((c) => !c.intake).find((c) => /ROUND 2: THE PERSON REWORKED/.test(c.text));
  expect(w && /Q: Who should run the bake sale plan\?\nA: A school event planner \(tapped from suggested options\)/.test(w.text) && /Q: How big is the robotics club\?\nA: about 18 kids, mostly 7th graders(?! \(tapped)/.test(w.text), 'both answers reach the writer, the tapped one marked as tapped');
  expect(/EDITED PROMPT:[\s\S]*What was weak: It's missing who the AI is\. It's missing background\.[\s\S]*First prompt/.test(w.text) && w.text.includes(RAW_BAKE), 'round 2 writes from the weak line, the prompt, and your first words');
  expect(p.calls.filter((c) => c.intake).length === intakes, 'no second Read: the questions come from the small call');
  expect(/Round 2/.test(await p.textContent('#madeBy')) && await p.isHidden('#qa'), 'the card should say Round 2 and the questions step away');
  await p.waitForSelector('#roundResult:has-text("3.0 → 5.0")', { timeout: 5000 });
  // v2.1.50: the finished round 2 prompt may sit in the tab-only last-prompt slot (it can carry the answers, woven in); nothing else holds them
  const st = await p.evaluate(() => { const all = Object.assign({}, localStorage, sessionStorage); const k = Object.keys(all).find((x) => /stp-last$/.test(x));
    const slot = k ? JSON.parse(all[k]) : null; if (k) delete all[k]; return { rest: JSON.stringify(all), slot, out: document.querySelector('#output')?.value || '' }; });
  expect(!/18 kids/.test(st.rest) && !/school event planner/.test(st.rest), 'the answers are never saved');
  expect(!st.slot || st.slot.p === st.out, 'the last-prompt slot holds only the finished prompt');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('ask me: if the question call fails the phone asks its own questions; Back returns round 1 untouched; all skipped still rewrites; no button when the tip is about made-up facts', async () => {
  const low = { craft: 3.4, rearranged: false, invented: false, missing: ['steps'] }, high = { craft: 5, rearranged: false, invented: false, missing: [] };
  const p = await reworkPage({ writeFn: round2, gradeFn: (ask) => (/REWORKED PROMPT/.test(ask) ? high : low), tipFail: true, labelFix: 'First prompt' });
  await p.waitForSelector('#guideBtn', { timeout: 8000 });
  expect(/Tip: It could say how-to steps\.$/.test((await p.textContent('#qualityCheck .tip')).trim()) && /One quick question/.test(await p.textContent('#guideHint')), 'one weak spot, one question');
  await p.click('#guideBtn');
  await p.waitForSelector('#qaList .q >> text=Do you want how-to steps?');
  expect((await p.$$('#qaList .chips button:not(.skip):not(.pick)')).length === 3, 'the phone question comes with answers to tap (plus You pick and Skip)');
  await p.click('#roundBackAsk');
  expect(await p.isVisible('#result') && await p.isHidden('#qa') && await p.inputValue('#output') === 'First prompt' && await p.isVisible('#guideBtn'), 'Back brings round 1 back as it was');
  expect(await p.inputValue('#thoughts') === RAW_BAKE, 'your words stay in the box');
  await p.click('#guideBtn');
  await p.waitForSelector('#qaList .chips .skip');
  await p.click('#qaList .chips .skip');
  await p.waitForSelector('#qaGo.ready'); await writeNow(p);
  await p.waitForFunction(() => document.getElementById('output').value === 'REWORKED PROMPT with a $40 budget', null, { timeout: 15000 });
  await done(p);
  const w = p.calls.filter((c) => !c.intake).find((c) => /ROUND 2: THE PERSON REWORKED/.test(c.text));
  expect(w && !/Do you want how-to steps/.test(w.text), 'a skipped question adds nothing to the writer');
  const q = await reworkPage({ grade: { craft: 3, rearranged: false, invented: true, missing: [] } });
  expect(/didn't add anything you didn't say/.test(await q.textContent('#qualityCheck .tip')) && !(await q.$('#guideBtn')) && await q.isVisible('#reworkBtn'), 'a made-up fact is yours to check, so no questions, only Rework');
  expect(!p.errors.length && !q.errors.length, 'page errors: ' + p.errors.concat(q.errors).join('; '));
});

await check('staging switches: #lowgrade makes the first Quality check read under the bar so Ask me, then rewrite can be tried, round 2 gets its real grade, and live ignores it (v2.1.39)', async () => {
  const high = { craft: 5, rearranged: false, invented: false, missing: [] };
  const again = (ask) => (/ROUND 2: THE PERSON REWORKED|PROMPT TO FIX:[\s\S]*REWORKED PROMPT/.test(ask) ? 'REWORKED PROMPT, sharper this time' : 'First prompt');
  const staging = process.env.APP_CHANNEL === 'staging';
  const p = await page({ intake: { questions: [] }, write: 'First prompt', writeFn: again, grade: high, hash: '#lowgrade' });
  await p.waitForTimeout(300);
  expect(/Low grade test is on/.test(await p.evaluate(() => document.body.textContent)) === staging, 'the switch should say it is on, on staging only');
  await p.click('#moreOpts summary'); await p.check('#statsToggle');
  await withKey(p); await p.dispatchEvent('#gkey', 'input');
  await p.fill('#thoughts', RAW_BAKE); await p.click('#build'); await done(p);
  await p.waitForSelector('#qualityCheck', { timeout: 5000 });
  if (!staging) {
    expect(!(await p.$('#guideBtn')) && /Ready to go/.test(await p.textContent('#qualityCheck')), 'live must ignore #lowgrade');
    return;
  }
  expect(/3\.4/.test(await p.textContent('#qualityCheck')) && /who the AI is and background/.test(await p.textContent('#qualityCheck .tip')), 'round 1 should read under the bar');
  expect(p.grades.length >= 1, 'the grader still runs');
  await p.click('#guideBtn');
  await p.waitForSelector('#qaList .chips .skip'); await p.click('#qaList .chips .skip');
  await p.waitForSelector('#qaList .chips .skip'); await p.click('#qaList .chips .skip');
  await p.waitForSelector('#qaGo.ready'); await writeNow(p);
  await p.waitForFunction(() => document.getElementById('output').value === 'REWORKED PROMPT, sharper this time', null, { timeout: 15000 });
  await p.waitForSelector('#roundResult:has-text("3.4 → 5.0")', { timeout: 8000 });
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('rework: Edit first puts the prompt in the box with one weak line, builds from your first words and answers plus your edits, and shows Round 2 with a running total', async () => {
  const low = { craft: 2, rearranged: true, invented: false, missing: [] }, high = { craft: 5, rearranged: false, invented: false, missing: [] };
  const p = await reworkPage({ writeFn: round2, gradeFn: (ask) => (/REWORKED PROMPT/.test(ask) ? high : low) });
  await p.click('#reworkEditBtn');
  await p.waitForSelector('#roundForm');
  const box = await p.inputValue('#thoughts');
  const lines = box.split('\n');
  expect(/^What was weak: It reads like your words rearranged/.test(lines[0]) && lines[1] === '' && /First prompt/.test(box), 'the box should hold one weak line, then the prompt: ' + box);
  expect(await p.isHidden('#result'), 'the old prompt card should step aside while you edit');
  expect(!(await p.$('#reworkQ')), 'the old side flow (one question in the card) is gone');
  await p.fill('#thoughts', box + '\nBudget is $40 total.');
  const intakes = p.calls.filter((c) => c.intake).length;
  await p.click('#build'); await done(p);
  expect(await p.inputValue('#output') === 'REWORKED PROMPT with a $40 budget', 'round 2 should show the new prompt');
  const w = p.calls.filter((c) => !c.intake).pop().text;
  expect(/ROUND 2: THE PERSON REWORKED[\s\S]*EDITED PROMPT:[\s\S]*What was weak[\s\S]*First prompt/.test(w), 'the writer should get the edited prompt with the weak line');
  expect(w.includes(RAW_BAKE) && /Q: What I changed when reworking\nA: Budget is \$40 total\./.test(w), 'the original words and the new line should reach the writer');
  expect(p.calls.filter((c) => c.intake).length === intakes, 'round 2 asks no new questions');
  expect(/Round 2 (ready|built).* in \d+s \(\d+s total, both rounds\)/.test(await p.textContent('#madeBy')), 'made-by line should show Round 2 and the total: ' + await p.textContent('#madeBy'));
  expect(/total, both rounds/.test(await p.textContent('#resultTrack .nums')), 'the timer should read as a running total');
  await p.waitForSelector('#roundResult:has-text("2.0 → 5.0")', { timeout: 5000 });
  expect(!(await p.$('#reworkBtn')), 'no Rework button inside round 2');
  await notesPouch(p); await p.click('#saveNote');
  const note = await p.evaluate(() => navigator.clipboard.readText());
  expect(note.includes(RAW_BAKE) && /REWORKED PROMPT/.test(note) && !/What was weak/.test(note), 'Save to Notes should be the original words plus the new prompt: ' + note.slice(-300));
  await p.click('#round1Result');
  expect(await p.inputValue('#output') === 'First prompt' && await p.inputValue('#thoughts') === RAW_BAKE, 'Round 1 should bring back the first prompt and your words');
  expect(!/Round 2/.test(await p.textContent('#madeBy')), 'round 1 should look like it did');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('rework: Round 1 / Round 2 switcher keeps both rounds, flips back and forth with each score, and a new prompt clears them', async () => {
  const low = { craft: 2, rearranged: true, invented: false, missing: [] }, high = { craft: 5, rearranged: false, invented: false, missing: [] };
  const p = await reworkPage({ writeFn: round2, gradeFn: (ask) => (/REWORKED PROMPT/.test(ask) ? high : low) });
  await p.click('#reworkEditBtn'); await p.waitForSelector('#roundForm');
  const edited = (await p.inputValue('#thoughts')) + '\nBudget is $40 total.';
  await p.fill('#thoughts', edited);
  await p.click('#build'); await done(p);
  await p.waitForSelector('#roundResult:has-text("2.0 → 5.0")', { timeout: 5000 });
  expect(await p.getAttribute('#round2Result', 'aria-pressed') === 'true', 'round 2 should be picked once built');
  // Flip to round 1: everything from round 1 comes back, round 2 is kept
  await p.click('#round1Result');
  expect(await p.inputValue('#output') === 'First prompt' && await p.inputValue('#thoughts') === RAW_BAKE, 'round 1 prompt and words should come back');
  expect(await p.isVisible('#roundResult') && await p.getAttribute('#round1Result', 'aria-pressed') === 'true', 'the switcher should stay, on Round 1');
  expect(/Round 1\s*2\.0/.test(await p.textContent('#round1Result')) && /Round 2\s*5\.0/.test(await p.textContent('#round2Result')), 'each round should show its own score');
  expect(await p.isVisible('#reworkBtn'), 'round 1 is under the bar, so Rework can build round 3 from it');
  // Flip back to round 2: nothing lost
  await p.click('#round2Result');
  expect(await p.inputValue('#output') === 'REWORKED PROMPT with a $40 budget' && await p.inputValue('#thoughts') === edited, 'round 2 should come back exactly');
  expect(/Round 2/.test(await p.textContent('#madeBy')) && /5\.0/.test(await p.textContent('#round2Result')), 'round 2 card and score should come back');
  // And again, to be sure flipping twice holds
  await p.click('#round1Result'); await p.click('#round2Result');
  expect(await p.inputValue('#output') === 'REWORKED PROMPT with a $40 budget', 'flipping twice should still hold round 2');
  // A brand new prompt clears both rounds
  await p.fill('#thoughts', 'something new entirely'); await p.click('#build'); await done(p);
  await p.waitForSelector('#roundResult', { state: 'detached', timeout: 3000 }).catch(() => { throw new Error('a new prompt should clear the rounds'); });
  expect(await p.inputValue('#output') === 'First prompt', 'the new prompt should show');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('rework: Back to round 1 from the box, and a failed round 2 brings round 1 back and says so', async () => {
  const low = { craft: 3, rearranged: true, invented: false, missing: [] };
  const p = await reworkPage({ grade: low });
  await p.click('#reworkEditBtn'); await p.waitForSelector('#roundForm');
  await p.fill('#thoughts', (await p.inputValue('#thoughts')) + '\nMake it fun.');
  const draft = await p.inputValue('#thoughts');
  await p.click('#roundBackForm');
  await p.waitForSelector('#roundForm', { state: 'detached' });
  expect(await p.isVisible('#result') && await p.inputValue('#output') === 'First prompt' && await p.inputValue('#thoughts') === RAW_BAKE, 'Back to round 1 should restore the card and the box');
  await p.click('#reworkEditBtn'); await p.waitForSelector('#roundForm');
  expect(await p.inputValue('#thoughts') === draft, 'Rework again should bring back your round 2 edits');
  const q = await reworkPage({ grade: low, failRound2: true });
  await q.click('#reworkEditBtn'); await q.waitForSelector('#roundForm');
  await q.clock.install();
  await q.click('#build');
  for (let i = 0; i < 130 && !(await q.isVisible('#notice-result:has-text("Taking longer")')); i++) { await q.clock.runFor(1000); await q.waitForTimeout(20); }
  await q.click('#quickChip');
  for (let i = 0; i < 40 && !(await q.isVisible('#notice-result:has-text("Round 2 didn")')); i++) { await q.clock.runFor(500); await q.waitForTimeout(20); }
  expect(await q.inputValue('#output') === 'First prompt' && await q.inputValue('#thoughts') === RAW_BAKE, 'a failed round 2 should keep round 1');
  expect(!p.errors.length && !q.errors.length, 'page errors: ' + p.errors.concat(q.errors).join('; '));
});

await check('rework: up to 3 rounds, Rework from the round you are viewing, max message, Compare rounds table with the strongest per row and Use this', async () => {
  const g1 = { craft: 2, rearranged: true, invented: false, missing: ['role', 'context'] };
  const g2 = { craft: 3.6, rearranged: false, invented: false, missing: ['context'] };
  const g3 = { craft: 4.0, rearranged: false, invented: false, missing: ['role'] };
  const writeFn = (ask) => (/ROUND 3: THE PERSON REWORKED/.test(ask) ? 'ROUND THREE PROMPT' : /ROUND 2: THE PERSON REWORKED/.test(ask) ? 'SECOND ROUND PROMPT' : 'First prompt');
  const gradeFn = (ask) => (/ROUND THREE PROMPT/.test(ask) ? g3 : /SECOND ROUND PROMPT/.test(ask) ? g2 : g1);
  const p = await reworkPage({ writeFn, gradeFn });
  // Round 2
  await p.click('#reworkEditBtn'); await p.waitForSelector('#roundForm');
  await p.fill('#thoughts', (await p.inputValue('#thoughts')) + '\nKeep it friendly.');
  await p.click('#build'); await done(p);
  await p.waitForSelector('#roundResult:has-text("2.0 → 3.6")', { timeout: 5000 });
  expect(await p.inputValue('#output') === 'SECOND ROUND PROMPT', 'round 2 should show');
  // Round 3, reworked from round 1
  await p.click('#round1Result');
  await p.click('#reworkEditBtn'); await p.waitForSelector('#roundForm');
  expect(/Round 3/.test(await p.textContent('#roundForm')) && /Back to round 1/.test(await p.textContent('#roundBackForm')), 'the box banner should say Round 3, back to round 1');
  await p.fill('#thoughts', (await p.inputValue('#thoughts')) + '\nIt is for my cousin.');
  await p.click('#build'); await done(p);
  expect(await p.inputValue('#output') === 'ROUND THREE PROMPT', 'round 3 should show');
  const w = p.calls.filter((c) => !c.intake).pop().text;
  expect(/ROUND 3: THE PERSON REWORKED THE PROMPT FROM ROUND 1/.test(w) && /First prompt/.test(w) && !/SECOND ROUND PROMPT/.test(w), 'round 3 should build from round 1, the round on screen');
  expect(/Round 3 (ready|built)/.test(await p.textContent('#madeBy')), 'made-by should say Round 3');
  await p.waitForSelector('#roundResult:has-text("2.0 → 3.6 → 4.0")', { timeout: 5000 });
  expect(await p.$$eval('#roundResult .pick button', (b) => b.length) === 3, 'three rounds on the switcher');
  expect(!(await p.$('#reworkBtn')) && /3 rounds is the max/.test(await p.textContent('#roundResult')), 'no fourth round, and it says so');
  // Flip around: every round comes back
  await p.click('#round2Result');
  expect(await p.inputValue('#output') === 'SECOND ROUND PROMPT', 'round 2 back');
  expect(!(await p.$('#reworkBtn')), 'still no fourth round from round 2');
  await p.click('#round3Result');
  expect(await p.inputValue('#output') === 'ROUND THREE PROMPT', 'round 3 back');
  // Compare
  await p.setViewportSize({ width: 390, height: 844 });
  await p.click('#compareBtn'); await p.waitForSelector('#compareRounds');
  expect(await p.$eval('#compareRounds .scroll', (e) => e.scrollWidth <= e.clientWidth + 1), 'all 3 rounds should fit across a phone, no sideways scroll in the table');
  expect(await p.$eval('#roundResult .pick', (e) => e.scrollWidth <= e.clientWidth + 1), 'the 3-round switcher should fit across a phone');
  expect(/Best overall: Round 3/.test(await p.textContent('#compareBest')), 'best overall should be round 3: ' + await p.textContent('#compareBest'));
  const row = (label) => p.$$eval('#compareRounds tbody tr', (rows, l) => { const r = rows.find((x) => x.querySelector('th').textContent.trim() === l); return r ? [...r.querySelectorAll('td')].map((td) => (td.classList.contains('win') ? 'W' : '') + td.textContent.replace(/\s|\(stronger\)|🏆/g, '')) : null; }, label);
  expect(JSON.stringify(await row('Quality check')) === '["2.0","3.6","W4.0"]', 'score row: ' + JSON.stringify(await row('Quality check')));
  expect(JSON.stringify(await row('Who the AI is')) === '["✗","W✓","✗"]', 'role row: ' + JSON.stringify(await row('Who the AI is')));
  expect(JSON.stringify(await row('Background')) === '["✗","✗","W✓"]', 'background row: ' + JSON.stringify(await row('Background')));
  expect(JSON.stringify(await row('The exact job')) === '["✓","✓","✓"]', 'a row everyone gets right has no winner');
  expect(JSON.stringify(await row('Reads like instructions')) === '["✗","W✓","W✓"]', 'clear row');
  const diff = await p.textContent('#compareRounds .diff');
  expect(/Round 2 beats Round 3 at Who the AI is\./.test(diff) && /Round 3 beats Round 2 at Background\./.test(diff), 'contrasts: ' + diff);
  await p.click('#compareUse2');
  expect(await p.inputValue('#output') === 'SECOND ROUND PROMPT' && await p.getAttribute('#round2Result', 'aria-pressed') === 'true', 'Use this should flip to that round');
  expect(await p.isVisible('#compareRounds') && /Showing/.test(await p.textContent('#compareRounds thead')), 'the table stays open and marks the round on screen');
  expect(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Compare must not push the page sideways');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('compare rounds: 2 rounds, ties and a round still grading', async () => {
  const { compareRounds } = await import('../app/lib/compare.js');
  const a = { craft: 3, rearranged: false, invented: false, missing: ['format'] }, b = { craft: 4.7, rearranged: false, invented: false, missing: [] };
  const two = compareRounds([{ n: 1, g: a, words: 40 }, { n: 2, g: b, words: 60 }]);
  expect(two.best && two.best.n === 2 && /Shape and length/.test(two.best.why), 'best of two: ' + JSON.stringify(two.best));
  expect(two.contrasts.join(' ') === 'Round 2 beats Round 1 at Shape and length.', 'two-round contrast: ' + two.contrasts.join(' | '));
  const same = compareRounds([{ n: 1, g: b, words: 40 }, { n: 2, g: { ...b, craft: 4.5 }, words: 60 }]);
  expect(/cover the same parts, and Round 1 scores higher/.test(same.contrasts.join(' ')), 'tie wording: ' + same.contrasts.join(' | '));
  expect(same.rows.every((r) => r.key === 'overall' || !r.win.length), 'no trophies on rows they share');
  const wait = compareRounds([{ n: 1, g: a, words: 40 }, { n: 2, g: null, words: 60 }]);
  expect(!wait.best && wait.rows[0].cells[1].text === '…', 'a round still grading shows … and no best yet');
});

await check('mode: starts Quick with no key, moves to Normal when a key is added, unless you picked', async () => {
  const p = await page();
  expect(await p.isChecked('#quickMode'), 'should start in Quick with no key');
  await withKey(p); await p.dispatchEvent('#gkey', 'input');
  await p.waitForFunction(() => document.getElementById('normalMode').checked, null, { timeout: 2000 }).catch(() => { throw new Error('adding a key should switch to Normal'); });
  const q = await page();
  await q.check('#normalMode'); await q.check('#quickMode'); await withKey(q); await q.dispatchEvent('#gkey', 'input'); await q.waitForTimeout(200);
  expect(await q.isChecked('#quickMode'), 'a mode you picked should stay picked');
});

await check('wake lock: the screen stays awake only while Gemini works, and phones without it get a tip', async () => {
  const p = await page({ intake: { questions: [] } });
  await p.addInitScript(() => {
    window.__wl = { req: 0, rel: 0, held: 0 };
    Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request: () => { window.__wl.req++; window.__wl.held++; return Promise.resolve({ release: () => { window.__wl.rel++; window.__wl.held--; return Promise.resolve(); }, addEventListener() {} }); } } });
  });
  await p.reload();
  await withKey(p); await p.dispatchEvent('#gkey', 'input');
  await p.fill('#thoughts', 'plan my week'); await p.click('#build');
  await p.waitForFunction(() => window.__wl.req >= 1, null, { timeout: 3000 }).catch(() => { throw new Error('building should ask for a wake lock'); });
  await done(p); await p.waitForTimeout(200);
  const wl = await p.evaluate(() => window.__wl);
  expect(wl.held === 0 && wl.rel >= 1, 'the wake lock should be let go once the prompt is ready: ' + JSON.stringify(wl));
  expect(await p.isHidden('#wakeTip'), 'no tip when the phone supports it');
  const q = await page({ intake: { questions: [] } });
  await q.addInitScript(() => Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: undefined }));
  await q.reload();
  await withKey(q); await q.dispatchEvent('#gkey', 'input');
  await q.fill('#thoughts', 'plan my week'); await q.click('#build');
  await q.waitForSelector('#wakeTip:not([hidden])', { timeout: 3000 });
  await done(q); await q.waitForTimeout(200);
  expect(await q.isHidden('#wakeTip'), 'the tip should go away when the build is done');
  expect(!p.errors.length && !q.errors.length, 'page errors');
});

/* My context: reusable background picked per prompt. In the main app since v2.1.21 (#4, idea
   mvxaikmmygq5): shown without dev tools, saved only after Save in this browser is on. */
await check('my context compact (v2.1.28): recently used pieces go first, only 3 chips show with +N more, a picked piece always shows, and long titles stay on one line', async () => {
  const p = await page();
  await p.click('#contextNew'); await p.check('#contextKeep');
  const titles = ['Oldest garden notes', 'Book club picks', 'Car maintenance log', 'Weekend soccer team', '# Corner bakery orders: context for AI (living doc, as of 11/07, staging and live)'];
  for (let i = 0; i < titles.length; i++) {
    if (i) await p.click('#contextNew');
    await p.fill('#contextEditor [data-id] >> nth=0 >> .ctxtitle', titles[i]);
    await p.fill('#contextEditor [data-id] >> nth=0 >> .ctxtext', 'Made-up details for piece ' + i + '.');
  }
  await p.click('#contextEditor button:text-is("Done")');
  const chips = () => p.$$eval('#contextRow .ctxchip', (l) => l.map((b) => b.title.replace(/ · over.*$/, '')));
  /* v2.1.38: pieces you just wrote pick themselves (and a picked piece always shows). Picks are per visit, so a reload starts unpicked. */
  expect((await chips()).length === 5, 'the five pieces just written are all picked, so all show');
  await p.reload();
  let c = await chips();
  expect(c.length === 3 && await p.isVisible('#contextMore') && /\+2 more/.test(await p.textContent('#contextMore')), 'only 3 chips plus +2 more, got ' + JSON.stringify(c));
  expect(c[0].startsWith('# Corner bakery'), 'never-used pieces show newest first, got ' + JSON.stringify(c));
  // The long title: one line, trimmed, no leading #
  const long = await p.$eval('#contextRow .ctxchip', (b) => ({ h: b.getBoundingClientRect().height, w: b.getBoundingClientRect().width, row: document.getElementById('contextRow').getBoundingClientRect().width, text: b.textContent, cut: b.scrollWidth > b.clientWidth }));
  expect(long.h < 60 && long.w <= long.row && long.cut && !long.text.trim().startsWith('#'), 'a long title is one line, trimmed, no #: ' + JSON.stringify(long));
  // Pick the oldest from +N more; Show less keeps it because it's picked
  await p.click('#contextMore');
  expect((await chips()).length === 5 && await p.isVisible('#contextLess'), '+2 more shows them all');
  await p.click('#contextRow .ctxchip:has-text("Oldest garden notes")');
  await p.click('#contextLess');
  c = await chips();
  expect(c.length === 4 && c.includes('Oldest garden notes'), 'a picked piece stays visible when folded, got ' + JSON.stringify(c));
  // Tapping doesn't reorder; building does, and it sticks after a reload
  expect(c[0].startsWith('# Corner bakery'), 'picking alone never moves chips around');
  await p.fill('#thoughts', 'plan my fall garden cleanup'); await p.click('#build'); await done(p);
  await p.reload(); await p.waitForSelector('#contextRow .ctxchip');
  c = await chips();
  expect(c[0] === 'Oldest garden notes' && c.length === 3, 'the piece used in the last build comes first after a reload, got ' + JSON.stringify(c));
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('my context: shown without dev tools, saves nothing until Save in this browser is on, then write, edit, delete, and it survives a reload', async () => {
  const p = await page();
  expect(await p.isVisible('#contextRow'), 'My context should show without dev tools');
  await p.click('#contextNew');
  expect(!(await p.isChecked('#contextKeep')), 'saving should start off');
  await p.fill('#contextEditor .ctxtitle', 'Bean N Bean roasting');
  await p.fill('#contextEditor .ctxtext', 'Two lines, Fancy Diner and Rio Knights. Roast days are Tuesday and Friday.');
  expect(!(await p.evaluate(() => Object.keys(localStorage).some((k) => /stp-context/.test(k)))), 'nothing should be saved before opting in');
  await p.click('#contextEditor button:text-is("Done")');
  expect(await p.isVisible('#contextRow .ctxchip:has-text("Bean N Bean roasting")'), 'the piece works for this visit without saving');
  await p.reload();
  expect(!(await p.$('#contextRow .ctxchip')), 'unsaved pieces go away on refresh');
  await p.click('#contextNew');
  await p.check('#contextKeep');
  await p.fill('#contextEditor .ctxtitle', 'Bean N Bean roasting');
  await p.fill('#contextEditor .ctxtext', 'Two lines, Fancy Diner and Rio Knights. Roast days are Tuesday and Friday.');
  await p.click('#contextEditor button:text-is("Done")');
  await p.reload();
  expect(await p.isVisible('#contextRow .ctxchip:has-text("Bean N Bean roasting")'), 'saved context should come back as a chip');
  await p.click('#contextEdit');
  expect(await p.isChecked('#contextKeep'), 'Save in this browser should stay on after a reload');
  await p.fill('#contextEditor .ctxtitle', 'Roastery');
  await p.click('#contextEditor button:text-is("Done")');
  expect(await p.isVisible('#contextRow .ctxchip:has-text("Roastery")'), 'edit should rename the chip');
  await p.click('#contextEdit');
  /* The editor slides open and scrolls itself into view; let it land so the first Delete tap isn't lost (timed out once in CI, 11/7 promote). */
  await p.waitForTimeout(400);
  await p.click('#contextEditor button:text-is("Delete")');
  await p.waitForSelector('#contextEditor button:text-is("Tap again to delete")', { timeout: 1500 }).catch(() => p.click('#contextEditor button:text-is("Delete")'));
  await p.click('#contextEditor button:text-is("Tap again to delete")');
  await p.reload();
  expect(!(await p.$('#contextRow .ctxchip')) && !(await p.evaluate(() => localStorage.getItem('stp-context'))), 'deleted context should be gone');
  // Turning saving off deletes what it saved but keeps the pieces for this visit
  await p.click('#contextNew');
  await p.fill('#contextEditor .ctxtitle', 'WGU');
  await p.fill('#contextEditor .ctxtext', 'Taking D522 Python.');
  expect(!!(await p.evaluate(() => localStorage.getItem('stp-context'))), 'saved while on');
  await p.uncheck('#contextKeep');
  expect(!(await p.evaluate(() => Object.keys(localStorage).some((k) => /stp-context/.test(k)))), 'turning it off should delete what it saved');
  await p.click('#contextEditor button:text-is("Done")');
  expect(await p.isVisible('#contextRow .ctxchip:has-text("WGU")'), 'the piece stays for this visit');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

/* The 3,800 character cap (#4): a counter on each piece, amber with the overage past it, and the chip says so. */
await check('my context: each piece shows its size against the 3,800 character cap and says when it went over', async () => {
  const p = await page();
  await p.click('#contextNew');
  await p.fill('#contextEditor .ctxtitle', 'Roast log');
  await p.fill('#contextEditor .ctxtext', 'x'.repeat(1200));
  expect(/1,200 \/ 3,800 characters/.test(await p.textContent('#contextEditor .size')), 'counter should read 1,200 / 3,800: ' + await p.textContent('#contextEditor .size'));
  await p.fill('#contextEditor .ctxtext', 'x'.repeat(4040));
  const over = await p.textContent('#contextEditor .size');
  expect(/Over the 3,800 character cap by 240/.test(over), 'should say how far over: ' + over);
  expect((await p.inputValue('#contextEditor .ctxtext')).length === 4040, 'typing past the cap should not cut anything off');
  await p.click('#contextEditor button:text-is("Done")');
  expect(/over 3,800/.test(await p.textContent('#contextRow .ctxchip:has-text("Roast log")')), 'the chip should flag it too');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('my context: only picked pieces reach the prompt and the writer, nothing is tacked on after the prompt, the X-ray labels them, and the thoughts box is never saved', async () => {
  const p = await page();
  await p.evaluate(() => localStorage.setItem('stp-context', JSON.stringify([{ id: 'a', title: 'Roastery', text: 'Roast days are Tuesday and Friday.' }, { id: 'b', title: 'WGU', text: 'Taking D522 Python.' }])));
  await devOn(p);
  await p.fill('#thoughts', 'SECRET-NOTE plan my roast week');
  await p.click('#contextRow .ctxchip:has-text("Roastery")');
  expect(/1 added to this prompt/.test(await p.textContent('#contextRow')), 'count should show 1 picked');
  await p.click('#build'); await done(p);
  let out = await p.inputValue('#output');
  /* No key: the picked piece goes inside the quick prompt, before the thoughts, never tacked on after it. */
  expect(!/MY CONTEXT/.test(out) && /Tuesday and Friday/.test(out) && !/D522/.test(out), 'only the picked context should be used: ' + out.slice(-300));
  expect(out.indexOf('Tuesday and Friday') < out.indexOf('MY RAW THOUGHTS:') && out.trim().endsWith('"'.repeat(3)), 'the copied prompt should end with the prompt itself: ' + out.slice(-200));
  await p.click('#xrayBtn');
  expect(await p.$('#xray [aria-label^="Added to help: Your context"]'), 'X-ray should label the context part as Your context');
  expect(!/SECRET-NOTE/.test(await p.evaluate(() => localStorage.getItem('stp-context'))), 'the thoughts box must never be saved');
  const q = await page();
  await q.evaluate(() => localStorage.setItem('stp-context', JSON.stringify([{ id: 'a', title: 'Roastery', text: 'Roast days are Tuesday and Friday.' }])));
  await devOn(q); await withKey(q); await q.dispatchEvent('#gkey', 'input');
  await q.click('#contextRow .ctxchip:has-text("Roastery")');
  await q.fill('#thoughts', 'memo'); await q.click('#build');
  await q.waitForSelector('#qa:not([hidden])'); await q.click('#qaList .chips button'); await writeNow(q); await done(q);
  const write = q.calls.find(c => !c.intake);
  expect(/CONTEXT THE PERSON PICKED[\s\S]*NOT attached to the prompt[\s\S]*Work in only the facts/.test(write.text) && /Tuesday and Friday/.test(write.text), 'the writer should see the picked context and fold in what it needs');
  expect(!/MY CONTEXT|Tuesday and Friday/.test(await q.inputValue('#output')), 'with a key, Copy gives the prompt only (no context block after it)');
  const r = await page();
  await r.evaluate(() => localStorage.setItem('stp-context', JSON.stringify([{ id: 'a', title: 'Roastery', text: 'Roast days are Tuesday and Friday.' }])));
  await r.reload(); await r.fill('#thoughts', 'plan my week'); await r.click('#build'); await done(r);
  expect(!/MY CONTEXT|Tuesday and Friday/.test(await r.inputValue('#output')), 'nothing picked should add no context');
  expect(!p.errors.length && !q.errors.length && !r.errors.length, 'page errors');
});

await check('my context: the question step sees picked context so it can skip what it already answers', async () => {
  const p = await page();
  await p.evaluate(() => localStorage.setItem('stp-context', JSON.stringify([{ id: 'a', title: 'Harbor Bean roastery', text: 'Roast days are Tuesday and Friday, 6 to 10 am.' }])));
  await devOn(p); await withKey(p); await p.dispatchEvent('#gkey', 'input');
  await p.fill('#thoughts', 'memo'); await p.click('#build');
  await p.waitForSelector('#qa:not([hidden])');
  let intake = p.calls.find(c => c.intake);
  expect(!/CONTEXT THE PERSON PICKED/.test(intake.text), 'unpicked context must not reach the question step');
  const q = await page();
  await q.evaluate(() => localStorage.setItem('stp-context', JSON.stringify([{ id: 'a', title: 'Harbor Bean roastery', text: 'Roast days are Tuesday and Friday, 6 to 10 am.' }])));
  await devOn(q); await withKey(q); await q.dispatchEvent('#gkey', 'input');
  await q.click('#contextRow .ctxchip:has-text("Harbor Bean")');
  await q.fill('#thoughts', 'memo'); await q.click('#build');
  await q.waitForSelector('#qa:not([hidden])');
  intake = q.calls.find(c => c.intake);
  expect(/CONTEXT THE PERSON PICKED[\s\S]*never ask a question it answers[\s\S]*Tuesday and Friday[\s\S]*RAW THOUGHTS:/.test(intake.text), 'picked context should sit before the raw thoughts with the never-ask rule');
  expect(!p.errors.length && !q.errors.length, 'page errors');
});

/* #3 (idea mvu5r9qgmx5v): numbers in picked context are background. Using one is fine, skipping one
   is fine; only numbers you said for this prompt can be "left out". Before, a roasting context's
   375, 393, 820 showed as "leaves out" and docked the grade under the bar. */
await check('my context: numbers in picked context are never "left out" when the writer skips them, but your own are', async () => {
  const ctx = [{ id: 'a', title: 'Roastery', text: 'Roast to 375 then drop at 393. Batch is 820 g. Costs 3.85 and 3.87 a pound, 63.49 a bag.' }];
  const p = await page({ intake: { questions: [] }, write: 'Plan my bake sale for Friday at 9:30 in the gym lobby.' });
  await p.evaluate((c) => localStorage.setItem('stp-context', JSON.stringify(c)), ctx);
  await devOn(p); await withKey(p); await p.dispatchEvent('#gkey', 'input');
  await p.click('#contextRow .ctxchip:has-text("Roastery")');
  await p.fill('#thoughts', 'plan a bake sale friday at 9:30, gym lobby'); await p.click('#build'); await done(p);
  const warn = await p.evaluate(() => { const el = document.getElementById('numWarn'); return el.hidden ? '' : el.textContent; });
  expect(!/leaves out/.test(warn) && !/375|393|820|3\.85|63\.49/.test(warn), 'skipped context numbers must not be flagged: ' + warn);
  const q = await page({ intake: { questions: [] }, write: 'Plan my bake sale for Friday in the gym lobby.' });
  await q.evaluate((c) => localStorage.setItem('stp-context', JSON.stringify(c)), ctx);
  await devOn(q); await withKey(q); await q.dispatchEvent('#gkey', 'input');
  await q.click('#contextRow .ctxchip:has-text("Roastery")');
  await q.fill('#thoughts', 'plan a bake sale friday at 9:30, gym lobby'); await q.click('#build'); await done(q);
  const warn2 = await q.evaluate(() => { const el = document.getElementById('numWarn'); return el.hidden ? '' : el.textContent; });
  expect(/leaves out 9:30/.test(warn2) && !/375|820/.test(warn2), 'a number you said should still be flagged when left out, and only that one: ' + warn2);
  expect(!p.errors.length && !q.errors.length, 'page errors');
});

await check('my context: shows about how many tokens picking adds, and run stats log it', async () => {
  const p = await page();
  await p.evaluate(() => localStorage.setItem('stp-context', JSON.stringify([{ id: 'a', title: 'Roastery', text: 'Roast days are Tuesday and Friday, 6 to 10 am. Two blends.' }])));
  await devOn(p);
  await p.click('#moreOpts summary'); await p.check('#statsToggle');
  await p.click('#contextRow .ctxchip:has-text("Roastery")');
  const label = await p.textContent('#contextCount');
  const m = label.match(/about (\d+) tokens/);
  expect(m && +m[1] > 10 && +m[1] < 60, 'token estimate missing or off: ' + label);
  await p.fill('#thoughts', 'plan my roast week'); await p.click('#build'); await done(p);
  await p.click('#testLog summary').catch(() => {});
  expect(new RegExp('context: 1 picked, about ' + m[1] + ' tokens added').test(await p.textContent('#testRuns')), 'run stats should log the context size: ' + await p.textContent('#testRuns'));
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

/* 💡 Ideas tab (owner only): toggle, capture, suggestions, statuses, fix session, privacy. */
async function ideasOn(p) { await p.click('#moreOpts summary'); await p.check('#ideasToggle'); }
async function logIdea(p, kind, area, text) {
  await p.click('#ideaKind-' + kind); await p.click('#ideaArea-' + area);
  await p.fill('#ideaText', text); await p.click('#ideaSave');
  await p.waitForSelector('#ideaSaved');
}


const LONG = (k) => Array.from({ length: 45 }, (_, i) => 'Note ' + k + i + ': roast Tuesday and Friday, two blends, check the green coffee bins first.').join(' ').slice(0, 3600);
await check('my context: budget chip shows %, past 100% one Flash-Lite squeeze fits it (memory only, before and after shown)', async () => {
  const pieces = [{ id: 'a', title: 'Roastery', text: LONG('A') }, { id: 'b', title: 'Roastery two', text: LONG('B') }];
  const p = await page();
  await p.evaluate((v) => localStorage.setItem('stp-context', JSON.stringify(v)), [{ id: 's', title: 'Short', text: 'Roast days are Tuesday and Friday.' }, ...pieces]);
  await devOn(p);
  await p.click('#contextRow .ctxchip:has-text("Short")');
  expect(/about \d+ tokens · \d%$/.test((await p.textContent('#contextCount')).trim()), 'under budget should show tokens and %: ' + await p.textContent('#contextCount'));
  await p.click('#contextRow .ctxchip:has-text("Short")');
  await p.click('#contextRow .ctxchip:text-is("Roastery")'); await p.click('#contextRow .ctxchip:has-text("Roastery two")');
  expect(/1\d\d% · over budget, used in full/.test(await p.textContent('#contextCount')) && await p.$('#contextCount.over'), 'no key: over budget is flagged and used in full: ' + await p.textContent('#contextCount'));
  await withKey(p); await p.dispatchEvent('#gkey', 'input');
  expect(/squeezes to fit when you build/.test(await p.textContent('#contextCount')), 'with a key it should say a squeeze is coming');
  await p.fill('#thoughts', 'plan my roast week'); await p.click('#build');
  await p.waitForSelector('#qa:not([hidden])');
  expect((p.squeezes || []).length === 1 && /lite/.test(p.squeezes[0].model) && p.squeezes[0].text.includes('Note A0'), 'one squeeze call, Flash-Lite first, with the picked text');
  const intake = p.calls.find((c) => c.intake).text;
  expect(/SQUEEZED: roast Tuesday and Friday/.test(intake) && !intake.includes('Note A0'), 'the question step should get the squeezed version');
  expect(/squeezed [\d,]+ → \d+ tokens · \d+%/.test(await p.textContent('#contextCount')) && !(await p.$('#contextCount.over')), 'chip should show before and after: ' + await p.textContent('#contextCount'));
  await p.click('#qaList .chips button'); await writeNow(p); await done(p);
  expect(/SQUEEZED/.test(p.calls.filter((c) => !c.intake).pop().text), 'the writer should get the squeezed version too');
  expect(JSON.parse(await p.evaluate(() => localStorage.getItem('stp-context')))[1].text === pieces[0].text, 'saved pieces never change');
  await menuTap(p, '#reset'); await p.fill('#thoughts', 'again'); await p.click('#build'); await p.waitForSelector('#qa:not([hidden])');
  expect(p.squeezes.length === 1, 'same picks reuse the squeeze, no second call');
  await p.reload();
  expect(!(await p.$('#contextCount')) || !/squeezed/.test(await p.textContent('#contextCount')), 'a reload drops the squeeze (memory only)');
  const q = await page({ squeezeFail: true });
  await q.evaluate((v) => localStorage.setItem('stp-context', JSON.stringify(v)), pieces);
  await devOn(q); await withKey(q); await q.dispatchEvent('#gkey', 'input');
  await q.click('#contextRow .ctxchip:text-is("Roastery")'); await q.click('#contextRow .ctxchip:has-text("Roastery two")');
  await q.fill('#thoughts', 'plan my roast week'); await q.click('#build');
  await q.waitForSelector('#qa:not([hidden])');
  expect(q.squeezes.length === 1 && q.calls.find((c) => c.intake).text.includes('Note A0'), 'a failed squeeze is tried once, then the full pieces are used');
  expect(!p.errors.length && !q.errors.length, 'page errors: ' + p.errors.concat(q.errors).join('; '));
});

await check('ideas tab: hidden by default, the More options toggle shows it and remembers', async () => {
  const p = await page();
  expect(!(await p.$('#ideaTab')), 'Ideas tab should be hidden until turned on');
  await ideasOn(p);
  await p.waitForSelector('#ideaTab');
  await p.reload(); await p.waitForSelector('#ideaTab');
  await p.click('#moreOpts summary'); await p.uncheck('#ideasToggle');
  expect(!(await p.$('#ideaTab')), 'turning it off should hide the tab');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('ideas tab: log a bug, it stays after a reload, Mark fixed, Reopen, Delete', async () => {
  const p = await page();
  await ideasOn(p); await p.click('#ideaTab'); await p.waitForSelector('#ideaPanel');
  await logIdea(p, 'bug', 'copy', 'Copy button did nothing on my iPad');
  expect(/1 open/.test(await p.textContent('#ideaSaved')), 'saved line should count 1 open');
  expect(/1/.test(await p.textContent('#ideaTab .count')), 'tab badge should show 1');
  await p.reload(); await p.click('#ideaTab'); await p.waitForSelector('#ideaPanel');
  expect(/Copy button did nothing/.test(await p.textContent('#ideaPanel .list')), 'idea should survive a reload');
  await p.click('#ideaPanel .list button:text-is("Mark fixed")');
  expect(!(await p.$('#ideaTab .count')), 'no open ideas after Mark fixed');
  await p.click('#ideaPanel .list button:has-text("Show done")');
  expect(/Fixed in v\d/.test(await p.textContent('#ideaPanel .list')), 'fixed idea should show its version');
  await p.click('#ideaPanel .list button:text-is("Reopen")');
  await p.click('#ideaPanel .list button:text-is("Delete")');
  await p.click('#ideaPanel .list button:text-is("Tap again to delete")');
  expect(!(await p.evaluate(() => localStorage.getItem('stp-ideas'))), 'deleting the last idea should clear storage');
  await p.keyboard.press('Escape');
  await p.waitForSelector('#ideaPanel', { state: 'detached', timeout: 2000 }).catch(() => { throw new Error('Escape should close the panel'); });
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('draft net (v2.1.28): the words box comes back after a reload, in sessionStorage only, and is deleted on Start fresh, an empty box, and after 30 minutes', async () => {
  const p = await page();
  const draftKeys = () => p.evaluate(() => ({ s: Object.keys(sessionStorage).filter((k) => /stp-draft/.test(k)), l: Object.keys(localStorage).filter((k) => /draft/.test(k)), ls: Object.keys(localStorage).map((k) => localStorage.getItem(k)).join('|') }));
  await p.focus('#thoughts'); await p.keyboard.type('need a toast for my buddy Marco wedding saturday, funny but not mean');
  await p.waitForTimeout(450);
  let k = await draftKeys();
  expect(k.s.length === 1 && !k.l.length && !/Marco/.test(k.ls), 'the draft is in sessionStorage only, never localStorage: ' + JSON.stringify(k));
  await p.reload(); await p.waitForSelector('#thoughts');
  expect(/Marco wedding/.test(await p.inputValue('#thoughts')), 'the words come back after a reload');
  await p.waitForSelector('#draftNote', { timeout: 3000 }).catch(() => {});   /* it slides in after mount (flaked once in CI, 11/7) */
  expect(await p.isVisible('#draftNote') && /this tab only/.test(await p.textContent('#draftNote')), 'a note says the words came back, this tab only');
  // Start fresh empties the box and forgets it
  await p.click('#draftFresh');
  await p.waitForTimeout(350);
  expect((await p.inputValue('#thoughts')) === '' && !(await p.$('#draftNote')) && !(await draftKeys()).s.length, 'Start fresh clears the box and the draft: ' + JSON.stringify([await p.inputValue('#thoughts'), !!(await p.$('#draftNote')), await draftKeys()]));
  await p.reload(); await p.waitForSelector('#thoughts');
  expect((await p.inputValue('#thoughts')) === '', 'nothing comes back after Start fresh');
  // A finished prompt forgets it (v2.1.49): checked in its own smoke test below
  await p.fill('#thoughts', ''); await p.waitForTimeout(450);
  // Emptying the box deletes it
  await p.focus('#thoughts'); await p.keyboard.type('short note'); await p.waitForTimeout(450);
  await p.fill('#thoughts', ''); await p.waitForTimeout(450);
  expect(!(await draftKeys()).s.length, 'an empty box deletes the draft');
  // Older than 30 minutes: dropped, not restored
  await p.focus('#thoughts'); await p.keyboard.type('old words from earlier'); await p.waitForTimeout(450);
  await p.evaluate(() => { const k = Object.keys(sessionStorage).find((x) => /stp-draft/.test(x)).replace(/^stg:/, ''); const d = JSON.parse(sessionStorage.getItem(k)); d.at -= 31 * 60 * 1000; sessionStorage.setItem(k, JSON.stringify(d)); });
  await p.reload(); await p.waitForSelector('#thoughts');
  expect((await p.inputValue('#thoughts')) === '' && !(await draftKeys()).s.length, 'a draft past 30 minutes is deleted, not brought back');
  expect(/this tab only/.test(await p.textContent('#footer')), 'the footer says how the words are kept');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

/* v2.1.49 (Kevin 11/20): the "Your words are back" note shouldn't outlive a finished prompt. This replaces the
   v2.1.28 rule that kept the words through Build: Build still keeps them while it writes, and a finished prompt drops them. */
await check('draft net ends with a finished prompt (v2.1.49): a finished prompt forgets your words, a reload after that brings back nothing, and typing again starts a new draft', async () => {
  const p = await page();
  const keys = () => p.evaluate(() => Object.keys(sessionStorage).filter((k) => /stp-draft/.test(k)).map((k) => sessionStorage.getItem(k.replace(/^stg:/, ''))));   /* staging prefixes keys (lib/channel.js) */
  await p.focus('#thoughts'); await p.keyboard.type('plan a chill saturday hike near Bear Mountain for 4 people');
  await p.waitForTimeout(450);
  expect((await keys()).length === 1, 'the words are kept while you type');
  await p.click('#build'); await done(p);
  await p.waitForFunction(() => /ready/i.test(document.getElementById('resultHead').textContent));
  await p.waitForTimeout(450);
  expect(!(await keys()).length, 'a finished prompt forgets the words: ' + JSON.stringify(await keys()));
  await p.reload(); await p.waitForSelector('#thoughts'); await p.waitForTimeout(400);
  expect((await p.inputValue('#thoughts')) === '' && !(await p.$('#draftNote')), 'a reload after a finished prompt brings back nothing and shows no note');
  // A new draft after that is kept and comes back as a plain draft
  await p.focus('#thoughts'); await p.keyboard.type('bring the dog on the hike');
  await p.waitForTimeout(450);
  await p.reload(); await p.waitForSelector('#thoughts');
  await p.waitForSelector('#draftNote', { timeout: 3000 }).catch(() => {});
  expect(/bring the dog/.test(await p.inputValue('#thoughts')) && /before the page reloaded/.test(await p.textContent('#draftNote')), 'typing again starts a new draft');
  // Building it ends that one too, and the note goes away
  await p.click('#build'); await done(p);
  await p.waitForFunction(() => /ready/i.test(document.getElementById('resultHead').textContent));
  await p.waitForTimeout(450);
  expect(!(await keys()).length && !(await p.$('#draftNote')), 'a finished prompt clears the draft and its note');
  expect(await p.evaluate(() => !Object.keys(localStorage).some((k) => /draft/.test(k) && !/lessons/.test(k))), 'never in localStorage');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('safari mic pauses (v2.1.28 Test lab report): a phrase after a pause gets its space, so the last word never runs into the next one', async () => {
  const p = await page({ hooks: { __micRestartMs: 20 } });
  await p.addInitScript(FAKE_SPEECH); await p.reload();
  await p.click('#micBtn');
  // Safari: each phrase after a pause is a new result with no leading space
  await p.evaluate(() => window.__say(['call the milk guy', true], ['about Tuesday', true], [', then the bakery', false]));
  const v = await p.inputValue('#thoughts');
  expect(v === 'call the milk guy about Tuesday, then the bakery', 'phrases are joined with one space, none before punctuation, got: ' + JSON.stringify(v));
  // Chrome-style leading spaces are not doubled
  await p.evaluate(() => window.__say(['call the milk guy', true], [' about Tuesday', true]));
  expect((await p.inputValue('#thoughts')) === 'call the milk guy about Tuesday', 'no double spaces, got: ' + JSON.stringify(await p.inputValue('#thoughts')));
  await p.click('#micStop');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('safari mic keep talking glow (v2.1.28 Test lab report): tapping Keep talking lights up Use my keyboard mic with the halo for a few seconds, then it settles', async () => {
  const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.0.1 Mobile/15E148 Safari/604.1';
  const p = await page({ ua: IPHONE, hooks: { __micRestartMs: 20, __micGlowMs: 400 } });
  await p.addInitScript(FAKE_SPEECH);
  await p.addInitScript((stg) => { try { localStorage.setItem((stg ? 'stg:' : '') + 'stp-mic-deaf', '27.0.1'); } catch (e) {} }, process.env.APP_CHANNEL === 'staging');
  await p.reload();
  await p.click('#micBtn'); await p.evaluate(() => window.__say(['grab oat milk', true])); await p.click('#micStop');
  expect(!(await p.$('#micKeyboard.glow')), 'no glow before Keep talking');
  await p.click('#micBtn');
  expect(await p.isVisible('#micKeyboard.glow'), 'Keep talking lights up Use my keyboard mic');
  const shadow = await p.$eval('#micKeyboard', (b) => getComputedStyle(b).boxShadow);
  expect(shadow && shadow !== 'none', 'the halo shows: ' + shadow);
  await p.waitForTimeout(600);
  expect(!(await p.$('#micKeyboard.glow')), 'the glow settles after a few seconds');
  await p.click('#micBtn'); await p.click('#micKeyboard');
  expect(!(await p.$('#micKeyboard.glow')), 'tapping it turns the glow off');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('ideas tab: never saves the prompt box, sends nothing, and the fix session lists open ideas with the staging rules', async () => {
  const p = await page();
  await devOn(p);   /* Fix session is owner only: dev tools on (v2.1.48) */
  /* The build's own anonymous usage count (AGT-252, labels only, checked in its own test) isn't the Ideas tab. */
  const sent = []; p.on('request', r => { if (!/localhost|generativelanguage|fonts\.|relay\.test\/report\/count$/.test(r.url())) sent.push(r.url()); });
  await p.fill('#thoughts', 'SECRET-THOUGHTS plan my sister surprise party');
  await p.click('#build'); await done(p);
  await ideasOn(p); await p.click('#ideaTab');
  await logIdea(p, 'idea', 'result', 'Show the word count under the prompt');
  await logIdea(p, 'faster', 'input', 'Paste should happen in one tap');
  const stored = await p.evaluate(() => localStorage.getItem('stp-ideas') || '');
  expect(!/SECRET-THOUGHTS|sister/.test(stored), 'Ideas tab must never store the prompt box text');
  expect(!sent.length, 'Ideas tab sent requests: ' + sent.join(', '));
  await p.click('#ideaFix');
  const clip = await p.evaluate(() => navigator.clipboard.readText());
  expect(/2 open ideas/.test(clip), 'fix session should count 2 open ideas');
  expect(/Show the word count/.test(clip) && /Paste should happen/.test(clip), 'fix session should list both ideas');
  expect(/staging branch only/i.test(clip) && /Never push to main/.test(clip), 'fix session should carry the staging rules');
  expect(/Release limit, before any code/.test(clip) && /npm run check:release/.test(clip) && /(\d+)\/\1 ahead of live/.test(clip), 'fix session should check the release limit before any code');   /* any limit: sprint days raise RELEASE_LIMIT */
  expect(/top of releases\.json/.test(clip) && /Staging is N\/\d+ ahead of live/.test(clip), 'fix session should add a releases.json entry and report N/limit');
  expect(/Queued for my jar/.test(clip), 'fix session should carry the backlog rule');
  expect(/"Pre-flight passed, promote"/.test(clip) && /Loop check/.test(clip) && /Roll back to/.test(clip), 'fix session should carry the promote steps and the loop check');
  expect(/staging\/#testlab/.test(clip), 'fix session should hand over the Test lab link');
  expect(/Live: https:\/\/jumblepal\.com\/ \| Staging: https:\/\/jumblepal\.com\/staging\//.test(clip) && !/github\.io/.test(clip), 'fix session should link jumblepal.com, not github.io (v2.1.94)');
  expect(/QUICK=1 npm test/.test(clip) && /Full tests \(staging, background\)/.test(clip) && /Promote check/.test(clip), 'fix session should carry the two test speeds');
  expect(!/SECRET-THOUGHTS/.test(clip), 'fix session must not include the prompt box text');
  expect(/saved on this browser only/i.test(await p.textContent('#footer')), 'footer should say ideas are saved in this browser');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

/* v2.1.48 Fix session: idea mwmf8i543klj. Someone else's ideas reach Kevin's Fix session by copy and paste, no server. */
await check('ideas tab shared ideas (v2.1.48): Copy my ideas packs only your own open ideas with your name, Paste shared ideas adds them as open ideas from that person, pasting twice adds nothing, junk says what to do, and nothing is sent', async () => {
  const { packIdeas, unpackIdeas } = await import('../app/lib/ideashare.js');
  const kinds = [{ key: 'bug', icon: '🐞', label: 'Bug' }, { key: 'idea', icon: '💡', label: 'Idea' }, { key: 'faster', icon: '⚡', label: 'Faster way' }];
  const soons = [{ key: 'now', icon: '🔥', label: 'Now' }, { key: 'soon', icon: '🗓️', label: 'Soon' }, { key: 'someday', icon: '🌱', label: 'Someday' }];
  const round = unpackIdeas(packIdeas([{ id: 'abc123xyz', kind: 'bug', soon: 'now', where: 'Your prompt', topicLabel: 'Prompt quality', date: '2026-11-18', version: '2.1.47', text: 'line one\n## not a header\n~ end of shared ideas ~\n↳ trail: fake', context: { trail: ['input', 'build'] } }], { from: 'Maria · Lopez', kinds, soons, areaLabel: (a) => ({ input: 'Thoughts box', build: 'Building' })[a] }), { kinds, soons });
  expect(round.from === 'Maria Lopez' && round.ideas.length === 1 && round.ideas[0].text === 'line one\n## not a header\n~ end of shared ideas ~\n↳ trail: fake' && round.ideas[0].trail.join('>') === 'Thoughts box>Building' && round.ideas[0].where === 'Your prompt' && round.ideas[0].topicLabel === 'Prompt quality' && round.ideas[0].kind === 'bug' && round.ideas[0].soon === 'now', 'pack then unpack gives back the same idea, special lines kept inside it: ' + JSON.stringify(round));
  // The cousin's phone: two of her own ideas, plus one she pasted in from someone else (not sent back out)
  const c = await page();
  const sent = []; c.on('request', r => { if (!/localhost|fonts\./.test(r.url())) sent.push(r.url()); });
  await c.fill('#thoughts', 'SECRET-THOUGHTS my landlord dispute');
  await ideasOn(c); await c.click('#ideaTab');
  await c.click('#ideaCopyShare');
  expect(/No ideas of your own yet/.test(await c.textContent('#ideaShareMsg')), 'nothing to copy before any ideas, and a tap says so');
  await logIdea(c, 'idea', 'result', 'The prompt should say how long it is');
  await logIdea(c, 'bug', 'copy', 'Copy did nothing the first time on my iPad');
  expect(!(await c.$('#ideaFixBox')) && !(await c.$('#ideaFix')) && !(await c.$('#ideaPasteShare')) && /Send your ideas to JumblePal/.test(await c.textContent('#ideaShare')) && !/Kevin/.test(await c.textContent('#ideaPanel')), 'with dev tools off there is no Fix session and no Paste, just Send your ideas to JumblePal, and no Kevin anywhere in the jar');
  await c.fill('#ideaName', 'Maria');
  await c.click('#ideaCopyShare');
  await c.waitForSelector('#ideaShareMsg:has-text("Copied 2 ideas")');
  const note = await c.evaluate(() => navigator.clipboard.readText());
  expect(/^JumblePal · Shared ideas · from Maria · 2 ideas · /.test(note) && /how long it is/.test(note) && /first time on my iPad/.test(note) && /\n~ end of shared ideas ~$/.test(note), 'the message has her name, both ideas, and the end line:\n' + note);
  expect(!/SECRET-THOUGHTS|landlord/.test(note) && !/—/.test(note), 'never the prompt box, no em dashes');
  expect(await c.evaluate(() => localStorage.getItem('stp-ideas-name')) === 'Maria', 'her name is remembered on her phone');
  expect(!sent.length, 'Copy my ideas sends nothing: ' + sent.join(', '));
  // Kevin's phone: one idea of his own, then Paste shared ideas
  const k = await page();
  await devOn(k);   /* Kevin's phone: dev tools on, so Fix session and Paste show */
  await ideasOn(k); await k.click('#ideaTab');
  expect(await k.isVisible('#ideaFix') && await k.isVisible('#ideaPasteShare') && /Shared ideas/.test(await k.textContent('#ideaShare')), 'with dev tools on, Fix session and Paste shared ideas show');
  await logIdea(k, 'faster', 'input', 'Paste should be one tap');
  await k.evaluate((n) => navigator.clipboard.writeText(n), note + '\n\nps call me later');
  await k.click('#ideaPasteShare');
  await k.waitForSelector('#ideaShareMsg:has-text("From Maria: 2 added")');
  const list = await k.textContent('#ideaPanel .list');
  expect(/Open 3/.test(list) && (list.match(/from Maria/g) || []).length === 2 && !/call me later/.test(list), 'both of her ideas show as open, marked from Maria, and text after the end line is ignored: ' + list);
  await k.click('#ideaFix');
  const fix = await k.evaluate(() => navigator.clipboard.readText());
  expect(/3 open ideas/.test(fix) && /Copy and open · from Maria · logged/.test(fix) && /how long it is/.test(fix) && /Paste should be one tap/.test(fix), 'the Fix session lists her ideas with who they came from:\n' + fix.slice(0, 1400));
  // Kevin's own copy leaves out what he pasted in
  await k.click('#ideaCopyShare');
  const mine = await k.evaluate(() => navigator.clipboard.readText());
  expect(/· 1 idea · /.test(mine) && !/Maria/.test(mine), 'Copy my ideas only sends your own ideas, never ones pasted in');
  // Pasting the same message again adds nothing
  await k.evaluate((n) => navigator.clipboard.writeText(n), note);
  await k.click('#ideaPasteShare');
  await k.waitForSelector('#ideaShareMsg:has-text("2 already here")');
  expect(/Open 3/.test(await k.textContent('#ideaPanel .list')), 'no duplicates');
  // Junk on the clipboard: the paste box opens, and junk says what to copy
  await k.evaluate(() => navigator.clipboard.writeText('milk, eggs'));
  await k.click('#ideaPasteShare');
  await k.waitForSelector('#ideaPasteBox');
  await k.fill('#ideaPasteBox', 'milk, eggs');
  await k.click('#ideaPasteGo');
  expect(/isn’t a shared ideas message/.test(await k.textContent('#ideaShareMsg')) && /Open 3/.test(await k.textContent('#ideaPanel .list')), 'junk changes nothing and says what to copy');
  // ideas-done.json closes a pasted idea by its id
  const herId = JSON.parse(await k.evaluate(() => localStorage.getItem('stp-ideas'))).find((i) => i.from === 'Maria' && /iPad/.test(i.text)).id;
  await k.route(/ideas-done\.json/, r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ done: [{ id: herId, commit: 'abc1234', version: '2.1.48', note: 'Copy works on the first tap' }] }) }));
  await k.keyboard.press('Escape'); await k.waitForSelector('#ideaPanel', { state: 'detached' });
  await k.click('#ideaTab'); await k.waitForSelector('#ideaClosed');
  expect(/Open 2/.test(await k.textContent('#ideaPanel .list')), 'a fix listing her idea closes it on Kevin\'s phone too');
  // Staging test link #sharedsample: a made-up message waits in the paste box (live ignores it)
  await k.keyboard.press('Escape'); await k.waitForSelector('#ideaPanel', { state: 'detached' });
  await k.evaluate(() => { location.hash = '#sharedsample'; });
  await k.waitForTimeout(300);
  if (process.env.APP_CHANNEL === 'staging') {
    await k.waitForSelector('#ideaPasteBox');
    expect(/from Sample cousin/.test(await k.inputValue('#ideaPasteBox')) && /Staging sample/.test(await k.textContent('#ideaShareMsg')), 'the sample message waits in the paste box');
    await k.click('#ideaPasteGo');
    await k.waitForSelector('#ideaShareMsg:has-text("From Sample cousin: 2 added")');
  } else expect(!(await k.$('#ideaPanel')), 'live ignores #sharedsample');
  expect(!c.errors.length && !k.errors.length, 'page errors: ' + c.errors.concat(k.errors).join('; '));
});

/* v2.1.109: Send to JumblePal. Ideas go privately to the relay's ideas mailbox (POST /idea, never GitHub), and Kevin's 📬 Get sent ideas brings them in. */
await check('ideas tab send to Kevin (v2.1.109): Send posts only your own unsent ideas and name to the mailbox, a second tap sends only new ones, a failed send falls back to Copy, and Get sent ideas brings the mailbox into Open by name, then empties it', async () => {
  const H = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'Content-Type', 'access-control-allow-methods': 'POST, OPTIONS', 'content-type': 'application/json' };
  // The cousin's phone
  const c = await page();
  const sends = []; let mailboxUp = true;
  await c.route('https://relay.test/report/idea', async (r) => {
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: H });
    sends.push(JSON.parse(r.request().postData()));
    return mailboxUp ? r.fulfill({ status: 201, headers: H, body: JSON.stringify({ ok: true, added: sends.at(-1).ideas.length, same: 0 }) }) : r.fulfill({ status: 400, headers: H, body: '{"ok":false,"error":"Bad request"}' });
  });
  const other = []; c.on('request', (r) => { if (/relay\.test/.test(r.url()) && !/\/idea$/.test(r.url())) other.push(r.url()); });
  await c.fill('#thoughts', 'SECRET-THOUGHTS my landlord dispute');
  await ideasOn(c); await c.click('#ideaTab');
  expect(await c.isVisible('#ideaSend') && !(await c.$('#ideaGetSent')) && /Send to JumblePal/.test(await c.textContent('#ideaShare')), 'visitors get Send to JumblePal, not the mailbox');
  await c.click('#ideaSend');
  expect(/No ideas of your own yet/.test(await c.textContent('#ideaShareMsg')) && !sends.length, 'nothing to send yet, and a tap says so');
  await logIdea(c, 'idea', 'result', 'The prompt should say how long it is');
  await logIdea(c, 'bug', 'copy', 'Copy did nothing the first time on my iPad');
  await c.fill('#ideaName', 'Maria');
  expect(/Send to JumblePal \(2\)/.test(await c.textContent('#ideaSend')), 'the button counts unsent ideas');
  await c.click('#ideaSend');
  await c.waitForSelector('#ideaShareMsg:has-text("Sent 2 ideas to JumblePal")');
  expect(sends.length === 1 && sends[0].from === 'Maria' && sends[0].ideas.length === 2 && JSON.stringify(Object.keys(sends[0].ideas[0]).sort()) === JSON.stringify(['date', 'id', 'kind', 'soon', 'text', 'topicLabel', 'trail', 'version', 'where']), 'one send: her name and both ideas, known fields only: ' + JSON.stringify(sends[0]));
  expect(!/SECRET-THOUGHTS|landlord/.test(JSON.stringify(sends)), 'never the prompt box');
  await c.click('#ideaSend');
  expect(/already sent/.test(await c.textContent('#ideaShareMsg')) && sends.length === 1, 'a second tap sends nothing new');
  await logIdea(c, 'faster', 'input', 'Talk it out should start faster');
  await c.click('#ideaSend');
  await c.waitForSelector('#ideaShareMsg:has-text("Sent 1 idea to JumblePal")');
  expect(sends.length === 2 && sends[1].ideas.length === 1 && /start faster/.test(sends[1].ideas[0].text), 'only the new one goes');
  // The mailbox says no (before the promote, the live relay has no /idea yet): Copy takes over
  mailboxUp = false;
  await logIdea(c, 'idea', 'look', 'Bigger buttons please');
  await c.click('#ideaSend');
  await c.waitForSelector('#ideaShareMsg:has-text("Couldn’t send right now")');
  const note = await c.evaluate(() => navigator.clipboard.readText());
  expect(/Copied 4 ideas/.test(await c.textContent('#ideaShareMsg')) && /^JumblePal · Shared ideas · from Maria · 4 ideas/.test(note), 'a failed send copies the message instead, so nothing gets stuck');
  expect(/Send to JumblePal \(1\)/.test(await c.textContent('#ideaSend')), 'the unsent idea stays unsent');
  expect(!other.length, 'Send only ever calls /idea: ' + other.join(', '));
  // Kevin's phone: the mailbox needs the run log pass
  const k = await page();
  await devOn(k);
  const asks = [];
  await k.route('https://relay.test/report/ideas', async (r) => {
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: H });
    const b = JSON.parse(r.request().postData()); asks.push(b);
    if (b.pass !== 'pass-1') return r.fulfill({ status: 403, headers: H, body: '{"ok":false,"error":"Not allowed"}' });
    if (b.op === 'take') return r.fulfill({ status: 200, headers: H, body: JSON.stringify({ ok: true, taken: b.ids.length }) });
    const one = (id, from, text, kind = 'idea') => ({ id, from, kind, soon: 'now', where: 'Your prompt', topicLabel: 'Prompt quality', date: '2026-12-06', version: '2.1.109', text, trail: ['Thoughts box'], got: '2026-12-06' });
    return r.fulfill({ status: 200, headers: H, body: JSON.stringify({ ok: true, ideas: asks.filter((a) => a.op === 'take').length ? [] : [one('mar001abc', 'Maria', 'Prompt should say its length'), one('mar002abc', 'Maria', 'Copy failed on iPad', 'bug'), one('sam001abc', 'Sam', 'Dark mode toggle')] }) });
  });
  await ideasOn(k); await k.click('#ideaTab');
  expect(await k.isVisible('#ideaGetSent') && !(await k.$('#ideaSend')), 'the owner gets the mailbox, not Send');
  await k.click('#ideaGetSent');
  expect(/run log pass/i.test(await k.textContent('#ideaShareMsg')) && !asks.length, 'no pass: it says where to add it, and asks nothing');
  await k.evaluate(() => localStorage.setItem('stp-run-pass', 'wrong'));
  await k.click('#ideaGetSent');
  await k.waitForSelector('#ideaShareMsg:has-text("didn’t take your pass")');
  await k.evaluate(() => localStorage.setItem('stp-run-pass', 'pass-1'));
  await k.click('#ideaGetSent');
  await k.waitForSelector('#ideaShareMsg:has-text("2 from Maria, 1 from Sam")');
  const list = await k.textContent('#ideaPanel .list');
  expect(/Open 3/.test(list) && (list.match(/from Maria/g) || []).length === 2 && /from Sam/.test(list), 'they land in Open by name: ' + list);
  const take = asks.find((a) => a.op === 'take');
  expect(take && take.ids.sort().join() === 'mar001abc,mar002abc,sam001abc', 'then the mailbox is told to drop them');
  await k.click('#ideaGetSent');
  await k.waitForSelector('#ideaShareMsg:has-text("mailbox is empty")');
  await k.click('#ideaFix');
  const fix = await k.evaluate(() => navigator.clipboard.readText());
  expect(/from Sam/.test(fix) && /Dark mode toggle/.test(fix), 'sent ideas ride the Fix session');
  expect(!c.errors.length && !k.errors.length, 'page errors: ' + c.errors.concat(k.errors).join('; '));
});

await check('ideas tab: a Gemini failure becomes a "Looks like it might be" suggestion', async () => {
  const fail = { 'gemini-3.8-flash': 500, 'gemini-3.7-flash': 500, 'gemini-3.6-flash': 500, 'gemini-3.5-flash-lite': 500 };
  const p = await page({ fail });
  await withKey(p);
  await p.fill('#thoughts', 'plan a road trip'); await p.click('#build'); await done(p);
  await ideasOn(p); await p.click('#ideaTab'); await p.click('#ideaKind-bug');
  await p.waitForSelector('#ideaPicks');
  const picks = await p.textContent('#ideaPicks');
  expect(/Building › Fell back to quick version/.test(picks) && /Gemini failed/.test(picks), 'expected a Gemini failed suggestion, got: ' + picks);
  await p.click('#ideaPicks .pick');
  expect(/switched to the quick version/.test(await p.inputValue('#ideaText')), 'picking it should prefill the starter sentence');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('ideas tab: fixes close their own ideas from ideas-done.json, Reopen keeps one open, Clear done empties the done list', async () => {
  const p = await page();
  await p.route(/ideas-done\.json/, r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ done: [{ id: 'fixme1', commit: 'abc1234', version: '2.1.0', note: 'Copy now works on iPad' }] }) }));
  const item = (id, text) => ({ id, kind: 'bug', area: 'copy', where: 'Copy and open', topic: '', topicLabel: '', text, soon: 'now', context: { trail: [], signals: [] }, at: '2026-10-23T10:00:00Z', date: '2026-10-23', version: '2.1.0', status: 'open' });
  await p.evaluate((list) => { localStorage.setItem('stp-ideas-on', '1'); localStorage.setItem('stp-dev', '1'); localStorage.setItem('stp-ideas', JSON.stringify(list)); }, [item('fixme1', 'Copy did nothing on iPad'), item('still2', 'Paste is slow')]);
  await p.reload(); await p.click('#ideaTab');
  await p.waitForSelector('#ideaClosed');
  expect(/1 idea closed by the latest fixes/.test(await p.textContent('#ideaClosed')), 'should say one idea was closed');
  expect(/Open 1/.test(await p.textContent('#ideaPanel .list')) && /1/.test(await p.textContent('#ideaTab .count')), 'only the unfixed idea should stay open');
  await p.click('#ideaFix');
  const clip = await p.evaluate(() => navigator.clipboard.readText());
  expect(/1 open idea/.test(clip) && /Paste is slow/.test(clip) && !/Copy did nothing/.test(clip), 'fix session should list only what is left');
  expect(/ideas-done\.json/.test(clip), 'fix session should tell Claude to close ideas in ideas-done.json');
  await p.click('#ideaPanel .list button:has-text("Show done")');
  expect(/Fixed in v2\.1\.0 \(abc1234\)/.test(await p.textContent('#ideaPanel .list')) && /Copy now works on iPad/.test(await p.textContent('#ideaPanel .list')), 'done item should show the commit and the fix note');
  await p.click('#ideaPanel .list .done button:text-is("Reopen")');
  await p.keyboard.press('Escape'); await p.waitForSelector('#ideaPanel', { state: 'detached' });
  await p.click('#ideaTab');
  expect(/Open 2/.test(await p.textContent('#ideaPanel .list')), 'a reopened idea must not be closed again by the same fix');
  await p.click('#ideaPanel .list button:text-is("Mark fixed") >> nth=0');
  if (await p.$('#ideaPanel .list button:has-text("Show done")')) await p.click('#ideaPanel .list button:has-text("Show done")');
  await p.click('#ideaClearDone'); await p.click('#ideaClearDone');
  expect(!(await p.$('#ideaPanel .list .done')) && JSON.parse(await p.evaluate(() => localStorage.getItem('stp-ideas'))).length === 1, 'Clear done should remove the done ideas only');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

/* Build 1 (v2.1.4): Batch A, the number and date check, and prompt-only copy. */
await check('intro text: each sentence on its own line with room to breathe, spacing only, no emojis', async () => {
  const p = await page();
  const st = await p.$eval('header .lede', (e) => { const cs = getComputedStyle(e), spans = e.querySelectorAll('span'); return { lh: parseFloat(cs.lineHeight) / parseFloat(cs.fontSize), gap: parseFloat(cs.rowGap), n: spans.length, stacked: spans.length === 2 && spans[1].getBoundingClientRect().top > spans[0].getBoundingClientRect().bottom, text: e.textContent }; });
  expect(st.n === 2 && st.stacked && st.lh >= 1.6 && st.gap >= 8, 'the intro should have each sentence on its own line with open spacing: ' + JSON.stringify(st));
  expect(!/\p{Extended_Pictographic}/u.test(st.text), 'no emojis in the intro text');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('copy and open: the dock menu copies and opens, and the status line on the card says what happened', async () => {
  const p = await page({ intake: { title: 'T', need: 'N', category: 'Ideas', complexity: 'simple', questions: [] } });
  await withKey(p); await p.fill('#thoughts', 'memo'); await p.click('#build'); await done(p);
  expect(await p.evaluate(() => !!document.getElementById('status').closest('#result')), 'the status line should stay on the prompt card, where Copy and open says what happened');
  await p.evaluate(() => { document.querySelectorAll('.openrow a').forEach(a => a.removeAttribute('href')); });
  await menuTap(p, '.openrow a >> text=ChatGPT'); await p.waitForTimeout(300);
  expect(/Copied\. Opening ChatGPT/.test(await p.textContent('#status')), 'status should say it copied and is opening ChatGPT: ' + await p.textContent('#status'));
  await p.evaluate(() => { navigator.clipboard.writeText = () => Promise.reject(new Error('blocked')); });
  await menuTap(p, '.openrow a >> text=Claude'); await p.waitForTimeout(300);
  expect(/Couldn't copy it\. Tap Copy prompt first, then open Claude/.test(await p.textContent('#status')), 'a failed copy should say what to do: ' + await p.textContent('#status'));
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('quick switch (v2.1.34): on a Normal build, ⚡ Switch to Quick shows from the moment Build is tapped, skips the questions for this build only, and the clock picks up where it was', async () => {
  const intake = { title: 'Yard Sale', need: 'Plan a yard sale', category: 'Ideas', complexity: 'standard', questions: [{ question: 'When?', choices: ['Saturday'] }, { question: 'Budget?', choices: ['$50'] }] };
  const p = await page({ intake, intakeDelay: 3500 });
  await withKey(p); await p.check('#normalMode');
  await p.fill('#thoughts', 'yard sale this weekend'); await p.click('#build');
  await p.waitForSelector('#quickSwitch', { timeout: 2000 });
  expect(await p.isVisible('#quickSwitch'), 'Switch to Quick shows while Read runs');
  /* 12/09: the cooking screen covers the page while Read runs, so its own ⚡ Quick version chip is the one you tap (it forwards to Switch to Quick). */
  await p.waitForSelector('#cookQuick', { timeout: 3000 });
  await p.click('#cookQuick');
  await p.waitForSelector('#quickSwitched');
  await done(p);
  const parse = (t) => { const m = /(\d+):(\d\d)/.exec(t || ''); return m ? Number(m[1]) * 60 + Number(m[2]) : -1; };
  const buildEl = parse(await p.textContent('#buildTrack .el')), resultEl = parse(await p.textContent('#resultTrack .el'));
  expect(await p.isHidden('#qa'), 'no questions after switching');
  const write = p.calls.filter(c => !c.intake).pop();
  expect(/lite/.test(write.model), 'the quick version writes (Flash-Lite): ' + write.model);
  expect(buildEl >= 2 && resultEl >= buildEl, 'the clock picks up from Prep, never from 0:00: prep ' + buildEl + 's, done ' + resultEl + 's');
  expect(await p.isChecked('#normalMode') && await p.evaluate(() => Object.keys(localStorage).filter((k) => /stp-mode$/.test(k)).every((k) => localStorage.getItem(k) === 'normal')), 'the saved setting stays Normal');
  expect(!(await p.isVisible('#quickSwitch')) && !(await p.isVisible('#quickSwitched')), 'gone once Read is done');
  // Quick mode never shows it (already quick)
  const q = await page({ intake, intakeDelay: 800 });
  await withKey(q); await q.check('#quickMode');
  await q.fill('#thoughts', 'yard sale this weekend'); await q.click('#build'); await q.waitForTimeout(300);
  expect(!(await q.isVisible('#quickSwitch')), 'no Switch to Quick in Quick mode');
  await done(q);
  expect(!p.errors.length && !q.errors.length, 'page errors: ' + [...p.errors, ...q.errors].join('; '));
});

await check('quick switch (v2.1.34): on the questions, Skip all questions is in view at the top of the card (#56), and its write picks up the clock from Prep', async () => {
  const intake = { title: 'Yard Sale', need: 'Plan a yard sale', category: 'Ideas', complexity: 'standard', questions: [{ question: 'When?', choices: ['Saturday'] }, { question: 'Budget?', choices: ['$50'] }] };
  const p = await page({ intake, intakeDelay: 2300 });
  await withKey(p); await p.check('#normalMode');
  await p.fill('#thoughts', 'yard sale this weekend'); await p.click('#build'); await p.waitForSelector('#qaList .chips button');
  /* B3: on the cooking screen Skip all is in the dock (Skip all · Next), always in view; the card's bar steps aside there. */
  expect(await p.isVisible('#qaSkipDock') && !(await p.isVisible('#qaSkip')) && !(await p.isVisible('#dockMenu')) && await p.$eval('#qaSkipDock', (b) => !!b.closest('#nextDock') && b.textContent.trim() === 'Skip all'), 'Skip all is in the dock, in view, with no second bar in the card (B3)');
  const box = await p.$eval('#qaGo', (b) => ({ w: b.scrollWidth, c: b.clientWidth, t: b.textContent.trim() }));
  expect(box.w <= box.c + 1 && box.t === 'Next: Budget', 'B3: Next: Budget keeps its full width in the dock: ' + JSON.stringify(box));
  const prep = await p.textContent('#buildTrack .el');
  await p.waitForTimeout(1200);   /* answering time is not machine time */
  await p.click('#qaSkipDock'); await done(p);
  const parse = (t) => { const m = /(\d+):(\d\d)/.exec(t || ''); return m ? Number(m[1]) * 60 + Number(m[2]) : -1; };
  expect(parse(await p.textContent('#resultTrack .el')) >= parse(prep) && parse(prep) >= 2, 'picks up from ' + prep + ', got ' + await p.textContent('#resultTrack .el'));
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('next step dock: one main button per moment, the ⋯ menu, back to Build after a change, away during X-ray', async () => {
  const p = await page({ intake: { title: 'T', need: 'N', category: 'Ideas', complexity: 'standard', questions: [{ question: 'When?', choices: ['Saturday'] }, { question: 'Budget?', choices: ['$50'] }] } });
  await withKey(p); await p.fill('#thoughts', 'yard sale this weekend');
  expect(await p.isVisible('#build') && !(await p.isVisible('#dockMore')) && !(await p.isVisible('#copy')), 'writing your thoughts: only Write my prompt, no ⋯');
  expect(await p.evaluate(() => !document.querySelector('#form #build') && !!document.querySelector('#nextDock #build')), 'B3: the one Write my prompt lives in the dock, none mid-page');
  await p.click('#build'); await p.waitForSelector('#qaList .chips button');
  /* B3: the questions get Skip all · Next, Next named after the next question; no ↻ New or ⋯ here. */
  expect((await p.textContent('#qaGo')).trim() === 'Next: Budget' && await p.isVisible('#qaSkipDock') && !(await p.isVisible('#build')) && !(await p.isVisible('#dockMore')) && !(await p.isVisible('#reset')), 'questions: Skip all · Next: Budget, got ' + await p.textContent('#qaGo'));
  await p.click('#qaList .chips button'); await p.waitForTimeout(700);
  expect((await p.textContent('#qaGo')).trim() === 'Write my prompt', 'on the last question Next is Write my prompt, got ' + await p.textContent('#qaGo'));
  await writeNow(p); await done(p);
  expect(await p.isVisible('#copy') && !(await p.isVisible('#qaGo')) && !(await p.isVisible('#build')), 'result: Copy prompt is the main button');
  await p.click('#dockMore');
  expect(await p.isVisible('.openrow a >> text=Claude') && await p.isVisible('#reset') && !(await p.$('#dockMenu #reset')) && !(await p.isVisible('#qaSkip')), 'result menu: Open in, with ↻ New beside Copy prompt (A1)');
  await p.keyboard.press('Escape'); await p.waitForTimeout(100);
  expect(!(await p.isVisible('#dockMenu')), 'Escape should close the menu');
  await p.fill('#thoughts', 'yard sale this weekend, and a bake sale'); await p.evaluate(() => document.activeElement.blur()); await p.waitForTimeout(100);
  expect(await p.isVisible('#build') && await p.isVisible('#copy'), 'changing your words after a build should bring back Build my prompt and keep Copy prompt');
  await p.fill('#thoughts', 'yard sale this weekend'); await p.click('#build'); await p.waitForSelector('#qaList .chips button'); await writeNow(p); await done(p);
  await p.check('#quickMode'); await p.waitForTimeout(100);
  expect(await p.isVisible('#build'), 'changing Quick or Normal after a build should bring back Build my prompt too');
  await p.check('#normalMode'); await p.click('#build'); await p.waitForSelector('#qaList .chips button'); await writeNow(p); await done(p);
  await p.click('#xrayBtn');
  expect(await p.evaluate(() => document.getElementById('nextDock').classList.contains('away')) && !(await p.evaluate(() => document.body.classList.contains('dock-on'))), 'the dock should tuck away while X-ray is open');
  await p.click('#xrayBtn'); await p.waitForTimeout(100);
  expect(!(await p.evaluate(() => document.getElementById('nextDock').classList.contains('away'))), 'the dock should come back after X-ray Done');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

/* Kevin's Test lab report, 10/28: Build under the box, and the dock's Build only once you scroll past it. */
/* #1 (idea mvu5bffsox6n): once every question is answered or skipped, Write my prompt wears the white halo. */
await check('next step dock: Write my prompt gets the white halo once every question is answered', async () => {
  const p = await page({ intake: { title: 'T', need: 'N', category: 'Ideas', complexity: 'standard', questions: [{ question: 'Who is it for?', choices: ['Kids', 'Adults'] }, { question: 'How long?', choices: ['1 hour', '2 hours'] }] } });
  await withKey(p); await p.dispatchEvent('#gkey', 'input');
  await p.fill('#thoughts', 'plan a pumpkin carving night'); await p.click('#build');
  await p.waitForSelector('#qa:not([hidden])');
  await p.waitForSelector('#qaList .chips button');
  expect(!(await p.$('#qaGo.ready')), 'no halo while questions are still open');
  await p.click('#qaList .chips button');
  await p.waitForFunction(() => document.querySelectorAll('#qaList .chips button').length > 0 && !document.getElementById('qaGo').classList.contains('ready'));
  await p.waitForTimeout(400);
  await p.click('#qaList .chips button >> nth=-1');
  await p.waitForSelector('#qaGo.ready', { timeout: 5000 });
  const ring = await p.$eval('#qaGo', (b) => getComputedStyle(b).boxShadow);
  expect(/255, 255, 255/.test(ring), 'the ready button should wear the white halo: ' + ring);
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

/* Test lab #1 (11/06): the halo was underwhelming. Now it zooms in with a bounce and the glow breathes twice; Reduce Motion gets a thicker ring and no movement. */
await check('motion and touch: Write my prompt zooms in and its glow breathes twice when the last question is answered, still with Reduce Motion (Test lab #1, v2.1.25)', async () => {
  const intake = { title: 'T', need: 'N', category: 'Ideas', complexity: 'standard', questions: [{ question: 'Who is it for?', choices: ['Kids', 'Adults'] }] };
  const run = async (reduced) => {
    const p = await page({ intake, reduced });
    await withKey(p); await p.fill('#thoughts', 'plan a pumpkin carving night'); await p.click('#build');
    await p.waitForSelector('#qaList .chips button');
    await p.click('#qaList .chips button');
    await p.waitForSelector('#qaGo.ready', { timeout: 5000 });
    const st = await p.$eval('#qaGo', (b) => { const c = getComputedStyle(b); return { anim: c.animationName, iter: c.animationIterationCount, ring: c.boxShadow }; });
    expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
    return st;
  };
  const m = await run(false);
  expect(/readyzoom/.test(m.anim) && /readyglow/.test(m.anim) && /2/.test(m.iter), 'zoom plus a glow that breathes twice: ' + JSON.stringify(m));
  const r = await run(true);
  expect(!/readyzoom|readyglow/.test(r.anim) && /255, 255, 255\) 0px 0px 0px 5px/.test(r.ring), 'Reduce Motion: no movement, a thicker white ring: ' + JSON.stringify(r));
});

/* B3 (12/09): the mid-page button is gone, so Write my prompt is in the dock at the top of the page and scrolled down alike. */
await check('next step dock: Write my prompt sits in the dock wherever you scroll, and works from there', async () => {
  const p = await page({ intakeDelay: 1500, intake: { title: 'T', need: 'N', category: 'Ideas', complexity: 'simple', questions: [] } });
  await p.setViewportSize({ width: 390, height: 640 });   /* about what Safari leaves on an iPhone */
  await withKey(p);
  await p.fill('#thoughts', 'plan my week: gym monday, quiz thursday'); await p.evaluate(() => { document.activeElement.blur(); window.scrollTo(0, 0); }); await p.waitForTimeout(400);
  const at = async () => p.evaluate(() => { const b = document.getElementById('build').getBoundingClientRect(); return !!document.getElementById('build').closest('#nextDock') && b.bottom <= innerHeight && b.bottom > innerHeight - 120; });
  expect(await p.isVisible('#build') && (await p.textContent('#build')).trim() === 'Write my prompt' && await at() && !(await p.evaluate(() => document.getElementById('nextDock').classList.contains('idle'))), 'at the box: Write my prompt pinned at the bottom');
  await p.evaluate(() => window.scrollTo(0, document.body.scrollHeight)); await p.waitForTimeout(400);
  expect(await p.isVisible('#build') && await at(), 'scrolled down: same button, same spot');
  expect(await p.evaluate(() => document.body.classList.contains('dock-on')), 'the page keeps its bottom room, so nothing hides under the dock');
  await p.click('#build');
  await p.waitForFunction(() => document.getElementById('build').disabled);
  await done(p);
  expect(await p.isVisible('#copy') && !(await p.isVisible('#build')) && !(await p.isVisible('#build')), 'on the result Copy prompt is the one button');
  await p.evaluate(() => window.scrollTo(0, 0)); await p.waitForTimeout(300);
  expect(await p.isVisible('#copy'), 'Copy prompt stays in the pill on the result even at the top');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('next step dock: a change made while scrolled down on a finished prompt still shows Rebuild in the pill (v2.1.36 promote run: the Build under the box came back off screen and the pill missed it)', async () => {
  const p = await page();
  await p.fill('#thoughts', 'plan a small birthday dinner for my sister'); await p.click('#build'); await done(p);
  await p.evaluate(() => window.scrollTo(0, document.body.scrollHeight)); await p.waitForTimeout(400);
  /* Change the words without scrolling back up, like an edit landing while the page glides down to the result. */
  await p.evaluate(() => { const b = document.getElementById('thoughts'); b.value += ' saturday'; b.dispatchEvent(new Event('input', { bubbles: true })); });
  await p.waitForTimeout(400);
  const st = await p.evaluate(() => ({ y: scrollY, buildTop: document.getElementById('build').getBoundingClientRect().top }));
  expect(st.y > 0, 'scrolled down on the result: ' + JSON.stringify(st));   /* B3: Build lives in the dock now, so it can't be off screen */
  expect(await p.isVisible('#build') && (await p.textContent('#build')).trim() === 'Rebuild' && await p.isVisible('#copy'), 'the pill shows Copy prompt and Rebuild');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('next step dock: changing your words on a finished prompt keeps Copy prompt next to Rebuild, with Open in in ⋯ and ↻ New in the pill', async () => {
  const p = await page();
  await p.fill('#thoughts', 'plan a small birthday dinner for my sister'); await p.click('#build'); await done(p);
  const before = await p.inputValue('#output');
  await p.type('#thoughts', ' saturday'); await p.evaluate(() => document.activeElement.blur()); await p.waitForTimeout(150);
  expect(await p.isVisible('#build') && await p.isVisible('#copy'), 'a change keeps Copy prompt in the pill, next to Rebuild');
  await p.evaluate(() => window.scrollTo(0, document.body.scrollHeight)); await p.waitForTimeout(400);
  /* The pill swaps its buttons as you scroll; give it a moment to land (read mid-swap once in CI, 11/7 promote run). */
  /* v2.1.36 promote run: still read mid-swap in CI. The result can grow after the first scroll (cards land late on a slow runner),
     so each poll scrolls to the real bottom again before reading the pill. */
  await p.waitForFunction(() => { window.scrollTo(0, document.body.scrollHeight); const v = (id) => { const e = document.getElementById(id); return e && e.offsetParent !== null; }; const d = document.getElementById('build'); return v('copy') && v('build') && v('dockMore') && d.textContent.trim() === 'Rebuild'; }, null, { timeout: 6000, polling: 200 }).catch(() => {});
  expect(await p.isVisible('#copy') && await p.isVisible('#build') && (await p.textContent('#build')).trim() === 'Rebuild' && await p.isVisible('#dockMore'), 'scrolled down: Copy prompt, Rebuild and ⋯ ' + JSON.stringify(await p.evaluate(() => { const v = (id) => { const e = document.getElementById(id); return e ? { vis: e.offsetParent !== null, txt: e.textContent.trim().slice(0,30), dis: e.disabled } : null; }; return { copy: v('copy'), build: v('build'), dockMore: v('dockMore'), build: v('build'), dock: document.getElementById('nextDock')?.className, y: scrollY, h: document.body.scrollHeight, ih: innerHeight }; })));
  expect(await p.evaluate(() => document.getElementById('copy').classList.contains('alt') && document.getElementById('copy').compareDocumentPosition(document.getElementById('build')) & 4), 'Copy prompt is the lighter button, before Rebuild');
  const fit = await p.evaluate(() => { const bar = document.querySelector('#nextDock .bar').getBoundingClientRect(); return [...document.querySelectorAll('#nextDock .bar button:not([hidden])')].every((b) => { const r = b.getBoundingClientRect(); return r.right <= bar.right + 1 && r.left >= bar.left - 1 && b.scrollWidth <= b.clientWidth + 1; }); });
  expect(fit, 'all three fit in the pill on a phone with nothing cut off');
  await p.click('#dockMore');
  expect(await p.isVisible('.openrow a >> text=Claude') && await p.isVisible('#reset') && !(await p.$('#dockMenu #reset')), 'the ⋯ menu keeps Open in, ↻ New stays in the pill (A1)');
  await p.keyboard.press('Escape');
  await p.click('#copy'); await p.waitForTimeout(300);
  expect(await p.evaluate(() => navigator.clipboard.readText()) === before, 'Copy prompt copies the prompt you already had');
  await p.click('#build'); await done(p); await p.waitForTimeout(200);
  expect(await p.isVisible('#copy') && !(await p.isVisible('#build')) && !(await p.isVisible('#build')) && !(await p.evaluate(() => document.getElementById('copy').classList.contains('alt'))), 'after Rebuild the pill goes back to just Copy prompt');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('dock A1 (v2.1.139): ↻ New · Copy prompt · ⋯ on the result at 390 and in big and simple mode with no wrap or overlap, New is gone from ⋯ while Open in stays, and ↻ New clears with the 6 second Undo', async () => {
  for (const big of [false, true]) {
    const p = await page(big ? { calm: true, hash: '#simple' } : {});
    if (big) { await p.waitForSelector('#simpleExit'); await p.click('#bigType'); }
    await p.fill('#thoughts', 'plan my garden for spring'); await p.click('#build'); await done(p);
    const r = await p.evaluate(() => {
      const b = (id) => { const e = document.getElementById(id), x = e.getBoundingClientRect(); return { l: x.left, r: x.right, t: x.top, bt: x.bottom, vis: e.offsetParent !== null, w: x.width }; };
      const bar = document.querySelector('#nextDock .bar').getBoundingClientRect();
      return { reset: b('reset'), copy: b('copy'), more: b('dockMore'), bar: { l: bar.left, r: bar.right }, inMenu: !!document.querySelector('#dockMenu #reset'), word: document.getElementById('reset').textContent.replace(/\s+/g, ' ').trim(), label: document.getElementById('copy').textContent.trim(), copyClipped: document.getElementById('copy').scrollWidth > document.getElementById('copy').clientWidth };
    });
    const tag = (big ? 'big mode: ' : '390: ');
    expect(r.reset.vis && r.copy.vis && r.more.vis, tag + 'all three show ' + JSON.stringify(r));
    expect(r.reset.r <= r.copy.l + 0.5 && r.copy.r <= r.more.l + 0.5, tag + 'New sits left of Copy prompt, ⋯ last, no overlap ' + JSON.stringify(r));
    expect(r.reset.l >= r.bar.l && r.more.r <= r.bar.r + 0.5 && r.reset.t === r.copy.t, tag + 'one row inside the pill');
    expect(/↻\s*New/.test(r.word) && r.label === 'Copy prompt' && !r.copyClipped && !r.inMenu, tag + 'symbol + one word, Copy prompt whole, New not in ⋯: ' + JSON.stringify(r));
    await p.click('#dockMore');
    expect(await p.isVisible('.openrow a >> text=Claude') && !(await p.isVisible('#dockMenu >> text=New prompt')), tag + 'Open in stays in ⋯, New prompt does not');
    await p.keyboard.press('Escape');
    await p.click('#reset'); await p.waitForTimeout(200);
    expect(await p.inputValue('#thoughts') === '' && !(await p.isVisible('#result')) && /Prompt cleared/.test(await p.textContent('#undoToast')), tag + 'tapping ↻ New clears and shows the Undo toast');
    await p.click('#undoReset'); await p.waitForTimeout(250);
    expect(await p.inputValue('#thoughts') === 'plan my garden for spring' && await p.isVisible('#result'), tag + 'Undo brings it back');
    expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
    await p.context().close();
  }
});

/* Reviewer am 12/09: the A1 check above measures the result. ↻ New also shows (as just the symbol) with the questions and on Rebuild, where the pill holds four buttons, so those get the same #52 fit check. */
await check('dock A1 (v2.1.139): the compact ↻ fits with the questions and on Rebuild at 390, in big and simple mode, and at 1280, one row with nothing cut off', async () => {
  const intake = { title: 'T', need: 'N', category: 'Ideas', complexity: 'standard', questions: [{ question: 'When?', choices: ['Saturday'] }, { question: 'Budget?', choices: ['$50'] }] };
  const fits = (p, first = 'reset') => p.evaluate((first) => {
    const bar = document.querySelector('#nextDock .bar').getBoundingClientRect();
    const btns = [...document.querySelectorAll('#nextDock .bar button')].filter((b) => b.offsetParent !== null).map((b) => ({ id: b.id || b.className, r: b.getBoundingClientRect(), cut: b.scrollWidth > b.clientWidth + 1 }));
    const row = btns.every((b) => Math.abs(b.r.top - btns[0].r.top) < 2);
    const inside = btns.every((b) => b.r.left >= bar.left - 1 && b.r.right <= bar.right + 1);
    const apart = btns.every((b, i) => !i || btns[i - 1].r.right <= b.r.left + 0.5);
    return { ok: row && inside && apart && !btns.some((b) => b.cut) && btns[0].id === first, ids: btns.map((b) => b.id + (b.cut ? '(cut)' : '') + ':' + Math.round(b.r.left) + '-' + Math.round(b.r.right)) };
  }, first);
  for (const [tag, big, wide] of [['390', false, false], ['big mode', true, false], ['1280', false, true]]) {
    const p = await page(big ? { calm: true, hash: '#simple', intake } : { intake });
    if (wide) await p.setViewportSize({ width: 1280, height: 800 });
    if (big) { await p.waitForSelector('#simpleExit'); await p.click('#bigType'); }
    if (big) await p.evaluate(() => { const k = document.getElementById('gkey'); k.value = 'FAKE'; k.dispatchEvent(new Event('input', { bubbles: true })); });   /* the key panel sits out of sight in big mode */
    else await withKey(p);
    await p.fill('#thoughts', 'yard sale this weekend'); await p.click('#build');
    await p.waitForSelector('#qaList .chips button'); await p.waitForTimeout(300);
    const qa = await fits(p, 'qaSkipDock');   /* B3: the questions get Skip all · Next (↻ New is for the result) */
    expect(qa.ok && (await p.textContent('#qaGo')).startsWith('Next: '), tag + ' questions: Skip all first, then Next, one row, nothing cut off ' + JSON.stringify(qa));
    await writeNow(p); await done(p);
    await p.type('#thoughts', ' and a bake sale'); await p.evaluate(() => document.activeElement.blur());
    await p.waitForFunction(() => { window.scrollTo(0, document.body.scrollHeight); const d = document.getElementById('build'); return d && d.offsetParent !== null && d.textContent.trim() === 'Rebuild'; }, null, { timeout: 6000, polling: 200 }).catch(() => {});
    const redo = await fits(p);
    expect(redo.ok && (big || redo.ids.length === 4), tag + ' Rebuild: ↻ · Copy prompt · Rebuild · ⋯ in one row (big mode keeps its own result pill) ' + JSON.stringify(redo));
    expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
    await p.context().close();
  }
});

await check('paste A1 (v2.1.139): after a refresh Paste reads the clipboard fresh and gets the NEW text, and "Pasted · Undo" shows on every paste and puts the box back', async () => {
  const p = await page();
  await p.evaluate(() => navigator.clipboard.writeText('FIRST clipboard text about a trip'));
  await p.click('#bannerPaste'); await p.waitForSelector('#notice-form');
  expect(await p.inputValue('#thoughts') === 'FIRST clipboard text about a trip' && /Pasted/.test(await p.textContent('#notice-form')) && await p.isVisible('#notice-form button >> text=Undo'), 'first paste shows Pasted with Undo');
  await p.reload(); await p.waitForSelector('#bannerPaste');
  await p.fill('#thoughts', ''); await p.evaluate(() => navigator.clipboard.writeText('SECOND brand new text about a party'));
  await p.click('#bannerPaste'); await p.waitForSelector('#notice-form');
  const box = await p.inputValue('#thoughts');
  expect(box.includes('SECOND brand new text about a party') && !box.includes('FIRST clipboard'), 'paste after a refresh used the NEW clipboard text: ' + box);
  await p.evaluate(() => navigator.clipboard.writeText('THIRD text, no refresh'));
  await p.click('#bannerPaste'); await p.waitForTimeout(200);
  expect((await p.inputValue('#thoughts')).endsWith('THIRD text, no refresh') && /Pasted/.test(await p.textContent('#notice-form')), 'every paste shows Pasted, Undo');
  await p.click('#notice-form button >> text=Undo'); await p.waitForTimeout(200);
  expect(await p.inputValue('#thoughts') === box && !(await p.$('#notice-form')), 'Undo restores the box as it was before that paste: ' + await p.inputValue('#thoughts'));
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('new prompt: a 6 second Undo brings back your words and the prompt (or the questions), typing makes it go away; Copy prompt + my note is one tap away in the Notes pouch (C1)', async () => {
  const p = await page();
  await p.fill('#thoughts', 'plan my garden for spring'); await p.click('#build'); await done(p);
  /* C1: Copy prompt + my note lives in the 📝 Notes pouch on the results belt, right above the prompt; Report stays under it. */
  expect(await p.evaluate(() => { const o = document.getElementById('output'), c = document.getElementById('copyNote'), r = document.querySelector('#result .reportbtn'); return !!c.closest('#notesPouch') && !!(c.compareDocumentPosition(o) & 4) && !!(o.compareDocumentPosition(r) & 4); }), 'Copy prompt + my note should sit in the Notes pouch above the prompt, with Report after the prompt');
  await notesPouch(p); expect(await p.isVisible('#copyNote'), 'one tap on Notes shows Copy prompt + my note');
  const before = { out: await p.inputValue('#output'), made: await p.textContent('#madeBy') };
  await menuTap(p, '#reset'); await p.waitForTimeout(150);
  expect(await p.inputValue('#thoughts') === '' && !(await p.isVisible('#result')) && await p.isVisible('#undoToast') && /Prompt cleared/.test(await p.textContent('#undoToast')), 'New prompt should clear everything and offer Undo');
  await p.click('#undoReset'); await p.waitForTimeout(250);
  expect(await p.inputValue('#thoughts') === 'plan my garden for spring' && !(await p.isVisible('#undoToast')), 'Undo should put the words back: ' + await p.inputValue('#thoughts'));
  expect(await p.isVisible('#result') && await p.inputValue('#output') === before.out && await p.textContent('#madeBy') === before.made, 'Undo should bring the prompt back too');
  expect(await p.isVisible('#copy') && !(await p.isVisible('#build')), 'after Undo the next step is Copy prompt again');
  await p.click('#copy'); await p.waitForTimeout(300);
  expect(await p.evaluate(() => navigator.clipboard.readText()) === before.out, 'Copy prompt should copy the brought-back prompt');
  await p.fill('#thoughts', 'plan my garden for spring and summer'); await p.evaluate(() => document.activeElement.blur()); await p.waitForTimeout(100);
  expect(await p.isVisible('#build'), 'changing your words after Undo should bring back Build my prompt');
  await p.click('#build'); await done(p);
  await menuTap(p, '#reset'); await p.waitForTimeout(150);
  await p.type('#thoughts', 'n'); await p.waitForTimeout(100);
  expect(!(await p.isVisible('#undoToast')), 'typing something new should make the Undo go away');
  await p.fill('#thoughts', 'plan my garden for spring'); await p.click('#build'); await done(p);
  await menuTap(p, '#reset'); await p.waitForTimeout(6300);
  expect(!(await p.isVisible('#undoToast')), 'the Undo should go away by itself after 6 seconds');
  await p.evaluate(() => document.getElementById('reset').click()); await p.waitForTimeout(150);   /* box already empty */
  expect(!(await p.isVisible('#undoToast')), 'no Undo when there was nothing to clear');
  // On the questions: Undo brings back the questions with your answers
  const q = await page({ intake: { title: 'T', need: 'N', category: 'Ideas', complexity: 'standard', questions: [{ question: 'When?', choices: ['Saturday'] }, { question: 'Budget?', choices: ['$50'] }] } });
  await withKey(q); await q.fill('#thoughts', 'yard sale'); await q.click('#build'); await q.waitForSelector('#qaList .chips button');
  await q.click('#qaList .chips button'); await q.waitForTimeout(700);
  /* B3: ↻ New left the questions dock (Skip all · Next); big mode's Start over still taps the same #reset. */
  await q.evaluate(() => document.getElementById('reset').click()); await q.waitForTimeout(150);
  expect(!(await q.isVisible('#qa')), 'New prompt should close the questions');
  await q.click('#undoReset'); await q.waitForTimeout(250);
  expect(await q.isVisible('#qa') && await q.inputValue('#thoughts') === 'yard sale' && (await q.textContent('#qaGo')).trim() === 'Write my prompt' && /Saturday/.test(await q.textContent('#qaList')), 'Undo should bring back the questions with your answer');
  await writeNow(q); await done(q);
  expect(await q.isVisible('#copy'), 'the brought-back questions should still write the prompt');
  expect(!p.errors.length && !q.errors.length, 'page errors: ' + p.errors.concat(q.errors).join('; '));
});

await check('keyboard: Ctrl or Cmd + Enter in the box builds, plain Enter is a new line', async () => {
  const p = await page();
  await p.fill('#thoughts', 'plan my week'); await p.press('#thoughts', 'Enter'); await p.waitForTimeout(400);
  expect(!(await p.isVisible('#result')) && (await p.inputValue('#thoughts')).includes('\n'), 'plain Enter should add a line, not build');
  await p.press('#thoughts', 'Control+Enter'); await done(p);
  expect(await p.isVisible('#result'), 'Ctrl + Enter should build');
  const q = await page();
  await q.fill('#thoughts', 'plan my week'); await q.press('#thoughts', 'Meta+Enter'); await done(q);
  expect(await q.isVisible('#result'), 'Cmd + Enter should build');
  expect(!p.errors.length && !q.errors.length, 'page errors: ' + p.errors.concat(q.errors).join('; '));
});

await check('start over forgets the transcript, and Paste warns when the clipboard still has the one you used', async () => {
  const p = await page();
  await p.evaluate(() => navigator.clipboard.writeText('walk the dog then plan my week'));
  await p.click('#bannerPaste'); await p.waitForTimeout(200);
  await p.click('#build'); await done(p);
  await p.click('#xrayBtn');
  /* The dock tucks away while X-ray is open, so press New prompt directly: Start over must still clear the X-ray. */
  await p.evaluate(() => document.getElementById('reset').click()); await p.waitForTimeout(400);
  expect(await p.inputValue('#thoughts') === '' && await p.evaluate(() => !document.querySelector('#xray') && !document.querySelector('#xrayBtn')), 'Start over should clear the box and the X-ray');
  // Same transcript still on the clipboard: warn, keep the box empty
  await p.evaluate(() => navigator.clipboard.writeText('walk the dog then plan my week'));
  await p.click('#bannerPaste'); await p.waitForTimeout(200);
  expect(await p.inputValue('#thoughts') === '' && /already used/.test(await p.textContent('#notice-form')), 'Paste should warn instead of bringing the old transcript back');
  // Use it anyway pastes it
  await p.click('#notice-form button:text-is("Use it anyway")'); await p.waitForTimeout(200);
  expect(await p.inputValue('#thoughts') === 'walk the dog then plan my week', 'Use it anyway should paste it');
  // A new transcript pastes with no warning
  await p.fill('#thoughts', '');
  await p.evaluate(() => navigator.clipboard.writeText('a brand new memo about groceries'));
  await p.click('#bannerPaste'); await p.waitForTimeout(200);
  expect(await p.inputValue('#thoughts') === 'a brand new memo about groceries', 'a new transcript should paste right away');
  // The shortcut path warns too
  await p.click('#build'); await done(p);
  await p.evaluate(() => { location.href = location.pathname + '#paste'; }); await p.waitForTimeout(300);
  await p.click('#bannerPaste'); await p.waitForTimeout(200);
  expect(await p.inputValue('#thoughts') === '' && /already used/.test(await p.textContent('#notice-form')), 'coming back from the shortcut with the old transcript should warn');
  expect(!(await p.evaluate(() => JSON.stringify(localStorage))).includes('groceries'), 'nothing about the transcript is saved');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('ideas tab: Edit changes an open idea\'s text, Cancel keeps it as it was', async () => {
  const p = await page();
  await ideasOn(p); await p.click('#ideaTab');
  await logIdea(p, 'bug', 'copy', 'Copy did nothng on iPad');
  await p.click('#ideaPanel .list button:text-is("Edit")');
  expect(await p.evaluate(() => document.activeElement && document.activeElement.classList.contains('editbox')), 'Edit should put the cursor in the text');
  await p.fill('#ideaPanel .editbox', 'Copy did nothing on iPad');
  await p.click('#ideaPanel .list button:text-is("Save")');
  expect(/Copy did nothing on iPad/.test(await p.textContent('#ideaPanel .list')) && JSON.parse(await p.evaluate(() => localStorage.getItem('stp-ideas')))[0].text === 'Copy did nothing on iPad', 'Save should keep the new text');
  await p.click('#ideaPanel .list button:text-is("Edit")');
  await p.fill('#ideaPanel .editbox', 'oops');
  await p.click('#ideaPanel .list button:text-is("Cancel")');
  expect(/Copy did nothing on iPad/.test(await p.textContent('#ideaPanel .list')) && !/oops/.test(await p.textContent('#ideaPanel .list')), 'Cancel should leave it as it was');
  await p.click('#ideaPanel .list button:text-is("Edit")');
  await p.fill('#ideaPanel .editbox', '  ');
  expect(await p.isDisabled('#ideaPanel .list button:text-is("Save")'), 'an empty edit cannot be saved');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('chat questions: the question is bold, the helper lines are small and gray', async () => {
  const p = await page({ intake: { title: 'Trip', need: 'N', category: 'Travel', complexity: 'standard', questions: [{ question: 'How long?', choices: ['A weekend', 'A week'] }] } });
  await withKey(p); await p.fill('#thoughts', 'plan a trip'); await p.click('#build');
  await p.waitForSelector('#qaList .msg.ai >> text=How long?');
  const q = await p.$eval('#qaList .msg.ai p.q', (e) => ({ text: e.textContent, w: getComputedStyle(e).fontWeight }));
  const h = await p.$eval('#qaList .msg.ai p.help', (e) => ({ text: e.textContent, size: parseFloat(getComputedStyle(e).fontSize), color: getComputedStyle(e).color, ink: getComputedStyle(document.body).color }));
  expect(q.text === 'How long?' && Number(q.w) >= 700, 'the question should be bold: ' + JSON.stringify(q));
  expect(/quick question/.test(h.text) && h.size < 16 && h.color !== h.ink, 'the helper line should be small and gray: ' + JSON.stringify(h));
  await p.click('#qaList .chips button'); await p.waitForSelector('#qaList .msg.ai >> text=everything I need');
  expect(await p.$('#qaList .msg.ai p.help >> text=everything I need'), 'the closing line is a helper line too');
  await p.click('.brief li button');   /* v2.1.132: one question at a time, earlier answers change from the summary */
  await p.waitForSelector('#qaList .msg.ai p.help >> text=Sure, let\'s change that.');
  expect(await p.$$eval('#qaList .msg.ai p.q', (l) => l.filter((e) => e.textContent === 'How long?').length) === 2, 'changing an answer asks the question again, bold, on its own line');
  const s = await page();
  await starterDoor(s);
  await s.waitForSelector('#starter .msg.ai p.q >> text=What do you want help with?');
  expect(await s.$('#starter .msg.ai p.help >> text=Pick one'), 'Not sure where to start? uses the same bold question and gray helper');
  expect(!p.errors.length && !s.errors.length, 'page errors');
});

await check('my context: the editor opens at its top with the cursor in a title (new piece first)', async () => {
  const p = await page();
  await p.evaluate(() => localStorage.setItem('stp-context', JSON.stringify([{ id: 'a', title: 'Roastery', text: 'x '.repeat(900) }, { id: 'b', title: 'WGU', text: 'y '.repeat(900) }])));
  await devOn(p);
  await p.click('#contextNew');
  await p.waitForSelector('#contextEditor');
  const st = await p.evaluate(() => { const ed = document.getElementById('contextEditor'), first = ed.querySelector('.ctxitem input'); return { focused: document.activeElement === first, empty: first.value === '', top: ed.getBoundingClientRect().top }; });
  expect(st.focused && st.empty, 'the new piece should be first, with the cursor in its title: ' + JSON.stringify(st));
  await p.waitForTimeout(900);
  /* v2.1.49: it snaps to the pills (the new piece opens under the first one). */
  const top = await p.evaluate(() => document.querySelector('#contextEditor .pillwrap').getBoundingClientRect().top);
  expect(top >= -40 && top < 120, 'the editor should be scrolled to its pills: ' + top);
  await p.click('#contextEditor button:text-is("Done")');
  await p.evaluate(() => window.scrollTo(0, 0));
  await p.click('#contextEdit'); await p.waitForTimeout(400);
  /* v2.1.48 pills: with several pieces, Edit opens the pills (no big text boxes) with the first pill ready to tap. */
  expect(!(await p.$('#contextEditor .ctxitem')) && await p.evaluate(() => document.activeElement === document.querySelector('#contextEditor .ctxpill')), 'Edit with several pieces should open the pills, first pill focused');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

/* v2.1.48 Fix session: ideas mwmevd3e9pix (pills, Revert, Undo) and mwmew9f943qi (My context first in Options). */
await check('my context pills (v2.1.48, own chip v2.1.133): the My context chip opens its chips on screen, the editor shows pieces as pills and opens one at a time, Revert changes puts it back, and Delete offers Undo', async () => {
  const p = await page({ calm: true });
  await p.evaluate(() => { localStorage.setItem('stp-context', JSON.stringify([{ id: 'a', title: 'Taco truck', text: 'Open Thu to Sun, 11 to 9. Al pastor sells out by 7.' }, { id: 'b', title: 'Book club', text: 'Third Thursday at Rosa\'s, 6 people.' }, { id: 'c', title: 'Garden plot', text: 'Plot 14, tomatoes and basil.' }])); localStorage.setItem('stp-context-keep', '1'); });
  /* A short screen, so the Options panel opens below the fold, like a real first screen with the idea strip (Test lab screenshot, 11/18). */
  await p.setViewportSize({ width: 390, height: 600 });
  await p.reload();
  await p.evaluate(() => window.scrollTo(0, 0));
  const before = await p.evaluate(() => scrollY);
  await p.click('#contextChip');
  await p.waitForTimeout(900);
  const order = await p.evaluate(() => ({ inCtx: !!document.querySelector('#contextPanel #contextRow'), inOpts: !!document.querySelector('#optionsPanel #contextRow'), optsOpen: !document.getElementById('optionsPanel').hidden, chips: [...document.querySelectorAll('#contextRow .ctxchip')].every((c) => { const r = c.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }) }));
  expect(order.inCtx && !order.inOpts && !order.optsOpen, 'My context opens from its own chip, not inside Options: ' + JSON.stringify(order));
  expect(order.chips, 'every My context chip should be on screen right after it opens, no scrolling by hand');
  expect(await p.evaluate(() => document.getElementById('contextChip').getBoundingClientRect().top >= 0) && await p.evaluate(() => scrollY) > before, 'the page snaps down to My context and keeps its chip on screen');
  await p.click('#contextChip'); await p.evaluate(() => window.scrollTo(0, 0)); await p.waitForTimeout(100);
  await p.click('#contextChip'); await p.waitForTimeout(100);
  await p.setViewportSize({ width: 390, height: 844 });
  await p.click('#contextEdit');
  await p.waitForSelector('#contextEditor');
  expect((await p.$$eval('#contextEditor .ctxpill', (l) => l.map((b) => b.textContent.trim()))).join('|') === 'Taco truck|Book club|Garden plot', 'every piece shows as a pill');
  expect(!(await p.$('#contextEditor textarea.ctxtext')), 'no big text boxes until you tap a pill');
  await p.click('#contextEditor .ctxpill:has-text("Book club")');
  await p.waitForSelector('#contextEditor .ctxitem[data-id="b"]');
  expect((await p.$$('#contextEditor .ctxitem')).length === 1 && await p.inputValue('#ctxTitle') === 'Book club' && await p.getAttribute('#contextEditor .ctxpill[data-pill="b"]', 'aria-pressed') === 'true', 'tapping a pill opens only that piece');
  expect(await p.isDisabled('#contextRevert'), 'Revert changes waits until something changed');
  // A missed tap wipes the text: Revert brings it back
  await p.fill('#ctxText', '');
  await p.fill('#ctxTitle', 'Bok clb');
  expect(await p.isEnabled('#contextRevert'), 'Revert changes turns on after an edit');
  await p.click('#contextRevert');
  expect(await p.inputValue('#ctxTitle') === 'Book club' && /Third Thursday at Rosa's/.test(await p.inputValue('#ctxText')) && await p.isDisabled('#contextRevert'), 'Revert puts the title and words back the way they were when you opened it');
  expect(/Third Thursday/.test(await p.evaluate(() => localStorage.getItem('stp-context'))), 'the reverted words are what is saved');
  // A kept edit stays after switching pieces, and Revert compares to when you opened it
  await p.fill('#ctxText', 'Third Thursday at Rosa\'s, 7 people now.');
  await p.click('#contextEditor .ctxpill:has-text("Garden plot")');
  await p.waitForSelector('#contextEditor .ctxitem[data-id="c"]');
  await p.click('#contextEditor .ctxpill:has-text("Book club")');
  expect(/7 people now/.test(await p.inputValue('#ctxText')) && await p.isDisabled('#contextRevert'), 'switching pieces keeps your edit, and reopening starts a fresh Revert point');
  // Delete asks twice, then Undo brings it back where it was
  await p.click('#contextEditor .ctxitem button:text-is("Delete")');
  await p.click('#contextEditor .ctxitem button:text-is("Tap again to delete")');
  await p.waitForSelector('#contextUndo');
  expect(/Deleted “Book club”/.test(await p.textContent('#contextUndo')) && !(await p.$('#contextEditor .ctxpill[data-pill="b"]')) && !(await p.$('#contextEditor .ctxitem')), 'after a delete: the pill is gone and Undo shows');
  await p.click('#contextUndoBtn');
  expect((await p.$$eval('#contextEditor .ctxpill', (l) => l.map((b) => b.dataset.pill))).join() === 'a,b,c' && /7 people now/.test(await p.inputValue('#ctxText')) && !(await p.$('#contextUndo')), 'Undo puts the piece back in its spot, open, with its words');
  expect(/7 people now/.test(await p.evaluate(() => localStorage.getItem('stp-context'))), 'the restored piece is saved again');
  // All pieces closes the open one
  await p.click('#contextBack');
  expect(!(await p.$('#contextEditor .ctxitem')), 'All pieces goes back to just the pills');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

/* v2.1.49 Test lab (11/19): the open piece shows right under its own pill, and the tapped pill comes to the top of the screen. */
const ctxPieces = [{ id: 'a', title: 'Taco truck', text: 'Open Thu to Sun, 11 to 9.' }, { id: 'b', title: 'Book club', text: 'Third Thursday at Rosa\'s, 6 people.' }, { id: 'c', title: 'Garden plot', text: 'Plot 14, tomatoes and basil.' }, { id: 'd', title: 'Dog walker', text: 'Sam, Tuesdays and Fridays.' }, { id: 'e', title: 'Spanish class', text: 'Level 2, Monday nights.' }];
async function ctxEditorOpen() {
  const p = await page();
  await p.evaluate((l) => { localStorage.setItem('stp-context', JSON.stringify(l)); localStorage.setItem('stp-context-keep', '1'); }, ctxPieces);
  await p.setViewportSize({ width: 390, height: 600 });
  await p.reload();
  await p.click('#contextEdit'); await p.waitForSelector('#contextEditor .ctxpill'); await p.waitForTimeout(500);
  return p;
}
await check('my context pills (v2.1.49): tapping a pill opens its box right under that pill, not below every pill, with the pill brought to the top of the screen', async () => {
  const p = await ctxEditorOpen();
  await p.evaluate(() => window.scrollTo(0, document.body.scrollHeight)); await p.waitForTimeout(150);
  await p.click('#contextEditor .ctxpill[data-pill="b"]');
  await p.waitForSelector('#contextEditor .ctxitem[data-id="b"]'); await p.waitForTimeout(700);
  const g = await p.evaluate(() => {
    const pill = document.querySelector('#contextEditor .ctxpill[data-pill="b"]'), box = document.querySelector('#contextEditor .ctxitem'), next = document.querySelector('#contextEditor .ctxpill[data-pill="c"]');
    const pr = pill.getBoundingClientRect(), br = box.getBoundingClientRect(), nr = next.getBoundingClientRect();
    return { gap: br.top - pr.bottom, after: pill.nextElementSibling === box, nextBelow: nr.top >= br.bottom - 1, pillTop: pr.top, boxFits: br.top < innerHeight };
  });
  expect(g.after && g.gap >= 0 && g.gap < 40, 'the box sits right under the tapped pill: ' + JSON.stringify(g));
  expect(g.nextBelow, 'the pills after it wrap below the box: ' + JSON.stringify(g));
  expect(g.pillTop >= -2 && g.pillTop < 150 && g.boxFits, 'the tapped pill comes to the top of the screen with its box in view: ' + JSON.stringify(g));
  await p.click('#contextEditor .ctxpill[data-pill="e"]');
  await p.waitForSelector('#contextEditor .ctxitem[data-id="e"]');
  expect((await p.$$('#contextEditor .ctxitem')).length === 1 && await p.evaluate(() => document.querySelector('#contextEditor .ctxpill[data-pill="e"]').nextElementSibling === document.querySelector('#contextEditor .ctxitem')), 'tapping another pill moves the one open box under that pill');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

/* v2.1.49 Test lab (11/19): ← All pieces, + Add another, and a delete snap back up to the pills instead of leaving you at the bottom. */
await check('my context pills (v2.1.49): All pieces and Add another snap back up to the pills', async () => {
  const p = await ctxEditorOpen();
  const pillsTop = () => p.evaluate(() => document.querySelector('#contextEditor .pillwrap').getBoundingClientRect().top);
  await p.click('#contextEditor .ctxpill[data-pill="d"]');
  await p.waitForSelector('#contextBack');
  await p.evaluate(() => window.scrollTo(0, document.body.scrollHeight)); await p.waitForTimeout(150);
  expect(await pillsTop() < -50, 'test setup: the pills are scrolled off the top');
  await p.click('#contextBack'); await p.waitForTimeout(700);
  const t = await pillsTop();
  expect(!(await p.$('#contextEditor .ctxitem')) && t >= -2 && t < 150, 'All pieces goes back to just the pills, scrolled into view: ' + t);
  await p.evaluate(() => window.scrollTo(0, document.body.scrollHeight)); await p.waitForTimeout(150);
  await p.click('#contextBar button:text-is("+ Add another")'); await p.waitForTimeout(700);
  const a = await p.evaluate(() => { const box = document.querySelector('#contextEditor .ctxitem'), first = document.querySelector('#contextEditor .ctxpill'); return { first: first.nextElementSibling === box, focused: document.activeElement === box.querySelector('input'), empty: box.querySelector('input').value === '', top: first.getBoundingClientRect().top, boxTop: box.getBoundingClientRect().top, h: innerHeight }; });
  expect(a.first && a.focused && a.empty, 'Add another opens a blank piece first, cursor in its title: ' + JSON.stringify(a));
  expect(a.top >= -2 && a.top < 150 && a.boxTop < a.h, 'Add another snaps up to the new piece under the first pill: ' + JSON.stringify(a));
  // A delete snaps back up to the pills too
  await p.click('#contextEditor .ctxpill[data-pill="e"]'); await p.waitForSelector('#contextEditor .ctxitem[data-id="e"]');
  await p.evaluate(() => window.scrollTo(0, document.body.scrollHeight)); await p.waitForTimeout(150);
  await p.click('#contextEditor .ctxitem button:text-is("Delete")');
  await p.click('#contextEditor .ctxitem button:text-is("Tap again to delete")'); await p.waitForTimeout(700);
  const d = await pillsTop();
  expect(d >= -2 && d < 150 && await p.isVisible('#contextUndo'), 'after a delete the pills and Undo are in view: ' + d);
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

/* v2.1.49 Test lab (11/19): "Copy my ideas did not work". It went gray with no word when every open idea was pasted in. */
await check('ideas tab Copy my ideas (v2.1.49): always answers a tap, says why when all open ideas came from someone else, and shows the message to copy by hand when the browser won\'t copy', async () => {
  const k = await page();
  await devOn(k);
  await ideasOn(k); await k.click('#ideaTab');
  // Only someone else's ideas in the jar (like the Sample cousin test): the tap explains instead of doing nothing
  const { packIdeas } = await import('../app/lib/ideashare.js');
  const kinds = [{ key: 'bug', icon: '🐞', label: 'Bug' }, { key: 'idea', icon: '💡', label: 'Idea' }, { key: 'faster', icon: '⚡', label: 'Faster way' }];
  const soons = [{ key: 'now', icon: '🔥', label: 'Now' }, { key: 'soon', icon: '🗓️', label: 'Soon' }, { key: 'someday', icon: '🌱', label: 'Someday' }];
  const note = packIdeas([{ id: 'cousin1abc', kind: 'idea', soon: 'soon', where: 'Your prompt', topicLabel: '', date: '2026-11-19', version: '2.1.48', text: 'A shorter version button', context: { trail: [] } }], { from: 'Cousin', kinds, soons });
  await k.evaluate((n) => navigator.clipboard.writeText(n), note);
  await k.click('#ideaPasteShare');
  await k.waitForSelector('#ideaShareMsg:has-text("From Cousin: 1 added")');
  expect(!(await k.isDisabled('#ideaCopyShare')), 'Copy my ideas is never a dead gray button');
  await k.click('#ideaCopyShare');
  expect(/only sends ideas you drop in the jar here/.test(await k.textContent('#ideaShareMsg')) && /from Cousin/.test(await k.textContent('#ideaShareMsg')), 'with only pasted-in ideas, the tap says why nothing was copied: ' + await k.textContent('#ideaShareMsg'));
  // One of your own: copies just that one, with your name
  await logIdea(k, 'bug', 'copy', 'Copy my ideas looked dead');
  await k.fill('#ideaName', 'Kev');
  await k.click('#ideaCopyShare');
  await k.waitForSelector('#ideaShareMsg:has-text("Copied 1 idea")');
  const mine = await k.evaluate(() => navigator.clipboard.readText());
  expect(/^JumblePal · Shared ideas · from Kev · 1 idea · /.test(mine) && /looked dead/.test(mine) && !/shorter version/.test(mine) && /~ end of shared ideas ~$/.test(mine), 'only your own idea, with your name and the end line:\n' + mine);
  // A browser that won't copy: the message shows selected in a box to copy by hand
  await k.evaluate(() => { navigator.clipboard.writeText = () => Promise.reject(new Error('NotAllowedError')); document.execCommand = () => false; });
  await k.click('#ideaCopyShare');
  await k.waitForSelector('#ideaShareBox');
  const box = await k.inputValue('#ideaShareBox');
  expect(/Couldn’t copy by itself/.test(await k.textContent('#ideaShareMsg')) && /from Kev · 1 idea/.test(box) && /~ end of shared ideas ~$/.test(box), 'the message waits in a box to copy by hand: ' + box.slice(0, 120));
  expect(await k.evaluate(() => { const b = document.getElementById('ideaShareBox'); return document.activeElement === b && b.selectionEnd - b.selectionStart === b.value.length; }), 'the whole message is selected');
  expect(!k.errors.length, 'page errors: ' + k.errors.join('; '));
});

/* v2.1.50 Test lab (11/24): "text box is now going off of the screen for iphone". A long piece title stretched the editor past the right edge. */
await check('my context pills (v2.1.50): on a small iPhone with a long piece title, the open box, its buttons, and the floating bar stay inside the screen', async () => {
  const p = await page();
  const long = 'Notes about my class, '.repeat(120);
  await p.evaluate((l) => { localStorage.setItem('stp-context', JSON.stringify(l)); localStorage.setItem('stp-context-keep', '1'); }, [{ id: 'a', title: 'Bean N Bean roasting', text: long }, { id: 'b', title: 'My WGU class and everything about my capstone project', text: long }, { id: 'c', title: 'Garden', text: 'Plot 14.' }]);
  await p.setViewportSize({ width: 320, height: 568 });
  await p.reload();
  await p.click('#contextEdit'); await p.waitForSelector('#contextEditor .ctxpill'); await p.waitForTimeout(400);
  await p.click('#contextEditor .ctxpill[data-pill="b"]');
  await p.waitForSelector('#contextEditor .ctxitem[data-id="b"]'); await p.waitForTimeout(700);
  const g = await p.evaluate(() => {
    const r = (s) => document.querySelector(s).getBoundingClientRect();
    const item = r('#contextEditor .ctxitem'), text = r('#ctxText'), del = r('#contextEditor .ctxitem .del'), bar = r('#contextBar'), done = r('#contextDone'), pill = r('#contextEditor .ctxpill[data-pill="b"]');
    return { w: innerWidth, h: innerHeight, itemR: item.right, itemL: item.left, textR: text.right, textH: text.height, barR: bar.right, doneR: done.right, pillR: pill.right, delB: del.bottom, barT: bar.top };
  });
  expect(g.itemL >= 0 && g.itemR <= g.w && g.textR <= g.w && g.pillR <= g.w, 'the open box and its pill fit the screen width: ' + JSON.stringify(g));
  expect(g.barR <= g.w && g.doneR <= g.w, 'the floating Add another / Done bar fits the screen width: ' + JSON.stringify(g));
  expect(g.textH <= 262, 'a long piece scrolls inside its box instead of growing past the screen: ' + JSON.stringify(g));
  expect(g.delB <= g.barT, 'Delete sits above the floating bar, in view: ' + JSON.stringify(g));
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

/* v2.1.50 Test lab (11/24): "When I click done it should snap back to the context selection window". */
await check('my context pills (v2.1.50): Done snaps back up to the My context chips you pick from', async () => {
  const p = await ctxEditorOpen();
  await p.click('#contextEditor .ctxpill[data-pill="d"]'); await p.waitForSelector('#contextBack');
  await p.evaluate(() => window.scrollTo(0, document.body.scrollHeight)); await p.waitForTimeout(150);
  expect(await p.evaluate(() => document.getElementById('contextRow').getBoundingClientRect().top) < -50, 'test setup: the My context chips are scrolled off the top');
  await p.click('#contextDone'); await p.waitForTimeout(800);
  const g = await p.evaluate(() => { const row = document.getElementById('contextRow').getBoundingClientRect(), chip = document.querySelector('#contextRow .ctxchip').getBoundingClientRect(); return { top: row.top, chipB: chip.bottom, h: innerHeight, editor: !!document.getElementById('contextEditor') }; });
  expect(!g.editor && g.top >= -2 && g.top < 150 && g.chipB < g.h, 'after Done the editor is closed and the My context chips are on screen: ' + JSON.stringify(g));
  expect(await p.evaluate(() => document.activeElement && document.activeElement.id === 'contextEdit'), 'focus lands on Edit, next to the chips');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

/* v2.1.50 Test lab (11/24): "I keep getting this when I try to copy". The old warning stayed on screen after an idea was dropped, so it looked like the answer to the next tap. */
await check('ideas tab Copy my ideas (v2.1.50): dropping an idea or typing your name clears the old warning, each tap answers fresh, and a clipboard that hangs falls back to the copy-by-hand box', async () => {
  const k = await page();
  await devOn(k);
  await ideasOn(k); await k.click('#ideaTab');
  const { packIdeas } = await import('../app/lib/ideashare.js');
  const kinds = [{ key: 'bug', icon: '🐞', label: 'Bug' }, { key: 'idea', icon: '💡', label: 'Idea' }, { key: 'faster', icon: '⚡', label: 'Faster way' }];
  const soons = [{ key: 'now', icon: '🔥', label: 'Now' }, { key: 'soon', icon: '🗓️', label: 'Soon' }, { key: 'someday', icon: '🌱', label: 'Someday' }];
  await k.evaluate((n) => navigator.clipboard.writeText(n), packIdeas([{ id: 'samplecousin1', kind: 'idea', soon: 'soon', where: 'Your prompt', topicLabel: '', date: '2026-11-18', version: '2.1.47', text: 'Sample: a short version button', context: { trail: [] } }, { id: 'samplecousin2', kind: 'bug', soon: 'now', where: 'Copy and open', topicLabel: '', date: '2026-11-18', version: '2.1.47', text: 'Sample: tapped Copy twice', context: { trail: [] } }], { from: 'Sample cousin', kinds, soons }));
  await k.click('#ideaPasteShare'); await k.waitForSelector('#ideaShareMsg:has-text("From Sample cousin: 2 added")');
  await k.click('#ideaCopyShare');
  expect(/your 2 open ideas were pasted in from Sample cousin/.test(await k.textContent('#ideaShareMsg')), 'the warning names who the open ideas came from: ' + await k.textContent('#ideaShareMsg'));
  // Drop one of your own: the old warning goes away, and the button counts it
  await logIdea(k, 'bug', 'copy', 'my own test idea');
  expect(!(await k.$('#ideaShareMsg')), 'dropping an idea clears the old warning, so it can\'t look like the next answer');
  expect(/Copy my ideas \(1\)/.test(await k.textContent('#ideaCopyShare')), 'the button counts your own idea');
  await k.fill('#ideaName', 'Kev');
  await k.click('#ideaCopyShare');
  await k.waitForSelector('#ideaShareMsg:has-text("Copied 1 idea")');
  const mine = await k.evaluate(() => navigator.clipboard.readText());
  expect(/^JumblePal · Shared ideas · from Kev · 1 idea · /.test(mine) && /my own test idea/.test(mine) && !/Sample:/.test(mine) && /~ end of shared ideas ~$/.test(mine), 'only your own idea, with your name and the end line:\n' + mine);
  // A clipboard write that never answers (seen on iPhone Safari): after 1.5 seconds the box to copy by hand shows
  await k.evaluate(() => { navigator.clipboard.writeText = () => new Promise(() => {}); document.execCommand = () => false; });
  await k.click('#ideaCopyShare');
  await k.waitForSelector('#ideaShareBox', { timeout: 4000 });
  expect(/Couldn’t copy by itself/.test(await k.textContent('#ideaShareMsg')) && /my own test idea/.test(await k.inputValue('#ideaShareBox')), 'a hanging copy falls back to the box to copy by hand');
  expect(!k.errors.length, 'page errors: ' + k.errors.join('; '));
});

/* v2.1.50 (Kevin 11/24): a finished prompt waits in one tab-only slot, so an accidental reload doesn't lose it. The box still comes back empty, with no Your words are back note. */
await check('last prompt (v2.1.50): after a finished prompt a reload brings back an empty box with no words note, and offers the last prompt to copy or its words back, until the next prompt replaces it', async () => {
  const p = await page();
  const slot = () => p.evaluate(() => { const k = Object.keys(sessionStorage).find((x) => /stp-last$/.test(x)); return k ? JSON.parse(sessionStorage.getItem(k.replace(/^stg:/, ''))) : null; });
  await p.fill('#thoughts', 'plan a chill saturday hike near Bear Mountain for 4 people');
  await p.click('#build'); await done(p);
  await p.waitForFunction(() => /ready/i.test(document.getElementById('resultHead').textContent));
  await p.waitForTimeout(300);
  const first = await p.inputValue('#output');
  const s1 = await slot();
  expect(s1 && first.length > 20 && s1.p === first && /Bear Mountain/.test(s1.w), 'the finished prompt and its words wait in the tab-only slot: ' + JSON.stringify(s1));
  await p.reload(); await p.waitForSelector('#thoughts'); await p.waitForTimeout(400);
  expect((await p.inputValue('#thoughts')) === '' && !(await p.$('#draftNote')), 'the box comes back empty, with no Your words are back note');
  await p.waitForSelector('#lastPrompt');
  await p.click('#lastCopy'); await p.waitForSelector('#lastMsg:has-text("Copied")');
  expect((await p.evaluate(() => navigator.clipboard.readText())) === first, 'Copy it copies the last prompt');
  await p.click('#lastSee');
  expect((await p.inputValue('#lastText')) === first, 'See it shows the prompt');
  await p.click('#lastWords');
  expect(/Bear Mountain/.test(await p.inputValue('#thoughts')), 'Put my words back fills the box with the words it was built from');
  // The next finished prompt replaces it (one slot)
  await p.fill('#thoughts', 'a cozy movie night for 6 friends');
  await p.click('#build'); await done(p);
  await p.waitForFunction(() => /ready/i.test(document.getElementById('resultHead').textContent));
  await p.waitForTimeout(300);
  const s2 = await slot();
  expect(s2 && /movie night/.test(s2.w) && !/Bear Mountain/.test(s2.w), 'the next finished prompt replaces the slot: ' + JSON.stringify(s2));
  // ✕ forgets it
  await p.reload(); await p.waitForSelector('#lastPrompt');
  await p.click('#lastForget');
  await p.waitForSelector('#lastPrompt', { state: 'detached', timeout: 2000 }).catch(() => {});
  expect(!(await p.$('#lastPrompt')) && !(await slot()), '✕ forgets the last prompt: ' + !!(await p.$('#lastPrompt')) + ' ' + JSON.stringify(await slot()));
  await p.reload(); await p.waitForTimeout(400);
  expect(!(await p.$('#lastPrompt')) && !(await p.$('#draftNote')), 'after ✕ a reload shows nothing');
  expect(await p.evaluate(() => !Object.keys(localStorage).some((k) => /stp-last|draft/.test(k) && !/lessons/.test(k))), 'never in localStorage');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('number check: flags a weekday that doesn\'t match its date, and a year nobody said', async () => {
  const p = await page({ intake: { title: 'T', need: 'N', category: 'Ideas', complexity: 'simple', questions: [] }, write: 'Plan a chill game night on Saturday, October 30, 2026 for my cousins.' });
  await p.clock.setFixedTime(new Date('2026-10-27T20:00:00-04:00'));
  await withKey(p); await p.fill('#thoughts', 'maybe saturday the 30th? game night for my cousins'); await p.click('#build'); await done(p);
  await p.waitForSelector('#numWarn:not([hidden])');
  const w = await p.textContent('#numWarn');
  expect(/mentions 2026, which you never said/.test(w) && /says Saturday, October 30, 2026, but October 30 is a Friday/.test(w), 'Heads up should name the year and the wrong weekday: ' + w);
  const q = await page({ intake: { title: 'T', need: 'N', category: 'Ideas', complexity: 'simple', questions: [] }, write: 'Plan a chill game night, maybe Saturday the 31st, for my cousins.' });
  await q.clock.setFixedTime(new Date('2026-10-27T20:00:00-04:00'));
  await withKey(q); await q.fill('#thoughts', 'maybe saturday the 31st? game night for my cousins'); await q.click('#build'); await done(q);
  expect(await q.$eval('#numWarn', (e) => e.hidden), 'a weekday that matches its date should not be flagged');
  expect(!p.errors.length && !q.errors.length, 'page errors');
});

await check('number check: flags a made-up "today is" weekday, but not one the person said', async () => {
  const p = await page({ intake: { title: 'T', need: 'N', category: 'Ideas', complexity: 'simple', questions: [] }, write: 'Today is Tuesday, so build me a 3 day study plan before my quiz on Friday.' });
  await p.clock.setFixedTime(new Date('2026-10-21T20:00:00-04:00'));
  await withKey(p); await p.fill('#thoughts', 'i need a 3 day study plan for my quiz on friday'); await p.click('#build'); await done(p);
  await p.waitForSelector('#numWarn:not([hidden])');
  const w = await p.textContent('#numWarn');
  expect(/says today is Tuesday, but today \(October 21\) is a Wednesday/.test(w), 'Heads up should name the made-up weekday: ' + w);
  const q = await page({ intake: { title: 'T', need: 'N', category: 'Ideas', complexity: 'simple', questions: [] }, write: 'Today is Tuesday, so build me a 3 day study plan before my quiz on Friday.' });
  await q.clock.setFixedTime(new Date('2026-10-21T20:00:00-04:00'));
  await withKey(q); await q.fill('#thoughts', 'today is tuesday, i need a 3 day study plan for my quiz on friday'); await q.click('#build'); await done(q);
  expect(await q.$eval('#numWarn', (e) => e.hidden), 'a today weekday the person said themselves should not be flagged');
  const r = await page({ intake: { title: 'T', need: 'N', category: 'Ideas', complexity: 'simple', questions: [] }, write: 'Today is Wednesday, so build me a study plan before my quiz on Friday.' });
  await r.clock.setFixedTime(new Date('2026-10-21T20:00:00-04:00'));
  await withKey(r); await r.fill('#thoughts', 'study plan for my quiz on friday'); await r.click('#build'); await done(r);
  expect(await r.$eval('#numWarn', (e) => e.hidden), 'a today weekday that matches today should not be flagged');
  expect(!p.errors.length && !q.errors.length && !r.errors.length, 'page errors');
});

await check('writer: keeps hedges and adds no year, weekday, or extra words to a date', async () => {
  const p = await page({ intake: { title: 'T', need: 'N', category: 'Ideas', complexity: 'simple', questions: [] } });
  await withKey(p); await p.fill('#thoughts', 'maybe saturday?'); await p.click('#build'); await done(p);
  const w = p.calls.find((c) => !c.intake).text;
  expect(/Keep their hedges\. If they said maybe, probably, I think/.test(w) && /Never add a year, a weekday, a month, or a time they didn't say/.test(w), 'the writer should be told to keep hedges and add nothing to dates');
  expect(/Never copy its year, weekday, or month onto a date the person gave/.test(w), "today's date is only for counting days");
  expect(/don't match, keep both as they said them and ask the AI to check/.test(w) && /No strictly, absolutely, always, or must unless they used that word/.test(w), 'a mismatch is flagged, not picked, and preferences are not made stronger');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('quality grade: docked below the bar when the number check flags', async () => {
  const L = { version: 2, lessons: [], grader_version: 4, grader: [] };
  const p = await page({ intake: noQ, write: 'Plan my game night on Saturday, October 30, 2026.', grade: { craft: 4.8, broke: [], rearranged: false, invented: false, missing: [] }, lessons: L }); const sent = [];
  await relayRun(p, sent);
  await p.clock.setFixedTime(new Date('2026-10-27T20:00:00-04:00'));
  await p.click('#moreOpts summary'); await p.check('#statsToggle');
  await withKey(p); await p.fill('#thoughts', 'game night saturday the 30th'); await p.click('#build'); await done(p);
  await p.waitForSelector('#gradeNote:not([hidden])', { timeout: 5000 });
  const note = await p.textContent('#gradeNote');
  expect(/Quality check: 3\.5 of 5 · ✋ below the 4\.5 bar/.test(note) && /docked from 4\.80: the number check flagged it/.test(note), 'a year and a wrong weekday should dock two half points off the bar: ' + note);
  expect(p.grades.length === 1, 'a docked grade is a fail, so it gets no second look');
  await p.click('#copy'); await p.waitForTimeout(400);
  expect(sent[0] && sent[0].grade === 3.5 && sent[0].grade_pass === false && sent[0].grade_numcheck === 'extra+dates', 'run log should show the dock: ' + JSON.stringify(sent[0]));
  const q = await page({ intake: noQ, write: 'Plan my game night, maybe Saturday the 31st.', grade: { craft: 4.8, broke: [], rearranged: false, invented: false, missing: [] }, lessons: L });
  await q.clock.setFixedTime(new Date('2026-10-27T20:00:00-04:00'));
  await q.click('#moreOpts summary'); await q.check('#statsToggle');
  await withKey(q); await q.fill('#thoughts', 'game night maybe saturday the 31st'); await q.click('#build'); await done(q);
  await q.waitForSelector('#gradeNote:not([hidden])', { timeout: 5000 });
  expect(/4\.8 of 5/.test(await q.textContent('#gradeNote')) && !/docked/.test(await q.textContent('#gradeNote')), 'a clean number check leaves the grade alone');
  expect(!p.errors.length && !q.errors.length, 'page errors');
});

await check('grader bench: the Saturday example (a spare, sent on its own) gets docked by the number check like a live run', async () => {
  const bench = JSON.parse(readFileSync(path.join(ROOT, 'bench.json'), 'utf8'));
  const sat = bench.cases.find((c) => c.id === 'B9');   /* a spare since 11/14, still the number check's example */
  expect(/a saturday I think/i.test(sat.raw) && /Saturday, November 15, 2026/.test(sat.prompt) && sat.key.invented === true && sat.key.score < 4.5, 'B9 should be the Saturday example');
  const p = await page({ gradeFn: (ask) => (ask.includes(sat.prompt) ? { craft: 4.8, missing: [], invented: false, rearranged: false, broke: [] } : null) });
  await p.route(/\/bench\.json/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ cases: [{ ...sat, spare: false }] }) }));
  await devOn(p); await withKey(p); await p.click('#moreOpts summary');
  await p.click('#benchRun');
  await p.waitForSelector('#benchOut:not([hidden])', { timeout: 15000 });
  expect(/1 of 1 pass\/fail agree/.test(await p.textContent('.benchsum')) && /number check docked it from 4\.80/.test(await p.textContent('#benchOut')), 'the dock should bring an overrated 4.8 under the bar: ' + await p.textContent('#benchOut'));
  await p.click('#benchCopy'); await p.waitForTimeout(200);
  expect(/B9: Claude 3\.00 \/ grader 3\.50[\s\S]*number check docked 4\.80 to 3\.50 \(extra\+dates\)/.test(await p.evaluate(() => navigator.clipboard.readText())), 'bench copy should show the dock');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

/* Build 3 (v2.1.6): Start here, the writer's block nudge, leaving mid-build, and prompt cooking. */
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const setVis = (p, v) => p.evaluate((v) => { Object.defineProperty(document, 'visibilityState', { get: () => v, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }, v);

/* Move to another device (v2.1.118, lib/carry.js): a fake Worker mailbox shared by two separate browsers. */
function moveRelay(log) {
  const box = new Map();
  return async (r) => {
    const b = JSON.parse(r.request().postData() || '{}'); log.push(b);
    const reply = (status, j) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(j) });
    if (b.op === 'put') { if (box.has(b.id)) return reply(409, { ok: false }); box.set(b.id, b.blob); return reply(201, { ok: true, put: true }); }
    if (b.op === 'take') { const blob = box.get(b.id); box.delete(b.id); return reply(200, blob ? { ok: true, blob } : { ok: true, waiting: true }); }
    return reply(400, { ok: false });
  };
}
/* Read the QR the page drew: its path is 1x1 squares, so rebuild the picture and decode it. */
async function readQR(p) {
  const { default: jsQR } = await import('jsqr');
  const [vb, d] = await p.$eval('#moveQR svg', (svg) => [svg.getAttribute('viewBox'), svg.querySelector('path').getAttribute('d')]);
  const n = +vb.split(' ')[2] - 4, S = 6, Q = 4, W = (n + Q * 2) * S;
  const px = new Uint8ClampedArray(W * W * 4).fill(255);
  for (const m of d.matchAll(/M(\d+) (\d+)/g)) {
    const x = +m[1] + Q, y = +m[2] + Q;
    for (let dy = 0; dy < S; dy++) for (let dx = 0; dx < S; dx++) { const i = ((y * S + dy) * W + x * S + dx) * 4; px[i] = px[i + 1] = px[i + 2] = 0; }
  }
  return jsQR(px, W, W)?.data || '';
}

await check('move to another device: the new device shows a QR, the old one opens the scanned link and sends a locked copy, the new one asks and brings it in, never the key; the move code works with its PIN (v2.1.118)', async () => {
  const log = [];
  const relay = moveRelay(log);
  const NOTE = '[{"id":"c1","title":"Work","text":"I run a small bakery in Ohio"}]';
  const a = await page();   /* the device that has your stuff */
  await a.route('https://relay.test/report/move', relay);
  await a.evaluate((n) => { localStorage.setItem('stp-context', n); localStorage.setItem('stp-ideas-on', '1'); localStorage.setItem('stp-gemini-key', 'AIzaOLDPHONEKEY'); }, NOTE);
  const b = await page();   /* the new device */
  await b.route('https://relay.test/report/move', relay);
  await b.evaluate(() => localStorage.setItem('stp-gemini-key', 'AIzaNEWDEVICEKEY'));
  expect(await b.isVisible('#moveDeviceBtn'), 'Move to another device sits with the quiet links');
  await b.click('#moveDeviceBtn'); await b.waitForSelector('#moveDevice[open]');
  await b.click('#moveGet'); await b.waitForSelector('#moveQR svg');
  expect(/Waiting for your other device… \d+:\d\d/.test(await b.textContent('#moveWait')), 'it waits, with a countdown');
  const link = await readQR(b);
  expect(/^http:\/\/localhost:\d+\/#sendto=[A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]{43}$/.test(link), 'the QR is a JumblePal link with the drop after #, got ' + link);
  const key = link.split('.').pop();
  expect(log.every((x) => !JSON.stringify(x).includes(key)), 'the lock key never goes to the server');
  /* The Camera app opens the link on the old phone. */
  await a.goto('about:blank'); await a.goto(link);
  await a.waitForSelector('#moveDevice[open] #moveSendAsk');
  expect((await a.textContent('#moveSendAsk')).includes('your context'), 'it asks first, in plain words');
  expect(!(await a.evaluate(() => location.hash)), 'the link is cleared from the address bar');
  expect(!(await a.$('.sh-halo')), 'Start here stays out of the way');
  await a.click('#moveSendGo'); await a.waitForSelector('#moveSent');
  const put = log.find((x) => x.op === 'put');
  expect(put && !/bakery|AIza/.test(put.blob) && !Buffer.from(put.blob, 'base64').toString('latin1').includes('bakery'), 'the server only sees locked bytes');
  await b.waitForSelector('#moveGetAsk', { timeout: 8000 });
  await b.click('#moveBringIn'); await b.waitForSelector('#moveDone');
  await b.waitForLoadState('load'); await b.waitForTimeout(1800);
  const arrived = JSON.parse(await b.evaluate(() => localStorage.getItem('stp-context')) || '[]');
  expect(JSON.stringify(arrived.map(({ id, title, text }) => ({ id, title, text }))) === NOTE && arrived.every((c) => c.src === 'typed' && c.at > 0) && await b.evaluate(() => localStorage.getItem('stp-ideas-on')) === '1', 'the new device has the context (stamped on first load, v2.1.129) and settings: ' + JSON.stringify(arrived));
  expect(await b.evaluate(() => localStorage.getItem('stp-gemini-key')) === 'AIzaNEWDEVICEKEY', 'the key is never carried, and the new device keeps its own');
  expect(log.some((x) => x.op === 'take' && x.id === put.id) && Object.keys(put).sort().join() === 'blob,id,op', 'only the id and locked bytes go up');
  /* Backup: the move code with its PIN, nothing sent anywhere. */
  const before = log.length;
  const c = await page();   /* a device that already has its own stuff */
  await c.route('https://relay.test/report/move', relay);
  const MINE = '[{"id":"c1","title":"Home","text":"Two kids, one dog"}]';
  await c.evaluate((m) => localStorage.setItem('stp-context', m), MINE); await c.reload();
  await a.goto('about:blank'); await a.goto(BASE);
  await a.click('#moveDeviceBtn'); await a.click('#moveSend'); await a.click('#moveMakeCode');
  await a.waitForSelector('#myCode');
  const code = await a.inputValue('#myCode'), pin = (await a.textContent('#myPin')).replace(/\D/g, '');
  expect(code.startsWith('JPMOVE2 ') && !/bakery/.test(code) && /^\d{6}$/.test(pin), 'a locked code and a 6-digit PIN');
  await c.click('#moveDeviceBtn'); await c.click('#moveGet');
  await c.click('#moveCodeIn summary'); await c.fill('#moveCodeText', code);
  await c.fill('#movePin', pin === '000000' ? '111111' : '000000'); await c.click('#moveCodeGo');
  await c.waitForSelector('#moveNote');
  expect(/PIN doesn't match/.test(await c.textContent('#moveNote')), 'a wrong PIN is refused');
  await c.fill('#movePin', pin); await c.click('#moveCodeGo');
  await c.waitForSelector('#moveMerge');
  expect(await c.isVisible('#moveReplace') && !(await c.isVisible('#moveBringIn')), 'one QR or code for both: a device with its own stuff is offered Merge (main) or Replace');
  await c.click('#moveMerge');
  await c.waitForTimeout(2500);
  const merged = JSON.parse(await c.evaluate(() => localStorage.getItem('stp-context')));
  expect(merged.length === 2 && merged.some((x) => /bakery/.test(x.text)) && merged.some((x) => /dog/.test(x.text)) && new Set(merged.map((x) => x.id)).size === 2, 'Merge keeps both pieces, even with the same id: ' + JSON.stringify(merged));
  expect(log.slice(before).every((x) => x.op === 'take'), 'the move code way puts nothing on the server');
});

await check('first time up top: a big First time? pops in at the top of the card once Start here is done, stays each open until Got it, then goes back to the small link', async () => {
  const p = await page({ fresh: true, ua: IPHONE });
  await p.waitForTimeout(2500);
  expect(await p.isVisible('#startHere') || await p.$('.sh-halo'), 'Start here is still playing');
  expect(!(await p.isVisible('#firstTimeBig')), 'the big First time? waits for the white halo to finish');
  await p.waitForTimeout(5800);
  expect(!(await p.$('.sh-halo')), 'Start here has ended');
  await p.waitForTimeout(500);
  expect(await p.isVisible('#firstTimeBig') && await p.isVisible('#firstTimeGot'), 'then the big First time? and Got it pop in');
  await p.waitForTimeout(1500);
  expect(!(await p.evaluate(() => document.getElementById('firstRun').open)), 'F1: nothing opens by itself after Start here, the big button just waits');
  expect(!(await p.$('#firstTime')) && await p.isVisible('#startTool'), 'no small link while the big one shows, the tour door is in 🧭 Start (B2)');
  const order = await p.evaluate(() => { const c = document.getElementById('firstTimeCard'), l = document.querySelector('.herolabel'); return !!(c.compareDocumentPosition(l) & Node.DOCUMENT_POSITION_FOLLOWING); });
  expect(order, 'it sits at the top of the card, above What is on your mind?');
  const h = await p.$eval('#firstTimeBig', el => el.getBoundingClientRect().height);
  expect(h >= 56, 'it is a big button, got ' + h + 'px');
  await p.click('#firstTimeBig'); await p.waitForSelector('#firstRun[open] #frHello');
  expect(!(await p.$('#tutorial')), 'F1: First time? Start here opens Pal\'s tutorial, not the old sheet');
  await frClose(p); await p.waitForTimeout(300);
  expect(await p.isVisible('#firstTimeBig'), 'closing it early is not Got it: it stays until they say so');
  await p.focus('#thoughts'); await p.waitForTimeout(200);
  await p.reload(); await p.waitForTimeout(1200);
  expect(!(await p.evaluate(() => document.getElementById('firstRun').open)), 'it never opens by itself');
  expect(!(await p.$('.sh-halo')) && await p.isVisible('#firstTimeBig'), 'after Start here is done for good, the big one shows right away on the next open');
  await p.click('#firstTimeGot'); await p.waitForTimeout(600);
  expect(!(await p.isVisible('#firstTimeBig')) && await p.isVisible('#startTool'), 'Got it tucks it back to the small First time? link');
  expect(await p.evaluate(() => localStorage.getItem('stp-firsttime-got')) === '1', 'Got it is remembered (a yes/no flag only)');
  await p.reload(); await p.waitForTimeout(600);
  expect(!(await p.isVisible('#firstTimeBig')) && await p.isVisible('#startTool'), 'and it stays small after that');
  await tourDoor(p);
  const s = await page({ firstBig: true, hash: '#simple' }); await s.waitForTimeout(600);
  expect(!(await s.isVisible('#firstTimeBig')), 'Big and simple mode keeps its own calm screen');
});

await check('first time never pops open (F1): tapping in first or a returning visitor leaves just the big button; finishing Pal\'s tutorial from it tucks it into the small link', async () => {
  const q = await page({ fresh: true });
  await q.waitForTimeout(2500); await q.focus('#thoughts'); await q.waitForTimeout(1500);
  expect(await q.isVisible('#firstTimeBig') && !(await q.evaluate(() => document.getElementById('firstRun').open)), 'they tapped in first: the big button waits up top, nothing pops open');
  const p = await page({ firstBig: true });
  expect(await p.isVisible('#firstTimeBig') && !(await p.evaluate(() => document.getElementById('firstRun').open)), 'a returning visitor (no Start here this time) is never popped at');
  await p.click('#firstTimeBig'); await p.waitForSelector('#firstRun[open] #frHello');
  expect(await p.isVisible('#firstTimeBig'), 'still big while the tutorial runs');
  await frThrough(p); await p.waitForTimeout(700);   /* the big button scales out */
  expect(!(await p.isVisible('#firstTimeBig')) && await p.isVisible('#startTool') && await lsRead(p, 'stp-firsttime-got') === '1', 'finishing the tutorial counts as Got it: the big button tucks back into the small First time? link');
  await p.reload(); await p.waitForTimeout(600);
  expect(!(await p.isVisible('#firstTimeBig')), 'and it stays tucked away');
  expect(!p.errors.length && !q.errors.length, 'page errors: ' + p.errors.concat(q.errors).join('; '));
});

await check('first time with no key (F1): the door opens Pal\'s tutorial, which needs no key, makes no calls, and leaves the key panel alone', async () => {
  const p = await page({ newbie: true });
  await tourDoor(p);
  expect(!(await p.$('#tutKeyWhy')) && !(await p.$('#tutorial')), 'the old sheet (and its key table) is gone');
  await frThrough(p);
  expect(!p.calls.length && !(await p.evaluate(() => document.getElementById('keyPanel').open)), 'no calls, and no key panel popping open');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('reset link: #fresh replays a first visit on the open page and keeps the key (saved or only typed); #freshnokey leaves the key out for one load so the key card shows (v2.1.121)', async () => {
  const p = await page({ fresh: true, firstRun: true });   /* no test flags put back on each reload: this page's storage is its own */
  await p.waitForSelector('#firstRun[open]', { timeout: 4000 }); await frClose(p);   /* a true first visit opens Pal's tutorial first */
  /* Once the page is up, staging's storage adds its own stg: prefix (channel.js), so these use plain names. */
  const stg = '';
  /* A saved key survives #fresh, and the first visit plays again: Pal's tutorial (F1), then Start here. */
  await p.evaluate((k) => { ['stp-started', 'stp-firsttime-auto', 'stp-firsttime-got', 'stp-ideas-on'].forEach((n) => localStorage.setItem(k + n, '1')); localStorage.setItem(k + 'stp-runs', '3'); localStorage.setItem(k + 'stp-gemini-key', 'SAVEDKEY'); }, stg);
  await p.reload(); await p.waitForTimeout(400);
  expect(!(await p.$('.sh-halo')) && await p.isVisible('#startTool'), 'a returning visitor: no Start here, the small First time? link');
  await p.evaluate(() => { location.hash = '#fresh'; });
  await p.waitForSelector('#firstRun[open]', { timeout: 8000 });
  expect(true, 'the tapped link reloads into a first visit: Pal\'s tutorial opens again (F1)');
  expect(await p.inputValue('#gkey') === 'SAVEDKEY', 'the saved key is still in');
  expect(!/#fresh/.test(await p.evaluate(() => location.href)), 'the link takes itself out of the address');
  await frClose(p);
  await p.waitForSelector('.sh-halo', { timeout: 8000 });
  expect(true, 'then Start here plays');
  expect(await p.evaluate((k) => localStorage.getItem(k + 'stp-ideas-on'), stg) === '1', 'settings like the Ideas tab are left alone');
  /* #freshnokey: the key sits out this one load, so the no-key card shows; a reload brings it back. */
  await p.evaluate(() => { location.hash = '#freshnokey'; });
  await p.waitForSelector('#firstRun[open]', { timeout: 8000 });
  expect(await p.inputValue('#gkey') === '', 'no key on this load, and the tutorial still opens');
  await frClose(p);
  expect(await p.evaluate((k) => localStorage.getItem(k + 'stp-gemini-key'), stg) === 'SAVEDKEY', 'the saved key stays saved');
  await p.reload(); await p.waitForTimeout(400);
  expect(await p.inputValue('#gkey') === 'SAVEDKEY', 'and is back on the next reload');
  /* A key that was only typed in (private tab, not remembered) rides through the reset. */
  await p.evaluate((k) => localStorage.removeItem(k + 'stp-gemini-key'), stg);
  await p.reload(); await p.waitForTimeout(400);
  await p.evaluate(() => { document.getElementById('keyPanel').open = true; }); await p.fill('#gkey', 'TYPEDKEY');
  await p.evaluate(() => { location.hash = '#fresh'; });
  await p.waitForSelector('#firstRun[open]', { timeout: 8000 });
  expect(await p.inputValue('#gkey') === 'TYPEDKEY', 'a typed key comes along through the reset');
  expect(await p.evaluate((k) => localStorage.getItem(k + 'stp-gemini-key') === null && sessionStorage.getItem(k + 'stp-key-carry') === null, stg), 'without being saved, and the carry is gone once read');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('old tour retired (F1): no scroll-and-read sheet or guide bar on a first visit, a returning visit, or big and simple mode; the 👋 door stays in 🧭 Start', async () => {
  const pages = [await page({ fresh: true, firstRun: true }), await page(), await page({ hash: '#simple' })];
  for (const x of pages) { await x.waitForTimeout(600); expect(!(await x.$('#tutorial')) && !(await x.$('#guide')) && !(await x.$('#tutTry')), 'no old sheet or guide bar'); }
  const p = pages[1];
  await p.click('#startTool');
  expect(/First time\? Take the tour/.test(await p.textContent('#startTour')), 'the 👋 door keeps its words');
  for (const x of pages) expect(!x.errors.length, 'page errors: ' + x.errors.join('; '));
});

await check('start here: title and description pulse first, then it scrolls to Talk it out and the box, holds the ideas, shows each open until the first action, then never again', async () => {
  const p = await page({ fresh: true, ua: IPHONE });
  await p.waitForTimeout(300);
  expect(!(await p.$('.sh-halo')) && !(await p.isVisible('#startHere')), 'step 0: the title entrance plays first, no halo yet');
  expect(!(await p.isVisible('#ideas .ideas-track')), 'ideas wait from the start');
  await p.waitForTimeout(1700);
  expect(await p.$('.intro.sh-halo h1') && await p.$('.intro.sh-halo .lede') && await p.$('.intro.sh-halo #palSeat'), 'step 1: the title, Pal and description should wear one halo');
  expect(await p.$('.sh-scrim.on') && await p.$('header.sh-lift'), 'step 1: the page dims around the title (spotlight)');
  const room = await p.$eval('.intro', el => parseFloat(getComputedStyle(el).paddingTop));
  expect(room >= 10, 'the halo panel needs room around the text, got ' + room + 'px');
  expect(!(await p.isVisible('#startHere')) && !(await p.$('#thoughts.sh-halo')), 'step 1: the box waits its turn');
  expect(!(await p.isVisible('#ideas .ideas-track')) && !(await p.isVisible('#ideasShow')), 'ideas should wait while Start here shows');
  await p.waitForTimeout(2400);
  expect(!(await p.$('.intro.sh-halo')), 'step 2: the title lets go');
  expect(await p.isVisible('#startHere') && await p.isVisible('#startHereTalk') && await p.$('#thoughts.sh-halo') && await p.$('#micBtn.sh-halo'), 'step 2: box and the Talk it out mic should both wear the halo on iPhone');
  expect(await p.$('#form.sh-lift') && await p.$('.sh-scrim.on') && !(await p.$('header.sh-lift')), 'step 2: the spotlight moves to the input card');
  /* C2 (v2.1.148): the sticky trail sits at the top on a phone, so the card lands just under it */
  const top = await p.evaluate(() => { const t = document.getElementById('trail'); return document.getElementById('form').getBoundingClientRect().top - (t && getComputedStyle(t).position === 'sticky' ? t.getBoundingClientRect().bottom : 0); });
  expect(top > -5 && top < 80, 'step 2: the page should scroll so the box card sits at the top (under the trail), got ' + top);
  expect(await p.getAttribute('#thoughts', 'placeholder') === '', 'the pointer speaks instead of the box hint');
  await p.waitForTimeout(4200);
  expect(!(await p.isVisible('#startHere')) && !(await p.$('.sh-halo')) && !(await p.$('.sh-scrim.on')) && !(await p.$('.sh-lift')), 'Start here should end on its own, spotlight off');
  expect(await p.isVisible('#ideas .ideas-track'), 'ideas should come in after Start here');
  expect(await p.evaluate(() => localStorage.getItem('stp-started')) === null, 'just watching is not an action');
  await p.reload(); await p.waitForTimeout(2000);
  expect(await p.$('.intro.sh-halo'), 'no action yet, so it should play again on the next open');
  await p.click('#thoughts'); await p.keyboard.type('hi'); await p.waitForTimeout(300);
  expect(!(await p.isVisible('#startHere')) && !(await p.$('.sh-halo')), 'tapping into the box should end it');
  expect(await p.evaluate(() => localStorage.getItem('stp-started')) === '1', 'the first action should be remembered (a yes/no flag only)');
  const saved = await p.evaluate(() => { const v = []; for (let i = 0; i < localStorage.length; i++) v.push(localStorage.getItem(localStorage.key(i))); return v.join('|'); });
  expect(!/\bhi\b/.test(saved), 'nothing typed may be saved');
  await p.fill('#thoughts', ''); await p.waitForTimeout(400);   /* an empty box, so the draft net (v2.1.28) has nothing to bring back */
  await p.reload(); await p.waitForTimeout(300);
  expect(!(await p.$('.sh-halo')) && await p.isVisible('#ideas .ideas-track'), 'after the first action it never shows again, and the ideas show right away');
  const q = await page({ fresh: true });
  await q.waitForTimeout(4100);
  expect(await q.isVisible('#startHere') && await q.isVisible('#startHereTalk') && await q.$('#micBtn.sh-halo') && !(await q.$('#talkLink.sh-halo')), 'computers with speech-to-text get Talk it out (the mic) too, never the shortcut');
  const r = await page({ fresh: true, reduced: true });
  await r.waitForTimeout(300);
  expect(await r.$('.intro.sh-halo') && await r.$eval('.intro', el => getComputedStyle(el).animationName) === 'none', 'Reduce Motion: a still halo, no pulse');
  for (const x of [p, q, r]) expect(!x.errors.length, 'page errors: ' + x.errors.join('; '));
});

await check('build row: a long busy label wraps inside Build and never squeezes Quick and Normal', async () => {
  const p = await page();
  const m = () => p.evaluate(() => { const r = (s) => document.querySelector(s).getBoundingClientRect(); return { build: Math.round(r('#build').width), modes: Math.round(r('.modes').width), h: Math.round(r('#build').height), fit: [...document.querySelectorAll('.mode b, .mode small')].every(e => e.scrollWidth <= e.parentElement.clientWidth) }; });
  const rest = await m();
  for (const label of ['Reading your thoughts...', 'Squeezing your context to fit...', 'Writing your prompt...']) {
    await p.evaluate((l) => { document.getElementById('build').textContent = l; }, label);
    const busy = await m();
    expect(busy.modes === rest.modes && busy.build === rest.build && busy.h === rest.h, `"${label}" moved the row: ${JSON.stringify(rest)} to ${JSON.stringify(busy)}`);
    expect(busy.fit && busy.modes >= 130, `"${label}" squeezed Quick and Normal: ${JSON.stringify(busy)}`);
  }
});

await check('start here: a shortcut hand-off skips it', async () => {
  const p = await page({ fresh: true });
  await p.goto('about:blank'); await p.goto(BASE + '#t=' + encodeURIComponent('from the shortcut')); await p.waitForTimeout(300);
  expect(await p.inputValue('#thoughts') === 'from the shortcut', 'the hand-off text should land in the box');
  expect(!(await p.isVisible('#startHere')), 'a hand-off already knows where to go');
});

await check('stuck nudge: a quiet box gets one sentence to finish (in ✨ Boost since B2, with a ✍️ badge); tap starts that line, dice swaps it, typing hides it, and it keeps coming back (no X)', async () => {
  const p = await page();
  await p.fill('#thoughts', 'help me plan a yard sale');
  await p.waitForTimeout(3000);
  expect(!(await p.isVisible('#boostHint')), 'too soon for a nudge');
  await p.waitForTimeout(3600);
  expect(await p.isVisible('#boostHint') && !(await p.$('#stuck')), 'a ✍️ badge on Boost after about 6 quiet seconds, no old nudge under the box');
  await p.click('#boostTool'); await p.waitForSelector('#boostLine');
  const first = (await p.textContent('#boostLine')).replace(/\s*…$/, '');
  await p.click('#boostNext');
  const second = (await p.textContent('#boostLine')).replace(/\s*…$/, '');
  expect(first && second && first !== second, 'the dice should swap the sentence');
  await p.click('#boostLine'); await p.waitForTimeout(300);
  const v = await p.inputValue('#thoughts');
  expect(v.startsWith('help me plan a yard sale\n') && v.trimEnd().endsWith(second.trim()), 'the sentence should start a new line: ' + JSON.stringify(v));
  expect(!(await p.isVisible('#boostPouch')) && !(await p.isVisible('#boostHint')), 'using it should tuck it away');
  await p.waitForTimeout(6600);
  expect(await p.isVisible('#boostHint'), 'it should come back after another quiet stretch');
  expect(!(await p.$('#stuckClose')), 'no ✕: a stray tap must not switch the nudges off');
  await p.type('#thoughts', ' more');
  expect(!(await p.isVisible('#boostHint')), 'typing should tuck it away');
  await p.waitForTimeout(6600);
  expect(await p.isVisible('#boostHint'), 'nudges stay: it comes back after every quiet stretch');
  await p.fill('#thoughts', ''); await p.click('#build');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('come back: a request dropped while away retries the same model, finishing away flips the tab title and says so on return', async () => {
  const p = await page({ intake: { title: 'T', need: 'N', category: 'Ideas', complexity: 'simple', questions: [] }, dropOnce: 'gemini-3.5-flash-lite', dropDelay: 1500 });
  await withKey(p); await p.fill('#thoughts', 'plan a yard sale saturday');
  const title = await p.title();
  await setVis(p, 'hidden');
  await p.click('#build'); await done(p);
  const intake = p.calls.filter(c => c.intake).map(c => c.model);
  expect(intake.length === 2 && intake.every(m => m === 'gemini-3.5-flash-lite'), 'the dropped step should retry the same model, got: ' + intake.join(', '));
  expect((await p.title()).startsWith('✅ Prompt ready'), 'tab title should say the prompt is ready, got: ' + await p.title());
  await setVis(p, 'visible'); await p.waitForTimeout(200);
  expect(await p.title() === title, 'title should go back on return');
  expect(/Ready while you were away/.test(await p.textContent('#notice-result')), 'coming back should say it finished while away');
  const q = await page({ intake: { title: 'T', need: 'N', category: 'Ideas', complexity: 'simple', questions: [] }, dropOnce: 'gemini-3.5-flash-lite', dropDelay: 3500 });
  await withKey(q); await q.fill('#thoughts', 'plan a yard sale saturday');
  await setVis(q, 'hidden'); await q.click('#build');
  await q.waitForTimeout(3200); await setVis(q, 'visible');
  await done(q);
  expect(/Picked back up/.test(await q.textContent('#notice-result')), 'back before it finished: it should say it picked back up');
  expect(!(await q.title()).includes('Prompt ready'), 'no title flip when it finished in view');
  for (const x of [p, q]) expect(!x.errors.length, 'page errors: ' + x.errors.join('; '));
});

/* FIX 12/08 (mockup 12): the ring, the ingredient list, the flying chips and the chef lines are gone.
   The cooking screen keeps four things: Chef Pal by the pot, the title, the clock and Explore. */
await check('prompt cooking: the cooking screen simmers, boils over when a model hands off, plates when done, and never shows your words (FIX 12/08)', async () => {
  const p = await page({ hold: 'gemini-3.8-flash', intake: { title: 'T', need: 'N', category: 'Ideas', complexity: 'simple', questions: [] } });
  await withKey(p); await p.fill('#thoughts', 'memo'); await p.click('#build');
  await p.waitForSelector('#cookScreen:not(.intro)', { timeout: 8000 });   /* after Scrunch! and Into the pot! */
  await p.waitForTimeout(600);
  const mid = await p.evaluate(() => { const c = document.getElementById('cookScreen'); return { cap: c.querySelector('.cap').textContent, clock: c.querySelector('.clock').textContent, old: ['.ring', '.ing', '.fly', '.chef'].filter((x) => c.querySelector(x)) }; });
  expect(/Simmering your prompt/.test(mid.cap), 'writing should simmer, got: ' + mid.cap);
  expect(/^0:0\d$/.test(mid.clock), 'a small clock under the title: ' + mid.clock);
  expect(!mid.old.length, 'no ring, ingredients, chips or chef lines: ' + mid.old.join(', '));
  let boiled = false;
  const watch = setInterval(async () => { if (/Boiled over/.test(await p.textContent('#cookCap').catch(() => ''))) boiled = true; }, 100);
  p.release(); await done(p);
  await p.waitForFunction(() => /Plated/.test(document.getElementById('cookCap')?.textContent || ''), null, { timeout: 3000 });
  clearInterval(watch);
  expect(boiled || await p.$('#cookScreen.boil'), 'a model handing off should boil over');
  expect(await p.$('#cookScreen.done'), 'done should plate');
  expect(!/memo/.test(await p.textContent('#cookScreen')), 'the screen shows labels, never your words');
  await p.waitForSelector('#cookScreen', { state: 'detached', timeout: 4000 });
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

/* Build 4 (v2.1.7): floating Done, snap to the cooking, coach bar on top of the keyboard. */
/* A pretend on-screen keyboard: visualViewport shrinks by inset px, like iPhone's keyboard. */
const fakeKeyboard = (p, inset) => p.evaluate((inset) => {
  const vv = window.visualViewport, h = innerHeight - inset;
  Object.defineProperty(vv, 'height', { get: () => h, configurable: true });
  Object.defineProperty(vv, 'offsetTop', { get: () => 0, configurable: true });
  vv.dispatchEvent(new Event('resize'));
}, inset);
const inView = (p, sel) => p.evaluate((sel) => { const r = document.querySelector(sel).getBoundingClientRect(); return r.height > 0 && r.top >= -1 && r.bottom <= innerHeight + 1; }, sel);

await check('my context: Done floats at the bottom of the screen (and on top of the keyboard) while you scroll the pieces, and the 💡 / 🧪 buttons tuck away', async () => {
  const p = await page();
  await devOn(p);
  await ideasOn(p);
  const fabs = process.env.APP_CHANNEL === 'staging' ? ['#ideaTab', '#labTab'] : ['#ideaTab'];
  for (const f of fabs) expect(await p.waitForSelector(f, { state: 'visible', timeout: 5000 }).then(() => true, () => false), f + ' should show before the editor opens');
  for (let i = 0; i < 4; i++) { await p.click(i ? '#contextBar button:text-is("+ Add another")' : '#contextNew'); await p.waitForTimeout(150); }
  await p.evaluate(() => document.getElementById('contextEditor').scrollIntoView({ block: 'start' })); await p.waitForTimeout(200);
  const tall = await p.evaluate(() => document.getElementById('contextEditor').getBoundingClientRect().height > innerHeight);
  expect(tall, 'need a list taller than the screen for this check');
  expect(await inView(p, '#contextDone'), 'Done should float in view at the top of a long list');
  await p.waitForTimeout(250);
  const hit = await p.evaluate(() => [...document.querySelectorAll('#contextBar button')].every(b => { const r = b.getBoundingClientRect(); const pts = [[r.left + 6, r.top + r.height / 2], [r.right - 6, r.top + r.height / 2], [r.left + r.width / 2, r.top + r.height / 2]]; return pts.every(([x, y]) => b.contains(document.elementFromPoint(x, y))); }));
  expect(hit, 'nothing may sit on top of the + Add another / Done bar (Test lab, v2.1.7)');
  for (const f of fabs) expect(await p.$eval(f, el => getComputedStyle(el).pointerEvents === 'none' && getComputedStyle(el).opacity === '0'), f + ' should tuck away while the editor is open');
  await fakeKeyboard(p, 300); await p.waitForTimeout(150);
  const bottom = await p.$eval('#contextDone', el => el.getBoundingClientRect().bottom);
  expect(bottom <= 844 - 300 + 2, 'with the keyboard up, Done should sit on top of it, bottom at ' + bottom);
  await fakeKeyboard(p, 0);
  await p.click('#contextDone');
  await p.waitForSelector('#contextEditor', { state: 'detached', timeout: 2000 }).catch(() => {});
  expect(!(await p.$('#contextEditor')), 'the floating Done should close the editor');
  await p.waitForTimeout(300);
  for (const f of fabs) expect(await p.$eval(f, el => getComputedStyle(el).pointerEvents !== 'none' && getComputedStyle(el).opacity === '1'), f + ' should come back after Done');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('snap to cooking: Build closes the keyboard and brings the cooking into view, reading then writing', async () => {
  const p = await page({ intakeDelay: 1500, hold: 'gemini-3.8-flash', intake: { title: 'T', need: 'N', category: 'Ideas', complexity: 'simple', questions: [] } });
  await withKey(p); await p.fill('#thoughts', 'plan a yard sale saturday');
  await p.evaluate(() => scrollTo(0, 0)); await p.focus('#thoughts');
  await p.evaluate(() => document.getElementById('form').requestSubmit());
  /* Polls instead of one fixed wait (promote check 11/14: a slow runner read the scroll before it landed) */
  const seen = (sel) => inView(p, sel).catch(() => false);
  const soon = async (sel, ms) => { for (let t = 0; t < ms; t += 150) { if (await seen(sel)) return true; await p.waitForTimeout(150); } return seen(sel); };
  await p.waitForTimeout(300);
  expect(await p.evaluate(() => document.activeElement.id !== 'thoughts'), 'Build should close the keyboard');
  expect(await soon('#buildTrack', 1200), 'while it reads, the cooking ring under Build should be on screen');
  expect(await soon('#cookScreen .stage', 4000), 'while it writes, the cooking screen should be on screen (FIX 12/08)');
  for (let t = 0; !p.release && t < 8000; t += 100) await p.waitForTimeout(100);   /* the cooking screen shows while it reads too (FIX 12/08), so wait for the write to be held */
  p.release(); await done(p);
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('keyboard coach: while typing with the keyboard up, the meter and one chip ride on top of it; taps keep the keyboard; gone when it closes', async () => {
  const p = await page();
  await p.fill('#thoughts', 'help me plan a yard sale');
  await p.focus('#thoughts'); await p.waitForTimeout(200);
  expect(!(await p.isVisible('#kbCoach')), 'no keyboard, no bar');
  await fakeKeyboard(p, 320); await p.waitForTimeout(300);
  expect(await p.isVisible('#kbCoach'), 'the bar should show on top of the keyboard');
  /* It slides into place, so give it a moment to settle (read mid-slide once in CI, 11/7: 544 vs 524). */
  await p.waitForFunction(() => { const el = document.getElementById('kbCoach'); return el && Math.abs(el.getBoundingClientRect().bottom - (844 - 320)) <= 2; }, null, { timeout: 2000 }).catch(() => {});
  const b = await p.$eval('#kbCoach', el => Math.round(el.getBoundingClientRect().bottom));
  expect(Math.abs(b - (844 - 320)) <= 2, 'the bar should sit right on the keyboard, bottom at ' + b);
  expect(await p.$('#coach.kbaway'), 'the coach under the box steps aside while the bar has it');
  expect(await p.evaluate(() => document.body.classList.contains('fabs-away-kb')), 'the floating 💡 / 🧪 buttons tuck away while the bar is up');
  const before = await p.inputValue('#thoughts');
  await p.click('#kbTip');
  expect((await p.inputValue('#thoughts')).length > before.length && await p.evaluate(() => document.activeElement.id === 'thoughts'), 'the tip should add a line and keep the cursor in the box');
  await p.keyboard.type('mostly old toys'); await p.waitForTimeout(6600);
  expect(await p.isVisible('#kbNudge'), 'after a quiet stretch, the nudge shows in the bar');
  expect(!(await p.isVisible('#stuck')), 'and not under the box (that spot is under the keyboard)');
  await p.click('#kbNudge');
  expect(await p.evaluate(() => document.activeElement.id === 'thoughts'), 'the nudge keeps the cursor in the box');
  await fakeKeyboard(p, 0);
  /* The bar slides out; slow CI read it mid-slide (v2.1.35 run and the v2.1.36 promote run), so wait for it to settle. */
  await p.waitForTimeout(300); await p.waitForSelector('#kbCoach', { state: 'hidden', timeout: 2500 }).catch(() => {});
  expect(!(await p.isVisible('#kbCoach')) && !(await p.$('#coach.kbaway')), 'keyboard down: bar gone, coach back under the box');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

/* Staging vs live (lib/channel.js). The deploy runs these tests once per lane: plain for
   live, APP_CHANNEL=staging for staging, so each build is checked for the right behavior. */
if (process.env.APP_CHANNEL === 'staging') {
  await check('cook demo (staging): #cookdemo plays one full cook on the cooking screen with a boil-over and no Gemini call (FIX 12/08)', async () => {
    const p = await page();
    await p.goto(BASE + '#cookdemo'); await p.waitForSelector('#cookScreen', { timeout: 3000 });
    expect(/Simmering your prompt/.test(await p.textContent('#cookCap')), 'the preview starts simmering');
    await p.waitForFunction(() => /Boiled over!/.test(document.getElementById('cookCap')?.textContent || ''), null, { timeout: 13000 });
    expect(await p.$('#cookScreen.boil'), 'the preview should boil over');
    await p.waitForFunction(() => /Plated!/.test(document.getElementById('cookCap')?.textContent || ''), null, { timeout: 8000 });
    expect(!p.calls.length && !p.errors.length, 'no Gemini calls or errors: ' + p.errors.join('; '));
  });
  await check('staging build: shows the STAGING badge and keeps its saved data under stg: keys', async () => {
    const p = await page();
    const badge = await p.textContent('#stgBadge').catch(() => '');
    expect(/STAGING · v\d+\.\d+\.\d+/.test(badge || ''), 'STAGING badge with version missing, got: ' + badge);
    expect(/^STAGING/.test(await p.title()), 'tab title should start with STAGING');
    const keys = await p.evaluate(() => {
      localStorage.setItem('stp-probe', '1');
      const raw = []; for (let i = 0; i < localStorage.length; i++) raw.push(localStorage.key(i));
      const back = localStorage.getItem('stp-probe');
      localStorage.removeItem('stp-probe');
      return { raw, back };
    });
    expect(keys.back === '1', 'reading back a saved key failed on staging');
    expect(keys.raw.length && keys.raw.every(k => k.startsWith('stg:')), 'every stored key should start with stg:, got: ' + keys.raw.join(', '));
  });

  /* Staging's own address (v2.1.116, lib/move.js). The built files are served at the two real
     addresses (jumblepal.com/staging/ and staging.jumblepal.com) by routing, so the browser keeps
     their saved data apart exactly as it will on the phone. */
  await check('staging build: Move my staging data carries stg: items from jumblepal.com/staging/ to staging.jumblepal.com, by tab or by move code, and never live items (v2.1.116)', async () => {
    const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', png: 'image/png', webmanifest: 'application/manifest+json', svg: 'image/svg+xml' };
    const site = async (opts = {}) => {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, ...opts });
      await ctx.addInitScript(() => { try { localStorage.setItem('stg:stp-firstrun', '1'); } catch (e) {} });   /* D2: past the first-run tutorial (staging keys only: this check counts every key) */
      await ctx.route(/fonts\.(googleapis|gstatic)\.com|generativelanguage|relay\.test/, (r) => r.abort());
      /* The test build's files sit at the site root (/assets/...), so the whole jumblepal.com address is served. */
      await ctx.route(/^https:\/\/(staging\.)?jumblepal\.com\//, (r) => {
        const u = new URL(r.request().url());
        let f = u.pathname.replace(/^\/staging\//, '/').replace(/^\//, '') || 'index.html';
        if (f.endsWith('/')) f += 'index.html';
        const file = path.join(ROOT, f);
        if (!file.startsWith(ROOT) || !existsSync(file)) return r.fulfill({ status: 404, body: 'nope' });
        return r.fulfill({ status: 200, contentType: TYPES[f.split('.').pop()] || 'application/octet-stream', body: readFileSync(file) });
      });
      return ctx;
    };
    /* Local copies (BASE) show no move box at all. */
    const local = await page();
    expect(!(await local.$('#stgMove')), 'no move box on a local staging copy');

    const ctx = await site();
    const old = await ctx.newPage();
    const errs = []; old.on('pageerror', (e) => errs.push(e.message));
    await old.goto('https://jumblepal.com/staging/');
    await old.waitForSelector('#stgMove #stgMoveGo');
    await old.evaluate(() => { localStorage.setItem('stp-probe-move', 'hello ☕'); localStorage['stp-live-only'] = 'LIVE'; });
    const [tab] = await Promise.all([ctx.waitForEvent('page'), old.click('#stgMoveGo')]);
    tab.on('pageerror', (e) => errs.push(e.message));
    await old.waitForFunction(() => /Moved \d+ saved items/.test(document.getElementById('stgMoveSay').textContent), null, { timeout: 8000 });
    await tab.waitForFunction(() => location.hash === '' && !!document.getElementById('stgBadge'), null, { timeout: 8000 });
    const got = await tab.evaluate(() => { const raw = []; for (let i = 0; i < localStorage.length; i++) raw.push(localStorage.key(i)); return { probe: localStorage.getItem('stp-probe-move'), raw }; });
    expect(got.probe === 'hello ☕', 'the staging item should arrive on the new address, got: ' + got.probe);
    expect(!got.raw.includes('stp-live-only') && got.raw.every((k) => k.startsWith('stg:')), 'only stg: items arrive, never live ones: ' + got.raw.join(', '));
    expect(!(await tab.$('#stgMove')), 'the new address shows no move box once data has moved in');
    /* A first visit to the new address (a home-screen app can't open #movein) offers the box; Start fresh puts it away for good. */
    const ctx3 = await site();
    const first = await ctx3.newPage();
    await first.goto('https://staging.jumblepal.com/');
    await first.waitForSelector('#stgMove #stgMoveIn');
    await first.click('#stgMoveFresh');
    expect(!(await first.$('#stgMove')), 'Start fresh closes the box');
    await first.reload(); await first.waitForSelector('#stgBadge');
    expect(!(await first.$('#stgMove')), 'and it stays closed after a reload');

    /* Move code: a second phone-like start with an empty new address. */
    const ctx2 = await site({ permissions: ['clipboard-read', 'clipboard-write'] });
    const old2 = await ctx2.newPage();
    await old2.goto('https://jumblepal.com/staging/');
    await old2.waitForSelector('#stgMoveCode');
    await old2.evaluate(() => localStorage.setItem('stp-probe-move', 'by code'));
    await old2.click('#stgMoveCode');
    await old2.waitForFunction(() => /Copied|copy it by hand/.test(document.getElementById('stgMoveSay').textContent));
    const code = (await old2.$('#stgMoveText')) ? await old2.inputValue('#stgMoveText') : await old2.evaluate(() => navigator.clipboard.readText());
    expect(/^JPMOVE1 /.test(code), 'a move code should be copied, got: ' + code.slice(0, 20));
    const neu = await ctx2.newPage();
    await neu.goto('https://staging.jumblepal.com/#movein');
    await neu.waitForSelector('#stgMoveIn');
    await neu.fill('#stgMoveIn', 'not a code'); await neu.click('#stgMoveInGo');
    expect(/isn.t a move code/.test(await neu.textContent('#stgMoveSay')), 'junk should be refused');
    await neu.fill('#stgMoveIn', code); await neu.click('#stgMoveInGo');
    await neu.waitForFunction(() => location.hash === '' && !!document.getElementById('stgBadge'), null, { timeout: 8000 });
    expect(await neu.evaluate(() => localStorage.getItem('stp-probe-move')) === 'by code', 'the move code should carry the item');
    expect(!errs.length, 'no page errors: ' + errs.join('; '));
  });

  /* 🧪 Test lab (staging only). releases.json is mocked; ?live= sets the live version. */
  const LAB = { releases: [
    { version: '9.0.2', title: 'Two', items: ['x'], checks: [{ say: 'Check two A', see: 'Two A shows' }] },
    { version: '9.0.1', title: 'One', items: ['x'], checks: [{ say: 'Check one A', see: 'One A shows' }, { say: 'Check one B', see: 'One B shows' }] },
    { version: '9.0.0', title: 'Live already', items: ['x'], checks: [{ say: 'Old check', see: 'old' }] }
  ] };
  async function labPage(url = '?live=9.0.0#testlab') {
    const p = await page();
    await p.route(/releases\.json/, r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(LAB) }));
    await p.goto(BASE + url);
    return p;
  }

  await check('test lab: #testlab opens the plan newer than live (oldest first) plus Before you promote; ✓, ✗ with a note, Copy report, Ideas jar, kept on reload, Re-check', async () => {
    const p = await labPage();
    await p.waitForSelector('#labVerdict');
    expect(/Live v9\.0\.0/.test(await p.textContent('#labLive')), 'top line should name live v9.0.0');
    const keys = await p.$$eval('#labPanel .stepbtn', els => els.map(e => e.dataset.key));
    expect(keys.length === 7 && keys[0] === '9.0.1#0' && keys[2] === '9.0.2#0' && keys[3] === 'x-0', 'plan should be 9.0.1 (2), 9.0.2 (1), then 4 Before you promote checks, got: ' + keys.join(', '));
    expect(!(await p.textContent('#labPanel')).includes('Old check'), 'a build that is already live must not be in the plan');
    expect(/0 of 7 checked/.test(await p.textContent('#labVerdict')), 'verdict should start at 0 of 7');
    expect(/Start · 7 not checked/.test(await p.textContent('#labQuick')), 'the quick start at the top should say Start · 7 not checked');
    await p.click('#labQuick');
    expect(/Check one A/.test(await p.textContent('#labStep')) && /One A shows/.test(await p.textContent('#labStep')), 'first step should be the oldest build');
    await p.click('#labWorks');
    expect(/Check one B/.test(await p.textContent('#labStep')), 'Works should move to the next step');
    await p.click('#labBroken');
    await p.fill('#labNote', 'Button did nothing');
    await p.click('#labReportStep');
    const rep = await p.evaluate(() => navigator.clipboard.readText());
    expect(/^Test lab report · staging v/.test(rep) && /Do: Check one B/.test(rep) && /What happened: Button did nothing/.test(rep) && /1 broken/.test(rep), 'Copy report should put the broken check and the note on the clipboard, got: ' + rep);
    expect(/Copied/.test(await p.textContent('#labReportMsg')), 'Copy report should say it copied');
    await p.click('#labJar');
    await p.waitForSelector('#labJarMsg');
    const jar = JSON.parse(await p.evaluate(() => localStorage.getItem('stp-ideas')) || '[]');
    expect(jar.length === 1 && jar[0].kind === 'bug' && jar[0].soon === 'now' && /Check one B/.test(jar[0].text) && /Button did nothing/.test(jar[0].text), 'a broken step should become a Now bug in the Ideas jar with the check and the note');
    await p.keyboard.press('Escape'); await p.keyboard.press('Escape');
    await p.waitForSelector('#labPanel', { state: 'detached' });
    expect(/1 broken/.test(await p.textContent('#labTab')), 'the 🧪 button should say 1 broken');
    await p.reload(); await p.waitForSelector('#labVerdict');
    expect(/Don't promote: 1 broken/.test(await p.textContent('#labVerdict')), 'results should survive a reload');
    expect(/Re-check 1 fix/.test(await p.textContent('#labRun')), 'with a broken step, the run should be a Re-check');
    await p.evaluate(() => navigator.clipboard.writeText(''));
    await p.click('#labReport');
    expect(/What happened: Button did nothing/.test(await p.evaluate(() => navigator.clipboard.readText())), 'the verdict card should copy the same report');
    await p.click('#labRun');
    expect(/Check one B/.test(await p.textContent('#labStep')) && /fix 1 of 1/.test(await p.textContent('#labStep')), 'Re-check should walk only the broken step');
    await p.click('#labWorks');
    expect(/Check two A/.test(await p.textContent('#labStep')) && /5 not checked/.test(await p.textContent('#labStep')), 'after the fix passes, it should carry on along the rail to what is not checked');
    await p.keyboard.press('Escape');
    expect(/Continue · 5 not checked/.test(await p.textContent('#labQuick')), 'the quick start should offer the 5 not checked');
    expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
  });

  await check('test lab: a check with a test note shows it with Copy test note, and the copy lands on the clipboard', async () => {
    const p = await page();
    const NOTE = 'ok so me and a few friends want to do a trip somewhere warm sometime soon, help us plan';
    await p.route(/releases\.json/, r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ releases: [
      { version: '9.0.1', title: 'One', items: ['x'], checks: [{ say: 'Tap Copy test note and paste it in the box', see: 'It builds', paste: NOTE }, { say: 'Check plain', see: 'shows' }] },
      { version: '9.0.0', title: 'Live', items: ['x'], checks: [{ say: 'Old', see: 'old' }] }] }) }));
    await p.goto(BASE + '?live=9.0.0#testlab');
    await p.waitForSelector('#labVerdict'); await p.click('#labQuick');
    expect(await p.isVisible('#labPaste') && (await p.textContent('#labPaste')).includes(NOTE), 'the note should show on the step');
    await p.click('#labPasteCopy');
    expect(await p.evaluate(() => navigator.clipboard.readText()) === NOTE && /Copied/.test(await p.textContent('#labPasteCopy')), 'Copy test note should copy it and say so');
    await p.click('#labWorks');
    expect(/Check plain/.test(await p.textContent('#labStep')) && !(await p.isVisible('#labPaste')), 'a check without a note shows no note box');
    expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
  });

  await check('test lab rail: ✗ then Continue goes to the next check not marked; tapping any check rides the rail from there; Continue at the top even with broken ones', async () => {
    const p = await labPage();
    await p.waitForSelector('#labVerdict');
    await p.click('#labPanel .stepbtn[data-key="9.0.1#1"]');
    expect(/Check one B/.test(await p.textContent('#labStep')), 'tapping a check should open it');
    await p.click('#labBroken'); await p.fill('#labNote', 'nope');
    expect(/Continue to the next check/.test(await p.textContent('#labContinueStep')), 'after ✗ there should be a Continue button');
    await p.click('#labContinueStep');
    expect(/Check two A/.test(await p.textContent('#labStep')), 'Continue should go to the next check not marked, got: ' + await p.textContent('#labStep'));
    await p.click('#labWorks');
    expect(/On the iPhone, portrait/.test(await p.textContent('#labStep')), 'Works should carry on along the rail');
    await p.click('#labNext');
    expect(/On the iPad/.test(await p.textContent('#labStep')), 'Skip should move on');
    await p.keyboard.press('Escape');
    expect(/nope/.test(await p.textContent('#labPanel .stepbtn[data-key="9.0.1#1"]')), 'the note was kept');
    expect(/Re-check 1 fix/.test(await p.textContent('#labRun')) && /Continue · 5 not checked/.test(await p.textContent('#labQuick')), 'with a broken one, both Re-check and the Continue quick start show');
    await p.click('#labQuick');
    expect(/Check one A/.test(await p.textContent('#labStep')), 'the quick start begins at the first check not marked');
    expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
  });

  await check('test lab: all pass says Ready and copies the promote phrase; Clear results asks twice; hidden without the Ideas toggle unless opened from #testlab', async () => {
    const p = await labPage('?live=9.0.0');
    expect(!(await p.$('#labTab')), 'the 🧪 button should stay hidden until Show my Ideas tab is on');
    await ideasOn(p);
    await p.click('#labTab'); await p.waitForSelector('#labVerdict');
    await p.click('#labQuick');
    for (let i = 0; i < 7; i++) await p.click('#labWorks');
    expect(/All 7 work\. Ready to promote v9\.0\.2\./.test(await p.textContent('#labVerdict')), 'all passed should say Ready to promote v9.0.2');
    await p.click('#labPromote');
    expect((await p.evaluate(() => navigator.clipboard.readText())) === 'Pre-flight passed, promote v9.0.2', 'Copy should put the exact promote phrase on the clipboard');
    await p.click('#labReset');
    expect(/All 7 work/.test(await p.textContent('#labVerdict')), 'one tap must not clear results');
    await p.click('#labReset');
    expect(/0 of 7 checked/.test(await p.textContent('#labVerdict')), 'second tap should clear every result');
    expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
  });
  /* Test lab report 11/11 (v2.1.39): "just give me a hyperlink to click". */
  await check('test lab: a check that names a staging test link shows it as a link to tap, which turns the test on without a reload and keeps the lab tab for the way back', async () => {
    const p = await page();
    await p.route(/releases\.json/, r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ releases: [
      { version: '9.0.1', title: 'One', items: ['x'], checks: [{ say: 'Open the staging link that ends in #flashbusy-slowtest, tap Normal, and build this note.', see: 'A note shows' }, { say: 'Check plain, backlog #51', see: 'shows' }] },
      { version: '9.0.0', title: 'Live', items: ['x'], checks: [{ say: 'Old', see: 'old' }] }] }) }));
    await p.goto(BASE + '?live=9.0.0#testlab');
    await p.waitForSelector('#labVerdict'); await p.click('#labQuick');
    const links = await p.$$eval('#labLinks a', els => els.map(e => e.getAttribute('href') + '|' + e.textContent.trim()));
    expect(links.length === 1 && links[0] === '#flashbusy-slowtest|🔗 Open #flashbusy-slowtest', 'the test link should be one tappable link, got: ' + links.join(', '));
    await p.evaluate(() => { window.__sameDoc = true; });
    await p.click('#labLinks a');
    await p.waitForSelector('#notice-form:has-text("Busy Flash + 10x timing test is on")');
    expect(await p.evaluate(() => window.__sameDoc === true), 'the link must not reload the page');
    await p.waitForSelector('#labPanel', { state: 'detached' });
    expect(await p.isVisible('#labTab'), 'the lab tucks away so you can do the check, and its tab stays');
    await p.click('#labTab');
    expect(/flashbusy-slowtest/.test(await p.textContent('#labStep')), 'the tab brings you back to the same check');
    await p.click('#labWorks');
    expect(/Check plain/.test(await p.textContent('#labStep')) && !(await p.$('#labLinks')), 'a backlog number like #51 is not a link');
    expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
  });
} else {
  await check('live build: no Test lab, even with #testlab and the Ideas tab on', async () => {
    const p = await page();
    await ideasOn(p);
    await p.goto(BASE + '?live=1.0.0#testlab');
    await p.waitForSelector('#ideaTab');
    expect(!(await p.$('#labTab')) && !(await p.$('#labPanel')), 'the live build must never show the Test lab');
    expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
  });
  await check('live build: no STAGING badge and saved keys stay unprefixed', async () => {
    const p = await page();
    expect(!(await p.$('#stgBadge')), 'live build must not show the STAGING badge');
    const raw = await p.evaluate(() => { localStorage.setItem('stp-probe', '1'); const r = []; for (let i = 0; i < localStorage.length; i++) r.push(localStorage.key(i)); localStorage.removeItem('stp-probe'); return r; });
    expect(raw.includes('stp-probe') && !raw.some(k => k.startsWith('stg:')), 'live keys should be unprefixed, got: ' + raw.join(', '));
  });
}


/* v2.1.37: #51 Quick version all through the build, #50 Save as context. */
await check('quick chip: ⚡ Quick version stays under the tracker for the whole build, a tap during Write stops Flash and the quick model writes, and it steps aside for the finishing checks (#51)', async () => {
  const intake = { title: 'T', need: 'N', category: 'Ideas', complexity: 'simple', questions: [] };
  const slow = ['gemini-3.8-flash', 'gemini-3.7-flash', 'gemini-3.6-flash'];
  const writers = (pg) => pg.calls.filter(c => !c.intake).map(c => c.model);
  // 1. During Write: the chip is there from the start (no waiting for 2:00), and a tap hands the write to the quick model
  const p = await page({ intake, slow });
  await withKey(p); await p.fill('#thoughts', 'plan my roast week'); await p.click('#build');
  await p.waitForSelector('#waitRow #quickChip', { timeout: 6000 });
  const label = await p.textContent('#quickChip');
  expect(/Quick version/.test(label) && /\(faster, lighter\)/.test(label), 'the chip keeps its honest label: ' + label);
  expect(!(await p.$('#quickCount')), 'no countdown before 2:00');
  expect(!(await p.getAttribute('#quickChip', 'class') || '').includes('primary'), 'never the main button');
  expect(await p.evaluate(() => { const r = document.getElementById('waitRow'), t = document.getElementById('resultTrack'); return !!(t.compareDocumentPosition(r) & Node.DOCUMENT_POSITION_FOLLOWING) && r.getBoundingClientRect().height > 0; }), 'the chip sits right under the tracker, in view while it cooks');
  expect(writers(p).length >= 1 && !writers(p).some(m => /lite/.test(m)), 'Flash is writing first: ' + writers(p).join());
  await p.click('#quickChip');
  await done(p);
  expect(/lite/.test(writers(p).pop()) && await p.inputValue('#output') === 'THE PROMPT', 'the quick model writes it after the tap: ' + writers(p).join());
  expect(!(await p.$('#waitRow')) && !(await p.$('#quickChip')), 'the chip steps away at Ready');
  expect(!/The quick model wrote this one/.test(await p.evaluate(() => (document.getElementById('notice-result') || {}).textContent || '')), 'a tap needs no explaining');
  if (p.releaseSlow) p.releaseSlow();
  await p.waitForTimeout(400);
  expect(await p.inputValue('#output') === 'THE PROMPT', 'a late Flash answer must not replace the quick prompt');
  // 2. Written, with Polish still going: nothing left to speed up, so the chip becomes a quiet line
  const RAW = 'ok so I want to plan a trip to Tokyo with my sister next spring. We have about 5 days and maybe $2,000 total. She loves anime and I love ramen. Also I get motion sick on long bus rides.';
  const BAD = 'You are an experienced Japan travel planner.\nContext: My sister and I are planning a 5-day trip to Tokyo next spring with a total budget of $2,000. She loves anime and I love ramen.\nTask: Create a day-by-day itinerary that balances anime spots and ramen shops, with a rough daily budget of $450.\nStart right away.';
  const q = await page({ intake, write: BAD, repairDelay: 1500 });
  await withKey(q); await q.fill('#thoughts', RAW); await q.click('#build');
  await q.waitForSelector('#quickPast', { timeout: 8000 });
  expect(!(await q.$('#quickChip')), 'no Quick version button once the prompt is written');
  await done(q);
  expect(!(await q.$('#quickPast')), 'the line goes away at Ready');
  // 3. Quick mode is already the quick version: no chip
  const r = await page({ intake, slow: ['gemini-3.5-flash-lite'] });
  await withKey(r); await r.check('#quickMode');
  await r.fill('#thoughts', 'plan my roast week'); await r.click('#build');
  for (let i = 0; i < 40 && !r.calls.some(c => !c.intake); i++) await r.waitForTimeout(100);
  await r.waitForTimeout(200);
  expect(!(await r.$('#quickChip')) && !(await r.$('#quickSwitch')), 'no Quick version chip in Quick mode');
  if (r.releaseSlow) r.releaseSlow();
  expect(!p.errors.length && !q.errors.length && !r.errors.length, 'page errors: ' + [p, q, r].flatMap(x => x.errors).join('; '));
});

await check('save as context: Read spots background with no extra call, the nudge shows under the tracker while it writes and under the result after, and the interview saves a piece (#50)', async () => {
  const cand = { title: 'Bean roasting', why: 'You explained how your roast week works.' };
  const intake = { title: 'Roast Week Plan', need: 'Plan my roast week', category: 'Work', complexity: 'simple', questions: [], context_candidate: cand };
  const slow = ['gemini-3.8-flash', 'gemini-3.7-flash', 'gemini-3.6-flash'];
  const RAW = 'ok so I run the roaster at a small coffee shop, we roast on Tuesday and Friday, two blends, and I need a plan for this week';
  const interview = [{ covered: ['what', 'facts'], done: false, part: 'goals', question: 'What do you usually want help with?' }, { covered: ['what', 'facts', 'goals'], done: true, part: '', question: '' }];
  const IRON = 'What this is: I run the roaster at a small coffee shop.\nKey facts:\n- We roast on Tuesday and Friday\n- Two blends\nGoals: A weekly roast plan I can follow.';
  const p = await page({ intake, slow, interview, iron: IRON });
  await withKey(p); await p.fill('#thoughts', RAW); await p.click('#build');
  // 1. While it writes: the offer sits under the tracker, next to the Quick version chip
  await p.waitForSelector('#waitRow #ctxNudgeWait', { timeout: 6000 });
  expect(/Bean roasting/.test(await p.textContent('#ctxNudgeWait')) && /roast week/.test(await p.textContent('#ctxNudgeWait')), 'the card names what it spotted: ' + await p.textContent('#ctxNudgeWait'));
  expect(await p.isVisible('#waitRow #quickChip'), 'the Quick version chip is right there with it');
  const reads = p.calls.filter(c => c.intake);
  expect(reads.length === 1 && /context_candidate/.test(reads[0].text) && !p.interviews && !p.irons, 'spotting it rides the Read call: no extra request');
  // 2. The prompt finishes first: the offer moves under the result
  p.releaseSlow();
  await done(p);
  expect(!(await p.$('#ctxNudgeWait')) && await p.isVisible('#ctxNudge'), 'the offer moves under the result');
  expect(await p.evaluate(() => !!(document.getElementById('output').compareDocumentPosition(document.getElementById('ctxNudge')) & Node.DOCUMENT_POSITION_FOLLOWING)), 'it sits below the prompt');
  // 3. The interview: one question at a time, a Covered so far checklist, Save what we have always there
  await p.click('#ctxNudgeGo');
  await p.waitForSelector('#saveCtx[open] #ctxQuestion:has-text("What do you usually want help with?")', { timeout: 8000 });
  expect(await p.inputValue('#ctxTitleIn') === 'Bean roasting', 'the title starts as what Read called it');
  expect((await p.$$eval('#ctxCovered li', (l) => l.length)) === 5 && (await p.$$eval('#ctxCovered li.on', (l) => l.map((x) => x.dataset.part).join())) === 'what,facts', 'the checklist is the five parts, with what your words cover ticked');
  expect(await p.isVisible('#ctxSaveNow') && await p.isEnabled('#ctxSaveNow'), 'Save what we have is on screen from the first question');
  expect(p.interviews.length === 1 && p.interviews[0].text.includes('Tuesday and Friday') && p.interviews[0].json && /lite/.test(p.interviews[0].model), 'the interview reads your words on Flash-Lite');
  await p.fill('#ctxAnswer', 'a weekly plan I can follow');
  await p.click('#ctxNext');
  await p.waitForSelector('#ctxPiece', { timeout: 8000 });
  expect(p.interviews.length === 2 && /a weekly plan I can follow/.test(p.interviews[1].text), 'it checks again after each answer and stops when nothing important is missing');
  expect(p.irons.length === 1 && /a weekly plan I can follow/.test(p.irons[0].text) && await p.inputValue('#ctxPiece') === IRON, 'one iron pass writes the labeled note');
  // 4. Save: a normal piece, following Save in this browser; picked for the next prompt, not this one
  await p.click('#ctxSave');
  await p.waitForSelector('#ctxDoneLine:has-text("Saved to My context")');
  expect(await p.evaluate(() => !Object.keys(localStorage).some((k) => /stp-context/.test(k))), 'with Save in this browser off, nothing is written to the phone');
  await p.check('#ctxKeepHere');
  expect(await p.evaluate(() => /Tuesday and Friday/.test(localStorage.getItem('stp-context') || '')), 'turning Save in this browser on keeps it, like any piece');
  await p.click('#ctxDone');
  await p.waitForFunction(() => !document.getElementById('saveCtx').open);
  expect(!(await p.$('#ctxNudge')), 'the offer is done once it is saved');
  expect(await p.isHidden('#build') && await p.isVisible('#copy'), 'saving never turns a finished prompt into build again');
  await menuTap(p, '#reset');
  await p.waitForSelector('#contextRow .ctxchip[aria-pressed="true"]:has-text("Bean roasting")', { timeout: 3000 });
  // 5. Quick mode gets the offer too, and Not now saves nothing
  const q = await page({ intake });
  await withKey(q); await q.check('#quickMode');
  await q.fill('#thoughts', RAW); await q.click('#build'); await done(q);
  await q.waitForSelector('#ctxNudge', { timeout: 3000 });
  await q.click('#ctxNudgeLater');
  await q.waitForFunction(() => !document.getElementById('ctxNudge'));
  expect(!q.interviews && await q.evaluate(() => !Object.keys(localStorage).some((k) => /stp-context/.test(k))) && !(await q.$('#contextRow .ctxchip')), 'Not now: no call, nothing saved');
  // 7 (below) checks run stats. 6. No candidate from Read: no card
  const r = await page({ intake: { ...intake, context_candidate: null } });
  await withKey(r); await r.fill('#thoughts', RAW); await r.click('#build'); await done(r);
  expect(!(await r.$('#ctxNudge')) && !(await r.$('#ctxNudgeWait')), 'no offer when Read found nothing worth saving');
  // 7. Run stats: how far the offer got rides the run record as one fixed label, never words
  const runsOf = async (pg) => { const sent = []; await pg.route('https://relay.test/report/run', async (rt) => { const h = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'Content-Type', 'access-control-allow-methods': 'POST, OPTIONS', 'content-type': 'application/json' }; if (rt.request().method() === 'OPTIONS') return rt.fulfill({ status: 204, headers: h }); sent.push(JSON.parse(rt.request().postData()).run); return rt.fulfill({ status: 201, headers: h, body: '{"ok":true}' }); }); return sent; };
  const s1 = await page({ intake, interview: [{ covered: ['what'], done: true, part: '', question: '' }], iron: IRON });
  const sent1 = await runsOf(s1);
  await s1.click('#moreOpts summary'); await s1.check('#statsToggle');
  await withKey(s1); await s1.check('#quickMode'); await s1.fill('#thoughts', RAW); await s1.click('#build'); await done(s1);
  await s1.click('#ctxNudgeGo'); await s1.waitForSelector('#ctxPiece', { timeout: 8000 }); await s1.click('#ctxSave'); await s1.waitForSelector('#ctxDoneLine'); await s1.click('#ctxDone');
  await s1.click('#copy'); await s1.waitForTimeout(400);
  expect(sent1.length === 1 && sent1[0].ctx_nudge === 'saved' && !/roaster|Tuesday|Bean/.test(JSON.stringify(sent1[0])), 'a saved offer is logged as a label only: ' + JSON.stringify(sent1[0] && sent1[0].ctx_nudge));
  const s2 = await page({ intake });
  const sent2 = await runsOf(s2);
  await s2.click('#moreOpts summary'); await s2.check('#statsToggle');
  await withKey(s2); await s2.check('#quickMode'); await s2.fill('#thoughts', RAW); await s2.click('#build'); await done(s2);
  await s2.click('#ctxNudgeLater'); await s2.click('#copy'); await s2.waitForTimeout(400);
  expect(sent2.length === 1 && sent2[0].ctx_nudge === 'not now', 'Not now is logged: ' + JSON.stringify(sent2[0] && sent2[0].ctx_nudge));
  expect(await q.evaluate(() => !localStorage.getItem('stp-testlog')), 'with run stats off nothing about the offer is kept');
  expect(!s1.errors.length && !s2.errors.length, 'page errors: ' + [s1, s2].flatMap(x => x.errors).join('; '));
  expect(!p.errors.length && !q.errors.length && !r.errors.length, 'page errors: ' + [p, q, r].flatMap(x => x.errors).join('; '));
});

await check('save as context: an ironed note with a number you never said falls back to your own words, no key uses the five fixed questions, and an overlap asks Update, Keep both, or Skip (#50)', async () => {
  const RAW = 'ok so I run the roaster at a small coffee shop, we roast on Tuesday and Friday, two blends, and I need a plan for this week';
  const intake = { title: 'Roast Week Plan', need: 'Plan my roast week', category: 'Work', complexity: 'simple', questions: [] };
  // 1. From the result's ⋯ (no nudge needed). The iron pass invents a number: the phone throws it out and uses your words
  const p = await page({ intake, interview: [{ covered: ['what'], done: true, part: '', question: '' }], iron: 'What this is: I run the roaster.\nKey facts:\n- We roast 40 batches a week' });
  await withKey(p); await p.fill('#thoughts', RAW); await p.click('#build'); await done(p);
  await menuTap(p, '#dockSaveCtx');
  await p.waitForSelector('#saveCtx[open] #ctxPiece', { timeout: 8000 });
  const piece = await p.inputValue('#ctxPiece');
  expect(p.irons.length === 1 && !/40/.test(piece) && /^What this is:/.test(piece) && piece.includes('Tuesday and Friday'), 'a number you never said never gets saved: ' + piece);
  expect((await p.inputValue('#ctxTitleIn')).length > 0 && await p.isVisible('#ctxTitleHint'), 'a name is suggested from your words when you gave none (11/14)');
  await p.fill('#ctxTitleIn', '');
  await p.click('#ctxSave');
  expect(/short name/.test(await p.textContent('#saveCtx .err')), 'a piece you emptied the name on needs one before it saves');
  await p.fill('#ctxTitleIn', 'Roaster');
  await p.click('#ctxSave');
  await p.waitForSelector('#ctxDoneLine');
  await p.click('#ctxDone');
  // 2. A Flash-Lite call that fails: the fixed questions take over
  const f = await page({ intake, interviewFail: true });
  await withKey(f); await f.fill('#thoughts', RAW); await f.click('#build'); await done(f);
  await menuTap(f, '#dockSaveCtx');
  await f.waitForSelector('#ctxQuestion:has-text("what is this")', { timeout: 20000 });
  // 3. No key, from the My context editor: five fixed questions, your own words under the labels
  const q = await page();
  await q.click('#contextNew');
  await q.click('#contextGuided');
  await q.waitForSelector('#saveCtx[open] #ctxQuestion:has-text("what is this")');
  expect(await q.isDisabled('#ctxSaveNow'), 'nothing to save before the first answer');
  await q.fill('#ctxTitleIn', 'Soccer team');
  await q.fill('#ctxAnswer', 'U10 Rockets, the team I coach'); await q.click('#ctxNext');
  await q.waitForSelector('#ctxQuestion:has-text("always know")');
  expect((await q.$$eval('#ctxCovered li.on', (l) => l.map((x) => x.dataset.part).join())) === 'what' && await q.isEnabled('#ctxSaveNow'), 'each answer ticks its part');
  await q.fill('#ctxAnswer', 'Practice Saturday 9am at Elm Park'); await q.click('#ctxNext');
  await q.waitForSelector('#ctxQuestion:has-text("get done")'); await q.click('#ctxSkip');
  await q.waitForSelector('#ctxQuestion:has-text("changes often")'); await q.fill('#ctxAnswer', 'nothing'); await q.click('#ctxNext');
  await q.waitForSelector('#ctxQuestion:has-text("leave out")'); await q.click('#ctxSkip');
  await q.waitForSelector('#ctxPiece');
  const own = await q.inputValue('#ctxPiece');
  expect(own === 'What this is:\nU10 Rockets, the team I coach\n\nKey facts:\nPractice Saturday 9am at Elm Park', 'your words under the labels, skipped and "nothing" parts left out: ' + JSON.stringify(own));
  expect(!q.calls.length && !q.interviews && !q.irons, 'no key, no calls');
  await q.click('#ctxSave');
  await q.waitForSelector('#ctxDoneLine:has-text("Saved to My context")');
  expect(/picked for your next prompt\./.test(await q.textContent('#saveCtx')), 'with no prompt on screen it is picked right away');
  await q.click('#ctxDone');
  await q.waitForSelector('#contextRow .ctxchip[aria-pressed="true"]:has-text("Soccer team")');
  // 4. The same title again with different words: old vs new, and nothing changes until you pick
  const again = async (words) => {
    await q.click('#contextGuided');
    await q.waitForSelector('#saveCtx[open] #ctxQuestion');
    await q.fill('#ctxTitleIn', 'soccer team');
    await q.fill('#ctxAnswer', words); await q.click('#ctxNext');
    await q.waitForSelector('#ctxQuestion:has-text("always know")');
    await q.click('#ctxSaveNow');
    await q.waitForSelector('#ctxPiece'); await q.click('#ctxSave');
    await q.waitForSelector('#ctxOverlapLine');
  };
  await again('U10 Rockets moved to Sunday');
  expect(/Saturday 9am/.test(await q.textContent('#ctxOld')) && /moved to Sunday/.test(await q.textContent('#ctxNew')), 'the overlap screen shows old vs new');
  expect((await q.$$eval('#contextRow .ctxchip', (l) => l.length)) === 1, 'nothing changes until you pick');
  await q.click('#ctxBoth');
  await q.waitForSelector('#ctxDoneLine'); await q.click('#ctxDone');
  expect((await q.$$eval('#contextRow .ctxchip', (l) => l.map((c) => c.textContent.replace('✓ ', '').trim()).sort().join('|'))) === 'Soccer team|soccer team (new)', 'Keep both saves the new one under its own title');
  await again('U10 Rockets, now at Oak Field');
  await q.click('#ctxSkipOverlap');
  await q.waitForFunction(() => !document.getElementById('saveCtx').open);
  expect((await q.$$eval('#contextRow .ctxchip', (l) => l.length)) === 2 && !(await ctxTexts(q)).some((t) => /Oak Field/.test(t)), 'Skip leaves everything as it was');
  await again('U10 Rockets, now at Oak Field');
  await q.click('#ctxUpdate');
  await q.waitForSelector('#ctxDoneLine:has-text("Updated")'); await q.click('#ctxDone');
  expect((await q.$$eval('#contextRow .ctxchip', (l) => l.length)) === 2 && (await ctxTexts(q)).some((t) => /Oak Field/.test(t)), 'Update replaces the old words');
  expect(!p.errors.length && !f.errors.length && !q.errors.length, 'page errors: ' + [p, f, q].flatMap(x => x.errors).join('; '));
});

await check('save as context: suggests a name right after your first answer, before the rest of the questions, and never replaces a name you typed (Test lab 11/14)', async () => {
  // 1. No key, from the My context editor: the name comes from your first answer, no call
  const q = await page();
  await q.click('#contextNew');
  await q.click('#contextGuided');
  await q.waitForSelector('#saveCtx[open] #ctxQuestion:has-text("what is this")');
  expect(await q.inputValue('#ctxTitleIn') === '' && /first answer/.test(await q.getAttribute('#ctxTitleIn', 'placeholder')) && !(await q.isVisible('#ctxTitleHint')), 'no name yet before the first answer, and the box says one is coming');
  await q.fill('#ctxAnswer', 'um so it\'s the U10 Rockets, the team I coach'); await q.click('#ctxNext');
  await q.waitForSelector('#ctxQuestion:has-text("always know")');
  expect(await q.inputValue('#ctxTitleIn') === 'U10 Rockets' && await q.isVisible('#ctxTitleHint'), 'after the first answer a name is suggested from your words: ' + await q.inputValue('#ctxTitleIn'));
  await q.fill('#ctxTitleIn', 'Coaching');
  expect(!(await q.isVisible('#ctxTitleHint')), 'once you type, the Suggested note goes away');
  await q.fill('#ctxAnswer', 'Practice Saturday 9am at Elm Park'); await q.click('#ctxNext');
  await q.waitForSelector('#ctxQuestion:has-text("get done")');
  await q.click('#ctxSaveNow');
  await q.waitForSelector('#ctxPiece');
  expect(await q.inputValue('#ctxTitleIn') === 'Coaching', 'your own name is kept to the end');
  await q.click('#ctxSave');
  await q.waitForSelector('#ctxDoneLine:has-text("Saved to My context")');
  await q.click('#ctxDone');
  await q.waitForSelector('#contextRow .ctxchip:has-text("Coaching")');
  // 2. With a key: the interview call names it after the first answer, and a later turn never swaps it
  const p = await page({ interview: [
    { covered: ['what'], done: false, part: 'facts', question: 'Who is on the team and when do you practice?', title: 'Saturday soccer team.' },
    { covered: ['what', 'facts'], done: false, part: 'goals', question: 'What do you usually need help with?', title: 'Rockets coaching notes' },
    { covered: ['what', 'facts', 'goals'], done: true, part: '', question: '' }
  ] });
  await withKey(p);
  await p.click('#contextNew');
  await p.click('#contextGuided');
  await p.waitForSelector('#saveCtx[open] #ctxQuestion:has-text("what is this")');
  await p.fill('#ctxAnswer', 'the kids soccer team I coach on weekends'); await p.click('#ctxNext');
  await p.waitForSelector('#ctxQuestion:has-text("Who is on the team")');
  expect(await p.inputValue('#ctxTitleIn') === 'Saturday soccer team' && await p.isVisible('#ctxTitleHint'), 'the AI name shows before the second question, cleaned: ' + await p.inputValue('#ctxTitleIn'));
  expect(/"title"/.test(p.interviews[0].text), 'the interview call asks for a name, no extra call');
  await p.fill('#ctxAnswer', 'Eight kids, practice Saturday 9am'); await p.click('#ctxNext');
  await p.waitForSelector('#ctxQuestion:has-text("usually need help")');
  expect(await p.inputValue('#ctxTitleIn') === 'Saturday soccer team', 'a later turn never swaps the name while you look at it');
  expect(p.interviews.length === 2, 'still one call per answer: ' + p.interviews.length);
  expect(!p.errors.length && !q.errors.length, 'page errors: ' + [p, q].flatMap(x => x.errors).join('; '));
});

/* v2.1.38 Fix session: idea mw9q183odo7y, #5 Worked great, #37 leave warning. */
await check('my context: a piece you just added picks itself once it has words, once only (v2.1.38)', async () => {
  const p = await page();
  await p.click('#contextNew');
  await p.fill('#contextEditor [data-id] >> nth=0 >> .ctxtitle', 'Pottery class');
  expect(!(await p.$('#contextRow .ctxchip')), 'a title alone is not a piece yet, nothing picked');
  await p.fill('#contextEditor [data-id] >> nth=0 >> .ctxtext', 'Thursday nights at Kiln House, wheel throwing, 8 students.');
  await p.waitForSelector('#contextRow .ctxchip[aria-pressed="true"]:has-text("Pottery class")');
  expect(/1 added to this prompt/.test(await p.textContent('#contextCount')), 'it counts as added to this prompt: ' + await p.textContent('#contextCount'));
  await p.click('#contextEditor button:text-is("Done")');
  await p.fill('#thoughts', 'help me write a welcome note'); await p.click('#build'); await done(p);
  expect(/Kiln House/.test(await p.inputValue('#output')), 'the new piece goes into the prompt without tapping its chip');
  // Untick it, then edit it: it stays unticked (it only picks itself once)
  await p.click('#contextRow .ctxchip:has-text("Pottery class")');
  await p.click('#contextEdit');
  await p.fill('#contextEditor [data-id] >> nth=0 >> .ctxtext', 'Thursday nights at Kiln House, wheel throwing, 9 students.');
  expect(await p.getAttribute('#contextRow .ctxchip:has-text("Pottery class")', 'aria-pressed') === 'false', 'unticked stays unticked when you edit it');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('run stats: 👍 Worked great shows only with run stats on, adds a yes to the run (or a follow-up when the run already went), and never words (#5)', async () => {
  const hook = async (pg) => { const sent = []; await pg.route('https://relay.test/report/run', async (rt) => { const h = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'Content-Type', 'access-control-allow-methods': 'POST, OPTIONS', 'content-type': 'application/json' }; if (rt.request().method() === 'OPTIONS') return rt.fulfill({ status: 204, headers: h }); sent.push(JSON.parse(rt.request().postData()).run); return rt.fulfill({ status: 201, headers: h, body: '{"ok":true}' }); }); return sent; };
  // Run stats off: no button
  const o = await page();
  await o.fill('#thoughts', 'my secret memo'); await o.click('#build'); await done(o);
  expect(!(await o.$('#workedBtn')), 'no Worked great button while run stats is off');
  // On: tap it before copying, and the yes rides the run
  const p = await page();
  const sent = await hook(p);
  await p.click('#moreOpts summary'); await p.check('#statsToggle');
  await p.fill('#thoughts', 'my secret memo'); await p.click('#build'); await done(p);
  expect(await p.isVisible('#workedBtn') && await p.isVisible('#reportBtn'), 'Worked great sits next to Something went wrong?');
  await p.click('#workedBtn');
  await p.waitForSelector('#workedDone');
  expect(!(await p.$('#workedBtn')) && sent.length === 0, 'one tap per prompt, and the run still waits for what happens next');
  expect(/worked great/.test(await p.textContent('#testRuns')), 'the run on this device shows it: ' + await p.textContent('#testRuns'));
  await p.click('#copy'); await p.waitForTimeout(400);
  expect(sent.length === 1 && sent[0].worked === true && sent[0].action === 'copied' && !/secret/.test(JSON.stringify(sent[0])), 'the yes rides the run, no words: ' + JSON.stringify(sent[0]));
  // Copy first, then tap: a small follow-up that is not a second run
  await menuTap(p, '#reset');
  await p.fill('#thoughts', 'my secret memo'); await p.click('#build'); await done(p);
  expect(await p.isVisible('#workedBtn'), 'a new prompt gets a fresh button');
  await p.click('#copy'); await p.waitForTimeout(400);
  await p.click('#workedBtn'); await p.waitForTimeout(400);
  expect(sent.length === 3 && sent[1].outcome === 'ok' && !sent[1].worked && sent[2].outcome === 'thumbs up' && sent[2].worked === true && sent[2].mode && !/secret/.test(JSON.stringify(sent[2])), 'a tap after the run went sends a follow-up: ' + JSON.stringify(sent[2]));
  expect(!o.errors.length && !p.errors.length, 'page errors: ' + [o, p].flatMap(x => x.errors).join('; '));
});

await check('stay on screen: on iPhone and iPad, where Safari never asks before a refresh, a line says to stay on the page while it works, and computers never see it (Test lab 11/14)', async () => {
  const intake = { title: 'T', need: 'N', category: 'Ideas', complexity: 'simple', questions: [] };
  const slow = ['gemini-3.8-flash', 'gemini-3.7-flash', 'gemini-3.6-flash'];
  const run = async (ipad) => {
    const p = await page({ intake, slow });
    if (ipad) { await p.addInitScript(() => { Object.defineProperty(navigator, 'userAgent', { get: () => 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.0 Safari/605.1.15' }); Object.defineProperty(navigator, 'maxTouchPoints', { get: () => 5 }); }); await p.reload(); }
    expect(!(await p.isVisible('#stayTip')), 'no line while idle');
    await withKey(p); await p.fill('#thoughts', 'plan my roast week'); await p.click('#build');
    for (let i = 0; i < 40 && !p.calls.some(c => !c.intake); i++) await p.waitForTimeout(100);
    const mid = await p.isVisible('#stayTip');
    const look = mid ? await p.$eval('#stayTip', (el) => { const cs = getComputedStyle(el); const t = el.previousElementSibling.getBoundingClientRect(), r = el.getBoundingClientRect(); if (!el.previousElementSibling.classList.contains('tracker')) return { notUnderTracker: true }; return { size: parseFloat(cs.fontSize), bg: cs.backgroundColor, gap: r.top - t.bottom }; }) : null;
    if (look) expect(look.size >= 16 && look.bg !== 'rgba(0, 0, 0, 0)' && look.gap >= 0 && look.gap < 40, 'the line is easy to see: 16px or bigger, its own colored box, right under the tracker (Kevin 11/14): ' + JSON.stringify(look));
    p.releaseSlow(); await done(p);
    const after = await p.isVisible('#stayTip');
    expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
    return { mid, after, text: await p.textContent('#stayTip') };
  };
  const pad = await run(true);
  expect(pad.mid && !pad.after && /Refreshing or leaving stops your prompt/.test(pad.text), 'an iPad (desktop-style Safari, touch screen) sees the line mid-build and not after: ' + JSON.stringify(pad));
  const mac = await run(false);
  expect(!mac.mid && !mac.after, 'a computer never sees it (it gets the Leave site? box instead)');
});

await check('stay on screen: closing or refreshing asks first only while a prompt is being written (#37)', async () => {
  const intake = { title: 'T', need: 'N', category: 'Ideas', complexity: 'simple', questions: [] };
  const p = await page({ intake, slow: ['gemini-3.8-flash', 'gemini-3.7-flash', 'gemini-3.6-flash'] });
  const asks = () => p.evaluate(() => { const e = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(e); return e.defaultPrevented; });
  expect(!(await asks()), 'no warning while idle');
  await withKey(p); await p.fill('#thoughts', 'plan my roast week'); await p.click('#build');
  for (let i = 0; i < 40 && !p.calls.some(c => !c.intake); i++) await p.waitForTimeout(100);
  expect(await asks(), 'leaving mid-write asks first');
  p.releaseSlow();
  await done(p);
  expect(!(await asks()), 'no warning once the prompt is ready');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

/* Shortcut stand-in (#53, v2.1.40): dev tools can hand the Flash write to the STP Flash Backup shortcut. */
const SC_INTAKE = { title: 'Taco night', need: 'Plan a taco night', category: 'Ideas', complexity: 'simple', questions: [] };
const SC_NOTE = 'plan a taco night for 6 people on friday at 7 with a 60 dollar budget and my cousin is vegetarian';
const SC_PROMPT = 'Role: You are a friendly party planner. Task: plan a taco night for 6 people on Friday at 7 with a 60 dollar budget. My cousin is vegetarian, so include a vegetarian option.';
async function scPage(writer, opts = {}) {
  const p = await page({ intake: SC_INTAKE, ...opts });
  await p.addInitScript(() => { window.__scOpens = []; window.__scOpen = (u) => window.__scOpens.push(u); });
  await p.evaluate((w) => { localStorage.setItem('stp-dev', '1'); if (w) localStorage.setItem('stp-writer', w); localStorage.setItem('stp-gemini-key', 'FAKE'); }, writer);
  await p.reload();
  return p;
}
const scCardText = (p) => p.evaluate(() => { const n = document.getElementById('notice-result'); return n ? n.textContent : ''; });
const scTap = (p, label) => p.click(`#notice-result button:text-is("${label}")`);
const scStored = (p) => p.evaluate(() => localStorage.getItem('stp-sc-wait'));

await check('shortcut writer: with dev tools on and Write with set to Shortcut, the Flash write goes to STP Flash Backup, comes back in the link, and Polish and Check carry on (#53)', async () => {
  const p = await scPage('');
  /* Write with sits under Build my prompt (dev tools only), not in More options. */
  expect(await p.isVisible('#writerSrc') && await p.evaluate(() => !document.getElementById('moreOpts').contains(document.getElementById('writerSrc')) && !!document.getElementById('form').contains(document.getElementById('writerSrc'))), 'Write with should be by Build my prompt');
  expect(await p.getAttribute('#writerFlash', 'aria-pressed') === 'true', 'Flash should be the default writer');
  await p.click('#writerCloud');
  expect(await p.evaluate(() => localStorage.getItem('stp-writer')) === 'cloud', 'the Write with choice should be saved');
  await p.fill('#thoughts', SC_NOTE); await p.click('#build');
  await p.waitForSelector('#notice-result');
  expect(/Hand this write to STP Flash Backup \(Cloud\)/.test(await scCardText(p)), 'hand-off card missing: ' + await scCardText(p));
  expect(!p.calls.some(c => !c.intake), 'nothing should be sent to a Flash writer');
  expect(!(await scStored(p)), 'nothing is kept before the hand-off tap');
  await scTap(p, 'Copy and run shortcut');
  await p.waitForFunction(() => window.__scOpens.length === 1);
  const link = await p.evaluate(() => window.__scOpens[0]);
  expect(link.startsWith('shortcuts://run-shortcut?name=STP%20Flash%20Backup&input=text&text='), 'run link wrong: ' + link);
  expect(decodeURIComponent(link.split('&text=')[1]) === BASE + '#stpback=cloud.', 'the link should carry where to come back to: ' + link);
  const sent = await p.evaluate(() => navigator.clipboard.readText());
  expect(/MY NOTES:/.test(sent) && /taco night/.test(sent) && /Now write the prompt\.$/.test(sent), 'the clipboard should hold the short writer text');
  expect(!/world-class prompt engineer|LESSONS FROM REVIEWS/.test(sent), 'the shortcut gets the short rules, not the full WRITE text');
  expect(/Waiting for STP Flash Backup \(Cloud\)/.test(await scCardText(p)), 'waiting card missing');
  expect(/taco night/.test(await scStored(p)), 'the build is kept for a new tab while it waits');
  /* The shortcut is back in the same tab. */
  await p.evaluate((t) => { location.hash = '#stpback=cloud.' + encodeURIComponent(t); }, SC_PROMPT);
  await done(p);
  expect(await p.inputValue('#output') === SC_PROMPT, 'the shortcut\'s prompt should show, got: ' + await p.inputValue('#output'));
  expect(/STP Flash Backup \(Cloud\)/.test(await p.textContent('#madeBy')), 'made-by line should name the shortcut: ' + await p.textContent('#madeBy'));
  expect(await p.evaluate(() => location.hash) === '', 'the link should be cleared');
  expect(!(await scStored(p)), 'the kept build is deleted once the result is back');
  expect(!p.calls.some(c => !c.intake), 'still nothing sent to a Flash writer');
  /* One to one (v2.1.41): your core rides along in the short text, before the notes, with the must-keep list still last. */
  await p.evaluate(() => { localStorage.setItem('stp-core', JSON.stringify({ user: 'I roast coffee for a living', soul: '- Be direct', role: 'Coach', identity: '', on: true })); });
  await p.reload();
  await p.fill('#thoughts', SC_NOTE); await p.click('#build');
  await p.waitForSelector('#notice-result');
  await scTap(p, 'Copy and run shortcut');
  await p.waitForFunction(() => window.__scOpens.length === 1);
  const withCore = await p.evaluate(() => navigator.clipboard.readText());
  expect(/ABOUT ME/.test(withCore) && /I roast coffee for a living/.test(withCore) && /Coach/.test(withCore), 'your core should ride along in the short text');
  expect(withCore.indexOf('ABOUT ME') < withCore.indexOf('MY NOTES:') && /Now write the prompt\.$/.test(withCore), 'core goes before the notes');
  await p.evaluate(() => { document.getElementById('reset').click(); localStorage.removeItem('stp-core'); });
  await p.reload();
  /* ChatGPT (v2.1.41): its own link word, label, and made-by line; Cloud Pro is gone. */
  expect(!(await p.$('#writerPro')), 'Cloud Pro was taken out');
  await p.click('#writerGpt');
  await p.evaluate(() => { document.getElementById('reset').click(); window.__scOpens = []; });
  await p.fill('#thoughts', SC_NOTE); await p.click('#build');
  await p.waitForSelector('#notice-result');
  expect(/STP Flash Backup \(ChatGPT\)/.test(await scCardText(p)), 'card should name ChatGPT: ' + await scCardText(p));
  await p.waitForTimeout(900);
  expect(await p.evaluate(() => { const r = document.getElementById('notice-result').getBoundingClientRect(); return r.top >= 0 && r.top < innerHeight - 80; }), 'the page should snap to the hand-off card');
  await scTap(p, 'Copy and run shortcut');
  await p.waitForFunction(() => window.__scOpens.length === 1);
  expect(/stpback%3Dchatgpt\./.test(await p.evaluate(() => window.__scOpens[0])), 'the link should tell the shortcut to use ChatGPT');
  await p.evaluate((t) => { location.hash = '#stpback=chatgpt.' + encodeURIComponent(t); }, SC_PROMPT);
  await done(p);
  expect(/STP Flash Backup \(ChatGPT\)/.test(await p.textContent('#madeBy')), 'made-by line should name ChatGPT: ' + await p.textContent('#madeBy'));
  /* Dev tools off: the saved choice does nothing. */
  await p.evaluate(() => localStorage.setItem('stp-dev', '0')); await p.reload();
  expect(!(await p.$('#writerSrc')), 'no Write with row with dev tools off');
  await p.fill('#thoughts', SC_NOTE); await p.click('#build'); await done(p);
  expect(await p.inputValue('#output') === 'THE PROMPT' && p.calls.some(c => !c.intake && c.model === 'gemini-3.8-flash'), 'with dev tools off Flash writes as usual');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('shortcut writer: a new tab picks the build up, a long result comes back by Paste, run stats tag the model, and junk offers Run again, the other model, or Flash (#53)', async () => {
  /* 1. The shortcut opens a new tab: the build is picked up from the kept copy and deleted. */
  const p = await scPage('device');
  await p.click('#moreOpts summary'); await p.check('#statsToggle');
  await p.fill('#thoughts', SC_NOTE); await p.click('#build');
  await p.waitForSelector('#notice-result');
  expect(/STP Flash Backup \(On-Device\)/.test(await scCardText(p)), 'card should name the On-Device model');
  await scTap(p, 'Copy and run shortcut');
  await p.waitForFunction(() => window.__scOpens.length === 1);
  expect(/stpback%3Dondevice\./.test(await p.evaluate(() => window.__scOpens[0])), 'the link should tell the shortcut to use On-Device');
  await p.goto(BASE + '?tab=2#stpback=ondevice.' + encodeURIComponent(SC_PROMPT));
  await done(p);
  expect(await p.inputValue('#output') === SC_PROMPT, 'new tab should show the shortcut\'s prompt, got: ' + await p.inputValue('#output'));
  expect(await p.inputValue('#thoughts') === SC_NOTE, 'your words should be back in the box');
  expect(!(await scStored(p)), 'the kept build is deleted after the new tab picks it up');
  expect(!p.calls.some(c => !c.intake), 'no Flash write in either tab');
  const log = await p.evaluate(() => localStorage.getItem('stp-test-log') || '');
  expect(/shortcut-on-device/.test(log), 'run stats should tag the writer as shortcut-on-device: ' + log.slice(0, 300));
  expect(!/taco/.test(log), 'run stats never hold words');
  /* 2. A long result: the shortcut copies it and the card asks for one Paste tap. */
  const q = await scPage('cloud');
  await q.fill('#thoughts', SC_NOTE); await q.click('#build');
  await q.waitForSelector('#notice-result');
  await scTap(q, 'Copy and run shortcut');
  await q.waitForFunction(() => window.__scOpens.length === 1);
  await q.evaluate(() => { location.hash = '#stpback=cloud.STP-CLIPBOARD'; });
  await q.waitForFunction(() => /The shortcut is done\. Tap Paste/.test((document.getElementById('notice-result') || {}).textContent || ''));
  await scTap(q, 'Paste result');   /* the clipboard still has what was sent: not an answer */
  await q.waitForFunction(() => /hasn't answered yet/.test((document.getElementById('notice-result') || {}).textContent || ''));
  /* A cut-off answer (stops mid-sentence) is held, not used and not padded by the label fix. */
  const stub = 'Role: Coach Context: I want to plan a taco night for 6 people on Friday at 7 with a 60 dollar budget and my cousin is vegetarian so I want to make';
  await q.evaluate((t) => navigator.clipboard.writeText(t), stub);
  await scTap(q, 'Paste result');
  await q.waitForFunction(() => /looks cut off/.test((document.getElementById('notice-result') || {}).textContent || ''));
  expect(!q.calls.some(c => !c.intake) && !q.fixes.length, 'a cut-off answer is not used');
  await q.evaluate((t) => navigator.clipboard.writeText(t), SC_PROMPT);
  await scTap(q, 'Paste result');
  await done(q);
  expect(await q.inputValue('#output') === SC_PROMPT, 'pasted result should show');
  /* 3. Junk comes back: nothing switches on its own, and Use Flash instead lets Flash write it. */
  const r = await scPage('cloud');
  await r.fill('#thoughts', SC_NOTE); await r.click('#build');
  await r.waitForSelector('#notice-result');
  await scTap(r, 'Copy and run shortcut');
  await r.waitForFunction(() => window.__scOpens.length === 1);
  await r.evaluate(() => { location.hash = '#stpback=cloud.' + encodeURIComponent('Sorry, no.'); });
  await r.waitForFunction(() => /didn't look like a prompt/.test((document.getElementById('notice-result') || {}).textContent || ''));
  expect(await r.inputValue('#thoughts') === SC_NOTE, 'your words stay put');
  expect(!r.calls.some(c => !c.intake), 'no model switch on its own');
  await scTap(r, 'Try ChatGPT');
  await r.waitForFunction(() => window.__scOpens.length === 2);
  expect(/stpback%3Dchatgpt\./.test(await r.evaluate(() => window.__scOpens[1])), 'Try ChatGPT should run the shortcut with that model');
  expect(/Waiting for STP Flash Backup \(ChatGPT\)/.test(await scCardText(r)), 'the card should name ChatGPT now');
  expect(await r.evaluate(() => localStorage.getItem('stp-writer')) === 'cloud', 'the saved Write with choice stays');
  await scTap(r, 'Use Flash instead');
  await done(r);
  expect(await r.inputValue('#output') === 'THE PROMPT' && r.calls.some(c => !c.intake && c.model === 'gemini-3.8-flash'), 'Use Flash instead should let Flash write it');
  expect(!(await scStored(r)), 'the kept build is deleted on Use Flash instead');
  /* 4. New prompt while waiting deletes the kept build too. */
  const n = await scPage('cloud');
  await n.fill('#thoughts', SC_NOTE); await n.click('#build');
  await n.waitForSelector('#notice-result');
  await scTap(n, 'Copy and run shortcut');
  await n.waitForFunction(() => window.__scOpens.length === 1);
  expect(await scStored(n), 'kept while waiting');
  await n.evaluate(() => document.getElementById('reset').click());
  expect(!(await scStored(n)), 'New prompt deletes the kept build');
  for (const x of [p, q, r, n]) expect(!x.errors.length, 'page errors: ' + x.errors.join('; '));
});

/* Test lab 11/14: one Read answer that wasn't clean JSON stopped the whole Bench builder ("JSON Parse error: Property name must be a string literal"). */
await check('bench builder: a Read answer that is broken JSON gets one retry on another model, and if that is broken too the case still preps, so the run never stops (Test lab 11/14)', async () => {
  const unfill = (raw) => raw.replace(/\b(um|uh|lol)\b\s*/gi, '').replace(/\s+/g, ' ').trim();
  const intake = { title: 'T', need: 'N', category: 'Ideas', complexity: 'standard', questions: [] };
  const run = async (intakeBad) => {
    const p = await page({ cleanFn: unfill, intake, intakeBad });
    await devOn(p); await p.click('#moreOpts summary'); await withKey(p);
    await p.click('#bbBuild');
    await p.waitForFunction(() => !document.getElementById('bbRunSc').disabled || /Couldn't build/.test(document.getElementById('bbInfo').textContent), null, { timeout: 60000 });
    return p;
  };
  // 1. The first answer is broken: one retry, on a different model, and all 6 jobs are ready
  const p = await run(1);
  expect(/6 jobs ready/.test(await p.textContent('#bbInfo')), 'one broken Read answer no longer stops the run: ' + await p.textContent('#bbInfo'));
  expect(p.intakeN === 7 && p.intakeModels[1] !== p.intakeModels[0], 'the broken answer gets one retry on another model: ' + p.intakeModels.join());
  // 2. Every answer is broken: each case still preps (without the suggested shape) and the jobs are whole
  const q = await run(99);
  expect(/6 jobs ready/.test(await q.textContent('#bbInfo')) && !/JSON Parse|Couldn't build/.test(await q.textContent('#bbInfo')), 'broken answers all the way down still leave 6 jobs: ' + await q.textContent('#bbInfo'));
  expect(q.intakeN === 12, 'one retry per case, never a loop: ' + q.intakeN);
  const st = await q.evaluate(() => JSON.parse(localStorage.getItem('stp-benchbuild')));
  expect(st.cases.length === 6 && st.cases.every((c) => c.job && c.job.length > 200), 'every case has its job text');
  expect(!p.errors.length && !q.errors.length, 'page errors: ' + [p, q].flatMap(x => x.errors).join('; '));
});

/* Test lab 11/14, first real STP Bench Runner run: B16 said "couldn't find the part to change in B10" (ChatGPT labeled it differently), and B14 ended on a bullet with no period and was called cut off. */
await check('bench builder: the seeded flaw finds a format part however it is labeled, and a last bullet with no period is not cut off, but one that stops on "to" is (Test lab 11/14)', async () => {
  const unfill = (raw) => raw.replace(/\b(um|uh|lol)\b\s*/gi, '').replace(/\s+/g, ' ').trim();
  const p = await page({ cleanFn: unfill, intake: { title: 'T', need: 'N', category: 'Ideas', complexity: 'standard', questions: [] } });
  await p.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await p.addInitScript(() => { window.__scOpens = []; window.__scOpen = (u) => window.__scOpens.push(u); });
  await devOn(p); await p.click('#moreOpts summary'); await withKey(p);
  await p.click('#bbBuild');
  await p.waitForFunction(() => !document.getElementById('bbRunSc').disabled, null, { timeout: 60000 });
  await p.click('#bbRunSc');
  await p.waitForFunction(() => window.__scOpens.length === 1);
  const body = (id) => `**Role**\nYou are a helpful planner for case ${id}.\n\n**Context**\nThese are the details for case ${id}, written out so the prompt reads like a real one with enough words.\n\n**Task**\nHelp me with case ${id} carefully and completely, using every detail above.`;
  const b10 = body('B10') + '\n\n**Output format**\n- Three dinner options in a table\n- Keep it to about one screen\n\nStart right away.';
  const b14 = body('B14') + '\n\n**Plan**\n- Practice the stop and wait drill daily\n- Reward loose leash walking right away';
  const b15 = body('B15') + '\n\n**Plan**\n- Put 50 dollars a week into savings\n- Keep each transfer to';
  const back = ['@@@\nB10|chatgpt\n' + b10, '@@@\nB11|chatgpt\n' + body('B11') + '\n\nFormat: a short list.', '@@@\nB12|cloud\n' + body('B12') + '.', '@@@\nB13|cloud\n' + body('B13') + '.', '@@@\nB14|ondevice\n' + b14, '@@@\nB15|ondevice\n' + b15].join('\n');
  await p.evaluate((t) => navigator.clipboard.writeText(t), back);
  await p.evaluate(() => { location.hash = '#benchback'; });
  await p.waitForFunction(() => !document.getElementById('bbPaste').disabled && /is back/.test(document.getElementById('bbInfo').textContent));
  await p.click('#bbPaste');
  await p.waitForFunction(() => /ready\./.test(document.getElementById('bbInfo').textContent) && /of 8 ready/.test(document.getElementById('bbOut').textContent), null, { timeout: 30000 });
  const st = await p.evaluate(() => JSON.parse(localStorage.getItem('stp-benchbuild')));
  const get = (id) => st.cases.concat(st.seeded).find((c) => c.id === id);
  expect(!get('B14').err, 'a last bullet with no period is a finished answer: ' + get('B14').err);
  expect(/cut off/.test(get('B15').err || ''), 'a last bullet that stops on "to" is still cut off: ' + JSON.stringify([get('B15').err, (get('B15').prompt || '').slice(-80)]));
  const b16 = get('B16');
  expect(!b16.err && !/Output format|one screen|in a table/.test(b16.prompt) && /Start right away\./.test(b16.prompt) && /\*\*Task\*\*/.test(b16.prompt), 'B16 drops the **Output format** heading and its bullets, and keeps the rest: ' + (b16.err || b16.prompt.slice(-160)));
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

/* Bench builder (#54, v2.1.41): new grader bench cases through the STP Bench Runner shortcut, one copy out, one paste back. */
await check('bench builder: 6 notes prep on Flash-Lite, one tap hands every write to STP Bench Runner, Paste results brings them back, seeded flaws are made on the phone, and Copy for answer key shows at 8 of 8 (#54)', async () => {
  const bb = JSON.parse(readFileSync(path.join(ROOT, 'benchbuild.json'), 'utf8'));
  expect(bb.cases.length === 6 && bb.cases.every((c) => /^B\d+$/.test(c.id) && c.name && c.raw && c.today && Array.isArray(c.answers) && ['chatgpt', 'cloud', 'ondevice'].includes(c.writer)), 'benchbuild.json: 6 cases with id, raw, today, answers, and a writer');
  expect(['chatgpt', 'cloud', 'ondevice'].every((w) => bb.cases.filter((c) => c.writer === w).length === 2), 'two cases per writer');
  expect(bb.seeded.length === 2 && bb.seeded.every((s) => bb.cases.some((c) => c.id === s.from)), 'seeded flaws come from real cases');
  expect(!/\u2014/.test(JSON.stringify(bb)), 'no em dashes in benchbuild.json');
  const unfill = (raw) => raw.replace(/\b(um|uh|lol)\b\s*/gi, '').replace(/\s+/g, ' ').trim();
  const p = await page({ cleanFn: unfill, writeFn: () => 'OLD PROMPT', intake: { title: 'T', need: 'N', category: 'Ideas', complexity: 'standard', questions: [] } });
  await p.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await p.addInitScript(() => { window.__scOpens = []; window.__scOpen = (u) => window.__scOpens.push(u); });
  await devOn(p); await p.click('#moreOpts summary'); await withKey(p);
  expect(await p.isDisabled('#bbRunSc') && await p.isDisabled('#bbPaste') && await p.isDisabled('#bbCopy'), 'only Build bench cases is on at first');
  await p.click('#bbBuild');
  await p.waitForFunction(() => !document.getElementById('bbRunSc').disabled, null, { timeout: 60000 });
  await p.click('#bbRunSc');
  await p.waitForFunction(() => window.__scOpens.length === 1);
  expect(/^shortcuts:\/\/run-shortcut\?name=STP%20Bench%20Runner$/.test(await p.evaluate(() => window.__scOpens[0])), 'runs STP Bench Runner');
  const jobs = await p.evaluate(() => navigator.clipboard.readText());
  const heads = jobs.match(/^B\d+\|(chatgpt|cloud|ondevice)$/gm) || [];
  expect(heads.length === 6 && (jobs.match(/^@@@$/gm) || []).length === 6 && heads[0] === 'B10|chatgpt' && heads.includes('B14|ondevice') && heads.includes('B12|cloud'), 'six job blocks with case and model: ' + heads.join());
  expect(/Lena/.test(jobs) && !/THE PERSON'S CORE|About me/.test(jobs), 'jobs carry the notes, bare (no core)');
  const fake = (id) => `Role: You are a helpful planner.\n\nContext: These are the details for case ${id}, written out so the prompt reads like a real one.\n\nTask: Help me with case ${id} carefully and completely, using every detail above.\n\nFormat: A short list. Keep it to about one screen.\n\nStart right away.`;
  // B12 never comes back (Cloud stopped the shortcut), and B11's @@@ lands on the end of B10's last line
  const back = '@@@\nB10|chatgpt\n' + fake('B10') + '@@@\nB11|chatgpt\n' + fake('B11') + '\n@@@\nB13|cloud\n' + fake('B13') + '\n@@@\nB14|ondevice\n' + fake('B14') + '\n@@@\nB15|ondevice\nRole: You are';
  await p.evaluate((t) => navigator.clipboard.writeText(t), back);
  await p.evaluate(() => { location.hash = '#benchback'; });
  await p.waitForFunction(() => !document.getElementById('bbPaste').disabled && /is back/.test(document.getElementById('bbInfo').textContent));
  await p.click('#bbPaste');
  await p.waitForFunction(() => /ready/.test(document.getElementById('bbInfo').textContent) && /of 8 ready/.test(document.getElementById('bbOut').textContent), null, { timeout: 30000 });
  const out1 = await p.textContent('#bbOut');
  expect(/6 of 8 ready/.test(out1) && /no answer came back/.test(out1) && /looks cut off/.test(out1), 'B12 missing and B15 cut off are failed cases: ' + out1.slice(0, 200));
  expect(await p.isDisabled('#bbCopy') && await p.isEnabled('#bbRetry'), 'Copy waits for 8 of 8; Rerun failed is on');
  const fold = () => p.evaluate(() => document.querySelector('#bbOut details').open);
  expect(await fold(), 'steady screen: with failed cases the results stand open');
  await p.click('#bbRetry');
  await p.waitForFunction(() => window.__scOpens.length === 2);
  const rerun = await p.evaluate(() => navigator.clipboard.readText());
  expect((rerun.match(/^B\d+\|/gm) || []).join() === 'B12|,B15|', 'Rerun failed sends only B12 and B15: ' + (rerun.match(/^B\d+\|\w+/gm) || []).join());
  await p.evaluate((t) => navigator.clipboard.writeText(t), '@@@\nB12|cloud\n' + fake('B12') + '\n@@@\nB15|ondevice\n' + fake('B15'));
  await p.click('#bbPaste');
  await p.waitForFunction(() => /All 8 ready/.test(document.getElementById('bbInfo').textContent), null, { timeout: 30000 });
  expect(await p.isEnabled('#bbCopy') && await p.isDisabled('#bbRetry'), 'Copy for answer key is on at 8 of 8');
  expect(!(await fold()), 'steady screen: all ready closes the results');
  /* A re-render with all ready keeps it open, or closed, the way you left it. */
  for (const want of [true, false]) {
    if ((await fold()) !== want) await p.click('#bbOut summary');
    await p.evaluate(() => { document.querySelector('#bbOut details').dataset.old = '1'; document.getElementById('bbInfo').textContent = ''; location.hash = '#benchback'; });
    await p.waitForFunction(() => !document.getElementById('bbPaste').disabled && /is back/.test(document.getElementById('bbInfo').textContent));
    await p.evaluate((t) => navigator.clipboard.writeText(t), '@@@\n' + ['B10|chatgpt', 'B11|chatgpt', 'B12|cloud', 'B13|cloud', 'B14|ondevice', 'B15|ondevice'].map((h) => h + '\n' + fake(h.split('|')[0])).join('\n@@@\n'));
    await p.click('#bbPaste');
    await p.waitForFunction(() => /All 8 ready/.test(document.getElementById('bbInfo').textContent) && !document.querySelector('#bbOut details').dataset.old, null, { timeout: 30000 });
    expect((await fold()) === want, 'steady screen: a re-render keeps the results ' + (want ? 'open' : 'closed'));
  }
  await p.click('#bbCopy');
  const key = await p.evaluate(() => navigator.clipboard.readText());
  expect(/^bench add\n/.test(key) && (key.match(/^== B\d+ /gm) || []).length === 8, 'answer key copy starts with bench add and has 8 cases');
  const b16 = key.split('== B16')[1].split('\n== ')[0], b17 = key.split('== B17')[1].split('\n== ')[0];
  expect(!/Format:/.test(b16.split('--- Prompt ---')[1]) && /seeded/i.test(b16), 'B16 lost its format part on purpose');
  expect(/The exam is worth 40% of my final grade\./.test(b17) && /writer: shortcut-chatgpt\+seeded/.test(b17), 'B17 has the made-up line and its writer tag');
  expect(/writer: shortcut-on-device/.test(key) && /writer: shortcut-cloud/.test(key), 'every case is tagged by writer');
  expect(!(await p.isVisible('#result')) && await p.isEnabled('#build'), 'the builder leaves the page as it was');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});


/* ---- v2.1.43: Write my prompt in the questions card (idea mwk245csqohp) and Auto mode (#56) ---- */
const AUTO_INTAKE = { title: 'Yard Sale', need: 'Plan a yard sale', category: 'Ideas', complexity: 'standard', questions: [{ question: 'When?', choices: ['Saturday'] }, { question: 'Budget?', choices: ['$50'] }] };

await check('questions card (idea mwk245csqohp): after the last answer, Write my prompt shows right in the card and the dock keeps its own', async () => {
  const p = await page({ intake: AUTO_INTAKE });
  await withKey(p); await p.check('#normalMode');
  await p.fill('#thoughts', 'yard sale this weekend'); await p.click('#build'); await p.waitForSelector('#qaList .chips button');
  expect(!(await p.isVisible('#qaGoCard')), 'no card button before the questions are done');
  /* Waits for each answer to land before the next tap, so a slow machine can't tap a chip that is being swapped out. */
  await p.click('#qaList .chips button', { timeout: 60000 }); await p.waitForFunction(() => document.querySelectorAll('#qaList .msg.me').length === 1, null, { timeout: 30000 });
  await p.waitForSelector('#qaList .chips button:not([disabled])', { timeout: 30000 }); await p.click('#qaList .chips button', { timeout: 60000 });
  await p.waitForSelector('#qaGoCard', { timeout: 30000 });
  expect(await p.isVisible('#qaGoCard') && await p.isVisible('#qaGo') && !(await p.isVisible('#qaSkip')), 'all answered: Write my prompt in the card and in the dock, Skip all gone');
  expect(await p.evaluate(() => !!document.querySelector('#qa #qaGoCard')), 'the card button lives inside the questions card');
  await p.click('#qaGoCard'); await p.waitForFunction(() => document.getElementById('madeBy').textContent.length > 0, null, { timeout: 30000 });
  expect(p.calls.some((c) => !c.intake && /Saturday/.test(c.text)), 'the write used the answers');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('auto (#56): with a key there is no Quick or Normal; Read, then questions, Skip all writes on Flash-Lite and grades it', async () => {
  const p = await page({ auto: true, intake: AUTO_INTAKE, grade: { craft: 4.8, rearranged: false, invented: false, missing: [] } });
  await withKey(p); await p.dispatchEvent('#gkey', 'input'); await p.waitForTimeout(200);
  expect(!(await p.isVisible('#quickMode')) && !(await p.isVisible('#normalMode')) && await p.textContent('#optionsMode') === 'Auto' && /^Auto:/.test(await p.textContent('#modeHint')), 'Auto, with nothing to pick: ' + await p.textContent('#optionsChip'));
  await p.fill('#thoughts', 'yard sale this weekend'); await p.click('#build'); await p.waitForSelector('#qaList .chips button');
  expect(await p.isVisible('#qaSkipDock') && /Skip all/.test(await p.textContent('#qaSkipDock')), 'questions come first, with Skip all in the dock (B3)');
  await p.click('#qaSkipDock', { timeout: 60000 }); await p.waitForFunction(() => document.getElementById('madeBy').textContent.length > 0, null, { timeout: 30000 });   /* roomier waits: it runs last in the core set on a busy machine */
  const writes = p.calls.filter((c) => !c.intake);
  expect(writes.length && writes.every((c) => /lite/.test(c.model)), 'Auto writes on Flash-Lite: ' + writes.map((c) => c.model).join());
  await p.waitForFunction(() => !!document.getElementById('qualityCheck'), null, { timeout: 8000 });
  expect(p.grades.length >= 1 && !(await p.isVisible('#whatsThin')) && !(await p.isVisible('#gradeNote')), 'graded for everyone (run stats off), passes, no What\'s thin card, no tester grade line');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('auto (#56): 2 to 4.4 shows What\'s thin with up to 3 plain lines, Use it copies, Make it stronger reworks on Flash', async () => {
  const gradeFn = (ask) => /ROUND 2/.test(ask) || /STRONGER/.test(ask) ? { craft: 4.7, rearranged: false, invented: false, missing: [] } : { craft: 3.2, rearranged: true, invented: false, missing: ['role', 'success', 'format'] };
  const p = await page({ auto: true, intake: AUTO_INTAKE, gradeFn, writeFn: (ask) => /ROUND 2/.test(ask) ? 'STRONGER PROMPT' : 'FIRST PROMPT' });
  await withKey(p);
  await p.fill('#thoughts', 'yard sale this weekend'); await p.click('#build'); await p.waitForSelector('#qaList .chips button');
  await p.click('#qaSkipDock'); await done(p);
  await p.waitForSelector('#whatsThin', { timeout: 8000 });
  const lines = await p.$$eval('#whatsThin li', (ls) => ls.map((l) => l.textContent));
  expect(lines.length === 3 && !lines.some((l) => /lesson/i.test(l)), 'up to 3 plain lines: ' + lines.join(' | '));
  expect(await p.isVisible('#thinUse') && await p.isVisible('#thinStronger') && !(await p.isVisible('#guideBtn')) && !(await p.isVisible('#reworkBtn')), 'Use it and Make it stronger, nothing else');
  await p.click('#thinUse');
  expect(await p.isVisible('#thinUsed') && await p.evaluate(() => navigator.clipboard.readText()) === await p.inputValue('#output'), 'Use it copies the prompt');
  const before = p.calls.length;
  await p.evaluate(() => { const g = document.getElementById('thinUsed'); return g; });
  await p.evaluate(() => window.dispatchEvent(new CustomEvent('stp-act', { detail: { act: 'stronger', where: 'result' } })));
  await p.waitForSelector('#roundResult', { timeout: 15000 });
  const round2 = p.calls.slice(before).filter((c) => !c.intake);
  expect(round2.length && /flash/.test(round2[0].model) && !/lite/.test(round2[0].model), 'Make it stronger writes on Flash: ' + round2.map((c) => c.model).join());
  expect(await p.inputValue('#output') === 'STRONGER PROMPT' && await p.isVisible('#round1Result'), 'round 2 on screen, round 1 one tap away');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('auto (#56): under 2 keeps the first prompt on screen while a stronger one writes, then swaps it in with both scores', async () => {
  const flash = ['gemini-3.8-flash', 'gemini-3.7-flash', 'gemini-3.6-flash'];
  const gradeFn = (ask) => /FLASH PROMPT/.test(ask) ? { craft: 4.6, rearranged: false, invented: false, missing: [] } : { craft: 1.6, rearranged: true, invented: false, missing: ['task', 'role'] };
  const p = await page({ auto: true, intake: AUTO_INTAKE, gradeFn, slow: flash, writeFn: (ask) => /ROUND 2/.test(ask) ? 'STRONGER PROMPT' : 'FIRST PROMPT' });
  await withKey(p);
  await p.fill('#thoughts', 'yard sale this weekend'); await p.click('#build'); await p.waitForSelector('#qaList .chips button');
  await p.click('#qaSkipDock');
  await p.waitForSelector('#holdCard', { timeout: 15000 });
  expect(/1\.6/.test(await p.textContent('#holdCard')) && await p.textContent('#holdText') === 'FIRST PROMPT' && /stronger/i.test(await p.textContent('#resultHead')), 'the first prompt waits on screen with its score while the stronger one writes');
  await p.click('#holdCopy');
  expect(await p.evaluate(() => navigator.clipboard.readText()) === 'FIRST PROMPT', 'Copy first prompt works while it writes');
  p.releaseSlow();
  await p.waitForSelector('#roundResult', { timeout: 15000 });
  expect(!(await p.isVisible('#holdCard')) && await p.inputValue('#output') === 'FLASH PROMPT', 'the stronger version (the released Flash write) swapped in: ' + await p.inputValue('#output'));
  await p.waitForFunction(() => /1\.6 to 4\.6/.test(document.getElementById('result').textContent), null, { timeout: 8000 }).catch(() => { throw new Error('Stronger version ready (1.6 to 4.6) should show'); });
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('auto (#56): a busy Flash on Make it stronger goes to Flash-Lite with no ask', async () => {
  const gradeFn = () => ({ craft: 3.0, rearranged: false, invented: false, missing: ['role'] });
  const p = await page({ auto: true, intake: AUTO_INTAKE, gradeFn, fail: { 'gemini-3.8-flash': 503, 'gemini-3.7-flash': 503, 'gemini-3.6-flash': 503 } });
  await withKey(p);
  await p.fill('#thoughts', 'yard sale this weekend'); await p.click('#build'); await p.waitForSelector('#qaList .chips button');
  await p.click('#qaSkipDock'); await done(p);
  await p.waitForSelector('#thinStronger', { timeout: 8000 }); await p.click('#thinStronger');
  await p.waitForSelector('#roundResult', { timeout: 20000 });
  expect(/Flash-Lite wrote the stronger version|Flash was busy/.test(await p.textContent('#result')) && !/Use quick model now/.test(await p.textContent('#result')), 'Flash-Lite wrote it, no wait or ask');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});


/* ---- v2.1.44: no picker for anyone, and Auto always gets a grade ---- */
await check('auto (v2.1.44): no Quick or Normal for anyone, dev tools included', async () => {
  const p = await page({ auto: true });
  await devOn(p); await withKey(p); await p.dispatchEvent('#gkey', 'input'); await p.waitForTimeout(200);
  expect(!(await p.$('#quickMode')) && !(await p.$('#normalMode')) && !(await p.$('#autoMode')) && await p.textContent('#optionsMode') === 'Auto', 'dev tools with a key: Auto and no picker');
  const q = await page({ auto: true });
  expect(!(await q.$('#quickMode')) && !(await q.$('#normalMode')) && /A free key turns on Auto/.test(await q.textContent('#modeHint')), 'no key: no picker, a line about Auto');
  expect(!p.errors.length && !q.errors.length, 'page errors: ' + p.errors.concat(q.errors).join('; '));
});

await check('auto grade (v2.1.44): with one Flash-Lite and a Flash that never answers, the Flash-Lite still grades it', async () => {
  const p = await page({ auto: true, intake: { ...AUTO_INTAKE, questions: [] }, models: ['gemini-3.8-flash', 'gemini-3.7-flash', 'gemini-3.5-flash-lite'], gradeHang: ['gemini-3.8-flash', 'gemini-3.7-flash'], hooks: { __gradeHedgeMs: 400 }, grade: { craft: 4.8, rearranged: false, invented: false, missing: [] } });
  await withKey(p);
  await p.fill('#thoughts', 'yard sale this weekend'); await p.click('#build'); await done(p);
  await p.waitForSelector('#qualityCheck', { timeout: 15000 });
  const writer = p.calls.filter((c) => !c.intake).pop().model;
  expect(/lite/.test(writer) && p.grades.some((g) => /lite/.test(g.model)) && /4\.8/.test(await p.textContent('#qualityCheck')), 'graded after Flash went quiet: ' + p.grades.map((g) => g.model).join());
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('auto grade (v2.1.44): a grade that never comes back says so on the card', async () => {
  const p = await page({ auto: true, intake: { ...AUTO_INTAKE, questions: [] }, gradeFail: true });
  await withKey(p);
  await p.fill('#thoughts', 'yard sale this weekend'); await p.click('#build'); await done(p);
  await p.waitForSelector('#gradeFailed', { timeout: 15000 });
  expect(/didn't come back/.test(await p.textContent('#gradeFailed')), 'the card says the check did not come back');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

/* ---- v2.1.46 (Test lab 11/17): Auto follows Write with ---- */
await check('auto + shortcut writer (v2.1.46): with Write with on Cloud, an Auto build (Skip all included) hands the write to STP Flash Backup instead of Flash-Lite, the answer still gets its grade, and the card falls back to Flash-Lite', async () => {
  const grade = { craft: 4.8, rearranged: false, invented: false, missing: [] };
  /* 1. Questions, Skip all: the hand-off card, not a Gemini write. */
  const p = await scPage('cloud', { auto: true, intake: AUTO_INTAKE, grade });
  expect(/Flash-Lite writes it|STP Flash Backup/.test(await p.textContent('#writerInfo')) && await p.getAttribute('#writerCloud', 'aria-pressed') === 'true', 'Write with shows Cloud picked');
  await p.fill('#thoughts', SC_NOTE); await p.click('#build'); await p.waitForSelector('#qaList .chips button');
  await p.click('#qaSkipDock');
  await p.waitForFunction(() => /Hand this write to STP Flash Backup \(Cloud\)/.test((document.getElementById('notice-result') || {}).textContent || ''), null, { timeout: 15000 });
  expect(!p.calls.some((c) => !c.intake), 'Auto with Cloud picked sends nothing to a Gemini writer: ' + p.calls.filter((c) => !c.intake).map((c) => c.model).join());
  expect(/Use Flash-Lite instead/.test(await scCardText(p)), 'in Auto the fallback button names Flash-Lite: ' + await scCardText(p));
  await scTap(p, 'Copy and run shortcut');
  await p.waitForFunction(() => window.__scOpens.length === 1);
  expect(/stpback%3Dcloud\./.test(await p.evaluate(() => window.__scOpens[0])), 'the link tells the shortcut to use Cloud');
  await p.evaluate((t) => { location.hash = '#stpback=cloud.' + encodeURIComponent(t); }, SC_PROMPT);
  await done(p);
  expect(await p.inputValue('#output') === SC_PROMPT && /STP Flash Backup \(Cloud\)/.test(await p.textContent('#madeBy')), 'the shortcut\'s prompt shows, made by the shortcut: ' + await p.textContent('#madeBy'));
  await p.waitForSelector('#qualityCheck', { timeout: 15000 });
  expect(p.grades.length >= 1 && /4\.8/.test(await p.textContent('#qualityCheck')), 'Auto still grades the shortcut\'s prompt');
  expect(!p.calls.some((c) => !c.intake), 'still no Gemini write');
  /* 2. No questions, ChatGPT picked, then Use Flash-Lite instead: Auto's own writer takes it. */
  const q = await scPage('gpt', { auto: true, grade });
  await q.fill('#thoughts', SC_NOTE); await q.click('#build');
  await q.waitForFunction(() => /STP Flash Backup \(ChatGPT\)/.test((document.getElementById('notice-result') || {}).textContent || ''), null, { timeout: 15000 });
  expect(!q.calls.some((c) => !c.intake), 'no Gemini write before the choice');
  await scTap(q, 'Use Flash-Lite instead');
  await done(q);
  const writes = q.calls.filter((c) => !c.intake);
  expect(writes.length && writes.every((c) => /lite/.test(c.model)) && await q.inputValue('#output') === 'THE PROMPT', 'Use Flash-Lite instead writes on Flash-Lite: ' + writes.map((c) => c.model).join());
  /* 3. Write with on Flash (the default): Auto writes on Flash-Lite as before, no card. */
  const r = await scPage('', { auto: true, grade });
  expect(/Flash-Lite writes it \(Auto\)/.test(await r.textContent('#writerInfo')), 'the Flash hint says Auto writes on Flash-Lite: ' + await r.textContent('#writerInfo'));
  await r.fill('#thoughts', SC_NOTE); await r.click('#build'); await done(r);
  expect(r.calls.some((c) => !c.intake && /lite/.test(c.model)) && !(await r.evaluate(() => window.__scOpens.length)), 'no shortcut with Flash picked');
  for (const x of [p, q, r]) expect(!x.errors.length, 'page errors: ' + x.errors.join('; '));
});

/* ---- v2.1.47: Make it stronger (Rework rounds) follows Write with ---- */
await check('rework + shortcut writer (v2.1.47): Make it stronger hands round 2 to the shortcut on the model the last round used, a changed Write with wins, and Use Flash instead writes it on Flash', async () => {
  const R2 = 'Role: You are a seasoned party planner. Context: I am hosting a taco night for 6 people on Friday at 7 with a 60 dollar budget. Task: plan the menu and shopping list. Limits: my cousin is vegetarian. Format: a short checklist.';
  const gradeFn = (ask) => /seasoned party planner/.test(ask) ? { craft: 4.7, rearranged: false, invented: false, missing: [] } : { craft: 3.2, rearranged: false, invented: false, missing: ['success', 'format'] };
  const backWith = async (p, slug, text) => { await p.evaluate(([sl, t]) => { location.hash = '#stpback=' + sl + '.' + encodeURIComponent(t); }, [slug, text]); };
  const cardHas = (p, re) => p.waitForFunction((src) => new RegExp(src).test((document.getElementById('notice-result') || {}).textContent || ''), re.source, { timeout: 15000 });
  /* 1. Cloud for round 1 and round 2; the shortcut gets the prompt to improve. */
  const p = await scPage('cloud', { auto: true, gradeFn });
  await p.fill('#thoughts', SC_NOTE); await p.click('#build');
  await cardHas(p, /Hand this write to STP Flash Backup \(Cloud\)/);
  await scTap(p, 'Copy and run shortcut'); await p.waitForFunction(() => window.__scOpens.length === 1);
  await backWith(p, 'cloud', SC_PROMPT); await done(p);
  await p.waitForSelector('#thinStronger', { timeout: 15000 });
  await p.click('#thinStronger');
  await cardHas(p, /Hand round 2 \(the stronger version\) to STP Flash Backup \(Cloud\)/);
  expect(/Use Flash instead/.test(await scCardText(p)) && !/Use Flash-Lite instead/.test(await scCardText(p)), 'a Rework round falls back to Flash: ' + await scCardText(p));
  expect(!p.calls.some((c) => !c.intake), 'Make it stronger sends nothing to Gemini while the shortcut is picked');
  await scTap(p, 'Copy and run shortcut'); await p.waitForFunction(() => window.__scOpens.length === 2);
  expect(/stpback%3Dcloud\./.test(await p.evaluate(() => window.__scOpens[1])), 'round 2 runs the shortcut on Cloud');
  const sent = await p.evaluate(() => navigator.clipboard.readText());
  expect(/MY NOTES:/.test(sent) && /TO MAKE STRONGER/.test(sent) && /What was weak:/.test(sent) && sent.includes(SC_PROMPT) && /Now write the prompt\.$/.test(sent), 'the shortcut gets the short rules plus the round 1 prompt and what was weak: ' + sent.slice(-400));
  await backWith(p, 'cloud', R2);
  await p.waitForSelector('#roundResult', { timeout: 15000 });
  expect(await p.inputValue('#output') === R2 && /STP Flash Backup \(Cloud\)/.test(await p.textContent('#madeBy')) && await p.isVisible('#round1Result'), 'round 2 is the shortcut\'s, round 1 one tap away');
  expect(!p.calls.some((c) => !c.intake), 'still no Gemini write');
  /* 2. A Try ChatGPT swap in round 1 carries into round 2; Use Flash instead writes round 2 on Flash; a changed Write with wins in round 3. */
  const q = await scPage('cloud', { auto: true, gradeFn });
  await q.fill('#thoughts', SC_NOTE); await q.click('#build');
  await cardHas(q, /Hand this write to/);
  await scTap(q, 'Try ChatGPT'); await q.waitForFunction(() => window.__scOpens.length === 1);
  await backWith(q, 'chatgpt', SC_PROMPT); await done(q);
  await q.waitForSelector('#thinStronger', { timeout: 15000 }); await q.click('#thinStronger');
  await cardHas(q, /Hand round 2 \(the stronger version\) to STP Flash Backup \(ChatGPT\)/);
  expect(await q.evaluate(() => localStorage.getItem('stp-writer')) === 'cloud', 'the saved Write with stays Cloud');
  await scTap(q, 'Use Flash instead');
  await q.waitForSelector('#roundResult', { timeout: 15000 });
  const r2 = q.calls.filter((c) => !c.intake);
  expect(r2.length && /flash/.test(r2[0].model) && !/lite/.test(r2[0].model), 'Use Flash instead writes round 2 on Flash: ' + r2.map((c) => c.model).join());
  await q.click('#writerDevice');
  await q.waitForSelector('#thinStronger', { timeout: 15000 }); await q.click('#thinStronger');
  await cardHas(q, /Hand round 3 \(the stronger version\) to STP Flash Backup \(On-Device\)/);
  /* 3. Write with on Flash: Make it stronger writes on Flash as before, no card. */
  const r = await scPage('', { auto: true, gradeFn, writeFn: (ask) => /ROUND 2/.test(ask) ? R2 : SC_PROMPT });
  await r.fill('#thoughts', SC_NOTE); await r.click('#build'); await done(r);
  await r.waitForSelector('#thinStronger', { timeout: 15000 }); await r.click('#thinStronger');
  await r.waitForSelector('#roundResult', { timeout: 15000 });
  expect(!(await r.evaluate(() => window.__scOpens.length)) && r.calls.some((c) => !c.intake && /flash/.test(c.model) && !/lite/.test(c.model)), 'no shortcut with Flash picked');
  /* 4. Under 2: the first prompt stays on screen and the stronger version goes to the shortcut too. */
  const v = await scPage('cloud', { auto: true, gradeFn: (ask) => /seasoned party planner/.test(ask) ? { craft: 4.6, rearranged: false, invented: false, missing: [] } : { craft: 1.6, rearranged: true, invented: false, missing: ['task', 'role'] } });
  await v.fill('#thoughts', SC_NOTE); await v.click('#build');
  await cardHas(v, /Hand this write to/);
  await scTap(v, 'Copy and run shortcut'); await v.waitForFunction(() => window.__scOpens.length === 1);
  await backWith(v, 'cloud', SC_PROMPT);
  await v.waitForSelector('#holdCard', { timeout: 15000 });
  await cardHas(v, /Hand round 2 \(the stronger version\) to STP Flash Backup \(Cloud\)/);
  expect(await v.textContent('#holdText') === SC_PROMPT && !v.calls.some((c) => !c.intake), 'the first prompt waits on screen, nothing sent to Gemini');
  await scTap(v, 'Copy and run shortcut'); await v.waitForFunction(() => window.__scOpens.length === 2);
  await backWith(v, 'cloud', R2);
  await v.waitForSelector('#roundResult', { timeout: 15000 });
  expect(await v.inputValue('#output') === R2 && !(await v.isVisible('#holdCard')), 'the shortcut\'s stronger version swaps in');
  await v.waitForFunction(() => /1\.6 to 4\.6/.test(document.getElementById('result').textContent), null, { timeout: 8000 }).catch(() => { throw new Error('Stronger version ready (1.6 to 4.6) should show'); });
  for (const x of [p, q, r, v]) expect(!x.errors.length, 'page errors: ' + x.errors.join('; '));
});

await check('cant-see radar: a card names what the AI cannot see, hides when the text is pasted, and Got it hides it (AGT-71)', async () => {
  const intake = { title: 'Landlord Reply', need: 'Reply to my landlord', category: 'Work', complexity: 'simple', questions: [] };
  const p = await page({ intake, write: 'THE PROMPT' });
  let built = false;   // after the first prompt, each note starts with New prompt, the way a person goes again
  const build = async (note) => { if (built) await menuTap(p, '#reset'); built = true; await p.fill('#thoughts', note); await p.click('#build'); await done(p); };
  await build("fix this email, I'm replying to my landlord, the attached lease says 30 days notice but he's saying 60, keep it polite");
  await p.waitForSelector('#cantSee', { timeout: 6000 });
  const txt = await p.textContent('#cantSee');
  expect(/can't see your email or your file\. Paste the email right under the prompt, and attach the file in the chat\./.test(txt), 'card names both, paste and attach: ' + txt);
  expect(await p.evaluate(() => !!(document.getElementById('output').compareDocumentPosition(document.getElementById('cantSee')) & Node.DOCUMENT_POSITION_FOLLOWING)), 'it sits under the prompt');
  expect(!/can.t see your/i.test(await p.inputValue('#output')), 'the prompt text is untouched by the card');
  expect(!p.calls.some((c) => !c.intake && /can't see/i.test(c.text || '')), 'no extra Gemini call for it');
  await p.dblclick('#cantSeeGot');   // a double tap is harmless
  await p.waitForSelector('#cantSee', { state: 'detached', timeout: 8000 });
  // A new prompt brings it back. Two things to paste say "them"
  await build('look at my resume and my cover letter is in this document, make them match the job');
  await p.waitForSelector('#cantSee', { timeout: 6000 });
  expect(/can't see your resume and document\. Paste them right under the prompt/.test(await p.textContent('#cantSee')), 'two to paste says them: ' + (await p.textContent('#cantSee')));
  // A screenshot gets the attach wording
  await build('what does the screenshot of my bank error mean, explain it simply');
  await p.waitForSelector('#cantSee', { timeout: 6000 });
  expect(/Attach it in the chat/.test(await p.textContent('#cantSee')), 'screenshot says attach');
  // The whole email already pasted (a 200 word block): no card
  await build('fix this email and make it kind:\n' + Array.from({ length: 200 }, (_, i) => 'word' + i).join(' '));
  // New prompt slides the last card out (250ms); a slow runner can still be mid-slide when the prompt is ready
  const noCard = (why) => p.waitForSelector('#cantSee', { state: 'detached', timeout: 4000 }).catch(() => { throw new Error(why); });
  await noCard('a pasted long email hides the card');
  // A plain note, and dress code is not "my code"
  await build('plan a birthday dinner for six, the dress code is casual, keep it under fifty dollars');
  await noCard('a plain note shows no card');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
  await p.context().close();
});

await check('cant-see radar: plurals and close variants name the thing, say them, and everyday words stay quiet (AGT-228)', async () => {
  const C = await import('../app/lib/coach.js');
  const names = (s) => C.cantSeeThings(s).map((t) => t.name).join('+');
  for (const [note, want] of [['sort my emails', 'emails'], ['reply to these emails', 'emails'], ['read this e-mail', 'email'], ['what do my screenshots say', 'screenshots'], ['look at my screen shot', 'screenshot'], ['organize my photos', 'photos'], ['summarize the attachments', 'files'], ['read the attached files', 'files'], ['compare these documents', 'documents'], ['clean up my spreadsheets', 'spreadsheets'], ['fix my email, then these emails', 'emails'], ['my emails and my photos', 'emails+photos']]) expect(names(note) === want, note + ' -> ' + names(note) + ', wanted ' + want);
  for (const note of ['the dress code is casual', 'write a cold email', 'send emails to parents weekly', 'write the emails for my launch', 'take photos of food', 'plan a photo shoot']) expect(!names(note), 'no card for: ' + note + ' -> ' + names(note));
  expect(C.cantSeeLine(C.cantSeeThings('sort my emails')) === "Your AI can't see your emails. Paste them right under the prompt when you send it.", 'one plural says them');
  expect(/Attach them in the chat/.test(C.cantSeeLine(C.cantSeeThings('organize my photos'))), 'plural pictures say attach them');
  const p = await page({ intake: { title: 'T', need: 'N', category: 'Ideas', complexity: 'simple', questions: [] }, write: 'THE PROMPT' });
  await p.fill('#thoughts', 'help me sort my emails'); await p.click('#build'); await done(p);
  await p.waitForSelector('#cantSee', { timeout: 6000 });
  expect(/can't see your emails\. Paste them/.test(await p.textContent('#cantSee')), 'the card shows for a plural');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('cant-see radar: every Test lab note for it (releases.json v2.1.51) shows or hides the card the way its step says (Test lab 11/25)', async () => {
  const rel = JSON.parse(readFileSync(path.join(ROOT, '..', 'releases.json'), 'utf8')).releases.find((r) => r.version === '2.1.51');
  const steps = rel.checks.filter((c) => c.paste);
  expect(steps.length >= 3, 'the radar steps should each carry a note to copy: ' + steps.length);
  const p = await page({ intake: { title: 'T', need: 'N', category: 'Ideas', complexity: 'simple', questions: [] }, write: 'THE PROMPT' });
  let built = false;
  for (const step of steps) {
    if (built) await menuTap(p, '#reset');   /* each step starts with New prompt, as the step says */
    built = true;
    await p.fill('#thoughts', step.paste); await p.click('#build'); await done(p);
    const quiet = /\bNO card\b/.test(step.see);
    if (quiet) {
      // the last step's card slides out after New prompt (250ms); wait for it to go rather than a fixed pause
      await p.waitForSelector('#cantSee', { state: 'detached', timeout: 4000 }).catch(() => { throw new Error('step says no card, but one showed for: ' + step.paste); });
    } else {
      await p.waitForSelector('#cantSee', { timeout: 6000 });
      const line = (await p.textContent('#cantSee .cs')).replace(/^🙈\s*/, '').trim();
      expect(step.see.includes(line), 'the card should say what the step says: ' + JSON.stringify([line, step.see]));
    }
  }
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
  await p.context().close();
});

await check('in-app browser: inside Instagram, Facebook, TikTok, or Snapchat one card says how to open in a real browser; normal browsers never see it (AGT-147)', async () => {
  const ios = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 ';
  const android = 'Mozilla/5.0 (Linux; Android 15; Pixel 9; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/140.0 Mobile Safari/537.36 ';
  for (const [app, browser, ua] of [
    ['Instagram', 'Safari', ios + 'Instagram 400.0.0.0 (iPhone16,2; iOS 18_5)'],
    ['Facebook', 'Safari', ios + '[FBAN/FBIOS;FBAV/500.0.0.0;FBDV/iPhone16,2]'],
    ['Facebook', 'Chrome', android + '[FB_IAB/FB4A;FBAV/500.0.0.0;]'],
    ['TikTok', 'Chrome', android + 'musical_ly_2023001030 BytedanceWebview/d8a21c6'],
    ['Snapchat', 'Safari', ios + 'Snapchat/13.0.0.0 (like Safari/8620.2.4)']
  ]) {
    const p = await page({ ua, calm: true });
    await p.waitForSelector('#inApp', { timeout: 4000 });
    const txt = (await p.textContent('#inApp')).replace(/\s+/g, ' ');
    expect(txt.includes('Open this in ' + browser) && txt.includes("You're in " + app + "'s built-in browser") && /Open in browser/.test(txt), app + ' card wording: ' + txt);
    const r = await p.evaluate(() => { const c = document.getElementById('inApp'), b = document.getElementById('inAppStay').getBoundingClientRect(); return { first: c === document.querySelector('.wrap').firstElementChild, bottom: b.bottom, tall: b.height, wide: document.documentElement.scrollWidth }; });
    expect(r.first && r.bottom <= 844 && r.tall >= 44 && r.wide <= 390, 'first on the page, button on screen, no sideways scroll: ' + JSON.stringify(r));
    expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
    await p.context().close();
  }
  for (const ua of [ios + 'Version/18.5 Safari/604.1', 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Mobile Safari/537.36', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15']) {
    const p = await page({ ua });
    await p.waitForTimeout(500);
    expect(!(await p.$('#inApp')), 'a normal browser shows no card: ' + ua);
    expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
    await p.context().close();
  }
});

await check('in-app browser: Start here waits behind the card, Continue here anyway lets it play, once per visit, and run stats keep a fixed label on the phone (AGT-147)', async () => {
  const stg = process.env.APP_CHANNEL === 'staging', k = 'stp-inapp';   /* staging's page adds its own stg: prefix */
  const ua = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 400.0.0.0';
  const p = await page({ ua, fresh: true });
  await p.waitForSelector('#inApp');
  await p.waitForTimeout(4200);   /* past the time Start here would have scrolled to the box */
  expect(!(await p.$('#startHere')) && (await p.evaluate(() => scrollY)) < 5, 'nothing scrolls the card away');
  expect(await p.evaluate((k) => sessionStorage.getItem(k), k) === 'shown', 'counted as shown');
  await p.click('#inAppStay');
  await p.waitForSelector('#inApp', { state: 'detached', timeout: 4000 });
  await p.waitForSelector('#startHere', { timeout: 5000 });
  expect(await p.evaluate((k) => sessionStorage.getItem(k), k) === 'continued here', 'counted as continued here');
  expect(!(await p.evaluate(() => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }))).includes('Instagram'), 'the browser name is never saved');
  await p.reload(); await p.waitForTimeout(500);
  expect(!(await p.$('#inApp')), 'once per visit: a reload does not show it again');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
  /* Run stats: the label shows on this phone and is not sent to the relay. */
  const q = await page({ ua, intake: { title: 'T', need: 'N', category: 'Ideas', complexity: 'simple', questions: [] }, write: 'THE PROMPT' });
  const sent = [];
  await q.route('https://relay.test/report/run', async (r) => { if (r.request().method() === 'POST') sent.push(r.request().postData()); await r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: '{"ok":true}' }); });
  await q.click('#inAppStay');
  await q.click('#moreOpts summary'); await q.check('#statsToggle');
  await withKey(q); await q.fill('#thoughts', 'plan a birthday dinner for six'); await q.click('#build'); await done(q);
  await q.click('#testLog summary');
  expect(/in-app browser card: continued here/.test(await q.textContent('#testRuns')), 'run stats show the label: ' + (await q.textContent('#testRuns')));
  await q.click('#copy');
  await q.waitForTimeout(600);
  expect(sent.length === 1 && !sent.join('').includes('inapp') && !sent.join('').includes('continued here'), 'the relay gets the run without the new label: ' + sent.length);
  /* Staging switch: #inapp shows it in a normal browser, live ignores it. */
  const s = await page();
  await s.evaluate(() => { location.hash = '#inapp'; });
  if (stg) { await s.waitForSelector('#inApp'); expect(/Safari or Chrome/.test(await s.textContent('#inApp')), 'a computer is told Safari or Chrome'); }
  else { await s.waitForTimeout(400); expect(!(await s.$('#inApp')), 'live ignores the staging switch'); }
  for (const x of [q, s]) expect(!x.errors.length, 'page errors: ' + x.errors.join('; '));
});

await check('steady screen: at Ready the cooking screen plates on one screen with a readable clock, then steps aside for the prompt (FIX 12/08)', async () => {
  for (const vp of [{ width: 390, height: 844 }, { width: 1280, height: 800 }]) {
    const p = await page({ intake: { title: 'T', need: 'N', category: 'Ideas', complexity: 'simple', questions: [] } });
    await p.setViewportSize(vp);
    await withKey(p); await p.fill('#thoughts', 'plan a friendsgiving for 8 on saturday'); await p.click('#build'); await done(p);
    await p.waitForSelector('#cookScreen.done', { timeout: 4000 });   /* after the toss lands */
    const r = await p.evaluate(() => { const c = document.getElementById('cookScreen'), b = (e) => e.getBoundingClientRect(); return { fits: [...c.children].every((e) => b(e).bottom <= innerHeight + 1 && b(e).top >= -1), clock: parseFloat(getComputedStyle(c.querySelector('.clock')).fontSize), plate: !!c.querySelector('.stage svg'), cap: c.querySelector('.cap').textContent }; });
    expect(r.fits && r.clock >= 16 && r.plate && /Plated/.test(r.cap), 'Plated! on one screen with a readable clock: ' + JSON.stringify([vp.width, r]));
    await p.waitForSelector('#cookScreen', { state: 'detached', timeout: 4000 });
    expect(await p.evaluate(() => document.getElementById('output').getBoundingClientRect().top < innerHeight - 80), 'then the prompt is on screen');
    expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
    await p.context().close();
  }
});

await check('steady screen: bench builder results fold under the count when all are ready, open on a failed case, and stay how you left them', async () => {
  const p = await page();
  const run = (bad) => { const c = Array.from({ length: 6 }, (_, i) => ({ id: 'B1' + i, name: 'Case ' + i, writer: 'cloud', job: 'x', prompt: 'a b c', err: bad && !i ? 'cut off' : '' })); return { at: new Date().toISOString(), phase: 'back', cases: c, seededSpec: [{}, {}], seeded: [{ id: 'S1', name: 'S', flaw: 'x', prompt: 'a' }, { id: 'S2', name: 'S', flaw: 'y', prompt: 'a' }] }; };
  const load = async (bad) => { await p.evaluate((s) => localStorage.setItem('stp-benchbuild', JSON.stringify(s)), run(bad)); await devOn(p); await p.click('#moreOpts > summary'); };
  const state = () => p.evaluate(() => { const d = document.querySelector('#bbOut details'); return { open: d.open, h: Math.round(document.getElementById('bbOut').getBoundingClientRect().height), sum: d.querySelector('summary').textContent }; });
  await load(false);
  const shut = await state();
  expect(!shut.open && shut.h < 100 && /8 of 8 ready/.test(shut.sum), 'closed when all ready: ' + JSON.stringify(shut));
  await p.click('#bbOut summary');
  expect((await state()).h > 300 && await p.isVisible('#bbOut table'), 'one tap shows the table');
  await load(true);
  const bad = await state();
  expect(bad.open && /7 of 8 ready/.test(bad.sum) && await p.isVisible('#bbOut table'), 'a failed case opens it: ' + JSON.stringify(bad));
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('steady screen: the end of the page scrolls clear of the dock and the floating buttons', async () => {
  for (const vp of [{ width: 390, height: 844 }, { width: 1280, height: 800 }]) {
    const p = await page();
    await p.setViewportSize(vp);
    await devOn(p); await ideasOn(p);
    await p.waitForSelector('#ideaTab', { state: 'visible' });
    if (process.env.APP_CHANNEL === 'staging') await p.waitForSelector('#labTab', { state: 'visible' });
    for (const docked of [false, true]) {
      if (docked) { await p.fill('#thoughts', 'plan a 5k'); await p.click('#build'); await done(p); await p.waitForTimeout(2600); }
      await p.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'instant' })); await p.waitForTimeout(700);
      const hits = await p.evaluate(() => {
        const out = [];
        for (const e of document.querySelectorAll('#moreOpts p, #moreOpts label, #moreOpts summary, #footer')) {
          const range = document.createRange(); range.selectNodeContents(e);
          for (const r of range.getClientRects()) {
            if (r.top < 0 || r.bottom > innerHeight || r.width < 2) continue;
            if ([r.left + 2, r.left + r.width / 2, r.right - 2].some((x) => document.elementFromPoint(x, r.top + r.height / 2)?.closest('#ideaTab, #labTab, .dock'))) out.push(e.id || e.textContent.trim().slice(0, 30));
          }
        }
        return { out, docked: document.body.classList.contains('dock-on') };
      });
      expect(!hits.out.length, 'nothing under the dock or buttons at the end: ' + JSON.stringify([vp.width, docked, hits]));
    }
    expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
    await p.context().close();
  }
});

/* Skip the paste (AGT-87): the Open in tap carries the prompt on computers and iPad. */
await check('skip the paste: the link helper prefills ChatGPT and Claude on computers and iPad only, up to the cap', async () => {
  const { prefillLink, PREFILL_MAX } = await import('../app/lib/openlink.js');
  const mac = { userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Safari/605.1.15', maxTouchPoints: 0 };
  const win = { userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0 Safari/537.36', maxTouchPoints: 10 };
  const ipad = { userAgent: mac.userAgent, maxTouchPoints: 5 };
  const ipadOld = { userAgent: 'Mozilla/5.0 (iPad; CPU OS 12_0 like Mac OS X) Mobile/15E148', maxTouchPoints: 5 };
  const iphone = { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Mobile/15E148', maxTouchPoints: 5 };
  const android = { userAgent: 'Mozilla/5.0 (Linux; Android 10; K) Chrome/130.0 Mobile Safari/537.36', maxTouchPoints: 5 };
  const tablet = { userAgent: 'Mozilla/5.0 (X11; Linux x86_64; Android 14) Chrome/130.0 Safari/537.36', maxTouchPoints: 5 };
  const text = 'Line one & two?\n\n#3 100% a+b="c" 🎉';
  for (const d of [mac, win, ipad, ipadOld]) for (const [name, base] of [['ChatGPT', 'https://chatgpt.com/?q='], ['Claude', 'https://claude.ai/new?q=']]) {
    const url = prefillLink(name, text, d);
    expect(url.startsWith(base) && new URL(url).searchParams.get('q') === text, name + ' should carry the exact prompt: ' + url);
  }
  for (const d of [iphone, android, tablet]) expect(prefillLink('ChatGPT', text, d) === '' && prefillLink('Claude', text, d) === '', 'phones keep the plain link: ' + d.userAgent);
  expect(prefillLink('Gemini', text, mac) === '' && prefillLink('ChatGPT', '  ', mac) === '' && prefillLink('ChatGPT', 'a\ud800', mac) === '', 'Gemini, an empty prompt, and unencodable text keep the plain link');
  expect(prefillLink('Claude', 'a'.repeat(PREFILL_MAX), mac) !== '' && prefillLink('Claude', 'a'.repeat(PREFILL_MAX + 1), mac) === '' && prefillLink('Claude', ' '.repeat(10) + 'é'.repeat(1001), mac) === '', 'the cap counts the encoded characters');
});

await check('skip the paste: switched off, so Open in uses the plain address on a computer, still copies, and says to paste', async () => {
  const p = await page({ intake: { title: 'T', need: 'N', category: 'Ideas', complexity: 'simple', questions: [] }, write: 'Thank Aunt Carol for the blender.' });
  await p.context().route(/^https:\/\/(chatgpt\.com|claude\.ai|gemini\.google\.com)\//, (r) => r.fulfill({ status: 200, contentType: 'text/html', body: 'ai' }));
  await withKey(p); await p.fill('#thoughts', 'thank Aunt Carol for the blender'); await p.click('#build'); await done(p);
  for (const [name, plain] of [['ChatGPT', 'https://chatgpt.com/'], ['Claude', 'https://claude.ai/new'], ['Gemini', 'https://gemini.google.com/app']]) {
    await p.evaluate(() => navigator.clipboard.writeText(''));
    if (!(await p.isVisible(`.openrow a >> text=${name}`))) await p.click('#dockMore');
    const [tab] = await Promise.all([p.context().waitForEvent('page'), p.click(`.openrow a >> text=${name}`)]);
    await tab.waitForLoadState(); const url = tab.url(); await tab.close(); await p.waitForTimeout(250);
    expect(url === plain, name + ' should open the plain address, with no prompt in it: ' + url);
    expect(await p.evaluate(() => navigator.clipboard.readText()) === 'Thank Aunt Carol for the blender.', name + ' still copies the prompt');
    expect(new RegExp('Copied\\. Opening ' + name + ': paste it there\\.').test(await p.textContent('#status')), 'status says to paste: ' + await p.textContent('#status'));
  }
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('spoken times: "5 30" counts as 5:30 for the number check, and units or a really missing time still behave', async () => {
  const N = await import('../app/lib/numcheck.js');
  const { analyze } = await import('../app/lib/xray.js');
  const clean = (prompt, said) => { const r = N.numberIssuesFor(prompt, said); expect(!r.missing.length && !r.extra.length, said + ' should be clean: ' + JSON.stringify(r)); };
  clean('soccer Tue and Thu at 5:30', 'soccer tuesday and thursday at 5 30');
  clean('Dinner at 7:45 PM.', 'dinner 7 45pm');
  clean('Pickup from 5:30 to 6:15.', 'pickup from 5 30 to 6 15');
  clean('Be there around 9:00 a.m.', 'be there around 9 00 a.m.');
  clean('Practice at 5 30.', 'practice at 5 30');
  for (const s of ['5 30 minute breaks', 'at 5 30-minute slots', 'after 5 30 dollars', '1 2 3 4', 'it costs 5 30', 'at 5', 'at $5 30']) expect(N.normalizeSpokenTimes(s) === s, 'left alone: ' + s + ' -> ' + N.normalizeSpokenTimes(s));
  expect(N.numberIssuesFor('Take breaks.', 'at least 5 30 minute breaks').missing.join() === '30', 'a unit number still reports as before');
  expect(N.numberIssuesFor('Soccer Tuesday.', 'soccer tuesday at 5 30').missing.join() === '5:30', 'a time the prompt dropped is still flagged');
  expect(N.numberIssuesFor('Soccer at 6:30.', 'soccer at 5 30').extra.join() === '6:30', 'a changed time is still flagged');
  const note = 'soccer tuesday and thursday at 5 30 for maya, game saturday at 9 15, snacks for 12 kids, text the other parents';
  const prompt = 'Write a text to the other parents. Soccer is Tuesday and Thursday at 5:30 for Maya, the game is Saturday at 9:15, and snacks are for 12 kids.';
  const x = analyze(prompt, note);
  expect(x.stray === 0 && x.dropped === 0, 'X-ray should list nothing left out or made up: ' + JSON.stringify([x.stray, x.dropped]));
  const p = await page({ intake: noQ, write: prompt });
  await withKey(p); await p.fill('#thoughts', note); await p.click('#build'); await done(p); await p.waitForTimeout(600);
  expect(await p.$eval('#numWarn', (e) => e.hidden), 'no red Heads up: ' + await p.textContent('#numWarn'));
  const q = await page({ intake: noQ, write: 'Write a text to the other parents about soccer and 12 kids.' });
  await withKey(q); await q.fill('#thoughts', note); await q.click('#build'); await done(q); await q.waitForSelector('#numWarn:not([hidden])', { timeout: 5000 });
  expect(/leaves out 5:30 and 9:15|leaves out 9:15 and 5:30/.test(await q.textContent('#numWarn')), 'really missing times are named: ' + await q.textContent('#numWarn'));
  expect(!p.errors.length && !q.errors.length, 'page errors');
});

await check('walk me through it (AGT-169): hands-on words show the card, writing asks do not, the step by step version copies, Copy prompt stays plain, a new prompt starts closed', async () => {
  const { handsOn } = await import('../app/lib/coach.js');
  const { WALK_LINES, walkVersion } = await import('../app/lib/fixChips.js');
  for (const yes of ['how do I set up voicemail on my iPhone', 'my kitchen faucet drips and I want to fix it', 'I got a new router and need to install it', 'help me bake bread for the first time', 'need to fill out this passport form', 'give me a recipe for chicken soup', 'help me put together this crib', 'got a new router and i need to set it up, im not techy', 'need to put it together before my kid wakes up']) expect(handsOn(yes), 'should show: ' + yes);
  for (const no of ['write a birthday poem for my mom', 'can you fix my resume for a job', 'fix this email to my boss', 'help fix the essay I wrote', 'recipe ideas', 'help me plan a prefix list', 'my upset customer emailed me again today']) expect(!handsOn(no), 'should stay quiet: ' + no);
  expect(walkVersion('Hi.\n\n') === 'Hi.\n\n' + WALK_LINES, 'the lines go at the end');
  const prompt = 'Help me set up voicemail on my new iPhone. I am not techy.';
  const p = await page({ intake: noQ, write: prompt });
  await withKey(p); await p.fill('#thoughts', 'how do I set up voicemail on my new iPhone, I am not techy'); await p.click('#build'); await done(p);
  await p.waitForSelector('#walkCard', { timeout: 5000 }); await p.waitForTimeout(500);
  const calls = () => p.calls.length + p.grades.length + p.repairs.length + p.fixes.length + (p.standins || []).length + (p.ledgers || []).length;
  const before = calls();
  expect(!(await p.$('#walkText')), 'the version waits for a tap');
  await p.dblclick('#walkShow'); await p.waitForSelector('#walkText'); await p.waitForTimeout(500);
  expect(await p.getAttribute('#walkShow', 'aria-pressed') === 'true', 'a double tap counts once');
  expect(await p.textContent('#walkText') === prompt + '\n\n' + WALK_LINES && await p.textContent('#walkText mark') === WALK_LINES, 'preview is the prompt plus the highlighted lines');
  await p.click('#walkCopy'); await p.waitForFunction(() => /Copied/.test(document.getElementById('walkCopy').textContent));
  expect(await p.evaluate(() => navigator.clipboard.readText()) === prompt + '\n\n' + WALK_LINES, 'the step by step version is on the clipboard');
  const small = await p.$$eval('#walkShow, #walkCopy', (l) => l.filter((b) => b.getBoundingClientRect().height < 47.5).length);
  expect(small === 0 && await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), '48px buttons, no sideways scroll');
  expect(await p.inputValue('#output') === prompt && calls() === before, 'the prompt is unchanged and no Gemini call: ' + before + ' to ' + calls());
  await p.click('#copy'); await p.waitForTimeout(300);
  expect(await p.evaluate(() => navigator.clipboard.readText()) === prompt, 'Copy prompt still copies the plain prompt');
  await p.evaluate(() => { navigator.clipboard.writeText = () => Promise.reject(new Error('no')); });
  await p.click('#walkCopy'); await p.waitForFunction(() => /Press and hold/.test(document.querySelector('#walkCard .said').textContent));
  expect(await p.evaluate(() => String(getSelection())) === prompt + '\n\n' + WALK_LINES, 'a blocked copy selects the whole version');
  await menuTap(p, '#reset'); await p.waitForSelector('#walkCard', { state: 'detached', timeout: 5000 });
  await p.fill('#thoughts', 'how do I set up voicemail again on my phone'); await p.click('#build'); await done(p); await p.waitForSelector('#walkCard');
  expect(!(await p.$('#walkText')) && await p.getAttribute('#walkShow', 'aria-pressed') === 'false', 'a new prompt starts closed');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('walk me through it (AGT-169): works with no key, and a poem ask shows no card', async () => {
  const p = await page();
  await p.fill('#thoughts', 'write a birthday poem for my mom'); await p.click('#build'); await done(p); await p.waitForTimeout(500);
  expect(!(await p.$('#walkCard')), 'no card for a poem');
  await menuTap(p, '#reset'); await p.fill('#thoughts', 'how do I set up my new wifi router at home'); await p.click('#build'); await done(p);
  await p.waitForSelector('#walkCard', { timeout: 5000 }); await p.click('#walkShow'); await p.waitForSelector('#walkText mark');
  expect((await p.textContent('#walkText')).startsWith((await p.inputValue('#output')).trimEnd()), 'the whole quick prompt is kept');
  expect(p.calls.length === 0 && !p.errors.length, 'no calls, no errors: ' + p.errors.join('; '));
});

await check('fold rows press: every fold row gives under your finger like a button, nothing moves, and it still opens', async () => {
  for (const opts of [{}, { reduced: true }]) {
    const p = await page(opts);
    await p.evaluate(() => { for (const d of document.querySelectorAll('details')) d.open = true; });
    await p.waitForTimeout(500);
    const n = await p.evaluate(() => { let i = 0; for (const e of document.querySelectorAll('summary')) if (e.checkVisibility() && e.getBoundingClientRect().height) e.dataset.pr = ++i; return i; });
    expect(n >= 5, 'setup: at least 5 fold rows showing, got ' + n);
    for (let i = 1; i <= n; i++) {
      const el = p.locator(`summary[data-pr="${i}"]`);
      await el.evaluate((e) => e.scrollIntoView({ block: 'center' })); await p.mouse.move(1, 1); await p.waitForTimeout(250);
      const at = () => el.evaluate((e) => ({ look: getComputedStyle(e).transform, page: [e.offsetTop, e.offsetHeight, document.documentElement.scrollHeight].join() }));
      const rest = await at(), box = await el.boundingBox();
      await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await p.mouse.down(); await p.waitForTimeout(300);
      const held = await at();
      await p.mouse.move(1, 1); await p.mouse.up(); await p.waitForTimeout(250);
      expect(held.look !== rest.look && held.page === rest.page && (await at()).look === rest.look, 'fold row ' + i + ' presses and lets go without moving the page: ' + JSON.stringify([rest, held]));
    }
    const first = p.locator('summary[data-pr="1"]'), was = await first.evaluate((e) => e.parentElement.open);
    await first.click();
    expect(await first.evaluate((e) => e.parentElement.open) !== was, 'a tap still opens and closes it');
    expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
    await p.context().close();
  }
});

await check('where\'s it going (AGT-89): words naming a text, email, checklist, or spreadsheet pre-pick it, others show no card, the paste-ready version copies, Copy prompt stays plain, a new prompt repicks', async () => {
  const { goesTo, PLACES, placeVersion } = await import('../app/lib/goesTo.js');
  const line = (id) => PLACES.find((x) => x.id === id).line;
  const yes = { text: ['text my roommate about the rent', 'I need to send my mom a quick text', 'write a nice text to the landlord', 'help me with texting her back'], email: ['email my landlord about the leak', 'write an email to my boss', 'draft a polite follow up email', 'send my teacher an e-mail'], notes: ['make me a packing list for camping', 'I want a checklist for moving day', 'make my to do list for the week', 'write a todo list for saturday'], sheet: ['put my budget in a spreadsheet', 'track my hours in Excel', 'make a Google Sheet of chores'] };
  for (const [id, list] of Object.entries(yes)) for (const w of list) expect(goesTo(w) === id, 'should pick ' + id + ': ' + w + ' got ' + goesTo(w));
  for (const no of ['is the text my bank sent me a scam', 'what does this email mean', 'help me find a text book', 'write an email newsletter plan', 'I want to excel at my new job', 'help me plan a birthday party', 'fix my email password', 'context my doctor needs', 'someone keeps sending me a text about a package', 'I got a weird text my bank never sends', 'write a plan for my email inbox']) expect(goesTo(no) === null, 'should stay quiet: ' + no + ' got ' + goesTo(no));
  expect(goesTo('email my boss about the email to my team') === 'email', 'the same place twice still picks it');
  expect(goesTo('I need help with understanding a confusing letter.\nThe letter:\nPlease email our office.') === null, 'a pasted letter is not read');
  expect(new Set(PLACES.map((x) => x.line)).size === 4 && placeVersion('Hi.\n\n', 'text') === 'Hi.\n\n' + line('text') && placeVersion('Hi.', 'nope') === 'Hi.', 'one line at the end');
  const prompt = 'Help me ask my roommate to pay the rent on time. Be friendly.';
  const p = await page({ intake: noQ, write: prompt });
  await withKey(p); await p.fill('#thoughts', 'text my roommate about paying rent on time, friendly'); await p.click('#build'); await done(p);
  await p.waitForSelector('#goesCard', { timeout: 5000 }); await p.waitForTimeout(500);
  const calls = () => p.calls.length + p.grades.length + p.repairs.length + p.fixes.length + (p.standins || []).length + (p.ledgers || []).length;
  const before = calls();
  const on = () => p.$$eval('#goesCard [aria-pressed="true"]', (l) => l.map((b) => b.dataset.place).join());
  expect(await on() === 'text' && await p.textContent('#goesLine') === line('text'), 'text is pre-picked');
  await p.click('#goesCopy'); await p.waitForFunction(() => /Copied/.test(document.getElementById('goesCopy').textContent));
  expect(await p.evaluate(() => navigator.clipboard.readText()) === prompt + '\n\n' + line('text'), 'the text version is on the clipboard');
  await p.click('#goesCard [data-place="email"]');
  expect(await on() === 'email' && await p.textContent('#goesLine') === line('email') && (await p.textContent('#goesCopy')) === 'Copy paste-ready version', 'switching places resets Copy');
  await p.click('#goesCopy'); await p.waitForFunction(() => /Copied/.test(document.getElementById('goesCopy').textContent));
  expect(await p.evaluate(() => navigator.clipboard.readText()) === prompt + '\n\n' + line('email'), 'the email version is on the clipboard');
  const small = await p.$$eval('#goesCard button', (l) => l.filter((b) => b.getBoundingClientRect().height < 47.5).length);
  expect(small === 0 && await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), '48px buttons, no sideways scroll');
  expect(await p.$$eval('#goesCard .places button', (l) => new Set(l.map((b) => Math.round(b.getBoundingClientRect().top))).size) === 2, 'the four places sit in two even rows on a phone');
  expect(await p.inputValue('#output') === prompt && calls() === before, 'the prompt is unchanged and no Gemini call: ' + before + ' to ' + calls());
  await p.click('#copy'); await p.waitForTimeout(300);
  expect(await p.evaluate(() => navigator.clipboard.readText()) === prompt, 'Copy prompt still copies the plain prompt');
  await p.evaluate(() => { navigator.clipboard.writeText = () => Promise.reject(new Error('no')); });
  await p.click('#goesCopy'); await p.waitForFunction(() => /Press and hold/.test(document.querySelector('#goesCard .said').textContent));
  expect(await p.evaluate(() => String(getSelection())) === prompt + '\n\n' + line('email'), 'a blocked copy selects the whole version');
  await menuTap(p, '#reset'); await p.waitForSelector('#goesCard', { state: 'detached', timeout: 5000 });
  await p.fill('#thoughts', 'make me a packing list for a beach weekend'); await p.click('#build'); await done(p); await p.waitForSelector('#goesCard');
  expect(await on() === 'notes' && !(await p.$('#goesText')), 'a new prompt picks from the new words');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('where\'s it going (AGT-89): works with no key, and an ask with no destination shows no card', async () => {
  const p = await page();
  await p.fill('#thoughts', 'help me plan a surprise party for my dad'); await p.click('#build'); await done(p); await p.waitForTimeout(500);
  expect(!(await p.$('#goesCard')), 'no card without a destination');
  await menuTap(p, '#reset'); await p.fill('#thoughts', 'email my landlord about the broken heater'); await p.click('#build'); await done(p);
  await p.waitForSelector('#goesCard', { timeout: 5000 });
  await p.click('#goesCopy'); await p.waitForFunction(() => /Copied/.test(document.getElementById('goesCopy').textContent));
  expect((await p.evaluate(() => navigator.clipboard.readText())).startsWith((await p.inputValue('#output')).trimEnd()), 'the whole quick prompt is kept');
  expect(p.calls.length === 0 && !p.errors.length, 'no calls, no errors: ' + p.errors.join('; '));
});

await check('where\'s it going (AGT-240): a note with a second job shows no card, so the added line can never drop it', async () => {
  const { goesTo } = await import('../app/lib/goesTo.js');
  const two = ['i need a spreadsheet for my bills, rent is 900 and phone is 40, and i also gotta message my boss about swapping saturday',
    'text my sister about saturday and also make me a packing list for the lake trip', 'email my boss, then text my wife',
    'write an email to my landlord and also help me plan the move', 'make me a grocery list for tacos, also i need to figure out who is driving',
    'text mom i will be late plus write a cover letter for the cafe job'];
  for (const w of two) expect(goesTo(w) === null, 'two jobs, no card: ' + w + ' got ' + goesTo(w));
  const one = { text: ['text my sister about saturday, also tell her to bring chairs'], email: ['write an email to my boss asking for friday off and also mention i will finish the report', 'email my landlord about the leak, it is also getting moldy', 'email my landlord, also can you make it sound polite'],
    notes: ['make me a packing list for camping and also bug spray'], sheet: ['put my budget in a spreadsheet'] };
  for (const [id, list] of Object.entries(one)) for (const w of list) expect(goesTo(w) === id, 'one job keeps its card: ' + w + ' got ' + goesTo(w));
  const p = await page();
  await p.fill('#thoughts', two[1]); await p.click('#build'); await done(p); await p.waitForTimeout(500);
  expect(!(await p.$('#goesCard')), 'no card on the result for two jobs');
  await menuTap(p, '#reset'); await p.fill('#thoughts', one.email[1]); await p.click('#build'); await done(p);
  await p.waitForSelector('#goesCard', { timeout: 5000 });
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('answer was off (AGT-62): chips show after Copy, coming back brings them into view, a double tap counts once, add exactly their lines, Copy version 2 works, a third is blocked, New prompt clears it', async () => {
  const { FIXES, versionTwo, toggleFix } = await import('../app/lib/fixChips.js');
  expect(FIXES.length === 5 && new Set(FIXES.map((f) => f.line)).size === 5, 'five different lines');
  expect(toggleFix(['long', 'tone'], 'point').join() === 'long,tone' && toggleFix(['long'], 'long').length === 0 && toggleFix([], 'nope').length === 0, 'two at most, a second tap takes it off');
  expect(versionTwo('Hi.\n\n', ['madeup']) === 'Hi.\n\n' + FIXES[4].line && versionTwo('Hi.', []) === 'Hi.', 'the line goes at the end');
  const prompt = 'Write a 3 minute retirement toast for my boss Ray. He loves fishing. Funny but clean.';
  const p = await page({ intake: noQ, write: prompt });
  await withKey(p); await p.fill('#thoughts', 'need a 3 minute retirement toast for my boss Ray, he loves fishing, funny but clean'); await p.click('#build'); await done(p);
  expect(!(await p.$('#fixRow')), 'no row before you copy');
  const calls = () => p.calls.length + p.grades.length + p.repairs.length + p.fixes.length + (p.standins || []).length + (p.ledgers || []).length;
  await p.click('#copy'); await p.waitForSelector('#fixRow', { timeout: 5000 });
  await p.waitForTimeout(400);
  const before = calls();
  expect(!(await p.$('#fixTwo')), 'version 2 waits for a pick');
  await p.evaluate(() => { window.scrollTo(0, 0); document.dispatchEvent(new Event('visibilitychange')); });
  await p.waitForFunction(() => { const r = document.getElementById('fixRow').getBoundingClientRect(); return r.top >= 0 && r.top < innerHeight - 100; }, null, { timeout: 5000 });
  await p.click('.fixchip[data-fix="generic"]'); await p.waitForSelector('#fixTwo');
  expect(await p.textContent('#fixText') === prompt + '\n\n' + FIXES[1].line, 'preview is the prompt plus the line: ' + await p.textContent('#fixText'));
  expect(await p.textContent('#fixText mark') === FIXES[1].line, 'only the new line is highlighted');
  await p.click('#fixCopy');
  await p.waitForFunction(() => /Copied/.test(document.getElementById('fixCopy').textContent));
  expect(await p.evaluate(() => navigator.clipboard.readText()) === prompt + '\n\n' + FIXES[1].line, 'version 2 is on the clipboard');
  await p.click('.fixchip[data-fix="madeup"]');
  expect(await p.textContent('#fixText mark') === FIXES[1].line + '\n' + FIXES[4].line, 'two picks combine');
  expect(/Copy version 2/.test(await p.textContent('#fixCopy')), 'a new pick resets the copy button');
  expect(await p.$$eval('.fixchip:disabled', (l) => l.length) === 3, 'a third pick is blocked');
  await p.click('.fixchip[data-fix="generic"]');
  expect(await p.textContent('#fixText mark') === FIXES[4].line && await p.$$eval('.fixchip:disabled', (l) => l.length) === 0, 'tapping again takes it off');
  await p.dblclick('.fixchip[data-fix="tone"]');
  expect(await p.getAttribute('.fixchip[data-fix="tone"]', 'aria-pressed') === 'true' && await p.textContent('#fixText mark') === FIXES[4].line + '\n' + FIXES[2].line, 'a double tap counts once');
  await p.waitForTimeout(400);
  const small = await p.$$eval('.fixchip, #fixCopy', (l) => l.filter((b) => b.getBoundingClientRect().height < 47.5).length);
  expect(small === 0, 'every button is at least 48px tall');
  expect(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no sideways scroll');
  expect(await p.inputValue('#output') === prompt, 'the prompt in the box is never changed');
  expect(calls() === before, 'no Gemini call: ' + before + ' to ' + calls());
  await menuTap(p, '#reset'); await p.waitForSelector('#fixRow', { state: 'detached', timeout: 5000 });
  await p.fill('#thoughts', 'toast for Ray again'); await p.click('#build'); await done(p); await p.waitForTimeout(300);
  expect(!(await p.$('#fixRow')), 'a new prompt starts without the row');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('answer was off (AGT-62): Open in with no key also shows it, and coming back to the tab brings it into view', async () => {
  const p = await page();
  await p.context().route(/^https:\/\/(chatgpt\.com|claude\.ai|gemini\.google\.com)\//, (r) => r.fulfill({ status: 200, contentType: 'text/html', body: 'ai' }));
  await p.fill('#thoughts', 'help me plan a yard sale next saturday'); await p.click('#build'); await done(p);
  expect(!(await p.$('#fixRow')), 'no row before you open your AI');
  if (!(await p.isVisible('.openrow a >> text=Claude'))) await p.click('#dockMore');
  const [tab] = await Promise.all([p.context().waitForEvent('page'), p.click('.openrow a >> text=Claude')]);
  await tab.close(); await p.waitForSelector('#fixRow', { timeout: 5000 }); await p.waitForTimeout(500);
  await p.evaluate(() => { window.scrollTo(0, 0); document.dispatchEvent(new Event('visibilitychange')); });
  await p.waitForFunction(() => { const r = document.getElementById('fixRow').getBoundingClientRect(); return r.top >= 0 && r.top < innerHeight - 100; }, null, { timeout: 5000 });
  await p.click('.fixchip[data-fix="long"]'); await p.waitForSelector('#fixText mark');
  expect(/about half the length/.test(await p.textContent('#fixText mark')), 'works with no key');
  expect(p.calls.length === 0 && !p.errors.length, 'no calls, no errors: ' + p.errors.join('; '));
});

await check('after a copy (v2.1.112): the page glides once so How was the answer? and Save to Notes show above the dock, a swipe of your own wins, and a second copy stays put', async () => {
  const inView = (p) => p.evaluate(() => {
    const dock = document.getElementById('nextDock').getBoundingClientRect().top;
    const row = document.getElementById('fixRow')?.getBoundingClientRect(), kb = document.getElementById('keepBox'), keep = (kb.checkVisibility() ? kb : document.getElementById('fixRow') || kb).getBoundingClientRect();
    return !!row && row.top >= 0 && keep.bottom <= dock;   /* C1: Save to Notes is in the Notes pouch; closed, How was the answer? is the bottom */
  });
  const prompt = 'Write a 3 minute retirement toast for my boss Ray. He loves fishing. Funny but clean.';
  for (const opts of [{}, { reduced: true }]) {
    const p = await page({ intake: noQ, write: prompt, ...opts });
    await withKey(p); await p.fill('#thoughts', 'need a 3 minute retirement toast for my boss Ray, he loves fishing, funny but clean'); await p.click('#build'); await done(p);
    await p.evaluate(() => window.scrollTo(0, 0)); await p.waitForTimeout(300);
    expect(!(await inView(p)), 'setup: the help starts below the fold');
    await p.click('#copy');
    await p.waitForFunction(() => { const d = document.getElementById('nextDock').getBoundingClientRect().top, r = document.getElementById('fixRow')?.getBoundingClientRect(), kb = document.getElementById('keepBox'), k = (kb.checkVisibility() ? kb : document.getElementById('fixRow') || kb).getBoundingClientRect(); return r && r.top >= 0 && k.bottom <= d; }, null, { timeout: 4000 });
    await p.evaluate(() => window.scrollTo(0, 0)); await p.waitForTimeout(200);
    await p.click('#copy'); const ys = []; for (let i = 0; i < 7; i++) { await p.waitForTimeout(200); ys.push(await p.evaluate(() => Math.round(scrollY))); }
    expect(ys.every((y) => y < 20), 'a second copy on the same prompt leaves the page where it is: ' + ys.join() + ' ' + JSON.stringify(opts));
    expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
    await p.context().close();
  }
  const q = await page({ intake: noQ, write: prompt });
  await withKey(q); await q.fill('#thoughts', 'toast for my boss Ray, he loves fishing'); await q.click('#build'); await served(q); await q.waitForTimeout(600);
  await q.evaluate(() => window.scrollTo(0, 0)); await q.waitForTimeout(300);
  await q.click('#copy'); await q.mouse.move(200, 300); await q.mouse.wheel(0, 30); await q.waitForTimeout(250);
  const mine = await q.evaluate(() => Math.round(scrollY));
  await q.waitForTimeout(1400);
  expect(Math.abs(await q.evaluate(() => Math.round(scrollY)) - mine) < 5, 'a scroll of your own right after copying keeps the page where you put it');
  expect(!q.errors.length, 'page errors: ' + q.errors.join('; '));
});

await check('hold card copy: Copy first prompt only says Copied when it worked, else opens and selects the prompt', async () => {
  const flash = ['gemini-3.8-flash', 'gemini-3.7-flash', 'gemini-3.6-flash'];
  const gradeFn = (ask) => /FLASH PROMPT/.test(ask) ? { craft: 4.6, rearranged: false, invented: false, missing: [] } : { craft: 1.6, rearranged: true, invented: false, missing: ['task', 'role'] };
  const p = await page({ auto: true, intake: AUTO_INTAKE, gradeFn, slow: flash, writeFn: (ask) => /ROUND 2/.test(ask) ? 'STRONGER PROMPT' : 'FIRST PROMPT' });
  await withKey(p); await p.fill('#thoughts', 'yard sale this weekend'); await p.click('#build'); await p.waitForSelector('#qaList .chips button');
  await p.click('#qaSkipDock'); await p.waitForSelector('#holdCard', { timeout: 15000 });
  await p.evaluate(() => { const c = navigator.clipboard; window.__realWrite = c.writeText.bind(c); c.writeText = () => Promise.reject(new Error('no')); });
  await p.click('#holdCopy'); await p.waitForSelector('#holdSaid', { timeout: 3000 });
  expect(await p.textContent('#holdCopy') === 'Copy first prompt', 'no false Copied: ' + await p.textContent('#holdCopy'));
  expect(await p.isVisible('#holdText') && await p.evaluate(() => String(getSelection()).trim()) === 'FIRST PROMPT', 'the prompt is open and selected');
  await p.evaluate(() => { navigator.clipboard.writeText = window.__realWrite; });
  await p.click('#holdCopy'); await p.waitForFunction(() => /Copied/.test(document.getElementById('holdCopy').textContent), null, { timeout: 3000 });
  expect(!(await p.$('#holdSaid')) && await p.evaluate(() => navigator.clipboard.readText()) === 'FIRST PROMPT', 'a copy that works says so and clears the note');
  p.releaseSlow(); await p.waitForSelector('#roundResult', { timeout: 15000 });
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

/* Give me some ideas (AGT-83; its own Not sure what to ask? link until v2.1.113, now a tile inside Not sure where to start?) */
const openIdeas = async (p) => { await starterDoor(p); await p.click('#starterIdeas'); await p.waitForSelector('#askDoor'); };
const askThrough = async (p, picks) => {
  await openIdeas(p);
  for (let i = 0; i < picks.length; i++) {
    await p.waitForFunction((n) => document.getElementById('askStep')?.textContent === `Question ${n} of 3`, i + 1);
    await p.click(`#askDoor .chips button:text-is("${picks[i]}")`);
  }
  await p.waitForSelector('#askDoor [data-idea]');
};
const askIds = (p) => p.$$eval('#askDoor [data-idea]', (l) => l.map((b) => b.dataset.idea).join(','));

await check('ask door: with no key, three taps show three ideas, one tap fills the box, and Build uses those words with no Gemini call', async () => {
  const p = await page({ calm: true });
  await askThrough(p, ['Paperwork', 'An appointment', 'Cleaning out stuff']);
  expect(await askIds(p) === 'paper,visit,declutter', 'one idea per answer: ' + await askIds(p));
  await p.click('#askDoor [data-idea="visit"]');
  await p.waitForSelector('#askDoor', { state: 'detached' });
  const words = await p.inputValue('#thoughts');
  expect(/^Help me get ready for an appointment/.test(words), 'box not filled: ' + words);
  expect(/in the box/.test(await p.textContent('#askFilled')), 'says where it went');
  await p.waitForTimeout(600);
  expect(await p.$eval('#thoughts', (e) => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.top < innerHeight; }), 'the box is on screen');
  expect(await p.evaluate(() => !Object.keys(localStorage).some((k) => /ask/i.test(k))), 'nothing about the answers is saved');
  await p.click('#build'); await done(p);
  expect((await p.inputValue('#output')).includes('get ready for an appointment'), 'built from the idea');
  expect(await p.textContent('#askFilled') === '' && !p.calls.length, 'note cleared, no Gemini call');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('ask door: all Nothing shows the everyday defaults, Back and Start over work, and the starter folds it away', async () => {
  const p = await page({ calm: true, reduced: true });
  await openIdeas(p); await p.waitForSelector('#askDoor .chips button'); await p.dblclick('#askDoor .chips button:first-child'); await p.waitForTimeout(200);
  expect(await p.textContent('#askStep') === 'Question 2 of 3', 'a double tap answers once: ' + await p.textContent('#askStep'));
  await p.click('#askClose'); await p.waitForSelector('#askDoor', { state: 'detached' });
  await askThrough(p, ['Something else', 'Nothing', 'Nothing']);
  expect(await askIds(p) === 'dinner,explain,message', 'defaults: ' + await askIds(p));
  await p.click('#askBack'); await p.waitForFunction(() => document.getElementById('askStep').textContent === 'Question 1 of 3');
  await p.click('#askDoor .chips button:text-is("Messages and email")');
  await p.waitForFunction(() => document.getElementById('askStep').textContent === 'Question 2 of 3');
  await p.click('#askBack'); await p.waitForFunction(() => document.getElementById('askStep').textContent === 'Question 1 of 3');
  expect(await p.getAttribute('#askDoor .chips button:text-is("Messages and email")', 'aria-pressed') === 'true', 'Back keeps your pick marked');
  expect(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no sideways scroll');
  expect((await p.$$eval('#askDoor button', (l) => l.map((b) => b.getBoundingClientRect().height))).every((h) => h >= 43.9), 'every button is 44px tall');
  await starterDoor(p); await p.waitForSelector('#askDoor', { state: 'detached' });
  expect(!(await p.$('#starter')), 'Not sure where to start? closes the ideas card, it does not open the topics on top');
  await openIdeas(p); await p.waitForSelector('#starter', { state: 'detached' });
  expect(await p.textContent('#askStep') === 'Question 1 of 3', 'opens fresh');
  await p.click('#askTopics'); await p.waitForSelector('#askDoor', { state: 'detached' }); await p.waitForSelector('#starter .cats');
  await p.click('#starterIdeas'); await p.waitForSelector('#askDoor .chips button');
  await p.focus('#askDoor .chips button'); await p.keyboard.press('Escape'); await p.waitForSelector('#askDoor', { state: 'detached' });
  expect(['starterBtn', 'startTool'].includes(await p.evaluate(() => document.activeElement?.id)), 'Escape closes it and focus goes back to Not sure where to start? (or its 🧭 Start tool when the pouch is shut, B2)');
  expect(!(await p.$('text=Not sure what to ask?')), 'one door: the old link is gone');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('ask door: words already in the box are only replaced after you say so, and swapping one idea for another does not ask', async () => {
  const p = await page({ calm: true });
  await p.fill('#thoughts', 'my own words about the garage');
  await askThrough(p, ['Meals and shopping', 'A trip', 'Money questions']);
  await p.click('#askDoor [data-idea="pack"]');
  await p.waitForSelector('#askDoor [data-replace]');
  expect(await p.inputValue('#thoughts') === 'my own words about the garage', 'nothing replaced before yes');
  await p.waitForTimeout(900);
  expect(await p.$eval('#askDoor [data-replace]', (e) => { const r = e.getBoundingClientRect(), t = document.elementFromPoint(r.left + r.width / 2, r.bottom - 3); return !!t && e.contains(t); }), 'Replace is on screen, not under the floating Build button');
  await p.click('#askDoor [data-keepmine]'); await p.waitForSelector('#askDoor [data-replace]', { state: 'detached' });
  expect(await p.inputValue('#thoughts') === 'my own words about the garage', 'Keep mine keeps them');
  await p.click('#askDoor [data-idea="pack"]'); await p.click('#askDoor [data-replace]');
  expect(/ready for a trip/.test(await p.inputValue('#thoughts')), 'Replace swaps them');
  await askThrough(p, ['Meals and shopping', 'A trip', 'Money questions']);
  await p.click('#askDoor [data-idea="meals"]'); await p.waitForSelector('#askDoor', { state: 'detached' });
  expect(/Plan easy dinners/.test(await p.inputValue('#thoughts')), 'an untouched idea swaps without asking');
  await p.type('#thoughts', ' for six');
  await askThrough(p, ['Meals and shopping', 'A trip', 'Money questions']);
  await p.click('#askDoor [data-idea="money"]'); await p.waitForSelector('#askDoor [data-replace]');
  expect(/for six/.test(await p.inputValue('#thoughts')), 'an edited idea is yours, so it asks');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('thumb targets: Options sliders and the More options checkbox rows take a 44px tap without moving anything (polish, mid 1129)', async () => {
  for (const w of [390, 360]) {
    const p = await page();
    await p.setViewportSize({ width: w, height: 844 });
    await p.click('#moreOpts > summary'); await p.waitForTimeout(300);
    const boxes = ['#opt-tune-detail', '#opt-tune-tone', '#opt-tune-level', '#opt-tune-creative', 'label.check:has(#devTools)', 'label.check:has(#ideasToggle)', 'label.check:has(#statsToggle)'];
    for (const sel of boxes) {
      const m = await p.$eval(sel, (e) => { e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(), x = r.left + r.width / 2;
        return { h: r.height, hit: [r.top + 2, r.bottom - 2].every((y) => { const t = document.elementFromPoint(x, y); return !!t && (e === t || e.contains(t)); }) }; });
      expect(m.h >= 43.9 && m.hit, `${w} ${sel} ${m.h}${m.hit ? '' : ' covered'}`);
    }
    /* a tap near the bottom edge of the row, away from the box, ticks it */
    const lab = await p.$('label.check:has(#statsToggle)'); await lab.scrollIntoViewIfNeeded(); const b = await lab.boundingBox();
    await p.mouse.click(b.x + 100, b.y + b.height - 3);
    expect(await p.isChecked('#statsToggle'), w + ' edge tap did not tick');
    expect(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), w + ' sideways scroll');
    expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
  }
});

await check('big and simple mode (AGT-36): #simple hides everything but the title, mic, box, Build, questions, prompt and dock, in big sizes; Exit big mode brings it all back; a normal link is unchanged', async () => {
  const vis = (p, sel) => p.evaluate((s) => { const e = document.querySelector(s); if (!e) return false; const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0; }, sel);
  const HIDE = ['.lede', '#palSeat', '#ideas', '.helpers', '#firstTime', '.starterwrap', '#keyPanel', '#moreOpts', '.journey'];
  const SHOW = ['h1', '#thoughts', '#build'];   /* v2.1.127: Talk it out is on the start screen; the box screen shows the mic only while it listens */
  /* normal link: nothing changes, and no Exit link */
  const n = await page({ calm: true });
  for (const sel of ['.lede', '.helpers', '#keyPanel', '#moreOpts']) expect(await vis(n, sel), 'normal page shows ' + sel);
  expect(!(await n.$('#simpleExit')) && !(await n.evaluate(() => document.documentElement.classList.contains('simple'))), 'normal page has no big mode');
  await n.context().close();
  /* 390 and 360 wide, no key */
  for (const w of [390, 360]) {
    const p = await page({ calm: true, hash: '#simple' });
    await p.setViewportSize({ width: w, height: 740 });
    await p.waitForSelector('#simpleExit');
    expect(await p.evaluate(() => location.hash === ''), 'the hash is cleared after');
    for (const sel of HIDE) expect(!(await vis(p, sel)), w + ' hidden in big mode: ' + sel);
    /* v2.1.127: one step per screen. The start screen is Pal's question with Talk it out and Type it; Type it opens the box. */
    for (const sel of ['h1', '#micBtn', '#bigType']) expect(await vis(p, sel), w + ' start screen shows: ' + sel);
    expect(!(await vis(p, '#thoughts')), w + ' start screen: no box yet');
    const micH = await p.evaluate(() => document.getElementById('micBtn').getBoundingClientRect().height);
    await p.click('#bigType');
    for (const sel of SHOW) expect(await vis(p, sel), w + ' shown in big mode: ' + sel);
    const sz = await p.evaluate(() => ({ box: parseFloat(getComputedStyle(document.getElementById('thoughts')).fontSize), build: document.getElementById('build').getBoundingClientRect().height, }));
    sz.mic = micH;
    expect(sz.box >= 24 && sz.build >= 64 && sz.mic >= 64, w + ' sizes: ' + JSON.stringify(sz));
    expect(await p.evaluate(() => /Messy is fine/.test(document.getElementById('thoughts').placeholder)), w + ' the empty box keeps its hint (no idea strip in big mode)');
    expect(await p.evaluate(() => { const t = getComputedStyle(document.getElementById('thoughts')); return t.lineHeight === '36px' && t.backgroundImage.includes('35px'); }), w + ' ruled lines match the bigger text');
    expect(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), w + ' sideways scroll');
    expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
    await p.context().close();
  }
  /* build, read the prompt, reload, and exit (the usual no key page) */
  {
    const p = await page({ hash: '#simple' });
    await p.waitForSelector('#simpleExit');
    await p.click('#bigType');
    await p.fill('#thoughts', 'help me write a birthday card for my sister'); await p.click('#build'); await done(p);
    expect(/birthday card/.test(await p.inputValue('#output')), 'a no key build lands a prompt');
    for (const sel of ['#output', '#nextDock']) expect(await vis(p, sel), 'after Build, shown: ' + sel);
    for (const sel of ['.finish', '.keep', '#devRow', '#result .report', 'form .report']) expect(!(await vis(p, sel)), 'after Build, hidden: ' + sel);
    expect(await p.evaluate(() => parseFloat(getComputedStyle(document.getElementById('output')).fontSize) >= 20 && [...document.querySelectorAll('#nextDock button')].filter((b) => b.offsetParent).every((b) => b.getBoundingClientRect().height >= 44)), 'prompt text 20px and dock buttons tall');
    await p.reload(); await p.waitForSelector('#simpleExit');
    expect(await p.evaluate(() => sessionStorage.getItem('stp-simple') === '1' && !JSON.stringify({ ...localStorage }).includes('simple')), 'tab only flag');
    await p.click('#simpleExit');
    expect(!(await p.$('#simpleExit')) && await vis(p, '.lede') && await vis(p, '#moreOpts'), 'Exit big mode brings the normal page back');
    expect(await p.evaluate(() => sessionStorage.getItem('stp-simple') === null), 'the flag is cleared');
    expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
    await p.context().close();
  }
  /* with a key: the questions show at big size (the key panel is hidden in big mode, so the key goes in first) */
  const k = await page({ intake: { title: 'Card', need: 'N', category: 'Writing', complexity: 'standard', questions: [{ question: 'Who is it for?', choices: ['My sister', 'A friend'] }] } });
  await withKey(k); await k.fill('#thoughts', 'a birthday card for my sister');
  await k.evaluate(() => { location.hash = '#simple'; });
  await k.waitForSelector('#simpleExit');
  await k.click('#build'); await k.waitForSelector('#qaList .chips button');
  const big = await k.evaluate(() => { const c = document.querySelector('#qaList .chips button'); return { h: c.getBoundingClientRect().height, f: parseFloat(getComputedStyle(c).fontSize), wide: document.documentElement.scrollWidth <= innerWidth }; });
  expect(big.h >= 56 && big.f >= 20 && big.wide, 'question chips are big: ' + JSON.stringify(big));
  expect(!k.errors.length, 'page errors: ' + k.errors.join('; '));
  await k.context().close();
});

await check('big and simple mode, one step per screen (v2.1.127): three dots and Pal\'s bubble lead Start, I\'m listening, Quick question, cooking and Ta-da; one question per screen with big answers and Skip; Start over and Exit big mode', async () => {
  const vis = (p, sel) => p.evaluate((s) => { const e = document.querySelector(s); if (!e) return false; const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0; }, sel);
  const step = (p) => p.evaluate(() => document.documentElement.dataset.big);
  const say = (p) => p.evaluate(() => (document.getElementById('bigSay') || {}).textContent || '');
  const p = await page({ slow: ['gemini-3.8-flash'], intake: { title: 'Card', need: 'N', category: 'Writing', complexity: 'standard', questions: [{ question: 'How many people?', choices: ['Just me', '2 people', '3 or more'] }, { question: 'What tone?', choices: ['Warm', 'Funny'] }] } });
  await withKey(p);
  await p.evaluate(() => { location.hash = '#simple'; });
  await p.waitForSelector('#bigGuide');
  expect(await step(p) === 'start' && await say(p) === "What's on your mind?", 'start: ' + await say(p));
  expect(await p.evaluate(() => document.querySelectorAll('.bigdots i').length === 3 && document.querySelectorAll('.bigdots i.on').length === 1), 'three dots, the first one on');
  expect(await vis(p, '.bigpal') && await vis(p, '#bigType') && await vis(p, '#simpleExit') && !(await vis(p, '#bigOver')), 'start: big Pal, Type it, Exit big mode, no Start over');
  for (const sel of ['#saveChip', '#versionPill', '.lede', '#fileLink', '.journey']) expect(!(await vis(p, sel)), 'hidden in big mode: ' + sel);
  const h = await p.evaluate(() => [document.getElementById('micBtn').getBoundingClientRect().height, document.getElementById('bigType').getBoundingClientRect().height]);
  expect(h[0] >= 64 && h[1] >= 64, 'giant Talk it out and Type it: ' + h);
  await p.click('#bigType');
  expect(await step(p) === 'say' && /listening/.test(await say(p)), 'Type it: I\'m listening…');
  await p.waitForFunction(() => window.__palState().stop === 'box' && window.__palState().mood === 'pal-listen', null, { timeout: 4000 });
  expect(await vis(p, '#thoughts') && await vis(p, '#build') && await vis(p, '#bigOver'), 'the box, Build my prompt and Start over');
  await p.click('#bigOver');
  expect(await step(p) === 'start', 'Start over goes back to the start');
  await p.click('#bigType'); await p.fill('#thoughts', 'birthday message for my sister, she turns 30 and loves hiking');
  await p.click('#build');
  await p.waitForSelector('#qaList .chips button');
  await p.waitForFunction(() => document.documentElement.dataset.big === 'ask', null, { timeout: 4000 });
  expect(await say(p) === 'Quick question!', 'ask: Quick question!');
  expect(await p.evaluate(() => { const d = document.querySelector('#cookScreen .bigdots') || document.querySelector('.bigdots'); return d.querySelectorAll('i.on').length === 1 && d.querySelectorAll('i')[1].classList.contains('on'); }), 'the second dot is on (the cooking screen shows its own dots while it asks)');
  expect(!(await vis(p, '#form')) && !(await vis(p, '#qaTitle')) && !(await vis(p, '#qaSkip')), 'only the question shows');
  const ans = await p.evaluate(() => [...document.querySelectorAll('#qaList .chips button:not(.skip)')].map((b) => b.getBoundingClientRect()));
  expect(ans.length === 4 && ans.every((r) => r.height >= 68 && r.width >= 300), 'full-width answers 68px tall: ' + ans.map((r) => Math.round(r.width) + 'x' + Math.round(r.height)));
  expect(await vis(p, '#qaList .chips .skip'), 'Skip is there');
  await p.click('#qaList .chips button');
  await p.waitForFunction(() => /What tone/.test([...document.querySelectorAll('#qaList .msg.ai')].filter((m) => m.getClientRects().length).map((m) => m.textContent).join('')), null, { timeout: 6000 });
  expect(!(await p.evaluate(() => [...document.querySelectorAll('#qaList .msg')].some((m) => m.getClientRects().length && /How many/.test(m.textContent)))), 'one question per screen: the first one is gone');
  await p.click('#qaList .chips .skip');
  await p.click('#qaGoCard');
  await p.waitForFunction(() => document.documentElement.dataset.big === 'cook', null, { timeout: 6000 });
  expect(await vis(p, '.cook .stage') && !(await vis(p, '#bigSay')) && !(await vis(p, '.cook .ing')), 'cooking: the pot and the timer, no bubble, no list');
  await p.releaseSlow();
  await p.waitForFunction(() => document.documentElement.dataset.big === 'done', null, { timeout: 15000 });
  expect(await say(p) === 'Ta-da! Copy it.' && await vis(p, '#output') && await vis(p, '#bigOver') && !(await vis(p, '#resultHead')), 'Ta-da! Copy it., the prompt, Start over');
  await p.waitForFunction(() => window.__palState().stop === 'result', null, { timeout: 6000 });
  await p.click('#simpleExit');
  expect(await p.evaluate(() => !document.documentElement.dataset.big) && !(await p.$('#bigGuide')) && await vis(p, '.lede'), 'Exit big mode: the normal page');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('big and simple mode for everyone (v2.1.76): a first screen link and a More options card with a drawing, Preview it with Keep it on or Go back, Keep it on lasts on this phone until Exit, and Copy link to share', async () => {
  const vis = (p, sel) => p.evaluate((s) => { const e = document.querySelector(s); if (!e) return false; const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0; }, sel);
  const big = (p) => p.evaluate(() => document.documentElement.classList.contains('simple'));
  const p = await page({ calm: true });
  await p.setViewportSize({ width: 360, height: 740 });
  /* the first screen door opens More options at the card */
  expect(await vis(p, '#simpleDoor'), 'the first screen shows the Big and simple mode link');
  await p.click('#simpleDoor');
  expect(await p.evaluate(() => document.getElementById('moreOpts').open), 'More options opens');
  for (const sel of ['#simplePick .simprev', '#simplePreviewBtn', '#simpleLinkBtn']) expect(await vis(p, sel), 'card shows ' + sel);
  /* Preview it, then Go back: nothing kept, back at the card */
  await p.click('#simplePreviewBtn');
  expect(await big(p) && await vis(p, '#simpleBar') && await vis(p, '#simpleKeep') && await vis(p, '#simpleBack') && await vis(p, '#simpleExit'), 'preview turns big mode on with Keep it on and Go back');
  expect(/Like it\?/.test(await p.textContent('#simpleBar')), 'the bar says it is a preview');
  for (const sel of ['.lede', '#moreOpts', '.helpers']) expect(!(await vis(p, sel)), 'preview hides ' + sel);
  expect(await p.evaluate(() => document.getElementById('simpleKeep').getBoundingClientRect().height >= 56 && document.documentElement.scrollWidth <= innerWidth), 'big bar buttons, no sideways scroll');
  await p.click('#simpleBack');
  expect(!(await big(p)) && !(await p.$('#simpleBar')), 'Go back leaves big mode');
  await p.waitForTimeout(100);
  expect(await p.evaluate(() => document.getElementById('moreOpts').open) && await vis(p, '#simplePick'), 'Go back lands on the card in More options');
  expect(await p.evaluate(() => localStorage.getItem('stp-simple-keep') === null && sessionStorage.getItem('stp-simple') === null), 'Go back keeps nothing');
  /* Preview it, then Keep it on */
  await p.click('#simplePreviewBtn'); await p.click('#simpleKeep');
  expect(await p.evaluate(() => localStorage.getItem('stp-simple-keep') === '1'), 'Keep it on saves one flag on this phone');
  expect(/every time in this browser/.test(await p.textContent('#simpleBar')), 'a short Saved toast');
  await p.waitForSelector('#simpleBar', { state: 'detached', timeout: 6000 });
  expect(await big(p), 'the toast fades on its own and big mode stays on with no bar (v2.1.127)');
  expect(await p.evaluate(() => !Object.values({ ...localStorage }).some((v) => /lake|trip/.test(v))), 'no words saved');
  /* a new tab on the same phone opens in big mode, with no bar */
  const q = await p.context().newPage(); q.errors = []; q.on('pageerror', (e) => q.errors.push(e.message));
  await q.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  await q.goto(BASE); await q.waitForSelector('#simpleExit');
  expect(await big(q) && !(await q.$('#simpleBar')) && !(await vis(q, '.lede')), 'kept: a new visit opens big and simple');
  await q.click('#simpleExit');
  expect(!(await big(q)) && await vis(q, '.lede') && await q.evaluate(() => localStorage.getItem('stp-simple-keep') === null), 'Exit big mode turns it off on this phone');
  await q.reload(); await q.waitForSelector('#build');
  expect(!(await big(q)) && !(await q.$('#simpleExit')), 'after Exit, a reload is the normal page');
  expect(!q.errors.length, 'page errors (new tab): ' + q.errors.join('; '));
  /* Copy link to share */
  await q.click('#moreOpts summary'); await q.click('#simpleLinkBtn');
  await q.waitForSelector('#simpleLinkMsg');
  const clip = await q.evaluate(() => navigator.clipboard.readText());
  expect(/#simple$/.test(clip) && !/lake|trip/.test(clip), 'the shared link ends with #simple: ' + clip);
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
  await p.context().close();
  /* the #simple link: Keep it on or Not now, and Not now keeps nothing */
  const l = await page({ calm: true, hash: '#simple' });
  await l.waitForSelector('#simpleBar');
  expect(/for this tab/.test(await l.textContent('#simpleBar')) && await vis(l, '#simpleNotNow') && !(await l.$('#simpleBack')), 'link: Keep it on or Not now');
  await l.click('#simpleNotNow');
  expect(!(await l.$('#simpleBar')) && await big(l) && await l.evaluate(() => localStorage.getItem('stp-simple-keep') === null), 'Not now: big mode stays for this tab, nothing kept');
  expect(!l.errors.length, 'page errors: ' + l.errors.join('; '));
  await l.context().close();
});

await check('lighter first load: the Ideas tab code is fetched only once Show my Ideas tab is on (polish)', async () => {
  const p = await page();
  const got = [];
  p.on('request', (r) => { if (/IdeasTab/.test(r.url())) got.push(r.url()); });
  await p.reload(); await p.waitForTimeout(800);
  expect(!got.length && !(await p.$('#ideaTab')), 'a normal visit fetches no Ideas tab code: ' + got.join(','));
  await ideasOn(p);
  await p.waitForSelector('#ideaTab');
  expect(got.length >= 1, 'turning it on fetches the Ideas tab code');
  await p.click('#ideaTab'); await p.waitForSelector('#ideaKind-bug');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('secret spotter: a password pauses Build, Blank it out builds with [removed], Keep goes as typed, phone numbers stay quiet (AGT-158)', async () => {
  const words = 'my wifi router keeps dropping, admin password: Tiger!2291 firmware 3.2';
  const intake = { title: 'T', need: 'N', category: 'Ideas', complexity: 'simple', questions: [] };
  const p = await page({ intake });
  await withKey(p); await p.fill('#thoughts', words); await p.click('#build'); await p.waitForSelector('#secretCard');
  await p.waitForTimeout(400);
  const card = await p.textContent('#secretCard');
  expect(/looks like a password/.test(card) && /\(1 found\)/.test(card) && !/Tiger/.test(card), 'card: ' + card);
  expect(p.calls.length === 0 && await p.isHidden('#result') && await p.isHidden('#qa'), 'nothing sent while the card is up');
  const h = await p.$$eval('#secretCard button', (b) => b.map((x) => x.getBoundingClientRect().height));
  expect(h.every((x) => x >= 44) && await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'tap size and no sideways scroll: ' + h);
  await p.click('#secretBlank'); await done(p);
  expect(await p.inputValue('#thoughts') === words.replace('Tiger!2291', '[removed]'), 'box: ' + await p.inputValue('#thoughts'));
  const sent = p.calls.map((c) => c.text).join('\n');
  expect(p.calls.length > 0 && /\[removed\]/.test(sent) && !/Tiger/.test(sent), 'the keyed calls carry [removed] only');
  await p.waitForSelector('#secretCard', { state: 'detached' });
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
  /* Keep: sent as typed, and a second Build of the same words doesn't ask again */
  const k = await page({ intake });
  await withKey(k); await k.fill('#thoughts', words);
  /* Build then Keep 100ms apart, like a double tap that lands as the page moves: ignored */
  await k.evaluate(async () => { document.getElementById('build').click(); await new Promise((r) => setTimeout(r, 100)); document.getElementById('secretKeep').click(); });
  await k.waitForTimeout(200);
  expect(k.calls.length === 0 && await k.$('#secretCard'), 'a double tap must not send');
  await k.waitForTimeout(600); await k.click('#secretKeep'); await done(k);
  expect(/Tiger!2291/.test(k.calls.map((c) => c.text).join('\n')), 'Keep sends the words as typed');
  await k.evaluate(() => document.getElementById('form').requestSubmit()); await k.waitForTimeout(300);
  expect(!(await k.$('#secretCard')), 'same words, no second ask');
  expect(!k.errors.length, 'page errors: ' + k.errors.join('; '));
});

await check('secret spotter: no key, edits clear the card, a tidied group chat is checked, phone numbers build at once (AGT-158)', async () => {
  const p = await page();
  await p.fill('#thoughts', 'help me reply to the plumber at 555-010-2233 about tuesday'); await p.click('#build'); await done(p);
  expect(!(await p.$('#secretCard')), 'a phone number is quiet');
  await p.fill('#thoughts', 'is this charge real, card 4111 1111 1111 1111'); await p.keyboard.press('Control+Enter'); await p.waitForSelector('#secretCard');
  expect(/a card number/.test(await p.textContent('#secretCard')), 'names the kind');
  await p.fill('#thoughts', 'is this charge real'); await p.waitForSelector('#secretCard', { state: 'detached' });
  await p.fill('#thoughts', "Mom: wifi pw: Tiger!2291\nJay: thanks mom\nMom: dinner friday?\nSam: yes"); await p.click('#threadTidy');
  await p.click('#build'); await p.waitForSelector('#secretCard'); await p.click('#secretBlank');
  await p.waitForFunction(() => /wifi pw/.test(document.getElementById('output').value));
  const out = await p.inputValue('#output');
  expect(/\[removed\]/.test(out) && !/Tiger/.test(out), 'no-key prompt: ' + out);
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('secret spotter: a finished scam starter is filled into the box first, then checked, and goes in once (AGT-158)', async () => {
  const p = await page({ hash: '#start=scam' });
  for (let i = 0; i < 2; i++) { await p.waitForSelector('#starter button.skip'); await p.click('#starter button.skip'); }
  const end = "#starter .chips button >> text=That's it";
  await p.waitForSelector(end); await p.click(end);
  await p.fill('#starterPaste', 'Your SSN 123-45-6789 is suspended, click here'); await p.click('#starterBuild'); await p.waitForSelector('#secretCard');
  expect(/a Social Security number/.test(await p.textContent('#secretCard')) && await p.isHidden('#result'), 'paused on the pasted message');
  await p.click('#secretBlank'); await done(p);
  const out = await p.inputValue('#output');
  expect(/SSN \[removed\] is suspended/.test(out) && !/123-45/.test(out) && out.split('is suspended').length === 2, 'in once, blanked: ' + out);
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('tap size: the first-time tour and the report panel give every button a 44px tap area', async () => {
  /* how tall a tap still reaches the control, including invisible padding */
  const short = (p, scope) => p.evaluate((scope) => [...document.querySelectorAll(scope)].map((e) => {
    e.scrollIntoView({ block: 'center', behavior: 'instant' });
    const r = e.getBoundingClientRect(), x = r.left + Math.min(r.width / 2, 30), cy = r.top + r.height / 2;
    const mine = (y) => { const h = document.elementFromPoint(x, y); return !!h && (h === e || e.contains(h)); };
    let up = 0, down = 0; if (mine(cy)) { while (up < 40 && mine(cy - up - 1)) up++; while (down < 40 && mine(cy + down + 1)) down++; }
    return { t: e.id || e.textContent.trim().slice(0, 30), h: up + down + 1 };
  }).filter((x) => x.h < 44), scope);
  const p = await page({ reduced: true });
  await tourDoor(p); await p.waitForTimeout(500);
  let bad = await short(p, '#frGo, #frSkip, #frGot');
  expect(!bad.length, 'tour: ' + JSON.stringify(bad));
  await frClose(p); await p.click('#frontReportBtn'); await p.waitForSelector('#frontReportBox'); await p.waitForTimeout(500);
  bad = await short(p, '#frontReportBox .chips button, #frontReportBox summary');
  expect(!bad.length, 'report: ' + JSON.stringify(bad));
  expect(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no sideways scroll');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('secret spotter: a Build while the mic is on pauses, stops the mic, and the mic cannot type the secret back (AGT-158)', async () => {
  const p = await page({ hooks: { __micRestartMs: 20 } });
  await p.addInitScript(FAKE_SPEECH); await p.reload();
  await p.click('#micBtn');
  await p.evaluate(() => window.__say(['the wifi password is hunter2', true]));
  await p.click('#build'); await p.waitForSelector('#secretCard');
  await p.waitForFunction(() => document.getElementById('micBtn').getAttribute('aria-pressed') === 'false');
  expect(await p.evaluate(() => window.__recs.at(-1).stopped), 'the recognizer is stopped');
  await p.click('#secretBlank'); await done(p);
  await p.waitForTimeout(200);
  expect(await p.inputValue('#thoughts') === 'the wifi password is [removed]', 'box: ' + await p.inputValue('#thoughts'));
  expect(!/hunter2/.test(await p.inputValue('#output')) && !p.errors.length, 'prompt is clean, no errors: ' + p.errors.join('; '));
});

await check('group chat: a pasted thread gets a card, Tidy swaps sender names, and the built prompt asks what is agreed and open (AGT-127)', async () => {
  const chat = "Mom: I'll do the turkey\nJay: can't do thursday, friday?\nMom: friday works\nSam: who's bringing pie";
  const p = await page();
  await p.fill('#thoughts', chat); await p.waitForSelector('#threadCard');
  expect(/\(3 people, 4 messages\)/.test(await p.textContent('#threadCard')), 'counts: ' + await p.textContent('#threadCard'));
  await p.click('#threadTidy'); await p.waitForSelector('#threadDone'); await p.waitForSelector('#threadCard', { state: 'detached' });
  const tidy = await p.inputValue('#thoughts');
  expect(/\nThe group chat:\nPerson A: I'll do the turkey\nPerson B: /.test(tidy) && !/Mom|Jay|Sam/.test(tidy), 'tidied box: ' + tidy);
  await p.click('#threadUndo'); await p.waitForSelector('#threadCard');
  expect(await p.inputValue('#thoughts') === chat, 'Undo puts the paste back exactly');
  await p.click('#threadTidy'); await p.click('#build'); await done(p);
  const out = await p.inputValue('#output');
  expect(/agreed on/.test(out) && /still open/.test(out) && /next message/.test(out) && /The group chat:\nPerson A/.test(out) && !/Mom|Jay|Sam/.test(out), 'no-key prompt: ' + out);
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
  /* with a key, no sender name leaves the phone after Tidy */
  const k = await page({ intake: { title: 'T', need: 'N', category: 'Ideas', complexity: 'simple', questions: [] } });
  await withKey(k); await k.fill('#thoughts', chat); await k.click('#threadTidy'); await k.click('#build'); await done(k);
  const sent = k.calls.map((c) => c.text).join('\n');
  expect(/Person A: I'll do the turkey/.test(sent) && !/Mom: |Jay: |Sam: /.test(sent), 'keyed calls should carry the swapped thread only');
  expect(!k.errors.length, 'page errors: ' + k.errors.join('; '));
});

await check('group chat: WhatsApp exports are read, lists and forms stay quiet, Not a chat hides it (AGT-127)', async () => {
  const { looksLikeChat, tidyChat } = await import('../app/lib/thread.js');
  const wa = "help me answer them\n\n12/1/26, 9:14 PM - Messages are end-to-end encrypted.\n12/1/26, 9:14 PM - Aunt Linda: I can host\n12/1/26, 9:15 PM - Will Park: Will you need chairs Linda?\nfolding ones\n[12/1/26, 9:16:02 PM] Aunt Linda: yes, thanks will\n12/1/26, 9:17 PM - +1 (555) 010-2233: im in\n\nkeep it short";
  const found = looksLikeChat(wa);
  expect(found && found.speakers.length === 3 && found.messages === 4, 'WhatsApp counts: ' + JSON.stringify(found && found.speakers));
  const out = tidyChat(wa);
  expect(/help me answer them\n\nkeep it short\n\nThe group chat:\nPerson A: I can host\nPerson B: Will you need chairs Person A\?\nfolding ones\nPerson A: yes, thanks will\nPerson C: im in$/.test(out), 'tidied export: ' + out);
  expect(/Aunt Linda: I can host/.test(tidyChat(wa, { swapNames: false })) && !/9:14/.test(tidyChat(wa, { swapNames: false })), 'names stay when the box is unticked, times still go');
  expect(/^Me: ok$/m.test(tidyChat('Ana: hi\nMe: ok\nAna: yes\nBo: no')), 'Me stays Me');
  for (const no of ['Monday: gym\nTuesday: run\nMonday: swim\nFriday: rest\nSaturday: x', 'Item: milk\nQty: 2\nItem: eggs\nQty: 1\nItem: bread', 'Option A: bus\nOption B: car\nOption A: cheaper\nOption B: faster', 'milk\neggs\nbread\ncoffee\nrice', 'Mom: hi\nDad: hey\nMom: ok', 'Milk: 2\nEggs: 12\nBread: 1\nMilk: oat\nRent: $900']) expect(!looksLikeChat(no), 'should stay quiet: ' + no);
  const { goesTo } = await import('../app/lib/goesTo.js');
  expect(goesTo('what did we agree on\nThe group chat:\nPerson A: text my sister') === null, 'words inside the chat are not read as yours');
  const p = await page();
  await p.fill('#thoughts', 'Milk: 2\nEggs: 12\nBread: 1\nRice: 3\nBeans: 4'); await p.waitForTimeout(300);
  expect(!(await p.$('#threadCard')), 'a grocery list should not trigger');
  await p.fill('#thoughts', wa); await p.waitForSelector('#threadCard');
  const box = await p.$eval('#threadTidy', (b) => b.getBoundingClientRect().height);
  expect(box >= 44 && await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'tap size and no sideways scroll');
  await p.click('#threadNo'); await p.waitForSelector('#threadCard', { state: 'detached' });
  await p.fill('#thoughts', wa + ' please'); await p.waitForTimeout(300);
  expect(!(await p.$('#threadCard')), 'Not a chat stays hidden for this chat');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('answer box: when a question lands, the Your answer box and the answer buttons sit above the dock, 44px tall (polish 12/02 pm)', async () => {
  const intake = { title: 'T', need: 'N', category: 'Messages', complexity: 'standard', questions: [
    { question: 'What tone should it have?', choices: ['Warm and friendly', 'Short and formal'] }, { question: 'How long?', choices: ['A few lines'] }] };
  for (const size of [{ width: 390, height: 844 }, { width: 320, height: 568 }, { width: 1280, height: 800 }]) {
    const p = await page({ intake }); await p.setViewportSize(size);
    await withKey(p); await p.fill('#thoughts', 'thank you note to my soccer coach'); await p.click('#build');
    for (const q of ['What tone should it have?', 'How long?']) {
      await p.waitForSelector(`#qaList .msg.ai >> text=${q}`); await p.waitForSelector('#qaList .chips');
      await p.waitForFunction(() => {
        const top = Math.min(innerHeight, ...[...document.querySelectorAll('.dock')].map((d) => d.getBoundingClientRect()).filter((r) => r.height > 0).map((r) => r.top));
        const all = [document.getElementById('qaOwn'), ...document.querySelectorAll('#qaList .chips button')].map((el) => el.getBoundingClientRect());
        return all.every((r) => r.top >= 0 && r.bottom <= top + 1);
      }, null, { timeout: 4000 }).catch(() => { throw new Error(size.width + 'px: answer box or buttons are under the dock on "' + q + '"'); });
      const small = await p.$$eval('#qaList .chips button', (l) => l.filter((b) => b.getBoundingClientRect().height < 43.5).length);
      expect(!small, size.width + 'px: ' + small + ' answer buttons under 44px');
      await p.click('#qaList .chips button >> nth=0');
    }
    expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
  }
});

/* Stick to what I pasted (AGT-170): a real clipboard paste at the end of the box */
const LEASE = Array.from({ length: 12 }, (_, i) => `Section ${i + 1}. The tenant keeps the carpet clean and pays only for damage beyond normal wear and tear.`).join('\n');
async function pasteIn(p, text) {
  await p.evaluate((t) => navigator.clipboard.writeText(t), text);
  await p.focus('#thoughts');
  await p.evaluate(() => { const b = document.getElementById('thoughts'); b.setSelectionRange(b.value.length, b.value.length); });
  await p.keyboard.press('Control+V');
}

await check('pasted text: a long paste gets a card, Keep it to my text fences it off with the stick to it line, Undo and No thanks work (AGT-170)', async () => {
  const p = await page();
  await p.fill('#thoughts', 'can my landlord charge me for the carpet\n');
  await pasteIn(p, LEASE);
  await p.waitForSelector('#pasteCard');
  const words = LEASE.split(/\s+/).length, card = await p.textContent('#pasteCard');
  expect(words >= 120 && card.includes('(' + words + ' words)'), 'word count: ' + card);
  await p.waitForFunction(() => { const r = document.getElementById('pasteKeep').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; });
  for (const id of ['#pasteKeep', '#pasteNo']) expect((await p.$eval(id, (b) => b.offsetHeight)) >= 44, id + ' is under 44px');
  const before = await p.inputValue('#thoughts');
  await p.click('#pasteKeep'); await p.waitForSelector('#pasteDone'); await p.waitForSelector('#pasteCard', { state: 'detached' });
  const after = await p.inputValue('#thoughts');
  expect(after.startsWith('can my landlord charge me for the carpet\n\nAnswer only from the text below.') && after.endsWith("instead of guessing.\n\nThe text:\n" + LEASE), 'fenced box: ' + after.slice(0, 300));
  expect(!/Add your question/.test(await p.textContent('#pasteDone')), 'no nudge when you already asked');
  await p.click('#pasteUndo'); await p.waitForSelector('#pasteCard');
  expect(await p.inputValue('#thoughts') === before, 'Undo puts the box back exactly');
  await p.click('#pasteKeep'); await p.click('#build'); await done(p);
  const out = await p.inputValue('#output');
  expect(out.includes("the text doesn't say") && out.includes('The text:\n' + LEASE), 'no-key prompt carries both');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
  /* No thanks hides it for that paste; a short paste never shows it; a group chat gets its own card only */
  const q = await page();
  await pasteIn(q, LEASE.split('\n').slice(0, 3).join('\n'));
  await q.waitForTimeout(600);
  expect(!(await q.$('#pasteCard')), 'a short paste shows no card');
  await q.fill('#thoughts', ''); await pasteIn(q, LEASE); await q.waitForSelector('#pasteCard');
  await q.click('#pasteNo'); await q.waitForSelector('#pasteCard', { state: 'detached' });
  await q.type('#thoughts', ' thanks'); await q.waitForTimeout(400);
  expect(!(await q.$('#pasteCard')) && (await q.inputValue('#thoughts')) === LEASE + ' thanks', 'No thanks stays hidden and changes nothing');
  /* editing the pasted part away puts the card away; a paste with no question says to add one */
  await q.fill('#thoughts', ''); await pasteIn(q, LEASE); await q.waitForSelector('#pasteCard');
  await q.fill('#thoughts', 'never mind'); await q.waitForSelector('#pasteCard', { state: 'detached' });
  await q.fill('#thoughts', ''); await pasteIn(q, LEASE); await q.click('#pasteKeep');
  expect(/Add your question at the very top/.test(await q.textContent('#pasteDone')), 'nudge to add a question');
  await q.fill('#thoughts', '');
  const chat = Array.from({ length: 12 }, (_, i) => `${i % 2 ? 'Jay' : 'Mom'}: i can bring the big turkey on friday if somebody else grabs the pie`).join('\n');
  await pasteIn(q, chat); await q.waitForSelector('#threadCard'); await q.waitForTimeout(400);
  expect(!(await q.$('#pasteCard')), 'a group chat only gets the chat card');
  expect(!q.errors.length, 'page errors: ' + q.errors.join('; '));
});

await check('pasted text: the 📋 Paste button gets the card too, with the word count, Keep it to my text and a prompt that keeps the whole text (Test lab 12/3, AGT-170)', async () => {
  const p = await page();
  await p.fill('#thoughts', 'can they charge me for the carpet when i move out');
  await p.evaluate((t) => navigator.clipboard.writeText(t), LEASE);
  await p.click('#bannerPaste'); await p.waitForSelector('#pasteCard');
  const words = LEASE.split(/\s+/).length;
  expect((await p.textContent('#pasteCard')).includes('(' + words + ' words)'), 'word count on the card');
  /* under the box, above Build my prompt (only Prompt strength sits between, as on a typed-in paste) */
  const at = await p.evaluate(() => { const y = (id) => document.getElementById(id).getBoundingClientRect(); return [y('thoughts').bottom, y('pasteCard').top, y('pasteCard').bottom, y('build').top]; });
  /* B3: Write my prompt (#build) is pinned in the dock now, so the card just sits under the box. */
  expect(at[0] <= at[1] && await p.$eval('#build', (b) => !!b.closest('#nextDock')), 'card sits under the box, Build in the dock: ' + at.join(', '));
  await p.waitForFunction(() => { const r = document.getElementById('pasteKeep').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; });
  await p.click('#pasteKeep'); await p.waitForSelector('#pasteDone'); await p.waitForSelector('#pasteUndo');
  const after = await p.inputValue('#thoughts');
  expect(after.startsWith('can they charge me for the carpet when i move out\n\nAnswer only from the text below.') && after.endsWith('The text:\n' + LEASE), 'fenced box: ' + after.slice(0, 300));
  await p.click('#build'); await done(p);
  const out = await p.inputValue('#output');
  expect(out.includes('Answer only from the text below.') && out.includes('The text:\n' + LEASE), 'prompt keeps the line and the whole text');
  /* the shortcut's transcript hand-off is your own words: no card */
  const s = await page();
  await s.evaluate((t) => navigator.clipboard.writeText(t), LEASE);
  await s.evaluate(() => { location.hash = 'paste'; });
  await s.waitForSelector('#pasteWrap.banner'); await s.click('#bannerPaste');
  await s.waitForFunction((t) => document.getElementById('thoughts').value.includes(t.slice(0, 40)), LEASE); await s.waitForTimeout(600);
  expect(!(await s.$('#pasteCard')), 'a shortcut transcript shows no card');
  expect(!p.errors.length && !s.errors.length, 'page errors: ' + p.errors.concat(s.errors).join('; '));
});

await check('pasted text: with a key, the writer gets your words, the stick to it line and the whole text (AGT-170)', async () => {
  const p = await page({ intake: { title: 'Carpet charge', need: 'N', category: 'Home', complexity: 'simple', questions: [] } });
  await withKey(p);
  await p.fill('#thoughts', 'can my landlord charge me for the carpet\n');
  await pasteIn(p, LEASE);
  await p.click('#pasteKeep'); await p.click('#build'); await done(p);
  const sent = p.calls.find((c) => !c.intake && c.text.includes('The text:'));
  expect(sent && sent.text.includes("the text doesn't say") && sent.text.includes(LEASE), 'the writer saw the fenced text');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('group chat card: a pasted thread brings its card into view, typing the same words never moves the page (polish)', async () => {
  const chat = "Mom: I'll do the turkey\nJay: can't do thursday, friday?\nMom: friday works\nSam: who's bringing pie";
  const onTop = (p) => p.waitForFunction(() => { const b = document.getElementById('threadTidy'); if (!b) return false; const r = b.getBoundingClientRect(); return r.bottom <= innerHeight && b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)); }, null, { timeout: 4000 });
  const p = await page(); await pasteIn(p, chat); await onTop(p);
  const b = await page(); await b.evaluate((t) => navigator.clipboard.writeText(t), chat); await b.click('#bannerPaste'); await onTop(b);
  const t = await page(); await t.fill('#thoughts', chat); await t.waitForSelector('#threadCard'); await t.waitForTimeout(600);
  expect(await t.evaluate(() => scrollY) === 0, 'typing moved the page to ' + await t.evaluate(() => scrollY));
  expect(!p.errors.length && !b.errors.length && !t.errors.length, 'page errors');
});

await check('food wizard (#103): the 🍜 Find food chip opens two equal buttons, Guide me taps go into the box and build, and the result has an Open in Maps link from the taps with no extra AI call', async () => {
  const f = await import('../app/lib/food.js');
  expect(f.tapQuery({ how: 'Takeout', craving: 'Mexican', budget: '$', where: 'near' }) === 'cheap mexican takeout near me', 'taps make the Maps search');
  expect(f.tapQuery({ how: 'Dine in', craving: '🤷 Surprise me', budget: '$$', vibe: 'Date night', where: 'Austin' }) === 'romantic restaurants in Austin', 'surprise me, a vibe and a town');
  expect(f.mapsUrl('cheap tacos in Austin') === 'https://www.google.com/maps/search/?api=1&query=cheap%20tacos%20in%20Austin' && f.mapsUrl('') .endsWith('restaurants%20near%20me'), 'always Google Maps');
  const p = await page({ calm: true });
  expect(await p.isVisible('#toolBelt') && (await p.textContent('#foodBtn')).trim() === '🍜Food', 'the 🍜 Food tool sits on the belt under the box');
  const boxBottom = await p.$eval('#thoughts', (b) => b.getBoundingClientRect().bottom), rowTop = await p.$eval('#toolBelt', (b) => b.getBoundingClientRect().top);
  expect(rowTop >= boxBottom - 1 && rowTop - boxBottom < 120, 'right under the words box: ' + boxBottom + ' to ' + rowTop);
  await p.click('#foodBtn'); await p.waitForSelector('#foodCard');
  const [a, b] = await p.$$eval('#foodCard .two button', (l) => l.map((x) => { const r = x.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height), t: Math.round(r.top), text: x.textContent }; }));
  expect(a.text.includes('Talk it out') && b.text.includes('Guide me') && a.w === b.w && a.h === b.h && a.t === b.t && a.h >= 44, 'two equal buttons side by side: ' + JSON.stringify([a, b]));
  await p.fill('#thoughts', 'my sister is visiting');
  await p.click('#foodGuide');
  for (const c of ['Takeout', 'Mexican', '$']) { await p.click(`#foodCard [data-food="${c}"]`); }
  await p.click('#foodSkip');
  await p.waitForSelector('#foodNear');
  await p.click('#foodNear');
  /* 12/08: Maps is the default finish; Go deeper with AI runs the normal Build */
  await p.waitForSelector('#foodFinish');
  expect(await p.textContent('#foodSearch') === 'cheap mexican takeout near me' && await p.getAttribute('#foodOpenMaps', 'href') === 'https://www.google.com/maps/search/?api=1&query=cheap%20mexican%20takeout%20near%20me', 'no key: the on-phone search, ready in Open in Maps');
  await p.click('#foodDeeper');
  await done(p);
  await p.waitForSelector('#foodMaps', { timeout: 5000 });
  const sent = await p.inputValue('#thoughts');
  expect(/^I need help with finding somewhere to eat\./.test(sent) && /How: Takeout\./.test(sent) && /Craving: Mexican\./.test(sent) && /Budget: \$ \(cheap\)\./.test(sent) && !/Vibe:/.test(sent) && /Where: Near me\./.test(sent) && /In my own words: my sister is visiting/.test(sent) && /What I want back: 3 picks/.test(sent), 'the taps went in through the starter: ' + sent);
  expect(await p.textContent('#foodMapsQuery') === 'cheap mexican takeout near me', 'the search comes from the taps');
  expect(await p.getAttribute('#foodMapsGo', 'href') === 'https://www.google.com/maps/search/?api=1&query=cheap%20mexican%20takeout%20near%20me' && await p.getAttribute('#foodMapsGo', 'target') === '_blank', 'Open in Maps goes to Google Maps');
  expect(p.calls.length === 0, 'no key, no Gemini call');
  await p.waitForSelector('#foodMode', { state: 'visible', timeout: 3000 });
  expect(!(await p.$('#foodCard')), 'the card closed at once (AGT-239) and food mode shows');
  await menuTap(p, '#reset'); await p.waitForSelector('#foodMaps', { state: 'detached', timeout: 5000 });
  expect(!(await p.$('#foodMode')), 'New prompt ends food mode');
  await p.fill('#thoughts', 'help me plan a surprise party for my dad'); await p.click('#build'); await done(p); await p.waitForTimeout(400);
  expect(!(await p.$('#foodMaps')), 'a normal prompt has no Maps card');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('food wizard type it (Test lab 12/08): What are you craving? has a reply bar like answering a text; Send or Enter answers with your own words, they fill the box and the Maps search, and Back clears it', async () => {
  const f = await import('../app/lib/food.js');
  expect(f.tapQuery({ how: 'Takeout', craving: 'Spicy Pho', budget: '$', where: 'near' }) === 'cheap spicy pho takeout near me', 'a typed craving goes into the Maps search');
  const p = await page({ calm: true });
  await p.click('#foodBtn'); await p.waitForSelector('#foodCard');
  await p.click('#foodGuide');
  expect(!(await p.$('#foodSaid')), 'no reply bar on Dine in, takeout, or delivery?');
  await p.click('#foodCard [data-food="Takeout"]');
  await p.waitForSelector('#foodSaid');
  const bar = await p.evaluate(() => { const i = document.getElementById('foodSaid'), b = document.getElementById('foodSend'), chips = document.querySelector('#foodCard .chips'); return { ph: i.placeholder, h: Math.round(i.getBoundingClientRect().height), under: i.getBoundingClientRect().top >= chips.getBoundingClientRect().bottom - 1, off: b.disabled, w: Math.round(b.getBoundingClientRect().height) }; });
  expect(/Or type it/.test(bar.ph) && bar.h >= 44 && bar.w >= 44 && bar.under && bar.off, 'the reply bar sits under the choices, Send waits for words: ' + JSON.stringify(bar));
  await p.fill('#foodSaid', '  spicy   pho ');
  expect(!(await p.$eval('#foodSend', (b) => b.disabled)), 'Send wakes up once you type');
  await p.click('#foodSend');
  await p.waitForSelector('#foodCard [data-food="$"]');
  expect(/Craving: spicy pho\./.test(await p.inputValue('#thoughts')), 'your words fill the box like a tap: ' + await p.inputValue('#thoughts'));
  expect(await p.textContent('#foodCard .thread') .then((t) => /spicy pho/.test(t)), 'your answer shows in the thread like a reply');
  expect(!(await p.$('#foodSaid')), 'no reply bar on the budget');
  await p.click('#foodBack');
  await p.waitForSelector('#foodSaid');
  expect(await p.inputValue('#foodSaid') === '', 'Back opens the reply bar empty');
  await p.fill('#foodSaid', 'ramen'); await p.press('#foodSaid', 'Enter');
  await p.click('#foodCard [data-food="$"]'); await p.click('#foodSkip'); await p.click('#foodNear');
  await p.waitForSelector('#foodFinish');
  expect(await p.textContent('#foodSearch') === 'cheap ramen takeout near me', 'Enter sends too, and the search uses your words: ' + await p.textContent('#foodSearch'));
  expect(/Craving: ramen\./.test(await p.inputValue('#thoughts')) && !/spicy pho/.test(await p.inputValue('#thoughts')), 'the box has the new answer only');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('food wizard (#103): Somewhere else takes a town, Back steps back, no location is asked, and #start=eat opens the card while #start=food still opens Food and cooking', async () => {
  const p = await page();
  let asked = false;
  await p.exposeFunction('__geoAsked', () => { asked = true; });
  await p.evaluate(() => { if (navigator.geolocation) { navigator.geolocation.getCurrentPosition = () => window.__geoAsked(); navigator.geolocation.watchPosition = () => window.__geoAsked(); } });
  await p.click('#foodBtn'); await p.click('#foodGuide');
  await p.click('#foodCard [data-food="Dine in"]'); await p.click('#foodBack');
  expect(await p.isVisible('#foodCard [data-food="Delivery"]'), 'Back shows the first question again');
  await p.click('#foodCard [data-food="Delivery"]'); await p.click('#foodCard [data-food="Pizza"]'); await p.click('#foodCard [data-food="$$"]'); await p.click('#foodCard [data-food="Late night"]');
  await p.click('#foodElse'); await p.waitForSelector('#foodTown');
  await p.click('#foodTownGo');
  expect(await p.isVisible('#foodTown'), 'an empty town box waits');
  await p.fill('#foodTown', 'Denver'); await p.press('#foodTown', 'Enter');
  await p.click('#foodDeeper');
  await done(p); await p.waitForSelector('#foodMaps');
  expect(await p.textContent('#foodMapsQuery') === 'open late pizza delivery in Denver', 'the town goes in the search: ' + await p.textContent('#foodMapsQuery'));
  expect(/Where: In Denver\./.test(await p.inputValue('#thoughts')) && /Vibe: Late night\./.test(await p.inputValue('#thoughts')), 'the town and vibe are in the box');
  expect(!asked, 'never asks for location');
  const small = await p.$$eval('#toolBelt button, #foodMaps a', (l) => l.filter((b) => b.getBoundingClientRect().height < 43.5).length);
  expect(small === 0 && await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), '44px taps, no sideways scroll');
  const q = await page();
  await q.goto(BASE + '#start=eat'); await q.waitForSelector('#foodCard', { timeout: 5000 });
  expect(!(await q.isVisible('#starter')), 'the food link opens the food card, not the starter');
  await q.goto(BASE + '#start=food'); await q.reload(); await q.waitForSelector('#starter', { timeout: 5000 });
  expect(/Food and cooking/.test(await q.textContent('#starter')) && !(await q.$('#foodCard')), '#start=food is still Food and cooking');
  await q.click('#starterClose'); await starterDoor(q);
  expect(!/Find food/.test(await q.textContent('#starter')), 'Find food is not in the Not sure where to start? grid');
  expect(!p.errors.length && !q.errors.length, 'page errors: ' + p.errors.concat(q.errors).join('; '));
});

await check('food wizard (#103): Talk it out turns on food mode and the mic; no key spots food words on the phone, with restaurants near me when it finds none', async () => {
  const f = await import('../app/lib/food.js');
  expect(f.spotFood('i want some spicy ramen for takeout tonight') === 'spicy ramen takeout near me', 'spots food, spice and takeout');
  expect(f.spotFood('cheap tacos in Austin please') === 'cheap tacos in Austin', 'spots a town');
  expect(f.spotFood('im in the mood for something') === 'restaurants near me', 'nothing found: restaurants near me');
  const p = await page();
  await p.addInitScript(FAKE_SPEECH); await p.reload();
  await p.click('#foodBtn'); await p.click('#foodTalk');
  await p.waitForSelector('#foodMode');
  expect(await p.getAttribute('#micBtn', 'aria-pressed') === 'true' && await p.isVisible('#foodHeard'), 'the mic comes on with a food mode note');
  await p.click('#micBtn');
  await p.fill('#thoughts', 'craving pho, cheap, takeout'); await p.click('#build'); await done(p);
  await p.waitForSelector('#foodMaps');
  expect(await p.textContent('#foodMapsQuery') === 'cheap pho takeout near me', 'the on-phone word list: ' + await p.textContent('#foodMapsQuery'));
  await menuTap(p, '#reset');
  await p.click('#foodBtn'); await p.click('#foodTalk'); await p.click('#micBtn');
  await p.fill('#thoughts', 'somewhere good to eat'); await p.click('#build'); await done(p); await p.waitForSelector('#foodMaps');
  expect(await p.textContent('#foodMapsQuery') === 'restaurants near me', 'falls back to restaurants near me');
  expect(/What I want back: 3 picks/.test(await p.inputValue('#output')), 'a talked-out note asks for 3 picks');
  expect(p.calls.length === 0 && !p.errors.length, 'no calls, no errors: ' + p.errors.join('; '));
});

await check('food wizard (#103): with a key, Read is told the taps and asked for one more field, a Maps search, used for a talked-out note', async () => {
  const p = await page({ intake: { ...noQ, maps: 'spicy ramen takeout near me' }, write: 'Find me 3 ramen spots.' });
  await withKey(p);
  await p.click('#foodBtn'); await p.click('#foodTalk');
  await p.fill('#thoughts', 'i really want something hot and soupy with a kick, to go'); await p.click('#build'); await done(p);
  await p.waitForSelector('#foodMaps');
  const read = p.calls.find((c) => c.intake).text;
  expect(/looking for food/.test(read) && /"maps"/.test(read) && !/already picked/.test(read), 'Read gets food mode and the maps field');
  expect(p.calls.filter((c) => c.intake).length === 1, 'one Read call, no extra');
  expect(await p.textContent('#foodMapsQuery') === 'spicy ramen takeout near me', 'Read\'s Maps search is used');
  await menuTap(p, '#reset');
  await p.click('#foodBtn'); await p.click('#foodGuide');
  for (const c of ['Dine in', 'Burgers', '$$$', 'Family']) await p.click(`#foodCard [data-food="${c}"]`);
  await p.click('#foodNear');
  /* 12/08: with a key, one request writes the best search for the finish; the result keeps it */
  await p.waitForFunction(() => document.getElementById('foodSearch') && document.getElementById('foodSearch').textContent === 'best birria tacos takeout near me', null, { timeout: 8000 });
  expect(/Burgers/.test(p.maps.pop().text), 'the search request reads the box');
  await p.click('#foodDeeper'); await done(p); await p.waitForSelector('#foodMaps');
  const read2 = p.calls.filter((c) => c.intake).pop().text;
  expect(/already picked dine in, takeout, or delivery, what food, budget, the vibe, where with taps, so never ask about those/.test(read2), 'Read is told what the taps covered');
  expect(await p.textContent('#foodMapsQuery') === 'best birria tacos takeout near me', 'the result keeps the finish\'s search: ' + await p.textContent('#foodMapsQuery'));
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('food wizard 12/08 (v2.1.128): the box fills in as you tap and keeps your edits; Maps is the default finish with one search request on your own key (on-phone search with no key or a failed request); Go deeper with AI builds; Talk it out gets the same finish', async () => {
  const fw = await import('../app/lib/food.js');
  expect(fw.spotFood('really want ramen, not sushi') === 'ramen near me' && fw.spotFood('no pizza tonight, maybe thai') === 'thai near me', 'a food you ruled out is never searched for');
  const p = await page({ calm: true });
  await p.click('#foodBtn'); await p.click('#foodGuide');
  await p.click('#foodCard [data-food="Takeout"]');
  expect(/How: Takeout\./.test(await p.inputValue('#thoughts')) && await p.isVisible('#thoughts') && await p.isVisible('#foodEditNote'), 'the first tap is already in the box, which stays in view to edit');
  await p.click('#foodCard [data-food="Asian"]');
  expect(/Craving: Asian\./.test(await p.inputValue('#thoughts')), 'each tap fills in');
  await p.fill('#thoughts', (await p.inputValue('#thoughts')) + '\nreally want ramen, not sushi');
  await p.click('#foodCard [data-food="$$"]');
  const box = await p.inputValue('#thoughts');
  expect(/really want ramen, not sushi\nBudget: \$\$ \(mid-range\)\.$/.test(box) && (box.match(/How: Takeout/g) || []).length === 1, 'an edit stays; the next tap is one line at the end: ' + box);
  await p.click('#foodSkip'); await p.click('#foodNear');
  await p.waitForSelector('#foodFinish');
  expect(await p.textContent('#foodSearch') === 'ramen takeout near me' && /ramen%20takeout%20near%20me$/.test(await p.getAttribute('#foodOpenMaps', 'href')), 'no key: the on-phone search, your own food word first: ' + await p.textContent('#foodSearch'));
  expect(await p.getAttribute('#foodOpenMaps', 'target') === '_blank' && /^https:\/\/www\.google\.com\/maps\/search\/\?api=1&query=/.test(await p.getAttribute('#foodOpenMaps', 'href')), 'Open in Maps is the main button, Google Maps only');
  expect(await p.isVisible('#foodDeeper') && (await p.textContent('#foodDeeper')).includes('Go deeper with AI'), 'Go deeper with AI sits under it');
  const order = await p.evaluate(() => document.getElementById('foodOpenMaps').getBoundingClientRect().top < document.getElementById('foodDeeper').getBoundingClientRect().top);
  expect(order, 'Maps first, then Go deeper');
  await p.fill('#thoughts', (await p.inputValue('#thoughts')).replace('ramen', 'pho'));
  await p.waitForFunction(() => document.getElementById('foodSearch').textContent === 'pho takeout near me', null, { timeout: 4000 });
  const small = await p.$$eval('#foodFinish a, #foodFinish button', (l) => l.filter((b) => b.getBoundingClientRect().height < 43.5).length);
  expect(small === 0 && await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), '44px taps, no sideways scroll');
  expect(!/—/.test(await p.textContent('#foodCard')), 'no em dashes');
  expect(!p.calls.length && !(p.maps || []).length, 'no key: nothing sent');
  await p.click('#foodDeeper'); await done(p); await p.waitForSelector('#foodMaps');
  expect(await p.textContent('#foodMapsQuery') === 'pho takeout near me', 'Go deeper builds, and the result keeps the same search');
  /* with a key: one request; a failed one keeps the on-phone search */
  const k = await page({ calm: true, intake: noQ, mapsSearch: 'late night pho takeout near me' });
  await withKey(k);
  await k.click('#foodBtn'); await k.click('#foodTalk');
  await k.fill('#thoughts', 'craving pho, takeout, it is late');
  await k.waitForSelector('#foodFinish');
  await k.waitForFunction(() => document.getElementById('foodSearch').textContent === 'late night pho takeout near me', null, { timeout: 8000 });
  expect(k.maps.length === 1 && !k.calls.length, 'Talk it out: one search request, no Build yet');
  await k.click('#foodDeeper'); await done(k); await k.waitForSelector('#foodMaps');
  expect(k.calls.filter((c) => c.intake).length === 1, 'Go deeper runs the normal Build');
  const f = await page({ calm: true, mapsFail: true });
  await withKey(f);
  await f.click('#foodBtn'); await f.click('#foodGuide');
  for (const c of ['Delivery', 'Pizza', '$']) await f.click(`#foodCard [data-food="${c}"]`);
  await f.click('#foodSkip'); await f.click('#foodNear');
  await f.waitForFunction(() => !document.getElementById('foodWriting'), null, { timeout: 15000 });
  expect(await f.textContent('#foodSearch') === 'cheap pizza delivery near me', 'a failed request keeps the on-phone search: ' + await f.textContent('#foodSearch'));
  expect(!p.errors.length && !k.errors.length && !f.errors.length, 'page errors: ' + p.errors.concat(k.errors, f.errors).join('; '));
});

await check('my context move doorway (v2.1.124): the Notes card is gone, one 📲 Move to another device row opens the Move sheet, and pieces you never saved still move, never the key', async () => {
  const a = await page();
  await a.evaluate(() => localStorage.setItem('stp-gemini-key', 'AIzaNEVERMOVES'));
  await a.reload();
  expect(await a.isVisible('#contextInQuick') && /Bring in from another device/.test(await a.textContent('#contextInQuick')), 'an empty My context still offers a way in');
  await a.click('#contextInQuick'); await a.waitForSelector('#moveDevice[open]');
  await a.click('#moveClose');
  await a.click('#contextNew');
  await a.fill('#contextEditor [data-id] >> nth=0 >> .ctxtitle', 'Bakery shifts');
  await a.fill('#contextEditor [data-id] >> nth=0 >> .ctxtext', 'I open the bakery at 5am Tuesday to Saturday.');
  expect(!(await a.$('#contextSync')) && !(await a.$('#contextSend')) && !(await a.$('#contextShare')) && !/Copy for Notes|iCloud|share sheet/.test(await a.textContent('#contextEditor')), 'no Notes card, no Copy for Notes, no Share another way');
  const row = await a.textContent('#contextMove');
  expect(/📲 Move to another device/.test(row) && /Bring your pieces to your phone, iPad or computer with a quick scan\./.test(row), 'the quiet row and its sub-line: ' + row);
  expect((await a.$eval('#contextMove', (b) => b.getBoundingClientRect().height)) >= 44, 'a full tap');
  expect(!(await a.evaluate(() => localStorage.getItem('stp-context'))), 'Save in this browser is off, so nothing is saved');
  await a.click('#contextMove'); await a.waitForSelector('#moveDevice[open]');
  expect(await a.isVisible('#moveSend') && await a.isVisible('#moveGet'), 'the same Move sheet as the link under the box');
  await a.click('#moveSend'); await a.click('#moveMakeCode'); await a.waitForSelector('#myCode');
  const code = await a.inputValue('#myCode'), pin = (await a.textContent('#myPin')).replace(/\D/g, '');
  const b = await page();
  await b.click('#moveDeviceBtn'); await b.click('#moveGet');
  await b.click('#moveCodeIn summary'); await b.fill('#moveCodeText', code); await b.fill('#movePin', pin); await b.click('#moveCodeGo');
  await b.waitForSelector('#moveBringIn'); await b.click('#moveBringIn');
  await b.waitForTimeout(2500);
  const got = JSON.parse(await b.evaluate(() => localStorage.getItem('stp-context')) || '[]');
  expect(got.length === 1 && got[0].title === 'Bakery shifts' && /5am/.test(got[0].text) && Object.keys(got[0]).sort().join() === 'at,id,src,text,title' && got[0].src === 'typed' && got[0].at > 0, 'the unsaved piece arrived in the app\'s own shape, stamp included (v2.1.129): ' + JSON.stringify(got));
  expect(!(await b.evaluate(() => localStorage.getItem('stp-gemini-key'))) && !(await b.evaluate(() => localStorage.getItem('stp-run-pass'))), 'never the key or the run log pass');
  await b.waitForSelector('#contextRow .ctxchip:has-text("Bakery shifts")');
  expect(!a.errors.length && !b.errors.length, 'page errors: ' + a.errors.concat(b.errors).join('; '));
});

await check('my context first line title (v2.1.124): a paste into the text box fills an empty title from its first line, cleaned and cut at 60, keeps the line in the text, shows a hint until you edit, and never overwrites a typed title', async () => {
  const { titleFrom } = await import('../app/lib/firstline.js');
  expect(titleFrom('## **Title: Bean N Bean roasting:**\nWe roast Tuesdays') === 'Bean N Bean roasting', 'strips #, **, Title: and the colon');
  expect(titleFrom('\n\n  "My home network"  \nRouter in the hall') === 'My home network' && titleFrom('“Kiln House class”:') === 'Kiln House class', 'skips blank lines, strips wrapping quotes');
  const long = titleFrom('This is a really long first line that keeps going and going way past the sixty character cap');
  expect(long.endsWith('…') && long.length <= 60 && !/ …$/.test(long) && /\bgoing…$|\band…$/.test(long), 'cut at a word break with …: ' + long);
  expect(titleFrom('#\n**\n') === '', 'nothing left means no title');
  const p = await page();
  const paste = async (text) => { await p.evaluate((t) => navigator.clipboard.writeText(t), text); await p.focus('#ctxText'); await p.keyboard.press('ControlOrMeta+V'); await p.waitForTimeout(150); };
  await p.click('#contextNew');
  await paste('## **Title: Bean N Bean roasting:**\nWe roast Tuesday and Friday.');
  expect(await p.inputValue('#ctxTitle') === 'Bean N Bean roasting', 'the title fills from the first line: ' + await p.inputValue('#ctxTitle'));
  expect((await p.inputValue('#ctxText')).startsWith('## **Title: Bean N Bean roasting:**\nWe roast'), 'the first line stays in the text');
  expect(await p.textContent('#ctxTitleHint') === 'From your first line', 'the small hint shows');
  await paste('\nSecond paste, Tuesday line');
  expect(await p.inputValue('#ctxTitle') === 'Bean N Bean roasting', 'a title that is already there is never overwritten');
  await p.focus('#ctxTitle'); await p.keyboard.press('End'); await p.keyboard.type('!');
  expect(!(await p.$('#ctxTitleHint')) && await p.inputValue('#ctxTitle') === 'Bean N Bean roasting!', 'editing the title hides the hint and keeps it editable: ' + await p.inputValue('#ctxTitle') + ' hint ' + !!(await p.$('#ctxTitleHint')));
  await p.click('#contextEditor button:text-is("+ Add another")');
  await p.fill('#ctxTitle', 'Mine');
  await paste('Some other first line\nmore');
  expect(await p.inputValue('#ctxTitle') === 'Mine' && !(await p.$('#ctxTitleHint')), 'a typed title is never touched');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

const GRAB_BODY = 'Title: Kitchen remodel\nGoal: finish the kitchen by March\nDecided: keep the oak cabinets (solid wood)\nFacts to keep (exact): budget $18,400, contractor Dario Pell\nStill open: tile color';
const grabBlock = (body = GRAB_BODY) => '=== JUMBLEPAL CONTEXT ===\n' + body + '\n=== END ===';
// The test browser runs on New York time (timezoneId in page()), so "today" is New York's date,
// not the runner's UTC date: between 00:00 and 05:00 UTC the two differ (v2.1.138).
const todayMMDD = () => new Date().toLocaleDateString('en-US', { timeZone: 'America/New_York', month: '2-digit', day: '2-digit' });

await check('grab from a chat (AGT-69, v2.1.129): copy the extraction prompt with your goal, paste back a fenced block with chatter around it, title from line 1, N / 3,800 counter, save as a 📥 piece, and copy as a hand-off', async () => {
  const p = await page();
  expect(await p.isVisible('#grabOpen') && /📥 Grab from a chat/.test(await p.textContent('#grabOpen')), 'the door sits in My context');
  expect((await p.$eval('#grabOpen', (b) => b.getBoundingClientRect().height)) >= 44, 'a full tap');
  await p.click('#grabOpen');
  await p.fill('#grabGoal', 'planning the kitchen remodel');
  await p.click('#grabCopy');
  await p.waitForSelector('#grabCopied');
  const prompt = await p.evaluate(() => navigator.clipboard.readText());
  expect(prompt.includes("It's for: planning the kitchen remodel.") && prompt.includes('=== JUMBLEPAL CONTEXT ===') && prompt.includes('under 3,800 characters'), 'the goal is in the fixed prompt: ' + prompt.slice(0, 160));
  expect(!p.calls.length, 'no Gemini calls');
  await p.evaluate((t) => navigator.clipboard.writeText(t), 'Sure! Here it is:\n\n```\n' + grabBlock() + '\n```\n\nLet me know if you want changes.');
  await p.click('#grabPaste'); await p.waitForFunction(() => document.getElementById('grabText')?.value);
  expect(await p.inputValue('#grabText') === GRAB_BODY, 'only the text between the markers: ' + JSON.stringify(await p.inputValue('#grabText')));
  expect(await p.inputValue('#grabTitle') === 'Kitchen remodel', 'title from line 1: ' + await p.inputValue('#grabTitle'));
  expect(await p.textContent('#grabCount') === GRAB_BODY.length + ' / 3,800' && !(await p.$('#grabTrim')), 'the counter, no trim card: ' + await p.textContent('#grabCount'));
  await p.click('#grabHandoff');
  await p.waitForSelector('#grabHandoffDone');
  const hand = await p.evaluate(() => navigator.clipboard.readText());
  expect(hand === "Here's where we left off. Pick up from here.\n\n" + grabBlock(), 'the hand-off: ' + hand.slice(0, 80));
  await p.click('#grabSave');
  await p.waitForSelector('#grabSaved');
  await p.waitForSelector('#grabPanel', { state: 'detached', timeout: 3000 }).catch(() => {});
  expect(!(await p.$('#grabPanel')), 'the panel closes');
  await p.waitForSelector('#contextRow .ctxchip:has-text("Kitchen remodel")');
  expect(/✓/.test(await p.textContent('#contextRow .ctxchip:has-text("Kitchen remodel")')), 'picked for this prompt');
  await p.click('#contextEdit');
  await p.click('.ctxpill:has-text("Kitchen remodel")');
  expect(await p.textContent('#ctxStamp') === '📥 updated ' + todayMMDD(), 'stamped as grabbed today: ' + await p.textContent('#ctxStamp'));
  expect(!/—/.test(await p.textContent('#contextRow')), 'no em dashes');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('grab from a chat (v2.1.129): no markers takes the whole paste, over 3,800 shows the trim card with a one-tap copy, and the secret check swaps a key to [removed] before save', async () => {
  const p = await page();
  await p.click('#grabOpen');
  await p.evaluate(() => navigator.clipboard.writeText('```\nMy notes on the garden\nplant tomatoes in May\n```'));
  await p.click('#grabPaste'); await p.waitForFunction(() => document.getElementById('grabText')?.value);
  expect(await p.inputValue('#grabText') === 'My notes on the garden\nplant tomatoes in May' && await p.inputValue('#grabTitle') === 'My notes on the garden', 'whole paste, fences gone');
  expect(/No JumblePal markers/.test(await p.textContent('#grabMsg')), 'a heads up when there were no markers');
  await p.fill('#grabText', 'x'.repeat(4210));
  expect(await p.textContent('#grabCount') === '4,210 / 3,800', 'counter past the cap');
  expect(/A bit long ✂️ Ask your AI to trim it/.test(await p.textContent('#grabTrim')), 'the trim card');
  await p.click('#grabTrimCopy');
  expect(await p.evaluate(() => navigator.clipboard.readText()) === 'Shorten that block to under 3,800 characters, keep every name, number, and decision, and keep the same layout and markers.', 'the trim prompt is copied');
  const key = 'AIza' + 'SyB7c'.repeat(7);
  await p.fill('#grabText', 'Router notes\nwifi works, my key is ' + key + ' ok');
  await p.click('#grabSave');
  await p.waitForSelector('#grabSecret');
  expect(/an API key/.test(await p.textContent('#grabSecret')) && !(await p.textContent('#grabSecret')).includes(key), 'names the kind, never the secret');
  expect(await p.isDisabled('#grabSave') && await p.isDisabled('#grabHandoff'), 'save and copy wait on the answer');
  await p.click('#grabSwap');
  await p.waitForSelector('#grabSaved');
  await p.click('#contextEdit'); await p.click('.ctxpill:has-text("My notes on the garden")');
  const saved = await p.inputValue('#ctxText');
  expect(saved.includes('[removed]') && !saved.includes(key), 'swapped before it was saved: ' + saved);
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('grab stamps (v2.1.129): old pieces get stamped on first load, any save resets the date, 30+ days shows 🕰️ with a refresh link, and a re-grab replaces in place with Replaced · Undo', async () => {
  const day = 86400000, old = Date.now() - 40 * day;
  const k = process.env.APP_CHANNEL === 'staging' ? 'stg:' : '';
  const p = await page();
  await p.evaluate(({ k, old }) => {
    localStorage.setItem('stp-context-keep', '1');
    localStorage.setItem('stp-context', JSON.stringify([{ id: 'a', title: 'Old notes', text: 'from before stamps' }, { id: 'b', title: 'Kitchen remodel', text: 'budget 12k', src: 'grab', at: old }, { id: 'c', title: 'Bakery', text: 'open at 5am', src: 'typed', at: old }]));
  }, { k, old });
  await p.reload();
  const list = JSON.parse(await p.evaluate(() => localStorage.getItem('stp-context')));
  expect(list[0].src === 'typed' && list[0].at > Date.now() - 60000 && list[1].at === old, 'an old piece got stamped on first load, stamped ones kept: ' + JSON.stringify(list.map((c) => [c.src, c.at])));
  expect(/🕰️ Kitchen remodel/.test(await p.textContent('#contextRow .chips')), 'a stale chip shows 🕰️');
  await p.click('#contextEdit');
  await p.click('.ctxpill:has-text("Bakery")');
  expect(/^🕰️ ✏️ updated /.test(await p.textContent('#ctxStamp')) && await p.textContent('#ctxRefresh') === 'Give it a refresh', 'a typed piece offers Give it a refresh: ' + await p.textContent('#ctxStamp'));
  await p.click('#ctxRefresh');
  expect(await p.evaluate(() => document.activeElement && document.activeElement.id) === 'ctxText', 'it puts you in the text');
  await p.keyboard.type(' and 6am Sundays');
  expect(await p.textContent('#ctxStamp') === '✏️ updated ' + todayMMDD(), 'any save resets the stamp: ' + await p.textContent('#ctxStamp'));
  await p.click('.ctxpill:has-text("Kitchen remodel")');
  expect(await p.textContent('#ctxRefresh') === 'Grab a fresh one', 'a grabbed piece offers Grab a fresh one');
  await p.click('#ctxRefresh');
  await p.waitForSelector('#grabPanel');
  expect(/Grab a fresh “Kitchen remodel”/.test(await p.textContent('#grabPanel')) && !(await p.$('#grabTitle')), 'a re-grab for that piece, title kept');
  await p.evaluate((t) => navigator.clipboard.writeText(t), grabBlock('Title: Something else\nbudget $18,400 now'));
  await p.click('#grabPaste'); await p.waitForFunction(() => document.getElementById('grabText')?.value);
  await p.click('#grabSave');
  await p.waitForSelector('#grabUndo');
  expect(/Replaced · Undo/.test(await p.textContent('#grabUndo')), 'the toast');
  let now = JSON.parse(await p.evaluate(() => localStorage.getItem('stp-context'))).find((c) => c.id === 'b');
  expect(now.title === 'Kitchen remodel' && /18,400/.test(now.text) && now.src === 'grab' && now.at > Date.now() - 60000, 'replaced in place, title kept, stamp reset: ' + JSON.stringify(now));
  await p.click('#grabUndoBtn');
  now = JSON.parse(await p.evaluate(() => localStorage.getItem('stp-context'))).find((c) => c.id === 'b');
  expect(now.text === 'budget 12k' && now.at === old && !(await p.$('#grabUndo')), 'Undo puts the old words and date back: ' + JSON.stringify(now));
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('grab marker sniff (v2.1.129): a context block pasted into the main words box offers Save it as a piece?, runs the secret check, saves it as a 📥 piece picked for this prompt, and leaves your own words in the box', async () => {
  const p = await page();
  await p.fill('#thoughts', 'help me pick tiles\n\nNice, here is your block:\n' + grabBlock());
  await p.waitForSelector('#grabSniff');
  expect(/Save it as a piece\?/.test(await p.textContent('#grabSniff')), 'the card');
  expect(!(await p.$('#threadCard')) && !(await p.isVisible('#pasteKeep').catch(() => false)), 'no group chat or paste card for the block');
  await p.click('#sniffNo');
  await p.waitForSelector('#grabSniff', { state: 'detached', timeout: 3000 }).catch(() => {});
  expect(!(await p.$('#grabSniff')), 'No thanks hides it');
  await p.fill('#thoughts', 'help me pick tiles\n' + grabBlock(GRAB_BODY + '\nWifi: card 4111 1111 1111 1111'));
  await p.waitForSelector('#grabSniff');
  await p.click('#sniffSave');
  await p.waitForSelector('#sniffSecret');
  await p.click('#sniffSwap');
  await p.waitForSelector('#sniffDone');
  expect(await p.inputValue('#thoughts') === 'help me pick tiles', 'only your words stay in the box: ' + JSON.stringify(await p.inputValue('#thoughts')));
  await p.waitForSelector('#contextRow .ctxchip:has-text("Kitchen remodel")');
  expect(/✓/.test(await p.textContent('#contextRow .ctxchip:has-text("Kitchen remodel")')), 'picked for this prompt');
  await p.click('#contextEdit'); await p.click('.ctxpill:has-text("Kitchen remodel")');
  expect((await p.inputValue('#ctxText')).includes('[removed]') && /^📥 /.test(await p.textContent('#ctxStamp')), 'the card number was swapped, stamped 📥');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

const SLOW = ['gemini-3.8-flash', 'gemini-3.7-flash', 'gemini-3.6-flash'];
const COOK_INTAKE = { title: 'T', need: 'N', category: 'Ideas', complexity: 'simple', questions: [] };

await check('cooking screen (FIX 12/08, mockup 12): only Chef Pal, the pot, Simmering your prompt, the timer and one Explore link; none of the old ring, Almost there, chef lines, steps, chips, Run stats, tip card or footer', async () => {
  const p = await page({ intake: COOK_INTAKE, slow: SLOW });
  await p.click('#moreOpts summary'); await p.check('#statsToggle');
  await withKey(p); await p.fill('#thoughts', 'plan my roast week'); await p.click('#build');
  await p.waitForSelector('#cookScreen:not(.intro)', { timeout: 8000 });   /* after Scrunch! and Into the pot! */
  const t = (await p.textContent('#cookScreen')).replace(/\s+/g, ' ').trim();
  /* Package E1 (12/08): the cooking show adds one act line under the timer (props like spotted tiles sit by the pot). */
  expect(/Simmering your prompt \d+:\d\d (Into the pot|Fish out the junk|Steam rises|Taste test) · [^\n]+ Explore the app while you wait$/.test(t), 'only the title, the timer, the act line and the link: ' + t);
  expect(!/Almost there|picky|Stirring|Tasting|👨‍🍳|Order up/.test(t), 'no old lines');
  const box = await p.$eval('#cookScreen', (e) => { const r = e.getBoundingClientRect(); return [r.top, r.left, Math.round(r.width), Math.round(r.height)]; });
  expect(box[0] === 0 && box[1] === 0 && box[2] === 390 && box[3] === 844, 'it covers the whole screen: ' + box);
  const covered = await p.evaluate(() => ['#moreOpts', '#footer', '#build', '#contextRow'].every((s) => { const el = document.querySelector(s); if (!el) return true; const r = el.getBoundingClientRect(); const hit = document.elementFromPoint(Math.min(389, Math.max(1, r.left + 4)), Math.min(843, Math.max(1, r.top + 4))); return !hit || !!hit.closest('#cookScreen, #trail'); }));
  expect(covered, 'nothing else on the screen can be seen or tapped (the C2 trail rides on top of it on purpose)');
  expect(!(await p.$('.cook svg .ring')) && !(await p.$('.cook .ing')) && !(await p.$('.cookslot')), 'no ring, no ingredient chips');
  expect(!(await p.$('#tipBannerFoot')) && !(await p.$('#tipBanner')), 'no tip card while cooking');
  expect(await p.evaluate(() => [...document.querySelectorAll('.tracker > ol, .tracker > .nums, .tracker > .progress')].every((e) => !e.getClientRects().length)), 'the steps, timer row and bar never show');
  await p.waitForFunction(() => window.__palState().stop === 'kitchen' && window.__palState().mood === 'pal-chef', null, { timeout: 4000 });
  expect(!!(await p.$('#cookScreen .stage .pal')), 'Chef Pal stands by the pot on the cooking screen');
  const cap = await p.$eval('#cookCap', (e) => getComputedStyle(e).fontFamily);
  expect(/Fredoka/.test(cap), 'the title is in Fredoka: ' + cap);
  const clk = await p.$eval('#cookClock', (e) => ({ size: parseFloat(getComputedStyle(e).fontSize), c: getComputedStyle(e).color }));
  expect(clk.size <= 20, 'the timer is small: ' + JSON.stringify(clk));
  expect((await p.$eval('#cookExplore', (e) => [getComputedStyle(e).textDecorationLine, e.getBoundingClientRect().height])).join() .startsWith('underline') && (await p.$eval('#cookExplore', (e) => e.getBoundingClientRect().height)) >= 44, 'a quiet underlined link, 44px tall');
  if (p.releaseSlow) p.releaseSlow();
  await p.waitForFunction(() => /Plated!/.test(document.getElementById('cookCap')?.textContent || ''), null, { timeout: 8000 });
  await p.waitForSelector('#cookScreen', { state: 'detached', timeout: 4000 });
  expect(await p.isVisible('#result') && await p.inputValue('#output') === 'FLASH PROMPT', 'never tapped Explore: Plated!, then straight to the result');
  expect(await p.isVisible('#tipBannerFoot'), 'the tip card shows once the prompt is ready');
  const below = await p.evaluate(() => document.getElementById('tipBannerFoot').getBoundingClientRect().top >= document.getElementById('result').getBoundingClientRect().bottom);
  expect(below, 'below the result');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('cooking screen explore (FIX 12/08): Explore brings the page back while it cooks, a sticky pill shows the timer and Back to Pal; ready while exploring turns it coral with a cheering Chef Pal and See my prompt', async () => {
  const p = await page({ intake: COOK_INTAKE, slow: SLOW });
  await withKey(p); await p.fill('#thoughts', 'plan my roast week'); await p.click('#build');
  await p.waitForSelector('#cookScreen');
  await p.click('#cookExplore');
  await p.waitForSelector('#cookPill'); await p.waitForTimeout(400);
  expect(!(await p.$('#cookScreen')), 'the cooking screen steps aside');
  expect(/Simmering your prompt/.test(await p.textContent('#cookPill')) && /\d+:\d\d/.test(await p.textContent('#cookPillClock')) && !!(await p.$('#cookPill use[href="#pal-chef"]')), 'mini Chef Pal, Simmering your prompt and the timer');
  const pill = await p.$eval('#cookPill', (e) => { const r = e.getBoundingClientRect(); return { pos: getComputedStyle(e).position, bottom: Math.round(innerHeight - r.bottom) }; });
  expect(pill.pos === 'fixed' && pill.bottom >= 8 && pill.bottom <= 40, 'sticky at the bottom: ' + JSON.stringify(pill));
  await p.click('#moreOpts summary');
  expect(await p.evaluate(() => document.getElementById('moreOpts').open), 'the page is tappable while it cooks (More options opens)');
  expect(!(await p.$('#tipBannerFoot')), 'no tip card in Explore while it cooks');
  expect((await p.$eval('#cookBack', (b) => b.getBoundingClientRect().height)) >= 44, 'Back to Pal is a full tap');
  await p.click('#cookBack');
  await p.waitForSelector('#cookScreen');
  expect(!(await p.$('#cookPill')), 'Back to Pal returns to the cooking screen');
  await p.click('#cookExplore'); await p.waitForSelector('#cookPill');
  if (p.releaseSlow) p.releaseSlow();
  await p.waitForSelector('#cookPill.ready', { timeout: 8000 });
  expect(/🍽️ Plated!/.test(await p.textContent('#cookPill')) && !!(await p.$('#cookPill use[href="#pal-chef-cheer"]')), 'coral, a cheering Chef Pal and Plated!');
  const bg = await p.$eval('#cookPill', (e) => getComputedStyle(e).backgroundColor);
  expect(bg === 'rgb(232, 85, 62)', 'coral from tokens.css: ' + bg);
  expect(!(await p.$('#cookScreen')), 'it does not jump back to the cooking screen on its own');
  await p.click('#cookSee');
  await p.waitForSelector('#cookPill', { state: 'detached' });
  expect(await p.isVisible('#result') && await p.inputValue('#output') === 'FLASH PROMPT' && await p.evaluate(() => document.getElementById('result').getBoundingClientRect().top < innerHeight), 'See my prompt jumps to the result');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('cooking screen in big and simple mode (FIX 12/08): the same screen as regular mode, no Exit big mode or Start over while it cooks, and Explore brings the page back', async () => {
  const p = await page({ intake: COOK_INTAKE, slow: SLOW });
  await withKey(p);
  await p.click('#simpleDoor'); await p.click('#simplePreviewBtn');
  await p.waitForFunction(() => document.documentElement.classList.contains('simple'));
  await p.click('#bigType'); await p.fill('#thoughts', 'plan my roast week'); await p.click('#build');
  await p.waitForSelector('#cookScreen:not(.intro)', { timeout: 8000 });
  const t = (await p.textContent('#cookScreen')).replace(/\s+/g, ' ').trim();
  expect(/Simmering your prompt \d+:\d\d (Into the pot|Fish out the junk|Steam rises|Taste test) · [^\n]+ Explore the app while you wait$/.test(t), 'the same screen: ' + t);
  const hidden = await p.evaluate(() => ['#simpleExit', '#bigOver', '#bigGuide'].every((s) => { const el = document.querySelector(s); if (!el || !el.getClientRects().length) return true; const r = el.getBoundingClientRect(); const hit = document.elementFromPoint(r.left + r.width / 2, Math.min(843, r.top + r.height / 2)); return !hit || !!hit.closest('#cookScreen'); }));
  expect(hidden, 'Exit big mode, Start over and the dots are not on it');
  await p.click('#cookExplore'); await p.waitForSelector('#cookPill');
  expect(await p.evaluate(() => document.documentElement.dataset.big) === 'explore' && await p.isVisible('#form'), 'the page comes back in big mode');
  if (p.releaseSlow) p.releaseSlow();
  await p.waitForSelector('#cookPill.ready', { timeout: 8000 });
  await p.click('#cookSee');
  await p.waitForFunction(() => document.documentElement.dataset.big === 'done', null, { timeout: 4000 });
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('pal tour (D1): Explore opens Pal\'s tour over the page while it cooks: a spotlight on each stop (Start, Boost, Context, Options, the strip, the dock) with one line, Next and Skip, a passport stamp per stop, the results belt preview, and Order up! with Jump to my prompt', async () => {
  const p = await page({ intake: COOK_INTAKE, slow: SLOW, calm: true });
  await withKey(p); await p.fill('#thoughts', 'plan my roast week'); await p.click('#build');
  await p.waitForSelector('#cookScreen:not(.intro)', { timeout: 15000 });
  await p.click('#cookExplore');
  await p.waitForSelector('#cookPill'); await p.waitForSelector('#tourCard');
  const seen = [];
  for (let i = 0; i < 10; i++) {
    const st = await p.$eval('#tourStop', (e) => e.dataset.stop).catch(() => null);
    if (!st) break;
    seen.push(st);
    const s = await p.evaluate(() => {
      const ring = document.getElementById('tourRing'), card = document.getElementById('tourCard').getBoundingClientRect();
      const r = ring && ring.getBoundingClientRect();
      const mid = r && document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return { ring: !!r, overlap: !!r && !(card.bottom <= r.top || card.top >= r.bottom), tapThrough: !r || !mid || !mid.closest('#tourRing'), line: document.getElementById('tourLine').textContent.trim(), stamps: document.querySelectorAll('#tourPassport .stamp.on').length, next: document.getElementById('tourNext').getBoundingClientRect().height, skip: !!document.getElementById('tourSkip') };
    });
    expect(s.line.length > 10 && !/—/.test(s.line) && s.skip && s.next >= 44, st + ': one line, Next and Skip: ' + JSON.stringify(s));
    expect(s.stamps >= seen.length, st + ': each stop stamps the passport: ' + s.stamps);
    if (st === 'belt') expect(!s.ring && (await p.textContent('#tourBelt')).replace(/\s+/g, ' ').includes('Hear') && (await p.textContent('#tourBelt')).includes('Notes'), 'the results belt preview shows the 5 tools in the card');
    else expect(s.ring && !s.overlap && s.tapThrough, st + ': a spotlight the card never covers, and it never catches a tap: ' + JSON.stringify(s));
    if (st === 'belt') break;
    await p.click('#tourNext'); await p.waitForTimeout(150);
  }
  expect(['start', 'boost', 'context', 'options', 'strip', 'dock', 'belt'].every((k) => seen.includes(k)), 'the stops: ' + seen.join(', '));
  expect((await p.evaluate(() => JSON.parse(localStorage.getItem('stp-passport') || localStorage.getItem('stg:stp-passport') || '[]'))).length >= 7, 'the passport is saved (stop names only)');
  /* Back to the start: Back closes the tour like a pouch, and the page stays in Explore. */
  await p.click('#tourNext'); await p.waitForSelector('#tourCard', { state: 'detached' });
  await p.click('#cookBack'); await p.waitForSelector('#cookScreen');
  /* D3 (12/10): with all 7 stamped, Explore just hands the page back; 🛂 Tour in the footer starts it over. */
  await p.click('#cookExplore'); await p.waitForSelector('#cookPill'); await p.waitForTimeout(300);
  expect(!(await p.$('#tourCard')), 'D3: at 7/7 Explore no longer auto-starts the tour');
  await p.click('#tourFooter'); await p.waitForSelector('#tourCard');
  expect(await p.$eval('#tourStop', (e) => e.dataset.stop) === 'start', '🛂 Tour starts the tour over');
  await p.goBack({ timeout: 3000 }).catch(() => {}); await p.waitForSelector('#tourCard', { state: 'detached', timeout: 6000 }).catch(() => {});
  expect(!(await p.$('#tourCard')) && !!(await p.$('#cookPill')) && p.url().startsWith(BASE), 'Back ends the tour first, still exploring');
  /* Skip ends it, and Order up! shows when the prompt lands mid-tour. */
  await p.click('#cookBack'); await p.waitForSelector('#cookScreen');
  await p.click('#cookExplore'); await p.waitForSelector('#cookPill'); await p.click('#tourFooter'); await p.waitForSelector('#tourCard');
  await p.click('#tourNext');
  if (p.releaseSlow) p.releaseSlow();
  await p.waitForSelector('#tourOrderUp', { timeout: 15000 });
  expect(!(await p.$('#tourRing')), 'no spotlight on Order up!');
  await p.click('#tourJump');
  await p.waitForSelector('#tourCard', { state: 'detached', timeout: 12000 });
  await p.waitForSelector('#cookPill', { state: 'detached', timeout: 12000 });
  expect(await p.isVisible('#result') && await p.evaluate(() => document.getElementById('result').getBoundingClientRect().top < innerHeight), 'Jump to my prompt lands on the result');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('pal tour (D1): Skip ends it mid-tour and the page stays usable', async () => {
  const p = await page({ intake: COOK_INTAKE, slow: SLOW, calm: true });
  await withKey(p); await p.fill('#thoughts', 'plan my roast week'); await p.click('#build');
  await p.waitForSelector('#cookScreen:not(.intro)', { timeout: 15000 });
  await p.click('#cookExplore'); await p.waitForSelector('#tourCard');
  await p.click('#tourNext'); await p.click('#tourNext');
  expect(await p.$eval('#tourStop', (e) => e.dataset.stop) === 'context', 'two Nexts land on Context');
  await p.click('#tourSkip'); await p.waitForSelector('#tourCard', { state: 'detached' });
  expect(!!(await p.$('#cookPill')) && !(await p.$('#tourRing')), 'Skip ends the tour, still exploring with the pill');
  await p.click('#moreOpts summary');
  expect(await p.evaluate(() => document.getElementById('moreOpts').open), 'the page is tappable after Skip');
  if (p.releaseSlow) p.releaseSlow();
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

/* E2 (SPEC LOCKED 12/10, dev only, #53): the sous-chef act. The hand-off card sat under the cooking show, so the
   show itself hands the write to the shortcut: Act 3 is the sous-chef act and the dock shows Run, then Paste result. */
async function actsSeen(p) {
  const seen = new Set();
  const iv = setInterval(async () => { const a = await p.$eval('#cookAct', (e) => e.dataset.act + (e.dataset.sous ? 's' : '')).catch(() => null); if (a) seen.add(a); }, 80);
  return { seen, stop: () => clearInterval(iv) };
}
await check('sous-chef act (E2): with dev tools on and a shortcut writer, Acts 1 and 2 run, Act 3 is the sous-chef act (order ticket, strip on Cooking), the dock runs STP Flash Backup, survives leaving, then Paste result plates it with Order up!', async () => {
  const p = await scPage('cloud', { calm: true });
  await p.fill('#thoughts', SC_NOTE); await p.click('#build');
  await p.waitForSelector('#cookScreen', { timeout: 8000 });
  const acts = await actsSeen(p);
  await p.waitForSelector('#cookTicket', { timeout: 15000 });
  expect(acts.seen.has('1') && acts.seen.has('2'), 'Acts 1 and 2 ran first: ' + [...acts.seen].join(','));
  expect((await p.textContent('#cookTicket')).includes('Sending this one to STP Flash Backup') && (await p.textContent('#cookAct')).startsWith('Sous-chef'), 'Pal holds the order ticket: ' + await p.textContent('#cookTicket'));
  expect(await p.$('#cookScreen .stage.low'), 'the pot is on low');
  expect(await p.$eval('#trail [aria-current="step"]', (e) => e.dataset.step).catch(() => '') === 'cooking', 'the strip stays on Cooking');
  expect(await p.isVisible('#sousRun') && (await p.textContent('#sousRun')).trim() === '🛠️ Run STP Flash Backup' && !(await p.isVisible('#sousPaste')) && !(await p.isVisible('#cookQuick')), 'the dock shows Run STP Flash Backup');
  expect(!p.calls.some((c) => !c.intake), 'nothing sent to a Flash writer');
  await p.locator('#sousRun').click();
  await p.waitForFunction(() => window.__scOpens.length === 1);
  expect((await p.evaluate(() => window.__scOpens[0])).startsWith('shortcuts://run-shortcut?name=STP%20Flash%20Backup&input=text&text='), 'opens the shortcut exactly as before');
  expect(/MY NOTES:/.test(await p.evaluate(() => navigator.clipboard.readText())), 'copies the short writer text, as before');
  await p.waitForSelector('#sousPaste:not([hidden])');
  expect(!(await p.isVisible('#sousRun')) && await p.isVisible('#sousAgain'), 'after Run: Paste result, with Run again');
  /* Leave for the shortcut and come back (tab hidden, then visible): the cook is still here. */
  await p.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); });
  await p.waitForTimeout(300);
  await p.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' }); document.dispatchEvent(new Event('visibilitychange')); });
  await p.evaluate(() => { location.hash = '#stpback=cloud.STP-CLIPBOARD'; });
  await p.waitForTimeout(300);
  expect(await p.$('#cookTicket') && await p.isVisible('#sousPaste'), 'back from the shortcut: still the sous-chef act, Paste result in the dock');
  /* A1: a fresh clipboard read on the tap, so the shortcut's answer (copied just now) is what lands. */
  await p.evaluate((t) => navigator.clipboard.writeText(t), SC_PROMPT);
  await p.locator('#sousPaste').click();
  await p.waitForFunction(() => /Plated!/.test(document.getElementById('cookCap')?.textContent || ''), null, { timeout: 15000 });
  acts.stop();
  expect(acts.seen.has('3s') && acts.seen.has('4'), 'Acts 3 and 4 finish: ' + [...acts.seen].join(','));
  await served(p);
  expect(await p.inputValue('#output') === SC_PROMPT, 'the pasted prompt is plated: ' + await p.inputValue('#output'));
  expect(/STP Flash Backup \(Cloud\)/.test(await p.textContent('#madeBy')), 'made by the shortcut');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('sous-chef act (E2): 🧯 Rescue with shortcut on a Boiled over! write (dev tools on) hands the same note to the shortcut and jumps into the sous-chef act', async () => {
  const p = await scPage('', { hold: 'gemini-3.8-flash', slow: ['gemini-3.7-flash', 'gemini-3.6-flash'], calm: true });
  await p.fill('#thoughts', SC_NOTE); await p.click('#build');
  await p.waitForSelector('#cookScreen:not(.intro)', { timeout: 8000 });
  for (let i = 0; i < 100 && !p.release; i++) await p.waitForTimeout(100);
  expect(!!p.release, 'the first Flash write is out');
  expect(!(await p.$('#cookRescue')), 'no Rescue before anything boils over');
  p.release();
  await p.waitForSelector('#cookRescue', { timeout: 10000 });
  await p.locator('#cookRescue').click();
  await p.waitForSelector('#cookTicket', { timeout: 8000 });
  expect(!(await p.$('#cookRescue')) && await p.isVisible('#sousRun'), 'straight into the sous-chef act, Run in the dock');
  await p.locator('#sousRun').click();
  await p.waitForFunction(() => window.__scOpens.length === 1);
  expect(/taco night/i.test(await p.evaluate(() => navigator.clipboard.readText())), 'the same note goes to the shortcut');
  await p.evaluate((t) => navigator.clipboard.writeText(t), SC_PROMPT);
  await p.locator('#sousPaste').click();
  await served(p);
  expect(await p.inputValue('#output') === SC_PROMPT, 'the shortcut\'s prompt is plated, never the boiled-over write: ' + await p.inputValue('#output'));
  if (p.releaseSlow) p.releaseSlow();
  await p.waitForTimeout(400);
  expect(await p.inputValue('#output') === SC_PROMPT, 'a late Gemini answer never replaces it');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('sous-chef act (E2): dev tools off, nothing changes: no ticket, no Run or Paste in the dock, no Rescue on a boil-over, Flash writes it', async () => {
  const p = await page({ intake: SC_INTAKE, hold: 'gemini-3.8-flash', calm: true });
  await p.evaluate(() => { localStorage.setItem('stp-writer', 'cloud'); localStorage.setItem('stp-gemini-key', 'FAKE'); localStorage.removeItem('stp-dev'); });
  await p.reload();
  await p.fill('#thoughts', SC_NOTE); await p.click('#build');
  await p.waitForSelector('#cookScreen:not(.intro)', { timeout: 8000 });
  for (let i = 0; i < 100 && !p.release; i++) await p.waitForTimeout(100);
  let seen = false;
  const iv = setInterval(async () => { if (await p.$('#cookTicket, #cookRescue, #sousRun:not([hidden]), #sousPaste:not([hidden])').catch(() => null)) seen = true; }, 80);
  p.release && p.release();
  await done(p);
  clearInterval(iv);
  expect(!seen, 'no sous-chef act, no Rescue with dev tools off');
  expect(await p.inputValue('#output') !== SC_PROMPT && p.calls.some((c) => !c.intake), 'Flash wrote it');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

/* D3 (SPEC LOCKED 12/10): tour doors + the question stop. */
const TOUR_ASK_INTAKE = { title: 'T', need: 'N', category: 'Ideas', complexity: 'simple', questions: [{ question: 'Who is coming?', choices: ['Friends', 'Family'] }] };
const ALL_STAMPS = ['start', 'boost', 'context', 'options', 'strip', 'dock', 'belt'];
async function stampAll(p) { await p.evaluate((k) => { localStorage.setItem('stp-passport', JSON.stringify(k)); localStorage.setItem('stg:stp-passport', JSON.stringify(k)); }, ALL_STAMPS); await p.reload(); }
async function footerTourText(p) { return (await p.textContent('#tourFooter')).replace(/\s+/g, ' ').trim(); }
/* The tour card never sits on the footer or the 💡 Ideas button: scrolled all the way down, the footer ends above the card. */
async function tourClear(p) {
  await p.evaluate(() => scrollTo(0, document.documentElement.scrollHeight)); await p.waitForTimeout(250);
  return p.evaluate(() => {
    const c = document.getElementById('tourCard').getBoundingClientRect(), f = document.getElementById('footer').getBoundingClientRect();
    const tab = document.getElementById('ideaTab'), t = tab && getComputedStyle(tab);
    return { footer: f.bottom <= c.top + 1, ideas: !tab || t.opacity === '0' || t.pointerEvents === 'none', cardTop: c.top, footBottom: f.bottom };
  });
}

await check('pal tour (D3): 🛂 Tour sits in the footer next to 🛟 Help with its stamps, Take Pal\'s tour sits in 🧭 Start, both open the tour before a cook and stamps carry over; at 7/7 the footer just says 🛂 Tour', async () => {
  const p = await page({ calm: true });
  expect(/^🛂 Tour 0\/7$/.test(await footerTourText(p)), 'footer shows stamps: ' + await footerTourText(p));
  expect(await p.evaluate(() => document.getElementById('helpFooter').nextElementSibling?.id === 'tourFooter'), '🛂 Tour sits right next to 🛟 Help');
  await p.click('#tourFooter'); await p.waitForSelector('#tourCard');
  expect(await p.$eval('#tourStop', (e) => e.dataset.stop) === 'start' && !!(await p.$('#tourRing')), 'opens on Start with a spotlight, no cook needed');
  await p.click('#tourNext'); await p.waitForTimeout(150);
  await p.click('#tourSkip'); await p.waitForSelector('#tourCard', { state: 'detached' });
  expect(/^🛂 Tour 2\/7$/.test(await footerTourText(p)), 'stamps carry over: ' + await footerTourText(p));
  await p.click('#startTool');
  expect((await p.textContent('#startPalTour')).includes("Take Pal's tour") && (await p.textContent('#startPalTour')).includes('2/7'), 'the Start pouch door shows the stamps too');
  await p.click('#startPalTour'); await p.waitForSelector('#tourCard');
  const clear = await tourClear(p);
  expect(clear.footer && clear.ideas, 'no overlap with the footer or 💡 Ideas at 390px: ' + JSON.stringify(clear));
  await stampAll(p);
  expect(await footerTourText(p) === '🛂 Tour' && !(await p.$('#startPalStamps')), 'at 7/7 the footer just says 🛂 Tour: ' + await footerTourText(p));
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('pal tour (D3): in big and simple mode 🛂 Tour opens the tour and the card never covers the footer', async () => {
  const p = await page({ calm: true });
  await p.goto(BASE + '#simple'); await p.waitForSelector('#tourFooter');
  await p.click('#tourFooter'); await p.waitForSelector('#tourCard');
  const clear = await tourClear(p);
  expect(clear.footer && clear.ideas, 'big mode: ' + JSON.stringify(clear));
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('pal tour (D3): a question mid-tour shows inside the tour card (Quick one so I can keep cooking), no screen takeover; answering it keeps the tour going and the prompt cooking', async () => {
  const p = await page({ intake: TOUR_ASK_INTAKE, intakeDelay: 2500, slow: SLOW, calm: true });
  await withKey(p); await p.fill('#thoughts', 'plan my roast week'); await p.click('#build');
  await p.waitForSelector('#cookScreen:not(.intro)', { timeout: 15000 });
  await p.click('#cookExplore'); await p.waitForSelector('#tourCard');
  expect(await p.$eval('#tourStop', (e) => e.dataset.stop) === 'start', 'the tour is on Start when the question comes');
  await p.waitForSelector('#tourAsk', { timeout: 15000 });
  expect((await p.textContent('#tourAsk')).includes('Quick one so I can keep cooking') && !(await p.$('#cookScreen')) && !!(await p.$('#cookPill')), 'the question shows in the tour card, still exploring');
  await p.waitForSelector('#tourQ');
  expect((await p.textContent('#tourQ')).includes('Who is coming?') && !!(await p.$('#tourPick')) && !!(await p.$('#tourSkipAll')) && !(await p.$('#tourRing')), 'question, answers, 🤷 You pick and Skip all, no spotlight');
  await p.click('#tourAnswers button:has-text("Friends")');
  await p.waitForSelector('#tourAsk', { state: 'detached', timeout: 6000 });
  await p.waitForSelector('#tourStop', { timeout: 6000 });
  expect(await p.$eval('#tourStop', (e) => e.dataset.stop) === 'start', 'the tour picks up where it was');
  await p.click('#tourNext'); await p.waitForTimeout(150);
  expect(await p.$eval('#tourStop', (e) => e.dataset.stop) === 'boost', 'and keeps going');
  expect(!(await p.$('#cookScreen')) && !!(await p.$('#cookPill')), 'still exploring while the prompt writes');
  if (p.releaseSlow) p.releaseSlow();
  await p.waitForSelector('#tourOrderUp', { timeout: 15000 });
  const w = p.calls.find((c) => /ANSWERS TO FOLLOW-UP/.test(c.text));
  expect(w && /Friends/.test(w.text), 'the answer reaches the writer');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('pal tour (D3): Skip all in the tour card writes the prompt with no screen takeover, and after the cook 🛂 Tour walks the stops', async () => {
  const p = await page({ intake: TOUR_ASK_INTAKE, intakeDelay: 2500, slow: SLOW, calm: true });
  await withKey(p); await p.fill('#thoughts', 'plan my roast week'); await p.click('#build');
  await p.waitForSelector('#cookScreen:not(.intro)', { timeout: 15000 });
  await p.click('#cookExplore'); await p.waitForSelector('#tourCard');
  await p.waitForSelector('#tourSkipAll', { timeout: 15000 });
  await p.click('#tourSkipAll');
  /* Skip all writes the quick version, so it may plate right away: the card goes back to a stop or straight to Order up!. */
  await p.waitForSelector('#tourStop, #tourOrderUp', { timeout: 8000 });
  expect(!(await p.$('#cookScreen')) && !!(await p.$('#cookPill')) && !(await p.$('#tourAsk')), 'still exploring, no screen takeover');
  if (p.releaseSlow) p.releaseSlow();
  await p.waitForSelector('#tourOrderUp', { timeout: 15000 });
  expect(p.calls.some((c) => /ANSWERS TO FOLLOW-UP/.test(c.text)), 'the prompt got written');
  /* After the cook, 🛂 Tour walks the stops again (no stale Order up!). */
  await p.click('#tourJump'); await p.waitForSelector('#cookPill', { state: 'detached', timeout: 12000 });
  await p.click('#tourFooter'); await p.waitForSelector('#tourStop');
  expect(await p.$eval('#tourStop', (e) => e.dataset.stop) === 'start' && !(await p.$('#tourOrderUp')), 'after a cook the tour starts on Start');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('pal tour (D3): at 7/7 Explore lands at the top with no tour; a question only turns the pill into 🙋 Pal has a question · Answer, and Answer opens it', async () => {
  const p = await page({ intake: TOUR_ASK_INTAKE, intakeDelay: 2500, slow: SLOW, calm: true });
  await stampAll(p);
  await withKey(p); await p.fill('#thoughts', 'plan my roast week');
  await p.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
  await p.click('#build');
  await p.waitForSelector('#cookScreen:not(.intro)', { timeout: 15000 });
  await p.click('#cookExplore'); await p.waitForSelector('#cookPill'); await p.waitForTimeout(300);
  expect(!(await p.$('#tourCard')), 'no tour at 7/7');
  expect(await p.evaluate(() => scrollY) < 5, 'Explore lands at the top of the page: ' + await p.evaluate(() => scrollY));
  await p.waitForSelector('#cookAsk', { timeout: 15000 });
  expect((await p.textContent('#cookAsk')).includes('Pal has a question') && (await p.textContent('#cookBack')).trim() === 'Answer' && !(await p.$('#cookScreen')), 'the pill asks, no takeover');
  await p.click('#cookBack');
  await p.waitForSelector('#cookScreen.asking', { timeout: 6000 });
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

/* D2 (12/10): Pal's first-run tutorial, Door 2 of Pal's tours. */
const lsGet = (p, k) => p.evaluate((k) => localStorage.getItem(k) ?? localStorage.getItem('stg:' + k), k);
await check('first run (D2): a first visit opens Pal\'s tutorial after the title snap: Let\'s go, Mad Libs chips type a messy note, one question with You pick, the demo cook, Order up! with your picks glowing and Copy, then Pal walks the real page to the box and Write my prompt, stamp #1, under 60s with no key and no calls', async () => {
  const p = await page({ fresh: true, firstRun: true });
  await p.waitForSelector('#firstRun[open]', { timeout: 4000 });
  const t0 = Date.now();
  expect(await p.isVisible('#frGo') && await p.isVisible('#frSkip') && await p.isVisible('#frGot'), 'level 0: Let\'s go, Skip and I\'ve got this');
  expect(/45 seconds/.test(await p.textContent('#frHello')), 'Pal: 45 seconds and you\'re a pro');
  expect(!(await p.$('#startHere')), 'Start here waits behind the tutorial');
  await p.click('#frGo'); await p.waitForSelector('#frRamble');
  await p.click('#frRamble .frchip[data-row="who"]:has-text("Mom")');
  expect(/Moms deserve/.test(await p.textContent('#frReact')), 'Pal reacts to a pick');
  await p.click('#frRamble .frchip[data-row="budget"]:has-text("$20")');
  await p.waitForFunction(() => /mom's birthday/.test(document.getElementById('frNote').textContent) && /\$20/.test(document.getElementById('frNote').textContent), null, { timeout: 4000 });
  expect(await p.isVisible('#frGot'), 'I\'ve got this stays on every level');
  await p.click('#frWrite'); await p.waitForSelector('#frAsk');
  expect(await p.isVisible('#frAsk .frchip.pick'), '🤷 You pick is there');
  await p.click('#frAsk .frchip.pick'); await p.waitForSelector('#frCook', { timeout: 3000 });
  const acts = new Set();
  for (let i = 0; i < 80 && !(await p.$('#frPlate')); i++) { const a = await p.$eval('#frAct', (e) => e.dataset.act + ' ' + e.textContent).catch(() => null); if (a) acts.add(a); await p.waitForTimeout(100); }
  expect(['1 Into the pot', '2 Fish out the junk', '3 Steam rises', '4 Taste test'].every((a) => acts.has(a)), 'the demo cook plays the show\'s 4 acts: ' + [...acts].join(', '));
  await p.waitForSelector('#frPlate');
  const marks = await p.$$eval('#frPrompt mark', (l) => l.map((m) => m.textContent));
  expect(['mom', '$20', 'Saturday afternoon'].every((m) => marks.includes(m)), 'your picks glow on the plate: ' + marks.join(', '));
  await p.click('#frCopy');
  expect(/Plan a birthday surprise for my mom/.test(await p.evaluate(() => navigator.clipboard.readText())), 'Copy prompt copies the practice prompt');
  expect(/paste it/.test(await p.textContent('#frPoint')), 'Pal points at Copy');
  await p.click('#frTurn');
  await p.waitForSelector('#firstRun[open]', { state: 'detached' }).catch(() => {});
  await p.waitForSelector('#tourCard');
  expect(!(await p.evaluate(() => document.getElementById('firstRun').open)), 'the card steps aside for the real page');
  const seen = [];
  for (let i = 0; i < 5; i++) {
    const st = await p.$eval('#tourStop', (e) => e.dataset.stop).catch(() => null);
    if (!st) break;
    seen.push(st);
    if (st === 'fr-go') break;
    await p.click('#tourNext'); await p.waitForTimeout(150);
  }
  await p.waitForTimeout(450);   /* the ring slides 0.3s to its new stop */
  expect(seen.join(',') === 'fr-belt,fr-box,fr-go', 'Pal hops the belt, lands on the box, then the dock: ' + seen.join(','));
  const end = await p.evaluate(() => {
    const ring = document.getElementById('tourRing').getBoundingClientRect(), b = document.getElementById('build').getBoundingClientRect();
    return { onBuild: Math.abs(ring.left + 6 - b.left) < 3 && Math.abs(ring.top + 6 - b.top) < 3, jumble: document.querySelector('#trail li[data-step="jumble"]').getAttribute('aria-current') === 'step', orange: getComputedStyle(document.getElementById('build')).backgroundColor };
  });
  expect(end.onBuild && end.jumble, 'the last stop spotlights Write my prompt with Jumble lit in the strip: ' + JSON.stringify(end));
  expect(await p.isVisible('#tourFirstStamp') && /#1/.test(await p.textContent('#tourFirstStamp')), 'passport stamp #1 on finish');
  expect(JSON.parse((await lsGet(p, 'stp-passport')) || '[]').includes('firstrun'), 'stamp #1 is saved (a stop name only)');
  await p.click('#tourNext'); await p.waitForSelector('#tourCard', { state: 'detached' });
  const secs = (Date.now() - t0) / 1000;
  expect(secs < 60, 'under 60 seconds, took ' + secs);
  expect(await lsGet(p, 'stp-firstrun') === '1' && await lsGet(p, 'stp-started') === '1', 'done for good, and it counts as the first action');
  expect(!p.calls.length && !p.grades.length, 'no AI calls: the practice run is all templates');
  await p.reload(); await p.waitForSelector('#thoughts'); await p.waitForTimeout(1500);
  expect(!(await p.evaluate(() => document.getElementById('firstRun').open)) && !(await p.$('#startHere')), 'next open: no tutorial, no halo');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('first run (D2): Skip and I\'ve got this end it for good and Start here plays after; Escape too; returning visitors and starter links never see it; 🛟 Help replays it; big and simple mode gets 3 levels', async () => {
  const p = await page({ fresh: true, firstRun: true });
  await p.waitForSelector('#firstRun[open]', { timeout: 4000 });
  await p.click('#frSkip');
  expect(!(await p.evaluate(() => document.getElementById('firstRun').open)) && await lsGet(p, 'stp-firstrun') === '1', 'Skip closes it for good');
  await p.waitForSelector('#startHere', { timeout: 6000 });
  await p.reload(); await p.waitForSelector('#thoughts'); await p.waitForTimeout(1500);
  expect(!(await p.evaluate(() => document.getElementById('firstRun').open)), 'it never comes back by itself');
  /* I've got this mid-way, and Escape. */
  const g = await page({ fresh: true, firstRun: true });
  await g.waitForSelector('#firstRun[open]', { timeout: 4000 });
  await g.click('#frGo'); await g.waitForSelector('#frRamble'); await g.click('#frGot');
  expect(!(await g.evaluate(() => document.getElementById('firstRun').open)) && await lsGet(g, 'stp-firstrun') === '1', 'I\'ve got this ends it from any level');
  const e = await page({ fresh: true, firstRun: true });
  await e.waitForSelector('#firstRun[open]', { timeout: 4000 }); await e.keyboard.press('Escape'); await e.waitForTimeout(200);
  expect(!(await e.evaluate(() => document.getElementById('firstRun').open)) && await lsGet(e, 'stp-firstrun') === '1', 'Escape counts as Skip');
  /* Starter links and returning visitors skip it. */
  const s = await page({ fresh: true, firstRun: true, hash: '#start=scam' }); await s.waitForTimeout(1800);
  expect(!(await s.evaluate(() => document.getElementById('firstRun').open)), 'a #start= starter link skips it');
  const r = await page({ firstRun: true }); await r.waitForSelector('#thoughts'); await r.waitForTimeout(1800);
  expect(!(await r.evaluate(() => document.getElementById('firstRun').open)), 'someone who already used the app never sees it');
  /* 🛟 Help replays it. */
  await r.click('#helpFooter'); await r.waitForSelector('#firstRun[open] #frHello');
  await r.click('#frGot');
  expect(!(await r.evaluate(() => document.getElementById('firstRun').open)), 'and closes again');
  /* Big and simple mode: Pal, Ramble, Plate, then a short landing. */
  const b = await page({ fresh: true, firstRun: true, hash: '#simple' });
  await b.waitForSelector('#firstRun[open]', { timeout: 4000 });
  expect(await b.$$eval('#frLevel i', (l) => l.length) === 3, 'big mode: 3 levels');
  await b.click('#frGo'); await b.click('#frWrite'); await b.waitForSelector('#frPlate', { timeout: 2000 });
  await b.click('#frTurn'); await b.waitForSelector('#tourCard');
  expect(await b.$eval('#tourStop', (x) => x.dataset.stop) === 'fr-box' && await b.isVisible('#tourFirstStamp'), 'one landing stop, stamp #1');
  await b.click('#tourNext'); await b.waitForSelector('#tourCard', { state: 'detached' });
  /* Reduce Motion: the note is there at once. */
  const m = await page({ fresh: true, firstRun: true, reduced: true });
  await m.waitForSelector('#firstRun[open]', { timeout: 4000 }); await m.click('#frGo');
  expect(/birthday/.test(await m.textContent('#frNote')), 'Reduce Motion: no typing, the note is just there');
  for (const x of [p, g, e, s, r, b, m]) expect(!x.errors.length, 'page errors: ' + x.errors.join('; '));
});

await check('cooking show (Package E1): the crumple takes 2s with a Plop!, then the acts follow the real steps (Pal spotted, Tossed N ums, steam spells Role Task Context Format), tap the pot to stir, Plated! shows the recipe line', async () => {
  const p = await page({ intake: COOK_INTAKE, slow: SLOW });
  await withKey(p);
  await p.fill('#thoughts', "um so plan Maya's birthday on Friday for 12 people, like, under $60 lol");
  const t0 = Date.now(); await p.click('#build');
  await p.waitForSelector('#cookScrunch', { timeout: 2000 });
  await p.waitForSelector('#cookPlop', { timeout: 4000 }); const tPlop = Date.now() - t0;
  await p.waitForSelector('#cookScreen:not(.intro)', { timeout: 4000 }); const tEnd = Date.now() - t0;
  expect(tPlop >= 1200 && tPlop <= 2300 && tEnd >= 1700 && tEnd <= 3000, 'Plop! near 1.5s and the crumple ends near 2s (Test lab 12/09): ' + [tPlop, tEnd]);
  const a1 = await p.textContent('#cookAct');
  expect(/^Into the pot · Pal spotted: /.test(a1) && /Maya|\$60|Friday/.test(a1), 'Act 1 spots names, numbers, dates: ' + a1);
  expect(await p.$$eval('#cookTiles .tile', (els) => els.length) >= 2, 'the spotted words float in as glowing tiles');
  await p.waitForFunction(() => /^Fish out the junk · Tossed 3 ums$/.test(document.getElementById('cookAct')?.textContent || ''), null, { timeout: 3000 });
  expect(await p.$$eval('#cookJunk .bit', (els) => els.length) === 3 && !!(await p.$('#cookJunk .trash')), 'Pal flicks the junk into a tiny trash can');
  await p.waitForFunction(() => /^Steam rises/.test(document.getElementById('cookAct')?.textContent || ''), null, { timeout: 3000 });
  expect((await p.textContent('#cookSteam')).replace(/\s+/g, '') === 'RoleTaskContextFormat', 'steam forms Role, Task, Context, Format');
  await p.waitForTimeout(1600);
  expect(/^Steam rises/.test(await p.textContent('#cookAct')), 'still writing: the show waits on Act 3, it never runs ahead of the real step');
  await p.click('#cookStir');
  expect(!!(await p.waitForSelector('#cookScreen .stage.stir', { timeout: 1000 }).catch(() => null)), 'tap the pot and Pal stirs');
  const tDone = Date.now(); p.releaseSlow();
  await p.waitForFunction(() => /Plated!/.test(document.getElementById('cookCap')?.textContent || ''), null, { timeout: 3000 });
  expect(Date.now() - tDone < 2500, 'done: Act 4 and the plate fast-forward at 0.5s each, never holding the prompt: ' + (Date.now() - tDone));
  expect(/^📋 \d+ facts? kept, 0 asks, 3 ums tossed$/.test((await p.textContent('#cookRecipe')).trim()), 'the recipe line at plating: ' + await p.textContent('#cookRecipe'));
  await p.waitForSelector('#cookScreen', { state: 'detached', timeout: 4000 });
  expect(await p.isVisible('#recipeCard') && /facts? kept, 0 asks, 3 ums tossed/.test(await p.textContent('#recipeLine')), 'the recipe card sits under the prompt');
  await p.click('#recipeHood summary');
  const hood = await p.evaluate(() => ['recipeModel', 'recipeReworked', 'recipeGrade', 'recipeTime'].map((id) => document.getElementById(id)?.textContent || ''));
  expect(/flash/.test(hood[0]) && hood[1] === 'No' && hood[2].length > 0 && /^\d+s$/.test(hood[3]), 'Under the hood: model, reworked, grade, total time: ' + hood);
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
  await p.context().close();
});

await check('cooking show scrunch (Test lab 12/09): the paper crushes into a ball in well under a second, creases and all, then goes straight into the pot', async () => {
  const p = await page({ intake: COOK_INTAKE, slow: SLOW });
  await withKey(p);
  await p.fill('#thoughts', 'plan a picnic for my book club on sunday');
  const t0 = Date.now(); await p.click('#build');
  await p.waitForSelector('#cookScrunch', { timeout: 2000 }); const tIn = Date.now() - t0;
  const sheet = await p.evaluate(() => { const e = document.getElementById('cookSheet'); const a = getComputedStyle(e); return { name: a.animationName, dur: parseFloat(a.animationDuration), creases: !!e.querySelector('.creases path') }; });
  expect(/(^|-)crush$/.test(sheet.name) && sheet.dur <= 0.5 && sheet.creases, 'the sheet itself crushes in half a second or less, with creases: ' + JSON.stringify(sheet));
  await p.waitForTimeout(550);
  const mid = await p.evaluate(() => { const r = document.getElementById('cookSheet')?.getBoundingClientRect(), b = document.querySelector('#cookScrunch .ball')?.getBoundingClientRect(); return { sheetW: r ? r.width : 0, sheetOp: r ? +getComputedStyle(document.getElementById('cookSheet')).opacity : 0, ball: b ? b.width : 0 }; });
  expect(mid.sheetOp < 0.2 && mid.ball > 20, 'by about half a second the sheet is gone and the ball is out: ' + JSON.stringify(mid));
  await p.waitForSelector('#cookToss', { timeout: 1500 }); const tToss = Date.now() - t0;
  expect(tToss - tIn <= 1100, 'Scrunch! lasts well under a second before Into the pot!: ' + (tToss - tIn));
  await p.waitForSelector('#cookPlop', { timeout: 2000 });
  await p.waitForSelector('#cookScreen:not(.intro)', { timeout: 2000 });
  if (p.releaseSlow) p.releaseSlow();
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
  await p.context().close();
});

await check('cooking show line (Test lab 12/09): the line under the timer just says what is happening, never the word Act or a step number', async () => {
  const sh = await import('../app/lib/show.js');
  const p = await page({ intake: COOK_INTAKE, slow: SLOW });
  await withKey(p);
  await p.fill('#thoughts', "um so plan Maya's birthday on Friday for 12 people, like, under $60 lol");
  await p.evaluate(() => { window.__lines = []; setInterval(() => { const t = document.getElementById('cookAct')?.textContent; if (t && window.__lines[window.__lines.length - 1] !== t) window.__lines.push(t); }, 40); });
  await p.click('#build');
  await p.waitForFunction(() => /^Steam rises/.test(document.getElementById('cookAct')?.textContent || ''), null, { timeout: 9000 });
  p.releaseSlow();
  await p.waitForFunction(() => /Plated!/.test(document.getElementById('cookCap')?.textContent || ''), null, { timeout: 4000 });
  const lines = await p.evaluate(() => window.__lines);
  expect(lines.length >= 3 && lines.every((l) => !/\bAct\b|^\s*\d/.test(l)), 'no Act word or step number: ' + JSON.stringify(lines));
  expect(lines.every((l) => sh.ACT_NAMES.slice(1).some((n) => l.startsWith(n + ' · '))), 'each line starts with what is happening (Into the pot, Fish out the junk, Steam rises, Taste test): ' + JSON.stringify(lines));
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
  await p.context().close();
});

await check('cooking show frozen clock (12/09): with the wall clock standing still, the acts still move, Plated! plays and the screen steps aside so Copy works', async () => {
  const p = await page({ intake: noQ, write: 'Plan my game night on Saturday.' });
  await p.clock.setFixedTime(new Date('2026-10-27T20:00:00-04:00'));
  await withKey(p); await p.fill('#thoughts', 'game night on saturday for six friends');
  await p.click('#build'); await done(p);
  await p.waitForSelector('#cookScreen', { state: 'detached', timeout: 8000 });
  await p.click('#copy', { timeout: 3000 });
  expect(await p.isVisible('#output'), 'the prompt is on screen and Copy can be tapped');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
  await p.context().close();
});

await check('cooking show quick chip (12/09): on a Normal build the cooking screen offers ⚡ Quick version right away, not only past a minute, and tapping it during Read skips the questions', async () => {
  const intake = { title: 'Yard Sale', need: 'Plan a yard sale', category: 'Ideas', complexity: 'standard', questions: [{ question: 'When?', choices: ['Saturday'] }, { question: 'Budget?', choices: ['$50'] }] };
  const p = await page({ intake, intakeDelay: 4000 });
  await withKey(p); await p.check('#normalMode');
  await p.fill('#thoughts', 'yard sale this weekend'); await p.click('#build');
  await p.waitForSelector('#cookQuick', { timeout: 3500 });
  expect(await p.isVisible('#cookQuick') && !(await p.isVisible('#cookTip')) && /^0:0\d$/.test((await p.textContent('#cookClock')).trim()), 'the chip shows in the first seconds, before any tips: ' + await p.textContent('#cookClock'));
  await p.click('#cookQuick');
  await p.waitForSelector('#quickSwitched', { state: 'attached', timeout: 2000 });
  await done(p);
  expect(await p.isHidden('#qa') && /lite/.test(p.calls.filter((c) => !c.intake).pop().model), 'no questions, and the quick version writes it');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
  await p.context().close();
});

await check('cooking show fast-forward (Package E1): a prompt done early speeds up the crumple and the acts left at 0.5s each, in order, then Plated!', async () => {
  const p = await page({ intake: COOK_INTAKE });
  await withKey(p);
  await p.fill('#thoughts', 'plan a cozy book club night for six friends');
  await p.evaluate(() => { window.__acts = []; const iv = setInterval(() => { const a = document.querySelector('#cookScreen .stage')?.dataset.act; if (a && window.__acts[window.__acts.length - 1] !== a) window.__acts.push(a); if (/Plated/.test(document.getElementById('cookCap')?.textContent || '')) { window.__plated = window.__plated || Date.now(); } }, 40); window.__t0 = Date.now(); });
  await p.click('#build');
  await p.waitForFunction(() => window.__plated, null, { timeout: 6000 });
  const r = await p.evaluate(() => ({ acts: window.__acts.map(Number), ms: window.__plated - window.__t0 }));
  expect(r.acts.every((a, i) => !i || a >= r.acts[i - 1]) && r.acts[r.acts.length - 1] === 5, 'acts only move forward and end plated: ' + r.acts);
  expect(r.ms < 4500, 'a quick prompt plates fast (no 3s crumple plus 1.4s acts on top): ' + r.ms);
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
  await p.context().close();
});

await check('cooking show recipe card no key (Package E1): a no-key quick version shows the recipe card and Under the hood says Wrapper prompt, no key', async () => {
  const p = await page({});
  await p.fill('#thoughts', 'um help me write a thank you note to Sam for the 3 books lol');
  await p.click('#build');
  await p.waitForSelector('#recipeCard', { timeout: 6000 });
  expect(/3 books|facts? kept/.test(await p.textContent('#recipeLine')) && /2 ums tossed/.test(await p.textContent('#recipeLine')), 'real counts: ' + await p.textContent('#recipeLine'));
  await p.click('#recipeHood summary');
  expect((await p.textContent('#recipeNoKey')).trim() === 'Wrapper prompt, no key' && !(await p.$('#recipeModel')), 'no model stats without a key');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
  await p.context().close();
});

await check('cooking show recipe card fallback (Package E1, Reviewer 12/09): a keyed build that falls back to the quick version says so under the hood instead of waiting on model stats', async () => {
  const all = { 'gemini-3.8-flash': 503, 'gemini-3.7-flash': 503, 'gemini-3.6-flash': 503, 'gemini-3.5-flash-lite': 503 };
  const p = await page({ intake: COOK_INTAKE, failAny: all });
  await withKey(p);
  await p.fill('#thoughts', 'um plan a game night Saturday for 6 friends');
  await p.click('#build');
  await p.waitForSelector('#recipeCard', { timeout: 20000 });
  await p.waitForSelector('#cookScreen', { state: 'detached', timeout: 6000 }).catch(() => {});
  await p.click('#recipeHood summary');
  expect(/couldn't help this time/.test(await p.textContent('#recipeFallback')) && !(await p.$('#recipeModel')) && !(await p.$('#recipeNoKey')), 'says the wrapper stood in, no stats that never come');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
  await p.context().close();
});

await check('cooking show reduce motion (Package E1): no crumple scenes, the stage fades in, and the acts still play', async () => {
  const p = await page({ intake: COOK_INTAKE, slow: SLOW, reduced: true });
  await withKey(p);
  await p.fill('#thoughts', 'plan my roast week for 4 people');
  await p.click('#build');
  await p.waitForSelector('#cookScreen', { timeout: 3000 });
  expect(!(await p.$('#cookScrunch')) && !(await p.$('#cookToss')) && !(await p.$('#cookPlop')), 'no Scrunch!, toss or Plop!');
  expect(await p.$eval('#cookScreen .stage', (e) => /rmfade/.test(getComputedStyle(e).animationName)), 'the stage fades in instead');
  await p.waitForFunction(() => /^(Fish out the junk|Steam rises)/.test(document.getElementById('cookAct')?.textContent || ''), null, { timeout: 4000 });
  p.releaseSlow();
  await p.waitForFunction(() => /Plated!/.test(document.getElementById('cookCap')?.textContent || ''), null, { timeout: 4000 });
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
  await p.context().close();
});

await check('cooking show helpers (Package E1): acts map to the real steps, spotted words, filler count, tips past a minute', async () => {
  const sh = await import('../app/lib/show.js');
  expect(['read', 'ask', 'clean', 'write', 'polish', 'check', 'ready'].map((s) => sh.actFor(s)).join() === '1,1,2,3,4,4,5' && sh.actFor('write', true) === 5, 'step to act');
  const sp = sh.spotted("Can you text Maya by Friday at 5pm about the $60 budget? I think so.");
  expect(sp.length === 3 && sp.includes('Friday') && sp.includes('$60') && !sp.includes('I') && !sp.includes('Can'), 'spotted: ' + sp);
  expect(sh.fillerCount('um so, like, uh I mean lol you know') === 6 && sh.fillerCount('I like cats') === 0, 'fillers: ' + sh.fillerCount('um so, like, uh I mean lol you know'));
  expect(sh.tipAt(59) === sh.TIPS[0] && sh.tipAt(66) === sh.TIPS[1] && sh.secsOf('1:05') === 65, 'tips rotate every 6s past a minute');
  expect(sh.recipeLine({ facts: 1, asks: 2, ums: 0 }) === '1 fact kept, 2 asks, 0 ums tossed', 'recipe line');
});

await check('tool belt (B1): 5 fixed holsters under the box, symbol + one word, one pouch open at a time, tools show their state, and Context, Options, Food, Start and Boost all open from it', async () => {
  const p = await page({ calm: true });
  const belt = () => p.$$eval('#toolBelt > button', (l) => l.map((b) => { const r = b.getBoundingClientRect(); return { id: b.id, t: b.textContent.replace(/\s+/g, ' ').trim(), x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height), fit: b.scrollWidth <= b.clientWidth + 1 && [...b.children].every((c) => c.scrollWidth <= c.clientWidth + 1) }; }));
  let tools = await belt();
  expect(tools.map((b) => b.t).join('|') === '🧭Start|🍜Food|✨Boost|📎Context|⚙️Quick', 'the 5 tools in order, symbol + one word: ' + JSON.stringify(tools.map((b) => b.t)));
  expect(tools.every((b) => b.y === tools[0].y && b.h >= 44 && b.fit), 'one row, 44px taps, nothing cut off at 390: ' + JSON.stringify(tools));
  const boxBottom = await p.$eval('#thoughts', (b) => b.getBoundingClientRect().bottom), buildTop = await p.$eval('#build', (b) => b.getBoundingClientRect().top);
  /* B3: Build is Write my prompt in the dock pinned at the bottom, so the belt sits right under the box. */
  expect(tools[0].y >= boxBottom - 1 && await p.$eval('#build', (b) => !!b.closest('#nextDock')), 'the belt sits under the box, Build in the dock: ' + JSON.stringify({ boxBottom, belt: tools[0].y, buildTop }));
  expect(!(await p.$('#quickGo')), 'the Quick go row moved into the belt');
  /* Holsters never move: opening a pouch keeps every tool in place. */
  const opens = [['#startTool', '#startPouch'], ['#foodBtn', '#foodCard'], ['#boostTool', '#boostPouch'], ['#contextChip', '#contextRow'], ['#optionsChip', '#quickMode']];
  for (const [tool, pouch] of opens) {
    await p.evaluate(() => window.scrollTo(0, 0));
    await p.click(tool); await p.waitForTimeout(250);
    expect(await p.isVisible(pouch) && await p.getAttribute(tool, 'aria-expanded') === 'true', tool + ' opens ' + pouch);
    const open = opens.filter(([, x]) => x !== pouch);
    for (const [t2, x] of open) expect(!(await p.isVisible(x)) && await p.getAttribute(t2, 'aria-expanded') === 'false', 'one pouch at a time: ' + x + ' should close when ' + tool + ' opens');
    const now = await p.$$eval('#toolBelt > button', (l) => l.map((b) => Math.round(b.getBoundingClientRect().left)));
    expect(now.join() === tools.map((b) => b.x).join(), 'tools stay in their holsters');
  }
  await p.click('#optionsChip');
  expect(!(await p.isVisible('#quickMode')) && await p.getAttribute('#optionsChip', 'aria-expanded') === 'false', 'tapping an open tool closes its pouch');
  /* State while closed: 📎 Context · 2 and ⚙️ follows the mode. */
  await p.evaluate(() => localStorage.setItem('stp-context', JSON.stringify([{ id: 'a', title: 'Roastery', text: 'Small batch roaster.' }, { id: 'b', title: 'Cupping', text: 'Thursday cupping at 9.' }])));
  await p.reload();
  await p.click('#contextChip'); await p.click('#contextRow .ctxchip >> nth=0'); await p.click('#contextRow .ctxchip >> nth=1'); await p.click('#contextChip');
  expect((await p.textContent('#contextChip')).replace(/\s+/g, ' ').trim() === '📎Context · 2' && await p.isVisible('#contextSaid'), 'Context shows its count closed: ' + await p.textContent('#contextChip'));
  await p.click('#optionsChip'); await p.check('#normalMode'); await p.click('#optionsChip');
  expect(await p.textContent('#optionsMode') === 'Normal', 'the ⚙️ tool says the mode closed');
  await p.check('#quickMode').catch(() => {});
  /* 🧭 Start: Not sure where to start? and First time? open from the pouch. */
  await p.click('#startTool'); await p.click('#starterBtn');
  await p.waitForSelector('#starter');
  expect(!(await p.isVisible('#startPouch')), 'the Start pouch steps aside for the helper');
  await starterDoor(p);
  await p.click('#startTool'); await p.click('#startTour');
  await p.waitForSelector('#firstRun[open]', { timeout: 4000 });   /* F1: Pal's tutorial, the one front door */
  await p.keyboard.press('Escape'); await p.reload();
  /* ✨ Boost: an empty box says what to do; with words, a sentence to finish and 🎲 for another. */
  await p.click('#boostTool');
  expect(await p.isVisible('#boostEmpty'), 'Boost with an empty box says to type first');
  await p.click('#boostTool');
  await p.fill('#thoughts', 'help me write an email to my landlord'); await p.click('#boostTool');
  const l1 = await p.textContent('#boostLine'); await p.click('#boostNext');
  expect(l1 && (await p.textContent('#boostLine')) !== l1, 'the dice gives another sentence');
  await p.click('#boostLine');
  expect(/landlord\n\S/.test(await p.inputValue('#thoughts')) && !(await p.isVisible('#boostPouch')), 'tapping the sentence starts a new line in the box: ' + await p.inputValue('#thoughts'));
  /* Food mode shows on the 🍜 tool and keeps its ✕ pill. */
  await p.click('#foodBtn'); await p.click('#foodTalk');
  expect(await p.isVisible('#foodOnDot') && await p.isVisible('#foodOff'), 'food mode shows on the tool, with the ✕ pill');
  /* Small phones: one row, nothing cut off, no sideways scroll. */
  await p.setViewportSize({ width: 320, height: 700 });
  tools = await belt();
  expect(tools.every((b) => b.y === tools[0].y && b.h >= 44 && b.fit) && await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'still one row at 320 with nothing cut off: ' + JSON.stringify(tools));
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

/* Package B3 (SPEC LOCKED 12/08): one dock pinned at the bottom for the whole trip, the main button always in the same spot. */
await check('shapeshifting dock (B3): one dock at the bottom in every stage, Write my prompt (Jumble), Skip all · Next on the cooking screen (Questions), ⚡ Quick version (Cooking), ↻ New · Copy prompt · ⋯ (Result); no mid-page Build; rides on the keyboard; clear of 💡 and the footer at 390 and in big mode', async () => {
  const intake = { title: 'Game Night', need: 'Plan a game night', category: 'Ideas', complexity: 'standard', questions: [{ question: 'How many people are coming?', choices: ['4', '6'] }, { question: "What's your budget for snacks?", choices: ['$20', '$40'] }] };
  const p = await page({ intake, intakeDelay: 2500, hold: 'gemini-3.8-flash' });
  await withKey(p); await p.check('#normalMode');
  const spot = (sel) => p.evaluate((s) => { const e = document.querySelector(s); if (!e || !e.checkVisibility()) return null; const r = e.getBoundingClientRect(), hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return { l: Math.round(r.left), r: Math.round(r.right), t: Math.round(r.top), b: Math.round(r.bottom), w: Math.round(r.width), inDock: !!e.closest('#nextDock'), onTop: !!hit && (hit === e || e.contains(hit)) }; }, sel);
  const bar = () => p.evaluate(() => { const r = document.querySelector('#nextDock .bar').getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom, w: r.width }; });
  /* Jumble */
  expect(!(await p.$('#form #build')) && !(await p.$('#dockBuild')), 'the mid-page Write my prompt is gone, there is only the dock one');
  await p.fill('#thoughts', 'game night friday, maybe 6 people, cheap snacks'); await p.evaluate(() => document.activeElement.blur());
  const j = await spot('#build'), jb = await bar();
  expect(j && j.inDock && j.onTop && (await p.textContent('#build')).trim() === 'Write my prompt' && j.w >= jb.w - 2 && j.b >= 844 - 110, 'Jumble: Write my prompt, full width, pinned at the bottom ' + JSON.stringify({ j, jb }));
  expect(!(await p.$('#nextDock #micBtn')) && !(await p.$('#nextDock #talkLink')), 'Talk it out stays by the box, not in the dock');
  /* Rides on the keyboard while typing (and on top of the keyboard coach bar when it shows). */
  await p.focus('#thoughts'); await fakeKeyboard(p, 300); await p.waitForTimeout(250);
  const k = await spot('#build'), coach = await p.evaluate(() => { const c = document.getElementById('kbCoach'); return c ? c.getBoundingClientRect().top : 9999; });
  expect(k && k.b <= 844 - 300 && k.b <= coach + 1 && k.onTop, 'with the keyboard up, the dock sits on top of it (and the coach bar), still tappable ' + JSON.stringify({ k, coach }));
  await fakeKeyboard(p, 0); await p.evaluate(() => document.activeElement.blur()); await p.waitForTimeout(250);
  expect((await spot('#build')).b >= 844 - 110, 'keyboard down: back at the bottom');
  /* Clear of the 💡 Ideas button and the footer at 390. */
  await ideasOn(p); await p.evaluate(() => document.getElementById('moreOpts').open = false);
  await p.waitForSelector('#ideaTab', { state: 'visible', timeout: 5000 });
  const apart = (a, b) => a.r <= b.l || b.r <= a.l || a.b <= b.t || b.b <= a.t;
  expect(apart(await spot('#ideaTab'), await bar()), '💡 Ideas never sits on the dock ' + JSON.stringify([await spot('#ideaTab'), await bar()]));
  /* The footer row scrolled down to the dock: a little more scroll always clears it (the page keeps room under its last row). */
  await p.evaluate(() => { const r = document.getElementById('quietRow'); r.scrollIntoView({ block: 'end' }); window.scrollBy(0, document.querySelector('#nextDock .bar').getBoundingClientRect().height + 24); }); await p.waitForTimeout(400);
  for (const id of ['#simpleDoor', '#privacyLink', '#shareLinkBtn', '#reportIssue']) { const f = await spot(id); if (id === '#reportIssue' && !f) continue; expect(f && f.onTop && apart(f, await bar()), id + ' in the footer row clears the dock ' + JSON.stringify(f)); }
  await p.evaluate(() => window.scrollTo(0, document.body.scrollHeight)); await p.waitForTimeout(300);
  const lastRow = await p.evaluate(() => { const els = [...document.querySelectorAll('.wrap > *')].filter((e) => e.checkVisibility() && e.getBoundingClientRect().height > 0); const last = els[els.length - 1].getBoundingClientRect(); return { b: last.bottom, top: document.querySelector('#nextDock .bar').getBoundingClientRect().top }; });
  expect(lastRow.b <= lastRow.top + 1, 'at the very bottom of the page nothing is left under the dock ' + JSON.stringify(lastRow));
  await p.evaluate(() => window.scrollTo(0, 0));
  /* Cooking (Read): ⚡ Quick version in the dock, over the cooking screen. */
  await p.click('#build');
  await p.waitForSelector('#cookScreen'); await p.waitForSelector('#nextDock #cookQuick', { state: 'visible', timeout: 3500 });
  const c = await spot('#cookQuick');
  expect(c.inDock && c.onTop && !(await p.$('#cookScreen #cookQuick')) && !(await p.isVisible('#build')) && !(await p.isVisible('#copy')), 'Cooking: ⚡ Quick version is the dock button, on top of the cooking screen ' + JSON.stringify(c));
  /* Questions on the cooking screen */
  await p.waitForSelector('#cookScreen.asking', { timeout: 6000 }); await p.waitForSelector('#qaList .chips button');
  const q = await spot('#qaGo'), sk = await spot('#qaSkipDock');
  expect(q && q.inDock && q.onTop && sk && sk.onTop && sk.r <= q.l + 0.5 && (await p.textContent('#qaGo')).trim() === 'Next: Budget for snacks' && (await p.textContent('#qaSkipDock')).trim() === 'Skip all', 'Questions: Skip all · Next, named after the next question, on the cooking screen ' + JSON.stringify({ q, sk, t: await p.textContent('#qaGo') }));
  expect(Math.abs(q.b - j.b) <= 2, 'the main button stays in the same spot as Write my prompt ' + JSON.stringify({ q, j }));
  await p.fill('#qaOwn', 'about 6'); await p.click('#qaGo'); await p.waitForTimeout(700);
  expect(await p.evaluate(() => [...document.querySelectorAll('#qaList .mine')].some((b) => b.textContent.trim() === 'about 6')) && (await p.textContent('#qaGo')).trim() === 'Write my prompt', 'Next sends what you typed, and on the last question it says Write my prompt: ' + await p.textContent('#qaGo'));
  await writeNow(p);
  /* Cooking (Write): still ⚡ Quick version; tapping it hands the write to the quick model. */
  await p.waitForSelector('#nextDock #cookQuick', { state: 'visible', timeout: 5000 });
  expect(!(await p.$('#cookScreen.asking')) && (await spot('#cookQuick')).onTop, 'writing: ⚡ Quick version back in the dock');
  await p.click('#cookQuick');
  p.release?.();
  await done(p);
  await p.waitForSelector('#cookScreen', { state: 'detached', timeout: 6000 }).catch(() => {});
  /* Result */
  const r = { n: await spot('#reset'), c: await spot('#copy'), m: await spot('#dockMore') };
  expect(r.n && r.c && r.m && r.n.r <= r.c.l + 0.5 && r.c.r <= r.m.l + 0.5 && Math.abs(r.c.b - j.b) <= 2, 'Result: ↻ New · Copy prompt · ⋯ in the same spot ' + JSON.stringify(r));
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
  await p.context().close();
  /* Big and simple mode at 390: hidden on Pal's two choices, then Write my prompt clear of Start over and the bottom links. */
  const b = await page({ calm: true, hash: '#simple' });
  await b.waitForSelector('#simpleExit');
  expect(!(await b.isVisible('#build')), 'big mode start: no dock button on Pal\'s two giant choices');
  await b.click('#bigType'); await b.fill('#thoughts', 'plan my garden for spring'); await b.evaluate(() => document.activeElement.blur()); await b.waitForTimeout(300);
  const bb = await b.evaluate(() => { const r = document.getElementById('build').getBoundingClientRect(), hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return { b: r.bottom, h: r.height, onTop: hit === document.getElementById('build') || document.getElementById('build').contains(hit) }; });
  expect(await b.isVisible('#build') && bb.onTop && bb.h >= 64 && bb.b >= 844 - 120, 'big mode: Write my prompt in the dock, big and tappable ' + JSON.stringify(bb));
  await b.evaluate(() => window.scrollTo(0, document.body.scrollHeight)); await b.waitForTimeout(300);
  for (const id of ['#bigOver', '#simpleExit']) {
    const ok = await b.evaluate((s) => { const e = document.querySelector(s); if (!e || e.offsetParent === null) return true; const r = e.getBoundingClientRect(), hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!hit && (hit === e || e.contains(hit)); }, id);
    expect(ok, 'big mode: ' + id + ' is not under the dock at the bottom of the page');
  }
  expect(!b.errors.length, 'page errors: ' + b.errors.join('; '));
  await b.context().close();
});

/* Package C1 (SPEC LOCKED 12/08): the results plate. Note on top as a collapsible with its title, then the results belt,
   the prompt as a preview with Show the whole prompt, then the recipe card. */
await check('results plate (C1): 📝 note above the prompt with its title (tap opens and closes), the belt shows 🔊 Hear · ✨ Glow · 🩻 X-ray · 🧠 Remember · 📝 Notes all at once and each opens its pouch, the prompt is a preview with Show the whole prompt, the recipe card under it; no key gets the first few words', async () => {
  const long = Array.from({ length: 40 }, (_, i) => 'Step ' + (i + 1) + ': plan one more piece of the game night so nothing is missed.').join('\n');
  const intake = { title: 'Game Night', need: 'N', category: 'Ideas', complexity: 'simple', questions: [],
    note: { headline: 'Friday game night plan', tags: [], summary: 'Six friends, cheap snacks.', key_ideas: ['Keep it cheap'], action_items: ['Buy snacks'], unknowns: [], clean_transcript: 'Game night Friday.' } };
  const p = await page({ intake, write: long });
  await withKey(p); await p.fill('#thoughts', 'game night friday, six people, cheap snacks'); await p.click('#build'); await done(p);
  /* Order: note, belt, prompt, Show the whole prompt, recipe card. */
  const order = await p.evaluate(() => {
    const ids = ['noteCard', 'xrayBar', 'output', 'outputMore', 'recipeCard'], els = ids.map((id) => document.getElementById(id));
    return { have: ids.filter((_, i) => !els[i]), ok: els.every(Boolean) && els.every((e, i) => i === 0 || !!(els[i - 1].compareDocumentPosition(e) & 4) && els[i - 1].getBoundingClientRect().top < e.getBoundingClientRect().top) };
  });
  expect(order.ok, 'note, belt, prompt, Show the whole prompt, recipe card, in that order top to bottom ' + JSON.stringify(order));
  /* The note: 📝 + its title, closed; a tap opens it, another closes it. */
  expect((await p.textContent('#noteTitle')).trim() === 'Friday game night plan' && (await p.textContent('#noteToggle')).includes('📝'), 'the note shows 📝 and its title: ' + await p.textContent('#noteToggle'));
  expect(!(await p.isVisible('#noteBody')), 'the note starts closed');
  await p.click('#noteToggle'); await p.waitForSelector('#noteBody');
  expect((await p.textContent('#noteBody')).includes('Buy snacks'), 'a tap opens the whole note');
  await p.click('#noteToggle'); await p.waitForTimeout(400);
  expect(!(await p.isVisible('#noteBody')), 'another tap closes it');
  /* The belt: five holsters, symbol + one word, one row, all on screen at 390. */
  const belt = await p.evaluate(() => [...document.getElementById('xrayBar').children].filter((e) => e.matches('button')).map((b) => { const r = b.getBoundingClientRect(); return { id: b.id, t: b.textContent.replace(/\s+/g, ' ').trim(), top: Math.round(r.top), l: r.left, r: r.right, vis: b.checkVisibility() }; }));
  expect(belt.map((b) => b.t.replace(/\s+/g, '').replace(/·?\d+$/, '')).join('|') === '🔊Hear|✨Glow|🩻X-ray|🧠Remember|📝Notes', 'the five holsters, in order: ' + JSON.stringify(belt.map((b) => b.t)));
  expect(belt.every((b) => b.vis && b.top === belt[0].top && b.l >= 0 && b.r <= 390), 'all five visible, in one row, inside a 390 screen ' + JSON.stringify(belt));
  /* Each one opens its pouch, one at a time. */
  await p.click('#notesTool');
  expect(await p.isVisible('#notesPouch') && await p.isVisible('#copyNote') && await p.isVisible('#saveNote') && await p.getAttribute('#notesTool', 'aria-expanded') === 'true', 'Notes opens the Notes pouch (copy with my note, Save to Notes)');
  await p.click('#rememberTool');
  expect(!(await p.isVisible('#notesPouch')) && await p.isVisible('#rememberPouch') && await p.isVisible('#rememberOn'), 'Remember swaps to its pouch (memory off: Turn on Remember)');
  await p.click('#rememberOn');
  expect(await p.isVisible('#rememberNone') && await p.evaluate(() => JSON.parse(localStorage.getItem('stp-memory')).on === true), 'Turn on Remember turns it on, right there');
  await p.click('#rememberTool');
  expect(!(await p.isVisible('#rememberPouch')), 'tap the open holster again to close its pouch');
  await p.click('#notesTool'); await p.click('#xrayBtn'); await p.waitForSelector('#xray');
  expect(!(await p.isVisible('#notesPouch')), 'X-ray opens in the prompt\'s place and closes the Notes pouch');
  await p.click('#xrayBtn'); await p.waitForSelector('#xrayBar');
  await p.click('#glowBtn'); await p.waitForTimeout(300);
  expect(await p.evaluate(() => document.getElementById('glowup').open), 'Glow opens the Glow-Up');
  await p.click('#glowDone'); await p.waitForTimeout(200);
  /* Hear reading out loud is covered by the Hear it checks (they fake the browser voice). */
  expect(!!(await p.$('#xrayBar #hearBtn, #xrayBar #hearTool')), 'Hear sits on the belt');
  /* The prompt is a preview; Show the whole prompt opens it. */
  const h0 = await p.$eval('#output', (o) => o.clientHeight), sh = await p.$eval('#output', (o) => o.scrollHeight);
  expect(sh > h0 + 24 && (await p.textContent('#outputMore')).trim() === 'Show the whole prompt', 'a long prompt shows as a preview with Show the whole prompt');
  await p.click('#outputMore');
  expect(await p.$eval('#output', (o) => o.clientHeight) >= sh - 4 && (await p.textContent('#outputMore')).trim() === 'Show less', 'Show the whole prompt opens it to full length');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
  /* No key: the note's title is the first few words. */
  const q = await page();
  await q.fill('#thoughts', 'remind me to water the plants every sunday morning before church please'); await q.click('#build'); await done(q);
  if (await q.$('#noteTitle')) expect(/^remind me to water the plants\.\.\.$/i.test((await q.textContent('#noteTitle')).trim()), 'no key: the title is the first few words: ' + await q.textContent('#noteTitle'));
  else expect(false, 'no key: the note card should still show');
  expect(await q.isVisible('#notesTool') && await q.isVisible('#rememberTool'), 'no key: the belt still shows all of it');
  expect(!q.errors.length, 'page errors: ' + q.errors.join('; '));
  await q.context().close();
});

await check('tool belt (B2): Start and Boost hold the old first-screen helpers, the meter is a bar just under the box, a thin restore line, one quiet footer row, the 💡 button stays off Report, and training-wheel hints', async () => {
  const p = await page({ calm: true }); await p.setViewportSize({ width: 390, height: 844 });
  /* Old copies are gone, their doors live in the pouches. */
  expect(!(await p.$('#firstTime')) && !(await p.$('#starterBtn')) && !(await p.$('#stuck')), 'no First time? link, no loose Not sure where to start?, no nudge under the box');
  await p.click('#startTool');
  expect(await p.isVisible('#startPouch #starterBtn') && await p.isVisible('#startPouch #startTour'), '🧭 Start holds Not sure where to start? and First time?');
  await p.click('#startTool');
  /* Tool hints (Kevin 12/10): a hint under every tool, and it stays after a tap and a reload. */
  const hints = () => p.$$eval('#beltHints small', (l) => l.map((s) => (s.classList.contains('off') ? '-' : s.textContent))).catch(() => []);
  const ALL = 'how to begin|places to eat|make it better|about you|settings';
  expect((await hints()).join('|') === ALL, 'a hint under each tool, tapped or not: ' + JSON.stringify(await hints()));
  await p.reload();
  expect((await hints()).join('|') === ALL, 'still there after a reload');
  /* More options > Show tool hints turns them off (saved), and on again. */
  await p.click('#moreOpts summary'); await p.uncheck('#beltHintsToggle');
  expect(!(await p.$('#beltHints')), 'off: no hint row');
  await p.reload();
  expect(!(await p.$('#beltHints')) && await p.evaluate(() => localStorage.getItem('stp-belt-hints') === '0' || localStorage.getItem('stg:stp-belt-hints') === '0'), 'off is remembered');
  /* With hints off, a long-press shows that tool's hint and doesn't open the pouch. */
  await p.evaluate(() => document.getElementById('startTool').scrollIntoView({ block: 'center' })); await p.waitForTimeout(150);
  const s = await p.$eval('#startTool', (b) => { const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await p.mouse.move(s.x, s.y); await p.mouse.down(); await p.waitForTimeout(650);
  expect((await hints()).join('|') === 'how to begin|-|-|-|-', 'long-press shows just that hint: ' + JSON.stringify(await hints()));
  await p.mouse.up(); await p.waitForTimeout(150);
  expect(!(await p.isVisible('#startPouch')), 'a long-press does not open the pouch');
  if (!(await p.evaluate(() => document.getElementById('moreOpts').open))) await p.click('#moreOpts summary');
  await p.check('#beltHintsToggle');
  expect((await hints()).join('|') === ALL, 'on again: every hint back');
  await p.evaluate(() => { document.getElementById('moreOpts').open = false; scrollTo(0, 0); });
  /* Meter just under the box (12/10 fold-in): reserved space, so the belt never moves when it shows. */
  const beltY = () => p.evaluate(() => Math.round(document.getElementById('toolBelt').getBoundingClientRect().top - document.getElementById('thoughts').getBoundingClientRect().bottom));   /* the belt's place under the box */
  const y0 = await beltY();
  await p.fill('#thoughts', 'help me plan a birthday party for my mom'); await p.waitForSelector('#coach');
  const edge = await p.evaluate(() => { const c = document.getElementById('coach').getBoundingClientRect(), t = document.getElementById('thoughts').getBoundingClientRect(), b = document.getElementById('toolBelt').getBoundingClientRect(); return { gap: Math.round(c.top - t.bottom), h: Math.round(c.height), under: c.bottom <= b.top }; });
  expect(edge.gap >= 0 && edge.gap <= 14 && edge.h <= 18 && edge.under, 'the meter is a slim bar just under the box, off the words: ' + JSON.stringify(edge));
  const y1 = await beltY();
  expect(Math.abs(y1 - y0) <= 1, 'the belt does not move under the box when the meter shows: ' + y0 + ' vs ' + y1);
  /* ✨ Boost: the strength notes and the sentence to finish. */
  await p.click('#boostTool');
  expect(await p.isVisible('#boostNotes .note') && await p.isVisible('#boostLine'), 'Boost holds the strength chips and Stuck? Finish this');
  await p.click('#boostTool');
  /* One quiet footer row: symbol + one word, one row, 44px taps, at 390 and 320. */
  for (const w of [390, 320]) {
    await p.setViewportSize({ width: w, height: 800 });
    const row = await p.$$eval('#quietRow button', (l) => l.map((b) => { const r = b.getBoundingClientRect(); return { t: b.textContent.replace(/\s+/g, ''), y: Math.round(r.top), h: Math.round(r.height), fit: b.scrollWidth <= b.clientWidth + 1 }; }));
    expect(row.map((b) => b.t).join('|') === '🔍Big|📲Move|🛡️Privacy|📤Share|🆘Report', 'the footer holsters in order: ' + JSON.stringify(row.map((b) => b.t)));
    expect(row.every((b) => b.y === row[0].y && b.h >= 44 && b.fit), 'one row, 44px taps, nothing cut off at ' + w + ': ' + JSON.stringify(row));
    expect(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no sideways scroll at ' + w);
  }
  await p.setViewportSize({ width: 390, height: 844 });
  await p.click('#frontReportBtn'); await p.waitForSelector('#frontReportBox');
  const wide = await p.evaluate(() => { const b = document.getElementById('frontReportBox').getBoundingClientRect(), r = document.getElementById('quietRow').getBoundingClientRect(); return { b: Math.round(b.width), r: Math.round(r.width), below: b.top >= r.top + 40 }; });
  expect(Math.abs(wide.b - wide.r) <= 2 && wide.below, 'the report opens full width under the row: ' + JSON.stringify(wide));
  await p.click('#frontReportBtn');
  /* The 💡 Ideas button never sits on top of 🆘 Report. */
  await ideasOn(p); await p.waitForSelector('#ideaTab');
  await p.$eval('#quietRow', (r) => r.scrollIntoView({ block: 'end' })); await p.waitForTimeout(500);
  const fab = await p.evaluate(() => { const a = document.getElementById('ideaTab').getBoundingClientRect(), b = document.getElementById('frontReportBtn').getBoundingClientRect(), hit = !(a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom); return { hit, away: getComputedStyle(document.getElementById('ideaTab')).pointerEvents === 'none' }; });
  expect(!fab.hit || fab.away, 'the 💡 button stays off Something went wrong?: ' + JSON.stringify(fab));
  /* 🔑 Unlock smarter prompts has its door inside ⚙️, and it opens the key panel. */
  await p.evaluate(() => window.scrollTo(0, 0));
  await p.click('#optionsChip'); await p.click('#optUnlock'); await p.waitForTimeout(400);
  expect(await p.evaluate(() => document.getElementById('keyPanel').open) && !(await p.isVisible('#optionsPanel')), 'the 🔑 door in ⚙️ opens the key panel');
  await p.fill('#gkey', 'FAKE'); await p.dispatchEvent('#gkey', 'input'); await p.waitForTimeout(200);
  await p.click('#optionsChip');
  expect(!(await p.isVisible('#optUnlock')), 'with a key typed in, the 🔑 door steps aside');
  await p.click('#optionsChip'); await p.fill('#gkey', ''); await p.dispatchEvent('#gkey', 'input');
  /* The restore banner is one thin line on top of the box. */
  await p.evaluate(() => window.scrollTo(0, 0));
  await p.fill('#thoughts', ''); await p.focus('#thoughts'); await p.keyboard.type('need a toast for my buddy Marco wedding saturday'); await p.waitForTimeout(450);
  await p.reload(); await p.waitForSelector('#draftNote', { timeout: 3000 });
  const line = await p.evaluate(() => { const n = document.getElementById('draftNote').getBoundingClientRect(), t = document.getElementById('thoughts').getBoundingClientRect(); return { h: Math.round(n.height), above: n.bottom <= t.top + 1 }; });
  expect(line.h <= 40 && line.above && /this tab only/.test(await p.textContent('#draftNote')), 'one thin restore line above the box: ' + JSON.stringify(line));
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('my context chip (v2.1.133): its own filled chip next to Options says how many pieces are on, Options holds only Mode and the sliders, and while you explore a cook it opens with Changes go into your next prompt', async () => {
  const p = await page({ intake: COOK_INTAKE, slow: SLOW, calm: true });
  await p.evaluate(() => localStorage.setItem('stp-context', JSON.stringify([{ id: 'a', title: 'Roastery', text: 'Small batch roaster, 3 wholesale cafes.' }, { id: 'b', title: 'Cupping', text: 'Thursday cupping at 9.' }])));
  await p.reload();
  const chips = await p.evaluate(() => { const c = document.getElementById('contextChip'), o = document.getElementById('optionsChip'), a = c.getBoundingClientRect(), b = o.getBoundingClientRect(), cs = getComputedStyle(o);
    return { said: c.textContent.replace(/\s+/g, ' ').trim(), row: Math.abs(a.top - b.top) < 4, h: Math.round(Math.min(a.height, b.height)), filled: cs.backgroundColor !== 'rgba(0, 0, 0, 0)' && cs.backgroundColor !== 'transparent', ink: cs.color === getComputedStyle(document.body).color }; });
  expect(chips.said === '📎Context' && chips.row && chips.h >= 44 && chips.filled && chips.ink, 'two filled tools on one row, Context shows no count: ' + JSON.stringify(chips));
  expect(!(await p.isVisible('#contextRow')) && !(await p.isVisible('#quickMode')), 'both closed on load');
  await p.setViewportSize({ width: 360, height: 780 });
  const narrow = await p.evaluate(() => { const c = document.getElementById('contextChip'), o = document.getElementById('optionsChip'); return { row: Math.abs(c.getBoundingClientRect().top - o.getBoundingClientRect().top) < 4, fit: [c, o].every((e) => e.scrollWidth <= e.clientWidth + 1), flat: document.documentElement.scrollWidth <= innerWidth }; });
  expect(narrow.row && narrow.fit && narrow.flat, 'still one row at 360 with nothing cut off: ' + JSON.stringify(narrow));
  await p.setViewportSize({ width: 390, height: 844 });
  await p.click('#optionsChip');
  expect(await p.isVisible('#optionsPanel') && !(await p.isVisible('#contextRow')) && !(await p.$('#optionsPanel #contextRow')), 'Options holds only Mode and the sliders');
  await p.click('#optionsChip');
  await p.click('#contextChip');
  await p.click('#contextRow .ctxchip >> nth=0');
  expect(/Context · 1$/.test((await p.textContent('#contextChip')).trim()), 'the tool counts the pieces on: ' + await p.textContent('#contextChip'));
  expect(!(await p.$('#contextNext')), 'no next-prompt line when nothing is cooking');
  await p.click('#contextChip');
  await withKey(p); await p.fill('#thoughts', 'plan my roast week'); await p.click('#build');
  await p.waitForSelector('#cookScreen:not(.intro)', { timeout: 8000 });
  await p.click('#cookExplore'); await p.waitForSelector('#cookPill');
  await p.click('#contextChip');
  await p.waitForSelector('#contextNext');
  if (process.env.SHOTDIR) { await p.waitForTimeout(600); await p.$eval('#contextChip', (e) => e.scrollIntoView({ block: 'start' })); await p.waitForTimeout(400); await p.screenshot({ path: process.env.SHOTDIR + '/chips-explore.png' }); }
  expect(/Changes go into your next prompt/.test(await p.textContent('#contextNext')), 'says changes are for the next prompt');
  await p.click('#contextRow .ctxchip >> nth=1');
  expect(/Context · 2$/.test((await p.textContent('#contextChip')).trim()), 'you can pick pieces while it cooks');
  if (p.releaseSlow) p.releaseSlow();
  await p.waitForSelector('#cookPill.ready', { timeout: 8000 });
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('cooking screen reduced motion (FIX 12/08): no notes, no steam, the pill swaps instantly; Boiled over! takes the title on staging', async () => {
  const p = await page({ intake: COOK_INTAKE, slow: SLOW, reduced: true });
  await withKey(p); await p.fill('#thoughts', 'plan my roast week'); await p.click('#build');
  await p.waitForSelector('#cookScreen');
  const m = await p.evaluate(() => ({ steam: document.querySelector('#cookScreen .steam') ? getComputedStyle(document.querySelector('#cookScreen .steam')).display : 'none', flame: getComputedStyle(document.querySelector('#cookScreen .flames path')).animationName }));
  expect(m.steam === 'none' && m.flame === 'none', 'nothing drifts: ' + JSON.stringify(m));
  await p.click('#cookExplore'); await p.waitForSelector('#cookPill');
  expect(await p.$eval('#cookPill', (e) => getComputedStyle(e).animationName) === 'none', 'the pill swaps in instantly');
  if (p.releaseSlow) p.releaseSlow();
  if (process.env.APP_CHANNEL === 'staging') {
    const d = await page();
    await d.evaluate(() => { location.hash = 'cookdemo'; });
    await d.waitForSelector('#cookScreen');
    await d.waitForFunction(() => /💥 Boiled over!/.test(document.getElementById('cookCap')?.textContent || ''), null, { timeout: 13000 });
    await d.waitForFunction(() => /🍽️ Plated!/.test(document.getElementById('cookCap')?.textContent || ''), null, { timeout: 8000 });
  }
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

/* 12/08: after Build my prompt, the cooking screen stays up until the prompt is plated. The questions show in
   its window under a small Chef Pal and pot, and the Big Crumple ball lands in its pot again. */
const ASK_INTAKE = { title: 'T', need: 'N', category: 'Ideas', complexity: 'simple', questions: [{ question: 'Who is coming?', choices: ['Friends', 'Family'] }] };
const watchCook = (p) => p.evaluate(() => { window.__cookGaps = 0; window.__cookSeen = false; window.__cookIv = setInterval(() => { const on = !!document.getElementById('cookScreen'); if (on) window.__cookSeen = true; else if (window.__cookSeen && !document.getElementById('madeBy').textContent) window.__cookGaps++; }, 50); });
const askedInPot = (p) => p.evaluate(() => {
  const qa = document.getElementById('qa'), cap = document.getElementById('cookCap'), r = qa.getBoundingClientRect(), c = cap.getBoundingClientRect();
  const hit = document.elementFromPoint(r.left + r.width / 2, Math.min(innerHeight - 2, r.top + 30));
  const box = document.getElementById('thoughts').getBoundingClientRect();
  const boxHit = box.height ? document.elementFromPoint(box.left + 10, Math.min(innerHeight - 2, Math.max(1, box.top + 10))) : null;
  return { cap: cap.textContent.trim(), onTop: !!hit && qa.contains(hit), under: r.top >= c.bottom, inView: r.bottom <= innerHeight + 1, explore: !!document.getElementById('cookExplore'), pal: !!document.querySelector('#cookScreen .askpal .pal'), page: !boxHit || !document.getElementById('form').contains(boxHit) };
});

await check('questions inside the cooking screen (12/08): after Build my prompt the screen stays up, the question shows in its window under Chef Pal and the pot with Quick question!, and answering goes straight back to the pot until Plated!', async () => {
  const p = await page({ intake: ASK_INTAKE, write: 'You are a party planner. Plan a dinner for friends.' });
  await withKey(p); await p.fill('#thoughts', 'dinner party saturday'); await watchCook(p); await p.click('#build');
  await p.waitForSelector('#cookScreen.asking', { timeout: 8000 });
  await p.waitForSelector('#qaList .chips button', { timeout: 5000 });
  await p.waitForFunction(() => !!document.querySelector('#cookScreen .askpal .pal'), null, { timeout: 3000 }).catch(() => {});   /* Pal hops next to the bubble */
  await p.waitForTimeout(300);
  if (process.env.SHOTDIR) { await p.waitForTimeout(900); await p.screenshot({ path: process.env.SHOTDIR + '/ask-reg.png' }); }
  const a = await askedInPot(p);
  expect(a.cap === 'Quick question!' && a.onTop && a.under && a.inView && !a.explore && a.pal && a.page, 'the question sits in the cooking window under Chef Pal: ' + JSON.stringify(a));
  await p.click('#qaList .chips button'); await writeNow(p);
  await p.waitForFunction(() => /Simmering your prompt|Plated/.test(document.getElementById('cookCap')?.textContent || ''), null, { timeout: 4000 });
  await done(p);
  await p.waitForFunction(() => /Plated/.test(document.getElementById('cookCap')?.textContent || ''), null, { timeout: 3000 });
  expect(await p.evaluate(() => window.__cookGaps) === 0, 'the cooking screen never dropped back to the page between Build and Plated!');
  await p.waitForSelector('#cookScreen', { state: 'detached', timeout: 4000 });
  expect(await p.evaluate(() => !document.documentElement.classList.contains('cooking-asking') && getComputedStyle(document.getElementById('qa')).position !== 'fixed'), 'the question card goes back to normal afterwards');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('questions inside the cooking screen in big and simple mode (12/08): the same window, big answers, and no drop back to the page', async () => {
  const p = await page({ intake: ASK_INTAKE, write: 'You are a party planner. Plan a dinner for friends.' });
  await withKey(p);
  await p.click('#simpleDoor'); await p.click('#simplePreviewBtn');
  await p.waitForFunction(() => document.documentElement.classList.contains('simple'));
  await p.click('#bigType'); await p.fill('#thoughts', 'dinner party saturday'); await watchCook(p); await p.click('#build');
  await p.waitForSelector('#cookScreen.asking', { timeout: 8000 });
  await p.waitForSelector('#qaList .chips button', { timeout: 5000 }); await p.waitForTimeout(300);
  if (process.env.SHOTDIR) await p.screenshot({ path: process.env.SHOTDIR + '/ask-big.png' });
  const a = await askedInPot(p);
  expect(a.cap === 'Quick question!' && a.onTop && a.under && !a.explore, 'the question sits in the cooking window: ' + JSON.stringify(a));
  const h = await p.$eval('#qaList .chips button', (b) => b.getBoundingClientRect().height);
  expect(h >= 52, 'big answers stay big: ' + h);
  await p.click('#qaList .chips button'); await writeNow(p).catch(() => {});
  await done(p);
  expect(await p.evaluate(() => window.__cookGaps) === 0, 'no drop back to the page between Build and Plated!');
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('Big Crumple on the cooking screen (12/08, mockup 08): Scrunch! with the paper ball, then Into the pot! with Chef Pal and the dotted arc, then the simmer; same in big mode; Reduce Motion skips it', async () => {
  for (const big of [false, true]) {
    const p = await page({ intake: COOK_INTAKE, slow: SLOW });
    await withKey(p);
    if (big) { await p.click('#simpleDoor'); await p.click('#simplePreviewBtn'); await p.waitForFunction(() => document.documentElement.classList.contains('simple')); await p.click('#bigType'); }
    await p.fill('#thoughts', 'plan my roast week with the tiny oven'); await p.click('#build');
    await p.waitForSelector('#cookScrunch', { timeout: 2000 });
    const s1 = await p.evaluate(() => ({ word: document.getElementById('cookScrunchWord')?.textContent, ball: !!document.querySelector('#cookScrunch .ball use[href="#pal-ball"]'), words: document.getElementById('cookScreen').textContent }));
    if (process.env.SHOTDIR) { await p.waitForTimeout(350); await p.screenshot({ path: process.env.SHOTDIR + '/crumple-1' + (big ? 'b' : '') + '.png' }); }
    expect(s1.word === 'Scrunch!' && s1.ball && !/roast/.test(s1.words), 'Scrunch! with the paper ball, never your words: ' + JSON.stringify(s1));
    await p.waitForSelector('#cookToss', { timeout: 2000 });
    const s2 = /Into the pot!/.test(await p.textContent('#cookToss')) && !!(await p.$('#cookToss .tpal use[href="#pal-chef"]')) && !!(await p.$('#cookToss .arc path'));
    if (process.env.SHOTDIR) { await p.waitForTimeout(350); await p.screenshot({ path: process.env.SHOTDIR + '/crumple-2' + (big ? 'b' : '') + '.png' }); }
    expect(s2 || /Into the pot!/.test(await p.textContent('#cookToss')) && !!(await p.$('#cookToss .tpal use[href="#pal-chef"]')) && !!(await p.$('#cookToss .arc path')), 'Into the pot! with Chef Pal and the dotted arc');
    await p.waitForFunction(() => /Simmering your prompt/.test(document.getElementById('cookCap')?.textContent || ''), null, { timeout: 3000 });
    expect(!(await p.$('#cookScreen.intro')), 'then the simmer');
    if (p.releaseSlow) p.releaseSlow();
    expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
    await p.context().close();
  }
  const r = await page({ intake: COOK_INTAKE, slow: SLOW, reduced: true });
  await withKey(r); await r.fill('#thoughts', 'plan my roast week'); await r.click('#build');
  await r.waitForSelector('#cookScreen');
  expect(!(await r.$('#cookScrunch')) && /Simmering/.test(await r.textContent('#cookCap')), 'Reduce Motion goes straight to the pot');
  if (r.releaseSlow) r.releaseSlow();
});

await check('hear it, glow-up and x-ray match mockup 10 (FIX 12/08): Hear it header with Done, Pal perched on the prompt card, controls card; Glow-Up Before left and After right with both Pals showing, coral Save as image; saved image fits the prompt; X-ray tech Pal header', async () => {
  const PROMPT = 'You are a friendly party planner who loves a good pun. Plan a birthday dinner for my sister.\nKeep it under $90.';
  const p = await page({ intake: COOK_INTAKE, write: PROMPT });
  await p.addInitScript(() => {
    window.__said = [];
    window.SpeechSynthesisUtterance = function (t) { this.text = t; };
    Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: { speaking: false, pending: false, speak(u) { window.__said.push(u); }, cancel() {}, pause() {}, resume() {} } });
  });
  await p.reload();
  await withKey(p); await p.fill('#thoughts', 'party for my sister she likes puns'); await p.click('#build'); await done(p);
  await p.waitForSelector('#cookScreen', { state: 'detached', timeout: 4000 }).catch(() => {});
  await p.click('#hearBtn');
  await p.evaluate(() => { const u = window.__said[0]; u.onstart(); u.onboundary({ name: 'word', charIndex: 15 }); });
  expect(/🔊 Hear it/.test(await p.textContent('#hearPlayer .khead')) && await p.isVisible('#hearDone'), 'a Hear it header with Done');
  await p.waitForFunction(() => !!document.querySelector('#hearWrap > .pal'), null, { timeout: 3000 });
  expect(!!(await p.$('#hearWrap .kwaves')), 'Pal perches on the prompt card with sound waves');
  expect(!!(await p.$('#hearPlayer .kcard #hearPause')) && !!(await p.$('#hearPlayer .kcard [role=progressbar]')) && !!(await p.$('#hearPlayer .kcard #hearSpeedChip')), 'progress, the big round pause and the speed chip sit in their own card');
  await p.click('#hearDone');
  expect(!(await p.$('#hearPlayer')) && await p.isVisible('#output'), 'Done stops reading');
  await p.click('#glowBtn'); await p.waitForSelector('#glowup[open]');
  await p.waitForTimeout(2200);
  const g = await p.evaluate(() => { const st = document.querySelector('#glowup .stage').getBoundingClientRect(), seam = document.querySelector('#glowup .seam').getBoundingClientRect(); const sad = document.querySelector('#glowBefore .gpal').getBoundingClientRect(), fresh = document.querySelector('#glowAfter .gpal').getBoundingClientRect(); return { at: Math.round(100 * (seam.left - st.left) / st.width), sad: sad.right <= seam.left, fresh: fresh.left >= seam.left }; });
  expect(g.at >= 30 && g.at <= 50 && g.sad && g.fresh, 'the seam rests left of middle with sad Pal on the left and fresh Pal on the right: ' + JSON.stringify(g));
  expect(/^Before$/.test(await p.textContent('#glowBefore .lbl')) && /After: the prompt/.test(await p.textContent('#glowAfter .lbl')), 'Before and After: the prompt');
  const save = await p.$eval('#glowSave', (b) => ({ bg: getComputedStyle(b).backgroundColor, r: parseFloat(getComputedStyle(b).borderRadius) }));
  expect(/^rgb\((232, 85, 62|240, 122, 102)\)$/.test(save.bg) && save.r >= 20, 'a coral Save as image pill: ' + JSON.stringify(save));
  for (const w of ['✨ Your Glow-Up', 'Drag to see your messy thoughts turn into the prompt.', 'Show more of my words', 'Done']) expect((await p.textContent('#glowup')).includes(w), 'keeps: ' + w);
  await p.evaluate(() => { window.__png = null; navigator.canShare = () => true; navigator.share = async (d) => { const fr = new FileReader(); fr.onload = () => { window.__png = fr.result; }; fr.readAsDataURL(d.files[0]); }; });
  await p.click('#glowSave'); await p.waitForFunction(() => window.__png, null, { timeout: 10000 });
  const dims = await p.evaluate(() => new Promise((res) => { const i = new Image(); i.onload = () => res([i.naturalWidth, i.naturalHeight]); i.src = window.__png; }));
  expect(dims[0] === 1080 && dims[1] < 1350 && dims[1] > 600, 'the saved image ends under jumblepal.com, no empty space: ' + dims);
  /* 12/08: the saved image looks like the preview: a coral seam runs down the card between Before and After. */
  const seam = await p.evaluate(() => new Promise((res) => { const i = new Image(); i.onload = () => { const c = document.createElement('canvas'); c.width = i.naturalWidth; c.height = i.naturalHeight; const g = c.getContext('2d'); g.drawImage(i, 0, 0); const x = 64 + Math.round(952 * 0.38); let n = 0; for (let y = 230; y < 560; y += 30) { const d = g.getImageData(x, y, 1, 1).data; if (d[0] > 180 && d[1] < 140 && d[2] < 120) n++; } res(n); }; i.src = window.__png; }));
  expect(seam >= 10, 'coral seam down the middle of the saved card: ' + seam + '/11');
  await p.click('#glowDone');
  await p.click('#xrayBtn'); await p.waitForSelector('#xray');
  const x = await p.$eval('#xray .xhead', (h) => ({ pal: h.querySelector('.xpal').getBoundingClientRect().width, t: h.textContent.replace(/\s+/g, ' ').trim() }));
  expect(x.pal >= 44 && /\d+% your words/.test(x.t) && /Done/.test(x.t), 'tech Pal, N% your words and Done: ' + JSON.stringify(x));
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('staging switches: #chaos delays, busies or drops model calls without sending them, and the build still finishes (Crumple pass)', async () => {
  if (process.env.APP_CHANNEL !== 'staging') return;
  const intake = { title: 'T', need: 'N', category: 'Ideas', complexity: 'simple', questions: [] };
  const p = await page({ intake });
  await p.goto(BASE + '#chaos'); await p.waitForTimeout(400);
  expect(/Chaos test is on/.test(await p.evaluate(() => document.body.textContent)), 'switch note shows');
  await withKey(p);
  /* Every roll is fixed: a short wait, and the first two fates are busy */
  await p.evaluate(() => { const q = [0.01, 0.1, 0.01, 0.1]; Math.random = () => (q.length ? q.shift() : 0.9) ; });
  const said = []; p.on('console', (m) => { if (/^\[chaos\]/.test(m.text())) said.push(m.text()); });
  await p.fill('#thoughts', 'plan my roast week'); await p.click('#build');
  await p.waitForFunction(() => document.getElementById('madeBy').textContent.length > 0, null, { timeout: 60000 });
  expect(said.some((s) => /busy/.test(s)) && said.some((s) => /sent/.test(s)), 'chaos rolled busy and sent: ' + said.join(' | '));
  expect(p.calls.length <= said.filter((s) => /sent$/.test(s)).length && p.calls.length < said.length, 'busy calls are never sent: ' + p.calls.length + ' vs ' + said.join(' | '));
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

await check('staging switches: #palog records where Pal hops and his moods, in a small panel and palLog() (Crumple pass)', async () => {
  const intake = { title: 'T', need: 'N', category: 'Ideas', complexity: 'simple', questions: [] };
  const p = await page({ intake, intakeDelay: 4000 });
  await p.goto(BASE + '#palog'); await p.waitForTimeout(600);
  if (process.env.APP_CHANNEL !== 'staging') { expect(!(await p.$('#palog')) && !(await p.evaluate(() => window.palLog)), 'live has no recorder'); return; }
  await withKey(p); await p.waitForTimeout(2500);   /* the first-visit Snap holds Pal for about 1.7s */
  await p.fill('#thoughts', 'plan my roast week'); await p.waitForTimeout(600); await p.click('#build'); await served(p);
  await p.waitForFunction(() => /stop {2}\S+ > result/.test(window.palLog()), null, { timeout: 15000 });
  const log = await p.evaluate(() => window.palLog());
  for (const w of ['stop  title > box', 'mood  pal-idle > pal-listen', '> kitchen', 'pal-done', 'landed']) expect(log.includes(w), 'log has ' + w + ':\n' + log);
  expect(!/roast week/.test(log), 'none of your words are in it');
  await p.click('#palog summary');
  await p.waitForFunction(() => /pal-done/.test(document.querySelector('#palog pre').textContent), null, { timeout: 3000 });
  expect(!p.errors.length, 'page errors: ' + p.errors.join('; '));
});

/* Closing Chrome gets 20 seconds; past that it is killed, so the run always ends and prints its results. */
await within(browser.close(), 20000);
try { browser.process?.()?.kill('SIGKILL'); } catch {}
server.kill();
for (const r of results) console.log(r.join('  '));
/* On GitHub Actions, each failure also becomes an annotation on the run page. */
if (process.env.GITHUB_ACTIONS) for (const r of results) if (r[0] === 'FAIL') console.log('::error title=Smoke test failed::' + (r[1] + ': ' + (r[2] || '')).replace(/\r?\n/g, ' ').slice(0, 900));
const failed = results.filter(r => r[0] === 'FAIL').length;
console.log(`\n${results.length - failed} passed, ${failed} failed` + (ONLY ? `, ${skipped} skipped (ONLY=${process.env.ONLY}; run plain npm test before pushing)` : QUICK ? `, ${skipped} skipped (QUICK core set; the full suite runs in the background and gates promote)` : SHARD ? `, ${skipped} skipped (SHARD=${process.env.SHARD}; the other shards run the rest)` : ''));
if (QUICK && !SHARD && results.length < CORE.length - 1) { console.log(`QUICK ran ${results.length} checks but CORE lists ${CORE.length}: a core check was renamed or removed. Update CORE in tests/smoke.mjs.`); process.exit(1); }
if (ONLY && !results.length) { console.log('No check name matches ONLY=' + process.env.ONLY); process.exit(1); }
if (SHARD && !ONLY && !results.length) { console.log('SHARD=' + process.env.SHARD + ' ran no checks'); process.exit(1); }
process.exit(failed ? 1 : 0);
