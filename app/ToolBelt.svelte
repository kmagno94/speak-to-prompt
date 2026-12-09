<script>
  /* 🧰 Tool belt (Package B1, SPEC LOCKED 12/08, #29): five fixed holsters right under the words box,
     symbol + one word, always visible, never buried in ⋯. Tapping one opens its pouch right under the
     belt; one pouch open at a time. Tools say their state while closed (⚙️ Auto, 📎 Context · 2).
     The pieces inside are the same ones as before (My context, Mode and the sliders, Find food), so
     every id and behavior carries over. B2 moves the rest of the first screen into Start and Boost. */
  import { tick, untrack } from 'svelte';
  import { fly } from 'svelte/transition';
  import { ui } from './lib/ui.svelte.js';
  import { context } from './lib/context.svelte.js';
  import { food } from './lib/food.svelte.js';
  import { starter } from './lib/starter.svelte.js';
  import { stuck } from './lib/stuck.svelte.js';
  import { ms } from './lib/motion.js';
  import OptionsChip from './OptionsChip.svelte';
  import FoodCard from './FoodCard.svelte';

  let { ontour = () => {} } = $props();

  /* Start and Boost pouches are the belt's own (memory only, closed on every load like the rest). */
  let startOpen = $state(false);
  let boostOpen = $state(false);

  const modeWord = $derived(ui.mode === 'auto' ? 'Auto' : ui.mode === 'quick' ? 'Quick' : 'Normal');
  const ctxCount = $derived(context.chosen.length);

  /* One pouch at a time: whichever opens last wins, whether from a holster tap or from elsewhere
     (#start=eat opens Find food, Save as context opens My context). */
  const flags = () => ({ start: startOpen, food: food.open, boost: boostOpen, context: ui.contextOpen, options: ui.optionsOpen });
  function closeAll(except) {
    if (except !== 'start') startOpen = false;
    if (except !== 'food' && food.open) food.close();
    if (except !== 'boost') boostOpen = false;
    if (except !== 'context') ui.contextOpen = false;
    if (except !== 'options') ui.optionsOpen = false;
  }
  let was = untrack(flags);
  $effect(() => {
    const now = flags();
    const opened = Object.keys(now).filter((k) => now[k] && !was[k]);
    was = now;
    if (opened.length === 1) untrack(() => { closeAll(opened[0]); was = flags(); });
  });

  let beltEl = $state();
  /* Snap to the pouch (v2.1.48 idea mwmew9f943qi, kept from the Context chip): when a pouch opens and
     lands below the screen, the page scrolls so the belt sits near the top and the pouch is in view. */
  async function snap(id) {
    await tick();
    const el = document.getElementById(id);
    if (!el || !beltEl) return;
    const r = el.getBoundingClientRect();
    if (r.bottom <= innerHeight - 12) return;
    const by = Math.min(r.bottom - innerHeight + 24, beltEl.getBoundingClientRect().top - 12);
    if (by > 0) window.scrollBy({ top: by, behavior: ms(1) ? 'smooth' : 'auto' });
  }

  function tapStart() { startOpen = !startOpen; if (startOpen) snap('startPouch'); }
  function tapFood() {
    if (food.open) { food.close(); return; }
    food.begin();
    snap('foodCard');
  }
  function tapBoost() {
    boostOpen = !boostOpen;
    if (boostOpen) { stuck.now(); snap('boostPouch'); }
  }
  function tapContext() { ui.contextOpen = !ui.contextOpen; if (ui.contextOpen) snap('contextRow'); }
  function tapOptions() { ui.optionsOpen = !ui.optionsOpen; if (ui.optionsOpen) snap('optionsPanel'); }

  /* 🧭 Start doors: the same helpers as before, opened from here. */
  async function openStarter() {
    startOpen = false;
    if (!starter.open) starter.begin();
    await tick();
    document.getElementById('starter')?.scrollIntoView({ block: 'nearest', behavior: ms(1) ? 'smooth' : 'auto' });
  }
  function openTour() { startOpen = false; ontour(); }
  function useLine() { stuck.use(); boostOpen = false; }
</script>

<div class="belt" id="toolBelt" role="group" aria-label="Tool belt" bind:this={beltEl}>
  <button type="button" class="tool" id="startTool" aria-expanded={startOpen} aria-controls="startPouch" onclick={tapStart}>
    <span class="sym" aria-hidden="true">🧭</span><span class="word">Start</span>
  </button>
  <button type="button" class="tool" id="foodBtn" aria-expanded={food.open} aria-controls="foodCard" onclick={tapFood}>
    <span class="sym" aria-hidden="true">🍜</span><span class="word">Food</span>{#if food.active}<b class="dot" id="foodOnDot"><i class="sr">{' · '}</i>on</b>{/if}
  </button>
  <button type="button" class="tool" id="boostTool" aria-expanded={boostOpen} aria-controls="boostPouch" onclick={tapBoost}>
    <span class="sym" aria-hidden="true">✨</span><span class="word">Boost</span>
  </button>
  <button type="button" class="tool" id="contextChip" aria-expanded={ui.contextOpen} aria-controls="contextPanel" onclick={tapContext}>
    <span class="sym" aria-hidden="true">📎</span><span class="word">Context</span>{#if ctxCount}<b class="dot" id="contextSaid"><i class="sr">{' · '}</i>{ctxCount}</b>{/if}
  </button>
  <button type="button" class="tool" id="optionsChip" aria-expanded={ui.optionsOpen} aria-controls="optionsPanel" aria-label="Options, {modeWord} mode" onclick={tapOptions}>
    <span class="sym" aria-hidden="true">⚙️</span><span class="word" id="optionsMode">{modeWord}</span>
  </button>
</div>

{#if startOpen}
  <div class="pouch" id="startPouch" in:fly={{ y: -6, duration: ms(180) }}>
    <button type="button" class="door" id="startStarter" onclick={openStarter}><span aria-hidden="true">💡</span> Not sure where to start?</button>
    <button type="button" class="door" id="startTour" onclick={openTour}><span aria-hidden="true">👋</span> First time? Take the tour</button>
  </div>
{/if}

{#if boostOpen}
  <div class="pouch" id="boostPouch" in:fly={{ y: -6, duration: ms(180) }}>
    {#if stuck.line}
      <p class="plbl">✍️ Stuck? Finish this:</p>
      <div class="boostrow">
        <button type="button" class="door line" id="boostLine" onclick={useLine}>{stuck.line.text.trim()} …</button>
        <button type="button" class="mini" id="boostNext" onclick={() => stuck.another()} aria-label="Another sentence">🎲</button>
      </div>
    {:else}
      <p class="plbl" id="boostEmpty">Type a few words in the box, then tap ✨ Boost for ways to make it stronger.</p>
    {/if}
  </div>
{/if}

<OptionsChip />
<FoodCard />

<style>
  /* Five fixed holsters, equal width, symbol over one word: fits a 320 phone with nothing cut off. */
  .belt { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 6px; margin: 8px 0 2px; min-width: 0; }
  .tool {
    position: relative; display: grid; justify-items: center; align-content: center; gap: 2px; min-width: 0;
    min-height: 58px; padding: 6px 2px; border-radius: 14px; font-size: 13px; font-weight: 700; line-height: 1.1;
    color: var(--ink); background: var(--accent-soft); border: 1.5px solid transparent;
  }
  .tool .sym { font-size: 20px; line-height: 1; }
  .tool .word { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .tool[aria-expanded='true'] { border-color: var(--coral, var(--accent)); color: var(--coral, var(--accent)); background: var(--surface); }
  .tool:active { transform: scale(0.96); }
  /* State badge on the symbol's corner: 📎 Context · 2, 🍜 Food · on. */
  .dot {
    position: absolute; top: 3px; right: 4px; min-width: 18px; height: 18px; padding: 0 5px; box-sizing: border-box;
    border-radius: 999px; font-size: 11px; line-height: 18px; font-weight: 800; color: #fff; background: var(--coral, var(--accent));
  }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
  @media (max-width: 359px) { .belt { gap: 3px; } .tool { padding: 6px 0; font-size: 11px; letter-spacing: -0.3px; } }
  .pouch { display: grid; gap: 8px; padding: 12px; margin-top: 4px; border-radius: 16px; background: var(--surface); border: 1px solid var(--line); min-width: 0; }
  .door { min-height: 44px; padding: 8px 14px; border-radius: 999px; font-size: 15px; font-weight: 600; text-align: left; color: var(--ink); background: var(--accent-soft); border: 1px solid transparent; }
  .door:active, .mini:active { transform: scale(0.97); }
  .plbl { margin: 0; font-size: 14px; font-weight: 600; color: var(--muted); }
  .boostrow { display: flex; gap: 6px; min-width: 0; }
  .line { flex: 1 1 auto; min-width: 0; color: var(--accent); }
  .mini { min-height: 44px; min-width: 44px; padding: 0; border-radius: 999px; font-size: 16px; color: var(--muted); background: transparent; border: 1px solid var(--line); }
  @media (prefers-reduced-motion: reduce) { .tool:active, .door:active { transform: none; } }
</style>
