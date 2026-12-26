/* 🚶 Walk with Pal (AGT-297, SPEC LOCKED 12/26), slice 1: the plain rules, no page code, so tests can run them.
   What you need, which follow-ups to ask, and how the answers become words for the normal box.
   No AI call anywhere here. The follow-ups are the ones already in starters.js, found by their own words. */
import { CATEGORIES } from './starters.js';

export const MAX_ASKS = 2;

/* phrase is how a tapped pick is written into the words box ("I need help with ..."). */
export const KINDS = [
  { id: 'write', emoji: '✉️', label: 'Write something', phrase: 'writing something', tell: 'Tell Pal what you want to write.' },
  { id: 'understand', emoji: '💡', label: 'Understand something', phrase: 'understanding something', tell: 'Tell Pal what you want to understand.' },
  { id: 'fix', emoji: '🔧', label: 'Fix or set up something', phrase: 'fixing or setting up something', tell: 'Tell Pal what needs fixing or setting up.' },
  { id: 'plan', emoji: '🗓️', label: 'Plan something', phrase: 'planning something', tell: 'Tell Pal what you are planning.' },
  { id: 'find', emoji: '🔎', label: 'Find something', phrase: 'finding something', tell: 'Tell Pal what you want to find.' },
  { id: 'else', emoji: '✨', label: 'Something else', phrase: '', tell: 'Tell Pal what is on your mind.' }
];
export const kindOf = (id) => KINDS.find((k) => k.id === id) || KINDS[KINDS.length - 1];

export const wordCount = (t) => (String(t || '').match(/[\p{L}\p{N}][\p{L}\p{N}'’]*/gu) || []).length;

/* Said or typed on "What do you need?" instead of tapping one: a quick guess, first match wins. */
export function guessKind(text) {
  const t = String(text || '');
  if (/\b(write|writing|reply|email|e-mail|letter to|text to|message to|thank you note|speech|toast|invitation)\b/i.test(t)) return 'write';
  if (/\b(fix|broken|set ?up|install|not working|won['’]?t|doesn['’]?t work|stopped working|repair)\b/i.test(t)) return 'fix';
  if (/\b(plan|planning|organi[sz]e|trip|vacation|party|schedule)\b/i.test(t)) return 'plan';
  if (/\b(find|looking for|look for|where can i|recommend)\b/i.test(t)) return 'find';
  if (/\b(understand|explain|what does|what is|mean|means|confus\w*)\b/i.test(t)) return 'understand';
  return 'else';
}

const MAIL = /\b(letter|bill|statement|notice|mail|form|paperwork|policy|contract)s?\b/i;
const TECH = /\b(phone|iphone|ipad|tablet|computer|laptop|mac|pc|printer|wi-?fi|internet|router|bluetooth|tv|app|apps|email|password|account|screen|camera|watch|facebook|zoom|website)\b/i;
const MEDIA = /\b(video|song|music|movie|show|book|recipe|photo|podcast)s?\b/i;
const PERSON = /\b(boss|manager|landlord|teacher|doctor|neighbou?r|friend|family|son|daughter|kids?|child|wife|husband|mom|mother|dad|father|sister|brother|aunt|uncle|cousin|grand\w+|customer|client|cowork\w+|company|bank|insurance|school|church|city|store|team|everyone)\b/i;
const TIME = /\b(today|tonight|tomorrow|yesterday|weekend|week|weeks|month|months|year|years|days?|ago|since|(mon|tues|wednes|thurs|fri|satur|sun)day|january|february|march|april|june|july|august|september|october|november|december|spring|summer|fall|winter|christmas|thanksgiving|easter|in may|may \d+|\d{1,2}\/\d{1,2})\b/i;

/* The follow-ups each pick can ask, best first. from: the starter's id, q: its question (starters.js).
   hit: your own words already answered it, so it's skipped. when: only worth asking for these words.
   not: an answer that only fits the starter's own subject. */
const ABOUT = { from: 'general', q: 'What\'s it about? A few words is plenty.', hit: (t) => wordCount(t) >= 5 };
const ASKS = {
  write: [
    { from: 'writing', q: 'Who\'s it for?', hit: (t) => PERSON.test(t) || /\b(to|for) [A-Z][a-z]+/.test(t) },
    { from: 'writing', q: 'What are you writing?', hit: (t) => /\b(e-?mail|letter|text|message|note|card|post|resume|speech|toast|apology|complaint|review|bio|poem|story|invitation|reply|essay)\b/i.test(t) }
  ],
  understand: [
    { from: 'letter', q: 'Who sent it?', when: (t) => MAIL.test(t), hit: (t) => /\b(from|sent by)\b/i.test(t) || /\b(insurance|landlord|school|government|irs|medicare|social security|bank|hospital)\b/i.test(t) },
    { from: 'letter', q: 'What do you need to do with it?', when: (t) => MAIL.test(t), hit: (t) => /\b(reply|respond|dispute|understand|explain|pay|cancel|mean|means)\b/i.test(t) },
    { ...ABOUT, when: (t) => !MAIL.test(t) }
  ],
  fix: [
    { from: 'tech', q: 'Which devices?', when: (t) => TECH.test(t) || wordCount(t) < 4, hit: (t) => /\b(iphone|ipad|mac|macbook|windows|pc|android|samsung|galaxy|pixel|apple watch|alexa|roku|printer|tv|router)\b/i.test(t) },
    { from: 'appointment', q: 'What have you tried so far?', when: (t) => !/\bset(ting)? ?up\b/i.test(t), hit: (t) => /\b(tried|already|restart\w*|reset|unplug\w*|turned it off)\b/i.test(t) },
    { from: 'appointment', q: 'When did this start?', not: /routine visit/i, when: (t) => !/\bset(ting)? ?up\b/i.test(t), hit: (t) => TIME.test(t) }
  ],
  plan: [
    { from: 'plans', q: 'What are you planning?', hit: (t) => wordCount(t) >= 5 || /\b(trip|vacation|party|birthday|wedding|dinner|lunch|move|moving|visit|week|meals?|event|shower|reunion|garden|budget)\b/i.test(t) },
    { from: 'plans', q: 'When is it?', hit: (t) => TIME.test(t) }
  ],
  find: [
    { from: 'eat', q: 'Where?', when: (t) => !MEDIA.test(t), hit: (t) => /\b(near|nearby|close to|around here|local|online|amazon)\b/i.test(t) || /\bin [A-Z][a-z]+/.test(t) || /\b\d{5}\b/.test(t) },
    { from: 'eat', q: 'What\'s the budget?', when: (t) => !MEDIA.test(t), hit: (t) => /\$|\b(dollars?|bucks|cheap|budget|free|under \d+|price)\b/i.test(t) }
  ],
  else: [
    { from: 'general', q: 'What kind of help would be useful?', hit: (t) => wordCount(t) >= 8 || /\b(help me|how (do|can|to)|should i|ideas?|plan|explain|write|fix|find|compare|learn)\b/i.test(t) },
    ABOUT
  ]
};

/* The starter question behind an ask, with its own answers and its own "say" line. */
function ready(a) {
  const q = CATEGORIES.find((c) => c.id === a.from)?.questions.find((x) => x.q === a.q);
  return q ? { key: a.from + ':' + q.say, q: q.q, say: q.say, choices: q.choices.filter((c) => !a.not?.test(c)).slice(0, 6) } : null;
}

/* Up to 2 follow-ups. With a key there are none: the normal questions ask instead. */
export function asksFor(kind, words, hasKey = false) {
  if (hasKey) return [];
  const t = String(words || '');
  return (ASKS[kind] || ASKS.else).filter((a) => (!a.when || a.when(t)) && !a.hit(t)).map(ready).filter(Boolean).slice(0, MAX_ASKS);
}
/* Every question the walk can ask (tests check each one still exists in starters.js). */
export const allAsks = () => Object.entries(ASKS).flatMap(([kind, list]) => list.map((a) => ({ kind, want: a.q, got: ready(a) })));

/* What goes into the normal words box. picked is false when the kind was only a guess, so it isn't put in your mouth. */
export function compose({ kind, picked = true, words, asks = [], answers = {} }) {
  const lines = [], k = kindOf(kind), own = String(words || '').trim();
  if (picked && k.phrase) lines.push('I need help with ' + k.phrase + '.');
  if (own) lines.push(own);
  for (const a of asks) {
    const said = String(answers[a.key] || '').trim().replace(/[.\s]+$/, '');
    if (said) lines.push(a.say + ': ' + said + '.');
  }
  return lines.join('\n');
}
