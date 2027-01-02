<script>
  /* ✏️ Change my apps (AGT-303), a page in Car mode. Four spots on top: tap a filled one to clear it, tap an app below to fill the first
     empty one, so a swap keeps its place. Your own is a link or an iPhone Shortcut's name, and only what ownHref allows is ever saved. */
  import { untrack } from 'svelte';
  import { APPS, SLOTS, iconOf, ownHref, readApps } from './lib/carapps.js';
  let { apps, save } = $props();   /* save(list): false when this browser can't keep it */
  const spread = (list) => Array.from({ length: SLOTS }, (_, i) => list[i] || null);
  let spots = $state.raw(untrack(() => spread(apps))), say = $state('');
  let stars = $state.raw(untrack(() => apps.filter((a) => a.own)));   /* your own stay in the list until you leave, so a wrong tap loses nothing */
  let name = $state(''), what = $state(''), low = $state(false);   /* low: the last tap was Add it, so its answer shows down there */
  const has = (a) => spots.some((s) => s?.id === a.id);
  const FULL = 'All 4 spots are full. Tap one up top to clear it first.';

  function put(next, words) { spots = next; say = save(next.filter(Boolean)) ? words : words + ' This browser can\'t save it, so it lasts until you close the page.'; }
  function spot(i) {
    low = false;
    const a = spots[i];
    if (a) put(spots.with(i, null), `${a.name} is off your row.`); else say = 'Tap an app below to fill this spot.';
  }
  function add(a) {
    const i = spots.indexOf(null);
    if (has(a)) say = `${a.name} is already on your row.`;
    else if (i < 0) say = FULL;
    else { put(spots.with(i, a), `${a.name} is on your row.`); return true; }
  }
  function addOwn(e) {
    e.preventDefault(); low = true;
    if (!name.trim()) { say = 'Give it a name first.'; return; }
    if (!what.trim()) { say = 'Add a link, or the name of a Shortcut.'; return; }
    if (!ownHref(what)) { say = 'That link won\'t work here. Try one that starts with https, or a Shortcut\'s name.'; return; }
    const a = readApps(JSON.stringify([{ name, own: what }]))[0];   /* the same trim a reload gives it */
    if (add(a)) { stars = [...stars.filter((s) => s.id !== a.id), a]; name = what = ''; }
  }
  function first() { low = false; put(spread(readApps(null)), 'The first four are back.'); }
</script>

{#snippet face(a)}<svg width="42" height="42" aria-hidden="true" focusable="false"><use href={iconOf(a)} /></svg><span>{a.name}</span>{/snippet}

<p class="say">My apps</p>
<p class="note">Tap a spot to clear it, then tap an app to fill it.</p>
<div class="spots" id="carSpots">
  {#each spots as a, i (i)}
    <button type="button" class:empty={!a} data-spot={a?.name || ''} aria-label={a ? `Clear ${a.name}` : 'Empty spot'} onclick={() => spot(i)}>{#if a}{@render face(a)}<b aria-hidden="true">✕</b>{:else}<i aria-hidden="true">➕</i>{/if}</button>
  {/each}
</div>
<p class="note told" id="carAppsSay" role="status">{low ? '' : say}</p>
<div class="list" id="carAppList">
  {#each [...APPS, ...stars] as a (a.id)}
    <button type="button" class:on={has(a)} data-add={a.name} onclick={() => { low = false; add(a); }}>{@render face(a)}{#if has(a)}<b><span class="sr">On your row</span><span aria-hidden="true">✓</span></b>{/if}</button>
  {/each}
</div>
<form id="carAppOwn" onsubmit={addOwn}>
  <p class="head">⭐ Add your own</p>
  <label>Name<input id="carAppName" type="text" maxlength="20" autocomplete="off" placeholder="Like Coffee" bind:value={name} /></label>
  <label>Link, or an iPhone Shortcut's name<input id="carAppWhat" type="text" maxlength="300" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="https://... or Open Coffee" bind:value={what} /></label>
  <p class="note">No link? Make a Shortcut with one step, Open App, and type its exact name here.</p>
  <button type="submit" class="pill" id="carAppAdd">⭐ Add it</button>
  <p class="note told" id="carAppOwnSay" role="status">{low ? say : ''}</p>
</form>
<button type="button" class="pill" id="carAppsReset" onclick={() => { first(); document.getElementById('carSpots')?.scrollIntoView({ block: 'center' }); }}>Put back the first four</button>

<style>
  button, input { font: inherit; color: var(--ink); }
  .say { margin: 8px auto 0; font-size: 24px; font-weight: 800; text-align: center; }
  .note { margin: 0; font-size: 16px; }
  .say + .note { text-align: center; }
  .told { min-height: 1.4em; font-weight: 700; text-align: center; }   /* room for a line, so the list doesn't jump */
  .spots { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; }
  .spots button, .list button { position: relative; background: var(--card); border: 2px solid var(--card-edge); font-weight: 700; text-align: center; overflow-wrap: anywhere; }
  .spots button { display: grid; justify-items: center; align-content: start; gap: 4px; min-height: 96px; padding: 10px 2px 8px; border-radius: 16px; font-size: 14px; line-height: 1.15; }
  .spots .empty { align-content: center; border-style: dashed; }
  .spots i { font-style: normal; font-size: 24px; }
  .spots b { position: absolute; top: 2px; right: 6px; font-size: 14px; }
  .list { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
  .list button { display: grid; grid-template-columns: 42px minmax(0, 1fr); align-items: center; gap: 6px; min-height: 68px; padding: 8px 6px; border-radius: 20px; font-size: clamp(15px, 4.4vw, 17px); line-height: 1.2; text-align: left; }
  .list b { position: absolute; top: 2px; right: 10px; font-size: 14px; }
  .list .on { border-color: var(--accent); }
  .list button:active, .spots button:active { transform: scale(0.97); }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  form, label { display: grid; gap: 8px; margin: 0; }
  form { gap: 12px; padding: 14px; border-radius: 20px; border: 2px dashed var(--card-edge); }
  .head { margin: 0; font-size: 20px; font-weight: 800; }
  label { font-size: 16px; font-weight: 700; }
  input { box-sizing: border-box; width: 100%; min-height: 56px; padding: 10px 18px; border-radius: 999px; font-size: 18px; font-weight: 400; background: var(--card); border: 2px solid var(--card-edge); }
  .pill { min-height: 56px; padding: 8px 20px; border-radius: 999px; font-size: 18px; font-weight: 700; background: var(--card); border: 2px solid var(--card-edge); }
  @media (prefers-reduced-motion: reduce) { .list button:active, .spots button:active { transform: none; } }
</style>
