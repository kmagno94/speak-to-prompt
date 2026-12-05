<script>
  /* Tip jar banner (AGT-18, decided 12/05): low-key, right under a finished prompt, every
     time one is on screen (it lives inside #result). Not a popup, nothing to dismiss,
     nothing saved or counted. A plain link to Ko-fi in a new tab: no widget, script, or
     tracker. Hidden in Big and simple mode, and when VITE_TIP_URL is empty. */
  import { TIP_URL } from './lib/tip.js';
  import { ui } from './lib/ui.svelte.js';
</script>

{#if TIP_URL && !ui.simple}
  <div class="tipbanner" id="tipBanner">
    <p class="line">Prompt engineering is free here. Coffee is not.</p>
    <a class="tipbtn" id="tipBtn" href={TIP_URL} target="_blank" rel="noopener">☕ Buy me a coffee</a>
    <p class="small">Tips keep JumblePal free.</p>
  </div>
{/if}

<style>
  .tipbanner { margin-top: 12px; padding: 12px 14px; border: 1px solid var(--line); border-radius: 14px; background: var(--bg); display: grid; justify-items: start; gap: 8px; min-width: 0; }
  .line { margin: 0; font-size: 15px; line-height: 1.4; color: var(--ink); overflow-wrap: anywhere; }
  .tipbtn { display: inline-flex; align-items: center; min-height: var(--tap); padding: 0 16px; border-radius: 999px; border: 1px solid var(--line); background: var(--surface); color: var(--ink); font-weight: 700; font-size: 15px; text-decoration: none; }
  .tipbtn:hover { border-color: var(--accent); }
  .tipbtn:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; }
  .small { margin: 0; font-size: 13px; color: var(--muted); }
</style>
