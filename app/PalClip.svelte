<script>
  /* 🎬 Pal's Picture Show (#117, SPEC LOCKED 12/16; player rework v2.1.172): one scripted mini clip you watch like a
     video. A tiny copy of the tool, Pal's paw tapping, one caption per frame. Scripts and examples live in
     lib/clips.js; this only draws and times them.
     Controls: ▶/⏸ play and pause, a scrub bar (drag it, or arrow keys a frame at a time), the time, ↻ Replay.
     A tap on the picture plays or pauses it; it never jumps back to the start unless the clip has ended.
     Used by the tour card (PalTour.svelte: autoplays once about 1s after the spotlight lands, stops on its last
     frame) and by Field Notes (FieldNotes.svelte: tap to play, Ways to use it chips swap the example and replay,
     locked pages show a blurred first frame).
     Reduce Motion: no playback at all, a 3-panel comic strip instead. Big and simple mode: 3 steps, bigger captions.
     paused (the tour's Order up! and question stop) holds the clip where it is; it picks up when it clears.
     v2.1.174: every clip is a tiny real-life story (see lib/clips.js); its first frame is a scene line.
     Test hooks: window.__clipMs (every frame that long), window.__clipLead (the wait before autoplay). */
  import { onDestroy, untrack } from 'svelte';
  import { CLIPS, framesFor, keyFrames, FRAME_MS } from './lib/clips.js';
  import { reduceMotion } from './lib/motion.js';

  let { tool, ex = $bindable(0), autoplay = false, lead = 0, paused = false, big = false, locked = false,
    chips = false, paper = false, id = undefined, onstart = () => {} } = $props();

  const clip = $derived(CLIPS[tool]);
  const frames = $derived.by(() => { const f = framesFor(tool, ex); return big ? keyFrames(f) : f; });
  const strip = $derived(reduceMotion && !locked);
  const fm = (typeof window !== 'undefined' && window.__clipMs) || FRAME_MS;
  const total = $derived(frames.length * fm);

  /* idle: first frame, waiting (Field Notes: tap to play) · wait: the lead before autoplay · playing · held (you
     paused it or scrubbed) · held-pause (the paused prop) · ended: last frame · strip: the Reduce Motion comic strip */
  let phase = $state('idle');
  let t = $state(0);
  const at = $derived(Math.max(0, Math.min(frames.length - 1, Math.floor(t / fm))));
  const frame = $derived(frames[at] || { cap: '' });
  let raf = 0, last = 0, leadTimer = 0, started = false;

  function halt() { cancelAnimationFrame(raf); raf = 0; }
  function stopAll() { halt(); clearTimeout(leadTimer); }
  function began() { if (!started) { started = true; onstart(); } }
  function tick(now) {
    t = Math.min(total, t + Math.min(250, now - last)); last = now;
    if (t >= total) { raf = 0; phase = 'ended'; return; }
    raf = requestAnimationFrame(tick);
  }
  /* Play from where it is (from the top once it has ended). */
  function run() {
    stopAll();
    if (t >= total) t = 0;
    phase = 'playing'; began();
    last = performance.now(); raf = requestAnimationFrame(tick);
  }
  export function play() {
    if (locked) return;
    if (strip) { phase = 'strip'; began(); return; }
    t = 0; run();
  }
  function pause() { if (phase === 'playing') { halt(); phase = 'held'; } }
  /* ▶/⏸ and a tap on the picture: pause if playing, otherwise play on from here. */
  function toggle() { if (locked || strip) return; if (phase === 'playing') pause(); else run(); }

  /* Scrub: drag the bar to any point. If it was playing it keeps playing from there once you let go. */
  let wasPlaying = null;
  function seekTo(v, done) {
    if (wasPlaying === null) { wasPlaying = phase === 'playing'; stopAll(); began(); }
    t = Math.max(0, Math.min(total, v));
    phase = t >= total ? 'ended' : 'held';
    if (done) { const go = wasPlaying && t < total; wasPlaying = null; if (go) run(); }
  }
  /* Arrow keys (on the bar or the picture) step a frame at a time; Space and Enter on the picture play or pause. */
  function key(e, onBar) {
    if (locked || strip) return;
    const d = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : 0;
    if (d) { e.preventDefault(); seekTo(Math.max(0, Math.min(frames.length - 1, at + d)) * fm, true); return; }
    if (!onBar && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); toggle(); }
  }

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
      if (p && phase === 'playing') { halt(); phase = 'held-pause'; }
      else if (p && phase === 'wait') { clearTimeout(leadTimer); phase = 'wait-pause'; }
      else if (!p && phase === 'held-pause') run();
      else if (!p && phase === 'wait-pause') { phase = 'wait'; leadTimer = setTimeout(() => { if (phase === 'wait') play(); }, window.__clipLead ?? lead); }
    });
  });
  /* A new example (Ways to use it) replays from the top. */
  function pick(i) { ex = i; t = 0; if (strip) { phase = 'strip'; began(); } else run(); }

  const clock = (ms) => { const s = Math.floor(ms / 1000); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  onDestroy(stopAll);
  const st = $derived(phase.startsWith('held') ? 'held' : phase.startsWith('wait') ? 'wait' : phase);
  const playing = $derived(st === 'playing');
</script>

{#snippet stage(f, mini)}
  <div class="stage" class:mini aria-hidden="true">
    {#if f.scene}<span class="scene">{f.scene}</span>{/if}
    {#if f.tool}<span class="mtool" class:tap={f.paw === 'tool'}><span>{f.tool[0]}</span> {f.tool[1]}{#if f.paw === 'tool'}<i class="paw">🐾</i>{/if}</span>{/if}
    {#if f.meter != null}<span class="meter"><span style="transform: scaleX({f.meter / 100})"></span></span>{/if}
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
    <div class="screen" role="group" aria-roledescription="clip" aria-label={locked ? 'Locked clip' : 'Clip, tap to play or pause'}
      tabindex={locked ? -1 : 0} onkeydown={(e) => key(e, false)}>
      {#key at + ':' + ex}
        <div class="framewrap" class:still={reduceMotion}>{@render stage(locked ? frames[0] : frame, false)}</div>
      {/key}
      {#if !locked && st === 'idle'}
        <button type="button" class="playbtn" onclick={toggle} aria-label="Play the clip">▶</button>
      {:else if !locked}
        <button type="button" class="hit" onclick={toggle} tabindex="-1" aria-hidden="true"></button>
      {/if}
    </div>
    {#if !locked}
      <!-- The player: play/pause, the scrub bar, the time, Replay. -->
      <div class="ctl">
        <button type="button" class="pp" onclick={toggle} aria-label={playing ? 'Pause' : 'Play'} data-on={playing ? 'pause' : 'play'}>{playing ? '⏸' : '▶'}</button>
        <input type="range" class="scrub" aria-label="Scrub through the clip" min="0" max={total} step={fm / 8} value={t}
          aria-valuetext="Step {at + 1} of {frames.length}: {frame.cap}"
          oninput={(e) => seekTo(+e.currentTarget.value, false)} onchange={(e) => seekTo(+e.currentTarget.value, true)}
          onkeydown={(e) => key(e, true)} />
        <span class="time" aria-hidden="true">{clock(t)} / {clock(total)}</span>
        <button type="button" class="replay" onclick={play} aria-label="Replay from the start">↻</button>
      </div>
      <p class="cap" aria-live="polite">{frame.cap}</p>
    {/if}
  {/if}
  {#if !locked && clip?.use}
    <!-- The When you'd use it line. -->
    <div class="foot"><p class="use"><b>When you'd use it:</b> {clip.use}</p></div>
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
  .screen { position: relative; min-width: 0; border-radius: 12px; border: 1.5px solid var(--card-edge, var(--line)); background: var(--surface, var(--card)); overflow: hidden; user-select: none; -webkit-user-select: none; }
  .paper .screen { background: color-mix(in srgb, var(--surface, #fff) 70%, transparent); border-color: var(--note-edge, var(--line)); }
  .screen:focus-visible { outline: 3px solid var(--coral, var(--accent)); outline-offset: 2px; }
  .framewrap { animation: fr-in var(--dur-reveal) var(--ease) both; }
  .stage { display: grid; gap: 6px; padding: 10px 10px 14px; min-height: 104px; align-content: start; font-size: 13px; color: var(--ink); }
  .stage > span { position: relative; min-width: 0; }
  /* The opening line of each little story: whose day it is and what's going on. */
  .scene { align-self: center; justify-self: stretch; margin-top: 14px; padding: 12px 10px; border-radius: 10px; text-align: center; font-size: 16px; font-weight: 700; line-height: 1.3; overflow-wrap: anywhere; background: color-mix(in srgb, var(--coral, var(--accent)) 10%, transparent); }
  .mtool { justify-self: start; padding: 4px 10px; border-radius: 999px; border: 1.5px solid var(--card-edge, var(--line)); font-weight: 700; background: var(--card, var(--surface)); }
  .mtool.tap { border-color: var(--coral, var(--accent)); }
  .meter { height: 6px; border-radius: 99px; background: var(--line); overflow: hidden; }
  .meter > span { display: block; height: 100%; background: var(--coral, var(--accent)); transform-origin: 0 50%; transition: transform var(--dur-reveal) var(--ease); }
  .mbox { padding: 6px 9px; border-radius: 8px; border: 1.5px solid var(--line); background: var(--card, var(--surface)); line-height: 1.3; overflow-wrap: anywhere; }
  .add { color: var(--coral, var(--accent)); }
  .mchips { display: flex; flex-wrap: wrap; gap: 4px; }
  .mchip { position: relative; padding: 3px 8px; border-radius: 999px; border: 1.5px solid var(--line); color: var(--muted); font-size: 12px; white-space: nowrap; }
  .mchip.on { border-color: var(--coral, var(--accent)); color: var(--ink); font-weight: 700; background: color-mix(in srgb, var(--coral, var(--accent)) 14%, transparent); }
  .steps .mchip { border-radius: 4px; padding: 3px 5px; }
  .mout { padding: 6px 9px; border-radius: 8px; background: var(--accent-soft, color-mix(in srgb, var(--coral) 12%, transparent)); border: 1.5px solid var(--accent, var(--coral)); line-height: 1.3; overflow-wrap: anywhere; }
  .mbtn { justify-self: stretch; text-align: center; padding: 7px 10px; border-radius: 999px; background: var(--coral, var(--accent)); color: var(--on-coral); font-weight: 700; }
  .paw { position: absolute; right: -4px; bottom: -12px; font-style: normal; font-size: 18px; line-height: 1; pointer-events: none; animation: paw 0.9s ease-in-out infinite; }
  .playbtn { position: absolute; inset: 0; width: 100%; min-height: 44px; border: 0; border-radius: 0; padding: 0; background: color-mix(in srgb, var(--ink) 18%, transparent); color: #fff; font-size: 30px; text-shadow: 0 1px 6px rgba(0, 0, 0, 0.4); }
  .hit { position: absolute; inset: 0; width: 100%; min-height: 44px; border: 0; padding: 0; background: none; }
  .cap { margin: 0; font-size: 14px; font-weight: 700; line-height: 1.3; min-height: 1.3em; color: var(--ink); }
  .ctl { display: flex; align-items: center; gap: 6px; min-width: 0; }
  .pp, .replay { flex: none; width: 44px; height: 44px; padding: 0; border-radius: 999px; border: 1.5px solid var(--card-edge, var(--line)); background: var(--card, var(--surface)); color: var(--ink); font-size: 18px; line-height: 1; }
  .pp { background: var(--coral, var(--accent)); border-color: var(--coral, var(--accent)); color: var(--on-coral); }
  .scrub { flex: 1 1 auto; min-width: 0; width: 100%; height: 44px; margin: 0; background: none; accent-color: var(--coral, var(--accent)); cursor: pointer; }
  .time { flex: none; font-size: 12px; font-variant-numeric: tabular-nums; color: inherit; opacity: 0.8; white-space: nowrap; }
  .foot { display: flex; align-items: center; gap: 8px; }
  .use { flex: 1; margin: 0; font-size: 13px; line-height: 1.3; color: inherit; opacity: 0.85; min-width: 0; }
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
  .panel .scene { margin-top: 0; padding: 6px 4px; font-size: 11px; }
  .panel .paw { font-size: 13px; bottom: -8px; animation: none; }
  .panel .cap { font-size: 12px; }
  /* Big and simple mode: bigger captions. */
  .big .cap { font-size: 20px; }
  .big .stage { font-size: 15px; }
  .big .scene { font-size: 20px; }
  .big .use { font-size: 17px; }
  .big .way { min-height: 56px; font-size: 18px; }
  .big .pp, .big .replay { width: 56px; height: 56px; font-size: 22px; }
  .big .scrub { height: 56px; }
  .big .time { font-size: 15px; }
  .still, .still :global(*) { animation: none !important; transition: none !important; }
  @media (prefers-reduced-motion: reduce) { .paw, .framewrap, .meter > span { animation: none !important; transition: none !important; } }
  @keyframes fr-in { from { opacity: 0; transform: translateY(4px); } }
  @keyframes paw { 0%, 100% { transform: translate(0, 0) scale(1); } 45% { transform: translate(-3px, -3px) scale(0.85); } }
</style>
