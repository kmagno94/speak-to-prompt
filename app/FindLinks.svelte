<script>
  /* ⚡ Quick Find links (#103), under a prompt built in find mode (Go deeper with AI, or Talk it out).
     Follows the #83 / #85 card pattern: free, on the phone, no key and no Gemini call, and the prompt
     itself never changes. The search comes from the taps, or from Read for key users who talked it
     out, or from the on-phone word list (lib/finds.js). Food gets 🗺️ Open in Maps, Amazon gets
     🛒 Open in Amazon plus 🔍 Compare on Google Shopping, and so on. */
  import { slide } from 'svelte/transition';
  import { xray } from './lib/xray.svelte.js';
  import { food } from './lib/food.svelte.js';
  import { ms, SPEED } from './lib/motion.js';

  const q = $derived(food.active && xray.prompt ? (xray.run, food.query(xray.raw)) : '');
  const links = $derived(q ? food.links(q, xray.raw) : []);
  const head = { food: '🗺️ Find it on the map', amazon: '🛒 Find it on Amazon', activity: '🗺️ Find it on the map', nearby: '🏪 Find it nearby', youtube: '▶️ Find it on YouTube', road: '🛣️ Find it up ahead' };
</script>

{#if q}
  <section class="maps" id="findLinks" data-find={food.kind} aria-labelledby="findLinksHead" transition:slide={{ duration: ms(SPEED.reveal) }}>
    <h3 id="findLinksHead">{head[food.kind]}</h3>
    <p>Paste your prompt into your AI for picks, then search here. Free, no extra AI use.</p>
    <p class="adds">Searches for: <mark id="findLinksQuery">{q}</mark></p>
    {#each links as l, i (l.id)}
      <a class={i ? 'also' : 'primary go'} id={i ? 'findLinksGo' + (i + 1) : 'findLinksGo'} data-link={l.id} href={l.url} target="_blank" rel="noopener noreferrer">{l.label}</a>
    {/each}
    {#if food.find.after}<p id="findLinksAfter">{food.find.after}</p>{/if}
  </section>
{/if}

<style>
  .maps { display: grid; gap: var(--sp-2); margin: var(--sp-3) 0 var(--sp-2); padding: var(--sp-3) var(--sp-4); border-radius: var(--r-md); background: var(--accent-soft); min-width: 0; }
  h3 { margin: 0; font-size: var(--fs-md); color: var(--ink); }
  p { margin: 0; font-size: var(--fs-sm); line-height: 1.4; color: var(--ink); }
  mark { background: #ffe58a; color: #1d1b16; font-weight: 700; border-radius: 3px; box-decoration-break: clone; -webkit-box-decoration-break: clone; }
  .go { display: flex; align-items: center; justify-content: center; min-height: 48px; padding: var(--sp-2) var(--sp-4); border-radius: var(--r-pill); background: var(--accent); color: var(--accent-ink); font-weight: 700; text-decoration: none; scroll-margin-bottom: 110px; }
  .go:active { transform: scale(0.97); }
  .also { display: flex; align-items: center; justify-content: center; min-height: 44px; padding: var(--sp-2) var(--sp-4); border-radius: var(--r-pill); background: var(--surface); color: var(--ink); border: 1.5px solid var(--line); font-weight: 700; text-decoration: none; }
</style>
