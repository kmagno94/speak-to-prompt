<script>
  /* 🗂️ The Pocket row under a finished prompt (v2.1.179, Kevin 12/18: "I don't want it to be buried into the 3 dots").
     Two buttons, right under the prompt box, on every finished prompt:
     - 🗂️ Pocket · N opens the Pocket (just 🗂️ Pocket while it's off).
     - 📌 Keep in Pocket keeps the prompt and its 📝 note (v2.1.176: kept only on a tap). Once kept it says
       ✓ In your Pocket. With the Pocket off, it opens the Pocket at Turn on Pocket and keeps this prompt once it's on.
     A prompt built from a Pocket thought (Build it) is kept by itself, so it shows as kept already. */
  import { pocket } from './lib/pocket.svelte.js';
  import { ui } from './lib/ui.svelte.js';

  let { onopen = () => {} } = $props();
  const show = $derived(ui.ready && !!pocket.current);
</script>

{#if show}
  <div class="pkeep" id="pocketKeepRow">
    <button type="button" class="door" class:on={pocket.on} id="pocketResult" aria-haspopup="dialog" aria-label={pocket.on ? 'Open Pocket, ' + pocket.n + (pocket.n === 1 ? ' thing' : ' things') : 'Open Pocket'} onclick={onopen}>🗂️<span class="w">&nbsp;Pocket</span>{#if pocket.on}<span class="n" aria-hidden="true">&nbsp;· {pocket.n}</span>{/if}</button>
    {#if pocket.keptNow}
      <button type="button" class="kept" id="pocketKeep" data-kept="1" onclick={onopen}>✓ In your Pocket</button>
    {:else}
      <button type="button" class="keep" id="pocketKeep" data-kept="0" onclick={() => pocket.keepOrAsk()}>📌 Keep in Pocket</button>
    {/if}
  </div>
{/if}

<style>
  .pkeep { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin: 8px 0 2px; min-width: 0; }
  button { min-height: var(--tap, 44px); padding: 6px 14px; border-radius: 999px; font-size: 15px; font-weight: 700; max-width: 100%; white-space: nowrap; }
  .door { color: var(--ink); background: var(--surface); border: 1.5px solid var(--line); }
  .door.on { border-color: color-mix(in srgb, var(--accent) 45%, transparent); background: var(--accent-soft); }
  .door .n { color: var(--muted); }
  .keep { color: var(--accent); background: var(--surface); border: 1.5px solid color-mix(in srgb, var(--accent) 40%, transparent); }
  .kept { color: var(--muted); background: transparent; border: 1px solid var(--line); }
  /* Small phones (320): the door drops its word (the 🗂️ and count stay, the label says Open Pocket), so both share one row. */
  @media (max-width: 359px) { .door .w { display: none; } button { padding: 6px 12px; } }
  button:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; }
</style>
