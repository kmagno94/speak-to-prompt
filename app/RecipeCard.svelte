<script>
  /* 📋 Recipe card (Package E1, SPEC LOCKED 12/08): under the finished prompt, real counts from this build
     ("3 facts kept, 1 ask, 6 ums tossed"), worked out on the phone. 🔧 Under the hood opens model used,
     reworked yes/no, quality grade and total time. No-key builds say "Wrapper prompt, no key". The live list
     from the cooking show (AGT-299, HoodList.svelte) carries over under those four. Counts and model names only, never anything typed; nothing is saved. */
  import { cook } from './lib/cook.svelte.js';
  import { recipeLine } from './lib/show.js';
  import { ui } from './lib/ui.svelte.js';
  import HoodList from './HoodList.svelte';
  const r = $derived(cook.recipe);
  const grade = $derived(r && r.grade != null ? (Math.round(r.grade * 10) / 10).toFixed(1) : 'still grading');
</script>

{#if r}
  <div class="recipe" id="recipeCard">
    <p class="line"><span aria-hidden="true">📋</span> <b>Recipe:</b> <span id="recipeLine">{recipeLine(r)}</span></p>
    <details class="hood" id="recipeHood">
      <summary>🔧 Under the hood</summary>
      {#if r.nokey}
        <p class="nokey" id="recipeNoKey">Wrapper prompt, no key</p>
      {:else if r.fallback}
        <p class="nokey" id="recipeFallback">Wrapper prompt, Gemini couldn't help this time</p>
      {:else}
        <dl>
          <dt>Model</dt><dd id="recipeModel">{r.model ? r.model.replace(/^gemini-/, '') : 'Gemini'}</dd>
          <dt>Reworked</dt><dd id="recipeReworked">{r.reworked ? 'Yes, Polish fixed it' : 'No'}</dd>
          <dt>Grade</dt><dd id="recipeGrade">{grade}</dd>
          <dt>Total time</dt><dd id="recipeTime">{r.secs != null ? r.secs + 's' : '...'}</dd>
        </dl>
        {#if r.log?.length && !ui.simple}<div class="hoodsteps" id="recipeSteps"><HoodList log={r.log} /></div>{/if}
      {/if}
    </details>
  </div>
{/if}

<style>
  .recipe { margin: 10px 0 4px; padding: 10px 14px; border: 1.5px dashed var(--card-edge); border-radius: 14px; background: var(--card); color: var(--ink); font-size: 15px; }
  .line { margin: 0; line-height: 1.35; }
  .hood { margin-top: 6px; }
  .hood summary { min-height: 44px; display: flex; align-items: center; cursor: pointer; color: var(--muted); font-weight: 600; }
  dl { display: grid; grid-template-columns: auto 1fr; gap: 4px 14px; margin: 2px 0 4px; }
  dt { color: var(--muted); }
  dd { margin: 0; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
  .hoodsteps { margin: 10px 0 4px; padding-top: 10px; border-top: 1px solid var(--card-edge); }
  .nokey { margin: 2px 0 4px; color: var(--muted); }
</style>
