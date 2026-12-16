<script>
  /* 🎬 Pal's Picture Show (#117, SPEC LOCKED 12/16): one scripted mini clip, played on the #93 beat engine
     (lib/beats.js, the same runner as "See what a key adds"). A tiny copy of the tool, Pal's paw tapping, one
     caption per frame. Scripts and examples live in lib/clips.js; this only draws and times them.
     Used by the tour card (PalTour.svelte: autoplays once about 1s after the spotlight lands, stops on its last
     frame with ↻ Replay) and by Field Notes (FieldNotes.svelte: tap the box to play, Ways to use it chips swap
     the example and replay, locked pages show a blurred first frame).
     Flipbook scrub: swipe across the clip (or arrow keys on it) to step through it frame by frame.
     Reduce Motion: no playback at all, a 3-panel comic strip instead. Big and simple mode: 3 steps, bigger captions.
     paused (the tour's Order up! and question stop) holds the clip where it is; it picks up when it clears.
     Test hooks: window.__clipMs (every frame that long), window.__clipLead (the wait before autoplay). */
  import { onDestroy, untrack } from 'svelte';
  import { CLIPS, framesFor, keyFrames, FRAME_MS } from './lib/clips.js';
  import { runBeats } from './lib/beats.js';
  import { reduceMotion } from './lib/motion.js';

  let { tool, ex = $bindable(0), autoplay = false, lead = 0, paused = false, big = false, locked = false,
    chips = false, paper = false, id = undefined, onstart = () => {} } = $props();

  const clip = $derived(CLIPS[tool]);
  const frames = $derived.by(() => { const f = framesFor(tool, ex); return big ? keyFrames(f) : f; });
  const strip = $derived(reduceMotion && !locked);

  /* idle: first frame, waiting (Field Notes: tap to play) · wait: the lead before autoplay · playing · held
     (paused or scrubbed mid-clip) · ended: last frame with ↻ Replay · strip: the Reduce Motion comic strip */
  let phase = $state('idle');
  let at = $state(0);
  let halt = () => {};
  let leadTimer = 0;
  let started = false;
  const frame = $derived(frames[Math.min(at, frames.length - 1)] || { cap: '' });

  function stopAll() { halt(); halt = () => {}; clearTimeout(leadTimer); }
  function began() { if (!started) { started = true; onstart(); } }
  /* Run the frames from where we are to the end. */
  function run() {
    stopAll();
    phase = 'playing';
    began();
    const left = frames.slice(at + 1).map(() => [FRAME_MS]);
    if (!left.length) { phase = 'ended'; return; }
    halt = runBeats(left, () => { at = Math.min(at + 1, frames.length - 1); }, '__clipMs', () => { phase = 'ended'; });
  }
  export function play() {
    if (locked) return;
    if (strip) { phase = 'strip'; began(); return; }
    at = 0; run();
  }
  function replay() { play(); }

  /* Autoplay once (the tour), after the lead. The strip just shows, and counts as started. */
  $effect(() => {
    if (!autoplay || locked) return;
    untrack(() => {
      if (strip) { phase = 'strip'; began(); return; }
      phase = 'wait';
      leadTimer = setTimeout(() => { if (phase === 'wait' && !paused) play(); }, window.__clipLead ?? lead);
    });
  });
  /* paused holds it where it is; clearing it picks up where it was (or starts, if it was still waiting). */
  $effect(() => {
    const p = paused;
    untrack(() => {
      if (p && phase === 'playing') { stopAll(); phase = 'held-pause'; }
      else if (p && phase === 'wait') { clearTimeout(leadTimer); phase = 'wait-pause'; }
      else if (!p && phase === 'held-pause') run();
      else if (!p && phase === 'wait-pause') { phase = 'wait'; leadTimer = setTimeout(() => { if (phase === 'wait') play(); }, window.__clipLead ?? lead); }
    });
  });
  /* A new example (Ways to use it) replays from the top. */
  function pick(i) { ex = i; at = 0; if (strip) { phase = 'strip'; began(); } else run(); }

  /* Flipbook scrub: every ~28px of sideways swipe steps one frame; the clip holds wherever you leave it. */
  const STEP_PX = 28;
  let sx = null, sAt = 0, moved = false;
  function down(e) {
    if (locked || strip || !e.isPrimary) return;
    sx = e.clientX; sAt = at; moved = false;
  }
  function move(e) {
    if (sx === null) return;
    const d = Math.trunc((e.clientX - sx) / STEP_PX);
    if (!d && !moved) return;
    if (!moved) { moved = true; stopAll(); began(); }
    at = Math.max(0, Math.min(frames.length - 1, sAt + d));
    phase = at === frames.length - 1 ? 'ended' : 'held';
  }
  function up() { sx = null; }
  function key(e) {
    if (locked || strip) return;
    const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!d) return;
    e.preventDefault(); stopAll(); began();
    at = Math.max(0, Math.min(frames.length - 1, at + d));
    phase = at === frames.length - 1 ? 'ended' : 'held';
  }
  /* A tap on the box (not a swipe) plays it: Field Notes' "tap the page box". */
  function tapBox() { if (moved) { moved = false; return; } if (phase === 'idle' || phase === 'ended' || phase === 'held') play(); }

  onDestroy(stopAll);
  const st = $derived(phase.startsWith('held') ? 'held' : phase.startsWith('wait') ? 'wait' : phase);
</script>

{#snippet stage(f, mini)}
  <div class="stage" class:mini aria-hidden="true">
    {#if f.tool}<span class="mtool" class:tap={f.paw === 'tool'}><span>{f.tool[0]}</span> {f.tool[1]}{#if f.paw === 'tool'}<i class="paw">🐾</i>{/if}</span>{/if}
    {#if f.meter != null}<span class="meter"><span style="width: {f.meter}%"></span></span>{/if}
    {#if f.box}<span class="mbox" class:tap={f.paw === 'box'}>{f.box}{#if f.add}<b class="add">{f.add}</b>{/if}{#if f.paw === 'box'}<i class="paw">🐾</i>{/if}</span>{/if}
    {#if f.chips}
      <span class="mchips {f.chips.kind || 'chips'}">
        {#each f.chips.list as c, i}<span class="mchip" class:on={i === f.chips.on}>{c}{#if i === f.chips.on && f.paw === 'chip'}<i class="paw">🐾</i>{/if}</span>{/each}
      </span>
    {/if}
    {#if f.out}<span class="mout" class:tap={f.paw === 'out'}>{f.out}{#if f.paw === 'out'}<i class="paw">🐾</i>{/if}</span>{/if}
    {#if f.btn}<span class="mbtn" class:tap={f.paw === 'btn'}>{f.btn}{#if f.paw === 'btn'}<i class="paw">🐾</i>{/if}</span>{/if}
  </div>
{/snippet}

<div class="palclip" class:big class:paper class:locked {id} data-tool={tool} data-state={st} data-frame={at} data-ex={ex} data-frames={frames.length}>
  {#if strip}
    <!-- Reduce Motion: the clip as a 3-panel comic strip, nothing moves. -->
    <ol class="strip" aria-label="How it works, in 3 pictures">
      {#each keyFrames(framesFor(tool, ex)) as f, i}
        <li class="panel" data-panel={i}>{@render stage(f, true)}<span class="cap">{i + 1}. {f.cap}</span></li>
      {/each}
    </ol>
  {:else}
    <div class="screen" role="group" aria-roledescription="clip" aria-label={locked ? 'Locked clip' : 'Clip, swipe to step through it'}
      tabindex={locked ? -1 : 0} onkeydown={key} onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={up} onpointerleave={up}>
      {#key at + ':' + ex}
        <div class="framewrap" class:still={reduceMotion}>{@render stage(locked ? frames[0] : frame, false)}</div>
      {/key}
      {#if !locked && st === 'idle'}
        <button type="button" class="playbtn" onclick={tapBox} aria-label="Play the clip">▶</button>
      {:else if !locked}
        <button type="button" class="hit" onclick={tapBox} tabindex="-1" aria-hidden="true"></button>
      {/if}
      <span class="dots" aria-hidden="true">{#each frames as _, i}<i class:on={i === at}></i>{/each}</span>
    </div>
    {#if !locked}
      <p class="cap" aria-live="polite">{frame.cap}</p>
    {/if}
  {/if}
  {#if !locked}
    <!-- The When you'd use it line, and ↻ Replay once the clip stops (the row keeps its height so the card never jumps). -->
    <div class="foot">
      {#if clip?.use}<p class="use"><b>When you'd use it:</b> {clip.use}</p>{/if}
      {#if strip || st === 'ended' || st === 'held'}{#if !strip}<button type="button" class="replay" onclick={replay}>↻ Replay</button>{/if}{/if}
    </div>
  {/if}
  {#if chips && !locked && clip}
    <div class="ways" role="group" aria-label="Ways to use it">
      <span class="wl">Ways to use it</span>
      {#each clip.examples as e, i}
        <button type="button" class="way" class:on={i === ex} aria-pressed={i === ex} onclick={() => pick(i)}>{e.label}</button>
      {/each}
    </div>
  {/if}
</div>

<style>
  .palclip { display: grid; gap: 6px; min-width: 0; }
  .screen { position: relative; min-width: 0; border-radius: 12px; border: 1.5px solid var(--card-edge, var(--line)); background: var(--surface, var(--card)); overflow: hidden; touch-action: pan-y; user-select: none; -webkit-user-select: none; }
  .paper .screen { background: color-mix(in srgb, var(--surface, #fff) 70%, transparent); border-color: var(--note-edge, var(--line)); }
  .screen:focus-visible { outline: 3px solid var(--coral, var(--accent)); outline-offset: 2px; }
  .framewrap { animation: fr-in 0.25s var(--ease, ease-out) both; }
  .stage { display: grid; gap: 6px; padding: 10px 10px 18px; min-height: 104px; align-content: start; font-size: 13px; color: var(--ink); }
  .stage > span { position: relative; min-width: 0; }
  .mtool { justify-self: start; padding: 4px 10px; border-radius: 999px; border: 1.5px solid var(--card-edge, var(--line)); font-weight: 700; background: var(--card, var(--surface)); }
  .mtool.tap { border-color: var(--coral, var(--accent)); }
  .meter { height: 6px; border-radius: 99px; background: var(--line); overflow: hidden; }
  .meter > span { display: block; height: 100%; background: var(--coral, var(--accent)); transition: width 0.5s var(--ease, ease); }
  .mbox { padding: 6px 9px; border-radius: 8px; border: 1.5px solid var(--line); background: var(--card, var(--surface)); line-height: 1.3; overflow-wrap: anywhere; }
  .add { color: var(--coral, var(--accent)); }
  .mchips { display: flex; flex-wrap: wrap; gap: 4px; }
  .mchip { position: relative; padding: 3px 8px; border-radius: 999px; border: 1.5px solid var(--line); color: var(--muted); font-size: 12px; white-space: nowrap; }
  .mchip.on { border-color: var(--coral, var(--accent)); color: var(--ink); font-weight: 700; background: color-mix(in srgb, var(--coral, var(--accent)) 14%, transparent); }
  .steps .mchip { border-radius: 4px; padding: 3px 5px; }
  .mout { padding: 6px 9px; border-radius: 8px; background: var(--accent-soft, color-mix(in srgb, var(--coral) 12%, transparent)); border: 1.5px solid var(--accent, var(--coral)); line-height: 1.3; overflow-wrap: anywhere; }
  .mbtn { justify-self: stretch; text-align: center; padding: 7px 10px; border-radius: 999px; background: var(--coral, var(--accent)); color: #fff; font-weight: 700; }
  .paw { position: absolute; right: -4px; bottom: -12px; font-style: normal; font-size: 18px; line-height: 1; pointer-events: none; animation: paw 0.9s ease-in-out infinite; }
  .dots { position: absolute; left: 0; right: 0; bottom: 5px; display: flex; justify-content: center; gap: 4px; pointer-events: none; }
  .dots i { width: 5px; height: 5px; border-radius: 50%; background: var(--line); }
  .dots i.on { background: var(--coral, var(--accent)); }
  .playbtn { position: absolute; inset: 0; width: 100%; min-height: 44px; border: 0; border-radius: 0; padding: 0; background: color-mix(in srgb, var(--ink) 18%, transparent); color: #fff; font-size: 30px; text-shadow: 0 1px 6px rgba(0, 0, 0, 0.4); }
  .hit { position: absolute; inset: 0; width: 100%; min-height: 44px; border: 0; padding: 0; background: none; }
  .cap { margin: 0; font-size: 14px; font-weight: 700; line-height: 1.3; min-height: 1.3em; color: var(--ink); }
  .foot { display: flex; align-items: center; gap: 8px; min-height: 44px; }
  .use { flex: 1; margin: 0; font-size: 13px; line-height: 1.3; color: inherit; opacity: 0.85; min-width: 0; }
  .replay { flex: none; min-height: 44px; padding: 8px 14px; border-radius: 999px; border: 1.5px solid var(--card-edge, var(--line)); background: var(--card, var(--surface)); color: var(--ink); font: 600 14px var(--font-body, inherit); }
  .ways { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
  .wl { width: 100%; font-size: 13px; font-weight: 700; color: inherit; opacity: 0.8; }
  .way { min-height: 44px; padding: 6px 12px; border-radius: 999px; border: 1.5px solid currentColor; background: none; color: inherit; font-size: 14px; }
  .way.on { background: color-mix(in srgb, var(--coral, var(--accent)) 18%, transparent); border-color: var(--coral, var(--accent)); font-weight: 700; }
  /* Locked (Field Notes): the first frame, blurred. */
  .locked .stage { filter: blur(3px) grayscale(0.6); opacity: 0.7; }
  /* Reduce Motion: 3 panels in a row; nothing animates. */
  .strip { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; }
  .panel { display: grid; gap: 4px; align-content: start; min-width: 0; }
  .panel .stage { border-radius: 10px; border: 1.5px solid var(--card-edge, var(--line)); background: var(--surface, var(--card)); padding: 6px 6px 10px; min-height: 0; gap: 4px; font-size: 10px; }
  .panel .mchip { font-size: 9px; padding: 2px 4px; white-space: normal; }
  .panel .mbox, .panel .mout { padding: 3px 5px; overflow-wrap: break-word; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 4; overflow: hidden; }
  .panel .mbtn { padding: 3px 6px; border-radius: 8px; }
  .panel .mtool { padding: 2px 6px; }
  .panel .paw { font-size: 13px; bottom: -8px; animation: none; }
  .panel .cap { font-size: 12px; }
  /* Big and simple mode: bigger captions. */
  .big .cap { font-size: 20px; }
  .big .stage { font-size: 15px; }
  .big .use { font-size: 17px; }
  .big .replay, .big .way { min-height: 56px; font-size: 18px; }
  .still, .still :global(*) { animation: none !important; transition: none !important; }
  @media (prefers-reduced-motion: reduce) { .paw, .framewrap, .meter > span { animation: none !important; transition: none !important; } }
  @keyframes fr-in { from { opacity: 0; transform: translateY(4px); } }
  @keyframes paw { 0%, 100% { transform: translate(0, 0) scale(1); } 45% { transform: translate(-3px, -3px) scale(0.85); } }
</style>
