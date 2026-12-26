<script>
  /* 🗂️ Pocket (#121) under the words box:
     - Pocket on and words in the box: 📌 Save for later.
     - After ✏️ Add to it in the Pocket (v2.1.180) the thought's words are back in the box: 📌 Save to Pocket updates
       that same thought with whatever the box says now. ✕ stops editing it (the thought stays as it was).
       Saved words leave the box: they're in the Pocket now.
     - A 🔗 #pocket= drop-in link with the Pocket off put its words in the box: Turn on Pocket to save
       these for later? (round 5). Turning it on from here saves them. */
  import { onMount } from 'svelte';
  import { slide } from 'svelte/transition';
  import { pocket } from './lib/pocket.svelte.js';
  import { ms, SPEED } from './lib/motion.js';

  let { onopen = () => {} } = $props();
  let text = $state('');
  let box;
  onMount(() => {
    box = document.getElementById('thoughts');
    const sync = () => { text = box.value; if (pocket.nudge && box.value.trim() !== pocket.nudge.trim() && !box.value.includes(pocket.nudge.trim())) pocket.nudge = ''; };
    box.addEventListener('input', sync);
    box.addEventListener('stp:changed', sync);
    sync();
    return () => { box.removeEventListener('input', sync); box.removeEventListener('stp:changed', sync); };
  });
  const adding = $derived(pocket.addTo && pocket.data ? pocket.data.thoughts.find((t) => t.id === pocket.addTo) : null);
  const addName = $derived(adding ? adding.parts[0].text.replace(/\s+/g, ' ').trim().split(' ').slice(0, 4).join(' ').replace(/[,.;:!?]+$/, '') : '');
  function save() {
    if (pocket.saveThought(box.value)) {
      box.value = '';
      box.dispatchEvent(new Event('stp:changed'));
      box.dispatchEvent(new Event('input', { bubbles: true }));
    }
  }
</script>

{#if pocket.on && (text.trim() || adding)}
  <div class="psave" id="pocketSaveRow" transition:slide={{ duration: ms(SPEED.reveal) }}>
    {#if adding}
      <span class="editing" id="pocketEditing">✏️ Editing “{addName}”</span>
      <button type="button" class="save" id="pocketSave" disabled={!text.trim()} onclick={save}>📌 Save to Pocket</button>
      <button type="button" class="x" id="pocketAddCancel" aria-label="Stop editing that thought" onclick={() => (pocket.addTo = '')}>✕</button>
    {:else}
      <button type="button" class="save" id="pocketSave" onclick={save}>📌 Save for later</button>
    {/if}
  </div>
{:else if !pocket.on && pocket.nudge}
  <div class="pnudge" id="pocketNudge" role="status" transition:slide={{ duration: ms(SPEED.reveal) }}>
    <p>Turn on Pocket to save these for later?</p>
    <div class="row">
      <button type="button" class="save" id="pocketNudgeOn" onclick={onopen}>🗂️ Turn it on</button>
      <button type="button" id="pocketNudgeNo" onclick={() => (pocket.nudge = '')}>Not now</button>
    </div>
  </div>
{/if}

<style>
  .psave { display: flex; flex-wrap: wrap; justify-content: flex-end; align-items: center; gap: 6px; margin: 4px 0 2px; min-width: 0; }
  .pnudge { display: grid; gap: 8px; margin: 6px 0 2px; padding: 10px 12px; border-radius: 12px; border: 1px dashed color-mix(in srgb, var(--accent) 40%, transparent); }
  .pnudge p { margin: 0; font-size: 15px; font-weight: 600; }
  .row { display: flex; flex-wrap: wrap; gap: 8px; }
  button { min-height: var(--tap); padding: 6px 14px; border-radius: 999px; font-size: 14px; font-weight: 700; }
  .save { color: var(--accent); background: var(--surface); border: 1px solid color-mix(in srgb, var(--accent) 40%, transparent); max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .editing { flex: 1 1 140px; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 13px; font-weight: 600; color: var(--muted); }
  .save { flex: none; }
  .x { min-width: var(--tap); padding: 0; border: 0; background: transparent; color: var(--muted); }
</style>
