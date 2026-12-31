<script>
  /* 👀 What Pal used (#125 Build 1, SPEC LOCKED 12/21), so nothing about you lands in a prompt quietly.
       - The chip on a finished prompt: Pal used 1 thing about you. Tap it to take the fact out of this
         prompt, or choose Never use this one (it stays saved, marked, with Use again where you saved it).
       - A My context piece you picked that this request didn't need: one line with Use it anyway. It shows
         with the questions too (place="qa"), where using it costs nothing extra.
       - 📌 Pal added N things from your context (Build 4): facts the Quality check found missing. Tap to peek,
         with one Undo that puts the prompt back.
       - 🪄 Shortcut help Pal added because of what you said, no starter picked (AGT-167): Take it out, or Put it back.
     app.js fills ui.used (usedSync) and does the work (factOut, contextAnyway). */
  import { slide } from 'svelte/transition';
  import { ui } from './lib/ui.svelte.js';
  import { walk } from './lib/walk.svelte.js';
  import { ms, SPEED } from './lib/motion.js';
  let { place = 'result' } = $props();
  let open = $state(false);
  let peek = $state(false);
  const added = $derived(place === 'result' && u && u.added ? u.added : []);
  const u = $derived(ui.used);
  const facts = $derived(place === 'result' && u ? u.facts : []);
  const act = (detail) => window.dispatchEvent(new CustomEvent('stp-act', { detail: { where: place, ...detail } }));
</script>

{#if u && (facts.length || added.length || u.skipped.length || (place === 'result' && (u.note || u.coach)))}
  <div class="used" id={place === 'result' ? 'usedFacts' : 'usedFactsQa'}>
    {#if place === 'result' && u.coach}
      <div class="coach" id="coachNote">
        <p>{u.coach === 'on' ? "🪄 Sounds like you're making a Shortcut, so Pal added step-by-step help for your AI." : '🪄 Shortcut help is out of this prompt.'}</p>
        <button type="button" class="coachbtn" id="coachFlip" disabled={u.busy} onclick={() => act({ act: 'coachflip' })}>{u.coach === 'on' ? 'Take it out' : 'Put it back'}</button>
      </div>
    {/if}
    {#if facts.length}
      <button type="button" class="usedchip" id="usedChip" aria-expanded={open} onclick={() => (open = !open)}>👀 Pal used {facts.length} {facts.length === 1 ? 'thing' : 'things'} about you <span aria-hidden="true">{open ? '▴' : '▾'}</span></button>
      {#if open}
        <ul transition:slide={{ duration: ms(SPEED.reveal) }}>
          {#each facts as f (f)}
            <li>
              <p>{f}</p>
              <div class="acts">
                <button type="button" class="factout" disabled={u.busy} onclick={() => act({ act: 'factout', fact: f })}>Take it out</button>
                <button type="button" class="factnever" disabled={u.busy} onclick={() => act({ act: 'factnever', fact: f })}>Never use this one</button>
              </div>
            </li>
          {/each}
        </ul>
      {/if}
    {/if}
    {#if added.length}
      <button type="button" class="usedchip" id="addedChip" aria-expanded={peek} onclick={() => (peek = !peek)}>Pal added {added.length} {added.length === 1 ? 'thing' : 'things'} {walk.on ? 'you saved' : 'from your context'} 👀 <span aria-hidden="true">{peek ? '▴' : '▾'}</span></button>
      {#if peek}
        <div class="skip" id="addedFacts" transition:slide={{ duration: ms(SPEED.reveal) }}>
          {#each added as f (f)}<p>📌 {f}</p>{/each}
          <button type="button" class="anyway" id="addedUndo" disabled={u.busy} onclick={() => act({ act: 'ctxundo' })}>Undo</button>
        </div>
      {/if}
    {/if}
    {#each u.skipped as s (s.id)}
      <div class="skip">
        <p>📎 Pal left out <b>{s.title}</b>. {s.why === 'room' ? 'There was only room for what fits this one best.' : "It didn't seem to fit this one."}</p>
        <button type="button" class="anyway" disabled={u.busy} onclick={() => act({ act: 'ctxanyway', id: s.id })}>Use it anyway</button>
      </div>
    {/each}
    {#if place === 'result'}<p class="note" role="status">{u.busy ? 'Taking it out...' : u.note}</p>{/if}
  </div>
{/if}

<style>
  .used { display: grid; gap: var(--sp-2); min-width: 0; }
  p { margin: 0; font-size: var(--fs-sm); overflow-wrap: anywhere; }
  .usedchip { justify-self: start; min-height: var(--tap); padding: var(--sp-2) var(--sp-4); border-radius: var(--r-pill); font-size: var(--fs-sm); font-weight: 700; }
  ul { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--sp-2); }
  li, .skip, .coach { display: grid; gap: var(--sp-2); padding: var(--sp-3) var(--sp-4); border-radius: var(--r-md); border: 1.5px solid var(--line); background: var(--surface); }
  .acts { display: flex; flex-wrap: wrap; gap: var(--sp-2); }
  .acts button, .anyway, .coachbtn { justify-self: start; min-height: var(--tap); padding: var(--sp-2) var(--sp-3); border-radius: var(--r-pill); font-size: var(--fs-sm); font-weight: 700; }
  .note { color: var(--muted); }
  .note:empty { display: none; }
</style>
