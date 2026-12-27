<script>
  /* Give me some ideas (AGT-83, was its own "Not sure what to ask?" link): three tap questions,
     one at a time, then three ideas. Tapping one fills the words box. Nothing is saved.
     One door (v2.1.113): it opens from the Give me some ideas tile inside Not sure where to
     start?, in the same spot, so there is one helper to find instead of two that sound alike. */
  import { onMount, tick, untrack } from 'svelte';
  import { fade, slide } from 'svelte/transition';
  import { QUESTIONS, pickIdeas } from './lib/askdoor.js';
  import { starter } from './lib/starter.svelte.js';
  import { ms, SPEED } from './lib/motion.js';

  const open = $derived(starter.ideas);
  let step = $state(0);
  let answers = $state([]);
  let asking = $state('');   // the idea waiting on "Replace your words?"
  let filled = $state(false);
  let card = $state();
  const ideas = $derived(step >= QUESTIONS.length ? pickIdeas(answers) : []);
  let put = '';   // the last idea this card put in the box: swapping it for another needs no question

  const box = () => document.getElementById('thoughts');
  const smooth = () => (ms(1) ? 'smooth' : 'auto');

  const door = () => document.getElementById('starterBtn') || document.getElementById('startTool');   /* the door sits in 🧭 Start (B2) */
  function close() { starter.ideas = false; asking = ''; door()?.focus({ preventScroll: true }); }

  /* Opening starts fresh, with focus on the first question. */
  $effect(() => {
    if (!starter.ideas) return;
    untrack(() => { step = 0; answers = []; asking = ''; filled = false; });
    tick().then(() => {
      card?.querySelector('[data-head]')?.focus({ preventScroll: true });
      card?.scrollIntoView({ block: 'nearest', behavior: smooth() });
    });
  });

  /* After a tap the old buttons are gone, so focus and the view move to the new question. The
     second tap of a double tap (detail 2) is ignored, so it can't answer the next one too. */
  async function show(n) {
    step = n; asking = '';
    await tick();
    card?.querySelector('[data-head]')?.focus({ preventScroll: true });
    card?.scrollIntoView({ block: 'nearest', behavior: smooth() });
  }

  function answer(c) { answers[step] = c; show(step + 1); }

  async function tapIdea(idea) {
    const had = box().value.trim();
    if (had && had !== put && had !== idea.text) {
      asking = idea.id;
      await tick();
      const yes = card?.querySelector('[data-replace]');
      yes?.focus({ preventScroll: true });
      yes?.parentElement.scrollIntoView({ block: 'nearest', behavior: smooth() });
      return;
    }
    use(idea);
  }

  async function use(idea) {
    const b = box();
    put = idea.text;
    b.value = idea.text;
    b.dispatchEvent(new Event('input', { bubbles: true }));   /* the rest of the page treats it as typed */
    starter.ideas = false; asking = ''; filled = true;
    await tick();
    door()?.focus({ preventScroll: true });
    b.scrollIntoView({ block: 'center', behavior: smooth() });
  }

  onMount(() => {
    const building = (e) => { if (e.target?.id === 'form') { starter.ideas = false; filled = false; } };
    /* the "In the box" line goes once the words change or are cleared */
    const typed = (e) => { if (e.target?.id === 'thoughts' && e.target.value !== put) filled = false; };
    document.addEventListener('submit', building, true);
    document.addEventListener('input', typed);
    return () => { document.removeEventListener('submit', building, true); document.removeEventListener('input', typed); };
  });
</script>

<!-- Escape closes the card while focus is anywhere in it. -->
<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="askwrap" onkeydown={(e) => { if (e.key === 'Escape' && open) close(); }}>
  <p class="filled" id="askFilled" role="status">{filled ? 'It\'s in the box. Change anything, then tap Write my prompt.' : ''}</p>

  {#if open}
    <div class="askdoor" id="askDoor" bind:this={card} transition:slide={{ duration: ms(SPEED.reveal) }}>
      <div class="head">
        <small id="askStep">{step < QUESTIONS.length ? `Question ${step + 1} of ${QUESTIONS.length}` : 'Tap one to put it in the box'}</small>
        <button type="button" class="x" id="askClose" aria-label="Close" onclick={close}>✕</button>
      </div>
      {#key step}
        <div class="body" in:fade={{ duration: ms(SPEED.reveal) }}>
          {#if step < QUESTIONS.length}
            <p class="q" data-head tabindex="-1" id="askQ">{QUESTIONS[step].q}</p>
            <div class="chips" role="group" aria-labelledby="askQ">
              {#each QUESTIONS[step].choices as c (c)}
                <button type="button" aria-pressed={answers[step] === c} onclick={(e) => e.detail < 2 && answer(c)}>{c}</button>
              {/each}
            </div>
          {:else}
            <p class="q" data-head tabindex="-1">Ideas for your week</p>
            <div class="ideacards">
              {#each ideas as i (i.id)}
                <div class="idea" class:asking={asking === i.id}>
                  <button type="button" class="pick" data-idea={i.id} onclick={(e) => e.detail < 2 && tapIdea(i)}><b>{i.title}</b><span>You'd get: {i.get}</span></button>
                  {#if asking === i.id}
                    <div class="confirm" role="group" aria-label="Replace your words?" transition:slide={{ duration: ms(SPEED.reveal) }}>
                      <p>Replace your words?</p>
                      <button type="button" class="primary" data-replace onclick={() => use(i)}>Replace</button>
                      <button type="button" data-keepmine onclick={() => { asking = ''; }}>Keep mine</button>
                    </div>
                  {/if}
                </div>
              {/each}
            </div>
          {/if}
        </div>
      {/key}
      {#if step > 0}
        <button type="button" class="getlink back" id="askBack" onclick={() => show(step < QUESTIONS.length ? step - 1 : 0)}>{step < QUESTIONS.length ? '‹ Back' : 'Start over'}</button>
      {:else}
        <button type="button" class="getlink back" id="askTopics" onclick={() => starter.begin()}>‹ Pick a topic instead</button>
      {/if}
    </div>
  {/if}
</div>

<style>
  /* The card sits right under Not sure where to start?, where the topic card was. */
  .askwrap { display: contents; }
  .filled { order: 2; flex-basis: 100%; margin: 0; font-size: 14px; color: var(--muted); }
  .filled:empty { position: absolute; width: 1px; height: 1px; overflow: hidden; }
  .askdoor {
    order: 3; flex-basis: 100%; min-width: 0; display: grid; grid-template-columns: minmax(0, 1fr); gap: 10px; padding: 14px;
    border-radius: 16px; background: var(--surface); border: 1px solid var(--line);
    scroll-margin-bottom: 110px;   /* clear of the floating Build button */
  }
  .head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
  .head small { color: var(--muted); font-weight: 700; font-size: 13px; }
  .x { min-height: 44px; min-width: 44px; margin: -6px 0; padding: 6px 12px; border-radius: 999px; background: var(--bg); border-color: transparent; color: var(--muted); }
  .body { display: grid; gap: 10px; }
  .q { margin: 0; font-family: var(--display); font-size: 19px; font-weight: 700; line-height: 1.3; }
  .q:focus { outline: none; }
  .chips { display: flex; flex-wrap: wrap; gap: 8px; }
  .chips button { min-height: 44px; padding: 9px 14px; border-radius: 999px; font-size: 15px; font-weight: 700; background: var(--bg); border-color: transparent; }
  .chips button[aria-pressed='true'] { border-color: var(--accent); color: var(--accent); }
  .ideacards { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 160px), 1fr)); gap: 8px; align-items: start; }
  .idea { display: grid; gap: 8px; border-radius: 14px; background: var(--bg); border: 1px solid transparent; }
  .idea.asking { border-color: var(--accent); }
  .pick { display: grid; gap: 4px; align-content: start; text-align: left; width: 100%; min-height: 64px; padding: 12px; border-radius: 14px; background: transparent; border-color: transparent; }
  .pick b { font-size: 16px; font-weight: 700; }
  .pick span { font-size: 13px; color: var(--muted); font-weight: 400; line-height: 1.4; }
  .confirm { scroll-margin-bottom: 110px; display: flex; flex-wrap: wrap; gap: 8px; align-items: center; padding: 0 12px 12px; }
  .confirm p { margin: 0; flex-basis: 100%; font-weight: 700; font-size: 14px; }
  .confirm button { min-height: 44px; padding: 8px 14px; }
  .back { justify-self: start; min-height: 44px; }
</style>
