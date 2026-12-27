<script>
  /* 📲 Keep your stuff safe (#87, slice 4): the one-time Add to Home Screen card (lib/homecard.svelte.js).
     It rides just above the dock, so it's seen wherever the save happened (My context or the key panel).
     It reuses #87's home screen icon. */
  import { fly } from 'svelte/transition';
  import { homeCard, platform } from './lib/homecard.svelte.js';
  import { ms, SPEED } from './lib/motion.js';

  const where = typeof navigator !== 'undefined' ? platform(navigator.userAgent, navigator.maxTouchPoints) : 'desktop';
  const icon = import.meta.env.BASE_URL + 'icons/' + (__CHANNEL__ === 'staging' ? 'staging' : 'live') + '-192.png';
  const saved = $derived(homeCard.why === 'key' ? 'your key' : 'your context');
</script>

{#if homeCard.show}
  <div class="home" id="homeCard" role="dialog" aria-labelledby="homeHead" in:fly={{ y: 16, duration: ms(SPEED.reveal) }}>
    <img src={icon} alt="" width="44" height="44" />
    <div class="body">
      <b id="homeHead">📲 Keep {saved} safe</b>
      <p>Add JumblePal to your Home Screen. Safari can clear what you saved after about a week without a visit, but not for apps on your Home Screen.</p>
      {#if where === 'ios'}
        <p class="how" id="homeHow">In Safari, tap Share <span aria-hidden="true">⬆️</span>, then <b>Add to Home Screen</b>.</p>
      {:else if homeCard.install}
        <button type="button" class="primary go" id="homeInstall" onclick={() => homeCard.installNow()}>📲 Add to Home Screen</button>
      {:else if where === 'android'}
        <p class="how" id="homeHow">Tap the browser menu <span aria-hidden="true">⋮</span>, then <b>Add to Home screen</b> or <b>Install app</b>.</p>
      {:else}
        <p class="how" id="homeHow">On your phone, open this page and add it to your Home Screen. On a computer, keep it bookmarked and visit now and then.</p>
      {/if}
      <button type="button" class="ok" id="homeGot" onclick={() => homeCard.close()}>Got it</button>
    </div>
  </div>
{/if}

<style>
  .home {
    position: fixed; z-index: 40; left: max(12px, env(safe-area-inset-left, 0px)); right: max(12px, env(safe-area-inset-right, 0px));
    bottom: calc(96px + env(safe-area-inset-bottom, 0px)); max-width: 520px; margin: 0 auto;
    display: flex; gap: 12px; align-items: flex-start; padding: 14px; border-radius: 18px;
    background: var(--surface); color: var(--ink); border: 1px solid var(--line); box-shadow: 0 18px 40px -18px rgba(10, 20, 40, 0.5);
  }
  img { flex: none; border-radius: 10px; }
  .body { display: grid; gap: 8px; min-width: 0; }
  b { font-family: var(--display); font-size: 17px; }
  p { margin: 0; font-size: 14px; line-height: 1.4; }
  .how { font-weight: 600; }
  .go { min-height: 44px; border-radius: 999px; font-weight: 700; }
  .ok { justify-self: start; min-height: 44px; padding: 6px 18px; border-radius: 999px; font-weight: 700; background: var(--accent-soft); color: var(--ink); border: 1px solid transparent; }
</style>
