<script>
  /* ✂️ Sliders set themselves (AGT-31): one line saying what the app picked for this prompt, with Adjust and Not this
     time. Building is the yes. The words box has one (Regular and Simple); the last screens of Guide me and Cards pass
     their own text. Never inside an .sx wrapper: Simple hides those. The rules are in lib/tune.svelte.js. */
  import { onMount } from 'svelte';
  import { slide } from 'svelte/transition';
  import { tune } from './lib/tune.svelte.js';
  import { starter } from './lib/starter.svelte.js';
  import { walk } from './lib/walk.svelte.js';
  import { duel } from './lib/duel.svelte.js';
  import { ui } from './lib/ui.svelte.js';
  import { SLIDERS } from './lib/starters.js';
  import { longPaste } from './lib/pasted.js';
  import { lineOf } from './lib/autotune.js';
  import { ms, SPEED } from './lib/motion.js';

  let { text = null, own = null } = $props();
  const path = $derived(text !== null);
  /* Not while another path has the screen, during a Rework (its box holds the prompt), or over the starter's own sliders. */
  const here = $derived(path || !((walk.on && walk.phase === 'steps') || duel.on || ui.round || (starter.open && starter.done)));
  const shown = $derived(here ? (path ? tune.plan(text, { path: true, own }) : tune.now).shown : []);
  let open = $state(false);
  $effect(() => { if (!shown.length) open = false; });

  const said = (sl, step) => { const t = sl.steps[step - 1]; return t ? t.charAt(0).toUpperCase() + t.slice(1) : 'No preference'; };

  onMount(() => {
    if (path) return;
    const box = document.getElementById('thoughts');
    const sync = () => { tune.box = box.value; };
    /* A long paste, in any path's box, is something to read, not the person talking. */
    const pasted = (e) => { const hit = longPaste(e.type === 'paste' ? e.clipboardData?.getData('text/plain') : e.detail); if (hit) tune.paste = hit; };
    box.addEventListener('input', sync); box.addEventListener('stp:changed', sync);
    document.addEventListener('paste', pasted, true); box.addEventListener('stp:pasted', pasted);
    sync();
    return () => {
      box.removeEventListener('input', sync); box.removeEventListener('stp:changed', sync);
      document.removeEventListener('paste', pasted, true); box.removeEventListener('stp:pasted', pasted);
    };
  });
</script>

{#if shown.length}
  <div class="auto" class:big={path || ui.simple} id="autoTune" transition:slide={{ duration: ms(SPEED.reveal) }}>
    <p id="autoTuneLine" role="status"><span aria-hidden="true">🎚️</span> {lineOf(shown)}</p>
    <div class="acts">
      <button type="button" id="autoTuneAdjust" aria-expanded={open} aria-controls="autoTunePanel" onclick={() => (open = !open)}>{open ? 'Done' : 'Adjust'}</button>
      <button type="button" id="autoTuneNo" onclick={() => tune.notThisTime()}>Not this time</button>
    </div>
    <div class="panel" id="autoTunePanel" hidden={!open}>
      {#each shown as g (g.key)}
        {@const sl = SLIDERS.find((s) => s.key === g.key)}
        <div class="slider">
          <label for="auto-tune-{g.key}">{sl.label}</label>
          <input type="range" id="auto-tune-{g.key}" min="1" max="5" step="1" value={g.step} oninput={(e) => tune.adjust(g.key, e.currentTarget.value)} aria-valuetext={said(sl, g.step)}>
          <div class="ends"><span>{sl.low}</span><span>{sl.high}</span></div>
          <b>{said(sl, g.step)}</b>
        </div>
      {/each}
    </div>
  </div>
{/if}

<style>
  .auto { display: grid; grid-template-columns: minmax(0, 1fr); gap: 4px; min-width: 0; text-align: left; font-size: 15px; color: var(--ink); }
  p { margin: 0; line-height: 1.4; overflow-wrap: anywhere; }
  .acts { display: flex; flex-wrap: wrap; gap: 0 18px; }
  .acts button { min-height: 44px; padding: 4px 2px; border: 0; background: none; box-shadow: none; color: var(--ink); font: inherit; font-weight: 700; text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }
  .panel { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; padding-bottom: 6px; }
  .panel[hidden] { display: none; }
  .slider { display: grid; grid-template-columns: minmax(0, 1fr); gap: 2px; }
  .slider label { font-weight: 700; }
  .slider input { width: 100%; margin: 0; height: 44px; accent-color: var(--accent); cursor: pointer; }
  .ends { display: flex; justify-content: space-between; font-size: 13px; color: var(--muted); }
  .slider b { color: var(--accent); }
  .big { font-size: 20px; gap: 8px; }
  .big .acts button { min-height: 64px; }
  .big .ends { font-size: 17px; }
  .big .slider input { height: 64px; }
</style>
