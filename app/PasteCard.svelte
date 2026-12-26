<script>
  /* Stick to what I pasted (AGT-170, slice 1): after a long paste into the box, offer to keep your
     AI to just that text. All on the phone (lib/pasted.js). Undo puts the box back as it was. */
  import { onMount, tick } from 'svelte';
  import { slide } from 'svelte/transition';
  import { groundedVersion, holds, labeled, longPaste, wordCount } from './lib/pasted.js';
  import { looksLikeChat } from './lib/thread.js';
  import { hasMarkers } from './lib/grab.js';
  import { ms, SPEED } from './lib/motion.js';

  let text = $state('');
  let pasted = $state(null);      // the last long paste, memory only
  let dismissed = $state(null);   // the paste you said No thanks to
  let done = $state(null);        // { before, after, asked } while the fenced text is still in the box
  let card = $state();
  let box;

  /* A group chat gets its own card (ThreadCard), so only one of the two ever shows. */
  const show = $derived(pasted !== dismissed && holds(text, pasted) && !labeled(text) && !looksLikeChat(text) && !hasMarkers(text));   /* a JumblePal context block gets GrabSniff instead */
  const fenced = $derived(done && text === done.after);

  onMount(() => {
    box = document.getElementById('thoughts');
    const sync = () => { text = box.value; };
    /* The paste event fires before the words land; the input event right after shows them.
       stp:pasted is the 📋 Paste button over the box (Test lab 12/3: a lease pasted with it got no
       card). The shortcut's transcript hand-off never sends it, so a Voice Memos run stays card-free. */
    const onPaste = (e) => {
      const hit = longPaste(e.type === 'paste' ? e.clipboardData?.getData('text/plain') : e.detail);
      if (!hit) return;
      pasted = hit;
      dismissed = null;
      setTimeout(async () => {
        sync();
        await tick();
        card?.scrollIntoView({ block: 'nearest', behavior: ms(1) ? 'smooth' : 'auto' });
      }, ms(SPEED.reveal));
    };
    box.addEventListener('paste', onPaste);
    box.addEventListener('stp:pasted', onPaste);
    box.addEventListener('input', sync);
    box.addEventListener('stp:changed', sync);
    sync();
    return () => { box.removeEventListener('paste', onPaste); box.removeEventListener('stp:pasted', onPaste); box.removeEventListener('input', sync); box.removeEventListener('stp:changed', sync); };
  });

  /* An input event, so the draft, the box height and the other cards all hear about it. */
  function put(value) {
    box.value = value;
    box.dispatchEvent(new Event('input', { bubbles: true }));
  }
  function keep() {
    const before = box.value, after = groundedVersion(before, pasted);
    /* asked: you had words of your own besides the paste */
    done = { before, after, asked: before.replace(/\r\n?/g, '\n').trim() !== pasted };
    put(after);
  }
  function undo() { const before = done.before; done = null; put(before); }
</script>

{#if show}
  <div class="paste" id="pasteCard" role="group" aria-label="Pasted text" bind:this={card} transition:slide={{ duration: ms(SPEED.reveal) }}>
    <p><span aria-hidden="true">📄</span> <b>You pasted a long text</b> ({wordCount(pasted)} words). Want answers from just this text?</p>
    <p class="sub">Your AI is told to quote it, and to say when the text doesn't say.</p>
    {#if pasted.length > 12000}<p class="sub" id="pasteLong">Very long texts may get cut by some AIs.</p>{/if}
    <div class="acts">
      <button type="button" class="primary" id="pasteKeep" onclick={keep}>Keep it to my text</button>
      <button type="button" class="linkish" id="pasteNo" onclick={() => (dismissed = pasted)}>No thanks</button>
    </div>
  </div>
{:else if fenced}
  <p class="kept" id="pasteDone" role="status" transition:slide={{ duration: ms(SPEED.reveal) }}>
    <span>✓ Your AI will stick to it.{done.asked ? '' : ' Add your question at the very top of the box.'}</span>
    <button type="button" class="linkish" id="pasteUndo" onclick={undo}>Undo</button>
  </p>
{/if}

<style>
  .paste { display: grid; gap: 8px; margin-top: 10px; padding: 12px; border-radius: 14px; background: var(--accent-soft);
    border: 1.5px solid color-mix(in srgb, var(--accent) 35%, transparent); scroll-margin-bottom: 110px; }
  .paste p { margin: 0; }
  .sub { font-size: 14px; color: var(--muted); }
  .acts { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
  .acts .primary { flex: 1 1 180px; min-height: 44px; }
  .linkish { min-height: 44px; padding: 8px 4px; font-size: 15px; background: none; border: none; box-shadow: none; color: var(--muted);
    text-decoration: underline; text-underline-offset: 3px; }
  .kept { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; margin: 10px 0 0; font-size: 15px; font-weight: 600; color: var(--ok); }
</style>
