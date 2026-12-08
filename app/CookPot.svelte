<script>
  /* The cooking screen (Crumple Pal FIX 12/08, mockup 12): one shared screen for regular AND big and simple
     mode. While a prompt cooks it shows only Chef Pal beside the pot (pal.js perches the sprite here; his notes
     float up one at a time), "Simmering your prompt", the timer small and muted, and one quiet link: Explore
     the app while you wait. "💥 Boiled over!" and "🍽️ Plated!" take the title at those moments. The old ring,
     "Almost there", the rotating chef lines, the steps, the ingredient chips, Run stats, the tip card, the footer
     and Exit big mode are not on it: it covers the page.
     Explore hides it and shows the page as normal while the prompt keeps cooking; a sticky pill at the bottom
     keeps the cooking in view (Back to Pal), and turns coral with a cheering Chef Pal and See my prompt once
     it's ready. Never tapped: Plated! for a beat, then straight to the result.
     The questions (12/08): once Build my prompt is tapped the screen stays up until the prompt is plated. When
     Read has questions, Chef Pal and the pot shrink to the top with "Quick question!" and the question card
     (#qa, app.css html.cooking-asking) sits in the window under them; answering goes straight back to the pot.
     The cooking logic (lib/cook.svelte.js, app.js) is unchanged; this only decides what shows.
     Reduce Motion: no notes, no steam, the pill swaps instantly. */
  import { onMount, tick, untrack } from 'svelte';
  import { cook } from './lib/cook.svelte.js';
  import { ui } from './lib/ui.svelte.js';
  import { ms } from './lib/motion.js';
  import { mascotFull } from './lib/sprite.js';
  import PalIcon from './PalIcon.svelte';

  const PLATED_MS = 1600;   /* pal.js holds the cheering chef for 1.5s */
  let full = $state(mascotFull());
  let live = $state(false);      // a tracker is cooking on screen, or the questions are up mid-build
  let asking = $state(false);    // the questions between Read and Write, shown in the cooking window
  let ended = $state(-1);        // the run whose cooking screen is over (Plated! played, or See my prompt)
  let moment = $state('');       // 'boil' for a few seconds after a model hands off
  let seenSwitch = 0, tm = 0, plateT = 0;

  const byId = (id) => document.getElementById(id);
  const visible = (el) => !!el && !el.hidden && !el.closest('[hidden]');
  function look() {
    const track = byId(cook.place === 'build' ? 'buildTrack' : 'resultTrack'), qaUp = visible(byId('qa'));
    asking = !!cook.place && cook.asking && qaUp;
    live = !!cook.place && ((visible(track) && !qaUp) || asking);
  }
  onMount(() => {
    const f = () => { full = mascotFull(); };
    addEventListener('jp:theme', f);
    /* The tracker and the questions show and hide by the hidden attribute: follow them in the same tick. */
    const mo = new MutationObserver(look);
    mo.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['hidden'] });
    const iv = setInterval(look, 500);
    look();
    return () => { removeEventListener('jp:theme', f); mo.disconnect(); clearInterval(iv); clearTimeout(tm); clearTimeout(plateT); };
  });
  $effect(() => { cook.place; cook.run; cook.asking; look(); });
  /* The questions need you: they bring the cooking screen back if you were exploring. */
  $effect(() => { if (asking) untrack(() => { ui.exploring = false; }); });

  /* A new run: back on the cooking screen. */
  $effect(() => { cook.run; untrack(() => { seenSwitch = cook.switches; moment = ''; ui.exploring = false; clearTimeout(plateT); }); });
  $effect(() => {
    if (cook.switches > seenSwitch) { seenSwitch = cook.switches; moment = 'boil'; clearTimeout(tm); tm = setTimeout(() => (moment = ''), 3600); }
  });

  const going = $derived(live && ended !== cook.run);
  const screen = $derived(going && !ui.exploring);
  const pill = $derived(going && ui.exploring);
  const ready = $derived(cook.done);

  /* Ready while watching: Plated! for a beat, then the result. */
  $effect(() => {
    if (!(screen && ready)) return;
    const run = cook.run;
    plateT = setTimeout(() => { ended = run; toResult(); }, PLATED_MS);
    return () => clearTimeout(plateT);
  });
  async function toResult() {
    await tick();
    const r = byId('result');
    if (visible(r)) r.scrollIntoView({ block: 'start', behavior: ms(1) ? 'smooth' : 'auto' });
  }
  async function explore() {
    ui.exploring = true;
    await tick();
    byId('cookBack')?.focus({ preventScroll: true });
  }
  async function backToPal() {
    ui.exploring = false;
    await tick();
    byId('cookExplore')?.focus({ preventScroll: true });
  }
  function seePrompt() { ended = cook.run; ui.exploring = false; toResult(); }

  $effect(() => { document.documentElement.classList.toggle('cooking-screen', screen); return () => document.documentElement.classList.remove('cooking-screen'); });
  /* The question card sits right under the title: its top follows the title's bottom. */
  let capEl = $state();
  $effect(() => {
    const on = screen && asking, root = document.documentElement;
    root.classList.toggle('cooking-asking', on);
    if (!on || !capEl) return () => root.classList.remove('cooking-asking');
    const place = () => root.style.setProperty('--ask-top', Math.round(capEl.getBoundingClientRect().bottom + 14) + 'px');
    place();
    const ro = new ResizeObserver(place);
    ro.observe(capEl);
    addEventListener('resize', place);
    return () => { ro.disconnect(); removeEventListener('resize', place); root.classList.remove('cooking-asking'); };
  });
  const title = $derived(ready ? '🍽️ Plated!' : moment === 'boil' ? '💥 Boiled over!' : asking ? 'Quick question!' : 'Simmering your prompt');
</script>

{#if screen}
  <div class="cook cookscreen" class:done={ready} class:boil={moment === 'boil'} class:asking class:cameo={!full} id="cookScreen" role="region" aria-label="Cooking your prompt">
    <div class="stage">
      {#if !full}<PalIcon name={ready ? 'pal-chef-cheer' : 'pal-chef'} cls="chef" />{/if}
      {#if ready}
        <div class="served" aria-hidden="true">
          <PalIcon name="pal-plate" cls="sp-plate" />
          <PalIcon name="pal-cloche" cls="sp-cloche" />
        </div>
      {:else}
        <svg class="pot" viewBox="0 0 160 150" aria-hidden="true" focusable="false">
          <g class="steam"><path d="M58 42 q-6 -8 0 -16 q6 -8 0 -16" /><path d="M80 38 q-6 -8 0 -16 q6 -8 0 -16" /><path d="M102 42 q-6 -8 0 -16 q6 -8 0 -16" /></g>
          <rect class="rim" x="24" y="56" width="112" height="12" rx="6" />
          <rect class="handle" x="10" y="60" width="18" height="10" rx="5" /><rect class="handle" x="132" y="60" width="18" height="10" rx="5" />
          <path class="body" d="M32 66 h96 v34 a20 20 0 0 1 -20 20 h-56 a20 20 0 0 1 -20 -20 z" />
          <g class="flames">
            {#each [52, 66, 80, 94, 108] as x, i}<path style="--i:{i}" d="M{x} 140 c-7 -3 -7 -9 0 -14 c7 5 7 11 0 14z" />{/each}
          </g>
        </svg>
      {/if}
    </div>
    <h2 class="cap" id="cookCap" role="status" bind:this={capEl}>{title}</h2>
    {#if !asking}
      <p class="clock" id="cookClock">{cook.el}</p>
      <button type="button" class="explore" id="cookExplore" onclick={explore}>Explore the app while you wait</button>
    {/if}
  </div>
{/if}

{#if pill}
  <div class="cookpill" class:ready id="cookPill" role="status">
    <span class="mini" aria-hidden="true"><PalIcon name={ready ? 'pal-chef-cheer' : 'pal-chef'} size={34} /></span>
    {#if ready}
      <b class="ptext">🍽️ Plated!</b>
      <button type="button" class="pbtn" id="cookSee" onclick={seePrompt}>See my prompt</button>
    {:else}
      <span class="ptext"><b>Simmering your prompt</b><small id="cookPillClock">{cook.el}</small></span>
      <button type="button" class="pbtn" id="cookBack" onclick={backToPal}>Back to Pal</button>
    {/if}
  </div>
{/if}

<style>
  .cookscreen { position: fixed; inset: 0; z-index: 65; background: var(--bg); display: grid; grid-template-rows: 1fr auto auto 1fr auto;
    justify-items: center; align-items: end; padding: max(24px, env(safe-area-inset-top)) 24px max(28px, env(safe-area-inset-bottom)); text-align: center; overscroll-behavior: contain; }
  .stage { grid-row: 1; position: relative; width: min(230px, 62vw); aspect-ratio: 1; margin-bottom: 18px; }
  .pot { position: absolute; left: 12%; right: 0; bottom: 0; width: 88%; overflow: visible; }
  .body { fill: var(--ink); }
  .rim { fill: color-mix(in srgb, var(--ink) 82%, var(--bg)); }
  .handle { fill: color-mix(in srgb, var(--ink) 82%, var(--bg)); }
  .steam path { fill: none; stroke: var(--muted); stroke-width: 4; stroke-linecap: round; opacity: 0.45; }
  .flames path { fill: var(--coral); transform-box: fill-box; transform-origin: 50% 100%; }
  .flames path:nth-child(even) { fill: color-mix(in srgb, var(--coral) 60%, var(--tip-note)); }
  .boil .flames path { fill: var(--coral-shadow); }
  .stage :global(.chef) { position: absolute; top: -4%; left: -2%; width: 46%; height: 46%; }
  .served { position: absolute; left: 14%; right: 6%; top: 26%; bottom: 0; }
  .served :global(.sp-plate) { position: absolute; left: 0; bottom: 0; width: 100%; height: 70%; }
  .served :global(.sp-cloche) { position: absolute; left: 8%; width: 84%; bottom: 10%; height: 62%; transform: translate(26%, -42%) rotate(16deg); transform-origin: 90% 100%; }
  .cap { grid-row: 2; margin: 0; font-family: var(--font-head); font-weight: 600; font-size: 30px; line-height: 1.15; color: var(--ink); max-width: 12ch; }
  .clock { grid-row: 3; margin: 10px 0 0; font-size: 18px; color: var(--muted); font-variant-numeric: tabular-nums; align-self: start; }
  /* Questions up: the pot shrinks to the top, the title under it, and the question card fills the rest. */
  .cookscreen.asking { grid-template-rows: auto auto 1fr; align-items: start; }
  .asking .stage { width: min(124px, 34vw); margin-bottom: 6px; }
  .asking .cap { font-size: 24px; max-width: none; }
  .explore { grid-row: 5; min-height: 44px; padding: 8px 12px; background: none; border: 0; color: var(--muted); font: 600 16px var(--font-body); text-decoration: underline; text-underline-offset: 3px; }

  .cookpill { position: fixed; z-index: 64; left: 12px; right: 12px; bottom: calc(12px + env(safe-area-inset-bottom, 0px)); max-width: 520px; margin: 0 auto;
    display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: 10px; padding: 8px 8px 8px 8px; border-radius: 999px;
    background: var(--ink); color: var(--bg); box-shadow: 0 10px 26px -8px color-mix(in srgb, var(--ink) 55%, transparent); }
  .mini { width: 44px; height: 44px; border-radius: 50%; background: var(--note); display: grid; place-items: center; }
  .ptext { display: grid; gap: 1px; min-width: 0; font-family: var(--font-head); font-size: 16px; line-height: 1.15; text-align: left; }
  .ptext small { font: 500 12px var(--font-body); opacity: 0.8; font-variant-numeric: tabular-nums; }
  .pbtn { min-height: 44px; padding: 8px 16px; border-radius: 999px; border: 0; font: 600 15px var(--font-body); background: color-mix(in srgb, var(--bg) 14%, var(--ink)); color: var(--bg); white-space: nowrap; }
  .cookpill.ready { background: var(--coral); color: #fff; box-shadow: 0 6px 0 var(--coral-shadow); }
  .cookpill.ready .ptext { font-size: 18px; color: #fff; }
  .cookpill.ready .pbtn { background: #fff; color: var(--coral); font-weight: 700; }

  @media (prefers-reduced-motion: no-preference) {
    .steam path { animation: rise 2.4s ease-in-out infinite; }
    .steam path:nth-child(2) { animation-delay: 0.8s; } .steam path:nth-child(3) { animation-delay: 1.6s; }
    .flames path { animation: flick 0.55s ease-in-out calc(var(--i) * -0.13s) infinite alternate; }
    .boil .pot { animation: shake 0.11s linear 0s 8; transform-origin: 50% 80%; }
    .served :global(.sp-plate) { animation: pop 0.45s cubic-bezier(.3, 1.6, .5, 1) both; }
    .served :global(.sp-cloche) { animation: lift 0.9s cubic-bezier(.3, 1.4, .5, 1) both; }
    .cookpill { animation: pillin 0.25s ease-out both; }
    @keyframes rise { 0% { transform: translateY(6px); opacity: 0; } 40% { opacity: 0.9; } 100% { transform: translateY(-10px); opacity: 0; } }
    @keyframes flick { to { transform: scaleY(1.22) scaleX(0.86); } }
    @keyframes shake { 0% { transform: translate(-3px, 0) rotate(-2deg); } 50% { transform: translate(3px, -2px) rotate(2deg); } 100% { transform: translate(-3px, 0) rotate(-2deg); } }
    @keyframes lift { 0%, 35% { transform: none; } 100% { transform: translate(26%, -42%) rotate(16deg); } }
    @keyframes pop { 0% { transform: scale(0.4); opacity: 0; } 100% { transform: scale(1); opacity: 1; } }
    @keyframes pillin { from { transform: translateY(16px); opacity: 0; } }
  }
  @media (prefers-reduced-motion: reduce) { .steam { display: none; } }
</style>
