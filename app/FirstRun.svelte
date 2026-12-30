<script>
  /* Door 2 of Pal's tours: the first-run tutorial (Package D2, SPEC LOCKED 12/08). State in lib/firstrun.svelte.js,
     the practice run's templates in lib/firstrun.js (Mad Libs birthday surprise, 81 combos, no AI, works with no key).
     Levels, about 45 seconds:
       0 Pal pops out of the title snap: "45 seconds and you're a pro" · Let's go · Skip
       1 Ramble: tap chips, a messy note types itself (Pal reacts to each pick)
       2 Questions: one question, answer it or 🤷 You pick (#95)
       3 Cook: the cooking show in demo mode, the same 4 acts and lines as the real one (lib/show.js), nothing sent
       4 Plate: "🍽️ Order up!", the prompt with your picks glowing, Pal points at Copy prompt
       5 Your turn: the card closes and Pal hops along the real page (tour engine, door 'firstrun') to the real box,
         Jumble lit in the strip, then the orange Write my prompt in the dock. Passport stamp #1 on finish.
     Big and simple mode gets a 3-level version: Pal, Ramble, Plate, then a short landing.
     I've got this sits on top of every level, Skip on the first. Back or Escape counts as Skip.
     The hello card also offers 🕒 Keep my last 3 prompts (AGT-297 slice 9, off to start). Levels 1 to 4 are in FirstRunPlay.svelte.
     Nothing typed or picked is saved; the only flag is "stp-firstrun". Reduce Motion: no pops, no typing, no hops. */
  import { onMount, tick } from 'svelte';
  import { firstRun } from './lib/firstrun.svelte.js';
  import { tour } from './lib/tour.svelte.js';
  import { firstTime } from './lib/firsttime.svelte.js';
  import { ui } from './lib/ui.svelte.js';
  import { reduceMotion } from './lib/motion.js';
  import PalIcon from './PalIcon.svelte';
  import Lazy from './Lazy.svelte';
  import LastSwitch from './LastSwitch.svelte';
  import { playPart } from './lib/firstrunpart.js';

  const SNAP_WAIT = reduceMotion ? 250 : 1100;   /* the title's letter snap plays first, then Pal pops out of it */

  let dlg = $state();
  let level = $state(0);
  let big = $state(false);          // big and simple mode: levels 0, 1, 4 only
  let run = $state(0);              // each opening starts the practice run over
  let handedOff = false;
  let timers = [];
  const later = (f, ms) => { const t = setTimeout(f, ms); timers.push(t); return t; };
  const clear = () => { timers.forEach(clearTimeout); timers = []; };

  const order = $derived(big ? [0, 1, 4] : [0, 1, 2, 3, 4]);
  const step = $derived(order.indexOf(level) + 1);

  function open() {
    clear(); handedOff = false;
    big = !!ui.simple; level = 0; run++;
    if (dlg && !dlg.open) dlg.showModal();
    tick().then(() => dlg?.querySelector('#frGo')?.focus());
  }
  $effect(() => { if (firstRun.open) tick().then(open); });

  onMount(() => {
    if (firstRun.pending) later(() => { if (firstRun.pending && !firstRun.open) firstRun.start(); }, SNAP_WAIT);
    return clear;
  });

  /* Skip, I've got this, Back, Escape: done for good, straight to the words box (AGT-299: no halo after). */
  function skip() { clear(); if (dlg?.open) dlg.close(); firstRun.end('skip'); }
  function onClose() { if (firstRun.open && !handedOff) skip(); }
  function onCancel(e) { e.preventDefault(); skip(); }

  /* Level 5: the card goes, Pal walks the real page. When that walk ends (Done, Skip, Back), it's finished. */
  function yourTurn() {
    clear(); handedOff = true;
    if (dlg?.open) dlg.close();
    firstRun.open = false;
    document.activeElement?.blur?.();
    window.scrollTo({ top: 0, behavior: 'auto' });
    tour.start(big ? 'firstrunBig' : 'firstrun');
  }
  $effect(() => {
    const door = tour.door;   /* read first, so this re-runs when the walk ends */
    if (!handedOff || door) return;
    handedOff = false;
    firstTime.dismiss();   /* the old First time? big button tucks back into its small link */
    firstRun.end('done');
  });
</script>

<dialog class="firstrun" id="firstRun" bind:this={dlg} onclose={onClose} oncancel={onCancel} aria-labelledby="frTitle" class:still={reduceMotion} class:big>
  <div class="frtop">
    <span class="lvl" id="frLevel" aria-label="Level {step} of {order.length}">{#each order as l, i (l)}<i class:on={i < step}></i>{/each}</span>
    <button type="button" class="got" id="frGot" onclick={skip}>I've got this</button>
  </div>

  {#if level === 0}
    <div class="stage hello" id="frHello">
      <span class="pop" aria-hidden="true"><PalIcon name="pal-peek" size={84} /></span>
      <h2 id="frTitle">45 seconds and you're a pro</h2>
      <p class="say">Hi, I'm Pal! I turn your messy thoughts into a prompt any AI gets right. Let's do a pretend one together.</p>
      <LastSwitch id="frLast" />
      <div class="acts">
        <button type="button" class="ghost" id="frSkip" onclick={skip}>Skip</button>
        <button type="button" class="go" id="frGo" onclick={() => { level = 1; }}>Let's go</button>
      </div>
    </div>
  {:else}
    <!-- Levels 1 to 4 load quietly after the page does (AGT-149), so the first load stays small. -->
    {#key run}<Lazy load={playPart} waiting="One moment…" {big} onlevel={(n) => { level = n; }} onturn={yourTurn} />{/key}
  {/if}
</dialog>

<style>
  .firstrun { width: min(440px, calc(100vw - 24px)); max-height: calc(100dvh - 24px); box-sizing: border-box; overflow: auto; padding: 12px 16px 16px;
    border: 2px solid var(--ink); border-radius: var(--r-lg); background: var(--card); color: var(--ink);
    box-shadow: 0 18px 40px -14px color-mix(in srgb, var(--ink) 55%, transparent); }
  .firstrun::backdrop { background: color-mix(in srgb, var(--ink) 35%, transparent); }
  .frtop { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
  .lvl { display: flex; gap: 5px; }
  .lvl i { width: 18px; height: 6px; border-radius: 3px; background: var(--card-edge); }
  .lvl i.on { background: var(--coral); }
  .got { min-height: 44px; padding: 6px 12px; border: 0; background: none; color: var(--muted); font: 600 14px var(--font-body); text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }
  .stage { display: grid; gap: 8px; }
  h2 { margin: 0; font: 700 var(--fs-lg, 20px) var(--font-head); line-height: 1.2; }
  .hello { justify-items: center; text-align: center; padding-top: 4px; }
  .pop { width: 84px; height: 84px; animation: pop 0.55s cubic-bezier(.34,1.56,.64,1) both; }
  .say { margin: 0; font-size: var(--fs-sm, 15px); line-height: 1.4; color: var(--ink); }
  .acts { display: flex; justify-content: flex-end; gap: 8px; margin-top: 4px; }
  .acts button { min-height: 44px; white-space: nowrap; flex: none; padding: 8px 18px; border-radius: var(--r-pill); font: 600 15px var(--font-body); cursor: pointer; }
  .ghost { background: none; border: 1.5px solid var(--card-edge); color: var(--ink); }
  .go { background: var(--coral); border: 0; color: var(--on-coral); }
  .big .say { font-size: 17px; }
  .still, .still :global(*) { animation: none !important; transition: none !important; }
  @keyframes pop { 0% { transform: translateY(30px) scale(0.3) rotate(-12deg); opacity: 0; } 70% { transform: translateY(-6px) scale(1.06); opacity: 1; } 100% { transform: none; } }
</style>
