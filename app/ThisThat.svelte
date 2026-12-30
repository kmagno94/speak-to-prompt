<script>
  /* 🃏 Cards (AGT-159; This or That on the Play tab until v2.1.211): tap a moment you're in, then the better of two cards, up to
     3 times, then the normal Build. Where you are is in lib/duel.svelte.js, the moments in lib/moments.js, the pairs in lib/duels.js. Never a score, a timer or a wrong answer. */
  import { onMount, tick } from 'svelte';
  import { duel } from './lib/duel.svelte.js';
  import { ENOUGH } from './lib/duels.js';
  import { ui } from './lib/ui.svelte.js';
  import { pocket } from './lib/pocket.svelte.js';
  import PalIcon from './PalIcon.svelte';
  import { hasSpeech } from './lib/voice.js';
  import MicButton from './MicButton.svelte';
  import AutoTune from './AutoTune.svelte';
  let head = $state();
  /* A new screen: top of the page, and the reader lands on the question. */
  let was = '', since = 0;
  $effect(() => {
    const now = duel.on ? duel.step + duel.at + duel.waiting : '';
    if (now === was) return;
    was = now; since = performance.now();
    if (now) tick().then(() => { window.scrollTo({ top: 0 }); head?.focus({ preventScroll: true }); });
  });
  /* A double tap counts once: the second one would land on the next screen. */
  function tap(go) { if (performance.now() - since > 250) go(); }
  const pick = (side) => tap(() => duel.pick(side));
  let hands = 0, dealt = $state('');
  function shuffle() { duel.shuffle(); dealt = `New cards, hand ${++hands + 1}.`; }
  onMount(() => {
    const reset = document.getElementById('reset');
    const cleared = () => setTimeout(() => duel.cleared(), 0), undone = () => duel.undone(), reused = () => duel.reused();   /* after app.js has emptied the box */
    reset?.addEventListener('click', cleared); window.addEventListener('stp-undo', undone); window.addEventListener('jp:pocket-use', reused, true);
    return () => { reset?.removeEventListener('click', cleared); window.removeEventListener('stp-undo', undone); window.removeEventListener('jp:pocket-use', reused, true); };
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

<!-- ✨ Only with a key: without one there's no call to switch off. The line under it is always in view, never behind a tap. -->
{#snippet ai()}
  {#if ui.hasKey}
    <div class="ai">
      <button type="button" class="soft" id="duelAi" role="switch" aria-checked={duel.ai} aria-describedby="duelAiNote" onclick={() => duel.setAi(!duel.ai)}><span class="tick" aria-hidden="true">{duel.ai ? '✓' : ''}</span> <span aria-hidden="true">✨</span> Write cards about this</button>
      <p class="fine" id="duelAiNote">Sends the card you tap, or your own line, to Google with your key. Off: your cards come from this phone.</p>
    </div>
  {/if}
{/snippet}

{#if duel.on}
  <section id="duel" data-step={duel.step} data-duel={duel.step === 'play' ? duel.now?.id : null} data-moment={duel.key || null} aria-labelledby="duelTitle">
    {#if duel.step === 'hand'}
      <h2 id="duelTitle" tabindex="-1" bind:this={head}>Which one's you today?</h2>
      <div class="hand" id="duelHand" role="group" aria-labelledby="duelTitle">
        {#each duel.hand as m, i (m.id)}
          {@const played = !!duel.games[m.id]?.run.some((r) => r.side)}
          <button type="button" class="moment" class:chosen={played} data-moment={m.id} style="--r:{i % 2 ? 1 : -1}deg" onclick={() => tap(() => duel.open(m.id))}><span class="em" aria-hidden="true">{m.emoji}</span><b>{m.card}</b>{#if played}<span class="vh">Your picks are still here.</span>{/if}</button>
        {/each}
        <button type="button" class="moment none" id="duelNone" onclick={() => tap(() => duel.mine())}><span class="em" aria-hidden="true">✍️</span><b>None of these. I'll say mine.</b></button>
      </div>
      <div class="row"><button type="button" class="soft" id="duelShuffle" onclick={shuffle}><span aria-hidden="true">🔀</span> Shuffle</button>{#if pocket.last?.prompts.length}<button type="button" class="soft" id="duelLast" aria-haspopup="dialog" onclick={() => pocket.showLasts()}><span aria-hidden="true">🕒</span> My last prompts</button>{/if}</div>
      <span class="vh" role="status">{dealt}</span>
      {@render ai()}
    {:else if duel.step === 'start'}
      <span class="walkpal seat" id="duelPal" data-mood={duel.game.line.trim() ? 'pal-listen' : 'pal-idle'} aria-hidden="true"></span>
      <h2 id="duelTitle" tabindex="-1" bind:this={head}>What's yours?</h2>
      <p class="sub">Say it in one messy line, then tap the card you like better.</p>
      <textarea id="duelWords" rows="3" bind:value={duel.game.line} autocomplete="off" aria-label="What do you want?" placeholder="Plan a birthday for my sister"></textarea>
      {@render talk('duelWords')}
      <button type="button" class="go" id="duelDeal" disabled={!duel.game.line.trim()} onclick={() => duel.start()}>Deal the cards</button>
      {@render ai()}
      <div class="row"><button type="button" class="soft" id="duelBack" onclick={() => duel.back()}><span aria-hidden="true">←</span> Back</button></div>
    {:else if duel.step === 'play' && duel.now}
      <!-- The first dot is your line, so it starts filled. -->
      <div class="dots" role="img" aria-label="Card {duel.at + 1} of {duel.total}"><i class="on"></i>{#each { length: duel.total } as _, i}<i class:on={i < duel.at}></i>{/each}</div>
      {#if duel.waiting}
        <div class="wait" id="duelWait"><PalIcon name="pal-peek" size={96} /><h2 id="duelTitle" tabindex="-1" bind:this={head}>Shuffling...</h2></div>
      {:else}
      <h2 id="duelTitle" tabindex="-1" bind:this={head}>{duel.now.q}</h2>
      {#key duel.at + duel.here.id}
        <div class="pair" role="group" aria-labelledby="duelTitle">{@render card(duel.here.first)}<span class="or" aria-hidden="true">or</span>{@render card(duel.here.first === 'a' ? 'b' : 'a')}</div>
      {/key}
      {/if}
      <div class="row">
        <button type="button" class="soft" id="duelBack" onclick={() => duel.back()}><span aria-hidden="true">←</span> Back</button>
        {#if !duel.waiting}<button type="button" class="soft" id="duelSkip" onclick={() => pick(null)}>Neither</button>{/if}
        {#if duel.at >= ENOUGH}<button type="button" class="soft" id="duelEnough" onclick={() => duel.enough()}>That's enough</button>{/if}
      </div>
    {:else}
      {@const g = duel.game}
      <span class="walkpal seat" id="duelPal" data-mood={g.line.trim() ? 'pal-cheers' : 'pal-ask'} aria-hidden="true"></span>
      <h2 id="duelTitle" tabindex="-1" bind:this={head}>{duel.moment ? 'Make it yours' : 'Look what you made'}</h2>
      {#if duel.moment}<textarea id="duelLine" rows="3" bind:value={g.line} autocomplete="off" aria-label="What you want. Change it any way you like."></textarea>{/if}
      {#if !duel.moment || duel.notes.length || g.wild}
        <div class="sheet" id="duelSheet">
          {#if !duel.moment}<p class="own">{g.line}</p>{/if}
          {#each duel.notes as n (n.i)}
            {#if n.steer}<span class="note" style="--r:{n.i % 2 ? 1 : -1}deg">{n.pick.t}</span>
            {:else}<button type="button" class="note" data-note={n.id} style="--r:{n.i % 2 ? 1 : -1}deg" aria-label="{n.pick.t}. Tap to swap" onclick={() => duel.swap(n.i)}>{n.pick.t} <span aria-hidden="true">⇄</span></button>{/if}
          {/each}
          {#if g.wild}<span class="note" id="duelWildNote"><span aria-hidden="true">🎲</span> One idea that {g.wild}</span>{/if}
        </div>
      {/if}
      <label class="sub" for="duelMust">{#if duel.moment}<b>{duel.moment.ask}</b> Skip it, and your AI will ask.{:else}Anything Pal can't get wrong? Names, dates, budget.{/if}</label>
      <input id="duelMust" bind:value={g.must} autocomplete="off" placeholder={duel.moment ? 'A few words is plenty' : 'Saturday, 12 people, under $150'}>
      {@render talk('duelMust')}
      <AutoTune text={duel.built} />
      <button type="button" class="go" id="duelBuild" disabled={!g.line.trim()} onclick={() => duel.build()}>Write my prompt</button>
      <div class="row">
        <button type="button" class="soft" id="duelBack" onclick={() => duel.back()}><span aria-hidden="true">←</span> Back</button>
        <button type="button" class="soft" id="duelWild" onclick={() => duel.roll()}><span aria-hidden="true">🎲</span> {g.wild ? 'Roll again' : 'Wild card'}</button>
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
  .hand { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px 12px; }
  .moment { display: flex; flex-direction: column; gap: 8px; align-items: flex-start; justify-content: flex-start; text-align: left; min-height: 148px; padding: 14px 12px; border: 2.5px solid var(--ink); border-radius: 20px; background: var(--card); color: var(--ink); box-shadow: 0 4px 0 var(--ink); white-space: normal; overflow-wrap: break-word; rotate: var(--r, 0deg); }
  .moment b { font-family: var(--font-head); font-size: 19px; font-weight: 600; line-height: 1.2; }
  .moment .em { font-size: 28px; line-height: 1; }
  .moment.chosen { border-color: var(--coral); box-shadow: 0 4px 0 var(--coral); }
  .none { border-style: dashed; box-shadow: none; background: transparent; }
  .vh { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  .row { display: flex; gap: 8px; justify-content: center; flex-wrap: wrap; }
  .soft { min-height: 48px; font-size: 17px; padding: 6px 14px; }
  .wait { display: grid; justify-items: center; align-content: center; gap: 12px; min-height: 230px; }
  .ai { display: grid; justify-items: center; gap: 6px; }
  .fine { margin: 0; font-size: 15px; line-height: 1.4; max-width: 40ch; }
  .tick { display: inline-grid; place-items: center; width: 22px; height: 22px; box-sizing: border-box; border: 2px solid currentColor; border-radius: 6px; font-weight: 800; line-height: 1; vertical-align: middle; }
  .dots { display: flex; gap: 8px; justify-content: center; padding-top: 8px; }
  .dots i { width: 26px; height: 9px; border-radius: 9px; background: var(--card-edge); }
  .dots .on { background: var(--coral); }
  .sheet { display: flex; flex-wrap: wrap; gap: 10px; padding: 18px 16px; background: var(--card); border: 1px solid var(--card-edge); border-radius: 18px; text-align: left; }
  .own { flex-basis: 100%; margin: 0; font-size: 20px; font-weight: 600; overflow-wrap: anywhere; white-space: pre-line; }
  .note { rotate: var(--r, 0deg); min-height: 44px; box-sizing: border-box; padding: 8px 14px; border-radius: 10px; background: var(--chip-bg); border: 1px solid var(--card-edge); color: var(--ink); font-size: 17px; font-weight: 700; display: inline-flex; align-items: center; gap: 6px; }
  @media (max-width: 359px) { h2 { font-size: 25px; } .tt { padding: 14px 11px 34px; } .tt b { font-size: 20px; } .peek { font-size: 15px; } .moment { padding: 12px 10px; min-height: 130px; gap: 6px; } .moment b { font-size: 17px; } }
</style>
