/* Fingerprints (Build 4): what Gemini Embedding sent back for each saved text, so it's only asked once per
   edit. Your saved context pieces' fingerprints are kept in this browser (stp-ctxprint) only while Save in
   this browser is on, and go when a piece is edited or deleted. Everything else lives in this tab only. */
import { packVec, unpackVec, pieceTexts } from './referee.js';

const KEY = 'stp-ctxprint';
let model = '', mem = new Map(), loaded = false;

/* Two 32-bit hashes, so a saved fingerprint never carries the words themselves. */
function id(t) {
  let a = 0x811c9dc5, b = 0x1b873593;
  for (let i = 0; i < t.length; i++) { const c = t.charCodeAt(i); a = Math.imul(a ^ c, 0x01000193); b = Math.imul(b ^ c, 0x85ebca6b); b ^= b >>> 13; }
  return (a >>> 0).toString(36) + (b >>> 0).toString(36);
}
function load() {
  if (loaded) return;
  loaded = true;
  try { const v = JSON.parse(localStorage.getItem(KEY) || 'null'); if (v && v.m && v.v) { model = v.m; mem = new Map(Object.entries(v.v)); } } catch (e) {}
}
export const prints = {
  /* A different Embedding model makes different fingerprints, so the old ones go. */
  use(m) { load(); if (model !== m) { model = m; mem = new Map(); } },
  has(t) { load(); return mem.has(id(t)); },
  get(t) { load(); const s = mem.get(id(t)); return s ? unpackVec(s) : null; },
  add(t, values) { load(); if (values && values.length) mem.set(id(t), packVec(values)); },
  /* Saves the ones for these pieces and drops the rest from the browser. keep false: nothing stays saved. */
  save(pieces, keep) {
    load();
    try {
      if (!keep) { localStorage.removeItem(KEY); return; }
      const v = {};
      pieces.forEach((p) => pieceTexts(p).forEach((t) => { const k = id(t), s = mem.get(k); if (s) v[k] = s; }));
      if (Object.keys(v).length) localStorage.setItem(KEY, JSON.stringify({ m: model, v })); else localStorage.removeItem(KEY);
    } catch (e) {}
  }
};
