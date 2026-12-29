<script>
  /* 🚶 Guide me (Walk with Pal, then Pal asks, until v2.1.211) as a choice, next to Big and simple mode in More options > Look (AGT-297, v2.1.199). Try it opens the
     walk, the switch opens it on every visit (the same switch is on the walk's first screen), Copy link shares #walk.
     Copy link with key setup shares #walk=key, for whoever is setting up someone's phone (v2.1.201). Never a key in it. */
  import ModeQR from './ModeQR.svelte';
  import AiChecks from './AiChecks.svelte';
  import { walk } from './lib/walk.svelte.js';
  import { walkLink, walkKeyLink } from './lib/walkkeep.js';
  let msg = $state(''), byHand = $state('');
  async function copyLink(setup = false) {
    const link = setup ? walkKeyLink() : walkLink();
    byHand = ''; msg = '';
    try {
      if (!navigator.clipboard?.writeText) throw new Error('no clipboard');
      /* iPhone Safari can leave a write hanging: count that as a no after 1.5 seconds. */
      await Promise.race([navigator.clipboard.writeText(link), new Promise((_, no) => setTimeout(() => no(new Error('slow')), 1500))]);
      msg = setup ? 'Copied. Open it on their phone: it starts with a setup screen for you, then you hand the phone over.' : 'Copied. Text it to anyone: the link opens Guide me for them.';
    } catch (e) { byHand = link; msg = 'Copy this link by hand:'; }
  }
</script>

<div class="stats" id="walkPick">
  <p class="srchead">🙋 Guide me</p>
  <p class="hint">One question at a time, with big buttons, until your prompt is ready. Good for anyone who doesn't know where to start.</p>
  <div class="row">
    <button type="button" class="primary" id="walkTryBtn" onclick={() => walk.enter(true)}>🙋 Try it</button>
    <button type="button" id="walkLinkBtn" onclick={() => copyLink()}>🔗 Copy link to share</button>
    <button type="button" id="walkKeyLinkBtn" onclick={() => copyLink(true)}>🔑 Copy link with key setup</button>
  </div>
  <ModeQR id="walkQr" name="Guide me" links={[
    { id: 'walk', tab: '🙋 Just open it', url: walkLink(), say: 'Point their phone\'s camera at this. It opens Guide me. Then tap Open this way every time.' },
    { id: 'key', tab: '🔑 With key setup', url: walkKeyLink(), say: 'Point their phone\'s camera at this. It opens a setup screen for you, then you hand the phone over. No key is in the code.' }]} />
  <label class="check"><input type="checkbox" id="walkKeepToggle" bind:checked={() => walk.kept, (v) => walk.keepOn(v)}> Open this way every time</label>
  <p class="hint">On this browser only. Exit takes you to this page any time.</p>
  <p class="hint" id="walkUse"><b>AIs to use in Guide me.</b> Uncheck any you don't use. This page still shows all four.</p>
  <AiChecks value={walk.ais} onchange={(l) => walk.useAIs(l)} />
  {#if msg}<p class="hint" id="walkLinkMsg" role="status">{msg}</p>{/if}
  {#if byHand}<input class="byhand" id="walkLinkText" aria-label="Link to Guide me" readonly value={byHand} onfocus={(e) => e.currentTarget.select()}>{/if}
</div>

<style>
  .byhand { width: 100%; box-sizing: border-box; font-size: 16px; padding: 8px; }
</style>
