<script>
  /* 📝 Your note (v2.1.118, lib/note.svelte.js): the note every build makes. Package C1 (SPEC LOCKED 12/08) put it
     above the prompt as a collapsible with its title: 📝 + the note's headline (no key: the first few words you said).
     Tap to open the whole note (summary, key ideas, to-dos, open questions, your answers and your words), tap again
     to close. Copying it and Save to Notes live in the 📝 Notes pouch on the results belt. */
  import { slide } from 'svelte/transition';
  import { myNote } from './lib/note.svelte.js';
  import { ms, SPEED } from './lib/motion.js';

  /* v2.1.175: Pal's Pocket shows a kept prompt's saved note with this same card (note = its saved parts). Without
     it, the card shows the note of the prompt on screen and keeps the page's ids. */
  let { note = null } = $props();
  const saved = note != null;
  const uid = saved ? 'pnote' + Math.random().toString(36).slice(2, 8) : 'noteBody';
  let open = $state(false);
  $effect.pre(() => { if (!saved) { myNote.run; open = false; } });
  const n = $derived(saved ? note : myNote.parts);
  const flat = (t) => String(t || '').replace(/\s+/g, ' ').trim();
  /* The title: the headline, or the first few words (no key, so no headline). */
  function firstWords(t) { const w = flat(t).split(' ').filter(Boolean); const s = w.slice(0, 6).join(' ').replace(/[,;:.!?-]+$/, ''); return s ? s + (w.length > 6 ? '...' : '') : ''; }
  const title = $derived(n ? flat(n.headline) || firstWords(n.words) || 'Your note' : '');
  const peek = $derived(n ? flat(n.summary) || (n.headline ? flat(n.words) : '') : '');
</script>

{#if n}
  <div class="notecard" class:saved id={saved ? undefined : 'noteCard'}>
    <button type="button" class="nhead" id={saved ? undefined : 'noteToggle'} aria-expanded={open} aria-controls={uid} onclick={() => (open = !open)}>
      <span class="ic" aria-hidden="true">📝</span>
      <span class="words"><b id={saved ? undefined : 'noteTitle'}>{title}</b><small>{open ? 'Your note: tap to close' : peek || 'Your note: tap to open'}</small></span>
      <span class="chev" class:up={open} aria-hidden="true">›</span>
    </button>
    {#if open}
      <div class="nbody" id={uid} transition:slide={{ duration: ms(SPEED.reveal) }}>
        {#if n.summary}<h3>📝 Summary</h3><p>{n.summary}</p>{/if}
        {#if n.keyIdeas?.length}<h3>💡 Key ideas</h3><ul>{#each n.keyIdeas as x}<li>{x}</li>{/each}</ul>{/if}
        {#if n.actionItems?.length}<h3>✅ To-dos</h3><ul class="todo">{#each n.actionItems as x}<li>{x}</li>{/each}</ul>{/if}
        {#if n.unknowns?.length}<h3>❓ Open questions</h3><ul>{#each n.unknowns as x}<li>{x}</li>{/each}</ul>{/if}
        {#if n.answers?.length}<h3>🧩 Your answers</h3><ul>{#each n.answers as x}<li><b>{x.q}</b> {x.a}</li>{/each}</ul>{/if}
        {#if n.words}<h3>🗣️ {n.clean ? 'Your words, cleaned up' : 'Your words'}</h3><p class="said">{n.words}</p>{/if}
      </div>
    {/if}
  </div>
{/if}

<style>
  .notecard { margin-bottom: 10px; border: 1px solid var(--line); border-radius: var(--r-md, 14px); background: var(--bg); overflow: hidden; }
  .nhead { width: 100%; display: flex; align-items: center; gap: 10px; text-align: left; border: 0; border-radius: 0; background: transparent; padding: 10px 14px; min-height: 56px; }
  .ic { font-size: 22px; line-height: 1; }
  .saved { margin-bottom: 0; }
  .words { flex: 1; min-width: 0; display: grid; gap: 1px; }
  .words b { font-size: 16px; color: var(--ink); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .words small { font-size: 14px; color: var(--muted); line-height: 1.35; overflow: hidden; text-overflow: ellipsis; display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; }
  .chev { font-size: 24px; color: var(--muted); transition: rotate var(--dur-reveal) var(--ease); rotate: 90deg; }
  .chev.up { rotate: -90deg; }
  .nbody { padding: 2px 14px 14px; display: grid; gap: 6px; font-size: 15px; line-height: 1.5; }
  .nbody p, .nbody ul { margin: 0; }
  .nbody ul { padding-left: 20px; display: grid; gap: 2px; }
  .nbody ul.todo { list-style: none; padding-left: 0; }
  .nbody ul.todo li::before { content: '☐ '; }
  h3 { margin: 8px 0 0; font-size: 14px; font-weight: 700; color: var(--muted); }
  .said { white-space: pre-wrap; overflow-wrap: anywhere; color: var(--ink); }
</style>
