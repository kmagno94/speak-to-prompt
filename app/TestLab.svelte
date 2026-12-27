<script>
  /* 🧪 Test lab (staging only). A walkthrough of every check for the builds that aren't live yet,
     from releases.json, then the Before you promote checks. ✓ Works / ✗ Broken per step, saved on
     this phone; a broken one can go to the 💡 Ideas jar. See lib/testlab.svelte.js. */
  import { onMount, tick } from 'svelte';
  import { fly, fade } from 'svelte/transition';
  import { ms, SPEED } from './lib/motion.js';
  import { lab } from './lib/testlab.svelte.js';
  import { SEMVER } from './lib/channel.js';
  import { releaseStatus } from './lib/releases.js';
  import { unchecked, nextOnRail, stepLinks } from './lib/testlabPlan.js';

  /* While walking: { mode, key, hist, skip, title } (+ steps, i for a Re-check), else null.
     'rail' walks the checks not marked yet, from wherever you start; 'recheck' walks the broken
     ones, then carries on along the rail. */
  let walk = $state(null);
  let note = $state('');
  let resetArmed = $state(false);
  let copied = $state('');
  let pasteMsg = $state('');   // Copy test note feedback, cleared on the next step
  let reported = $state('');     // 📋 Copy report feedback
  let showReport = $state(false); // clipboard blocked: show the report to copy by hand
  let panel = $state();

  const status = $derived(lab.live ? releaseStatus(lab.releases, lab.live) : null);
  const step = $derived(walk ? lab.plan.steps.find((s) => s.key === walk.key) || null : null);
  const left = $derived(unchecked(lab.plan, lab.results).length);
  const upNext = $derived(walk && step ? (walk.mode === 'recheck' && walk.i + 1 < walk.steps.length ? walk.steps[walk.i + 1] : nextOnRail(lab.plan, lab.results, step.key, walk.skip)) : null);
  const res = $derived(step ? lab.results[step.key] : null);
  const tabLabel = $derived(!lab.loaded ? 'Test lab' : lab.verdict.fail ? `✗ ${lab.verdict.fail} broken` : lab.verdict.ready ? '✓ Ready' : lab.verdict.left ? `${lab.verdict.left} left` : 'Test lab');
  const runLabel = $derived(lab.run.recheck ? `▶ Re-check ${lab.run.steps.length} fix${lab.run.steps.length === 1 ? '' : 'es'}` : '');
  const railLabel = $derived(left ? `▶ ${lab.verdict.pass || lab.verdict.fail ? 'Continue' : 'Start'} · ${left} not checked` : '');

  onMount(() => { if (lab.enabled) lab.load(); });
  $effect(() => { if (lab.open) { lab.load(); tick().then(() => panel?.querySelector('.primary, button')?.focus()); } });

  function close() { lab.open = false; walk = null; resetArmed = false; reported = ''; showReport = false; }
  function onKey(e) { if (e.key === 'Escape' && lab.open) { if (walk) walk = null; else close(); } }

  function at(k) { note = lab.results[k]?.note || ''; reported = ''; showReport = false; pasteMsg = ''; }
  async function copyPaste() {
    try { await navigator.clipboard.writeText(step.paste); pasteMsg = '✓ Copied. Paste it in the box.'; }
    catch (e) { pasteMsg = 'Couldn’t copy. Press and hold the note to copy it.'; }
  }
  /* ▶ Re-check: the broken ones first. */
  function start() { const r = lab.run; if (!r.recheck || !r.steps.length) return; walk = { mode: 'recheck', steps: r.steps, i: 0, key: r.steps[0].key, hist: [], skip: [], title: 'Re-check fixes' }; at(walk.key); }
  /* ▶ Continue (top of the lab): the rail, from the first check not marked yet. */
  function startRail() { const first = unchecked(lab.plan, lab.results)[0]; if (!first) return; walk = { mode: 'rail', key: first.key, hist: [], skip: [], title: 'Test lab' }; at(first.key); }
  /* Tapping any check opens it on the rail, so Continue carries on to what's left. */
  function openOne(s) { walk = { mode: 'rail', key: s.key, hist: [], skip: [], title: 'Test lab' }; at(s.key); }
  /* Next: the next broken one in a Re-check, else the next check not marked yet. */
  function next(skipping = false) {
    const n = upNext;
    if (!n) { walk = null; return; }
    const re = walk.mode === 'recheck' && walk.i + 1 < walk.steps.length;
    walk = { ...walk, mode: re ? 'recheck' : 'rail', i: re ? walk.i + 1 : walk.i, key: n.key, hist: [...walk.hist, walk.key], skip: skipping ? [...walk.skip, walk.key] : walk.skip, title: re ? walk.title : 'Test lab' };
    at(n.key);
  }
  function back() { const h = walk.hist; if (!h.length) return; const k = h[h.length - 1]; walk = { ...walk, key: k, hist: h.slice(0, -1), i: Math.max(0, walk.i - (walk.mode === 'recheck' ? 1 : 0)) }; at(k); }
  function works() { lab.mark(step.key, 'pass'); next(); }
  function broken() { lab.mark(step.key, 'fail', note); }
  function saveNote() { if (res?.s === 'fail') lab.mark(step.key, 'fail', note); }
  function toJar() { lab.mark(step.key, 'fail', note); lab.toJar(step); }
  function reset() { if (!resetArmed) { resetArmed = true; return; } lab.reset(); resetArmed = false; walk = null; }
  /* 📋 Copy report: every broken check with its note, ready to paste into the Claude chat.
     From a step card it saves the note you're typing first. */
  async function copyReport(fromStep) {
    if (fromStep && step) lab.mark(step.key, 'fail', note);
    try { await navigator.clipboard.writeText(lab.report); reported = 'Copied. Paste it into your Claude chat.'; showReport = false; }
    catch (e) { reported = 'Couldn’t copy. Select the report below and copy it.'; showReport = true; }
  }
  async function copyPromote() {
    try { await navigator.clipboard.writeText(lab.verdict.promote); copied = 'Copied. Paste it into your Claude chat.'; }
    catch (e) { copied = 'Couldn’t copy. Type it: ' + lab.verdict.promote; }
  }
  /* A test link named in the check: one tap sets it on this page (the app picks it up right
     away, no reload) and tucks the lab away so you can do the check. The 🧪 tab brings you
     back to this same step. */
  const links = $derived(step ? stepLinks(step.say) : []);
  function openLink() { lab.fromHash = true; lab.open = false; resetArmed = false; }
  const icon = (s) => (lab.results[s.key]?.s === 'pass' ? '✓' : lab.results[s.key]?.s === 'fail' ? '✗' : '○');
</script>

<svelte:window onkeydown={onKey} />

{#if lab.visible}
  <button type="button" class="labtab" id="labTab" class:bad={lab.verdict.fail} class:good={lab.verdict.ready} aria-expanded={lab.open} onclick={() => (lab.open = !lab.open)} title="Test lab: check staging before a promote">
    <span aria-hidden="true">🧪</span><span>{tabLabel}</span>
  </button>
{/if}

{#if lab.visible && lab.open}
  <button type="button" class="veil" aria-label="Close Test lab" onclick={close} transition:fade={{ duration: ms(SPEED.reveal) }}></button>
  <aside class="labpanel" id="labPanel" role="dialog" aria-modal="true" aria-labelledby="labTitle" bind:this={panel} transition:fly={{ x: -380, duration: ms(SPEED.reveal), opacity: 1 }}>
    <div class="head">
      <div>
        <h2 id="labTitle">🧪 {walk ? walk.title : 'Test lab'}</h2>
        <p class="sub" id="labLive">{status ? `Live v${status.live} · staging v${SEMVER} · ${status.count}/${status.limit} ahead` : `Staging v${SEMVER} · live version unknown, showing every build`}</p>
      </div>
      <button type="button" class="x" onclick={close} aria-label="Close">✕</button>
    </div>

    {#if !lab.loaded}
      <p class="sub">Loading the checks…</p>
    {:else if lab.failedLoad}
      <p class="sub" id="labError">Couldn’t load releases.json. Reload staging and try again.</p>
    {:else if walk && step}
      <section class="card" id="labStep">
        <p class="lbl">{step.version ? `v${step.version} · ${step.title}` : step.title} · {walk.mode === 'recheck' ? `fix ${walk.i + 1} of ${walk.steps.length}` : `${left} not checked`}</p>
        <p class="do"><b>Do:</b> {step.say}</p>
        {#if links.length}
          <p class="golinks" id="labLinks">
            {#each links as h (h)}<a class="golink" href={h} onclick={openLink}>🔗 Open {h}</a>{/each}
            <span class="sub">Tap it to turn the test on. The 🧪 tab brings you back here.</span>
          </p>
        {/if}
        <p class="see"><b>You should see:</b> {step.see}</p>
        {#if step.paste}
          <div class="paste" id="labPaste">
            <p class="pnote">{step.paste}</p>
            <button type="button" id="labPasteCopy" onclick={copyPaste}>{pasteMsg || '📋 Copy test note'}</button>
          </div>
        {/if}
        <div class="row">
          <button type="button" class="primary" id="labWorks" onclick={works}>✓ Works</button>
          <button type="button" class="bad" id="labBroken" class:on={res?.s === 'fail'} onclick={broken}>✗ Broken</button>
        </div>
        {#if res?.s === 'fail'}
          <label class="lbl" for="labNote">What happened?</label>
          <textarea id="labNote" rows="2" maxlength="300" bind:value={note} onblur={saveNote} placeholder="What you saw instead"></textarea>
          <button type="button" class="primary" id="labReportStep" onclick={() => copyReport(true)}>📋 Copy report for Claude</button>
          {#if reported}<p class="sub" role="status" id="labReportMsg">{reported}</p>{/if}
          {#if showReport}<textarea class="report" readonly rows="8" aria-label="Test lab report">{lab.report}</textarea>{/if}
          {#if res.jar}
            <p class="okmsg" role="status" id="labJarMsg">💡 In the Ideas jar as a 🔥 Now bug. It rides the next Fix session.</p>
          {:else}
            <button type="button" class="link" id="labJar" onclick={toJar}>💡 Add to Ideas jar instead</button>
          {/if}
          <button type="button" id="labContinueStep" onclick={() => { saveNote(); next(); }}>{upNext ? 'Continue to the next check ›' : 'Back to the list'}</button>
        {/if}
        <div class="row nav">
          <button type="button" class="link" onclick={back} disabled={!walk.hist.length}>‹ Back</button>
          <button type="button" class="link" id="labNext" onclick={() => next(true)}>{upNext ? 'Skip ›' : 'Done'}</button>
          <button type="button" class="link" onclick={() => (walk = null)}>See all</button>
        </div>
      </section>
    {:else}
      {#if railLabel}<button type="button" class="primary quick" id="labQuick" onclick={startRail}>{railLabel}</button>{/if}
      <section class="verdict" class:bad={lab.verdict.fail} class:good={lab.verdict.ready} id="labVerdict" role="status">
        <p class="vtext">{lab.verdict.text}</p>
        {#if lab.plan.newest}<p class="sub">{lab.verdict.pass} ✓ · {lab.verdict.fail} ✗ · {lab.verdict.left} not checked</p>{/if}
        {#if runLabel}<button type="button" class="primary" id="labRun" onclick={start}>{runLabel}</button>{/if}
        {#if lab.verdict.fail}
          <button type="button" class="primary" id="labReport" onclick={() => copyReport(false)}>📋 Copy report for Claude · {lab.verdict.fail} broken</button>
          {#if reported}<p class="sub" role="status" id="labReportMsg">{reported}</p>{/if}
          {#if showReport}<textarea class="report" readonly rows="8" aria-label="Test lab report">{lab.report}</textarea>{/if}
        {/if}
        {#if lab.verdict.ready}
          <button type="button" class="primary" id="labPromote" onclick={copyPromote}>Copy “{lab.verdict.promote}”</button>
          {#if copied}<p class="sub" role="status">{copied}</p>{/if}
        {/if}
      </section>

      {#each lab.plan.builds as b (b.version || 'x')}
        <section class="build">
          <p class="lbl">{b.version ? `v${b.version} · ${b.title}` : b.title}</p>
          {#each b.steps as s (s.key)}
            <button type="button" class="stepbtn" data-key={s.key} data-s={lab.results[s.key]?.s || ''} onclick={() => openOne(s)}>
              <span class="ic" aria-label={lab.results[s.key]?.s || 'not checked'}>{icon(s)}</span>
              <span class="txt">{s.say}{#if lab.results[s.key]?.note}<small>{lab.results[s.key].note}</small>{/if}</span>
            </button>
          {/each}
        </section>
      {/each}

      <button type="button" class="link del" id="labReset" onclick={reset}>{resetArmed ? 'Tap again to clear every result' : 'Clear results'}</button>
      <p class="privacy">Staging only. Results are saved on this browser only. Rewording a check in releases.json resets that check.</p>
    {/if}
  </aside>
{/if}

<style>
  .labtab {
    position: fixed; z-index: 40; left: calc(env(safe-area-inset-left, 0px) + 12px); bottom: calc(env(safe-area-inset-bottom, 0px) + 16px);
    display: inline-flex; align-items: center; gap: 6px; min-height: 48px; padding: 10px 16px; border-radius: 999px;
    background: var(--surface); color: var(--ink); border: 1px solid var(--line); font-weight: 700; font-variant-numeric: tabular-nums;
    box-shadow: 0 10px 28px -12px color-mix(in srgb, var(--ink) 55%, transparent); transition: transform var(--dur-fast) var(--ease);
  }
  .labtab:active { transform: scale(0.96); }
  .golinks { margin: 0; display: grid; gap: 6px; justify-items: start; }
  .golink { display: inline-flex; align-items: center; min-height: 44px; padding: 8px 16px; border-radius: 999px; background: var(--accent-soft); color: var(--accent); border: 1.5px solid var(--accent); font-weight: 800; text-decoration: none; overflow-wrap: anywhere; }
  .golink:active { transform: scale(0.97); }
  .labtab.bad { color: var(--danger); border-color: var(--danger); }
  .labtab.good { color: var(--ok); border-color: var(--ok); }
  .labtab[aria-expanded='true'] { opacity: 0; pointer-events: none; }
  .veil { position: fixed; inset: 0; z-index: 49; border: 0; padding: 0; border-radius: 0; min-height: 0; background: color-mix(in srgb, #0b1420 45%, transparent); }
  .labpanel {
    position: fixed; z-index: 50; top: 0; left: 0; bottom: 0; width: min(420px, 100vw); overflow-y: auto; overscroll-behavior: contain;
    background: var(--surface); color: var(--ink); border-right: 1px solid var(--line);
    padding: calc(env(safe-area-inset-top, 0px) + 16px) 16px calc(env(safe-area-inset-bottom, 0px) + 24px) calc(env(safe-area-inset-left, 0px) + 16px);
    display: grid; gap: 16px; align-content: start; box-shadow: 24px 0 60px -30px rgba(10, 20, 40, 0.5);
  }
  .head { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; }
  h2 { margin: 0; font-family: var(--display); font-size: 24px; line-height: 1.15; }
  .sub { margin: 2px 0 0; font-size: 14px; color: var(--muted); }
  .x { flex: none; width: 44px; height: 44px; min-height: 44px; padding: 0; border-radius: 50%; }
  .lbl { margin: 0; font-size: 13px; font-weight: 700; letter-spacing: 0.05em; text-transform: uppercase; color: var(--muted); }
  .card, .verdict { display: grid; gap: 10px; padding: 14px; border-radius: 14px; border: 1px solid var(--line); background: var(--bg); }
  .quick { min-height: 52px; font-size: 17px; }
  .verdict.bad { border-color: var(--danger); }
  .verdict.good { border-color: var(--ok); }
  .vtext { margin: 0; font-weight: 700; font-size: 17px; }
  .verdict.bad .vtext { color: var(--danger); }
  .verdict.good .vtext { color: var(--ok); }
  .do, .see { margin: 0; line-height: 1.45; overflow-wrap: anywhere; }
  .paste { display: grid; gap: 8px; padding: 10px 12px; border-radius: 12px; border: 1px dashed var(--line); background: color-mix(in srgb, var(--accent-soft) 40%, var(--surface)); }
  .pnote { margin: 0; font-size: 15px; line-height: 1.45; user-select: text; -webkit-user-select: text; overflow-wrap: anywhere; }
  .paste button { min-height: 44px; }
  .row { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
  .row > button:not(.link) { flex: 1 1 0; min-height: 48px; }
  button.bad { color: var(--danger); border-color: var(--danger); }
  button.bad.on { background: color-mix(in srgb, var(--danger) 12%, var(--surface)); }
  .nav { justify-content: space-between; }
  .nav .link { min-height: 44px; }
  .report { font-size: 13px; min-height: 140px; }
  textarea { width: 100%; min-height: 64px; padding: 10px 12px; border-radius: 12px; border: 1px solid var(--line); background: var(--surface); color: var(--ink); font: inherit; font-size: 16px; resize: vertical; }
  .okmsg { margin: 0; padding: 10px 12px; border-radius: 12px; background: color-mix(in srgb, var(--ok) 14%, var(--surface)); color: var(--ok); font-weight: 700; font-size: 14px; }
  .build { display: grid; gap: 6px; }
  .stepbtn { display: grid; grid-template-columns: 28px minmax(0, 1fr); gap: 8px; align-items: start; text-align: left; min-height: 48px; padding: 10px 12px; border-radius: 12px; font-size: 15px; font-weight: 400; }
  .stepbtn .ic { font-weight: 700; text-align: center; color: var(--muted); }
  .stepbtn[data-s='pass'] .ic { color: var(--ok); }
  .stepbtn[data-s='fail'] .ic { color: var(--danger); }
  .stepbtn[data-s='pass'] .txt { color: var(--muted); }
  .stepbtn small { display: block; margin-top: 2px; font-size: 13px; color: var(--danger); }
  .txt { overflow-wrap: anywhere; }
  .del { color: var(--danger) !important; justify-self: start; min-height: 44px; }
  .privacy { margin: 0; font-size: 13px; color: var(--muted); }
  @media (prefers-reduced-motion: reduce) { .labtab { transition: none; } }
</style>
