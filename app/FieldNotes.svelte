<script>
  /* 📓 Pal's Field Notes (Package F2, SPEC LOCKED 12/10). One crumpled-paper page per Door 1 tour stop (7), written
     from the old scroll-and-read sheet's content (app/Tutorial.svelte, retired in F1): short, casual, no em dashes.
     A page unfolds once its passport stamp is earned (lib/tour.svelte.js); a locked page stays a crumpled ball that
     says "Earn this stamp" and where to get it. Opened from 📓 Field Notes next to 🛂 Tour in the footer.
     Big and simple mode gets bigger text and fewer words (the short line only).
     Nothing new is saved: it reads the passport (stop names only). A page earned since the notes were last opened
     (tour.unread, this tab only) plays its unfold the first time you see it.
     #117 🎬 Pal's Picture Show (SPEC LOCKED 12/16): every page plays its tool's clip on the paper when you tap the
     box (PalClip.svelte), with Ways to use it chips that replay it with a different example. ⚡ Find gets a page
     (N/8). A locked page shows its clip's first frame blurred, Earn this stamp to watch, and 🛂 Take the tour, which
     jumps straight to that page's stop. Anyone with stamps on the old passport sees the camera line once. */
  import { tour, takeTour, EXPLORE_STOPS } from './lib/tour.svelte.js';
  import PalClip from './PalClip.svelte';
  import { ui } from './lib/ui.svelte.js';

  /* Where to earn it, then the page itself: full words for everyone, short words for big and simple mode. */
  const NOTES = {
    start: {
      where: 'Take Pal\'s tour and stop at 🧭 Start.',
      title: 'Know what you need? Start here',
      full: ['Got a call to make, a letter that makes no sense, or a talk you dread? Tap 🧭 Start and pick that starter. Two quick taps, add your own details, and your prompt knows your case.', 'Rather talk than type? Tap Talk it out and just ramble. Messy is fine, that\'s my whole job.'],
      short: 'Tap 🧭 Start, pick a starter, add your details.'
    },
    find: {
      where: 'Take Pal\'s tour and stop at ⚡ Find.',
      title: 'Find it fast',
      full: ['Tap ⚡ Find and pick Food, Amazon, Activity, Find it nearby or YouTube.', 'Say it your way or tap a few quick picks, and one tap opens it with your words filled in.'],
      short: 'Tap ⚡ Find, pick one, say it. One tap opens it.'
    },
    boost: {
      where: 'Take Pal\'s tour and stop at ✨ Boost.',
      title: 'Make it stronger',
      full: ['The 👻 bar under the box fills up as you add things like who it\'s for, a budget or a deadline.', '✨ Boost shows what\'s missing. Tap a chip to add it, or finish one of my sentences.'],
      short: 'Say who it\'s for and your budget. ✨ Boost helps.'
    },
    context: {
      where: 'Take Pal\'s tour and stop at 📎 Context.',
      title: 'Tell me once',
      full: ['Save the stuff you always explain, like your job, your team or your kid\'s allergies.', 'Pick it in 📎 Context and every prompt knows it. It stays on this browser only.'],
      short: 'Save things about you once in 📎 Context.'
    },
    options: {
      where: 'Take Pal\'s tour and stop at ⚙️ Options.',
      title: 'Quick or full',
      full: ['Quick gives you a starter prompt right away, no key needed.', 'The full version asks a question or two and polishes it. It takes a free Gemini key: $0, no card, about 1 minute, and it goes only to Google, never to this site.'],
      short: 'A free key gets you questions and a better prompt.'
    },
    strip: {
      where: 'Take Pal\'s tour and stop at 🗺️ Your map.',
      title: 'Your map',
      full: ['Jumble, Questions, Cooking, Prompt, Extras. The lit step is where you are right now.', 'Once your prompt lands, tap any step to jump back to it.'],
      short: 'The strip up top shows where you are.'
    },
    dock: {
      where: 'Take Pal\'s tour and stop at 👇 The dock.',
      title: 'One button, always the next one',
      full: ['The dock at the bottom changes outfits: Write my prompt, then Next, then Copy prompt.', 'Copy it, open ChatGPT, Claude or Gemini, and paste. That\'s it.'],
      short: 'Tap the big button at the bottom. Then Copy and paste.'
    },
    belt: {
      where: 'Take Pal\'s tour and stop at 🍽️ Results belt.',
      title: 'Extras under your prompt',
      full: ['🔊 Hear it, ✨ Glow-Up, 🩻 X-ray (see which parts came from your words), 🧠 Remember and 📝 Notes.', 'Something went wrong? 🆘 Report tells us what broke, never your words.'],
      short: 'Extras live under your prompt. Tap any.'
    }
  };

  const pages = EXPLORE_STOPS.map((s) => ({ key: s.key, icon: s.icon, name: s.name, ...NOTES[s.key] }));
  const earned = (k) => tour.stamps.includes(k);
  const count = $derived(pages.filter((p) => earned(p.key)).length);
  const big = $derived(!!ui.simple);

  let dialog;
  let fresh = $state([]);       // pages earned since the notes were last opened: they play the unfold once
  let camera = $state(false);   // #117: the one-time camera line, if this is where it shows
  let shown = $state(0);        // bumps each open, so every clip starts fresh on its first frame
  export function open() {
    fresh = tour.readNotes();
    camera = tour.takeCamera();
    shown++;
    if (dialog && !dialog.open) dialog.showModal();
    const sheet = dialog?.querySelector('.sheet'); if (sheet) sheet.scrollTop = 0;
  }
  function close() { dialog.close(); }
  function backdrop(e) { if (e.target === dialog) close(); }
  /* #117: a locked page's 🛂 Take the tour jumps straight to its stop; the bottom one goes to the first locked stop. */
  function goTour(key) { close(); window.scrollTo({ top: 0, behavior: 'auto' }); takeTour(typeof key === 'string' ? key : pages.find((p) => !earned(p.key))?.key); }
</script>

<dialog class="fieldnotes" class:big id="fieldNotes" bind:this={dialog} onclick={backdrop} aria-labelledby="fnTitle">
  <div class="sheet">
    <div class="top">
      <h2 id="fnTitle"><span aria-hidden="true">📓</span> Pal's Field Notes</h2>
      <button type="button" class="x" id="fnClose" onclick={close} aria-label="Close">✕</button>
    </div>
    {#if camera}<p class="cam" id="fnCamera" role="status">Pal got a new camera 📸 {pages.length} new clips to collect.</p>{/if}
    <p class="lead" id="fnCount">{count}/{pages.length} pages{big ? '' : ' unfolded'}. {count < pages.length ? (big ? 'Tour stops unfold them.' : 'Each 🛂 Tour stamp unfolds one.') : 'You found them all!'}</p>
    {#key shown}
    <ol class="pages">
      {#each pages as p, i (p.key)}
        {#if earned(p.key)}
          <li class="page open" class:fresh={fresh.includes(p.key)} data-key={p.key} style="--tilt: {i % 2 ? 0.7 : -0.6}deg">
            <h3><span class="stamp" aria-hidden="true">{p.icon}</span> {p.title}</h3>
            <PalClip tool={p.key} paper chips {big} />
            {#if big}<p>{p.short}</p>{:else}{#each p.full as line}<p>{line}</p>{/each}{/if}
          </li>
        {:else}
          <li class="page locked" data-key={p.key}>
            <div class="lockclip"><PalClip tool={p.key} locked {big} /></div>
            <span class="lockrow">
              <span class="ball" aria-hidden="true">{p.icon}</span>
              <span class="lockwords"><b>Earn this stamp to watch</b>{#if !big}<small>{p.where}</small>{:else}<small>Stop at {p.icon} {p.name} on the tour.</small>{/if}</span>
            </span>
            <button type="button" class="fngo" data-key={p.key} onclick={() => goTour(p.key)}>🛂 Take the tour</button>
          </li>
        {/if}
      {/each}
    </ol>
    {/key}
    <div class="actions">
      {#if count < pages.length}<button type="button" class="primary" id="fnTour" onclick={() => goTour()}>🛂 Take the tour</button>{/if}
      <button type="button" id="fnDone" onclick={close}>Done</button>
    </div>
  </div>
</dialog>

<style>
  .fieldnotes { border: 0; padding: 0; margin: auto; width: min(520px, calc(100% - 24px)); max-height: calc(100dvh - 24px); border-radius: 18px; background: var(--surface); color: var(--ink); box-shadow: 0 24px 60px -20px rgba(10, 20, 40, 0.55); }
  .fieldnotes::backdrop { background: color-mix(in srgb, #0b1420 55%, transparent); }
  .sheet { max-height: calc(100dvh - 24px); overflow-y: auto; overscroll-behavior: contain; padding: 20px 18px 18px; display: grid; gap: 14px; }
  .top { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
  h2 { font-family: var(--display); font-size: 26px; line-height: 1.1; margin: 0; }
  .x { min-height: var(--tap); min-width: var(--tap); padding: 0; border-radius: 999px; border: 0; background: var(--bg); color: var(--muted); font-size: 16px; flex: none; }
  .lead { margin: 0; color: var(--muted); }
  .pages { list-style: none; margin: 0; padding: 0; display: grid; gap: 14px; }

  /* An unfolded page: cream paper with faint fold lines and uneven corners, like Pal's idea notes. */
  .page.open {
    padding: 14px 16px; color: var(--note-ink); background-color: var(--note); border: 1px solid var(--note-edge);
    background-image: linear-gradient(118deg, transparent 0 46%, var(--note-fold) 46% 47%, transparent 47%), linear-gradient(28deg, transparent 0 62%, var(--note-fold) 62% 63%, transparent 63%);
    border-radius: 16px 6px 18px 9px; rotate: var(--tilt); box-shadow: 0 4px 0 var(--note-edge); display: grid; gap: 6px;
  }
  .page h3 { font-family: var(--display); font-size: 18px; margin: 0; display: flex; align-items: center; gap: 8px; }
  .page p { margin: 0; line-height: 1.45; font-size: 15px; }
  .stamp { font-size: 22px; line-height: 1; }

  /* A locked page: still a crumpled paper ball, with where to earn it. */
  .page.locked { display: grid; gap: 10px; padding: 10px 14px; border-radius: 14px; border: 1.5px dashed var(--line); color: var(--muted); }
  .lockrow { display: flex; align-items: center; gap: 12px; }
  .lockclip { pointer-events: none; }
  .fngo { justify-self: start; min-height: var(--tap); border-radius: 999px; }
  .cam { margin: 0; padding: 8px 12px; border-radius: 12px; background: color-mix(in srgb, var(--coral, #e8604c) 14%, transparent); font-weight: 700; }
  .ball { flex: none; width: 44px; height: 44px; display: grid; place-items: center; font-size: 20px; filter: grayscale(1); opacity: 0.7;
    border-radius: 46% 54% 42% 58% / 55% 45% 55% 45%; background: var(--note); border: 1px solid var(--note-edge);
    background-image: linear-gradient(140deg, transparent 0 40%, var(--note-fold) 40% 44%, transparent 44%), linear-gradient(50deg, transparent 0 58%, var(--note-fold) 58% 62%, transparent 62%); }
  .lockwords { display: grid; gap: 2px; }
  .lockwords b { color: var(--ink); }
  .lockwords small { font-size: 14px; line-height: 1.35; }

  .actions { display: grid; grid-template-columns: 1fr auto; gap: 10px; position: sticky; bottom: -18px; background: var(--surface); padding: 10px 0 2px; }
  .actions button { min-height: var(--tap); }
  .actions #fnDone:only-child { grid-column: 1 / -1; }

  /* Big and simple mode: bigger words, one line per page. */
  .big h2 { font-size: 30px; }
  .big .lead, .big .page p, .big .lockwords b { font-size: 20px; }
  .big .page h3 { font-size: 22px; }
  .big .lockwords small { font-size: 18px; }
  .big .actions button, .big .fngo { font-size: 20px; min-height: 64px; }

  @media (prefers-reduced-motion: no-preference) {
    .fieldnotes[open] { animation: fn-rise 0.22s cubic-bezier(.2, .8, .2, 1); }
    @keyframes fn-rise { from { opacity: 0; transform: translateY(14px); } }
    /* Just earned: the page unfolds from a ball. */
    .page.fresh { animation: fn-unfold 0.6s cubic-bezier(.34, 1.56, .64, 1) 0.15s both; transform-origin: top center; }
    @keyframes fn-unfold { from { transform: perspective(600px) rotateX(-75deg) scale(0.4); opacity: 0; } }
  }
</style>
