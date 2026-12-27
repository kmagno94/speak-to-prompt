<script>
  /* Group chat in (AGT-127, slice 1): when the box holds a pasted thread, offer to turn it into a
     clear ask. All on the phone (lib/thread.js). Undo puts your paste back exactly as it was. */
  import { onMount, tick } from 'svelte';
  import { slide } from 'svelte/transition';
  import { looksLikeChat, tidyChat } from './lib/thread.js';
  import { hasMarkers } from './lib/grab.js';
  import { ms, SPEED } from './lib/motion.js';

  let text = $state('');
  let swapNames = $state(true);
  let dismissed = $state(null);   // the chat's first message, for "Not a chat"
  let done = $state(null);        // { before, after } while the tidied text is still in the box
  let box;
  let card = $state();

  const found = $derived(!hasMarkers(text) && looksLikeChat(text));   /* a JumblePal context block gets GrabSniff */
  const key = $derived(found ? found.chat[0].name + ':' + found.chat[0].msg : null);
  const show = $derived(found && key !== dismissed);
  const tidied = $derived(done && text === done.after);

  onMount(() => {
    box = document.getElementById('thoughts');
    const sync = () => { text = box.value; };
    box.addEventListener('input', sync);
    box.addEventListener('stp:changed', sync);
    /* A pasted chat fills the box and pushes the card off screen, so bring it into view. Only on a
       paste: typing or a restored draft never moves the page. */
    const onPaste = () => setTimeout(async () => {
      sync();
      await tick();
      card?.scrollIntoView({ block: 'nearest', behavior: ms(1) ? 'smooth' : 'auto' });
    }, ms(SPEED.reveal));
    box.addEventListener('paste', onPaste);
    box.addEventListener('stp:pasted', onPaste);
    sync();
    return () => { box.removeEventListener('input', sync); box.removeEventListener('stp:changed', sync); box.removeEventListener('paste', onPaste); box.removeEventListener('stp:pasted', onPaste); };
  });

  /* An input event, so the draft, the box height and the other cards all hear about it. */
  function put(value) {
    box.value = value;
    box.dispatchEvent(new Event('input', { bubbles: true }));
  }
  function tidy() {
    const before = box.value, after = tidyChat(before, { swapNames });
    done = { before, after };
    put(after);
  }
  function undo() { const before = done.before; done = null; put(before); }
  const n = (count, word) => count + ' ' + word + (count === 1 ? '' : 's');
</script>

{#if show}
  <div class="thread" id="threadCard" role="group" aria-label="Group chat" bind:this={card} transition:slide={{ duration: ms(SPEED.reveal) }}>
    <p class="head"><span aria-hidden="true">💬</span> <b>Looks like a group chat</b> ({found.speakers.length} people, {n(found.messages, 'message')}).</p>
    <p class="sub">Tidy it so your AI sorts out what's agreed, what's still open, and what to send next.</p>
    <label class="check"><input type="checkbox" id="threadSwap" bind:checked={swapNames}> Swap the senders' names for Person A, B</label>
    {#if text.length > 12000}<p class="sub" id="threadLong">Long chats may get cut off by some AIs.</p>{/if}
    <div class="acts">
      <button type="button" class="primary" id="threadTidy" onclick={tidy}>Tidy it for the AI</button>
      <button type="button" class="linkish" id="threadNo" onclick={() => (dismissed = key)}>Not a chat</button>
    </div>
  </div>
{:else if tidied}
  <p class="tidied" id="threadDone" role="status" transition:slide={{ duration: ms(SPEED.reveal) }}>
    <span>✓ Tidied for your AI.</span>
    <button type="button" class="linkish" id="threadUndo" onclick={undo}>Undo</button>
  </p>
{/if}

<style>
  .thread { display: grid; gap: 8px; margin-top: 10px; padding: 12px; border-radius: 14px; background: var(--accent-soft);
    border: 1.5px solid color-mix(in srgb, var(--accent) 35%, transparent); scroll-margin-bottom: 110px; }
  .thread p { margin: 0; }
  .sub { font-size: 14px; color: var(--muted); }
  .check { min-height: 44px; margin: 0; font-size: 15px; }
  .acts { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
  .acts .primary { flex: 1 1 180px; }
  .linkish { min-height: 44px; padding: 8px 4px; font-size: 15px; background: none; border: none; box-shadow: none; color: var(--muted);
    text-decoration: underline; text-underline-offset: 3px; }
  .tidied { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; margin: 10px 0 0; font-size: 15px; font-weight: 600; color: var(--ok); }
</style>
