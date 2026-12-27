<script>
  /* The words box's top strip (#129 follow-up, SPEC LOCKED 12/27): one chip that shows what plays while your prompt cooks, and
     one tap flips it (lib/cookstyle.svelte.js). It's its own row inside the box's frame, so it never covers a word, and
     the right end stays clear for Pal. A plain button that never takes the cursor: the keyboard stays up, the
     page stays put, and a finished prompt stays finished. Big mode and Walk with Pal hide it (.sxh). */
  import { cookStyle, COOK_NAMES } from './lib/cookstyle.svelte.js';
  const keep = (e) => e.preventDefault();
  const plain = $derived(COOK_NAMES[cookStyle.value].replace(/^\S+ /, ''));
  let said = $state('');
  function flip() { cookStyle.flip(); said = 'While it cooks: ' + plain; }
</script>

<div class="boxstrip sxh" id="boxStrip">
  <button type="button" class="cookchip" id="cookStyle" data-style={cookStyle.value} aria-label="While it cooks: {plain}" title="What you see while your prompt cooks. Tap to switch." onpointerdown={keep} onmousedown={keep} onclick={flip}>{COOK_NAMES[cookStyle.value]}</button>
  <span class="sr" role="status">{said}</span>
</div>

<style>
  .boxstrip { height: 36px; display: flex; align-items: center; padding: 0 72px 0 8px; border: 1px solid var(--line); border-bottom: 0; border-radius: 10px 10px 0 0; background: var(--surface); }
  .cookchip { position: relative; min-height: 28px; padding: 3px 12px; border-radius: 999px; border: 1px solid var(--card-edge); background: var(--chip-bg); color: var(--ink); font-size: 14px; font-weight: 700; line-height: 1.3; white-space: nowrap; }
  .cookchip::after { content: ''; position: absolute; inset: -9px -8px; }   /* a 44px tap area, same look */
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
</style>
