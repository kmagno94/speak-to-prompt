<script>
  /* The soft tip line under the prompt (AGT-18 slice 2): see lib/tipnudge.svelte.js for when. */
  import { tipNudge } from './lib/tipnudge.svelte.js';
  import { TIP_URL } from './lib/tip.js';
  import { ui } from './lib/ui.svelte.js';
</script>

{#if TIP_URL && tipNudge.show && !ui.simple}
  <p class="tipnudge" id="tipNudge">Did that unjumble things? <a class="tiplink" href={TIP_URL} target="_blank" rel="noopener" onclick={() => tipNudge.end()}>Keep the pal caffeinated ☕</a><button type="button" class="x" id="tipNudgeClose" aria-label="Hide this for good" onclick={() => tipNudge.end()}>✕</button></p>
{/if}

<style>
  .tipnudge { margin: 4px 0 0; display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; font-size: 15px; color: var(--muted); }
  .x { min-height: var(--tap); min-width: var(--tap); padding: 0; border: 0; border-radius: 999px; background: transparent; color: var(--muted); font-size: 15px; margin-left: auto; }
  .x:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; }
</style>
