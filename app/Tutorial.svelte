<script>
  /* 📖 User's guide (v2.1.160, Kevin 12/11): back from retirement as the written, read-at-your-own-pace version
     of the same job Pal's tutorial does. Opened from the 🧭 Start dual button (👋 Take the tour | 📖 User's guide),
     mounted only once asked for. Pal's tutorial is still what plays on a first visit. Reaching the end (Put this note
     in the box, or I'm ready) counts as Got it, so the big First time? button tucks away. F2's Field Notes were
     written from this sheet too. */
  /* First time? Start here: a short walkthrough for brand new people. One practice
     note, picked at random from realistic everyday asks (lib/examples.js), travels
     through every step (messy note, Build, a question, the finished prompt), the
     way the app itself goes from loose scratchpad to clean index card. "Copy this
     note and try it" copies it, closes, and the guide bar (Guide.svelte) walks
     them through pasting it and building their first prompt. Nothing is saved. */
  import { pick } from './lib/examples.js';
  import { firstTime } from './lib/firsttime.svelte.js';
  import { hasSpeech } from './lib/voice.js';
  import { core } from './lib/core.svelte.js';
  import { ui } from './lib/ui.svelte.js';
  const SHORTCUT = 'https://www.icloud.com/shortcuts/391f35e4646d443e92a73e098e0e559b';
  let ex = $state(pick());
  function shuffle() { ex = pick(ex); }

  /* The Talk it out shortcut only runs on iPhone and iPad. */
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
  const appleTouch = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && typeof navigator !== 'undefined' && navigator.maxTouchPoints > 1);
  let dialog;
  export function open() {
    if (!dialog.open) dialog.showModal();
    dialog.querySelector('.sheet').scrollTop = 0;
  }
  function close() { dialog.close(); }

  /* v2.1.160: the old guide bar is retired, so the practice note goes straight into the box, ready for
     Write my prompt. Your own words already there stay, under it. */
  function tryExample() {
    const box = document.getElementById('thoughts');
    const had = box.value.trim();
    box.value = ex.note + (had ? '\n' + had : '');
    box.dispatchEvent(new Event('input', { bubbles: true }));
    finish();
    box.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    box.focus({ preventScroll: true });
  }
  /* The end of the guide counts as Got it. */
  function finish() { firstTime.dismiss(); close(); }
  function openKey() {
    close();
    const panel = document.getElementById('keyPanel');
    panel.open = true;
    panel.scrollIntoView({ block: 'start' });
  }
  /* Show me (v2.1.28): close, bring the Talk it out mic into view, and glow it for a few
     seconds. It doesn't start the mic: the first tap is theirs, so the mic permission
     prompt never shows up by surprise. */
  function showMic() {
    close();
    const mic = document.getElementById('micBtn');
    if (!mic) return;
    mic.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    mic.classList.add('sh-halo');
    setTimeout(() => mic.classList.remove('sh-halo'), 4000);
  }
  /* Tap outside the sheet to close it. */
  function backdrop(e) { if (e.target === dialog) close(); }
</script>

<dialog class="tutorial" id="tutorial" bind:this={dialog} onclick={backdrop} aria-labelledby="tutTitle">
  <div class="sheet">
    <div class="top">
      <h2 id="tutTitle">📖 User's guide</h2>
      <button type="button" class="x" id="tutClose" onclick={close} aria-label="Close">✕</button>
    </div>
    <p class="intro">You say what's on your mind, messy is fine. The app turns it into one clear prompt you paste into ChatGPT, Claude, or Gemini. Here's one example from start to finish, then you can try it yourself.</p>

    <!-- v2.1.28: where the mic works, explain Talk it out: tap, talk, tap the red Stop. -->
    {#if hasSpeech}
    <div class="talk talkhow" id="tutTalk">
      <span class="dot" aria-hidden="true"></span>
      <span>
        <b>Rather talk than type?</b><br>
        Tap <b>Talk it out</b> right above the box and just say what's on your mind. Your words show up in the box as you talk. When you're done, tap the red <b>Tap to stop</b> button at the bottom of the screen. Nothing to install.
        <button type="button" class="inline" id="tutShowMic" onclick={showMic}>Show me where</button>
      </span>
    </div>
    {/if}

    <!-- v2.1.27: where the mic works, Talk it out needs nothing to install, so the shortcut card is dev tools only. -->
    {#if appleTouch && (!hasSpeech || core.dev)}
    <a class="talk" id="tutShortcut" href={SHORTCUT} target="_blank" rel="noopener">
      <span class="dot" aria-hidden="true"></span>
      <span><b>Rather talk than type?</b><br>Get the free Talk it out shortcut</span>
    </a>
    {/if}

    <ol class="flow">
      <li>
        <h3>Dump it</h3>
        <p>Type or talk the way you'd text a friend. This is the kind of note people really write:</p>
        <div class="scratch" id="tutNote" aria-label="Example note">{ex.note}</div>
        <div class="whyok" aria-label="Why messy is fine">
          {#each ex.tags as t}<span>✓ {t}</span>{/each}
          <button type="button" class="inline" id="tutShuffle" onclick={shuffle}>↻ Another one</button>
        </div>
        <p class="aside">The 👻 strength bar under the box fills up as you add things like who it's for or a budget. Tap ✨ Boost on the tool belt for ideas to make it stronger.</p>
      </li>
      <li>
        <h3>Tap Write my prompt</h3>
        <p>It reads your note and figures out what's missing. You'll see how long it usually takes.</p>
        <div class="mock build" aria-hidden="true">
          <span class="btn">Write my prompt</span>
          <span class="track"><i class="on">Read</i><i>Ask</i><i>Write</i><i>Ready</i></span>
        </div>
      </li>
      <li>
        <h3>Answer a quick question or two</h3>
        <p>Tap the answer that fits, or type your own. It only asks what would change the result.</p>
        <div class="mock ask" aria-hidden="true">
          <span class="bubble">{ex.q}</span>
          <span class="chips">{#each ex.chips as c, i}<i class:on={i === 0}>{c}</i>{/each}</span>
        </div>
        <p class="aside">Questions need a free Gemini key (about a minute, more below). No key? You still get a quick prompt right away. <button type="button" class="inline" id="tutKey" onclick={openKey}>Set up my key</button></p>
      </li>
      <li>
        <h3>Copy it into any AI</h3>
        <p>Your messy note comes back as a clear prompt. Tap Copy, then open your AI and paste.</p>
        <div class="card" aria-label="Example prompt">{ex.prompt}</div>
        <div class="mock ais" aria-hidden="true"><i>ChatGPT</i><i>Claude</i><i>Gemini</i></div>
      </li>
    </ol>

    <!-- v2.1.120 (Kevin's Test lab note 12/7: "they should be convinced to get the key is a no brainer"):
         what a free key adds, side by side, with one big button to get it. Gone once a key is in. -->
    {#if !ui.hasKey}
    <section class="keywhy" id="tutKeyWhy" aria-labelledby="tutKeyWhyTitle">
      <h3 id="tutKeyWhyTitle">🔑 What a free key adds</h3>
      <p class="lead">The example above is the full version. It takes a free Gemini key, and it's worth the minute:</p>
      <table class="vs">
        <thead><tr><th scope="col"><span class="sr">What you get</span></th><th scope="col">No key</th><th scope="col" class="yes">Free key</th></tr></thead>
        <tbody>
          <tr><th scope="row">Questions</th><td>Your AI asks them later, back and forth</td><td class="yes">Asked right here, one tap each</td></tr>
          <tr><th scope="row">Your prompt</th><td>A quick starter</td><td class="yes">One complete prompt, made to fit you</td></tr>
          <tr><th scope="row">Quality check</th><td>None</td><td class="yes">Scored and polished for you</td></tr>
          <tr><th scope="row">Cost</th><td>Free</td><td class="yes">Still free</td></tr>
        </tbody>
      </table>
      <ul class="easy">
        <li>✓ $0, no card</li>
        <li>✓ Any Google account</li>
        <li>✓ About 1 minute</li>
        <li>✓ Goes only to Google, never to this site</li>
      </ul>
      <button type="button" class="primary keygo" id="tutKeyGo" onclick={openKey}>Get my free key (1 min)</button>
    </section>
    {/if}

    <details class="extras">
      <summary>Extras you can skip for now</summary>
      <ul>
        <li><b>💡 Ideas</b> in the box: swipe for something to try.</li>
        <li><b>⚡ Find</b> on the tool belt: one-tap searches for food, Amazon, things to do, stores nearby and YouTube.</li>
        <li><b>🧭 Start</b> on the tool belt: Not sure where to start? walks you through a few taps, and 🛂 Pal's tour earns stamps.</li>
        <li><b>📎 Context</b> on the tool belt: save a few facts about you, so every prompt fits you better.</li>
        <li><b>X-ray</b> on your prompt: see which parts came from your words.</li>
        <li><b>🆘 Report</b> at the bottom: tells us what broke. Never your words.</li>
      </ul>
    </details>

    <p class="safe">What you type stays in this tab only. Close the tab and it's gone.</p>
    <div class="actions">
      <button type="button" class="primary" id="tutTry" onclick={tryExample}>Put this note in the box</button>
      <button type="button" id="tutDone" onclick={finish}>I'm ready</button>
    </div>
  </div>
</dialog>

<style>
  .tutorial { border: 0; padding: 0; margin: auto; width: min(560px, calc(100% - 24px)); max-height: calc(100dvh - 24px); border-radius: 18px; background: var(--surface); color: var(--ink); box-shadow: 0 24px 60px -20px rgba(10, 20, 40, 0.55); }
  .tutorial::backdrop { background: color-mix(in srgb, #0b1420 55%, transparent); }
  .sheet { max-height: calc(100dvh - 24px); overflow-y: auto; overscroll-behavior: contain; padding: 20px 18px 18px; display: grid; gap: 14px; }
  .top { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
  h2 { font-family: var(--display); font-size: 26px; line-height: 1.1; letter-spacing: -0.02em; margin: 0; text-wrap: balance; }
  .x { min-height: var(--tap); min-width: var(--tap); padding: 0; border-radius: 999px; border: 0; background: var(--bg); color: var(--muted); font-size: 16px; flex: none; }
  .intro { margin: 0; color: var(--muted); }

  /* Same red record dot as Talk it out, so it reads as the voice way in. */
  .talk { display: flex; align-items: center; gap: 12px; padding: 12px 14px; border-radius: 14px; border: 1px solid var(--line); background: var(--bg); color: var(--ink); text-decoration: none; line-height: 1.35; }
  .talk b { color: var(--accent); }
  .talkhow { align-items: flex-start; }
  .talkhow .dot { margin-top: 2px; }
  .talkhow .inline { display: inline-block; margin-top: 6px; }
  .dot { width: 24px; height: 24px; border-radius: 50%; flex: none; background: var(--record); box-shadow: 0 0 0 4px color-mix(in srgb, var(--record) 18%, transparent); }
  .talk:focus-visible, .x:focus-visible, .inline:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; }

  /* The four steps hang off one line, top to bottom, because they happen in order. */
  .flow { list-style: none; margin: 4px 0 0; padding: 0; counter-reset: step; display: grid; gap: 18px; }
  .flow li { counter-increment: step; position: relative; padding-left: 44px; display: grid; gap: 8px; }
  .flow li::before { content: counter(step); position: absolute; left: 0; top: -2px; width: 30px; height: 30px; border-radius: 50%; display: grid; place-items: center; font-family: var(--display); font-weight: 700; font-size: 15px; background: var(--accent-soft); color: var(--accent); }
  .flow li:not(:last-child)::after { content: ""; position: absolute; left: 14px; top: 34px; bottom: -16px; width: 2px; background: var(--line); }
  h3 { font-family: var(--display); font-size: 18px; margin: 2px 0 0; }
  .flow p { margin: 0; }
  .aside { font-size: 14px; color: var(--muted); }
  .whyok { display: flex; flex-wrap: wrap; gap: 6px 12px; align-items: center; font-size: 13px; color: var(--ok); font-weight: 700; }
  .whyok .inline { font-size: 13px; }

  /* Loose scratchpad in... */
  .scratch { font-size: 15px; line-height: 1.5; padding: 12px 14px; border-radius: 12px; background: var(--bg); border: 1.5px dashed var(--line); color: var(--ink); transform: rotate(-0.8deg); }
  /* ...clean index card out. */
  .card { font-size: 15px; line-height: 1.6; padding: 12px 14px 12px 18px; border-radius: 10px; background: var(--surface); border: 1px solid var(--line); border-left: 4px solid var(--accent);
    background-image: repeating-linear-gradient(to bottom, transparent 0, transparent calc(1.6em - 1px), var(--rule) calc(1.6em - 1px), var(--rule) 1.6em); background-position: 0 12px; }

  .mock { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; font-size: 14px; }
  .mock i { font-style: normal; }
  .btn { background: var(--accent); color: var(--accent-ink); font-weight: 700; border-radius: 12px; padding: 8px 14px; }
  .track { display: inline-flex; gap: 4px; }
  .track i { padding: 4px 8px; border-radius: 999px; background: var(--bg); color: var(--muted); }
  .track i.on { background: var(--accent-soft); color: var(--accent); font-weight: 700; }
  .ask { flex-direction: column; align-items: flex-start; }
  .bubble { background: var(--bubble); border-radius: 14px 14px 14px 4px; padding: 8px 12px; }
  .chips { display: flex; flex-wrap: wrap; gap: 6px; }
  .chips i, .ais i { padding: 5px 12px; border-radius: 999px; border: 1.5px solid var(--line); }
  .chips i.on { background: var(--accent); color: var(--accent-ink); border-color: var(--accent); }
  .ais i { color: var(--accent); font-weight: 700; }
  .inline { min-height: 0; padding: 0; border: 0; background: none; color: var(--brand); font-weight: 700; text-decoration: underline; text-underline-offset: 3px; font-size: inherit; }
  .inline { position: relative; }
  .inline::after { content: ''; position: absolute; inset: -12px -4px; }   /* a 44px tap area, same look */

  /* What a free key adds: a soft accent card so it reads as the one upgrade worth taking. */
  .keywhy { display: grid; gap: 10px; padding: 14px; border-radius: 14px; background: var(--accent-soft); border: 1px solid color-mix(in srgb, var(--accent) 30%, transparent); }
  .keywhy h3 { margin: 0; }
  .keywhy .lead { margin: 0; font-size: 15px; }
  .vs { width: 100%; border-collapse: collapse; font-size: 14px; line-height: 1.35; table-layout: fixed; }
  .vs th, .vs td { text-align: left; vertical-align: top; padding: 7px 6px; border-top: 1px solid color-mix(in srgb, var(--accent) 18%, transparent); }
  .vs thead th { border-top: 0; font-family: var(--display); font-size: 14px; color: var(--muted); }
  .vs thead th:first-child { width: 26%; }
  .vs tbody th { font-weight: 700; color: var(--ink); }
  .vs td { color: var(--muted); }
  .vs .yes { color: var(--ink); font-weight: 700; }
  .vs thead .yes { color: var(--accent); }
  .vs td.yes::before { content: '✓ '; color: var(--ok); }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
  .easy { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 4px 14px; font-size: 13px; font-weight: 700; color: var(--ok); }
  .keygo { width: 100%; min-height: var(--tap); }

  .extras { border-top: 1px solid var(--line); }
  .extras summary { cursor: pointer; font-weight: 700; color: var(--muted); padding: 10px 0; line-height: 24px; }
  .extras ul { margin: 8px 0 0; padding-left: 18px; display: grid; gap: 4px; font-size: 15px; }
  .safe { margin: 0; font-size: 14px; color: var(--ok); font-weight: 700; }
  .actions { display: grid; grid-template-columns: 1fr auto; gap: 10px; position: sticky; bottom: -18px; background: var(--surface); padding: 10px 0 2px; }
  @media (max-width: 379px) { .actions { grid-template-columns: 1fr; } }

  @media (prefers-reduced-motion: no-preference) {
    .tutorial[open] { animation: rise 0.22s cubic-bezier(.2, .8, .2, 1); }
    @keyframes rise { from { opacity: 0; transform: translateY(14px); } }
  }
</style>
