<script>
  /* Your privacy (AGT-246): one plain paragraph, opened from "🛡️ Your privacy" under the box
     and in the footer, or straight from a #privacy link. Every line has to stay true:
     - Gemini is called straight from the browser with the person's own key (app.js callGoogle),
       never through the Worker. The Worker only files reports and, on staging, the
       run log (labels only, security pass v2.1.83).
     - The key goes only to Google's https:// address in the x-goog-api-key header (app.js callGoogle, v2.1.185), never in a
       URL, never to the Worker, never with Move (carry.js NEVER). Remembered, it sits in localStorage as is, so the card says
       how it travels and never claims it's encrypted in the browser.
     - Usage counting (AGT-252, v2.1.99) is live-only and sends just "built" or "copied" plus
       a return bucket (app/lib/count.js), so it says "We count anonymous usage", never
       "no tracking". Pal's Pulse (12/15) adds a visit count with the referring site's name and the
       country, hence the "which site sent you and your country" line. Since 12/31 a count also carries the
       path (Guide me, Cards, Simple, Regular or Car mode), and Don't count me stops every count in this browser.
     - Tailored to you (memory) is for everyone since v2.1.96 (More options), so its line is
       back on live (v2.1.95 had hidden it while it was staging only).
     - Your style (#125 Build 2, core.svelte.js) is for everyone: saved on this browser, and sent to Google
       only inside a build, as part of what the writer reads. Facts go only when Read picks them, but the
       Read step itself sees the saved list while Tailored to you is on.
     - Move to another device (v2.1.118, lib/carry.js) sends only a locked copy through the Worker,
       deleted when picked up or within 10 minutes; the move code way sends nothing.
     - Pal's Pocket (#121, 12/16) is opt-in and stays on this phone; it moves only with Move.
     - Keep my last 3 prompts (AGT-297 slice 9): off by default, their own switch, this phone only; off deletes them.
     - Location (AGT-300): only Road trip asks, from its button or a pick in Car mode (lib/road.svelte.js); the link gets a rounded point ahead.
     - Ideas (lib/ideas.svelte.js): Send to JumblePal posts the ideas and first name, privately, only on a tap.
     Friendlier layout (AGT-246 round 2): a picture, three groups by where things go, and one row per topic
     that opens. Every line above is still here, just folded. Rows are plain <details>, so they work with a
     keyboard and a screen reader, and the group a row sits in must stay true: "Stays in this browser" means
     nothing in it leaves by itself.
     Nothing is saved or sent by opening it. */
  import { onMount } from 'svelte';
  import TipBanner from './TipBanner.svelte';
  import PalIcon from './PalIcon.svelte';
  import { uncounted, keepUncounted } from './lib/nocount.js';

  let dialog, off = $state(uncounted());
  /* Which rows are open. Every visit starts folded, so the card is always short at first. */
  let rows = $state({ type: false, keep: false, last: false, google: false, mic: false, move: false, place: false, send: false, count: false });
  const all = $derived(Object.values(rows).every(Boolean));
  function setAll(on) { for (const k in rows) rows[k] = on; }
  export function open() { if (dialog && !dialog.open) { setAll(false); dialog.showModal(); } }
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
    <div id="privacyText">
      <!-- The picture: your things inside a browser window with Pal, and the empty mailbox at JumblePal. -->
      <div class="pic" aria-hidden="true">
        <div class="win">
          <div class="bar"><i></i><i></i><i></i><span>🔒 your browser</span></div>
          <div class="in"><PalIcon name="pal-idle" size={64} /><div class="notes"><span>✍️ your words</span><span>🎨 your style</span><span>🗂️ your Pocket</span></div></div>
        </div>
        <div class="us"><span>📭 JumblePal</span><b>0 words</b></div>
      </div>
      <p class="lead"><b>We never see or save your words.</b> JumblePal works in any browser, on any device, with no accounts, and saves nothing by default.</p>
      <button type="button" class="all" id="privacyAll" onclick={() => setAll(!all)}>{all ? 'Close all' : 'Open all'}</button>

      <section class="stay" aria-labelledby="privacyStay">
        <h3 id="privacyStay">🏠 Stays in this browser</h3>
        <details class="row" bind:open={rows.type}>
          <summary><span class="ico" aria-hidden="true">✍️</span><span class="say"><b>What you type</b> <small>Gone after 30 minutes</small></span></summary>
          <p>What you type stays in this tab for up to 30 minutes, then it's gone. In 🚗 Car mode, up to 12 hours. With no key, your prompt is built right in your browser.</p>
        </details>
        <details class="row" bind:open={rows.keep}>
          <summary><span class="ico" aria-hidden="true">🎒</span><span class="say"><b>What you choose to keep</b> <small>Delete it anytime</small></span></summary>
          <p>What you keep in Your style, Tailored to you or Pocket stays in this browser, like ⭐ Car mode buttons. Delete them anytime.</p>
        </details>
        <details class="row" bind:open={rows.last}>
          <summary><span class="ico" aria-hidden="true">🕒</span><span class="say"><b>Your last 3 prompts</b> <small>Off until you turn it on</small></span></summary>
          <p id="privacyLast">Keep my last 3 prompts is off until you turn it on. Then they stay on this phone, notes too, and nowhere else. Turning it off deletes them.</p>
        </details>
      </section>

      <section class="ask" aria-labelledby="privacyAsk">
        <h3 id="privacyAsk">👆 Leaves only when you use it</h3>
        <details class="row" bind:open={rows.google}>
          <summary><span class="ico" aria-hidden="true">🔑</span><span class="say"><b>Your Gemini key</b> <small>Locked on the way to Google</small></span></summary>
          <p>With your own free Gemini key, your words, style and saved facts go straight from your browser to Google, and nowhere else. Google's own rules cover that part.</p>
          <p id="privacyKey">🔒 Your key is never sent in plain text. It only travels to Google over HTTPS, the same lock your bank's website uses, and never inside a web address. We never get it. It's saved in this browser only if you choose Remember, so leave that off on a shared computer.</p>
        </details>
        <details class="row" bind:open={rows.mic}>
          <summary><span class="ico" aria-hidden="true">🎙️</span><span class="say"><b>The mic</b> <small>Your browser's own</small></span></summary>
          <p>The mic uses your browser's speech-to-text, run by its maker, like Apple or Google.</p>
        </details>
        <details class="row" bind:open={rows.move}>
          <summary><span class="ico" aria-hidden="true">📲</span><span class="say"><b>Moving to another device</b> <small>Locked on the way</small></span></summary>
          <p>Moving devices sends a locked copy only your other device can open.</p>
        </details>
        <details class="row" bind:open={rows.place}>
          <summary><span class="ico" aria-hidden="true">📍</span><span class="say"><b>Your location</b> <small>Off until you tap</small></span></summary>
          <p id="privacyPlace">Only Road trip can ask: when you tap 📍 Use my location, or pick a stop in 🚗 Car mode. We use it once to look ahead of you. Google Maps gets a spot down the road, not your exact location, and we never save it.</p>
        </details>
        <details class="row" bind:open={rows.send}>
          <summary><span class="ico" aria-hidden="true">📮</span><span class="say"><b>Reports and ideas you send</b> <small>Only what you write in them</small></span></summary>
          <p>If you send a report, it goes on our public bug list, so leave out private details. Send to JumblePal sends us your ideas and first name privately.</p>
        </details>
      </section>

      <section class="count" aria-labelledby="privacyCount">
        <h3 id="privacyCount">🔢 What we count</h3>
        <details class="row" bind:open={rows.count}>
          <summary><span class="ico" aria-hidden="true">📊</span><span class="say"><b>Numbers, never words</b> <small>Not who you are</small></span></summary>
          <p>We count anonymous usage, like prompts built and paths picked. We also count which site sent you and your country, never who you are.</p>
          <button type="button" class="nocount" id="privacyNoCount" role="switch" aria-checked={off} onclick={() => (off = keepUncounted(!off))}><span class="tick" aria-hidden="true">{off ? '✓' : ''}</span> Don't count me</button>
        </details>
      </section>
    </div>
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
  #privacyText { display: grid; gap: 14px; }
  .pic { display: grid; gap: 8px; }
  .win { border: 2px solid var(--ok); border-radius: var(--radius-row); overflow: hidden; background: var(--bg); }
  .bar { display: flex; align-items: center; gap: 5px; padding: 7px 12px; background: var(--chip-bg); font-size: 13px; font-weight: 700; color: var(--ok); }
  .bar i { width: 8px; height: 8px; border-radius: 50%; background: var(--muted); opacity: 0.45; }
  .bar span { margin-left: 6px; }
  .in { display: flex; align-items: center; justify-content: center; gap: 14px; padding: 12px; }
  .notes { display: grid; gap: 6px; justify-items: start; }
  .notes span { padding: 3px 10px; border-radius: 8px; background: var(--note); border: 1px solid var(--note-edge); color: var(--note-ink); font-size: 14px; font-weight: 700; }
  .notes span:nth-child(odd) { transform: rotate(-1.5deg); }
  .notes span:nth-child(even) { transform: rotate(1.5deg) translateX(8px); }
  .us { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 7px 14px; border: 1px dashed var(--muted); border-radius: 999px; font-size: 14px; color: var(--muted); }
  .us b { color: var(--ink); }
  .all { justify-self: end; min-height: var(--tap); margin: -8px 0 -10px; padding: 0 6px; border: 0; background: none; color: var(--ink); font-size: 15px; font-weight: 700; text-decoration: underline; text-underline-offset: 3px; }
  section { display: grid; gap: 8px; min-width: 0; }
  h3 { margin: 0; font-family: var(--display); font-size: 17px; line-height: 1.3; }
  .row { display: block; padding: 0; border-radius: 14px; background: var(--bg); border-left: 4px solid var(--edge); }
  .stay { --edge: var(--ok); }
  .ask { --edge: var(--coral); }
  .count { --edge: var(--muted); }
  .row summary { width: 100%; box-sizing: border-box; margin: 0; display: flex; align-items: center; gap: 10px; min-height: 52px; padding: 7px 12px; cursor: pointer; list-style: none; border-radius: 14px; }
  .row summary::-webkit-details-marker { display: none; }
  .row summary::after { content: '▾'; margin-left: auto; flex: none; color: var(--muted); }
  .row[open] summary::after { content: '▴'; }
  .row summary:focus-visible, .all:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; }
  .ico { flex: none; font-size: 20px; }
  .say { flex: 1; min-width: 0; line-height: 1.25; font-size: 16px; }
  .say small { display: block; font-size: 14px; color: var(--muted); }
  .row p { padding: 0 14px 13px; font-size: 16px; }
  .nocount { display: flex; align-items: center; gap: 10px; min-height: var(--tap); margin: 0 14px 14px; padding: 6px 16px 6px 8px; border-radius: 999px; border: 1px solid var(--muted); background: var(--surface); color: var(--ink); font-size: 16px; font-weight: 700; }
  .nocount .tick { display: grid; place-items: center; width: 26px; height: 26px; border-radius: 50%; border: 2px solid var(--muted); font-size: 15px; line-height: 1; }
  .nocount[aria-checked='true'] .tick { border-color: var(--ok); background: var(--ok); color: var(--surface); }
  .nocount:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; }
  .x { min-height: var(--tap); min-width: var(--tap); padding: 0; border-radius: 999px; border: 0; background: var(--bg); color: var(--muted); font-size: 16px; flex: none; }
  .x:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; }
  #privacyDone { min-height: var(--tap); }
  :global(html.simple) p, :global(html.simple) .row p { font-size: 20px; }
  :global(html.simple) .say, :global(html.simple) h3 { font-size: 20px; }
  :global(html.simple) .say small, :global(html.simple) .all { font-size: 17px; }
  @media (prefers-reduced-motion: no-preference) {
    .privacy[open] { animation: rise var(--dur-reveal) var(--ease); }
    @keyframes rise { from { transform: translateY(12px); opacity: 0; } to { transform: none; opacity: 1; } }
  }
</style>
