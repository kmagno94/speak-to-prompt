<script>
  /* Secret spotter (AGT-158, slice 1): Build pauses once when the words hold a password, API key,
     card number, or SSN. All on the phone (lib/secrets.js). The match is never shown or stored.
     Not wrapped in .sx: big and simple mode keeps it too. */
  import { onMount, tick } from 'svelte';
  import { slide } from 'svelte/transition';
  import { findSecrets, blankOut, secretNames } from './lib/secrets.js';
  import { ms, SPEED } from './lib/motion.js';

  let found = $state([]);
  let card = $state();
  let box, form;
  let kept = null;     // the exact words you said to keep, so a rebuild doesn't ask again
  let shownAt = 0;

  function building(e) {
    if (e.target !== form || box.value.trim() === kept) return;
    const hits = findSecrets(box.value);
    if (!hits.length) { found = []; return; }
    e.preventDefault();
    e.stopImmediatePropagation();
    document.dispatchEvent(new Event('stp:held'));   /* the mic stops, so it can't type the words back */
    if (!found.length) shownAt = performance.now();
    found = hits;
    reveal();
  }
  async function reveal() {
    await tick();
    card?.querySelector('#secretBlank')?.focus({ preventScroll: true });
    card?.scrollIntoView({ block: 'center', behavior: ms(1) ? 'smooth' : 'auto' });
  }
  function build() { found = []; form.requestSubmit(); }
  function blank() {
    box.value = blankOut(box.value);
    box.dispatchEvent(new Event('input', { bubbles: true }));
    build();
  }
  /* A fast double tap on Build can land here as the page moves: Keep waits a beat. */
  function keep() {
    if (performance.now() - shownAt < 500) return;
    kept = box.value.trim();
    build();
  }

  onMount(() => {
    box = document.getElementById('thoughts');
    form = document.getElementById('form');
    /* The card follows your edits and goes away once the secret is gone. */
    const sync = () => { if (found.length) found = findSecrets(box.value); };
    box.addEventListener('input', sync);
    box.addEventListener('stp:changed', sync);
    /* After every other helper's listener, so a starting point has filled the box before the check. */
    const t = setTimeout(() => document.addEventListener('submit', building, true), 0);
    return () => {
      clearTimeout(t);
      document.removeEventListener('submit', building, true);
      box.removeEventListener('input', sync); box.removeEventListener('stp:changed', sync);
    };
  });
</script>

{#if found.length}
  <div class="secret" id="secretCard" role="group" aria-labelledby="secretHead" bind:this={card} transition:slide={{ duration: ms(SPEED.reveal) }}>
    <p id="secretHead"><span aria-hidden="true">🔒</span> <b>This looks like {secretNames(found)}</b> <span class="n">({found.length} found).</span></p>
    <p class="sub">Blank it out before it goes to an AI? It becomes [removed]. This check happens on your device.</p>
    <div class="acts">
      <button type="button" class="primary" id="secretBlank" onclick={blank}>Blank it out and build</button>
      <button type="button" class="linkish" id="secretKeep" onclick={keep}>Keep it and build</button>
    </div>
  </div>
{/if}

<style>
  .secret { display: grid; gap: 8px; margin-top: 10px; padding: 12px; border-radius: 14px; scroll-margin-bottom: 110px;
    background: color-mix(in srgb, var(--danger) 10%, transparent); border: 1.5px solid color-mix(in srgb, var(--danger) 55%, transparent); }
  .secret p { margin: 0; }
  .n { white-space: nowrap; }
  .sub { font-size: 14px; color: var(--muted); }
  .acts { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
  .acts .primary { flex: 1 1 180px; min-height: 44px; }
  .linkish { min-height: 44px; padding: 8px 4px; font-size: 15px; background: none; border: none; box-shadow: none; color: var(--muted);
    text-decoration: underline; text-underline-offset: 3px; }
</style>
