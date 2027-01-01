<script>
  /* Hear it back (AGT-16, v2.1.33): 🔊 reads the prompt aloud with the phone's own voice
     (speechSynthesis), free and on the device. Tap again to stop. It also stops on a new
     prompt, when the page hides, or when you leave. Nothing is sent or saved.
     The iPhone rules (v2.1.34) live in lib/speak.js now. If the phone never starts talking within
     3 seconds, the button resets and a line says what to check. While it plays, a small line
     reminds that Silent mode mutes it on iPhone.
     Karaoke mode (Crumple Pal rebrand, Build 2 Part F, mockup 10): while it reads, the prompt shows
     as a follow-along card. The sentence being read gets a soft coral tint and the word being read
     goes bold with a coral underline (speech boundary events; phones that send none still follow
     sentence by sentence). Under it: a progress bar, a big round pause/play and a speed chip. Pal
     perches on the prompt and talks along (lib/pal.js, the jp:talk event). */
  import { onMount, untrack } from 'svelte';
  import { xray } from './lib/xray.svelte.js';
  /* Speed: 1.5x by default (v2.1.35), picked in More options since v2.1.36, or with the chip here. */
  import { hear, RATES, setRate } from './lib/hear.svelte.js';
  import { canSpeak, speak, flatten, sentences, warmVoices, wordsOf } from './lib/speak.js';

  const START_MS = (typeof window !== 'undefined' && window.__hearStartMs) || 3000;   /* tests can shorten it */
  let speaking = $state(false);
  let paused = $state(false);
  let note = $state('');      // '' | 'tip' (while playing) | 'stuck' (never started)
  let at = $state(0);         // where it is reading, in the flat text
  let text = $state({ src: '', flat: '', map: [] });
  let ctl = null;

  const talk = (on) => window.dispatchEvent(new CustomEvent('jp:talk', { detail: { on } }));

  /* The prompt as words and gaps, each word knowing where it sits in the flat text. */
  const parts = $derived(text.src ? wordsOf(text.src).parts : []);
  const sent = $derived(sentences(text.flat));
  const cur = $derived(sent.find(([s, e]) => at >= s && at < e) || sent.find(([s]) => s >= at) || [0, 0]);
  const pct = $derived(text.flat.length ? Math.min(100, Math.round((at / text.flat.length) * 100)) : 0);
  /* About 2.6 words a second at 1x. */
  const secs = (n) => Math.round(n / 2.6 / hear.rate);
  const words = $derived(text.flat ? text.flat.split(' ').length : 0);
  const doneWords = $derived(text.flat ? text.flat.slice(0, at).split(' ').length - 1 : 0);
  const clock = (s) => Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');

  function stop(keepNote) {
    if (ctl) { ctl.stop(); ctl = null; }
    if (speaking) talk(false);
    speaking = false; paused = false;
    if (!keepNote) note = '';
  }

  function play() {
    const out = document.getElementById('output');
    const src = out ? out.value : xray.prompt;
    text = flatten(src);
    if (!text.flat) return;
    if (ctl) { ctl.stop(); ctl = null; }
    at = 0; paused = false;
    ctl = speak(src, {
      startMs: START_MS,
      onAt: (i) => { at = i; },
      onEnd: () => { ctl = null; speaking = false; note = ''; talk(false); },
      onStuck: () => { ctl = null; speaking = false; note = 'stuck'; talk(false); },
      onError: () => { ctl = null; speaking = false; note = ''; talk(false); }
    });
    if (!ctl) { note = 'stuck'; return; }
    speaking = true;
    note = 'tip';
    talk(true);
  }

  function toggle() { speaking ? stop() : play(); }
  function pauseOrPlay() {
    if (!ctl) return;
    if (paused) { ctl.resume(); paused = false; talk(true); } else { ctl.pause(); paused = true; talk(false); }
  }
  function nextRate() {
    const r = RATES[(RATES.indexOf(hear.rate) + 1) % RATES.length];
    setRate(r);
    ctl && ctl.rate(r);
  }
  const rateLbl = (r) => String(r).replace(/^0/, '') + 'x';

  /* A new prompt (or Start over) stops the old one. */
  /* untrack: stop() reads speaking, which must not make this effect rerun (and stop) on every play. */
  $effect(() => { xray.run; untrack(() => stop()); });
  onMount(() => {
    /* Voices load late on some phones; asking once early fills the list for the first tap. */
    warmVoices();
    const hide = () => { if (document.hidden) stop(); };
    const leave = () => stop();
    document.addEventListener('visibilitychange', hide);
    addEventListener('pagehide', leave);
    return () => { document.removeEventListener('visibilitychange', hide); removeEventListener('pagehide', leave); stop(); };
  });
</script>

{#if canSpeak}
  <button type="button" id="hearBtn" class="hear" class:on={speaking} aria-pressed={speaking}
          aria-label={speaking ? 'Stop reading the prompt' : 'Read the prompt out loud'} onclick={toggle}>
    <span class="sym" aria-hidden="true">{speaking ? '⏹' : '🔊'}</span><span class="word">{speaking ? 'Stop' : 'Hear'}</span>
  </button>
  {#if note}
    <span class="hearnote" id="hearNote" role="status">
      {note === 'stuck' ? "Your device didn't start reading. Turn off Silent mode, turn the volume up, then tap Hear it again." : 'No sound? Silent mode mutes it on iPhone.'}
    </span>
  {/if}
  {#if speaking}
    <div class="karaoke" id="hearPlayer" role="region" aria-label="Hear it">
      <div class="khead"><b>🔊 Hear it</b><button type="button" class="kdone" id="hearDone" onclick={toggle}>Done</button></div>
      <div class="kwrap" id="hearWrap"><div class="ktext" id="hearText" aria-hidden="true">{#each parts as p}{#if p.word}<span class:s={p.f >= cur[0] && p.f < cur[1]} class:w={p.f >= 0 && at >= p.f && at < p.f + p.len}>{p.s}</span>{:else}<span class:s={p.f >= cur[0] && p.f < cur[1] && !p.s.includes('\n')}>{p.s}</span>{/if}{/each}</div><span class="kwaves" aria-hidden="true"><i></i><i></i></span></div>
      <div class="kcard">
      <div class="kbar" role="progressbar" aria-label="Reading progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow={pct}><i style="transform: scaleX({pct / 100})"></i></div>
      <div class="kctl">
        <span class="ktime">{clock(secs(doneWords))} / {clock(secs(words))}</span>
        <button type="button" class="kplay" id="hearPause" aria-label={paused ? 'Keep reading' : 'Pause'} onclick={pauseOrPlay}>
          {#if paused}<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" /></svg>{:else}<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6.5" y="5" width="4" height="14" rx="1.5" /><rect x="13.5" y="5" width="4" height="14" rx="1.5" /></svg>{/if}
        </button>
        <button type="button" class="kspeed" id="hearSpeedChip" aria-label="Reading speed {rateLbl(hear.rate)}. Tap to change" onclick={nextRate}>{rateLbl(hear.rate)}</button>
      </div>
      </div>
    </div>
  {/if}
{/if}

<style>
  .hear { margin-right: 6px; min-height: 44px; padding: 0 12px; display: inline-flex; align-items: center; justify-content: center; border-radius: 999px; font-size: 14px; font-weight: 700; color: var(--accent); background: var(--accent-soft); border: none; }
  .hear.on { color: var(--accent-ink); background: var(--accent); }
  .hearnote { display: block; order: 99; flex-basis: 100%; text-align: right; margin-top: 4px; font-size: var(--fs-xs, 12px); color: var(--muted); }
  .karaoke { order: 100; flex-basis: 100%; display: grid; gap: 12px; margin-top: 10px; text-align: left; }
  /* FIX 12/08 (mockup 10): a Hear it header with Done, Pal perched on the prompt card with sound waves
     (pal.js moves him onto #hearWrap and alternates pal-talk / pal-idle), and the controls in their own card. */
  .khead { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
  .khead b { font-family: var(--font-head); font-size: 24px; font-weight: 600; color: var(--ink); }
  .kdone { min-height: 44px; padding: 0 16px; border-radius: 999px; border: 0; background: var(--chip-bg); color: var(--ink); font-weight: 700; font-size: 15px; }
  .kwrap { position: relative; margin-top: 30px; }
  .kwaves { position: absolute; top: -26px; right: -4px; width: 16px; height: 22px; pointer-events: none; }
  .kwaves i { position: absolute; top: 3px; right: 6px; width: 8px; height: 16px; border: 2.5px solid var(--coral); border-left: 0; border-top-color: transparent; border-bottom-color: transparent; border-radius: 0 50% 50% 0; }
  .kwaves i + i { right: 0; top: 0; width: 12px; height: 22px; opacity: 0.6; }
  .kwrap > :global(.pal.perched) { top: -46px; right: 14px; width: 54px; height: 54px; }
  .kcard { display: grid; gap: 14px; padding: 16px; border-radius: var(--radius-card, 16px); background: var(--card); border: 1.5px solid var(--card-edge); }
  .ktext { max-height: 46vh; overflow: auto; padding: 14px 16px; border-radius: var(--radius-card, 16px); background: var(--card); border: 1.5px solid var(--card-edge);
    color: var(--muted); font-size: 17px; line-height: 1.6; white-space: pre-wrap; overflow-wrap: anywhere; }
  .ktext .s { color: var(--ink); background: color-mix(in srgb, var(--coral) 16%, transparent); }
  .ktext .w { font-weight: 800; text-decoration: underline 3px var(--coral); text-underline-offset: 4px; }
  .kbar { height: 6px; border-radius: 999px; background: var(--card-edge); overflow: hidden; }
  .kbar i { display: block; height: 100%; background: var(--coral); border-radius: inherit; transform-origin: 0 50%; transition: transform var(--dur-reveal) var(--ease); }
  .kctl { display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; }
  .ktime { font-size: 13px; color: var(--muted); font-variant-numeric: tabular-nums; }
  .kplay { width: 64px; height: 64px; border-radius: 50%; border: 0; display: grid; place-items: center; background: var(--coral); color: var(--on-coral); padding: 0; }
  .kplay svg { width: 26px; height: 26px; fill: currentColor; }
  .kspeed { justify-self: end; min-width: 52px; min-height: 44px; border-radius: 999px; border: 1.5px solid var(--card-edge); background: var(--chip-bg); color: var(--ink); font-weight: 800; font-size: 15px; }
</style>
