<script>
  /* 🕒 Keep my last 3 prompts (AGT-297 slice 9, Kevin 12/29: "a safe guard in case you lose the prompt or note by accident").
     One switch, shown in four places: Pal's hello card, Guide me's first screen on a first visit, Set it up for them (their = true,
     saved by Hand it over, so it keeps its own value until then) and the top of the Pocket, its home. Starts off everywhere.
     Turning it off asks first when there's something to delete. */
  import { pocket } from './lib/pocket.svelte.js';
  let { id, big = false, their = false, value = null, onset = (v) => pocket.keepLast(v) } = $props();
  let asking = $state(false);
  const on = $derived(value ?? !!pocket.last), n = $derived(pocket.last?.prompts.length || 0), stuck = $derived(pocket.blocked && !on);
  const set = (v) => { asking = false; onset(v); };
</script>

<div class="last" class:bigger={big}>
  <button type="button" class="sw" {id} role="switch" aria-checked={on} aria-describedby="{id}Why" disabled={stuck} onclick={() => { if (on && n) asking = !asking; else set(!on); }}>
    <span class="tick" aria-hidden="true">{on ? '✓' : ''}</span>
    <span><b>Keep {their ? 'their' : 'my'} last 3 prompts</b> <small id="{id}Why">{stuck ? "This browser can't keep things. Private browsing does this." : `A safety net in case ${their ? 'they' : 'you'} lose a prompt or note by accident. They stay on this phone.`}</small></span>
  </button>
  {#if asking && on}
    <div class="ask" role="group" aria-label="Turn it off?">
      <p>This deletes the {n === 1 ? 'prompt' : n + ' prompts'} it kept. Turn it off?</p>
      <button type="button" id="{id}Off" onclick={() => set(false)}>Turn off and delete</button>
      <button type="button" id="{id}Stay" onclick={() => (asking = false)}>Keep it on</button>
    </div>
  {/if}
</div>

<style>
  .last { display: grid; gap: 8px; min-width: 0; width: 100%; box-sizing: border-box; }
  .sw { display: flex; align-items: flex-start; gap: 10px; width: 100%; min-height: 44px; padding: 8px 10px; border: 1.5px solid var(--line); border-radius: 12px; background: var(--card); box-shadow: none; color: var(--ink); font-size: 15px; font-weight: 400; line-height: 1.3; text-align: left; white-space: normal; }
  .sw b, .sw small { display: block; }
  .sw small { font-size: 13px; line-height: 1.35; color: var(--muted); }
  .tick { flex: none; display: grid; place-items: center; width: 24px; height: 24px; box-sizing: border-box; border: 2px solid var(--ink); border-radius: 7px; font-size: 16px; font-weight: 800; line-height: 1; }
  .sw[aria-checked='true'] .tick { background: var(--cta); border-color: var(--cta); color: var(--on-cta); }
  .ask { display: flex; flex-wrap: wrap; gap: 6px; }
  .ask p { flex-basis: 100%; margin: 0; font-size: 14px; text-align: left; }
  .ask button { flex: 1 1 auto; min-height: 44px; padding: 6px 12px; border-radius: 999px; font-size: 14px; font-weight: 700; }
  .bigger .sw { min-height: 64px; padding: 12px 14px; font-size: 20px; border-radius: 18px; }
  .bigger .sw small { font-size: 17px; color: var(--ink); }
  .bigger .tick { width: 30px; height: 30px; }
  .bigger .ask p, .bigger .ask button { font-size: 18px; }
  .bigger .ask button { min-height: 64px; }
</style>
