<script>
  import { flushSync, onMount } from 'svelte';
  import { fly, slide } from 'svelte/transition';
  import { starter } from './lib/starter.svelte.js';
  import { CATEGORIES, SLIDERS } from './lib/starters.js';
  import { ms } from './lib/motion.js';
  import { core } from './lib/core.svelte.js';
  import Lazy from './Lazy.svelte';
  import { startCategory, startLink } from './lib/startlink.js';

  /* Your core is a dev tool: fetched the first time it opens (Lazy.svelte). */
  const coreEditorPart = () => import('./CoreEditor.svelte');
  let draft = $state('');
  let showCore = $state(false);
  let thread = $state();
  let card = $state();

  /* What a slider will add, shown under it. The middle adds nothing. */
  function said(sl) {
    const t = sl.steps[starter.tune[sl.key] - 1];
    return t ? t.charAt(0).toUpperCase() + t.slice(1) : 'No preference';
  }

  /* Remember the sliders whenever one moves. */
  $effect(() => { starter.saveTune(); });

  /* Building closes the card at once, no slide (AGT-239). The page scrolls to the new prompt right
     away, and a card still shrinking above it pushed the prompt up off the screen. */
  let quick = $state(false);
  function closeForBuild() {
    flushSync(() => (quick = true));
    flushSync(() => starter.close());
  }
  $effect(() => { if (starter.open) quick = false; });

  function send() { starter.reply(draft); draft = ''; }
  /* The helper sits inside the main form, so Return must not submit it. */
  function onKey(e) { if (e.key === 'Enter') { e.preventDefault(); send(); } }

  function toggle() {
    if (starter.open || starter.ideas) { starter.close(); starter.ideas = false; return; }
    starter.begin();
  }

  /* Hand the starting text to the main box. Firing "input" lets the rest of the
     page react as if it were typed (the idea strip clears, notices reset). */
  function useText(build) {
    if (build && noPaste()) { askPaste(); return; }
    const box = document.getElementById('thoughts');
    box.value = starter.use(box.value);
    box.dispatchEvent(new Event('input', { bubbles: true }));
    if (build) { closeForBuild(); document.getElementById('form').requestSubmit(); return; }
    starter.close();
    box.scrollIntoView({ block: 'center', behavior: ms(1) ? 'smooth' : 'auto' });
  }

  /* A scam or letter check with nothing to check isn't built (AGT-237): both Build buttons point at
     the empty paste box instead. Words already in the main box count (people type the message there). */
  let needPaste = $state(false);
  let pasteBox = $state();
  const noPaste = () => !!starter.cat?.paste && !starter.pasted.trim() && !document.getElementById('thoughts')?.value.trim();
  function askPaste() {
    needPaste = true;
    pasteBox?.focus({ preventScroll: true });
    pasteBox?.scrollIntoView({ block: 'center', behavior: ms(1) ? 'smooth' : 'auto' });
  }
  $effect(() => { starter.cat; starter.open; needPaste = false; });
  $effect(() => { if (starter.pasted.trim()) needPaste = false; });

  /* A finished starting point rides along with any Build, the floating one at the bottom too: your
     taps (polish 11/29) and any pasted letter or message (AGT-145). A starter that asks for a paste
     waits until there is one: with the box empty too, nothing is built (AGT-237). */
  onMount(() => {
    const building = (e) => {
      if (e.target?.id !== 'form' || !starter.open || !starter.done) return;
      if (noPaste()) { e.preventDefault(); e.stopImmediatePropagation(); askPaste(); return; }
      if (starter.cat.paste && !starter.pasted.trim()) return;
      const box = document.getElementById('thoughts');
      box.value = starter.use(box.value);
      box.dispatchEvent(new Event('input', { bubbles: true }));
      closeForBuild();
    };
    document.addEventListener('submit', building, true);
    return () => document.removeEventListener('submit', building, true);
  });

  /* What's already in the box when the starting point shows, so the preview is exactly what goes in. */
  let boxWords = $state('');
  const readBox = () => { boxWords = document.getElementById('thoughts')?.value || ''; };
  $effect(() => { if (starter.open && starter.done) readBox(); });
  onMount(() => {
    const typed = (e) => { if (e.target?.id === 'thoughts') readBox(); };
    document.addEventListener('input', typed);
    return () => document.removeEventListener('input', typed);
  });

  /* Starter links (AGT-9): #start=food opens the starter with that category picked.
     The hash is cleared after, so a reload starts fresh. */
  function fromLink() {
    const cat = startCategory(location.hash);
    if (!cat) return;
    /* after this tick, so Start here has already seen the link and stepped aside */
    setTimeout(() => { try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {} }, 0);
    showCore = false;
    starter.begin();
    starter.pick(cat);
  }
  onMount(() => {
    fromLink();
    addEventListener('hashchange', fromLink);
    return () => removeEventListener('hashchange', fromLink);
  });

  /* Copy link: the link for the picked category, so you can send a friend straight to it. */
  let copied = $state('');
  let copyTimer = 0;
  $effect(() => { starter.cat; copied = ''; });
  async function copyLink() {
    const link = startLink(starter.cat);
    if (!link) return;
    clearTimeout(copyTimer);
    try { await navigator.clipboard.writeText(link); copied = 'Link copied'; }
    catch (e) { copied = link; }   /* no clipboard: show the link so it can be copied by hand */
    copyTimer = setTimeout(() => { if (copied === 'Link copied') copied = ''; }, 2500);
  }

  $effect(() => {
    if (starter.open && card) card.scrollIntoView({ block: 'start', behavior: ms(1) ? 'smooth' : 'auto' });
  });
  $effect(() => {
    starter.messages.length; starter.typing;
    thread?.lastElementChild?.scrollIntoView({ block: 'nearest', behavior: ms(1) ? 'smooth' : 'auto' });
  });
</script>

<button type="button" class="startbtn" id="starterBtn" aria-expanded={starter.open || starter.ideas} onclick={toggle}>
  <span aria-hidden="true">💡</span> Not sure where to start?
</button>

{#if starter.open}
  <div class="starter" id="starter" bind:this={card} transition:slide={{ duration: quick ? 0 : ms(220) }}>
    <div class="head">
      <b>{showCore ? 'Your core' : "Let's find a starting point"}</b>
      <div class="headbtns">
        {#if starter.cat && !starter.cat.dev && !showCore}<button type="button" class="corebtn" id="starterLink" onclick={copyLink}>{copied === 'Link copied' ? '✓ Link copied' : '🔗 Copy link'}</button>{/if}
        {#if __DEV_OK__ && core.dev}<button type="button" class="corebtn" id="coreBtn" aria-pressed={showCore} onclick={() => (showCore = !showCore)}>
          {showCore ? 'Back' : core.has ? '🧬 Your core' : '🧬 Set up your core'}
        </button>{/if}
        <button type="button" class="x" id="starterClose" aria-label="Close" onclick={() => starter.close()}>✕</button>
      </div>
    </div>

    {#if copied && copied !== 'Link copied'}<p class="linkout" id="starterLinkText">Copy this link: <span>{copied}</span></p>{/if}
    {#if __DEV_OK__ && showCore}
      <Lazy load={coreEditorPart} waiting="Opening your core…" onclose={() => (showCore = false)} />
    {:else}

    <div class="thread" bind:this={thread} role="log" aria-live="polite">
      {#each starter.messages as m (m.id)}
        <div class="msg {m.from}" in:fly={{ y: 10, duration: ms(220) }}><p class:q={m.kind === 'q'} class:help={m.kind === 'help'}>{m.text}</p></div>
      {/each}
      {#if starter.typing}
        <div class="msg ai typing" aria-label="Writing the next question"><span></span><span></span><span></span></div>
      {:else if !starter.cat}
        <div class="cats" role="group" aria-label="What do you want help with?" in:fly={{ y: 6, duration: ms(180) }}>
          <button type="button" class="general" id="starterIdeas" onclick={() => starter.openIdeas()}><span aria-hidden="true">💭</span>Give me some ideas</button>
          {#each CATEGORIES.filter((c) => (!c.dev || core.dev) && !c.door) as c (c.id)}
            <button type="button" class:general={c.id === 'general'} class:dev={c.dev} onclick={() => starter.pick(c)}><span aria-hidden="true">{c.emoji}</span>{c.label}</button>
          {/each}
        </div>
      {:else if !starter.done}
        <div class="chips" role="group" aria-label="Quick answers" in:fly={{ y: 6, duration: ms(180) }}>
          {#each starter.choices as c (c)}
            <button type="button" onclick={() => starter.reply(c)}>{c}</button>
          {/each}
          {#if starter.canRotate}
            <button type="button" class="moreopts" id="rotateMore" onclick={() => starter.more()}>🔀 More options</button>
          {/if}
          {#if !starter.questions[starter.current].end}
            <button type="button" class="skip" onclick={() => starter.skip()}>Skip</button>
          {/if}
        </div>
      {/if}
    </div>

    {#if !starter.done}
      <div class="composer">
        <input id="starterOwn" bind:value={draft} onkeydown={onKey} autocomplete="off" enterkeyhint="send"
               placeholder={starter.cat ? 'Your answer' : 'Describe it'}
               aria-label={starter.cat ? 'Type your own answer' : 'Describe what you want help with'} disabled={starter.typing}>
        <button type="button" disabled={!draft.trim() || starter.typing} onclick={send}>Send</button>
      </div>
    {:else}
      {#if starter.cat.paste}
        <div class="paste" in:fly={{ y: 8, duration: ms(220) }}>
          <label for="starterPaste">{starter.cat.paste.label}</label>
          <p id="starterPasteTip">{starter.cat.paste.tip}</p>
          <textarea id="starterPaste" rows="5" bind:value={starter.pasted} bind:this={pasteBox} aria-describedby={needPaste && !boxWords.trim() ? 'starterNeed starterPasteTip' : 'starterPasteTip'} aria-invalid={needPaste && !boxWords.trim() ? 'true' : undefined}></textarea>
          {#if needPaste && !boxWords.trim()}<p id="starterNeed" role="alert" transition:slide={{ duration: ms(220) }}>Paste {starter.cat.paste.say.toLowerCase()} first.</p>{/if}
        </div>
      {/if}
      <div class="tune" in:fly={{ y: 8, duration: ms(220) }}>
        <div class="tunehead">
          <p>Fine-tune it</p>
          {#if starter.tuned}<button type="button" id="tuneReset" class="reset" onclick={() => starter.resetTune()}>Reset to middle</button>{/if}
        </div>
        {#each SLIDERS as sl (sl.key)}
          <div class="slider">
            <label for="tune-{sl.key}">{sl.label}</label>
            <input type="range" id="tune-{sl.key}" min="1" max="5" step="1" bind:value={starter.tune[sl.key]}
                   aria-valuetext={said(sl)}>
            <div class="ends"><span>{sl.low}</span><span>{sl.high}</span></div>
            <b class:off={starter.tune[sl.key] === 3}>{said(sl)}</b>
          </div>
        {/each}
      </div>
      <div class="out" in:fly={{ y: 8, duration: ms(220) }}>
        <p>Your starting point</p>
        <div class="text">{starter.withWords(boxWords)}</div>
      </div>
      <div class="row">
        <button type="button" class="primary" id="starterBuild" onclick={() => useText(true)}>Build my prompt</button>
        <button type="button" id="starterUse" onclick={() => useText(false)}>Put it in the box</button>
      </div>
    {/if}
    {/if}
  </div>
{/if}

<style>
  .startbtn {
    align-self: flex-start; display: inline-flex; align-items: center; gap: 8px;
    min-height: 44px; padding: 9px 16px; border-radius: 999px; font-weight: 700;
    background: var(--accent-soft); color: var(--accent); border: 1px solid transparent;
  }
  .startbtn[aria-expanded='true'] { border-color: var(--accent); }
  .starter {
    display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; padding: 14px; border-radius: 16px;
    background: var(--surface); border: 1px solid var(--line);
    box-shadow: 0 10px 24px -18px rgba(20, 40, 70, 0.35);
  }
  .head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
  .head b { font-family: var(--display); font-size: 19px; }
  .headbtns { display: flex; gap: 6px; align-items: center; }
  .corebtn { min-height: 40px; padding: 6px 12px; border-radius: 999px; font-size: 14px; font-weight: 700; background: var(--accent-soft); color: var(--accent); border-color: transparent; }
  .linkout { margin: 0; font-size: 13px; color: var(--muted); overflow-wrap: anywhere; }
  .linkout span { user-select: all; color: var(--ink); }
  .x { min-height: 44px; min-width: 44px; margin: -2px 0; padding: 6px 12px; border-radius: 999px; background: var(--bg); border-color: transparent; color: var(--muted); }
  .msg.me p { margin: 0; padding: 10px 14px; border-radius: 18px 18px 6px 18px; background: var(--accent); color: var(--accent-ink); font-weight: 700; }
  .cats { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 150px), 1fr)); gap: 8px; }
  .cats button {
    display: flex; align-items: center; gap: 8px; text-align: left; min-height: 48px;
    padding: 10px 12px; border-radius: 14px; font-size: 15px; font-weight: 700;
    background: var(--bg); border-color: transparent;
  }
  .cats button span { font-size: 20px; }
  .cats button.general { grid-column: 1 / -1; background: var(--accent-soft); color: var(--accent); }
  .cats button.dev { grid-column: 1 / -1; background: var(--surface); border: 1.5px dashed var(--line); color: var(--ink); }
  .cats button:active, .chips :global(button:active) { transform: scale(0.97); }
  .tune { display: grid; gap: 12px; padding: 12px 14px; border-radius: 12px; border: 1px solid var(--line); }
  .tunehead { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-height: 28px; }
  .tunehead .reset { background: none; border: none; padding: 4px 2px; min-height: 44px; margin: -7px 0; position: relative; z-index: 1; box-shadow: none; color: var(--muted); font: inherit; font-size: 14px; text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }
  .tunehead p, .tune > p { margin: 0; font-size: 14px; font-weight: 700; color: var(--muted); }
  .slider { display: grid; grid-template-columns: 76px minmax(0, 1fr); column-gap: 10px; row-gap: 2px; align-items: center; }
  .slider label { font-weight: 700; font-size: 15px; }
  .slider input { width: 100%; margin: -6px 0; height: 44px; position: relative; accent-color: var(--accent); cursor: pointer; }
  .slider .ends, .slider b { grid-column: 2; }
  .slider .ends { display: flex; justify-content: space-between; font-size: 12px; color: var(--muted); }
  .slider b { font-size: 13px; color: var(--accent); }
  .slider b.off { color: var(--muted); font-weight: 400; }
  .chips .moreopts { color: var(--accent); border-style: dashed; }
  .paste { display: grid; gap: 6px; }
  .paste label { font-weight: 700; font-size: 15px; }
  .paste p { margin: 0; font-size: 13px; color: var(--muted); }
  .paste textarea { box-sizing: border-box; padding: 10px 12px; font-size: 16px; line-height: 1.5; background: var(--surface); }
  .paste textarea[aria-invalid='true'] { border: 2px solid var(--accent); }
  .paste #starterNeed { font-size: 15px; font-weight: 700; color: var(--accent); }
  .out { display: grid; gap: 6px; }
  .out p { margin: 0; font-size: 14px; font-weight: 700; color: var(--muted); }
  /* Long words kept from the box scroll inside the preview, so the buttons stay close (review 11/28). */
  .out .text { white-space: pre-wrap; padding: 12px 14px; border-radius: 12px; background: var(--bg); line-height: 1.5;
    max-height: max(340px, 45vh); overflow-y: auto; overscroll-behavior: contain; }
</style>
