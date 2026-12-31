/* ⚡ Quick Find (#103, SPEC LOCKED 12/10). One shared engine pulled out of 🍜 Find food, with six
   finds on it: 🍜 Food, 🛒 Amazon, 🎯 Activity, 🏪 Find it nearby, ▶️ YouTube and 🛣️ Road trip (AGT-300). Every find keeps the
   Find food pattern: 🎤 Talk it out or 👆 Guide me, ✏️ Type your own on every step, the words box
   fills as you tap, a one-tap link is the main button and ✨ Go deeper with AI is the second.
   Plain JS, nothing sent, nothing saved here, so the tests can use it too. These finds never ask
   for location: "near me" goes in the search, and Google works out where you are on its side. The one
   exception is 🛣️ Road trip, only when you tap 📍 Use my location (road.svelte.js), or pick a stop in 🚗 Car mode.

   A find is:
     id, emoji, label (the chip), title (the card), sub (under the title)
     phrase  the box's first line, "I need help with <phrase>."
     ask     the "What I want back:" line for Go deeper
     steps   [{ key, q, say, choices, type, optional, where }]: type is the reply bar's placeholder
     answer(step, tap)  how a tap reads in the box (a step's say + this)
     query(taps)        the search from the taps alone
     spot(words)        the search from your own words, on the phone
     links(q, taps, aim) [{ id, label, url }]: the first is the main button. aim: Road trip's spot down the road
     exact              the search is used word for word: no request ever rewrites it (Road trip)
     read(step, said)   a typed answer, tidied into taps (Road trip: "80 east" answers two steps)
     what               what the search request writes, in a few words (for the request and Read)
     example            two sample searches, so every request writes alike
     cap                Go deeper prompts stay under this many characters (Amazon only, round 2) */
import { FOOD_STEPS, FOOD_ASK, tapAnswers as foodAnswers, tapQuery as foodQuery, spotFood, phoneQuery as foodPhone, covered as foodCovered, withFoodRead, mapsSearchPrompt, mapsUrl } from './food.js';
import { NEEDS, dirWord, gasQuery, mapsAt, needKind, plain, roadQuery, splitHighway, spotRoad } from './road.js';

/* A search kept short and plain, whoever wrote it (the taps, the spotter, or the request). */
export function clean(q, max = 80) {
  return String(q || '').replace(/["<>\n\r\t]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max).trim();
}

const enc = (q) => encodeURIComponent(clean(q));
export const amazonUrl = (q) => 'https://www.amazon.com/s?k=' + enc(q || 'gift ideas');
export const shoppingUrl = (q) => 'https://www.google.com/search?tbm=shop&q=' + enc(q || 'gift ideas');
export const googleUrl = (q) => 'https://www.google.com/search?q=' + enc(q);
export const youtubeUrl = (q) => 'https://www.youtube.com/results?search_query=' + enc(q || 'how to');
export { mapsUrl };

/* Words that carry no search meaning. Your own words are kept in order; these fall out. */
const FILLER = new Set(('i im i\'m me my we us our you your a an the some any to of for and or but so just really very maybe like um uh ' +
  'want wanna need needs looking look find finding search get getting buy buying order show watch learn see go do help please ' +
  'can could would should will is are was be it its it\'s that this these those there here thing things stuff something anything ' +
  'about around good best nice new kind sort with on in at by from into tonight today tomorrow now right').split(' '));

/* Your words as a short search: filler out, at most `n` words, ruled-out words dropped ("not red"). */
export function keywords(text, n = 6) {
  const s = String(text || '').split(/^The (?:letter|message|group chat|text):$/m)[0].toLowerCase()
    .replace(/\b(?:not|no|without|except|anything but)\s+(?:any |the |more )?[a-z]+/g, ' ')
    .replace(/[^a-z0-9$'+ -]+/g, ' ');
  return s.split(/\s+/).filter((w) => w && !FILLER.has(w) && !/^-+$/.test(w)).slice(0, n).join(' ');
}

/* "in Austin", "around downtown Denver". A said "near me" means no place. */
const NOT_PLACE = /^(?:the|a|an|my|our|your|me|us|mind|general|case|time|stock|store|person|town|it|this|that|there|here|budget|front|line|order|advance|between|under|less)$/i;
export function spotPlace(text) {
  const re = /\b(?:in|near|around)\s+([A-Z][\w'.-]*(?:\s+[A-Z][\w'.-]*)?)/g;
  let m;
  while ((m = re.exec(String(text || '')))) {
    if (NOT_PLACE.test(m[1].split(/\s+/)[0])) continue;
    return m[1].replace(/[.'-]+$/, '');
  }
  return '';
}
/* Your words with any "in Austin" taken out (the place goes in the search on its own, or not at all). */
const PLACE_RE = /\b(?:in|near|around)\s+[A-Z][\w'.-]*(?:\s+[A-Z][\w'.-]*)?/g;
export const noPlace = (w) => String(w || '').replace(PLACE_RE, (m) => NOT_PLACE.test(m.split(/\s+/)[1]) ? m : ' ');
const whereWords = (where) => !where || where === 'near' ? 'near me' : 'in ' + where;
const lower = (a) => a && !/surprise|not sure|any\b/i.test(a) ? a.toLowerCase() : '';

/* A Where step: a big 📍 Near me tap plus Somewhere else with a town box (Food's round 4). */
const WHERE = { key: 'where', q: 'Where?', say: 'Where', where: true };

export const FINDS = [
  {
    id: 'food', emoji: '🍜', label: 'Food', title: 'Find food', sub: 'Say it your way, or tap through a few quick picks.',
    phrase: 'finding somewhere to eat', ask: FOOD_ASK,
    heard: 'Food mode is on. Say what you\'re craving, where, and your budget, then tap Write my prompt.',
    /* Type your own on every step (12/10); Where keeps its town box. */
    steps: FOOD_STEPS.map((s) => ({ ...s, say: { how: 'How', craving: 'Craving', budget: 'Budget', vibe: 'Vibe', where: 'Where' }[s.key],
      type: s.type || (s.where ? '' : { how: 'Or type it, like curbside pickup', budget: 'Or type it, like under $20', vibe: 'Or type it, like outdoor seating' }[s.key]) })),
    answers: foodAnswers, query: foodQuery, spot: spotFood,
    links: (q) => [{ id: 'maps', label: '🗺️ Open in Maps', url: mapsUrl(q) }],
    what: 'Google Maps search for a place to eat', example: 'spicy ramen takeout near me, or cheap tacos in Austin',
    fallback: 'restaurants near me', fine: 'Maps opens Google Maps with this search.'
  },
  {
    id: 'amazon', emoji: '🛒', label: 'Amazon', title: 'Shop Amazon', sub: 'Say what you\'re after, or tap through a few quick picks.',
    phrase: 'finding the right thing to buy on Amazon',
    ask: 'What I want back: 3 products worth a look and why each fits, what to check in the reviews, and the search words to use on Amazon.',
    heard: 'Shopping mode is on. Say what you want, your budget, and anything it must have, then tap Write my prompt.',
    steps: [
      { key: 'what', q: 'What are you shopping for?', say: 'Looking for', choices: ['Headphones', 'Gift', 'Kitchen gadget', 'Phone case', 'Desk setup'], type: 'Or type it, like a carry-on suitcase' },
      { key: 'budget', q: 'What\'s the budget?', say: 'Budget', choices: ['Under $25', 'Under $50', 'Under $100', 'Under $250', 'No limit'], type: 'Or type it, like around $60' },
      { key: 'musts', q: 'Any must-haves? This one\'s optional.', say: 'Must have', choices: ['Highly rated', 'Prime shipping', 'Durable', 'Small or light'], type: 'Or type it, like waterproof', optional: true },
      { key: 'who', q: 'Who is it for? This one\'s optional.', say: 'For', choices: ['Me', 'A gift', 'Kids', 'Work'], type: 'Or type it, like my dad', optional: true }
    ],
    answer: (s, a) => a,
    query: (t) => clean([lower(t.what) || 'gift ideas', /prime/i.test(t.musts || '') ? '' : lower(t.musts).replace(/^highly rated$/, 'top rated'),
      t.who === 'Kids' ? 'for kids' : '', /^under \$\d+$/i.test(t.budget || '') ? t.budget.toLowerCase() : ''].filter(Boolean).join(' ')),
    spot: (w) => keywords(noPlace(w), 7) || 'gift ideas',
    links: (q) => [{ id: 'amazon', label: '🛒 Open in Amazon', url: amazonUrl(q) }, { id: 'shopping', label: '🔍 Compare on Google Shopping', url: shoppingUrl(q) }],
    what: 'Amazon search for the product they want', example: 'wireless earbuds under $50, or waterproof hiking backpack',
    fallback: 'gift ideas', cap: 500, fine: 'Amazon opens a search for these words. Compare shows the same search across stores.'
  },
  {
    id: 'activity', emoji: '🎯', label: 'Activity', title: 'Find something to do', sub: 'Say what you\'re in the mood for, or tap through a few quick picks.',
    phrase: 'finding something fun to do',
    ask: 'What I want back: 3 ideas that fit and why each fits. If you can see my location or search the web, name 3 real places or events; if not, say so and tell me what to search for and what to check (hours, price, booking) before I go.',
    heard: 'Activity mode is on. Say who\'s coming, what you feel like, and where, then tap Write my prompt.',
    steps: [
      { key: 'who', q: 'Who\'s coming?', say: 'Who with', choices: ['Just me', 'Date', 'Friends', 'Family with kids'], type: 'Or type it, like my coworkers' },
      { key: 'energy', q: 'Chill or active?', say: 'Energy', choices: ['Chill', 'Active'], type: 'Or type it, like a bit of both' },
      { key: 'place', q: 'Indoor or outdoor?', say: 'Setting', choices: ['Indoor', 'Outdoor', 'Either'], type: 'Or type it, like somewhere with shade' },
      { key: 'budget', q: 'What\'s the budget?', say: 'Budget', choices: ['Free', '$', '$$', '$$$'], type: 'Or type it, like under $30 each' },
      { key: 'when', q: 'When? This one\'s optional.', say: 'When', choices: ['Right now', 'Tonight', 'This weekend'], type: 'Or type it, like Saturday morning', optional: true },
      WHERE
    ],
    answer: (s, a) => s.key === 'where' ? (a === 'near' ? 'Near me' : 'In ' + a) : a,
    query: (t) => {
      const who = { 'Date': 'date night', 'Friends': 'group', 'Family with kids': 'family friendly', 'Just me': '' }[t.who] ?? '';
      const kind = t.energy === 'Active' ? 'active things to do' : t.energy === 'Chill' ? 'relaxing things to do' : 'things to do';
      const set = t.place === 'Indoor' ? 'indoor' : t.place === 'Outdoor' ? 'outdoor' : '';
      return clean([t.budget === 'Free' ? 'free' : t.budget === '$' ? 'cheap' : '', set, who, kind, t.when === 'Tonight' ? 'tonight' : t.when === 'This weekend' ? 'this weekend' : '', whereWords(t.where)].filter(Boolean).join(' '));
    },
    spot: (w) => { const p = spotPlace(w), k = keywords(noPlace(w), 5); return clean((k || 'things to do') + ' ' + whereWords(p)); },
    links: (q) => [{ id: 'maps', label: '🗺️ Open in Maps', url: mapsUrl(q) }],
    what: 'Google Maps search for something to do', example: 'free outdoor things to do near me, or family friendly bowling in Austin',
    fallback: 'things to do near me', fine: 'Maps opens Google Maps with this search.'
  },
  {
    id: 'nearby', emoji: '🏪', label: 'Find it nearby', title: 'Find it nearby', sub: 'Say what you need, or tap through a few quick picks.',
    phrase: 'finding a product in a store near me',
    ask: 'What I want back: the kinds of stores most likely to have it in stock, what to call and ask before I go, and a good backup if nobody has it.',
    heard: 'Nearby mode is on. Say what you need, how soon, and where, then tap Write my prompt.',
    steps: [
      { key: 'what', q: 'What do you need?', say: 'Looking for', choices: ['Phone charger', 'Batteries', 'Medicine', 'Printer ink', 'Birthday card'], type: 'Or type it, like a HDMI cable' },
      { key: 'today', q: 'Need it today?', say: 'How soon', choices: ['Yes, today', 'This week is fine'], type: 'Or type it, like in the next hour' },
      WHERE
    ],
    answer: (s, a) => s.key === 'where' ? (a === 'near' ? 'Near me' : 'In ' + a) : a,
    query: (t) => clean([lower(t.what) || 'store', 'in stock', whereWords(t.where)].join(' ')),
    spot: (w) => { const p = spotPlace(w), k = keywords(noPlace(w).replace(/\bin stock\b|\bstores?\b|\bshops?\b/gi, ' '), 5); return clean((k || 'store') + ' in stock ' + whereWords(p)); },
    /* A Google search for it in stock nearby, plus a Maps link for the kinds of store that carry it. */
    links: (q) => [{ id: 'google', label: '🔎 Search in stock nearby', url: googleUrl(q) },
      { id: 'maps', label: '🗺️ Stores on the map', url: mapsUrl(storeQuery(q)) }],
    what: 'Google search for the product in stock nearby', example: 'usb c charger in stock near me, or printer ink in stock in Denver',
    fallback: 'store in stock near me', fine: 'Search looks for it in stock nearby. The map shows stores that carry it.'
  },
  {
    id: 'youtube', emoji: '▶️', label: 'YouTube', title: 'Find it on YouTube', sub: 'Say what you want to learn or watch, or tap through a few quick picks.',
    phrase: 'finding the right YouTube video',
    ask: 'What I want back: what to search for on YouTube, the kind of video and channel that does this well, and what to skip.',
    heard: 'YouTube mode is on. Say what you want to learn or watch and how long, then tap Write my prompt.',
    steps: [
      { key: 'what', q: 'What do you want to learn or watch?', say: 'Topic', choices: ['Cooking', 'Workout', 'Guitar', 'Fix something', 'Something funny'], type: 'Or type it, like how to tie a tie' },
      { key: 'length', q: 'Short or long?', say: 'Length', choices: ['Short', 'Long', 'Either'], type: 'Or type it, like under 10 minutes' },
      { key: 'level', q: 'What level? This one\'s optional.', say: 'Level', choices: ['Beginner', 'Intermediate', 'Advanced'], type: 'Or type it, like I know the basics', optional: true }
    ],
    answer: (s, a) => a,
    query: (t) => {
      const topic = lower(t.what) || 'how to';
      const learn = !/funny/i.test(topic);
      return clean([topic, t.level === 'Beginner' ? 'for beginners' : t.level === 'Advanced' ? 'advanced' : t.level === 'Intermediate' ? 'intermediate' : '',
        learn && !/tutorial|how to/.test(topic) ? (t.length === 'Short' ? 'quick tutorial' : 'tutorial') : t.length === 'Short' ? 'shorts' : ''].filter(Boolean).join(' '));
    },
    spot: (w) => keywords(noPlace(w), 6) || 'how to',
    links: (q) => [{ id: 'youtube', label: '▶️ Open in YouTube', url: youtubeUrl(q) }],
    what: 'YouTube search for the video they want', example: 'easy weeknight pasta for beginners, or 15 minute beginner yoga',
    fallback: 'how to', fine: 'YouTube opens a search for these words.'
  },
  /* 🛣️ Road trip (AGT-300): the stops ahead of you. The rules are in road.js. */
  {
    id: 'road', emoji: '🛣️', label: 'Road trip', title: 'Road trip stops', sub: 'Find a stop ahead of you, not behind. Say it, or answer from the highway signs.',
    safety: 'For passengers, or when you\'re parked.',
    phrase: 'finding a stop on my road trip',
    ask: 'What I want back: 3 stops ahead of me that fit, each with its exit number, going by my highway, my direction and the next town. Nothing behind me or on the other side. If you don\'t know where I am, ask me first. If you can\'t look places up, say so. Never make up a stop or an exit number.',
    heard: 'Road trip mode is on. Say what you need, your highway and direction, and the next town on the signs, then tap Write my prompt.',
    steps: [
      { key: 'need', q: 'What do you need?', say: 'Need', choices: NEEDS, type: 'Or type it, like EV charger' },
      { key: 'highway', q: 'Which highway are you on?', say: 'Highway', choices: [], type: 'Type it, like I-80', optional: true, skip: 'Not sure' },
      { key: 'direction', q: 'Which direction does the highway sign say?', say: 'Direction', choices: ['North', 'South', 'East', 'West'], type: 'Or type it, like westbound', optional: true, skip: 'Not sure' },
      { key: 'town', q: 'What town is on the next sign?', say: 'Next town', choices: [], type: 'Type it, like Blakeslee PA' }
    ],
    answer: (s, a) => plain(a), exact: true,
    read: (step, said) => {
      if (step.key === 'direction') return { direction: dirWord(said) || said };
      if (step.key !== 'highway') return { [step.key]: said };
      const h = splitHighway(said);
      return h.direction ? h : { highway: h.highway };
    },
    query: (t) => clean(roadQuery(t)),
    spot: (w) => clean(roadQuery(spotRoad(w))),
    links: (q, taps, aim) => {
      const url = (s) => aim ? mapsAt(clean(s), aim.at) : mapsUrl(s), both = needKind(taps?.need) === 'bathroom';
      return [{ id: 'maps', label: both ? '🅿️ Rest areas in Maps' : '🗺️ Open in Maps', url: url(q) },
        ...(both ? [{ id: 'gas', label: '⛽ Gas stations in Maps', url: url(clean(gasQuery({ ...taps, ahead: !!aim }))) }] : []),
        ...(aim ? [{ id: 'far', label: '🔭 Look farther ahead', url: mapsAt(clean(q), aim.far) }] : [])];
    },
    locate: true,
    after: 'Check it\'s still ahead of you before you go.',
    what: 'Google Maps search for a stop ahead on the highway', example: 'I-80 East rest area near Blakeslee PA, or food near Blakeslee PA',
    fallback: 'rest area near me', fine: 'Maps opens Google Maps with this search.'
  }
];

/* "usb c charger in stock near me" -> "electronics store near me": the Maps link looks for store types. */
const STORES = [[/charger|cable|hdmi|usb|batter|headphone|earbud|electronic/, 'electronics store'], [/medicine|tylenol|advil|bandage|vitamin|pharmac/, 'pharmacy'],
  [/ink|paper|printer|pen|notebook|office/, 'office supply store'], [/card|wrap|balloon|party/, 'card and gift shop'], [/hammer|drill|screw|paint|tool|hardware/, 'hardware store'],
  [/grocer|milk|bread|food|snack/, 'grocery store']];
export function storeQuery(q) {
  const s = String(q || '').toLowerCase().replace(/ in stock\b/, ''), m = s.match(/ (near me|in .+)$/);
  const type = (STORES.find(([re]) => re.test(s)) || [null, 'stores'])[1];
  return type + ' ' + (m ? m[1] : 'near me');
}

export const findOf = (id) => FINDS.find((f) => f.id === id) || null;

/* How each tap reads in the box, one per step (null when not answered, '' when skipped). */
export function answersFor(find, taps) {
  if (!find) return [];
  if (find.answers) return find.answers(taps);
  const t = taps || {};
  return find.steps.map((s) => { const a = t[s.key]; if (!a) return s.optional ? '' : null; return find.answer(s, a); });
}

/* A starter-shaped category for the box fill (starter.useAs): the first line, a line per tap, the ask. */
export function catFor(find, cats) {
  if (find.id === 'food' && cats) return cats.find((c) => c.id === 'eat');
  return { id: 'find-' + find.id, emoji: find.emoji, label: find.title, phrase: find.phrase, ask: find.ask,
    questions: find.steps.map((s) => ({ q: s.q, say: s.say, choices: s.choices || [] })) };
}

/* The parts the taps already cover, named the way Read reads them, so it doesn't ask again. */
export function coveredBy(find, taps) {
  const t = taps || {};
  if (find && find.id === 'food') return foodCovered(t);   /* Food keeps the names its Read has always used */
  return find ? find.steps.filter((s) => t[s.key]).map((s) => s.say.toLowerCase()) : [];
}

/* The on-phone search for the finish: the taps, with your own words standing in for the first step's
   pick when you typed or said one; for a Talk it out note, the word list alone. */
export function phoneSearch(find, taps, words) {
  const t = taps || {};
  if (!find) return '';
  if (find.id === 'food') return foodPhone(t, words);
  if (!Object.keys(t).length) return clean(find.spot(words)) || find.fallback;
  return find.query(t) || find.fallback;
}

/* The one request of the link-first finish: the best search for what the box says, nothing else. */
export function searchPrompt(find, text) {
  if (find.id === 'food') return mapsSearchPrompt(text);   /* Food's own, unchanged since 12/08 */
  return 'SEARCH TO WRITE: Read what this person wants and write the single best ' + find.what + '. ' +
    '2 to 7 plain words' + (find.id === 'food' || find.id === 'activity' || find.id === 'nearby' ? ', ending with "near me" unless they named a place' : '') +
    ' (for example: ' + find.example + '). Use only what they said. Reply with the search only: no quotes, no punctuation, no other words.\n\nWHAT THEY SAID:\n"""\n' +
    String(text || '').slice(0, 2000) + '\n"""';
}

/* Read for a find (key users): never ask again what the taps covered, and add one more field, a short
   search, in the same call (JSON field "maps", the name Food's Read already used). */
export function withFindRead(analyze, find, done) {
  if (find.id === 'food') return withFoodRead(analyze, done);
  const said = done && done.length ? 'They already picked ' + done.join(', ') + ' with taps, so never ask about those. ' : '';
  return analyze.replace('RAW THOUGHTS:',
    'This person is using ' + find.emoji + ' ' + find.title + '. ' + said + 'Ask only what would really change the answer, often nothing. ' +
    (find.exact ? '\n\nRAW THOUGHTS:' : 'Also add "maps" to your JSON: a short ' + find.what + ', built only from what they said, 2 to 7 plain words (for example: ' + find.example + '). No quotes, no punctuation.\n\nRAW THOUGHTS:'));
}

/* Amazon only (round 2): Go deeper prompts stay under 500 characters. The writer is told; a prompt that
   still runs over is cut at the last full sentence that fits. */
export function capLine(find) {
  return find && find.cap ? '\n\nLENGTH LIMIT: the finished prompt must be under ' + find.cap + ' characters in total, counting spaces. Keep the picks, the budget and the must-haves; drop anything else first.' : '';
}
export function capText(find, text) {
  const t = String(text || '');
  if (!find || !find.cap || t.length <= find.cap) return t;
  const cut = t.slice(0, find.cap);
  const end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('.\n'), cut.lastIndexOf('? '), cut.lastIndexOf('\n'));
  return (end > find.cap * 0.5 ? cut.slice(0, end + 1) : cut.replace(/\s+\S*$/, '')).trim();
}

/* Last used Quick Find goes first, the rest keep their order (round 5). Saved on this browser only:
   one id, nothing you said. */
export const LAST_KEY = 'jp.quickfind.last';
export function ordered(last) {
  const i = FINDS.findIndex((f) => f.id === last);
  return i > 0 ? [FINDS[i], ...FINDS.slice(0, i), ...FINDS.slice(i + 1)] : FINDS.slice();
}

/* Amazon, no key (round 2): the quick version is the request itself in plain lines, not the long
   wrapper, so it fits the 500 character limit with the picks, budget and must-haves kept. */
export function compactPrompt(find, raw) {
  const lines = String(raw || '').split('\n').map((l) => l.trim()).filter(Boolean)
    .filter((l) => !/^I need help with /i.test(l));
  return capText(find, ['You are a sharp, honest shopping helper. Help me shop on Amazon.', ...lines].join('\n'));
}

/* 🔎 Find anything (#103 round 3, slice 3): the box at the top of the ⚡ Quick Find sheet. A word list on the
   phone, no AI call, decides which find your words belong to and what to fill in. A match opens that find
   with your words in its "what" step (Food: the craving); no match offers the chips, or a prompt instead.
   Each find's words are weighed; the clearest signal wins ("ramen near me" is food, "charger in stock near me"
   is nearby, "earbuds video review" is YouTube). */
import { FOODS } from './food.js';
export const SIGNALS = {
  youtube: [[/\b(?:youtube|yt|videos?|tutorials?|how to|learn(?:ing)? (?:to|how)|lessons?|watch)\b/, 3], [/\b(?:workout|guitar|piano|yoga|makeup|recipe)\b/, 1]],
  amazon: [[/\b(?:amazon|buy|buying|order(?:ing)? online|shop(?:ping)? for|gift|present|deal on)\b/, 3],
    [/\b(?:headphones|earbuds|speaker|case|suitcase|backpack|laptop|keyboard|mouse|monitor|gadget|toy|shoes|blender|vacuum|desk|chair|lamp)\b/, 2]],
  nearby: [[/\b(?:in stock|nearby store|store near|stores? near|pharmacy|drugstore|hardware store|pick (?:it )?up today|need (?:it )?today)\b/, 3],
    [/\b(?:batteries|charger|cable|medicine|ink|bandages|tylenol|advil|birthday card|light ?bulbs?)\b/, 2]],
  activity: [[/\b(?:things? to do|something (?:fun )?to do|activit(?:y|ies)|date night|day out|hang ?out|outing)\b/, 3],
    [/\b(?:bowling|hike|hiking|museum|park|concert|movie theater|escape room|arcade|mini golf|zoo|beach|trampoline|skating|karaoke|trivia)\b/, 2]],
  food: [[/\b(?:eat|food|restaurants?|dinner|lunch|breakfast|brunch|hungry|takeout|take out|delivery|craving|snack)\b/, 3]],
  /* Last, so a tie goes to the find you named: only words about the road itself weigh more than food. */
  road: [[/\b(?:rest (?:stop|area)s?|service plaza|next exit|off the (?:highway|interstate)|(?:on|along) the (?:highway|interstate|turnpike|thruway))\b/, 5],
    [/\b(?:i-?\d{1,3}|i \d{2,3}|interstate \d{1,3}|road ?trip|turnpike|thruway)\b/, 2],
    [/\b(?:bathrooms?|restrooms?|toilet|gas station|(?:for|get|need) gas|ev charg(?:er|ing))\b/, 2]]
};
const TRIGGERS = /\b(?:on youtube|youtube|yt|videos?|on amazon|amazon|buy|buying|order(?:ing)? online|shop(?:ping)? for|in stock|nearby|near me|things? to do|something (?:fun )?to do|activit(?:y|ies)|restaurants?|food|hungry|craving|watch|find me|find|search for|search|show me|i want|i need|i'?m looking for|looking for|please)\b/g;

export function matchFind(text) {
  const raw = String(text || '').slice(0, 200), low = ' ' + raw.toLowerCase() + ' ';
  if (!raw.trim()) return null;
  const score = {};
  for (const [id, sigs] of Object.entries(SIGNALS)) score[id] = sigs.reduce((n, [re, w]) => n + (re.test(low) ? w : 0), 0);
  const foodWord = FOODS.find((f) => new RegExp(' ' + f + 's? ').test(low.replace(/[^a-z ]+/g, ' ')));
  if (foodWord) score.food += 2;
  const best = Object.keys(score).sort((a, b) => score[b] - score[a])[0];
  if (!score[best]) return null;
  const find = findOf(best);
  const term = clean(noPlace(raw).toLowerCase().replace(TRIGGERS, ' ').replace(/\s+/g, ' ').trim()
    .replace(/^(?:(?:a|an|the|some|to|for|me|i)\s+)+/, '').replace(/(?:\s+(?:for|on|to|of|a|the))+$/, ''), 60);
  if (best === 'road') { const taps = spotRoad(raw); return { id: best, term: taps.need ? plain(taps.need) : '', key: 'need', taps, words: raw.trim() }; }
  const what = find.steps.find((s) => s.key === 'what' || s.key === 'craving');
  return { id: best, term: what ? (best === 'food' && foodWord && !term ? foodWord : term) : '', key: what ? what.key : '', words: raw.trim() };
}

/* The finds with a page of places (PlaceList.svelte), and which list it shows (lib/car.js). */
export const PLACES = { food: 'food', activity: 'fun', nearby: 'nearby' };
