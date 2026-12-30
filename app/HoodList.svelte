<script>
  /* 🔧 Under the hood's lines (AGT-299), drawn the same in the cooking show and on the recipe card: each real step, the model
     on it and its time. Step names, notes and model names only (lib/cook.svelte.js), never anything typed. */
  import { onMount } from 'svelte';
  import { HOOD_STEPS, HOOD_NOTES, hoodSecs } from './lib/cook.svelte.js';
  let { log } = $props();
  let now = $state(Date.now());
  onMount(() => { const t = setInterval(() => { if (log.some((r) => r.secs == null)) now = Date.now(); }, 500); return () => clearInterval(t); });
</script>

<ol>
  {#each log as r, i (i)}
    <li data-step={r.step} data-on={r.secs == null ? '1' : undefined}>
      <b>{HOOD_STEPS[r.step]}</b>{#if r.model}{' · '}{r.model}{/if}{' · '}<span class="t">{hoodSecs(r, now)}</span>
      {#if HOOD_NOTES[r.note]}<small>{HOOD_NOTES[r.note]}</small>{/if}
    </li>
  {/each}
</ol>

<style>
  ol { margin: 0; padding: 0; list-style: none; display: grid; gap: 8px; font-size: 14px; line-height: 1.35; color: var(--ink); }
  li { overflow-wrap: anywhere; }
  li[data-on] b { color: var(--coral); }
  .t { font-variant-numeric: tabular-nums; white-space: nowrap; }
  small { display: block; font-size: 13px; color: var(--muted); }
</style>
