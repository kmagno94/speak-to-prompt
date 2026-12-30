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
     mode, and when VITE_TIP_URL is empty.
     FIX 12/08: the tip card (result and foot) only shows AFTER a prompt is ready, below the result: never on
     the starting screen, while building or cooking, or in Explore while it cooks. Same in big mode. */
  import { TIP_URL } from './lib/tip.js';
  import { ui } from './lib/ui.svelte.js';
  import { tipNudge } from './lib/tipnudge.svelte.js';
  import { symbolInner, viewBox, mascotFull, calm } from './lib/sprite.js';
  import PalIcon from './PalIcon.svelte';
  let { place = 'result' } = $props();
  /* Pal's coffee break (v2.1.125, longer thank-you in v2.1.126): pal-coffee sips on the left (steam drifts
     slowly). A tap on Buy me a coffee swaps to pal-cheers with the thank-you line for about 2.5 seconds (a thin
     bar fills under the button), then Ko-fi opens in a new tab. Some phone browsers only open a tab right
     after a tap; if one blocks the late tab, the button glows and the next tap opens Ko-fi straight away.
     The coffee pose is inlined from the sprite only so its steam can drift; same drawing. */
  const COFFEE = symbolInner('pal-coffee');
  const CHEER_MS = 2500;
  let cheers = $state(false);
  let direct = $state(false);
  let timer = 0;
  function tip(e) {
    tipNudge.tapped();
    if (e.defaultPrevented || direct || cheers || !mascotFull()) { if (cheers) e.preventDefault(); return; }   /* a cameo theme: the link just opens */
    e.preventDefault();
    const url = e.currentTarget.href;
    cheers = true;
    timer = setTimeout(() => {
      const w = window.open(url, '_blank');
      if (w) { try { w.opener = null; } catch (err) {} } else direct = true;
      cheers = false;
    }, CHEER_MS);
  }
  $effect(() => () => clearTimeout(timer));
  const id = { result: 'tipBanner', foot: 'tipBannerFoot', privacy: 'tipBannerPrivacy' }[place] || 'tipBanner';
</script>

{#if TIP_URL && (place === 'foot' || !ui.simple) && (place !== 'result' || tipNudge.show) && (place === 'privacy' || ui.ready)}
  <aside class="tipbanner {place}" {id} aria-label="Tip jar">
    <div class="tipart" aria-hidden="true">
      {#if cheers}<PalIcon name="pal-cheers" size={84} cls="cheer" />{:else}<svg class="palicon coffee" viewBox={viewBox('pal-coffee')} width="84" height="84" focusable="false">{@html COFFEE}</svg>{/if}
    </div>
    <div class="tipcopy">
    {#if tipNudge.thanked || cheers}
      <p class="line thanks" role={cheers ? 'status' : undefined}><span>Thank you! ☕</span> <span>You keep JumblePal free.</span></p>
    {:else}
      <p class="line"><span>Prompt engineering is free here.</span> <span>Coffee is not.</span></p>
    {/if}
    <a class="tipbtn" class:wait={cheers} class:glow={direct} href={TIP_URL} target="_blank" rel="noopener" onclick={tip} style="--cheer: {CHEER_MS}ms">☕ Buy me a coffee</a>
    {#if cheers}
      <span class="tipbar" aria-hidden="true"><i></i></span>
    {:else if tipNudge.asking}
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
    </div>
  </aside>
{/if}

<style>
  /* v2.1.125: a cream tip note with faint fold lines, Pal on the left, the words on the right. */
  .tipbanner { margin-top: 12px; padding: 16px 16px 14px 10px; border-radius: var(--radius-row); background-color: var(--tip-note); border: 1px solid var(--note-edge);
    background-image: linear-gradient(118deg, transparent 0 40%, var(--note-fold) 40% 41%, transparent 41%), linear-gradient(32deg, transparent 0 66%, var(--note-fold) 66% 67%, transparent 67%);
    box-shadow: var(--shadow-paper); display: grid; grid-template-columns: auto minmax(0, 1fr); align-items: center; gap: 6px 10px; min-width: 0; }
  .tipbanner.foot { margin: 8px 0 4px; }
  .tipart { width: 84px; display: grid; place-items: center; }
  .tipcopy { display: grid; justify-items: start; gap: 8px; min-width: 0; }
  :global(html.simple) .line, :global(html.simple) .tipbtn { font-size: 19px; }
  :global(html.simple) .small { font-size: 16px; }
  .line span { display: block; }   /* the punchline gets its own line (Kevin 12/05) */
  .line { margin: 0; font-family: var(--font-head); font-size: 18px; line-height: 1.3; font-weight: 600; color: var(--note-ink); overflow-wrap: anywhere; }
  .tipbtn { display: inline-flex; align-items: center; min-height: var(--tap); padding: 0 18px; border-radius: 999px; background: var(--coffee); color: var(--on-dark); font-weight: 700; font-size: 16px; text-decoration: none; }
  @media (hover: hover) { .tipbtn:hover { filter: brightness(1.08); } }
  .tipbtn:focus-visible { outline: 3px solid var(--note-ink); outline-offset: 2px; }
  .tipbtn { position: relative; }
  .tipbtn.wait { opacity: 0.8; pointer-events: none; }
  .tipbtn.glow { box-shadow: 0 0 0 3px var(--tip-note), 0 0 0 5px var(--coffee); }
  .tipbar { display: block; width: 100%; max-width: 200px; height: 4px; border-radius: 999px; background: var(--note-edge); overflow: hidden; }
  .tipbar i { display: block; height: 100%; width: 100%; background: var(--coffee); transform-origin: left center; animation: jp-fill var(--cheer, 2500ms) linear both; }
  @keyframes jp-fill { from { transform: scaleX(0); } }
  .ask { display: grid; justify-items: start; gap: 8px; }
  .askrow { display: flex; flex-wrap: wrap; gap: 8px; }
  .askbtn { min-height: var(--tap); padding: 0 16px; border-radius: 999px; border: 1px solid var(--coffee); background: transparent; color: var(--note-ink); font-weight: 700; font-size: 15px; }
  .askbtn.yes { background: color-mix(in srgb, var(--coffee) 14%, transparent); }
  .small { margin: 0; font-size: 13px; color: var(--coffee); }
  /* the steam drifts up slowly (Reduce Motion: it stays still) */
  @media (prefers-reduced-motion: no-preference) {
    .coffee :global(.steam) { animation: jp-steam 3.2s ease-in-out infinite; }
    @keyframes jp-steam { 0% { transform: translateY(2px); opacity: 0.35; } 50% { opacity: 1; } 100% { transform: translateY(-4px); opacity: 0.35; } }
    .tipart :global(.cheer) { animation: jp-cheer 0.4s cubic-bezier(.34,1.56,.64,1), jp-hop 0.8s ease-in-out 0.4s 2; }
    @keyframes jp-cheer { from { transform: scale(0.8) rotate(-6deg); } }
    @keyframes jp-hop { 50% { transform: translateY(-6px) rotate(3deg); } }
  }
  @media (max-width: 379px) { .tipart, .tipart :global(svg) { width: 64px; height: 64px; } }
</style>
