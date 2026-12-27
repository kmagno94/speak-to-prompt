<script>
  /* 📱 Show QR code (AGT-297, v2.1.206), on the Big and simple mode and Walk with Pal cards in More options > Look.
     Kevin 12/27: "Can we also have QR versions of this and big and simple for easy setup". Their phone's camera opens the
     same link as the Copy buttons. Drawn on this phone with the QR code maker Move already uses: no QR service, nothing saved.
     links: [{ id, tab, url, say }]. More than one shows a pick on top. It's a picture, so it can be held to save or send. */
  import { slide } from 'svelte/transition';
  import { ms, reduceMotion, SPEED } from './lib/motion.js';
  let { id, links, name } = $props();
  let open = $state(false), at = $state(0), src = $state(''), bad = $state(false);
  let pic = $state();
  const now = $derived(links[at]);
  const shown = $derived(now.url.replace(/^https?:\/\//, ''));

  const DOT = 10, EDGE = 4;   /* pixels a square, and the white border cameras need */
  async function draw(url) {
    src = ''; bad = false;
    try {
      const mod = await import('qrcode');
      const m = (mod.default || mod).create(url, { errorCorrectionLevel: 'M' }).modules;
      const c = document.createElement('canvas');
      c.width = c.height = (m.size + EDGE * 2) * DOT;
      const g = c.getContext('2d');
      g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
      g.fillStyle = '#000';
      for (let y = 0; y < m.size; y++) for (let x = 0; x < m.size; x++) if (m.data[y * m.size + x]) g.fillRect((x + EDGE) * DOT, (y + EDGE) * DOT, DOT, DOT);
      if (now.url === url) src = c.toDataURL('image/png');   /* they may have switched while it loaded */
    } catch (e) { bad = true; }
  }
  $effect(() => { if (open) draw(now.url); });
  /* The whole code lands between the top bar and the dock, so a camera can read it without any scrolling. */
  function clear() { pic?.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'center' }); }
</script>

<button type="button" class="qrbtn" id="{id}Btn" aria-expanded={open} aria-controls="{id}Box" onclick={() => { open = !open; }}>📱 {open ? 'Hide QR code' : 'Show QR code'}</button>
{#if open}
  <div class="qrbox" id="{id}Box" transition:slide={{ duration: ms(SPEED.reveal) }} onintroend={clear}>
    {#if links.length > 1}
      <div class="row" role="group" aria-label="What the QR code opens">
        {#each links as l, i (l.id)}<button type="button" class="qrtab" data-qr={l.id} aria-pressed={at === i} onclick={() => { at = i; }}>{l.tab}</button>{/each}
      </div>
    {/if}
    <p class="hint" id="{id}Say">{now.say}</p>
    {#if bad}
      <p class="hint" role="status">The QR code couldn't load. Check the internet and try again, or use Copy link.</p>
    {:else}
      <figure bind:this={pic}>
        {#if src}<img id="{id}Img" {src} alt="QR code that opens {name}">{:else}<span class="wait"></span>{/if}
        <figcaption>{shown}</figcaption>
      </figure>
      <p class="hint">Press and hold the code to save it or send it.</p>
    {/if}
  </div>
{/if}

<style>
  .qrbtn { min-height: var(--tap); justify-self: start; margin-top: 6px; }
  .qrbox { display: grid; gap: 10px; justify-items: center; min-width: 0; padding: 8px 0; }
  .qrbox p { margin: 0; text-align: center; }
  .qrtab { min-height: var(--tap); }
  .qrtab[aria-pressed='true'] { border-color: var(--accent); background: var(--accent-soft); font-weight: 700; }
  /* Black on white in dark mode too: phone cameras read that best. */
  figure { scroll-margin: 70px 0 110px; margin: 0; display: grid; justify-items: center; gap: 4px; max-width: 100%; box-sizing: border-box; padding: 8px 8px 12px; border-radius: 16px; background: #fff; }
  img, .wait { display: block; width: min(260px, 64vw); aspect-ratio: 1; }
  img { image-rendering: pixelated; -webkit-touch-callout: default; }
  figcaption { max-width: min(260px, 64vw); font-size: 16px; font-weight: 700; color: #111; text-align: center; overflow-wrap: anywhere; }
</style>
