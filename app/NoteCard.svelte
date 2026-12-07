<script>
  /* 📝 Your note (v2.1.118, lib/note.svelte.js): the note every build makes, shown under the prompt.
     Closed, it's one line: what the note is about. Open, it's the whole note: summary, key ideas,
     to-dos, open questions, your answers and your words. The copy buttons sit right under it
     (App.svelte: Copy prompt + my note, Copy my note only). */
  import { slide } from 'svelte/transition';
  import { myNote } from './lib/note.svelte.js';
  import { ms } from './lib/motion.js';

  let open = $state(false);
  $effect.pre(() => { myNote.run; open = false; });
  const n = $derived(myNote.parts);
  const peek = $derived(n ? (n.headline || n.summary || n.words || '').replace(/\s+/g, ' ').trim() : '');
</script>

{#if n}
  <div class="notecard" id="noteCard">
    <button type="button" class="nhead" id="noteToggle" aria-expanded={open} aria-controls="noteBody" onclick={() => (open = !open)}>
      <span class="ic" aria-hidden="true">📝</span>
      <span class="words"><b>Your note</b><small>{open ? 'What you told JumblePal, sorted out' : peek || 'What you told JumblePal, sorted out'}</small></span>
      <span class="chev" class:up={open} aria-hidden="true">›</span>
    </button>
    {#if open}
      <div class="nbody" id="noteBody" transition:slide={{ duration: ms(220) }}>
        {#if n.headline}<p class="headline">{n.headline}</p>{/if}
        {#if n.summary}<h3>📝 Summary</h3><p>{n.summary}</p>{/if}
        {#if n.keyIdeas.length}<h3>💡 Key ideas</h3><ul>{#each n.keyIdeas as x}<li>{x}</li>{/each}</ul>{/if}
        {#if n.actionItems.length}<h3>✅ To-dos</h3><ul class="todo">{#each n.actionItems as x}<li>{x}</li>{/each}</ul>{/if}
        {#if n.unknowns.length}<h3>❓ Open questions</h3><ul>{#each n.unknowns as x}<li>{x}</li>{/each}</ul>{/if}
        {#if n.answers.length}<h3>🧩 Your answers</h3><ul>{#each n.answers as x}<li><b>{x.q}</b> {x.a}</li>{/each}</ul>{/if}
        {#if n.words}<h3>🗣️ {n.clean ? 'Your words, cleaned up' : 'Your words'}</h3><p class="said">{n.words}</p>{/if}
      </div>
    {/if}
  </div>
{/if}

<style>
  .notecard { border: 1px solid var(--line); border-radius: var(--r-md, 14px); background: var(--bg); overflow: hidden; }
  .nhead { width: 100%; display: flex; align-items: center; gap: 10px; text-align: left; border: 0; border-radius: 0; background: transparent; padding: 10px 14px; min-height: 56px; }
  .ic { font-size: 22px; line-height: 1; }
  .words { flex: 1; min-width: 0; display: grid; gap: 1px; }
  .words b { font-size: 16px; color: var(--ink); }
  .words small { font-size: 14px; color: var(--muted); line-height: 1.35; overflow: hidden; text-overflow: ellipsis; display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; }
  .chev { font-size: 24px; color: var(--muted); transition: rotate 0.2s ease; rotate: 90deg; }
  .chev.up { rotate: -90deg; }
  .nbody { padding: 2px 14px 14px; display: grid; gap: 6px; font-size: 15px; line-height: 1.5; }
  .nbody p, .nbody ul { margin: 0; }
  .nbody ul { padding-left: 20px; display: grid; gap: 2px; }
  .nbody ul.todo { list-style: none; padding-left: 0; }
  .nbody ul.todo li::before { content: '☐ '; }
  .headline { font-weight: 700; font-size: 16px; }
  h3 { margin: 8px 0 0; font-size: 14px; font-weight: 700; color: var(--muted); }
  .said { white-space: pre-wrap; overflow-wrap: anywhere; color: var(--ink); }
</style>
