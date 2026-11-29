<script>
  /* #56 under 2 (SPEC LOCKED 11/15 round 2): the first prompt stays usable while a stronger one
     writes. Copied is only said when the copy worked; otherwise the prompt opens up, already
     selected, to copy by hand. */
  import { tick } from 'svelte';
  import { ui } from './lib/ui.svelte.js';

  let said = $state(''), copied = $state(false), open = $state(false), pre = $state();
  async function byHand() {
    copied = false; open = true;
    said = 'Couldn’t copy it for you. It’s selected below: press and hold, then tap Copy.';
    await tick();
    if (!pre) return;   /* the stronger version already swapped in */
    const sel = getSelection(), range = document.createRange();
    range.selectNodeContents(pre); sel.removeAllRanges(); sel.addRange(range);
  }
  async function copy() {
    try { await navigator.clipboard.writeText(ui.hold.text); copied = true; said = ''; } catch (e) { byHand(); }
  }
</script>

<div class="holdcard" id="holdCard" role="status">
  <p><b>Your first prompt is ready to copy.</b> It scored {ui.hold.score.toFixed(1)}, so a stronger version is writing. It swaps in by itself.</p>
  <button type="button" id="holdCopy" onclick={copy}>{copied ? '✅ Copied' : 'Copy first prompt'}</button>
  {#if said}<p id="holdSaid">{said}</p>{/if}
  <details bind:open><summary>Show it</summary><pre id="holdText" bind:this={pre}>{ui.hold.text}</pre></details>
</div>
