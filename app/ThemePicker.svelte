<script>
  /* Theme (v2.1.127, Build 2 Part G): three preview cards in More options. Tap to switch; saved on this
     browser only. Each card wears its own theme's tokens (data-theme-preview), so the preview is the real
     colors, not a picture. */
  import { onMount } from 'svelte';
  import { THEMES, currentTheme, setTheme } from './lib/theme.js';
  import PalIcon from './PalIcon.svelte';
  let now = $state('paper');
  onMount(() => {
    now = currentTheme();
    const mq = window.matchMedia ? matchMedia('(prefers-color-scheme: dark)') : null;
    const follow = () => { now = currentTheme(); };
    mq && mq.addEventListener && mq.addEventListener('change', follow);
    return () => mq && mq.removeEventListener && mq.removeEventListener('change', follow);
  });
  function pick(id) { setTheme(id); now = id; }
</script>

<div class="themes" id="themeRow">
  <p class="sub" id="themeHead">Theme</p>
  <div class="swatches" role="group" aria-labelledby="themeHead">
    {#each THEMES as t (t.id)}
      <button type="button" class="swatch" id={'theme-' + t.id} aria-pressed={now === t.id} onclick={() => pick(t.id)}>
        <span class="prev" data-theme-preview={t.id} aria-hidden="true">
          <span class="mini">
            {#if t.id === 'classic'}
              <span class="mt classic">JumblePal</span>
              <svg class="mw" viewBox="0 0 60 12"><g class="v"><rect x="0" y="4" width="2" height="4" rx="1"/><rect x="4" y="1" width="2" height="10" rx="1"/><rect x="8" y="3" width="2" height="6" rx="1"/><rect x="12" y="0" width="2" height="12" rx="1"/><rect x="16" y="4" width="2" height="4" rx="1"/></g><g class="t"><rect x="22" y="2" width="30" height="2" rx="1"/><rect x="22" y="6" width="38" height="2" rx="1"/></g></svg>
            {:else}
              <span class="mt">Jumble<b>Pal</b></span>
              <PalIcon name="pal-idle" size={18} />
            {/if}
          </span>
          <span class="mcard"><i></i><i></i></span>
          <span class="mbtn"></span>
        </span>
        <span class="name">{t.name}</span>
      </button>
    {/each}
  </div>
</div>

<style>
  .themes { display: grid; gap: 8px; }
  .sub { margin: 0; font-family: var(--font-head); font-weight: 700; font-size: var(--fs-md); }
  .swatches { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
  .swatch { display: grid; gap: 6px; padding: 6px 6px 8px; min-height: 44px; border-radius: 14px; background: var(--card); border: 2px solid var(--card-edge); color: var(--ink); text-align: center; }
  .swatch[aria-pressed='true'] { border-color: var(--coral); box-shadow: 0 0 0 2px var(--coral); }
  .name { font-weight: 700; font-size: 14px; }
  .prev { display: grid; gap: 5px; padding: 8px 5px; border-radius: 10px; min-height: 92px; align-content: start; font-family: var(--font-head); overflow: hidden; }
  .mini { display: flex; align-items: center; justify-content: space-between; gap: 2px; min-width: 0; }
  .mt { font-weight: 700; font-size: 12px; letter-spacing: -0.02em; color: var(--ink); white-space: nowrap; }
  .mt b { color: var(--coral); font-weight: 700; }
  .mt.classic { color: var(--classic-title); }
  .mw { width: 100%; height: 10px; display: none; }
  .mini:has(.classic) { flex-direction: column; align-items: flex-start; }
  .mini:has(.classic) .mw { display: block; }
  .mw .v rect { fill: var(--coral); }
  .mw .t rect { fill: var(--classic-blue); }
  .mcard { display: grid; gap: 3px; padding: 6px; border-radius: 6px; background: var(--card); border: 1px solid var(--card-edge); }
  .mcard i { display: block; height: 3px; border-radius: 2px; background: var(--muted); opacity: 0.5; }
  .mcard i + i { width: 60%; }
  .mbtn { display: block; height: 9px; border-radius: 6px; background: var(--cta); }
</style>
