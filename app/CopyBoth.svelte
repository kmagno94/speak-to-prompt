<script>
  /* ☑️ Copy both (Package C2, SPEC LOCKED 12/08, option A): one checkbox line under the prompt, only when your note is
     about 120 words or more. Off by default; the choice is remembered on this browser (a setting, never your words).
     When it's ticked, the dock's Copy prompt copies the prompt first, then "My original note:" with your words under it
     (app.js, #copy), so the chat that gets it has the whole picture. The 📝 Notes pouch keeps its own Copy prompt + my note. */
  import { myNote } from './lib/note.svelte.js';
  import { ui } from './lib/ui.svelte.js';

  const LONG_NOTE = 120;
  const words = $derived(String(myNote.parts?.words || '').trim().split(/\s+/).filter(Boolean).length);
  const show = $derived(!!myNote.parts && words >= LONG_NOTE);
  function save(on) {
    ui.copyBoth = on;
    try { if (on) localStorage.setItem('stp-copy-both', '1'); else localStorage.removeItem('stp-copy-both'); } catch (e) {}
  }
</script>

{#if show}
  <label class="copyboth" id="copyBothRow">
    <input type="checkbox" id="copyBoth" checked={ui.copyBoth} onchange={(e) => save(e.currentTarget.checked)}>
    <span>Long note? Copy it along so no detail gets lost.</span>
  </label>
{/if}

<style>
  .copyboth { display: flex; align-items: center; gap: 10px; min-height: 44px; margin: 2px 0 0; padding: 4px 2px; font-size: 15px; color: var(--ink); cursor: pointer; line-height: 1.35; }
  .copyboth input { width: 22px; height: 22px; flex: none; margin: 0; accent-color: var(--coral-shadow); }
</style>
