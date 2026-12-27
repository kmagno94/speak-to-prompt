/* While it cooks (#129 follow-up, SPEC LOCKED 12/27): 🍳 Cooking show (the default) or 🍲 Simple pot, the calm pot in a
   progress ring from before Chef Pal. Picked on the words box's top strip (CookStyle.svelte) or on the cooking
   screen itself (CookPot.svelte); both are this one choice. One word saved on this device, nothing else. */
export const COOK_KEY = 'stp-cook-style';
export const COOK_NAMES = { show: '🍳 Cooking show', pot: '🍲 Simple pot' };
export const cookStyleOf = (v) => (v === 'pot' ? 'pot' : 'show');

function read() { try { return cookStyleOf(localStorage.getItem(COOK_KEY)); } catch (e) { return 'show'; } }
class CookStyle {
  value = $state(read());
  pot = $derived(this.value === 'pot');
  other = $derived(this.value === 'pot' ? 'show' : 'pot');
  flip() {
    this.value = this.other;
    try { localStorage.setItem(COOK_KEY, this.value); } catch (e) {}
  }
}
export const cookStyle = new CookStyle();
