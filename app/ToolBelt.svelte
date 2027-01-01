<script>
  /* 🧰 Tool belt (Package B1, SPEC LOCKED 12/08, #29): five fixed holsters right under the words box,
     symbol + one word, always visible, never buried in ⋯. Tapping one opens its pouch right under the
     belt; one pouch open at a time. Tools say their state while closed (⚙️ Auto, 📎 Context · 2).
     The pieces inside are the same ones as before (My context, Mode and the sliders), so every id and
     behavior carries over. B2 moves the rest of the first screen into Start and Boost.
     ⚡ Quick Find (#103, 12/10) replaces the 🍜 Food tool: ⚡ Find opens the six-chip sheet, and the same
     chips show in 🧭 Start (two doors). */
  import { onMount, tick, untrack } from 'svelte';
  import { fly } from 'svelte/transition';
  import { ui } from './lib/ui.svelte.js';
  import { context } from './lib/context.svelte.js';
  import { food } from './lib/food.svelte.js';
  import { starter } from './lib/starter.svelte.js';
  import { stuck, addLine } from './lib/stuck.svelte.js';
  import { walk } from './lib/walk.svelte.js';
  import { assess } from './lib/coach.js';
  import { ms, SPEED } from './lib/motion.js';
  import { swapView, afterSwap } from './lib/view.js';
  import OptionsChip from './OptionsChip.svelte';
  import LazyPart from './LazyPart.svelte';
  import { isFoodLink } from './lib/startlink.js';
  import Launchpad from './Launchpad.svelte';
  import { tour, takeTour, EXPLORE_STOPS } from './lib/tour.svelte.js';

  let { ontour = () => {}, onguide = () => {} } = $props();

  /* ✨ Boost's "make it stronger" notes (Package B2, from the Ghost Coach): up to two, for what the words
     still miss, the same 5 words in as before. */
  let boxText = $state('');
  const coach = $derived(assess(boxText));
  const notes = $derived(coach.words >= 5 ? coach.checks.filter((c) => !c.hit).slice(0, 2) : []);
  $effect(() => {
    const box = document.getElementById('thoughts');
    if (!box) return;
    const sync = () => { boxText = box.value; };
    box.addEventListener('input', sync);
    box.addEventListener('stp:changed', sync);
    sync();
    return () => { box.removeEventListener('input', sync); box.removeEventListener('stp:changed', sync); };
  });
  function addNote(c) { const box = document.getElementById('thoughts'); if (box) addLine(box, c.starter); }

  /* Tool hints (Package B2, changed by Kevin 12/10): a one-line hint under each tool says what it's for. They used
     to fade once a tool was tapped; now they stay, so you always have a general idea of what each one does.
     More options > Show tool hints turns them off (ui.beltHints, saved on this browser). With them off, a
     long-press on a tool still shows its hint for a moment. */
  const HINTS = { start: 'how to begin', find: 'quick searches', boost: 'make it better', context: 'about you', options: 'settings' };
  let peek = $state('');
  let peekTimer, pressTimer, pressed = false;
  function pressStart(k) {
    pressed = false;
    clearTimeout(pressTimer);
    pressTimer = setTimeout(() => { pressed = true; peek = k; clearTimeout(peekTimer); peekTimer = setTimeout(() => (peek = ''), 2500); }, 500);
  }
  function pressEnd() { clearTimeout(pressTimer); }
  /* A long-press shows the hint only: the click that follows it doesn't open the pouch. */
  function tool(k, fn) { return (e) => { if (pressed) { pressed = false; e.preventDefault(); return; } fn(); }; }
  const showHint = (k) => ui.beltHints || peek === k;
  const press = (k) => ({ onpointerdown: () => pressStart(k), onpointerup: pressEnd, onpointerleave: pressEnd, onpointercancel: pressEnd, oncontextmenu: (e) => e.preventDefault() });

  /* Start and Boost pouches are the belt's own (memory only, closed on every load like the rest). */
  let startOpen = $state(false);
  let boostOpen = $state(false);

  const modeWord = $derived(ui.mode === 'auto' ? 'Auto' : ui.mode === 'quick' ? 'Quick' : 'Normal');
  const ctxCount = $derived(context.chosen.length);

  /* One pouch at a time: whichever opens last wins, whether from a holster tap or from elsewhere
     (#start=eat opens Find food, Save as context opens My context). */
  const flags = () => ({ start: startOpen, find: food.open || food.sheet, boost: boostOpen, context: ui.contextOpen, options: ui.optionsOpen });
  function closeAll(except) {
    if (except !== 'start') startOpen = false;
    if (except !== 'find' && (food.open || food.sheet)) { food.close(); food.closeSheet(); }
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
    for (let i = 0; i < 40 && !document.getElementById(id) && (food.open || food.sheet); i++) await new Promise((r) => setTimeout(r, 50));   /* Quick Find still loading */
    const el = document.getElementById(id);
    if (!el || !beltEl) return;
    const r = el.getBoundingClientRect();
    if (r.bottom <= innerHeight - 12) return;
    const by = Math.min(r.bottom - innerHeight + 24, beltEl.getBoundingClientRect().top - 12);
    if (by > 0) window.scrollBy({ top: by, behavior: ms(1) ? 'smooth' : 'auto' });
  }

  /* 🧭 Start cross-fades (AGT-305), then the page scrolls if the pouch needs it. */
  async function tapStart() { await swapView(() => { startOpen = !startOpen; }); if (startOpen) afterSwap(() => snap('startPouch')); }
  function tapFind() {
    if (food.open || food.sheet) { food.close(); food.closeSheet(); return; }
    food.openSheet();
    snap('findSheet');
  }
  const findPart = () => import('./FindCard.svelte');
  /* #start=eat opens the Find food card (the starter's #start=food is Food and cooking). The hash is cleared after. */
  function fromLink() {
    if (!isFoodLink(location.hash)) return;
    setTimeout(() => { try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {} }, 0);
    food.begin('food');
  }
  onMount(() => { fromLink(); addEventListener('hashchange', fromLink); return () => removeEventListener('hashchange', fromLink); });
  /* 🧭 Start's Quick Find row: straight into that find's card. */
  function startFind(id) { startOpen = false; food.begin(id); snap('findCard'); }
  function tapBoost() {
    boostOpen = !boostOpen;
    if (boostOpen) { stuck.now(); snap('boostPouch'); }
  }
  function tapContext() { ui.contextOpen = !ui.contextOpen; if (ui.contextOpen) snap('contextRow'); }
  function tapOptions() { ui.optionsOpen = !ui.optionsOpen; if (ui.optionsOpen) snap('optionsPanel'); }

  /* 🧭 Start doors: the same helpers as before, opened from here. */
  async function openStarter() {
    startOpen = false;
    /* Same as the old door: tapping it with the helper open closes it. */
    if (starter.open || starter.ideas) { starter.close(); starter.ideas = false; return; }
    starter.begin();
    await tick();
    document.getElementById('starter')?.scrollIntoView({ block: 'nearest', behavior: ms(1) ? 'smooth' : 'auto' });
  }
  /* F1 (12/10): 👋 First time? Take the tour opens Pal's first-run tutorial (D2), the one front door. */
  function openTour() { startOpen = false; ontour(); }
  function palTour() { startOpen = false; takeTour(); }
  /* 📖 User's guide (v2.1.160): the written, scroll-at-your-own-pace version (Tutorial.svelte). */
  function openGuide() { startOpen = false; onguide(); }
  function useLine() { stuck.use(); boostOpen = false; }
  /* 🧭 Launchpad: a recent or popular starter opens fresh, from its first tap, nothing pre-picked. */
  async function openRecentStarter(cat) {
    startOpen = false;
    starter.begin();
    starter.pick(cat);
    await tick();
    document.getElementById('starter')?.scrollIntoView({ block: 'nearest', behavior: ms(1) ? 'smooth' : 'auto' });
  }
  /* 🎤 Just talk: the box, with the mic on where the browser has one. Free talk is never a recent. */
  async function justTalk() {
    startOpen = false;
    await tick();
    const box = document.getElementById('thoughts');
    box?.scrollIntoView({ block: 'center', behavior: ms(1) ? 'smooth' : 'auto' });
    const mic = document.getElementById('micBtn');
    if (mic && mic.getAttribute('aria-pressed') !== 'true') mic.click();
    else box?.focus({ preventScroll: true });
  }
</script>

<div class="belt" id="toolBelt" role="group" aria-label="Tool belt" bind:this={beltEl}>
  <button type="button" class="tool" id="startTool" aria-expanded={startOpen} aria-controls="startPouch" onclick={tool('start', tapStart)} {...press('start')}>
    <span class="sym" aria-hidden="true">🧭</span><span class="word">Start</span>
  </button>
  <button type="button" class="tool" id="findBtn" aria-label="Quick Find" aria-expanded={food.open || food.sheet} aria-controls={food.open ? 'findCard' : 'findSheet'} onclick={tool('find', tapFind)} {...press('find')}>
    <span class="sym" aria-hidden="true">⚡</span><span class="word">Find</span>{#if food.active}<b class="dot" id="findOnDot"><i class="sr">{' · '}</i>on</b>{/if}
  </button>
  <button type="button" class="tool" id="boostTool" aria-expanded={boostOpen} aria-controls="boostPouch" onclick={tool('boost', tapBoost)} {...press('boost')}>
    <span class="sym" aria-hidden="true">✨</span><span class="word">Boost</span>{#if stuck.show && stuck.line && !boostOpen}<b class="dot" id="boostHint" title="A sentence to finish is waiting"><i class="sr">{' · '}</i>✍️</b>{/if}
  </button>
  <button type="button" class="tool" id="contextChip" aria-expanded={ui.contextOpen} aria-controls="contextPanel" onclick={tool('context', tapContext)} {...press('context')}>
    <span class="sym" aria-hidden="true">📎</span><span class="word">Context</span>{#if ctxCount}<b class="dot" id="contextSaid"><i class="sr">{' · '}</i>{ctxCount}</b>{/if}
  </button>
  <button type="button" class="tool" id="optionsChip" aria-expanded={ui.optionsOpen} aria-controls="optionsPanel" aria-label="Options, {modeWord} mode" onclick={tool('options', tapOptions)} {...press('options')}>
    <span class="sym" aria-hidden="true">⚙️</span><span class="word" id="optionsMode">{modeWord}</span>
  </button>
</div>
{#if ui.beltHints || peek}
  <div class="wheels" id="beltHints" aria-hidden="true">
    {#each Object.keys(HINTS) as k}<small class:off={!showHint(k)} data-tool={k}>{HINTS[k]}</small>{/each}
  </div>
{/if}

{#if startOpen}
  <div class="pouch" id="startPouch">
    <!-- 🧭 Start Launchpad (#109, slice 2 of the 12/10 package): the pouch is the Launchpad. -->
    <Launchpad starterOpen={starter.open || starter.ideas} onstarter={openStarter} onopenstarter={openRecentStarter} onfind={startFind}
               ontalk={justTalk} ontour={openTour} onguide={openGuide} onpaltour={palTour} onwalk={(id) => { startOpen = false; walk.enter(true); if (id) walk.openUsual(id); }} />
  </div>
{/if}

{#if boostOpen}
  <div class="pouch" id="boostPouch" in:fly={{ y: -6, duration: ms(SPEED.reveal) }}>
    {#if stuck.line}
      <p class="plbl">✍️ Stuck? Finish this:</p>
      <div class="boostrow">
        <button type="button" class="door line" id="boostLine" onclick={useLine}>{stuck.line.text.trim()} …</button>
        <button type="button" class="mini" id="boostNext" onclick={() => stuck.another()} aria-label="Another sentence">🎲</button>
      </div>
    {/if}
    {#if notes.length}
      <p class="plbl">👻 Make it stronger:</p>
      <div class="notes" id="boostNotes" aria-label="Ideas to make it stronger">
        {#each notes as c (c.key)}<button type="button" class="note" data-key={c.key} onclick={() => addNote(c)}>+ {c.note}</button>{/each}
      </div>
    {/if}
    {#if !stuck.line && !notes.length}
      <p class="plbl" id="boostEmpty">Type a few words in the box, then tap ✨ Boost for ways to make it stronger.</p>
    {/if}
  </div>
{/if}

<OptionsChip />
<!-- Not in the first load since Road trip (AGT-300): it comes in quietly right after (App.svelte), or on the first tap. -->
<LazyPart load={findPart} name="Quick Find" want={food.open || food.sheet || food.active} drop={() => { food.close(); food.closeSheet(); }} />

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
  .tool { -webkit-touch-callout: none; user-select: none; -webkit-user-select: none; }   /* long-press shows the hint, not the phone's copy menu */
  /* State badge on the symbol's corner: 📎 Context · 2, ⚡ Find · on. */
  .dot {
    position: absolute; top: 3px; right: 4px; min-width: 18px; height: 18px; padding: 0 5px; box-sizing: border-box;
    border-radius: 999px; font-size: 11px; line-height: 18px; font-weight: 800; color: var(--on-coral); background: var(--coral, var(--accent));
  }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
  @media (max-width: 359px) { .belt { gap: 3px; } .tool { padding: 6px 0; font-size: 11px; letter-spacing: -0.3px; } }
  .pouch { display: grid; gap: 8px; padding: 12px; margin-top: 4px; border-radius: 16px; background: var(--surface); border: 1px solid var(--line); min-width: 0; }
  .door { min-height: 44px; padding: 8px 14px; border-radius: 999px; font-size: 15px; font-weight: 600; text-align: left; color: var(--ink); background: var(--accent-soft); border: 1px solid transparent; }
  .door:active, .mini:active { transform: scale(0.97); }
  .stamps { font-weight: 500; color: var(--muted); }
  .wheels { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 6px; min-height: 24px; margin-top: 2px; }
  .wheels small { font-size: 10.5px; line-height: 1.1; text-align: center; color: var(--muted); transition: opacity var(--dur-reveal) var(--ease); overflow-wrap: anywhere; }
  .wheels small.off { opacity: 0; }
  @media (max-width: 359px) { .wheels { gap: 3px; } .wheels small { font-size: 10px; } }
  .notes { display: flex; flex-wrap: wrap; gap: 8px 6px; }
  .note { min-height: 44px; padding: 6px 12px; border-radius: 999px; font-size: 14px; color: var(--muted); background: transparent; border: 1.5px dashed var(--line); }
  .note:active { transform: scale(0.97); }
  .plbl { margin: 0; font-size: 14px; font-weight: 600; color: var(--muted); }
  .boostrow { display: flex; gap: 6px; min-width: 0; }
  .line { flex: 1 1 auto; min-width: 0; color: var(--accent); }
  .mini { min-height: 44px; min-width: 44px; padding: 0; border-radius: 999px; font-size: 16px; color: var(--muted); background: transparent; border: 1px solid var(--line); }
  @media (prefers-reduced-motion: reduce) { .tool:active, .door:active, .note:active { transform: none; } .wheels small { transition: none; } }
</style>
