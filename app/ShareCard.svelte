<script>
  /* Share JumblePal (v2.1.104): an easy way to pass the app to someone else, never pushed.
     Opened from "📤 Share JumblePal" under the box, in the footer, and in the ⋯ menu, or
     straight from a #share link. The card shows:
     - A big QR code a friend scans with their camera, so there's no link to send. It's
       drawn ahead of time (app/lib/shareqr.js, made by scripts/make-qr.mjs), so no QR
       code is downloaded and no QR service is called.
     - Copy link, and Share... (the phone's share sheet) where the browser has one.
     The link is always the live site (https://jumblepal.com/), staging included, so
     friends land on the real app. Nothing about the person or their prompt is in it,
     and nothing is saved or sent by opening the card. */
  import { onMount } from 'svelte';
  import { SHARE_URL, QR_SIZE, QR_PATH } from './lib/shareqr.js';

  const LINK_TEXT = SHARE_URL.replace(/^https:\/\//, '').replace(/\/$/, '');
  const PITCH = 'Jumbled thoughts in. Clean AI prompts out. Free, no account:';
  const canShare = typeof navigator !== 'undefined' && !!navigator.share;

  let dialog, status = $state('');
  export function open() { status = ''; if (dialog && !dialog.open) dialog.showModal(); }
  function close() { dialog.close(); }
  function backdrop(e) { if (e.target === dialog) close(); }

  async function copyLink() {
    try { await navigator.clipboard.writeText(SHARE_URL); status = 'Link copied ✓'; }
    catch (e) { status = 'Press and hold the link to copy it.'; }
  }
  async function share() {
    try { await navigator.share({ title: 'JumblePal', text: PITCH, url: SHARE_URL }); status = 'Shared. Thanks for passing it on!'; }
    catch (e) { if (e && e.name !== 'AbortError') status = 'Sharing didn\'t open. Copy the link instead.'; }
  }

  onMount(() => {
    /* The ⋯ menu (NextDock) asks with an event, so it needs no handle on this card. */
    const ask = () => open();
    window.addEventListener('stp-share', ask);
    if (location.hash === '#share') {
      open();
      history.replaceState(null, '', location.pathname + location.search);
    }
    return () => window.removeEventListener('stp-share', ask);
  });
</script>

<dialog class="sharecard" id="shareCard" bind:this={dialog} onclick={backdrop} aria-labelledby="shareTitle">
  <div class="sheet">
    <div class="top">
      <h2 id="shareTitle">Share JumblePal</h2>
      <button type="button" class="x" id="shareClose" onclick={close} aria-label="Close">✕</button>
    </div>
    <p class="tag" id="shareTag"><span>Jumbled thoughts in.</span> <span>Clean AI prompts out.</span></p>
    <p class="lead">Let a friend scan this with their phone camera. No link to send.</p>
    <figure class="qr">
      <svg id="shareQr" viewBox="-4 -4 {QR_SIZE + 8} {QR_SIZE + 8}" role="img" aria-label="QR code for {LINK_TEXT}" shape-rendering="crispEdges">
        <rect x="-4" y="-4" width={QR_SIZE + 8} height={QR_SIZE + 8} fill="#fff" />
        <path d={QR_PATH} fill="#000" />
      </svg>
      <figcaption id="shareLink">{LINK_TEXT}</figcaption>
    </figure>
    <div class="acts">
      <button type="button" class="primary" id="shareCopy" onclick={copyLink}>🔗 Copy link</button>
      {#if canShare}<button type="button" class="ghost" id="shareSend" onclick={share}>📤 Share...</button>{/if}
    </div>
    <p class="status" id="shareStatus" role="status" aria-live="polite">{status}</p>
  </div>
</dialog>

<style>
  .sharecard { border: 0; padding: 0; margin: auto; width: min(420px, calc(100% - 24px)); max-height: calc(100dvh - 24px); border-radius: 18px; background: var(--surface); color: var(--ink); box-shadow: 0 24px 60px -20px rgba(10, 20, 40, 0.55); }
  .sharecard::backdrop { background: color-mix(in srgb, #0b1420 55%, transparent); }
  .sheet { max-height: calc(100dvh - 24px); overflow-y: auto; overscroll-behavior: contain; padding: 20px 18px 18px; display: grid; gap: 14px; }
  .top { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
  h2 { font-family: var(--display); font-size: 24px; line-height: 1.15; letter-spacing: -0.02em; margin: 0; }
  .tag { margin: -6px 0 0; font-size: 17px; font-weight: 700; color: var(--brand); }
  .tag span { display: block; }
  .lead { margin: 0; font-size: 17px; line-height: 1.5; }
  .x { min-height: var(--tap); min-width: var(--tap); padding: 0; border-radius: 999px; border: 0; background: var(--bg); color: var(--muted); font-size: 16px; flex: none; }
  .x:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; }
  /* Black on white in dark mode too: phone cameras read that best. */
  .qr { margin: 0; justify-self: center; display: grid; justify-items: center; gap: 8px; padding: 12px; border-radius: 16px; background: #fff; }
  .qr svg { display: block; width: min(240px, 62vw); height: auto; }
  .qr figcaption { font-size: 20px; font-weight: 700; color: #111; letter-spacing: 0.01em; }
  .acts { display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 10px; }
  .acts button { min-height: var(--tap); font-size: 16px; }
  .ghost { border-radius: 999px; border: 1px solid var(--line, color-mix(in srgb, var(--ink) 20%, transparent)); background: transparent; color: var(--ink); font-weight: 700; }
  .status { margin: 0; min-height: 1.4em; font-size: 15px; color: var(--muted); text-align: center; }
  @media (prefers-reduced-motion: no-preference) {
    .sharecard[open] { animation: rise var(--dur-reveal) var(--ease); }
    @keyframes rise { from { transform: translateY(12px); opacity: 0; } to { transform: none; opacity: 1; } }
  }
</style>
