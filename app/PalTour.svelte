<script>
  /* Pal's tours, the engine's look (Package D1, SPEC LOCKED 12/08). State and stops live in lib/tour.svelte.js.
     One spotlight on a real thing on the page, Pal perched on its corner (he hops to the next one), and one card
     with one funny line, Next and Skip, plus the passport: a stamp for every stop you've seen.
     Door 1, Explore while you wait: opened by the cooking screen's Explore link (CookPot.svelte). The page stays
     tappable the whole time: the dim and the ring never catch a tap, only the card does, and the card sits on the
     other half of the screen from the spotlight so it never covers what Pal is pointing at.
     The questions take the screen back: the tour pauses and picks up where it was on the next Explore.
     The prompt lands mid-tour: the card turns into "🍽️ Order up!" with Jump to my prompt (the pill's See my prompt).
     Back closes it like a pouch (back.svelte.js). Escape does too. Reduce Motion: no hop, no fades. */
  import { tick, untrack } from 'svelte';
  import { tour, BELT_PREVIEW, FIRST_STAMP } from './lib/tour.svelte.js';
  import { ui } from './lib/ui.svelte.js';
  import { cook } from './lib/cook.svelte.js';
  import { reduceMotion } from './lib/motion.js';
  import PalIcon from './PalIcon.svelte';

  const PAD = 6;
  let rect = $state(null);
  let topPad = $state(12);   // a card up top sits under the strip when it's stuck to the top, so the lit step stays in sight   // the spotlight: { x, y, w, h } in viewport pixels, or null for a stop with no target
  let nextBtn = $state();
  let lastKey = '';

  const byId = (id) => document.getElementById(id);
  function onScreen(el) {
    if (!el || el.hidden || el.closest('[hidden]') || el.closest('[inert]')) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  }
  function find(stop) {
    for (const s of stop?.sel || []) { const el = document.querySelector(s); if (onScreen(el)) return el; }
    return null;
  }

  /* Door 1 lives inside Explore: it only shows while the page is handed back mid-cook.
     Door 2 (D2): the first-run tutorial's last level walks the real first screen (FirstRun.svelte hands off). */
  const first = $derived(tour.door.startsWith('firstrun'));
  const showing = $derived(tour.active && (first || tour.door === 'explore' && ui.exploring && ui.cookPill));
  const orderUp = $derived(showing && !first && cook.done);
  const last = $derived(tour.at === tour.stops.length - 1);
  const stop = $derived(tour.stop);

  /* Leaving Explore: a plated prompt ends the tour, otherwise (the questions, Back to Pal) it waits for the next Explore. */
  $effect(() => {
    if (!tour.door || tour.door !== 'explore') return;
    if (!ui.exploring) untrack(() => { if (cook.done || !cook.place) tour.end(); else tour.pause(); });
  });
  /* A new run starts fresh. */
  $effect(() => { cook.run; untrack(() => { if (tour.door === 'explore') tour.end(); }); });

  function measure() {
    const tr = byId('trail')?.getBoundingClientRect();
    topPad = tr && tr.height && tr.top <= 4 && tr.bottom > 0 ? Math.round(tr.bottom) + 8 : 12;
    if (!showing || orderUp || !stop) { rect = null; return; }
    const el = find(stop);
    if (!el) { rect = null; return; }
    const r = el.getBoundingClientRect();
    rect = { x: r.left - PAD, y: r.top - PAD, w: r.width + PAD * 2, h: r.height + PAD * 2 };
  }

  /* A new stop: skip it if it isn't on screen (the results belt preview never has a target), bring it into view,
     stamp the passport, and put focus on Next. */
  $effect(() => {
    if (!showing || orderUp || !stop) { lastKey = ''; return; }
    const key = tour.door + ':' + tour.at;
    if (key === lastKey) return;
    untrack(async () => {
      let el = find(tour.stop);
      while (tour.stop && tour.stop.sel.length && !el) {
        if (!tour.next()) return;
        el = find(tour.stop);
      }
      if (!tour.stop) return;
      lastKey = tour.door + ':' + tour.at;
      tour.stamp(tour.stop.key);
      /* Door 2: reaching the last stop finishes the tutorial, passport stamp #1. */
      if (tour.door.startsWith('firstrun') && tour.at === tour.stops.length - 1) tour.stamp(FIRST_STAMP);
      if (el && getComputedStyle(el).position !== 'fixed') {
        const r = el.getBoundingClientRect();
        if (r.top < 70 || r.bottom > innerHeight - 220) el.scrollIntoView({ block: 'center', behavior: reduceMotion ? 'auto' : 'smooth' });
      }
      measure();
      await tick();
      nextBtn?.focus({ preventScroll: true });
    });
  });

  /* Keep the ring on its target while the page scrolls, resizes or reflows. */
  $effect(() => {
    if (!showing) return;
    measure();
    const f = () => measure();
    addEventListener('scroll', f, { passive: true, capture: true });
    addEventListener('resize', f);
    const iv = setInterval(f, 300);
    return () => { removeEventListener('scroll', f, { capture: true }); removeEventListener('resize', f); clearInterval(iv); };
  });
  $effect(() => {
    if (!showing) return;
    const k = (e) => { if (e.key === 'Escape') tour.end(); };
    addEventListener('keydown', k);
    return () => removeEventListener('keydown', k);
  });

  /* The card goes on the other half of the screen from the spotlight. */
  const onTop = $derived(!!rect && rect.y + rect.h / 2 > innerHeight * 0.45);
  const count = $derived(tour.stops.length);
  const stamped = $derived(tour.stops.filter((s) => tour.stamps.includes(s.key)).length);

  function next() { tour.next(); }
  function skip() { tour.end(); }
  function jump() {
    tour.end();
    /* v2.1.152: Order up! shows the moment the prompt is done, but the pill's See my prompt waits for the acts
       to fast-forward (about 2s). A tap in that gap used to leave the pill up; now it waits for the button. */
    const go = (n) => {
      const see = byId('cookSee');
      if (see) { see.click(); return; }
      if (cook.done && byId('cookPill') && n < 50) { setTimeout(() => go(n + 1), 100); return; }
      byId('result')?.scrollIntoView({ block: 'start', behavior: reduceMotion ? 'auto' : 'smooth' });
    };
    go(0);
  }
</script>

{#if showing}
  {#if rect}
    <div class="ring" id="tourRing" class:still={reduceMotion} aria-hidden="true"
      style="left: {rect.x}px; top: {rect.y}px; width: {rect.w}px; height: {rect.h}px"></div>
    {#key tour.at}
      <span class="hop" id="tourPal" class:still={reduceMotion} aria-hidden="true"
        style="left: {Math.min(innerWidth - 46, Math.max(4, rect.x + rect.w - 22))}px; top: {Math.max(4, rect.y - 36)}px"><PalIcon name="pal-peek" size={40} /></span>
    {/key}
  {/if}
  <div class="tourcard" id="tourCard" class:top={onTop} class:still={reduceMotion} role="dialog" aria-label="Pal's tour" aria-modal="false" style={onTop && topPad > 12 ? `top: ${topPad}px` : undefined}>
    {#if orderUp}
      <div class="head">
        <span class="face" aria-hidden="true"><PalIcon name="pal-chef-cheer" size={40} /></span>
        <p class="ttl" id="tourOrderUp" role="status">🍽️ Order up!</p>
      </div>
      <p class="line">Your prompt is plated and still warm. Tour's over, go grab it.</p>
      <div class="acts">
        <button type="button" class="ghost" id="tourKeep" onclick={skip}>Not yet</button>
        <button type="button" class="go" id="tourJump" bind:this={nextBtn} onclick={jump}>Jump to my prompt</button>
      </div>
    {:else if stop}
      <div class="head">
        <span class="face" aria-hidden="true"><PalIcon name={rect ? 'pal-talk' : 'pal-wink'} size={40} /></span>
        <p class="ttl" id="tourStop" data-stop={stop.key}><span aria-hidden="true">{stop.icon}</span> {stop.name}</p>
        <span class="n" id="tourCount">{tour.at + 1} of {count}</span>
      </div>
      <p class="line" id="tourLine" aria-live="polite">{stop.line}</p>
      {#if stop.key === 'belt'}
        <div class="belt" id="tourBelt" aria-label="Results belt preview">
          {#each BELT_PREVIEW as [sym, word]}<span class="tool"><span aria-hidden="true">{sym}</span> {word}</span>{/each}
        </div>
      {/if}
      {#if first}
        {#if last}<p class="pass first" id="tourFirstStamp"><span class="stamp on" aria-hidden="true">🎓</span> 🛂 Passport stamp #1: tutorial done. You're a pro.</p>{/if}
      {:else}
      <div class="pass" id="tourPassport" aria-label="Passport, {stamped} of {count} stamped">
        <span class="plbl" aria-hidden="true">🛂</span>
        {#each tour.stops as s (s.key)}<span class="stamp" class:on={tour.stamps.includes(s.key)} title={s.name} aria-hidden="true">{s.icon}</span>{/each}
      </div>
      {/if}
      <div class="acts">
        <button type="button" class="ghost" id="tourSkip" onclick={skip}>Skip</button>
        <button type="button" class="go" id="tourNext" bind:this={nextBtn} onclick={next}>{!last ? 'Next' : first ? "Let's go" : 'Done'}</button>
      </div>
    {/if}
  </div>
{/if}

<style>
  /* The dim and the ring never take a tap: the page stays usable while Pal talks. */
  .ring { position: fixed; z-index: 63; pointer-events: none; border-radius: 16px; border: 3px solid var(--coral);
    box-shadow: 0 0 0 9999px color-mix(in srgb, var(--ink) 22%, transparent); transition: left 0.3s var(--ease), top 0.3s var(--ease), width 0.3s var(--ease), height 0.3s var(--ease); }
  .hop { position: fixed; z-index: 66; pointer-events: none; width: 40px; height: 40px; animation: hop 0.45s cubic-bezier(.34,1.56,.64,1) both; }
  .tourcard { position: fixed; z-index: 66; left: 12px; right: 12px; max-width: 440px; margin: 0 auto; bottom: calc(84px + env(safe-area-inset-bottom, 0px));
    padding: 12px 14px; border-radius: var(--r-lg); background: var(--card); color: var(--ink); border: 2px solid var(--ink);
    box-shadow: 0 12px 28px -10px color-mix(in srgb, var(--ink) 50%, transparent); animation: cardin 0.22s ease-out both; }
  .tourcard.top { bottom: auto; top: calc(12px + env(safe-area-inset-top, 0px)); }
  .head { display: flex; align-items: center; gap: 8px; }
  .face { width: 40px; height: 40px; flex: none; }
  .ttl { margin: 0; flex: 1; font: 700 var(--fs-md) var(--font-head); }
  .n { font-size: var(--fs-xs); color: var(--muted); white-space: nowrap; }
  .line { margin: 6px 0 8px; font-size: var(--fs-sm); line-height: 1.35; }
  .belt { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 8px; }
  .tool { padding: 4px 9px; border-radius: var(--r-pill); border: 1.5px solid var(--card-edge); font-size: var(--fs-xs); font-weight: 600; white-space: nowrap; }
  .pass { display: flex; align-items: center; gap: 4px; margin-bottom: 8px; }
  .plbl { font-size: 15px; margin-right: 2px; }
  .pass.first { gap: 8px; margin: 0 0 8px; font-size: var(--fs-sm); font-weight: 600; }
  .stamp { width: 26px; height: 26px; display: grid; place-items: center; font-size: 13px; border-radius: 50%; border: 1.5px dashed var(--card-edge); opacity: 0.4; }
  .stamp.on { opacity: 1; border-style: solid; border-color: var(--coral); rotate: -8deg; }
  .acts { display: flex; justify-content: flex-end; gap: 8px; }
  .acts button { min-height: 44px; padding: 8px 18px; border-radius: var(--r-pill); font: 600 15px var(--font-body); }
  .ghost { background: none; border: 1.5px solid var(--card-edge); color: var(--ink); }
  .go { background: var(--coral); border: 0; color: #fff; }
  .still, .still :global(*) { animation: none !important; transition: none !important; }
  @keyframes hop { 0% { transform: translateY(14px) scale(0.6); opacity: 0; } 60% { transform: translateY(-10px); opacity: 1; } 100% { transform: none; } }
  @keyframes cardin { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }
</style>
