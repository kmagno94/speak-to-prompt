<script>
  /* ↩ The one Undo toast (AGT-305), see lib/undo.svelte.js. It sits above the dock (NextDock.svelte says how high). While the
     Pocket sheet is open the page under it can't be tapped, so the sheet shows its own copy and this one waits. */
  import { onDestroy, untrack } from 'svelte';
  import { undo, UNDO_MS } from './lib/undo.svelte.js';
  import { glide } from './lib/motion.js';
  let { bottom = 'calc(16px + env(safe-area-inset-bottom, 0px))', show = true } = $props();
  const mouse = (e) => e.pointerType === 'mouse';
  const hold = (e) => { if (e.target.matches(':focus-visible')) undo.pause(); };
  $effect(() => { if (!show) untrack(() => undo.resume()); });   /* only as it hides: the other copy may be the one holding the clock */
  onDestroy(() => undo.resume());
</script>

{#if undo.now && show}
  <div class="undo" id="undoToast" data-kind={undo.now.kind} role="status" aria-live="polite" style="bottom: {bottom}" transition:glide={{ y: 12, soft: true }}
       onpointerenter={(e) => { if (mouse(e)) undo.pause(); }} onpointerleave={(e) => { if (mouse(e)) undo.resume(); }} onfocusin={hold} onfocusout={() => undo.resume()}>
    <span>{undo.now.text}</span>
    <button type="button" id="undoReset" title="Undo (⌘Z or Ctrl+Z)" onpointerdown={(e) => e.preventDefault()} onclick={() => undo.take()}>Undo</button>
    {#key undo.now.at}<i class="tick" class:held={undo.paused} aria-hidden="true" style="animation-duration: {UNDO_MS}ms; animation-delay: -{undo.spent()}ms"></i>{/key}
  </div>
{/if}

<style>
  .undo {
    position: fixed; z-index: 36; left: 50%; translate: -50% 0; max-width: calc(100vw - 24px); box-sizing: border-box;
    display: flex; align-items: center; gap: 4px; padding: 4px 4px 4px 18px; border-radius: 26px; overflow: hidden; width: max-content;
    background: var(--ink); color: var(--surface); font-weight: 700; font-size: var(--fs-sm); line-height: 1.3;
    box-shadow: 0 14px 34px -14px color-mix(in srgb, var(--ink) 70%, transparent);
  }
  span { min-width: 0; overflow-wrap: anywhere; text-wrap: balance; }   /* two lines on a small phone, never cut off */
  button { flex: none; min-height: 44px; padding: 6px 16px; border: 0; border-radius: 999px; background: transparent; color: var(--accent-soft); font-weight: 800; }
  @media (hover: hover) { button:hover { background: color-mix(in srgb, var(--surface) 15%, transparent); } }
  .tick { position: absolute; left: 0; bottom: 0; height: 3px; width: 100%; background: var(--accent-soft); transform-origin: left; opacity: 0.7; }
  @media (prefers-reduced-motion: no-preference) {
    .tick { animation: undotick linear forwards; }
    .tick.held { animation-play-state: paused; }
    @keyframes undotick { to { transform: scaleX(0); } }
  }
</style>
