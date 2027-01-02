<script>
  /* 💾 The save point sheet (AGT-125, SPEC LOCKED 01/02): one save point (short, then everything), Edit, Change icon, See all, and
     which one to let go when you make one too many. Loads after the first screen (LazyPart). The rules are in lib/savepoints.js. */
  import { points } from './lib/savepoints.svelte.js';
  import { SECTIONS, SHORT, ICONS, ICON_NAMES, LIMIT, MAX, TITLE_MAX, readText, writeText, ago, quiet } from './lib/savepoints.js';
  import { letGo } from './lib/letgo.js';
  import { undo } from './lib/undo.svelte.js';
  import { tick, untrack } from 'svelte';
  import SaveIcon from './SaveIcon.svelte';
  import PalIcon from './PalIcon.svelte';
  import UndoToast from './UndoToast.svelte';

  let dialog = $state(), sheet = $state();
  let title = $state(''), text = $state(''), problem = $state(''), armed = $state(false), now = $state(Date.now()), said = $state('');
  const n = (x) => x.toLocaleString('en-US');
  const p = $derived(points.cur);
  const view = $derived(points.sheet === 'all' || points.sheet === 'drop' ? points.sheet : p ? points.sheet : '');
  const parts = $derived(p ? readText(p.text) : null);
  const shown = $derived(parts ? SECTIONS.filter((s) => parts[s.key].length && (points.whole || SHORT.includes(s.key))) : []);
  const some = $derived(shown.length ? shown : parts ? SECTIONS.filter((s) => parts[s.key].length).slice(0, 2) : []);
  const size = $derived(writeText(readText(text)).length);
  const pct = $derived(p ? Math.min(100, Math.round((p.text.length / LIMIT) * 100)) : 0);
  const quietest = $derived([...points.sorted].reverse().filter((x) => x.id !== points.on));
  const togo = (x) => { const q = quiet(x, now, x.id === points.on); return q.state === 'due' || q.state === 'marked' ? q.left : 0; };

  $effect(() => {
    if (!dialog) return;
    const v = view;
    untrack(() => {
      if (v && !dialog.open) dialog.showModal();
      if (!v && dialog.open) dialog.close();
      if (!v) return;
      now = Date.now(); armed = false; problem = ''; said = '';
      if (v === 'edit') { title = p.title; text = p.text; }
      tick().then(() => { if (sheet) sheet.scrollTop = 0; });
    });
  });
  const close = () => points.close();
  function backdrop(e) { if (e.target === dialog && view !== 'edit') close(); }   /* a stray tap never loses an edit */
  function goOn() {
    const id = p.id, box = document.getElementById('thoughts');
    if (dialog?.open) dialog.close();   /* closed inside the tap, so the box can take the cursor and the phone shows its keyboard */
    close(); points.turnOn(id);
    box?.focus({ preventScroll: true });
    document.getElementById('form')?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }
  function save() {
    const r = points.edit(p.id, title, text);
    if (r === 'empty') { problem = 'There is nothing in it yet.'; return; }
    if (r === 'long') return;
    points.whole = true; points.sheet = 'one';
    if (r === 'secret') tick().then(() => { said = 'Pal took out something that looked like a password or a key.'; });
  }
  function toss() { if (!armed) { armed = true; return; } const id = p.id; close(); letGo(id, true); }
  function pick(icon) { points.setIcon(p.id, icon); points.sheet = 'one'; }
  function back() { points.undoUpdate(p.id); said = 'Undone. It is back how it was.'; }
  /* One too many: one goes, then the new one is made right away. */
  function swap(id) { letGo(id); if (points.list.length < MAX) { close(); points.make(); } }
</script>

<dialog class="sp" id="pointSheet" bind:this={dialog} onclick={backdrop} onclose={() => { if (!dialog?.open && points.sheet) close(); }} oncancel={(e) => { if (view === 'edit') { e.preventDefault(); points.sheet = 'one'; } }} aria-labelledby="pointTitle">
  {#if view}
  <div class="sheet" bind:this={sheet} data-view={view}>
    <div class="grab" aria-hidden="true"></div>
    <div class="top">
      <SaveIcon id={view === 'all' || view === 'drop' ? 'save' : p.icon} size={68} />
      <div class="t">
        {#if view === 'all'}<h2 id="pointTitle">Save points</h2><p class="meta">{points.list.length} of {MAX}</p>
        {:else if view === 'drop'}<h2 id="pointTitle">Let one go first</h2><p class="meta">{MAX} is the most you can keep. Quietest first.</p>
        {:else if view === 'icon'}<h2 id="pointTitle">Pick an icon</h2><p class="meta">{p.title}</p>
        {:else if view === 'edit'}<h2 id="pointTitle">Edit {p.title}</h2><p class="meta">Yours to change</p>
        {:else}<h2 id="pointTitle">{p.title}</h2><p class="meta" id="pointWhen">{p.n ? (points.whole ? 'Updated ' + (p.n === 1 ? 'once' : p.n + ' times') : 'Updated ' + ago(p.at, now)) : 'Made ' + ago(p.made, now)}</p>{/if}
      </div>
      <button type="button" class="x" id="pointClose" aria-label="Close" onclick={close}>✕</button>
    </div>

    {#if view === 'one'}
      {#if points.whole}
        <div><div class="bar" class:full={pct >= 90}><i style="width: {pct}%"></i></div><p class="size" id="pointSize">{n(p.text.length)} of {n(LIMIT)} characters, {pct >= 90 ? 'almost full' : pct >= 60 ? 'filling up' : 'plenty of room'}</p></div>
        <div class="parts" id="pointAllParts">{#each shown as s (s.key)}<section><h3>{s.label}</h3>{#each parts[s.key] as l, i (i)}<p>{l}</p>{/each}</section>{/each}</div>
      {:else}
        <div class="nutshell" id="pointBrief">
          {#each some as s (s.key)}<p><b>{s.short || s.label}:</b> {parts[s.key].join('. ').replace(/([.?!…])\. /g, '$1 ')}</p>{/each}
          <div class="ends"><button type="button" class="link" id="pointEverything" onclick={() => (points.whole = true)}>See everything</button><button type="button" class="link" id="pointEditIt" onclick={() => (points.sheet = 'edit')}>Edit</button></div>
        </div>
      {/if}
      {#if said}<p class="said" role="status">{said}</p>{/if}
      <button type="button" class="big" id="pointContinue" onclick={goOn}><SaveIcon id="play" size={38} /><span>{points.on === p.id ? 'Keep going' : 'Continue'}</span></button>
      <div class="foot">
        {#if points.whole}<button type="button" class="link" id="pointEditAll" onclick={() => (points.sheet = 'edit')}>Edit</button>{/if}
        <button type="button" class="link" id="pointChange" onclick={() => (points.sheet = 'icon')}>Change icon</button>
        {#if p.before}<button type="button" class="link" id="pointUndoLast" onclick={back}>Undo last update</button>{/if}
        <button type="button" class="link" id="pointDelete" onclick={toss}>{armed ? 'Tap again to delete' : 'Delete'}</button>
      </div>
      {#if !points.whole}<p class="tip">Same chat still open? Your AI remembers.</p>{/if}

    {:else if view === 'edit'}
      <label class="lab" for="pointName">Name</label>
      <input id="pointName" maxlength={TITLE_MAX} bind:value={title}>
      <label class="lab" for="pointText">The story so far</label>
      <textarea id="pointText" rows="12" maxlength="12000" bind:value={text} oninput={() => (problem = '')}></textarea>
      <p class="size" class:over={size > LIMIT} id="pointEditSize" aria-live="polite">{size > LIMIT ? `Over by ${n(size - LIMIT)} characters. Trim it, so nothing gets cut.` : `${n(size)} of ${n(LIMIT)} characters`}</p>
      <p class="tip left">Keep the headings, like "Right now:". One thing per line.</p>
      {#if problem}<p class="said" role="alert">{problem}</p>{/if}
      <div class="two"><button type="button" class="plain" id="pointCancel" onclick={() => (points.sheet = 'one')}>Cancel</button><button type="button" class="big sm" id="pointSave" disabled={size > LIMIT} onclick={save}>Save</button></div>

    {:else if view === 'icon'}
      <div class="grid" role="group" aria-label="Icons">{#each ICONS as i (i)}<button type="button" data-pick={i} aria-label={ICON_NAMES[i]} aria-pressed={p.icon === i} onclick={() => pick(i)}><SaveIcon id={i} size={48} /></button>{/each}</div>

    {:else}
      {#each view === 'drop' ? quietest : points.sorted as x (x.id)}
        {@const left = togo(x)}
        <div class="item" class:soon={left} data-item={x.id}>
          <button type="button" class="open" onclick={() => (view === 'drop' ? swap(x.id) : points.show(x.id))} aria-label={view === 'drop' ? 'Let ' + x.title + ' go' : x.title}>
            <SaveIcon id={x.icon} size={50} /><span><b>{x.title}</b><small>{x.id === points.on ? 'On now' : left ? 'Goes away in ' + left + (left === 1 ? ' day' : ' days') : 'Used ' + ago(x.used, now)}</small></span>
          </button>
          {#if view === 'drop'}<button type="button" class="let" aria-hidden="true" tabindex="-1" onclick={() => swap(x.id)}>Let it go</button>
          {:else if left}<button type="button" class="kp" data-keep={x.id} onclick={() => points.keep(x.id)}>Keep it</button>{/if}
        </div>
      {:else}<p class="tip">No save points yet. Make one under any finished prompt.</p>{/each}
      {#if view === 'all'}
        <div class="palnote"><PalIcon name="pal-wink" size={40} /><p>Quiet for 30 days? Pal gives you a heads-up before it goes.</p></div>
        <p class="tip left" id="pointSafari">On Safari, stop by once a week or add JumblePal to your Home Screen, so your phone doesn't clear them.</p>
      {/if}
    {/if}
  </div>
  {#if undo.now}<UndoToast />{/if}
  {/if}
</dialog>

<style>
  .sp { border: 0; padding: 0; margin: auto auto 0; width: min(520px, 100%); max-width: 100%; max-height: calc(100dvh - 40px); border-radius: 28px 28px 0 0; background: var(--card); color: var(--ink); overflow: hidden; }
  .sp::backdrop { background: color-mix(in srgb, #0b1420 50%, transparent); }
  .sheet { box-sizing: border-box; max-height: calc(100dvh - 40px); overflow-y: auto; overscroll-behavior: contain; padding: 12px 20px calc(22px + env(safe-area-inset-bottom, 0px)); display: grid; grid-template-columns: minmax(0, 1fr); gap: 13px; }
  @media (min-width: 700px) { .sp { margin: auto; border-radius: 28px; } .grab { display: none; } }
  .grab { width: 44px; height: 5px; border-radius: 9px; background: var(--chip-bg); justify-self: center; }
  .top { display: flex; align-items: center; gap: 12px; }
  .t { flex: 1; min-width: 0; }
  h2 { margin: 0; font-family: var(--display); font-weight: 700; font-size: 25px; line-height: 1.15; overflow-wrap: anywhere; }
  p { margin: 0; font-size: 16px; line-height: 1.35; overflow-wrap: anywhere; }
  .meta { font-size: 15px; font-weight: 600; color: var(--muted); }
  .x { flex: none; width: 44px; height: 44px; min-height: 44px; padding: 0; border: 0; border-radius: 999px; background: var(--chip-bg); color: var(--ink); font-weight: 800; }
  .nutshell p { font-weight: 500; color: var(--ink); } .nutshell b { font-weight: 800; }
  .nutshell { display: grid; gap: 6px; padding: 12px 14px 4px; border-radius: 16px; background: var(--chip-bg); }
  .ends { display: flex; justify-content: space-between; }
  .link { min-height: 44px; padding: 0; border: 0; background: transparent; color: var(--ink); font-size: 15px; font-weight: 800; text-decoration: underline; }
  .bar { height: 8px; border-radius: 9px; background: var(--chip-bg); overflow: hidden; }
  .bar i { display: block; height: 8px; background: var(--ok); }
  .bar.full i { background: var(--warn); }
  .size { margin-top: 4px; font-size: 14px; font-weight: 600; color: var(--muted); font-variant-numeric: tabular-nums; }
  .size.over { color: var(--warn); font-weight: 800; }
  .parts { display: grid; gap: 9px; }
  h3 { margin: 0; font-family: var(--body); font-size: 15px; font-weight: 800; color: var(--coral-shadow); }
  :global(:root[data-theme="night"]) h3, :global(:root[data-theme="classic"]) h3 { color: var(--coral); }
  @media (prefers-color-scheme: dark) { :global(:root:not([data-theme])) h3 { color: var(--coral); } }
  .big { display: flex; align-items: center; justify-content: center; gap: 10px; min-height: 64px; margin-bottom: 5px; border: 0; border-radius: 20px; background: var(--cta); color: var(--on-cta); box-shadow: 0 5px 0 var(--cta-shadow); font-family: var(--display); font-weight: 600; font-size: 23px; }
  .big.sm { min-height: 54px; font-size: 19px; margin: 0 0 5px; }
  .big:disabled { opacity: 0.5; }
  .foot { display: flex; flex-wrap: wrap; justify-content: space-around; gap: 0 16px; margin-top: -4px; }
  .tip { font-size: 14px; font-weight: 600; color: var(--muted); text-align: center; }
  .tip.left { text-align: left; }
  .said { font-size: 15px; font-weight: 700; color: var(--ok); }
  .lab { font-size: 14px; font-weight: 800; color: var(--muted); margin-bottom: -8px; }
  input, textarea { box-sizing: border-box; width: 100%; min-width: 0; font: inherit; font-size: 16px; line-height: 1.45; color: var(--ink); background: var(--bg); border: 1px solid var(--card-edge); border-radius: 14px; padding: 10px 12px; }
  input { min-height: 46px; font-weight: 700; }
  .two { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 10px; }
  .plain { min-height: 54px; padding: 0 20px; border-radius: 20px; border: 2px solid var(--card-edge); background: var(--card); color: var(--ink); font-weight: 800; font-size: 16px; }
  .grid { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 8px; }
  .grid button { display: grid; place-items: center; min-height: 58px; padding: 4px 0; border: 2px solid transparent; border-radius: 16px; background: var(--chip-bg); }
  .grid button[aria-pressed='true'] { border-color: var(--ink); }
  .item { display: flex; align-items: center; gap: 8px; min-height: 72px; box-sizing: border-box; padding-right: 12px; border-radius: 18px; background: var(--card); border: 2px solid var(--card-edge); }
  .item.soon { background: var(--note); border-color: var(--note-edge); color: var(--note-ink); }
  .open { flex: 1; min-width: 0; min-height: 68px; display: flex; align-items: center; gap: 12px; padding: 8px 4px 8px 10px; border: 0; border-radius: 16px; background: transparent; color: inherit; text-align: left; }
  .open span { min-width: 0; line-height: 1.3; }
  .open b { display: block; font-size: 17px; font-weight: 800; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .open small { display: block; font-size: 14px; font-weight: 600; color: var(--muted); }
  .soon small { color: var(--note-muted); }
  .kp, .let { flex: none; display: inline-flex; align-items: center; align-self: center; line-height: 1; min-height: 44px; padding: 0 14px; border-radius: 999px; border: 0; background: #1F2A44; color: #FFFFFF; font-size: 15px; font-weight: 800; }
  .let { background: var(--chip-bg); color: var(--ink); }
  .palnote { display: flex; align-items: center; gap: 12px; padding: 10px 14px; border-radius: 16px; background: var(--chip-bg); }
  .palnote p { font-size: 15px; font-weight: 700; }
  button:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; }
</style>
