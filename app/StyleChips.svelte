<script>
  /* 🧬 Your style (#125 Build 2, SPEC LOCKED 12/21): tap chips in Fine-tune, under the sliders, for everyone.
     Starts empty, saves by itself. A fact typed into Add your own goes to Facts about you instead, so
     nothing personal rides along in every prompt. A core from before this build moved over by itself
     (core.svelte.js); its facts wait here for a Keep or a Toss. */
  import { core } from './lib/core.svelte.js';
  import { memory, MAX_FACTS, MAX_LEN } from './lib/memory.svelte.js';
  import { GROUPS, MAX_OWN, MAX_OWN_LEN } from './lib/style.js';
  import { isStyle } from './lib/relevance.js';
  import { ui } from './lib/ui.svelte.js';

  let draft = $state('');
  let said = $state('');
  let oldSaid = $state('');
  let sure = $state(false);

  /* A chip isn't a form field, so tell the dock something changed (after a build it offers Rebuild). */
  const changed = () => document.getElementById('thoughts')?.dispatchEvent(new Event('stp:changed'));
  const off = $derived(memory.on ? '' : ' It gets used once Tailor prompts to me is on, down there.');

  function add() {
    const l = draft.trim();
    said = '';
    if (!l) return;
    if (!isStyle(l, 'soul')) {
      if (memory.has(l)) said = 'That one is already in Facts about you.';
      else if (memory.facts.length >= MAX_FACTS) { said = `That sounds like a fact, and Facts about you is full (${MAX_FACTS}). Forget one there first.`; return; }
      else { memory.add(l); said = 'That sounds like a fact about you, so Pal put it in Facts about you below.' + off; }
      ui.factsOpen = true; draft = ''; changed();
      return;
    }
    const no = core.addOwn(l);
    if (no === 'full') { said = `That's plenty (${MAX_OWN}). Take one out first.`; return; }
    said = no === 'same' ? 'Already on your list.' : '';
    draft = ''; changed();
  }

  function keep(o) {
    const no = core.keepOld(o);
    oldSaid = no === 'long' ? `That one is too long for a fact (${MAX_LEN} letters max). Add a shorter version under Facts about you, then Toss this one.`
      : no === 'full' ? `Facts about you is full (${MAX_FACTS}). Forget one there, then tap Keep again.`
      : 'Kept in Facts about you.' + off;
    ui.factsOpen = true;
  }
</script>

<div class="style" id="styleBox">
  <div class="head">
    <h3>🧬 Your style</h3>
    {#if core.has}
      <label class="sw"><input type="checkbox" id="styleOn" role="switch" aria-label="Use my style" bind:checked={core.on} onchange={() => core.save()}> <span>{core.on ? 'On' : 'Off'}</span></label>
    {/if}
  </div>
  <p class="hint">Goes into every prompt. Tap what fits, it saves by itself.</p>

  {#if core.old.length || oldSaid}
    <div class="old" id="oldFacts">
      {#if core.old.length}
        <p><b>Your old core had {core.old.length === 1 ? '1 fact' : core.old.length + ' facts'}.</b> Your style already moved. Keep a fact and it goes into Facts about you. Toss deletes it.</p>
        <ul>
          {#each core.old as o (o.t)}
            <li><span>{o.t}</span><span class="btns"><button type="button" class="keepit" aria-label="Keep: {o.t}" onclick={() => keep(o)}>Keep</button><button type="button" class="toss" aria-label="Toss: {o.t}" onclick={() => { core.tossOld(o); oldSaid = 'Tossed.'; }}>Toss</button></span></li>
          {/each}
        </ul>
      {/if}
      {#if oldSaid}<p class="hint" role="status">{oldSaid}</p>{/if}
    </div>
  {/if}

  {#each GROUPS as g (g.key)}
    <div class="group" role="group" aria-labelledby="style-{g.key}">
      <p id="style-{g.key}">{g.label} <small>({g.hint})</small></p>
      <div class="chips">
        {#each g.chips as c (c.id)}<button type="button" data-style={c.id} aria-pressed={core.picks.includes(c.id)} onclick={() => { core.toggle(c.id); changed(); }}>{c.label}</button>{/each}
      </div>
    </div>
  {/each}

  {#if core.clash.length}
    <p class="clash" id="styleClash" role="status">🎚️ {#each core.clash as c, i (c.id)}{i ? ' ' : ''}Your {c.slider} slider wins, so <b>{c.chip}</b> sits this one out.{/each}</p>
  {/if}

  {#if core.own.length}
    <ul class="own" id="styleOwn">
      {#each core.own as l (l)}<li><span>{l}</span><button type="button" class="x" aria-label="Take out: {l}" onclick={() => { core.removeOwn(l); changed(); }}>✕</button></li>{/each}
    </ul>
  {/if}
  <div class="addrow">
    <input type="text" id="styleAdd" aria-label="Add your own style" maxlength={MAX_OWN_LEN} placeholder="✏️ Add your own" bind:value={draft} onkeydown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }}>
    <button type="button" id="styleAddBtn" onclick={add} disabled={!draft.trim()}>Add</button>
  </div>
  {#if said}<p class="hint" id="styleSaid" role="status">{said}</p>{/if}
  {#if core.has}
    {#if sure}
      <p class="clear"><button type="button" class="link danger" id="styleClearYes" onclick={() => { core.clear(); sure = false; changed(); }}>Yes, clear it</button> <button type="button" class="link" onclick={() => (sure = false)}>Keep it</button></p>
    {:else}
      <p class="clear"><button type="button" class="link" id="styleClear" onclick={() => (sure = true)}>Clear my style</button></p>
    {/if}
  {/if}
</div>

<style>
  .style { display: grid; gap: 10px; grid-template-columns: minmax(0, 1fr); min-width: 0; }
  .head { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-height: 32px; }
  h3 { margin: 0; font-family: var(--display); font-size: 18px; }
  .hint { margin: 0; font-size: 14px; line-height: 1.4; color: var(--muted); }
  .sw { display: flex; align-items: center; gap: 8px; min-height: 44px; margin: -6px 0; font-size: 14px; font-weight: 700; color: var(--muted); cursor: pointer; }
  .sw input { appearance: none; -webkit-appearance: none; flex: none; width: 40px; height: 24px; margin: 0; border-radius: 999px; background: var(--line); position: relative; cursor: pointer; transition: background var(--dur-fast) var(--ease); }
  .sw input::after { content: ""; position: absolute; top: 3px; left: 3px; width: 18px; height: 18px; border-radius: 50%; background: var(--surface); box-shadow: 0 1px 2px rgba(0, 0, 0, 0.25); transition: transform var(--dur-fast) var(--ease); }
  .sw input:checked { background: var(--accent); }
  .sw input:checked::after { transform: translateX(16px); }
  .sw input:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; }
  .group { display: grid; gap: 6px; min-width: 0; }
  .group p { margin: 0; font-size: 15px; font-weight: 700; }
  .group small { font-weight: 500; font-size: 13px; color: var(--muted); }
  .clash { margin: 0; padding: 8px 12px; border-radius: 10px; background: var(--accent-soft); font-size: 14px; line-height: 1.4; }
  .old { display: grid; gap: 8px; padding: 10px 12px; border-radius: 12px; border: 1.5px dashed var(--line); font-size: 14px; line-height: 1.4; }
  .old p { margin: 0; }
  ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; }
  li { display: flex; align-items: center; gap: 8px; padding: 4px 4px 4px 12px; border-radius: 10px; background: var(--bubble); font-size: 15px; }
  .old li { flex-wrap: wrap; padding: 8px 8px 8px 12px; }
  li > span:first-child { flex: 1 1 140px; min-width: 0; overflow-wrap: anywhere; }
  .btns { display: flex; gap: 6px; }
  .btns button { min-height: 44px; padding: 6px 14px; border-radius: 999px; font-size: 14px; }
  .toss { color: var(--danger); }
  .x { flex: none; min-height: 44px; min-width: 44px; padding: 0; border: 0; border-radius: 999px; background: none; color: var(--muted); }
  .addrow { display: flex; gap: 8px; }
  .addrow input { flex: 1; min-width: 0; min-height: 44px; font: inherit; font-size: 16px; color: var(--ink); background: var(--surface); padding: 9px 12px; border: 1px solid var(--line); border-radius: 12px; }
  .clear { margin: 0; display: flex; gap: 14px; }
  .link { background: none; border: none; box-shadow: none; padding: 4px 2px; min-height: 32px; color: var(--muted); font: inherit; font-size: 14px; text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }
  .danger { color: var(--danger); }
  @media (prefers-reduced-motion: reduce) { .sw input, .sw input::after { transition: none; } }
</style>
