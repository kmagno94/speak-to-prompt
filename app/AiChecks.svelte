<script>
  /* ☑️ The AIs they use (AGT-297, v2.1.201). Kevin 12/27: "add a tool checkbox also since they only use chat gpt Gemini and
     perplexity". On setup's All set screen (big) and the Walk with Pal card in More options > Look. Only Walk with Pal
     listens to it. The last one checked stays checked, so there's always somewhere to paste. */
  import { AI_NAMES } from './lib/palpick.js';
  let { value, onchange, big = false } = $props();
  let note = $state('');
  function flip(name) {
    const on = value.includes(name);
    if (on && value.length === 1) { note = 'Keep at least one checked.'; return; }
    note = '';
    onchange(AI_NAMES.filter((n) => (n === name ? !on : value.includes(n))));
  }
</script>

<div class="ais" class:bigger={big} role="group" aria-label="The AIs they use">
  {#each AI_NAMES as name (name)}
    <button type="button" role="checkbox" data-ai-use={name} aria-checked={value.includes(name)} onclick={() => flip(name)}><span class="tick" aria-hidden="true">{value.includes(name) ? '✓' : ''}</span> {name}</button>
  {/each}
</div>
{#if note}<p class="keep" role="status">{note}</p>{/if}

<style>
  .ais { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; min-width: 0; }
  button { display: flex; align-items: center; gap: 8px; min-width: 0; min-height: 48px; padding: 6px 10px; border: 1.5px solid var(--line); border-radius: 14px; background: var(--card); color: var(--ink); box-shadow: none; font-size: 15px; font-weight: 600; text-align: left; }
  .tick { flex: none; display: grid; place-items: center; width: 24px; height: 24px; box-sizing: border-box; border: 2px solid var(--ink); border-radius: 7px; font-size: 16px; font-weight: 800; line-height: 1; }
  button[aria-checked='true'] .tick { background: var(--cta); border-color: var(--cta); color: var(--on-cta); }
  .bigger button { min-height: 64px; font-size: 19px; }
  .keep { margin: 8px 0 0; font-size: 15px; color: var(--ink); }
  .bigger + .keep { margin: 0; font-size: 18px; text-align: center; }
  @media (max-width: 359px) { .bigger button { font-size: 17px; padding: 6px 8px; gap: 6px; } }
</style>
