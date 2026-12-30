<script>
  /* Big and simple mode, one step per screen (Crumple Pal rebrand, Build 2 Part E, mockup 09).
     Three dots replace the step strip and Pal's speech bubble says what to do, in five words or less.
     The step is read from the page (like JourneyStrip) and set as data-big on the root element, so
     app.css shows only that step:
       start  "What's on your mind?"  big Pal, giant Talk it out, Type it, Exit big mode
       say    "I'm listening…"        big box, Pal perched and listening, Build my prompt, Start over
       ask    "Quick question!"       one question per screen, big answers, Skip
       cook   (no bubble)             Chef Pal, the pot, the caption and the timer
       done   "Ta-da! Copy it."       the prompt, Pal perched, giant Copy prompt, Start over
     Only in big mode; the normal page is untouched. Classic (cameo) keeps the bubble but no Pal. */
  import { onMount } from 'svelte';
  import { ui } from './lib/ui.svelte.js';
  import { mascotFull } from './lib/sprite.js';
  import { walk } from './lib/walk.svelte.js';
  import PalIcon from './PalIcon.svelte';

  const SAY = { start: "What's on your mind?", say: 'I’m listening…', ask: 'Quick question!', cook: '', explore: '', done: 'Ta-da! Copy it.' };
  const DOT = { start: 0, say: 0, ask: 1, cook: 1, explore: 1, done: 2 };
  let step = $state('start'), full = $state(true);
  const says = $derived(step === 'done' && walk.on ? 'Ta-da! Last step: copy it.' : SAY[step]);   /* Guide me's own ending (WalkEnd.svelte) */

  const byId = (id) => document.getElementById(id);
  function read() {
    const result = byId('result'), qa = byId('qa'), box = byId('thoughts');
    const cookEl = [...document.querySelectorAll('.cook')].find((c) => c.getClientRects().length);
    if (result && !result.hidden && byId('madeBy')?.textContent.trim() && !result.classList.contains('cooking')) return 'done';
    /* Explore the app while you wait (FIX 12/08): the page comes back while it cooks. */
    if (ui.exploring && !(qa && !qa.hidden)) return 'explore';
    /* 12/08: the questions show inside the cooking screen, so they win over the cook step. */
    if (qa && !qa.hidden) return 'ask';
    if (cookEl && !cookEl.classList.contains('done')) return 'cook';
    if (cookEl || (result && !result.hidden) || (byId('buildTrack') && !byId('buildTrack').hidden)) return 'cook';
    if (ui.bigTyping || box?.value.trim() || box?.dataset.listening) return 'say';
    return 'start';
  }
  function sync() {
    const root = document.documentElement;
    if (!ui.simple) { delete root.dataset.big; return; }
    step = read();
    full = mascotFull();
    root.dataset.big = step;
  }
  $effect(() => { ui.simple; ui.bigTyping; ui.exploring; sync(); });

  onMount(() => {
    let raf = 0;
    const later = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(sync); };
    const mo = new MutationObserver(later);
    mo.observe(document.querySelector('.wrap') || document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['hidden', 'class', 'data-listening'] });
    addEventListener('input', later, true);
    addEventListener('jp:theme', later);
    return () => { mo.disconnect(); removeEventListener('input', later, true); removeEventListener('jp:theme', later); delete document.documentElement.dataset.big; };
  });
</script>

{#if ui.simple}
  <div class="bigguide" id="bigGuide" data-step={step}>
    <div class="bigdots" role="img" aria-label="Step {DOT[step] + 1} of 3">
      {#each [0, 1, 2] as i}<i class:on={i === DOT[step]} class:past={i < DOT[step]}></i>{/each}
    </div>
    {#if says}
      <p class="bigsay" id="bigSay" aria-live="polite">{says}</p>
    {/if}
    {#if step === 'start' && full}
      <div class="bigpal" aria-hidden="true"><PalIcon name="pal-idle" size={132} /></div>
    {/if}
  </div>
{/if}

<style>
  .bigguide { display: grid; justify-items: center; gap: 16px; margin: 4px 0 12px; }
  .bigdots { display: flex; gap: 8px; align-items: center; }
  .bigdots i { width: 9px; height: 9px; border-radius: 999px; background: var(--card-edge); }
  .bigdots i.past { background: var(--coral); }
  .bigdots i.on { width: 30px; background: var(--coral); }
  .bigsay { position: relative; margin: 0; padding: 12px 22px; border: 2.5px solid var(--ink); border-radius: 22px; background: var(--card);
    color: var(--ink); font-family: var(--font-head); font-weight: 600; font-size: 26px; line-height: 1.2; text-align: center; max-width: 100%; }
  .bigguide[data-step='start'] .bigsay { font-size: 30px; padding: 18px 26px; margin-top: 18px; }
  .bigguide:not([data-step='start']) { justify-items: start; }
  .bigguide:not([data-step='start']) .bigdots { justify-self: center; }
  .bigpal { margin: 18px 0 8px; }
  .bigpal :global(svg) { width: 132px; height: 132px; display: block; overflow: visible; }
  @media (prefers-reduced-motion: no-preference) {
    .bigsay { animation: bigpop var(--dur-reveal) var(--ease) both; }
    @keyframes bigpop { from { transform: scale(0.85); opacity: 0; } }
  }
</style>
