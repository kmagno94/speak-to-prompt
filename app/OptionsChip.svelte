<script>
  /* Options (#29 Calm first screen, v2.1.42): on first load the page shows the words box and
     Build my prompt. Mode and the four sliders sit behind this chip (My context has its own chip
     next to it since v2.1.133), which
     always says the mode you are in (Options · Quick), since that is the one setting that
     changes how long Build takes. Tapping it opens them inline right under it, and Build my
     prompt moves down with them. My context sits at the top of the panel (v2.1.48) so you
     can pick pieces without scrolling. Open or closed is kept in memory only: closed on every load.
     The parts stay on the page while it is closed (the mode still follows your key, and
     picked context still goes into the prompt), they are only out of sight. */
  import { ui } from './lib/ui.svelte.js';
  import { context } from './lib/context.svelte.js';
  import { starter } from './lib/starter.svelte.js';
  import { SLIDERS } from './lib/starters.js';
  import ModePicker from './ModePicker.svelte';
  import ContextRow from './ContextRow.svelte';
  import { tick } from 'svelte';
  import { ms } from './lib/motion.js';

  import { cook } from './lib/cook.svelte.js';
  const mode = $derived(ui.mode === 'auto' ? 'Auto' : ui.mode === 'quick' ? 'Quick' : 'Normal');
  /* v2.1.133: My context has its own chip next to Options, saying how many pieces are on, so it is never
     buried and stays one tap away while you explore during a cook. The editor can be opened from elsewhere
     (Save as context): it lives in the My context panel, so open that. */
  const ctxSaid = $derived(context.chosen.length ? context.chosen.length + ' on' : 'None');
  const cooking = $derived(ui.exploring && !!cook.place && !cook.done);
  $effect(() => { if (context.open) ui.contextOpen = true; });

  /* Snap to My context (v2.1.48, idea mwmew9f943qi): when My context opens and the My context
     chips land below the screen, the page scrolls so the chip sits near the top and every
     context chip is in view, ready to tap. Nothing moves when they already fit. */
  let chipEl = $state();
  function toggle() { ui.optionsOpen = !ui.optionsOpen; }
  async function toggleCtx() {
    ui.contextOpen = !ui.contextOpen;
    if (!ui.contextOpen) return;
    await tick();
    const row = document.getElementById('contextRow');
    if (!row || !chipEl) return;
    const r = row.getBoundingClientRect();
    if (r.bottom <= innerHeight - 12) return;
    const by = Math.min(r.bottom - innerHeight + 24, chipEl.getBoundingClientRect().top - 12);
    if (by > 0) window.scrollBy({ top: by, behavior: ms(1) ? 'smooth' : 'auto' });
  }

  function said(sl) {
    const t = sl.steps[starter.tune[sl.key] - 1];
    return t ? t.charAt(0).toUpperCase() + t.slice(1) : 'No preference';
  }
</script>

<div class="optrow">
  <button type="button" class="optchip" id="contextChip" aria-expanded={ui.contextOpen} aria-controls="contextPanel" bind:this={chipEl}
          onclick={toggleCtx}>
    <span aria-hidden="true">📎</span> Context · <b id="contextSaid">{ctxSaid}</b><i class="chev" aria-hidden="true">▾</i>
  </button>
  <button type="button" class="optchip" id="optionsChip" aria-expanded={ui.optionsOpen} aria-controls="optionsPanel"
          onclick={toggle}>
    <span aria-hidden="true">⚙️</span> Options · <b id="optionsMode">{mode}</b><i class="chev" aria-hidden="true">▾</i>
  </button>
</div>

<div class="optpanel" id="contextPanel" hidden={!ui.contextOpen}>
  {#if cooking}<p class="ctxnext" id="contextNext">Changes go into your next prompt.</p>{/if}
  <ContextRow />
</div>

<div class="optpanel" id="optionsPanel" hidden={!ui.optionsOpen}>
  <ModePicker />
  <div class="tune" id="optionsTune">
    <div class="tunehead">
      <p>Fine-tune it</p>
      {#if starter.tuned}<button type="button" id="optTuneReset" class="reset" onclick={() => starter.resetTune()}>Reset to middle</button>{/if}
    </div>
    {#each SLIDERS as sl (sl.key)}
      <div class="slider">
        <label for="opt-tune-{sl.key}">{sl.label}</label>
        <input type="range" id="opt-tune-{sl.key}" min="1" max="5" step="1" bind:value={starter.tune[sl.key]} aria-valuetext={said(sl)}>
        <div class="ends"><span>{sl.low}</span><span>{sl.high}</span></div>
        <b class:off={Number(starter.tune[sl.key]) === 3}>{said(sl)}</b>
      </div>
    {/each}
    <p class="tunenote" id="optTuneNote">{starter.tuneLines.length ? 'Goes in with your words when you build: ' + starter.tuneLines.map((t) => t.line).join(' ') : 'In the middle, the sliders add nothing.'}</p>
  </div>
</div>

<style>
  /* v2.1.133: filled cream like the Find food chip, dark text, coral while open: clearly tappable, still quieter than Build my prompt. */
  .optrow { grid-column: 1 / -1; display: flex; gap: 8px; min-width: 0; max-width: 420px; }
  .optchip {
    flex: 1 1 0; min-width: 0; display: inline-flex; align-items: center; justify-content: center; gap: 5px;
    min-height: var(--tap, 44px); padding: 8px 10px; border-radius: 999px; font-size: 14px; font-weight: 600; white-space: nowrap;
    color: var(--ink); background: var(--accent-soft); border: 1px solid transparent;
  }
  .optchip b { color: var(--ink); font-weight: 700; }
  .optchip[aria-expanded='true'] { border-color: var(--coral, var(--accent)); color: var(--coral, var(--accent)); }
  .optchip[aria-expanded='true'] b { color: inherit; }
  .optchip:active { transform: scale(0.97); }
  @media (max-width: 380px) { .optchip { font-size: 13px; padding: 8px 6px; gap: 3px; } }
  .ctxnext { margin: 0; font-size: 13px; color: var(--muted); }
  .chev { font-style: normal; font-size: 12px; transition: transform 0.18s ease; }
  .optchip[aria-expanded='true'] .chev { transform: rotate(180deg); }
  .optpanel { grid-column: 1 / -1; display: grid; grid-template-columns: minmax(0, 1fr); gap: 10px; min-width: 0; animation: optin 0.18s ease; }
  .optpanel[hidden] { display: none; }
  @keyframes optin { from { opacity: 0; transform: translateY(-6px); } to { opacity: 1; transform: none; } }
  .tune { display: grid; gap: 12px; padding: 12px 14px; border-radius: 12px; border: 1px solid var(--line); }
  .tunehead { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-height: 28px; }
  .tunehead p { margin: 0; font-size: 14px; font-weight: 700; color: var(--muted); }
  .reset { background: none; border: none; padding: 4px 2px; min-height: 0; box-shadow: none; color: var(--muted); font: inherit; font-size: 14px; text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }
  .slider { display: grid; grid-template-columns: 76px minmax(0, 1fr); column-gap: 10px; row-gap: 2px; align-items: center; }
  .slider label { font-weight: 700; font-size: 15px; }
  /* 44px to grab, the same space on the page: the extra overlaps the row gaps (polish, mid 1129). */
  .slider input { width: 100%; margin: -6px 0; height: var(--tap, 44px); position: relative; accent-color: var(--accent); cursor: pointer; }
  .slider .ends, .slider b { grid-column: 2; }
  .slider .ends { display: flex; justify-content: space-between; font-size: 12px; color: var(--muted); }
  .slider b { font-size: 13px; color: var(--accent); }
  .slider b.off { color: var(--muted); font-weight: 400; }
  .tunenote { margin: 0; font-size: 13px; line-height: 1.4; color: var(--muted); }
  @media (prefers-reduced-motion: reduce) { .optpanel { animation: none; } .chev { transition: none; } }
</style>
