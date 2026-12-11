/* 📲 Keep your stuff safe (#87, SPEC LOCKED 12/10, slice 4). Found 12/10: Safari can delete site storage
   (My context, the saved key, sliders, theme, recents) after about 7 days of Safari use without a visit,
   unless the app is on the Home Screen. Two pieces:
   - a one-time 📲 Add to Home Screen card, the first time someone saves a My context piece or their key
     (never when the app is already opened from the Home Screen); the only thing saved is that it showed
     (jp.homecard.v1);
   - a silent navigator.storage.persist() on every load, which asks the browser to keep this site's storage
     (Chrome may say yes on its own; Safari keeps it once the app is on the Home Screen). No Notes backup button. */
const SEEN = 'jp.homecard.v1';

export const standalone = () => typeof window !== 'undefined' &&
  (!!(window.navigator && window.navigator.standalone) || !!(window.matchMedia && window.matchMedia('(display-mode: standalone)').matches));

/* Which steps to show: iPhone/iPad, Android, or a computer. */
export function platform(ua, touches) {
  const u = String(ua || '');
  if (/iPhone|iPad|iPod/.test(u) || (/Macintosh/.test(u) && touches > 1)) return 'ios';
  if (/Android/.test(u)) return 'android';
  return 'desktop';
}

export function persistStorage() {
  try { const s = navigator.storage; if (s && s.persist) s.persist().catch(() => {}); } catch (e) {}
}

function seen() { try { return localStorage.getItem(SEEN) === '1'; } catch (e) { return true; } }

class HomeCard {
  show = $state(false);
  why = $state('');            // 'context' or 'key': what was just saved
  install = $state(null);      // Chrome's install prompt, when it offers one
  constructor() {
    if (typeof window === 'undefined') return;
    addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); this.install = e; });
  }
  /* Called on a first save. Once per browser, and never inside the Home Screen app. */
  offer(why) {
    if (this.show || standalone() || seen()) return;
    try { localStorage.setItem(SEEN, '1'); } catch (e) { return; }
    this.why = why; this.show = true;
  }
  async installNow() {
    const e = this.install;
    if (!e) return;
    this.install = null;
    try { e.prompt(); await e.userChoice; } catch (err) {}
    this.show = false;
  }
  close() { this.show = false; }
}

export const homeCard = new HomeCard();
