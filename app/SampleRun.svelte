<script>
  /* "See what a key adds" (AGT-63, slice 1): a short made up build that plays under the unlock card
     on a no key quick result, one step at a time: the messy note, two questions with a chip lighting
     up, the sharper prompt, then Get my free key. All of it is on the page (lib/examples.js SAMPLE):
     nothing is sent or saved. Reduce Motion shows every step at once. Skip jumps to the end.
     Test hook: window.__sampleMs makes every beat that long. */
  import { onDestroy, tick } from 'svelte';
  import { SAMPLE } from './lib/examples.js';
  import { reduceMotion } from './lib/motion.js';
  import { runBeats } from './lib/beats.js';

  let { unlock } = $props();

  /* Each beat: [milliseconds to wait, steps showing, chips lit] */
  const BEATS = [[3000, 2, 0], [2000, 2, 1], [2000, 3, 1], [2000, 3, 2], [2000, 4, 2], [7000, 5, 2]];
  let step = $state(1);
  let lit = $state(0);
  let box = $state();
  let halt = () => {};
  let follow = true;   // keep each new step on screen until you scroll for yourself

  const stop = () => halt();
  const finish = () => { stop(); step = 5; lit = 2; };
  async function reveal() {
    await tick();
    if (follow) box?.lastElementChild?.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'nearest' });
  }
  /* #117: the beat runner lives in lib/beats.js now, shared with Pal's Picture Show clips. */
  function play() {
    halt = runBeats(BEATS, ([, s, l]) => {
      const grew = s !== step;
      step = s; lit = l;
      if (grew) reveal();
    }, '__sampleMs');
  }
  function replay() { stop(); step = 1; lit = 0; follow = true; play(); }
  const mine = () => { follow = false; };
  const moves = ['touchstart', 'wheel', 'keydown'];
  moves.forEach((n) => window.addEventListener(n, mine, { passive: true }));
  onDestroy(() => { stop(); moves.forEach((n) => window.removeEventListener(n, mine)); });
  if (reduceMotion) finish(); else play();
</script>

<div class="run" id="sampleRun" role="group" aria-label="Sample, not your words">
  <div class="top">
    <span class="tag">Sample, not your words</span>
    {#if step < 5}<button type="button" class="link" id="sampleSkip" onclick={() => { finish(); reveal(); }}>Skip</button>{/if}
  </div>
  <div class="beats" aria-live="polite" bind:this={box}>
    <div class="step" data-step="1">
      <b>The messy note</b>
      <p class="bubble">{SAMPLE.note}</p>
    </div>
    {#each SAMPLE.asks as a, i (a.q)}
      {#if step >= i + 2}
        <div class="step" data-step={i + 2}>
          <b>Gemini asks:</b>
          <p>{a.q}</p>
          <ul class="chips">
            {#each a.chips as c (c)}
              <li class:on={lit > i && c === a.pick}>{c}{#if lit > i && c === a.pick}<span class="sr"> (picked)</span>{/if}</li>
            {/each}
          </ul>
        </div>
      {/if}
    {/each}
    {#if step >= 4}
      <div class="step" data-step="4">
        <b>The prompt it writes</b>
        <p class="out">{SAMPLE.prompt}</p>
      </div>
    {/if}
    {#if step >= 5}
      <div class="step cta" data-step="5">
        <b>Want this for your own words?</b>
        <button type="button" class="primary" id="sampleKey" onclick={unlock}>Get my free key</button>
        <button type="button" class="link" id="sampleAgain" onclick={replay}>Replay</button>
      </div>
    {/if}
  </div>
</div>

<style>
  .run { margin-top: 10px; padding: var(--sp-3); border-radius: var(--r-md); background: var(--surface); border: 1px solid var(--line); min-width: 0; }
  .top { display: flex; align-items: center; justify-content: space-between; gap: var(--sp-2); }
  .tag { font-size: 13px; font-weight: 700; color: var(--muted); }
  .top button { min-height: 44px; }
  .beats { display: grid; gap: var(--sp-3); }
  .step { display: grid; gap: 6px; min-width: 0; scroll-margin-bottom: 110px; }
  .step b { font-size: var(--fs-sm); color: var(--ink); }
  .step p { margin: 0; font-size: 15px; line-height: 1.45; color: var(--ink); overflow-wrap: anywhere; }
  .step p.bubble, .step p.out { padding: 10px 12px; border-radius: var(--r-md); background: var(--accent-soft); }
  .step p.out { border: 1.5px solid var(--accent); }
  .chips { display: flex; flex-wrap: wrap; gap: 6px; margin: 0; padding: 0; list-style: none; }
  .chips li { padding: 6px 12px; border-radius: var(--r-pill); border: 2px solid var(--line); font-size: var(--fs-sm); color: var(--muted); }
  .chips li.on { border-color: var(--accent); color: var(--accent); font-weight: 700; }
  .chips li.on::before { content: '✓ '; }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  .cta .primary { width: 100%; }
  @media (prefers-reduced-motion: no-preference) {
    .step { animation: in var(--dur-reveal) var(--ease); }
    @keyframes in { from { opacity: 0; translate: 0 8px; } }
  }
</style>
