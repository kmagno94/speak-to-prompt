<script>
  /* Pal's first-run tutorial, levels 1 to 4 (FirstRun.svelte has the card, the hello and the hand-off to the real page).
     Its own file so it isn't in the first load (AGT-149). Nothing picked here is ever saved, the last 3 prompts included. */
  import { onMount } from 'svelte';
  import { ROWS, QUESTION, YOU_PICK, reactTo, defaults, noteFor, promptParts, promptText } from './lib/firstrun.js';
  import { ACT_NAMES, spottedLine, tossedLine, fillerCount } from './lib/show.js';
  import { reduceMotion } from './lib/motion.js';
  import PalIcon from './PalIcon.svelte';

  let { big, onlevel, onturn } = $props();
  const TYPE_MS = reduceMotion ? 0 : 1600;        /* the messy note types itself in about this long */
  const CRUMPLE_MS = reduceMotion ? 300 : 700, ACT_MS = reduceMotion ? 700 : 1100;
  let level = $state(1);
  let picks = $state(defaults());
  let react = $state('');
  let typed = $state('');           // the messy note, as far as it has typed itself
  let answer = $state('');
  let act = $state(0);              // level 3: 0 crumple, 1 to 4 the acts
  let copied = $state(false);
  let timers = [];
  const later = (f, ms) => { const t = setTimeout(f, ms); timers.push(t); return t; };
  const clear = () => { timers.forEach(clearTimeout); timers = []; };
  const order = $derived(big ? [0, 1, 4] : [0, 1, 2, 3, 4]);
  const note = $derived(noteFor(picks));
  const parts = $derived(promptParts(picks, answer));
  onMount(() => { typeNote(); return clear; });

  function go(n) { clear(); level = n; onlevel(n); if (n === 1) typeNote(); if (n === 3) cook(); }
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
</script>

{#if level === 1}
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
      <button type="button" class="go" id="frTurn" onclick={onturn}>Your turn</button>
    </div>
  </div>
{/if}

<style>
  .stage { display: grid; gap: 8px; }
  h2 { margin: 0; font: 700 var(--fs-lg, 20px) var(--font-head); line-height: 1.2; }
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
  :global(.firstrun.big) .frchip, :global(.firstrun.big) .say, :global(.firstrun.big) .react { font-size: 17px; }
  :global(.firstrun.big) .frchip { min-height: 48px; }
  :global(.still) .ball { opacity: 0; }
  @keyframes blink { 50% { opacity: 0; } }
  @keyframes steam { 0%, 100% { opacity: 0.35; transform: translateY(2px); } 50% { opacity: 0.9; transform: translateY(-3px); } }
  @keyframes lob { 0% { opacity: 1; transform: translate(60px, -10px) scale(1.2); } 60% { opacity: 1; transform: translate(10px, -26px); } 100% { opacity: 0; transform: translate(0, 52px) scale(0.7); } }
  @keyframes glow { 0% { box-shadow: 0 0 0 0 color-mix(in srgb, var(--coral) 60%, transparent); } 100% { box-shadow: 0 0 0 6px transparent; } }
</style>
