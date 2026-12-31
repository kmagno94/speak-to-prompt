<script>
  /* 🚗 Car mode (AGT-303): five big buttons. A dialog, so whatever path you were in waits
     underneath, untouched, and Back closes it. Location is asked only after a Road trip pick (road.svelte.js).
     A note you say goes under what's in the words box, live. Until car mode closes it's also kept on its own in this tab
     (stp-car-note, 12 hours at most), with the words it goes under, so after a reload we still know which is which. */
  import { tick, untrack } from 'svelte';
  import { car } from './lib/car.svelte.js';
  import { LISTS, MINE_MAX, NEEDS, addMine, addNote, ownUrl, readMine, roadLink } from './lib/car.js';
  import { DIRECTIONS } from './lib/road.js';
  import { here } from './lib/road.svelte.js';
  import { hasSpeech } from './lib/voice.js';
  import { compass } from './lib/compass.svelte.js';
  import CompassDial from './CompassDial.svelte';
  import MicButton from './MicButton.svelte';
  /* From App.svelte, not imported here: a late screen that pulls in the paths makes the bundler split the first load into small files.
     leave: closes Guide me or Cards. dev: dev tools are on. */
  let { leave, dev = false } = $props();
  let dlg = $state(), view = $state('home'), need = $state(''), way = $state(''), note = $state('');
  let prior = $state('');   /* your note from before a reload */
  let base = '', build = false;
  const DEV = __DEV_OK__;   /* 🎙️ Voice Memos is dev tools only, so the live build leaves it out */
  const KEY = 'stp-car-note', MAX = 12 * 60 * 60 * 1000;
  const byId = (id) => document.getElementById(id), box = () => byId('thoughts');
  const all = $derived(addNote(prior, note));
  const hush = () => document.dispatchEvent(new Event('stp:held'));   /* the mic stops when Maps opens */
  const go = $derived(need ? roadLink(need, here.spot, here.bearing, way) : null);
  const waiting = $derived(here.on && here.state === 'wait');
  /* 🧭 Stopped? The compass doesn't have to wait for the readings. It lights a direction and never picks it, and if two readings give
     the answer first, they win. It stops as soon as the choice is over. */
  let point = $state(false);   /* they tapped it */
  const choosing = $derived((waiting || (here.on && here.state === 'ask')) && !way);
  const asking = $derived(choosing && (!waiting || point));
  $effect(() => { if (choosing) return () => compass.stop(); });

  function kept() { try { const d = JSON.parse(sessionStorage.getItem(KEY)); return d && Date.now() - d.at < MAX && typeof d.t === 'string' ? d : null; } catch (e) { return null; } }
  function keep(t) { try { if (t) sessionStorage.setItem(KEY, JSON.stringify({ t, base, at: Date.now() })); else sessionStorage.removeItem(KEY); } catch (e) {} }

  $effect(() => { if (dlg && car.on && !dlg.open) untrack(open); });
  function open() {
    const was = kept();
    note = ''; prior = was?.t || '';
    base = was ? was.base || '' : box()?.value || '';
    dlg.showModal();
    if (was) heard();   /* a quick reload can miss the last words, so the box is put right */
  }
  $effect(() => { view; need; dlg?.scrollTo(0, 0); });   /* each screen from its top */
  /* The screen stays awake while it's open. Not every browser can, and that's fine. */
  $effect(() => {
    if (!car.on) return;
    let lock = null, off = false;
    const awake = async () => {
      if (off || lock || document.hidden) return;
      try {
        const l = await navigator.wakeLock?.request('screen');
        if (!l) return;
        if (off) { l.release(); return; }
        lock = l; l.addEventListener('release', () => { lock = null; });
      } catch (e) {}
    };
    document.addEventListener('visibilitychange', awake); awake();
    const old = setInterval(() => { if (!kept()) keep(''); }, 60000);   /* the 12 hours, for a tab that's just left open */
    return () => { off = true; clearInterval(old); document.removeEventListener('visibilitychange', awake); lock?.release(); };
  });

  function unpick() { if (need) here.reset(); need = ''; way = ''; }   /* only a reading this screen started */
  function pick(n) { need = n; way = ''; point = false; compass.stop(); here.start(); }
  function head(d) { way = d; here.picked(true); }
  function aim() { point = true; if (compass.usable) compass.start(); }
  function home() { unpick(); view = 'home'; }
  /* Food, Activity and Nearby: your own words, once or kept as a ⭐ button. Kept ones are saved in this browser until you remove them. */
  const MINE = 'stp-car-mine';
  const saved = () => { try { return localStorage.getItem(MINE); } catch (e) { return null; } };
  const list = $derived(LISTS[view]);
  let mine = $state(readMine(saved())), own = $state(''), listSay = $state(''), removing = $state(false), find = $state();
  function show(v) { view = v; own = listSay = ''; removing = false; }
  function put(next) {
    mine = { ...mine, [view]: next };
    try { if (Object.values(mine).some((l) => l.length)) localStorage.setItem(MINE, JSON.stringify(mine)); else localStorage.removeItem(MINE); return true; } catch (e) { return false; }
  }
  function keepOwn() {
    const had = mine[view], next = addMine(had, own);
    if (next === had) { listSay = had.length >= MINE_MAX ? `That's ${MINE_MAX}, the most that fit. Remove one first.` : 'You already have that one.'; return; }
    listSay = put(next) ? '⭐ Added. It stays in this browser until you remove it.' : '⭐ Added for now. This browser can\'t save it.';
    own = '';
  }
  function drop(t) { put(mine[view].filter((x) => x !== t)); if (!mine[view].length) removing = false; listSay = `${t} is gone.`; }
  function back() { if (need) unpick(); else view = 'home'; }
  /* Every word lands in the normal box as you talk, so nothing is lost if Safari reloads the page. */
  function heard() {
    const b = box(), text = all ? addNote(base, all) : base;
    if (all !== (kept()?.t || '')) keep(all);
    if (!b || b.value === text) return;
    b.value = text;
    b.dispatchEvent(new Event('input', { bubbles: true }));
  }
  /* Guide me and Cards took the words along when they opened and write over the box when they close. So with a note, they close
     first, onto the box as it was, and the note goes under what they leave. Their tab still opens next time. */
  function settle() {
    const b = box();
    if (!b || !all) return;
    b.value = base;
    leave();
    base = b.value;
    b.value = addNote(base, all);
    b.dispatchEvent(new Event('input', { bubbles: true }));   /* the box fits, and the 30 minutes start now */
  }
  /* Safari's mic hears once per page, so a new note is a fresh page. */
  function another() { hush(); settle(); keep(all); setTimeout(() => location.reload(), 400); }
  const busy = () => !!byId('build')?.disabled || byId('qa')?.hidden === false;   /* a prompt is already on its way */
  async function turnOff() {
    hush();
    if (!all || busy()) { dlg.close(); return; }
    view = 'ask'; await tick(); byId('carAsk')?.focus();
  }
  function closed() {
    hush(); unpick(); settle(); keep(''); car.exit();
    view = 'home'; note = prior = '';
    if (build) { build = false; car.building(); byId('form')?.requestSubmit(); }
  }

  let pasteSay = $state('');
  async function pasteMemo() {
    let t = '';
    try { t = (await navigator.clipboard.readText()).trim(); } catch (e) {}
    if (t === 'Speak to Prompt: waiting for your transcript') t = '';   /* the shortcut's placeholder */
    car.back = false;
    pasteSay = t ? '' : 'Nothing to paste yet. In Voice Memos, tap the three dots on your recording, then Copy Transcript.';
    if (t) { note = addNote(note, t); heard(); }
  }
</script>

{#snippet face(emoji, label)}<i aria-hidden="true">{emoji}</i>{label}{/snippet}
{#snippet maps(url, emoji, label)}<a href={url} target="_blank" rel="noopener noreferrer" data-car={label} onclick={hush}>{@render face(emoji, label)}</a>{/snippet}

<dialog id="carMode" bind:this={dlg} aria-labelledby="carTitle" onclose={closed}>
  <div class="top">
    <h2 id="carTitle">🚗 Car mode</h2>
    {#if view !== 'ask'}<button type="button" id="carOff" onclick={turnOff}>Turn off</button>{/if}
  </div>
  {#if view === 'ask'}
    <p class="say" id="carAsk" tabindex="-1">You left yourself a note. Turn it into a prompt?</p>
    <p class="left" id="carLeft">{all}</p>
    <button type="button" class="go" id="carBuild" onclick={() => { build = true; dlg.close(); }}>Write my prompt</button>
    <button type="button" class="go quiet" id="carLater" onclick={() => dlg.close()}>Later</button>
    <p class="fine">Later keeps it in your words box.</p>
  {:else}<p class="safe" id="carSafety">Driving? Set this up before you go, or hand it to a passenger.</p>{/if}

  {#if view === 'home'}
    <div class="grid" id="carHome">
      {#each [['food', '🍜', 'Food'], ['fun', '🎯', 'Activity'], ['nearby', '🏪', 'Nearby'], ['road', '🛣️', 'Road trip']] as [v, emoji, label] (v)}
        <button type="button" data-car={label} onclick={() => show(v)}>{@render face(emoji, label)}</button>
      {/each}
    </div>
    <div class="talk">
      <div class="microw" class:duo={DEV && dev}>
        <MicButton target="carNote" name="carMic" />
        {#if DEV && dev}<a class="memo" id="carMemoRec" href="shortcuts://run-shortcut?name=Car%20Memo" onclick={hush}>🎙️ Voice Memos</a>{/if}
      </div>
      <p class="fine">{hasSpeech ? 'Tap again to stop. Your voice goes to your browser\'s speech service. No audio is saved.' : 'No mic on this browser. Tap the box, then the 🎤 on your keyboard.'}</p>
      {#if DEV && dev}
        <div class="microw duo" id="carMemo">
          <a class="memo" id="carMemoStp" href="shortcuts://run-shortcut?name=Speak%20to%20Prompt" onclick={hush}>⚡ Speak to Prompt</a>
          <button type="button" class="memo" id="carMemoPaste" onclick={pasteMemo}>📋 Paste transcript</button>
        </div>
        {#if car.back || pasteSay}<p class="fine" id="carMemoSay" role="status">{car.back ? 'Got your transcript copied? Tap 📋 Paste transcript to add it here.' : pasteSay}</p>{/if}
      {/if}
      <textarea id="carNote" aria-label="Your voice note" rows="2" placeholder="Your note shows up here" bind:value={note} oninput={heard}></textarea>
      {#if all}
        <p class="fine" id="carKept" role="status">📝 It's in your words box. Turn it into a prompt when you're parked.</p>
        {#if note.trim() && !busy()}<button type="button" class="back" id="carNew" onclick={another}>🔄 New note</button>{/if}
      {/if}
    </div>
  {:else if view !== 'ask'}
    {#if list}
      <p class="say" id="carAskList">{list.ask}</p>
      <form id="carOwn" onsubmit={(e) => { e.preventDefault(); find?.click(); }}>
        <input id="carOwnText" type="text" aria-label={list.ask} placeholder={list.hint} maxlength="60" enterkeyhint="search" autocomplete="off" bind:value={own} oninput={() => (listSay = '')} />
        {#if own.trim()}
          <div class="pair">
            <a class="find" id="carOwnGo" bind:this={find} href={ownUrl(own, list.open)} target="_blank" rel="noopener noreferrer" onclick={hush}>🗺️ Find it</a>
            <button type="button" class="back" id="carOwnKeep" onclick={keepOwn}>⭐ Keep it</button>
          </div>
        {/if}
      </form>
      {#if listSay}<p class="fine" id="carListSay" role="status">{listSay}</p>{/if}
      <div class="grid list" id="carList" data-list={view}>
        {#each mine[view] as t (t)}
          {#if removing}<button type="button" data-drop={t} aria-label="Remove {t}" onclick={() => drop(t)}>{@render face('✕', t)}</button>{:else}{@render maps(ownUrl(t, list.open), '⭐', t)}{/if}
        {/each}
        {#if !removing}{#each list.tiles as n (n.label)}{@render maps(n.url, n.emoji, n.label)}{/each}{/if}
      </div>
      {#if mine[view].length}<button type="button" class="back" id="carEdit" onclick={() => { removing = !removing; listSay = ''; }}>{removing ? '✓ Done' : '✏️ Remove one of mine'}</button>{/if}
    {:else if !need}
      <div class="grid" id="carNeeds">
        {#each NEEDS as n (n)}<button type="button" data-need={n} onclick={() => pick(n)}>{@render face(n.split(' ')[0], n.split(' ').slice(1).join(' '))}</button>{/each}
      </div>
      <p class="fine">Your phone may ask for your location next. It's used once to look ahead of you, and never saved.</p>
    {:else}
      <p class="say" id="carSay" role="status">{asking ? 'Which way are you heading?' : waiting ? (way ? 'Finding your spot...' : 'Checking which way you\'re going...') : go.ahead ? `Looking ahead, going ${go.direction.toLowerCase()}` : 'No location, so this looks all around you.'}</p>
      {#if asking}
        <div class="grid" class:slim={compass.on} id="carWays">{#each DIRECTIONS as d (d)}<button type="button" class:lit={compass.word === d} data-way={d} onclick={() => head(d)}>{d}</button>{/each}</div>
      {:else}
        <a class="go" class:quiet={waiting} id="carGo" href={go.url} target="_blank" rel="noopener noreferrer">🗺️ {go.label}</a>
      {/if}
      {#if choosing}
        {#if compass.on}<CompassDial />
        {:else if !asking || compass.usable}<button type="button" class="go quiet" id="carCompass" onclick={aim}>🧭 {asking ? 'Not sure? Use my compass' : compass.usable ? 'Stopped? Use my compass' : 'Stopped? Pick a direction'}</button>
        {:else if point}<p class="fine" id="carNoCompass" role="status">No compass right now. Tap the way you're heading.</p>{/if}
      {/if}
      {#if go.ahead}
        <a class="go quiet" id="carFar" href={go.far} target="_blank" rel="noopener noreferrer">🔭 Look farther ahead</a>
        <p class="fine">Check it's still ahead of you before you go.</p>
      {/if}
    {/if}
    <div class="pair bar" id="carBar">
      <button type="button" class="back" id="carBack" onclick={back}>← Back</button>
      <button type="button" class="back" id="carHomeBtn" onclick={home}>🚗 Home</button>
    </div>
  {/if}
</dialog>

<style>
  dialog { box-sizing: border-box; width: 100%; max-width: none; height: 100dvh; max-height: none; margin: 0; border: 0; overflow-y: auto; background: var(--bg); color: var(--ink);
    padding: calc(12px + env(safe-area-inset-top, 0px)) 16px calc(16px + env(safe-area-inset-bottom, 0px)); }
  dialog[open] { display: flex; flex-direction: column; gap: 12px; }
  dialog > * { flex: none; width: 100%; max-width: 640px; margin-inline: auto; box-sizing: border-box; }
  .top { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
  h2 { margin: 0; font-size: 24px; }
  button, a, textarea, input { font: inherit; color: var(--ink); }
  #carOff, .back { min-height: 56px; padding: 8px 20px; border-radius: 999px; font-size: 18px; font-weight: 700; background: var(--card); border: 1px solid var(--card-edge); }
  .safe { margin: 0; padding: 10px 14px; border-radius: 12px; font-size: 16px; font-weight: 700; background: var(--tip-note); color: var(--note-ink); }
  .grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
  .grid > :global(*) { display: grid; place-items: center; align-content: center; gap: 4px; min-height: 112px; padding: 8px; border-radius: 20px; font-size: 22px; font-weight: 800; text-align: center; text-decoration: none; background: var(--card); border: 2px solid var(--card-edge); }
  .grid i { font-style: normal; font-size: 38px; line-height: 1; }
  .grid > :global(:active) { transform: scale(0.97); }
  .grid > .lit { border-color: var(--accent); background: var(--accent); color: var(--accent-ink); }
  dialog :global(.compass p) { min-height: 4.2em; font-size: 18px; }   /* room for its longest line, so the page doesn't grow under the bar */
  .talk, .microw { display: grid; gap: 10px; }
  .duo { grid-template-columns: repeat(2, minmax(0, 1fr)); grid-auto-flow: dense; }   /* the mic's note takes its own row, and Voice Memos stays beside the mic */
  .duo :global(.micnote) { grid-column: 1 / -1; }
  #carMode .talk .duo :global(#carMicBtn.mic) { padding: 8px 10px; font-size: clamp(16px, 5vw, 20px); }
  #carMode .talk :global(#carMicBtn.mic) { width: 100%; min-height: 88px; justify-content: center; font-size: 26px; }   /* Classic's own mic is smaller */
  .talk :global(.micnote:not(.warn)) { display: none; }   /* its line points at a Stop pill that sits behind this screen */
  .talk :global(.kbbtn) { min-height: 56px; }
  textarea { box-sizing: border-box; width: 100%; padding: 12px; border-radius: 16px; font-size: 20px; line-height: 1.4; background: var(--card); border: 1px solid var(--card-edge); resize: none; }
  .memo { display: grid; place-items: center; min-height: 64px; padding: 8px; border-radius: 20px; font-size: 18px; font-weight: 800; text-align: center; text-decoration: none; background: var(--card); border: 2px dashed var(--card-edge); }
  .left { margin: 0; padding: 14px; max-height: 40dvh; overflow-y: auto; border-radius: 16px; font-size: 20px; line-height: 1.4; white-space: pre-wrap; overflow-wrap: anywhere; background: var(--card); border: 1px solid var(--card-edge); }
  .say:focus { outline: none; }
  .say { margin: 8px auto 0; font-size: 24px; font-weight: 800; text-align: center; }
  .go { display: grid; place-items: center; min-height: 104px; padding: 8px 16px; border-radius: 24px; font-size: 26px; font-weight: 800; text-align: center; text-decoration: none; background: var(--cta); color: var(--on-cta); }
  .go.quiet { min-height: 72px; font-size: 20px; background: var(--card); color: var(--ink); border: 2px solid var(--card-edge); }
  .fine { margin: 0; font-size: 16px; }
  .slim > :global(*) { min-height: 72px; }   /* so the buttons and the dial fit on one screen */
  .list > :global(*) { min-height: 92px; overflow-wrap: anywhere; font-size: 20px; }
  .list i { font-size: 30px; }
  .list > :global(:last-child:nth-child(odd)) { grid-column: 1 / -1; }   /* no empty spot next to the last one */
  form { display: grid; gap: 10px; margin: 0; }
  input { box-sizing: border-box; width: 100%; min-height: 60px; padding: 10px 18px; border-radius: 999px; font-size: 20px; background: var(--card); border: 2px solid var(--card-edge); }
  .pair { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
  .find { display: grid; place-items: center; min-height: 56px; border-radius: 999px; font-size: 18px; font-weight: 800; text-decoration: none; background: var(--cta); color: var(--on-cta); }
  /* Back and Home float at the bottom of every page. */
  .bar { position: sticky; bottom: 0; z-index: 2; margin-top: auto; }
  .bar::before { content: ''; position: absolute; inset: -20px -16px calc(-16px - env(safe-area-inset-bottom, 0px)); z-index: -1; background: linear-gradient(transparent, var(--bg) 20px); pointer-events: none; }
  .bar .back { border-width: 2px; }
  #carHomeBtn { border-color: var(--accent); background: var(--accent); color: var(--accent-ink); }
</style>
