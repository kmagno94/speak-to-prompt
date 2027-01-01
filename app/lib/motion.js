/* Motion kit (#28, built into the Next step dock): one set of speeds and one easing curve for
   every animation, so the app moves like one thing instead of a pile of effects.
   The same numbers live in app.css as --dur-fast (taps), --dur-reveal, --dur-exit and --dur-scroll.
   One switch for every animation: Reduce Motion makes changes instant (things jump or fade,
   never slide).
   Speed audit (AGT-305): things leave about 30% faster than they arrive (exit), only transform and opacity
   move (glide below, instead of Svelte's slide, which animates height), and a key press is instant. */
export const reduceMotion =
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
export const SPEED = { tap: 150, reveal: 250, scroll: 400, exit: 170, swap: 200 };
export const EASE = 'cubic-bezier(.2, .8, .2, 1)';

/* A key did it (Enter or Space on a button, Escape, arrows, a shortcut): no animation. Typing in a box doesn't count, and
   Pal and the paper keep their own timing. html.bykey zeroes the same speeds in app.css. It lasts past the longest reveal,
   so nothing that started instant begins to move when it goes. */
let byKey = false, keyT = 0;
const KEY_MS = 450;
const typing = (e) => !!e.target?.closest?.('textarea, input:not([type=checkbox]):not([type=radio]):not([type=range]), [contenteditable]');
function setKey(on) {
  clearTimeout(keyT);
  if (on) keyT = setTimeout(() => setKey(false), KEY_MS);
  if (on !== byKey) { byKey = on; document.documentElement.classList.toggle('bykey', on); }
}
if (typeof document !== 'undefined' && document.addEventListener) {
  document.addEventListener('keydown', (e) => {
    if (['Shift', 'Control', 'Alt', 'Meta', 'Tab'].includes(e.key)) return;
    if (typing(e) && e.key !== 'Escape' && !e.metaKey && !e.ctrlKey) return;
    setKey(true);
  }, true);
  document.addEventListener('pointerdown', () => setKey(false), true);
}
/* quiet: a cross-fade is changing the screen (view.js), so nothing else in it moves. */
let hush = false;
export const quiet = (on) => { hush = on; };
export const ms = (n) => (reduceMotion || byKey || hush ? 0 : n);

/* The kit's own transition, for transition:glide (both ways). In: fades in from y (or x) in 250ms. Out: 170ms. Returned as a
   function so Svelte says which way it's going. soft: with Reduce Motion it still fades (toasts and empty states), no slide. */
export const easeOut = (t) => 1 - Math.pow(1 - t, 3);
export function glide(node, { y = -6, x = 0, start = 1, fade = true, off = false, soft = false } = {}) {
  const was = getComputedStyle(node), t0 = was.transform === 'none' ? '' : was.transform, o = +was.opacity;
  const still = reduceMotion && soft;
  return ({ direction }) => {
    const n = direction === 'in' ? SPEED.reveal : SPEED.exit;
    return {
      duration: off || byKey || hush ? 0 : still ? n : ms(n), easing: easeOut,
      css: (t, u) => (still ? '' : `transform: ${t0} translate(${u * x}px, ${u * y}px) scale(${start + (1 - start) * t});`) + (fade ? ` opacity: ${t * o};` : '')
    };
  };
}
