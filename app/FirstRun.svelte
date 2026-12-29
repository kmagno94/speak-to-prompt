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
     Nothing typed or picked is saved; the only flag is "stp-firstrun". Reduce Motion: no pops, no typing, no hops. */
  import { onMount, tick } from 'svelte';
  import { firstRun } from './lib/firstrun.svelte.js';
  import { ROWS, QUESTION, YOU_PICK, reactTo, defaults, noteFor, promptParts, promptText } from './lib/firstrun.js';
  import { ACT_NAMES, spottedLine, tossedLine, fillerCount } from './lib/show.js';
  import { tour } from './lib/tour.svelte.js';
  import { firstTime } from './lib/firsttime.svelte.js';
  import { ui } from './lib/ui.svelte.js';
  import { reduceMotion } from './lib/motion.js';
  import PalIcon from './PalIcon.svelte';

  const SNAP_WAIT = reduceMotion ? 250 : 1100;   /* the title's letter snap plays first, then Pal pops out of it */
  const TYPE_MS = reduceMotion ? 0 : 1600;        /* the messy note types itself in about this long */
  const CRUMPLE_MS = reduceMotion ? 300 : 700, ACT_MS = reduceMotion ? 700 : 1100;

  let dlg = $state();
  let level = $state(0);
  let big = $state(false);          // big and simple mode: levels 0, 1, 4 only
  let picks = $state(defaults());
  let react = $state('');
  let typed = $state('');           // the messy note, as far as it has typed itself
  let answer = $state('');
  let act = $state(0);              // level 3: 0 crumple, 1 to 4 the acts
  let copied = $state(false);
  let handedOff = false;
  let timers = [];
  const later = (f, ms) => { const t = setTimeout(f, ms); timers.push(t); return t; };
  const clear = () => { timers.forEach(clearTimeout); timers = []; };

  const order = $derived(big ? [0, 1, 4] : [0, 1, 2, 3, 4]);
  const step = $derived(order.indexOf(level) + 1);
  const note = $derived(noteFor(picks));
  const parts = $derived(promptParts(picks, answer));

  function open() {
    clear(); handedOff = false;
    big = !!ui.simple; level = 0; picks = defaults(); react = ''; typed = ''; answer = ''; act = 0; copied = false;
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

  function go(n) { clear(); level = n; if (n === 1) typeNote(); if (n === 3) cook(); }
  function next() { const i = order.indexOf(level); if (i < order.length - 1) go(order[i + 1]); }

  /* Level 1: the note types itself again on every pick, like someone rambling it out. */
  function typeNote() {
    clear();
    const full = note;
    if (!TYPE_MS) { typed = full; return; }
    typed = '';
    const t0 = Date.now();
    const iv = setInterval(() => {
      const k = Math.min(full.length, Math.ceil(full.length * (Date.now() - t0) / TYPE_MS));
      typed = full.slice(0, k);
      if (k >= full.length) clearInterval(iv);
    }, 40);
    timers.push(iv);
  }
  function pick(row, chip) { picks = { ...picks, [row]: chip }; react = reactTo(chip); typeNote(); }

  /* Level 2: an answer (or Pal's pick) goes straight into the pot. */
  function answerWith(a) { answer = a === YOU_PICK ? QUESTION.answers[0] : a; later(() => go(3), reduceMotion ? 0 : 450); }

  /* Level 3: the crumple, then the 4 acts, then Order up! on its own. */
  function cook() {
    act = 0;
    later(() => { act = 1; }, CRUMPLE_MS);
    for (let i = 2; i <= 4; i++) later(() => { act = i; }, CRUMPLE_MS + ACT_MS * (i - 1));
    later(() => go(4), CRUMPLE_MS + ACT_MS * 4);
  }
  const spot = $derived([picks.who, picks.budget, picks.weird].map((s) => String(s).toLowerCase()));
  const actLine = $derived(act === 1 ? spottedLine(spot) : act === 2 ? tossedLine(fillerCount(note)) : act === 3 ? 'Role, Task, Context, Format take shape' : act === 4 ? "Pal sips... chef's kiss 🤌 Order up!" : 'Scrunch! Into the pot!');

  async function copy() {
    try { await navigator.clipboard.writeText(promptText(picks, answer)); } catch (e) {}
    copied = true;
  }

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
      <div class="acts">
        <button type="button" class="ghost" id="frSkip" onclick={skip}>Skip</button>
        <button type="button" class="go" id="frGo" onclick={next}>Let's go</button>
      </div>
    </div>
  {:else if level === 1}
    <div class="stage" id="frRamble">
      <div class="palsay"><span class="face" aria-hidden="true"><PalIcon name={react ? 'pal-wink' : 'pal-talk'} size={44} /></span>
        <h2 id="frTitle">Normally you just talk. Let's fake one.</h2></div>
      <p class="react" id="frReact" aria-live="polite">{react || 'Tap a chip in each row. A birthday surprise, your way.'}</p>
      {#each ROWS as r (r.key)}
        <div class="row" role="group" aria-label={r.label}>
          <span class="rl">{r.label}</span>
          {#each r.chips as c}<button type="button" class="frchip" data-row={r.key} aria-pressed={picks[r.key] === c} onclick={() => pick(r.key, c)}>{c}</button>{/each}
        </div>
      {/each}
      <div class="note" id="frNote" aria-label="Your pretend note">{typed}<span class="caret" aria-hidden="true"></span></div>
      <div class="acts">
        <button type="button" class="go wide" id="frWrite" onclick={next}>Write my prompt</button>
      </div>
    </div>
  {:else if level === 2}
    <div class="stage" id="frAsk">
      <div class="palsay"><span class="face" aria-hidden="true"><PalIcon name="pal-ask" size={44} /></span>
        <h2 id="frTitle">I'll ask a thing or two</h2></div>
      <p class="say">Only when it helps. Answer, or let me pick.</p>
      <p class="q" id="frQ">{QUESTION.ask}</p>
      <div class="row ans">
        {#each [...QUESTION.answers, YOU_PICK] as a}<button type="button" class="frchip" class:pick={a === YOU_PICK} aria-pressed={answer === a} onclick={() => answerWith(a)}>{a}</button>{/each}
      </div>
    </div>
  {:else if level === 3}
    <div class="stage cook" id="frCook" aria-live="polite">
      <h2 id="frTitle" class="sr">Pal cooks your prompt</h2>
      <div class="potwrap" class:crumple={act === 0}>
        <span class="ball" aria-hidden="true"></span>
        <span class="chef" aria-hidden="true"><PalIcon name="pal-chef" size={64} /></span>
        <svg class="pot" viewBox="0 0 160 110" aria-hidden="true" focusable="false">
          <g class="steam"><path d="M58 30 q-6 -8 0 -16 q6 -8 0 -16" /><path d="M80 26 q-6 -8 0 -16 q6 -8 0 -16" /><path d="M102 30 q-6 -8 0 -16 q6 -8 0 -16" /></g>
          <rect class="rim" x="24" y="40" width="112" height="12" rx="6" />
          <path class="body" d="M32 50 h96 v30 a20 20 0 0 1 -20 20 h-56 a20 20 0 0 1 -20 -20 z" />
        </svg>
      </div>
      <p class="actname" id="frAct" data-act={act}>{act ? ACT_NAMES[act] : 'Scrunch!'}</p>
      <p class="say" id="frActLine">{actLine}</p>
      <span class="actdots" aria-hidden="true">{#each [1, 2, 3, 4] as i}<i class:on={act >= i}></i>{/each}</span>
    </div>
  {:else if level === 4}
    <div class="stage" id="frPlate">
      <div class="palsay"><span class="face" aria-hidden="true"><PalIcon name="pal-chef-cheer" size={44} /></span>
        <h2 id="frTitle">🍽️ Order up!</h2></div>
      <p class="say">Your picks are glowing. Same messy note in, clear prompt out.</p>
      <pre class="plate" id="frPrompt">{#each parts as p}{#if p.glow}<mark>{p.t}</mark>{:else}{p.t}{/if}{/each}</pre>
      <div class="copyrow">
        <button type="button" class="go" id="frCopy" onclick={copy}>{copied ? '✓ Copied' : 'Copy prompt'}</button>
        <span class="point" id="frPoint"><span aria-hidden="true">👈</span> {copied ? 'Then paste it into ChatGPT, Claude, or Gemini.' : "In the app, you tap this and paste it into any AI."}</span>
      </div>
      <div class="acts">
        <button type="button" class="go" id="frTurn" onclick={yourTurn}>Your turn</button>
      </div>
    </div>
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
  .say, .react { margin: 0; font-size: var(--fs-sm, 15px); line-height: 1.4; color: var(--ink); }
  .react { color: var(--muted); min-height: 1.4em; }
  .palsay { display: flex; align-items: center; gap: 10px; }
  .face { width: 44px; height: 44px; flex: none; }
  .row { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
  .rl { flex-basis: 100%; font-size: var(--fs-xs, 12px); font-weight: 700; color: var(--muted); text-transform: uppercase; letter-spacing: 0.04em; }
  .frchip { min-height: 40px; padding: 6px 12px; border-radius: var(--r-pill); border: 1.5px solid var(--card-edge); background: var(--card); color: var(--ink); font: 600 14px var(--font-body); cursor: pointer; }
  .frchip[aria-pressed='true'] { border-color: var(--coral); background: color-mix(in srgb, var(--coral) 14%, var(--card)); }
  .frchip.pick { border-style: dashed; }
  .ans .frchip { min-height: 44px; }
  .q { margin: 4px 0 0; font-weight: 700; }
  .note { min-height: 4.4em; padding: 10px 12px; border-radius: 12px; border: 1.5px dashed var(--card-edge); font-size: 14px; line-height: 1.4; color: var(--muted); }
  .caret { display: inline-block; width: 2px; height: 1em; margin-left: 1px; vertical-align: -2px; background: var(--coral); animation: blink 0.9s steps(1) infinite; }
  .acts { display: flex; justify-content: flex-end; gap: 8px; margin-top: 4px; }
  .acts button, .copyrow button { min-height: 44px; white-space: nowrap; flex: none; padding: 8px 18px; border-radius: var(--r-pill); font: 600 15px var(--font-body); cursor: pointer; }
  .ghost { background: none; border: 1.5px solid var(--card-edge); color: var(--ink); }
  .go { background: var(--coral); border: 0; color: var(--on-coral); }
  .go.wide { flex: 1; min-height: 50px; font-size: 17px; }
  .cook { justify-items: center; text-align: center; min-height: 250px; align-content: center; }
  .potwrap { position: relative; width: 170px; height: 150px; }
  .pot { position: absolute; left: 0; bottom: 0; width: 160px; overflow: visible; }
  .pot .rim, .pot .body { fill: var(--card); stroke: var(--ink); stroke-width: 3; }
  .pot .steam path { fill: none; stroke: var(--muted); stroke-width: 3; stroke-linecap: round; animation: steam 1.4s ease-in-out infinite; }
  .chef { position: absolute; right: -6px; top: 0; width: 64px; height: 64px; }
  .ball { position: absolute; left: 66px; top: 0; width: 26px; height: 26px; border-radius: 50%; background: var(--card); border: 2px solid var(--ink); opacity: 0; }
  .crumple .ball { animation: lob 0.7s ease-in both; }
  .actname { margin: 0; font: 700 var(--fs-md, 17px) var(--font-head); }
  .actdots { display: flex; gap: 6px; }
  .actdots i { width: 8px; height: 8px; border-radius: 50%; background: var(--card-edge); }
  .actdots i.on { background: var(--coral); }
  .plate { margin: 0; padding: 10px 12px; border-radius: 12px; border: 1.5px solid var(--card-edge); background: var(--bg); white-space: pre-wrap; font: 14px/1.45 var(--font-body); }
  .plate mark { background: color-mix(in srgb, var(--coral) 26%, transparent); color: inherit; border-radius: 4px; padding: 0 2px; animation: glow 1.2s ease-out 2 both; }
  .copyrow { display: flex; align-items: center; gap: 10px; }
  .point { font-size: 14px; color: var(--muted); line-height: 1.3; }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
  .big .frchip, .big .say, .big .react { font-size: 17px; }
  .big .frchip { min-height: 48px; }
  .still, .still :global(*) { animation: none !important; transition: none !important; }
  .still .ball { opacity: 0; }
  @keyframes pop { 0% { transform: translateY(30px) scale(0.3) rotate(-12deg); opacity: 0; } 70% { transform: translateY(-6px) scale(1.06); opacity: 1; } 100% { transform: none; } }
  @keyframes blink { 50% { opacity: 0; } }
  @keyframes steam { 0%, 100% { opacity: 0.35; transform: translateY(2px); } 50% { opacity: 0.9; transform: translateY(-3px); } }
  @keyframes lob { 0% { opacity: 1; transform: translate(60px, -10px) scale(1.2); } 60% { opacity: 1; transform: translate(10px, -26px); } 100% { opacity: 0; transform: translate(0, 52px) scale(0.7); } }
  @keyframes glow { 0% { box-shadow: 0 0 0 0 color-mix(in srgb, var(--coral) 60%, transparent); } 100% { box-shadow: 0 0 0 6px transparent; } }
</style>
