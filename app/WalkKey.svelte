<script>
  /* 🔑 Set it up for them (AGT-297 slice 5, v2.1.201). Kevin 12/27: "I would set it up for them so it would be helping me".
     Everything here talks to the helper holding the phone. Three steps, then three switches (the last 3 prompts one starts off, slice 9), the AIs they use, and Hand it over, which is the
     only thing that saves (walk.handOver). The person who uses the phone never deals with a key.
     iPhone: Safari and the Home Screen app don't share what's saved, so the Home Screen step comes first. The new icon
     opens the address that was on screen when it was added, so while this screen is up in Safari the address is #walk=key:
     the icon opens right here until there's a key, and like any other visit after that (walk.wanted).
     AGT-302 (Kevin 12/29: "instructed to set up again"): in iPhone Safari only that step shows. The key steps fold behind Not adding it? */
  import { tick } from 'svelte';
  import AiChecks from './AiChecks.svelte';
  import LastSwitch from './LastSwitch.svelte';
  import { walk } from './lib/walk.svelte.js';
  import { pocket } from './lib/pocket.svelte.js';
  import { KEY_HASH, setHash, setupStep, keepSetup } from './lib/walkkeep.js';
  import { platform, standalone } from './lib/homecard.svelte.js';
  import { STUDIO, KEY_LOOKS, findKey, readClipboard, checkKey, dropKey } from './lib/keypaste.js';

  const where = platform(navigator.userAgent, navigator.maxTouchPoints);
  const installed = standalone();
  const homeStep = where !== 'desktop';   /* a computer has no Home Screen */
  const n = homeStep ? 1 : 0;
  const move = where === 'ios' && !installed;   /* step 1 is the one to do: the key belongs in the Home Screen app */

  let been = $state(setupStep() === 'paste');   // went to Google, so Paste is the step to do now
  let here = $state(!move || setupStep() === 'paste');   // the key steps show: always, except in iPhone Safari until asked for
  let busy = $state(false);
  let note = $state('');
  let byHand = $state(false);   // the clipboard is blocked: a box to paste into
  let typed = $state('');
  let handBox = $state();
  let remember = $state(true), every = $state(true), last = $state(!!pocket.last), ais = $state([...walk.ais]);

  /* Set once Back has its own stop (lib/back.svelte.js adds one right after the tap), so older stops keep the plain address. */
  $effect(() => {
    if (where !== 'ios' || installed || walk.checked) return;
    const t = setTimeout(() => setHash(KEY_HASH), 600);
    return () => clearTimeout(t);
  });

  async function setUpHere() {
    here = true;
    await tick();
    document.getElementById('setupGet')?.focus();
  }

  function went() { been = true; note = ''; keepSetup('paste'); }

  async function paste() {
    if (busy) return;
    note = '';
    let text = '';
    try { text = await readClipboard(); }
    catch (e) {
      byHand = true;
      note = 'This phone kept the clipboard closed. Press and hold the box below, tap Paste, then tap Check it.';
      await tick(); handBox?.focus();
      return;
    }
    if (!text.trim()) { note = 'Nothing is copied yet. Get the key in step ' + (n + 1) + ', tap the copy button next to it, then come back and tap Paste the key.'; return; }
    check(text);
  }

  async function check(text) {
    if (busy) return;
    const key = findKey(text);
    if (!key) { note = 'That doesn\'t look like a key (' + KEY_LOOKS + '). In Google AI Studio, tap the copy button next to the key, then try again.'; return; }
    busy = true; note = 'Pal is checking it with Google...';
    const res = await checkKey(key, true);
    busy = false;
    /* Also right if they went Back while Google was answering: the first screen still offers setup, and it opens on All set. */
    if (res.ok) { note = ''; typed = ''; byHand = false; walk.unsaved = true; if (walk.step === 'key') window.scrollTo({ top: 0 }); return; }
    dropKey();
    typed = '';
    note = /reach Google/.test(res.why) ? 'Couldn\'t reach Google. Check the internet on this phone, then paste the key again.'
      : /limit/.test(res.why) ? 'Google says to wait a minute. Then paste the key again.'
      : /didn't accept/.test(res.why) ? 'Google said no to that key. In Google AI Studio, tap the copy button next to the key so you get all of it, then paste it again.'
      : /Checking/.test(res.why) || !res.why ? 'Google took too long to answer. Paste the key again.'
      : res.why + ' Try pasting the key again.';
  }
</script>

{#if walk.checked}
  <button type="button" class="every" id="setupRemember" role="switch" aria-checked={remember} onclick={() => { remember = !remember; }}><span class="tick" aria-hidden="true">{remember ? '✓' : ''}</span> Remember the key on this phone</button>
  <button type="button" class="every" id="setupEvery" role="switch" aria-checked={every} onclick={() => { every = !every; }}><span class="tick" aria-hidden="true">{every ? '✓' : ''}</span> Open this way every time</button>
  <LastSwitch id="setupLast" big their value={last} onset={(v) => { last = v; }} />
  <p class="use" id="setupUse"><b>Which AIs do they use?</b> Pal only sends them to these.</p>
  <AiChecks big value={ais} onchange={(l) => { ais = l; }} />
  <button type="button" class="big go" id="setupDone" onclick={() => walk.handOver(remember, every, ais, last)}>Hand it over</button>
{:else}
  <ol class="setup" id="setupSteps">
    {#if homeStep}
      <li id="setupHome" class:now={move && !here}>
        {#if installed}
          <p><b><span aria-hidden="true">✓</span> On the Home Screen</b> You're in the app now. Carry on.</p>
        {:else if where === 'ios'}
          <p><b>Add JumblePal to the Home Screen</b> Tap Share <span aria-hidden="true">⬆️</span> (it may be under ⋯), then Add to Home Screen. If you see Open as Web App, leave it on.</p>
          <p id="setupWhy"><b>Then open the new icon</b> The icon opens as its own app, so the key goes in there, once. This screen picks up there.</p>
        {:else}
          <p><b>Add JumblePal to the Home Screen</b> Tap the browser menu <span aria-hidden="true">⋮</span>, then Add to Home screen or Install app.</p>
        {/if}
      </li>
    {/if}
    {#if here}
    <li>
      <p><b>Get the key</b> Sign in with their Google account and accept the terms. If a key is already there, copy that one. If not, tap Create API key, then copy it.</p>
      <a class="big" class:go={!been} id="setupGet" href={STUDIO} target="_blank" rel="noopener" onclick={went}>Open Google AI Studio</a>
    </li>
    <li class:now={been}>
      <p><b>Paste the key</b> Come back here and tap the button. {where === 'ios' ? 'Then tap Paste on the little bubble. ' : ''}Pal checks it right away.</p>
      <button type="button" class="big" class:go={been} id="setupPaste" disabled={busy} onclick={paste}>{busy ? 'Checking...' : 'Paste the key'}</button>
      {#if note}<p class="note" id="setupNote" role="status">{note}</p>{/if}
      {#if byHand}
        <input id="setupBox" type="password" bind:this={handBox} bind:value={typed} autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Paste it here" aria-label="Paste the key here">
        <button type="button" class="big" id="setupCheck" disabled={busy || !typed.trim()} onclick={() => check(typed)}>Check it</button>
      {/if}
    </li>
    {/if}
  </ol>
  {#if !here}<button type="button" class="skip" id="setupHere" onclick={setUpHere}>Not adding it? Set up here instead</button>{/if}
  <button type="button" class="skip" id="setupLater" onclick={() => walk.notNow()}>Not now</button>
  {#if here}<p class="fine" id="setupFine">Your key goes only to Google, never to JumblePal. On the free plan, Google may use what you send to improve its products.</p>{/if}
{/if}

<style>
  .setup { display: grid; gap: 14px; margin: 0; padding: 0; list-style: none; counter-reset: s; min-width: 0; }
  li { counter-increment: s; display: grid; gap: 12px; min-width: 0; padding: 16px; border: 2px solid var(--line); border-radius: var(--radius-card); background: var(--card); color: var(--ink); }
  li.now { border-color: var(--coral); }
  li p { margin: 0; font-size: 19px; line-height: 1.4; overflow-wrap: anywhere; }
  li b { display: block; font-size: 21px; }
  li > p:first-child b::before { content: counter(s) '. '; }
  .note { font-weight: 600; }
  .use { margin: 0; font-size: 19px; line-height: 1.4; text-align: center; color: var(--ink); }
  .use b { font-size: 21px; }
  .fine { margin: 0; font-size: 17px; line-height: 1.4; text-align: center; color: var(--ink); }
  .big { width: 100%; min-height: 68px; padding: 10px 20px; border-radius: 34px; border: 2.5px solid var(--ink); background: var(--card); color: var(--ink); box-sizing: border-box;
    font-family: var(--font-head); font-size: 22px; font-weight: 600; line-height: 1.2; }
  a.big { display: flex; align-items: center; justify-content: center; text-align: center; text-decoration: none; }
  .big.go { background: var(--cta); border-color: var(--cta); color: var(--on-cta); box-shadow: 0 5px 0 var(--cta-shadow); }
  .big:disabled { opacity: 0.6; }
  #setupBox { width: 100%; min-width: 0; min-height: 64px; box-sizing: border-box; padding: 12px 14px; font-size: 20px; border: 2px solid var(--coral); border-radius: var(--radius-card); background: var(--card); color: var(--ink); }
  .skip { justify-self: center; min-height: 64px; padding: 8px 20px; border: 0; background: none; box-shadow: none; color: var(--ink); font-size: 20px; text-decoration: underline; text-underline-offset: 4px; }
  .every { justify-self: center; display: flex; align-items: center; gap: 12px; min-height: 64px; padding: 8px 16px; border: 0; background: none; box-shadow: none; color: var(--ink); font-size: 20px; text-align: left; }
  .tick { flex: none; display: grid; place-items: center; width: 30px; height: 30px; box-sizing: border-box; border: 2.5px solid var(--ink); border-radius: 8px; font-size: 20px; font-weight: 800; line-height: 1; }
  .every[aria-checked='true'] .tick { background: var(--cta); border-color: var(--cta); color: var(--on-cta); }
  @media (max-width: 359px) { .big { font-size: 20px; padding-left: 12px; padding-right: 12px; } li { padding: 14px 12px; } }
</style>
