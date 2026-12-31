<script>
  /* 🎮 Pick your path (AGT-298, v2.1.209): the same tabs in every mode, on top of the words box. One tap switches, brings your
     words along, and this browser opens that way next time. Only the on or off flags the modes already had are saved
     (lib/simple.js, lib/walkkeep.js, lib/playkeep.js), never words. A new path later is one more line in PATHS. */
  import { onMount, tick } from 'svelte';
  import { ui } from './lib/ui.svelte.js';
  import { walk } from './lib/walk.svelte.js';
  import { duel } from './lib/duel.svelte.js';
  import { car } from './lib/car.svelte.js';
  import { trail } from './lib/trail.js';
  import { keepSimple, exitSimple } from './lib/simple.js';
  const PATHS = [
    { id: 'pal', emoji: '🙋', label: 'Guide me', say: 'Guide me, one question at a time' },
    { id: 'play', emoji: '🃏', label: 'Cards', say: 'Cards, tap the ones that fit you' },
    { id: 'big', emoji: '🔍', label: 'Simple', say: 'Simple, big and easy to read' },
    { id: 'regular', emoji: '🧰', label: 'Regular', say: 'Regular, with all the tools' }
  ];
  const now = $derived(duel.on ? 'play' : walk.on ? 'pal' : ui.simple ? 'big' : 'regular');
  /* Only before a build (Guide me and Cards: only on their first screens): gone while it runs, asks, or shows a prompt. Read from the page, like JourneyStrip. ↻ New brings them back. */
  let busy = $state(false);
  const show = $derived(duel.on ? duel.step === 'hand' || duel.step === 'start' : walk.on ? walk.phase === 'steps' && walk.step === 'home' : !busy && !ui.buildLabel && !ui.cookScreen && !ui.cookPill);
  onMount(() => {
    const parts = ['qa', 'result', 'buildTrack'].map((id) => document.getElementById(id)).filter(Boolean);
    const look = () => { busy = parts.some((el) => !el.hidden); };
    const mo = new MutationObserver(look);
    parts.forEach((el) => mo.observe(el, { attributes: true, attributeFilter: ['hidden'] }));
    look();
    trail.here = () => now;
    document.addEventListener('input', wrote, true); document.addEventListener('click', tapped, true);
    return () => { mo.disconnect(); document.removeEventListener('input', wrote, true); document.removeEventListener('click', tapped, true); };
  });
  /* A path is started (lib/trail.js): words in the box, or a tap past Guide me's or Cards' first screen. */
  function wrote(e) {
    if (e.target.id !== 'thoughts' || !e.target.value.trim() || walk.on || duel.on || car.on) return;
    if (trail.via) { if (!e.isTrusted) return; trail.via = ''; }   /* Cards and Car mode fill the box on their way to Build */
    trail.begin(now);
  }
  function tapped() {
    if (car.on) return;
    if (duel.on ? duel.game.run.length : walk.on && walk.phase === 'steps' && walk.step !== 'home' && walk.step !== 'key') trail.begin(now);
  }
  async function go(id) {
    if (id === now) return;
    document.dispatchEvent(new Event('stp:held'));   /* stops the mic */
    if (id !== 'pal' && walk.kept) walk.keepOn(false);   /* one way in every time: the last one you picked */
    if (duel.on) duel.exit(true);   /* your words and picks, too */
    if (walk.on) walk.onleave?.();   /* puts your words in the box */
    if (ui.simple) { exitSimple(); ui.simple = ui.simpleKept = ui.simplePreview = ui.bigTyping = false; }
    if (id === 'pal') { walk.keepOn(true); walk.enter(); }   /* takes the box's words along */
    if (id === 'play') duel.enter(true);
    if (id === 'big') { keepSimple(); ui.simple = ui.simpleKept = true; }
    window.scrollTo({ top: 0 });
    await tick(); await tick();   /* after the new screen has placed its own cursor */
    document.getElementById('thoughts')?.dispatchEvent(new Event('stp:path'));   /* the words box fits its new layout (lib/grow.js) */
    document.querySelector(`#modeTabs [data-path="${id}"]`)?.focus({ preventScroll: true });
  }
</script>

{#if show}
  <div class="paths" id="modeTabs" role="group" aria-label="Pick your path">
    {#each PATHS as p (p.id)}
      <button type="button" data-path={p.id} aria-label={p.say} aria-pressed={now === p.id} onclick={() => go(p.id)}>{#if now === p.id}<span class="em" aria-hidden="true">{p.emoji}</span>{/if}{p.label}</button>
    {/each}
  </div>
  <!-- 🚗 The switch sits in the top row, which only Regular shows (AGT-303). -->
  {#if now !== 'regular'}<button type="button" id="carIn" onclick={() => car.enter()}>🚗 Car mode</button>{/if}
{/if}

<style>
  .paths { display: flex; gap: 4px; padding: 0 14px; }
  .paths button { flex: 1 1 auto; min-width: 0; min-height: 44px; padding: 4px 6px; border: 1px solid var(--card-edge); border-bottom: 0; border-radius: 14px 14px 0 0;
    background: var(--chip-bg); color: var(--ink); font-size: 15px; font-weight: 700; white-space: nowrap; box-shadow: none; }
  .em { margin-right: 5px; }
  .paths button[aria-pressed='true'] { background: var(--card); box-shadow: inset 0 3px 0 var(--coral); }
</style>
