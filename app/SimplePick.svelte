<script>
  /* Big and simple mode for everyone (v2.1.76, Test lab 12/1: "can this option be available for every
     user if they choose and give them a preview"). Lives in More options. A small drawing shows what big
     mode looks like; Preview it turns it on for this tab with a bar on top (Keep it on / Go back);
     Copy link to share copies the #simple link for someone else. Nothing but an on or off flag is saved. */
  import ModeQR from './ModeQR.svelte';
  import { ui } from './lib/ui.svelte.js';
  import { enterSimple, simpleLink } from './lib/simple.js';
  let msg = $state(''), byHand = $state('');
  function preview() {
    enterSimple();
    ui.simple = true; ui.simplePreview = true; ui.simpleKept = false;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  async function copyLink() {
    const link = simpleLink();
    byHand = ''; msg = '';
    try {
      if (!navigator.clipboard?.writeText) throw new Error('no clipboard');
      /* iPhone Safari can leave a write hanging: count that as a no after 1.5 seconds. */
      await Promise.race([navigator.clipboard.writeText(link), new Promise((_, no) => setTimeout(() => no(new Error('slow')), 1500))]);
      msg = 'Copied. Text it to anyone: the link opens big and simple mode for them.';
    } catch (e) {
      byHand = link;
      msg = 'Copy this link by hand:';
    }
  }
</script>

<div class="stats" id="simplePick">
  <p class="srchead">🔍 Big and simple mode</p>
  <div class="simprev" aria-hidden="true">
    <span class="t">JumblePal</span>
    <span class="mic">🎙️ Talk it out</span>
    <span class="box"><i></i><i></i><i></i></span>
    <span class="go">Write my prompt</span>
  </div>
  <p class="hint">Bigger words and buttons, and only what you need: talk or type, Build, then Copy. The extra cards, sliders and tips are tucked away. Good for anyone who finds the page busy or small text hard to read.</p>
  <div class="row">
    <button type="button" class="primary" id="simplePreviewBtn" onclick={preview}>👀 Preview it</button>
    <button type="button" id="simpleLinkBtn" onclick={copyLink}>🔗 Copy link to share</button>
  </div>
  <ModeQR id="simpleQr" name="Big and simple mode" links={[{ id: 'simple', url: simpleLink(), say: 'Point their phone\'s camera at this. It opens big and simple mode. Then tap Keep it on.' }]} />
  {#if msg}<p class="hint" id="simpleLinkMsg" role="status">{msg}</p>{/if}
  {#if byHand}<input class="byhand" id="simpleLinkText" readonly value={byHand} onfocus={(e) => e.currentTarget.select()}>{/if}
</div>

<style>
  .simprev { display: flex; flex-direction: column; gap: 6px; align-items: stretch; max-width: 220px; padding: 10px;
    border: 1px solid var(--line); border-radius: var(--r-md); background: var(--bg); margin: 4px 0; }
  .simprev .t { font-family: var(--display); font-weight: 700; font-size: 14px; }
  .simprev .mic { align-self: flex-start; padding: 6px 10px; border-radius: var(--r-pill); background: var(--record); color: #fff; font-size: 13px; font-weight: 700; }
  .simprev .box { display: flex; flex-direction: column; gap: 9px; padding: 10px 8px; border-radius: var(--r-sm); background: var(--surface); border: 1px solid var(--line); }
  .simprev .box i { display: block; height: 2px; background: var(--rule); }
  .simprev .go { padding: 9px; border-radius: var(--r-sm); background: var(--accent); color: var(--accent-ink); font-weight: 700; font-size: 14px; text-align: center; }
  .byhand { width: 100%; box-sizing: border-box; font-size: 15px; padding: 8px; }
</style>
