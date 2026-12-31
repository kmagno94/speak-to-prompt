/* Privacy-first usage stats (AGT-252, slice 1). Counts actions, never content or people:
   each finished prompt sends { e: "built" } and its first Copy or Open in sends
   { e: "copied" }, with one return bucket b ("w1", "w2-4", "m2+") worked out on the
   phone from the day of its first build (stp-first, a date only, never sent).
   No words, no ID, no time. Live only: staging never counts, and with no relay set
   nothing is sent. A failed send is ignored; the app never waits for it.
   Pal's Pulse (12/15): visit() sends { e: "visit", b, r } once per browser session (stp-visited in
   sessionStorage): r is the name of the site that sent them (like tiktok.com), never the full
   link, '' when typed in or from JumblePal itself. The Worker adds the country. A visit reads
   stp-first but never sets it, so the bucket still dates from the first build.
   Paths (12/31): start, built and copied can carry p, the path's label (lib/trail.js).
   Pulse round 2 (12/31): built also carries k, what wrote it (gemini, nokey, failed), and copied carries w, where the prompt
   went first (copy, notes, chatgpt, claude, gemini, perplexity). A visit from someone with no first build yet says b: "new".
   Build 2: { e: "tool", b, t } is a tool tapped, once per visit each, and { e: "left", b, s } is the last Guide me screen before leaving. */
import { RELAY, relayPost } from './report.svelte.js';
import { bucket } from './bucket.js';
import { refHost } from './refhost.js';

const FIRST_KEY = 'stp-first';

/* The day of the first build. Only a build or a copy sets it. */
function firstDay(set) {
  try {
    let f = localStorage.getItem(FIRST_KEY) || '';
    if (!f && set) { f = new Date().toISOString().slice(0, 10); localStorage.setItem(FIRST_KEY, f); }
    return f;
  } catch (e) { return ''; }
}

export const COUNT_ON = typeof __CHANNEL__ !== 'undefined' && __CHANNEL__ !== 'staging' && !!RELAY;

function send(e, more) {
  if (!COUNT_ON) return;
  try {
    const day = firstDay(e === 'built' || e === 'copied');
    relayPost('/count', { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ e, b: e === 'visit' && !day ? 'new' : bucket(day), ...more }) }).catch(() => {});
  } catch (err) {}
}
export const count = (e, p, more) => send(e, { ...(p && { p }), ...more });

export function visit() {
  if (!COUNT_ON) return;
  try {
    if (sessionStorage.getItem('stp-visited')) return;
    sessionStorage.setItem('stp-visited', '1');
  } catch (e) { return; }
  send('visit', { r: refHost(document.referrer, location.hostname) });
}
