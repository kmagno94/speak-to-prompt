<script>
  /* 📲 Move to another device (v2.1.118, lib/carry.js). The new device shows a QR code; the phone
     that has your stuff scans it (here, or with its Camera app) and taps Send. Backup: a move code
     locked with a 6-digit PIN, for no camera or no connection. Never the Gemini key.
     Opened from the quiet links under the box, or by a scanned #sendto= link. */
  import { onMount, tick } from 'svelte';
  import { collect, summary, newDrop, linkFor, dropFrom, sealDrop, openDrop, newPin, toCode, fromCode, putIn, looksLikeCode, hasStuff, merge, DROP_MS } from './lib/carry.js';
  import { RELAY, relayPost } from './lib/report.svelte.js';
  import { IS_STAGING } from './lib/channel.js';
  import { context } from './lib/context.svelte.js';

  const POLL_MS = 4000;
  let dialog;
  let step = $state('pick');   // pick | get | send | scan | code | confirmSend | sent | confirmGet | done
  let note = $state('');        // a plain status or problem line
  let qrPath = $state(''), qrSize = $state(0);
  let drop = null;               // the QR way: { id, key }
  let incoming = $state(null);   // items waiting for Bring it in
  let codeText = $state(''), pinText = $state('');   // move code: paste box and PIN on the new device
  let myCode = $state(''), myPin = $state('');       // move code: made on this device
  let left = $state(0);          // seconds left on the QR code
  let busy = $state(false);
  let codeOpen = $state(false);   // the Have a move code instead? fold
  let mineToo = $state(false);    // this device has its own stuff: offer Merge or Replace
  let video = $state(null);
  let pollT = 0, tickT = 0, scanT = 0, stream = null, fails = 0;
  const canQR = !!RELAY;
  const canShare = typeof navigator !== 'undefined' && !!navigator.share;

  /* Your context pieces come along even when Save in this browser is off (v2.1.124): those live in
     memory only, so they're added from the page. Same shape as a saved list; accept() rebuilds them on arrival. */
  const store = () => {
    const items = collect((k) => localStorage.getItem(k), IS_STAGING);
    const live = context.list.filter((c) => c.title.trim() || c.text.trim()).map((c) => ({ id: c.id, title: c.title, text: c.text, src: c.src, at: c.at }));
    if (!items['stp-context'] && live.length) items['stp-context'] = JSON.stringify(live);
    return items;
  };

  export function open(start = 'pick') {
    reset();
    step = start;
    if (start === 'get') startGet();
    if (dialog && !dialog.open) dialog.showModal();
  }
  function close() { reset(); dialog?.close(); }
  function backdrop(e) { if (e.target === dialog) close(); }
  function reset() {
    clearTimeout(pollT); clearInterval(tickT); clearTimeout(scanT);
    stopCamera();
    note = ''; busy = false; incoming = null; codeOpen = !canQR; mineToo = false; myCode = ''; myPin = ''; codeText = ''; pinText = ''; fails = 0;
  }

  async function post(body) {
    const r = await relayPost('/move', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => null);
    return { status: r.status, j };
  }

  /* ---- 📥 Bring my stuff here: show the QR and wait ---- */
  async function startGet() {
    step = 'get';
    note = '';
    if (!canQR) return;
    drop = newDrop();
    const link = linkFor(location.origin, location.pathname, drop);
    try {
      const mod = await import('qrcode');
      const QR = mod.default || mod;
      const m = QR.create(link, { errorCorrectionLevel: 'M' }).modules;
      let d = '';
      for (let y = 0; y < m.size; y++) for (let x = 0; x < m.size; x++) if (m.data[y * m.size + x]) d += `M${x} ${y}h1v1h-1z`;
      qrSize = m.size; qrPath = d;
    } catch (e) { note = 'The code could not be drawn here. Use a move code instead.'; return; }
    const until = Date.now() + DROP_MS;
    left = Math.round(DROP_MS / 1000);
    clearInterval(tickT);
    tickT = setInterval(() => { left = Math.max(0, Math.round((until - Date.now()) / 1000)); if (!left) { clearInterval(tickT); clearTimeout(pollT); } }, 1000);
    const mine = drop;
    const poll = async () => {
      if (drop !== mine || step !== 'get' || !left) return;
      try {
        const { status, j } = await post({ op: 'take', id: mine.id });
        if (status === 200 && j && j.blob) {
          const items = await openDrop(j.blob, mine, IS_STAGING);
          if (!items) { note = 'Something came in but it would not open. Make a new code and try again.'; return; }
          clearInterval(tickT);
          arrive(items); return;
        }
        if (status !== 200) fails++;
      } catch (e) { fails++; }
      if (fails >= 2) note = "Can't reach the mailbox right now. A move code works without it.";
      pollT = setTimeout(poll, POLL_MS);
    };
    pollT = setTimeout(poll, POLL_MS);
  }
  const mmss = (s) => Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');

  /* ---- 📤 Send my stuff from here ---- */
  function startSend() {
    step = 'send';
    note = store() && hasStuff(store()) ? '' : nothingNote;
  }
  const nothingNote = 'This browser has nothing saved to send yet. If your stuff is in the JumblePal app on your Home Screen, open it there and tap 📲 Move to another device.';

  async function startScan() {
    step = 'scan'; note = '';
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
    } catch (e) {
      step = 'send';
      note = "The camera didn't open. You can point your phone's Camera app at the code instead, or use a move code.";
      return;
    }
    await tick();
    if (!video) { stopCamera(); return; }
    video.srcObject = stream;
    video.setAttribute('playsinline', '');
    try { await video.play(); } catch (e) {}
    const detector = typeof BarcodeDetector !== 'undefined' ? new BarcodeDetector({ formats: ['qr_code'] }) : null;
    let jsQR = null;
    if (!detector) { try { const m = await import('jsqr'); jsQR = m.default || m; } catch (e) {} }
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const look = async () => {
      if (step !== 'scan' || !video) return;
      let text = '';
      try {
        if (video.videoWidth) {
          if (detector) { const found = await detector.detect(video); text = found[0]?.rawValue || ''; }
          else if (jsQR) {
            const w = Math.min(640, video.videoWidth), h = Math.round(video.videoHeight * (w / video.videoWidth));
            canvas.width = w; canvas.height = h; ctx.drawImage(video, 0, 0, w, h);
            text = jsQR(ctx.getImageData(0, 0, w, h).data, w, h)?.data || '';
          }
        }
      } catch (e) {}
      const d = dropFrom(text);
      if (d) { stopCamera(); drop = d; step = 'confirmSend'; return; }
      if (text) note = "That's not a JumblePal move code. Point it at the code on your other device.";
      scanT = setTimeout(look, 200);
    };
    look();
  }
  function stopCamera() { if (stream) { stream.getTracks().forEach((t) => t.stop()); stream = null; } }

  async function send() {
    const items = store();
    busy = true; note = '';
    try {
      const blob = await sealDrop(items, drop);
      if (blob.length > 120000) { note = "That's too much to send by code to scan. Use a move code instead: No camera? Copy a move code."; return; }
      const { status } = await post({ op: 'put', id: drop.id, blob });
      if (status === 201) { step = 'sent'; return; }
      note = status === 409 ? 'That code was already used. Make a new code on your other device.' : "Couldn't send right now. Try again, or use a move code.";
    } catch (e) { note = "Couldn't send right now. Try again, or use a move code."; }
    finally { busy = false; }
  }

  async function makeCode() {
    step = 'code'; busy = true; note = '';
    myPin = newPin();
    myCode = await toCode(store(), myPin);
    busy = false;
  }
  async function copyCode() {
    try { await navigator.clipboard.writeText(myCode); note = '✓ Copied. Paste it on your other device and type the PIN.'; }
    catch (e) { note = 'This browser would not copy. Press and hold the code to copy it.'; }
  }
  async function shareCode() { try { await navigator.share({ text: myCode }); } catch (e) {} }

  /* ---- a move code on the new device ---- */
  async function bringCode() {
    busy = true; note = '';
    const r = await fromCode(codeText, pinText.trim(), IS_STAGING);
    busy = false;
    if (r.items) { arrive(r.items); return; }
    note = r.error === 'pin' ? "That PIN doesn't match. Check the 6 digits on your other device." : r.error === 'old' ? 'That code is more than 15 minutes old. Make a new one.' : "That doesn't look like a whole move code. Copy it again.";
  }

  function arrive(items) {
    clearTimeout(pollT); clearInterval(tickT);
    incoming = items; mineToo = hasStuff(store()); step = 'confirmGet';
  }
  /* keep: Merge (both devices' stuff kept). Otherwise the other device's replaces this one's. */
  function bringIn(keep = false) {
    const items = keep ? merge(store(), incoming) : incoming;
    putIn(items, (k, v) => localStorage.setItem(k, v), (k) => localStorage.removeItem(k), IS_STAGING);
    step = 'done';
    setTimeout(() => location.reload(), 1200);
  }

  /* A scanned QR opened in the Camera app lands here as #sendto=... */
  onMount(() => {
    const d = dropFrom(location.hash);
    if (location.hash.indexOf('#sendto=') === 0) history.replaceState(null, '', location.pathname + location.search);
    if (d) { open('pick'); drop = d; step = 'confirmSend'; if (!hasStuff(store())) note = nothingNote; }
    /* The My context editor's 📲 Move to another device row (v2.1.124) opens this same sheet. */
    const fromContext = () => open('pick');
    addEventListener('stp-move-open', fromContext);
    return () => { removeEventListener('stp-move-open', fromContext); reset(); };
  });
</script>

<dialog class="movedev" id="moveDevice" bind:this={dialog} onclick={backdrop} onclose={reset} aria-labelledby="moveTitle">
  <div class="sheet">
    <div class="top">
      <h2 id="moveTitle">📲 Move to another device</h2>
      <button type="button" class="x" id="moveClose" onclick={close} aria-label="Close">✕</button>
    </div>

    {#if step === 'pick'}
      <p>Take your context, ideas, Pocket and settings to another phone, computer or browser. Your Gemini key stays behind: paste it again there.</p>
      <button type="button" class="big" id="moveGet" onclick={startGet}><span aria-hidden="true">📥</span><span><b>Bring my stuff here</b><small>This is the new device. It shows a code to scan.</small></span></button>
      <button type="button" class="big" id="moveSend" onclick={startSend}><span aria-hidden="true">📤</span><span><b>Send my stuff from here</b><small>This device has your stuff. It scans the code.</small></span></button>

    {:else if step === 'get'}
      {#if canQR && qrPath}
        <p>On the device that has your stuff, open JumblePal, tap <b>📲 Move to another device</b>, then <b>Send my stuff from here</b>. Or just point its camera at this code.</p>
        <div class="qr" id="moveQR"><svg viewBox="-2 -2 {qrSize + 4} {qrSize + 4}" role="img" aria-label="Move code to scan" shape-rendering="crispEdges"><rect x="-2" y="-2" width={qrSize + 4} height={qrSize + 4} fill="#fff"/><path d={qrPath} fill="#000"/></svg></div>
        <p class="wait" id="moveWait" role="status">{left ? 'Waiting for your other device… ' + mmss(left) : 'This code ran out.'}</p>
        {#if !left}<button type="button" class="primary" id="moveRenew" onclick={startGet}>Make a new code</button>{/if}
      {/if}
      <details class="alt" id="moveCodeIn" bind:open={codeOpen}>
        <summary>Have a move code instead?</summary>
        <label for="moveCodeText">Paste the move code</label>
        <textarea id="moveCodeText" rows="3" bind:value={codeText} placeholder="JPMOVE2 …" autocomplete="off" spellcheck="false"></textarea>
        <label for="movePin">PIN from your other device</label>
        <input id="movePin" inputmode="numeric" autocomplete="one-time-code" maxlength="6" bind:value={pinText} placeholder="6 digits">
        <button type="button" class="primary" id="moveCodeGo" disabled={busy || !looksLikeCode(codeText) || pinText.trim().length !== 6} onclick={bringCode}>{busy ? 'Opening…' : 'Bring it in'}</button>
      </details>

    {:else if step === 'send'}
      {#if canQR}
        <p>On your other device, tap <b>📲 Move to another device</b>, then <b>Bring my stuff here</b>. Then scan the code it shows.</p>
        <button type="button" class="primary" id="moveScan" onclick={startScan}>📷 Scan the code</button>
      {/if}
      <button type="button" class="secondary" id="moveMakeCode" onclick={makeCode}>{canQR ? 'No camera? Copy a move code' : 'Copy a move code'}</button>

    {:else if step === 'scan'}
      <p>Point your camera at the code on your other device.</p>
      <!-- svelte-ignore a11y_media_has_caption -->
      <video class="cam" bind:this={video} muted playsinline></video>
      <button type="button" class="secondary" onclick={() => { stopCamera(); step = 'send'; }}>Cancel</button>

    {:else if step === 'confirmSend'}
      <p id="moveSendAsk">Send {summary(store())} to the device showing the code?</p>
      <p class="warn">Only do this with your own device right in front of you. Your Gemini key isn't sent.</p>
      <button type="button" class="primary" id="moveSendGo" disabled={busy} onclick={send}>{busy ? 'Sending…' : 'Send'}</button>
      <button type="button" class="secondary" onclick={close}>Cancel</button>

    {:else if step === 'sent'}
      <p class="ok" id="moveSent">✓ Sent. Your other device will have it in a few seconds, then it asks before bringing it in.</p>
      <button type="button" class="primary" onclick={close}>Done</button>

    {:else if step === 'code'}
      {#if myCode}
        <p>Your PIN</p>
        <p class="pin" id="myPin" aria-label={'PIN ' + myPin.split('').join(' ')}>{myPin.slice(0, 3)} {myPin.slice(3)}</p>
        <p>Copy the code, paste it on your other device under <b>Bring my stuff here → Have a move code instead?</b>, and type this PIN. It works for 15 minutes.</p>
        <textarea class="mycode" id="myCode" rows="3" readonly value={myCode} onfocus={(e) => e.currentTarget.select()}></textarea>
        <div class="row2">
          <button type="button" class="primary" id="moveCopy" onclick={copyCode}>📋 Copy move code</button>
          {#if canShare}<button type="button" class="secondary" id="moveShare" onclick={shareCode}>Share</button>{/if}
        </div>
        <p class="hint">On iPhone and Mac with the same Apple Account, you can copy here and paste there. Keep the PIN separate from the code.</p>
      {:else}
        <p role="status">Locking it…</p>
      {/if}

    {:else if step === 'confirmGet'}
      <p id="moveGetAsk">Bring in {summary(incoming)}?</p>
      {#if mineToo}
        <p class="warn">This device has its own stuff too. Merge keeps both: every context piece, idea, remembered fact and Pocket card from each, and this device's own settings. Your Gemini key here stays as it is.</p>
        <button type="button" class="primary" id="moveMerge" onclick={() => bringIn(true)}>Merge (keep both)</button>
        <button type="button" class="secondary" id="moveReplace" onclick={() => bringIn(false)}>Replace with the other device's</button>
      {:else}
        <p class="warn">Your Gemini key here stays as it is.</p>
        <button type="button" class="primary" id="moveBringIn" onclick={() => bringIn(false)}>Bring it in</button>
      {/if}
      <button type="button" class="secondary" onclick={close}>Cancel</button>

    {:else if step === 'done'}
      <p class="ok" id="moveDone" role="status">✓ Moved in. Reloading…</p>
    {/if}

    {#if note}<p class="note" id="moveNote" role="status">{note}</p>{/if}
  </div>
</dialog>

<style>
  .movedev { border: 0; padding: 0; margin: auto; width: min(480px, calc(100% - 24px)); max-height: calc(100dvh - 24px); border-radius: 18px; background: var(--surface); color: var(--ink); box-shadow: 0 24px 60px -20px rgba(10, 20, 40, 0.55); }
  .movedev::backdrop { background: color-mix(in srgb, #0b1420 55%, transparent); }
  .sheet { max-height: calc(100dvh - 24px); overflow-y: auto; overscroll-behavior: contain; padding: 20px 18px 18px; display: grid; gap: 12px; }
  .top { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
  h2 { font-family: var(--display); font-size: 24px; line-height: 1.15; letter-spacing: -0.02em; margin: 0; }
  p { margin: 0; font-size: 16px; line-height: 1.5; }
  .x { min-height: var(--tap); min-width: var(--tap); padding: 0; border-radius: 999px; border: 0; background: var(--bg); color: var(--muted); font-size: 16px; flex: none; }
  .big { display: flex; align-items: center; gap: 12px; text-align: left; min-height: 72px; padding: 12px 16px; border-radius: var(--r-md, 14px); background: var(--accent-soft); border: 1px solid var(--line); }
  .big > span:first-child { font-size: 28px; line-height: 1; }
  .big b { display: block; font-size: 18px; }
  .big small { display: block; color: var(--muted); font-size: 14px; line-height: 1.35; }
  .qr { display: grid; place-items: center; }
  .qr svg { width: min(260px, 70vw); height: auto; border-radius: 10px; }
  .wait { text-align: center; color: var(--muted); font-size: 15px; }
  .alt { border-top: 1px solid var(--line); padding-top: 10px; display: grid; gap: 8px; }
  .alt[open] { display: grid; }
  .alt summary { cursor: pointer; font-weight: 700; color: var(--accent); min-height: 40px; display: flex; align-items: center; }
  .alt label { font-family: inherit; font-size: 14px; font-weight: 700; }
  textarea, input { font: inherit; font-size: 16px; width: 100%; box-sizing: border-box; padding: 10px 12px; border-radius: 10px; border: 1px solid var(--line); background: var(--bg); color: var(--ink); }
  .mycode { font-family: ui-monospace, monospace; font-size: 12px; word-break: break-all; }
  #movePin { letter-spacing: 0.3em; font-size: 20px; max-width: 12ch; }
  .pin { font-family: var(--display); font-size: 40px; font-weight: 700; letter-spacing: 0.08em; text-align: center; }
  .cam { width: 100%; border-radius: 12px; background: #000; aspect-ratio: 1; object-fit: cover; }
  .row2 { display: flex; gap: 8px; flex-wrap: wrap; }
  .row2 button { flex: 1 1 auto; }
  .warn { font-size: 14px; color: var(--muted); }
  .ok { font-weight: 700; color: var(--ok); }
  .note { font-size: 14px; color: var(--muted); padding: 10px 12px; border-radius: 10px; background: var(--bg); }
  .hint { font-size: 13px; color: var(--muted); }
  @media (prefers-reduced-motion: no-preference) {
    .movedev[open] { animation: rise var(--dur-reveal) var(--ease); }
    @keyframes rise { from { transform: translateY(12px); opacity: 0; } to { transform: none; opacity: 1; } }
  }
</style>
