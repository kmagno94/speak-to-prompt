/* Grab context from a chat (AGT-69, spec locked 12/08). Instead of pasting a long chat into
   JumblePal, JumblePal hands over a fixed extraction prompt: you paste it into your existing AI
   chat, it writes one block between === JUMBLEPAL CONTEXT === and === END ===, and you paste that
   back. No Gemini calls, no tokens, the same for key and no-key users. Plain JS so the tests
   can use it too. */
import { findSecrets, blankOut, secretNames } from './secrets.js';
import { titleFrom } from './firstline.js';

export const START = '=== JUMBLEPAL CONTEXT ===';
export const END = '=== END ===';
export const LIMIT = 3800;
export const STALE_DAYS = 30;
const DAY = 86400000;

export const GOAL_FALLBACK = 'reusing it later';

const TEMPLATE = `Look back over our whole chat and pull out the context I'd need to pick this up somewhere else. It's for: {{GOAL}}.

Put it in ONE code block, in exactly this layout:

${START}
Title: (a short name for this, under 8 words)
Goal: (what I'm trying to do)
Who and what: (the people, places, projects, and things involved)
Decided: (each decision with its reason, one per line)
Facts to keep (exact): (names, numbers, dates, prices, versions, word for word)
Still open: (what isn't settled yet)
How I like answers: (the tone, length, and format I've asked for)
${END}

You can add up to 3 extra labeled lines that matter most for what it's for.
Rules: be as detailed as you can while keeping the whole block under 3,800 characters. Spend the space on facts, decisions, and reasons, not filler or repeats. Add nothing that wasn't in our chat. Replace any passwords, keys, or account numbers with [removed].`;

/* The goal goes in by plain string replace: no AI involved. */
export function grabPrompt(goal) {
  const g = String(goal || '').replace(/\s+/g, ' ').trim().replace(/[.!?]+$/, '').slice(0, 200) || GOAL_FALLBACK;
  return TEMPLATE.replace('{{GOAL}}', g);
}

/* Starting fresh (SPEC LOCKED 12/26): the second door, for when there's no chat to go back to. You paste this into a new
   Claude chat and it looks through its own memory and your past chats. Same layout and markers, so everything after the
   paste is shared. "Add nothing that wasn't in our chat" stays on the first prompt only. */
export const FRESH_FALLBACK = "the project I've worked on most recently";
export const FRESH_TEMPLATE = `This is a brand new chat, so there's nothing above to read. Look through your saved memory about me, and search my past chats if you can, for this project: {goal}.

If more than one project could match, list them and ask me which one before you write anything. If your memory is off, empty, or has nothing on this project, tell me that in one line and stop. Don't guess.

If you find it, put everything in one code block with exactly this layout:

${START}
Title:
Goal:
Who and what:
Decided (with the reason):
Facts to keep (exact):
Still open:
How I like answers:
${END}

You can add up to 3 extra labeled lines that matter most for this project.

Rules: be as detailed as you can while keeping the whole block under 3,800 characters. Spend the space on facts, decisions, and reasons, not filler or repeats. Add nothing that isn't in your memory or my past chats. If you have nothing for a label, write "not found". If two things disagree, use the newest and say so. Replace any passwords, keys, or account numbers with [removed].

After the block, tell me in one line what you couldn't find.`;
export function freshPrompt(goal) {
  const g = String(goal || '').replace(/\s+/g, ' ').trim().replace(/[.!?]+$/, '').slice(0, 200) || FRESH_FALLBACK;
  return FRESH_TEMPLATE.replace('{goal}', () => g);
}

export const TRIM_PROMPT = 'Shorten that block to under 3,800 characters, keep every name, number, and decision, and keep the same layout and markers.';
export const HANDOFF_HEAD = "Here's where we left off. Pick up from here.";

/* A marker line, forgiving about bold marks, extra spaces, and case. */
const START_RE = /^[ \t>*_`]*={2,}\s*JUMBLEPAL CONTEXT\s*={2,}[ \t*_`]*$/im;
const END_RE = /^[ \t>*_`]*={2,}\s*END\s*={2,}[ \t*_`]*$/im;

export const hasMarkers = (text) => START_RE.test(String(text || ''));

/* Code fence lines (```, ```text, ~~~) go, wherever they are. */
export const stripFences = (text) => String(text || '').replace(/\r\n?/g, '\n').split('\n').filter((l) => !/^\s*(```|~~~)/.test(l)).join('\n');

/* What came back from the chat: the text between the markers (or after the start marker if the
   end got cut off), or the whole paste when there are no markers. Chatter outside is dropped.
   { text, title, marked } */
export function parseGrab(paste) {
  const clean = stripFences(paste);
  let text = clean, marked = false;
  const s = clean.match(START_RE);
  if (s) {
    marked = true;
    const after = clean.slice(s.index + s[0].length);
    const e = after.match(END_RE);
    text = e ? after.slice(0, e.index) : after;
  }
  text = text.replace(/^\s*\n/, '').replace(/\s+$/, '').replace(/^[ \t]+(?=\S)/, '');
  return { text, title: titleFrom(text), marked };
}

/* The whole marked block inside a longer text (the main words box), with where it sits. */
export function findBlock(text) {
  const t = String(text || '');
  const s = t.match(START_RE);
  if (!s) return null;
  const rest = t.slice(s.index + s[0].length);
  const e = rest.match(END_RE);
  const end = e ? s.index + s[0].length + e.index + e[0].length : t.length;
  return { start: s.index, end, ...parseGrab(t.slice(s.index, end)) };
}

/* The same block, ready for a brand new chat. */
export const handoff = (text) => HANDOFF_HEAD + '\n\n' + START + '\n' + String(text || '').trim() + '\n' + END;

/* Length check: "1,234 / 3,800". */
export const n = (x) => Number(x).toLocaleString('en-US');
export const counter = (text) => n(String(text || '').length) + ' / ' + n(LIMIT);
export const tooLong = (text) => String(text || '').length > LIMIT;

/* Secret check before save or copy: the app's secret spotter, plus long random tokens (32+
   letters and digits mixed, no spaces) that don't match a known key shape. */
const TOKEN = /(?<![A-Za-z0-9_\-[])(?=[A-Za-z0-9_-]*\d)(?=[A-Za-z0-9_-]*[A-Za-z])[A-Za-z0-9_-]{32,}(?![A-Za-z0-9_-])/g;
export function grabSecrets(text) {
  const t = String(text || '');
  const found = findSecrets(t);
  for (const m of t.matchAll(TOKEN)) {
    const start = m.index, end = start + m[0].length;
    if (/^[a-z]+(?:[-_][a-z0-9]+)+$/i.test(m[0]) && !/[A-Za-z]\d|\d[A-Za-z]/.test(m[0])) continue;   // a-long-slug-2024, not random
    if (!found.some((f) => start < f.end && end > f.start)) found.push({ kind: 'key', start, end });
  }
  return found.sort((a, b) => a.start - b.start);
}
export const swapSecrets = (text) => blankOut(String(text || ''), grabSecrets(text));
export const secretWords = (found) => secretNames(found);

/* Stamps: every piece carries src ('grab' or 'typed') and at (when it was last saved). One made through Starting fresh
   also has via: 'fresh', so its 30+ day refresh offers that door again. */
const pad = (x) => String(x).padStart(2, '0');
export const mmdd = (at) => { const d = new Date(at); return pad(d.getMonth() + 1) + '/' + pad(d.getDate()); };
export const stampIcon = (piece) => (piece && piece.src === 'grab' ? '📥' : '✏️');
export const stale = (piece, now = Date.now()) => !!(piece && piece.at && now - piece.at > STALE_DAYS * DAY);
export const stampText = (piece, now = Date.now()) => (stale(piece, now) ? '🕰️ ' : '') + stampIcon(piece) + ' updated ' + mmdd(piece.at || now);
/* Pieces saved before stamps existed get one on first load (typed, today). */
export function stampAll(list, now = Date.now()) {
  let changed = false;
  const out = list.map((c) => {
    if (c && c.at && (c.src === 'grab' || c.src === 'typed')) return c;
    changed = true;
    return { ...c, src: c.src === 'grab' ? 'grab' : 'typed', at: Number(c.at) > 0 ? Number(c.at) : now };
  });
  return { list: out, changed };
}
