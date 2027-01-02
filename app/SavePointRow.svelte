<script>
  /* 💾 Save points on the first screen (AGT-125, SPEC LOCKED 01/02), right above the words box. Nothing until there is one.
     - None on: Pick up where you left off, the two used last, and See all.
     - One on: "Moving day is on", with ✕ to turn it off.
     - Under that, one line at a time about a quiet one: it went (Undo), or it's about to (Keep it, Let it go).
     The 14 days start only once this is really on screen (points.look), so nobody loses one they were never told about. */
  import { points } from './lib/savepoints.svelte.js';
  import { quietDays, quiet, GRACE_DAYS } from './lib/savepoints.js';
  import { ui } from './lib/ui.svelte.js';
  import { walk } from './lib/walk.svelte.js';
  import { duel } from './lib/duel.svelte.js';
  import { car } from './lib/car.svelte.js';
  import { letGo } from './lib/letgo.js';
  import SaveIcon from './SaveIcon.svelte';

  let box = $state(), inView = $state(false);
  const here = $derived(!walk.on && !duel.on && !car.on && !ui.simple);
  const due = $derived(points.waking.map((id) => points.get(id)).filter((p) => p && p.id !== points.on));
  const one = $derived(due.length === 1 ? due[0] : null);
  const gone = $derived(points.left);
  const days = (n) => n + (n === 1 ? ' day' : ' days');
  $effect(() => {
    if (!box || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver((l) => { inView = l[l.length - 1].isIntersecting; }, { threshold: 0.5 });
    io.observe(box);
    return () => io.disconnect();
  });
  let awake = $state(typeof document === 'undefined' || !document.hidden);
  $effect(() => {
    const f = () => { awake = !document.hidden; };
    document.addEventListener('visibilitychange', f);
    return () => document.removeEventListener('visibilitychange', f);
  });
  $effect(() => { if (inView && here && awake) points.look(); });
</script>

{#if points.list.length || gone.length}
  <div class="pts" id="pointRow" bind:this={box}>
    {#if points.active}
      <div class="on" id="pointOn">
        <button type="button" class="who" aria-haspopup="dialog" onclick={() => points.show(points.active.id)}><SaveIcon id={points.active.icon} size={40} /><span><b>{points.active.title} is on</b><small>Pal updates it as you go</small></span></button>
        <button type="button" class="x" id="pointOff" aria-label={'Turn off ' + points.active.title} onclick={() => points.turnOff()}>✕</button>
      </div>
    {:else if points.list.length}
      <div class="head"><b id="pointHead">Pick up where you left off</b><button type="button" class="all" id="pointAll" aria-haspopup="dialog" onclick={() => points.show('', 'all')}><span>See all {points.list.length}</span></button></div>
      <div class="two" role="group" aria-labelledby="pointHead">
        {#each points.sorted.slice(0, 2) as p (p.id)}
          <button type="button" class="pt" data-point={p.id} aria-haspopup="dialog" onclick={() => points.show(p.id)}><SaveIcon id={p.icon} size={34} /><span>{p.title}</span></button>
        {/each}
      </div>
    {/if}
    {#if gone.length}
      <div class="note" id="pointGone" role="status">
        <div class="nt"><SaveIcon id={gone[0].icon} size={42} /><p><b>{gone.length === 1 ? gone[0].title + ' is gone' : gone.length + ' save points are gone'}</b><small>{gone.length === 1 ? 'Nobody used it for ' + days(quietDays(gone[0])) + '.' : 'They went quiet and ran out of time.'}</small></p></div>
        <div class="acts"><button type="button" class="go" id="pointBack" onclick={() => points.bringBack()}>Undo</button><button type="button" class="link" id="pointGoneOk" onclick={() => (points.left = [])}>OK</button></div>
      </div>
    {:else if one}
      <div class="note" id="pointQuiet" role="status">
        <div class="nt"><SaveIcon id={one.icon} size={42} /><p><b>Still need {one.title}?</b><small>Quiet for {days(quietDays(one))}. Goes away in {quiet(one).left || GRACE_DAYS}.</small></p></div>
        <div class="acts"><button type="button" class="go" id="pointKeep" onclick={() => points.keep(one.id)}>Keep it</button><button type="button" class="link" id="pointLetGo" onclick={() => letGo(one.id)}>Let it go</button></div>
      </div>
    {:else if due.length}
      <div class="note" id="pointQuiet" role="status">
        <div class="nt"><SaveIcon id="save" size={42} /><p><b>{due.length} save points have gone quiet</b><small>Keep the ones you still need.</small></p></div>
        <div class="acts"><button type="button" class="go" id="pointQuietAll" aria-haspopup="dialog" onclick={() => points.show('', 'all')}>See all</button></div>
      </div>
    {/if}
  </div>
{/if}

<style>
  .pts { display: grid; grid-template-columns: minmax(0, 1fr); gap: 10px; margin: 2px 0 4px; }
  .head { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin: -4px 0; font-size: 15px; }
  .all { min-height: 44px; padding: 0; border: 0; background: transparent; color: var(--ink); flex: none; }
  .all span { display: block; padding: 5px 13px; border-radius: 999px; border: 1.5px solid var(--card-edge); background: var(--chip-bg); font-size: 14px; font-weight: 800; white-space: nowrap; }
  .two { display: flex; gap: 8px; margin-top: -4px; }
  .pt { flex: 1 1 0; min-width: 0; display: flex; align-items: center; gap: 7px; min-height: 50px; padding: 0 10px 0 6px; border-radius: 16px; background: var(--card); border: 2px solid var(--card-edge); color: var(--ink); font-size: 15px; font-weight: 800; text-align: left; }
  .pt span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .on { display: flex; align-items: center; gap: 4px; min-height: 58px; padding: 0 6px 0 0; border-radius: 18px; background: var(--chip-bg); border: 2px solid var(--ink); }
  .who { flex: 1; min-width: 0; min-height: 54px; display: flex; align-items: center; gap: 10px; padding: 4px 4px 4px 8px; border: 0; background: transparent; color: var(--ink); text-align: left; }
  .who span { min-width: 0; line-height: 1.25; }
  b { font-weight: 800; }
  .who b { display: block; font-size: 16px; overflow-wrap: anywhere; }
  small { display: block; font-size: 14px; font-weight: 600; color: var(--muted); }
  .x { flex: none; width: 44px; height: 44px; min-height: 44px; padding: 0; border: 0; border-radius: 999px; background: transparent; color: var(--ink); font-weight: 800; }
  /* The cream note is cream in every theme, so its words stay dark. */
  .note { padding: 10px 12px; border-radius: 18px; background: var(--note); border: 2px solid var(--note-edge); color: var(--note-ink); }
  .nt { display: flex; align-items: center; gap: 10px; }
  .nt p { margin: 0; min-width: 0; font-size: 16px; line-height: 1.3; overflow-wrap: anywhere; }
  .nt small { color: var(--note-muted); }
  .acts { display: flex; gap: 6px; margin-top: 8px; }
  .go, .link { min-height: 44px; padding: 0 16px; border-radius: 999px; font-size: 15px; font-weight: 800; }
  .go { border: 0; background: #1F2A44; color: #FFFFFF; }
  .link { border: 0; background: transparent; color: var(--note-ink); text-decoration: underline; }
  button:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; }
</style>
