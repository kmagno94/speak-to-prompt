<script>
  /* First time? up top (lib/firsttime.svelte.js): a big button at the top of the input card
     that pops in once Start here's halo is done, with Got it to tuck it back down to the small
     First time? link for good. The App's helpers row hides that link while this shows. */
  import { onMount } from 'svelte';
  import { scale } from 'svelte/transition';
  import { backOut } from 'svelte/easing';
  import { firstTime } from './lib/firsttime.svelte.js';
  import { startHere } from './lib/starthere.svelte.js';
  import { ms } from './lib/motion.js';

  let { onopen } = $props();
  /* StartHere decides whether to play in its own onMount; wait a beat so this never flashes in first. */
  let ready = $state(false);
  onMount(() => { const t = setTimeout(() => (ready = true), 0); return () => clearTimeout(t); });
  const show = $derived(ready && firstTime.big && !startHere.active);
  /* v2.1.119: Start here just played all the way through with no tap, so this is someone looking
     around: open the walkthrough for them, once per browser. If they tapped in first, they've
     already started, so it only waits up top. */
  let sawPlay = false;
  $effect(() => {
    if (startHere.active) { sawPlay = true; return; }
    if (show && sawPlay && startHere.ended === 'time' && firstTime.autoOnce()) setTimeout(() => onopen(), 450);
  });
</script>

{#if show}
  <div class="ftbig" id="firstTimeCard" role="region" aria-label="First time here" transition:scale={{ start: 0.85, duration: ms(420), easing: backOut }}>
    <button type="button" class="ftgo" id="firstTimeBig" onclick={onopen}>
      <span class="hand" aria-hidden="true">👋</span>
      <span class="words"><b>First time? Start here</b><small>See how it works with one example, then try it yourself.</small></span>
      <span class="go" aria-hidden="true">›</span>
    </button>
    <button type="button" class="ftgot" id="firstTimeGot" onclick={() => firstTime.dismiss()}>Got it</button>
  </div>
{/if}

<style>
  .ftbig { display: flex; flex-direction: column; align-items: stretch; gap: 4px; transform-origin: top center; }
  .ftgo {
    width: 100%; display: flex; align-items: center; gap: 12px; text-align: left;
    min-height: 64px; padding: 12px 16px; border-radius: var(--r-md, 14px);
    background: var(--accent-soft); color: var(--ink); border: 2px solid var(--accent);
    box-shadow: 0 0 0 0 var(--halo-glow);
  }
  .hand { font-size: 28px; line-height: 1; }
  .words { display: grid; gap: 2px; flex: 1; }
  .words b { font-size: var(--fs-lg, 19px); line-height: 1.2; color: var(--ink); }
  .words small { font-size: 14px; color: var(--muted); line-height: 1.35; }
  .go { font-size: 28px; line-height: 1; color: var(--accent); }
  .ftgot {
    flex: none; align-self: flex-end; min-height: 40px; padding: 8px 12px; border-radius: 999px;
    background: transparent; border: 1px solid var(--line); color: var(--muted); font-size: 14px; font-weight: 700;
  }
  @media (prefers-reduced-motion: no-preference) {
    .ftgo { animation: ft-glow 1.6s ease-out 0.35s 2; }
    .hand { display: inline-block; animation: ft-wave 1.2s ease-in-out 0.4s 2; transform-origin: 70% 80%; }
    @keyframes ft-glow { 0% { box-shadow: 0 0 0 0 var(--halo-glow); } 60% { box-shadow: 0 0 0 10px transparent; } 100% { box-shadow: 0 0 0 0 transparent; } }
    @keyframes ft-wave { 0%, 100% { rotate: 0deg; } 20%, 60% { rotate: 16deg; } 40%, 80% { rotate: -8deg; } }
  }
</style>
