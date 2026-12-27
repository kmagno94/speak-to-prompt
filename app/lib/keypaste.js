/* Pasting and checking a Gemini key, in one place (AGT-297 slice 5, v2.1.201). Used by the key panel
   (KeyCatcher.svelte) and by Set it up for them in Walk with Pal (WalkKey.svelte).
   The check itself is still the key panel's own Check key (app.js): the key goes in #gkey, Check key is tapped, and the
   answer is read from #keyStatus. The key is never logged, shown, put in a link, or saved here. */
export const STUDIO = 'https://aistudio.google.com/apikey';

/* Google AI Studio makes keys that start with "AQ." now (checked 12/27); older ones start with AIza and are still tried.
   A different-looking single word is tried too (the check is the real test); spaces or a sentence are not. */
const KEY_RE = /AIza[0-9A-Za-z_-]{35}|\bAQ\.[0-9A-Za-z_-]{20,}(?:\.[0-9A-Za-z_-]+)*/;
const LOOSE_RE = /^[0-9A-Za-z_.-]{30,80}$/;
export const KEY_LOOKS = 'they start with AQ. or AIza';

export function findKey(text) {
  const raw = String(text || '').trim();
  return (raw.match(KEY_RE) || [])[0] || (LOOSE_RE.test(raw) ? raw : '');
}

export const onIos = () => typeof navigator !== 'undefined' && (/iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1));

/* Only ever called from a tap (or on the way back from AI Studio, where the browser allows it). Throws if it's blocked. */
export async function readClipboard() { return (await navigator.clipboard.readText()) || ''; }

function putKey(key) {
  const box = document.getElementById('gkey');
  if (!box) return;
  box.value = key;
  box.dispatchEvent(new Event('input', { bubbles: true }));   /* app.js resets the status and updates ui.hasKey */
}
/* A leftover key Google turned down makes the app think there is one. */
export function dropKey() { putKey(''); }

/* Puts the key in the box and runs Check key. Resolves to { ok, why }: why is Check key's own words.
   hold: check it without saving it, even if Remember was already ticked (Check key saves when it is). */
export function checkKey(key, hold = false) {
  if (hold) { const keep = document.getElementById('remember'); if (keep) keep.checked = false; }
  putKey(key);
  const st = document.getElementById('keyStatus');
  return new Promise((done) => {
    if (!st) return done({ ok: false, why: '' });
    let t = 0;
    const end = (ok) => { obs.disconnect(); clearTimeout(t); done({ ok, why: st.textContent }); };
    const obs = new MutationObserver(() => { if (st.className === 'good' || st.className === 'bad') end(st.className === 'good'); });
    t = setTimeout(() => end(false), 20000);
    obs.observe(st, { attributes: true, childList: true, characterData: true, subtree: true });
    document.getElementById('checkKey')?.click();
  });
}

/* The same tick as Remember my key in the key panel: app.js saves the key, on this phone only. */
export function rememberKey(on) {
  const keep = document.getElementById('remember');
  if (!keep) return;
  keep.checked = on;
  keep.dispatchEvent(new Event('change', { bubbles: true }));
}
