<script>
  /* ⚡ Quick Find chips (#103, 12/10): the five finds as one row, last used first (round 5). The same
     row shows in the ⚡ Quick Find sheet and in 🧭 Start (two doors); Slice 2's Launchpad reuses it. */
  import { food } from './lib/food.svelte.js';

  let { onpick = () => {}, id = '' } = $props();
</script>

<div class="chips" id={id || undefined} role="group" aria-label="Quick Finds">
  {#each food.chips as f (f.id)}
    <button type="button" class="qf" data-find={f.id} onclick={() => onpick(f.id)}><span aria-hidden="true">{f.emoji}</span> {f.label}</button>
  {/each}
</div>

<style>
  .chips { display: flex; flex-wrap: wrap; gap: 8px; min-width: 0; }
  .qf { display: inline-flex; align-items: center; gap: 6px; min-height: 44px; padding: 6px 14px; border-radius: 999px; font-size: 15px; font-weight: 700; color: var(--ink); background: var(--accent-soft); border: 1.5px solid transparent; }
  .qf:active { transform: scale(0.97); }
  @media (prefers-reduced-motion: reduce) { .qf:active { transform: none; } }
</style>
