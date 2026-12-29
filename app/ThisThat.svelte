<script>
  /* 🃏 This or That (AGT-159, v2.1.210), the Play tab: tap the better of two cards, up to 3 times, then the normal Build.
     Where you are is in lib/duel.svelte.js, the cards in lib/duels.js. Never a score, a timer or a wrong answer. */
  import { onMount, tick } from 'svelte';
  import { duel } from './lib/duel.svelte.js';
  import { ENOUGH } from './lib/duels.js';
  import { hasSpeech } from './lib/voice.js';
  import MicButton from './MicButton.svelte';
  let head = $state();
  /* A new screen: top of the page, and the reader lands on the question. */
  let was = '', since = 0;
  $effect(() => {
    const now = duel.on ? duel.step + duel.at : '';
    if (now === was) return;
    was = now; since = performance.now();
    if (now) tick().then(() => { window.scrollTo({ top: 0 }); head?.focus({ preventScroll: true }); });
  });
  /* A double tap counts once: the second one would land on the next pair. */
  function pick(side) { if (performance.now() - since > 250) duel.pick(side); }
  onMount(() => {
    const reset = document.getElementById('reset');
    const cleared = () => setTimeout(() => duel.cleared(), 0), undone = () => duel.undone();   /* after app.js has emptied the box */
    reset?.addEventListener('click', cleared); window.addEventListener('stp-undo', undone);
    return () => { reset?.removeEventListener('click', cleared); window.removeEventListener('stp-undo', undone); };
  });
</script>

{#snippet card(side)}
  {@const c = duel.now[side]}
  <button type="button" class="tt" class:chosen={duel.here.side === side} data-side={side} aria-pressed={duel.here.side === side} onclick={() => pick(side)}>
    <b>{c.t}</b>
    <span class="peek">{#if c.lines}{#each c.lines as w}<i aria-hidden="true" style="width:{w}%"></i>{/each}{:else if c.list}{#each c.list as l}<span>{l}</span>{/each}{:else}{c.peek}{/if}</span>
  </button>
{/snippet}
{#snippet talk(target)}
  <div class="talk"><MicButton {target} name="duelMic" /></div>
  {#if !hasSpeech}<p class="sub">Want to talk? Tap the box, then the 🎤 on your keyboard.</p>{/if}
{/snippet}

{#if duel.on}
  <section id="duel" data-step={duel.step} data-duel={duel.step === 'play' ? duel.now?.id : null} aria-labelledby="duelTitle">
    {#if duel.step === 'start'}
      <span class="walkpal seat" id="duelPal" data-mood={duel.line.trim() ? 'pal-listen' : 'pal-idle'} aria-hidden="true"></span>
      <h2 id="duelTitle" tabindex="-1" bind:this={head}>This or that?</h2>
      <p class="sub">Say it in one messy line, then tap the card you like better. Not sure how to say it? Just deal.</p>
      <textarea id="duelWords" rows="3" bind:value={duel.line} autocomplete="off" aria-label="What do you want?" placeholder="Plan a birthday for my sister"></textarea>
      {@render talk('duelWords')}
      <button type="button" class="go" id="duelDeal" onclick={() => duel.start()}>{duel.line.trim() ? 'Deal the cards' : 'Deal first, say it after'}</button>
    {:else if duel.step === 'play' && duel.now}
      <!-- The first dot is your line, so it starts filled. -->
      <div class="dots" role="img" aria-label="Card {duel.at + 1} of {duel.total}"><i class="on"></i>{#each { length: duel.total } as _, i}<i class:on={i < duel.at}></i>{/each}</div>
      <h2 id="duelTitle" tabindex="-1" bind:this={head}>{duel.now.q}</h2>
      {#key duel.at + duel.here.id}
        <div class="pair" role="group" aria-labelledby="duelTitle">{@render card(duel.here.first)}<span class="or" aria-hidden="true">or</span>{@render card(duel.here.first === 'a' ? 'b' : 'a')}</div>
      {/key}
      <div class="row">
        <button type="button" class="soft" id="duelBack" onclick={() => duel.back()}><span aria-hidden="true">←</span> Back</button>
        <button type="button" class="soft" id="duelSkip" onclick={() => pick(null)}>Neither</button>
        {#if duel.at >= ENOUGH}<button type="button" class="soft" id="duelEnough" onclick={() => duel.enough()}>That's enough</button>{/if}
      </div>
    {:else}
      <span class="walkpal seat" id="duelPal" data-mood={duel.line.trim() ? 'pal-cheers' : 'pal-ask'} aria-hidden="true"></span>
      <h2 id="duelTitle" tabindex="-1" bind:this={head}>{duel.late ? 'Last bit. What\'s it about?' : 'Look what you made'}</h2>
      {#if duel.late}
        <textarea id="duelWords" rows="3" bind:value={duel.line} autocomplete="off" aria-label="What's it about?" placeholder="A birthday for my sister. One messy line is plenty."></textarea>
        {@render talk('duelWords')}
      {/if}
      {#if !duel.late || duel.notes.length || duel.wild}
        <div class="sheet" id="duelSheet">
          {#if !duel.late}<p class="own">{duel.line}</p>{/if}
          {#each duel.notes as n (n.i)}
            {#if n.steer}<span class="note" style="--r:{n.i % 2 ? 1 : -1}deg">{n.pick.t}</span>
            {:else}<button type="button" class="note" data-note={n.id} style="--r:{n.i % 2 ? 1 : -1}deg" aria-label="{n.pick.t}. Tap to swap" onclick={() => duel.swap(n.i)}>{n.pick.t} <span aria-hidden="true">⇄</span></button>{/if}
          {/each}
          {#if duel.wild}<span class="note" id="duelWildNote"><span aria-hidden="true">🎲</span> One idea that {duel.wild}</span>{/if}
        </div>
      {/if}
      <label class="sub" for="duelMust">Anything Pal can't get wrong? Names, dates, budget.</label>
      <input id="duelMust" bind:value={duel.must} autocomplete="off" placeholder="Saturday, 12 people, under $150">
      {#if !duel.late}{@render talk('duelMust')}{/if}
      <button type="button" class="go" id="duelBuild" disabled={!duel.line.trim()} onclick={() => duel.build()}>Write my prompt</button>
      <div class="row">
        <button type="button" class="soft" id="duelBack" onclick={() => duel.back()}><span aria-hidden="true">←</span> Back</button>
        <button type="button" class="soft" id="duelWild" onclick={() => duel.roll()}><span aria-hidden="true">🎲</span> {duel.wild ? 'Roll again' : 'Wild card'}</button>
      </div>
    {/if}
  </section>
{/if}

<style>
  #duel { display: flex; flex-direction: column; gap: 14px; text-align: center; width: 100%; max-width: 560px; min-width: 0; margin: 0 auto; }
  h2 { margin: 0; font-family: var(--font-head); font-size: 28px; font-weight: 600; line-height: 1.15; outline: none; overflow-wrap: anywhere; }
  .sub { margin: 0; font-size: 18px; line-height: 1.4; }
  .seat { align-self: center; width: 84px; height: 84px; }
  textarea, input { width: 100%; min-width: 0; box-sizing: border-box; padding: 12px 14px; font-family: inherit; font-size: 20px; line-height: 1.4; border: 2px solid var(--coral); border-radius: var(--radius-card); background: var(--card); color: var(--ink); }
  .go { min-height: 64px; padding: 10px 20px; font-family: var(--font-head); font-size: 22px; font-weight: 600; border: 2.5px solid var(--cta); border-radius: 34px; background: var(--cta); color: var(--on-cta); box-shadow: 0 5px 0 var(--cta-shadow); }
  .go:disabled { opacity: .5; box-shadow: none; }
  .talk { display: grid; gap: 8px; }
  .talk :global(.mic) { width: 100%; min-height: 56px; justify-content: center; }
  .pair { position: relative; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
  .tt { display: flex; flex-direction: column; gap: 12px; justify-content: flex-start; align-items: stretch; text-align: left; min-height: 230px; padding: 16px 14px 34px; border: 2.5px solid var(--ink); border-radius: 20px; background: var(--card); color: var(--ink); box-shadow: 0 4px 0 var(--ink); white-space: normal; overflow-wrap: anywhere; }
  .tt:first-child { rotate: -1.5deg; } .tt:last-child { rotate: 1.5deg; }
  .tt.chosen { border-color: var(--coral); box-shadow: 0 4px 0 var(--coral); background: color-mix(in srgb, var(--coral) 12%, var(--card)); }
  .tt b { font-family: var(--font-head); font-size: 22px; line-height: 1.15; }
  .peek { font-size: 16px; line-height: 1.45; font-weight: 500; display: flex; flex-direction: column; gap: 8px; padding-top: 12px; border-top: 1px dashed var(--muted); }
  .peek i { display: block; height: 7px; border-radius: 9px; background: var(--muted); opacity: .45; }
  .or { position: absolute; left: 50%; bottom: 4px; translate: -50% 0; z-index: 1; padding: 3px 9px; border-radius: 99px; background: var(--ink); color: var(--card); font-weight: 700; pointer-events: none; }
  .row { display: flex; gap: 8px; justify-content: center; flex-wrap: wrap; }
  .soft { min-height: 48px; font-size: 17px; padding: 6px 14px; }
  .dots { display: flex; gap: 8px; justify-content: center; padding-top: 8px; }
  .dots i { width: 26px; height: 9px; border-radius: 9px; background: var(--card-edge); }
  .dots .on { background: var(--coral); }
  .sheet { display: flex; flex-wrap: wrap; gap: 10px; padding: 18px 16px; background: var(--card); border: 1px solid var(--card-edge); border-radius: 18px; text-align: left; }
  .own { flex-basis: 100%; margin: 0; font-size: 20px; font-weight: 600; overflow-wrap: anywhere; white-space: pre-line; }
  .note { rotate: var(--r, 0deg); min-height: 44px; box-sizing: border-box; padding: 8px 14px; border-radius: 10px; background: var(--chip-bg); border: 1px solid var(--card-edge); color: var(--ink); font-size: 17px; font-weight: 700; display: inline-flex; align-items: center; gap: 6px; }
  @media (max-width: 359px) { h2 { font-size: 25px; } .tt { padding: 14px 11px 34px; } .tt b { font-size: 20px; } .peek { font-size: 15px; } }
</style>
