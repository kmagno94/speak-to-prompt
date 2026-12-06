<script>
  /* Tip jar callout (AGT-18, decided 12/05): a centered cream box with an orange button, the same
     colors as the ✓ Latest pill (cream stays cream in dark mode). One component, three
     places: under the finished prompt on the 10th prompt, and the 30th if Buy me a coffee was
     never tapped (place="result", inside #result, see tipnudge.svelte.js), its own box above the footer (place="foot", always
     there), and the end of the privacy card (place="privacy"). Not a popup, nothing to
     dismiss. A tap on Buy me a coffee asks "Did you leave a tip?" (v2.1.107): only a yes ends the
     nudges; see tipnudge.svelte.js. Big and simple mode keeps only the box above the footer,
     tucked at the bottom, a little bigger (v2.1.108). A plain
     link to Ko-fi in a new tab: no widget, script, or tracker. Hidden in Big and simple
     mode, and when VITE_TIP_URL is empty. */
  import { TIP_URL } from './lib/tip.js';
  import { ui } from './lib/ui.svelte.js';
  import { tipNudge } from './lib/tipnudge.svelte.js';
  let { place = 'result' } = $props();
  const id = { result: 'tipBanner', foot: 'tipBannerFoot', privacy: 'tipBannerPrivacy' }[place] || 'tipBanner';
</script>

{#if TIP_URL && (place === 'foot' || !ui.simple) && (place !== 'result' || tipNudge.show)}
  <aside class="tipbanner {place}" {id} aria-label="Tip jar">
    {#if tipNudge.thanked}
      <p class="line thanks"><span>Thank you! ☕</span> <span>You keep JumblePal free.</span></p>
    {:else}
      <p class="line"><span>Prompt engineering is free here.</span> <span>Coffee is not.</span></p>
    {/if}
    <a class="tipbtn" href={TIP_URL} target="_blank" rel="noopener" onclick={() => tipNudge.tapped()}>☕ Buy me a coffee</a>
    {#if tipNudge.asking}
      <div class="ask" role="group" aria-label="Did you leave a tip?">
        <p class="small q">Did you leave a tip?</p>
        <div class="askrow">
          <button type="button" class="askbtn yes" onclick={() => tipNudge.yes()}>☕ Yes, I tipped</button>
          <button type="button" class="askbtn" onclick={() => tipNudge.notYet()}>Not yet</button>
        </div>
      </div>
    {:else if !tipNudge.thanked}
      <p class="small">Tips keep JumblePal free.</p>
    {/if}
  </aside>
{/if}

<style>
  .tipbanner { margin-top: 12px; padding: 14px 16px; border-radius: 16px; background: var(--spark-soft); border: 1px solid color-mix(in srgb, var(--spark) 45%, transparent); display: grid; justify-items: center; text-align: center; gap: 10px; min-width: 0; }
  .tipbanner.foot { margin: 8px 0 4px; }
  :global(html.simple) .line, :global(html.simple) .tipbtn { font-size: 19px; }
  :global(html.simple) .small { font-size: 16px; }
  .line span { display: block; }   /* the punchline gets its own line (Kevin 12/05) */
  .line { margin: 0; font-size: 16px; line-height: 1.4; font-weight: 700; color: var(--spark-ink); overflow-wrap: anywhere; }
  .tipbtn { display: inline-flex; align-items: center; min-height: var(--tap); padding: 0 18px; border-radius: 999px; background: var(--spark); color: var(--spark-ink); font-weight: 700; font-size: 16px; text-decoration: none; }
  .tipbtn:hover { filter: brightness(1.05); }
  .tipbtn:focus-visible { outline: 3px solid var(--spark-text); outline-offset: 2px; }
  .ask { display: grid; justify-items: center; gap: 8px; }
  .askrow { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; }
  .askbtn { min-height: var(--tap); padding: 0 16px; border-radius: 999px; border: 1px solid color-mix(in srgb, var(--spark) 60%, transparent); background: transparent; color: var(--spark-ink); font-weight: 700; font-size: 15px; }
  .askbtn.yes { background: color-mix(in srgb, var(--spark) 25%, transparent); }
  .small { margin: 0; font-size: 13px; color: var(--spark-text); }
</style>
