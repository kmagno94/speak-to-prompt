<script>
  /* 🔗 Link lab (AGT-302), dev tools only: which link opens each AI's app on a real iPhone? Kevin 12/29: "ChatGPT opened url in
     the browser instead of the app". Tap each one from the Home Screen icon, then again in Safari, and report what opened.
     The real buttons (NextDock.svelte) keep today's links until there's a winner. */
  import { onMount } from 'svelte';
  import { standalone } from './lib/homecard.svelte.js';
  const APPS = { ChatGPT: 'chatgpt://', Claude: 'claude://', Gemini: 'googlegemini://', Perplexity: 'perplexity-app://' };
  let rows = $state([]);
  /* Today's links, read off the real buttons, so this never tests an old one (Gemini's differs on iPhone). */
  onMount(() => { rows = Object.keys(APPS).map((name) => ({ name, now: document.querySelector(`#dockMenu a[data-ai="${name}"]`)?.getAttribute('href') || '', app: APPS[name] })); });
</script>

<div class="stats" id="linkLab">
  <p class="srchead">🔗 Link lab</p>
  <p class="hint">Which link opens the AI's app on this phone? <b>A</b> is today's link, <b>B</b> is the same link in this window, <b>C</b> is an app link (it does nothing when the app isn't installed).</p>
  <p class="hint" id="linkLabWhere">You're in: <b>{standalone() ? 'the Home Screen app' : 'a browser tab'}</b>. Try both.</p>
  {#each rows as r (r.name)}
    <div class="lab" role="group" aria-label={r.name}>
      <b>{r.name}</b>
      <a data-ai={r.name} data-way="A" href={r.now} target="_blank" rel="noopener" aria-label="{r.name}, link A">A</a>
      <a data-ai={r.name} data-way="B" href={r.now} rel="noopener" aria-label="{r.name}, link B">B</a>
      <a data-ai={r.name} data-way="C" href={r.app} aria-label="{r.name}, link C">C</a>
    </div>
  {/each}
</div>

<style>
  .lab { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 4px 8px; margin-top: 10px; }
  .lab b { grid-column: 1 / -1; }
  .lab a { display: grid; place-items: center; min-height: 48px; border: 1.5px solid var(--accent); border-radius: 12px; color: var(--accent); font-weight: 700; text-decoration: none; }
</style>
