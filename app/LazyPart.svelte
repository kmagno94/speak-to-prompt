<script>
  /* A whole screen that opens later (AGT-149): Pocket, Field Notes, Pal's tour, Move to another device, Save as context, X-ray
     and the guide. Its code isn't in the first load. It's fetched quietly once the page is idle (lib/warm.js), or right away when
     it's asked for: `want` turning true for the ones that follow shared state, open(...) for the ones App.svelte opens itself.
     Not here after a moment, it says so. If it can't load, it says that too, with Try again; ✕ calls `drop` so nothing is left
     half open. Once loaded it stays. (Lazy.svelte is the same idea for a card inside the page.) */
  import { tick } from 'svelte';
  import { loadPart, retryPart } from './lib/retrypart.js';
  let { load, name, want = false, drop = () => {}, ...props } = $props();
  let Part = $state.raw(null), inst = $state(), slow = $state(false), failed = $state(false);
  let args = null, going = false, misses = $state(0);

  export function open(...a) {
    if (inst) { inst.open?.(...a); return; }   /* same tap, so it feels built in */
    args = a; get();
  }
  async function get() {
    if (Part || going) return;
    going = true; failed = false;
    const t = setTimeout(() => (slow = true), 400);
    try {
      /* A quiet fetch may have failed while offline, and some browsers remember that, so a tap gets a fresh try by itself. */
      Part = (await loadPart(load).catch(() => retryPart(load))).default;
      await tick();
      if (args) inst?.open?.(...args);
      args = null;
    } catch (e) { failed = true; misses++; }
    clearTimeout(t); slow = going = false;
  }
  function giveUp() { failed = false; args = null; drop(); }
  $effect(() => { if (want) get(); });
</script>

{#if Part}<Part bind:this={inst} {...props} />{/if}
{#if failed || slow}
  <div class="late" data-part={failed ? 'failed' : 'slow'} role={failed ? 'alert' : 'status'}>
    {#if failed}
      <span>Couldn't open {name}. {misses < 2 ? 'Check your connection.' : 'Connection fine? JumblePal may have just updated: copy your words, then reload the page.'}</span>
      <button type="button" data-partretry onclick={get}>Try again</button>
      <button type="button" class="x" data-partclose aria-label="Close" onclick={giveUp}>✕</button>
    {:else}<span>Opening {name}…</span>{/if}
  </div>
{/if}

<style>
  .late { position: fixed; z-index: 80; left: 12px; right: 12px; bottom: calc(var(--dock-lift) + 12px); max-width: 480px; margin: 0 auto; padding: 8px 8px 8px 16px; min-height: 48px;
    display: flex; align-items: center; gap: 8px; border-radius: 16px; border: 1px solid var(--card-edge); background: var(--card); color: var(--ink); font-size: 16px; line-height: 1.35; box-shadow: 0 10px 26px -12px rgba(20, 40, 70, 0.5); }
  .late span { flex: 1; min-width: 0; }
  .late button { min-height: 44px; padding: 6px 14px; border-radius: 999px; border: 1px solid var(--card-edge); background: var(--chip-bg); color: var(--ink); font: 600 15px var(--font-body); white-space: nowrap; }
  .late .x { min-width: 44px; padding: 6px; }
</style>
