/* While it cooks (#129 follow-up, SPEC LOCKED 12/27): 🍳 Cooking show (the default) or 🍲 Quiet pot (Simple pot until v2.1.211), the calm pot in a
   progress ring from before Chef Pal. Picked on the words box's top strip (CookStyle.svelte) or on the cooking
   screen itself (CookPot.svelte); both are this one choice. One word saved on this device, nothing else.
   Three Tap to serves say someone would rather not wait for the show, so the chip glows once to point out the other pot (R5).
   stp-serves is 1, 2, 3, then 'done' for good. */
export const COOK_KEY = 'stp-cook-style';
export const COOK_NAMES = { show: '🍳 Cooking show', pot: '🍲 Quiet pot' };
const SERVES_KEY = 'stp-serves', SERVES = 3;
export const cookStyleOf = (v) => (v === 'pot' ? 'pot' : 'show');

function read() { try { return cookStyleOf(localStorage.getItem(COOK_KEY)); } catch (e) { return 'show'; } }
function serves() { try { const v = localStorage.getItem(SERVES_KEY); return v === 'done' ? v : Math.min(SERVES, Math.max(0, Math.floor(Number(v)) || 0)); } catch (e) { return 'done'; } }
class CookStyle {
  value = $state(read());
  pot = $derived(this.value === 'pot');
  other = $derived(this.value === 'pot' ? 'show' : 'pot');
  hint = $state(serves() === SERVES);   /* the glow is owed */
  served() {
    const n = serves(); if (n === 'done' || n >= SERVES) return;
    try { localStorage.setItem(SERVES_KEY, String(n + 1)); } catch (e) { return; }
    this.hint = n + 1 >= SERVES;
  }
  /* False when it can't be remembered, so it can never glow twice. */
  hinted() { this.hint = false; try { localStorage.setItem(SERVES_KEY, 'done'); return true; } catch (e) { return false; } }
  flip() {
    this.value = this.other;
    try { localStorage.setItem(COOK_KEY, this.value); } catch (e) {}
  }
}
export const cookStyle = new CookStyle();
