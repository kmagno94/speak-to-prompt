<script>
  /* 🚗 Car mode (AGT-303): five big buttons. A dialog, so whatever path you were in waits
     underneath, untouched, and Back closes it. Location is asked only after a Road trip pick (road.svelte.js).
     A note you say goes under what's in the words box, live. Until car mode closes it's also kept on its own in this tab
     (stp-car-note, 12 hours at most), with the words it goes under, so after a reload we still know which is which. */
  import { tick, untrack } from 'svelte';
  import { car } from './lib/car.svelte.js';
  import { LISTS, NEEDS, addNote, roadLink } from './lib/car.js';
  import { DIRECTIONS } from './lib/road.js';
  import { here } from './lib/road.svelte.js';
  import { hasSpeech } from './lib/voice.js';
  import { compass } from './lib/compass.svelte.js';
  import CompassDial from './CompassDial.svelte';
  import MicButton from './MicButton.svelte';
  import PlaceList from './PlaceList.svelte';
  import CarApps from './CarApps.svelte';
  import { SLOTS, appHref, iconOf, readApps, saveApps } from './lib/carapps.js';
  import { standalone } from './lib/homecard.svelte.js';
  import { OpenApp } from './lib/openapp.svelte.js';
  import drawings from './pal/app-icons.svg?raw';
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

  /* 📱 My apps (lib/carapps.js), saved in this browser. A website opens beside this page. An app link or a Shortcut opens from it, so nothing here is lost. */
  const APPS_KEY = 'stp-car-apps', icons = drawings.replace(/<!--[\s\S]*?-->/g, '');
  const loadApps = () => { let raw = null; try { raw = localStorage.getItem(APPS_KEY); } catch (e) {} return readApps(raw); };
  let apps = $state.raw(loadApps());
  function putApps(list) { apps = list; try { localStorage.setItem(APPS_KEY, saveApps(list)); return true; } catch (e) { return false; } }   /* can't save: they last until the page closes */
  const hrefOf = (a) => appHref(a, navigator.userAgent, standalone());

  /* An app link does nothing when the app isn't there, so a moment later we say so. It goes once you leave Home or the page. */
  const tried = new OpenApp(), missed = $derived(apps.find((a) => a.name === tried.missed));
  $effect(() => { if (car.on && view === 'home') return () => tried.clear(); });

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
  const list = $derived(!!LISTS[view]);   /* Food, Activity and Nearby (PlaceList.svelte) */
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

<div class="sprite" aria-hidden="true">{@html icons}</div>

<svelte:document onvisibilitychange={() => { if (document.hidden) tried.clear(); }} />

{#snippet face(emoji, label)}<i aria-hidden="true">{emoji}</i>{label}{/snippet}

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
  {:else}
    <!-- What it's for: one quiet line on Home, folded until you tap it. The safety line stays on every page. -->
    <div class="quiet">
      {#if view === 'home'}
      <details id="carWhat">
        <summary>What's Car mode for? <span aria-hidden="true">▾</span></summary>
        <div class="pitch" id="carPitch">
          <svg viewBox="0 0 112 92" aria-hidden="true" focusable="false">
            <use href="#pal-wink" x="30" y="2" width="52" height="58" />
            <path d="M8 56q0-8 9-9l14-1q3 9 25 9t27-9l12 2q12 2 12 12v8q0 6-6 6H13q-6 0-6-6z" fill="#e5533d" />
            <path d="M8 62h99" stroke="#b83c2a" stroke-width="2.5" /><circle cx="101" cy="56" r="4" fill="#ffe9a8" />
            <g fill="#1f2740"><circle cx="30" cy="75" r="11" /><circle cx="84" cy="75" r="11" /></g><g fill="#fff"><circle cx="30" cy="75" r="4.5" /><circle cx="84" cy="75" r="4.5" /></g>
          </svg>
          <p><b>Out and about?</b> Food, stops and fun near you in one tap. Or say an idea before it slips away.</p>
        </div>
      </details>
      {/if}
      <p class="safe" id="carSafety">Driving? Set it up first, or hand it to a passenger.</p>
    </div>
  {/if}

  {#if view === 'home'}
    <div class="grid" id="carHome">
      {#each [['food', '🍜', 'Food'], ['fun', '🎯', 'Activity'], ['nearby', '🏪', 'Nearby'], ['road', '🛣️', 'Road trip']] as [v, emoji, label] (v)}
        <button type="button" data-car={label} onclick={() => (view = v)}>{@render face(emoji, label)}</button>
      {/each}
    </div>
    <div class="myapps" id="carApps">
      <div class="top"><b>My apps</b><button type="button" class="back" id="carAppsEdit" onclick={() => (view = 'apps')}>✏️ Change</button></div>
      <div class="four">
        {#each apps as a (a.id)}
          {@const href = hrefOf(a)}
          <a {href} target={href.startsWith('https:') ? '_blank' : undefined} rel="noopener noreferrer" data-app={a.name} onclick={() => { hush(); tried.tapped(a.name, href); }}><svg width="42" height="42" aria-hidden="true" focusable="false"><use href={iconOf(a)} /></svg>{a.name}</a>
        {/each}
        {#each { length: SLOTS - apps.length }, n (n)}<button type="button" class="add" aria-label="Add an app" onclick={() => (view = 'apps')}><i aria-hidden="true">➕</i></button>{/each}
      </div>
      {#if missed?.own}<p class="fine" id="carAppMissed" role="status">Didn't open? Check its {hrefOf(missed).startsWith('shortcuts://run-shortcut?') ? 'name' : 'link'} under Change.</p>
      {:else if missed}<p class="fine" id="carAppMissed" role="status">{missed.name} didn't open? <a id="carAppSite" href={missed.site} target="_blank" rel="noopener noreferrer">Use the website</a></p>{/if}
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
    {#if view === 'apps'}
      <CarApps {apps} save={putApps} />
    {:else if list}
      {#key view}<PlaceList kind={view} id="car" />{/key}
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
  button, a, textarea { font: inherit; color: var(--ink); }
  #carOff, .back { min-height: 56px; padding: 8px 20px; border-radius: 999px; font-size: 18px; font-weight: 700; background: var(--card); border: 1px solid var(--card-edge); }
  /* A sunset that stays the same in every theme, so its dark words always read. */
  .pitch { display: grid; grid-template-columns: 96px minmax(0, 1fr); align-items: center; gap: 12px; margin-bottom: 8px; padding: 12px 14px 10px; border-radius: 20px; color: #1f2740; background: linear-gradient(120deg, #ffe7b0, #ffc59a 60%, #ffab94); }
  .pitch svg { display: block; width: 100%; overflow: visible; }
  .pitch p { margin: 0; font-size: 16px; font-weight: 600; line-height: 1.35; }
  .pitch b { display: block; margin-bottom: 2px; font-family: var(--display); font-size: clamp(18px, 5.4vw, 21px); line-height: 1.2; }
  .quiet { color: var(--muted); font-size: 14px; line-height: 1.35; text-align: center; }
  .quiet summary { display: flex; align-items: center; justify-content: center; gap: 6px; min-height: 44px; font-size: 15px; font-weight: 700; cursor: pointer; list-style: none; }
  .quiet summary::-webkit-details-marker { display: none; }
  .quiet summary:focus-visible { outline: 3px solid var(--accent); border-radius: 12px; }
  details[open] summary span { transform: rotate(180deg); }
  .pitch p { text-align: left; }
  .safe { margin: 0; }
  .grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
  .grid > :global(*) { display: grid; place-items: center; align-content: center; gap: 4px; min-height: 112px; padding: 8px; border-radius: 20px; font-size: 22px; font-weight: 800; text-align: center; text-decoration: none; background: var(--card); border: 2px solid var(--card-edge); }
  .grid i { font-style: normal; font-size: 38px; line-height: 1; }
  .grid > :global(:active) { transform: scale(0.97); }
  .grid > .lit { border-color: var(--accent); background: var(--accent); color: var(--accent-ink); }
  dialog :global(.compass p) { min-height: 4.2em; font-size: 18px; }   /* room for its longest line, so the page doesn't grow under the bar */
  .sprite { position: absolute; width: 0; height: 0; overflow: hidden; }
  .myapps { display: grid; gap: 4px; }   /* Talk it out still fits under it at 390 x 664 */
  .myapps .top b { font-size: 18px; }
  .four { display: grid; gap: 8px; grid-template-columns: repeat(4, minmax(0, 1fr)); }
  .four > * { display: grid; justify-items: center; align-content: start; gap: 4px; min-height: 84px; padding: 8px 2px; border-radius: 16px; font-size: 14px; font-weight: 700; line-height: 1.15; text-align: center; text-decoration: none; overflow-wrap: anywhere; background: var(--card); border: 2px solid var(--card-edge); }
  .four .add { align-content: center; border-style: dashed; }
  .four i { font-style: normal; font-size: 24px; }
  #carAppSite { display: grid; place-items: center; min-height: 56px; margin-top: 8px; border-radius: 999px; font-size: 18px; font-weight: 700; background: var(--card); border: 2px solid var(--card-edge); text-decoration: none; }
  .four > :active { transform: scale(0.97); }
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
  .pair { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
  /* Back and Home float at the bottom of every page. */
  .bar { position: sticky; bottom: 0; z-index: 2; margin-top: auto; }
  .bar::before { content: ''; position: absolute; inset: -20px -16px calc(-16px - env(safe-area-inset-bottom, 0px)); z-index: -1; background: linear-gradient(transparent, var(--bg) 20px); pointer-events: none; }
  .bar .back { border-width: 2px; }
  #carHomeBtn { border-color: var(--accent); background: var(--accent); color: var(--accent-ink); }
</style>
