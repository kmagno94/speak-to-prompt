<script>
  /* 🗺️ Open in Maps (#103), under a prompt built in food mode. Follows the #83 / #85 card pattern:
     free, on the phone, no key and no Gemini call, and the prompt itself never changes. Always
     Google Maps, one link for everyone. The search comes from the taps, or from Read for key
     users who talked it out, or from the on-phone word list (lib/food.js). */
  import { slide } from 'svelte/transition';
  import { xray } from './lib/xray.svelte.js';
  import { food } from './lib/food.svelte.js';
  import { mapsUrl } from './lib/food.js';
  import { ms } from './lib/motion.js';

  const q = $derived(food.active && xray.prompt ? (xray.run, food.query(xray.raw)) : '');
</script>

{#if q}
  <section class="maps" id="foodMaps" aria-labelledby="foodMapsHead" transition:slide={{ duration: ms(250) }}>
    <h3 id="foodMapsHead">🗺️ Find it on the map</h3>
    <p>Paste your prompt into your AI for picks, then see what's open in Google Maps. Free, no extra AI use.</p>
    <p class="adds">Searches for: <mark id="foodMapsQuery">{q}</mark></p>
    <a class="primary go" id="foodMapsGo" href={mapsUrl(q)} target="_blank" rel="noopener noreferrer">🗺️ Open in Maps</a>
  </section>
{/if}

<style>
  .maps { display: grid; gap: var(--sp-2); margin: var(--sp-3) 0 var(--sp-2); padding: var(--sp-3) var(--sp-4); border-radius: var(--r-md); background: var(--accent-soft); min-width: 0; }
  h3 { margin: 0; font-size: var(--fs-md); color: var(--ink); }
  p { margin: 0; font-size: var(--fs-sm); line-height: 1.4; color: var(--ink); }
  mark { background: #ffe58a; color: #1d1b16; font-weight: 700; border-radius: 3px; box-decoration-break: clone; -webkit-box-decoration-break: clone; }
  .go { display: flex; align-items: center; justify-content: center; min-height: 48px; padding: var(--sp-2) var(--sp-4); border-radius: var(--r-pill); background: var(--accent); color: var(--accent-ink); font-weight: 700; text-decoration: none; scroll-margin-bottom: 110px; }
  .go:active { transform: scale(0.97); }
</style>
