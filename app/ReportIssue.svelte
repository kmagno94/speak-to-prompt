<script>
  import { slide } from 'svelte/transition';
  import { report, REASONS, FRONT_REASONS, RELAY } from './lib/report.svelte.js';
  import { core } from './lib/core.svelte.js';
  import { ms, SPEED } from './lib/motion.js';
  import { ui } from './lib/ui.svelte.js';

  /* place: 'result' (under the finished prompt) or 'front' (the first screen). */
  let { place = 'result' } = $props();
  const front = place === 'front';
  const reasons = front ? FRONT_REASONS : REASONS;
  const id = (s) => (front ? 'frontReport' : 'report') + s;

  let open = $state(false);
  let picked = $state([]);
  let note = $state('');
  let status = $state('');
  let sent = $state(false);
  let sending = $state(false);
  /* 👍 Worked great (#5, v2.1.38): the other half of Something went wrong?, so reviews learn what
     works too. Shows only with Show run stats on (otherwise nothing would be counted), once per
     prompt. It adds a yes to the run's numbers, never your words. app.js does the counting. */
  let liked = $state(false);
  function like() { liked = true; window.dispatchEvent(new CustomEvent('stp-act', { detail: { act: 'worked', where: 'result' } })); }

  /* A new prompt means a fresh, closed report under it. */
  $effect(() => { report.run; if (front) return; open = false; picked = []; note = ''; status = ''; sent = false; liked = false; });

  const ready = $derived(picked.length > 0 || note.trim().length > 0);
  const preview = $derived(open ? report.text(picked, note, place) : '');
  const issue = $derived(open && core.dev && !RELAY ? report.issueUrl(picked, note, place) : '');

  function pick(r) { picked = picked.includes(r) ? picked.filter((x) => x !== r) : [...picked, r]; }

  /* Once a report is sent, the box empties so the next critique starts fresh (report #7). */
  function done(msg, clear = true) { sent = true; status = msg; if (clear) { picked = []; note = ''; } }

  function send() {
    if (RELAY) {
      sending = true; status = 'Sending...';
      report.relay(picked, note, place).then(
        (n) => { sending = false; done('Sent! It\'s report #' + n + ' on the bug list. Thanks, this helps fix it.'); },
        () => { sending = false; shareOrCopy('Couldn\'t reach the bug list, so '); });
      return;
    }
    shareOrCopy('');
  }

  function shareOrCopy(lead) {
    const text = report.text(picked, note, place);
    const copy = () => {
      if (!navigator.clipboard?.writeText) { status = "This browser can't send it from here. Open \"See exactly what's sent\" and copy it."; return; }
      navigator.clipboard.writeText(text).then(
        () => done((lead ? lead + 'it was copied instead. ' : 'Copied. ') + 'Paste it into a message to whoever shared this app with you. Thanks!'),
        () => { status = "Couldn't copy. Open \"See exactly what's sent\" and copy it."; });
    };
    if (navigator.share) {
      navigator.share({ title: 'JumblePal report', text }).then(
        () => done(lead ? lead + 'it went through your share sheet instead. Thanks!' : 'Sent. Thanks, this helps fix it.'),
        (e) => { if (e?.name !== 'AbortError') copy(); });
    } else copy();
  }
</script>

<div class="report" class:front>
  <div class="rrow">
    {#if !front && ui.statsOn}
      {#if liked}<span class="liked" id="workedDone" role="status">👍 Thanks, counted</span>
      {:else}<button type="button" class="likebtn" id="workedBtn" onclick={like}>👍 Worked great</button>{/if}
    {/if}
    <button type="button" id={id('Btn')} class="reportbtn" aria-expanded={open} aria-controls={id('Box')}
            aria-label={front ? (open ? 'Close report' : 'Something went wrong? Report it') : undefined}
            onclick={() => (open = !open)}>{#if front}<span aria-hidden="true">{open ? '✕' : '🆘'}</span><b>{open ? 'Close' : 'Report'}</b>{:else}{open ? 'Close report' : 'Something went wrong?'}{/if}</button>
  </div>
  {#if open}
    <div class="reportbox" id={id('Box')} transition:slide={{ duration: ms(SPEED.reveal) }}>
      <p class="rhead">What went wrong? Tap any that fit.</p>
      <div class="chips" role="group" aria-label="What went wrong">
        {#each reasons as r}
          <button type="button" aria-pressed={picked.includes(r)} onclick={() => pick(r)}>{r}</button>
        {/each}
      </div>
      <label for={id('Note')}>Anything else? <span>(optional)</span></label>
      <textarea id={id('Note')} rows="2" bind:value={note} placeholder="What did you expect instead?"></textarea>
      <p class="hint">{RELAY ? 'Goes to the app\'s public bug list. ' : ''}Your thoughts, answers, and prompt are never included. Only how the run went: timing, lengths, models, and settings.</p>
      <details class="what">
        <summary>See exactly what's sent</summary>
        <pre id={id('Preview')}>{preview}</pre>
      </details>
      <div class="row">
        <button type="button" class="primary" id={id('Send')} disabled={!ready || sending} onclick={send}>{sending ? 'Sending...' : sent ? 'Send another' : 'Send report'}</button>
        {#if issue}
          <a class="ghlink" id={id('Issue')} href={issue} target="_blank" rel="noopener"
             aria-disabled={!ready} onclick={(e) => { if (!ready) e.preventDefault(); else done('Opened GitHub. Tap Submit there, and the next review picks it up.', false); }}>File a GitHub issue</a>
        {/if}
      </div>
      <p id={id('Status')} class="status" role="status">{status}</p>
    </div>
  {/if}
</div>

<style>
  .report { display: grid; gap: 10px; }
  /* Front: a holster in the quiet footer row (Package B2). The row is a 5 column grid, so the report
     opens full width under it. */
  .report.front, .report.front .rrow { display: contents; }
  .front .reportbtn { display: grid; justify-items: center; align-content: center; gap: 1px; min-width: 0; min-height: 44px; margin: 0; padding: 4px 0;
    font-size: 12px; font-weight: 600; line-height: 1.1; text-decoration: none; }
  .front .reportbtn span { font-size: 16px; line-height: 1; }
  .front .reportbtn b { font-weight: 600; }
  .front .reportbox { grid-column: 1 / -1; margin-top: 4px; }
  .rrow { display: flex; align-items: center; justify-content: flex-end; flex-wrap: wrap; gap: 6px 14px; }
  .likebtn { margin-right: auto; min-height: var(--tap); margin-block: -2px; padding: 6px 14px; border-radius: 999px; font-size: 14px; font-weight: 700; color: var(--accent); background: var(--accent-soft); border: none; }
  .liked { margin-right: auto; font-size: 14px; font-weight: 700; color: var(--ok); }
  .reportbtn { display: inline-flex; align-items: center; background: none; border: none; min-height: var(--tap); margin-block: -6px; padding: 4px 2px; font-size: 14px; color: var(--muted); text-decoration: underline; text-underline-offset: 3px; }
  .reportbox { display: grid; gap: 10px; padding: 14px; border: 1px solid var(--line); border-radius: 14px; background: var(--surface); }
  .rhead { margin: 0; font-weight: 700; }
  label { font-size: 14px; font-weight: 700; }
  label span { font-weight: 400; color: var(--muted); }
  textarea { width: 100%; min-height: 0; font: inherit; font-size: 16px; padding: 10px 12px; border-radius: 10px; border: 1px solid var(--line); background: var(--bg, var(--surface)); color: var(--ink); resize: vertical; box-sizing: border-box; }
  .hint { margin: 0; font-size: 13px; color: var(--muted); }
  .what summary { cursor: pointer; font-size: 14px; color: var(--accent); padding: 10px 0; line-height: 24px; }
  .what pre { margin: 8px 0 0; padding: 10px 12px; max-height: 220px; overflow: auto; white-space: pre-wrap; word-break: break-word; font-size: 12.5px; line-height: 1.45; border-radius: 10px; background: color-mix(in srgb, var(--line) 35%, transparent); }
  .ghlink { font-size: 14px; color: var(--brand); text-decoration: underline; text-underline-offset: 3px; padding: 8px 2px; }
  .ghlink[aria-disabled="true"] { opacity: 0.5; }
</style>
