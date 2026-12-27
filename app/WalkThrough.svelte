<script>
  /* Walk me through it (AGT-169, Slice 1). When your words are a hands-on job (set up a router,
     fix a faucet, bake bread), a card under the prompt offers a step by step version: the same
     prompt plus fixed lines (lib/fixChips.js) that make your AI give one step and wait. Free,
     on the phone, no AI call, nothing saved. Your prompt in the box is never changed, and a new
     prompt starts the card closed again. */
  import { tick, untrack, onDestroy } from 'svelte';
  import { slide } from 'svelte/transition';
  import { xray } from './lib/xray.svelte.js';
  import { handsOn } from './lib/coach.js';
  import { WALK_LINES, walkVersion } from './lib/fixChips.js';
  import { ms, reduceMotion, SPEED } from './lib/motion.js';

  let open = $state(false);
  let note = $state('');      // the line under Copy step by step version
  let copied = $state(false);
  let preview = $state(), box = $state();
  let timer = 0, lastTap = 0;
  const show = $derived(!!xray.prompt && (xray.run, handsOn(xray.raw)));
  const base = $derived(String(xray.prompt || '').trimEnd());

  function clearCopied() { clearTimeout(timer); copied = false; note = ''; }
  $effect(() => { xray.run; untrack(() => { open = false; clearCopied(); }); });
  $effect(() => { xray.prompt; untrack(clearCopied); });   // a changed prompt has not been copied yet
  onDestroy(() => clearTimeout(timer));

  async function toggle() {
    const now = Date.now();
    if (now - lastTap < 400) return;   // a double tap counts once, not open then shut
    lastTap = now;
    open = !open;
    clearCopied();
    if (!open) return;
    await tick();
    if (preview) preview.scrollTop = preview.scrollHeight;   // the new lines sit at the end
    /* once it has slid open, bring the Copy button clear of the bottom bar */
    setTimeout(() => box?.querySelector('#walkCopy')?.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'nearest' }), ms(270));
  }
  function copy() {
    const byHand = () => {
      const sel = getSelection(), range = document.createRange();
      preview.style.maxHeight = 'none';
      range.selectNodeContents(preview); sel.removeAllRanges(); sel.addRange(range);
      note = 'Selected. Press and hold, then tap Copy.';
    };
    if (!navigator.clipboard?.writeText) return byHand();
    navigator.clipboard.writeText(walkVersion(xray.prompt)).then(() => {
      clearCopied(); copied = true; note = 'Copied. Paste it into your AI.';
      timer = setTimeout(() => { copied = false; }, 2200);
    }, byHand);
  }
</script>

{#if show}
  <section class="walk" id="walkCard" aria-labelledby="walkHead" bind:this={box} transition:slide={{ duration: ms(SPEED.reveal) }}>
    <h3 id="walkHead">🪜 Walk me through it</h3>
    <p>Want the AI to give one step at a time and wait for you? Free, no extra AI use.</p>
    <button type="button" class="show" id="walkShow" aria-pressed={open} onclick={toggle}>Show step by step version</button>
    {#if open}
      <div class="ver" transition:slide={{ duration: ms(SPEED.reveal) }}>
        <p><b>Step by step version</b> <span>New lines are highlighted.</span></p>
        <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
        <pre id="walkText" tabindex="0" aria-label="Step by step version of your prompt" bind:this={preview}>{base + '\n\n'}<mark>{WALK_LINES}</mark></pre>
        <button type="button" class="primary" id="walkCopy" onclick={copy}>{copied ? '✓ Copied' : 'Copy step by step version'}</button>
        <p class="said" role="status">{note}</p>
      </div>
    {/if}
  </section>
{/if}

<style>
  .walk { display: grid; gap: var(--sp-2); margin: var(--sp-3) 0 var(--sp-2); padding: var(--sp-3) var(--sp-4); border-radius: var(--r-md); background: var(--accent-soft); min-width: 0; }
  h3 { margin: 0; font-size: var(--fs-md); color: var(--ink); }
  p { margin: 0; font-size: var(--fs-sm); line-height: 1.4; color: var(--ink); }
  span { opacity: 0.8; }
  .show { justify-self: start; min-height: 48px; padding: var(--sp-2) var(--sp-4); border-radius: var(--r-pill); border: 2px solid transparent; background: var(--surface); color: var(--accent); font-size: var(--fs-sm); font-weight: 700; }
  .show[aria-pressed='true'] { border-color: var(--accent); }
  .show[aria-pressed='true']::before { content: '✓ '; }
  .show:active { transform: scale(0.97); }
  .ver { display: grid; gap: var(--sp-2); min-width: 0; }
  pre { margin: 0; max-height: 14em; overflow: auto; white-space: pre-wrap; overflow-wrap: anywhere; padding: var(--sp-3); border-radius: var(--r-md); background: var(--surface); color: var(--ink); font: inherit; font-size: var(--fs-sm); line-height: 1.45; }
  mark { background: #ffe58a; color: #1d1b16; font-weight: 700; border-radius: 3px; box-decoration-break: clone; -webkit-box-decoration-break: clone; }
  #walkCopy { scroll-margin-bottom: 110px; }
  .said:empty { display: none; }
</style>
