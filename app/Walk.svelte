<script>
  /* 🚶 Walk with Pal (AGT-297, SPEC LOCKED 12/26), slice 1: one question per screen, big buttons, talk or type on
     every question, Back always there. The steps live in lib/walk.svelte.js, the follow-ups in lib/walk.js.
     Pal himself stands at the top of each screen (lib/pal.js hops him to #walkPal) with a mood he already has. */
  import { onMount, tick, flushSync } from 'svelte';
  import { fly } from 'svelte/transition';
  import { ui } from './lib/ui.svelte.js';
  import { walk } from './lib/walk.svelte.js';
  import { KINDS } from './lib/walk.js';
  import { hasSpeech } from './lib/voice.js';
  import { ms, SPEED } from './lib/motion.js';
  import MicButton from './MicButton.svelte';

  let text = $state('');       // this question's box
  let typing = $state(false);  // the box is open
  let box = $state(), head = $state();

  const steps = $derived(walk.on && walk.phase === 'steps');
  const here = $derived(walk.step + (walk.step === 'ask' ? walk.at : ''));
  const said = $derived(!!text.trim());
  const title = $derived({ home: 'Hi! Let\'s take this one step at a time.', kind: 'What do you need?', tell: 'Tell Pal about it', ask: walk.ask?.q || '', heard: 'Here\'s what I heard' }[walk.step]);
  const sub = $derived({ home: 'Pal asks, you answer. No wrong answers.', kind: 'Tap one, or say it your way.', tell: walk.info.tell + ' Messy is fine.', ask: 'Tap one, or say it your way.', heard: 'Does this look right?' }[walk.step]);
  const mood = $derived(walk.step === 'home' ? 'pal-idle' : walk.step === 'heard' ? 'pal-cheers' : typing ? 'pal-listen' : walk.step === 'tell' ? 'pal-peek' : 'pal-ask');
  const mine = $derived(walk.step === 'ask' && walk.ask ? walk.answers[walk.ask.key] || '' : '');   // the answer already given here

  /* A new screen: its own words come back into the box, and the reader lands on the question. */
  let was = '';
  $effect.pre(() => {
    const now = steps ? here : '';
    if (now === was) return;
    was = now;
    const own = walk.step === 'tell' ? walk.words : walk.step === 'ask' && walk.ask && !walk.ask.choices.includes(mine) ? mine : '';
    text = own; typing = !!own;
    if (!now) return;
    tick().then(() => { window.scrollTo({ top: 0 }); head?.focus({ preventScroll: true }); });
  });

  function type() { flushSync(() => { typing = true; }); box?.focus(); }   /* inside the tap, so the iPhone keyboard opens */
  function next() {
    walk.hush();
    const t = text.trim();
    if (!t) return;
    if (walk.step === 'kind') walk.say(t); else if (walk.step === 'tell') walk.tell(t); else walk.answer(t);
  }
  function choose(c) { walk.hush(); walk.answer(c); }

  /* A quick prompt (no cooking screen): app.js aims its scroll while the words box is still up, so on a small phone it
     lands too far down. Aim again once the prompt's own screen is up. After a cook, CookPot does the landing. */
  function land() {
    if (!walk.on || walk.phase !== 'build' || ui.cookScreen || ui.cookPill) return;
    let tries = 30;
    const look = () => {
      if (!walk.on || walk.phase !== 'build') return;
      if (document.documentElement.dataset.big !== 'done') { if (tries--) requestAnimationFrame(look); return; }
      requestAnimationFrame(() => document.getElementById('result')?.scrollIntoView({ block: 'start', behavior: 'auto' }));
    };
    setTimeout(look, 0);
  }

  onMount(() => {
    const reset = document.getElementById('reset');
    const cleared = () => walk.cleared(), undone = () => walk.undone();
    reset?.addEventListener('click', cleared);
    window.addEventListener('stp-undo', undone); window.addEventListener('stp-ready', land);
    walk.keepBox = () => { if (steps) walk.keep(text.trim()); };   /* the phone's own Back (lib/back.svelte.js) and Exit */
    return () => { walk.keepBox = null; reset?.removeEventListener('click', cleared); window.removeEventListener('stp-undo', undone); window.removeEventListener('stp-ready', land); };
  });
  $effect(() => {
    const root = document.documentElement;
    if (!walk.on) { delete root.dataset.walk; return; }
    root.dataset.walk = walk.phase;
    return () => { delete root.dataset.walk; };
  });
</script>

{#if walk.on}
  <nav class="walkbar" id="walkBar" aria-label="Walk with Pal">
    {#if walk.phase === 'build' || walk.step !== 'home'}
      <button type="button" id="walkBack" onclick={() => walk.back()}><span aria-hidden="true">←</span> Back</button>
    {/if}
    <button type="button" class="exit" id="walkExit" onclick={() => walk.onleave?.()}>Exit</button>
  </nav>
{/if}
{#if steps}
  <section class="walk" id="walk" data-step={walk.step} aria-labelledby="walkTitle">
    <span class="walkpal" id="walkPal" data-mood={mood} aria-hidden="true"></span>
    {#key here}
      <div class="ask" in:fly={{ y: 10, duration: ms(SPEED.reveal) }}>
        <h2 id="walkTitle" tabindex="-1" bind:this={head}>{title}</h2>
        <p class="sub" id="walkSub">{sub}</p>
        {#if walk.step === 'home'}
          <button type="button" class="big go" id="walkStart" onclick={() => walk.start()}>Start something new</button>
        {:else if walk.step === 'kind'}
          <div class="picks" id="walkKinds" role="group" aria-labelledby="walkTitle">
            {#each KINDS as k (k.id)}
              <button type="button" class="big pick" class:mine={walk.picked && walk.kind === k.id} data-kind={k.id} onclick={() => { walk.hush(); walk.pick(k.id); }}><span aria-hidden="true">{k.emoji}</span> {k.label}</button>
            {/each}
          </div>
        {:else if walk.step === 'ask' && walk.ask}
          <div class="picks" id="walkChoices" role="group" aria-labelledby="walkTitle">
            {#each walk.ask.choices as c (c)}
              <button type="button" class="big pick" class:mine={mine === c} aria-pressed={mine === c} onclick={() => choose(c)}>{c}</button>
            {/each}
          </div>
        {:else if walk.step === 'heard'}
          <div class="heard" id="walkHeard">
            {#if walk.picked && walk.info.phrase}<p class="kind"><span aria-hidden="true">{walk.info.emoji}</span> {walk.info.label}</p>{/if}
            <p class="own">{walk.words}</p>
            {#each walk.asks as a (a.key)}{#if walk.answers[a.key]}<p><b>{a.say}:</b> {walk.answers[a.key]}</p>{/if}{/each}
          </div>
          <button type="button" class="big go" id="walkBuild" onclick={() => walk.build()}>Build my prompt</button>
          <button type="button" class="big" id="walkFix" onclick={() => walk.fix()}><span aria-hidden="true">✏️</span> Fix it</button>
        {/if}
      </div>
    {/key}
    <!-- One box and one mic for the whole walk (outside the key), so the mic keeps its place from screen to screen. -->
    <div class="own-words" hidden={walk.step === 'home' || walk.step === 'heard'}>
      <textarea id="walkBox" bind:this={box} bind:value={text} hidden={!typing} rows="4" autocomplete="off" aria-labelledby="walkTitle"
                placeholder="Your words go here" oninput={() => { typing = true; }}></textarea>
      {#if said}<button type="button" class="big go" id="walkNext" onclick={next}>Next</button>{/if}
      <div class="ways" class:one={typing || !hasSpeech}>
        <MicButton target="walkBox" name="walkMic" />
        {#if !typing}<button type="button" class="big type" id="walkType" onclick={type}><span aria-hidden="true">✏️</span> Type it</button>{/if}
      </div>
      {#if !hasSpeech}<p class="sub">Want to talk? Tap Type it, then the 🎤 on your keyboard.</p>{/if}
      {#if walk.step === 'ask' && !said}<button type="button" class="skip" id="walkSkip" onclick={() => choose('')}>Skip this one</button>{/if}
    </div>
  </section>
{/if}

<style>
  .walkbar { position: fixed; z-index: 66; top: 0; left: 0; right: 0; display: flex; justify-content: space-between; gap: 12px; max-width: 640px; margin: 0 auto;
    padding: max(4px, env(safe-area-inset-top, 0px)) max(16px, env(safe-area-inset-right, 0px)) 4px max(16px, env(safe-area-inset-left, 0px)); background: var(--bg); }
  .walkbar button { min-height: 64px; min-width: 64px; padding: 8px 14px; border: 0; background: none; box-shadow: none; color: var(--ink); font-size: 20px; font-weight: 700; }
  .walkbar .exit { margin-left: auto; text-decoration: underline; text-underline-offset: 4px; font-weight: 600; }
  .walk { display: grid; justify-items: stretch; gap: 14px; min-width: 0; max-width: 560px; width: 100%; margin: 0 auto; }
  .walkpal { justify-self: center; width: 104px; height: 104px; margin-top: 8px; }
  .ask, .picks, .own-words { display: grid; gap: 14px; min-width: 0; }
  .own-words[hidden] { display: none; }
  h2 { margin: 0; font-family: var(--font-head); font-size: 30px; line-height: 1.2; font-weight: 600; text-align: center; overflow-wrap: anywhere; outline: none; }
  .sub { margin: 0; font-size: 20px; line-height: 1.4; text-align: center; color: var(--ink); }
  .big { width: 100%; min-height: 68px; padding: 10px 20px; border-radius: 34px; border: 2.5px solid var(--ink); background: var(--card); color: var(--ink);
    font-family: var(--font-head); font-size: 22px; font-weight: 600; line-height: 1.2; }
  .big.go { background: var(--cta); border-color: var(--cta); color: var(--on-cta); box-shadow: 0 5px 0 var(--cta-shadow); }
  .big.pick.mine { border-color: var(--coral); background: color-mix(in srgb, var(--coral) 12%, var(--card)); }
  #walkBox { width: 100%; min-width: 0; box-sizing: border-box; padding: 14px; font-size: 24px; line-height: 1.45; border: 2px solid var(--coral); border-radius: var(--radius-card); background: var(--card); color: var(--ink); }
  #walkBox[hidden] { display: none; }
  .ways { display: flex; flex-wrap: wrap; gap: 14px; }
  .ways > .big { flex: 1 1 200px; width: auto; }
  .ways :global(.mic) { flex: 1 1 200px; justify-content: center; min-height: 68px; font-size: 22px; }
  .ways :global(.micnote) { font-size: 18px; line-height: 1.4; }
  .ways :global(.kbbtn) { min-height: 64px; font-size: 20px; }
  .skip { justify-self: center; min-height: 64px; padding: 8px 20px; border: 0; background: none; box-shadow: none; color: var(--ink); font-size: 20px; text-decoration: underline; text-underline-offset: 4px; }
  .heard { display: grid; gap: 10px; padding: 18px; border: 2px solid var(--coral); border-radius: var(--radius-card); background: var(--card); font-size: 22px; line-height: 1.4; }
  .heard p { margin: 0; overflow-wrap: anywhere; white-space: pre-line; }
  .heard .kind { font-weight: 700; }
  @media (max-width: 359px) { h2 { font-size: 26px; } .big, .ways :global(.mic) { font-size: 20px; padding-left: 12px; padding-right: 12px; } }
</style>
