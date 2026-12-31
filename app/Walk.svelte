<script>
  /* 🚶 Walk with Pal (AGT-297, SPEC LOCKED 12/26), slice 1: one question per screen, big buttons, talk or type on
     every question, Back always there. The steps live in lib/walk.svelte.js, the follow-ups in lib/walk.js.
     Pal himself stands at the top of each screen (lib/pal.js hops him to #walkPal) with a mood he already has. */
  import { onMount, tick, flushSync } from 'svelte';
  import { fly } from 'svelte/transition';
  import { walk } from './lib/walk.svelte.js';
  import { recents } from './lib/recents.svelte.js';
  import { MAX_PINS } from './lib/recents.js';
  import { KINDS } from './lib/walk.js';
  import { MOMENTS, MORE_STARTERS, starterOf } from './lib/walkroute.js';
  import { FINDS } from './lib/finds.js';
  import { BUDGET } from './lib/food.js';
  import { ago } from './lib/pocket.js';
  import { hasSpeech } from './lib/voice.js';
  import { ms, SPEED } from './lib/motion.js';
  import MicButton from './MicButton.svelte';
  import Lazy from './Lazy.svelte';
  import LastSwitch from './LastSwitch.svelte';
  import { walkKeyPart } from './lib/walkkeypart.js';   /* opened once, by a helper: not in the first load (AGT-149) */
  import { walkPlacesPart } from './lib/walkplacespart.js';
  import AutoTune from './AutoTune.svelte';
  import { walkEndPart } from './lib/walkendpart.js';

  const OPEN = /^(ask|tell|more)$/;   // the box is open from the start here
  let text = $state('');       // this question's box
  let typing = $state(false);  // the box is open
  let swapping = $state(false); // a 5th favorite: which one to swap
  let box = $state(), head = $state();

  const steps = $derived(walk.on && walk.phase === 'steps');
  const here = $derived(walk.step + (walk.step === 'ask' ? walk.at : ''));
  const said = $derived(!!text.trim());
  const title = $derived({ home: 'Hi! Let\'s take this one step at a time.', kind: 'What do you need?', tell: walk.begins.q, more: walk.last.q, ask: walk.ask?.q || '', heard: 'Here\'s what I heard',
    key: walk.checked ? 'All set!' : 'Set it up for them',
    pocket: walk.lasts.length ? 'My last prompts' : 'Pick up where you left off', which: 'What kind of thing is it?', found: 'Here\'s your search', places: walk.findInfo?.title }[walk.step]);
  const sub = $derived({ home: 'Pal goes first, you answer. No wrong answers.', kind: 'Tap one, or say it your way.', tell: 'Tap one, or use your own words below.', more: walk.last.sub, ask: walk.ask?.where ? 'Tap it, or say the town.' : walk.ask?.why || 'Tap one, or use your own words below.', heard: 'Does this look right?',
    key: walk.checked ? 'Google said yes. Tap anything to change it.' : 'This part is for you, the helper, on their phone.',
    pocket: 'Newest first. Tap one.', which: 'Tap the closest one, or say it another way.', found: 'Tap the big button to open it.', places: 'Tap one to open it in Google Maps.' }[walk.step]);
  const mood = $derived(walk.step === 'home' ? 'pal-idle' : walk.step === 'heard' || walk.step === 'found' || (walk.step === 'key' && walk.checked) ? 'pal-cheers' : typing && (!OPEN.test(walk.step) || said) ? 'pal-listen' : walk.step === 'more' || walk.step === 'pocket' || walk.step === 'key' ? 'pal-peek' : walk.step === 'kind' ? 'pal-idle' : 'pal-ask');
  const mine = $derived(walk.step === 'ask' && walk.ask ? walk.answers[walk.ask.key] || '' : '');   // the answer already given here

  /* A new screen: its own words come back into the box, and the reader lands on the question. */
  let was = '';
  $effect.pre(() => {
    const now = steps ? here : '';
    if (now === was) return;
    was = now; swapping = false;
    const own = walk.step === 'more' || (walk.step === 'tell' && !walk.start) ? walk.words : walk.step === 'ask' && walk.ask && !walk.ask.choices.includes(mine) ? mine : '';
    text = own; typing = !!own || OPEN.test(walk.step);
    if (!now) return;
    tick().then(() => { window.scrollTo({ top: 0 }); head?.focus({ preventScroll: true }); });
  });

  function type() { flushSync(() => { typing = true; }); box?.focus(); }   /* inside the tap, so the iPhone keyboard opens */
  function next() {
    walk.hush();
    const t = text.trim();
    if (!t) return;
    if (walk.step === 'kind') walk.say(t); else if (walk.step === 'tell' || walk.step === 'which') walk.tell(t); else if (walk.step === 'more') walk.finish(t); else walk.answer(t);
  }
  /* ⭐ Keep this one handy, on both last screens. A 5th asks which one to swap, like 📌 in the Launchpad. */
  async function handy(on, swap = '') {
    swapping = !walk.keepHandy(on, swap);
    await tick();
    document.getElementById(swapping ? 'walkSwapNote' : 'walkHandy')?.focus();
  }
  function choose(c) { walk.hush(); walk.answer(c); }

  /* Pal reacts to a tap (AGT-299): the pick's own emoji pops over him once the next screen is up, or a plain 👍. Which
     favorite to swap is housekeeping, so that one stays quiet. */
  function react(e) {
    const b = e.target.closest?.('#walk .picks button, #walk .tiles button');
    if (!b || b.closest('#walkSwap') || b.dataset.drop) return;
    const own = [...b.querySelectorAll('[aria-hidden="true"]')].map((s) => s.textContent.trim()).find((t) => /\p{Extended_Pictographic}/u.test(t));
    tick().then(() => window.dispatchEvent(new CustomEvent('jp:idea', { detail: { emoji: own || '👍', walk: true } })));
  }

  onMount(() => {
    document.addEventListener('click', react, true);   /* on the way down, while the tapped button is still there to read */
    const reset = document.getElementById('reset');
    const cleared = () => walk.cleared(), undone = () => walk.undone(), done = () => walk.asked();
    reset?.addEventListener('click', cleared);
    window.addEventListener('stp-undo', undone); window.addEventListener('stp-ready', done);
    walk.keepBox = () => { if (steps) walk.keep(text.trim()); };   /* the phone's own Back (lib/back.svelte.js) and Exit */
    return () => { document.removeEventListener('click', react, true); walk.keepBox = null; reset?.removeEventListener('click', cleared); window.removeEventListener('stp-undo', undone); window.removeEventListener('stp-ready', done); };
  });
  $effect(() => {
    const root = document.documentElement;
    if (!walk.on) { delete root.dataset.walk; return; }
    root.dataset.walk = walk.phase;
    return () => { delete root.dataset.walk; };
  });
</script>

<!-- What Pal has so far, pinned up as you answer. Back is how you change one. -->
{#snippet soFar(asks, own = false)}
  <ul class="notes" id="walkNotes" aria-label="What Pal has so far">
    {#if walk.moment}<li><span aria-hidden="true">{walk.moment.emoji}</span> {walk.moment.label}</li>{:else if walk.start}<li>{walk.start}</li>{:else if walk.find && !walk.words}<li>{walk.findInfo.title}</li>{/if}
    {#if own && walk.words}<li>{walk.words}</li>{/if}
    {#each asks as a (a.key)}{#if walk.answers[a.key]}<li><b>{a.say}:</b> {walk.answers[a.key]}</li>{/if}{/each}
  </ul>
{/snippet}

{#snippet keepIt()}
  {#if walk.choice}
    <button type="button" class="every" id="walkHandy" role="switch" aria-checked={walk.handy} onclick={() => handy(!walk.handy)}><span class="tick" aria-hidden="true">{walk.handy ? '✓' : ''}</span> <span><span aria-hidden="true">⭐</span> Keep this one handy</span></button>
    {#if swapping}
      <div class="picks" id="walkSwap" role="group" aria-labelledby="walkSwapNote">
        <p class="sub" id="walkSwapNote" tabindex="-1">You can keep {MAX_PINS} handy. Which one should it replace?</p>
        {#each recents.tiles.filter((t) => t.pin) as old (old.id)}
          <button type="button" class="big pick" data-swap={old.id} onclick={() => handy(true, old.id)}><span aria-hidden="true">{old.emoji}</span> {old.label}</button>
        {/each}
        <button type="button" class="skip" id="walkSwapNo" onclick={() => { swapping = false; document.getElementById('walkHandy')?.focus(); }}>Never mind</button>
      </div>
    {/if}
  {/if}
{/snippet}
{#snippet starterTile(c)}
  <button type="button" class="big tile" class:chosen={!walk.usual && walk.topic === c.id} data-moment={c.id} onclick={() => { walk.hush(); walk.pickMoment(c.id); }}><span aria-hidden="true">{c.emoji}</span>{c.label}</button>
{/snippet}

<!-- Not on the first screen: the path tabs are there, and Regular is the way out (AGT-298). -->
{#if walk.on && !(steps && walk.step === 'home')}
  <nav class="walkbar" id="walkBar" aria-label="Guide me">
    <button type="button" id="walkBack" onclick={() => walk.back()}><span aria-hidden="true">←</span> Back</button>
    <button type="button" class="exit" id="walkExit" onclick={() => walk.onleave?.()}>Exit</button>
  </nav>
{/if}
<!-- Slice 9: its own ending, fetched while the prompt cooks. If it can't load, the normal dock and its Copy prompt stay. -->
{#if walk.on && walk.phase === 'build'}<div id="walkEnd"><Lazy load={walkEndPart} /></div>{/if}
{#if steps}
  <section class="walk" id="walk" data-step={walk.step} aria-labelledby="walkTitle">
    <span class="walkpal" id="walkPal" data-mood={mood} aria-hidden="true"></span>
    {#key here}
      <div class="ask" in:fly={{ y: 10, duration: ms(SPEED.reveal) }}>
        <h2 id="walkTitle" tabindex="-1" bind:this={head}>{title}</h2>
        <p class="sub" id="walkSub">{sub}</p>
        {#if walk.step === 'home'}
          <button type="button" class="big go" id="walkStart" onclick={() => walk.begin()}>Start something new</button>
          <!-- My last prompts once there is one (only with its switch on). With only Pocket things, it's Pick up where I left off; with neither, nothing. -->
          {#if walk.lasts.length || walk.cards.length}<button type="button" class="big" id="walkPickUp" onclick={() => walk.pickUp()}>{walk.lasts.length ? 'My last prompts' : 'Pick up where I left off'}</button>{/if}
          <!-- Every visit opens here while it's on, like Big and simple mode's Keep it on. The same switch is in More options > Look. -->
          <button type="button" class="every" id="walkEvery" role="switch" aria-checked={walk.kept} onclick={() => walk.keepOn(!walk.kept)}><span class="tick" aria-hidden="true">{walk.kept ? '✓' : ''}</span> Open this way every time</button>
          {#if walk.offer}<LastSwitch id="walkLast" big />{/if}
          <!-- Only until there's a key (slice 5). One quiet line for whoever is setting this phone up. -->
          {#if walk.setup}<button type="button" class="skip" id="walkSetup" onclick={() => walk.openSetup()}><span aria-hidden="true">🔑</span> Helping someone? Set it up for them</button>{/if}
        {:else if walk.step === 'key'}
          <Lazy load={walkKeyPart} waiting="One moment…" />
        {:else if walk.step === 'places'}
          <Lazy load={walkPlacesPart} waiting="One moment…" />
        {:else if walk.step === 'pocket'}
          {#if walk.lasts.length}
            <div class="picks" id="walkLasts" role="group" aria-labelledby="walkTitle">
              {#each walk.lasts as c (c.id)}
                <button type="button" class="big saved" data-card="last" onclick={() => walk.resume(c)}><small><span aria-hidden="true">✨</span> {ago(c.at)}</small><span class="name">{c.title}</span></button>
              {/each}
            </div>
            {#if walk.cards.length}<p class="sub more" id="walkPocketLbl">Also saved in your Pocket</p>{/if}
          {/if}
          <div class="picks" id="walkCards" role="group" aria-labelledby={walk.lasts.length ? 'walkPocketLbl' : 'walkTitle'} hidden={!walk.cards.length}>
            {#each walk.cards as c (c.id)}
              <button type="button" class="big saved" data-card={c.kind} onclick={() => walk.resume(c)}><small><span aria-hidden="true">{c.kind === 'thought' ? '💭' : '✨'}</span> {c.kind === 'thought' ? 'Your words' : 'A finished prompt'} · {ago(c.at)}</small><span class="name">{c.title}</span></button>
            {/each}
          </div>
        {:else if walk.step === 'which'}
          <div class="picks" id="walkFinds" role="group" aria-labelledby="walkTitle">
            {#each FINDS as f (f.id)}
              <button type="button" class="big pick" class:chosen={walk.find === f.id} data-find={f.id} onclick={() => { walk.hush(); walk.which(f.id); }}><span aria-hidden="true">{f.emoji}</span> {f.title}</button>
            {/each}
            {#if walk.words}<button type="button" class="big pick" id="walkNotFind" onclick={() => { walk.hush(); walk.notFind(); }}><span aria-hidden="true">✨</span> Something else</button>{/if}
          </div>
        {:else if walk.step === 'found' && walk.findInfo}
          <div class="heard" id="walkFound">
            <p class="kind"><span aria-hidden="true">⚡</span> Quick Find: {walk.findInfo.label}</p>
            <p id="walkSearch">{walk.search}</p>
          </div>
          {#each walk.findInfo.links(walk.search, walk.taps) as l, i (l.id)}
            <a class="big" class:go={!i} id={i ? 'walkLink' + (i + 1) : 'walkLink'} href={l.url} target="_blank" rel="noopener noreferrer" onclick={() => walk.opened()}>{l.label}</a>
          {/each}
          {#if walk.findInfo.after}<p class="sub" id="walkAfter">{walk.findInfo.after}</p>{/if}
          <button type="button" class="big" id="walkDeeper" onclick={() => walk.build()}><span aria-hidden="true">✨</span> Make it a prompt for my AI</button>
          <button type="button" class="skip" id="walkElsewhere" onclick={() => walk.elsewhere()}>Look somewhere else</button>
          {@render keepIt()}
        {:else if walk.step === 'kind'}
          <!-- ⭐ The same list as 🧭 Start's tiles. Nothing here until there's at least one. -->
          {#if walk.usuals.length}
            <p class="sub" id="walkUsualsLbl"><span aria-hidden="true">⭐</span> Your usuals</p>
            <div class="tiles" id="walkUsuals" role="group" aria-labelledby="walkUsualsLbl">
              {#each walk.usuals as u (u.id)}
                <button type="button" class="big tile" class:chosen={walk.usual && walk.choice?.id === u.id} data-usual={u.id} onclick={() => { walk.hush(); walk.openUsual(u.id); }}><span aria-hidden="true">{u.emoji}</span>{u.label}</button>
              {/each}
            </div>
          {/if}
          <div class="picks" id="walkKinds" role="group" aria-labelledby="walkTitle">
            {#each KINDS as k (k.id)}
              <button type="button" class="big pick" class:chosen={walk.picked && !walk.topic && !walk.usual && walk.kind === k.id} data-kind={k.id} onclick={() => { walk.hush(); walk.pick(k.id); }}><span aria-hidden="true">{k.emoji}</span> {k.label}</button>
            {/each}
          </div>
        {:else if walk.step === 'tell'}
          <div class="picks" id="walkStarts" role="group" aria-labelledby="walkTitle">
            {#if walk.kind === 'find'}
              {#each FINDS as f (f.id)}
                <button type="button" class="big pick" class:chosen={walk.find === f.id} data-find={f.id} onclick={() => { walk.hush(); walk.pickFind(f.id, text.trim()); }}><span aria-hidden="true">{f.emoji}</span> {f.title}</button>
              {/each}
            {:else}
              {#each walk.begins.picks as s (s.label)}
                <button type="button" class="big pick" class:chosen={walk.start === s.label} data-start={s.label} onclick={() => { walk.hush(); walk.pickStart(s.label, text.trim()); }}>{s.label}</button>
              {/each}
            {/if}
          </div>
        {:else if walk.step === 'more'}
          {@render soFar(walk.asks)}
        {:else if walk.step === 'ask' && walk.ask}
          {#if walk.findInfo?.safety}<p class="sub" id="walkSafety">{walk.findInfo.safety}</p>{/if}
          {@render soFar(walk.asks.slice(0, walk.at), true)}
          <div class="picks" id="walkChoices" role="group" aria-labelledby="walkTitle">
            {#each walk.ask.choices as c (c)}
              <button type="button" class="big pick" class:chosen={mine === c} aria-pressed={mine === c} onclick={() => choose(c)}>{BUDGET[c] || c}</button>
            {/each}
          </div>
        {:else if walk.step === 'heard'}
          <div class="heard" id="walkHeard">
            {#if walk.moment}<p class="kind"><span aria-hidden="true">{walk.moment.emoji}</span> {walk.moment.label}</p>{:else if walk.picked && (walk.info.phrase || walk.start)}<p class="kind"><span aria-hidden="true">{walk.info.emoji}</span> {walk.info.label}</p>{/if}
            {#if walk.start}<p><b>{walk.begins.say}:</b> {walk.start}</p>{/if}
            {#if walk.words}<p class="own">{walk.words}</p>{/if}
            {#each walk.asks as a (a.key)}{#if walk.answers[a.key]}<p><b>{a.say}:</b> {walk.answers[a.key]}</p>{/if}{/each}
            {#if walk.tapped && walk.later && !walk.words}<p id="walkLaterNote">Your AI will ask you for the {walk.last.need}. You can paste it or send a photo there.</p>{/if}
          </div>
          <AutoTune text={walk.text} own={walk.own} />
          <button type="button" class="big go" id="walkBuild" onclick={() => walk.build()}>Build my prompt</button>
          <button type="button" class="big" id="walkFix" onclick={() => walk.fix()}><span aria-hidden="true">✏️</span> Fix it</button>
          {@render keepIt()}
        {/if}
      </div>
    {/key}
    <!-- One box and one mic for the whole walk (outside the key), so the mic keeps its place from screen to screen. -->
    <div class="own-words" hidden={/^(home|heard|pocket|found|key|places)$/.test(walk.step)}>
      <textarea id="walkBox" bind:this={box} bind:value={text} hidden={!typing} rows={/^(ask|tell)$/.test(walk.step) ? 2 : 4} autocomplete="off" aria-labelledby="walkTitle"
                placeholder={/^(ask|tell)$/.test(walk.step) ? 'Or type your own' : 'Your words go here'} oninput={() => { typing = true; }}></textarea>
      <!-- One tap to pass. For a letter or message, the prompt tells their AI to ask for it. -->
      {#if walk.step === 'more' && !said}<button type="button" class="big" class:go={!walk.last.need} id="walkPass" onclick={() => { walk.hush(); walk.finish(); }}>{walk.last.need ? 'I\'ll show my AI instead' : 'That\'s it'}</button>{/if}
      {#if said}<button type="button" class="big go" id="walkNext" onclick={next}>Next</button>{/if}
      <div class="ways" class:one={typing || !hasSpeech}>
        <MicButton target="walkBox" name="walkMic" />
        {#if !typing}<button type="button" class="big type" id="walkType" onclick={type}><span aria-hidden="true">✏️</span> Type it</button>{/if}
      </div>
      {#if !hasSpeech}<p class="sub">Want to talk? Tap Type it, then the 🎤 on your keyboard.</p>{/if}
      {#if walk.step === 'ask' && !said}<button type="button" class="skip" id="walkSkip" onclick={() => choose('')}>Skip this one</button>{/if}
    </div>
    <!-- Under Talk it out and Type it, so those stay close to the six picks. -->
    {#if walk.step === 'kind'}
      <p class="sub more" id="walkMomentsLbl">Or start from one of these</p>
      <div class="tiles" id="walkMoments" role="group" aria-labelledby="walkMomentsLbl">
        {#each MOMENTS as m (m.id)}{@render starterTile(starterOf(m.id))}{/each}
      </div>
      <button type="button" class="big" id="walkAll" aria-expanded={walk.all} aria-controls="walkAllList" onclick={() => (walk.all = !walk.all)}>{walk.all ? 'Show fewer starters' : 'Show all starters'}</button>
      <div class="tiles" id="walkAllList" role="group" aria-label="All the other starters" hidden={!walk.all}>
        {#each MORE_STARTERS as c (c.id)}{@render starterTile(c)}{/each}
      </div>
    {/if}
  </section>
{/if}

<style>
  .walkbar { position: fixed; z-index: 66; top: 0; left: 0; right: 0; display: flex; justify-content: space-between; gap: 12px; max-width: 640px; margin: 0 auto;
    padding: max(4px, env(safe-area-inset-top, 0px)) max(16px, env(safe-area-inset-right, 0px)) 4px max(16px, env(safe-area-inset-left, 0px)); background: var(--bg); }
  .walkbar button { min-height: 64px; min-width: 64px; padding: 8px 14px; border: 0; background: none; box-shadow: none; color: var(--ink); font-size: 20px; font-weight: 700; }
  .walkbar .exit { margin-left: auto; text-decoration: underline; text-underline-offset: 4px; font-weight: 600; }
  .walk { display: grid; justify-items: stretch; gap: 14px; min-width: 0; max-width: 560px; width: 100%; margin: 0 auto; }
  .tiles { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
  .tiles[hidden] { display: none; }
  #walkSwapNote { outline: none; }
  .big.tile { display: grid; justify-items: center; align-content: center; gap: 4px; min-height: 96px; padding: 10px 8px; border-radius: var(--radius-card); font-size: 19px; overflow-wrap: anywhere; }
  .big.tile span { font-size: 26px; }
  .big.tile.chosen { border-color: var(--coral); background: color-mix(in srgb, var(--coral) 12%, var(--card)); }
  .more { margin-top: 10px; }
  .notes { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; margin: 0; padding: 0; list-style: none; }
  .notes li { max-width: 100%; box-sizing: border-box; padding: 6px 14px; border: 2px dashed var(--coral); border-radius: 14px; background: var(--card); font-size: 18px; line-height: 1.35;
    overflow: hidden; overflow-wrap: anywhere; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; line-clamp: 2; }
  .notes li:nth-child(odd) { transform: rotate(-1deg); }
  .notes li:nth-child(even) { transform: rotate(1deg); }
  .walkpal { justify-self: center; width: 104px; height: 104px; margin-top: 8px; }
  .ask, .picks, .own-words { display: grid; grid-template-columns: minmax(0, 1fr); gap: 14px; min-width: 0; }
  .own-words[hidden], .picks[hidden] { display: none; }
  h2 { margin: 0; font-family: var(--font-head); font-size: 30px; line-height: 1.2; font-weight: 600; text-align: center; overflow-wrap: anywhere; outline: none; }
  .sub { margin: 0; font-size: 20px; line-height: 1.4; text-align: center; color: var(--ink); }
  .big { width: 100%; min-height: 68px; padding: 10px 20px; border-radius: 34px; border: 2.5px solid var(--ink); background: var(--card); color: var(--ink);
    font-family: var(--font-head); font-size: 22px; font-weight: 600; line-height: 1.2; }
  a.big { display: flex; align-items: center; justify-content: center; box-sizing: border-box; text-align: center; text-decoration: none; }
  .big.saved { display: grid; gap: 4px; min-height: 96px; padding: 14px 20px; border-radius: var(--radius-card); text-align: left; overflow-wrap: anywhere; }
  .big.saved small { font-size: 17px; font-weight: 600; }
  .big.go { background: var(--cta); border-color: var(--cta); color: var(--on-cta); box-shadow: 0 5px 0 var(--cta-shadow); }
  .big.pick.chosen { border-color: var(--coral); background: color-mix(in srgb, var(--coral) 12%, var(--card)); }
  #walkBox { width: 100%; min-width: 0; box-sizing: border-box; padding: 14px; font-size: 24px; line-height: 1.45; border: 2px solid var(--coral); border-radius: var(--radius-card); background: var(--card); color: var(--ink); }
  #walkBox[hidden] { display: none; }
  .ways { display: flex; flex-wrap: wrap; gap: 14px; }
  .ways > .big { flex: 1 1 200px; width: auto; }
  .ways :global(.mic) { flex: 1 1 200px; justify-content: center; min-height: 68px; font-size: 22px; }
  .ways :global(.micnote) { font-size: 18px; line-height: 1.4; }
  .ways :global(.kbbtn) { min-height: 64px; font-size: 20px; }
  .skip { justify-self: center; min-height: 64px; padding: 8px 20px; border: 0; background: none; box-shadow: none; color: var(--ink); font-size: 20px; text-decoration: underline; text-underline-offset: 4px; }
  .every { justify-self: center; display: flex; align-items: center; gap: 12px; min-height: 64px; padding: 8px 16px; border: 0; background: none; box-shadow: none; color: var(--ink); font-size: 20px; text-align: left; }
  .tick { flex: none; display: grid; place-items: center; width: 30px; height: 30px; box-sizing: border-box; border: 2.5px solid var(--ink); border-radius: 8px; font-size: 20px; font-weight: 800; line-height: 1; }
  .every[aria-checked='true'] .tick { background: var(--cta); border-color: var(--cta); color: var(--on-cta); }
  .heard { display: grid; gap: 10px; padding: 18px; border: 2px solid var(--coral); border-radius: var(--radius-card); background: var(--card); font-size: 22px; line-height: 1.4; }
  .heard p { margin: 0; overflow-wrap: anywhere; white-space: pre-line; }
  .heard .kind { font-weight: 700; }
  @media (max-width: 359px) { h2 { font-size: 26px; } .big, .ways :global(.mic) { font-size: 20px; padding-left: 12px; padding-right: 12px; } }
</style>
