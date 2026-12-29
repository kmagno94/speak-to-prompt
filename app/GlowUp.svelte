<script>
  /* Glow-Up: your messy thoughts and the finished prompt stacked on top of each
     other, with a slider between them. It sweeps once from messy to clean when it
     opens, then you can drag it. "Save as image" draws a card on the phone and
     opens the share sheet. Nothing is uploaded, and your core (About me) is never
     on the card. Shows a short preview unless you choose Show more.
     Crumple Pal (Build 2 Part F, mockup 10): sad, crumpled Pal on Before and brand new flat Pal on After,
     so dragging the handle transforms him. The saved image looks like the preview: a small header
     (JumblePal wordmark, "✨ My Glow-Up"), Before and After side by side with the coral seam, word
     counts, jumblepal.com. Paper colors and fonts from tokens.css. */
  import { xray } from './lib/xray.svelte.js';
  import { analyze } from './lib/xray.js';
  import { palImage, tokens } from './lib/sprite.js';
  import PalIcon from './PalIcon.svelte';

  const SHORT_WORDS = 45;

  let dialog;
  let v = $state(0);            // 0 = all messy, 100 = all clean
  /* FIX 12/08 (mockup 10): Before on the left, After on the right, the seam settling a little left of
     the middle so sad Pal and fresh Pal both show. Dragging the handle moves the seam. */
  const REST = 60;
  let full = $state(false);
  let status = $state('');
  let saving = $state(false);
  let sweep = 0, wait = 0;

  /* The prompt without your core block. */
  const prompt = $derived.by(() => {
    const p = String(xray.prompt || '').trimEnd(), c = String(xray.core || '').trim();
    return c && p.endsWith(c) ? p.slice(0, -c.length).trimEnd() : p;
  });
  const raw = $derived(String(xray.raw || '').trim());
  const words = (t) => (t.trim() ? t.trim().split(/\s+/).length : 0);
  const clip = (t, n) => { const w = t.trim().split(/\s+/); return w.length > n ? w.slice(0, n).join(' ') + ' ...' : t.trim(); };
  const before = $derived(full ? raw : clip(raw, SHORT_WORDS));
  const after = $derived(full ? prompt : clip(prompt, SHORT_WORDS));
  const pct = $derived(prompt && raw ? analyze(prompt, raw, xray.answers).pct : 0);

  function reduced() { return typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches; }

  export function open() {
    full = false; status = '';
    if (!dialog.open) dialog.showModal();
    stopSweep();
    if (reduced()) { v = REST; return; }
    /* The one moment: the mess wipes into the clean prompt. */
    v = 0;
    let t0 = 0;
    const dur = 1400;
    const step = (t) => {
      if (!t0) t0 = t;
      const k = Math.min(1, (t - t0) / dur);
      v = Math.round(REST * (1 - Math.pow(1 - k, 3)));
      if (k < 1) sweep = requestAnimationFrame(step);
    };
    wait = setTimeout(() => { sweep = requestAnimationFrame(step); }, 350);
  }
  function stopSweep() { clearTimeout(wait); cancelAnimationFrame(sweep); }
  function close() { stopSweep(); dialog.close(); }
  function backdrop(e) { if (e.target === dialog) close(); }
  function drag() { stopSweep(); }

  /* ---------- The image card, drawn on a canvas (1080 x 1350, fits a text or a story) ---------- */
  const SITE = 'jumblepal.com';
  const fontOf = (v, fb) => (v || fb);

  function wrap(ctx, text, width, maxLines) {
    const lines = [];
    for (const para of String(text).split(/\n+/)) {
      let line = '';
      for (const w of para.split(/\s+/).filter(Boolean)) {
        const test = line ? line + ' ' + w : w;
        if (ctx.measureText(test).width > width && line) { lines.push(line); line = w; } else line = test;
      }
      if (line) lines.push(line);
    }
    if (lines.length > maxLines) {
      const cut = lines.slice(0, maxLines);
      let last = cut[maxLines - 1];
      while (last && ctx.measureText(last + ' ...').width > width) last = last.replace(/\s*\S+$/, '');
      cut[maxLines - 1] = last + ' ...';
      return cut;
    }
    return lines;
  }
  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }

  export function drawCard(canvas, pals = {}) {
    const W = 1080, H = 1350, P = 64;
    const C = tokens('paper', ['bg', 'card', 'card-edge', 'ink', 'muted', 'coral', 'font-head', 'font-body']);
    const HEAD = fontOf(C['font-head'], '"Fredoka", system-ui, sans-serif'), BODY = fontOf(C['font-body'], '"Nunito", system-ui, sans-serif');
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, H);
    ctx.textBaseline = 'top';

    // Small header: the wordmark and "✨ MY GLOW-UP"
    ctx.font = '700 56px ' + HEAD;
    ctx.fillStyle = C.ink; ctx.fillText('Jumble', P, P);
    const jw = ctx.measureText('Jumble').width;
    ctx.fillStyle = C.coral; ctx.fillText('Pal', P + jw, P);
    ctx.fillStyle = C.coral; ctx.font = '800 28px ' + BODY;
    ctx.fillText('✨ MY GLOW-UP', P, P + 78);

    /* 12/08: the card looks like the Glow-Up preview. Before on the left with sad Pal, the coral seam
       and its handle, After on the right with fresh Pal. The same words the preview shows (Show more
       included), sized so both sides fit. */
    const top = P + 136, foot = 170;
    const bx = P, bw = W - P * 2, seam = bx + Math.round(bw * 0.38);
    const pad = 40, ps = 140, head = pad + ps + 12 + 54;          // Pal, then the label, then the words
    const lw = seam - bx - pad * 2, rw = bx + bw - seam - pad * 2;
    const maxH = H - top - foot;
    let size = 44, lh, L, R;
    for (;;) {
      ctx.font = '600 ' + size + 'px ' + BODY; lh = Math.round(size * 1.4);
      const max = Math.max(1, Math.floor((maxH - head - pad) / lh));
      L = wrap(ctx, before, lw, max); R = wrap(ctx, after, rw, max);
      if ((L.length < max && R.length < max) || size <= 26) break;
      size -= 2;
    }
    const boxH = Math.min(maxH, head + Math.max(L.length, R.length) * lh + pad);
    ctx.fillStyle = C.card; roundRect(ctx, bx, top, bw, boxH, 32); ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = C['card-edge']; ctx.stroke();

    // Before: sad Pal on the left, a muted label, your words in muted ink
    const pal = (img, x) => { if (img) ctx.drawImage(img, x, top + pad, ps, ps * img.height / img.width); };
    pal(pals.sad, bx + pad);
    ctx.font = '700 30px ' + BODY; ctx.fillStyle = C.muted;
    ctx.fillText('Before', bx + pad, top + pad + ps + 12);
    ctx.font = '600 ' + size + 'px ' + BODY;
    L.forEach((l, i) => ctx.fillText(l, bx + pad, top + head + i * lh));

    // After: fresh Pal on the right, a coral label, the prompt in ink
    pal(pals.fresh, bx + bw - pad - ps);
    ctx.font = '700 30px ' + BODY; ctx.fillStyle = C.coral;
    ctx.fillText('After: the prompt', seam + pad, top + pad + ps + 12);
    ctx.font = '600 ' + size + 'px ' + BODY; ctx.fillStyle = C.ink;
    R.forEach((l, i) => ctx.fillText(l, seam + pad, top + head + i * lh));

    // The coral seam with its round handle, like the slider
    ctx.fillStyle = C.coral; ctx.fillRect(seam - 3, top, 6, boxH);
    const hy = top + boxH / 2;
    ctx.beginPath(); ctx.arc(seam, hy, 38, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = '800 40px ' + BODY; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('‹ ›', seam, hy + 1);
    ctx.textAlign = 'left'; ctx.textBaseline = 'top';

    // Word counts, how much is yours, and the site
    const y = top + boxH + 40;
    let x = P;
    const part = (t, bold) => { ctx.font = (bold ? '800 ' : '500 ') + '34px ' + BODY; ctx.fillStyle = bold ? C.ink : C.muted; ctx.fillText(t, x, y); x += ctx.measureText(t).width; };
    part(String(words(raw)), true); part(' messy words → ', false); part(String(words(prompt)), true); part(' clear ones', false);
    if (pct) { part(' · ', false); part(pct + '%', true); part(' your words', false); }
    ctx.fillStyle = C.muted; ctx.font = '700 30px ' + BODY; ctx.fillText(SITE, P, y + 60);
    /* The card ends right under jumblepal.com, so a short prompt leaves no empty space. */
    const fit = Math.min(H, Math.round(y + 60 + 34 + P));
    if (fit < H) { const keep = ctx.getImageData(0, 0, W, fit); canvas.height = fit; ctx.putImageData(keep, 0, 0); }
    return canvas;
  }

  async function save() {
    saving = true; status = '';
    try {
      if (document.fonts && document.fonts.ready) await document.fonts.ready;
      const [sad, fresh] = await Promise.all([palImage('pal-sad'), palImage('pal-fresh')]);
      const canvas = drawCard(document.createElement('canvas'), { sad, fresh });
      const blob = await new Promise((res) => canvas.toBlob(res, 'image/png'));
      const file = new File([blob], 'glow-up.png', { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] }) && navigator.share) {
        try { await navigator.share({ files: [file], title: 'My Glow-Up' }); status = 'Shared. 🎉'; }
        catch (e) { status = e && e.name === 'AbortError' ? '' : 'Couldn\'t open the share sheet.'; }
      } else {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob); a.download = 'glow-up.png';
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 4000);
        status = 'Saved as glow-up.png.';
      }
    } catch (e) { status = 'Couldn\'t make the image on this browser.'; }
    saving = false;
  }
</script>

{#if xray.prompt}
  <button type="button" id="glowBtn" class="glow" aria-label="Glow-Up" onclick={open}><span class="sym" aria-hidden="true">✨</span><span class="word">Glow</span></button>
{/if}

<dialog class="glowup" id="glowup" bind:this={dialog} onclick={backdrop} aria-labelledby="glowTitle">
  <div class="sheet">
    <div class="top">
      <h2 id="glowTitle">✨ Your Glow-Up</h2>
      <button type="button" class="x" onclick={close} aria-label="Close">✕</button>
    </div>
    <p class="intro">Drag to see your messy thoughts turn into the prompt.</p>

    <div class="stage" class:full style="--s: {100 - v}%">
      <div class="layer before" id="glowBefore"><span class="gpal" aria-hidden="true"><PalIcon name="pal-sad" size={52} /></span><span class="lbl">Before</span><p>{before}</p></div>
      <div class="layer after" id="glowAfter" aria-hidden={v < 50}><span class="gpal right" aria-hidden="true"><PalIcon name="pal-fresh" size={52} /></span><span class="lbl">After: the prompt</span><p>{after}</p></div>
      <div class="seam" aria-hidden="true"><i></i></div>
      <input type="range" id="glowRange" min="0" max="100" value={100 - v} oninput={(e) => { drag(); v = 100 - +e.currentTarget.value; }} onpointerdown={drag} aria-label="Before and after">
    </div>

    <p class="glowstats" id="glowStats"><b>{words(raw)}</b> messy words → <b>{words(prompt)}</b> clear ones · <b>{pct}%</b> your words</p>

    <label class="check"><input type="checkbox" id="glowFull" bind:checked={full}> Show more of my words</label>
    <p class="fine">Shows the first few lines unless you turn this on. The image is made in your browser and only goes where you send it. Your core is never on it.</p>

    <div class="actions">
      <button type="button" class="primary" id="glowSave" onclick={save} disabled={saving}>{saving ? 'Making it...' : 'Save as image'}</button>
      <button type="button" id="glowDone" onclick={close}>Done</button>
    </div>
    <p class="status" id="glowStatus" role="status">{status}</p>
  </div>
</dialog>

<style>
  /* Same pill as X-ray, outlined so X-ray stays the main one. */
  .glow { margin-right: auto; min-height: 44px; padding: 0 12px; display: inline-flex; align-items: center; justify-content: center; border-radius: 999px; font-size: 14px; font-weight: 700; color: var(--accent); background: none; border: 1.5px solid var(--accent-soft); }
  .glowup { border: 0; padding: 0; margin: auto; width: min(560px, calc(100% - 24px)); max-height: calc(100dvh - 24px); border-radius: 18px; background: var(--surface); color: var(--ink); box-shadow: 0 24px 60px -20px rgba(10, 20, 40, 0.55); }
  .glowup::backdrop { background: color-mix(in srgb, #0b1420 55%, transparent); }
  .sheet { max-height: calc(100dvh - 24px); overflow-y: auto; overscroll-behavior: contain; padding: 20px 18px 16px; display: grid; gap: 12px; }
  .top { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
  /* The id beats the page's #result h2 underline (the dialog lives inside the result card). */
  #glowTitle { font-family: var(--display); font-size: 26px; line-height: 1.1; letter-spacing: -0.02em; margin: 0; padding: 0; border: 0; }
  .x { min-height: 40px; min-width: 40px; padding: 0; border-radius: 999px; border: 0; background: var(--bg); color: var(--muted); font-size: 16px; flex: none; }
  .intro, .fine { margin: 0; color: var(--muted); font-size: 14px; }

  /* Two panes in one card (mockup 10): Before on the left of the coral seam, After on the right. Each pane's
     words stay inside its side, so both read while you drag. */
  .stage { position: relative; height: 300px; border-radius: 16px; overflow: hidden; touch-action: pan-y; background: var(--card); border: 1.5px solid var(--card-edge); }
  .stage.full { height: 460px; }
  .layer { position: absolute; inset: 0; padding: 14px 14px; overflow: hidden; font-size: 14px; line-height: 1.5; --fade: var(--card); }
  .layer p { margin: 6px 0 0; white-space: pre-wrap; overflow-wrap: anywhere; }
  .layer::after { content: ""; position: absolute; left: 0; right: 0; bottom: 0; height: 40px; background: linear-gradient(transparent, var(--fade)); }
  .lbl { display: block; font-size: 12px; font-weight: 700; color: var(--muted); }
  .gpal { display: block; width: 48px; height: 48px; margin-bottom: 10px; }
  .gpal.right { margin-left: auto; margin-right: 0; }
  .gpal :global(svg) { width: 100%; height: 100%; display: block; overflow: visible; }
  .before { color: var(--muted); padding-right: calc(100% - var(--s) + 12px); clip-path: inset(0 calc(100% - var(--s)) 0 0); }
  .after { color: var(--ink); padding-left: calc(var(--s) + 14px); clip-path: inset(0 0 0 var(--s)); }
  .after .lbl { color: var(--coral); }
  .seam { position: absolute; top: 0; bottom: 0; left: var(--s); width: 0; pointer-events: none; }
  .seam::before { content: ""; position: absolute; top: 0; bottom: 0; left: -1.5px; width: 3px; background: var(--coral); }
  .seam i { position: absolute; top: 50%; left: -16px; width: 32px; height: 32px; margin-top: -16px; border-radius: 50%; background: var(--coral); box-shadow: 0 2px 10px rgba(10, 20, 40, 0.3); }
  .seam i::before { content: "‹ ›"; position: absolute; inset: 0; display: grid; place-items: center; color: #fff; font-style: normal; font-weight: 700; font-size: 14px; letter-spacing: 1px; }
  input[type="range"] { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: ew-resize; }
  .stage:focus-within .seam i { outline: 3px solid var(--accent); outline-offset: 3px; }

  .glowstats { margin: 0; font-size: 15px; }
  .actions { display: grid; grid-template-columns: 1fr auto; gap: 10px; }
  /* Mockup 10: a coral Save as image pill and an outlined Done pill. */
  #glowSave { min-height: 52px; border-radius: 999px; border: 0; background: var(--coral); color: var(--on-coral); font-size: 18px; font-weight: 700; box-shadow: none; }
  #glowDone { min-height: 52px; padding: 0 22px; border-radius: 999px; background: transparent; color: var(--ink); border: 1.5px solid var(--card-edge); font-size: 17px; }
  .status { margin: 0; min-height: 1.2em; font-size: 14px; color: var(--ok); }
</style>
