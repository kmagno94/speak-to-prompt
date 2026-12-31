<script>
  /* 🚗 Car mode (AGT-303): five big buttons, nothing to read or type. A dialog, so whatever path you were in waits
     underneath, untouched, and Back closes it. Location is asked only after a Road trip pick (road.svelte.js). */
  import { car } from './lib/car.svelte.js';
  import { FOOD_LINK, FUN_LINK, NEARBY, NEEDS, addNote, roadLink } from './lib/car.js';
  import { DIRECTIONS } from './lib/road.js';
  import { here } from './lib/road.svelte.js';
  import { hasSpeech } from './lib/voice.js';
  import MicButton from './MicButton.svelte';
  let dlg = $state(), view = $state('home'), need = $state(''), way = $state(''), note = $state('');
  let base = '';
  const box = () => document.getElementById('thoughts');
  const hush = () => document.dispatchEvent(new Event('stp:held'));   /* the mic stops when Maps opens */
  const go = $derived(need ? roadLink(need, here.spot, here.bearing, way) : null);
  const waiting = $derived(here.on && here.state === 'wait');
  const asking = $derived(here.on && here.state === 'ask' && !way);

  $effect(() => { if (dlg && car.on && !dlg.open) { base = box()?.value || ''; note = ''; dlg.showModal(); } });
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
    return () => { off = true; document.removeEventListener('visibilitychange', awake); lock?.release(); };
  });

  function unpick() { if (need) here.reset(); need = ''; way = ''; }   /* only a reading this screen started */
  function pick(n) { need = n; way = ''; here.start(); }
  function back() { if (need) unpick(); else view = 'home'; }
  /* Every word lands in the normal box as you talk, so nothing is lost if Safari reloads the page. */
  function heard() {
    const b = box(), text = note.trim() ? addNote(base, note) : base;
    if (!b || b.value === text) return;
    b.value = text;
    b.dispatchEvent(new Event('input', { bubbles: true }));
  }
  function closed() { hush(); unpick(); view = 'home'; car.exit(); if (note.trim()) box()?.dispatchEvent(new Event('input', { bubbles: true })); }
</script>

{#snippet face(emoji, label)}<i aria-hidden="true">{emoji}</i>{label}{/snippet}
{#snippet maps(url, emoji, label)}<a href={url} target="_blank" rel="noopener noreferrer" data-car={label} onclick={hush}>{@render face(emoji, label)}</a>{/snippet}

<dialog id="carMode" bind:this={dlg} aria-labelledby="carTitle" onclose={closed}>
  <div class="top">
    <h2 id="carTitle">🚗 Car mode</h2>
    <button type="button" id="carOff" onclick={() => dlg.close()}>Turn off</button>
  </div>
  <p class="safe" id="carSafety">Driving? Set this up before you go, or hand it to a passenger.</p>

  {#if view === 'home'}
    <div class="grid" id="carHome">
      {@render maps(FOOD_LINK, '🍜', 'Food')}
      {@render maps(FUN_LINK, '🎯', 'Activity')}
      <button type="button" data-car="Nearby" onclick={() => (view = 'nearby')}>{@render face('🏪', 'Nearby')}</button>
      <button type="button" data-car="Road trip" onclick={() => (view = 'road')}>{@render face('🛣️', 'Road trip')}</button>
    </div>
    <div class="talk">
      <MicButton target="carNote" name="carMic" />
      <p class="fine">{hasSpeech ? 'Tap again to stop. Your voice goes to your browser\'s speech service. No audio is saved.' : 'No mic on this browser. Tap the box, then the 🎤 on your keyboard.'}</p>
      <textarea id="carNote" aria-label="Your voice note" rows="2" placeholder="Your note shows up here" bind:value={note} oninput={heard}></textarea>
      {#if note.trim()}
        <p class="fine" id="carKept" role="status">📝 It's in your words box. Turn it into a prompt when you're parked.</p>
        <button type="button" class="back" id="carNew" onclick={() => { hush(); heard(); setTimeout(() => location.reload(), 400); }}>🔄 New note</button>
      {/if}
    </div>
  {:else}
    {#if view === 'nearby'}
      <div class="grid" id="carNearby">{#each NEARBY as n (n.label)}{@render maps(n.url, n.emoji, n.label)}{/each}</div>
    {:else if !need}
      <div class="grid" id="carNeeds">
        {#each NEEDS as n (n)}<button type="button" data-need={n} onclick={() => pick(n)}>{@render face(n.split(' ')[0], n.split(' ').slice(1).join(' '))}</button>{/each}
      </div>
      <p class="fine">Your phone may ask for your location next. It's used once to look ahead of you, and never saved.</p>
    {:else}
      <p class="say" id="carSay" role="status">{waiting ? 'Checking which way you\'re going...' : asking ? 'Which way are you heading?' : go.ahead ? `Looking ahead, going ${go.direction.toLowerCase()}` : 'No location, so this looks all around you.'}</p>
      {#if asking}
        <div class="grid" id="carWays">{#each DIRECTIONS as d (d)}<button type="button" data-way={d} onclick={() => (way = d)}>{d}</button>{/each}</div>
      {:else}
        <a class="go" class:quiet={waiting} id="carGo" href={go.url} target="_blank" rel="noopener noreferrer">🗺️ {go.label}</a>
      {/if}
      {#if go.ahead}
        <a class="go quiet" id="carFar" href={go.far} target="_blank" rel="noopener noreferrer">🔭 Look farther ahead</a>
        <p class="fine">Check it's still ahead of you before you go.</p>
      {/if}
    {/if}
    <button type="button" class="back" id="carBack" onclick={back}>← Back</button>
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
  .safe { margin: 0; padding: 10px 14px; border-radius: 12px; font-size: 16px; font-weight: 700; background: var(--tip-note); color: var(--note-ink); }
  .grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
  .grid > :global(*) { display: grid; place-items: center; align-content: center; gap: 4px; min-height: 112px; padding: 8px; border-radius: 20px; font-size: 22px; font-weight: 800; text-align: center; text-decoration: none; background: var(--card); border: 2px solid var(--card-edge); }
  .grid i { font-style: normal; font-size: 38px; line-height: 1; }
  .grid > :global(:active) { transform: scale(0.97); }
  .talk { display: grid; gap: 10px; }
  .talk :global(.mic) { width: 100%; min-height: 88px; justify-content: center; font-size: 26px; }
  .talk :global(.micnote:not(.warn)) { display: none; }   /* its line points at a Stop pill that sits behind this screen */
  .talk :global(.kbbtn) { min-height: 56px; }
  textarea { box-sizing: border-box; width: 100%; padding: 12px; border-radius: 16px; font-size: 20px; line-height: 1.4; background: var(--card); border: 1px solid var(--card-edge); resize: none; }
  .say { margin: 8px auto 0; font-size: 24px; font-weight: 800; text-align: center; }
  .go { display: grid; place-items: center; min-height: 104px; padding: 8px 16px; border-radius: 24px; font-size: 26px; font-weight: 800; text-align: center; text-decoration: none; background: var(--cta); color: var(--on-cta); }
  .go.quiet { min-height: 72px; font-size: 20px; background: var(--card); color: var(--ink); border: 2px solid var(--card-edge); }
  .fine { margin: 0; font-size: 16px; }
  dialog > .back { margin-top: auto; }
</style>
