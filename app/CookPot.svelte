<script>
  /* The cooking screen (Crumple Pal FIX 12/08, mockup 12): one shared screen for regular AND big and simple
     mode. While a prompt cooks it shows only Chef Pal beside the pot (pal.js perches the sprite here; his notes
     float up one at a time), "Simmering your prompt", the timer small and muted, and one quiet link: Explore
     the app while you wait. "💥 Boiled over!" and "🍽️ Plated!" take the title at those moments. The old ring,
     "Almost there", the rotating chef lines, the steps, the ingredient chips, Run stats, the tip card, the footer
     and Exit big mode are not on it: it covers the page.
     Explore hides it and shows the page as normal while the prompt keeps cooking; a sticky pill at the bottom
     keeps the cooking in view (Back to Pal), and turns coral with a cheering Chef Pal and See my prompt once
     it's ready. Never tapped: Plated! for a beat, then straight to the result.
     The questions (12/08): once Build my prompt is tapped the screen stays up until the prompt is plated. When
     Read has questions, Chef Pal and the pot shrink to the top with "Quick question!" and the question card
     (#qa, app.css html.cooking-asking) sits in the window under them; answering goes straight back to the pot.
     The Big Crumple (mockup 08, 12/08 for both modes): a fresh build opens on "Scrunch!" (your words squish into a
     paper ball) and "Into the pot!" (Chef Pal tosses it along a dotted arc), then the simmer. Plated! puts the title
     on top in coral over the lifted cloche and the folded note. Questions look like mockup 09 step 3 in both modes:
     Pal with a "Quick question!" bubble, the question big, full-width answers (regular mode keeps its goal line,
     Skip all and answer box under them). Big mode shows its three dots on this screen too.
     Classic (cameo) and Reduce Motion skip the Scrunch and toss.
     The cooking logic (lib/cook.svelte.js, app.js) is unchanged; this only decides what shows.
     Reduce Motion: no notes, no steam, the pill swaps instantly.
     Package E1, the cooking show (SPEC LOCKED 12/08, crumple retimed by Kevin's Test lab 12/09): the crumple
     takes 2s (0 to 0.7s the sheet crushes into a ball in quick jerks like real paper, creases and all, 0.7 to
     1.5s Pal lobs it, 1.5 to 2s plop, splash, lid wobble; Reduce Motion gets a fade). Then 4 acts that follow the real steps (cook.step): 1 Into the pot (Read: "Pal spotted: ..."
     tiles, and the questions), 2 Fish out the junk (Clean: "Tossed N ums"), 3 Steam rises (Write: Role, Task,
     Context, Format), 4 Taste test (Polish + Check: chef's kiss, "Order up!"). The line under the clock is just
     what's happening ("Into the pot · Pal spotted: ..."), no Act word or number (Test lab 12/09). Each act shows at least 1.4s
     while cooking; a prompt done early fast-forwards the acts left at 0.5s each (a done prompt also speeds
     up the crumple), so the show never holds it. Past a minute Pal rotates one-line tips with the ⚡ Quick
     version chip. Tap the pot and Pal stirs. Plated! shows the 📋 recipe line (RecipeCard.svelte keeps it
     under the prompt with 🔧 Under the hood). The spotted words only show here, never saved or sent.
     E2, the sous-chef act (SPEC LOCKED 12/10, dev tools only, #53): with a shortcut writer picked, Acts 1 and 2 run
     as usual, then Act 3 is the sous-chef act: Pal holds an order ticket ("Sending this one to STP Flash Backup"),
     the pot goes on low and the strip stays on Cooking; the dock shows 🛠️ Run STP Flash Backup, then 📥 Paste result
     (NextDock.svelte). The pasted prompt finishes Acts 3 and 4 with Order up!. When a write boils over, dev tools add
     🧯 Rescue with shortcut, which hands the same note to the shortcut and jumps into the sous-chef act.
     Dev tools off (and live) never see any of it. */
  import { onMount, tick, untrack } from 'svelte';
  import { cook } from './lib/cook.svelte.js';
  import { ui } from './lib/ui.svelte.js';
  import { ms } from './lib/motion.js';
  import { mascotFull } from './lib/sprite.js';
  import PalIcon from './PalIcon.svelte';
  import { tour } from './lib/tour.svelte.js';
  import { core } from './lib/core.svelte.js';
  import { actFor, ACT_MIN_MS, ACT_FAST_MS, ACT_NAMES, spotted, fillerCount, spottedLine, tossedLine, tipAt, secsOf, recipeLine } from './lib/show.js';

  const PLATED_MS = 1600;   /* pal.js holds the cheering chef for 1.5s */
  const SCRUNCH_MS = 700, TOSS_MS = 800, PLOP_MS = 500;   /* the 2s crumple (Test lab 12/09: a quick, real scrunch, then into the pot) */
  let full = $state(mascotFull());
  let live = $state(false);      // a tracker is cooking on screen, or the questions are up mid-build
  let asking = $state(false);    // the questions between Read and Write, shown in the cooking window
  let ended = $state(-1);        // the run whose cooking screen is over (Plated! played, or See my prompt)
  let moment = $state('');       // 'boil' for a few seconds after a model hands off
  let intro = $state('');        // 'scrunch' | 'toss' | 'plop' while the 3s crumple plays, then ''
  let act = $state(1);           // the cooking show act on screen (1 to 4, 5 = plated); catches up to the real step
  let actAt = 0;                 // when the act on screen started
  let spot = $state([]);         // Act 1: names, numbers, dates from the box (on screen only)
  let ums = $state(0);           // Act 2: filler count
  let stir = $state(false);      // tap the pot and Pal stirs
  let quickOk = $state(false);   // the ⚡ Quick version chip is on the page to forward a tap to
  let seenSwitch = 0, tm = 0, plateT = 0, stirT = 0, introT = [];

  const byId = (id) => document.getElementById(id);
  const visible = (el) => !!el && !el.hidden && !el.closest('[hidden]');
  function look() {
    const track = byId(cook.place === 'build' ? 'buildTrack' : 'resultTrack'), qaUp = visible(byId('qa'));
    asking = !!cook.place && cook.asking && qaUp;
    live = !!cook.place && ((visible(track) && !qaUp) || asking);
    quickOk = !!(byId('quickChip') || byId('quickSwitch'));
  }
  /* The show catches up to the real step one act at a time: 1.4s each while cooking, 0.5s each once the prompt
     is done. Timed on performance.now(), never the wall clock: a phone clock that jumps back or stands still
     (time sync, a frozen test clock) used to stall the acts and leave the screen over a finished prompt. Exploring skips the show: the pill says Plated! as soon as it's done. */
  function advance() {
    if (!cook.place || intro) return;
    const target = actFor(cook.step, cook.done);
    if (cook.done && ui.exploring) { act = 5; return; }
    if (act < target && performance.now() - actAt >= (cook.done ? ACT_FAST_MS : ACT_MIN_MS)) { act++; actAt = performance.now(); }
  }
  function readBox() { const t = byId('thoughts')?.value || ''; spot = spotted(t); ums = fillerCount(t); }
  onMount(() => {
    const f = () => { full = mascotFull(); };
    addEventListener('jp:theme', f);
    /* The tracker and the questions show and hide by the hidden attribute: follow them in the same tick. */
    const mo = new MutationObserver(look);
    mo.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['hidden'] });
    const iv = setInterval(look, 500), sv = setInterval(advance, 100);
    look();
    return () => { removeEventListener('jp:theme', f); mo.disconnect(); clearInterval(iv); clearInterval(sv); clearTimeout(tm); clearTimeout(plateT); clearTimeout(stirT); introT.forEach(clearTimeout); };
  });
  $effect(() => { cook.place; cook.run; cook.asking; look(); });
  /* D3 (SPEC LOCKED 12/10): the questions no longer take the screen back while you explore. Mid-tour they show
     in Pal's tour card (PalTour.svelte); with no tour the pill turns into "🙋 Pal has a question · Answer". */

  /* A new run: back on the cooking screen. D3: the write that follows the questions keeps you exploring (and the
     tour going) if you answered from the tour card or the page; a fresh build always starts on the cooking screen
     and ends a Door 1 tour (stamps stay). */
  $effect(() => {
    cook.run;
    untrack(() => {
      const keep = ui.exploring && cook.place === 'result';
      seenSwitch = cook.switches; moment = ''; clearTimeout(plateT);
      if (!keep) { ui.exploring = false; if (tour.door === 'explore') tour.end(); }
      newActs(); startIntro();
    });
  });
  /* A fresh build starts on Act 1; writing (after the questions, or a Rework round) picks up at Act 2 or later. */
  function newActs() {
    if (cook.place === 'build') { act = 1; readBox(); }
    else if (act === 1) { if (!spot.length && !ums) readBox(); return; }   /* no questions: Act 1 finishes, then straight into Act 2 */
    else { if (act < 1 || act > 4) act = 2; if (!spot.length && !ums) readBox(); }
    actAt = performance.now();
  }
  /* A fresh build (Read starts) plays Scrunch! then Into the pot!. Writing after the questions, a Rework round
     or Reduce Motion goes straight to the simmer. */
  function startIntro() {
    if (cook.place === 'result' && intro) return;   /* a quick Read hands straight to Write: let the toss finish */
    introT.forEach(clearTimeout); introT = [];
    if (cook.place !== 'build' || !full || !ms(1)) { intro = ''; return; }
    intro = 'scrunch';
    introT.push(setTimeout(() => (intro = 'toss'), SCRUNCH_MS));
    introT.push(setTimeout(() => (intro = 'plop'), SCRUNCH_MS + TOSS_MS));
    introT.push(setTimeout(() => { intro = ''; actAt = performance.now(); }, SCRUNCH_MS + TOSS_MS + PLOP_MS));
  }
  /* Done during the crumple: it speeds through what's left (toss 0.5s, plop 0.3s) so it never holds the prompt. */
  $effect(() => {
    if (!cook.done || !intro) return;
    untrack(() => {
      introT.forEach(clearTimeout); introT = [];
      if (intro === 'scrunch') { intro = 'toss'; introT.push(setTimeout(() => (intro = 'plop'), 500)); introT.push(setTimeout(() => { intro = ''; actAt = 0; }, 800)); }
      else if (intro === 'toss') { introT.push(setTimeout(() => (intro = 'plop'), 300)); introT.push(setTimeout(() => { intro = ''; actAt = 0; }, 600)); }
      else introT.push(setTimeout(() => { intro = ''; actAt = 0; }, 300));
    });
  });
  $effect(() => {
    if (cook.switches > seenSwitch) { seenSwitch = cook.switches; moment = 'boil'; clearTimeout(tm); tm = setTimeout(() => (moment = ''), 3600); }
  });

  const going = $derived(live && ended !== cook.run);
  const screen = $derived(going && !ui.exploring);
  const pill = $derived(going && ui.exploring);
  const ready = $derived(cook.done && act >= 5);
  const secs = $derived(secsOf(cook.el));
  const tipOn = $derived(secs >= 60 && !cook.done);
  /* E2: the write went to the shortcut, so Act 3 is the sous-chef act until its prompt is pasted. */
  const sous = $derived(!!cook.sous && !cook.done && act === 3);
  const sousLine = $derived(!cook.sous ? '' : cook.sous.note ? cook.sous.title : cook.sous.sent ? 'Back from the shortcut? Tap 📥 Paste result and Pal plates it' : 'Tap 🛠️ Run ' + cook.sous.name + ' and come back here');
  const actLine = $derived(sous ? sousLine : act === 1 ? spottedLine(spot) : act === 2 ? tossedLine(ums) : act === 3 ? 'Role, Task, Context, Format take shape' : 'Pal sips... chef\'s kiss 🤌 Order up!');
  /* E2: 🧯 Rescue with shortcut, dev tools only, once a write has boiled over (a model handed off). */
  const rescue = $derived(__DEV_OK__ && core.dev && cook.switches > 0 && cook.place === 'result' && !cook.done && !cook.sous);
  function rescueIt() { window.dispatchEvent(new CustomEvent('stp-act', { detail: { act: 'screscue', where: 'result' } })); }
  function stirPot() { stir = false; clearTimeout(stirT); requestAnimationFrame(() => { stir = true; stirT = setTimeout(() => (stir = false), 900); }); }
  /* ⚡ Quick version stays on the cooking screen from Build to Ready (#51, SPEC LOCKED 11/08), not only past a
     minute: during Read it forwards to Switch to Quick (skip the questions), during Write to the quick model.
     The screen covers both of those, so without this a Normal build had no way to go quick for the first minute. */
  /* B3 (shapeshifting dock): the ⚡ Quick version button moved off the screen into the dock (NextDock.svelte,
     #cookQuick), which rides above the cooking screen in the same spot as Write my prompt. */
  $effect(() => { ui.cookQuick = quickOk; });
  $effect(() => { ui.cookPill = pill; return () => { ui.cookPill = false; }; });
  $effect(() => { if (!ui.exploring) untrack(() => { ui.backCook = false; }); });
  /* C2 trail (TrailStrip.svelte): where the show is, so the strip at the top lights Questions during the crumple, Act 1
     and the questions, and counts Acts 2 to 4 on Cooking. Numbers and flags only. */
  $effect(() => { ui.trail = { going, act, intro: !!intro, asking, ready }; });
  $effect(() => () => { ui.trail = null; });

  /* Ready while watching: Plated! for a beat, then the result. */
  $effect(() => {
    if (!(screen && ready) || intro) return;   /* the toss lands first */
    const run = cook.run;
    plateT = setTimeout(() => { land('auto'); ended = run; toResult(); }, PLATED_MS);
    return () => clearTimeout(plateT);
  });
  /* v2.1.152: right before Plated! steps aside, put the page on the prompt while the screen still covers it, so
     the prompt is already in view when the screen goes (no jump, nothing left for a later glide). Since the C2
     trail's scroll padding, the result's top alone left only a sliver of the prompt above the dock on a phone. */
  /* #129: this is the only scroll a cooked build makes. app.js leaves the page alone while it cooks. */
  function land(behavior) {
    const r = byId('result'), out = byId('output'), mb = byId('madeBy');
    if (!visible(r)) return false;
    const pad = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
    const resTop = r.getBoundingClientRect().top + scrollY - pad - (parseFloat(getComputedStyle(r).scrollMarginTop) || 0);
    let y = resTop;
    const outAt = out ? out.getBoundingClientRect().top + scrollY - resTop : 0;   /* where the prompt would sit with the result's top in place */
    if (mb && outAt > innerHeight - 200) y = Math.max(resTop, mb.getBoundingClientRect().top + scrollY - 12 - pad);
    y = Math.max(0, y);
    if (Math.abs(y - scrollY) > 1) scrollTo({ top: y, behavior });
    return true;
  }
  /* After Plated! this only squares up with whatever changed as the screen left, before it's drawn, so nothing slides
     (#129: a smooth second landing here moved the page another 86px). See my prompt starts from wherever you were
     exploring, so that one trip still glides. */
  async function toResult(behavior = 'auto') {
    await tick();
    land(behavior);
  }
  /* D1 (Pal's tours, Door 1): Explore also opens Pal's tour (PalTour.svelte) over the page while it keeps cooking.
     D3: only until all the stops are stamped (8 since #117); after that Explore just hands the page back (🛂 Tour in the footer
     still replays it). Explore lands at the top of the page (Agent Inbox: it used to drop you at the very bottom). */
  async function explore() {
    ui.exploring = true;
    await tick();
    scrollTo({ top: 0, behavior: 'auto' });   /* first, so the tour's own scroll to its first stop wins */
    if (!tour.exploreDone || tour.door === 'explore') tour.start('explore');
    await tick();
    byId('cookBack')?.focus({ preventScroll: true });
  }
  async function backToPal() {
    ui.exploring = false;
    await tick();
    byId('cookExplore')?.focus({ preventScroll: true });
  }
  function seePrompt() { ended = cook.run; ui.exploring = false; toResult(ms(1) ? 'smooth' : 'auto'); }

  $effect(() => { document.documentElement.classList.toggle('cooking-screen', screen); ui.cookScreen = screen; return () => { document.documentElement.classList.remove('cooking-screen'); ui.cookScreen = false; }; });
  /* The question card sits right under the title: its top follows the title's bottom. */
  let capEl = $state();
  $effect(() => {
    const on = screen && askShow, root = document.documentElement;
    root.classList.toggle('cooking-asking', on);
    if (!on || !capEl) return () => root.classList.remove('cooking-asking');
    const place = () => root.style.setProperty('--ask-top', Math.round(capEl.getBoundingClientRect().bottom + 14) + 'px');
    place();
    const ro = new ResizeObserver(place);
    ro.observe(capEl);
    addEventListener('resize', place);
    return () => { ro.disconnect(); removeEventListener('resize', place); root.classList.remove('cooking-asking'); };
  });
  const askShow = $derived(asking && !intro && !ready);
  const title = $derived(ready ? '🍽️ Plated!' : moment === 'boil' ? '💥 Boiled over!' : 'Simmering your prompt');
</script>

{#snippet potArt(cls)}
  <svg class="pot {cls}" viewBox="0 0 160 150" aria-hidden="true" focusable="false">
    <g class="steam"><path d="M58 42 q-6 -8 0 -16 q6 -8 0 -16" /><path d="M80 38 q-6 -8 0 -16 q6 -8 0 -16" /><path d="M102 42 q-6 -8 0 -16 q6 -8 0 -16" /></g>
    <rect class="rim" x="24" y="56" width="112" height="12" rx="6" />
    <rect class="handle" x="10" y="60" width="18" height="10" rx="5" /><rect class="handle" x="132" y="60" width="18" height="10" rx="5" />
    <path class="body" d="M32 66 h96 v34 a20 20 0 0 1 -20 20 h-56 a20 20 0 0 1 -20 -20 z" />
    <g class="flames">
      {#each [52, 66, 80, 94, 108] as x, i}<path style="--i:{i}" d="M{x} 140 c-7 -3 -7 -9 0 -14 c7 5 7 11 0 14z" />{/each}
    </g>
  </svg>
{/snippet}

{#if screen}
  <div class="cook cookscreen" class:done={ready && !intro} class:boil={moment === 'boil'} class:asking={askShow} class:intro={!!intro} class:big={ui.simple} class:cameo={!full} id="cookScreen" role="region" aria-label="Cooking your prompt">
    {#if ui.simple}
      <div class="bigdots" aria-hidden="true">{#each [0, 1, 2] as i}<i class:on={i === (ready ? 2 : 1)} class:past={i < (ready ? 2 : 1)}></i>{/each}</div>
    {/if}
    {#if intro === 'scrunch'}
      <div class="scene scrunch" id="cookScrunch" aria-hidden="true">
        <div class="sheet" id="cookSheet">
          <svg class="lines" viewBox="0 0 240 120" preserveAspectRatio="none">
            <path d="M8 30 Q70 40 108 56" /><path d="M8 62 Q60 62 104 62" /><path d="M8 96 Q70 86 108 70" />
            <path d="M232 30 Q170 40 132 56" /><path d="M232 62 Q180 62 136 62" /><path d="M232 96 Q170 86 132 70" />
          </svg>
          <!-- creases snap in as the sheet crushes, like real paper -->
          <svg class="creases" viewBox="0 0 240 120" preserveAspectRatio="none">
            <path d="M20 8 L70 50 L44 112" /><path d="M120 4 L104 60 L136 116" /><path d="M222 12 L172 58 L210 110" /><path d="M6 64 L118 54 L234 70" />
          </svg>
        </div>
        <span class="crunch">
          <svg class="burst" viewBox="0 0 120 120"><path d="M60 14 v14 M60 92 v14 M18 32 l10 10 M92 78 l10 10 M102 32 l-10 10 M28 78 l-10 10" /></svg>
          <span class="ball"><PalIcon name="pal-ball" /></span>
        </span>
        <p class="pop" id="cookScrunchWord">Scrunch!</p>
        <span class="spal"><PalIcon name="pal-listen" /></span>
      </div>
    {:else if intro === 'toss'}
      <div class="scene toss" id="cookToss" aria-hidden="true">
        <p class="pop ink">Into the pot!</p>
        <svg class="arc" viewBox="0 0 100 100" preserveAspectRatio="none"><path d="M30 66 Q53 4 76 70" /></svg>
        <span class="tball"><span class="ty"><PalIcon name="pal-ball" /></span></span>
        <span class="tpal"><PalIcon name="pal-chef" /></span>
        {@render potArt('tpot')}
      </div>
    {:else if intro === 'plop'}
      <div class="scene plop" id="cookPlop" aria-hidden="true">
        <p class="pop">Plop!</p>
        <span class="tpal"><PalIcon name="pal-chef-cheer" /></span>
        <!-- the same pot the ball just landed in (where the toss left it), with the splash and the lid on its rim -->
        <div class="kit">
          {@render potArt('kpot')}
          <svg class="splash" viewBox="0 0 120 60"><path d="M20 50 q-6 -20 4 -34 M46 46 q-2 -24 8 -40 M74 46 q2 -24 -8 -40 M100 50 q6 -20 -4 -34" /></svg>
          <svg class="lid" viewBox="0 0 120 30"><path d="M8 26 q52 -30 104 0 z" /><rect x="52" y="0" width="16" height="8" rx="4" /></svg>
        </div>
      </div>
    {:else if askShow}
      <div class="askhead" bind:this={capEl}>
        <span class="askpal" id="cookAskPal">{#if !full}<PalIcon name="pal-ask" />{/if}</span>
        <p class="bubble" id="cookCap" role="status">Quick question!</p>
      </div>
    {:else}
      <div class="stage" class:stir class:low={sous} data-act={ready ? 5 : act}>
        {#if !full}<PalIcon name={ready ? 'pal-chef-cheer' : act === 4 ? 'pal-chef-cheer' : 'pal-chef'} cls="chef" />{/if}
        {#if ready}
          <div class="served" aria-hidden="true">
            <svg class="rays" viewBox="0 0 200 160"><path d="M100 8 v18 M42 30 l12 12 M158 30 l-12 12 M14 92 h18 M168 92 h18" /></svg>
            <PalIcon name="pal-plate" cls="sp-plate" />
            <PalIcon name="pal-cloche" cls="sp-cloche" />
          </div>
        {:else}
          <button type="button" class="stirbtn" id="cookStir" aria-label="Stir the pot" onclick={stirPot}>{@render potArt('')}</button>
          {#if act === 1 && spot.length}
            <div class="tiles" id="cookTiles" aria-hidden="true">{#each spot as w, i (w)}<span class="tile" style="--i:{i}">{w}</span>{/each}</div>
          {:else if act === 2}
            <div class="junk" id="cookJunk" aria-hidden="true">
              {#each ['um', 'like', 'lol'].slice(0, Math.min(3, ums)) as w, i}<span class="bit" style="--i:{i}">{w}</span>{/each}
              <svg class="trash" viewBox="0 0 40 46"><path d="M6 12 h28 l-3 30 h-22 z" /><path d="M3 8 h34 M15 8 v-4 h10 v4" /></svg>
            </div>
          {:else if sous}
            <!-- E2: Pal holds the order ticket while the sous-chef (the shortcut) writes; the pot sits on low. -->
            <div class="ticket" id="cookTicket" data-sent={cook.sous.sent ? '1' : '0'}>
              <span class="tk-head" aria-hidden="true">🧾 Order</span>
              <span class="tk-line">Sending this one to {cook.sous.name}</span>
              <small class="tk-sub">{cook.sous.label}{cook.sous.sent ? ' · on its way' : ''}</small>
            </div>
          {:else if act === 3}
            <div class="steamwords" id="cookSteam" aria-hidden="true">{#each ['Role', 'Task', 'Context', 'Format'] as w, i}<span style="--i:{i}">{w}</span>{/each}</div>
          {:else if act === 4}
            <span class="kiss" id="cookKiss" aria-hidden="true">🤌</span>
          {/if}
        {/if}
      </div>
      <h2 class="cap" id="cookCap" role="status">{title}</h2>
      <p class="clock" id="cookClock">{cook.el}</p>
      {#if ready}
        {#if cook.recipe}<p class="recipe" id="cookRecipe">📋 {recipeLine(cook.recipe)}</p>{/if}
      {:else}
        <div class="show">
          <p class="act" id="cookAct" data-act={act} data-sous={sous ? '1' : undefined}><b>{sous ? 'Sous-chef' : ACT_NAMES[act]}</b> · {actLine}</p>
          {#if rescue}<button type="button" class="rescue" id="cookRescue" onclick={rescueIt}>🧯 Rescue with shortcut</button>{/if}
          {#if stir}<p class="stirline" aria-hidden="true">Stir, stir!</p>{/if}
          {#if tipOn}<p class="tip" id="cookTip">{tipAt(secs)}</p>{/if}
        </div>
      {/if}
      <button type="button" class="explore" id="cookExplore" onclick={explore}>Explore the app while you wait</button>
    {/if}
  </div>
{/if}

{#if pill}
  <div class="cookpill" class:ready class:asks={asking && !tour.active} id="cookPill" role="status">
    <span class="mini" aria-hidden="true"><PalIcon name={ready ? 'pal-chef-cheer' : asking && !tour.active ? 'pal-ask' : 'pal-chef'} size={34} /></span>
    {#if ready}
      <b class="ptext">🍽️ Plated!</b>
      <button type="button" class="pbtn" id="cookSee" onclick={seePrompt}>See my prompt</button>
    {:else}
      {#if asking && !tour.active}
        <!-- D3: a question while exploring with no tour: no screen takeover, Pal hops in the pill and Answer brings the question card. -->
        <span class="ptext"><b id="cookAsk">🙋 Pal has a question</b><small id="cookPillClock">{cook.el}</small></span>
        <button type="button" class="pbtn" id="cookBack" onclick={backToPal}>Answer</button>
      {:else if ui.backCook}
        <!-- C3: you pressed Back mid-cook, so it says so: still cooking, one tap (or Forward) jumps back. -->
        <span class="ptext"><b id="cookStill">{asking ? 'Pal has a question' : 'Still cooking'}</b><small id="cookPillClock">{cook.el}</small></span>
        <button type="button" class="pbtn" id="cookBack" onclick={backToPal}>Jump back</button>
      {:else}
        <span class="ptext"><b>Simmering your prompt</b><small id="cookPillClock">{cook.el}</small></span>
        <button type="button" class="pbtn" id="cookBack" onclick={backToPal}>Back to Pal</button>
      {/if}
    {/if}
  </div>
{/if}

<style>
  .cookscreen { position: fixed; inset: 0; z-index: 65; background: var(--bg); display: grid; grid-template-rows: 1fr auto auto 1fr auto;
    justify-items: center; align-items: end; padding: max(24px, env(safe-area-inset-top)) 24px max(28px, env(safe-area-inset-bottom)); text-align: center; overscroll-behavior: contain; }
  .stage { grid-row: 1; position: relative; width: min(230px, 62vw); aspect-ratio: 1; margin-bottom: 18px; }
  .pot { position: absolute; left: 12%; right: 0; bottom: 0; width: 88%; overflow: visible; }
  .body { fill: var(--ink); }
  .rim { fill: color-mix(in srgb, var(--ink) 82%, var(--bg)); }
  .handle { fill: color-mix(in srgb, var(--ink) 82%, var(--bg)); }
  .steam path { fill: none; stroke: var(--muted); stroke-width: 4; stroke-linecap: round; opacity: 0.45; }
  .flames path { fill: var(--coral); transform-box: fill-box; transform-origin: 50% 100%; }
  .flames path:nth-child(even) { fill: color-mix(in srgb, var(--coral) 60%, var(--tip-note)); }
  .boil .flames path { fill: var(--coral-shadow); }
  .stage :global(.chef) { position: absolute; top: -4%; left: -2%; width: 46%; height: 46%; }
  .served { position: absolute; left: 14%; right: 6%; top: 26%; bottom: 0; }
  .served :global(.sp-plate) { position: absolute; left: 0; bottom: 0; width: 100%; height: 70%; }
  .served :global(.sp-cloche) { position: absolute; left: 8%; width: 84%; bottom: 10%; height: 62%; transform: translate(26%, -42%) rotate(16deg); transform-origin: 90% 100%; }
  .cap { grid-row: 2; margin: 0; font-family: var(--font-head); font-weight: 600; font-size: 30px; line-height: 1.15; color: var(--ink); max-width: 12ch; }
  .clock { grid-row: 3; margin: 10px 0 0; font-size: 18px; color: var(--muted); font-variant-numeric: tabular-nums; align-self: start; }
  /* Questions up (mockup 09 step 3): Pal and the "Quick question!" bubble on top; the question card fills the rest. */
  .cookscreen.asking { grid-template-rows: auto auto 1fr; align-items: start; justify-items: start; }
  .askhead { grid-row: 2; display: flex; align-items: center; gap: 14px; }
  .askpal { position: relative; width: 76px; height: 76px; flex: none; }
  .askpal :global(svg) { width: 100%; height: 100%; display: block; overflow: visible; }
  .bubble { margin: 0; padding: 10px 20px; border: 2.5px solid var(--ink); border-radius: 22px; background: var(--card); color: var(--ink);
    font-family: var(--font-head); font-weight: 600; font-size: 22px; line-height: 1.2; }
  .bigdots { grid-row: 1; justify-self: center; display: flex; gap: 8px; align-items: center; margin-bottom: 14px; }
  .bigdots i { width: 9px; height: 9px; border-radius: 999px; background: var(--card-edge); }
  .bigdots i.past { background: var(--coral); }
  .bigdots i.on { width: 30px; background: var(--coral); }
  .cookscreen.big:not(.asking) .bigdots { position: absolute; top: max(24px, env(safe-area-inset-top)); left: 50%; translate: -50% 0; margin: 0; }

  /* Plated! (mockup 08 step 5): the title on top in coral, the cloche lifted off the folded note, a little burst. */
  .done .cap { grid-row: 1; align-self: end; margin-bottom: 22px; color: var(--coral); }
  .done .stage { grid-row: 2; margin-bottom: 0; }
  .rays { position: absolute; left: -6%; right: -6%; top: -12%; width: 112%; overflow: visible; }
  .rays path { fill: none; stroke: var(--tip-note); stroke-width: 5; stroke-linecap: round; }

  /* The Big Crumple scenes (mockup 08 steps 2 and 3). */
  /* The crumple scenes keep a phone-shaped box on wide screens, so Pal and the pot stay on screen at 1280x800. */
  .scene { position: absolute; inset: 0; margin-inline: auto; max-width: 56vh; }
  .sheet { position: absolute; left: 10%; right: 10%; top: 16%; height: 24%; border: 2px dashed var(--card-edge); border-radius: 18px; }
  .scrunch .sheet { border-style: solid; border-radius: 6px; background: var(--card, var(--surface)); box-shadow: 0 6px 16px -10px rgba(20, 40, 70, 0.45); transform-origin: 50% 50%; }
  .creases { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; }
  .creases path { fill: none; stroke: color-mix(in srgb, var(--muted) 55%, transparent); stroke-width: 1.5; stroke-linejoin: bevel; vector-effect: non-scaling-stroke; }
  /* the ball lands where the sheet's middle was */
  .crunch { position: absolute; left: 10%; right: 10%; top: 16%; height: 24%; pointer-events: none; }
  .lines { position: absolute; inset: 8% 4%; width: 92%; height: 84%; }
  .lines path { fill: none; stroke: color-mix(in srgb, var(--muted) 45%, transparent); stroke-width: 3; stroke-linecap: round; vector-effect: non-scaling-stroke; }
  .burst { position: absolute; left: 50%; top: 50%; width: 120px; height: 120px; translate: -50% -50%; }
  .burst path { fill: none; stroke: var(--coral); stroke-width: 4; stroke-linecap: round; }
  .ball { position: absolute; left: 50%; top: 50%; width: 64px; height: 64px; translate: -50% -50%; }
  .ball :global(svg), .ty :global(svg), .spal :global(svg), .tpal :global(svg) { width: 100%; height: 100%; display: block; overflow: visible; }
  .pop { position: absolute; left: 0; right: 0; margin: 0; text-align: center; font-family: var(--font-head); font-weight: 700; font-size: 40px; color: var(--coral); rotate: -6deg; }
  .scrunch .pop { top: 46%; }
  .toss .pop { top: 12%; font-size: 34px; color: var(--ink); rotate: -4deg; }
  .spal { position: absolute; right: 10%; bottom: 14%; width: 74px; height: 74px; }
  .arc { position: absolute; inset: 0; width: 100%; height: 100%; }
  .arc path { fill: none; stroke: var(--coral); stroke-width: 3; stroke-dasharray: 2 9; stroke-linecap: round; vector-effect: non-scaling-stroke; }
  .tpal { position: absolute; left: 6%; top: 60%; width: 34%; aspect-ratio: 1; }
  .tpot { position: absolute; left: auto; right: 4%; top: 62%; bottom: auto; width: 38%; }
  .tball { position: absolute; left: 76%; top: 70%; width: 44px; height: 44px; translate: -50% -50%; }
  .ty { display: block; width: 100%; height: 100%; }
  /* The cooking show (E1): the pot is a button (tap and Pal stirs), act props sit around it, the act line under the clock. */
  .stirbtn { position: absolute; left: 12%; width: 88%; bottom: 0; aspect-ratio: 160 / 150; padding: 0; border: 0; background: none; border-radius: 24px; cursor: pointer; }
  .stirbtn .pot { left: 0; width: 100%; }
  .show { grid-row: 4; align-self: start; display: grid; justify-items: center; gap: 8px; margin-top: 14px; width: min(34ch, calc(100vw - 48px)); min-height: 3.2em; }
  /* The act line keeps a fixed 3-line box so changing acts never shifts the screen (no layout shift check). */
  .act { margin: 0; font-size: 16px; line-height: 1.35; color: var(--ink); width: 100%; min-height: 4.05em; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 3; line-clamp: 3; overflow: hidden; }
  .act b { font-family: var(--font-head); font-weight: 600; color: var(--coral); }
  .tip, .stirline { margin: 0; font-size: 15px; color: var(--muted); }
  /* B3: the dock (⚡ Quick version, or Skip all · Next) rides over the bottom of this screen, so the screen keeps room for it. */
  :global(body.dock-on) .cookscreen { padding-bottom: calc(var(--dock-lift) + 8px); }
  .recipe { grid-row: 4; align-self: start; margin: 12px 0 0; font-size: 16px; color: var(--ink); }
  .tiles { position: absolute; left: 0; right: 0; top: 2%; display: flex; flex-wrap: wrap; justify-content: center; gap: 6px; pointer-events: none; }
  .tile { padding: 4px 10px; border-radius: 10px; background: var(--card); border: 1.5px solid var(--tip-note); color: var(--ink); font: 600 14px var(--font-body);
    box-shadow: 0 0 0 3px color-mix(in srgb, var(--tip-note) 35%, transparent); max-width: 9em; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .junk { position: absolute; right: -8%; top: 30%; width: 34%; height: 50%; pointer-events: none; }
  .bit { position: absolute; left: 0; top: calc(var(--i) * 18%); font: 600 13px var(--font-body); color: var(--muted); }
  .trash { position: absolute; right: 0; bottom: 0; width: 46%; overflow: visible; }
  .trash path { fill: none; stroke: var(--ink); stroke-width: 3; stroke-linecap: round; stroke-linejoin: round; }
  .steamwords { position: absolute; left: 36%; right: -18%; top: 4%; display: grid; grid-template-columns: 1fr 1fr; gap: 4px 10px; justify-items: start; pointer-events: none; }
  .steamwords span { font: 600 14px var(--font-body); color: var(--muted); white-space: nowrap; }
  /* E2: the order ticket in Pal's hand, top left by the chef, and the pot on low. */
  .ticket { position: absolute; left: 40%; top: -4%; width: 64%; display: grid; gap: 2px; padding: 8px 10px 10px; text-align: left; rotate: -5deg;
    background: var(--card); color: var(--ink); border: 1.5px solid var(--ink); border-radius: 4px 4px 0 0;
    box-shadow: 0 6px 14px -8px color-mix(in srgb, var(--ink) 60%, transparent);
    -webkit-mask: linear-gradient(135deg, transparent 5px, #000 0) bottom left / 10px 100% repeat-x, linear-gradient(#000, #000) top / 100% calc(100% - 5px) no-repeat; }
  .tk-head { font: 700 11px var(--font-body); letter-spacing: 0.08em; text-transform: uppercase; color: var(--coral); }
  .tk-line { font: 600 14px/1.25 var(--font-head); }
  .tk-sub { font-size: 12px; color: var(--muted); }
  .low .flames path { scale: 1 0.55; opacity: 0.75; }
  .low .steam path { opacity: 0.2; }
  .rescue { min-height: 44px; padding: 8px 16px; border-radius: 999px; border: 1.5px dashed var(--ink); background: var(--card); color: var(--ink); font: 600 15px var(--font-body); }
  .kiss { position: absolute; left: 38%; top: 2%; font-size: 30px; pointer-events: none; }
  .kit { position: absolute; right: 4%; top: 62%; width: 38%; aspect-ratio: 160 / 150; }
  .kpot { left: 0; width: 100%; }
  .splash { position: absolute; left: 5%; width: 90%; top: -16%; overflow: visible; }
  .splash path { fill: none; stroke: var(--coral); stroke-width: 4; stroke-linecap: round; }
  .lid { position: absolute; left: 14%; width: 72%; top: 21%; overflow: visible; transform-origin: 50% 100%; }
  .lid path, .lid rect { fill: color-mix(in srgb, var(--ink) 82%, var(--bg)); }
  .plop .pop { top: 12%; }
  .explore { grid-row: 5; min-height: 44px; padding: 8px 12px; background: none; border: 0; color: var(--muted); font: 600 16px var(--font-body); text-decoration: underline; text-underline-offset: 3px; }

  .cookpill { position: fixed; z-index: 64; left: 12px; right: 12px; bottom: calc(12px + env(safe-area-inset-bottom, 0px)); max-width: 520px; margin: 0 auto;
    display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: 10px; padding: 8px 8px 8px 8px; border-radius: 999px;
    background: var(--ink); color: var(--bg); box-shadow: 0 10px 26px -8px color-mix(in srgb, var(--ink) 55%, transparent); }
  .mini { width: 44px; height: 44px; border-radius: 50%; background: var(--note); display: grid; place-items: center; }
  .ptext { display: grid; gap: 1px; min-width: 0; font-family: var(--font-head); font-size: 16px; line-height: 1.15; text-align: left; }
  .ptext small { font: 500 12px var(--font-body); opacity: 0.8; font-variant-numeric: tabular-nums; }
  .pbtn { min-height: 44px; padding: 8px 16px; border-radius: 999px; border: 0; font: 600 15px var(--font-body); background: color-mix(in srgb, var(--bg) 14%, var(--ink)); color: var(--bg); white-space: nowrap; }
  .cookpill.ready { background: var(--coral); color: #fff; box-shadow: 0 6px 0 var(--coral-shadow); }
  .cookpill.ready .ptext { font-size: 18px; color: #fff; }
  .cookpill.ready .pbtn { background: #fff; color: var(--coral); font-weight: 700; }

  @media (prefers-reduced-motion: no-preference) {
    .steam path { animation: rise 2.4s ease-in-out infinite; }
    .steam path:nth-child(2) { animation-delay: 0.8s; } .steam path:nth-child(3) { animation-delay: 1.6s; }
    .flames path { animation: flick 0.55s ease-in-out calc(var(--i) * -0.13s) infinite alternate; }
    .boil .pot { animation: shake 0.11s linear 0s 8; transform-origin: 50% 80%; }
    .served :global(.sp-plate) { animation: pop 0.45s cubic-bezier(.3, 1.6, .5, 1) both; }
    .served :global(.sp-cloche) { animation: lift 0.9s cubic-bezier(.3, 1.4, .5, 1) both; }
    .cookpill { animation: pillin var(--dur-reveal) var(--ease) both; }
    .cookpill.asks .mini { animation: palhop 0.6s cubic-bezier(.34,1.56,.64,1) 2; }
    @keyframes palhop { 0%, 100% { transform: none; } 40% { transform: translateY(-12px) rotate(-6deg); } 70% { transform: translateY(2px); } }
    .ball { animation: squish 0.55s cubic-bezier(.34,1.56,.64,1) both; }
    .burst, .lines { animation: fadein 0.3s 0.12s ease-out both; }
    .pop { animation: popin 0.35s 0.1s cubic-bezier(.34,1.56,.64,1) both; }
    .tball { animation: tx 0.85s 0.1s linear both; }
    .ty { animation: ty 0.85s 0.1s both; }
    .arc path { animation: fadein 0.25s ease-out both; }
    .rays { animation: fadein 0.4s 0.3s ease-out both; }
    /* Test lab 12/09: a real scrunch in 0.45s, quick jerky crushes with creases snapping in, then the ball pops out. */
    .scrunch .sheet { animation: crush 0.45s linear both; }
    .scrunch .creases { animation: creaseon 0.2s 0.06s steps(2, end) both; }
    .scrunch .lines { animation: none; }
    .scrunch .ball { animation: ballpop 0.3s 0.38s cubic-bezier(.34,1.56,.64,1) both; }
    .scrunch .burst { animation-delay: 0.42s; }
    .scrunch .pop { animation-delay: 0.05s; }
    .tball, .ty { animation-duration: 0.7s; animation-delay: 0.05s; }
    @keyframes crush {
      0% { transform: none; opacity: 1; border-radius: 6px; }
      18% { transform: scale(0.86, 0.74) rotate(-4deg) skewX(6deg); border-radius: 18px; }
      36% { transform: scale(0.62, 0.58) rotate(7deg) skewY(-8deg); border-radius: 30px; }
      56% { transform: scale(0.42, 0.46) rotate(-10deg) skewX(-6deg); border-radius: 40%; }
      78% { transform: scale(0.26, 0.4) rotate(14deg); border-radius: 50%; opacity: 1; }
      100% { transform: scale(0.16, 0.3) rotate(-6deg); border-radius: 50%; opacity: 0; }
    }
    @keyframes ballpop { 0% { transform: scale(0.35) rotate(40deg); opacity: 0; } 50% { opacity: 1; } 100% { transform: none; opacity: 1; } }
    @keyframes creaseon { from { opacity: 0; } to { opacity: 1; } }
    .splash { animation: splash 0.45s ease-out both; }
    .lid { animation: wobble 0.45s ease-in-out both; }
    .tile { animation: floatin 0.6s calc(var(--i) * 0.18s) cubic-bezier(.34,1.56,.64,1) both, glow 1.6s 0.7s ease-in-out infinite alternate; }
    .bit { animation: tossbit 0.9s calc(var(--i) * 0.3s) ease-in infinite; }
    .steamwords span { animation: steamup 1.4s calc(var(--i) * 0.3s) ease-out both; }
    .kiss { animation: popin 0.4s cubic-bezier(.34,1.56,.64,1) both; }
    .stir .stirbtn { animation: swirl 0.9s ease-in-out; }
    .show .act { animation: fadein 0.3s ease-out both; }
    @keyframes liftoff { 0% { transform: none; opacity: 1; } 70% { transform: translateY(-14px) scale(0.9); opacity: 0.8; } 100% { transform: translateY(-6px) scale(0.2); opacity: 0; } }
    @keyframes splash { from { transform: scaleY(0.2); opacity: 0; } 60% { opacity: 1; } to { transform: scaleY(1); opacity: 0.2; } }
    @keyframes wobble { 0%, 100% { transform: rotate(0); } 25% { transform: rotate(-8deg) translateY(-6px); } 60% { transform: rotate(6deg); } }
    @keyframes floatin { from { transform: translateY(26px) scale(0.7); opacity: 0; } }
    @keyframes glow { to { box-shadow: 0 0 0 6px color-mix(in srgb, var(--tip-note) 20%, transparent); } }
    @keyframes tossbit { 0% { transform: none; opacity: 1; } 100% { transform: translate(120%, 80%) rotate(200deg) scale(0.5); opacity: 0; } }
    @keyframes steamup { from { transform: translateY(30px); opacity: 0; } to { transform: none; opacity: 0.9; } }
    @keyframes swirl { 0%, 100% { transform: rotate(0); } 25% { transform: rotate(-5deg); } 50% { transform: rotate(5deg); } 75% { transform: rotate(-3deg); } }
    @keyframes squish { 0% { transform: scale(2.4, 1.2); border-radius: 10px; opacity: 0.4; } 60% { transform: scale(0.9) rotate(-12deg); opacity: 1; } 100% { transform: none; } }
    @keyframes fadein { from { opacity: 0; } }
    @keyframes popin { from { transform: scale(0.6); opacity: 0; } }
    @keyframes tx { from { left: 30%; } to { left: 76%; } }
    @keyframes ty { 0% { transform: translateY(-4vh); animation-timing-function: cubic-bezier(.2,.7,.4,1); } 48% { transform: translateY(-36vh) rotate(200deg); animation-timing-function: cubic-bezier(.6,0,.8,.4); } 100% { transform: translateY(0) rotate(380deg) scale(0.6); } }
    @keyframes rise { 0% { transform: translateY(6px); opacity: 0; } 40% { opacity: 0.9; } 100% { transform: translateY(-10px); opacity: 0; } }
    @keyframes flick { to { transform: scaleY(1.22) scaleX(0.86); } }
    @keyframes shake { 0% { transform: translate(-3px, 0) rotate(-2deg); } 50% { transform: translate(3px, -2px) rotate(2deg); } 100% { transform: translate(-3px, 0) rotate(-2deg); } }
    @keyframes lift { 0%, 35% { transform: none; } 100% { transform: translate(26%, -42%) rotate(16deg); } }
    @keyframes pop { 0% { transform: scale(0.4); opacity: 0; } 100% { transform: scale(1); opacity: 1; } }
    @keyframes pillin { from { transform: translateY(16px); opacity: 0; } }
  }
  /* Reduce Motion (E1): no crumple scenes, the stage and each act line fade in instead. */
  @media (prefers-reduced-motion: reduce) { .steam { display: none; } .cookscreen .stage, .show .act { animation: rmfade 0.4s ease-out both; } @keyframes rmfade { from { opacity: 0; } } }
</style>
