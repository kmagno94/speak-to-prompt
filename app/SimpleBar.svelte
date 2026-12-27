<script>
  /* The bar on top of big and simple mode until it is kept (v2.1.76). From Preview it: Keep it on or
     Go back (to More options, where you were). From the #simple link: Keep it on or Not now (stays on for
     this tab). Keep it on saves one flag in this browser, so big mode opens every visit; Exit big mode at
     the bottom turns it off again. */
  import { tick } from 'svelte';
  import { fade } from 'svelte/transition';
  import { ms, SPEED } from './lib/motion.js';
  import { ui, setMoreTab } from './lib/ui.svelte.js';
  import { keepSimple, exitSimple } from './lib/simple.js';
  import { walk } from './lib/walk.svelte.js';
  let hidden = $state(false), saved = $state(false);
  /* v2.1.127: the Saved note is a small toast that fades on its own (copy-check: words can be shorter). */
  let toastTm;
  function keep() { keepSimple(); if (walk.kept) walk.keepOn(false); /* one way in every time: the last one you picked */ ui.simpleKept = true; saved = true; clearTimeout(toastTm); toastTm = setTimeout(() => (saved = false), 3200); }
  async function back() {
    exitSimple();
    ui.simple = false; ui.simplePreview = false; ui.simpleKept = false;
    await tick();
    const more = document.getElementById('moreOpts'), card = document.getElementById('simplePick');
    setMoreTab('look', false);   /* #114: Big and simple mode lives on the Look tab */
    if (more) more.open = true;
    await tick();
    card?.scrollIntoView({ block: 'center' });
  }
  /* A new big mode visit (Exit, then Preview again) starts with the bar showing. */
  $effect(() => { if (!ui.simple) { hidden = false; saved = false; } });
</script>

{#if ui.simple && saved}
  <div class="simtoast" id="simpleBar" role="status" out:fade={{ duration: ms(SPEED.reveal) }}>Saved. Big mode opens every time in this browser.</div>
{:else if ui.simple && !ui.simpleKept && !hidden}
  <div class="simbar" id="simpleBar" role="region" aria-label="Big and simple mode">
    <p>{ui.simplePreview ? '👀 This is big and simple mode. Like it?' : 'Big and simple mode is on for this tab.'}</p>
    <div class="row">
      <button type="button" class="primary" id="simpleKeep" onclick={keep}>Keep it on</button>
      {#if ui.simplePreview}
        <button type="button" id="simpleBack" onclick={back}>Go back</button>
      {:else}
        <button type="button" id="simpleNotNow" onclick={() => (hidden = true)}>Not now</button>
      {/if}
    </div>
  </div>
{/if}

<style>
  .simbar { display: flex; flex-direction: column; gap: 10px; padding: 14px 16px; margin: 0 0 12px;
    border: 2px solid var(--accent); border-radius: var(--r-md); background: var(--accent-soft); color: var(--ink); }
  .simbar p { margin: 0; font-size: 20px; line-height: 1.35; }
  .simtoast { position: fixed; z-index: 70; left: 50%; top: calc(14px + env(safe-area-inset-top, 0px)); translate: -50% 0; max-width: calc(100vw - 32px);
    padding: 12px 18px; border-radius: 999px; background: var(--ink); color: var(--card); font-size: 17px; font-weight: 700; text-align: center;
    box-shadow: 0 6px 18px rgba(0, 0, 0, 0.18); }
  .simbar button { min-height: 56px; font-size: 20px; padding: 0 20px; }
</style>
