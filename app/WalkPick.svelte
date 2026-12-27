<script>
  /* 🚶 Walk with Pal as a choice, next to Big and simple mode in More options > Look (AGT-297, v2.1.199). Try it opens the
     walk, the switch opens it on every visit (the same switch is on the walk's first screen), Copy link shares #walk. */
  import { walk } from './lib/walk.svelte.js';
  import { walkLink } from './lib/walkkeep.js';
  let msg = $state(''), byHand = $state('');
  async function copyLink() {
    const link = walkLink();
    byHand = ''; msg = '';
    try {
      if (!navigator.clipboard?.writeText) throw new Error('no clipboard');
      /* iPhone Safari can leave a write hanging: count that as a no after 1.5 seconds. */
      await Promise.race([navigator.clipboard.writeText(link), new Promise((_, no) => setTimeout(() => no(new Error('slow')), 1500))]);
      msg = 'Copied. Text it to anyone: the link opens Walk with Pal for them.';
    } catch (e) { byHand = link; msg = 'Copy this link by hand:'; }
  }
</script>

<div class="stats" id="walkPick">
  <p class="srchead">🚶 Walk with Pal</p>
  <p class="hint">Pal asks one question at a time, with big buttons, until your prompt is ready. Good for anyone who doesn't know where to start.</p>
  <div class="row">
    <button type="button" class="primary" id="walkTryBtn" onclick={() => walk.enter(true)}>🚶 Try it</button>
    <button type="button" id="walkLinkBtn" onclick={copyLink}>🔗 Copy link to share</button>
  </div>
  <label class="check"><input type="checkbox" id="walkKeepToggle" bind:checked={() => walk.kept, (v) => walk.keepOn(v)}> Open this way every time</label>
  <p class="hint">On this browser only. Exit takes you to this page any time.</p>
  {#if msg}<p class="hint" id="walkLinkMsg" role="status">{msg}</p>{/if}
  {#if byHand}<input class="byhand" id="walkLinkText" aria-label="Link to Walk with Pal" readonly value={byHand} onfocus={(e) => e.currentTarget.select()}>{/if}
</div>

<style>
  .byhand { width: 100%; box-sizing: border-box; font-size: 15px; padding: 8px; }
</style>
