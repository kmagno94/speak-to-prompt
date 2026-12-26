<script>
  /* Marker sniff (AGT-69, v2.1.129): a === JUMBLEPAL CONTEXT === block pasted into the main words
     box gets a card: Save it as a piece? Save takes the block out of the box, saves it to My context
     as a grabbed piece (title from its first line) and picks it for this prompt. The secret check
     runs first. All on the phone. */
  import { onMount, tick } from 'svelte';
  import { slide } from 'svelte/transition';
  import { ms, SPEED } from './lib/motion.js';
  import { context } from './lib/context.svelte.js';
  import { findBlock, grabSecrets, swapSecrets, secretWords } from './lib/grab.js';

  let text = $state('');
  let dismissed = $state('');
  let ask = $state(null);
  let saved = $state(''), savedTimer;
  let box;

  const block = $derived(findBlock(text));
  const show = $derived(!!(block && block.text.trim() && block.text !== dismissed));

  onMount(() => {
    box = document.getElementById('thoughts');
    const sync = () => { text = box.value; };
    box.addEventListener('input', sync);
    box.addEventListener('stp:changed', sync);
    sync();
    return () => { box.removeEventListener('input', sync); box.removeEventListener('stp:changed', sync); };
  });

  function put(value) {
    box.value = value;
    box.dispatchEvent(new Event('input', { bubbles: true }));
  }
  function save() {
    const found = grabSecrets(block.text);
    if (found.length && !ask) { ask = { found }; tick().then(() => document.getElementById('sniffSwap')?.focus({ preventScroll: true })); return; }
    finish(block.text);
  }
  function finish(body) {
    const b = block, title = b.title || 'From a chat';
    ask = null;
    const id = context.addPiece(title, body, 'grab');
    context.pickNext(id, !document.getElementById('output')?.value);
    put((text.slice(0, b.start) + text.slice(b.end)).replace(/\n{3,}/g, '\n\n').trim());
    clearTimeout(savedTimer);
    saved = title;
    savedTimer = setTimeout(() => (saved = ''), 5000);
  }
</script>

{#if show}
  <div class="sniff" id="grabSniff" role="region" aria-label="Save this context" transition:slide={{ duration: ms(SPEED.reveal) }}>
    <p><b>📥 That's a JumblePal context block.</b> Save it as a piece? Then you can pick it for any prompt.</p>
    {#if ask}
      <div class="secret" id="sniffSecret">
        <p>🔒 This looks like it has {secretWords(ask.found)}. Swap it for [removed] first?</p>
        <div class="acts">
          <button type="button" class="primary" id="sniffSwap" onclick={() => finish(swapSecrets(block.text))}>Swap to [removed]</button>
          <button type="button" id="sniffKeep" onclick={() => finish(block.text)}>Keep as is</button>
        </div>
      </div>
    {:else}
      <div class="acts">
        <button type="button" class="primary" id="sniffSave" onclick={save}>Save it as a piece</button>
        <button type="button" id="sniffNo" onclick={() => (dismissed = block.text)}>No thanks</button>
      </div>
    {/if}
  </div>
{/if}
{#if saved}<p class="done" id="sniffDone" role="status">Saved “{saved}” to My context and added it to this prompt.</p>{/if}

<style>
  .sniff { display: grid; gap: var(--sp-2); padding: var(--sp-3); border-radius: var(--r-md); border: 1.5px solid var(--accent); background: var(--accent-soft); }
  .sniff p { margin: 0; font-size: var(--fs-sm); }
  .acts { display: flex; flex-wrap: wrap; gap: var(--sp-2); }
  button { min-height: var(--tap); }
  .secret { display: grid; gap: var(--sp-2); padding: var(--sp-2) var(--sp-3); border-radius: var(--r-sm); background: var(--warn-soft); border: 1px solid var(--warn); }
  .done { margin: 0; padding: var(--sp-2) var(--sp-3); border-radius: var(--r-sm); background: var(--accent-soft); font-size: var(--fs-sm); font-weight: 600; }
</style>
