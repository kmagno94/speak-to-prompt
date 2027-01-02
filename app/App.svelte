<script>
  import { onMount, tick } from 'svelte';
  import { startApp } from './lib/app.js';
  import ToolBelt from './ToolBelt.svelte';
  import XrayBar from './XrayBar.svelte';
  import ChatBuilder from './ChatBuilder.svelte';
  import StartHelper from './StartHelper.svelte';
  import AskDoor from './AskDoor.svelte';
  import WriterPicker from './WriterPicker.svelte';
  import ReportIssue from './ReportIssue.svelte';
  import GhostCoach from './GhostCoach.svelte';
  import AutoTune from './AutoTune.svelte';
  import { walkKeyPart } from './lib/walkkeypart.js';
  import { walkPlacesPart } from './lib/walkplacespart.js';
  import { glowPart } from './lib/glowpart.js';
  import { walkEndPart } from './lib/walkendpart.js';
  import ThreadCard from './ThreadCard.svelte';
  import SecretCard from './SecretCard.svelte';
  import PasteCard from './PasteCard.svelte';
  import GrabSniff from './GrabSniff.svelte';
  import StartHere from './StartHere.svelte';
  import StuckNudge from './StuckNudge.svelte';
  import KeyboardCoach from './KeyboardCoach.svelte';
  import CookPot from './CookPot.svelte';
  import CookStyle from './CookStyle.svelte';
  import FirstRun from './FirstRun.svelte';
  import { playPart } from './lib/firstrunpart.js';
  import { firstRun } from './lib/firstrun.svelte.js';
  /* D3: 🛂 Tour in the footer, next to 🛟 Help, opens Pal's tour (Door 1) any time, with its stamps until 7/7 (8/8 since #117). */
  import { tour, takeTour, EXPLORE_STOPS } from './lib/tour.svelte.js';
  import { cookDemo } from './lib/cook.svelte.js';
  import { IS_STAGING } from './lib/channel.js';
  /* Dev tools ship on staging only (AGT-251): __DEV_OK__ is false in the live build, so these parts are left out of its files. */
  const DEV = __DEV_OK__;
  /* The run log pass (AGT-251): kept on this browser only, sent with each run, checked by the relay. */
  let runPass = $state(DEV ? (() => { try { return localStorage.getItem('stp-run-pass') || ''; } catch (e) { return ''; } })() : '');
  function saveRunPass(v) { runPass = String(v || '').trim(); try { if (runPass) localStorage.setItem('stp-run-pass', runPass); else localStorage.removeItem('stp-run-pass'); } catch (e) {} }
  import { watchKeyboard, kb } from './lib/keyboard.svelte.js';
  import { watchBack } from './lib/back.svelte.js';
  import { growBox } from './lib/grow.js';
  import HomeCard from './HomeCard.svelte';
  import { undo, watchUndo } from './lib/undo.svelte.js';
  import { recents } from './lib/recents.svelte.js';
  import ShareCard from './ShareCard.svelte';
  import { core } from './lib/core.svelte.js';
  import { ms } from './lib/motion.js';
  import { memory } from './lib/memory.svelte.js';
  import MemorySuggest from './MemorySuggest.svelte';
  import TipBanner from './TipBanner.svelte';
  import Lazy from './Lazy.svelte';
  import LazyPart from './LazyPart.svelte';
  import { warm } from './lib/warm.js';
  import { savectx } from './lib/savectx.svelte.js';
  import { xray } from './lib/xray.svelte.js';
  import { lab } from './lib/testlab.svelte.js';
  import Notice from './Notice.svelte';
  import JourneyStrip from './JourneyStrip.svelte';
  import OutputMore from './OutputMore.svelte';
  import RecipeCard from './RecipeCard.svelte';
  import MoveCard from './MoveCard.svelte';
  import CantSee from './CantSee.svelte';
  import FixChips from './FixChips.svelte';
  import WalkThrough from './WalkThrough.svelte';
  import GoesTo from './GoesTo.svelte';
  import FindLinks from './FindLinks.svelte';
  import HoldCard from './HoldCard.svelte';
  import InAppCard from './InAppCard.svelte';
  import ProMoment from './ProMoment.svelte';
  import QualityCheck from './QualityCheck.svelte';
  import RoundBanner from './RoundBanner.svelte';
  import { context } from './lib/context.svelte.js';
  import { ideas, startTrail } from './lib/ideas.svelte.js';
  import NextDock from './NextDock.svelte';
  import QuickSwitch from './QuickSwitch.svelte';
  import ContextNudge from './ContextNudge.svelte';
  import UsedFacts from './UsedFacts.svelte';
  import { ui, setMoreTab } from './lib/ui.svelte.js';
  import { fromHash, exitSimple, isKept } from './lib/simple.js';
  import { walk } from './lib/walk.svelte.js';
  import { KEY_HASH } from './lib/walkkeep.js';
  import Walk from './Walk.svelte';
  import ModeTabs from './ModeTabs.svelte';
  import ThisThat from './ThisThat.svelte';
  import { duel } from './lib/duel.svelte.js';
  import { car } from './lib/car.svelte.js';
  import { opensInPlay, playOut } from './lib/playkeep.js';
  import SimplePick from './SimplePick.svelte';
  import SimpleBar from './SimpleBar.svelte';
  import WalkPick from './WalkPick.svelte';
  import HearSpeed from './HearSpeed.svelte';
  import KeyNudge from './KeyNudge.svelte';
  import KeyCatcher from './KeyCatcher.svelte';
  import MicButton from './MicButton.svelte';
  import FirstTime from './FirstTime.svelte';
  import NoteCard from './NoteCard.svelte';
  import PocketKeep from './PocketKeep.svelte';
  import CopyBoth from './CopyBoth.svelte';
  import SavePointRow from './SavePointRow.svelte';   /* 💾 Save points (AGT-125) */
  import SavePointCard from './SavePointCard.svelte';
  import { points } from './lib/savepoints.svelte.js';
  import { firstTime } from './lib/firsttime.svelte.js';
  import DraftNote from './DraftNote.svelte';
  import PocketSave from './PocketSave.svelte';
  import { pocket, watchPocket } from './lib/pocket.svelte.js';
  import { watchDraft } from './lib/draft.svelte.js';
  import { hasSpeech } from './lib/voice.js';
  import PalSprite from './PalSprite.svelte';
  import PalIcon from './PalIcon.svelte';
  import BigGuide from './BigGuide.svelte';
  import ThemePicker from './ThemePicker.svelte';
  import { startCameo } from './lib/cameo.js';
  import { startPal, palState } from './lib/pal.js';
  let privacy, share, moveDev, fieldNotes, pocketUi;
  /* 📖 User's guide (v2.1.160): the written guide, mounted the first time it's asked for. */
  let tutorial = $state();
  const openGuide = () => tutorial?.open();
  /* Screens most visits never open (AGT-149): not in the first load, see LazyPart.svelte. */
  const tourPart = () => import('./PalTour.svelte');
  const notesPart = () => import('./FieldNotes.svelte');
  const xrayPart = () => import('./PromptXray.svelte');
  const guidePart = () => import('./Tutorial.svelte');
  const savePart = () => import('./SaveContext.svelte');
  const pointsPart = () => import('./SavePoints.svelte');
  const privacyPart = () => import('./PrivacyCard.svelte');
  const privacyHere = location.hash === '#privacy';   /* a shared privacy link: the card opens itself */
  const carPart = () => import('./CarMode.svelte');   /* 🚗 Car mode (AGT-303) */
  const movePart = () => import('./MoveDevice.svelte');
  const pocketPart = () => import('./PalPocket.svelte');
  const findPart = () => import('./FindCard.svelte');   /* ⚡ Quick Find, opened by ToolBelt.svelte */
  const sentHere = location.hash.startsWith('#sendto=');   /* a scanned Move code: that screen reads the link itself */
  /* Loaded on first use (Lazy.svelte). The Test lab is staging only, so the live page never fetches it;
     once shown it stays, so a walk in progress keeps its place. */
  const testLabPart = () => import('./TestLab.svelte');
  const micLogPart = () => import('./MicLog.svelte');
  const linkLabPart = () => import('./LinkLab.svelte');
  /* The Ideas tab is opt in (More options > Show my Ideas tab), so its code is fetched only once it is on. */
  const ideasPart = () => import('./IdeasTab.svelte');
  let labWanted = $state(false);
  /* 💓 Pal's Pulse (AGT-252, 12/15): staging only, fetched the first time #pulse is opened. */
  const pulsePart = () => import('./Pulse.svelte');
  let pulseWanted = $state(false);
  /* Staging bar (12/16): 🧪 Test lab, Pulse and 👀 View as (AGT-292). Staging only, so live never fetches it. */
  const stageBarPart = () => import('./StageBar.svelte');
  $effect.pre(() => { if (lab.visible) labWanted = true; });
  /* #129 follow-up: the keyboard (or its coach bar) moved the dock, so the words box checks it's still clear of it (lib/grow.js). */
  let dockSeen = false;
  $effect(() => { kb.open; kb.coach; if (dockSeen) window.dispatchEvent(new Event('stp-dock-moved')); dockSeen = true; });
  /* v2.1.27: where the browser has speech-to-text, Talk it out is the mic and the shortcut hides
     unless Show my dev tools is on (kept for anyone who still likes the Voice Memos way). */
  const shortcutAway = $derived(hasSpeech && !core.dev);
  /* #114 More options tabs: Dev only counts while dev tools are on; otherwise a remembered Dev shows Everyday. */
  const moreTabNow = $derived(ui.moreTab === 'dev' && !(DEV && core.dev) ? 'everyday' : ui.moreTab);
  /* Arrow keys move between the tabs (the usual tablist keys). */
  function tabKeys(e) {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight' && e.key !== 'Home' && e.key !== 'End') return;
    const tabs = [...e.currentTarget.parentElement.querySelectorAll('[role=tab]:not([hidden])')];
    const i = tabs.indexOf(e.currentTarget);
    const next = e.key === 'Home' ? tabs[0] : e.key === 'End' ? tabs[tabs.length - 1] : tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
    e.preventDefault(); next.click(); next.focus();
  }
  function clearRecents() { const was = recents.list; recents.clear(); undo.offer({ kind: 'recent', text: 'Recents swept up. Pal kept the dustpan.', undo: () => recents.putBack(was) }); }
  /* No shortcut yet: open the Voice Memos by-hand steps in More options. */
  function noShortcut() {
    const more = document.getElementById('moreOpts'), memo = document.getElementById('memoGuide');
    setMoreTab('everyday', false);
    more.open = true; memo.open = true;
    memo.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  /* The page markup renders once; app.js wires up the behavior after it mounts. */
  /* Big and simple mode (AGT-36): #simple, this tab already chose it, or Keep it on (v2.1.76, this phone). */
  const syncSimple = () => { ui.simple = fromHash() || ui.simple && document.documentElement.classList.contains('simple'); ui.simpleKept = ui.simple && isKept(); };
  /* 🚶 Walk with Pal (AGT-297): the #walk link, this tab was in it before a reload, or every visit if that's on. Exit brings back the page as it was
     (Big and simple mode too, if that was kept on). Opening another link leaves the walk first. */
  function leaveWalk() { walk.exit(); ui.bigTyping = false; syncSimple(); window.scrollTo({ top: 0 }); }
  walk.onleave = leaveWalk;
  function syncWalk(load) {
    const other = location.hash && location.hash !== '#walk' && location.hash !== KEY_HASH;
    if (walk.wanted(load === true)) walk.enter();
    else if (other && (walk.phase === 'steps' || location.hash === '#simple')) walk.exit();
  }
  /* 🃏 This or That (AGT-159): the #play link, this tab was in it before a reload, or every visit if the Play tab was the last pick.
     Runs after syncWalk and syncSimple, so their links win. */
  function syncPlay(load) {
    const link = location.hash === '#play', busy = ui.buildLabel || ui.cookScreen || ui.cookPill;
    if (link) {
      try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
      if (busy) return;
      if (walk.on) walk.exit();
      if (ui.simple) { document.documentElement.classList.remove('simple'); try { sessionStorage.removeItem('stp-simple'); } catch (e) {} ui.simple = ui.simpleKept = ui.simplePreview = ui.bigTyping = false; }   /* for this visit: Keep it on stays */
      duel.enter();
    } else if (duel.on && (walk.on || ui.simple || location.hash)) duel.exit();
    else if (load === true && location.hash) { if (opensInPlay()) playOut(); }
    else if (load === true && !walk.on && !ui.simple && opensInPlay()) duel.enter();
  }
  /* Big mode, one step per screen (v2.1.127): Type it opens the box; Start over is the dock's New prompt. */
  function bigType() { ui.bigTyping = true; setTimeout(() => document.getElementById('thoughts')?.focus(), 0); }
  function bigOver() { document.getElementById('reset')?.click(); ui.bigTyping = false; document.getElementById('thoughts')?.blur(); }
  function leaveSimple() { ui.bigTyping = false; exitSimple(); ui.simple = false; ui.simpleKept = false; ui.simplePreview = false; }
  /* #125 Build 2: Tailored to you moved from here to Fine-tune, so its old spot is a door to it. */
  async function openFacts() {
    ui.optionsOpen = true; ui.factsOpen = true;
    await tick();
    document.getElementById('factsFold')?.scrollIntoView({ block: 'start', behavior: ms(1) ? 'smooth' : 'auto' });
  }
  /* 🧪 The benches (lib/bench.js, dev tools only) come in the first time dev tools are on. */
  let benches = $state.raw(null), benchLate = false;
  if (DEV) $effect(() => {
    if (!core.dev) { benchLate = false; return; }
    if (!benches || benchLate) return;
    const go = benches; benches = null;
    go().catch(() => { benchLate = true; benches = go; const i = document.getElementById('benchInfo'); if (i) i.textContent = "The benches didn't load. Check your connection, then turn Show my dev tools off and on."; });
  });
  onMount(() => {
    car.sync(true);   /* 🚗 first: it clears #car, so the path underneath opens as usual */
    window.addEventListener('hashchange', car.sync);
    syncWalk(true);   /* before syncSimple and startApp, which read and clear other links */
    syncSimple();
    syncPlay(true);
    window.addEventListener('hashchange', syncWalk);
    startTrail();   /* the Ideas tab's place trail starts for everyone, as before the tab became a lazy part */
    window.addEventListener('hashchange', syncSimple);
    window.addEventListener('hashchange', syncPlay);
    const app = startApp();
    if (DEV) benches = app.bench;
    const stopWarm = warm([privacyPart, playPart, findPart, pocketPart, savePart, pointsPart, xrayPart, tourPart, notesPart, movePart, guidePart, walkEndPart, walkKeyPart, walkPlacesPart, glowPart, carPart]);
    /* The My context editor's 📲 Move to another device row (v2.1.124) opens the same sheet. */
    const moveOpen = () => moveDev?.open('pick');
    window.addEventListener('stp-move-open', moveOpen);
    watchKeyboard();   /* lib/keyboard.svelte.js: --kb, so bars can sit on top of the keyboard */
    const stopBack = watchBack();   /* C3 Back means back: Back closes a pouch, then steps back a stage (lib/back.svelte.js) */
    const stopPal = startPal();   /* Crumple Pal (v2.1.125): hops to the active step */
    const stopCameo = startCameo();   /* Classic theme: Pal surfs the waveform, then peeks over the card */
    /* The Big Crumple (Scrunch! and Into the pot!) plays on the cooking screen itself (CookPot.svelte, 12/08). */
    if (DEV) window.__palState = palState;   /* test hook */
    const stopGrow = growBox(document.getElementById('thoughts'));   /* #32: the words box fits what you type */
    const stopDraft = watchDraft();   /* v2.1.28: the words box survives a reload, this tab only, 30 min */
    const stopUndo = watchUndo(document.getElementById('thoughts'));   /* ↩ the Undo toast (AGT-305): ⌘Z, and a wiped box */
    duel.catchUp();   /* 🃏 a reload mid-game: those words show in its box */
    const stopPocket = watchPocket();   /* #121 Pal's Pocket: opt-in, this phone only; keeps finished prompts while on, reads #pocket= links */
    /* Package B2: the floating 💡 / 🧪 buttons tuck away while the quiet footer row is on screen, so they
       never sit on top of 🆘 Report (Something went wrong?) or the other holsters there. */
    const row = document.getElementById('quietRow');
    const footIo = row && 'IntersectionObserver' in window
      ? new IntersectionObserver(([e]) => document.body.classList.toggle('fabs-away-foot', e.isIntersecting), { rootMargin: '-88% 0px 0px 0px' }) : null;   /* only the bottom band, where the 💡 button floats */
    footIo?.observe(row);
    /* Staging only: #cookdemo plays the prompt cooking preview (lib/cook.svelte.js). */
    const demo = () => { if (IS_STAGING && location.hash === '#cookdemo') cookDemo(); if (IS_STAGING && location.hash === '#pulse') pulseWanted = true; };
    demo();
    window.addEventListener('hashchange', demo);
    return () => { window.removeEventListener('hashchange', car.sync); stopWarm(); window.removeEventListener('stp-move-open', moveOpen); stopBack(); footIo?.disconnect(); document.body.classList.remove('fabs-away-foot'); stopCameo(); stopPal(); stopGrow(); stopDraft(); stopUndo(); stopPocket(); window.removeEventListener('hashchange', demo); window.removeEventListener('hashchange', syncSimple); window.removeEventListener('hashchange', syncPlay); window.removeEventListener('hashchange', syncWalk); };
  });
</script>

<PalSprite />
<CookPot />
<LazyPart load={carPart} name="Car mode" want={car.on} drop={() => car.exit()} dev={DEV && core.dev} leave={() => { if (duel.on) duel.exit(); if (walk.on) leaveWalk(); }} />
<LazyPart load={tourPart} name="the tour" want={tour.active} drop={() => tour.end()} />
<!-- F2: 📓 Pal's Field Notes, one page per tour stop, opened next to 🛂 Tour in the footer. -->
<LazyPart bind:this={fieldNotes} load={notesPart} name="Field Notes" />
<!-- D2: Pal's first-run tutorial, first visit only; 🛟 Help in the footer replays it. F1 (12/10): it's the only front door now,
     so First time? Start here and 👋 First time? Take the tour in 🧭 Start open it too (the old scroll-and-read sheet retired). -->
<FirstRun />
{#if __CHANNEL__ === 'staging'}<Lazy load={stageBarPart} />{/if}
<div class="wrap">
  <SimpleBar />
  <Walk />
  <ThisThat />
  <InAppCard />
  <header>
    <div class="toprow">
      <!-- The save chip is also the first-screen door to Your privacy (AGT-246). -->
      {#if memory.active}
        <button type="button" class="chip tailored" id="saveChip" aria-haspopup="dialog" onclick={() => privacy.open()}><span class="nw">🧠 Tailored to you ·</span> <span class="nw">this browser only <span class="chipgo" aria-hidden="true">›</span></span></button>
      {:else if core.has}
        <button type="button" class="chip tailored" id="saveChip" aria-haspopup="dialog" onclick={() => privacy.open()}><span class="nw">🧬 Your style ·</span> <span class="nw">this browser only <span class="chipgo" aria-hidden="true">›</span></span></button>
      {:else if pocket.on}
        <!-- #121: with Pal's Pocket on, something is kept, so the chip says where it stays. -->
        <button type="button" class="chip tailored pocketon" id="saveChip" aria-haspopup="dialog" onclick={() => privacy.open()}>Nothing leaves your phone unless you move <span class="nw">it <span class="chipgo" aria-hidden="true">›</span></span></button>
      {:else if pocket.last}
        <!-- 🕒 The last 3 prompts are kept, so it never says nothing is saved. -->
        <button type="button" class="chip tailored" id="saveChip" aria-haspopup="dialog" onclick={() => privacy.open()}><span class="nw">🕒 Last 3 prompts ·</span> <span class="nw">this phone only <span class="chipgo" aria-hidden="true">›</span></span></button>
      {:else if points.list.length}
        <button type="button" class="chip tailored" id="saveChip" aria-haspopup="dialog" onclick={() => privacy.open()}><span class="nw">💾 Save points ·</span> <span class="nw">here only <span class="chipgo" aria-hidden="true">›</span></span></button>
      {:else}
        <button type="button" class="chip" id="saveChip" aria-haspopup="dialog" onclick={() => privacy.open()}>Nothing is saved <span class="chipgo" aria-hidden="true">›</span></button>
      {/if}
      <button type="button" class="carsw" id="carSwitch" role="switch" aria-checked={car.on} aria-label="Car mode" onclick={() => car.enter()}><span aria-hidden="true">🚗</span></button>
      <!-- Home Screen web apps have no browser bar, so this is the refresh button too. -->
      <button type="button" class="verpill" id="versionPill" data-state="checking" aria-live="polite"><span class="ic" aria-hidden="true">↻</span><span id="versionText">Checking...</span></button>
    </div>
    <!-- .intro groups the title, Pal's seat and description, so Start here can halo them as one. -->
    <div class="intro">
    <!-- Title row (v2.1.125): the JumblePal wordmark and Crumple Pal's seat. Pal (lib/pal.js) hops from here to
         the active step; his seat stays reserved while he's away, so the title never shifts. -->
    <div class="titlerow">
      <h1 class="wordmark">{#each 'Jumble'.split('') as c, i}<span class="l" style="--i:{i}">{c}</span>{/each}<span class="palword">{#each 'Pal'.split('') as c, i}<span class="l" style="--i:{i + 6}">{c}</span>{/each}</span></h1>
      <span class="palseat sxh" id="palSeat" aria-hidden="true"></span>
    </div>
    <!-- Classic theme only (v2.1.127): the original waveform + lines logo, where Pal surfs in (lib/cameo.js). -->
    <svg class="wave sxh" id="classicWave" viewBox="0 0 340 30" aria-hidden="true" focusable="false">
      <g class="v">
        <rect style="--i:0" x="0" y="11" width="4" height="8" rx="2"/><rect style="--i:1" x="8" y="6" width="4" height="18" rx="2"/>
        <rect style="--i:2" x="16" y="2" width="4" height="26" rx="2"/><rect style="--i:3" x="24" y="8" width="4" height="14" rx="2"/>
        <rect style="--i:4" x="32" y="4" width="4" height="22" rx="2"/><rect style="--i:5" x="40" y="10" width="4" height="10" rx="2"/>
        <rect style="--i:6" x="48" y="5" width="4" height="20" rx="2"/><rect style="--i:7" x="56" y="1" width="4" height="28" rx="2"/>
        <rect style="--i:8" x="64" y="7" width="4" height="16" rx="2"/><rect style="--i:9" x="72" y="11" width="4" height="8" rx="2"/>
        <rect style="--i:10" x="80" y="9" width="4" height="12" rx="2"/><rect style="--i:11" x="88" y="12" width="4" height="6" rx="2"/>
        <rect style="--i:12" x="96" y="13" width="4" height="4" rx="2"/>
      </g>
      <g class="t">
        <rect style="--i:0" x="112" y="4" width="200" height="4" rx="2"/>
        <rect style="--i:1" x="112" y="13" width="228" height="4" rx="2"/>
        <rect style="--i:2" x="112" y="22" width="140" height="4" rx="2"/>
      </g>
    </svg>
    <p class="lede sxh"><span>Every great answer starts with a good first step.</span> <span>Say what's on your mind, jumbled is fine, and shape it into the prompt that gets you going in any AI.</span></p>
    </div>
  </header>

  <!-- 🧭 The trail (Package C2): Jumble → Questions → Cooking → Prompt → Extras, a strip at the top on phones, a left rail on iPad and computer. -->
  <div class="sx"><JourneyStrip /></div>
  <BigGuide />

  <!-- 🎮 Pick your path (AGT-298): Guide me, Cards, Simple, Regular. Right on top of the words box, and gone once a build starts. -->
  <ModeTabs />
  <form id="form" class="field hero" novalidate>
    <!-- First time? up top (v2.1.117): pops in once Start here's halo is done, until Got it. -->
    <div class="sx"><FirstTime onopen={() => firstRun.start(true)} /></div>
    <label for="thoughts" class="herolabel">What's on your mind?</label>
    <div class="voice" id="voiceRow">
      <!-- Talk it out (AGT-2): the browser's own speech-to-text, only where the browser has it. -->
      <MicButton />
      {#if ui.simple}<button type="button" class="bigtype" id="bigType" onclick={bigType}><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="2.5" y="6" width="19" height="12" rx="2.5"/><path d="M6 10h1M9.5 10h1M13 10h1M16.5 10h1M7.5 14h9"/></svg>Type it</button>{/if}
      {#if ui.simple && pocket.last?.prompts.length}<button type="button" class="biglast" id="simpleLast" aria-haspopup="dialog" onclick={() => pocket.showLasts()}>My last prompts</button>{/if}
      <!-- #129 follow-up: Paste sits beside Talk it out; this break only shows with File voice note (app.css). -->
      <span class="vbreak" aria-hidden="true"></span>
      <!-- The Voice Memos shortcut: the main way to talk where there's no speech-to-text, otherwise behind dev tools. -->
      <a class="btnlink sxh" class:away={shortcutAway} id="talkLink" href="shortcuts://run-shortcut?name=Speak%20to%20Prompt">{hasSpeech ? 'Voice Memos shortcut' : 'Talk it out'}</a>
      <button type="button" class="getlink nosc sxh" class:away={shortcutAway} id="noShortcut" onclick={noShortcut}>No shortcut?</button>
      <a class="filelink" id="fileLink" href="shortcuts://run-shortcut?name=File%20Voice%20Note" hidden>🗂️ File voice note</a>
      <div id="pasteWrap" class="pastewrap" hidden>
        <button type="button" class="pastebtn" id="bannerPaste">📋 Paste</button>
        {#if DEV && core.dev}<button type="button" class="pastebtn devpaste" id="pasteImprove">🛠️ Paste for Improve this app</button>{/if}
        <p id="pasteHelp" hidden>Safari will show a small Paste button. Tap it to bring the full transcript in.</p>
      </div>
    </div>
    <!-- 💾 Save points (AGT-125): the two used last, See all, and the quiet heads-up. Nothing here until there is one. -->
    <div class="sx"><SavePointRow /></div>
    <RoundBanner place="form" />
    <DraftNote />
    <div class="ideabox">
      <CookStyle />
      <textarea id="thoughts" autocomplete="off" placeholder="What's on your mind? Messy is fine."></textarea>
      <div class="ideas gone sxh" id="ideas">
        <i class="blob b1"></i><i class="blob b2"></i>
        <div class="panel" id="ideasPanel">
          <!-- Pal's crumpled notes (v2.1.125): a coral "Pal's pick" sticker with a tiny winking Pal. -->
          <span class="palpick" aria-hidden="true"><PalIcon name="pal-wink" size={18} />Pal's pick</span>
          <div class="ideas-top"><span>Swipe for ideas, or tap to type</span><button type="button" class="ideas-pause" id="ideasPause" aria-pressed="false">Pause</button></div>
          <div class="ideas-track" id="ideasTrack" aria-hidden="true"></div>
          <div class="ideas-bottom"><span id="ideasCat"></span><button type="button" class="ideas-try" id="ideasTry">Try this one</button></div>
        </div>
      </div>
      <button type="button" class="ideas-show sxh" id="ideasShow" hidden>💡 Show ideas</button>
      <div class="sx"><StartHere /></div>
    </div>
    <!-- 👻 Prompt strength sits just under the box again (12/10 fold-in): its own slim row, kept even when empty, so the belt never moves. -->
    <div class="sx"><GhostCoach /></div>
    <!-- ✂️ Sliders set themselves (AGT-31). Right under the box, above the belt: lower down, the dock covers it and the guess
         would go in unseen. Not in an .sx: Simple shows it too. -->
    <AutoTune />
    <!-- 🗂️ Pal's Pocket (#121): 📌 Save for later while it's on, or the drop-in link's turn-on nudge. -->
    <div class="sx"><PocketSave onopen={() => pocketUi.open('heads')} /></div>
    <!-- 🧰 Tool belt (Package B1, #29): 🧭 Start · ⚡ Find · ✨ Boost · 📎 Context · ⚙️ Auto right under the box, one pouch open at a time. -->
    <div class="sx"><ToolBelt ontour={() => firstRun.start(true)} onguide={openGuide} /></div>
    <div class="sx"><StuckNudge /></div>
    <div class="sx"><ThreadCard /></div>
    <div class="sx"><PasteCard /></div>
    <div class="sx"><GrabSniff /></div>
    <SecretCard />
    <p id="handoff" class="handoff" hidden>Your transcript came in from the shortcut. Check it, then tap Write my prompt.</p>
    <Notice where="form" />
    <div class="row buildrow">
      <!-- B3 shapeshifting dock: the mid-page Build my prompt button is gone. Write my prompt (#build) lives in the dock at the bottom (NextDock.svelte). -->
      <div class="sx"><WriterPicker /></div>
      <div class="starterwrap sxh"><StartHelper /><AskDoor /></div>
    </div>
    <div class="sx"><KeyNudge place="form" /></div>
    <div class="helpers sxh">
      <!-- 🧰 Quiet footer row (Package B2, #29): Move, Privacy, Share and Something went wrong? as one row of
           symbol + one word. Simple left it 12/29: it's a tab on top of the words box now. First time? and Not sure where to start? live in the belt's 🧭 Start pouch now. -->
      <div class="quietlinks" id="quietRow" role="group" aria-label="More on this page">
        <button type="button" class="getlink qtool" id="moveDeviceBtn" aria-label="Move to another device" onclick={() => moveDev.open()}><span aria-hidden="true">📲</span><b>Move</b></button>
        <button type="button" class="getlink qtool" id="privacyLink" aria-label="Your privacy" onclick={() => privacy.open()}><span aria-hidden="true">🛡️</span><b>Privacy</b></button>
        <button type="button" class="getlink qtool" id="shareLinkBtn" aria-label="Share JumblePal" onclick={() => share.open()}><span aria-hidden="true">📤</span><b>Share</b></button>
        <ReportIssue place="front" />
      </div>
    </div>
    <div class="tracker" id="buildTrack" hidden>
      <ol aria-label="Progress"><li data-step="prep">Prep</li><li data-step="ask">Ask</li><li data-step="write">Write</li><li data-step="finish" hidden>Finish</li></ol>
      <div class="progress" id="buildProg"><div class="bar"></div></div>
      <div class="nums" aria-live="off"><div><b class="el">0:00</b><small>elapsed</small></div><div class="right"><b class="left">0:00</b><small class="leftlbl">estimated left</small></div></div>
      <p class="detail"></p>
      <div class="timestrip" hidden></div>
      <QuickSwitch />
    </div>
    <!-- Right under the tracker, where your eyes already are (Kevin 11/14: "very small and I almost missed it") -->
    <p id="stayTip" class="staytip" role="note" hidden><span aria-hidden="true">✋</span> <b>Stay on this page until it's done.</b> Refreshing or leaving stops your prompt.</p>
    <p id="buildStatus" class="buildstatus" role="status"></p>
    <p id="wakeTip" class="hint" hidden>Keep this tab open while it works, so your screen doesn't lock and pause it.</p>
  </form>

  <section class="card" id="qa" hidden>
    <RoundBanner place="qa" />
    <UsedFacts place="qa" />
    <ChatBuilder />
    <p id="qaStatus" class="buildstatus" role="status"></p>
  </section>

  <section class="card" id="result" hidden aria-live="polite">
    <h2 id="resultHead">Your prompt is ready</h2>
    <div class="sx"><ProMoment /></div>
    <div class="tracker" id="resultTrack" hidden>
      <ol aria-label="Progress"><li data-step="prep">Prep</li><li data-step="ask">Ask</li><li data-step="write">Write</li><li data-step="finish" hidden>Finish</li></ol>
      <div class="progress" id="resultProg"><div class="bar"></div></div>
      <div class="nums" aria-live="off"><div><b class="el">0:00</b><small>elapsed</small></div><div class="right"><b class="left">0:00</b><small class="leftlbl">estimated left</small></div></div>
      <p class="detail"></p>
      <div class="timestrip" hidden></div>
    </div>
    <!-- While the prompt is being written (#50, #51): the ⚡ Quick version chip, and next to it the
         Save as context offer when Read spotted background worth keeping. Outside #resultTrack on
         purpose: Rework rounds redraw that from saved HTML. -->
    {#if ui.hold}
      <HoldCard />
    {/if}
    {#if ui.build}<div class="waitrow" id="waitRow"><QuickSwitch place="result" /><ContextNudge place="wait" /></div>{/if}
    <p id="madeBy" class="madeby"></p>
    <div class="sx"><KeyNudge place="result" /></div>
    <Notice where="result" />
    <p id="repairNote" class="repairnote" role="status" hidden></p>
    <p id="gapNote" class="repairnote" role="status" hidden></p>
    <div id="gapAsk" class="gapask" hidden></div>
    <p id="numWarn" class="numwarn" role="status" hidden></p>
    <RoundBanner place="result" />
    {#if ui.ready}<UsedFacts place="result" />{/if}
    <QualityCheck />
    <p id="gradeNote" class="gradenote" role="status" hidden></p>
    <p id="chatName" class="chatname" hidden></p>
    <p id="categoryLine" class="chatname" hidden>Category: <b id="categoryName"></b></p>
    <!-- Results plate (Package C1, SPEC LOCKED 12/08): your note up top as a collapsible with its title, then the results belt
         (🔊 Hear · ✨ Glow · 🩻 X-ray · 🧠 Remember · 📝 Notes, XrayBar.svelte), the prompt as a preview with Show the whole prompt,
         then the recipe card. Hear, Glow and X-ray stay in plain view (Kevin, Test lab 11/15: #33's closed row "will never be looked at"). -->
    <div class="sx"><NoteCard /></div>
    <div class="sx"><XrayBar /></div>
    <!-- 📝 Notes pouch: both ways to copy your note and Save to Notes. Always in the page (app.js wires its buttons at start), shown when its holster is open. -->
    <div class="rpouch sxh" id="notesPouch" hidden={ui.resultPouch !== 'notes'}>
      <div class="finish">
        <div class="row secondary">
          <button type="button" id="copyNote">Copy prompt + my note</button>
          <button type="button" id="copyNoteOnly">Copy my note only</button>
        </div>
        <p class="hint notehint" id="noteHint">Prompt + my note gives your AI the full picture: your prompt first, then your note as background. Handy when you want it thorough.</p>
      </div>
      <div class="keep" id="keepBox">
        <p class="keephead">Want a record of this?</p>
        <div class="row">
          <button type="button" id="saveNote">Save to Notes</button>
          <button type="button" id="saveShare" class="linkish" hidden>Share instead</button>
          <a id="shortcutLink" href="shortcuts://" hidden aria-hidden="true" tabindex="-1">Run shortcut</a>
        </div>
        <p id="keepStatus" class="status"></p>
      </div>
    </div>
    <!-- 🧠 Remember pouch: "Remember for next time?" when there's something new (it opens by itself), otherwise what Remember is. -->
    <div class="rpouch sxh" id="rememberPouch" hidden={ui.resultPouch !== 'remember'}>
      {#if memory.active && memory.suggestions.length}
        <MemorySuggest />
      {:else if memory.active}
        <p class="rmline" id="rememberNone">🧠 Nothing new to remember from this one. {memory.facts.length ? `You've got ${memory.facts.length} saved; change them in ⚙️ Options, Facts about you.` : 'Next time, things you keep explaining show up here to save.'}</p>
      {:else}
        <p class="rmline">🧠 Remember lets JumblePal keep a few facts about you (on this phone only), so you stop explaining them every time.</p>
        <button type="button" id="rememberOn" onclick={() => memory.setOn(true)}>Turn on Remember</button>
      {/if}
    </div>
    <div class="sx"><LazyPart load={xrayPart} name="X-ray" want={xray.show} drop={() => { xray.show = false; }} /></div>
    <textarea id="output" readonly aria-label="Your prompt"></textarea>
    <div class="sx"><OutputMore /></div>
    <!-- 🗂️ Pocket row (v2.1.179): 🗂️ Pocket · N and 📌 Keep in Pocket on every finished prompt; kept only on a tap (v2.1.176). -->
    <div class="sx"><PocketKeep onopen={() => pocketUi.open()} /></div>
    <!-- 💾 Make a save point, or what this prompt changed in the one that's on, and Send the whole save point too (AGT-125). -->
    <div class="sx"><SavePointCard /></div>
    <!-- ☑️ Copy both (Package C2): long notes only, Copy prompt adds your original note under the prompt. -->
    <div class="sx"><CopyBoth /></div>
    <!-- 📋 Recipe card + 🔧 Under the hood (Package E1), under the prompt (C1) -->
    <div class="sx"><RecipeCard /></div>
    <div class="sx"><MoveCard /></div>
    <div class="sx"><CantSee /></div>
    <!-- Walk me through it (AGT-169): only for hands-on jobs. -->
    <div class="sx"><WalkThrough /></div>
    <!-- Where's it going? (AGT-89): only when your words name a text, email, checklist, or spreadsheet. -->
    <div class="sx"><GoesTo /></div>
    <!-- ⚡ Quick Find links (#103): only for a prompt built in find mode. -->
    <div class="sx"><FindLinks /></div>
    <!-- Copy prompt, Open in (ChatGPT, Claude, Gemini, Perplexity) and New prompt live in the Next step dock (NextDock.svelte, #17).
         The other copy sits right under the prompt (#18); Report and Remember for next time? come after it. -->
    <!-- Your note, both ways to copy it and Save to Notes moved up into the results plate (C1). -->
    <p id="status" class="status openstatus" role="status"></p>
    <!-- Answer was off? (AGT-62): shows after a copy or Open in. -->
    <FixChips />
    <!-- The prompt finished before the offer was answered: it waits here, under the result (#50). -->
    <ContextNudge place="done" />
    <ReportIssue />
    <!-- Tip jar (AGT-18): last of the result extras, so Something went wrong? stays right under the copy row. -->
    <TipBanner />
    {#if DEV}
    <div class="devrow sxh" id="devRow" hidden={!core.dev}>
      <p class="devhead">🛠️ Dev tools <span>only you see these</span></p>
      <div class="row">
        <button type="button" id="copyGrader">Copy for grader check</button>
        <button type="button" id="copyAll">Copy full result</button>
      </div>
    </div>
    {/if}
  </section>

  <details class="key sxh" id="keyPanel">
    <summary>Unlock smarter prompts (free, 1 minute)</summary>
    <div class="keybody">
      <p>A key lets Gemini ask you follow-up questions first, so your prompt starts with the full picture. It's free and takes about a minute:</p>
      <KeyCatcher />
      <details class="lock" id="keyStepsHelp">
      <summary>Show me the steps</summary>
      <ol class="keysteps">
        <li>Open <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">Google AI Studio</a> and sign in with any Google account.</li>
        <li>Accept the terms if it asks. If a key is already there, use that one. If not, tap <b>Create API key</b>.</li>
        <li>Tap the copy button next to the key. New keys start with AQ.</li>
        <li>Come back and tap <b>Paste my key</b> (or paste it below, tick <b>Remember my key</b>, and tap <b>Check key</b>).</li>
      </ol>
      </details>
      <label for="gkey" class="hint">Gemini API key</label>
      <input id="gkey" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Paste your key">
      <label class="check"><input type="checkbox" id="remember"> Remember my key in this browser</label>
      <div class="row">
        <button type="button" class="primary" id="checkKey">Check key</button>
        <button type="button" id="removeKey">Remove key</button>
      </div>
      <p id="keyStatus" role="status"></p>
      <details class="lock">
        <summary>Optional: lock your key to this site</summary>
        <p>If your key ever leaked, it would only work here. In <a href="https://console.cloud.google.com/apis/credentials" target="_blank" rel="noopener">Google Cloud Credentials</a>, open your key. Under <b>Application restrictions</b> choose <b>Websites</b> and add <code>{location.origin}/*</code>. Under <b>API restrictions</b> choose <b>Generative Language API</b>. Save.</p>
      </details>
      <p>Your key goes only to Google, never to this site. Remembering saves the key only, never your words. On Google's free tier, Google may use what you send to improve its products.</p>
    </div>
  </details>

  <details class="key sxh" id="moreOpts">
    <summary>More options</summary>
    <div class="morebody">
      <!-- #114 (SPEC LOCKED 12/11): tabs so More options stops being one long scroll. Everyday · Look · 🛠️ Dev (Dev only with
           dev tools on), the last tab remembered. Every control is in the page the whole time (app.js wires several by id
           once), so a tab only hides the others; nothing about how a control works changed, they just moved. -->
      <div class="moretabs" role="tablist" aria-label="More options">
        <button type="button" role="tab" id="moreTabEveryday" aria-selected={moreTabNow === 'everyday'} aria-controls="morePanelEveryday" tabindex={moreTabNow === 'everyday' ? 0 : -1} onclick={() => setMoreTab('everyday')} onkeydown={tabKeys}>Everyday</button>
        <button type="button" role="tab" id="moreTabLook" aria-selected={moreTabNow === 'look'} aria-controls="morePanelLook" tabindex={moreTabNow === 'look' ? 0 : -1} onclick={() => setMoreTab('look')} onkeydown={tabKeys}>Look</button>
        {#if DEV}<button type="button" role="tab" id="moreTabDev" hidden={!core.dev} aria-selected={moreTabNow === 'dev'} aria-controls="morePanelDev" tabindex={moreTabNow === 'dev' ? 0 : -1} onclick={() => setMoreTab('dev')} onkeydown={tabKeys}>🛠️ Dev</button>{/if}
      </div>
      <div class="morepanel" role="tabpanel" id="morePanelEveryday" aria-labelledby="moreTabEveryday" hidden={moreTabNow !== 'everyday'}>
        <div class="how">
          <p class="sub">How it works</p>
          <ol>
            <li><b>Dump it.</b> Type or talk. No need to be clear.</li>
            <li><b>Answer a few taps.</b> With a key, Gemini asks what's missing.</li>
            <li><b>Paste it.</b> Copy your prompt into ChatGPT, Claude, Gemini, or any AI.</li>
          </ol>
          <p class="hint">Talk it out runs the Speak to Prompt shortcut: record in Voice Memos, copy the transcript, and it brings you back here to paste. Afterward it takes you back to Voice Memos to move or delete the recording.</p>
        </div>
        <details class="memo" id="memoGuide">
        <summary>No shortcut? Use Voice Memos by hand</summary>
        <ol>
          <li>Open <b>Voice Memos</b> and tap the red button. Ramble as long as you want, then tap it again to stop.</li>
          <li>Tap the <b>three dots</b> on your recording (or press and hold it), then <b>Copy Transcript</b>. If it isn't there yet, wait a few seconds for the transcript to finish.</li>
          <li>Come back here, press and hold the text box, and tap <b>Paste</b>.</li>
        </ol>
        <p>Needs iOS 18 or later on an iPhone 12 or newer. The transcript is made on your phone.</p>
      </details>
        <HearSpeed />
        {#if DEV}
        <div class="stats devonly">
          <label class="check"><input type="checkbox" id="devTools" bind:checked={core.dev} onchange={() => core.saveDev()}> Show my dev tools</label>
          <p class="hint">Adds <b>Improve this app</b> to Not sure where to start?, and <b>Write with</b> under Build my prompt. For building the app, not for everyday users.</p>
        </div>
        {/if}
        <!-- 🧭 Launchpad recents (#109): Clear recents. -->
        <div class="stats">
          <button type="button" id="clearRecents" disabled={!recents.list.length} onclick={clearRecents}>🧹 Clear recents{recents.list.length ? ` (${recents.list.length})` : ''}</button>
          <p class="hint">The tiles in 🧭 Start and ⭐ Your usuals in Guide me: your last guided picks, pins included. Saved on this browser only, just the name of each pick, never your words.</p>
        </div>
        <div class="stats">
          <label class="check"><input type="checkbox" id="ideasToggle" bind:checked={ideas.on} onchange={() => ideas.saveOn()}> Show my Ideas tab</label>
          <p class="hint">A 💡 button opens a side panel to log bugs, ideas, and faster ways while you use the app, then send them to JumblePal (or, with dev tools on, copy them all into one Fix session for Claude). Saves only what you type there, in this browser.</p>
        </div>
        <div class="stats">
          <button type="button" id="memoryDoor" onclick={openFacts}>🧠 Tailored to you</button>
          <p class="hint">Facts about you, and your style, are in ⚙️ Options under Fine-tune now. This takes you there.</p>
        </div>
        {#if DEV}
        <div class="stats devonly">
          <label class="check"><input type="checkbox" id="statsToggle"> Show run stats and daily usage</label>
          <p class="hint">For testing. Saves timings and counts on this device, never your words. Turning it off deletes them.</p>
          <label class="runpass" for="runPass">Run log pass</label>
          <input type="password" id="runPass" autocomplete="off" spellcheck="false" placeholder="Paste your run log pass" value={runPass}
                 onchange={(e) => saveRunPass(e.currentTarget.value)}>
          <p class="hint" id="runPassInfo">{runPass ? 'Pass saved on this browser only. Runs go to your run log.' : 'The run log only takes runs that carry your pass (the RUN_TOKEN secret in Cloudflare). Paste it once; it stays on this browser only.'}</p>
        </div>
        {/if}
        <!-- Live has no dev tools, so Use my Notes shortcuts (#mine only, AGT-263) stays here there. -->
        {#if !DEV}{@render mineRow()}{/if}
      </div>
      <div class="morepanel" role="tabpanel" id="morePanelLook" aria-labelledby="moreTabLook" hidden={moreTabNow !== 'look'}>
        <SimplePick />
        <WalkPick />
        <ThemePicker />
        <div class="stats">
          <label class="check"><input type="checkbox" id="beltHintsToggle" bind:checked={ui.beltHints} onchange={() => { try { localStorage.setItem('stp-belt-hints', ui.beltHints ? '1' : '0'); } catch (e) {} }}> Show tool hints</label>
          <p class="hint">The small line under each tool on the belt (how to begin, quick searches...). Turn it off once you know your way around. With it off, press and hold a tool to see its hint.</p>
        </div>
      </div>
      {#if DEV}
      <div class="morepanel" role="tabpanel" id="morePanelDev" aria-labelledby="moreTabDev" hidden={moreTabNow !== 'dev'}>
        <div class="stats gradersrc" id="graderSrc" hidden={!core.dev}>
          <p class="srchead">Grader on this device</p>
          <div class="seg" role="group" aria-label="Grader source">
            <button type="button" id="srcLive" aria-pressed="true">Live</button>
            <button type="button" id="srcDraft" aria-pressed="false" disabled>Draft</button>
          </div>
          <p class="hint" id="srcInfo">Using Live.</p>
          <div class="row">
            <button type="button" id="draftPaste">Paste draft link</button>
            <button type="button" id="draftCopy" disabled>Copy draft link</button>
            <button type="button" id="draftClear" class="linkish" disabled>Clear draft</button>
          </div>
          <p class="hint">For grading sessions: a draft link from Claude swaps in new lessons and grader rules here only, with no push. Everyone else keeps Live.</p>
          <p class="srchead">Grader bench</p>
          <div class="row">
            <button type="button" id="benchRun">Run grader bench</button>
            <button type="button" id="benchCopy" disabled>Copy bench results</button>
          </div>
          <p class="hint" id="benchInfo">Grades the same fixed prompts with the grader above and compares with Claude's answer key. Uses your Gemini key, a few small calls.</p>
          <div id="benchOut" class="benchout" hidden></div>
          <!-- Flow bench folds away (Kevin 11/14: "compress this since it isn't being actively used"). Closed on every load; the row shows the last run's date. -->
          <details class="benchfold" id="flowFold">
          <summary><span class="srchead">Flow bench</span> <small id="flowSum">Not in use. Tap to open.</small></summary>
          <div class="benchbody">
          <div class="row">
            <button type="button" id="flowRun">Run flow bench</button>
            <button type="button" id="flowCopy" disabled>Copy for Claude</button>
            <button type="button" id="flowReveal" class="linkish" disabled>Copy reveal</button>
            <button type="button" id="flowRetry" class="linkish" disabled>Rerun failed notes</button>
          </div>
          <p class="hint" id="flowInfo">Runs the 5 hardest notes through the old flow and the new flow, then gives Claude the pairs blind. About 10 Flash writes and 5 minutes; keep this screen open. Rerun failed notes redoes only the ticked notes.</p>
          <div id="flowOut" class="benchout" hidden></div>
          </div>
          </details>
          <!-- 🧪 Context bench (v2.1.183, AGT-295 step 3): how much of My context the writer should get, and whether Embedding beats a plain cut. -->
          <details class="benchfold" id="cbFold">
          <summary><span class="srchead">Context bench</span> <small id="cbSum">How much My context should the writer get?</small></summary>
          <div class="benchbody">
          <div class="row">
            <button type="button" id="cbRun">Run context bench</button>
            <button type="button" id="cbCopy" disabled>Copy results</button>
            <button type="button" id="cbReset" class="linkish">Start over</button>
          </div>
          <p class="hint" id="cbInfo">6 made-up asks, one made-up My context, 7 rows (no context, 600, plain 1,200, Embedding 1,200, all of it, all with no context for the grader, and all on Flash). Flash-Lite writes, the other Flash-Lite grades every row, and row G has Gemini Decision 2 grade the same prompts next to it. About 114 writes, 114 grades and 114 quick Decision 2 checks on your key, one at a time, roughly 25 to 35 minutes; a reload picks up where it stopped.</p>
          <div id="cbOut" class="benchout" hidden></div>
          </div>
          </details>
          <p class="srchead">Bench builder</p>
          <div class="row">
            <button type="button" id="bbBuild">Build bench cases</button>
            <button type="button" id="bbRunSc" disabled>Run bench shortcut</button>
            <button type="button" id="bbPaste" disabled>Paste results</button>
          </div>
          <div class="row">
            <button type="button" id="bbCopy" disabled>Copy for answer key</button>
            <button type="button" id="bbRetry" class="linkish" disabled>Rerun failed</button>
          </div>
          <p class="hint" id="bbInfo">Makes new grader bench cases: 6 notes get Read, Clean, and the fact ledger here, then one tap hands every write to the STP Bench Runner shortcut (ChatGPT, Cloud, On-Device). Paste results brings them back for Polish, the phone adds 2 seeded flaws, and Copy for answer key shows up at 8 of 8.</p>
          <div id="bbOut" class="benchout" hidden></div>
        </div>
        {#if DEV && core.dev}<Lazy load={linkLabPart} />{/if}
        {#if DEV && core.dev && hasSpeech}<Lazy load={micLogPart} />{/if}
        {@render mineRow()}
      </div>
      {/if}
    </div>
  </details>
  {#snippet mineRow()}
      <div class="stats" id="myShortcutsRow" hidden>
        <label class="check"><input type="checkbox" id="myShortcuts"> Use my Notes shortcuts</label>
        <p class="hint">Save to Notes runs <b>Save Voice Note</b>, and a <b>File voice note</b> button shows up top to send a saved note to Claude. Turn on only if both shortcuts are in this browser.</p>
      </div>
  {/snippet}

  {#if DEV}
  <details class="key" id="testLog" hidden>
    <summary id="testLogHead">Run stats</summary>
    <div class="statsbody">
    <h3 class="sub">Today's usage <span class="hint" id="usageReset"></span></h3>
    <div id="usage" class="usage"></div>
    <p class="hint" id="usageSource">Counted from runs on this device while stats were on. If a model says it's out for the day, it's marked used up.</p>
    <h3 class="sub">Runs</h3>
    <pre class="runs" id="testRuns"></pre>
    <div class="row">
      <button type="button" class="primary" id="testCopy">Copy log</button>
      <button type="button" id="testClear">Clear log</button>
    </div>
    <p id="testStatus" class="status" role="status"></p>
    </div>
  </details>
  {/if}

  <LazyPart bind:this={tutorial} load={guidePart} name="the guide" />
  <LazyPart bind:this={moveDev} load={movePart} name="Move to another device" want={sentHere} />
  <LazyPart bind:this={privacy} load={privacyPart} name="Your privacy" want={privacyHere} />
  <ShareCard bind:this={share} />
  <LazyPart load={savePart} name="Save as context" want={savectx.open} drop={() => savectx.close()} />
  <LazyPart load={pointsPart} name="Save points" want={!!points.sheet} drop={() => points.close()} />
  {#if ideas.on}<Lazy load={ideasPart} />{/if}
  {#if __CHANNEL__ === 'staging' && labWanted}<Lazy load={testLabPart} />{/if}
  {#if __CHANNEL__ === 'staging' && pulseWanted}<Lazy load={pulsePart} waiting="Taking Pal's pulse…" />{/if}
  <!-- 📲 Keep your stuff safe (#87, slice 4): one-time Add to Home Screen card after a first save. -->
  <HomeCard />
  <KeyboardCoach />
  <!-- 🗂️ Pocket (#121): the sheet and its toast. Its door is in the bottom dock since v2.1.178 (NextDock.svelte). -->
  <LazyPart bind:this={pocketUi} load={pocketPart} name="Pocket" want={pocket.open || !!pocket.toast} drop={() => { pocket.open = pocket.lasts = false; }} />
  <NextDock />

  {#if ui.simple}<button type="button" class="getlink" id="bigOver" onclick={bigOver}>Start over</button>{/if}
  {#if ui.simple}<button type="button" class="getlink" id="simpleExit" onclick={leaveSimple}>Exit Simple</button>{/if}

  <TipBanner place="foot" />
  <footer id="footer"><span class="linkpair" id="footerLinks"><button type="button" class="getlink" id="privacyFooter" onclick={() => privacy.open()}>🛡️ Your privacy</button><button type="button" class="getlink" id="shareFooter" onclick={() => share.open()}>📤 Share JumblePal</button><button type="button" class="getlink" id="helpFooter" onclick={() => firstRun.start(true)}>🛟 Help · replay Pal's tutorial</button><button type="button" class="getlink" id="tourFooter" aria-label={tour.exploreDone ? "Pal's tour" : `Pal's tour, ${tour.exploreStamped} of ${EXPLORE_STOPS.length} stamps`} onclick={takeTour}>🛂 Tour{tour.exploreDone ? '' : ` ${tour.exploreStamped}/${EXPLORE_STOPS.length}`}</button><button type="button" class="getlink" id="notesFooter" aria-haspopup="dialog" aria-label={`Pal's Field Notes, ${tour.exploreStamped} of ${EXPLORE_STOPS.length} pages${tour.unread.length ? ', new page' : ''}`} onclick={() => fieldNotes.open()}>📓 Field Notes {tour.exploreStamped}/{EXPLORE_STOPS.length}{#if tour.unread.length}<span class="newdot" id="notesNew" aria-hidden="true"> ✨</span>{/if}</button></span> <span id="footerLead">{#if ui.statsOn}Run stats are on: timings and counts (never your words) are saved on this device until you turn them off. {/if}{#if pocket.last}Your last 3 prompts and their notes stay on this phone only. Turn that off at the top of 🗂️ Pocket and they're deleted. Words you haven't built yet stay in this tab for up to 30 minutes.{:else if ui.statsOn}Your words are gone when you close the tab.{:else if points.list.length}Your save points stay in this browser only, until you delete them or they go quiet. Everything else you type stays in this tab for up to 30 minutes.{:else}This site saves nothing. What you type, and your last finished prompt, stay in this tab only, for up to 30 minutes, so a reload doesn't lose them. Close the tab and they're gone.{/if}</span> If you add a Gemini key, your words go to Google to build your prompt, and nowhere else.{#if core.dev && context.usable.length}{' '}<span id="footerContext">Your saved context is on this browser only.</span>{/if}{#if ideas.on && ideas.list.length}{' '}<span id="footerIdeas">Your Ideas tab notes are saved on this browser only.</span>{/if}{#if __DEV_OK__ && lab.visible && Object.keys(lab.results).length}{' '}<span id="footerLab">Your Test lab results are saved on this browser only.</span>{/if}{#if memory.active}{' '}<span id="footerMemory">Your memory (Tailored to you) is saved on this browser only. See, export, or forget it in ⚙️ Options, Facts about you.</span>{/if}{#if core.has || core.old.length}{' '}<span id="footerStyle">Your style is saved on this browser only.</span>{/if}</footer>
</div>
