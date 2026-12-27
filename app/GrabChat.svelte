<script>
  /* 📥 Grab from a chat (AGT-69, spec locked 12/08). Lives inside My context. Three beats:
     1. "What's this context for?" (optional) and 📋 Copy prompt to extract: a fixed prompt, the goal
        dropped in by string replace (lib/grab.js). No Gemini call, so it's the same with or without a key.
     2. 📥 Paste context: reads the clipboard (or take a normal paste in the box), strips code fences,
        keeps what's between the markers, and fills the title from line 1 (the v2.1.124 logic).
        A counter shows N / 3,800; past it, a card offers a one-tap trim prompt for the chat.
     3. Save to My context, or 🔄 Copy as hand-off for a fresh chat. Both run the secret check first.
     A re-grab (from a piece's 🕰️ Grab a fresh one) replaces that piece's words in place, keeps its
     title, and shows Replaced · Undo. Everything here is memory only until you save.
     Two doors (SPEC LOCKED 12/26): "I have the chat" is all of the above, unchanged. "Starting fresh" is for when there's no
     chat to go back to: a second fixed prompt for a new Claude chat, then the same paste, checks and Save. A piece remembers
     its door, and its re-grab goes straight back through it. */
  import { tick } from 'svelte';
  import { slide } from 'svelte/transition';
  import { ms, SPEED } from './lib/motion.js';
  import { context } from './lib/context.svelte.js';
  import { grabPrompt, freshPrompt, parseGrab, handoff, counter, tooLong, grabSecrets, swapSecrets, secretWords, TRIM_PROMPT, LIMIT, n } from './lib/grab.js';

  let open = $state(false);
  let door = $state('');        // '' asks first | 'chat' (I have the chat) | 'fresh' (Starting fresh)
  let target = $state('');      // a piece being re-grabbed, or '' for a new one
  let goal = $state('');
  let copied = $state('');      // 'prompt' | 'trim' | 'handoff' | 'nocopy'
  let text = $state('');
  let title = $state('');
  let pasteMsg = $state('');
  let missed = $state(false);   // the last paste had no markers
  let ask = $state(null);       // { found, then } while the secret check waits on you
  let undo = $state(null), undoTimer;
  let saved = $state('');
  let panel = $state();

  const targetPiece = $derived(target ? context.list.find((c) => c.id === target) : null);
  const long = $derived(tooLong(text));

  export async function start(id = '') {
    target = id || '';
    open = true; copied = ''; text = ''; pasteMsg = ''; ask = null; saved = ''; missed = false;
    title = targetPiece ? targetPiece.title : '';
    door = !targetPiece ? '' : targetPiece.via === 'fresh' ? 'fresh' : 'chat';
    if (door) goal = door === 'fresh' ? title : '';   /* a re-grab: the project it was about, yours to change (the first door has no goal line then) */
    await tick();
    panel?.scrollIntoView({ block: 'nearest', behavior: ms(1) ? 'smooth' : 'auto' });
    (target ? panel?.querySelector('#grabCopy') : panel?.querySelector('#grabHave'))?.focus({ preventScroll: true });
  }
  async function pickDoor(d) {
    door = d; copied = ''; pasteMsg = '';
    await tick();
    panel?.querySelector(target ? '#grabCopy' : '#grabGoal')?.focus({ preventScroll: true });
  }
  function close() { open = false; target = ''; ask = null; }

  async function copy(what, value) {
    try { await navigator.clipboard.writeText(value); copied = what; return true; }
    catch (e) { copied = 'nocopy'; return false; }
  }
  async function copyPrompt() {
    if (await copy('prompt', door === 'fresh' ? freshPrompt(goal) : grabPrompt(goal))) window.dispatchEvent(new CustomEvent('jp:idea', { detail: { emoji: '👋' } }));
  }

  function take(raw) {
    const got = parseGrab(raw);
    missed = !got.marked;
    if (!got.text.trim()) { pasteMsg = 'Nothing to paste yet. Copy the block your AI wrote, then tap Paste context.'; return; }
    text = got.text;
    if (!target && got.title) title = got.title;
    pasteMsg = got.marked ? '' : 'No JumblePal markers found, so the whole paste came in. Check it over.';
  }
  async function pasteNow() {
    pasteMsg = '';
    try {
      const t = await navigator.clipboard.readText();
      take(t || '');
    } catch (e) {
      pasteMsg = "This browser won't let JumblePal read the clipboard. Press and hold in the box below and tap Paste.";
      panel?.querySelector('#grabText')?.focus();
    }
  }
  /* A normal paste into an empty box gets the same clean-up. */
  function onPaste(e) {
    if (text.trim()) return;
    const raw = e.clipboardData?.getData('text/plain') || '';
    if (!raw) return;
    e.preventDefault();
    take(raw);
  }

  /* The secret check: before save or copy. Swap puts [removed] in; Keep as is goes ahead. */
  function guarded(then) {
    const found = grabSecrets(text);
    if (!found.length) return then();
    ask = { found, then };
    tick().then(() => panel?.querySelector('#grabSwap')?.focus({ preventScroll: true }));
  }
  function swap() { const t = ask.then; text = swapSecrets(text); ask = null; t(); }
  function keepAsIs() { const t = ask.then; ask = null; t(); }

  function save() {
    guarded(() => {
      if (targetPiece) {
        clearTimeout(undoTimer);
        undo = context.regrab(targetPiece.id, text, door);
        undoTimer = setTimeout(() => (undo = null), 8000);
      } else {
        const id = context.addPiece(title || 'From a chat', text, 'grab', door);
        context.pickNext(id, !document.getElementById('output')?.value);
        saved = title || 'From a chat';
        setTimeout(() => (saved = ''), 5000);
      }
      close();
    });
  }
  function copyHandoff() { guarded(() => copy('handoff', handoff(text))); }
  function undoRegrab() { clearTimeout(undoTimer); context.unregrab(undo); undo = null; }
</script>

{#if open || saved || undo}
<div class="grab" id="grabRow">
  {#if saved}<p class="toast" id="grabSaved" role="status">Saved “{saved}” to My context.</p>{/if}
  {#if undo}<p class="toast" id="grabUndo" role="status">Replaced · <button type="button" class="link" id="grabUndoBtn" onclick={undoRegrab}>Undo</button></p>{/if}

  {#if open}
    <div class="panel" id="grabPanel" bind:this={panel} transition:slide={{ duration: ms(SPEED.reveal) }}>
      <div class="phead">
        <b>📥 {targetPiece ? `Grab a fresh “${targetPiece.title || 'Untitled'}”` : 'Grab from a chat'}</b>
        <button type="button" class="link" id="grabClose" onclick={close}>Close</button>
      </div>

      {#if !door}
        <div class="doors" id="grabDoors" role="group" aria-label="Where is it now?">
          <button type="button" id="grabHave" onclick={() => pickDoor('chat')}><b>💬 I have the chat</b><small>Paste a prompt into that chat, bring back what matters.</small></button>
          <button type="button" id="grabFresh" onclick={() => pickDoor('fresh')}><b>🌱 Starting fresh</b><small>No chat handy? Claude looks through its memory and your past chats.</small></button>
        </div>
      {:else}
      <ol class="steps" data-door={door}>
        <li>
          {#if door === 'fresh'}
            <label for="grabGoal">Which project? <small>(blank means your most recent one)</small></label>
            <input id="grabGoal" maxlength="200" placeholder="Like: the kitchen remodel" bind:value={goal}>
          {:else if !targetPiece}
            <label for="grabGoal">What's this context for? <small>(optional)</small></label>
            <input id="grabGoal" maxlength="200" placeholder="Like: planning the kitchen remodel" bind:value={goal}>
          {/if}
          <button type="button" class="primary" id="grabCopy" onclick={copyPrompt}>{door === 'fresh' ? '📋 Copy prompt' : '📋 Copy prompt to extract'}</button>
          {#if door === 'fresh'}<p class="note" id="grabHelp">Paste this into a new Claude chat.</p>{/if}
          {#if copied === 'prompt' && door === 'fresh'}<p class="note" id="grabCopied">Copied! When Claude answers, copy its block and come back.</p>
          {:else if copied === 'prompt'}<p class="note" id="grabCopied">Copied! Paste it into your AI chat. When it answers, copy its block and come back.</p>
          {:else if copied === 'nocopy'}<p class="note warn">Couldn't copy here. Try again, or copy from a different browser.</p>{/if}
        </li>
        <li>
          <button type="button" id="grabPaste" onclick={pasteNow}>📥 Paste context</button>
          {#if pasteMsg}<p class="note" id="grabMsg">{pasteMsg}</p>{/if}
          {#if door === 'fresh' && missed}<p class="note" id="grabMissed">Claude didn't find it? Try <button type="button" class="link" id="grabTryChat" onclick={() => pickDoor('chat')}>I have the chat</button>.</p>{/if}
          {#if !targetPiece}
            <label class="sr" for="grabTitle">Title</label>
            <input id="grabTitle" maxlength="60" placeholder="Title (fills in from the first line)" value={title} oninput={(e) => (title = e.currentTarget.value)}>
          {/if}
          <label class="sr" for="grabText">Context</label>
          <textarea id="grabText" rows="6" maxlength="6000" placeholder="Or paste the block here" value={text} oninput={(e) => (text = e.currentTarget.value)} onpaste={onPaste}></textarea>
          <p class="count" class:over={long} id="grabCount" aria-live="polite">{counter(text)}</p>
          {#if long}
            <div class="trim" id="grabTrim">
              <p>A bit long ✂️ Ask your AI to trim it</p>
              <button type="button" id="grabTrimCopy" onclick={() => copy('trim', TRIM_PROMPT)}>{copied === 'trim' ? '✓ Copied. Paste it in your chat' : '📋 Copy the trim prompt'}</button>
              <small>{n(text.length - LIMIT)} over. You can still save it as is.</small>
            </div>
          {/if}
        </li>
      </ol>

      {#if ask}
        <div class="secret" id="grabSecret" role="alertdialog" aria-labelledby="grabSecretHead">
          <p id="grabSecretHead">🔒 This looks like it has {secretWords(ask.found)}. Swap it for [removed] before it goes anywhere?</p>
          <div class="acts">
            <button type="button" class="primary" id="grabSwap" onclick={swap}>Swap to [removed]</button>
            <button type="button" id="grabKeepAsIs" onclick={keepAsIs}>Keep as is</button>
          </div>
        </div>
      {/if}

      <div class="acts exits">
        <button type="button" class="primary" id="grabSave" disabled={!text.trim() || !!ask} onclick={save}>{targetPiece ? 'Replace the old one' : 'Save to My context'}</button>
        <button type="button" id="grabHandoff" disabled={!text.trim() || !!ask} onclick={copyHandoff}>🔄 Copy as hand-off for a fresh chat</button>
      </div>
      {#if copied === 'handoff'}<p class="note" id="grabHandoffDone">Copied. Paste it as the first message in a brand new chat.</p>{/if}
      {/if}
    </div>
  {/if}
</div>
{/if}

<style>
  .grab { display: grid; gap: var(--sp-2); grid-template-columns: minmax(0, 1fr); }
  label small { font-weight: 500; font-size: var(--fs-xs); color: var(--muted); }
  .panel { display: grid; gap: var(--sp-3); grid-template-columns: minmax(0, 1fr); padding: var(--sp-3); border: 1.5px solid var(--accent); border-radius: var(--r-md); background: var(--surface); scroll-margin: var(--sp-4); }
  .phead { display: flex; align-items: center; justify-content: space-between; gap: var(--sp-2); }
  .phead .link { min-height: var(--tap); }
  .doors { display: grid; gap: var(--sp-2); }
  .doors button { display: grid; gap: 2px; min-height: 64px; padding: var(--sp-2) var(--sp-3); text-align: left; border-radius: var(--r-md); white-space: normal; }
  .doors small { font-weight: 500; font-size: var(--fs-sm); color: var(--muted); }
  .steps { margin: 0; padding-left: 1.3em; display: grid; gap: var(--sp-3); }
  .steps li { display: grid; gap: var(--sp-2); min-width: 0; }
  label { font-weight: 700; font-size: var(--fs-sm); }
  input, textarea { font: inherit; font-size: 16px; color: var(--ink); background: var(--bg); width: 100%; min-width: 0; min-height: var(--tap); padding: var(--sp-2) var(--sp-3); border: 1px solid var(--line); border-radius: var(--r-sm); }
  textarea { min-height: 130px; max-height: min(36vh, 260px); overflow-y: auto; line-height: 1.5; }
  button { min-height: var(--tap); }
  .note { margin: 0; font-size: var(--fs-sm); color: var(--muted); }
  .note.warn { color: var(--warn); }
  .count { margin: -4px 0 0; font-size: var(--fs-xs); color: var(--muted); font-variant-numeric: tabular-nums; }
  .count.over { color: var(--warn); font-weight: 700; }
  .trim { display: grid; gap: var(--sp-2); padding: var(--sp-2) var(--sp-3); border-radius: var(--r-sm); background: var(--warn-soft); }
  .trim p { margin: 0; font-weight: 700; }
  .trim small { font-size: var(--fs-xs); color: var(--muted); }
  .secret { display: grid; gap: var(--sp-2); padding: var(--sp-3); border-radius: var(--r-sm); background: var(--warn-soft); border: 1px solid var(--warn); }
  .secret p { margin: 0; font-weight: 600; }
  .acts { display: flex; flex-wrap: wrap; gap: var(--sp-2); }
  .exits button { flex: 1 1 200px; }
  .toast { margin: 0; display: flex; align-items: center; gap: var(--sp-2); flex-wrap: wrap; padding: var(--sp-2) var(--sp-3); border-radius: var(--r-sm); background: var(--accent-soft); font-size: var(--fs-sm); font-weight: 600; }
  .toast .link { min-height: 40px; font-weight: 700; }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
</style>
