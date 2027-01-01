<script>
  /* 🧰 Results belt (Package C1, SPEC LOCKED 12/08, #25 #30 #33): five fixed holsters right on top of the prompt,
     symbol + one word, all visible, never buried in ⋯: 🔊 Hear · ✨ Glow · 🩻 X-ray · 🧠 Remember · 📝 Notes.
     Each opens its pouch: Hear its follow-along player (HearIt.svelte), Glow the Glow-Up (GlowUp.svelte), X-ray in
     the prompt's place (PromptXray.svelte, via xray.show), Remember and Notes their pouches right under the belt
     (in App.svelte, so app.js finds their buttons from the start). One pouch open at a time.
     Remember opens by itself when there is something new to remember (it used to sit loose under the result).
     History: v2.1.42 tried folding Hear it, Glow-Up and X-ray into a closed More (#33); Kevin's Test lab check (11/15)
     said they'd never be looked at there, so they stay out in plain view as holsters.
     AGT-21 (v2.1.30): a one-line hint says what Glow-Up and X-ray are, until you tap either one once. Only a yes/no
     flag is saved, never anything you typed. */
  import { untrack, tick } from 'svelte';
  import { xray } from './lib/xray.svelte.js';
  import { ui } from './lib/ui.svelte.js';
  import { memory } from './lib/memory.svelte.js';
  import { canSpeak } from './lib/speak.js';
  import LazyPart from './LazyPart.svelte';
  import { glowPart } from './lib/glowpart.js';
  import HearIt from './HearIt.svelte';

  let glowUp = $state();
  const HINT_KEY = 'stp-xbar-hint';
  let hint = $state((() => { try { return localStorage.getItem(HINT_KEY) !== '1'; } catch (e) { return true; } })());
  function hintSeen() { if (!hint) return; hint = false; try { localStorage.setItem(HINT_KEY, '1'); } catch (e) {} }

  /* A tapped pouch slides up just enough to clear the dock (it opens under the belt, often below the fold). */
  async function bringUp(k) {
    await tick();
    const el = document.getElementById(k + 'Pouch'); if (!el || el.hidden) return;
    const dock = document.getElementById('nextDock'), bar = dock && dock.querySelector('.bar');
    const floor = (bar && dock.checkVisibility() ? bar.getBoundingClientRect().top : innerHeight) - 12;
    const r = el.getBoundingClientRect(), by = Math.min(r.bottom - floor, r.top - 12);
    if (by > 4) scrollBy({ top: by, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }
  const tap = (k) => () => { ui.resultPouch = ui.resultPouch === k ? '' : k; if (ui.resultPouch) bringUp(k); };
  /* Hear, Glow and X-ray open their own views, so they close the Remember or Notes pouch. */
  function capture(e) {
    const t = e.target.closest && e.target.closest('#glowBtn, #xrayBtn, #hearBtn, #hearTool');
    if (!t) return;
    if (t.id !== 'hearBtn' && t.id !== 'hearTool') hintSeen();
    if (t.id !== 'hearTool') ui.resultPouch = '';
  }
  /* Something new to remember: the Remember pouch opens by itself, unless another pouch is open. */
  const offers = $derived(memory.active ? memory.suggestions.length : 0);
  let had = 0;
  $effect(() => {
    const n = offers;
    untrack(() => { if (n && !had && !ui.resultPouch) ui.resultPouch = 'remember'; if (!n && ui.resultPouch === 'remember' && had) ui.resultPouch = ''; had = n; });
  });
  /* A new prompt starts with the pouches closed (Remember may open again right after). */
  $effect(() => { xray.run; untrack(() => { if (ui.resultPouch !== 'remember' || !offers) ui.resultPouch = ''; }); });
</script>

{#if xray.prompt && !xray.show}
  <div class="xbar rbelt" id="xrayBar" role="group" aria-label="Results belt" onclickcapture={capture}>
    {#if canSpeak}<HearIt />{:else}<button type="button" class="tool" id="hearTool" aria-expanded={ui.resultPouch === 'hear'} onclick={tap('hear')}><span class="sym" aria-hidden="true">🔊</span><span class="word">Hear</span></button>{/if}
    <button type="button" id="glowBtn" class="glow" aria-label="Glow-Up" onclick={() => glowUp.open()}><span class="sym" aria-hidden="true">✨</span><span class="word">Glow</span></button>
    <button type="button" id="xrayBtn" class="tool xbtn" aria-pressed="false" onclick={() => (xray.show = true)}><span class="sym" aria-hidden="true">🩻</span><span class="word">X-ray</span></button>
    <button type="button" class="tool" id="rememberTool" aria-expanded={ui.resultPouch === 'remember'} aria-controls="rememberPouch" onclick={tap('remember')}>
      <span class="sym" aria-hidden="true">🧠</span><span class="word">Remember</span>{#if offers && ui.resultPouch !== 'remember'}<b class="dot" id="rememberDot"><i class="sr">{' · '}</i>{offers}</b>{/if}
    </button>
    <button type="button" class="tool" id="notesTool" aria-expanded={ui.resultPouch === 'notes'} aria-controls="notesPouch" onclick={tap('notes')}>
      <span class="sym" aria-hidden="true">📝</span><span class="word">Notes</span>
    </button>
  </div>
  <LazyPart bind:this={glowUp} load={glowPart} name="Glow-Up" />
  {#if !canSpeak && ui.resultPouch === 'hear'}
    <div class="rpouch" id="hearPouch"><p>This browser can't read out loud. Safari on iPhone and Chrome can, with the volume up.</p></div>
  {/if}
  {#if hint}
    <p class="xhint" id="xbarHint">✨ Glow-Up shows your messy words turning into this prompt. 🩻 X-ray shows which parts came from you.</p>
  {/if}
{/if}

<style>
  /* Same pill as X-ray, outlined so X-ray stays the main one. */
  .glow { margin-right: auto; min-height: 44px; padding: 0 12px; display: inline-flex; align-items: center; justify-content: center; border-radius: 999px; font-size: 14px; font-weight: 700; color: var(--accent); background: none; border: 1.5px solid var(--accent-soft); }
  /* Five fixed holsters, symbol over one word (the B1 tool belt look): fits a 320 phone. Remember is the one long word,
     so its column fits the word and the other four share the rest (equal columns cut it to Reme...). */
  .rbelt { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1fr) auto minmax(0, 1fr); gap: 6px; margin-bottom: 8px; scroll-margin-top: 12px; min-width: 0; }
  /* Anything else the parts draw (Hear it's player and notes, the Glow-Up dialog) takes a full row under the holsters. */
  .rbelt > :global(:not(.tool):not(#hearBtn):not(#glowBtn)) { grid-column: 1 / -1; order: 10; }
  .rbelt :global(.tool), .rbelt :global(#hearBtn), .rbelt :global(#glowBtn) {
    position: relative; display: grid; justify-items: center; align-content: center; gap: 2px; min-width: 0; margin: 0;
    min-height: 58px; padding: 6px 2px; border-radius: 14px; font-size: 13px; font-weight: 700; line-height: 1.1;
    color: var(--ink); background: var(--accent-soft); border: 1.5px solid transparent;
  }
  .rbelt :global(.sym) { font-size: 20px; line-height: 1; }
  .rbelt :global(.word) { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .rbelt :global(.tool[aria-expanded='true']), .rbelt :global(#hearBtn[aria-pressed='true']) { border-color: var(--coral, var(--accent)); color: var(--coral, var(--accent)); background: var(--surface); }
  .rbelt :global(.tool:active), .rbelt :global(#hearBtn:active), .rbelt :global(#glowBtn:active) { transform: scale(0.96); }
  .rbelt :global(#rememberTool) { padding-inline: 6px; }
  .dot { position: absolute; top: 3px; right: 4px; min-width: 18px; height: 18px; padding: 0 5px; box-sizing: border-box;
    border-radius: 999px; font-size: 11px; line-height: 18px; font-weight: 800; color: var(--on-coral); background: var(--coral, var(--accent)); }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
  @media (max-width: 359px) { .rbelt { gap: 3px; } .rbelt :global(.tool), .rbelt :global(#hearBtn), .rbelt :global(#glowBtn) { padding: 6px 0; font-size: 11px; letter-spacing: -0.3px; } .rbelt :global(#rememberTool) { padding-inline: 4px; } }
  @media (prefers-reduced-motion: reduce) { .rbelt :global(.tool:active), .rbelt :global(#hearBtn:active), .rbelt :global(#glowBtn:active) { transform: none; } }
  .rpouch { padding: 12px; margin: -2px 0 10px; border-radius: 16px; background: var(--surface); border: 1px solid var(--line); }
  .rpouch p { margin: 0; font-size: 14px; color: var(--muted); }
  .xhint { margin: -2px 0 10px; font-size: 13px; line-height: 1.4; color: var(--muted); }
</style>
