/* Group chat in (AGT-127, slice 1). Spots a pasted text thread and rewrites it into a clear ask:
   what's agreed, what's open, who said what, and the next message to send. Sender names can be
   swapped for Person A, B. All on the phone, plain JS, nothing sent or saved. */
export const CHAT_HEAD = 'The group chat:';
export const CHAT_ASK = "Help me with this group chat. What I want back: what everyone agreed on, what's still open, who said what, and the one next message I should send.";

/* "[10:42 PM] " / "[12/1/26, 9:14:02 PM] " (brackets) or "12/1/26, 9:14 PM - " (WhatsApp export) */
const STAMP = /^(?:\[[^\]\n]{0,28}\d{1,2}:\d{2}[^\]\n]{0,12}\]\s*|\d{1,4}[./-]\d{1,2}[./-]\d{1,4},?\s+\d{1,2}:\d{2}(?::\d{2})?\s*(?:[ap]\.?\s?m\.?)?\s*[-–]\s+)/i;
/* A sender who isn't in your contacts shows as a number. */
const PHONE = /^~?\s?\+\d[\d ()\u00a0\u2011.-]{6,20}$/;
const LINE = /^([^:\n]{1,32}):\s+(\S.*)$/;
/* Lines like "Monday: gym" or "Price: $40" are lists and forms, not people. */
const NOT_NAMES = new RegExp('^(?:(?:mon|tues|wednes|thurs|fri|satur|sun)day|day|week|step|option|plan|item|note|notes|name|date|time|place|where|when|who|what|why|how|price|cost|total|budget|qty|amount|size|color|subject|from|to|cc|re|q|a|question|answer|pro|pros|con|cons|goal|task|todo|to do|tip|example|input|output|error|warning|title|summary|breakfast|lunch|dinner|snack|ingredients|directions|address|phone|email|status|type|idea|problem|fix|part|chapter|section|ps|update)(?: ?\\d+| [a-z])?$', 'i');

/* The lines Guide me, Quick Find and Walk with Pal write ("Need: Food.", "Direction: East.") are your answers,
   not people talking (AGT-300). tests/thread.test.mjs reads every label in the app and fails if one is missing. */
const OUR_LINES = new RegExp('^(?:' + [
  'also|limits|devices|appointment|grade|how|craving|vibe|change|detail|tone|ideas|looking for|must have|for|who with|energy|setting|how soon|topic|length|level|need|highway|direction|next town|on the road|ideas for|by when|test date|go easy on',
  "what i (?:want|need)|what(?:'s going on| happened| it is|'s it about)|what it's (?:about|for)|what i'm (?:writing|planning)|what worries me|what matters most|what needs fixing|what sounds fun",
  "who (?:it's for|sent it|i'm calling|is going)|where i am|when it started|how many people|how far",
  'what it should do|what sets it off|building it on|my (?:goal|level|phone|computer|best reason)|the (?:letter|message)|class or topic|time i have|tried (?:so far|to cancel)|which account|after i clicked|thanking them for|kind of (?:trip|project|debt)'
].join('|') + ')$', 'i');

function speakerLine(raw) {
  const clean = raw.replace(/[‎‏﻿]/g, '').trim();
  const stamped = STAMP.test(clean);
  const rest = clean.replace(STAMP, '');
  const m = rest.match(LINE);
  if (!m) return { stamped, rest };
  const name = m[1].trim();
  const words = name.split(/\s+/);
  /* "Milk: 2" or "Rent: $900" is a list amount, not something a person said */
  if (!stamped && !/\p{L}/u.test(m[2])) return { stamped, rest };
  const ok = PHONE.test(name) || (words.length <= 3 && !NOT_NAMES.test(name) && (stamped || !OUR_LINES.test(name.replace(/’/g, "'"))) && !/\.$|[!?,;()"\/\\]/.test(name)
    /* without a timestamp, a name has to look like one: a capital or an emoji */
    && (stamped || /^[\p{Lu}\p{Lo}~\p{Extended_Pictographic}]/u.test(name)));
  return ok ? { stamped, rest, name, msg: m[2] } : { stamped, rest };
}

/* Splits the text into your own words and the chat. A line with no name inside the chat is the rest
   of the message above it; plain text after a blank line at the very end is yours. */
export function readChat(text) {
  const lines = String(text || '').replace(/\r\n?/g, '\n').split('\n');
  const read = lines.map(speakerLine);
  const hits = read.map((l, i) => (l.name ? i : -1)).filter((i) => i >= 0);
  const count = {};
  hits.forEach((i) => { count[read[i].name] = (count[read[i].name] || 0) + 1; });
  const speakers = Object.keys(count);
  if (hits.length < 4 || speakers.length < 2 || !speakers.some((s) => count[s] > 1)) return null;
  const first = hits[0];
  let end = hits[hits.length - 1] + 1;
  while (end < lines.length && !(lines[end - 1].trim() === '' && lines[end].trim() && !read[end].stamped)) end++;
  const chat = read.slice(first, end).map((l) => ({ name: l.name || null, msg: l.name ? l.msg : l.rest })).filter((l) => l.name || l.msg.trim());
  return {
    speakers, messages: hits.length, chat,
    /* a stamped line with no sender is the app's own notice ("Messages are encrypted"), not yours */
    before: lines.slice(0, first).filter((_, i) => !read[i].stamped).join('\n').trim(),
    after: lines.slice(end).join('\n').trim()
  };
}

/* A chat that hasn't been tidied yet. */
export const looksLikeChat = (text) => (new RegExp('^' + CHAT_HEAD + '$', 'm').test(String(text || '')) ? null : readChat(text));

const KEEP = /^(?:me|you|myself)$/i;
const TITLES = /^(?:mr|mrs|ms|dr|aunt|auntie|uncle|grandma|grandpa|cousin|coach|miss|sir|the|big|little)\.?$/i;
/* Names that are also everyday words: only swapped when capitalized, and not as "Will you...". */
const WORDY = /^(?:will|may|mark|bill|hope|grace|faith|joy|art|rose|june|april|august|summer|sunny|chase|grant|frank|rich|drew|sue|pat|dawn|angel|king|love)$/i;
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const label = (i) => 'Person ' + (i < 26 ? String.fromCharCode(65 + i) : i + 1);

/* A function that swaps every sender's name (and their first name, when only they have it). */
function swapper(speakers) {
  const people = speakers.filter((s) => !KEEP.test(s));
  const to = new Map(people.map((s, i) => [s, label(i)]));
  const parts = {};
  people.forEach((s) => s.split(/\s+/).forEach((w) => {
    if (w.length > 1 && /^\p{Lu}/u.test(w) && !TITLES.test(w) && !KEEP.test(w)) (parts[w] = parts[w] || new Set()).add(s);
  }));
  const names = new Map(to);
  Object.entries(parts).forEach(([w, who]) => { if (who.size === 1 && !names.has(w)) names.set(w, to.get([...who][0])); });
  if (!names.size) return { to, swap: (s) => s };
  const all = [...names.keys()].sort((a, b) => b.length - a.length);
  const lower = new Map(all.map((n) => [n.toLowerCase(), names.get(n)]));
  const re = new RegExp('(?<![\\p{L}\\p{N}])(?:' + all.map(escape).join('|') + ')(?![\\p{L}\\p{N}])', 'giu');
  const swap = (s) => s.replace(re, (hit, at, whole) => {
    if (WORDY.test(hit) && (!names.has(hit) || /^\s+(?:you|we|i|he|she|they|it|be|the|that|there|this)\b/i.test(whole.slice(at + hit.length)))) return hit;
    return lower.get(hit.toLowerCase()) || hit;
  });
  return { to, swap };
}

/* The box after Tidy it for the AI: the ask, your own words, then the thread without timestamps. */
export function tidyChat(text, { swapNames = true } = {}) {
  const found = readChat(text);
  if (!found) return String(text || '');
  const { to, swap } = swapNames ? swapper(found.speakers) : { to: new Map(), swap: (s) => s };
  const own = [found.before, found.after].filter(Boolean).map(swap).join('\n\n');
  const thread = found.chat.map((l) => (l.name ? (to.get(l.name) || l.name) + ': ' : '') + swap(l.msg)).join('\n');
  return [CHAT_ASK, own, CHAT_HEAD + '\n' + thread].filter(Boolean).join('\n\n');
}
