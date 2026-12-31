<script module>
  /* ⭐ The ones you keep are shared by Car mode and Quick Find, and saved in this browser until you remove them.
     A browser that can't save still has them until the page closes. */
  import { readMine } from './lib/car.js';
  const MINE = 'stp-car-mine';
  let unsaved = null;
  const load = () => { try { return unsaved || readMine(localStorage.getItem(MINE)); } catch (e) { return unsaved || readMine(null); } };
  function save(all) {
    try { if (Object.values(all).some((l) => l.length)) localStorage.setItem(MINE, JSON.stringify(all)); else localStorage.removeItem(MINE); unsaved = null; return true; } catch (e) { unsaved = all; return false; }
  }
</script>
<script>
  /* 🗺️ A page of places (AGT-303): your own words, once or kept as a ⭐ button, over big buttons that open Google Maps.
     kind: food, fun or nearby (lib/car.js). id: what every id here starts with, and the data- name on each place. */
  import { LISTS, MINE_MAX, addMine, ownUrl } from './lib/car.js';
  let { kind, id, ask = true } = $props();   /* ask: false when the page already has its own title */
  const list = $derived(LISTS[kind]);
  let all = $state.raw(load()), own = $state(''), say = $state(''), removing = $state(false), find = $state();
  const mine = $derived(all[kind]);
  const hush = () => document.dispatchEvent(new Event('stp:held'));   /* the mic stops when Maps opens */
  function put(next) { all = { ...all, [kind]: next }; return save(all); }
  function keep() {
    const next = addMine(mine, own);
    if (next === mine) { say = mine.length >= MINE_MAX ? `That's ${MINE_MAX}, the most that fit. Remove one first.` : 'You already have that one.'; return; }
    say = put(next) ? '⭐ Added. It stays in this browser until you remove it.' : '⭐ Added for now. This browser can\'t save it.';
    own = '';
  }
  function drop(t) { put(mine.filter((x) => x !== t)); if (!mine.length) removing = false; say = `${t} is gone.`; }
</script>

{#snippet face(emoji, label)}<i aria-hidden="true">{emoji}</i>{label}{/snippet}
{#snippet maps(url, emoji, label)}<a href={url} target="_blank" rel="noopener noreferrer" {...{ ['data-' + id]: label }} onclick={hush}>{@render face(emoji, label)}</a>{/snippet}

<div class="places">
  {#if ask}<p class="say" id="{id}AskList">{list.ask}</p>{/if}
  <form id="{id}Own" onsubmit={(e) => { e.preventDefault(); find?.click(); }}>
    <input id="{id}OwnText" type="text" aria-label={list.ask} placeholder={list.hint} maxlength="60" enterkeyhint="search" autocomplete="off" bind:value={own} oninput={() => (say = '')} />
    {#if own.trim()}
      <div class="pair">
        <a class="find" id="{id}OwnGo" bind:this={find} href={ownUrl(own, list.open)} target="_blank" rel="noopener noreferrer" onclick={hush}>🗺️ Find it</a>
        <button type="button" class="pill" id="{id}OwnKeep" onclick={keep}>⭐ Keep it</button>
      </div>
    {/if}
  </form>
  {#if say}<p class="note" id="{id}ListSay" role="status">{say}</p>{/if}
  <div class="tiles" id="{id}List" data-list={kind}>
    {#each mine as t (t)}
      {#if removing}<button type="button" data-drop={t} aria-label="Remove {t}" onclick={() => drop(t)}>{@render face('✕', t)}</button>{:else}{@render maps(ownUrl(t, list.open), '⭐', t)}{/if}
    {/each}
    {#if !removing}{#each list.tiles as n (n.label)}{@render maps(n.url, n.emoji, n.label)}{/each}{/if}
  </div>
  {#if mine.length}<button type="button" class="pill" id="{id}Edit" onclick={() => { removing = !removing; say = ''; }}>{removing ? '✓ Done' : '✏️ Remove one of mine'}</button>{/if}
</div>

<style>
  .places, form { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; margin: 0; }
  .places { container-type: inline-size; }   /* words shrink to fit Quick Find's narrower card */
  .say { margin: 8px auto 0; font-size: clamp(20px, 8.5cqi, 24px); font-weight: 800; text-align: center; }
  button, a, input { font: inherit; color: var(--ink); }
  input { box-sizing: border-box; width: 100%; min-height: var(--place-tap, 60px); padding: 10px 18px; border-radius: 999px; font-size: clamp(17px, 7cqi, 20px); background: var(--card); border: 2px solid var(--card-edge); }
  .pair, .tiles { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
  .find { display: grid; place-items: center; min-height: var(--place-tap, 56px); border-radius: 999px; font-size: 18px; font-weight: 800; text-decoration: none; background: var(--cta); color: var(--on-cta); }
  .pill { min-height: var(--place-tap, 56px); padding: 8px 20px; border-radius: 999px; font-size: 18px; font-weight: 700; background: var(--card); border: 1px solid var(--card-edge); }
  .note { margin: 0; font-size: 16px; }
  .tiles > * { display: grid; place-items: center; align-content: center; gap: 4px; min-width: 0; min-height: 92px; padding: 8px 4px; border-radius: 20px; font-size: clamp(16px, 7cqi, 20px); font-weight: 800; text-align: center; text-decoration: none; overflow-wrap: anywhere; background: var(--card); border: 2px solid var(--card-edge); }
  .tiles > :last-child:nth-child(odd) { grid-column: 1 / -1; }   /* no empty spot next to the last one */
  .tiles > :active { transform: scale(0.97); }
  i { font-style: normal; font-size: 30px; line-height: 1; }
  @media (prefers-reduced-motion: reduce) { .tiles > :active { transform: none; } }
</style>
