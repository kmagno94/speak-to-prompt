/* Privacy-first usage stats (AGT-252, slice 1). Counts actions, never content or people:
   each finished prompt sends { e: "built" } and its first Copy or Open in sends
   { e: "copied" }, with one return bucket b ("w1", "w2-4", "m2+") worked out on the
   phone from the day of its first build (stp-first, a date only, never sent).
   No words, no ID, no time. Live only: staging never counts, and with no relay set
   nothing is sent. A failed send is ignored; the app never waits for it.
   Pal's Pulse (12/15): visit() sends { e: "visit", b, r } once per browser session (stp-visited in
   sessionStorage): r is the name of the site that sent them (like tiktok.com), never the full
   link, '' when typed in or from JumblePal itself. The Worker adds the country. A visit reads
   stp-first but never sets it, so the bucket still dates from the first build. */
import { RELAY, relayPost } from './report.svelte.js';
import { bucket } from './bucket.js';
import { refHost } from './refhost.js';

const FIRST_KEY = 'stp-first';

function firstDay() {
  try {
    let f = localStorage.getItem(FIRST_KEY);
    if (!f) { f = new Date().toISOString().slice(0, 10); localStorage.setItem(FIRST_KEY, f); }
    return f;
  } catch (e) { return ''; }
}

export const COUNT_ON = typeof __CHANNEL__ !== 'undefined' && __CHANNEL__ !== 'staging' && !!RELAY;

export function count(e) {
  if (!COUNT_ON || (e !== 'built' && e !== 'copied')) return;
  try {
    relayPost('/count', { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ e, b: bucket(firstDay()) }) }).catch(() => {});
  } catch (err) {}
}

export function visit() {
  if (!COUNT_ON) return;
  try {
    if (sessionStorage.getItem('stp-visited')) return;
    sessionStorage.setItem('stp-visited', '1');
  } catch (e) { return; }
  let first = '';
  try { first = localStorage.getItem(FIRST_KEY) || ''; } catch (e) {}
  const r = refHost(document.referrer, location.hostname);
  try {
    relayPost('/count', { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ e: 'visit', b: bucket(first), r }) }).catch(() => {});
  } catch (err) {}
}
