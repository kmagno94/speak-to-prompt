/* 🚶 Walk with Pal (AGT-297, SPEC LOCKED 12/26), slice 1: the plain rules, no page code, so tests can run them.
   What you need, which follow-ups to ask, and how the answers become words for the normal box.
   No AI call anywhere here. The follow-ups are the ones already in starters.js, found by their own words. */
import { CATEGORIES } from './starters.js';
import { SIGNALS, clean, findOf, keywords, matchFind, noPlace, phoneSearch, spotPlace } from './finds.js';
import { roadAndTown, spotRoad, wantsRest } from './road.js';
import { FOODS } from './food.js';
import { thoughtText } from './pocket.js';
import { MAX_ASKS, nextAsk, momentLines, starterOf } from './walkroute.js';
import { tiles } from './recents.js';
import { STARTS, startAsks, moreFor, laterLine } from './walkstart.js';

export { MAX_ASKS };

/* phrase is how a tapped pick is written into the words box ("I need help with ..."). */
export const KINDS = [
  { id: 'write', emoji: '✉️', label: 'Write something', phrase: 'writing something' },
  { id: 'understand', emoji: '💡', label: 'Understand something', phrase: 'understanding something' },
  { id: 'fix', emoji: '🔧', label: 'Fix or set up something', phrase: 'fixing or setting up something' },
  { id: 'plan', emoji: '🗓️', label: 'Plan something', phrase: 'planning something' },
  { id: 'find', emoji: '🔎', label: 'Find something', phrase: 'finding something' },
  { id: 'else', emoji: '✨', label: 'Something else', phrase: '' }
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

/* This pick's own follow-ups, minus the ones your words already answered. */
function poolFor(kind, words) {
  const t = String(words || '');
  return (ASKS[kind] || ASKS.else).filter((a) => (!a.when || a.when(t)) && !a.hit(t)).map(ready).filter(Boolean);
}
/* The leading question after the ones already asked (lib/walkroute.js), or null. Key or no key, Pal asks first. */
export const askAfter = ({ kind, topic = '', start = '', words, answers = {}, asked = [] }) => nextAsk({ kind, topic, start, words, answers, asked, pool: topic ? [] : start ? startAsks(kind, start) : poolFor(kind, words) });
/* Every question the walk can ask (tests check each one still exists in starters.js). */
export const allAsks = () => Object.entries(ASKS).flatMap(([kind, list]) => list.map((a) => ({ kind, want: a.q, got: ready(a) })));

/* What goes into the normal words box. picked is false when the kind was only a guess, so it isn't put in your mouth.
   start: what it is, tapped. later: they'll give the letter or message to their AI, so the AI is told to ask for it. */
export function compose({ kind, topic = '', start = '', later = false, picked = true, words, asks = [], answers = {} }) {
  const lines = [], k = kindOf(kind), own = String(words || '').trim();
  if (topic) lines.push('I need help with ' + starterOf(topic).phrase + '.');
  else if (picked && k.phrase) lines.push('I need help with ' + k.phrase + '.');
  if (start) lines.push(STARTS[kind].say + ': ' + start + '.');
  if (own) lines.push(own);
  for (const a of asks) {
    const said = String(answers[a.key] || '').trim().replace(/[.\s]+$/, '');
    if (said) lines.push(a.say + ': ' + said + '.');
  }
  lines.push(...momentLines(topic, asks, answers));
  const { need } = moreFor({ kind, topic, start });
  if (later && need && !own) lines.push(laterLine(need));
  return lines.join('\n');
}

/* ---- Slice 3: Find something opens ⚡ Quick Find with your words carried over (lib/finds.js does the finding). ----
   Same finds, same searches, on the walk's one-question screens: at most 2 questions, only for what your words left out. */
const FIRST = { food: ['craving', 'where', 'budget'], amazon: ['what', 'budget', 'musts'], activity: ['where', 'who'], nearby: ['what', 'where', 'today'], youtube: ['what', 'level', 'length'] };
const NEAR = /\b(?:near me|near here|nearby|around here|close by)\b/i;
const HOW = [[/\btake ?-?out\b/i, 'Takeout'], [/\bdeliver(?:y|ed)\b/i, 'Delivery'], [/\b(?:dine|eat) in\b/i, 'Dine in']];
const OPENER = /^(?:(?:i|i['’]?m|we|want|need|would like|like|looking for|look for|find|get|to|me|a|an|the|some)\s+)+/i;   /* "I'm looking for a ..." */
const place = (t) => clean(String(t || '').replace(/^(?:in|near|around|at)\s+/i, '').replace(/[.!?]+$/, ''), 60);
/* You named the thing itself (bowling, a museum), so there's nothing to narrow down but where. */
const named = (id, words) => id === 'activity' && SIGNALS.activity[1][0].test(words.toLowerCase());

/* Talked out, a request runs long ("um so my dad turns 70 and I need to buy him a gift, he likes fishing"). A search needs
   just the thing: the phrase that starts at the word that gave it away. Short requests are left as you said them. */
const LONG = 7;
const THING = {
  amazon: [SIGNALS.amazon[1][0], /\b(?:gift|present)\b/, /\b(?:buy(?:ing)?|order(?:ing)?|shop(?:ping)? for) (?=\w)/],
  nearby: [SIGNALS.nearby[1][0], SIGNALS.nearby[0][0]],
  activity: [SIGNALS.activity[1][0]],
  youtube: [/\bhow to\b/, SIGNALS.youtube[1][0], /\b(?:videos?|tutorials?|lessons?)\b(?: (?:on|about|of|for|that shows? me))? (?=\w)/]
};
function gist(id, words) {
  const t = noPlace(words).toLowerCase().replace(OPENER, '');
  if (wordCount(t) <= LONG) return '';
  const at = (THING[id] || []).findIndex((re) => re.test(t));
  if (at < 0) return keywords(t, 5);
  const m = THING[id][at].exec(t), verb = /\s$/.test(m[0]);
  const rest = t.slice(m.index + (verb ? m[0].length : 0)), phrase = rest.split(/[,.;:!?\n]|\s(?:so|because|cause|but|and|or|since|if|it['’]?s)\s/)[0];
  if (/^how to/.test(phrase)) return clean(phrase.split(/\s+/).slice(0, 8).join(' ').replace(/(?:\s+(?:the|a|an|my|our|in|on|at|of|for|to|with))+$/, ''));
  const before = verb ? '' : keywords((t.slice(0, m.index).match(/([a-z0-9'-]+)\s+$/) || [])[1] || '', 1).replace(/^(?:them|him|her|us|go)$/, '');
  /* "a gift" alone says little, so who it's for or what they like comes along */
  const about = /^(?:gift|present)/.test(rest) ? keywords(rest.replace(/\b(?:he|she|they|likes?|loves?|really|into)\b/g, ' '), 5) : keywords(phrase, 5);
  return clean([before, about].filter(Boolean).join(' '));
}

/* Which find your words fit, and what they already say. id picks one by hand (no match, or Look somewhere else). null: no match. */
export function findFor(words, id = '') {
  const w = String(words || ''), m = matchFind(w), use = id || m?.id;
  const find = findOf(use);
  if (!find) return null;
  if (use === 'road') return { id: use, taps: spotRoad(w) };
  const taps = {}, key = find.steps.find((s) => s.key === 'what' || s.key === 'craving')?.key;
  let term = (m && m.id === use ? m.term : use === 'food' ? '' : clean(noPlace(w).toLowerCase().replace(OPENER, '').replace(/[.!?]+$/, ''), 60)).replace(/^(?:on|about|of) /, '');
  if (use === 'food' && /\b(?:something|somewhere|anything|anywhere|places?|eat)\b/.test(term)) term = '';   /* hungry, but for what? */
  const dish = use === 'food' && FOODS.find((f) => new RegExp('\\b' + f + 's?\\b', 'i').test(w));
  if (dish && (!term || wordCount(term) > LONG)) term = dish;
  else if (use !== 'food' && gist(use, w)) term = gist(use, w);
  if (use === 'nearby' && /\btoday\b/i.test(w)) { taps.today = 'Yes, today'; term = clean(term.replace(/\btoday\b/, ' ')); }
  if (use === 'food') for (const [re, how] of HOW) if (re.test(w)) { taps.how = how; term = clean(term.replace(re, ' ')); }
  if (key && term) taps[key] = term;
  if (find.steps.some((s) => s.where)) { if (NEAR.test(w)) taps.where = 'near'; else if (spotPlace(w)) taps.where = spotPlace(w); }
  return { id: use, taps };
}
/* Up to 2 of the find's own questions, in the shape the walk asks them. */
export function findAsks(id, taps, words = '') {
  if (id === 'road') return roadAsks(taps);
  const steps = findOf(id)?.steps || [], money = /\$\s?\d|\bunder \d/i.test(words);
  return (named(id, words) ? ['where'] : FIRST[id] || []).filter((k) => !taps[k] && !(k === 'budget' && money)).slice(0, MAX_ASKS).map((k) => {
    const s = steps.find((x) => x.key === k);
    return { key: k, q: s.q.replace(' This one\'s optional.', ''), say: s.say, choices: s.where ? ['Near me'] : s.choices, where: !!s.where };
  });
}
/* 🛣️ Road trip (AGT-300): what you need, then the highway and the next town in one question, so it stays at 2. */
function roadAsks(taps) {
  const need = findOf('road').steps[0], out = [];
  if (!taps.need) out.push({ key: 'need', q: need.q, say: need.say, choices: need.choices, where: false });
  const road = !taps.highway && (!taps.need || wantsRest(taps.need));
  if (road || !taps.town) out.push({ key: 'road', q: road && !taps.town ? 'What highway and direction, and what town is on the next sign?' : road ? 'Which highway, and which direction?' : 'What town is on the next sign?', say: 'On the road', choices: ['Near me'], where: false });
  return out;
}
/* What the words and the answers come to, as Quick Find's own taps. */
export function findTaps(taps, asks, answers) {
  const out = { ...taps };
  for (const a of asks) {
    const said = String(answers[a.key] || '').trim();
    if (said && a.key === 'road') { Object.assign(out, roadAndTown(said)); continue; }
    if (said) out[a.key] = a.where ? (NEAR.test(said) ? 'near' : place(said)) : said;
  }
  return out;
}
export function findSearch(id, taps, words) {
  const find = findOf(id);
  if (!find) return '';
  if (named(id, String(words || ''))) return clean((gist(id, words) || keywords(noPlace(words), 5)) + (!taps.where || taps.where === 'near' ? ' near me' : ' in ' + taps.where));
  return phoneSearch(find, Object.keys(taps).length ? taps : { where: 'near' }, words) || find.fallback;
}

/* ---- Slice 3: Pick up where I left off. Everything in Pal's Pocket, newest first, thoughts and prompts together. ---- */
const short = (t, n = 90) => { const s = String(t || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1).replace(/\s+\S*$/, '') + '…' : s; };
/* Slice 9: a kept prompt that's also one of the last 3 shows once, up there. */
export function savedCards(data, last = null) {
  if (!data) return [];
  const up = (last?.prompts || []).map((p) => p.prompt);
  return [...data.thoughts.map((t) => ({ kind: 'thought', id: t.id, at: t.at, title: short(t.parts.map((p) => p.text).join(' ')), words: thoughtText(t) })),
    ...data.prompts.filter((p) => !up.includes(p.prompt)).map((p) => ({ kind: 'prompt', id: p.id, at: p.at, title: short(p.title || p.prompt) }))].sort((a, b) => b.at - a.at);
}

export const lastCards = (last) => (last?.prompts || []).map((p) => ({ kind: 'last', id: p.id, at: p.at, title: short(p.title || p.prompt) }));

/* ---- Slice 7: ⭐ Your usuals. The 🧭 Start Launchpad's own list (lib/recents.js), as this screen shows it. ----
   A saved id back to what it opens, with today's label, or null when it's gone. */
export function usualOf(id) {
  const [type, rest = ''] = String(id || '').split(':');
  if (type === 'find') { const f = findOf(rest); return f ? { id, type, pick: rest, emoji: f.emoji, label: f.label } : null; }
  if (type === 'starter') { const c = starterOf(rest); return c && !c.door && !c.dev ? { id, type, pick: rest, emoji: c.emoji, label: c.label } : null; }
  if (type !== 'walk') return null;
  const at = rest.indexOf('-'), kind = rest.slice(0, at), s = STARTS[kind]?.picks.find((p) => p.id === rest.slice(at + 1));
  return s ? { id, type, kind, pick: s.label, emoji: kindOf(kind).emoji, label: s.label } : null;
}
/* What you tapped, as a usual. Free talk (no tapped starter, start or find) is null, so it's never saved. */
export function choiceOf({ kind, topic, start, find, byTap }) {
  if (find) return byTap ? usualOf('find:' + find) : null;
  if (topic) return usualOf('starter:' + topic);
  const s = start && STARTS[kind]?.picks.find((p) => p.label === start);
  return s ? usualOf('walk:' + kind + '-' + s.id) : null;
}
/* Every favorite (4 at most). Recents only fill in up to 2 tiles, so the six picks stay near the top. */
export function usuals(list) {
  const all = tiles(list).map((r) => ({ ...usualOf(r.id), pin: r.pin })).filter((u) => u.id)
    .map((u) => (u.type === 'find' ? { ...u, label: findOf(u.pick).title } : u));   /* the words they tapped: Find food, not Food */
  const favs = all.filter((u) => u.pin);
  return [...favs, ...all.filter((u) => !u.pin).slice(0, Math.max(0, 2 - favs.length))];
}
