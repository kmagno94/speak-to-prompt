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
  import { tune } from './lib/tune.svelte.js';
  import { SLIDERS } from './lib/starters.js';
  import ModePicker from './ModePicker.svelte';
  import ContextRow from './ContextRow.svelte';
  import StyleChips from './StyleChips.svelte';
  import MemoryPanel from './MemoryPanel.svelte';
  import { memory } from './lib/memory.svelte.js';

  import { cook } from './lib/cook.svelte.js';
  import { ms } from './lib/motion.js';
  /* B1 (12/08): the 📎 Context and ⚙️ Auto holsters live on the tool belt (ToolBelt.svelte); this file
     keeps their two pouches. The editor can be opened from elsewhere (Save as context): it lives in the
     My context panel, so open that. */
  const cooking = $derived(ui.exploring && !!cook.place && !cook.done);
  $effect(() => { if (context.open) ui.contextOpen = true; });

  /* 🔑 Unlock smarter prompts (Package B2): its door sits inside ⚙️. The key panel itself stays where it
     is (its parts are wired by id, and the key code is hands off), so the door opens it and goes there. */
  function unlock() {
    ui.optionsOpen = false;
    const kp = document.getElementById('keyPanel');
    if (!kp) return;
    kp.open = true;
    kp.scrollIntoView({ behavior: ms(1) ? 'smooth' : 'auto', block: 'start' });
  }

  /* The sliders show where they'll sit for this prompt: yours, or the app's guess from your words (AGT-31). */
  const at = $derived(tune.now.values);
  const lines = $derived(starter.linesFor(at));
  function said(sl) {
    const t = sl.steps[at[sl.key] - 1];
    return t ? t.charAt(0).toUpperCase() + t.slice(1) : 'No preference';
  }
</script>

<div class="optpanel" id="contextPanel" hidden={!ui.contextOpen}>
  {#if cooking}<p class="ctxnext" id="contextNext">Changes go into your next prompt.</p>{/if}
  <ContextRow />
</div>

<div class="optpanel" id="optionsPanel" hidden={!ui.optionsOpen}>
  {#if !ui.hasKey}<button type="button" class="unlock" id="optUnlock" onclick={unlock}><span aria-hidden="true">🔑</span> Unlock smarter prompts <small>free, 1 minute</small></button>{/if}
  <ModePicker />
  <!-- Fine-tune, top to bottom (#125 Build 2; Kevin moved the sliders on top 12/22): 🎚️ Sliders, 🧬 Your style, 🧠 Facts about you. -->
  <div class="tune" id="optionsTune">
    <p class="tunename">Fine-tune it</p>
    <div class="tunehead">
      <h3>🎚️ Sliders</h3>
      {#if lines.length}<button type="button" id="optTuneReset" class="reset" onclick={() => tune.reset()}>Reset to middle</button>{/if}
    </div>
    {#each SLIDERS as sl (sl.key)}
      <div class="slider">
        <label for="opt-tune-{sl.key}">{sl.label}</label>
        <input type="range" id="opt-tune-{sl.key}" min="1" max="5" step="1" value={at[sl.key]} oninput={(e) => starter.move(sl.key, e.currentTarget.value)} aria-valuetext={said(sl)}>
        <div class="ends"><span>{sl.low}</span><span>{sl.high}</span></div>
        <b class:off={at[sl.key] === 3}>{said(sl)}</b>
      </div>
    {/each}
    <p class="tunenote" id="optTuneNote">{lines.length ? 'Goes in with your words when you build: ' + lines.map((t) => t.line).join(' ') : 'In the middle, the sliders add nothing.'} They're for this prompt only.</p>
    <div class="part"><StyleChips /></div>
    <details class="facts part" id="factsFold" bind:open={ui.factsOpen}>
      <summary>🧠 Facts about you{memory.facts.length ? ` · ${memory.facts.length}` : ''} <small>only when a prompt needs one</small></summary>
      <MemoryPanel />
    </details>
  </div>
</div>

<style>
  .ctxnext { margin: 0; font-size: 13px; color: var(--muted); }
  .optpanel { grid-column: 1 / -1; margin-top: 4px; display: grid; grid-template-columns: minmax(0, 1fr); gap: 10px; min-width: 0; animation: optin var(--dur-reveal) var(--ease); }
  .optpanel[hidden] { display: none; }
  @keyframes optin { from { opacity: 0; transform: translateY(-6px); } to { opacity: 1; transform: none; } }
  .tune { display: grid; gap: 12px; padding: 12px 14px; border-radius: 12px; border: 1px solid var(--line); }
  .tunehead { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-height: 28px; }
  .tunename { margin: 0; font-size: 14px; font-weight: 700; color: var(--muted); }
  .tunehead h3 { margin: 0; font-family: var(--display); font-size: 18px; }
  .part { padding-top: 12px; border-top: 1px solid var(--line); }
  .facts summary { min-height: 44px; display: flex; flex-wrap: wrap; align-items: center; column-gap: 8px; font-family: var(--display); font-size: 18px; font-weight: 700; cursor: pointer; list-style: none; }
  .facts summary::-webkit-details-marker { display: none; }
  .facts summary::after { content: '▾'; margin-left: auto; font-size: 14px; color: var(--muted); }
  .facts[open] summary::after { content: '▴'; }
  .facts summary small { font-family: var(--body); font-size: 13px; font-weight: 500; color: var(--muted); }
  .reset { background: none; border: none; padding: 4px 2px; min-height: 0; box-shadow: none; color: var(--muted); font: inherit; font-size: 14px; text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }
  .slider { display: grid; grid-template-columns: 76px minmax(0, 1fr); column-gap: 10px; row-gap: 2px; align-items: center; }
  .slider label { font-weight: 700; font-size: 15px; }
  /* 44px to grab, the same space on the page: the extra overlaps the row gaps (polish, mid 1129). */
  .slider input { width: 100%; margin: -6px 0; height: var(--tap, 44px); position: relative; accent-color: var(--accent); cursor: pointer; }
  .slider .ends, .slider b { grid-column: 2; }
  .slider .ends { display: flex; justify-content: space-between; font-size: 12px; color: var(--muted); }
  .slider b { font-size: 13px; color: var(--accent); }
  .slider b.off { color: var(--muted); font-weight: 400; }
  .unlock { justify-self: start; min-height: 44px; padding: 8px 14px; border-radius: 999px; font-size: 15px; font-weight: 700; text-align: left;
    color: var(--accent); background: var(--accent-soft); border: 1px solid transparent; }
  .unlock small { font-weight: 500; color: var(--muted); }
  .unlock:active { transform: scale(0.97); }
  .tunenote { margin: 0; font-size: 13px; line-height: 1.4; color: var(--muted); }
  @media (prefers-reduced-motion: reduce) { .optpanel { animation: none; } }
</style>
