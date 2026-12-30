<script>
  /* Your privacy (AGT-246): one plain paragraph, opened from "🛡️ Your privacy" under the box
     and in the footer, or straight from a #privacy link. Every line has to stay true:
     - Gemini is called straight from the browser with the person's own key (app.js callGoogle),
       never through the Worker. The Worker only files reports and, on staging, the
       run log (labels only, security pass v2.1.83).
     - Usage counting (AGT-252, v2.1.99) is live-only and sends just "built" or "copied" plus
       a return bucket (app/lib/count.js), so it says "We count anonymous usage", never
       "no tracking". Pal's Pulse (12/15) adds a visit count with the referring site's name and the
       country, hence the "which site sent you and your country" line.
     - Tailored to you (memory) is for everyone since v2.1.96 (More options), so its line is
       back on live (v2.1.95 had hidden it while it was staging only).
     - Your style (#125 Build 2, core.svelte.js) is for everyone: saved on this browser, and sent to Google
       only inside a build, as part of what the writer reads. Facts go only when Read picks them, but the
       Read step itself sees the saved list while Tailored to you is on.
     - Move to another device (v2.1.118, lib/carry.js) sends only a locked copy through the Worker,
       deleted when picked up or within 10 minutes; the move code way sends nothing.
     - Pal's Pocket (#121, 12/16) is opt-in and stays on this phone; it moves only with Move.
     - Keep my last 3 prompts (AGT-297 slice 9): off by default, their own switch, this phone only; off deletes them.
     - Location (AGT-300): only Road trip's button asks (lib/road.svelte.js); the link gets a rounded point ahead.
     Nothing is saved or sent by opening it. */
  import { onMount } from 'svelte';
  import TipBanner from './TipBanner.svelte';

  let dialog;
  export function open() { if (dialog && !dialog.open) dialog.showModal(); }
  function close() { dialog.close(); }
  function backdrop(e) { if (e.target === dialog) close(); }

  onMount(() => {
    if (location.hash === '#privacy') {
      open();
      history.replaceState(null, '', location.pathname + location.search);
    }
  });
</script>

<dialog class="privacy" id="privacyCard" bind:this={dialog} onclick={backdrop} aria-labelledby="privacyTitle">
  <div class="sheet">
    <div class="top">
      <h2 id="privacyTitle">Your words, your browser</h2>
      <button type="button" class="x" id="privacyClose" onclick={close} aria-label="Close">✕</button>
    </div>
    <p id="privacyText">JumblePal works in any browser, on any device, with no accounts, and saves nothing by default. What you type stays in this tab for up to 30 minutes, then it's gone. With no key, your prompt is built right in your browser. With your own free Gemini key, your words, style and saved facts go straight from your browser to Google, and nowhere else. The mic uses your browser's speech-to-text, run by its maker, like Apple, Google or Microsoft. What you keep in Your style, Tailored to you or Pocket stays in this browser, and you can delete it anytime. Moving devices sends a locked copy only your other device can open. If you send a report, it goes on our public bug list, so leave out private details. We count anonymous usage, like prompts built. We also count which site sent you and your country, never who you are. We never see or save your words.</p>
    <p id="privacyLast">Keep my last 3 prompts is off until you turn it on. Then your last 3 prompts and their notes stay on this phone, and nowhere else. Turning it off deletes them.</p>
    <p id="privacyPlace">Your location stays off. One button can ask for it: 📍 Use my location in Road trip. If you tap it, we use it once to look ahead of you. Google Maps gets a spot down the road, not your exact location, and we never save it.</p>
    <TipBanner place="privacy" />
    <button type="button" class="primary" id="privacyDone" onclick={close}>Got it</button>
  </div>
</dialog>

<style>
  .privacy { border: 0; padding: 0; margin: auto; width: min(480px, calc(100% - 24px)); max-height: calc(100dvh - 24px); border-radius: 18px; background: var(--surface); color: var(--ink); box-shadow: 0 24px 60px -20px rgba(10, 20, 40, 0.55); }
  .privacy::backdrop { background: color-mix(in srgb, #0b1420 55%, transparent); }
  .sheet { max-height: calc(100dvh - 24px); overflow-y: auto; overscroll-behavior: contain; padding: 20px 18px 18px; display: grid; gap: 14px; }
  .top { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
  h2 { font-family: var(--display); font-size: 24px; line-height: 1.15; letter-spacing: -0.02em; margin: 0; text-wrap: balance; }
  p { margin: 0; font-size: 17px; line-height: 1.55; }
  .x { min-height: var(--tap); min-width: var(--tap); padding: 0; border-radius: 999px; border: 0; background: var(--bg); color: var(--muted); font-size: 16px; flex: none; }
  .x:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; }
  #privacyDone { min-height: var(--tap); }
  :global(html.simple) p { font-size: 20px; }
  @media (prefers-reduced-motion: no-preference) {
    .privacy[open] { animation: rise var(--dur-reveal) var(--ease); }
    @keyframes rise { from { transform: translateY(12px); opacity: 0; } to { transform: none; opacity: 1; } }
  }
</style>
