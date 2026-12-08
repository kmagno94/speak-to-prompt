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
     The Big Crumple (mockup 08, 12/08 for both modes): a fresh build opens on "Scrunch!" (your words squish into a
     paper ball) and "Into the pot!" (Chef Pal tosses it along a dotted arc), then the simmer. Plated! puts the title
     on top in coral over the lifted cloche and the folded note. Questions look like mockup 09 step 3 in both modes:
     Pal with a "Quick question!" bubble, the question big, full-width answers (regular mode keeps its goal line,
     Skip all and answer box under them). Big mode shows its three dots on this screen too.
     Classic (cameo) and Reduce Motion skip the Scrunch and toss.
     The cooking logic (lib/cook.svelte.js, app.js) is unchanged; this only decides what shows.
     Reduce Motion: no notes, no steam, the pill swaps instantly. */
  import { onMount, tick, untrack } from 'svelte';
  import { cook } from './lib/cook.svelte.js';
  import { ui } from './lib/ui.svelte.js';
  import { ms } from './lib/motion.js';
  import { mascotFull } from './lib/sprite.js';
  import PalIcon from './PalIcon.svelte';

  const PLATED_MS = 1600;   /* pal.js holds the cheering chef for 1.5s */
  const SCRUNCH_MS = 700, TOSS_MS = 1000;   /* the Big Crumple, before the simmer */
  let full = $state(mascotFull());
  let live = $state(false);      // a tracker is cooking on screen, or the questions are up mid-build
  let asking = $state(false);    // the questions between Read and Write, shown in the cooking window
  let ended = $state(-1);        // the run whose cooking screen is over (Plated! played, or See my prompt)
  let moment = $state('');       // 'boil' for a few seconds after a model hands off
  let intro = $state('');        // 'scrunch' | 'toss' while the Big Crumple plays, then ''
  let seenSwitch = 0, tm = 0, plateT = 0, introT = [];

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
    return () => { removeEventListener('jp:theme', f); mo.disconnect(); clearInterval(iv); clearTimeout(tm); clearTimeout(plateT); introT.forEach(clearTimeout); };
  });
  $effect(() => { cook.place; cook.run; cook.asking; look(); });
  /* The questions need you: they bring the cooking screen back if you were exploring. */
  $effect(() => { if (asking) untrack(() => { ui.exploring = false; }); });

  /* A new run: back on the cooking screen. */
  $effect(() => { cook.run; untrack(() => { seenSwitch = cook.switches; moment = ''; ui.exploring = false; clearTimeout(plateT); startIntro(); }); });
  /* A fresh build (Read starts) plays Scrunch! then Into the pot!. Writing after the questions, a Rework round
     or Reduce Motion goes straight to the simmer. */
  function startIntro() {
    if (cook.place === 'result' && intro) return;   /* a quick Read hands straight to Write: let the toss finish */
    introT.forEach(clearTimeout); introT = [];
    if (cook.place !== 'build' || !full || !ms(1)) { intro = ''; return; }
    intro = 'scrunch';
    introT.push(setTimeout(() => (intro = 'toss'), SCRUNCH_MS));
    introT.push(setTimeout(() => (intro = ''), SCRUNCH_MS + TOSS_MS));
  }
  $effect(() => {
    if (cook.switches > seenSwitch) { seenSwitch = cook.switches; moment = 'boil'; clearTimeout(tm); tm = setTimeout(() => (moment = ''), 3600); }
  });

  const going = $derived(live && ended !== cook.run);
  const screen = $derived(going && !ui.exploring);
  const pill = $derived(going && ui.exploring);
  const ready = $derived(cook.done);

  /* Ready while watching: Plated! for a beat, then the result. */
  $effect(() => {
    if (!(screen && ready) || intro) return;   /* the toss lands first */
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
    const on = screen && askShow, root = document.documentElement;
    root.classList.toggle('cooking-asking', on);
    if (!on || !capEl) return () => root.classList.remove('cooking-asking');
    const place = () => root.style.setProperty('--ask-top', Math.round(capEl.getBoundingClientRect().bottom + 14) + 'px');
    place();
    const ro = new ResizeObserver(place);
    ro.observe(capEl);
    addEventListener('resize', place);
    return () => { ro.disconnect(); removeEventListener('resize', place); root.classList.remove('cooking-asking'); };
  });
  const askShow = $derived(asking && !intro && !ready);
  const title = $derived(ready ? '🍽️ Plated!' : moment === 'boil' ? '💥 Boiled over!' : 'Simmering your prompt');
</script>

{#snippet potArt(cls)}
  <svg class="pot {cls}" viewBox="0 0 160 150" aria-hidden="true" focusable="false">
    <g class="steam"><path d="M58 42 q-6 -8 0 -16 q6 -8 0 -16" /><path d="M80 38 q-6 -8 0 -16 q6 -8 0 -16" /><path d="M102 42 q-6 -8 0 -16 q6 -8 0 -16" /></g>
    <rect class="rim" x="24" y="56" width="112" height="12" rx="6" />
    <rect class="handle" x="10" y="60" width="18" height="10" rx="5" /><rect class="handle" x="132" y="60" width="18" height="10" rx="5" />
    <path class="body" d="M32 66 h96 v34 a20 20 0 0 1 -20 20 h-56 a20 20 0 0 1 -20 -20 z" />
    <g class="flames">
      {#each [52, 66, 80, 94, 108] as x, i}<path style="--i:{i}" d="M{x} 140 c-7 -3 -7 -9 0 -14 c7 5 7 11 0 14z" />{/each}
    </g>
  </svg>
{/snippet}

{#if screen}
  <div class="cook cookscreen" class:done={ready && !intro} class:boil={moment === 'boil'} class:asking={askShow} class:intro={!!intro} class:big={ui.simple} class:cameo={!full} id="cookScreen" role="region" aria-label="Cooking your prompt">
    {#if ui.simple}
      <div class="bigdots" aria-hidden="true">{#each [0, 1, 2] as i}<i class:on={i === (ready ? 2 : 1)} class:past={i < (ready ? 2 : 1)}></i>{/each}</div>
    {/if}
    {#if intro === 'scrunch'}
      <div class="scene scrunch" id="cookScrunch" aria-hidden="true">
        <div class="sheet">
          <svg class="lines" viewBox="0 0 240 120" preserveAspectRatio="none">
            <path d="M8 30 Q70 40 108 56" /><path d="M8 62 Q60 62 104 62" /><path d="M8 96 Q70 86 108 70" />
            <path d="M232 30 Q170 40 132 56" /><path d="M232 62 Q180 62 136 62" /><path d="M232 96 Q170 86 132 70" />
          </svg>
          <svg class="burst" viewBox="0 0 120 120"><path d="M60 14 v14 M60 92 v14 M18 32 l10 10 M92 78 l10 10 M102 32 l-10 10 M28 78 l-10 10" /></svg>
          <span class="ball"><PalIcon name="pal-ball" /></span>
        </div>
        <p class="pop" id="cookScrunchWord">Scrunch!</p>
        <span class="spal"><PalIcon name="pal-listen" /></span>
      </div>
    {:else if intro === 'toss'}
      <div class="scene toss" id="cookToss" aria-hidden="true">
        <p class="pop ink">Into the pot!</p>
        <svg class="arc" viewBox="0 0 100 100" preserveAspectRatio="none"><path d="M30 66 Q53 4 76 70" /></svg>
        <span class="tball"><span class="ty"><PalIcon name="pal-ball" /></span></span>
        <span class="tpal"><PalIcon name="pal-chef" /></span>
        {@render potArt('tpot')}
      </div>
    {:else if askShow}
      <div class="askhead" bind:this={capEl}>
        <span class="askpal" id="cookAskPal">{#if !full}<PalIcon name="pal-ask" />{/if}</span>
        <p class="bubble" id="cookCap" role="status">Quick question!</p>
      </div>
    {:else}
      <div class="stage">
        {#if !full}<PalIcon name={ready ? 'pal-chef-cheer' : 'pal-chef'} cls="chef" />{/if}
        {#if ready}
          <div class="served" aria-hidden="true">
            <svg class="rays" viewBox="0 0 200 160"><path d="M100 8 v18 M42 30 l12 12 M158 30 l-12 12 M14 92 h18 M168 92 h18" /></svg>
            <PalIcon name="pal-plate" cls="sp-plate" />
            <PalIcon name="pal-cloche" cls="sp-cloche" />
          </div>
        {:else}
          {@render potArt('')}
        {/if}
      </div>
      <h2 class="cap" id="cookCap" role="status">{title}</h2>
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
  /* Questions up (mockup 09 step 3): Pal and the "Quick question!" bubble on top; the question card fills the rest. */
  .cookscreen.asking { grid-template-rows: auto auto 1fr; align-items: start; justify-items: start; }
  .askhead { grid-row: 2; display: flex; align-items: center; gap: 14px; }
  .askpal { position: relative; width: 76px; height: 76px; flex: none; }
  .askpal :global(svg) { width: 100%; height: 100%; display: block; overflow: visible; }
  .bubble { margin: 0; padding: 10px 20px; border: 2.5px solid var(--ink); border-radius: 22px; background: var(--card); color: var(--ink);
    font-family: var(--font-head); font-weight: 600; font-size: 22px; line-height: 1.2; }
  .bigdots { grid-row: 1; justify-self: center; display: flex; gap: 8px; align-items: center; margin-bottom: 14px; }
  .bigdots i { width: 9px; height: 9px; border-radius: 999px; background: var(--card-edge); }
  .bigdots i.past { background: var(--coral); }
  .bigdots i.on { width: 30px; background: var(--coral); }
  .cookscreen.big:not(.asking) .bigdots { position: absolute; top: max(24px, env(safe-area-inset-top)); left: 50%; translate: -50% 0; margin: 0; }

  /* Plated! (mockup 08 step 5): the title on top in coral, the cloche lifted off the folded note, a little burst. */
  .done .cap { grid-row: 1; align-self: end; margin-bottom: 22px; color: var(--coral); }
  .done .stage { grid-row: 2; margin-bottom: 0; }
  .rays { position: absolute; left: -6%; right: -6%; top: -12%; width: 112%; overflow: visible; }
  .rays path { fill: none; stroke: var(--tip-note); stroke-width: 5; stroke-linecap: round; }

  /* The Big Crumple scenes (mockup 08 steps 2 and 3). */
  .scene { position: absolute; inset: 0; }
  .sheet { position: absolute; left: 10%; right: 10%; top: 16%; height: 24%; border: 2px dashed var(--card-edge); border-radius: 18px; }
  .lines { position: absolute; inset: 8% 4%; width: 92%; height: 84%; }
  .lines path { fill: none; stroke: color-mix(in srgb, var(--muted) 45%, transparent); stroke-width: 3; stroke-linecap: round; vector-effect: non-scaling-stroke; }
  .burst { position: absolute; left: 50%; top: 50%; width: 120px; height: 120px; translate: -50% -50%; }
  .burst path { fill: none; stroke: var(--coral); stroke-width: 4; stroke-linecap: round; }
  .ball { position: absolute; left: 50%; top: 50%; width: 64px; height: 64px; translate: -50% -50%; }
  .ball :global(svg), .ty :global(svg), .spal :global(svg), .tpal :global(svg) { width: 100%; height: 100%; display: block; overflow: visible; }
  .pop { position: absolute; left: 0; right: 0; margin: 0; text-align: center; font-family: var(--font-head); font-weight: 700; font-size: 40px; color: var(--coral); rotate: -6deg; }
  .scrunch .pop { top: 46%; }
  .toss .pop { top: 12%; font-size: 34px; color: var(--ink); rotate: -4deg; }
  .spal { position: absolute; right: 10%; bottom: 14%; width: 74px; height: 74px; }
  .arc { position: absolute; inset: 0; width: 100%; height: 100%; }
  .arc path { fill: none; stroke: var(--coral); stroke-width: 3; stroke-dasharray: 2 9; stroke-linecap: round; vector-effect: non-scaling-stroke; }
  .tpal { position: absolute; left: 6%; top: 60%; width: 34%; aspect-ratio: 1; }
  .tpot { position: absolute; left: auto; right: 4%; top: 62%; bottom: auto; width: 38%; }
  .tball { position: absolute; left: 76%; top: 70%; width: 44px; height: 44px; translate: -50% -50%; }
  .ty { display: block; width: 100%; height: 100%; }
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
    .ball { animation: squish 0.55s cubic-bezier(.34,1.56,.64,1) both; }
    .burst, .lines { animation: fadein 0.3s 0.12s ease-out both; }
    .pop { animation: popin 0.35s 0.1s cubic-bezier(.34,1.56,.64,1) both; }
    .tball { animation: tx 0.85s 0.1s linear both; }
    .ty { animation: ty 0.85s 0.1s both; }
    .arc path { animation: fadein 0.25s ease-out both; }
    .rays { animation: fadein 0.4s 0.3s ease-out both; }
    @keyframes squish { 0% { transform: scale(2.4, 1.2); border-radius: 10px; opacity: 0.4; } 60% { transform: scale(0.9) rotate(-12deg); opacity: 1; } 100% { transform: none; } }
    @keyframes fadein { from { opacity: 0; } }
    @keyframes popin { from { transform: scale(0.6); opacity: 0; } }
    @keyframes tx { from { left: 30%; } to { left: 76%; } }
    @keyframes ty { 0% { transform: translateY(-4vh); animation-timing-function: cubic-bezier(.2,.7,.4,1); } 48% { transform: translateY(-36vh) rotate(200deg); animation-timing-function: cubic-bezier(.6,0,.8,.4); } 100% { transform: translateY(0) rotate(380deg) scale(0.6); } }
    @keyframes rise { 0% { transform: translateY(6px); opacity: 0; } 40% { opacity: 0.9; } 100% { transform: translateY(-10px); opacity: 0; } }
    @keyframes flick { to { transform: scaleY(1.22) scaleX(0.86); } }
    @keyframes shake { 0% { transform: translate(-3px, 0) rotate(-2deg); } 50% { transform: translate(3px, -2px) rotate(2deg); } 100% { transform: translate(-3px, 0) rotate(-2deg); } }
    @keyframes lift { 0%, 35% { transform: none; } 100% { transform: translate(26%, -42%) rotate(16deg); } }
    @keyframes pop { 0% { transform: scale(0.4); opacity: 0; } 100% { transform: scale(1); opacity: 1; } }
    @keyframes pillin { from { transform: translateY(16px); opacity: 0; } }
  }
  @media (prefers-reduced-motion: reduce) { .steam { display: none; } }
</style>
