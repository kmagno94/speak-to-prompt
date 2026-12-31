// Release registry and release limit (app/lib/releases.js), plus the real releases.json.
// Fast, no browser: node --test tests/releases.test.mjs (npm test runs it first).
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { parseVersion, compareVersions, aheadOf, releaseStatus, registryProblems } from '../app/lib/releases.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const rel = (version, extra = {}) => ({ version, title: 't', items: ['i'], checks: [{ say: 's', see: 'e' }], ...extra });

test('versions: semver compare, 2.1.10 is newer than 2.1.9, junk counts as oldest', () => {
  assert.deepEqual(parseVersion('v2.1.10'), [2, 1, 10]);
  assert.equal(parseVersion('2.1'), null);
  assert.ok(compareVersions('2.1.10', '2.1.9') > 0);
  assert.ok(compareVersions('3.0.0', '2.99.99') > 0);
  assert.equal(compareVersions('2.1.1', 'v2.1.1'), 0);
  assert.ok(compareVersions('junk', '0.0.1') < 0);
});

test('ahead counts only staging builds newer than live, newest first', () => {
  const list = [rel('2.1.1'), rel('2.1.0'), rel('2.0.1'), rel('2.0.0')];
  assert.deepEqual(aheadOf(list, '2.0.0').map((r) => r.version), ['2.1.1', '2.1.0', '2.0.1']);
  assert.equal(aheadOf(list, '2.1.1').length, 0, 'a promote resets the count to 0');
});

test('status: green, caramel at 4, red at 5, preview shows 5/5 with no builds', () => {
  const mk = (n) => Array.from({ length: n }, (_, i) => rel(`1.0.${i + 1}`));
  assert.equal(releaseStatus(mk(3), '1.0.0', 5).tone, 'green');
  assert.equal(releaseStatus(mk(4), '1.0.0', 5).tone, 'caramel');
  const five = releaseStatus(mk(5), '1.0.0', 5);   /* pinned to the normal 5, so sprint days can raise RELEASE_LIMIT */
  assert.equal(five.tone, 'red');
  assert.equal(five.atLimit, true);
  assert.equal(five.label, 'Staging is 5/5 ahead of live');
  const pv = releaseStatus([], '1.0.0', 5, { preview: true });
  assert.equal(pv.count, 5);
  assert.equal(pv.ahead, 0);
});

test('registry problems: version mismatch, order, duplicates, missing checks', () => {
  assert.deepEqual(registryProblems({ releases: [rel('1.0.1'), rel('1.0.0')] }, '1.0.1'), []);
  assert.match(registryProblems({ releases: [rel('1.0.1')] }, '1.0.2').join(' '), /package\.json is 1\.0\.2/);
  assert.match(registryProblems({ releases: [rel('1.0.0'), rel('1.0.1')] }, '1.0.0').join(' '), /newest first/);
  assert.match(registryProblems({ releases: [rel('1.0.1'), rel('1.0.1')] }, '1.0.1').join(' '), /listed twice/);
  assert.match(registryProblems({ releases: [rel('1.0.1', { checks: [] })] }, '1.0.1').join(' '), /at least one check/);
  assert.match(registryProblems({ releases: [rel('1.0.1', { checks: [{ say: 'x' }] })] }, '1.0.1').join(' '), /both "say" and "see"/);
  assert.match(registryProblems({}, '1.0.0').join(' '), /needs a "releases" list/);
});

test('the real releases.json is well formed and matches package.json', () => {
  const pkg = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'));
  const registry = JSON.parse(readFileSync(path.join(root, 'releases.json'), 'utf8'));
  assert.deepEqual(registryProblems(registry, pkg.version), []);
});

test('test lab checks match how things work now: the pro prompt badge shows every pro run, never "no badge" on a second build (v2.1.35)', () => {
  const registry = JSON.parse(readFileSync(path.join(root, 'releases.json'), 'utf8'));
  const stale = registry.releases.flatMap((r) => (r.checks || []).map((c) => ({ v: r.version, see: c.see || '' }))).filter((c) => /no badge this time/i.test(c.see));
  assert.deepEqual(stale, [], 'a check still expects the once-only badge');
  const v33 = registry.releases.find((r) => r.version === '2.1.33');
  assert.ok(v33.checks.some((c) => /Build it again: the button says Pro prompt/.test(c.see)), 'the v2.1.33 pro prompt check says it shows again');
});

test('test lab checks match the pro prompt button (Test lab report, folded into v2.1.36): it stays and opens on a tap, no check expects it to fade on its own', () => {
  const registry = JSON.parse(readFileSync(path.join(root, 'releases.json'), 'utf8'));
  const pro = registry.releases.flatMap((r) => (r.checks || []).map((c) => ({ v: r.version, see: (c.say || '') + ' ' + (c.see || '') }))).filter((c) => /🏆/.test(c.see) && /pro prompt|Pro prompt|What made it good/.test(c.see));
  assert.ok(pro.length >= 3, 'the pro prompt checks are there');
  assert.deepEqual(pro.filter((c) => /fades? after/i.test(c.see)).map((c) => c.v), [], 'a pro prompt check still expects the badge to fade');
  assert.ok(pro.every((c) => /button/.test(c.see) && /What made it good/.test(c.see)), 'every pro prompt check says to tap the button for What made it good');
});

/* Test lab plan (app/lib/testlabPlan.js) */
import { labPlan, runSteps, verdict, labReport, unchecked, nextOnRail, BEFORE_PROMOTE, asksForNote, stepLinks } from '../app/lib/testlabPlan.js';

test('test lab plan: builds newer than live, oldest first, then Before you promote', () => {
  const list = [rel('2.1.2', { checks: [{ say: 'a', see: 'b' }, { say: 'c', see: 'd' }] }), rel('2.1.1'), rel('2.1.0')];
  const plan = labPlan(list, '2.1.0');
  assert.deepEqual(plan.builds.map((b) => b.version), ['2.1.1', '2.1.2', '']);
  assert.equal(plan.steps.length, 1 + 2 + BEFORE_PROMOTE.length);
  assert.equal(plan.newest, '2.1.2');
  assert.equal(plan.steps[1].key, '2.1.2#0');
});

test('test lab runs: Re-check walks only broken steps, Continue skips passed ones', () => {
  const plan = labPlan([rel('1.0.2', { checks: [{ say: 'a', see: 'b' }, { say: 'c', see: 'd' }] })], '1.0.1');
  const k = plan.steps.map((s) => s.key);
  assert.equal(runSteps(plan, {}).steps.length, plan.steps.length);
  const passed = { [k[0]]: { s: 'pass' } };
  assert.equal(runSteps(plan, passed).steps.length, plan.steps.length - 1);
  const r = runSteps(plan, { ...passed, [k[1]]: { s: 'fail' } });
  assert.equal(r.recheck, true);
  assert.deepEqual(r.steps.map((s) => s.key), [k[1]]);
});

test('test lab verdict: broken blocks, all pass is ready with the promote phrase, nothing ahead says so', () => {
  const plan = labPlan([rel('1.0.2')], '1.0.1');
  const all = Object.fromEntries(plan.steps.map((s) => [s.key, { s: 'pass' }]));
  const v = verdict(plan, all);
  assert.equal(v.ready, true);
  assert.equal(v.text, `All ${plan.steps.length} work. Ready to promote v1.0.2.`);
  assert.equal(v.promote, 'Pre-flight passed, promote v1.0.2');
  const bad = verdict(plan, { ...all, [plan.steps[0].key]: { s: 'fail' } });
  assert.equal(bad.ready, false);
  assert.equal(bad.text, "Don't promote: 1 broken.");
  const none = verdict(labPlan([rel('1.0.1')], '1.0.1'), {});
  assert.equal(none.ready, false);
  assert.match(none.text, /Nothing on staging is newer than live/);
});

test('test lab report: broken checks in full with the note, counts, and the ask; all pass carries the promote phrase', () => {
  const plan = labPlan([rel('1.0.2', { title: 'Build 9', checks: [{ say: 'Tap X', see: 'Y shows' }, { say: 'Tap Z', see: 'W shows' }] })], '1.0.1');
  const k = plan.steps.map((s) => s.key);
  const r = labReport(plan, { [k[0]]: { s: 'fail', note: 'nothing happened' }, [k[1]]: { s: 'pass' } }, { staging: '1.0.2', live: '1.0.1', ahead: '1/5' });
  assert.match(r, /^Test lab report · staging v1\.0\.2 · live v1\.0\.1 · 1\/5 ahead/);
  assert.match(r, new RegExp(`Result: 1 broken · 1 work · ${plan.steps.length - 2} not checked`));
  assert.match(r, /1\. v1\.0\.2 · Build 9\n   Do: Tap X\n   Expected: Y shows\n   What happened: nothing happened/);
  assert.ok(!/Tap Z/.test(r), 'passed checks stay out of the report');
  assert.match(r, /Fix these on staging/);
  const all = Object.fromEntries(plan.steps.map((s) => [s.key, { s: 'pass' }]));
  assert.match(labReport(plan, all, { staging: '1.0.2' }), /Everything works\. Pre-flight passed, promote v1\.0\.2/);
});

test('test lab rail: next unchecked after a check, wrapping to the top, skipping marked and skipped ones', () => {
  const plan = labPlan([rel('1.0.2', { checks: [{ say: 'a', see: 'b' }, { say: 'c', see: 'd' }, { say: 'e', see: 'f' }] })], '1.0.1');
  const k = plan.steps.map((s) => s.key);
  const res = { [k[1]]: { s: 'fail' }, [k[2]]: { s: 'pass' } };
  assert.equal(unchecked(plan, res).length, plan.steps.length - 2);
  assert.equal(nextOnRail(plan, res, k[1]).key, k[3], 'after a broken one, the next unchecked');
  assert.equal(nextOnRail(plan, res, k[plan.steps.length - 1]).key, k[0], 'wraps to the top');
  assert.equal(nextOnRail(plan, res, k[1], [k[3]]).key, k[4], 'skipped ones stay out');
  const all = Object.fromEntries(plan.steps.map((s) => [s.key, { s: 'pass' }]));
  assert.equal(nextOnRail(plan, all, k[0]), null, 'nothing left');
});

test('the real releases.json: every check in the Test lab plan has say and see', () => {
  const registry = JSON.parse(readFileSync(path.join(root, 'releases.json'), 'utf8'));
  const plan = labPlan(registry.releases, '0.0.0');
  const declared = registry.releases.reduce((n, r) => n + r.checks.length, 0);
  assert.equal(plan.steps.length, declared + BEFORE_PROMOTE.length, 'a check was dropped from the plan');
});

test('test notes: every check from v2.1.8 on that asks you to paste or type a note gives you one, and the plan carries it', () => {
  const registry = JSON.parse(readFileSync(path.join(root, 'releases.json'), 'utf8'));
  const recent = registry.releases.filter((r) => compareVersions(r.version, '2.1.8') >= 0);
  const missing = recent.flatMap((r) => r.checks.filter((c) => asksForNote(c.say) && !(c.paste && c.paste.trim().length > 40)).map((c) => `v${r.version}: ${c.say}`));
  assert.deepEqual(missing, [], 'checks that ask for a note need a paste-ready one');
  assert.ok(asksForNote('With your key, paste a messy note and tap Build') && !asksForNote('Tap Undo.'), 'note detector');
  const plan = labPlan(registry.releases, '2.1.7');
  const q = plan.steps.find((s) => s.key === '2.1.8#2');
  assert.ok(q && /trip/.test(q.paste) && !/\d/.test(q.paste), 'the questions check carries a note with no dates or budget numbers, so the app has to ask');
});

/* Promote tags itself (v2.1.16): the live deploy tags main, so Roll back always has a tag. */
test('deploy tags main after a green live deploy, never on staging, never moves a tag', () => {
  const yml = readFileSync(path.join(root, '.github/workflows/deploy.yml'), 'utf8');
  const job = yml.slice(yml.indexOf('\n  tag:'));
  assert.ok(job.length > 10, 'deploy.yml has a tag job');
  assert.match(job, /needs: \[pick, deploy\]/, 'runs only after the deploy');
  assert.match(job, /github\.ref == 'refs\/heads\/main'/, 'main pushes only, so staging never tags');
  assert.match(job, /needs\.pick\.outputs\.live == 'main'/, 'skipped while live is pinned by a roll back');
  assert.match(job, /contents: write/);
  assert.match(job, /already tagged, left alone/, 'an existing tag is never moved');
  assert.doesNotMatch(job, /push -f|--force/, 'no force pushes');
});

/* v2.1.122: the v2.1.121 merge started no deploy. Run workflow on main must then do the whole live
   deploy, so the Worker and the tag run on a manual run from main too, not only on a push. */
test('deploy: a manual run on main also deploys the Worker and tags, still never from staging or a pinned live', () => {
  const yml = readFileSync(path.join(root, '.github/workflows/deploy.yml'), 'utf8');
  for (const name of ['worker', 'tag']) {
    const i = yml.indexOf('\n  ' + name + ':\n');
    const job = yml.slice(i, i + 400);
    const cond = (job.match(/\n    if: (.*)/) || [])[1] || '';
    assert.match(cond, /github\.ref == 'refs\/heads\/main'/, name + ' runs from main only');
    assert.match(cond, /needs\.pick\.outputs\.live == 'main'/, name + ' is skipped while live is pinned');
    assert.doesNotMatch(cond, /event_name == 'push'/, name + ' is not limited to pushes');
  }
});

/* Least privilege (v2.1.116, security pass 12/06): the workflow token is read-only unless a job
   needs more, and the job that installs and runs packages never gets write access or keeps the token. */
test('deploy: read-only by default, the build job (npm) gets read only, write access only where needed', () => {
  const yml = readFileSync(path.join(root, '.github/workflows/deploy.yml'), 'utf8');
  const top = yml.slice(0, yml.indexOf('\njobs:'));
  assert.match(top, /\npermissions:\n  contents: read\n/, 'the workflow default is contents: read');
  assert.doesNotMatch(top, /write/, 'no write access at the top');
  const job = (name) => { const i = yml.indexOf('\n  ' + name + ':\n'); const rest = yml.slice(i + 1); const j = rest.search(/\n  [\w-]+:\n/); return j < 0 ? rest : rest.slice(0, j); };
  const build = job('build');
  assert.match(build, /permissions:\n      contents: read/, 'build runs npm with a read-only token');
  assert.doesNotMatch(build, /: write/);
  assert.equal((build.match(/^ +persist-credentials: false$/gm) || []).length, 2, 'both checkouts in build drop the token');
  assert.doesNotMatch(job('pick'), /npm |npx /, 'the job with write access runs no packages');
  assert.match(job('deploy'), /pages: write/);
  assert.match(job('staging-site'), /workingDirectory: staging-site/, 'staging.jumblepal.com deploys from staging-site/');
});

/* Split tests (v2.1.136): the full suites run as shards with time limits, never one long step in build,
   and nothing deploys before they pass. 12/08: the suite outgrew one 30-minute run, a shard hung after
   its last check, and pick's quick output pointed at itself, so every staging push ran the full suite. */
test('deploy: every suite runs in time-limited shards, build runs no smoke tests, every deploy waits for Tests passed', () => {
  const yml = readFileSync(path.join(root, '.github/workflows/deploy.yml'), 'utf8');
  const job = (name) => { const i = yml.indexOf('\n  ' + name + ':\n'); assert.ok(i >= 0, 'deploy.yml has a ' + name + ' job'); const rest = yml.slice(i + 1); const j = rest.search(/\n  [\w-]+:\n/); return j < 0 ? rest : rest.slice(0, j); };
  assert.match(job('pick'), /quick: \$\{\{ steps\.src\.outputs\.quick \}\}/, "pick's quick output comes from its own step, not from itself");
  for (const name of ['test-live', 'test-staging', 'full-staging', 'full-live-build', 'quick-staging']) {
    const j = job(name);
    assert.match(j, /timeout-minutes: (\d+)/, name + ' has a time limit');
    assert.ok(Number(j.match(/timeout-minutes: (\d+)/)[1]) <= 30, name + ' fails within 30 minutes');
    assert.match(j, /shard: \[1, 2, 3\]/, name + ' runs in 3 shards');
    assert.match(j, /SHARD=\$\{\{ matrix\.shard \}\}\/3 npm test/, name + ' runs its own shard');
  }
  const build = job('build');
  assert.match(build, /timeout-minutes: \d+/, 'build has a time limit');
  assert.ok(!/npm test/.test(build), 'build runs no smoke tests: the QUICK set has its own shards');
  assert.match(job('quick-staging'), /QUICK=1 SHARD=/, 'quick-staging runs the QUICK set');
  assert.match(job('quick-staging'), /if: needs\.pick\.outputs\.quick == '1'/);
  assert.match(job('tests-passed'), /if: always\(\)/, 'Tests passed runs even when a shard job is skipped, and checks the skip was meant');
  assert.match(job('tests-passed'), /needs: \[pick, test-live, test-staging, quick-staging\]/);
  /* The gate itself, run for real: only the skips a run means to have are let through. */
  const script = job('tests-passed').split('        run: |\n')[1].split('\n').filter((l) => /^ {10}/.test(l)).map((l) => l.slice(10)).join('\n');
  const gate = (env) => spawnSync('bash', ['-e', '-c', script], { env: { PATH: process.env.PATH, PICK: 'success', ...env } }).status === 0;
  const push = { LIVE: 'skipped', TEST_LIVE: 'false', STG: 'skipped', QUICK: '1', FAST: 'success' }, main = { LIVE: 'success', TEST_LIVE: 'true', STG: 'success', QUICK: '0', FAST: 'skipped' };
  assert.ok(gate(push), 'a green staging push deploys');
  assert.ok(gate(main), 'a green main push deploys');
  for (const FAST of ['failure', 'cancelled', 'skipped', '']) assert.ok(!gate({ ...push, FAST }), 'a staging push with quick tests "' + FAST + '" must not deploy');
  for (const STG of ['failure', 'cancelled', 'skipped']) assert.ok(!gate({ ...main, STG }), 'a main push with staging tests ' + STG + ' must not deploy');
  for (const LIVE of ['failure', 'cancelled', 'skipped']) assert.ok(!gate({ ...main, LIVE }), 'a main push with live tests ' + LIVE + ' must not deploy');
  assert.ok(!gate({ PICK: 'failure', LIVE: 'skipped', STG: 'skipped', FAST: 'skipped', QUICK: '', TEST_LIVE: '' }), 'a failed pick must not deploy');
  for (const name of ['deploy', 'staging-site', 'worker']) assert.match(job(name), /needs: \[[^\]]*tests-passed[^\]]*\]/, name + ' waits for Tests passed');
  /* A skipped shard job upstream skips every job below it unless that job has its own if: (12/08: v2.1.136's
     first staging push skipped deploy, staging-site, worker and tag). Each must check the results it needs. */
  for (const name of ['deploy', 'staging-site', 'worker']) assert.match(job(name), /\n    if: \$\{\{ !cancelled\(\) && needs\.build\.result == 'success' && needs\.tests-passed\.result == 'success'/, name + ' runs when build and Tests passed succeed, even with a shard job skipped');
  assert.match(job('tag'), /\n    if: \$\{\{ !cancelled\(\) && needs\.deploy\.result == 'success'/, 'tag runs when deploy succeeds, even with a shard job skipped');
});

/* Full suite on the live build, in the background (AGT-304, v2.1.243): tests that only go red on the live
   build show up on the staging push, not at the promote. It must never hold up or block a deploy. */
test('deploy: the live build gets the full suite in the background on staging pushes only, and no job waits for it', () => {
  const read = (f) => readFileSync(path.join(root, '.github/workflows', f), 'utf8');
  const yml = read('deploy.yml');
  const job = (name) => { const i = yml.indexOf('\n  ' + name + ':\n'); assert.ok(i >= 0, 'deploy.yml has a ' + name + ' job'); const rest = yml.slice(i + 1); const j = rest.search(/\n  [\w-]+:\n/); return j < 0 ? rest : rest.slice(0, j); };
  const live = job('full-live-build');
  assert.match(live, /\n    name: Full tests \(live build, background\) \$\{\{ matrix\.shard \}\}\/3\n/);
  assert.match(live, /\n    if: github\.event_name == 'push' && github\.ref == 'refs\/heads\/staging'\n/, 'runs on staging pushes only');
  assert.match(live, /fail-fast: false/, 'one red shard still lets the others report');
  assert.match(live, /permissions:\n      contents: read\n/);
  assert.doesNotMatch(live, /: write/);
  assert.doesNotMatch(live, /\n    needs:/, 'starts right away, next to the staging suite');
  assert.doesNotMatch(live, /APP_CHANNEL/, 'tests the live build, not the staging one');
  assert.doesNotMatch(live, /\n +ref:/, 'checks out the pushed staging commit');
  const command = (s) => (s.match(/run: (env .*npm test)/) || [])[1];
  assert.ok(command(live), 'it runs npm test');
  assert.equal(command(live), command(read('promote-check.yml')), 'the same command as the Promote check');
  /* Every mention outside the job itself is a comment: no needs, no results check, in any job. */
  const uses = yml.split('\n').filter((l) => /full-live-build/.test(l) && !/^ *#/.test(l));
  assert.deepEqual(uses, ['  full-live-build:'], 'tests-passed and the deploy jobs never wait for it');
});

test('test lab links (Test lab report 11/11, v2.1.39): a check that names a staging test link gets it as a link, once each, never #testlab or a backlog number', () => {
  assert.deepEqual(stepLinks('Open the staging link that ends in #flashbusy-slowtest, tap Normal.'), ['#flashbusy-slowtest']);
  assert.deepEqual(stepLinks('Open #flashbusy, then #slowtest, then #flashbusy again.'), ['#flashbusy', '#slowtest']);
  assert.deepEqual(stepLinks('Open the Test lab (#testlab) and tap Start. See backlog #51.'), []);
  assert.deepEqual(stepLinks(''), []);
  /* v2.1.121: a check that starts in a private tab gets the #fresh reset link too, once. */
  assert.deepEqual(stepLinks('Open staging.jumblepal.com in a private tab and watch'), ['#fresh']);
  assert.deepEqual(stepLinks('Tap #freshnokey (or open a private tab), then scroll'), ['#freshnokey']);
  assert.deepEqual(stepLinks('Tap #fresh, or open a private window'), ['#fresh']);
});
