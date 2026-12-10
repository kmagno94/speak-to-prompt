<script>
  /* The trail (Package C2, SPEC LOCKED 12/08: trail = tracker). One strip for the whole trip:
     Jumble → Questions → Cooking → Prompt → Extras. It replaces the old Speak · Answer · Copy tabs and the
     #42 tracker steps (Prep · Ask · Write, kept hidden in the page for app.js's timers only).
     - Phones: a slim strip that sticks to the top once you scroll, and sits on top of the cooking screen.
     - iPad and computer (740px and up): the same steps stacked as a left rail, clear of the screen edge.
     Live progress: Questions lights during the crumple, Act 1 and the questions; Cooking counts Acts 2 to 4
     (1 of 3, 2 of 3, 3 of 3); Questions gets a ✓ when answered, skipped, or when there were none. Once the
     prompt lands every step gets a ✓ and turns into a tap-to-jump link, and the step you're looking at is lit.
     Taps only: no swipes or drags anywhere, so it never fights Safari's swipe back. Reads the cooking show from
     ui.trail (CookPot.svelte) and the page from what's on screen, so app.js needs no extra wiring. Never relies on
     color alone: each step has a number or a check, a word, and a short line. */
  import { onMount } from 'svelte';
  import { ui } from './lib/ui.svelte.js';
  import { ms } from './lib/motion.js';

  let qaUp = $state(false);
  let landed = $state(false);
  let looking = $state('prompt');   // after landing: the step whose part of the page is in view

  const byId = (id) => document.getElementById(id);
  const vis = (el) => !!el && !el.hidden && !el.closest('[hidden]');
  function read() {
    qaUp = vis(byId('qa'));
    landed = vis(byId('result')) && !!byId('output')?.value && !!byId('madeBy')?.textContent.trim();
  }

  /* Tap-to-jump targets, top to bottom: the words box, the questions (or your note, which keeps your answers once
     the card is gone), the prompt card, and the extras under the prompt. */
  const target = {
    jumble: () => byId('thoughts')?.closest('form') || byId('thoughts'),
    questions: () => (vis(byId('qa')) ? byId('qa') : byId('noteCard')),
    prompt: () => byId('result'),
    extras: () => [byId('recipeCard'), byId('output')].find(vis)
  };
  function jump(key) {
    const el = target[key]?.();
    if (!el) return;
    looking = key;
    el.scrollIntoView({ block: 'start', behavior: ms(1) ? 'smooth' : 'auto' });
  }
  /* Which part is in view: the last target whose top has passed a line a third of the way down. */
  function spy() {
    if (!landed) return;
    const line = innerHeight / 3;
    let at = 'jumble';
    for (const k of ['jumble', 'questions', 'prompt', 'extras']) {
      const el = target[k]();
      if (vis(el) && el.getBoundingClientRect().top <= line) at = k;
    }
    looking = at === 'questions' && !vis(byId('qa')) ? 'prompt' : at;
  }

  onMount(() => {
    read();
    const mo = new MutationObserver(read);
    for (const id of ['qa', 'result']) { const el = byId(id); if (el) mo.observe(el, { attributes: true, attributeFilter: ['hidden'] }); }
    const made = byId('madeBy'); if (made) mo.observe(made, { childList: true, characterData: true, subtree: true });
    const iv = setInterval(read, 600);   /* the prompt box is filled by value, which no observer sees */
    let raf = 0;
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; spy(); }); };
    addEventListener('scroll', onScroll, { passive: true });
    return () => { mo.disconnect(); clearInterval(iv); removeEventListener('scroll', onScroll); cancelAnimationFrame(raf); };
  });
  $effect(() => { if (landed) { looking = 'prompt'; requestAnimationFrame(spy); } });

  const t = $derived(ui.trail);
  const cooking = $derived(!!t?.going && !t.ready);
  /* The step you're on: 0 Jumble, 1 Questions, 2 Cooking, 3 Prompt (4 Extras only by scrolling there). */
  const at = $derived(
    cooking ? (t.intro || t.asking || t.act <= 1 ? 1 : t.act >= 5 ? 3 : 2)
    : t?.going && t.ready ? 3
    : landed ? -1
    : qaUp ? 1
    : 0
  );
  const actOf = $derived(cooking && at === 2 ? Math.min(3, Math.max(1, t.act - 1)) : 0);
  const order = ['jumble', 'questions', 'cooking', 'prompt', 'extras'];
  const steps = $derived([
    { key: 'jumble', n: 1, word: 'Jumble', line: 'Say it' },
    { key: 'questions', n: 2, word: 'Questions', line: at === 1 && t?.asking ? 'Your turn' : at === 1 ? 'Reading it' : 'A few taps' },
    { key: 'cooking', n: 3, word: 'Cooking', line: actOf ? `${actOf} of 3` : 'Pal cooks' },
    { key: 'prompt', n: 4, word: 'Prompt', line: at === 3 ? 'Order up!' : 'Copy it' },
    { key: 'extras', n: 5, word: 'Extras', line: 'Tools' }
  ]);
  /* done | now | next. After landing everything is done and the part in view is lit. */
  function stepState(i) {
    if (at === -1) return order[i] === looking ? 'now done' : 'done';
    return i < at ? 'done' : i === at ? 'now' : 'next';
  }
  const jumpy = $derived(at === -1);
</script>

<nav class="journey trail" class:cooking class:jumpy class:over={ui.cookScreen} aria-label="Your progress" id="trail">
  <ol>
    {#each steps as s, i (s.key)}
      {@const st = stepState(i)}
      {@const isNow = st.startsWith('now')}
      {@const isDone = st.endsWith('done')}
      <li class={st} data-step={s.key} aria-current={isNow ? 'step' : undefined}>
        {#if jumpy}
          <button type="button" class="hit" id={'trail-' + s.key} onclick={() => jump(s.key)}>
            <span class="dot" aria-hidden="true">✓</span>
            <span class="word">{s.word}<span class="sr">, done{isNow ? ', you are here' : ''}. Jump there</span></span>
            <span class="line">{s.line}</span>
          </button>
        {:else}
          <span class="hit">
            <span class="dot" aria-hidden="true">{isDone ? '✓' : s.n}</span>
            <span class="word">{s.word}<span class="sr">{isDone ? ', done' : isNow ? ', you are here' : ''}</span></span>
            <span class="line">{s.line}</span>
          </span>
        {/if}
      </li>
    {/each}
  </ol>
</nav>

<style>
  /* Phones: one slim row of five paper tabs, stuck to the top once you scroll (sticky inside the page column). */
  .trail { position: sticky; top: 0; z-index: 30; margin-inline: -8px; padding: 9px 8px 6px; background: color-mix(in srgb, var(--bg) 92%, transparent);
    -webkit-backdrop-filter: blur(6px); backdrop-filter: blur(6px); }
  /* On the cooking screen (it covers the page) the strip rides on top of it, in the same place. */
  .trail.over { position: fixed; top: 0; left: 0; right: 0; z-index: 68; margin: 0 auto; max-width: 656px;
    padding: max(8px, env(safe-area-inset-top)) max(8px, env(safe-area-inset-right)) 6px max(8px, env(safe-area-inset-left)); }
  /* Each tab grows from its own word, so Questions gets the room it needs and nothing is cut, even at 320px. */
  ol { list-style: none; margin: 0; padding: 0 3px 0 0; display: flex; gap: 4px; }   /* room for the last corner badge */
  li { flex: 1 1 auto; min-width: 0; display: flex; }
  li[data-step='questions'] { flex-shrink: 0; }
  .hit {
    position: relative; width: 100%; min-height: 44px; display: grid; grid-template-columns: minmax(0, 1fr); justify-items: center; align-content: center; row-gap: 0;
    padding: 5px 3px 6px; text-align: center; border-radius: 10px; background: var(--card); border: 1px solid var(--card-edge); box-shadow: 0 2px 0 var(--card-edge);
    font: inherit; color: inherit; box-sizing: border-box;
    transition: background var(--dur) var(--ease), border-color var(--dur) var(--ease);
  }
  button.hit { cursor: pointer; -webkit-tap-highlight-color: transparent; touch-action: manipulation; }
  button.hit:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; }
  /* The number or ✓ is a small badge on the tab's corner, so the word gets the whole width. */
  .dot { position: absolute; top: -6px; right: -3px; min-width: 17px; height: 17px; padding: 0 3px; box-sizing: border-box; border-radius: 999px;
    display: grid; place-items: center; font-family: var(--font-head); font-weight: 700; font-size: 10.5px; line-height: 1; color: var(--muted);
    background: var(--bg); border: 1px solid var(--card-edge); }
  .word { max-width: 100%; font-family: var(--font-head); font-weight: 600; font-size: 13px; color: var(--ink); white-space: nowrap; overflow: hidden; text-overflow: clip; letter-spacing: -0.01em; }
  .line { max-width: 100%; font-size: 11px; color: var(--muted); line-height: 1.25; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .done .dot { color: var(--on-dark); background: var(--ok); border-color: var(--ok); }
  .next .hit { background: transparent; box-shadow: none; border-style: dashed; }
  /* The step you're on: the deeper coral (v2.1.126), white text clears 4.5:1 in every theme. */
  .now .hit { background: var(--coral-shadow); border-color: var(--coral-shadow); box-shadow: 0 2px 0 color-mix(in srgb, var(--coral-shadow) 70%, var(--ink)); }
  .now .word, .now .line { color: var(--on-dark); }
  .now .dot { color: var(--coral-shadow); background: var(--on-dark); border-color: var(--coral-shadow); }
  .now .line { font-weight: 700; }
  @media (prefers-reduced-motion: no-preference) {
    .cooking .now .dot { display: inline-block; animation: trailpulse 1.6s ease-in-out infinite; }
    @keyframes trailpulse { 50% { transform: scale(1.18); } }
  }
  @media (max-width: 359px) {
    .trail { margin-inline: -14px; padding-inline: 4px; }
    ol { gap: 4px; }
    .hit { padding-inline: 2px; }
    .word { font-size: 12px; letter-spacing: -0.02em; }
    .line { font-size: 10.5px; }
  }

  /* iPad and computer: the same steps stacked as a left rail, 20px in from the edge (never an edge gesture). */
  @media (min-width: 740px) {
    .trail, .trail.over { position: fixed; top: 50%; left: max(20px, env(safe-area-inset-left)); right: auto; translate: 0 -50%; z-index: 68;
      width: 132px; max-width: none; margin: 0; padding: 8px; border-radius: 16px; background: color-mix(in srgb, var(--bg) 92%, transparent);
      border: 1px solid var(--card-edge); }
    ol { flex-direction: column; gap: 6px; }
    .hit { padding: 8px 10px 9px; justify-items: start; text-align: left; }
    .word { font-size: 15px; }
    .dot { top: 50%; right: 8px; translate: 0 -50%; min-width: 20px; height: 20px; font-size: 12px; }
    .line { font-size: 12px; }
  }

  /* Classic theme (v2.1.127): plain steps, no paper tabs. */
  :global(:root[data-theme='classic']) .hit { box-shadow: none; border-radius: 8px; }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
</style>
