/* Reading aloud with the phone's own voice (speechSynthesis), shared by Hear it and X-ray's part
   play buttons (Crumple Pal rebrand, Build 2 Part F). Free, on the device; nothing is sent or saved.
   The iPhone rules from AGT-16 / v2.1.34 live here now, unchanged:
   - only cancel when something is actually playing (a cancel right before a speak makes iOS drop it)
   - resume first, set the language (and an on-device English voice when the phone lists one)
   - keep every piece referenced, speak the first piece inside the tap, each next one on the last one's end
   - if nothing starts within a few seconds, give up and say so.
   New: word tracking for the karaoke follow-along. Each piece reports where it is in the text through
   the speech "boundary" events; where a phone sends none, the sentence still follows piece by piece. */
import { hear } from './hear.svelte.js';

export const canSpeak = typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance === 'function';

/* The text as one line (runs of spaces and line breaks become one space), with a map back to the
   original text, so the karaoke can follow along in the prompt as it is laid out. */
export function flatten(text) {
  const src = String(text || '');
  let flat = '', map = [], gap = false;
  for (let i = 0; i < src.length; i++) {
    if (/\s/.test(src[i])) { gap = flat.length > 0; continue; }
    if (gap) { flat += ' '; map.push(i); gap = false; }
    flat += src[i]; map.push(i);
  }
  return { src, flat, map };
}

/* Short pieces, one after another: some browsers cut a long utterance off partway. Each piece knows
   where it starts in the flat text. */
export function pieces(flat) {
  const out = [];
  let at = 0;
  for (const part of flat.split(/(?<=[.!?:])\s+/)) {
    const t = part.trim();
    if (!t) { at += part.length + 1; continue; }
    const start = flat.indexOf(t, at);
    at = start + t.length;
    const last = out[out.length - 1];
    if (last && (last.t + ' ' + t).length <= 220) last.t += ' ' + t;
    else out.push({ t, start });
  }
  return out;
}

/* Sentences in the flat text, for the soft tint on the one being read. */
export function sentences(flat) {
  const out = [], re = /[^.!?:]+(?:[.!?:]+|$)/g;
  let m;
  while ((m = re.exec(flat))) { const s = m.index + (m[0].length - m[0].trimStart().length); const e = m.index + m[0].trimEnd().length; if (e > s) out.push([s, e]); }
  return out;
}

export function busyNow() {
  try { return !!(speechSynthesis.speaking || speechSynthesis.pending); } catch (e) { return false; }
}

function voice() {
  try {
    const all = typeof speechSynthesis.getVoices === 'function' ? speechSynthesis.getVoices() || [] : [];
    const want = (navigator.language || 'en-US').toLowerCase();
    return all.find((v) => v.lang && v.lang.toLowerCase() === want && v.localService)
      || all.find((v) => v.lang && /^en/i.test(v.lang) && v.localService) || null;
  } catch (e) { return null; }
}

export function warmVoices() { try { if (canSpeak && typeof speechSynthesis.getVoices === 'function') speechSynthesis.getVoices(); } catch (e) {} }

let current = null;

/* Read text aloud. Callbacks: onAt(flatIndex) as it moves, onEnd(), onStuck() when it never started,
   onError(). Returns a controller: stop(), pause(), resume(), rate(r), and paused. One at a time: a new
   read stops the one before (Hear it and an X-ray part never talk over each other). */
export function speak(text, { onAt, onEnd, onStuck, onError, startMs = 3000 } = {}) {
  const { flat } = flatten(text);
  const list = pieces(flat);
  if (!canSpeak || !list.length) return null;
  if (current) current.stop();
  else if (busyNow()) { try { speechSynthesis.cancel(); } catch (e) {} }
  let live = true, started = false, startT = 0;
  const v = voice();
  const lang = (v && v.lang) || navigator.language || 'en-US';
  const held = list.map((p) => {
    const u = new SpeechSynthesisUtterance(p.t);
    u.rate = hear.rate; u.lang = lang;
    if (v) u.voice = v;
    return u;
  });
  const ctl = {
    paused: false,
    total: flat.length,
    stop() {
      if (!live) return;
      live = false; clearTimeout(startT);
      if (current === ctl) current = null;
      try { speechSynthesis.cancel(); } catch (e) {}
    },
    pause() { if (!live) return; ctl.paused = true; try { speechSynthesis.pause(); } catch (e) {} },
    resume() { if (!live) return; ctl.paused = false; try { speechSynthesis.resume(); } catch (e) {} },
    /* A new speed is used from the next piece on. */
    rate(r) { held.forEach((u) => { u.rate = r; }); }
  };
  held.forEach((u, i) => {
    u.onstart = () => { if (!live) return; started = true; clearTimeout(startT); onAt && onAt(list[i].start); };
    u.onboundary = (e) => { if (!live || (e && e.name && e.name !== 'word')) return; onAt && onAt(list[i].start + ((e && e.charIndex) || 0)); };
    u.onend = () => {
      if (!live) return;
      const next = held[i + 1];
      if (next) { try { speechSynthesis.speak(next); } catch (e) { ctl.stop(); onError && onError(); } }
      else { live = false; if (current === ctl) current = null; onEnd && onEnd(); }
    };
    u.onerror = (e) => {
      if (!live) return;
      /* An interrupt from our own Stop is not an error worth showing. */
      if (e && /interrupt|cancel/i.test(e.error || '')) return;
      live = false; if (current === ctl) current = null;
      started ? onError && onError() : onStuck && onStuck();
    };
  });
  current = ctl;
  try { if (typeof speechSynthesis.resume === 'function') speechSynthesis.resume(); } catch (e) {}
  /* The first piece is spoken inside the tap (iOS needs that); the rest follow on onend. */
  try { speechSynthesis.speak(held[0]); } catch (e) { live = false; current = null; onStuck && onStuck(); return null; }
  onAt && onAt(0);
  startT = setTimeout(() => {
    if (!live || started) return;
    /* Some browsers never fire onstart but are talking; only give up when nothing is playing. */
    if (busyNow() && speechSynthesis.speaking) return;
    live = false; if (current === ctl) current = null;
    try { if (busyNow()) speechSynthesis.cancel(); } catch (e) {}
    onStuck && onStuck();
  }, startMs);
  return ctl;
}

/* Stop whatever is reading (a new prompt, the page hiding, leaving). */
export function hush() { if (current) current.stop(); }

/* The text as words and gaps, each knowing where it sits in the flat text (for the karaoke spans). */
export function wordsOf(text) {
  const { src, flat, map } = flatten(text);
  const back = new Map(map.map((o, f) => [o, f]));
  const out = [], re = /\S+|\s+/g;
  let m;
  while ((m = re.exec(src))) {
    const w = /\S/.test(m[0]), k = w ? m.index : m.index + m[0].length;
    out.push({ s: m[0], word: w, f: back.has(k) ? back.get(k) - (w ? 0 : 1) : -1, len: m[0].length });
  }
  return { flat, parts: out };
}
