<script>
  /* Staging bar (12/16, AGT-252 + AGT-292). Staging build only, under the STAGING badge; App.svelte loads it
     only when __CHANNEL__ is 'staging', so the live files never carry it.
     - 🧪 Test lab opens the lab (same as #testlab).
     - Pulse (mini Crumple Pal) opens #pulse.
     - 👀 View as flips Dev / Normal user while dev tools are on. Normal user = core.dev reads off everywhere
       (core.svelte.js); memory only, so a reload lands in Dev, and stp-dev is never written.
     While in Normal user, Pal's sticker sits at the top of the page; tap it to flip back. */
  import { core } from './lib/core.svelte.js';
  import { lab } from './lib/testlab.svelte.js';
  import PalIcon from './PalIcon.svelte';

  function openLab() { lab.fromHash = true; lab.open = true; }
  function openPulse() { if (location.hash === '#pulse') window.dispatchEvent(new HashChangeEvent('hashchange')); else location.hash = '#pulse'; }
  function flip() { core.setViewAs(core.viewAs === 'user' ? 'dev' : 'user'); }
  $effect(() => { document.documentElement.classList.toggle('viewas-user', core.asUser); });
  /* This bar loads late and pushes the page down, so the words box decides its short-screen height again (lib/grow.js). */
  $effect(() => { document.getElementById('thoughts')?.dispatchEvent(new Event('stp:room')); });
</script>

<div class="stagebar" id="stageBar" role="toolbar" aria-label="Staging tools">
  <button type="button" class="stagepill" id="stageLab" onclick={openLab}><span aria-hidden="true">🧪</span> Test lab</button>
  <button type="button" class="stagepill" id="stagePulse" onclick={openPulse}><PalIcon name="pal-idle" size={18} /> Pulse</button>
  {#if core.realDev}
    <button type="button" class="stagepill viewas" id="viewAs" class:user={core.asUser} aria-pressed={core.asUser} onclick={flip}><span aria-hidden="true">👀</span> View as: {core.asUser ? 'Normal user' : 'Dev'}</button>
  {/if}
</div>
{#if core.asUser}
  <button type="button" class="viewsticker" id="viewSticker" onclick={() => core.setViewAs('dev')}>
    <PalIcon name="pal-wink" size={28} /><span><b>You're seeing what a normal user sees.</b> <span class="back">Tap to go back to Dev</span></span>
  </button>
{/if}

<style>
  .stagebar { max-width: 640px; margin: -4px auto 12px; display: flex; flex-wrap: wrap; gap: 8px; justify-content: center; }
  .stagepill {
    display: inline-flex; align-items: center; gap: 6px; min-height: var(--tap, 44px); padding: 0 14px;
    border-radius: var(--r-pill, 999px); border: 2px solid #2a1c00; background: #fbe3b0; color: #2a1c00;
    font: 700 14px var(--body); cursor: pointer;
  }
  .stagepill:active { transform: scale(0.96); }
  /* Big and simple mode shows only the essentials, so the staging bar steps aside there too. */
  :global(html.simple) .stagebar, :global(html.duel) .stagebar { display: none; }
  .viewas.user { background: #2a1c00; color: #fbe3b0; }
  .viewsticker {
    position: sticky; top: max(8px, env(safe-area-inset-top)); z-index: 60; display: flex; align-items: center; gap: 10px;
    max-width: 640px; width: 100%; margin: 0 auto 12px; padding: 8px 14px; border-radius: 16px; text-align: left;
    background: #fffaf0; color: #2a1c00; border: 2px dashed #2a1c00; box-shadow: 0 4px 14px rgb(0 0 0 / 0.15);
    font: 400 14px/1.35 var(--body); cursor: pointer; rotate: -1deg;
  }
  .viewsticker .back { text-decoration: underline; }
  /* Normal user: core.dev already reads off everywhere; these are the staging-only switches and the run stats panel
     that sit outside core.dev, so the page looks like live's. Nothing is saved or turned off. Here, not in app.css,
     so the live files never carry it. */
  :global(html.viewas-user .devonly), :global(html.viewas-user #testLog) { display: none !important; }
  @media (prefers-reduced-motion: reduce) { .stagepill:active { transform: none; } }
</style>
