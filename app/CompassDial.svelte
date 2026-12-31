<script>
  /* 🧭 Road trip's live compass (AGT-300). The arrow at the top is the front of the phone; the dial turns under it
     so N keeps pointing north. A picture only: the direction buttons above are what they tap. The reading is in
     compass.svelte.js. The dial is hidden from screen readers, which get the direction in words instead of every degree. */
  import { onMount } from 'svelte';
  import { compass } from './lib/compass.svelte.js';
  import { ms, reduceMotion } from './lib/motion.js';

  let el = $state();
  const TICKS = Array.from({ length: 24 }, (_, i) => i * 15);
  const POINTS = [['N', 0], ['E', 90], ['S', 180], ['W', 270]];
  const live = $derived(compass.deg !== null && !compass.jumpy);
  /* Reduce Motion: it steps 15 degrees at a time and never glides. */
  const angle = $derived(reduceMotion ? Math.round(compass.spin / 15) * 15 : compass.spin);
  onMount(() => el?.scrollIntoView({ block: 'nearest', behavior: ms(1) ? 'smooth' : 'auto' }));
</script>

<div class="compass" id="findNeedle" bind:this={el}>
  <div class="dial" class:off={!live} id="findDial" data-deg={compass.deg} aria-hidden="true">
    <svg viewBox="0 0 200 200">
      <circle class="face" cx="100" cy="100" r="86" />
      <g class="turn" class:glide={!reduceMotion} style:transform="rotate({-angle}deg)">
        {#each TICKS as t (t)}<line class:main={t % 90 === 0} x1="100" y1="18" x2="100" y2={t % 90 === 0 ? 28 : 24} transform="rotate({t} 100 100)" />{/each}
        {#each POINTS as [name, at] (name)}<text class:north={name === 'N'} x="100" y="46" transform="rotate({at} 100 100)">{name}</text>{/each}
      </g>
      <path class="front" d="M100 0 L111 20 L100 15 L89 20 Z" />
    </svg>
    <div class="read"><b id="findDialWord">{live ? compass.word : '...'}</b>{#if live}<span id="findDialDeg">{compass.deg}°</span>{/if}</div>
  </div>
  <p id="findNeedleText" role="status">{compass.jumpy ? 'Your compass looks jumpy. Move the phone off the mount, or tap a direction.'
    : 'Hold your phone flat and point the top the way you\'ll be driving.' + (compass.word ? ` Tap ${compass.word} if it looks right.` : '')}</p>
</div>

<style>
  .compass { display: grid; justify-items: center; gap: 10px; padding: 14px 12px; border-radius: 14px; background: var(--bg); scroll-margin-bottom: 120px; }
  :global(.chips) + .compass { margin-top: 10px; }
  .dial { position: relative; width: min(200px, 100%); aspect-ratio: 1; transition: opacity var(--dur-fast); }
  .dial.off { opacity: 0.4; }
  svg { display: block; width: 100%; height: 100%; }
  .face { fill: var(--surface); stroke: var(--muted); stroke-width: 2; }
  .turn { transform-origin: 100px 100px; }
  .turn.glide { transition: transform 120ms linear; }
  line { stroke: var(--muted); stroke-width: 2; stroke-linecap: round; }
  line.main { stroke: var(--ink); stroke-width: 3; }
  text { fill: var(--ink); font-family: var(--display); font-size: 18px; font-weight: 700; text-anchor: middle; }
  text.north, .front { fill: var(--spark); }
  .read { position: absolute; inset: 0; display: grid; place-content: center; justify-items: center; line-height: 1.15; }
  .read b { font-family: var(--display); font-size: 24px; }
  .read span { font-size: 18px; color: var(--muted); font-variant-numeric: tabular-nums; }
  p { margin: 0; font-size: 15px; line-height: 1.4; text-align: center; }
</style>
