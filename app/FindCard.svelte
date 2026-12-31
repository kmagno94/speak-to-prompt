<script>
  /* ⚡ Quick Find (#103, SPEC LOCKED 12/10), grown out of 🍜 Find food. The ⚡ Find tool on the belt
     opens a sheet with six chips (🍜 Food, 🛒 Amazon, 🎯 Activity, 🏪 Find it nearby, ▶️ YouTube, 🛣️ Road trip), last
     used first. Each opens the same card: 🎤 Talk it out (find mode on, straight to the box and the
     mic) or 👆 Guide me (a few taps, each with ✏️ Type your own). The words box fills in as you tap
     and stays yours to edit. The link is the default finish: one request on your own key writes the
     best search (no key: the on-phone search), the main button opens it (Maps, Amazon, Google,
     YouTube) and ✨ Go deeper with AI under it runs the normal Build with the taps, so Read doesn't
     ask again. Only Road trip's 📍 Use my location asks for location here, and only on that tap (road.svelte.js); the
     other five never do. Nothing here is saved but the last find's id, and the ⭐ buttons you keep.
     v2.1.235: the six finds are big buttons, and Food, Activity and Find it nearby open on Car mode's page of places
     (PlaceList.svelte), with Talk it out and Guide me under it. */
  import { onMount, tick, flushSync } from 'svelte';
  import { fly, slide } from 'svelte/transition';
  import { food } from './lib/food.svelte.js';
  import FindChips from './FindChips.svelte';
  import PlaceList from './PlaceList.svelte';
  import CompassDial from './CompassDial.svelte';
  import { matchFind } from './lib/finds.js';
  import { DIRECTIONS, otherWay, runs, signDirection } from './lib/road.js';
  import { compass } from './lib/compass.svelte.js';
  import { here } from './lib/road.svelte.js';
  import { ms, SPEED } from './lib/motion.js';

  let card = $state();
  const places = $derived({ food: 'food', activity: 'fun', nearby: 'nearby' }[food.kind]);
  let townBox = $state();
  let town = $state('');
  let heard = $state('');   // the line under the box after Talk it out

  const shown = (s, a) => s.key === 'where' ? (a === 'near' ? '📍 Near me' : a) : a === '' ? s.skip || 'Skip' : a;
  const links = $derived(food.links(food.search || food.find.fallback));

  /* 🛣️ The highway is asked once, then it's a one-tap yes. */
  const still = $derived(food.current?.key === 'highway' && !!food.lastHighway);

  /* 📍 With their spot, the direction step says what the readings found, or asks with four big buttons. */
  const facing = $derived(food.find.locate && here.on && food.current?.key === 'direction');
  const heading = $derived(facing && here.state === 'found' ? signDirection(food.taps.highway, here.bearing) : '');
  /* 🧭 The compass helps when they're parked or location is off, never while or after the readings gave an answer. */
  const pointing = $derived(food.open && food.path === 'guide' && !!food.find.locate && food.current?.key === 'direction' && !food.guess && (!here.on || here.state === 'ask'));
  $effect(() => { if (pointing) return () => compass.stop(); });
  const question = $derived(still ? `Still on ${food.lastHighway}?`
    : heading ? `Looks like you're heading ${heading.toLowerCase()}. Right?`
    : facing ? (here.state === 'wait' ? 'Checking which way you\'re going...' : 'Which way are you heading?')
    : food.current?.q);

  /* 🎤 Talk it out: the box, with the mic on where the browser has one. */
  async function talk() {
    food.talk();
    heard = food.find.heard;
    await tick();
    const box = document.getElementById('thoughts');
    box?.scrollIntoView({ block: 'center', behavior: ms(1) ? 'smooth' : 'auto' });
    const mic = document.getElementById('micBtn');
    if (mic && mic.getAttribute('aria-pressed') !== 'true') mic.click();
    else box?.focus({ preventScroll: true });
  }

  async function somewhere() {
    food.townOpen = true;
    await tick();
    townBox?.focus();
  }
  function goTown() {
    const t = town.replace(/\s+/g, ' ').trim().slice(0, 60);
    if (!t) { townBox?.focus(); return; }
    food.tap(t);
  }
  function onKey(e) { if (e.key === 'Enter') { e.preventDefault(); goTown(); } }
  /* Type your own (Test lab 12/08, every step since 12/10): a reply bar under the choices, like
     answering a text, so nobody has to edit the box by hand. Send counts as a tap. */
  let said = $state('');
  let saidBox = $state();
  function sendSaid() {
    const t = said.replace(/\s+/g, ' ').trim().slice(0, 60);
    if (!t) { saidBox?.focus(); return; }
    said = '';
    food.tap(t);
  }
  function onSaidKey(e) { if (e.key === 'Enter') { e.preventDefault(); sendSaid(); } }

  /* Building closes the card at once, no slide (AGT-239), so a card still shrinking above the new
     prompt can't push it up off the screen. */
  let quick = $state(false);
  $effect(() => { if (food.open) quick = false; });

  /* The finish shows after the last tap, or under the box once a Talk it out note is in (and the mic
     is off). The search is written once on arrival and again when you change the words. */
  let boxText = $state('');
  let listening = $state(false);
  const guideDone = $derived(food.open && food.path === 'guide' && food.done);
  const talkDone = $derived(food.active && food.talked && !food.open && !!boxText.trim() && !listening);
  const finishing = $derived(guideDone || talkDone);
  let waitT = 0, lastAsked = '';
  function ask(now) {
    clearTimeout(waitT);
    const text = boxText.trim();
    if (!text || text === lastAsked) return;
    const go = () => { lastAsked = text; food.refresh(text); };
    if (now) { go(); return; }
    food.stopRefresh(); food.local(text);   /* the on-phone search right away, the written one once you pause */
    waitT = setTimeout(go, 1200);
  }
  $effect(() => { if (finishing) { boxText; ask(lastAsked === '' && guideDone); } else { clearTimeout(waitT); lastAsked = ''; } });
  function readBox() { const b = document.getElementById('thoughts'); boxText = b ? b.value : ''; listening = !!(b && b.dataset.listening); }

  /* ✨ Go deeper with AI: the normal Build (Read, questions, a prompt with the find's ask line). */
  async function deeper() {
    const box = document.getElementById('thoughts');
    if (food.path === 'guide') {
      flushSync(() => (quick = true));
      box.value = food.use(box.value);
      box.dispatchEvent(new Event('input', { bubbles: true }));
    } else food.stopRefresh();
    heard = ''; town = '';
    await tick();
    document.getElementById('form').requestSubmit();
  }

  /* Find mode off: ✕ on the pill, or New prompt (food.clear in app.js). */
  function off() { food.clear(); heard = ''; }
  $effect(() => { if (!food.active) heard = ''; });

  /* 🔎 Find anything (#103 round 3, slice 3): a word list on the phone, no AI call. A match opens and pre-fills
     the right find; no match offers Pick one (the chips right below), or a prompt with these words instead. */
  let anyText = $state('');
  let anyBox = $state();
  let anyNone = $state('');
  function findAny() {
    const t = anyText.replace(/\s+/g, ' ').trim();
    if (!t) { anyBox?.focus(); return; }
    const m = matchFind(t);
    if (!m) { anyNone = t; return; }
    anyText = ''; anyNone = '';
    food.prefill(m);
  }
  async function buildWith() {
    const box = document.getElementById('thoughts');
    const had = box.value.trim();
    box.value = had ? had + '\n' + anyNone : anyNone;
    box.dispatchEvent(new Event('input', { bubbles: true }));
    anyText = ''; anyNone = '';
    food.closeSheet();
    await tick();
    box.scrollIntoView({ block: 'center', behavior: ms(1) ? 'smooth' : 'auto' });
    box.focus({ preventScroll: true });
  }
  $effect(() => { if (!food.sheet) anyNone = ''; });

  onMount(() => {
    const box = document.getElementById('thoughts');
    readBox();
    box?.addEventListener('input', readBox);
    const mo = box ? new MutationObserver(readBox) : null;
    mo?.observe(box, { attributes: true, attributeFilter: ['data-listening'] });
    return () => { box?.removeEventListener('input', readBox); mo?.disconnect(); };
  });
</script>

{#snippet finish()}
  <div class="finish" id="findFinish" data-find={food.kind} in:fly={{ y: 6, duration: ms(SPEED.reveal) }}>
    <p class="fq">
      {#if food.writing}<span class="writing" id="findWriting">Writing the best search…</span>{:else}Searches for:{/if}
      <mark id="findSearch">{food.search || food.find.fallback}</mark>
    </p>
    {#each links as l, i (l.id)}
      <a class={i ? 'also' : 'primary go'} id={i ? 'findGo' + (i + 1) : 'findGo'} data-link={l.id} href={l.url} target="_blank" rel="noopener noreferrer">{l.label}</a>
    {/each}
    {#if food.find.after}<p class="fine" id="findAfter">{food.find.after}</p>{/if}
    {#if food.aim && food.open}<button type="button" class="also" id="findAgain" onclick={() => food.locate()}>📍 Moved on? Check my spot again</button>{/if}
    <button type="button" class="deeper" id="findDeeper" onclick={deeper}>✨ Go deeper with AI</button>
    <p class="fine">{food.find.fine} Go deeper asks a few quick questions and writes a full prompt for your AI. You can change the words in the box anytime.</p>
  </div>
{/snippet}

<!-- 🧭 Lights up the matching direction button above it. They still tap it. -->
{#snippet needle()}
  {#if pointing && compass.usable}
    {#if !compass.on}
      <button type="button" class="else" id="findCompass" onclick={() => compass.start()}>🧭 Not sure? Use my compass</button>
    {:else}
      <CompassDial />
    {/if}
  {/if}
{/snippet}

<!-- The ⚡ Find tool on the belt (ToolBelt.svelte) opens the sheet; a chip opens that find's card.
     Find mode keeps its pill with ✕ right under the belt. -->
{#if food.active && !food.open}
  <div class="foodon">
    <span class="mode" id="findMode" transition:slide={{ duration: ms(SPEED.reveal), axis: 'x' }}>{food.find.emoji} {food.find.label} mode<button type="button" class="off" id="findOff" aria-label="Turn {food.find.label} mode off" onclick={off}>✕</button></span>
  </div>
{/if}
{#if heard && food.active && !food.open && !talkDone}<p class="heard" id="findHeard" role="status">{heard}</p>{/if}
{#if talkDone}{@render finish()}{/if}

{#if food.sheet && !food.open}
  <div class="food" id="findSheet" transition:slide={{ duration: ms(SPEED.reveal) }}>
    <div class="head">
      <b>⚡ Quick Find</b>
      <button type="button" class="x" id="findSheetClose" aria-label="Close" onclick={() => food.closeSheet()}>✕</button>
    </div>
    <form class="reply any" id="findAnyForm" role="search" onsubmit={(e) => { e.preventDefault(); findAny(); }}>
      <input id="findAny" bind:this={anyBox} bind:value={anyText} oninput={() => (anyNone = '')} autocomplete="off" maxlength="120" enterkeyhint="search"
             placeholder="🔎 Find anything: ramen, earbuds, a hike" aria-label="Find anything" />
      <button type="submit" class="send" id="findAnyGo" disabled={!anyText.trim()}>Go</button>
    </form>
    {#if anyNone}
      <div class="none" id="findAnyNone" role="status" transition:slide={{ duration: ms(SPEED.reveal) }}>
        <p>Not sure which one that is. Pick one below, or</p>
        <button type="button" class="also" id="findAnyBuild" onclick={buildWith}>✍️ Build a prompt with this</button>
      </div>
    {/if}
    <p class="sub">{anyNone ? 'Pick one:' : 'Or pick one. Each ends with a one-tap search, and you can go deeper with AI after.'}</p>
    <FindChips id="findChips" big onpick={(id) => food.begin(id)} />
  </div>
{/if}

{#if food.open}
  <div class="food" id="findCard" data-find={food.kind} bind:this={card} transition:slide={{ duration: quick ? 0 : ms(SPEED.reveal) }}>
    <div class="head">
      <b>{food.find.emoji} {food.find.title}</b>
      <button type="button" class="x" id="findClose" aria-label="Close" onclick={() => food.close()}>✕</button>
    </div>
    {#if food.find.safety}<p class="safety" id="findSafety">{food.find.safety}</p>{/if}
    {#if food.find.locate && !food.done}
      {#if !here.on && !here.denied}
        <div class="spot">
          <button type="button" class="near" id="findLocate" onclick={() => food.locate()}>📍 Use my location</button>
          <p class="fine">Used once to look ahead of you. Google Maps gets a spot down the road, not your exact location. We never save it.</p>
        </div>
      {/if}
      {#if here.on && !facing}<p class="fine" id="findLocateOn" role="status">📍 Got it. Keep tapping while we work out which way you're going.</p>{/if}
      {#if here.note}<p class="fine" id="findLocateNote" role="status">{here.note}</p>{/if}
    {/if}
    {#if !food.path}
      {#if places}{#key places}<PlaceList kind={places} id="qf" />{/key}{/if}
      <p class="sub" class:more={places}>{places ? 'Want it narrowed down? Say it your way, or tap through a few quick picks.' : food.find.sub}</p>
      <div class="two" role="group" aria-label="How do you want to start?">
        <button type="button" class="big" id="findTalk" onclick={talk}><span aria-hidden="true">🎤</span>Talk it out</button>
        <button type="button" class="big" id="findGuide" onclick={() => food.guide()}><span aria-hidden="true">👆</span>Guide me</button>
      </div>
      <button type="button" class="back" id="findOthers" onclick={() => food.toSheet()}>⚡ Other Quick Finds</button>
    {:else}
      <div class="thread" role="log" aria-live="polite">
        {#each food.steps.slice(0, food.step) as s (s.key)}
          <div class="msg ai"><p>{s.q}</p></div>
          <div class="msg me"><p>{shown(s, food.taps[s.key])}</p></div>
        {/each}
        {#if food.current}
          {#key food.step}
            <div class="msg ai" in:fly={{ y: 8, duration: ms(SPEED.reveal) }}><p class="q">{question}</p></div>
          {/key}
        {/if}
      </div>
      {#if facing}
        <div class="ways" id="findWays" data-state={here.state} role="group" aria-label="Which way are you heading?">
          {#if heading}<button type="button" class="near yes" id="findHeadingYes" onclick={() => food.tap(heading)}>Yes, {heading}</button>{/if}
          {#each DIRECTIONS.filter((d) => d !== heading) as d (d)}
            <button type="button" class="way" class:lit={compass.word === d} data-way={d} onclick={() => food.tap(d)}>{d}</button>
          {/each}
        </div>
        {@render needle()}
      {:else if food.current && !food.current.where}
        {#key food.step}
          {#if food.guess}
            <!-- 🛣️ The exit numbers only give a guess, so the sign has the last word. -->
            <div class="confirm" id="findGuess" role="status">
              <p>Going {food.guess === 'East' || food.guess === 'North' ? 'up' : 'down'} on {food.taps.highway} usually means {food.guess}. Does the sign say {food.guess}?</p>
              <div class="chips">
                <button type="button" id="findGuessYes" onclick={() => food.tap(food.guess)}>Yes, {food.guess}</button>
                <button type="button" id="findGuessNo" onclick={() => food.tap(otherWay(food.guess))}>It says {otherWay(food.guess)}</button>
              </div>
            </div>
          {/if}
          <div class="chips" role="group" aria-label="Quick answers" in:fly={{ y: 6, duration: ms(SPEED.reveal) }}>
            {#if still}<button type="button" id="findStill" onclick={() => food.tap(food.lastHighway)}>Yes, {food.lastHighway}</button>{/if}
            {#each food.current.choices as c (c)}
              <button type="button" class:lit={pointing && compass.word === c} data-tap={c} onclick={() => food.tap(c)}>{c}</button>
            {/each}
            {#if food.current.optional}<button type="button" class="skip" id="findSkip" onclick={() => food.skip()}>{food.current.skip || 'Skip'}</button>{/if}
          </div>
          {@render needle()}
          {#if food.current.key === 'direction' && runs(food.taps.highway) && !food.guess}
            <div class="exits" id="findExits">
              <p class="fine">Can't see it? Are the exit numbers going up or down?</p>
              <div class="chips">
                <button type="button" data-exits="up" onclick={() => food.exits('up')}>⬆️ Going up</button>
                <button type="button" data-exits="down" onclick={() => food.exits('down')}>⬇️ Going down</button>
              </div>
            </div>
          {/if}
          {#if food.current.type}
            <form class="reply" id="findReply" onsubmit={(e) => { e.preventDefault(); sendSaid(); }} in:fly={{ y: 6, duration: ms(SPEED.reveal) }}>
              <input id="findSaid" bind:this={saidBox} bind:value={said} onkeydown={onSaidKey} autocomplete="off" maxlength="60" enterkeyhint="send"
                     placeholder={'✏️ ' + food.current.type} aria-label="Type your own answer" />
              <button type="submit" class="send" id="findSend" disabled={!said.trim()} aria-label="Send">Send</button>
            </form>
          {/if}
        {/key}
      {:else if food.current}
        <div class="where" in:fly={{ y: 6, duration: ms(SPEED.reveal) }}>
          <button type="button" class="near" id="findNear" onclick={() => food.tap('near')}>📍 Near me</button>
          {#if !food.townOpen}
            <button type="button" class="else" id="findElse" onclick={somewhere}>Somewhere else</button>
          {:else}
            <div class="town" transition:slide={{ duration: ms(SPEED.reveal) }}>
              <label for="findTown">Town or neighborhood</label>
              <div class="townrow">
                <input id="findTown" bind:this={townBox} bind:value={town} onkeydown={onKey} autocomplete="off" maxlength="60" placeholder="Like Austin, or Midtown" />
                <button type="button" class="primary" id="findTownGo" onclick={goTown}>Go</button>
              </div>
            </div>
          {/if}
          <p class="fine">No location needed. Near me goes into the search, and Google works out where you are.</p>
        </div>
      {/if}
      {#if guideDone}
        <p class="edit" id="findEditNote">✏️ Your answers are in the box above. Change or add anything.</p>
        {@render finish()}
      {:else}
        <p class="edit" id="findEditNote">✏️ Each tap fills in the box above. You can type in it anytime.</p>
      {/if}
      <button type="button" class="back" id="findBack" onclick={() => food.back()}>Back</button>
    {/if}
  </div>
{/if}

<style>
  .foodon { display: flex; margin: 6px 0 2px; }
  .mode { display: inline-flex; align-items: center; gap: 2px; padding-left: 12px; border-radius: 999px; background: var(--surface); border: 1.5px solid var(--accent); color: var(--accent); font-size: 14px; font-weight: 700; white-space: nowrap; }
  .mode .off { min-height: 44px; min-width: 44px; margin: -2px 0; padding: 4px 10px; border: none; background: none; box-shadow: none; color: var(--muted); }
  .heard { margin: 0; font-size: 14px; color: var(--muted); }
  .food {
    display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; padding: 14px; margin-top: 4px; border-radius: 16px;
    background: var(--surface); border: 1px solid var(--line); box-shadow: 0 10px 24px -18px rgba(20, 40, 70, 0.35);
  }
  .head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
  .head b { font-family: var(--display); font-size: 19px; }
  .x { min-height: 44px; min-width: 44px; margin: -2px 0; padding: 6px 12px; border-radius: 999px; background: var(--bg); border-color: transparent; color: var(--muted); }
  .sub { margin: 0; font-size: 15px; color: var(--muted); }
  .more { padding-top: 12px; border-top: 1px solid var(--line); }
  /* Two equal buttons side by side (add-on round 1), even on a 320 phone. */
  .two { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
  .big { display: grid; justify-items: center; gap: 4px; min-height: 88px; padding: 12px 8px; border-radius: 14px; font-size: 17px; font-weight: 700; background: var(--accent-soft); color: var(--accent); border: 1.5px solid transparent; }
  .big span { font-size: 28px; line-height: 1; }
  .big:active { transform: scale(0.97); }
  .thread { display: flex; flex-direction: column; gap: 8px; }
  .msg p { margin: 0; padding: 10px 14px; border-radius: 18px 18px 18px 6px; background: var(--bg); line-height: 1.4; }
  .msg .q { font-weight: 700; }
  .msg.me { align-self: flex-end; }
  .msg.me p { border-radius: 18px 18px 6px 18px; background: var(--accent); color: var(--accent-ink); font-weight: 700; }
  .chips button { min-height: 44px; }
  .chips button:active { transform: scale(0.97); }
  .safety { margin: 0; padding: 8px 12px; border-radius: 12px; background: var(--tip-note); color: var(--note-ink); font-size: 15px; font-weight: 700; }
  .spot { display: grid; gap: 6px; }
  .ways { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
  .ways .yes { grid-column: 1 / -1; }
  .way { min-height: 56px; border-radius: 14px; font-size: 18px; font-weight: 700; }
  .lit, .chips .lit { border-color: var(--accent); background: var(--accent); color: var(--accent-ink); }
  .chips + .else { margin-top: 10px; }
  .confirm, .exits { display: grid; gap: 8px; }
  .confirm { margin-bottom: 10px; padding: 10px 12px; border-radius: 14px; background: var(--bg); }
  .confirm p { margin: 0; font-weight: 700; line-height: 1.4; }
  .exits { margin-top: 10px; }
  .where { display: grid; gap: 10px; }
  .near { min-height: 56px; border-radius: 14px; font-size: 18px; font-weight: 700; background: var(--accent); color: var(--accent-ink); border-color: var(--accent); }
  .else { justify-self: start; min-height: 44px; padding: 6px 14px; border-radius: 999px; font-size: 15px; background: var(--surface); border: 1.5px solid var(--line); }
  .reply { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 8px; margin-top: 10px; }
  .reply input { min-width: 0; min-height: 44px; box-sizing: border-box; padding: 8px 16px; font-size: 16px; border-radius: 999px; border: 1.5px solid var(--line); background: var(--surface); color: var(--ink); }
  .reply .send { min-height: 44px; padding: 6px 18px; border-radius: 999px; font-weight: 700; background: var(--coral, var(--accent)); color: var(--on-coral); border: 0; }
  .reply .send:disabled { opacity: 0.45; }
  .town { display: grid; gap: 6px; }
  .town label { font-weight: 700; font-size: 15px; }
  .townrow { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 8px; }
  .townrow input { min-width: 0; min-height: 44px; box-sizing: border-box; padding: 8px 12px; font-size: 16px; border-radius: 12px; border: 1.5px solid var(--line); background: var(--surface); color: var(--ink); }
  .townrow button { min-height: 44px; padding: 6px 18px; }
  .fine { margin: 0; font-size: 13px; color: var(--muted); }
  .edit { margin: 0; font-size: 14px; color: var(--muted); }
  .any { margin-top: 0; }
  .none { display: grid; gap: 8px; padding: 10px 12px; border-radius: 14px; background: var(--bg); }
  .none p { margin: 0; font-size: 15px; }
  .finish { display: grid; gap: 10px; padding: 14px; margin-top: 4px; border-radius: 16px; background: var(--accent-soft); min-width: 0; }
  .fq { margin: 0; font-size: 15px; line-height: 1.4; color: var(--ink); overflow-wrap: anywhere; }
  .fq mark { background: var(--tip-note); color: var(--note-ink); font-weight: 700; border-radius: 4px; padding: 0 3px; box-decoration-break: clone; -webkit-box-decoration-break: clone; }
  .writing { color: var(--muted); }
  .go { display: flex; align-items: center; justify-content: center; min-height: 52px; padding: 8px 16px; border-radius: 999px; background: var(--cta); color: var(--on-cta); font-weight: 800; font-size: 18px; text-decoration: none; box-shadow: 0 4px 0 var(--cta-shadow); }
  .go:active { transform: translateY(2px); box-shadow: 0 2px 0 var(--cta-shadow); }
  .also { display: flex; align-items: center; justify-content: center; min-height: 48px; padding: 8px 16px; border-radius: 999px; font-weight: 700; font-size: 16px; text-decoration: none; background: var(--surface); color: var(--ink); border: 1.5px solid var(--card-edge); }
  .deeper { min-height: 48px; border-radius: 999px; font-weight: 700; font-size: 16px; background: var(--card); color: var(--ink); border: 1.5px solid var(--card-edge); }
  .back { justify-self: start; min-height: 44px; padding: 4px 2px; border: none; background: none; box-shadow: none; color: var(--muted); text-decoration: underline; text-underline-offset: 3px; font-size: 14px; }
</style>
