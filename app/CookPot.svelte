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
     #129, One Sheet of Paper (SPEC LOCKED 12/26): one sheet makes the whole trip. It starts exactly over your words box
     (squiggles, never your words), crumples, arcs into the pot, and after Plated! the same sheet unfolds from the plate
     onto the prompt. The pot stands in one spot from the first frame, Pal hops to it while the paper crumples, and Write my
     prompt squishes into its lid. The full 2s show plays on the first 3 builds in this browser (stp-shows, a count only), then
     a 1s one, where a done prompt also skips the acts left. Nothing covers the page after Plated!: the unfolding sheet lets taps through and a scroll ends it.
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
     Dev tools off (and live) never see any of it.
     #129 follow-up (SPEC LOCKED 12/27): 🍲 Simple pot (OldPot.svelte) is the other look, picked on the words box or with the quiet
     link beside Explore (lib/cookstyle.svelte.js). No crumple, no flying paper, no acts on screen, a 0.5s Plated and no
     unfold; the screen, the questions, the dock, Explore, the pill and the one landing are the same. The link works
     mid-cook and never touches the run. Pot builds aren't counted in stp-shows. The sous-chef act keeps the show.
     #129 follow-up: Tap to serve. Once the prompt is done, a tap anywhere here (or Enter or Space) goes straight to it: the
     same landing, early. Before that a tap does nothing new, and buttons and links always keep their own jobs. */
  import { onMount, tick, untrack } from 'svelte';
  import { cook } from './lib/cook.svelte.js';
  import { ui } from './lib/ui.svelte.js';
  import { ms } from './lib/motion.js';
  import { swapView } from './lib/view.js';
  import { mascotFull } from './lib/sprite.js';
  import PalIcon from './PalIcon.svelte';
  import { tour } from './lib/tour.svelte.js';
  import HoodList from './HoodList.svelte';
  import OldPot from './OldPot.svelte';
  import { cookStyle, COOK_NAMES } from './lib/cookstyle.svelte.js';
  import { core } from './lib/core.svelte.js';
  import { walk } from './lib/walk.svelte.js';
  import { actFor, ACT_MIN_MS, ACT_FAST_MS, ACT_NAMES, spotted, fillerCount, spottedLine, tossedLine, tipAt, secsOf, recipeLine } from './lib/show.js';

  const PLATED_MS = 1600;   /* pal.js keeps the cheering chef there until the screen goes */
  const FULL_SHOW = { scrunch: 700, toss: 800, plop: 500 };    /* the 2s crumple (Test lab 12/09: a quick, real scrunch, then into the pot) */
  const QUICK_SHOW = { scrunch: 400, toss: 400, plop: 200 };   /* #129: about 1s, from the 4th build on */
  const POT_PLATED_MS = 500;   /* Simple pot */
  const pot = $derived(cookStyle.pot && !cook.sous);   /* the sous-chef act needs its order ticket */
  const SHOWS_KEY = 'stp-shows', FULL_SHOWS = 3, QUICK_PLATED_MS = 700;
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
    if (cook.done && (quick || pot)) { act = 5; return; }   /* #129: past the first 3 builds, a done prompt skips the acts left */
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
      endLeaving(); newActs(); startIntro();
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
  let quick = $state(false);          // the short show (from the 4th build on)
  let pace = $state(FULL_SHOW);       // how long each scene lasts
  let scrunchAt = 0, tossAt = 0;
  function showsSeen() { try { return Number(localStorage.getItem(SHOWS_KEY)) || 0; } catch (e) { return FULL_SHOWS; } }
  function countShow() { try { localStorage.setItem(SHOWS_KEY, String(Math.min(FULL_SHOWS, showsSeen() + 1))); } catch (e) {} }
  function setPace(p) { pace = { ...pace, ...p }; }
  function run(steps) { introT.forEach(clearTimeout); introT = steps.map(([t, f]) => setTimeout(f, t)); }
  const toToss = () => { intro = 'toss'; tossAt = performance.now(); };
  const toPlop = () => { intro = 'plop'; };
  function startIntro() {
    if (cook.place === 'result' && intro) return;   /* a quick Read hands straight to Write: let the toss finish */
    introT.forEach(clearTimeout); introT = [];
    quick = showsSeen() >= FULL_SHOWS;
    if (cook.place !== 'build' || !full || !ms(1) || pot) { intro = ''; return; }
    if (!quick) countShow();
    pace = quick ? QUICK_SHOW : FULL_SHOW;
    paper = sheetFrom();
    intro = 'scrunch'; scrunchAt = performance.now();
    run([[pace.scrunch, toToss], [pace.scrunch + pace.toss, toPlop], [pace.scrunch + pace.toss + pace.plop, () => { intro = ''; actAt = performance.now(); }]]);
  }
  /* Done during the crumple: it speeds through what's left, so it never holds the prompt. A ball in the air still lands. */
  $effect(() => {
    if (!cook.done || !intro) return;
    untrack(() => {
      const toss = quick ? 250 : 500, plop = quick ? 150 : 300, end = () => { intro = ''; actAt = 0; };
      if (intro === 'scrunch') { const left = Math.max(0, pace.scrunch * 0.7 - (performance.now() - scrunchAt)); setPace({ toss, plop }); run([[left, toToss], [left + toss, toPlop], [left + toss + plop, end]]); }   /* the sheet is a ball first */
      else if (intro === 'toss') { setPace({ plop }); const left = Math.max(0, Math.min(toss, pace.toss - (performance.now() - tossAt))); if (flight) flight.finishIn(left); run([[left, toPlop], [left + plop, end]]); }
      else run([[plop, end]]);
    });
  });

  /* Switched to Simple pot while the paper is still flying: the scene goes at once, and the show picks up at the real step if they switch back. */
  $effect(() => {
    if (!pot || !intro) return;
    untrack(() => { introT.forEach(clearTimeout); introT = []; intro = ''; paper = null; actAt = performance.now(); });
  });

  /* ---- #129 One Sheet of Paper ---- */
  let paper = $state(null);      // the sheet: where the words box was, how it looked, and a squiggle per line
  let before = null;   // Write my prompt and the words box as you tapped (the dock changes a moment later)
  let sceneEl = $state(), kitEl = $state(), capBox = $state(), ballEl = $state(), arc = $state('');
  let flight = null;
  const rectOf = (el) => { if (!visible(el)) return null; const r = el.getBoundingClientRect(); return r.width && r.height ? { x: r.left, y: r.top, w: r.width, h: r.height } : null; };
  /* What you can really see of it. */
  function onScreen(r, floor = innerHeight) {
    if (!r) return null;
    const x = Math.max(0, r.x), y = Math.max(0, r.y), w = Math.min(innerWidth, r.x + r.w) - x, h = Math.min(floor, r.y + r.h) - y;
    return w >= 80 && h >= 60 ? { x, y, w, h } : null;
  }
  const look2 = (el) => { const c = getComputedStyle(el); return { bg: c.backgroundColor, radius: c.borderTopLeftRadius }; };
  onMount(() => {
    const tapped = () => { before = { at: performance.now(), box: rectOf(byId('thoughts')), button: rectOf(byId('build')) }; };
    addEventListener('stp-build-start', tapped);
    return () => removeEventListener('stp-build-start', tapped);
  });
  function sheetFrom() {
    const el = byId('thoughts'), fresh = before && performance.now() - before.at < 4000 ? before : null;
    const button = fresh ? fresh.button : rectOf(byId('build'));
    before = null;
    const r = onScreen(fresh ? fresh.box : rectOf(el)) || { x: innerWidth * 0.1, y: innerHeight * 0.16, w: innerWidth * 0.8, h: innerHeight * 0.24 };
    /* One squiggle per line you wrote, never the words themselves. */
    const per = Math.max(12, (r.w - 32) / 9), rows = [];
    for (const l of (el?.value || '').split('\n')) for (let n = l.length; n > 0; n -= per) rows.push(Math.min(1, n / per));
    const lines = rows.slice(0, Math.max(1, Math.floor((r.h - 20) / 28))).map((f, i) => `M16 ${30 + i * 28}` + ' q5 -7 10 0 t10 0'.repeat(Math.max(1, Math.round((r.w - 32) * f / 20)))).join(' ');
    return { ...r, lines, button, ...(el ? look2(el) : {}) };
  }
  /* The scene measures the real pot, so the ball lands in it and the button turns into its lid. */
  $effect(() => {
    if (!sceneEl || !kitEl || !paper) return;
    untrack(() => {
      const k = kitEl.getBoundingClientRect(), x0 = paper.x + paper.w / 2, y0 = paper.y + paper.h / 2, x1 = k.left + k.width / 2, y1 = k.top + k.height * 0.38;
      const top = Math.max(118, Math.min(y0, y1) - innerHeight * 0.16), cx = (x0 + x1) / 2, cy = 2 * top - (y0 + y1) / 2;
      paper.path = { x0, y0, x1, y1, cx, cy };
      arc = `M${x0} ${y0} Q${cx} ${cy} ${x1} ${y1}`;
      const set = (n, v) => { sceneEl.style.setProperty(n, v); kitEl.style.setProperty(n, v); };
      if (capBox) set('--word', capBox.getBoundingClientRect().top + 'px');
      const button = paper.button;
      if (button) {
        const l = { x: k.left + k.width * 0.14, y: k.top + k.height * 0.21, w: k.width * 0.72, h: k.width * 0.18 };
        set('--bx', button.x + button.w / 2 - l.x - l.w / 2 + 'px'); set('--by', button.y + button.h / 2 - l.y - l.h / 2 + 'px');
        set('--bsx', button.w / l.w); set('--bsy', button.h / l.h);
      }
    });
  });
  /* The toss follows the dotted arc exactly. */
  $effect(() => {
    if (intro !== 'toss' || !ballEl?.animate || !paper?.path) return;
    untrack(() => {
      const { x0, y0, x1, y1, cx, cy } = paper.path, steps = [];
      for (let i = 0; i <= 16; i++) {
        const t = i / 16, u = 1 - t, x = u * u * x0 + 2 * u * t * cx + t * t * x1, y = u * u * y0 + 2 * u * t * cy + t * t * y1;
        steps.push({ transform: `translate(${x - x0}px, ${y - y0}px) rotate(${t * 380}deg) scale(${1 - 0.4 * t})` });
      }
      const a = ballEl.animate(steps, { duration: pace.toss, easing: 'cubic-bezier(.45, .05, .7, .95)', fill: 'forwards' });
      flight = { finishIn(left) { const rest = pace.toss - (a.currentTime || 0); if (left > 0) a.playbackRate = Math.max(1, rest / left); } };
    });
    return () => { flight = null; };
  });

  /* The way out. The screen itself still goes in one step (a fade on it kept the page covered); the page shows through a thin
     veil while the plated note unfolds onto the prompt. Both only draw: taps go through, and scrolling ends it right away. */
  let leaving = $state(null), leaveT = 0;
  function endLeaving() { clearTimeout(leaveT); leaving = null; document.documentElement.classList.remove('sheet-landing'); }
  function plate() { const e = document.querySelector('#cookScreen .sp-plate'); const r = e && e.getBoundingClientRect(); return full && ms(1) && r && r.width ? { x: r.left + r.width * 0.25, y: r.top + r.height * 0.2, w: r.width * 0.5, h: r.height * 0.5 } : null; }
  function unfoldFrom(from) {
    const out = byId('output'), lift = parseFloat(getComputedStyle(byId('nextDock') || document.body).height) || 0;
    const to = onScreen(rectOf(out), innerHeight - lift - 16);
    if (!from || !to) return endLeaving();
    leaving = { ...to, ...look2(out), dx: from.x + from.w / 2 - to.x - to.w / 2, dy: from.y + from.h / 2 - to.y - to.h / 2, sx: from.w / to.w, sy: from.h / to.h, ms: quick ? 420 : 620 };
    document.documentElement.style.setProperty('--sheet', leaving.ms + 'ms');
    leaveT = setTimeout(endLeaving, leaving.ms + 40);
  }
  onMount(() => {
    const off = () => { if (leaving) endLeaving(); };
    addEventListener('touchmove', off, { passive: true }); addEventListener('wheel', off, { passive: true });
    return () => { removeEventListener('touchmove', off); removeEventListener('wheel', off); endLeaving(); };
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
  const third = $derived(walk.on ? 'Details' : 'Context');   /* 🚶 Walk with Pal never says "context" */
  const actLine = $derived(sous ? sousLine : act === 1 ? spottedLine(spot) : act === 2 ? tossedLine(ums) : act === 3 ? `Role, Task, ${third}, Format take shape` : 'Pal sips... chef\'s kiss 🤌 Order up!');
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
    plateT = setTimeout(async () => {
      const from = plate();
      if (!from) return swapView(() => { land('auto'); ended = run; }, () => land('auto'));   /* no plate to unfold (Simple pot, Simple mode): a cross-fade */
      document.documentElement.classList.add('sheet-landing');
      land('auto'); ended = run;
      await toResult();
      unfoldFrom(from);
    }, pot ? POT_PLATED_MS : quick ? QUICK_PLATED_MS : PLATED_MS);
    return () => clearTimeout(plateT);
  });
  /* Tap to serve: done means done, wherever the show is. Same way out as Plated!, so the page still moves once. */
  const canServe = $derived(screen && cook.done && !askShow);
  async function serve() {
    if (!canServe) return;
    clearTimeout(plateT); introT.forEach(clearTimeout); introT = [];
    const from = plate();
    ui.cookServed = true; setTimeout(() => { ui.cookServed = false; }, 1000);   /* a tap this quick can beat app.js's own scroll to the result */
    const out = () => { land('auto'); intro = ''; paper = null; act = 5; ended = cook.run; cookStyle.served(); };
    if (!from) return swapView(out, () => land('auto'));
    document.documentElement.classList.add('sheet-landing');
    out();
    await toResult();
    unfoldFrom(from);
  }
  /* 🔧 Under the hood, live (AGT-299): opt-in, closed with every new build. The open list floats, so nothing else ever moves,
     and scrolls inside when it's long. There's room under the act line on a tall screen, and it opens down. On a short one
     (most iPhones, and any inside Safari) there isn't, so the row sits with the links and the list opens above it, in the gap under
     the act line. Never over the title, the clock or that line (Kevin, 12/29). When the gap is small it borrows the Explore link's spot. */
  let hoodOpen = $state(false), hoodEl = $state(), linksEl = $state(), hoodMax = $state(160), hoodLift = $state(0), tall = $state(800);
  const tight = $derived(tall < 860);
  const hoodOn = $derived(ui.hasKey && !ui.simple && !cook.sous && cook.log.length > 0);
  $effect(() => { cook.run; untrack(() => { if (cook.place === 'build') hoodOpen = false; }); });
  $effect(() => {
    if (!hoodOpen || !hoodEl) return;
    actLine; rescue; tipOn;   /* a longer line needs its room back right away */
    const up = tight, fit = () => {
      const dock = byId('nextDock')?.getBoundingClientRect(), floor = dock?.height ? Math.min(innerHeight, dock.top) : innerHeight;
      if (!up) { hoodMax = Math.max(88, Math.min(260, floor - hoodEl.getBoundingClientRect().bottom - 12)); return; }
      /* Where the words really end: the act line keeps room for three lines and mostly uses one. */
      const words = document.createRange(), last = document.querySelector('#cookScreen .show')?.lastElementChild;
      if (last) words.selectNodeContents(last);
      const said = (last ? Math.min(last.getBoundingClientRect().bottom, words.getBoundingClientRect().bottom) : 0) + 12, links = linksEl?.getBoundingClientRect(), row = hoodEl.querySelector('summary').getBoundingClientRect();
      if (!links) return;
      const gap = links.top - said, over = gap < 104;   /* 104: about three steps */
      hoodLift = over ? links.bottom - row.top : links.height;
      hoodMax = Math.max(50, Math.min(220, over ? row.top - said : gap));
    };
    fit(); tick().then(fit);
    const t = setInterval(fit, 500);   /* the dock comes and goes */
    return () => clearInterval(t);
  });
  /* Opening it, and each new step, lands on what's running now. */
  $effect(() => { cook.log.length; if (hoodOpen && hoodEl) tick().then(() => { const b = hoodEl?.querySelector('.hoodpanel'); if (b) b.scrollTop = b.scrollHeight; }); });
  /* The pot stirs while it cooks; once it's done it's part of the tap. Every other button and link keeps its job. */
  const ownJob = (t) => !!t?.closest?.('button, a, input, textarea, select, summary, #cookHood') && !t.closest('#cookStir');
  function tapServe(e) { if (canServe && !ownJob(e.target)) serve(); }
  $effect(() => {
    if (!canServe) return;
    const key = (e) => {
      if ((e.key !== 'Enter' && e.key !== ' ') || e.repeat || e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || document.querySelector('dialog[open]')) return;
      /* Something on top of the screen has the focus: that's its key. Focus left on the page underneath isn't. */
      if (ownJob(e.target) && e.target.closest('#cookScreen, #nextDock, #trail, #walkBar, #guide')) return;
      e.preventDefault(); serve();
    };
    addEventListener('keydown', key, true);
    return () => removeEventListener('keydown', key, true);
  });
  /* v2.1.152: right before Plated! steps aside, put the page on the prompt while the screen still covers it, so
     the prompt is already in view when the screen goes (no jump, nothing left for a later glide). Since the C2
     trail's scroll padding, the result's top alone left only a sliver of the prompt above the dock on a phone. */
  /* #129: this is the only scroll a cooked build makes. app.js leaves the page alone while it cooks. */
  function land(behavior) {
    const r = byId('result'), out = byId('output'), mb = byId('madeBy');
    if (!visible(r)) return false;
    if (document.documentElement.classList.contains('walk')) { scrollTo({ top: 0, behavior }); return true; }   /* Guide me says what to do right over the prompt */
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

{#snippet hoodRow()}
  <details class="hood" class:up={tight} id={intro ? undefined : 'cookHood'} bind:open={hoodOpen} bind:this={hoodEl}>
    <summary><span aria-hidden="true">🔧</span> Under the hood</summary>
    <!-- svelte-ignore a11y_no_noninteractive_tabindex (a list that scrolls has to be reachable by keyboard) -->
    <div class="hoodpanel" id={intro ? undefined : 'cookHoodPanel'} role="region" aria-label="What's running" tabindex="0" style="max-height:{hoodMax}px{tight ? `;bottom:${hoodLift}px` : ''}"><HoodList log={cook.log} /></div>
  </details>
{/snippet}

<svelte:window bind:innerHeight={tall} />

{#if screen}
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions (Enter and Space are on the window, above) -->
  <div class="cook cookscreen" class:done={ready && !intro} class:boil={moment === 'boil'} class:asking={askShow} class:intro={!!intro} class:big={ui.simple} class:cameo={!full} id="cookScreen" role="region" aria-label="Cooking your prompt" onclick={tapServe}>
    {#if ui.simple}
      <div class="bigdots" aria-hidden="true">{#each [0, 1, 2] as i}<i class:on={i === (ready ? 2 : 1)} class:past={i < (ready ? 2 : 1)}></i>{/each}</div>
    {/if}
    {#if intro && paper}
      <!-- One scene for all three moments, so the paper is the same element from your words box to the pot. -->
      <div class="scene {intro}" id={{ scrunch: 'cookScrunch', toss: 'cookToss', plop: 'cookPlop' }[intro]} aria-hidden="true" bind:this={sceneEl}
        style="--s:{pace.scrunch}ms; --t:{pace.toss}ms; --p:{pace.plop}ms; --x:{paper.x}px; --y:{paper.y}px; --w:{paper.w}px; --h:{paper.h}px">
        <svg class="arc"><path d={arc} /></svg>
        <div class="sheet" id="cookSheet" style="background:{paper.bg}; border-radius:{paper.radius}">
          <svg class="lines"><path d={paper.lines} /></svg>
          <!-- creases snap in as the sheet crushes, like real paper -->
          <svg class="creases" viewBox="0 0 240 120" preserveAspectRatio="none">
            <path d="M20 8 L70 50 L44 112" /><path d="M120 4 L104 60 L136 116" /><path d="M222 12 L172 58 L210 110" /><path d="M6 64 L118 54 L234 70" />
          </svg>
        </div>
        <span class="crunch">
          <svg class="burst" viewBox="0 0 120 120"><path d="M60 14 v14 M60 92 v14 M18 32 l10 10 M92 78 l10 10 M102 32 l-10 10 M28 78 l-10 10" /></svg>
          <span class="flying" id="cookBall" bind:this={ballEl}><span class="ball"><PalIcon name="pal-ball" /></span></span>
        </span>
        {#key intro}<p class="pop" class:ink={intro === 'toss'} id={intro === 'scrunch' ? 'cookScrunchWord' : undefined}>{intro === 'scrunch' ? 'Scrunch!' : intro === 'toss' ? 'Into the pot!' : 'Plop!'}</p>{/key}
      </div>
    {/if}
    {#if askShow}
      <div class="askhead" bind:this={capEl}>
        <span class="askpal" id="cookAskPal">{#if !full}<PalIcon name="pal-ask" />{/if}</span>
        <p class="bubble" id="cookCap" role="status">Quick question!</p>
      </div>
    {:else}
      {#if pot}
      <OldPot />
      {#if rescue}<button type="button" class="rescue" id="cookRescue" onclick={rescueIt}>🧯 Rescue with shortcut</button>{/if}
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
          {#if intro}
            <!-- Write my prompt becomes the lid: it waits over the pot while the ball flies in, then claps down. -->
            <div class="kit {intro}" aria-hidden="true" bind:this={kitEl} style="--s:{pace.scrunch}ms; --t:{pace.toss}ms; --p:{pace.plop}ms">
              {#if intro === 'plop'}<svg class="splash" viewBox="0 0 120 60"><path d="M20 50 q-6 -20 4 -34 M46 46 q-2 -24 8 -40 M74 46 q2 -24 -8 -40 M100 50 q6 -20 -4 -34" /></svg>{/if}
              <div class="lid" id="cookLid" class:frombutton={!!paper?.button}><i class="lidbtn"></i><svg viewBox="0 0 120 30"><path d="M8 26 q52 -30 104 0 z" /><rect x="52" y="0" width="16" height="8" rx="4" /></svg></div>
            </div>
          {:else if act === 1 && spot.length}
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
            <div class="steamwords" id="cookSteam" aria-hidden="true">{#each ['Role', 'Task', third, 'Format'] as w, i}<span style="--i:{i}">{w}</span>{/each}</div>
          {:else if act === 4}
            <span class="kiss" id="cookKiss" aria-hidden="true">🤌</span>
          {/if}
        {/if}
      </div>
      <h2 class="cap" id={intro ? undefined : 'cookCap'} role="status" bind:this={capBox}>{intro ? '\u00a0' : title}</h2>
      <p class="clock" id={intro ? undefined : 'cookClock'}>{cook.el}</p>
      {#if ready}
        {#if cook.recipe}<p class="recipe" id="cookRecipe">📋 {recipeLine(cook.recipe)}</p>{/if}
      {:else}
        <div class="show">
          <p class="act" id={intro ? undefined : 'cookAct'} data-act={act} data-sous={sous ? '1' : undefined}><b>{sous ? 'Sous-chef' : ACT_NAMES[act]}</b> · {actLine}</p>
          {#if hoodOn && !tight}{@render hoodRow()}{/if}
          {#if rescue}<button type="button" class="rescue" id="cookRescue" onclick={rescueIt}>🧯 Rescue with shortcut</button>{/if}
          {#if stir}<p class="stirline" aria-hidden="true">Stir, stir!</p>{/if}
          {#if tipOn}<p class="tip" id="cookTip">{tipAt(secs)}</p>{/if}
        </div>
      {/if}
      {/if}
      <div class="links" class:pair={tight && ui.hasKey && !ui.simple && !cook.sous && !pot} bind:this={linksEl}>
        <button type="button" class="explore" id="cookExplore" onclick={explore}>Explore the app while you wait</button>
        {#if !cook.sous}<button type="button" class="explore stylelink" id="cookSwitch" aria-label="Switch to {COOK_NAMES[cookStyle.other].replace(/^\S+ /, '')}" onclick={() => cookStyle.flip()}>{COOK_NAMES[cookStyle.other]}</button>{/if}
        {#if hoodOn && tight && !pot}{@render hoodRow()}{/if}
      </div>
      <!-- Its room is always there, so nothing moves when it shows. -->
      <p class="serve" id="cookServe" role="status">{canServe ? 'Ready. Tap to serve.' : ''}</p>
    {/if}
  </div>
{/if}

{#if leaving}
  <div class="veil" aria-hidden="true"></div>
  <div class="unfolding" id="cookUnfold" aria-hidden="true" style="left:{leaving.x}px; top:{leaving.y}px; width:{leaving.w}px; height:{leaving.h}px; background:{leaving.bg}; border-radius:{leaving.radius}; --dx:{leaving.dx}px; --dy:{leaving.dy}px; --sx:{leaving.sx}; --sy:{leaving.sy}; --u:{leaving.ms}ms">
    <svg viewBox="0 0 240 120" preserveAspectRatio="none"><path d="M120 0 V120" /><path d="M0 60 H240" /><path d="M20 8 L70 50 L44 112" /><path d="M222 12 L172 58 L210 110" /></svg>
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
  .cookscreen { gap: 0;   /* app.css has its own .intro with a gap, and it nudged the pot on tall phones */
    position: fixed; inset: 0; z-index: 65; background: var(--bg); display: grid; grid-template-rows: 1fr auto auto 1fr auto auto; -webkit-user-select: none; user-select: none; -webkit-touch-callout: none;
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
  /* #129: laid out in screen pixels, straight from the words box, the pot and the button (script above). */
  .scene { position: absolute; inset: 0; z-index: 2; overflow: hidden; pointer-events: none; }
  .sheet { position: absolute; left: var(--x); top: var(--y); width: var(--w); height: var(--h); border: 1px solid var(--card-edge); box-shadow: 0 6px 16px -10px rgba(20, 40, 70, 0.45); transform-origin: 50% 50%; overflow: hidden; }
  .creases { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; }
  .creases path, .unfolding path { fill: none; stroke: color-mix(in srgb, var(--muted) 55%, transparent); stroke-width: 1.5; stroke-linejoin: bevel; vector-effect: non-scaling-stroke; }
  /* the ball lands where the sheet's middle was */
  .crunch { position: absolute; left: calc(var(--x) + var(--w) / 2); top: calc(var(--y) + var(--h) / 2); }
  .lines { position: absolute; inset: 0; width: 100%; height: 100%; }
  .lines path { fill: none; stroke: color-mix(in srgb, var(--muted) 45%, transparent); stroke-width: 2.5; stroke-linecap: round; }
  .burst { position: absolute; left: -60px; top: -60px; width: 120px; height: 120px; }
  .burst path { fill: none; stroke: var(--coral); stroke-width: 4; stroke-linecap: round; }
  .toss .burst, .plop .burst, .plop .crunch, .plop .arc, .scrunch .arc { visibility: hidden; }
  .flying { position: absolute; left: -32px; top: -32px; width: 64px; height: 64px; }
  .ball { display: block; width: 100%; height: 100%; }
  .ball :global(svg) { width: 100%; height: 100%; display: block; overflow: visible; }
  /* The word sits where the title will be, so the simmer just takes over its spot. */
  .pop { position: absolute; left: 0; right: 0; top: var(--word, 55%); margin: 0; text-align: center; font-family: var(--font-head); font-weight: 700; font-size: 38px; line-height: 1.1; color: var(--coral); rotate: -4deg; }
  .pop.ink { color: var(--ink); }
  .arc { position: absolute; inset: 0; width: 100%; height: 100%; }
  .arc path { fill: none; stroke: var(--coral); stroke-width: 3; stroke-dasharray: 2 9; stroke-linecap: round; }
  .intro .cap, .intro .clock, .intro .show, .intro .explore:not(.stylelink) { visibility: hidden; }
  .veil { position: fixed; inset: 0; z-index: 33; background: var(--bg); pointer-events: none; }
  .unfolding { position: fixed; z-index: 34; pointer-events: none; overflow: hidden; box-shadow: 0 10px 24px -14px rgba(20, 40, 70, 0.5); }
  .unfolding svg { position: absolute; inset: 0; width: 100%; height: 100%; }
  /* The cooking show (E1): the pot is a button (tap and Pal stirs), act props sit around it, the act line under the clock. */
  .stirbtn { position: absolute; left: 12%; width: 88%; bottom: 0; aspect-ratio: 160 / 150; padding: 0; border: 0; background: none; border-radius: 24px; cursor: pointer; }
  .stirbtn .pot { left: 0; width: 100%; }
  .show { grid-row: 4; position: relative; align-self: start; display: grid; justify-items: center; gap: 8px; margin-top: 14px; width: min(34ch, calc(100vw - 48px)); min-height: 3.2em; }
  /* The act line keeps a fixed 3-line box so changing acts never shifts the screen (no layout shift check). */
  .act { margin: 0; font-size: 16px; line-height: 1.35; color: var(--ink); width: 100%; min-height: 4.05em; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 3; line-clamp: 3; overflow: hidden; }
  .hood { position: absolute; top: 100%; left: 0; width: 100%; }   /* takes no room of its own, so the pot can't shift when it shows up */
  .hood summary { width: fit-content; min-height: 44px; margin: 0 auto; padding: 0 12px; display: flex; align-items: center; gap: 6px; cursor: pointer; color: var(--muted); font-size: 15px; font-weight: 600; list-style: none; }
  .hood summary::-webkit-details-marker { display: none; }
  .hood summary::after { content: ''; width: 7px; height: 7px; margin: -4px 0 0 4px; border: solid currentColor; border-width: 0 2px 2px 0; rotate: 45deg; }
  .hood[open] summary::after { margin-top: 4px; rotate: 225deg; }
  .hood.up { position: static; width: auto; }
  .hood.up summary { padding: 0 6px; font-size: 16px; }
  .hood.up summary::after { margin-top: 4px; rotate: 225deg; }
  .hood.up[open] summary::after { margin-top: -4px; rotate: 45deg; }
  .hoodpanel { position: absolute; z-index: 1; left: 0; right: 0; top: 100%; overflow-y: auto; overscroll-behavior: contain; padding: 10px 14px; text-align: left; border: 1.5px solid var(--card-edge); border-radius: 14px; background: var(--card); box-shadow: var(--shadow-paper); }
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
  .kit { position: absolute; left: 12%; width: 88%; bottom: 0; aspect-ratio: 160 / 150; z-index: 3; pointer-events: none; }
  .splash { position: absolute; left: 5%; width: 90%; top: -16%; overflow: visible; }
  .splash path { fill: none; stroke: var(--coral); stroke-width: 4; stroke-linecap: round; }
  .lid { position: absolute; left: 14%; width: 72%; top: 21%; aspect-ratio: 4; }
  .lid svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
  .lidbtn { position: absolute; inset: 0; border-radius: 999px; background: var(--cta); opacity: 0; }
  .lid path, .lid rect { fill: color-mix(in srgb, var(--ink) 82%, var(--bg)); }
  .hood.up .hoodpanel { top: auto; }
  .links { grid-row: 5; position: relative; width: calc(100% + 24px); max-width: 420px; display: flex; flex-wrap: wrap; justify-content: center; column-gap: 4px; }
  .links.pair #cookExplore + #cookSwitch { order: 2; } .links.pair::before { content: ''; order: 1; flex: 0 0 100%; height: 0; } .links.pair :global(.hood) { order: 3; }   /* Explore gets a row of its own, so the row for 🔧 is there from the first frame */
  .cookscreen:has(.links.pair) .act:not(:last-child) { min-height: 0; -webkit-line-clamp: 2; line-clamp: 2; }   /* a tip past a minute takes the act line's spare room, not the links' */
  .stylelink { white-space: nowrap; }
  /* Room for both lines from the first frame, so neither the crumple nor Boiled over! nudges the pot (AGT-299). */
  .cookscreen:not(.big, .done) .cap { min-height: 2.3em; }
  @media (max-height: 740px) { .cookscreen:not(.big):has(.links.pair) .stage { width: 176px; } }
  /* The shortest phones (AGT-299): the links used to sit behind the dock, so the pot and the title give them the room. */
  @media (max-height: 600px) { .cookscreen:not(.big) .stage, .cookscreen:not(.big):has(.links.pair) .stage { width: 150px; } .cookscreen:not(.big, .done) .cap { min-height: 0; } .cookscreen:not(.big) .cap { font-size: 24px; max-width: none; }  .cookscreen:has(.links.pair) .tip { display: none; } .cookscreen:has(.links.pair) .show { margin-top: 4px; } .cookscreen:has(.links.pair) .act { min-height: 2.7em; -webkit-line-clamp: 2; line-clamp: 2; } }
  .serve { grid-row: 6; margin: 0; min-height: 24px; font-size: 16px; font-weight: 700; line-height: 24px; color: var(--ink); }
  .big .serve { font-size: 20px; }
  .explore { min-height: 44px; padding: 8px 6px; background: none; border: 0; color: var(--muted); font: 600 16px var(--font-body); text-decoration: underline; text-underline-offset: 3px; }

  .cookpill { position: fixed; z-index: 64; left: 12px; right: 12px; bottom: calc(12px + env(safe-area-inset-bottom, 0px)); max-width: 520px; margin: 0 auto;
    display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: 10px; padding: 8px 8px 8px 8px; border-radius: 999px;
    background: var(--ink); color: var(--bg); box-shadow: 0 10px 26px -8px color-mix(in srgb, var(--ink) 55%, transparent); }
  .mini { width: 44px; height: 44px; border-radius: 50%; background: var(--note); display: grid; place-items: center; }
  .ptext { display: grid; gap: 1px; min-width: 0; font-family: var(--font-head); font-size: 16px; line-height: 1.15; text-align: left; }
  .ptext small { font: 500 12px var(--font-body); opacity: 0.8; font-variant-numeric: tabular-nums; }
  .pbtn { min-height: 44px; padding: 8px 16px; border-radius: 999px; border: 0; font: 600 15px var(--font-body); background: color-mix(in srgb, var(--bg) 14%, var(--ink)); color: var(--bg); white-space: nowrap; }
  .cookpill.ready { background: var(--coral); color: var(--on-coral); box-shadow: 0 6px 0 var(--coral-shadow); }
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
    .pop { animation: popin 0.3s cubic-bezier(.34,1.56,.64,1) both; }
    .toss .arc { animation: fadein 0.25s ease-out both; }
    .rays { animation: fadein 0.4s 0.3s ease-out both; }
    /* Test lab 12/09: a real scrunch in 0.45s, quick jerky crushes with creases snapping in, then the ball pops out. */
    .sheet { animation: crush calc(var(--s) * 0.64) linear both; }
    .creases { animation: creaseon 0.2s 0.06s steps(2, end) both; }
    .ball { animation: ballpop calc(var(--s) * 0.43) calc(var(--s) * 0.54) cubic-bezier(.34,1.56,.64,1) both; }
    .burst { animation: fadein calc(var(--s) * 0.4) calc(var(--s) * 0.6) ease-out both; }
    /* Button to lid: a squish, a hop up over the pot, a wait for the ball, then clap. */
    .lid { animation: lidwait calc(var(--s) + var(--t)) ease-out both; }
    .lid.frombutton { animation: lidfly calc(var(--s) + var(--t)) cubic-bezier(.3, .7, .4, 1) both; }
    .lid.frombutton .lidbtn { animation: lidbtn calc(var(--s) + var(--t)) linear both; }
    .lid.frombutton svg { animation: lidart calc(var(--s) + var(--t)) linear both; }
    .plop .lid, .plop .lid.frombutton { animation: lidclap var(--p) cubic-bezier(.34,1.3,.64,1) both; }
    .plop .lid.frombutton .lidbtn { animation: none; opacity: 0; } .plop .lid.frombutton svg { animation: none; }
    @keyframes lidfly {
      0% { transform: translate(var(--bx), var(--by)) scale(var(--bsx), var(--bsy)); }
      14% { transform: translate(var(--bx), var(--by)) scale(calc(var(--bsx) * 1.04), calc(var(--bsy) * 0.6)); }
      60%, 100% { transform: translate(34%, -210%) rotate(16deg); }
    }
    @keyframes lidbtn { 0%, 20% { opacity: 1; } 50%, 100% { opacity: 0; } }
    @keyframes lidart { 0%, 20% { opacity: 0; } 50%, 100% { opacity: 1; } }
    @keyframes lidwait { from { transform: translate(34%, -260%) rotate(16deg); opacity: 0; } to { transform: translate(34%, -210%) rotate(16deg); opacity: 1; } }
    @keyframes lidclap { 0% { transform: translate(34%, -210%) rotate(16deg); } 45% { transform: none; } 65% { transform: translateY(-14%) rotate(-5deg); } 100% { transform: none; } }
    .veil { animation: veilout var(--dur-reveal) var(--ease) both; }
    .unfolding { animation: sheetopen var(--u) both; }
    .unfolding svg { animation: creaseout var(--u) ease-in both; }
    @keyframes veilout { to { opacity: 0; } }
    @keyframes creaseout { 0%, 40% { opacity: 1; } 75%, 100% { opacity: 0; } }
    /* Small and folded on the plate, one little bounce past flat, then it lets the words through. */
    @keyframes sheetopen {
      0% { transform: translate(var(--dx), var(--dy)) scale(var(--sx), var(--sy)) rotate(-6deg); animation-timing-function: cubic-bezier(.3, .8, .4, 1); }
      55% { transform: scale(1.02) rotate(0.5deg); opacity: 1; }
      70% { transform: none; opacity: 1; }
      100% { transform: none; opacity: 0; }
    }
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
    .splash { animation: splash var(--p) ease-out both; }
    .tile { animation: floatin 0.6s calc(var(--i) * 0.18s) cubic-bezier(.34,1.56,.64,1) both, glow 1.6s 0.7s ease-in-out infinite alternate; }
    .bit { animation: tossbit 0.9s calc(var(--i) * 0.3s) ease-in infinite; }
    .steamwords span { animation: steamup 1.4s calc(var(--i) * 0.3s) ease-out both; }
    .kiss { animation: popin 0.4s cubic-bezier(.34,1.56,.64,1) both; }
    .stir .stirbtn { animation: swirl 0.9s ease-in-out; }
    .show .act { animation: fadein 0.3s ease-out both; }
    @keyframes splash { from { transform: scaleY(0.2); opacity: 0; } 60% { opacity: 1; } to { transform: scaleY(1); opacity: 0.2; } }
    @keyframes floatin { from { transform: translateY(26px) scale(0.7); opacity: 0; } }
    @keyframes glow { to { box-shadow: 0 0 0 6px color-mix(in srgb, var(--tip-note) 20%, transparent); } }
    @keyframes tossbit { 0% { transform: none; opacity: 1; } 100% { transform: translate(120%, 80%) rotate(200deg) scale(0.5); opacity: 0; } }
    @keyframes steamup { from { transform: translateY(30px); opacity: 0; } to { transform: none; opacity: 0.9; } }
    @keyframes swirl { 0%, 100% { transform: rotate(0); } 25% { transform: rotate(-5deg); } 50% { transform: rotate(5deg); } 75% { transform: rotate(-3deg); } }
    @keyframes fadein { from { opacity: 0; } }
    @keyframes popin { from { transform: scale(0.6); opacity: 0; } }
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
