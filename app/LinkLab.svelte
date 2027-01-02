<script>
  /* 🔗 Link lab (AGT-302), dev tools only: which link opens each AI's app on a real iPhone? Kevin 12/29: "ChatGPT opened url in
     the browser instead of the app". Tap each one from the Home Screen icon, then again in Safari, and report what opened.
     His results 12/29: C for ChatGPT and Perplexity from the Home Screen icon, A everywhere else (lib/openapp.svelte.js).
     Kept to check again when iPhone or an app updates.
     Car mode's My apps (AGT-303) are here too: the links in lib/carapps.js are first guesses until he has tapped them. */
  import { onMount } from 'svelte';
  import { standalone } from './lib/homecard.svelte.js';
  import { AIS } from './lib/ais.js';
  import { APPS as CAR } from './lib/carapps.js';
  const APPS = { ChatGPT: 'chatgpt://', Claude: 'claude://', Gemini: 'googlegemini://', Perplexity: 'perplexity-app://' };
  let rows = $state([]);
  const sets = $derived([['', rows], ['🚗 Car mode apps', CAR.map((a) => ({ name: a.name, now: a.site, app: a.app }))]]);
  /* The website links the real buttons use (Gemini's differs on iPhone, so it's read off the button). */
  onMount(() => { rows = Object.keys(APPS).map((name) => ({ name, now: (name === 'Gemini' && document.getElementById('geminiLink')?.getAttribute('href')) || AIS.find((a) => a.name === name).href, app: APPS[name] })); });
</script>

<div class="stats" id="linkLab">
  <p class="srchead">🔗 Link lab</p>
  <p class="hint">Which link opens the app on this phone? <b>A</b> is the website link, <b>B</b> is the same link in this window, <b>C</b> is an app link (it does nothing when the app isn't installed). From the Home Screen icon, ChatGPT and Perplexity use C. Every other AI uses A. Car mode's apps use C from the Home Screen icon and A in Safari, except Apple Maps, which always uses C.</p>
  <p class="hint" id="linkLabWhere">You're in: <b>{standalone() ? 'the Home Screen app' : 'a browser tab'}</b>. Try both.</p>
  {#each sets as [title, list] (title)}
  {#if title}<p class="srchead">{title}</p>{/if}
  {#each list as r (r.name)}
    <div class="lab" role="group" aria-label={r.name}>
      <b>{r.name}</b>
      <a data-ai={r.name} data-way="A" href={r.now} target="_blank" rel="noopener" aria-label="{r.name}, link A">A</a>
      <a data-ai={r.name} data-way="B" href={r.now} rel="noopener" aria-label="{r.name}, link B">B</a>
      <a data-ai={r.name} data-way="C" href={r.app} aria-label="{r.name}, link C">C</a>
    </div>
  {/each}
  {/each}
</div>

<style>
  .lab { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 4px 8px; margin-top: 10px; }
  .lab b { grid-column: 1 / -1; }
  .lab a { display: grid; place-items: center; min-height: 48px; border: 1.5px solid var(--accent); border-radius: 12px; color: var(--accent); font-weight: 700; text-decoration: none; }
</style>
