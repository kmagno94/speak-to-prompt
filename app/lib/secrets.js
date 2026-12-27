/* Secret spotter (AGT-158, slice 1): find things that should never go to an AI.
   All on the phone, nothing is saved or sent. When unsure it stays quiet. */

const SHAPES = [
  { kind: 'key', re: /AIza[0-9A-Za-z_-]{35}/g },                               // Google, Gemini
  { kind: 'key', re: /\bAQ\.(?=[0-9A-Za-z_-]*\d)[0-9A-Za-z_-]{30,}/g },          // Google, Gemini: how new keys look since 2026
  { kind: 'key', re: /\bsk-(?=[A-Za-z0-9_-]*\d)[A-Za-z0-9_-]{20,}/g },         // OpenAI, Anthropic
  { kind: 'key', re: /\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{22,})/g },
  { kind: 'key', re: /\bAKIA[0-9A-Z]{16}\b/g },                                // AWS
  { kind: 'ssn', re: /(?<![\d-])(?!000|666|9)\d{3}-(?!00)\d{2}-(?!0000)\d{4}(?![\d-])/g },
  { kind: 'card', re: /(?<![\d-])[2-6]\d(?:[ -]?\d){11,17}(?![\d-])/g, ok: (m) => luhn(m) },
];

/* "password: x", "pin is 4821". The word after it has to look like a secret. */
const NAMED = /\b(password|passcode|passwd|pwd|pw|pin(?: (?:number|code))?)([ \t]*[:=][ \t]*|[ \t]+is[ \t]+)(["'“]?)([^\s"'”]+)/gid;

export function luhn(text) {
  const d = text.replace(/\D/g, '');
  if (d.length < 13 || d.length > 19 || /^(\d)\1+$/.test(d)) return false;
  let sum = 0;
  for (let i = 0; i < d.length; i++) {
    let n = +d[d.length - 1 - i];
    if (i % 2) { n *= 2; if (n > 9) n -= 9; }
    sum += n;
  }
  return sum % 10 === 0;
}

function secretValue(word, sep, value, endsLine) {
  if (/^https?:/i.test(value)) return false;
  if (/^pin/i.test(word)) return /^\d{4,8}$/.test(value);
  if (value.length < 4) return false;
  /* A digit, or a symbol in the middle or at the start: Tiger!2291, hunter2, p@ssword. */
  if (/\d/.test(value) || /[!@#$%^&*+=~](?=.)/.test(value)) return true;
  /* A plain word counts only after : or = with nothing else on the line. */
  return /[:=]/.test(sep) && endsLine && !/^(?:none|unknown|reset|forgot|forgotten|wrong|blank|empty|required|hidden)$/i.test(value);
}

/* [{ kind: 'password' | 'key' | 'card' | 'ssn', start, end }], in order, never overlapping. */
export function findSecrets(text) {
  const found = [];
  for (const { kind, re, ok } of SHAPES) {
    for (const m of text.matchAll(re)) if (!ok || ok(m[0])) found.push({ kind, start: m.index, end: m.index + m[0].length });
  }
  for (const m of text.matchAll(NAMED)) {
    const [start, rawEnd] = m.indices[4];
    const value = m[4].replace(/[.,;:!?)\]]+$/, '');
    const endsLine = /^["'”]?[.!]?[ \t]*(?:\n|$)/.test(text.slice(rawEnd));
    if (!m[4].startsWith('[removed]') && secretValue(m[1], m[2], value, endsLine)) found.push({ kind: 'password', start, end: start + value.length });
  }
  found.sort((a, b) => a.start - b.start || b.end - a.end);
  const out = [];
  for (const f of found) {
    const last = out[out.length - 1];
    if (last && f.start < last.end) last.end = Math.max(last.end, f.end);
    else out.push(f);
  }
  return out;
}

export function blankOut(text, found = findSecrets(text)) {
  let out = '', at = 0;
  for (const f of found) { out += text.slice(at, f.start) + '[removed]'; at = f.end; }
  return out + text.slice(at);
}

const NAMES = { password: 'a password', key: 'an API key', card: 'a card number', ssn: 'a Social Security number' };

/* "a password and a card number" (never the secret itself). */
export function secretNames(found) {
  const names = [...new Set(found.map((f) => NAMES[f.kind]))];
  return names.length < 3 ? names.join(' and ') : names.slice(0, -1).join(', ') + ', and ' + names[names.length - 1];
}
