<script>
  /* 📌 Keep in Pocket (v2.1.176, Kevin 12/18): with Pal's Pocket on, a finished prompt is kept only when you tap this,
     so the 12 spots hold what you chose. It keeps the prompt and its 📝 note. Once kept it says so, and a tap opens the
     Pocket. A prompt built from a Pocket thought (Build it) is kept by itself, so it shows as kept already. */
  import { pocket } from './lib/pocket.svelte.js';
  import { ui } from './lib/ui.svelte.js';

  let { onopen = () => {} } = $props();
  const show = $derived(pocket.on && ui.ready && !!pocket.current);
</script>

{#if show}
  <div class="pkeep" id="pocketKeepRow">
    {#if pocket.keptNow}
      <button type="button" class="kept" id="pocketKeep" data-kept="1" onclick={onopen}>✓ In your Pocket <span aria-hidden="true">›</span></button>
    {:else}
      <button type="button" class="keep" id="pocketKeep" data-kept="0" onclick={() => pocket.keepNow()}>📌 Keep in Pocket</button>
    {/if}
  </div>
{/if}

<style>
  .pkeep { display: flex; justify-content: flex-end; margin: 6px 0 2px; min-width: 0; }
  button { min-height: var(--tap, 44px); padding: 6px 14px; border-radius: 999px; font-size: 14px; font-weight: 700; max-width: 100%; }
  .keep { color: var(--accent); background: var(--surface); border: 1px solid color-mix(in srgb, var(--accent) 40%, transparent); }
  .kept { color: var(--muted); background: transparent; border: 1px solid var(--line); }
</style>
