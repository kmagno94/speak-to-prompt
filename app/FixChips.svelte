<script>
  /* Answer was off? (AGT-62, Slice 1). After you copy your prompt or open your AI, a row under it
     asks how the answer was. Tap what went wrong (up to 2) and you get version 2: the same prompt
     plus one fixed line per pick (lib/fixChips.js). Free, no AI call, nothing saved. Your prompt
     in the box is never changed. A new or changed prompt clears the row. Coming back to this tab
     after a Copy or Open in tap (you went to paste it) glides the row into view. */
  import { onMount, tick, untrack } from 'svelte';
  import { slide } from 'svelte/transition';
  import { xray } from './lib/xray.svelte.js';
  import { FIXES, FIX_MAX, toggleFix, fixLines, versionTwo } from './lib/fixChips.js';
  import { ms, reduceMotion, SPEED } from './lib/motion.js';

  let askedFor = $state(0);   // the prompt run you copied or opened (0: none yet)
  let picks = $state([]);
  let note = $state('');      // the line under Copy version 2
  let copied = $state(false);
  let row = $state(), preview = $state();
  let timer = 0, away = false, lastTap = { id: '', at: 0 };
  const show = $derived(!!xray.prompt && askedFor === xray.run);
  const lines = $derived(fixLines(picks));
  const base = $derived(String(xray.prompt || '').trimEnd());

  function clearCopied() { clearTimeout(timer); copied = false; note = ''; }
  $effect(() => { xray.run; untrack(() => { picks = []; away = false; clearCopied(); }); });

  async function pick(id) {
    const now = Date.now();
    if (lastTap.id === id && now - lastTap.at < 400) return;   // a double tap counts once, not on then off
    lastTap = { id, at: now };
    picks = toggleFix(picks, id);
    if (preview) preview.style.maxHeight = '';
    clearCopied();
    await tick();
    if (preview) preview.scrollTop = preview.scrollHeight;   // the new lines sit at the end
  }
  function copy() {
    const text = versionTwo(xray.prompt, picks);
    const byHand = () => {
      const sel = getSelection(), range = document.createRange();
      preview.style.maxHeight = 'none';
      range.selectNodeContents(preview); sel.removeAllRanges(); sel.addRange(range);
      note = 'Selected. Press and hold, then tap Copy.';
    };
    if (!navigator.clipboard?.writeText) return byHand();
    navigator.clipboard.writeText(text).then(() => {
      clearCopied(); copied = true; note = 'Copied. Paste it into the same chat.';
      timer = setTimeout(() => { copied = false; }, 2200);
    }, byHand);
  }

  /* Bring the after-copy help into view (Kevin, v2.1.112): How was the answer? and Want a record
     of this? sit below the fold, under the sticky dock, so a quick tapper never sees them. Once per
     prompt run, a short beat after a copy (so Copied shows first), the page glides just far enough
     that the Copied line through Save to Notes (or How was the answer?, with the Notes pouch closed, C1) sit above the dock. If it's all already in view,
     nothing moves. A scroll, swipe or key of your own in that beat wins, and the page stays put. */
  let revealedFor = 0, revealTimer = 0, cancelReveal = null;
  function reveal() {
    /* C1: Save to Notes lives in the 📝 Notes pouch on the results belt. With the pouch closed, the glide stops at How was the answer?. */
    const box = document.getElementById('keepBox');
    const keep = box && !box.closest('[hidden]') ? box : row;
    const top = (document.getElementById('status')?.textContent ? document.getElementById('status') : row) || row;
    if (!keep || !top || keep.closest('[hidden]')) return;
    const dock = document.getElementById('nextDock');
    /* AGT-255: while the after-copy strip floats over the dock, its top is the floor. */
    const strip = document.getElementById('afterCopy');
    const floor = (strip ? strip.getBoundingClientRect().top : dock && !dock.classList.contains('away') ? dock.getBoundingClientRect().top : innerHeight) - 12;
    const t = top.getBoundingClientRect().top, b = keep.getBoundingClientRect().bottom;
    if (t >= 0 && b <= floor) return;
    const by = Math.min(b - floor, t - 12);   // never push the top of the help off the screen
    if (Math.abs(by) < 4) return;
    scrollBy({ top: by, behavior: reduceMotion ? 'auto' : 'smooth' });
  }
  function revealSoon() {
    if (revealedFor === xray.run) return;
    revealedFor = xray.run;
    clearTimeout(revealTimer); cancelReveal?.();
    const stop = () => { clearTimeout(revealTimer); cancelReveal?.(); };
    const opts = { passive: true, capture: true };
    addEventListener('wheel', stop, opts); addEventListener('touchmove', stop, opts); addEventListener('keydown', stop, opts);
    cancelReveal = () => { removeEventListener('wheel', stop, opts); removeEventListener('touchmove', stop, opts); removeEventListener('keydown', stop, opts); cancelReveal = null; };
    revealTimer = setTimeout(async () => { cancelReveal?.(); await tick(); if (document.visibilityState === 'visible') reveal(); }, ms(700) || 300);
  }

  onMount(() => {
    const tapped = (e) => {
      const hit = e.target.closest?.('#copy, #copyNote, #goesCopy, #dockSave, .openrow a');
      if (!hit || !xray.prompt) return;
      askedFor = xray.run;
      away = true;
      if (!hit.matches('.openrow a')) revealSoon();
    };
    const back = () => {
      if (document.visibilityState !== 'visible' || !away || !row) return;
      away = false;
      row.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'center' });
    };
    document.addEventListener('click', tapped);
    document.addEventListener('visibilitychange', back);
    return () => { clearTimeout(timer); clearTimeout(revealTimer); cancelReveal?.(); document.removeEventListener('click', tapped); document.removeEventListener('visibilitychange', back); };
  });
</script>

{#if show}
  <section class="fix" id="fixRow" aria-labelledby="fixHead" bind:this={row} transition:slide={{ duration: ms(SPEED.reveal) }}>
    <h3 id="fixHead">How was the answer?</h3>
    <p class="sub">If it missed, tap what went wrong (up to {FIX_MAX}). Free, no extra AI use.</p>
    <div class="chips" role="group" aria-labelledby="fixHead">
      {#each FIXES as f (f.id)}
        <button type="button" class="fixchip" data-fix={f.id} aria-pressed={picks.includes(f.id)}
          disabled={picks.length >= FIX_MAX && !picks.includes(f.id)} onclick={() => pick(f.id)}>{f.label}</button>
      {/each}
    </div>
    {#if lines.length}
      <div class="two" id="fixTwo" transition:slide={{ duration: ms(SPEED.reveal) }}>
        <p class="twohead"><b>Version 2</b> <span>New lines are highlighted.</span></p>
        <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
        <pre id="fixText" tabindex="0" aria-label="Version 2 of your prompt" bind:this={preview}>{base + '\n\n'}<mark>{lines.join('\n')}</mark></pre>
        <button type="button" class="primary" id="fixCopy" onclick={copy}>{copied ? '✓ Copied' : 'Copy version 2'}</button>
        <p class="said" role="status">{note}</p>
      </div>
    {/if}
  </section>
{/if}

<style>
  .fix { display: grid; gap: var(--sp-2); margin: var(--sp-3) 0; min-width: 0; }
  h3 { margin: 0; font-size: var(--fs-md); color: var(--ink); }
  p { margin: 0; font-size: var(--fs-sm); line-height: 1.4; color: var(--ink); }
  .sub, .twohead span { opacity: 0.8; }
  .fixchip { min-height: 48px; padding: var(--sp-2) var(--sp-4); border-radius: var(--r-pill); border: 2px solid transparent; background: var(--accent-soft); color: var(--accent); font-size: var(--fs-sm); font-weight: 700; }
  .fixchip[aria-pressed='true'] { border-color: var(--accent); }
  .fixchip[aria-pressed='true']::before { content: '✓ '; }
  .fixchip:disabled { opacity: 0.45; }
  .fixchip:active:not(:disabled) { transform: scale(0.97); }
  .two { display: grid; gap: var(--sp-2); min-width: 0; padding: var(--sp-3) var(--sp-4); border-radius: var(--r-md); background: var(--accent-soft); }
  pre { margin: 0; max-height: 14em; overflow: auto; white-space: pre-wrap; overflow-wrap: anywhere; padding: var(--sp-3); border-radius: var(--r-md); background: var(--surface); color: var(--ink); font: inherit; font-size: var(--fs-sm); line-height: 1.45; }
  mark { background: #ffe58a; color: #1d1b16; font-weight: 700; border-radius: 3px; box-decoration-break: clone; -webkit-box-decoration-break: clone; }
  .said:empty { display: none; }
</style>
