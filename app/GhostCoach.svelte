<script>
  /* Ghost Coach: a Prompt Strength meter, updated as you type (the two notes for what's missing
     moved into ✨ Boost on the tool belt in Package B2). All on the phone (lib/coach.js), nothing sent. */
  import { onMount } from 'svelte';
  import { fade } from 'svelte/transition';
  import { assess, LEVELS } from './lib/coach.js';
  import { ms, SPEED } from './lib/motion.js';
  import { kb } from './lib/keyboard.svelte.js';

  let text = $state('');
  let box;

  const a = $derived(assess(text));
  /* #29 (v2.1.42): a calm first screen. The meter and the notes wait for 5 words, typed or pasted. */
  const show = $derived(a.words >= 5);
  const covered = $derived(a.checks.filter((c) => c.hit).map((c) => c.label));

  onMount(() => {
    box = document.getElementById('thoughts');
    const sync = () => { text = box.value; };
    box.addEventListener('input', sync);
    box.addEventListener('stp:changed', sync);   // app.js changed the box (paste, ideas, start over)
    sync();
    return () => { box.removeEventListener('input', sync); box.removeEventListener('stp:changed', sync); };
  });
</script>

<!-- Sits just under the words box in a slim row that's always there, so showing it never moves anything (no layout shift). -->
<div class="edge">
{#if show}
  <!-- The meter is a thin bar under the box; its "make it stronger" notes live in ✨ Boost on the belt (B2). -->
  <div class="coach" id="coach" class:kbaway={kb.open && kb.typing} transition:fade={{ duration: ms(SPEED.reveal) }}>
    <div class="meter" role="meter" aria-label="Prompt strength" aria-valuemin="0" aria-valuemax="5"
         aria-valuenow={a.score} aria-valuetext="{a.score} of 5: {LEVELS[a.score]}{covered.length ? '. Has ' + covered.join(', ') : ''}">
      {#each [0, 1, 2, 3, 4] as i}<span class:on={i < a.score}></span>{/each}
    </div>
    <span class="level" id="coachLevel" class:max={a.score === 5}><span aria-hidden="true">👻</span> {LEVELS[a.score]}{a.score === 5 ? ' ✨' : ''}</span>
  </div>
{/if}
</div>

<style>
  .edge { position: relative; height: 18px; margin: -3px 1px -11px; pointer-events: none; }   /* a fixed slot under the box, filled or not; the negative margins eat the form gap. It starts 9px down, clear of the box's focus ring (5px: 3 wide, 2 off), and takes the same total room as before */
  /* A slim bar under the words box with the level word at the end. */
  .coach { display: flex; align-items: center; gap: 8px; height: 18px; margin: 0 4px; min-width: 0; }
  .coach.kbaway { visibility: hidden; }   /* the keyboard coach bar has it while you type */
  .level { flex: none; font-size: 12px; font-weight: 700; color: var(--muted); white-space: nowrap; transition: color var(--dur-reveal) var(--ease); }
  .level.max { color: var(--ok); }
  .meter { flex: 1 1 auto; display: grid; grid-template-columns: repeat(5, 1fr); gap: 3px; min-width: 0; }
  .meter span { height: 4px; border-radius: 999px; background: var(--line); transition: background var(--dur-reveal) var(--ease); }
  .meter span.on { background: var(--accent); }
  @media (prefers-reduced-motion: reduce) { .meter span, .level { transition: none; } }
</style>
