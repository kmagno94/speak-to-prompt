<script>
  /* 🚶 Guide me's own ending (AGT-297 slice 9, SPEC LOCKED 12/29). Two screens, one main button each:
       ready    "Ta-da! Last step: copy it." (BigGuide says it), the prompt, and Copy it
       copied   "Copied! Now go paste it.", Open <Pal's pick>, two quiet ones, and Make another
     The normal dock is hidden here, never taken out: Copy it and Copy it again tap its real #copy, so the copy, the counts
     and "copied" work the same everywhere. Simple, Regular and Cards keep their own endings. */
  import { onMount, tick } from 'svelte';
  import { ui } from './lib/ui.svelte.js';
  import { xray } from './lib/xray.svelte.js';
  import { walk } from './lib/walk.svelte.js';
  import { palPick } from './lib/palpick.js';
  import { orderAIs, AIS } from './lib/ais.js';
  import { openApp } from './lib/openapp.svelte.js';

  const SLOW_MS = 1500;   // iPhone Safari can leave a copy hanging: after this, copy by hand
  let failed = $state(false), again = $state(false), others = $state(false);
  let chosen = $state('');   // tapped under Use a different AI
  let head = $state();
  let slow = 0, flash = 0;

  /* What you said picks the AI (a kept prompt has only itself to go by). */
  const pick = $derived(palPick([xray.raw || xray.prompt || '', ...(xray.answers || []).map((a) => a.answer || '')].join('\n'), walk.ais));
  const mine = $derived(orderAIs(AIS.filter((a) => walk.ais.includes(a.name)), ui.lastAI, pick.ai));
  const main = $derived(mine.find((a) => a.name === chosen) || mine[0]);
  /* app.js points Gemini at its app on iPhone; use the same link. The Home Screen icon needs an app link for some (openapp). */
  const link = (a) => openApp.link(a) || (a.name === 'Gemini' && document.getElementById('geminiLink')?.getAttribute('href')) || a.href;

  function copy() {
    clearTimeout(slow);
    slow = setTimeout(byHand, SLOW_MS);
    document.getElementById('copy')?.click();
  }
  async function byHand() {
    clearTimeout(slow);
    if (!walk.on || walk.phase !== 'build') return;
    failed = true; walk.copied = false;
    await tick();
    const out = document.getElementById('output');
    out?.focus(); out?.setSelectionRange(0, out.value.length);
  }
  async function copied() {
    clearTimeout(slow);
    if (!walk.on || walk.phase !== 'build') return;
    failed = false;
    if (walk.copied) { again = true; clearTimeout(flash); flash = setTimeout(() => { again = false; }, 2200); return; }
    walk.copied = true; again = false; others = false;
    await tick();
    window.scrollTo({ top: 0 }); head?.focus({ preventScroll: true });
  }
  /* After the tap has done its job, so the link opens from where it was tapped. */
  const opened = (name) => { openApp.tapped(name); setTimeout(() => { ui.lastAI = name; chosen = name; others = false; }, 0); };

  /* What app.css hides hangs on this, so the normal ending only steps aside once this one is really here. */
  $effect(() => {
    document.documentElement.dataset.end = walk.copied ? 'copied' : 'ready';
    return () => { delete document.documentElement.dataset.end; };
  });
  onMount(() => {
    const handCopy = () => { if (failed) setTimeout(copied, 0); };   /* copied by hand counts too */
    window.addEventListener('stp-copied', copied);
    window.addEventListener('stp-copy-failed', byHand);
    document.addEventListener('copy', handCopy);
    return () => { openApp.clear(); clearTimeout(slow); clearTimeout(flash); window.removeEventListener('stp-copied', copied); window.removeEventListener('stp-copy-failed', byHand); document.removeEventListener('copy', handCopy); };
  });
</script>

{#if walk.copied}
  <section class="end" id="walkCopied" aria-labelledby="walkEndTitle">
    <span class="walkpal endpal" id="walkPal" data-mood="pal-cheers" aria-hidden="true"></span>
    <h2 id="walkEndTitle" tabindex="-1" bind:this={head}>Copied! Now go paste it.</h2>
    <p id="walkEndSub">In {main.name}, press and hold the box, then tap Paste.</p>
    <a class="big go openai" id="walkOpen" data-ai={main.name} href={link(main)} target={openApp.link(main) ? undefined : '_blank'} rel="noopener" onclick={() => opened(main.name)}>Open {main.name}{#if main.name === pick.ai}<small>Pal's pick</small>{/if}</a>
    {#if openApp.missed}
      <div class="list" role="status"><a class="quiet" id="walkMissed" href={openApp.site(openApp.missed)} target="_blank" rel="noopener">{openApp.missed} didn't open? Use the website</a></div>
    {/if}
    {#if mine.length > 1}
      <button type="button" class="quiet" id="walkOthers" aria-expanded={others} aria-controls="walkOtherList" onclick={() => (others = !others)}>Use a different AI</button>
      <div class="list" id="walkOtherList" hidden={!others}>
        {#each mine.filter((a) => a !== main) as a (a.name)}
          <a class="big openai" data-ai={a.name} href={link(a)} target={openApp.link(a) ? undefined : '_blank'} rel="noopener" onclick={() => opened(a.name)}>Open {a.name}{#if a.name === pick.ai}<small>Pal's pick</small>{/if}</a>
        {/each}
      </div>
    {/if}
    <button type="button" class="quiet" id="walkCopyAgain" onclick={copy}>{again ? '✓ Copied again' : 'Copy it again'}</button>
    <button type="button" class="big" id="walkAnother" onclick={() => walk.another()}>Make another</button>
  </section>
{:else}
  <div class="bar" id="walkReady">
    <p id="walkCopyNote" role="status">{failed ? 'Press and hold the words, then tap Copy.' : ''}</p>
    <button type="button" class="big go" id="walkCopy" onclick={copy}>Copy it</button>
  </div>
{/if}

<style>
  /* Only once the prompt is on screen (data-big, BigGuide.svelte), never over the questions or the pot. */
  .end, .bar { display: none; }
  :global(html[data-big='done']) .end { display: grid; gap: 10px; width: 100%; max-width: 560px; min-width: 0; margin: 0 auto; padding-bottom: 24px; }
  :global(html[data-big='done']) .bar { display: grid; gap: 8px; position: fixed; z-index: 35; left: 0; right: 0; bottom: 0; box-sizing: border-box; max-width: 608px; margin: 0 auto;
    padding: 12px max(24px, env(safe-area-inset-right, 0px)) calc(18px + env(safe-area-inset-bottom, 0px)) max(24px, env(safe-area-inset-left, 0px)); background: var(--bg); }
  .endpal { justify-self: center; width: 88px; height: 88px; margin-top: 8px; }
  h2 { margin: 0; font-family: var(--font-head); font-size: 30px; line-height: 1.2; font-weight: 600; text-align: center; text-wrap: balance; overflow-wrap: anywhere; outline: none; }
  p { margin: 0; font-size: 20px; line-height: 1.4; text-align: center; text-wrap: balance; color: var(--ink); }
  .bar p { font-weight: 700; }
  .bar p:empty { display: none; }
  .big { display: flex; flex-direction: column; align-items: center; justify-content: center; width: 100%; min-height: 68px; box-sizing: border-box; padding: 8px 20px; border-radius: 34px; border: 2.5px solid var(--ink); background: var(--card); color: var(--ink);
    font-family: var(--font-head); font-size: 22px; font-weight: 600; line-height: 1.2; text-align: center; text-decoration: none; }
  .big.go { background: var(--cta); border-color: var(--cta); color: var(--on-cta); box-shadow: 0 5px 0 var(--cta-shadow); }
  .big small { font-size: 16px; font-weight: 600; }
  .end .go { margin: 6px 0; }
  .list { display: grid; gap: 10px; }
  .list[hidden] { display: none; }
  .quiet { justify-self: center; min-height: 64px; padding: 8px 20px; border: 0; background: none; box-shadow: none; color: var(--ink); font-size: 20px; text-decoration: underline; text-underline-offset: 4px; }
  a.quiet { display: inline-flex; align-items: center; box-sizing: border-box; text-align: center; }
  @media (max-width: 359px) { h2 { font-size: 26px; } .big { font-size: 20px; padding-left: 12px; padding-right: 12px; } }
</style>
