<script>
  /* 🗂️ Pocket (#121, SPEC LOCKED 12/16; renamed from Pal's Pocket and its door moved to the bottom dock in v2.1.178,
     NextDock.svelte #pocketChip). Was: the header chip (round 3: next to the privacy chip, with a
     count badge), its sheet, and the short Got it 📌 line. The rules are in lib/pocket.js, the state in
     lib/pocket.svelte.js. Off by default; the sheet is the one opt-in door, with Safari's 7-day heads-up
     at opt-in and again at the bottom of the Pocket (Add to Home Screen is the fix, #87's steps).
     Cards crumple with age (round 4); Reduce Motion gets the same states with no movement. */
  import { shuffle } from './lib/shuffle.js';
  import { tick } from 'svelte';
  import { pocket } from './lib/pocket.svelte.js';
  import { ui } from './lib/ui.svelte.js';
  import { ageOf, ago, MAX_THOUGHTS, MAX_PROMPTS, MAX_LAST } from './lib/pocket.js';
  import LastSwitch from './LastSwitch.svelte';
  import NoteCard from './NoteCard.svelte';
  import UndoToast from './UndoToast.svelte';
  import EmptyPal from './EmptyPal.svelte';
  import { platform, standalone } from './lib/homecard.svelte.js';

  let dialog = $state(), sheet = $state();
  let asking = $state(false);     // Turn off asks first
  let copied = $state('');        // the id just copied
  let seeing = $state('');        // copy failed: the prompt opened as a box to select and copy by hand
  let reading = $state('');       // v2.1.176: the prompt whose ✨ Your prompt fold is open
  let now = $state(Date.now());
  const where = typeof navigator !== 'undefined' ? platform(navigator.userAgent, navigator.maxTouchPoints) : 'desktop';
  const home = typeof window !== 'undefined' && standalone();

  export function open(focus = '') { pocket.focus = focus; pocket.open = true; }
  $effect(() => {
    if (!dialog) return;
    if (pocket.open && !dialog.open) {
      now = Date.now(); asking = false; seeing = ''; reading = '';
      dialog.showModal();
      tick().then(() => { if (pocket.focus === 'heads') document.getElementById('pocketHeads')?.scrollIntoView({ block: 'center' }); pocket.focus = ''; });
    }
    if (!pocket.open && dialog.open) dialog.close();
  });
  function close() { pocket.open = pocket.lasts = false; }
  /* Close the sheet right away (not a tick later), so the box can take focus inside this tap and iPhone shows the keyboard. */
  function addTo(id) { if (dialog?.open) dialog.close(); pocket.startAdd(id); }
  function backdrop(e) { if (e.target === dialog) close(); }

  const first = (t, n = 80) => { const s = t.replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1).replace(/\s+\S*$/, '') + '…' : s; };

  async function copy(p) {
    try { await navigator.clipboard.writeText(p.prompt); copied = p.id; pocket.touch('prompt', p.id); setTimeout(() => { if (copied === p.id) copied = ''; }, 2500); }
    catch (e) { seeing = p.id; reading = p.id; copied = ''; pocket.say("Couldn't copy by itself here. It's open below: copy it by hand.", 0); }
  }
  function moveOpen() { close(); setTimeout(() => window.dispatchEvent(new Event('stp-move-open')), 0); }
  function turnOff() { pocket.turnOff(); asking = false; }
</script>


<!-- A finished prompt with its note: a kept one or one of the last 3. -->
{#snippet full(p, toss)}
    <p class="title">{p.title || 'Prompt'}</p>
    <p class="meta">{ago(p.at, now) === 'just now' ? 'Just now' : 'Built or used ' + ago(p.at, now)}</p>
    {#if p.note}
      <!-- v2.1.175: the same 📝 note card the finished prompt shows (title, summary, to-dos, your answers, your words). -->
      <NoteCard note={p.note} />
    {/if}
    <!-- v2.1.176: the full prompt, in a fold that works like the 📝 note card: closed to a preview, tap to read it all. -->
    <div class="pfold">
      <button type="button" class="phead" aria-expanded={reading === p.id} aria-controls="pfold-{p.id}" onclick={() => (reading = reading === p.id ? '' : p.id)}>
        <span class="ic" aria-hidden="true">✨</span>
        <span class="pw"><b>Your prompt</b><small>{reading === p.id ? 'Tap to close' : first(p.prompt, 90)}</small></span>
        <span class="chev" class:up={reading === p.id} aria-hidden="true">›</span>
      </button>
      {#if reading === p.id}
        <div class="pbody" id="pfold-{p.id}">
          {#if seeing === p.id}
            <textarea readonly rows="8" value={p.prompt} aria-label="The kept prompt" onfocus={(e) => e.currentTarget.select()}></textarea>
          {:else}
            <p class="full">{p.prompt}</p>
          {/if}
        </div>
      {/if}
    </div>
    <div class="btns">
      <button type="button" class="go" onclick={() => copy(p)}>{copied === p.id ? '✓ Copied' : '📋 Copy'}</button>
      <button type="button" onclick={() => pocket.useAgain(p.id)}>↩ Use again</button>
      <button type="button" class="toss" aria-label="Delete this prompt" onclick={toss}>🗑️ Delete</button>
    </div>
{/snippet}

<!-- The sheet covers the page, so while it's open its toasts sit inside it (AGT-305). -->
{#snippet toast()}
  {#if pocket.toast}
    <div class="ptoast" class:bad={pocket.bad} id="pocketToast" role={pocket.bad ? 'alert' : 'status'}><span>{pocket.toast}</span>{#if pocket.bad}<button type="button" class="tx" id="pocketToastX" aria-label="Close" onclick={() => pocket.say('')}>✕</button>{/if}</div>
  {/if}
{/snippet}
{#if !pocket.open}{@render toast()}{/if}

<dialog class="pocket" class:bigger={ui.simple} id="pocketSheet" bind:this={dialog} onclick={backdrop} onclose={() => { if (dialog?.open) return; /* opened again already */ pocket.open = pocket.lasts = pocket.keepAsk = false; }} aria-labelledby="pocketTitle">
  <div class="sheet" bind:this={sheet}>
    <div class="top">
      <h2 id="pocketTitle">{pocket.lasts ? '🕒 My last prompts' : '🗂️ Pocket'}</h2>
      <button type="button" class="x" id="pocketClose" onclick={close} aria-label="Close">✕</button>
    </div>

    <!-- 🕒 Keep my last 3 prompts (slice 9): its home, Pocket on or off. They sit above Thoughts and don't count toward the 12. -->
    <section id="pocketLast" aria-label="Last 3 prompts">
      {#if !pocket.lasts}<LastSwitch id="pocketLastSwitch" />{/if}
      {#if pocket.last?.prompts.length}
        {#if !pocket.lasts}<h3 id="pocketLastHead">🕒 Last 3 <small>{pocket.last.prompts.length}/{MAX_LAST}</small></h3>{/if}
        {#each pocket.last.prompts as p (p.id)}
          <article class="card" data-kind="last" animate:shuffle>{@render full(p, () => pocket.tossLast(p.id))}</article>
        {/each}
        <p class="hint">A new one pushes out the oldest.</p>
      {:else if pocket.lasts}
        <p class="empty">Nothing here now. Your next finished prompt will be.</p>
      {/if}
    </section>
    {#if pocket.lasts}<!-- just the last 3 -->
    {:else if !pocket.on}
      <p>Save thoughts for later, and keep the prompts you build, right here on this phone. No rush to use them right away.</p>
      <p class="line">🔒 Nothing leaves your phone unless you move it.</p>
      <p class="heads" id="pocketHeadsOn">📌 Your Pocket lives on this phone only. Heads up: if you don't open JumblePal for 7 days, Safari might empty it. Pop by once a week, or add JumblePal to your Home Screen and it stays put.</p>
      {#if pocket.blocked}
        <p class="note" id="pocketBlocked" role="status">This browser can't keep things, so the Pocket stays off. Private browsing does this. Try a regular Safari or Chrome tab.</p>
      {:else}
        {#if pocket.keepAsk}<p class="note" id="pocketKeepAsk">📌 Turn on Pocket and this prompt is kept right away, with its note.</p>{/if}
        <button type="button" class="primary" id="pocketOn" onclick={() => pocket.turnOn()}>{pocket.keepAsk ? 'Turn on and keep it' : 'Turn on Pocket'}</button>
      {/if}
      <p class="hint">Off by default. Turn it off anytime and everything in it is deleted.</p>
    {:else}
      <p class="line" id="pocketLine">🔒 Nothing leaves your phone unless you move it.</p>

      <section aria-labelledby="pocketThoughtsHead">
        <h3 id="pocketThoughtsHead">💭 Thoughts <small>{pocket.data.thoughts.length}/{MAX_THOUGHTS}</small></h3>
        {#if !pocket.n}
          <EmptyPal id="emptyPocket" pose="pal-peek" line="Just lint in here so far. Type in the box and tap 📌 Save for later, or start with one of Pal's." button="💭 Drop in a starter thought" onpick={() => pocket.starter()} />
        {:else if !pocket.data.thoughts.length}
          <p class="empty">Nothing saved yet. Type in the box and tap <b>📌 Save for later</b>.</p>
        {/if}
        {#each pocket.data.thoughts as t (t.id)}
          {@const age = ageOf(t.at, now)}
          {@const all = t.parts.map((p) => p.text).join(' ')}
          <article class="card {age}" data-age={age} data-kind="thought" animate:shuffle>
            {#if age === 'ball'}
              <p class="ask">Still want this one?</p>
              <p class="peek">{first(all, 60)}</p>
              <div class="btns">
                <button type="button" class="keep" onclick={() => pocket.touch('thought', t.id)}>Keep</button>
                <button type="button" class="toss" onclick={() => pocket.toss('thought', t.id)}>Toss</button>
              </div>
            {:else}
              <!-- v2.1.180: tap the words to put them back in the box, same as ✏️ Add to it. -->
              <button type="button" class="words" aria-label={'Put back in the box: ' + first(all, 60)} onclick={() => addTo(t.id)}>{first(all, 160)}</button>
              <p class="meta">{t.parts.length > 1 ? t.parts.length + ' pieces · ' : ''}{ago(t.at, now) === 'just now' ? 'Saved just now' : (t.parts.length > 1 ? 'Added ' : 'Saved ') + ago(t.at, now)}</p>
              <div class="btns">
                <button type="button" class="go" onclick={() => pocket.build(t.id)}>✨ Build it</button>
                <button type="button" onclick={() => addTo(t.id)}>✏️ Add to it</button>
                <button type="button" class="toss" aria-label="Toss this thought" onclick={() => pocket.toss('thought', t.id)}>🗑️ Toss</button>
              </div>
            {/if}
          </article>
        {/each}
      </section>

      <section aria-labelledby="pocketPromptsHead">
        <h3 id="pocketPromptsHead">✨ Kept prompts <small>{pocket.data.prompts.length}/{MAX_PROMPTS}</small></h3>
        {#if !pocket.data.prompts.length}
          <p class="empty">Prompts you build while the Pocket is on land here.</p>
        {:else if pocket.data.prompts.length >= MAX_PROMPTS}
          <p class="empty" id="pocketFullNote">Pocket's full, oldest one goes when the next prompt comes in.</p>
        {/if}
        {#each pocket.data.prompts as p (p.id)}
          {@const age = ageOf(p.at, now)}
          <article class="card {age}" data-age={age} data-kind="prompt" animate:shuffle>
            {#if age === 'ball'}
              <p class="ask">Still want this one?</p>
              <p class="peek">{p.title || first(p.prompt, 40)}</p>
              <div class="btns">
                <button type="button" class="keep" onclick={() => pocket.touch('prompt', p.id)}>Keep</button>
                <button type="button" class="toss" onclick={() => pocket.toss('prompt', p.id)}>Toss</button>
              </div>
            {:else}
              {@render full(p, () => pocket.toss('prompt', p.id))}
            {/if}
          </article>
        {/each}
      </section>

      <div class="foot">
        <p class="heads" id="pocketHeads">📌 Your Pocket lives on this phone only. Heads up: if you don't open JumblePal for 7 days, Safari might empty it. Pop by once a week, or add JumblePal to your Home Screen and it stays put.</p>
        {#if !home}
          <p class="how" id="pocketHow">{where === 'ios' ? 'In Safari, tap Share ⬆️, then Add to Home Screen.' : where === 'android' ? 'Tap the browser menu ⋮, then Add to Home screen or Install app.' : 'On your phone, open this page and add it to your Home Screen.'}</p>
        {/if}
        <button type="button" class="link" id="pocketMove" onclick={moveOpen}>📲 New phone? Your Pocket comes along with Move</button>
        {#if asking}
          <div class="off" role="group" aria-label="Turn off Pocket">
            <p>This empties your Pocket ({pocket.n} {pocket.n === 1 ? 'thing' : 'things'}). Turn it off?</p>
            <div class="btns">
              <button type="button" class="toss" id="pocketOffYes" onclick={turnOff}>Turn off and empty it</button>
              <button type="button" id="pocketOffNo" onclick={() => (asking = false)}>Keep it on</button>
            </div>
          </div>
        {:else}
          <button type="button" class="link quiet" id="pocketOff" onclick={() => (asking = true)}>Turn off Pocket</button>
        {/if}
      </div>
    {/if}
  </div>
  {#if pocket.open}{@render toast()}<UndoToast />{/if}
</dialog>

<style>
  .ptoast { position: fixed; z-index: 60; top: calc(10px + env(safe-area-inset-top, 0px)); left: 50%; transform: translateX(-50%); max-width: min(420px, calc(100% - 24px)); margin: 0;
    padding: 10px 16px; border-radius: 14px; background: var(--ink); color: var(--surface); font-size: 15px; font-weight: 700; line-height: 1.35; text-align: center; box-shadow: 0 12px 30px -12px rgba(10, 20, 40, 0.5); }

  .ptoast.bad { display: flex; align-items: center; gap: 8px; width: max-content; padding-right: 6px; text-align: left; }
  .ptoast .tx { flex: none; min-width: 44px; min-height: 44px; padding: 0; border: 0; border-radius: 999px; background: transparent; color: inherit; font-size: 18px; }

  .pocket { border: 0; padding: 0; margin: auto; width: min(480px, calc(100% - 16px)); max-height: calc(100dvh - 16px); border-radius: 18px; background: var(--surface); color: var(--ink); box-shadow: 0 24px 60px -20px rgba(10, 20, 40, 0.55); }
  .pocket::backdrop { background: color-mix(in srgb, #0b1420 55%, transparent); }
  .sheet { max-height: calc(100dvh - 16px); overflow-y: auto; overscroll-behavior: contain; padding: 18px 14px 16px; display: grid; gap: 12px; box-sizing: border-box; }
  .top { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
  h2 { font-family: var(--display); font-size: 24px; line-height: 1.15; margin: 0; }
  h3 { font-size: 17px; margin: 4px 0 8px; display: flex; align-items: baseline; gap: 8px; }
  h3 small { color: var(--muted); font-weight: 700; font-size: 13px; }
  p { margin: 0; font-size: 16px; line-height: 1.45; overflow-wrap: anywhere; }
  section { display: grid; gap: 10px; }
  .x { min-height: var(--tap); min-width: var(--tap); padding: 0; border-radius: 999px; border: 0; background: var(--bg); color: var(--muted); flex: none; }
  .line { font-size: 14px; font-weight: 700; color: var(--ok); }
  .heads { font-size: 14px; padding: 10px 12px; border-radius: 12px; background: var(--spark-soft, var(--bg)); color: var(--note-ink); }   /* the note is cream in every theme, so its words stay dark */
  .how { font-size: 14px; font-weight: 600; }
  .hint, .empty, .meta { font-size: 13px; color: var(--muted); }
  .note { font-size: 14px; padding: 10px 12px; border-radius: 10px; background: var(--bg); }
  .primary { min-height: var(--tap); border-radius: 999px; font-weight: 700; }
  .link { justify-self: start; min-height: var(--tap); padding: 6px 2px; border: 0; background: transparent; color: var(--accent); font-weight: 700; text-align: left; }
  .link.quiet { color: var(--muted); font-weight: 600; }
  .foot { display: grid; gap: 8px; border-top: 1px solid var(--line); padding-top: 12px; }
  .off { display: grid; gap: 8px; padding: 10px 12px; border-radius: 12px; background: var(--bg); }

  /* The cards: paper notes that crumple with age (round 4). */
  .card { display: grid; gap: 6px; padding: 12px; border-radius: 12px; border: 1px solid var(--line); background: var(--paper, var(--surface)); min-width: 0; }
  .card .title { font-weight: 800; }
  .pfold { border: 1px solid var(--line); border-radius: var(--r-md, 14px); background: var(--bg); overflow: hidden; }
  .phead { width: 100%; display: flex; align-items: center; gap: 10px; text-align: left; border: 0; border-radius: 0; background: transparent; padding: 10px 14px; min-height: 56px; }
  .phead .ic { font-size: 22px; line-height: 1; }
  .pw { flex: 1; min-width: 0; display: grid; gap: 1px; }
  .pw b { font-size: 16px; color: var(--ink); }
  .pw small { font-size: 14px; color: var(--muted); line-height: 1.35; overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; overflow-wrap: anywhere; }
  .chev { font-size: 24px; color: var(--muted); rotate: 90deg; }
  .chev.up { rotate: -90deg; }
  .pbody { padding: 2px 14px 14px; }
  .pbody .full { margin: 0; font-size: 15px; line-height: 1.5; white-space: pre-wrap; overflow-wrap: anywhere; color: var(--ink); user-select: text; -webkit-user-select: text; }
  .pbody textarea { width: 100%; box-sizing: border-box; }
  .card .words { width: 100%; min-height: var(--tap); margin: 0; padding: 2px 0; border: 0; border-radius: 8px; background: transparent; color: inherit; font: inherit; font-weight: 400; text-align: left; cursor: pointer;
    font-size: 15px; display: -webkit-box; -webkit-line-clamp: 4; line-clamp: 4; -webkit-box-orient: vertical; overflow: hidden; }
  .card textarea { font: inherit; font-size: 16px; width: 100%; box-sizing: border-box; padding: 8px 10px; border-radius: 10px; border: 1px solid var(--line); background: var(--bg); color: var(--ink); }
  .card.wrinkled { transform: rotate(-0.6deg);
    background-image: linear-gradient(118deg, transparent 46%, rgba(0, 0, 0, 0.05) 48%, transparent 50%), linear-gradient(62deg, transparent 60%, rgba(0, 0, 0, 0.045) 62%, transparent 64%), linear-gradient(160deg, transparent 28%, rgba(0, 0, 0, 0.04) 30%, transparent 32%); }
  .card.ball { justify-items: center; text-align: center; padding: 14px 12px; border-radius: 44% 52% 46% 54% / 30% 34% 28% 36%; transform: rotate(1.2deg);
    background-image: radial-gradient(circle at 30% 35%, rgba(0, 0, 0, 0.06), transparent 30%), radial-gradient(circle at 70% 60%, rgba(0, 0, 0, 0.07), transparent 32%), linear-gradient(140deg, transparent 40%, rgba(0, 0, 0, 0.05) 42%, transparent 44%); }
  .card.ball .ask { font-weight: 800; }
  .card.ball .peek { font-size: 14px; color: var(--muted); }
  .btns { display: flex; flex-wrap: wrap; gap: 6px; }
  .btns button { flex: 1 1 auto; min-height: var(--tap); padding: 6px 10px; border-radius: 999px; font-size: 14px; font-weight: 700; }
  .btns .go, .btns .keep { background: var(--accent); color: var(--accent-ink, #fff); border-color: var(--accent); }
  .btns .toss { color: var(--muted); }
  /* Simple: big text and big buttons. */
  .bigger h2 { font-size: 28px; }
  .bigger p, .bigger .pbody .full, .bigger .pw b, .bigger .card textarea { font-size: 20px; }
  .bigger .hint, .bigger .empty, .bigger .meta, .bigger .pw small { font-size: 17px; color: var(--ink); }
  .bigger .x { min-width: 64px; min-height: 64px; font-size: 22px; }
  .bigger .phead { min-height: 64px; }
  .bigger .btns button { min-height: 64px; font-size: 20px; }
  @media (prefers-reduced-motion: no-preference) {
    .pocket[open] { animation: rise var(--dur-reveal) var(--ease); }
    @keyframes rise { from { transform: translateY(12px); opacity: 0; } to { transform: none; opacity: 1; } }
    .card { transition: transform var(--dur-reveal) var(--ease), border-radius var(--dur-reveal) var(--ease); }
    .ptoast { animation: drop var(--dur-reveal) var(--ease); }
    @keyframes drop { from { transform: translate(-50%, -8px); opacity: 0; } to { transform: translate(-50%, 0); opacity: 1; } }
  }
</style>
