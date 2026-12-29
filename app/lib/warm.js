/* Quiet fetch (AGT-149): the screens left out of the first load come in one at a time once the page has settled, so the first tap on
   one isn't slow. Skipped when the browser asks to save data; then a tap fetches it. A miss here is silent: the tap tries again. */
export function warm(loads, wait = 1500) {
  let off = false, t = 0;
  if (navigator.connection?.saveData) return () => {};
  const rest = [...loads];
  const idle = (f) => ('requestIdleCallback' in window ? requestIdleCallback(f, { timeout: 3000 }) : setTimeout(f, 200));
  const next = () => { if (off || !rest.length) return; Promise.resolve().then(rest.shift()).catch(() => {}).then(() => { if (!off) idle(next); }); };
  const start = () => { t = setTimeout(() => idle(next), wait); };
  if (document.readyState === 'complete') start(); else window.addEventListener('load', start, { once: true });
  return () => { off = true; clearTimeout(t); window.removeEventListener('load', start); };
}
