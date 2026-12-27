<script>
  import { fly } from 'svelte/transition';
  import { flip } from 'svelte/animate';
  import { chat, GOAL_MAX, HANDOFF } from './lib/chat.svelte.js';
  import { ms, SPEED } from './lib/motion.js';
  import { untrack } from 'svelte';
  import { ui } from './lib/ui.svelte.js';
  import { walk } from './lib/walk.svelte.js';
  import MicButton from './MicButton.svelte';

  /* Clarity mirror (AGT-13): fix the goal line before the prompt gets written. */
  let editingGoal = $state(false);
  let goalDraft = $state('');
  let goalBox = $state();
  function editGoal() {
    goalDraft = chat.need;
    editingGoal = true;
    setTimeout(() => { goalBox?.focus(); goalBox?.select(); }, 0);
  }
  function saveGoal(e) {
    e.preventDefault();
    chat.setGoal(goalDraft);
    editingGoal = false;
  }
  /* A new set of questions closes an open edit. */
  $effect(() => { chat.readGoal; chat.title; editingGoal = false; });
  /* 🚶 Walk with Pal: talk or type on every question. An answer sent stops the mic, so old words never land on the next one. */
  $effect(() => { chat.messages.length; if (untrack(() => walk.on)) walk.hush(); });
  let thread;
  let own;

  /* Change an answer. A tapped one is loaded into the box so you can say it your way. */
  function change(i) {
    const pin = chat.questions[i]?.pin;
    const was = chat.tapped[i] || pin ? chat.answers[i] || pin?.text : '';
    chat.edit(i);
    chat.draft = was || '';
    if (was) setTimeout(() => own?.focus(), 0);
  }

  /* 📌 Partly answered from your context: the cursor waits at the end of what Pal knows. */
  $effect(() => {
    if (chat.typing || !chat.pin || chat.pin.full || untrack(() => ui.exploring)) return;
    setTimeout(() => { if (own && !chat.typing) { own.focus({ preventScroll: true }); own.setSelectionRange(own.value.length, own.value.length); } }, 0);
  });
  const takes = $derived(!!chat.pin && chat.pin.full && chat.draft.trim() === chat.pin.text);

  function send(e) {
    e.preventDefault();
    const t = chat.draft;
    chat.draft = '';
    chat.reply(t);
  }

  /* Keep the newest message in view. Reading length and typing here is what
     makes this re-run whenever a message lands or the "..." bubble shows. */
  const inWindow = $derived(!!ui.trail && ui.trail.asking && !ui.trail.intro && !ui.trail.ready);   /* the card shows in the cooking window */
  $effect(() => {
    chat.messages.length; chat.typing; inWindow;
    if (untrack(() => ui.exploring)) return;   /* D3: exploring, the questions are answered from Pal's tour card or the pill; never yank the page */
    const last = thread?.lastElementChild, behavior = ms(1) ? 'smooth' : 'auto';
    if (!last) return;
    /* #129: on the cooking screen the card is its own window, so only the card scrolls (scrollIntoView moved the hidden
       page too). While the crumple still plays the card isn't up yet: this runs again when it is, a frame later so it's placed. */
    if (untrack(() => ui.cookScreen)) {
      if (!inWindow) return;
      const raf = requestAnimationFrame(() => {
        const card = last.closest('#qa');
        if (!card) return;
        if (walk.on) { card.scrollTo({ top: 0, behavior }); return; }   /* 🚶 the walk starts each question at the question, even on a small phone */
        /* AGT-288: the card comes up at its top, so the first question's intro isn't cut off. It then moves just enough for
           the answers, and on a very small phone (iPhone SE) for the answer box too. Once you've answered one, it follows along. */
        const first = !thread.querySelector('.msg.me');
        if (first) card.scrollTop = 0;
        const c = card.getBoundingClientRect(), r = last.getBoundingClientRect();
        const own = first && innerHeight > 620 ? null : card.querySelector('.composer')?.getBoundingClientRect();   /* the Your answer box comes along when it fits */
        const bottom = Math.max(r.bottom, own && own.height ? own.bottom : 0);
        const by = bottom > c.bottom ? Math.min(bottom - c.bottom, r.top - c.top) : r.top < c.top ? r.top - c.top : 0;
        if (by) card.scrollBy({ top: by, behavior });
      });
      return () => cancelAnimationFrame(raf);
    }
    last.scrollIntoView({ block: 'nearest', behavior });
  });
</script>

{#snippet bubble(m)}
  {#if m.from === 'me'}
    <!-- The new bubble lands where the chip was, so the second tap of a double tap is ignored while the next question types. -->
    <button type="button" class="mine" class:skipped={m.text === 'Skip'} disabled={chat.busy}
            onclick={() => { if (!chat.typing) change(m.q); }} aria-label="Your answer: {m.text}. Tap to change it">{m.text}</button>
  {:else}
    <p class:q={m.kind === 'q'} class:help={m.kind === 'help'}>{m.text}</p>
  {/if}
{/snippet}

<p class="eyebrow">A few quick questions</p>
<h2 id="qaTitle">{chat.title}</h2>
{#if chat.need}
  {#if editingGoal}
    <form class="goaledit" id="qaGoalEdit" onsubmit={saveGoal}>
      <label for="qaGoalInput">Your goal, in your words</label>
      <textarea id="qaGoalInput" bind:this={goalBox} bind:value={goalDraft} rows="2" maxlength={GOAL_MAX}
                enterkeyhint="done" onkeydown={(e) => { if (e.key === 'Enter' && !e.shiftKey) saveGoal(e); if (e.key === 'Escape') editingGoal = false; }}></textarea>
      <div class="goalbtns">
        <button type="submit" id="qaGoalSave" class="primary">Save goal</button>
        <button type="button" id="qaGoalCancel" onclick={() => (editingGoal = false)}>Cancel</button>
      </div>
    </form>
  {:else}
    <p id="qaNeed" class="need goal">
      <span class="goallbl">{chat.goalEdited ? 'Your goal (your words):' : 'Your goal:'}</span>
      <span id="qaGoalText">{chat.need}</span>
      <button type="button" id="qaGoalEditBtn" class="linkish goalbtn" disabled={chat.busy} onclick={editGoal}
              aria-label="Edit your goal">Edit</button>
    </p>
    {#if !chat.goalEdited}<p class="goalhint" id="qaGoalHint">Not quite it? Tap Edit and fix it, so your prompt aims at the right thing.</p>{/if}
  {/if}
{/if}
<p id="qaPlan" class="plan">{chat.plan}</p>
<!-- #56 Skip all questions (v2.1.45, Kevin 11/17: "too tucked in the corner"): a full-width bar right above the
     first question, where the eye lands after the goal. Writes now with whatever is answered (0 is fine). -->
{#if chat.questions.length && !chat.done}
  <button type="button" class="skipall" id="qaSkip" disabled={chat.busy} aria-label="Skip all questions and write my prompt now" onclick={() => chat.finish(true)}>
    <span>⏭ Skip all questions</span><small>Write my prompt now</small>
  </button>
{/if}

<div id="qaList" class="thread" bind:this={thread} role="log" aria-live="polite" aria-label="Questions and your answers">
  {#each chat.messages as m (m.id)}
    <div class="msg {m.from}" in:fly={{ y: 10, duration: ms(SPEED.reveal) }}>{@render bubble(m)}</div>
  {/each}
  {#if chat.typing}
    <div class="msg ai typing" aria-label="Writing the next question"><span></span><span></span><span></span></div>
  {:else if chat.current >= 0 && !chat.done}
    <div class="chips" role="group" aria-label="Quick answers" in:fly={{ y: 6, duration: ms(SPEED.reveal) }}>
      {#if chat.pin}
        <!-- 📌 Answered from your context: first in the list, so it shows on a phone and in big and simple mode. -->
        <form class="pinned" onsubmit={send}>
          <p class="pintag" id="qaPin">📌 {walk.on ? 'From what you saved' : 'From your context'}: <b>{chat.pin.title}</b><span>{chat.pin.full ? 'Tap ✓ to use it, or tap the words to change them.' : 'Pal knows part of this. Finish it, or send it as is.'}</span></p>
          <textarea id="qaOwn" rows="2" bind:this={own} bind:value={chat.draft} placeholder="Your answer" autocomplete="off" enterkeyhint="send"
                    aria-label={walk.on ? 'Your answer, filled in from what you saved' : 'Your answer, filled in from your context'} disabled={chat.busy}
                    onkeydown={(e) => { if (e.key === 'Enter' && !e.shiftKey && chat.draft.trim()) send(e); }}></textarea>
          <button type="submit" class="use" disabled={!chat.draft.trim() || chat.busy}>{takes ? '✓ Use this' : 'Send'}</button>
        </form>
      {/if}
      {#each chat.questions[chat.current].choices as c}
        <button type="button" disabled={chat.busy} onclick={() => chat.reply(c, true)}>{c}</button>
      {/each}
      <button type="button" class="pick" disabled={chat.busy} onclick={() => chat.handOff()}
              aria-label="You pick: let your AI choose this one">🤷 You pick</button>
      <button type="button" class="skip" disabled={chat.busy} onclick={() => chat.skip()}>Skip</button>
    </div>
  {/if}
</div>

{#if chat.current >= 0 && !chat.done}
  {#if !chat.pin}
  <form class="composer" onsubmit={send}>
    <input id="qaOwn" bind:this={own} bind:value={chat.draft} placeholder="Your answer" autocomplete="off"
           enterkeyhint="send" aria-label="Type your own answer" disabled={chat.busy || chat.typing}>
    <button type="submit" disabled={!chat.draft.trim() || chat.busy || chat.typing}>Send</button>
  </form>
  {/if}
  {#if walk.on}<div class="qatalk"><MicButton target="qaOwn" name="qaMic" /></div>{/if}
{/if}

{#if chat.brief.length}
  <div class="brief">
    <p>Going into your prompt</p>
    <ul>
      {#each chat.brief as a (a.i)}
        <li animate:flip={{ duration: ms(SPEED.reveal) }}>
          <!-- B3: guarded like the bubbles, so the second tap of a double tap (landing here once the card's Skip all bar steps aside for the dock's) never reopens a question -->
          <button type="button" disabled={chat.busy} onclick={() => { if (!chat.typing) change(a.i); }}>
            <span>{a.question}{#if a.tapped}<em class="tapped"> (suggested, tap to say it your way)</em>{/if}</span><b>{a.answer === HANDOFF ? 'You pick (your AI chooses)' : a.answer}</b>
          </button>
        </li>
      {/each}
    </ul>
  </div>
{/if}

<!-- Idea mwk245csqohp (v2.1.43): after the last answer, Write my prompt shows right here in the card, under
     the questions, where your eyes already are. The dock's Write my prompt stays too (NextDock.svelte, #17). -->
{#if chat.done}
  <div class="cardgo" in:fly={{ y: 8, duration: ms(SPEED.reveal) }}>
    <button type="button" class="primary" id="qaGoCard" disabled={chat.busy} onclick={() => chat.finish(false)}>✍️ Write my prompt</button>
    <small>All set. Tap to write it, or tap any answer above to change it.</small>
  </div>
{/if}


<style>
  .pinned { display: grid; gap: var(--sp-2); width: 100%; padding: var(--sp-3); border: 1.5px solid var(--accent); border-radius: var(--r-md); background: var(--surface); }
  .pintag { margin: 0; font-size: var(--fs-sm); overflow-wrap: anywhere; }
  .pintag span { display: block; color: var(--muted); }
  .pinned textarea { width: 100%; min-width: 0; padding: var(--sp-2) var(--sp-3); font: inherit; resize: vertical; }
  .pinned .use { width: 100%; }
  .skipall { display: flex; width: 100%; min-height: 52px; align-items: center; justify-content: space-between; gap: var(--sp-2);
    margin: var(--sp-2) 0 var(--sp-3); padding: var(--sp-2) var(--sp-4); border-radius: var(--r-md);
    border: 1.5px solid var(--accent); background: var(--accent-soft); color: var(--accent); font-weight: 800; font-size: var(--fs-md); }
  .skipall small { font-weight: 600; font-size: var(--fs-sm); color: var(--muted); }
  .cardgo { display: grid; gap: var(--sp-1); margin-top: var(--sp-3); }
  .cardgo .primary { width: 100%; min-height: 52px; font-size: var(--fs-md); font-weight: 800; }
  .cardgo small { color: var(--muted); text-align: center; }
</style>
