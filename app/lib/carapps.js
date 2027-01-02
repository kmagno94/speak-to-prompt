/* 📱 My apps in Car mode (AGT-303): plain rules, no page code, so the tests can use them.
   site: the normal web link. app: the iPhone app link. Which one a tap uses is decided in appHref. */
export const APPS = [
  { id: 'spotify', name: 'Spotify', site: 'https://open.spotify.com/', app: 'spotify://' },
  { id: 'waze', name: 'Waze', site: 'https://waze.com/ul', app: 'waze://' },
  { id: 'gmaps', name: 'Google Maps', site: 'https://www.google.com/maps/', app: 'comgooglemaps://' },
  { id: 'amaps', name: 'Apple Maps', site: 'https://maps.apple.com/', app: 'maps://', always: true },
  { id: 'amusic', name: 'Apple Music', site: 'https://music.apple.com/', app: 'music://' },
  { id: 'ytmusic', name: 'YouTube Music', site: 'https://music.youtube.com/', app: 'youtubemusic://' },
  { id: 'podcasts', name: 'Podcasts', site: 'https://podcasts.apple.com/', app: 'podcasts://' },
  { id: 'audible', name: 'Audible', site: 'https://www.audible.com/', app: 'audible://' }
];
/* The icon for a button, in app/pal/app-icons.svg. */
export const iconOf = (a) => '#app-' + (a.own ? 'own' : a.id);
export const SLOTS = 4;
export const DEFAULTS = ['spotify', 'waze', 'gmaps', 'amaps'];
const BAD = /^(javascript|data|vbscript|file|blob|about|http|view-source):/i;
/* Your own: a link as it is, anything else is the name of an iPhone Shortcut. '' when it can't be used.
   Cut by whole characters: half an emoji can't be put in a link. */
export function ownHref(text) {
  const t = String(text || '').trim().slice(0, 300);
  if (!t || BAD.test(t) || /[\u0000-\u001f]/.test(t)) return '';
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(t)) return /\s/.test(t) ? '' : t;
  if (/^[a-z][a-z0-9+.-]*:\S/i.test(t)) return '';
  return 'shortcuts://run-shortcut?name=' + encodeURIComponent([...t].slice(0, 60).join(''));
}
/* iPhone: app link from the Home Screen icon, website link in Safari (it opens the app with no question), unless the app says always. */
export function appHref(a, ua, home) {
  if (a.own) return ownHref(a.own);
  return /iPhone|iPod/.test(String(ua || '')) && (home || a.always) ? a.app : a.site;
}
/* What's saved, whatever state it's in: up to 4, no repeats. Nothing saved yet = the four everyone starts with. */
export function readApps(raw) {
  let d = null; try { d = JSON.parse(raw); } catch (e) {}
  if (!Array.isArray(d)) d = DEFAULTS;
  const out = [];
  for (const x of d) {
    const a = typeof x === 'string' ? APPS.find((p) => p.id === x) : x && typeof x.name === 'string' && x.name.trim() && ownHref(x.own) ? { id: 'own:' + x.name.trim().slice(0, 20).toLowerCase(), name: x.name.trim().slice(0, 20), own: String(x.own).trim().slice(0, 300) } : null;
    if (a && !out.some((o) => o.id === a.id)) out.push(a);
  }
  return out.slice(0, SLOTS);
}
export const saveApps = (list) => JSON.stringify(list.map((a) => (a.own ? { name: a.name, own: a.own } : a.id)));
