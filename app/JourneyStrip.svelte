<script>
  /* The trip at a glance: Speak, Answer, Copy. Reads where the page is from what's on
     screen (the questions card, the result card, the build tracker), so app.js needs no
     extra wiring. Each step has a number or a check, a word, and a short line, so it
     never relies on color alone. */
  import { onMount } from 'svelte';
  import { ui } from './lib/ui.svelte.js';

  let stage = $state('speak');   // speak | answer | copy
  let busy = $state(false);

  function read() {
    const vis = (id) => { const el = document.getElementById(id); return !!el && !el.hidden; };
    const ready = vis('result') && !!document.getElementById('madeBy')?.textContent.trim();
    busy = !ready && (vis('buildTrack') || vis('resultTrack'));
    if (ready || (vis('result') && !vis('resultTrack'))) stage = 'copy';
    else if (vis('qa')) stage = 'answer';
    else if (busy) stage = ui.mode === 'quick' ? 'copy' : 'answer';
    else if (vis('result')) stage = 'copy';
    else stage = 'speak';
  }

  onMount(() => {
    read();
    const mo = new MutationObserver(read);
    for (const id of ['qa', 'result', 'buildTrack', 'resultTrack']) { const el = document.getElementById(id); if (el) mo.observe(el, { attributes: true, attributeFilter: ['hidden'] }); }
    const made = document.getElementById('madeBy'); if (made) mo.observe(made, { childList: true, characterData: true, subtree: true });
    return () => mo.disconnect();
  });

  const order = ['speak', 'answer', 'copy'];
  const skipAnswer = $derived(ui.mode === 'quick' && stage !== 'speak');
  const steps = $derived([
    { key: 'speak', n: 1, word: 'Speak', line: 'Say it messy' },
    { key: 'answer', n: 2, word: 'Answer', line: skipAnswer ? 'Skipped in Quick' : stage === 'answer' && busy ? 'Reading your thoughts…' : 'A few quick taps' },
    { key: 'copy', n: 3, word: 'Copy', line: stage === 'copy' && busy ? 'Writing your prompt…' : 'Take it to any AI' }
  ]);
  const at = $derived(order.indexOf(stage));
  const stepState = (s, i) => (s.key === 'answer' && skipAnswer ? 'skip' : i < at ? 'done' : i === at ? 'now' : 'next');
</script>

<nav class="journey" aria-label="Your progress">
  <ol>
    {#each steps as s, i (s.key)}
      {@const st = stepState(s, i)}
      <li class={st} aria-current={st === 'now' ? 'step' : undefined}>
        <span class="dot" aria-hidden="true">{st === 'done' ? '✓' : st === 'skip' ? '–' : s.n}</span>
        <span class="word">{s.word}<span class="sr">{st === 'done' ? ', done' : st === 'now' ? ', you are here' : st === 'skip' ? ', skipped' : ''}</span></span>
        <span class="line">{s.line}</span>
      </li>
    {/each}
  </ol>
</nav>

<style>
  /* v2.1.125 (Crumple Pal rebrand): three slightly tilted paper tabs; the step you're on is filled coral. */
  .journey { position: relative; }
  ol { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: var(--sp-2); }
  li {
    position: relative; display: grid; grid-template-columns: auto minmax(0, 1fr); align-items: baseline; column-gap: 5px; row-gap: 1px; min-width: 0;
    padding: 10px 10px 11px; border-radius: 12px; background: var(--card); border: 1px solid var(--card-edge); box-shadow: 0 3px 0 var(--card-edge);
    transition: transform var(--dur) var(--ease), background var(--dur) var(--ease);
  }
  li:nth-child(1) { rotate: -2deg; }
  li:nth-child(2) { rotate: 1deg; }
  li:nth-child(3) { rotate: -1deg; }
  .dot { font-family: var(--font-head); font-weight: 700; font-size: var(--fs-md); color: var(--ink); }
  .word { font-family: var(--font-head); font-weight: 600; font-size: var(--fs-md); color: var(--ink); }
  .line { grid-column: 1 / -1; font-size: var(--fs-xs); color: var(--muted); line-height: 1.3; overflow-wrap: anywhere; }
  /* v2.1.126 (Kevin 12/08): the current tab is the deeper coral, so white text, even the small line, clears 4.5:1 in every theme. */
  .now { background: var(--coral-shadow); border-color: var(--coral-shadow); box-shadow: 0 3px 0 color-mix(in srgb, var(--coral-shadow) 70%, var(--ink)); }
  .now .dot, .now .word { color: var(--on-dark); font-weight: 700; font-size: 19px; }
  .now .line { color: var(--on-dark); font-weight: 700; }
  .done .dot { color: var(--ok); }
  .skip { border-style: dashed; }
  .skip .word, .skip .line { text-decoration: line-through; text-decoration-color: color-mix(in srgb, var(--muted) 60%, transparent); }
  /* Classic theme (v2.1.127): the original numbered circles. */
  :global(:root[data-theme='classic']) li { rotate: none; grid-template-columns: 1fr; justify-items: center; text-align: center; padding: 0; background: none; border: 0; box-shadow: none; }
  :global(:root[data-theme='classic']) .dot { width: 32px; height: 32px; border-radius: 50%; display: grid; place-items: center; margin-bottom: 4px; font-size: var(--fs-sm); background: var(--bg); color: var(--muted); border: 2px solid var(--card-edge); }
  :global(:root[data-theme='classic']) .word { font-size: var(--fs-sm); }
  :global(:root[data-theme='classic']) .now .dot { background: var(--classic-step); border-color: var(--classic-step); color: var(--accent-ink); font-size: var(--fs-sm); box-shadow: 0 0 0 5px var(--accent-soft); }
  :global(:root[data-theme='classic']) .now .word, :global(:root[data-theme='classic']) .now .line { color: var(--ink); font-size: var(--fs-sm); }
  :global(:root[data-theme='classic']) .now .line { font-size: var(--fs-xs); font-weight: 400; }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
</style>
