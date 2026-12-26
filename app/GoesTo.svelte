<script>
  /* Where's it going? (AGT-89, Slice 1). When your words say the answer is headed somewhere (a
     text, an email, a notes checklist, a spreadsheet), a card under the prompt has that place
     already picked and copies your prompt plus one line (lib/goesTo.js) so the answer pastes
     clean there. Free, on the phone, no AI call, nothing saved. Your prompt in the box is never
     changed, and a new prompt starts from your new words. */
  import { tick, untrack, onDestroy } from 'svelte';
  import { slide } from 'svelte/transition';
  import { xray } from './lib/xray.svelte.js';
  import { PLACES, goesTo, placeVersion } from './lib/goesTo.js';
  import { ms, SPEED } from './lib/motion.js';

  const found = $derived(xray.prompt ? (xray.run, goesTo(xray.raw)) : null);
  let picked = $state('');    // your tap, when it differs from the guess
  let note = $state('');      // the line under Copy paste-ready version
  let copied = $state(false);
  let whole = $state(false);  // no clipboard: the whole version shows so it can be copied by hand
  let box = $state();
  let timer = 0;
  const place = $derived(PLACES.find((p) => p.id === (picked || found)));

  function clearCopied() { clearTimeout(timer); copied = false; note = ''; whole = false; }
  $effect(() => { xray.run; untrack(() => { picked = ''; clearCopied(); }); });
  $effect(() => { xray.prompt; untrack(clearCopied); });   // a changed prompt has not been copied yet
  onDestroy(() => clearTimeout(timer));

  function pick(id) { if (id !== place.id) { picked = id; clearCopied(); } }
  function copy() {
    const text = placeVersion(xray.prompt, place.id);
    const byHand = async () => {
      whole = true;
      await tick();
      const sel = getSelection(), range = document.createRange();
      range.selectNodeContents(box.querySelector('#goesText')); sel.removeAllRanges(); sel.addRange(range);
      note = 'Selected. Press and hold, then tap Copy.';
    };
    if (!navigator.clipboard?.writeText) return byHand();
    navigator.clipboard.writeText(text).then(() => {
      clearCopied(); copied = true; note = 'Copied. Paste it into your AI.';
      window.dispatchEvent(new CustomEvent('stp-copied', { detail: { how: 'copy' } }));   /* AGT-255: the after-copy strip */
      timer = setTimeout(() => { copied = false; }, 2200);
    }, byHand);
  }
</script>

{#if found && place}
  <section class="goes" id="goesCard" aria-labelledby="goesHead" bind:this={box} transition:slide={{ duration: ms(SPEED.reveal) }}>
    <h3 id="goesHead">📋 Where's the answer going?</h3>
    <p>Get an answer that pastes clean into {place.into}. Free, no extra AI use.</p>
    <div class="places" role="group" aria-label="Where the answer is going">
      {#each PLACES as p (p.id)}
        <button type="button" data-place={p.id} aria-pressed={p.id === place.id} onclick={() => pick(p.id)}>{p.label}</button>
      {/each}
    </div>
    <p class="adds">Adds this line to the end: <mark id="goesLine">{place.line}</mark></p>
    {#if whole}<pre id="goesText">{placeVersion(xray.prompt, place.id)}</pre>{/if}
    <button type="button" class="primary" id="goesCopy" onclick={copy}>{copied ? '✓ Copied' : 'Copy paste-ready version'}</button>
    <p class="said" role="status">{note}</p>
  </section>
{/if}

<style>
  .goes { display: grid; gap: var(--sp-2); margin: var(--sp-3) 0 var(--sp-2); padding: var(--sp-3) var(--sp-4); border-radius: var(--r-md); background: var(--accent-soft); min-width: 0; }
  h3 { margin: 0; font-size: var(--fs-md); color: var(--ink); }
  p { margin: 0; font-size: var(--fs-sm); line-height: 1.4; color: var(--ink); }
  /* Two even columns on a phone, one row of four on a wide screen (review 11/30: was three ragged rows). */
  .places { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--sp-2); }
  @media (min-width: 700px) { .places { grid-template-columns: repeat(4, minmax(0, 1fr)); } }
  .places button { min-height: 48px; padding: var(--sp-2) var(--sp-3); border-radius: var(--r-pill); border: 2px solid transparent; background: var(--surface); color: var(--accent); font-size: var(--fs-sm); font-weight: 700; }
  .places button[aria-pressed='true'] { border-color: var(--accent); }
  .places button[aria-pressed='true']::before { content: '✓ '; }
  .places button:active { transform: scale(0.97); }
  mark { background: #ffe58a; color: #1d1b16; font-weight: 700; border-radius: 3px; box-decoration-break: clone; -webkit-box-decoration-break: clone; }
  pre { margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; padding: var(--sp-3); border-radius: var(--r-md); background: var(--surface); color: var(--ink); font: inherit; font-size: var(--fs-sm); line-height: 1.45; }
  #goesCopy { scroll-margin-bottom: 110px; }
  .said:empty { display: none; }
</style>
