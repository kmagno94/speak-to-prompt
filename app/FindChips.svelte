<script>
  /* ⚡ Quick Find chips (#103, 12/10): the six finds as one row, last used first (round 5). The same
     row shows in the ⚡ Quick Find sheet and in 🧭 Start (two doors); Slice 2's Launchpad reuses it.
     big: the sheet's, two across like Car mode (v2.1.235). */
  import { food } from './lib/food.svelte.js';

  let { onpick = () => {}, id = '', big = false } = $props();
</script>

<div class="chips" class:big id={id || undefined} role="group" aria-label="Quick Finds">
  {#each food.chips as f (f.id)}
    <button type="button" class="qf" data-find={f.id} onclick={() => onpick(f.id)}><span aria-hidden="true">{f.emoji}</span> {f.label}</button>
  {/each}
</div>

<style>
  .chips { display: flex; flex-wrap: wrap; gap: 8px; min-width: 0; }
  .qf { display: inline-flex; align-items: center; gap: 6px; min-height: 44px; padding: 6px 14px; border-radius: 999px; font-size: 15px; font-weight: 700; color: var(--ink); background: var(--accent-soft); border: 1.5px solid transparent; }
  .big { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
  .big .qf { display: grid; place-items: center; align-content: center; gap: 4px; min-height: 92px; padding: 8px; border-radius: 20px; font-size: 18px; font-weight: 800; text-align: center; background: var(--card); border: 2px solid var(--card-edge); }
  .big .qf span { font-size: 30px; line-height: 1; }
  .qf:active { transform: scale(0.97); }
  @media (prefers-reduced-motion: reduce) { .qf:active { transform: none; } }
</style>
