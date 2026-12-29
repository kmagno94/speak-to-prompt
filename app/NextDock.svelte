<script>
  /* Next step dock (#17, spec locked 10/28, with the #28 motion kit). A floating pill at the
     bottom that holds the one button you need right now, and it's the only place that button
     lives:
       - Writing your thoughts, and the questions: see Package B3 below (until B3 Build sat under the box and
         the dock only showed its copy once you scrolled past it; the questions had ↻ New · Write my prompt (N of 3) · ⋯).
       - Result: ↻ New · Copy prompt · ⋯ (A1, v2.1.139: New left the menu). ⋯ has Open in ChatGPT, Claude, Gemini, Perplexity.
     Change your words (or Quick or Normal, Your style, My context) after a build and the next
     step is to build again. On a finished prompt that's the 'redo' moment: Copy prompt stays
     (so an accidental word never takes it away) next to Rebuild, and ⋯ still has Open in and
     New prompt (Kevin, 10/28).
     Always on, on every screen. It tucks away while X-ray or a panel is open (B3: no longer for
     the keyboard, it rides on top of it).
     These are the real buttons app.js wires up by id (build, copy, reset, the .openrow links),
     so they stay in the page the whole time; only the moment decides which ones show.
     New prompt (#19) shows a 6 second Undo just above the dock (or the keyboard) that brings
     everything back: your words, and the questions or the finished prompt (app.js keeps that
     snapshot and restores it on "stp-undo"). In memory only.
     Ctrl or ⌘ + Enter in the box builds (#27), for iPad keyboards and computers.
     Package B3, the shapeshifting dock (SPEC LOCKED 12/08): one dock pinned at the bottom for the whole trip,
     the main button always in the same spot. It changes shape with the stage:
       - Jumble: Write my prompt, full width. It's the one #build now (the mid-page button under the box is
         gone; app.js still wires it by id and puts its busy label in ui.buildLabel). 🎤 Talk it out stays by the box.
       - Questions: Skip all · Next, Next named after the next question (lib/qname.js), on the cooking screen
         while the pot simmers. On the last question Next is Write my prompt.
       - Cooking: ⚡ Quick version (#cookQuick, moved here off the pot).
       - Result: ↻ New · Copy prompt · ⋯ (A1).
     It rides on top of the iPhone keyboard (and the keyboard coach bar) while you type, instead of tucking away.
     Exploring mid-cook it steps aside for the cooking pill (Back to Pal).
     E2 (SPEC LOCKED 12/10, dev tools only): the sous-chef act. While the write waits on the STP Flash Backup shortcut
     the cooking dock is 🛠️ Run STP Flash Backup (copies and opens the shortcut, exactly like the old card's
     button), then 📥 Paste result once it's been run (a fresh clipboard read on every tap), with Run again beside it.
     #114 Ending tool belt (SPEC LOCKED 12/11): on a finished prompt the pill is ↻ New · 📝 Save · Copy prompt · ⋯.
     📝 Save (#dockSave, wired in app.js) copies the prompt AND saves the note in one tap. Rule from #33: Save stays out
     in the open, never inside ⋯. 320px phones show 📝 only. Then the AGT-255 strip (#afterCopy) floats just above the
     pill: "Saved and copied" after Save, "Copied" after Copy prompt, with ChatGPT · Claude · Gemini buttons. It stays
     until a new prompt, ✕, one of its buttons, the questions, Share JumblePal, or the Undo toast.
     AGT-297 slice 2 (SPEC LOCKED 12/26): Perplexity joins both lists, for everyone, as a plain link like the rest (the prompt
     never goes in the address); the strip's four buttons sit 2 by 2 on phones. In Walk with Pal only, the AI Pal would use
     goes first with "Pal's pick" and why (lib/palpick.js, word rules on the phone, no AI call). */
  import { onMount } from 'svelte';
  import { kb } from './lib/keyboard.svelte.js';
  import { chat } from './lib/chat.svelte.js';
  import { xray } from './lib/xray.svelte.js';
  import { ideas } from './lib/ideas.svelte.js';
  import { lab } from './lib/testlab.svelte.js';
  import { context } from './lib/context.svelte.js';
  import { savectx } from './lib/savectx.svelte.js';
  import { ui } from './lib/ui.svelte.js';
  import { pocket } from './lib/pocket.svelte.js';
  import { questionName } from './lib/qname.js';
  import { cook } from './lib/cook.svelte.js';
  import { walk } from './lib/walk.svelte.js';
  import { palPick, orderAIs } from './lib/palpick.js';

  let read0 = $state('input');    // what the page shows: 'input' | 'qa' | 'result' | 'redo' (words changed on a finished prompt)
  /* B3: the cooking screen covers the page, so its stage wins: the questions on it, else the cooking. Once the
     prompt is plated the dock is already the Result one, so Copy prompt never waits on the Plated! beat. */
  const moment = $derived(ui.cookScreen && read0 === 'qa' ? 'qa' : ui.cookScreen && !(cook.done && read0 === 'result') ? 'cooking' : read0);
  let menu = $state(false);       // the ⋯ menu
  let more, sheet;
  let undo = $state(null);        // { at } for 6 seconds after New prompt; the snapshot itself lives in app.js
  let undoTimer = 0;
  const UNDO_MS = 6000;

  /* B3: the keyboard no longer sends it away; it rides on top of the keyboard instead (see lift below). */
  const away = $derived(xray.open || ideas.open || lab.open || context.open || savectx.open || ui.cookPill);
  const building = $derived(moment === 'input' || moment === 'redo');   // the next step is Build
  const showBuild = $derived(building);
  const showCopy = $derived(moment === 'result' || moment === 'redo');
  /* E2: the sous-chef act's buttons take the cooking dock (they send the old hand-off card's own acts to app.js). */
  const showSous = $derived(moment === 'cooking' && !!cook.sous && !cook.done);
  const sousSent = $derived(!!cook.sous?.sent);
  const sousAct = (a) => window.dispatchEvent(new CustomEvent('stp-act', { detail: { act: a, where: 'result' } }));
  const showQuick = $derived(moment === 'cooking' && ui.cookQuick && !showSous);
  /* Nothing to show (cooking with no Quick version to switch to, or Plated!): the pill steps aside but the
     page keeps its bottom room, so nothing jumps. */
  const idle = $derived(!showBuild && !showCopy && !showQuick && !showSous && moment !== 'qa');
  /* Questions: Next is named after the next open question; the last one (or all answered) writes the prompt. */
  const nextIdx = $derived(chat.upNext);
  const nextLabel = $derived(chat.done || nextIdx < 0 ? 'Write my prompt' : 'Next: ' + questionName(chat.questions[nextIdx]?.question));
  /* While you type: on top of the keyboard (and the keyboard coach bar when it shows). */
  const lift = $derived(kb.open ? kb.inset + kb.coach + 8 : 0);

  onMount(() => {
    const el = (id) => document.getElementById(id);
    const box = el('thoughts'), form = el('form'), result = el('result'), qa = el('qa');
    /* After a Build, any change to what goes in (your words, Quick or Normal, Your style,
       My context) means the next step is to build again, even with the same words. */
    let built = false, edited = false;
    const read = () => {
      read0 = !result.hidden ? (edited ? 'redo' : 'result') : !edited && !qa.hidden ? 'qa' : 'input';
    };
    const onSubmit = () => { built = true; edited = false; queueMicrotask(read); };
    /* Deferred: a field removed while it has the cursor fires "change" in the middle of a redraw. */
    const onChange = (e) => { if (e.target === box || form.contains(e.target)) { if (built) edited = true; queueMicrotask(read); } };
    form.addEventListener('submit', onSubmit, true);
    form.addEventListener('input', onChange, true);
    form.addEventListener('change', onChange, true);
    box.addEventListener('stp:changed', onChange);
    const watch = new MutationObserver(read);
    [result, qa].forEach((n) => watch.observe(n, { attributes: true, attributeFilter: ['hidden'] }));
    read();

    /* Result reveal (#31, spec locked 10/28): the prompt card slides up (250ms, the motion kit's
       reveal, in app.css), then Copy prompt pulses once per run. With Reduce Motion the card
       fades in and the button gets a quick highlight instead (also app.css). app.js announces a
       finished run with "stp-ready" (showResult), so Undo or flipping rounds (nothing was built)
       stay quiet, and a half-written prompt never pulses. */
    const copyBtn = el('copy');
    let revealedAt = 0, pulseTimer = 0, wasShown = !result.hidden;
    const pulse = () => {
      copyBtn.classList.remove('pulse'); void copyBtn.offsetWidth; copyBtn.classList.add('pulse');
    };
    const endPulse = (e) => { if (e.animationName === 'dockpulse' || e.animationName === 'dockglow') copyBtn.classList.remove('pulse'); };
    copyBtn.addEventListener('animationend', endPulse);
    const shown = () => { if (!result.hidden && !wasShown) revealedAt = Date.now(); wasShown = !result.hidden; };
    const revealWatch = new MutationObserver(shown);
    revealWatch.observe(result, { attributes: true, attributeFilter: ['hidden'] });
    const ran = () => {
      clearTimeout(pulseTimer);
      /* One tick later, so the card's own reveal time is known; then after the slide, never before it. */
      pulseTimer = setTimeout(() => { pulseTimer = setTimeout(pulse, Math.max(0, revealedAt + 260 - Date.now())); }, 0);
    };
    window.addEventListener('stp-ready', ran);

    stopContext = () => { if (built) { edited = true; queueMicrotask(read); } };

    /* New prompt: keep the words for 6 seconds, in memory only. This runs before app.js
       clears the box (a capture listener on the button itself). */
    const reset = el('reset');
    const snap = () => {
      const had = !!box.value.trim() || !result.hidden || !qa.hidden;
      built = false; edited = false;   /* back to the start */
      clearTimeout(undoTimer);
      undo = had ? { at: Date.now() } : null;
      if (undo) undoTimer = setTimeout(() => { undo = null; }, UNDO_MS);
    };
    reset.addEventListener('click', snap, true);
    /* After Undo the questions or prompt are back, so changing anything means build again. */
    /* Deferred until app.js has finished putting things back (that fires its own box events). */
    const undone = () => queueMicrotask(() => { built = true; edited = false; read(); });
    window.addEventListener('stp-undo', undone);
    /* v2.1.39: the tip's questions (Ask me, then rewrite) come up from a finished prompt, so Write my prompt is the next step, even after a Back. */
    window.addEventListener('stp-asking', undone);
    /* Typing something new means you meant it: the Undo goes away. */
    const typed = () => { if (undo && box.value.trim()) { clearTimeout(undoTimer); undo = null; } };
    box.addEventListener('input', typed);
    /* Ctrl or ⌘ + Enter in the box builds, same as tapping Build my prompt. */
    const keys = (e) => {
      if (e.key !== 'Enter' || !(e.metaKey || e.ctrlKey) || e.isComposing || e.target !== box) return;
      e.preventDefault();
      if (!el('build').disabled) form.requestSubmit();
    };
    document.addEventListener('keydown', keys);
    return () => {
      revealWatch.disconnect(); clearTimeout(pulseTimer);
      copyBtn.removeEventListener('animationend', endPulse); window.removeEventListener('stp-ready', ran);
      reset.removeEventListener('click', snap, true); window.removeEventListener('stp-undo', undone); box.removeEventListener('input', typed); document.removeEventListener('keydown', keys);
      clearTimeout(undoTimer);
      watch.disconnect();
      form.removeEventListener('submit', onSubmit, true); form.removeEventListener('input', onChange, true); form.removeEventListener('change', onChange, true);
      box.removeEventListener('stp:changed', onChange);
    };
  });
  /* Picking a My context chip changes what goes in too. */
  let stopContext = null, lastPicks = null;
  $effect(() => {
    const picks = context.picked.join(',');
    if (lastPicks !== null && picks !== lastPicks) stopContext?.();
    lastPicks = picks;
  });

  /* The page, the 💡 / 🧪 buttons and the Guide make room only while the dock shows. */
  $effect(() => {
    document.body.classList.toggle('dock-on', !away);
    return () => document.body.classList.remove('dock-on');
  });
  /* A new moment or tucking away closes the menu. */
  $effect(() => { moment; away; menu = false; });

  /* Close the menu on a tap outside it or Escape. */
  $effect(() => {
    if (!menu) return;
    const outside = (e) => { if (!sheet?.contains(e.target) && !more?.contains(e.target)) menu = false; };
    const esc = (e) => { if (e.key === 'Escape') { menu = false; more?.focus(); } };
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', outside, true); document.removeEventListener('keydown', esc); };
  });
  /* Picking anything in the menu closes it, after the tap has done its job (app.js copies and
     the link opens first). */
  const picked = () => setTimeout(() => { menu = false; }, 0);

  /* Open in your last AI (#22): the main button stays Copy prompt. The AI you opened last is
     listed first under Open in, for this tab only (a variable, nothing saved, gone on reload).
     The order changes after the tap has done its job, so the link opens from where you tapped. */
  const AIS = [
    { name: 'ChatGPT', id: undefined, href: 'https://chatgpt.com/' },
    { name: 'Claude', id: undefined, href: 'https://claude.ai/new' },
    { name: 'Gemini', id: 'geminiLink', href: 'https://gemini.google.com/app' },
    { name: 'Perplexity', id: undefined, href: 'https://www.perplexity.ai/' }
  ];
  let lastAI = $state('');
  /* Walk with Pal only: what you said picks the AI (a prompt from the Pocket has only itself to go by). */
  const pick = $derived(walk.on && showCopy && xray.prompt ? (xray.run, palPick([xray.raw || xray.prompt, ...xray.answers.map((a) => a.answer || '')].join('\n'), walk.ais)) : null);
  const openList = $derived(orderAIs(AIS, lastAI, pick?.ai));
  /* Walk with Pal shows only the AIs they use (setup's checkboxes). Under ⋯ the rest are hidden, not taken out: app.js set Gemini's href once. */
  const shown = (name) => !walk.on || walk.ais.includes(name);
  const stripList = $derived(openList.filter((a) => shown(a.name)));
  const openedIn = (name) => setTimeout(() => { lastAI = name; menu = false; }, 0);
  function shareApp() { menu = false; window.dispatchEvent(new CustomEvent('stp-share')); }
  function saveCtx() { menu = false; window.dispatchEvent(new CustomEvent('stp-act', { detail: { act: 'savectx', where: 'result' } })); }

  /* AGT-255 + #114: the after-copy strip. app.js (and GoesTo) fire "stp-copied" once a copy has worked, with how:
     'copy' (Copy prompt, Copy prompt + my note, Copy paste-ready version), 'saved' (📝 Save shared or ran the shortcut),
     'cancelled' (the share sheet was closed: the prompt is still copied) or 'nosheet' (no share sheet here). */
  const STRIP = {
    copy: '✅ Copied. Now paste it into your AI:',
    saved: '✅ Saved and copied. Paste into:',
    cancelled: 'Copied ✓, save cancelled. Paste into:',
    nosheet: '✅ Copied. Paste it into your notes, then into your AI:'
  };
  let strip = $state(null);       // { how, run } while the strip shows
  let geminiHref = $state(AIS[2].href);
  const stripText = $derived(strip ? STRIP[strip.how] || STRIP.copy : '');
  const hideStrip = () => { strip = null; };
  function stripOpened(name) { setTimeout(() => { lastAI = name; strip = null; }, 0); }
  onMount(() => {
    const copied = (e) => {
      if (!xray.prompt) return;
      geminiHref = document.getElementById('geminiLink')?.getAttribute('href') || AIS[2].href;   /* the same iPhone app swap */
      strip = { how: e.detail?.how || 'copy', run: xray.run };
    };
    window.addEventListener('stp-copied', copied);
    window.addEventListener('stp-share', hideStrip);
    window.addEventListener('stp-ready', hideStrip);
    return () => { window.removeEventListener('stp-copied', copied); window.removeEventListener('stp-share', hideStrip); window.removeEventListener('stp-ready', hideStrip); };
  });
  /* Gone with a new prompt, the questions, a new moment that isn't the finished prompt, or the Undo toast. */
  $effect(() => { if (strip && (xray.run !== strip.run || !xray.prompt || !showCopy || undo)) strip = null; });
  /* It steps aside while the ⋯ menu is open (the menu opens in the same spot), and comes back after. */
  const stripOn = $derived(!!strip && !away && !menu);
  $effect(() => {
    document.body.classList.toggle('aftercopy-on', stripOn);
    return () => document.body.classList.remove('aftercopy-on');
  });
  $effect(() => {
    if (!stripOn) return;
    const esc = (e) => { if (e.key === 'Escape' && !menu) strip = null; };
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  });

  /* Undo: app.js puts back your words and whatever was on screen (questions or the prompt). */
  function undoReset() {
    if (!undo) return;
    clearTimeout(undoTimer);
    undo = null;
    window.dispatchEvent(new Event('stp-undo'));
  }
  /* The 💡 / 🧪 buttons slide up while the Undo shows, so nothing overlaps it. */
  $effect(() => {
    document.body.classList.toggle('undo-on', !!undo);
    return () => document.body.classList.remove('undo-on');
  });
  /* Above the dock (on the keyboard when it's up), or the bottom edge when the dock is away. */
  const undoBottom = $derived(away ? (kb.open ? kb.inset + 12 + 'px' : 'calc(16px + env(safe-area-inset-bottom, 0px))') : kb.open ? lift + 76 + 'px' : 'calc(var(--dock-lift) + 12px)');
  /* ⚡ Quick version: forwards to the Switch to Quick (Read) or the quick chip (Write), like the pot's chip did. */
  function quick() { (document.getElementById('quickSwitch') || document.getElementById('quickChip'))?.click(); }
</script>

{#if undo}
  {#key undo.at}
    <div class="undo" id="undoToast" role="status" aria-live="polite" style="bottom: {undoBottom}">
      <span>Prompt cleared</span>
      <button type="button" id="undoReset" onpointerdown={(e) => e.preventDefault()} onclick={undoReset}>Undo</button>
      <i class="tick" aria-hidden="true" style="animation-duration: {UNDO_MS}ms"></i>
    </div>
  {/key}
{/if}

{#if stripOn}
  <div class="aftercopy" id="afterCopy" data-how={strip.how} role="status" aria-live="polite" style="bottom: {undoBottom}">
    <p class="atext" id="afterCopyText">{stripText}</p>
    {#if pick}<p class="why" id="palWhy"><b>Pal's pick: {pick.ai}.</b> {pick.why}.</p>{/if}
    <div class="ais" class:odd={stripList.length % 2 === 1}>
      {#each stripList as ai (ai.name)}
        <a class="openai stripai" class:pick={pick?.ai === ai.name} data-ai={ai.name} href={ai.name === 'Gemini' ? geminiHref : ai.href} target="_blank" rel="noopener" onclick={() => stripOpened(ai.name)}>{ai.name}{#if pick?.ai === ai.name}<small>Pal's pick</small>{/if}</a>
      {/each}
      <button type="button" class="ax" id="afterCopyClose" aria-label="Close" onclick={hideStrip}>✕</button>
    </div>
  </div>
{/if}

<div class="dock" id="nextDock" class:away class:idle={idle && !away} class:kb={!!lift} data-moment={moment} role="group" aria-label="Next step" aria-hidden={away} inert={away} style={lift ? `bottom: ${lift}px` : undefined}>
  <div class="sheet" id="dockMenu" bind:this={sheet} hidden={!menu || !showCopy} role="menu" aria-label="More">
    <div class="openrow" hidden={!showCopy}>
      <span class="ghead" id="dockOpenHead">Open in</span>
      <!-- Keyed so a reorder moves the same links (app.js wired them once, and sets Gemini's href). -->
      {#each openList as ai (ai.name)}
        <a class="openai" id={ai.id} data-ai={ai.name} href={ai.href} hidden={!shown(ai.name)} target="_blank" rel="noopener" role="menuitem" onclick={() => openedIn(ai.name)}>{ai.name}{#if pick?.ai === ai.name}<small>Pal's pick</small>{/if}</a>
      {/each}
    </div>
    <!-- Save as context (#50): turn this prompt's background into a My context piece. -->
    <div class="grp" hidden={!showCopy}>
      <span class="ghead">Keep for later</span>
      <button type="button" id="dockSaveCtx" role="menuitem" onclick={saveCtx}>🧱 Save as context</button>
    </div>
    <!-- Share JumblePal (v2.1.104): the app itself, never the prompt. Opens ShareCard. -->
    <div class="grp">
      <span class="ghead">Tell a friend</span>
      <button type="button" id="dockShare" role="menuitem" onclick={shareApp}>📤 Share JumblePal</button>
    </div>
  </div>

  <!-- ⚡ Speed lanes (v2.1.182): the warm-up ping found the first Flash-Lite slow, so the build takes the 3.1 lane.
       No tap needed; it sits just over the main button and fades once the prompt lands. -->
  {#if ui.sideRoad && !showCopy}
    <div class="sideroad" id="sideRoad" role="status" aria-live="polite">Pal's taking the side road 🛣️</div>
  {/if}
  <!-- #56 (v2.1.43): the ⚡ Quick version chip moved to the top of the questions card as Skip all questions. -->
  <div class="bar">
    <!-- A1 (v2.1.139): New prompt left the ⋯ menu. ↻ New sits left of Copy prompt (never above it) and shows with the questions and the finished prompt; the 6s Undo covers a mis-tap. It's the one #reset (app.js and the Undo snapshot hang on it); on the questions and Rebuild screens it's just the symbol so the main button keeps its room. -->
    <!-- B3: ↻ New shows with the finished prompt (and Rebuild); the questions get Skip all · Next instead. -->
    <button type="button" class="newbtn" class:compact={moment !== 'result'} id="reset" hidden={!showCopy} aria-label="New prompt" title="New prompt"><span aria-hidden="true">↻</span><span class="w">New</span></button>
    <!-- #114: 📝 Save copies the prompt and saves the note in one tap (app.js wires it). Out in the open, never in ⋯ (#33). -->
    <button type="button" class="savebtn" id="dockSave" hidden={moment !== 'result'} aria-label="Save: copy the prompt and save it as a note" title="Save a note (your prompt stays copied)"><span class="si" aria-hidden="true">📝</span><span class="w">Save</span></button>
    <button type="button" class="primary main copybig" class:alt={showBuild} id="copy" hidden={!showCopy}>Copy prompt</button>
    <!-- B3: the one Write my prompt (#build). app.js sets disabled and the busy label (ui.buildLabel), so Svelte leaves disabled alone. -->
    <!-- 🗂️ Pocket (v2.1.178, Kevin 12/18: "somewhere a little more reachable"): its door sits here by your thumb, left of
         Write my prompt on the main screen, with the count. With a finished prompt it's the 🗂️ Pocket row right under the prompt
         (PocketKeep.svelte, v2.1.179: Kevin didn't want it buried in ⋯, and this row has no room). -->
    {#if moment === 'input'}
      <button type="button" class="pocketbtn" class:on={pocket.on} id="pocketChip" aria-haspopup="dialog" aria-label={pocket.on ? 'Pocket, ' + pocket.n + (pocket.n === 1 ? ' thing' : ' things') : 'Pocket, off'} onclick={() => (pocket.open = true)}>
        <span class="pi" aria-hidden="true">🗂️</span><span class="pw">Pocket</span>
        {#if pocket.on}{#key pocket.n}<b class="badge" id="pocketCount" aria-hidden="true">{pocket.n}</b>{/key}{/if}
      </button>
    {/if}
    <button type="submit" form="form" class="primary main" id="build" hidden={!showBuild}>{ui.buildLabel || (moment === 'redo' ? 'Rebuild' : 'Write my prompt')}</button>
    <button type="button" class="skipq" id="qaSkipDock" hidden={moment !== 'qa' || chat.done} disabled={chat.busy} aria-label="Skip all questions and write my prompt now" onclick={() => chat.finish(true)}>Skip all</button>
    <button type="button" class="primary main" id="qaGo" class:ready={chat.done && !chat.busy} hidden={moment !== 'qa'} disabled={chat.busy || (chat.typing && !chat.done)} onclick={() => chat.next()}>{nextLabel}</button>
    <button type="button" class="primary main" id="cookQuick" hidden={!showQuick} onclick={quick}>⚡ Quick version</button>
    <button type="button" class="skipq" id="sousAgain" hidden={!showSous || !sousSent} onclick={() => sousAct('scrun')}>Run again</button>
    <button type="button" class="primary main" id="sousRun" hidden={!showSous || sousSent} onclick={() => sousAct('scrun')}>🛠️ Run {cook.sous?.name || 'shortcut'}</button>
    <button type="button" class="primary main" id="sousPaste" hidden={!showSous || !sousSent} onclick={() => sousAct('scpaste')}>📥 Paste result</button>
    <button type="button" class="more" id="dockMore" hidden={!showCopy} aria-haspopup="menu" aria-expanded={menu} aria-controls="dockMenu" aria-label="More" bind:this={more} onclick={() => (menu = !menu)}>⋯</button>
  </div>
</div>

<style>
  /* A floating pill on every screen: 16px from the edges on phones, centered (up to 480px) on
     iPad and computers, about 64px tall with 48px buttons, above the home bar. */
  .dock {
    position: fixed; z-index: 35;
    left: max(16px, env(safe-area-inset-left, 0px)); right: max(16px, env(safe-area-inset-right, 0px));
    bottom: calc(16px + env(safe-area-inset-bottom, 0px));
    max-width: 480px; margin: 0 auto;
    transition: opacity var(--dur-fast) var(--ease), translate var(--dur-fast) var(--ease);
  }
  .bar {
    display: flex; gap: 8px; padding: 8px; border-radius: 999px;
    background: color-mix(in srgb, var(--surface) 92%, transparent);
    -webkit-backdrop-filter: blur(14px) saturate(140%); backdrop-filter: blur(14px) saturate(140%);
    border: 1px solid var(--line);
    box-shadow: 0 14px 34px -16px color-mix(in srgb, var(--ink) 55%, transparent), 0 2px 8px -4px color-mix(in srgb, var(--ink) 25%, transparent);
  }
  /* Idle: the box and its Build are in view, so the pill steps aside (the page keeps its room). */
  .dock.idle { opacity: 0; translate: 0 calc(100% + 24px); pointer-events: none; visibility: hidden;
    transition: opacity var(--dur-fast) var(--ease), translate var(--dur-fast) var(--ease), visibility 0s linear var(--dur-fast); }
  /* Tucked away: slides down and fades out (Reduce Motion: it just goes). */
  .dock.away { opacity: 0; translate: 0 calc(100% + 24px); pointer-events: none; visibility: hidden;
    transition: opacity var(--dur-reveal) var(--ease), translate var(--dur-reveal) var(--ease), visibility 0s linear var(--dur-reveal); }

  .bar button { min-height: 48px; border-radius: 999px; }
  .bar button.main { flex: 1 1 auto; min-width: 0; padding: 8px 18px; font-size: var(--fs-md); font-family: var(--display); font-weight: 700; line-height: 1.2;
    white-space: nowrap; overflow: hidden; text-overflow: ellipsis; width: auto; }
  .bar button.main:disabled { opacity: 0.7; }
  /* JumblePal colors (v2.1.92): the dock's one next step is the orange spark, dark text on it.
     The lighter Copy prompt beside Rebuild (.alt) stays city blue. */
  .bar button.main:not(.alt) { background: var(--spark); border-color: var(--spark); color: var(--spark-ink); }
  /* v2.1.125 (Crumple Pal rebrand): Build my prompt is a sticky full-width coral bar, white Fredoka (ink in
     Night desk), a 5px coral shadow under it, and the page fades out behind it. */
  .dock[data-moment='input']::before { content: ''; position: absolute; z-index: -1; left: -16px; right: -16px; bottom: calc(-16px - env(safe-area-inset-bottom, 0px)); height: calc(100% + 56px);
    background: linear-gradient(to bottom, transparent, var(--dock-fade) 45%, var(--bg)); pointer-events: none; }
  /* B3: 9px under it (its 5px shadow plus 4), so its bottom edge lines up with the main button in every other shape. */
  .dock[data-moment='input'] .bar { padding: 0 0 9px; background: transparent; border: 0; box-shadow: none; -webkit-backdrop-filter: none; backdrop-filter: none; }
  .dock[data-moment='input'] .bar button.main { min-height: 56px; font-size: 20px; border-radius: var(--radius-row); background: var(--cta); border-color: var(--cta); color: var(--on-cta); box-shadow: 0 5px 0 var(--cta-shadow); }
  /* Every question answered (#1, idea mvu5bffsox6n): Write my prompt wears the Start here white
     halo, so the next tap is obvious. The ring itself never animates; it pops in once (transform
     only), and with Reduce Motion it just appears. */
  /* v2.1.25 (Test lab: "a little underwhelming"): a real zoom, up to 1.14 with a small bounce,
     then the glow breathes twice and settles on the halo. Reduce Motion: no movement, a thicker
     ring instead. The bar lets it grow past its edge (overflow visible). */
  .bar button.main.ready { position: relative; z-index: 1; box-shadow: 0 0 0 3px #fff, 0 0 0 5px var(--halo-edge), 0 0 30px 10px var(--halo-glow), 0 10px 26px var(--halo-drop); }
  @media (prefers-reduced-motion: no-preference) {
    .bar button.main.ready { animation: readyzoom 640ms cubic-bezier(0.34, 1.56, 0.64, 1) 1, readyglow 1100ms ease-in-out 640ms 2; }
    @keyframes readyzoom { 0% { transform: scale(1); } 40% { transform: scale(1.14); } 70% { transform: scale(0.98); } 100% { transform: scale(1); } }
    @keyframes readyglow {
      0%, 100% { box-shadow: 0 0 0 3px #fff, 0 0 0 5px var(--halo-edge), 0 0 30px 10px var(--halo-glow), 0 10px 26px var(--halo-drop); }
      50% { box-shadow: 0 0 0 5px #fff, 0 0 0 7px var(--halo-edge), 0 0 46px 18px var(--halo-glow), 0 12px 30px var(--halo-drop); }
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .bar button.main.ready { box-shadow: 0 0 0 5px #fff, 0 0 0 7px var(--halo-edge), 0 0 34px 12px var(--halo-glow), 0 10px 26px var(--halo-drop); }
  }
  /* Redo: Copy prompt (the prompt you already have) sits beside Rebuild as the lighter button. */
  .bar button.alt { flex: 0 1 auto; background: transparent; color: var(--accent); border: 1.5px solid var(--accent); box-shadow: none; padding: 8px 14px; }
  .bar button.alt + button.main { padding: 8px 14px; }
  .bar button.newbtn { flex: none; display: inline-flex; align-items: center; justify-content: center; gap: 6px; padding: 8px 14px; background: transparent; color: var(--ink); border: 1.5px solid var(--line); box-shadow: none; font-family: var(--display); font-weight: 700; font-size: var(--fs-md); line-height: 1.2; white-space: nowrap; }
  @media (hover: hover) { .bar button.newbtn:hover { background: var(--accent-soft); } }
  .bar button.newbtn.compact { width: 48px; padding: 0; }
  .bar button.newbtn.compact .w { display: none; }
  /* Under 360 (iPhone SE and smaller): tighter buttons so Copy prompt fits beside ↻ New and ⋯ instead of cutting to Copy pro... (C1 screenshot check). */
  @media (max-width: 359px) { .bar { gap: 6px; } .bar button.main, .bar button.alt + button.main { padding: 8px 10px; font-size: 16px; } .bar button.newbtn { padding: 8px 10px; font-size: 16px; } }
  /* #114 📝 Save: the quiet button next to ↻ New, same shape. 320px phones: just the 📝. */
  /* 🗂️ Pocket's door (v2.1.178): a square as tall as Write my prompt, the word under the icon, the count on its corner. */
  .bar button.pocketbtn { position: relative; flex: none; display: grid; justify-items: center; align-content: center; gap: 1px; width: 60px; min-height: 56px; padding: 4px 0; border-radius: var(--radius-row, 16px); background: var(--surface); color: var(--ink); border: 1.5px solid var(--line); box-shadow: 0 4px 0 var(--line); font-family: var(--display); font-weight: 700; font-size: 12px; line-height: 1.1; }
  .bar button.pocketbtn.on { border-color: color-mix(in srgb, var(--accent) 45%, transparent); background: var(--accent-soft); }
  .bar button.pocketbtn .pi { font-size: 22px; line-height: 1; }
  .bar button.pocketbtn .badge { position: absolute; top: -6px; right: -6px; min-width: 20px; height: 20px; padding: 0 5px; box-sizing: border-box; border-radius: 999px; font-size: 12px; line-height: 20px; color: var(--on-coral); background: var(--coral, var(--accent)); }
  @media (prefers-reduced-motion: no-preference) { .bar button.pocketbtn .badge { animation: pbump var(--dur-reveal) var(--ease); } }
  @keyframes pbump { 50% { transform: scale(1.25); } }
  .bar button.savebtn { flex: none; display: inline-flex; align-items: center; justify-content: center; gap: 5px; padding: 8px 12px; background: transparent; color: var(--ink); border: 1.5px solid var(--line); box-shadow: none; font-family: var(--display); font-weight: 700; font-size: var(--fs-md); line-height: 1.2; white-space: nowrap; }
  @media (hover: hover) { .bar button.savebtn:hover { background: var(--accent-soft); } }
  .bar button.savebtn:global(.landed) { background: var(--accent-soft); border-color: var(--accent); }
  /* With Save beside it, ↻ New and Save give up a little padding so Copy prompt keeps its words. */
  .bar button.newbtn:not(.compact):has(+ .savebtn:not([hidden])) { padding: 8px 12px; }
  @media (max-width: 400px) { .bar button.newbtn:not(.compact):has(+ .savebtn:not([hidden])) { width: 48px; padding: 0; } .bar button.newbtn:has(+ .savebtn:not([hidden])) .w { display: none; } }
  .bar button.savebtn:not([hidden]) + button.main { padding: 8px 12px; }
  /* Under 380 (360 Androids, 375 iPhones, 320): Save is just the 📝, so Copy prompt keeps its words. */
  @media (max-width: 379px) { .bar button.savebtn { width: 48px; padding: 0; } .bar button.savebtn .w { display: none; } }
  @media (max-width: 359px) { .bar button.savebtn:not([hidden]) + button.main { padding: 8px 6px; } }
  /* B3 questions: Skip all is the quiet button left of Next (Next is the main, orange one). */
  .bar button.skipq { flex: none; padding: 8px 16px; background: transparent; color: var(--ink); border: 1.5px solid var(--line); box-shadow: none; font-family: var(--display); font-weight: 700; font-size: var(--fs-md); line-height: 1.2; white-space: nowrap; }
  @media (hover: hover) { .bar button.skipq:hover:not(:disabled) { background: var(--accent-soft); } }
  /* B3: on the cooking screen (questions or the cook) the dock rides above it. */
  :global(html.cooking-screen) .dock { z-index: 67; }
  /* Riding on the keyboard: no slide, it follows the keyboard's edge. */
  .dock.kb { transition: opacity var(--dur-fast) var(--ease); }
  .more { flex: none; width: 48px; padding: 0; font-size: 22px; line-height: 1; font-weight: 700; color: var(--ink); }
  .more[aria-expanded='true'] { background: var(--accent-soft); border-color: transparent; color: var(--accent); }

  /* The ⋯ menu opens above the pill, on the right. */
  .sheet {
    position: absolute; right: 0; bottom: calc(100% + 8px); width: min(280px, 100%);
    display: grid; gap: 4px; padding: 10px; border-radius: 18px;
    background: var(--surface); border: 1px solid var(--line);
    box-shadow: 0 18px 40px -16px color-mix(in srgb, var(--ink) 55%, transparent);
  }
  @media (prefers-reduced-motion: no-preference) {
    .sheet:not([hidden]) { animation: pop var(--dur-fast) var(--ease); transform-origin: bottom right; }
    @keyframes pop { from { opacity: 0; transform: translateY(6px) scale(0.98); } }
  }
  .sheet .openrow, .sheet .grp { display: grid; gap: 2px; }
  /* A line between the groups that show (the first one showing gets none). */
  .sheet > :not([hidden]) ~ .grp:not([hidden]) { border-top: 1px solid var(--line); padding-top: 6px; margin-top: 2px; }
  .ghead { flex-basis: auto; padding: 4px 10px 2px; font-size: 12px; font-weight: 700; letter-spacing: 0.04em; text-transform: uppercase; color: var(--muted); }
  .sheet a, .sheet button {
    display: flex; align-items: baseline; gap: 8px; width: 100%; min-height: 48px; padding: 10px 12px; border-radius: 12px;
    border: 0; background: transparent; color: var(--ink); font-weight: 700; font-size: var(--fs-md); text-align: left; text-decoration: none;
  }
  @media (hover: hover) { .sheet a:hover, .sheet button:hover:not(:disabled) { background: var(--accent-soft); } }
  .sheet small { font-weight: 400; font-size: var(--fs-xs); color: var(--muted); }

  /* AGT-255 + #114: the after-copy strip, just above the pill (same spot as the Undo), centered up to 480px.
     The AI buttons stay city blue and outlined, so the orange Copy prompt stays the one loud thing. */
  .aftercopy {
    position: fixed; z-index: 36; left: max(16px, env(safe-area-inset-left, 0px)); right: max(16px, env(safe-area-inset-right, 0px));
    max-width: 480px; margin: 0 auto; box-sizing: border-box;
    display: grid; gap: 6px; padding: 10px 10px 10px 14px; border-radius: 18px;
    background: var(--surface); color: var(--ink); border: 1px solid var(--line);
    box-shadow: 0 14px 34px -14px color-mix(in srgb, var(--ink) 55%, transparent);
    transition: bottom var(--dur-reveal) var(--ease);
  }
  .aftercopy .atext { margin: 0; font-weight: 700; font-size: var(--fs-sm); line-height: 1.3; }
  .aftercopy .ais { display: flex; gap: 6px; align-items: center; }
  .aftercopy .stripai { flex: 1 1 0; min-width: 0; min-height: 44px; display: inline-flex; align-items: center; justify-content: center; padding: 6px 8px; border-radius: 999px;
    border: 1.5px solid var(--accent); color: var(--accent); background: transparent; font-weight: 700; font-size: var(--fs-sm); text-decoration: none; white-space: nowrap; }
  @media (hover: hover) { .aftercopy .stripai:hover { background: var(--accent-soft); } }
  .aftercopy .ax { flex: none; width: 44px; min-height: 44px; padding: 0; border: 0; border-radius: 999px; background: transparent; color: var(--muted); font-size: 18px; }
  /* Phones, and Walk with Pal everywhere: four buttons 2 by 2, with ✕ up in the corner by the words. */
  @media (max-width: 479px) {
    .aftercopy .ais { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .aftercopy .ax { position: absolute; top: 2px; right: 4px; }
    .aftercopy .atext { padding-right: 40px; min-height: 32px; display: flex; align-items: center; }
  }
  :global(html.walk) .aftercopy { margin-bottom: 10px; }   /* the walk's taller dock */
  :global(html.walk) .aftercopy .ais { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
  :global(html.walk) .aftercopy .ais.odd .stripai:first-child { grid-column: 1 / -1; }   /* three (or one): the first goes full width */
  .openrow a[hidden] { display: none; }
  :global(html.walk) .aftercopy .ax { position: absolute; top: 0; right: 0; width: 64px; min-height: 64px; font-size: 24px; color: var(--ink); }
  :global(html.walk) .aftercopy .atext { padding-right: 56px; min-height: 48px; display: flex; align-items: center; font-size: 20px; }
  :global(html.walk) .aftercopy .why { margin: 0; font-size: 18px; line-height: 1.35; }
  :global(html.walk) .aftercopy .stripai { flex-direction: column; min-height: 64px; font-size: 20px; line-height: 1.15; }
  .stripai small { font-size: 15px; font-weight: 700; }
  .aftercopy .stripai.pick { background: var(--cta); border-color: var(--cta); color: var(--on-cta); }
  @media (hover: hover) { .aftercopy .stripai.pick:hover { background: var(--cta); border-color: var(--cta); color: var(--on-cta); } }
  @media (prefers-reduced-motion: no-preference) {
    .aftercopy { animation: stripin var(--dur-reveal) var(--ease); }
    @keyframes stripin { from { opacity: 0; translate: 0 12px; } }
  }

  /* The 6 second Undo after New prompt (#19): a small dark pill above the dock, centered. */
  .sideroad {
    position: absolute; left: 50%; bottom: calc(100% + 6px); translate: -50% 0; white-space: nowrap; pointer-events: none;
    padding: 3px 12px; border-radius: 999px; font-size: var(--fs-sm); font-weight: 700;
    background: var(--surface); color: var(--ink); border: 1px solid color-mix(in srgb, var(--ink) 18%, transparent);
  }
  @media (prefers-reduced-motion: no-preference) {
    .sideroad { animation: sideroadin var(--dur-reveal) var(--ease); }
    @keyframes sideroadin { from { opacity: 0; translate: -50% 6px; } }
  }
  .undo {
    position: fixed; z-index: 36; left: 50%; translate: -50% 0;
    display: flex; align-items: center; gap: 4px; padding: 4px 4px 4px 18px; border-radius: 999px; overflow: hidden;
    background: var(--ink); color: var(--surface); font-weight: 700; font-size: var(--fs-sm); white-space: nowrap;
    box-shadow: 0 14px 34px -14px color-mix(in srgb, var(--ink) 70%, transparent);
    transition: bottom var(--dur-reveal) var(--ease);
  }
  .undo button { min-height: 44px; padding: 6px 16px; border: 0; border-radius: 999px; background: transparent; color: var(--accent-soft); font-weight: 800; }
  @media (hover: hover) { .undo button:hover { background: color-mix(in srgb, var(--surface) 15%, transparent); } }
  .undo .tick { position: absolute; left: 0; bottom: 0; height: 3px; width: 100%; background: var(--accent-soft); transform-origin: left; opacity: 0.7; }
  @media (prefers-reduced-motion: no-preference) {
    .undo { animation: undoin var(--dur-reveal) var(--ease); }
    @keyframes undoin { from { opacity: 0; translate: -50% 12px; } }
    .undo .tick { animation: undotick linear forwards; }
    @keyframes undotick { to { transform: scaleX(0); } }
  }
</style>
