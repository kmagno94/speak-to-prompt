/* Move to another device (v2.1.118, Kevin 12/6: "take it to another device on the fly").
   Carries your context pieces, ideas and settings from one browser to another. Never the
   Gemini key (paste it again on the new device) and never the run log pass.

   Main way, the QR code (no server can read it):
   1. The new device makes a random drop id and a random lock key, and shows them as a QR code
      for a JumblePal link: <this address>/#sendto=<id>.<key>. The part after # is never sent
      to any server by the browser.
   2. The phone scans it (in the app, or with the Camera app), you tap Send, and it locks your
      stuff with that key (AES-GCM, in the browser) and drops the locked copy at the Worker
      (POST /move). The Worker holds locked bytes it can't read, hands them out once, and
      deletes anything not picked up in 10 minutes.
   3. The new device picks it up, unlocks it, asks before replacing anything, and reloads.

   Backup way, the move code (nothing sent anywhere): Copy move code makes a code locked with a
   6-digit PIN the sending device shows. Paste it on the other device and type the PIN. The code
   stops working after 15 minutes. A 6-digit PIN is a speed bump, not a vault, so the code never
   holds the key and should be pasted, not posted.

   One QR for both a brand new device and one that already has its own stuff (Kevin 12/6): the new
   device looks at what it has. Nothing saved: it brings everything in. Its own stuff too: it offers
   Merge (keep both, the main choice) or Replace (merge() below).

   Plain JS (WebCrypto), so Node runs the tests too. MoveDevice.svelte draws it.

   🗂️ Pal's Pocket (#121, 12/16) rides along too (stp-pocket): thoughts and kept prompts, rebuilt in its
   saved shape on arrival (pocket.js tidyPocket), merged with Merge, mirrored with Replace. Never the key.
   So do the last 3 prompts (stp-last3, slice 9): Merge keeps the newest 3 of both.
   💾 Save points (AGT-125, stp-savepoints) come along with their times, so none of them starts its 30 days over. The version
   before, for Undo, stays behind. Merge keeps every one; the same one on both sides keeps its newest words. */
import { AI_NAMES } from './ais.js';
import { tidyPoints, mergePoints } from './savepoints.js';
import { tidyPocket, mergePocket, tidyLast, mergeLast, count as pocketCount } from './pocket.js';

/* What comes along. Your stuff only: no key, no run log pass, nothing about this one browser
   (the mic's quirks, learned model limits) and no half-typed drafts. */
export const CARRY_KEYS = [
  'stp-context', 'stp-context-keep', 'stp-core', 'stp-writer', 'stp-memory',
  'stp-ideas', 'stp-ideas-on', 'stp-ideas-name',
  'stp-mode', 'stp-cook-style', 'stp-hear-rate', 'stp-simple-keep', 'stp-walk-keep', 'stp-play-keep', 'stp-play-ai', 'stp-walk-ais', 'stp-myshortcuts', 'stp-mine',
  'stp-started', 'stp-firsttime-got', 'stp-firsttime-auto', 'stp-pro', 'stp-runs', 'stp-first', 'stp-tip',
  'stp-pocket', 'stp-last3', 'stp-savepoints'
];
/* Staging also brings its dev tools switch and Test lab marks along (still never the run log pass). */
export const DEV_CARRY_KEYS = ['stp-dev', 'stp-testlab'];
export const NEVER = ['stp-gemini-key', 'stp-run-pass', 'stp-key-fp', 'stp-studio-fp'];

export const MAX_CHARS = 2000000;     // all values together, before locking (compressed, the Worker takes up to about 90 KB locked)
export const CODE_MS = 15 * 60000;    // a move code works for 15 minutes
export const DROP_MS = 10 * 60000;    // the Worker keeps a drop for 10 minutes
const CODE_HEAD = 'JPMOVE2 ';
const PBKDF2_ROUNDS = 310000;
const TYPE = 'jp-carry';

const allowed = (staging) => (staging ? CARRY_KEYS.concat(DEV_CARRY_KEYS) : CARRY_KEYS);

/* The saved items worth carrying, read with getItem (channel.js has already put staging's prefix on). */
export function collect(getItem, staging = false) {
  const items = {};
  for (const k of allowed(staging)) {
    let v = null;
    try { v = getItem(k); } catch (e) {}
    if (typeof v === 'string') items[k] = k === 'stp-savepoints' ? tidy(k, v) || '[]' : v;
  }
  return items;
}

/* What arrived: only known names, strings, within limits, or null. Anything else is dropped,
   so a crafted drop can never write the key, the run log pass or anything the app didn't send. */
export function accept(items, staging = false) {
  if (!items || typeof items !== 'object' || Array.isArray(items)) return null;
  const ok = allowed(staging), out = {};
  let size = 0;
  for (const k of Object.keys(items)) {
    if (!ok.includes(k)) continue;
    const v = items[k];
    if (typeof v !== 'string') return null;
    size += v.length;
    if (size > MAX_CHARS) return null;
    const fixed = tidy(k, v);
    if (fixed !== null) out[k] = fixed;
  }
  return out;
}

/* Every arriving item is rebuilt in the exact shape the app saves (v2.1.118 safety pass): a crafted
   or broken drop can't leave JumblePal stuck on the new device. Anything off-shape is dropped. */
const str = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');
const parse = (v) => { try { return JSON.parse(v); } catch (e) { return undefined; } };
const isObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
const SHORT = /^[\w.:-]{1,40}$/;
const IDEA_STRINGS = ['kind', 'area', 'where', 'topic', 'topicLabel', 'soon', 'status', 'date', 'version', 'at', 'sentAt', 'from'];
export function tidy(k, v) {
  if (['stp-started', 'stp-firsttime-got', 'stp-firsttime-auto', 'stp-pro', 'stp-ideas-on', 'stp-context-keep', 'stp-simple-keep', 'stp-walk-keep', 'stp-play-keep', 'stp-dev', 'stp-mine', 'stp-myshortcuts'].includes(k)) return v === '1' ? '1' : null;
  if (k === 'stp-play-ai') return v === '1' || v === '0' ? v : null;   /* off is a pick too */
  if (k === 'stp-runs') return /^\d{1,6}$/.test(v) ? v : null;
  if (k === 'stp-cook-style') return v === 'pot' || v === 'show' ? v : null;
  if (k === 'stp-hear-rate') return /^\d(\.\d{1,2})?$/.test(v) ? v : null;
  if (['stp-mode', 'stp-writer', 'stp-first'].includes(k)) return SHORT.test(v) ? v : null;
  if (k === 'stp-walk-ais') return v && v.split(',').every((n) => AI_NAMES.includes(n)) ? v : null;
  if (k === 'stp-ideas-name') return v.slice(0, 30);
  const x = parse(v);
  if (k === 'stp-context') {
    if (!Array.isArray(x)) return null;
    const list = x.filter(isObj).slice(0, 200).map((c) => ({ id: str(c.id, 40) || 'm' + Math.random().toString(36).slice(2, 8), title: str(c.title, 60), text: str(c.text, 6000), ...(c.src === 'grab' || c.src === 'typed' ? { src: c.src } : {}), ...(c.src === 'grab' && c.via === 'fresh' ? { via: 'fresh' } : {}), ...(Number(c.at) > 0 && Number(c.at) < 4e12 ? { at: Math.floor(Number(c.at)) } : {}) }));
    return JSON.stringify(list);
  }
  if (k === 'stp-ideas') {
    if (!Array.isArray(x)) return null;
    const list = x.filter((i) => isObj(i) && typeof i.id === 'string' && typeof i.text === 'string').slice(0, 500).map((i) => {
      const o = { id: i.id.slice(0, 40), text: i.text.slice(0, 1000) };
      for (const f of IDEA_STRINGS) if (typeof i[f] === 'string') o[f] = i[f].slice(0, 80);
      if (typeof i.keepOpen === 'boolean') o.keepOpen = i.keepOpen;
      const c = isObj(i.context) ? i.context : {};
      o.context = { trail: (Array.isArray(c.trail) ? c.trail : []).filter((t) => typeof t === 'string').slice(0, 5).map((t) => t.slice(0, 40)),
        signals: (Array.isArray(c.signals) ? c.signals : []).filter(isObj).slice(0, 20).map((g) => ({ s: str(g.s, 40), area: str(g.area, 40) })) };
      return o;
    });
    return JSON.stringify(list);
  }
  if (k === 'stp-memory') {
    if (!isObj(x)) return null;
    const facts = (Array.isArray(x.facts) ? x.facts : []).filter((f) => isObj(f) && typeof f.t === 'string' && f.t.trim()).slice(0, 100)
      .map((f) => ({ t: f.t.slice(0, 500), at: typeof f.at === 'number' && isFinite(f.at) ? f.at : 0, ...(f.never === true ? { never: true } : {}) }));
    return JSON.stringify({ on: x.on === true, facts });
  }
  if (k === 'stp-core') {
    if (!isObj(x)) return null;
    const list = (l) => (Array.isArray(l) ? l : []).filter((n) => typeof n === 'string' && n.trim()).slice(0, 100).map((n) => n.slice(0, 500));
    /* A core from before Build 2 (an older copy of the app sent it): kept in its old shape, and core.svelte.js moves it over. */
    if (['user', 'soul', 'role', 'identity'].some((f) => typeof x[f] === 'string' && x[f].trim())) {
      const never = list(x.never);
      return JSON.stringify({ user: str(x.user, 20000), soul: str(x.soul, 20000), role: str(x.role, 200), identity: str(x.identity, 20000), on: x.on !== false, ...(never.length ? { never } : {}) });
    }
    const old = (Array.isArray(x.old) ? x.old : []).filter((o) => isObj(o) && typeof o.t === 'string' && o.t.trim()).slice(0, 200).map((o) => ({ t: o.t.slice(0, 2000), ...(o.never === true ? { never: true } : {}) }));
    return JSON.stringify({ picks: list(x.picks), own: list(x.own), on: x.on !== false, ...(old.length ? { old } : {}) });
  }
  if (k === 'stp-tip' || k === 'stp-testlab') return isObj(x) ? JSON.stringify(x) : null;
  if (k === 'stp-pocket') { const pk = tidyPocket(x); return pk ? JSON.stringify(pk) : null; }
  if (k === 'stp-last3') { const l = tidyLast(x); return l ? JSON.stringify(l) : null; }
  if (k === 'stp-savepoints') return Array.isArray(x) ? JSON.stringify(tidyPoints(x, true)) : null;
  return null;
}
const lastCount = (v) => tidyLast(json(v, null))?.prompts.length || 0;

/* Plain words for the confirm step: "your context, ideas and settings". */
export function summary(items) {
  const has = (k) => typeof items[k] === 'string' && items[k] !== '' && items[k] !== '[]' && items[k] !== '{}';
  const parts = [];
  if (has('stp-context') || has('stp-core')) parts.push('your context');
  if (has('stp-savepoints')) parts.push('your save points');
  if (has('stp-memory')) parts.push('what Tailored to you remembers');
  if (has('stp-ideas')) parts.push('your ideas');
  if (typeof items['stp-pocket'] === 'string' && pocketCount(tidyPocket(json(items['stp-pocket'], null))) > 0) parts.push("what's in your Pocket");
  if (lastCount(items['stp-last3'])) parts.push('your last 3 prompts');
  parts.push('your settings');
  return parts.length > 1 ? parts.slice(0, -1).join(', ') + ' and ' + parts[parts.length - 1] : parts[0];
}

/* ---- bytes ---- */
const C = () => globalThis.crypto;
export function b64u(bytes) {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export function unb64u(s) {
  const t = String(s).replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(t + '='.repeat((4 - (t.length % 4)) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}
const rand = (n) => C().getRandomValues(new Uint8Array(n));
const cat = (...parts) => { const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let i = 0; for (const p of parts) { out.set(p, i); i += p.length; } return out; };

/* Smaller QR drops and codes: deflate where the browser has it. First byte says which. */
async function squeeze(bytes) {
  if (typeof CompressionStream === 'undefined') return cat(new Uint8Array([0]), bytes);
  const out = new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer());
  return cat(new Uint8Array([1]), out);
}
async function unsqueeze(bytes) {
  if (bytes[0] === 0) return bytes.subarray(1);
  if (bytes[0] !== 1 || typeof DecompressionStream === 'undefined') throw new Error('format');
  return new Uint8Array(await new Response(new Blob([bytes.subarray(1)]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
}

async function lock(items, key, at) {
  const plain = await squeeze(new TextEncoder().encode(JSON.stringify({ type: TYPE, v: 1, at, items })));
  const iv = rand(12);
  const ct = new Uint8Array(await C().subtle.encrypt({ name: 'AES-GCM', iv }, key, plain));
  return cat(iv, ct);
}
async function unlock(bytes, key) {
  const plain = new Uint8Array(await C().subtle.decrypt({ name: 'AES-GCM', iv: bytes.subarray(0, 12) }, key, bytes.subarray(12)));
  const msg = JSON.parse(new TextDecoder().decode(await unsqueeze(plain)));
  if (!msg || msg.type !== TYPE || msg.v !== 1 || typeof msg.at !== 'number') throw new Error('format');
  return msg;
}
const rawKey = (bytes) => C().subtle.importKey('raw', bytes, 'AES-GCM', false, ['encrypt', 'decrypt']);

/* ---- the QR way ---- */
/* A fresh drop: 16 random bytes for the id, 32 for the lock key. */
export function newDrop() { return { id: b64u(rand(16)), key: b64u(rand(32)) }; }
export const ID_RE = /^[A-Za-z0-9_-]{22}$/;
export const KEY_RE = /^[A-Za-z0-9_-]{43}$/;
export function linkFor(origin, path, drop) { return origin + path + '#sendto=' + drop.id + '.' + drop.key; }
/* A scanned QR or an opened link: the drop, or null. Only JumblePal-shaped links. */
export function dropFrom(text) {
  const m = String(text || '').match(/#sendto=([A-Za-z0-9_-]{22})\.([A-Za-z0-9_-]{43})$/);
  return m ? { id: m[1], key: m[2] } : null;
}
export async function sealDrop(items, drop, now = Date.now()) { return b64u(await lock(items, await rawKey(unb64u(drop.key)), now)); }
/* null when it won't open (wrong key, changed bytes, too old, not ours). */
export async function openDrop(blob, drop, staging = false, now = Date.now()) {
  try {
    const msg = await unlock(unb64u(blob), await rawKey(unb64u(drop.key)));
    if (now - msg.at > DROP_MS + 60000) return null;
    return accept(msg.items, staging);
  } catch (e) { return null; }
}

/* ---- the move code way ---- */
export function newPin() {
  const n = C().getRandomValues(new Uint32Array(1))[0] % 1000000;
  return String(n).padStart(6, '0');
}
async function pinKey(pin, salt) {
  const base = await C().subtle.importKey('raw', new TextEncoder().encode(String(pin)), 'PBKDF2', false, ['deriveKey']);
  return C().subtle.deriveKey({ name: 'PBKDF2', salt, iterations: PBKDF2_ROUNDS, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
export async function toCode(items, pin, now = Date.now()) {
  const salt = rand(16);
  return CODE_HEAD + b64u(cat(salt, await lock(items, await pinKey(pin, salt), now)));
}
export const looksLikeCode = (text) => String(text || '').trim().startsWith(CODE_HEAD);
/* { items } when it opens, { error: 'pin' | 'old' | 'code' } when it doesn't. */
export async function fromCode(text, pin, staging = false, now = Date.now()) {
  const t = String(text || '').trim().replace(/\s+/g, '');
  if (!t.startsWith(CODE_HEAD.trim()) || t.length > MAX_CHARS * 2) return { error: 'code' };
  if (!/^\d{6}$/.test(String(pin || ''))) return { error: 'pin' };
  let bytes;
  try { bytes = unb64u(t.slice(CODE_HEAD.trim().length)); } catch (e) { return { error: 'code' }; }
  if (bytes.length < 16 + 12 + 17) return { error: 'code' };
  let msg;
  try { msg = await unlock(bytes.subarray(16), await pinKey(pin, bytes.subarray(0, 16))); } catch (e) { return { error: 'pin' }; }
  if (now - msg.at > CODE_MS) return { error: 'old' };
  const items = accept(msg.items, staging);
  return items ? { items } : { error: 'code' };
}

/* Put it in: replaces each carried item. Your stuff (context, Tailored to you, ideas) is cleared
   when the other device has none, so the new device matches; settings it doesn't send stay as
   they are. Never touches anything outside the list (the key stays). */
export const MIRROR_KEYS = ['stp-context', 'stp-context-keep', 'stp-core', 'stp-memory', 'stp-ideas', 'stp-pocket', 'stp-last3', 'stp-savepoints'];
export function putIn(items, setItem, removeItem, staging = false) {
  let n = 0;
  for (const k of allowed(staging)) {
    if (typeof items[k] === 'string') { setItem(k, items[k]); n++; }
    else if (MIRROR_KEYS.includes(k)) removeItem(k);
  }
  return n;
}

/* ---- merge: keep both ---- */
const FLAG_KEYS = ['stp-started', 'stp-firsttime-got', 'stp-pro', 'stp-ideas-on', 'stp-context-keep', 'stp-simple-keep', 'stp-walk-keep', 'stp-play-keep', 'stp-dev'];
const json = (v, fallback) => { try { const x = JSON.parse(v); return x == null ? fallback : x; } catch (e) { return fallback; } };
const same = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();

/* Does this device have anything of its own worth keeping? */
export function hasStuff(items) {
  return MIRROR_KEYS.some((k) => { const v = items[k]; if (typeof v !== 'string' || !v) return false; const x = json(v, null); if (k === 'stp-pocket') return pocketCount(tidyPocket(x)) > 0; if (k === 'stp-last3') return lastCount(v) > 0; return Array.isArray(x) ? x.length > 0 : x && typeof x === 'object' ? (Array.isArray(x.facts) ? x.facts.length > 0 || !!x.on : Object.keys(x).length > 0) : !!x; });
}

/* Both devices' stuff, kept together:
   - context pieces and ideas: everything from both; the same piece once; two different pieces that
     happen to share an id are both kept
   - Tailored to you: every remembered fact once, on if it was on either side
   - your core, and settings like mode and writer: this device's own choice, else the other's
   - "already seen" flags: seen on either side counts; prompts built: the higher count */
export function merge(local, incoming) {
  const out = { ...incoming, ...local };
  const arr = (v) => { const x = json(v, []); return Array.isArray(x) ? x.filter((i) => i && typeof i === 'object') : []; };
  if (local['stp-context'] || incoming['stp-context']) {
    const mine = arr(local['stp-context']), list = mine.slice();
    for (const c of arr(incoming['stp-context'])) {
      if (list.some((m) => same(m.title, c.title) && same(m.text, c.text))) continue;
      list.push(list.some((m) => m.id === c.id) ? { ...c, id: String(c.id) + 'm' + list.length } : c);
    }
    out['stp-context'] = JSON.stringify(list);
  }
  if (local['stp-ideas'] || incoming['stp-ideas']) {
    const list = arr(local['stp-ideas']);
    for (const i of arr(incoming['stp-ideas'])) if (!list.some((m) => m.id === i.id)) list.push(i);
    out['stp-ideas'] = JSON.stringify(list);
  }
  if (local['stp-memory'] || incoming['stp-memory']) {
    const a = json(local['stp-memory'], {}), b = json(incoming['stp-memory'], {});
    const facts = (Array.isArray(a.facts) ? a.facts : []).filter((f) => f && f.t);
    for (const f of Array.isArray(b.facts) ? b.facts : []) {
      if (!f || !f.t) continue;
      const mine = facts.find((m) => same(m.t, f.t));
      if (!mine) facts.push(f); else if (f.never) mine.never = true;   /* Never use this one on either side counts */
    }
    facts.sort((x, y) => (x.at || 0) - (y.at || 0));
    out['stp-memory'] = JSON.stringify({ on: !!(a.on || b.on), facts });
  }
  if (local['stp-pocket'] || incoming['stp-pocket']) out['stp-pocket'] = JSON.stringify(mergePocket(json(local['stp-pocket'], null), json(incoming['stp-pocket'], null)));
  if (local['stp-last3'] || incoming['stp-last3']) out['stp-last3'] = JSON.stringify(mergeLast(json(local['stp-last3'], null), json(incoming['stp-last3'], null)));
  if (local['stp-savepoints'] || incoming['stp-savepoints']) out['stp-savepoints'] = JSON.stringify(mergePoints(json(local['stp-savepoints'], []), json(incoming['stp-savepoints'], [])));
  for (const k of FLAG_KEYS) if (local[k] === '1' || incoming[k] === '1') out[k] = '1';
  const runs = Math.max(parseInt(local['stp-runs'], 10) || 0, parseInt(incoming['stp-runs'], 10) || 0);
  if (runs) out['stp-runs'] = String(runs);
  return out;
}
