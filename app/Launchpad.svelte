<script>
  /* 🧭 Start Launchpad (#109, SPEC LOCKED 12/10): tapping 🧭 Start opens this straight away, an actual
     starting point with no extra button. Top to bottom: your recents (a 2-wide grid on phones, 4-wide
     on bigger screens), the ⚡ Quick Find row, 🎤 Just talk and 📚 All starters, then First time? with
     👋 Take the tour | 📖 User's guide (Kevin 12/11: that dual button is the refresher), and 🛂 Pal's tour.
     - A recent tile opens that starter or Quick Find fresh, nothing pre-picked.
     - Recents are every guided pick, never free talk (lib/recents.js), so none of your words are stored.
     - First-timers: a tiny Pal who picks a starter for you (EmptyPal), 4 popular starters, and a bigger
       First time? that shrinks after the first recent.
     - Pal deals the tiles out of his paper ball like cards (a fade with Reduce Motion).
     - Long-press a tile: 📌 Pin (up to 4, pins fill the top row; a 5th asks which to swap) or Remove. */
  import { shuffle } from './lib/shuffle.js';
  import { onMount, tick } from 'svelte';
  import { recents } from './lib/recents.svelte.js';
  import { MAX_PINS } from './lib/recents.js';
  import { CATEGORIES } from './lib/starters.js';
  import { findOf } from './lib/finds.js';
  import { tour, EXPLORE_STOPS } from './lib/tour.svelte.js';
  import { reduceMotion } from './lib/motion.js';
  import FindChips from './FindChips.svelte';
  import { undo } from './lib/undo.svelte.js';
  import EmptyPal from './EmptyPal.svelte';
  import PalIcon from './PalIcon.svelte';

  let { onstarter = () => {}, onopenstarter = () => {}, onfind = () => {}, ontalk = () => {}, ontour = () => {}, onguide = () => {}, onpaltour = () => {}, onwalk = () => {}, starterOpen = false } = $props();

  const POPULAR = ['writing', 'plans', 'work', 'scam'].map((id) => CATEGORIES.find((c) => c.id === id)).filter(Boolean);
  const LUCKY = POPULAR.filter((c) => c.id !== 'scam');   /* nobody starts with a scam for fun */
  const newbie = $derived(!recents.list.length);

  /* A recent opens fresh: a starter starts its taps from the top; a Quick Find opens its card. */
  function open(r) {
    if (pressed) { pressed = false; return; }
    const [kind, id] = r.id.split(':');
    if (kind === 'walk') { onwalk(r.id); return; }   /* 🚶 a start tapped in Walk with Pal opens there */
    if (kind === 'find') { if (findOf(id)) onfind(id); return; }
    const cat = CATEGORIES.find((c) => c.id === id);
    if (cat) onopenstarter(cat);
  }

  /* Long-press (or right-click): the tile's menu. */
  let menu = $state(null);      // the recent the menu is for
  let swapping = $state(false); // a 5th pin: pick which pin to swap out
  let timer, pressed = false;
  function down(r) { pressed = false; clearTimeout(timer); timer = setTimeout(() => { pressed = true; openMenu(r); }, 500); }
  function up() { clearTimeout(timer); }
  async function openMenu(r) { menu = r; swapping = false; await tick(); document.getElementById('lpMenuFirst')?.focus(); }
  function pin() {
    if (menu.pin) { recents.pin(menu.id, false); menu = null; return; }
    if (!recents.pin(menu.id, true)) { swapping = true; return; }
    menu = null;
  }
  function swapWith(old) { recents.pin(menu.id, true, old.id); menu = null; swapping = false; }
  function drop() {
    const was = recents.list.filter((r) => r.id === menu.id);
    recents.remove(menu.id); menu = null;
    undo.offer({ kind: 'recent', text: 'Tile tossed. Pal can fetch it.', undo: () => recents.putBack(was) });
  }

  /* Pal deals the tiles: each one flies out of his paper ball to its spot, one after another. */
  let ball = $state(), grid = $state();
  onMount(() => {
    if (reduceMotion || !ball || !grid) return;
    const b = ball.getBoundingClientRect();
    grid.querySelectorAll('.tile').forEach((t, i) => {
      const r = t.getBoundingClientRect();
      t.style.setProperty('--fx', Math.round(b.left + b.width / 2 - (r.left + r.width / 2)) + 'px');
      t.style.setProperty('--fy', Math.round(b.top + b.height / 2 - (r.top + r.height / 2)) + 'px');
      t.style.setProperty('--i', i);
      t.classList.add('deal');
    });
  });
</script>

<div class="lp" id="launchpad">
  <div class="head">
    <span class="ball" class:toss={!reduceMotion} bind:this={ball}><PalIcon name="pal-ball" size={30} /></span>
    <b>{newbie ? 'Pick a starting point' : 'Pick up where you left off'}</b>
  </div>

  {#if !newbie}
    <div class="grid" id="lpRecents" bind:this={grid} role="group" aria-label="Your recent picks. Press and hold one to pin or remove it.">
      {#each recents.tiles as r (r.id)}
        <button type="button" class="tile" animate:shuffle class:pinned={r.pin} data-recent={r.id} onclick={() => open(r)}
                onpointerdown={() => down(r)} onpointerup={up} onpointerleave={up} onpointercancel={up}
                oncontextmenu={(e) => { e.preventDefault(); openMenu(r); }}>
          <span class="em" aria-hidden="true">{r.emoji}</span><span class="lbl">{r.label}</span>{#if r.pin}<i class="pinmark" aria-label="pinned">📌</i>{/if}
        </button>
      {/each}
    </div>
    {#if menu}
      <div class="menu" id="lpMenu" role="dialog" aria-label="{menu.label} options">
        {#if !swapping}
          <button type="button" id="lpMenuFirst" class="mi" data-act="pin" onclick={pin}>{menu.pin ? '📌 Unpin' : '📌 Pin to top'}</button>
          <button type="button" class="mi" id="lpRemove" onclick={drop}>🗑️ Remove</button>
          <button type="button" class="mi quiet" id="lpCancel" onclick={() => (menu = null)}>Cancel</button>
        {:else}
          <p class="note" id="lpSwapNote">You can pin {MAX_PINS}. Swap which one for {menu.emoji} {menu.label}?</p>
          {#each recents.tiles.filter((t) => t.pin) as old, i (old.id)}
            <button type="button" class="mi" id={i ? undefined : 'lpMenuFirst'} data-swap={old.id} onclick={() => swapWith(old)}>{old.emoji} {old.label}</button>
          {/each}
          <button type="button" class="mi quiet" id="lpCancel" onclick={() => { menu = null; swapping = false; }}>Cancel</button>
        {/if}
      </div>
    {/if}
  {:else}
    <EmptyPal id="emptyRecents" pose="pal-wink" line="No recents yet. Pal's memory is squeaky clean." button="🎲 Pick one for me" onpick={() => onopenstarter(LUCKY[Math.floor(Math.random() * LUCKY.length)])} />
    <p class="plbl">Popular starters</p>
    <div class="grid" id="lpPopular" bind:this={grid} role="group" aria-label="Popular starters">
      {#each POPULAR as c (c.id)}
        <button type="button" class="tile" data-starter={c.id} onclick={() => onopenstarter(c)}><span class="em" aria-hidden="true">{c.emoji}</span><span class="lbl">{c.label}</span></button>
      {/each}
    </div>
  {/if}

  <p class="plbl">⚡ Quick Find</p>
  <FindChips id="startFinds" onpick={onfind} />

  <div class="pair">
    <button type="button" class="door" id="lpTalk" onclick={ontalk}><span aria-hidden="true">🎤</span> Just talk</button>
    <button type="button" class="door" id="starterBtn" aria-expanded={starterOpen} onclick={onstarter}><span aria-hidden="true">📚</span> All starters</button>
  </div>

  <!-- 🚶 Walk with Pal (AGT-297): one question per screen, for anyone who would rather be walked through it. -->
  <button type="button" class="door" id="startWalk" onclick={() => onwalk()}><span aria-hidden="true">🙋</span> Guide me<small class="stamps">&nbsp;· one question at a time</small></button>

  <!-- v2.1.160 (Kevin 12/11): First time? is a dual button. Bigger for first-timers, smaller after the first recent. -->
  <div class="first" class:big={newbie} id="lpFirst">
    <p class="plbl" id="startFirstLbl">👋 First time?</p>
    <div class="duo" id="startDuo" role="group" aria-labelledby="startFirstLbl">
      <button type="button" class="door half" id="startTour" onclick={ontour}><span aria-hidden="true">👋</span> Take the tour</button>
      <button type="button" class="door half" id="startGuide" onclick={onguide}><span aria-hidden="true">📖</span> User's guide</button>
    </div>
  </div>
  <!-- D3: Pal's tour (Door 1) from here too, before, during or after a cook; stamps carry over. -->
  <button type="button" class="paltour" id="startPalTour" onclick={onpaltour}><span aria-hidden="true">🛂</span> Take Pal's tour{#if !tour.exploreDone}<small class="stamps" id="startPalStamps"> · {tour.exploreStamped}/{EXPLORE_STOPS.length}</small>{/if}</button>
</div>

<style>
  .lp { display: grid; gap: 10px; min-width: 0; }
  .head { display: flex; align-items: center; gap: 8px; }
  .head b { font-family: var(--display); font-size: 18px; }
  .ball { display: inline-grid; }
  .toss { animation: toss var(--dur-reveal) var(--ease); }
  @keyframes toss { 0% { transform: scale(0.6) rotate(-30deg); } 60% { transform: scale(1.15) rotate(10deg); } 100% { transform: none; } }
  /* 2 wide on phones (2x4), 4 wide on bigger screens. */
  .grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
  @media (min-width: 560px) { .grid { grid-template-columns: repeat(4, minmax(0, 1fr)); } }
  .tile {
    position: relative; display: grid; justify-items: start; align-content: center; gap: 2px; min-height: 64px; min-width: 0;
    padding: 8px 10px; border-radius: 14px; text-align: left; font-size: 14px; font-weight: 700; line-height: 1.2;
    color: var(--ink); background: var(--accent-soft); border: 1.5px solid transparent;
    -webkit-touch-callout: none; user-select: none; -webkit-user-select: none;
  }
  .tile .em { font-size: 22px; line-height: 1; }
  .tile .lbl { max-width: 100%; overflow-wrap: anywhere; }
  .tile.pinned { border-color: var(--coral, var(--accent)); }
  .pinmark { position: absolute; top: 4px; right: 6px; font-style: normal; font-size: 13px; }
  .tile:active { transform: scale(0.97); }
  /* Dealt like cards: from Pal's ball to the spot, one after another. */
  .tile.deal { animation: deal var(--dur-reveal) var(--ease) both; animation-delay: calc(var(--i, 0) * 55ms); }
  @keyframes deal { from { opacity: 0; transform: translate(var(--fx, 0), var(--fy, 0)) rotate(-18deg) scale(0.3); } to { opacity: 1; transform: none; } }
  @media (prefers-reduced-motion: reduce) {
    .tile.deal, .toss { animation: fade 0.2s ease both; animation-delay: 0s; }
    @keyframes fade { from { opacity: 0; } to { opacity: 1; } }
    .tile:active { transform: none; }
  }
  .menu { display: grid; gap: 6px; padding: 10px; border-radius: 14px; background: var(--bg); border: 1px solid var(--line); }
  .mi { min-height: 44px; padding: 6px 14px; border-radius: 999px; text-align: left; font-size: 15px; font-weight: 600; color: var(--ink); background: var(--surface); border: 1px solid var(--line); }
  .mi.quiet { background: none; border-color: transparent; color: var(--muted); }
  .note { margin: 0; font-size: 14px; color: var(--muted); }
  .plbl { margin: 0; font-size: 14px; font-weight: 600; color: var(--muted); }
  .pair { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
  .door { min-height: 44px; padding: 8px 12px; border-radius: 999px; font-size: 15px; font-weight: 600; text-align: center; color: var(--ink); background: var(--accent-soft); border: 1px solid transparent; line-height: 1.2; }
  .door:active { transform: scale(0.97); }
  .first { display: grid; gap: 6px; }
  .first.big { padding: 12px; border-radius: 16px; background: var(--accent-soft); }
  .first.big .door { min-height: 56px; font-size: 17px; background: var(--surface); }
  .duo { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
  @media (max-width: 359px) { .half, .pair .door { font-size: 14px; padding: 6px 4px; } }
  .paltour { justify-self: start; min-height: 44px; padding: 4px 2px; border: none; background: none; box-shadow: none; color: var(--muted); font-size: 14px; font-weight: 600; }
  .stamps { font-weight: 500; color: var(--muted); }
</style>
