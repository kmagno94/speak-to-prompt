/* Staging's own address (v2.1.116, security pass 12/06). Staging used to live at
   jumblepal.com/staging/, the same web address as live, so a bug in staging's dev tools could
   reach live's saved data (the stg: prefix keeps them apart, but it is not a wall). It now also
   lives at https://staging.jumblepal.com, and the old copy will go away after the next promote.

   Browsers keep saved data per address, so the new address starts empty. "Move my staging data"
   carries it over, staging only, two ways:
   1. One tap: the old copy opens the new address in a tab (#movein); the new one says it's ready
      to its opener, and the old one hands over every stg: item with postMessage, addressed to
      the new address only. Each side checks who it is talking to (origin and window).
   2. Move code, for when there's no tab to talk to (iPhone home-screen apps keep their own
      storage and may not open tabs that can answer): Copy move code on the old copy, paste it
      into the box on staging.jumblepal.com/#movein. The code holds your Gemini key and run log
      pass, so it is pasted there only, never sent anywhere.
   The live build never shows any of it (IS_STAGING). */

export const NEW_ORIGIN = 'https://staging.jumblepal.com';
export const OLD_ORIGINS = ['https://jumblepal.com', 'https://www.jumblepal.com', 'https://kmagno94.github.io'];
export const MAX_ITEMS = 400;
export const MAX_CHARS = 4000000;
const CODE_HEAD = 'JPMOVE1 ';
const SEEN = 'stp-move-seen';   /* the new address: moved in, or Start fresh tapped */
const NAME_RE = /^(?!__)[\w.:-]{1,80}$/;   /* app key names; never __proto__ and the like */

/* Which copy this page is: the new address, an old one, or neither (local, tests). */
export function side(origin) {
  if (origin === NEW_ORIGIN) return 'new';
  if (OLD_ORIGINS.includes(origin)) return 'old';
  return '';
}

/* entries: [raw key, value] pairs straight from localStorage. Only staging's own (stg:) items
   are packed, named without the prefix; live's items on the same address are never touched. */
export function pack(entries) {
  const items = {};
  for (const [k, v] of entries) if (typeof k === 'string' && k.startsWith('stg:') && typeof v === 'string' && NAME_RE.test(k.slice(4))) items[k.slice(4)] = v;
  return items;
}

/* A handed-over message (or a decoded move code): plain names to strings, within limits, else null. */
export function unpack(msg) {
  if (!msg || typeof msg !== 'object' || msg.type !== 'stg-move') return null;
  const items = msg.items;
  if (!items || typeof items !== 'object' || Array.isArray(items)) return null;
  const names = Object.keys(items);
  if (names.length > MAX_ITEMS) return null;
  let size = 0;
  for (const n of names) {
    if (!NAME_RE.test(n) || typeof items[n] !== 'string') return null;
    size += n.length + items[n].length;
    if (size > MAX_CHARS) return null;
  }
  const out = {};
  for (const n of names) out[n] = items[n];
  return out;
}

export function toCode(items) {
  const bytes = new TextEncoder().encode(JSON.stringify({ type: 'stg-move', items }));
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return CODE_HEAD + btoa(bin);
}

export function fromCode(text) {
  const t = String(text || '').trim();
  if (!t.startsWith(CODE_HEAD) || t.length > MAX_CHARS * 2) return null;
  try {
    const bin = atob(t.slice(CODE_HEAD.length).replace(/\s+/g, ''));
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    return unpack(JSON.parse(new TextDecoder().decode(bytes)));
  } catch (e) { return null; }
}

/* Every raw localStorage pair. key() and length aren't prefixed by channel.js, getItem is, so
   a raw stg:name is read back as name. */
function rawEntries() {
  const out = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith('stg:')) out.push([k, localStorage.getItem(k.slice(4))]);
    }
  } catch (e) {}
  return out;
}

function save(items) {
  let n = 0;
  for (const [name, v] of Object.entries(items)) { try { localStorage.setItem(name, v); n++; } catch (e) {} }
  return n;
}

function el(tag, attrs = {}, text = '') {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (text) e.textContent = text;
  return e;
}

function oldCopy(box, say) {
  box.append(
    el('strong', {}, 'Staging is getting its own address: staging.jumblepal.com'),
    el('span', {}, 'This copy at /staging/ goes away after the next promote. Move your saved staging data (Gemini key, ideas, Test lab marks, settings, run log pass) there first.')
  );
  const row = el('div', { class: 'stg-move-row' });
  const go = el('button', { type: 'button', id: 'stgMoveGo' }, '📦 Move my staging data');
  const code = el('button', { type: 'button', id: 'stgMoveCode' }, '📋 Copy move code');
  const open = el('a', { href: NEW_ORIGIN + '/', target: '_blank', rel: 'noopener' }, 'Open the new address');
  row.append(go, code, open);
  box.append(row, say);

  let tab = null, timer = 0;
  window.addEventListener('message', (e) => {
    if (e.origin !== NEW_ORIGIN || !tab || e.source !== tab || !e.data || typeof e.data !== 'object') return;
    if (e.data.type === 'stg-move-ready') tab.postMessage({ type: 'stg-move', items: pack(rawEntries()) }, NEW_ORIGIN);
    if (e.data.type === 'stg-move-done') {
      clearTimeout(timer);
      say.textContent = '✓ Moved ' + (Number(e.data.n) || 0) + ' saved items. Use staging.jumblepal.com from now on (add it to your home screen again if this one is there).';
    }
  });
  go.addEventListener('click', () => {
    say.textContent = 'Opening staging.jumblepal.com...';
    tab = window.open(NEW_ORIGIN + '/#movein', 'stgmove');
    clearTimeout(timer);
    if (!tab) { say.textContent = 'The browser blocked the new tab. Use 📋 Copy move code instead.'; return; }
    timer = setTimeout(() => { say.textContent = 'The new address didn\'t answer. Use 📋 Copy move code and paste it at staging.jumblepal.com/#movein.'; }, 20000);
  });
  code.addEventListener('click', async () => {
    const text = toCode(pack(rawEntries()));
    let ok = false;
    try { await Promise.race([navigator.clipboard.writeText(text), new Promise((_, no) => setTimeout(no, 1500))]); ok = true; } catch (e) {}
    say.textContent = ok
      ? '✓ Copied. It holds your Gemini key and run log pass: paste it only at staging.jumblepal.com/#movein, then clear your clipboard.'
      : 'The browser wouldn\'t copy. Select the code below and copy it by hand.';
    if (!ok) { const t = el('textarea', { readonly: '', rows: '3', id: 'stgMoveText', 'aria-label': 'Move code' }); t.value = text; box.append(t); t.select(); }
  });
}

function newCopy(box, say) {
  const opener = window.opener;
  box.append(
    el('strong', {}, 'Move your staging data here'),
    el('span', {}, (opener ? 'Waiting for the old copy... Or paste' : 'Paste') + ' the move code from jumblepal.com/staging/ (📋 Copy move code).')
  );
  const t = el('textarea', { rows: '3', id: 'stgMoveIn', 'aria-label': 'Move code', placeholder: 'JPMOVE1 ...' });
  const go = el('button', { type: 'button', id: 'stgMoveInGo' }, '📥 Move it in');
  const fresh = el('button', { type: 'button', id: 'stgMoveFresh' }, 'Start fresh here');
  const row = el('div', { class: 'stg-move-row' });
  row.append(go, fresh);
  box.append(t, row, say);
  fresh.addEventListener('click', () => {
    try { localStorage.setItem(SEEN, '1'); } catch (e) {}
    box.remove();
    if (location.hash === '#movein') history.replaceState(null, '', location.pathname);
  });
  const done = (items) => {
    const n = save(items);
    try { localStorage.setItem(SEEN, '1'); } catch (e) {}
    say.textContent = '✓ Moved in ' + n + ' saved items. Reloading...';
    setTimeout(() => { location.replace(location.pathname); }, 1200);
    return n;
  };
  go.addEventListener('click', () => {
    const items = fromCode(t.value);
    if (!items) { say.textContent = 'That isn\'t a move code. Copy it again on the old copy.'; return; }
    t.value = '';
    done(items);
  });
  if (!opener) return;
  window.addEventListener('message', (e) => {
    if (!OLD_ORIGINS.includes(e.origin) || e.source !== opener) return;
    const items = unpack(e.data);
    if (!items) return;
    const n = done(items);
    try { opener.postMessage({ type: 'stg-move-done', n }, e.origin); } catch (err) {}
  });
  /* The ready note carries nothing, and goes to each old address by name. */
  for (const o of OLD_ORIGINS) { try { opener.postMessage({ type: 'stg-move-ready' }, o); } catch (e) {} }
}

/* main.js calls this on the staging build only. origin is passed in so tests can pick a side. */
export function showMove(origin = location.origin) {
  const which = side(origin);
  if (!which) return;
  /* The new address offers the box on #movein, and on its first visits until data is moved in or
     Start fresh is tapped: an iPhone home-screen app can't be sent to #movein. */
  if (which === 'new' && location.hash !== '#movein') { try { if (localStorage.getItem(SEEN)) return; } catch (e) { return; } }
  const box = el('div', { class: 'stg-move', id: 'stgMove', role: 'region', 'aria-label': 'Staging address move' });
  const say = el('p', { class: 'stg-move-say', id: 'stgMoveSay', 'aria-live': 'polite' });
  if (which === 'old') oldCopy(box, say); else newCopy(box, say);
  const badge = document.getElementById('stgBadge');
  if (badge) badge.after(box); else document.body.prepend(box);
}
