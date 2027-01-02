<script>
  /* My context: pick pieces of background for this prompt, or open the editor to write a new
     one (a title and a big text box). In the main app since v2.1.21 (#4): saving is opt-in
     (Save in this browser), and each piece shows its size against the 3,800 character cap.
     See lib/context.svelte.js. */
  import { tick, onMount } from 'svelte';
  import { ms, SPEED, glide } from './lib/motion.js';
  import { context, BUDGET, CAP } from './lib/context.svelte.js';
  import { ui } from './lib/ui.svelte.js';
  import { titleFrom } from './lib/firstline.js';
  import { savectx } from './lib/savectx.svelte.js';
  import { undo } from './lib/undo.svelte.js';
  import { points } from './lib/savepoints.svelte.js';
  import SaveIcon from './SaveIcon.svelte';
  import EmptyPal from './EmptyPal.svelte';
  import GrabChat from './GrabChat.svelte';
  import { stampText, stale } from './lib/grab.js';

  /* 📥 Grab from a chat (AGT-69, v2.1.129): the door sits with the chips; the panel opens under them.
     Each piece's stamp (📥 or ✏️, updated MM/DD) shows in its open box; past 30 days 🕰️ adds a
     refresh link: Grab a fresh one (grabbed) or Give it a refresh (typed, puts you in the text). */
  let grab = $state();
  let now = $state(Date.now());
  function refresh(c) {
    if (c.src === 'grab') { grab?.start(c.id); return; }
    const box = editor?.querySelector('#ctxText');
    box?.focus(); box?.setSelectionRange?.(box.value.length, box.value.length);
  }

  const n = (x) => x.toLocaleString('en-US');
  /* The budget chip: size and % of the 1,500 token budget. Past 100% with a key it says a
     squeeze is coming; after one, it shows before and after (memory only, this visit). */
  const budget = $derived.by(() => {
    if (context.squeezed) return 'squeezed ' + n(context.squeezed.before) + ' → ' + n(context.squeezed.after) + ' tokens · ' + context.pct + '%';
    const base = 'about ' + n(context.tokens) + ' tokens · ' + context.pct + '%';
    if (!context.over) return base;
    return base + (ui.hasKey && ui.matcher ? ' · Pal picks what fits when you build' : ui.hasKey ? ' · squeezes to fit when you build' : ' · over budget, used in full');
  });

  const len = (c) => c.text.trim().length;
  /* Compact chips (v2.1.28): recently used first, TOP shown, the rest behind +N more. A picked piece
     always shows, so you can see what's going into the prompt. Titles show without a leading "#". */
  const TOP = 3;
  let showAll = $state(false);
  const shown = $derived(showAll ? context.ordered : context.ordered.filter((c, i) => i < TOP || context.picked.includes(c.id)));
  const hidden = $derived(context.ordered.length - shown.length);
  const label = (c) => (c.title.trim().replace(/^#+\s*/, '') || 'Untitled');
  onMount(() => {
    const form = document.getElementById('form');
    const stamp = () => context.markUsed();
    form && form.addEventListener('submit', stamp, true);
    return () => form && form.removeEventListener('submit', stamp, true);
  });

  let armed = $state('');
  let editor = $state();

  /* Pills (v2.1.48, idea mwmevd3e9pix): the editor lists your pieces as pills and opens one
     at a time, so there's no scrolling past every big text box. `focus` is the open piece.
     ↩ Revert changes puts it back the way it was when you opened it (`snap`), and a delete
     shows the Undo toast, in case of a missed tap. Memory only, like the pieces. */
  let focus = $state('');
  let snap = $state(null);
  const cur = $derived(context.list.find((c) => c.id === focus) || null);
  const changed = $derived(!!(cur && snap && snap.id === cur.id && (snap.title !== cur.title || snap.text !== cur.text)));
  function show(id) {
    armed = ''; now = Date.now();
    const c = context.list.find((x) => x.id === id);
    focus = c ? c.id : '';
    snap = c ? { id: c.id, title: c.title, text: c.text } : null;
  }
  function revert() {
    if (!changed) return;
    context.update(snap.id, 'title', snap.title);
    context.update(snap.id, 'text', snap.text);
  }
  /* v2.1.49 (Test lab 11/19): the open piece sits right under its own pill (not below every pill),
     and the tapped pill comes to the top of the screen so its box is in view. ← All pieces, a delete,
     and + Add another snap back up to the pills instead of leaving you at the bottom. */
  const behavior = () => (ms(1) ? 'smooth' : 'auto');
  /* The pill goes to the top (under the C2 trail on a phone), unless that would leave the open piece's
     Delete row under the floating Add another / Done bar: on a short phone the row wins and the pill
     rides up a little (v2.1.152; the trail's 68px scroll padding pushed Delete behind the bar). */
  function toPill(id) {
    const pill = editor?.querySelector(`.ctxpill[data-pill="${id}"]`);
    if (!pill) return;
    const acts = editor.querySelector('.ctxitem .itemacts'), bar = editor.querySelector('.ctxbar');
    const pad = (parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0) + (parseFloat(getComputedStyle(pill).scrollMarginTop) || 0);
    let y = pill.getBoundingClientRect().top + scrollY - pad;
    if (acts && bar) {
      const barTop = innerHeight - (parseFloat(getComputedStyle(bar).bottom) || 0) - bar.offsetHeight;
      y = Math.max(y, acts.getBoundingClientRect().bottom + scrollY - barTop + 8);
    }
    scrollTo({ top: Math.max(0, y), behavior: behavior() });
  }
  function toPills() { (editor?.querySelector('.pillwrap') || editor)?.scrollIntoView({ block: 'start', behavior: behavior() }); }
  async function pickPill(id) {
    show(id);
    await tick();
    toPill(id);
  }
  async function back() {
    show('');
    await tick();
    toPills();
    editor?.querySelector('.ctxpill')?.focus({ preventScroll: true });
  }

  /* + New opens the new piece (it goes first) with the cursor in its title. Edit opens the pills,
     or the only piece straight away when there's just one. Either way the editor's top comes into view. */
  async function openAt(id) {
    const wasOpen = !!(context.open && editor);
    context.open = true;
    show(id || (context.list.length === 1 ? context.list[0].id : ''));
    await tick();
    if (id) editor?.querySelector('.ctxitem input')?.focus({ preventScroll: true });
    else editor?.querySelector('.ctxpill')?.focus({ preventScroll: true });
    /* After it slides open, so the page is tall enough to bring the pills into view
       (straight away when the editor was already open, like + Add another). */
    const snapUp = () => (id ? toPill(id) : toPills());
    if (wasOpen) snapUp(); else setTimeout(snapUp, ms(SPEED.reveal + 10));
  }
  function addNew() { openAt(context.add()); }
  function del(id) {
    if (armed !== id) { armed = id; return; }
    const gone = context.remove(id), name = label(gone.piece);
    armed = ''; show('');
    undo.offer({ kind: 'piece', text: `Tossed “${name.length > 20 ? name.slice(0, 19).trim() + '…' : name}”. Pal has it.`, undo: () => { context.restore(gone); if (context.open) pickPill(id); } });
    tick().then(toPills);
  }
  /* The empty spot's starter (EmptyPal): a piece with the blanks laid out, open in the editor. It joins the prompt once you
     fill something in, like any new piece. */
  function starter() {
    const id = context.addPiece('About me', 'What I do: \nWhat I use (phone, apps, tools): \nHow I like answers: short and plain');
    context.fresh.push(id);
    openAt(id);
  }
  /* v2.1.50 (Test lab 11/24): Done snaps back up to the My context chips, where you pick what goes in
     the prompt, instead of leaving you down where the editor was. */
  let row = $state();
  async function done() {
    context.save(); context.open = false; armed = ''; show('');
    await tick();
    if (!row) return;
    if (row.getBoundingClientRect().top < 0 || row.getBoundingClientRect().top > innerHeight * 0.6) row.scrollIntoView({ block: 'start', behavior: behavior() });
    row.querySelector('#contextEdit')?.focus({ preventScroll: true });
  }
  /* v2.1.50 (Test lab 11/24, iPhone): once the keyboard is up, the title or text box you tapped stays
     above the floating Done bar and the keyboard (Safari only makes sure it's above the keyboard). */
  function keepInView(e) {
    const el = e.currentTarget;
    setTimeout(() => {
      const vv = window.visualViewport;
      if (document.activeElement !== el || !vv || innerHeight - vv.height < 120) return;   /* only while the keyboard is up */
      const bottom = vv.offsetTop + vv.height - (editor?.querySelector('.ctxbar')?.getBoundingClientRect().height || 0) - 12;
      const r = el.getBoundingClientRect(), top = vv.offsetTop + 12;
      if (r.bottom > bottom) window.scrollBy({ top: Math.min(r.bottom - bottom, r.top - top), behavior: behavior() });
    }, ms(1) ? 350 : 0);
  }
  /* 📲 Move to another device (v2.1.124) replaced the Notes card (Copy for Notes, Bring in, Share another
     way): the row opens the same Move sheet as the quiet link under the box (MoveDevice.svelte listens
     for stp-move-open). The move carries your pieces, saved or not, rebuilt in the app's shapes on arrival. */
  const openMove = () => window.dispatchEvent(new Event('stp-move-open'));

  /* A title from the first line (v2.1.124): pasting into the text box while the title is empty fills it
     with the paste's first line, cleaned up (lib/firstline.js). A typed title is never touched, the line
     stays in the text, and a small hint shows until you edit the title. Memory only. */
  let fromLine = $state('');   // the piece whose title came from its first line
  function pasteTitle(e) {
    if (!cur || cur.title.trim()) return;
    const t = titleFrom(e.clipboardData?.getData('text/plain') || '');
    if (!t) return;
    context.update(cur.id, 'title', t);
    fromLine = cur.id;
  }
  /* While the editor is open, the floating 💡 Ideas and 🧪 Test lab buttons tuck away so they
     don't sit on top of the floating Done bar (Test lab, v2.1.7). */
  $effect(() => {
    const on = !!context.open;
    document.body.classList.toggle('fabs-away', on);
    return () => document.body.classList.remove('fabs-away');
  });
</script>

<div class="ctxrow" id="contextRow" bind:this={row}>
  <div class="ctxhead">
    <span class="ctxlabel">My context</span>
    {#if context.chosen.length}<span class="ctxcount" class:over={context.over} id="contextCount" title={`Budget: ${n(BUDGET)} tokens`}>{context.chosen.length} added to this prompt · {budget}</span>{/if}
    <button type="button" class="link ctxedit" id="contextEdit" aria-expanded={context.open} onclick={() => (context.open ? done() : openAt(''))}>{context.open ? 'Done' : context.list.length ? 'Edit' : ''}</button>
  </div>
  {#if !context.list.length && !context.open}
    <EmptyPal id="emptyContext" pose="pal-think" line="Pal knows nothing about you yet. Very mysterious." button="✍️ Start an About me" onpick={starter} />
  {/if}
  <div class="chips" role="group" aria-label="Context to add to this prompt">
    {#each shown as c (c.id)}
      <button type="button" class="ctxchip" class:overcap={context.overCap.includes(c.id)} aria-pressed={context.picked.includes(c.id)} title={(c.title.trim() || 'Untitled') + (context.overCap.includes(c.id) ? ` · over the ${n(CAP)} character cap` : '')} onclick={() => context.toggle(c.id)}>{context.picked.includes(c.id) ? '✓ ' : ''}{stale(c, now) ? '🕰️ ' : ''}{label(c)}{#if context.overCap.includes(c.id)}<span class="capflag"> · over {n(CAP)}</span>{/if}</button>
    {/each}
    {#if hidden > 0}
      <button type="button" class="ctxmore" id="contextMore" aria-expanded="false" onclick={() => (showAll = true)}>+{hidden} more</button>
    {:else if showAll && context.ordered.length > TOP}
      <button type="button" class="ctxmore" id="contextLess" aria-expanded="true" onclick={() => (showAll = false)}>Show less</button>
    {/if}
    <button type="button" class="ctxnew" id="grabOpen" onclick={() => grab?.start('')}>📥 Grab from a chat</button>
    <button type="button" class="ctxnew" id="contextNew" onclick={addNew}>+ {context.usable.length ? 'New' : 'Add context you can reuse'}</button>
    {#if !context.usable.length}<button type="button" class="link ctxin" id="contextInQuick" onclick={openMove}>📲 Bring in from another device</button>{/if}
  </div>
  <GrabChat bind:this={grab} />

  {#if context.open}
    <div class="ctxeditor" id="contextEditor" bind:this={editor} transition:glide>
      {#if context.list.length}
        <div class="pillwrap">
          <p class="pillhead" id="contextPillHead">{cur ? 'Your pieces' : 'Tap a piece to edit or delete it'}</p>
          <div class="pills" role="group" aria-labelledby="contextPillHead">
            {#each context.list as c (c.id)}
              <button type="button" class="ctxpill" data-pill={c.id} class:overcap={context.overCap.includes(c.id)} aria-pressed={focus === c.id} onclick={() => pickPill(c.id)}>{stale(c, now) ? '🕰️ ' : ''}{label(c)}{#if context.overCap.includes(c.id)}<span class="capflag"> · over {n(CAP)}</span>{/if}</button>
              {#if cur && cur.id === c.id}
              <div class="ctxitem" data-id={cur.id}>
                <label class="sr" for="ctxTitle">Title</label>
                <input id="ctxTitle" class="ctxtitle" maxlength="60" placeholder="Title, like Bean N Bean roasting" value={cur.title} onfocus={keepInView} oninput={(e) => { fromLine = ''; context.update(cur.id, 'title', e.currentTarget.value); }}>
                {#if fromLine === cur.id}<p class="fromline" id="ctxTitleHint">From your first line</p>{/if}
                <p class="stamp" id="ctxStamp">{stampText(cur, now)}{#if stale(cur, now)} · <button type="button" class="link" id="ctxRefresh" onclick={() => refresh(cur)}>{cur.src === 'grab' ? 'Grab a fresh one' : 'Give it a refresh'}</button>{/if}</p>
                <label class="sr" for="ctxText">Context</label>
                <textarea id="ctxText" class="ctxtext" class:overcap={len(cur) > CAP} rows="6" maxlength="6000" aria-describedby="ctxSize" placeholder="Everything the AI should know about this. Messy is fine." value={cur.text} onfocus={keepInView} onpaste={pasteTitle} oninput={(e) => context.update(cur.id, 'text', e.currentTarget.value)}></textarea>
                <p class="size" class:overcap={len(cur) > CAP} id="ctxSize" aria-live="polite">{#if len(cur) > CAP}⚠️ Over the {n(CAP)} character cap by {n(len(cur) - CAP)}. Trim it so the AI gets the parts that matter.{:else}{n(len(cur))} / {n(CAP)} characters{/if}</p>
                <div class="itemacts">
                  <button type="button" class="link back" id="contextBack" onclick={back}>← All pieces</button>
                  <button type="button" class="link revert" id="contextRevert" disabled={!changed} onclick={revert}>↩ Revert changes</button>
                  <button type="button" class="link del" onclick={() => del(cur.id)}>{armed === cur.id ? 'Tap again to delete' : 'Delete'}</button>
                </div>
              </div>
              {/if}
            {/each}
          </div>
        </div>
      {/if}
      {#if points.list.length}
        <!-- 💾 Save points (AGT-125) show here too, each in its own sheet: Edit, Change icon and Delete (with Undo) live there. -->
        <div class="pillwrap" id="contextPoints">
          <p class="pillhead" id="contextPointHead">Your save points</p>
          <div class="pills" role="group" aria-labelledby="contextPointHead">
            {#each points.sorted as p (p.id)}
              <button type="button" class="ctxpill pt" data-point={p.id} aria-haspopup="dialog" onclick={() => points.show(p.id)}><SaveIcon id={p.icon} size={28} /><span>{p.title}</span></button>
            {/each}
          </div>
        </div>
      {/if}
      <label class="keep" for="contextKeep">
        <input type="checkbox" id="contextKeep" checked={context.keep} onchange={(e) => context.setKeep(e.currentTarget.checked)}>
        <span><b>Save in this browser</b><small>{context.keep ? 'Saved in this browser only, never sent anywhere except inside prompts you build. Turn off to delete them from this browser.' : 'Off: these pieces go away when you close or refresh. Turn on to keep them on this browser only.'}</small></span>
      </label>
      <button type="button" class="moverow" id="contextMove" onclick={openMove}>📲 Move to another device<small>Bring your pieces to your phone, iPad or computer with a quick scan.</small></button>
      <button type="button" class="guided" id="contextGuided" onclick={() => savectx.start('editor', '', '')}>🧱 Build one with questions<small>Answer a few questions and it writes the piece for you</small></button>
      <p class="hint">Tap a chip above to use that piece for this prompt: the facts this request needs get worked into the prompt, nothing tacked on. Keep each piece under {n(CAP)} characters.</p>
      <!-- Floats at the bottom of the screen (on top of the keyboard) while the editor is open. -->
      <div class="row ctxbar" id="contextBar">
        <button type="button" onclick={addNew}>+ Add another</button>
        <button type="button" class="primary" id="contextDone" onclick={done}>Done</button>
      </div>
    </div>
  {/if}
</div>

<style>
  .ctxrow { scroll-margin-top: var(--sp-4); grid-column: 1 / -1; display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--sp-2); padding: var(--sp-3); border: 1.5px dashed var(--line); border-radius: var(--r-md); }
  .ctxhead { display: flex; align-items: center; gap: var(--sp-2); flex-wrap: wrap; }
  .ctxlabel { font-family: var(--display); font-weight: 600; font-size: var(--fs-md); }
  .ctxcount { font-size: var(--fs-xs); color: var(--accent); font-weight: 700; padding: 2px var(--sp-2); border-radius: var(--r-pill); background: var(--accent-soft); font-variant-numeric: tabular-nums; }
  .ctxcount.over { color: var(--warn); background: var(--warn-soft); }
  .ctxedit { margin-left: auto; min-height: var(--tap); }
  .ctxedit:empty { display: none; }
  /* One line each: long titles trim with … (the full title is in the tooltip and the editor). */
  .ctxchip { min-height: var(--tap); max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .chips .ctxmore { min-height: var(--tap); border-style: dashed; color: var(--accent); font-weight: 700; background: transparent; }
  .ctxnew { min-height: var(--tap); padding: var(--sp-2) var(--sp-4); border-radius: var(--r-pill); border: 1.5px dashed var(--line); background: transparent; color: var(--accent); font-weight: 700; font-size: var(--fs-sm); }
  /* v2.1.50 (Test lab 11/24, "text box going off the screen" on iPhone): every grid here is pinned to the
     screen width (minmax(0, 1fr)), so a long piece title can't stretch the editor, its open box, and the
     floating bar past the right edge. */
  .ctxeditor { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--sp-3); scroll-margin-top: var(--sp-4); }
  /* Floating Done: sticks to the bottom of the screen, above the keyboard (--kb, lib/keyboard.svelte.js),
     while you scroll through the pieces; settles back at the end of the list. */
  .ctxbar { position: sticky; bottom: calc(var(--kb, 0px) + env(safe-area-inset-bottom, 0px) + 10px); z-index: 5;
    display: grid; grid-template-columns: auto minmax(0, 1fr); gap: var(--sp-2); padding: var(--sp-2); border-radius: var(--r-md);
    background: color-mix(in srgb, var(--surface) 92%, transparent); -webkit-backdrop-filter: blur(10px); backdrop-filter: blur(10px);
    border: 1px solid var(--line); box-shadow: 0 10px 28px -10px color-mix(in srgb, var(--ink) 45%, transparent); }
  .ctxbar button { min-height: 48px; min-width: 0; white-space: nowrap; padding-inline: var(--sp-3); }
  /* Inside the pills row, the open piece takes a full line right under its pill; the pills after it wrap below. */
  .ctxitem { flex: 1 1 100%; min-width: 0; max-width: 100%; display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--sp-2); padding: var(--sp-3); border: 1.5px solid var(--accent); border-radius: var(--r-md); scroll-margin: var(--sp-4); scroll-margin-bottom: 96px; }
  /* Pills (v2.1.48): every piece as one tap target; the open one is filled in. */
  .pillwrap { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--sp-2); }
  .pillhead { margin: 0; font-size: var(--fs-xs); font-weight: 700; color: var(--muted); }
  .pills { display: flex; flex-wrap: wrap; gap: var(--sp-2); min-width: 0; }
  .pillwrap, .ctxpill { scroll-margin-top: var(--sp-4); }
  .ctxpill { min-height: var(--tap); max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; padding: var(--sp-2) var(--sp-4); border-radius: var(--r-pill); font-size: var(--fs-sm); }
  .ctxpill[aria-pressed='true'] { background: var(--accent-soft); border-color: var(--accent); box-shadow: inset 0 0 0 1px var(--accent); font-weight: 700; }
  .ctxpill.pt { display: inline-flex; align-items: center; gap: 8px; padding-left: 10px; }
  .ctxpill.pt span { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
  .ctxpill.overcap { border-color: var(--warn); }
  .itemacts { display: flex; flex-wrap: wrap; align-items: center; gap: var(--sp-1) var(--sp-4); }
  .itemacts .link { min-height: 40px; }
  .revert:disabled { opacity: 0.45; }
  .ctxtitle { font: inherit; font-weight: 700; font-size: 16px; color: var(--ink); background: var(--bg); width: 100%; min-height: var(--tap); padding: var(--sp-2) var(--sp-3); border: 1px solid var(--line); border-radius: var(--r-sm); }
  /* The box scrolls inside itself past about 6 lines (a long piece never pushes Delete or the floating bar off the screen). */
  .ctxtext { font: inherit; font-size: 16px; line-height: 1.5; background: var(--bg); padding: var(--sp-2) var(--sp-3); width: 100%; min-width: 0; min-height: 150px; max-height: min(36vh, 260px); overflow-y: auto; }
  .ctxtitle { min-width: 0; }
  .ctxtitle:focus-visible, .ctxtext:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; }
  .keep { display: flex; gap: var(--sp-3); align-items: flex-start; padding: var(--sp-2) var(--sp-3); border-radius: var(--r-sm); background: var(--accent-soft); cursor: pointer; }
  .keep input { width: 22px; height: 22px; margin-top: 2px; flex: none; accent-color: var(--accent); }
  .keep span { display: grid; gap: 2px; }
  .keep small { font-size: var(--fs-xs); color: var(--muted); line-height: 1.4; }
  /* The 3,800 cap: a quiet counter, amber with the overage once a piece goes past it. */
  .size { margin: -4px 0 0; font-size: var(--fs-xs); color: var(--muted); font-variant-numeric: tabular-nums; }
  .size.overcap { color: var(--warn); font-weight: 700; }
  .ctxtext.overcap { border-color: var(--warn); }
  .ctxchip.overcap { border-color: var(--warn); }
  .capflag { color: var(--warn); font-weight: 700; }
  .del { color: var(--danger); min-height: 40px; }
  .ctxin { min-height: var(--tap); font-size: var(--fs-sm); }
  .guided { display: grid; gap: 2px; justify-items: start; text-align: left; font-weight: 700; color: var(--accent); background: var(--accent-soft); border: none; border-radius: var(--r-md); }
  .guided small { font-weight: 500; font-size: var(--fs-xs); color: var(--muted); }
  /* The Move doorway: one quiet row, lighter than Build one with questions. */
  .moverow { display: grid; gap: 2px; justify-items: start; text-align: left; min-height: var(--tap); padding: var(--sp-2) var(--sp-3); font-weight: 700; color: var(--ink); background: none; border: 1px solid var(--line); border-radius: var(--r-sm); }
  .moverow small { font-weight: 500; font-size: var(--fs-xs); color: var(--muted); line-height: 1.4; }
  .stamp { margin: -4px 0 0; font-size: var(--fs-xs); color: var(--muted); display: flex; align-items: center; flex-wrap: wrap; gap: 4px; }
  .stamp .link { min-height: 40px; font-weight: 700; font-size: var(--fs-xs); }
  .fromline { margin: -4px 0 0; font-size: var(--fs-xs); color: var(--muted); }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
</style>
