<script>
  /* The bar on top of big and simple mode until it is kept (v2.1.76). From Preview it: Keep it on or
     Go back (to More options, where you were). From the #simple link: Keep it on or Not now (stays on for
     this tab). Keep it on saves one flag in this browser, so big mode opens every visit; Exit big mode at
     the bottom turns it off again. */
  import { tick } from 'svelte';
  import { ui } from './lib/ui.svelte.js';
  import { keepSimple, exitSimple } from './lib/simple.js';
  let hidden = $state(false), saved = $state(false);
  function keep() { keepSimple(); ui.simpleKept = true; saved = true; }
  async function back() {
    exitSimple();
    ui.simple = false; ui.simplePreview = false; ui.simpleKept = false;
    await tick();
    const more = document.getElementById('moreOpts'), card = document.getElementById('simplePick');
    if (more) more.open = true;
    card?.scrollIntoView({ block: 'center' });
  }
  /* A new big mode visit (Exit, then Preview again) starts with the bar showing. */
  $effect(() => { if (!ui.simple) { hidden = false; saved = false; } });
</script>

{#if ui.simple && saved}
  <div class="simbar" id="simpleBar" role="status">
    <p>Saved. Big and simple mode opens every time in this browser. <b>Exit big mode</b> at the bottom turns it off.</p>
    <div class="row"><button type="button" class="primary" id="simpleOk" onclick={() => (saved = false)}>OK</button></div>
  </div>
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
  .simbar button { min-height: 56px; font-size: 20px; padding: 0 20px; }
</style>
