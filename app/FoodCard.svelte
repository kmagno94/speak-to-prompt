<script>
  /* 🍜 Find food (#103). A slim Quick go row right under the words box holds one chip. Its card
     opens with two equal buttons: 🎤 Talk it out (food mode on, straight to the box and the mic)
     and 👆 Guide me (a few taps: how, craving, budget, an optional vibe, and where). After the
     last tap the answers go into the box through the starter engine and Build starts, the normal
     way (Read, questions, write). The result shows 🗺️ Open in Maps (FoodMaps.svelte). JumblePal
     never asks for location; nothing here is saved.
     12/08 adjustment: the words box (right above this card) fills in as you tap and stays yours to
     edit. Maps is the default finish: after the last tap, or once a Talk it out note is in, one
     request on your own key writes the best Google Maps search (no key: the on-phone search), and
     the main button is 🗺️ Open in Maps. ✨ Go deeper with AI under it runs the normal Build with the
     taps, so Read doesn't ask again. */
  import { onMount, tick, flushSync } from 'svelte';
  import { fly, slide } from 'svelte/transition';
  import { food } from './lib/food.svelte.js';
  import { FOOD_STEPS, mapsUrl } from './lib/food.js';
  import { isFoodLink } from './lib/startlink.js';
  import { ms } from './lib/motion.js';

  let card = $state();
  let townBox = $state();
  let town = $state('');
  let heard = $state('');   // the line under the box after Talk it out

  const shown = (s, a) => s.key === 'where' ? (a === 'near' ? '📍 Near me' : a) : a === '' ? 'Skip' : a;

  function toggle() {
    if (food.open) { food.close(); return; }
    food.begin();
    tick().then(() => card?.scrollIntoView({ block: 'nearest', behavior: ms(1) ? 'smooth' : 'auto' }));
  }

  /* 🎤 Talk it out: the box, with the mic on where the browser has one. */
  async function talk() {
    food.talk();
    heard = 'Food mode is on. Say what you\'re craving, where, and your budget, then tap Build my prompt.';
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
  /* Type your own craving (Test lab 12/08): a reply bar under the choices, like answering a text,
     so nobody has to edit the box by hand. Send counts as a tap. */
  let said = $state('');
  let saidBox = $state();
  function sendSaid() {
    const t = said.replace(/\s+/g, ' ').trim().slice(0, 40);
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

  /* ✨ Go deeper with AI: the normal Build (Read, questions, a prompt with 3 picks and why). */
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

  /* Food mode off: ✕ on the pill, or New prompt (food.clear in app.js). */
  function off() { food.clear(); heard = ''; }
  $effect(() => { if (!food.active) heard = ''; });

  /* #start=eat opens this card (the starter's #start=food is Food and cooking). The hash is cleared after. */
  function fromLink() {
    if (!isFoodLink(location.hash)) return;
    setTimeout(() => { try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {} }, 0);
    food.begin();
  }
  onMount(() => {
    fromLink();
    addEventListener('hashchange', fromLink);
    const box = document.getElementById('thoughts');
    readBox();
    box?.addEventListener('input', readBox);
    const mo = box ? new MutationObserver(readBox) : null;
    mo?.observe(box, { attributes: true, attributeFilter: ['data-listening'] });
    return () => { removeEventListener('hashchange', fromLink); box?.removeEventListener('input', readBox); mo?.disconnect(); };
  });
</script>

{#snippet finish()}
  <div class="finish" id="foodFinish" in:fly={{ y: 6, duration: ms(200) }}>
    <p class="fq">
      {#if food.writing}<span class="writing" id="foodWriting">Writing the best search…</span>{:else}Searches for:{/if}
      <mark id="foodSearch">{food.search || 'restaurants near me'}</mark>
    </p>
    <a class="primary go" id="foodOpenMaps" href={mapsUrl(food.search)} target="_blank" rel="noopener noreferrer">🗺️ Open in Maps</a>
    <button type="button" class="deeper" id="foodDeeper" onclick={deeper}>✨ Go deeper with AI</button>
    <p class="fine">Maps opens Google Maps with this search. Go deeper asks a few quick questions and writes a prompt with 3 picks and why. You can change the words in the box anytime.</p>
  </div>
{/snippet}

<div class="quickgo" id="quickGo">
  <span class="lbl">Quick go</span>
  <button type="button" class="gochip" id="foodBtn" aria-expanded={food.open} onclick={toggle}>🍜 Find food</button>
  {#if food.active && !food.open}
    <span class="mode" id="foodMode" transition:slide={{ duration: ms(160), axis: 'x' }}>Food mode<button type="button" class="off" id="foodOff" aria-label="Turn food mode off" onclick={off}>✕</button></span>
  {/if}
</div>
{#if heard && food.active && !food.open && !talkDone}<p class="heard" id="foodHeard" role="status">{heard}</p>{/if}
{#if talkDone}{@render finish()}{/if}

{#if food.open}
  <div class="food" id="foodCard" bind:this={card} transition:slide={{ duration: quick ? 0 : ms(220) }}>
    <div class="head">
      <b>🍜 Find food</b>
      <button type="button" class="x" id="foodClose" aria-label="Close" onclick={() => food.close()}>✕</button>
    </div>
    {#if !food.path}
      <p class="sub">Say it your way, or tap through a few quick picks.</p>
      <div class="two" role="group" aria-label="How do you want to start?">
        <button type="button" class="big" id="foodTalk" onclick={talk}><span aria-hidden="true">🎤</span>Talk it out</button>
        <button type="button" class="big" id="foodGuide" onclick={() => food.guide()}><span aria-hidden="true">👆</span>Guide me</button>
      </div>
    {:else}
      <div class="thread" role="log" aria-live="polite">
        {#each FOOD_STEPS.slice(0, food.step) as s (s.key)}
          <div class="msg ai"><p>{s.q}</p></div>
          <div class="msg me"><p>{shown(s, food.taps[s.key])}</p></div>
        {/each}
        {#if food.current}
          {#key food.step}
            <div class="msg ai" in:fly={{ y: 8, duration: ms(200) }}><p class="q">{food.current.q}</p></div>
          {/key}
        {/if}
      </div>
      {#if food.current && !food.current.where}
        {#key food.step}
          <div class="chips" role="group" aria-label="Quick answers" in:fly={{ y: 6, duration: ms(180) }}>
            {#each food.current.choices as c (c)}
              <button type="button" data-food={c} onclick={() => food.tap(c)}>{c}</button>
            {/each}
            {#if food.current.optional}<button type="button" class="skip" id="foodSkip" onclick={() => food.skip()}>Skip</button>{/if}
          </div>
          {#if food.current.type}
            <form class="reply" id="foodReply" onsubmit={(e) => { e.preventDefault(); sendSaid(); }} in:fly={{ y: 6, duration: ms(180) }}>
              <input id="foodSaid" bind:this={saidBox} bind:value={said} onkeydown={onSaidKey} autocomplete="off" maxlength="40" enterkeyhint="send"
                     placeholder={food.current.type} aria-label="Type what you're craving" />
              <button type="submit" class="send" id="foodSend" disabled={!said.trim()} aria-label="Send">Send</button>
            </form>
          {/if}
        {/key}
      {:else if food.current}
        <div class="where" in:fly={{ y: 6, duration: ms(180) }}>
          <button type="button" class="near" id="foodNear" onclick={() => food.tap('near')}>📍 Near me</button>
          {#if !food.townOpen}
            <button type="button" class="else" id="foodElse" onclick={somewhere}>Somewhere else</button>
          {:else}
            <div class="town" transition:slide={{ duration: ms(160) }}>
              <label for="foodTown">Town or neighborhood</label>
              <div class="townrow">
                <input id="foodTown" bind:this={townBox} bind:value={town} onkeydown={onKey} autocomplete="off" maxlength="60" placeholder="Like Austin, or Midtown" />
                <button type="button" class="primary" id="foodTownGo" onclick={goTown}>Go</button>
              </div>
            </div>
          {/if}
          <p class="fine">No location needed. Near me goes into the Maps search, and Google works out where you are.</p>
        </div>
      {/if}
      {#if guideDone}
        <p class="edit" id="foodEditNote">✏️ Your answers are in the box above. Change or add anything.</p>
        {@render finish()}
      {:else}
        <p class="edit" id="foodEditNote">✏️ Each tap fills in the box above. You can type in it anytime.</p>
      {/if}
      <button type="button" class="back" id="foodBack" onclick={() => food.back()}>Back</button>
    {/if}
  </div>
{/if}

<style>
  .quickgo { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin: 6px 0 2px; }
  .lbl { font-size: 13px; font-weight: 700; color: var(--muted); }
  .gochip { min-height: 44px; padding: 6px 14px; border-radius: 999px; font-size: 15px; font-weight: 700; background: var(--accent-soft); color: var(--accent); border: 1px solid transparent; }
  .gochip[aria-expanded='true'] { border-color: var(--accent); }
  .gochip:active { transform: scale(0.97); }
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
  .where { display: grid; gap: 10px; }
  .near { min-height: 56px; border-radius: 14px; font-size: 18px; font-weight: 700; background: var(--accent); color: var(--accent-ink); border-color: var(--accent); }
  .else { justify-self: start; min-height: 44px; padding: 6px 14px; border-radius: 999px; font-size: 15px; background: var(--surface); border: 1.5px solid var(--line); }
  .reply { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 8px; margin-top: 10px; }
  .reply input { min-width: 0; min-height: 44px; box-sizing: border-box; padding: 8px 16px; font-size: 16px; border-radius: 999px; border: 1.5px solid var(--line); background: var(--surface); color: var(--ink); }
  .reply .send { min-height: 44px; padding: 6px 18px; border-radius: 999px; font-weight: 700; background: var(--coral, var(--accent)); color: #fff; border: 0; }
  .reply .send:disabled { opacity: 0.45; }
  .town { display: grid; gap: 6px; }
  .town label { font-weight: 700; font-size: 15px; }
  .townrow { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 8px; }
  .townrow input { min-width: 0; min-height: 44px; box-sizing: border-box; padding: 8px 12px; font-size: 16px; border-radius: 12px; border: 1.5px solid var(--line); background: var(--surface); color: var(--ink); }
  .townrow button { min-height: 44px; padding: 6px 18px; }
  .fine { margin: 0; font-size: 13px; color: var(--muted); }
  .edit { margin: 0; font-size: 14px; color: var(--muted); }
  .finish { display: grid; gap: 10px; padding: 14px; margin-top: 4px; border-radius: 16px; background: var(--accent-soft); min-width: 0; }
  .fq { margin: 0; font-size: 15px; line-height: 1.4; color: var(--ink); overflow-wrap: anywhere; }
  .fq mark { background: var(--tip-note); color: var(--note-ink); font-weight: 700; border-radius: 4px; padding: 0 3px; box-decoration-break: clone; -webkit-box-decoration-break: clone; }
  .writing { color: var(--muted); }
  .go { display: flex; align-items: center; justify-content: center; min-height: 52px; padding: 8px 16px; border-radius: 999px; background: var(--cta); color: var(--on-cta); font-weight: 800; font-size: 18px; text-decoration: none; box-shadow: 0 4px 0 var(--cta-shadow); }
  .go:active { transform: translateY(2px); box-shadow: 0 2px 0 var(--cta-shadow); }
  .deeper { min-height: 48px; border-radius: 999px; font-weight: 700; font-size: 16px; background: var(--card); color: var(--ink); border: 1.5px solid var(--card-edge); }
  .back { justify-self: start; min-height: 44px; padding: 4px 2px; border: none; background: none; box-shadow: none; color: var(--muted); text-decoration: underline; text-underline-offset: 3px; font-size: 14px; }
</style>
