/* Replay a first visit without a new private tab (staging and test builds only; the live build
   drops all of it, since __DEV_OK__ is false there). Kevin's Test lab note 12/7: "every time I open
   in a private tab I need to copy key again. If I already have a session open in private tab give
   me reset link instead".
     #fresh       forgets the first-visit flags (Pal's first-run tutorial since F1, Start here, First time?,
                  first build, pro prompt, tip) and reloads, keeping the key: a saved key stays saved, and a key that was only
                  typed in (not remembered) rides along through the reload in this tab's
                  sessionStorage, read once and deleted.
     #freshnokey  the same, but the key is left out for that one load, so the no-key parts (like
                  First time?'s What a free key adds) show. A saved key stays saved and is back on
                  the next reload.
   Never touches words, context, ideas, Test lab marks, or settings. main.js imports this right after
   channel.js, so a #fresh link opened from the address bar is handled before anything reads storage. */
export const FRESH_KEYS = ['stp-firstrun', 'stp-started', 'stp-firsttime-got', 'stp-firsttime-auto', 'stp-pro', 'stp-runs', 'stp-shows', 'stp-cook-style', 'stp-serves', 'stp-first', 'stp-tip', 'stp-last3-asked'];
const CARRY = 'stp-key-carry';
const NOKEY = 'stp-nokey-once';

export function freshFrom(hash) { return hash === '#fresh' ? 'key' : hash === '#freshnokey' ? 'nokey' : ''; }

function clearFirstVisit(mode) {
  try { FRESH_KEYS.forEach((k) => localStorage.removeItem(k)); } catch (e) {}
  try { sessionStorage.removeItem('stp-simple'); sessionStorage.removeItem('stp-walk'); sessionStorage.removeItem('stp-play'); sessionStorage.removeItem('stp-walk-step'); sessionStorage.removeItem('stp-last3-asked'); if (mode === 'nokey') { sessionStorage.setItem(NOKEY, '1'); sessionStorage.removeItem(CARRY); } } catch (e) {}
}
function dropHash() { try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {} }

/* For app.js when it loads the key: { noKey } skips the saved key this once; { carried } is a key
   typed in before a #fresh reload. Both are read once and deleted. */
export function takeFreshKey() {
  if (!__DEV_OK__) return {};
  let noKey = false, carried = '';
  try { noKey = sessionStorage.getItem(NOKEY) === '1'; carried = sessionStorage.getItem(CARRY) || ''; sessionStorage.removeItem(NOKEY); sessionStorage.removeItem(CARRY); } catch (e) {}
  return noKey ? { noKey } : { carried };
}

if (__DEV_OK__ && typeof window !== 'undefined') {
  /* Opened with the link: clear before the app reads anything. */
  const now = freshFrom(location.hash);
  if (now) { clearFirstVisit(now); dropHash(); }
  /* Tapped on a page that's already open (the Test lab's 🔗 button): keep a typed key, clear, reload. */
  window.addEventListener('hashchange', () => {
    const m = freshFrom(location.hash);
    if (!m) return;
    const typed = (document.getElementById('gkey')?.value || '').trim();
    clearFirstVisit(m);
    if (m === 'key' && typed) { try { sessionStorage.setItem(CARRY, typed); } catch (e) {} }
    dropHash();
    location.reload();
  });
}
