/* 🍜 Food Wizard (#103). The Find food card's taps, the Google Maps search built from them, and
   the on-phone word list that finds a Maps search in words you said yourself. Plain JS, nothing
   sent, nothing saved, so the tests can use it too. JumblePal never asks for location: "near me"
   goes in the search, and Google works out where you are on its side. */

/* The guided taps, in order. A step with type: true also takes your own words in a text field
   (Test lab 12/08: "What are you craving?" can be typed, like "birria tacos"). They match the questions of the 'eat' starter in starters.js, so
   the taps go into the box through the normal starter engine (starter.useAs). */
export const FOOD_STEPS = [
  { key: 'how', q: 'Dine in, takeout, or delivery?', choices: ['Dine in', 'Takeout', 'Delivery'] },
  { key: 'craving', q: 'What are you craving?', choices: ['Pizza', 'Asian', 'Mexican', 'Burgers', 'Healthy', '🤷 Surprise me'], type: true },
  { key: 'budget', q: 'What\'s the budget?', choices: ['$', '$$', '$$$'] },
  { key: 'vibe', q: 'Any vibe? This one\'s optional.', choices: ['Quick bite', 'Date night', 'Family', 'Late night'], optional: true },
  { key: 'where', q: 'Where?', where: true }
];

const BUDGET = { '$': '$ (cheap)', '$$': '$$ (mid-range)', '$$$': '$$$ (a splurge)' };

/* What each tap says in the box. Surprise me reads as plain words, and Near me tells the AI
   it has no location to go on. */
export function tapAnswers(taps) {
  const t = taps || {};
  return FOOD_STEPS.map((s) => {
    const a = t[s.key];
    if (!a) return s.optional ? '' : null;
    if (s.key === 'craving' && /surprise/i.test(a)) return 'Surprise me, pick something good';
    if (s.key === 'budget') return BUDGET[a] || a;
    if (s.key === 'where') return a === 'near' ? 'Near me' : 'In ' + a;
    return a;
  });
}

/* The parts the taps already cover, named the way Read reads them, so it doesn't ask again. */
export function covered(taps) {
  const t = taps || {}, names = { how: 'dine in, takeout, or delivery', craving: 'what food', budget: 'budget', vibe: 'the vibe', where: 'where' };
  return FOOD_STEPS.filter((s) => t[s.key]).map((s) => names[s.key]);
}

const PRICE = { '$': 'cheap', '$$$': 'upscale' };
const VIBE = { 'Quick bite': 'quick', 'Date night': 'romantic', 'Family': 'family friendly', 'Late night': 'open late' };

/* The Maps search from the taps: "cheap mexican takeout near me", "romantic pizza restaurants in Austin". */
export function tapQuery(taps) {
  const t = taps || {};
  const food = t.craving && !/surprise/i.test(t.craving) ? t.craving.toLowerCase() : '';
  const how = t.how === 'Takeout' ? 'takeout' : t.how === 'Delivery' ? 'delivery' : 'restaurants';
  const where = !t.where || t.where === 'near' ? 'near me' : 'in ' + t.where;
  return clean([PRICE[t.budget], VIBE[t.vibe], food, how, where].filter(Boolean).join(' '));
}

/* Words the spotter knows. Longest first, so "ice cream" wins over "cream" and "fried chicken" over "chicken". */
const FOODS = ['fried chicken', 'ice cream', 'hot pot', 'gluten free', 'pizza', 'sushi', 'ramen', 'pho', 'tacos', 'taco', 'burritos', 'burrito', 'burgers', 'burger',
  'bbq', 'barbecue', 'thai', 'indian', 'chinese', 'mexican', 'italian', 'korean', 'japanese', 'vietnamese', 'mediterranean', 'greek', 'ethiopian', 'caribbean',
  'wings', 'chicken', 'salad', 'sandwiches', 'sandwich', 'deli', 'bagels', 'breakfast', 'brunch', 'coffee', 'dessert', 'donuts', 'seafood', 'steak', 'vegan',
  'vegetarian', 'noodles', 'dumplings', 'curry', 'falafel', 'shawarma', 'poke', 'boba', 'bakery', 'diner', 'halal', 'pasta', 'soup', 'healthy']
  .sort((a, b) => b.length - a.length);
const NOT_A_PLACE = new Set(['the', 'a', 'an', 'my', 'our', 'your', 'me', 'us', 'mood', 'about', 'like', 'town', 'it', 'this', 'that', 'there', 'here', 'general',
  'case', 'time', 'minutes', 'half', 'order', 'bed', 'line', 'front', 'mind', 'addition', 'store', 'house', 'home', 'car', 'budget', 'advance', 'person', 'hurry',
  'between', 'any', 'some', 'one', 'two', 'under', 'less', 'mind', 'which', 'what', 'where', 'and', 'or', 'for', 'to', 'of', 'by', 'at', 'so']);
const STOP = /^(?:and|or|but|for|with|tonight|today|tomorrow|now|please|that|under|around|so|to|because|cause|thanks|maybe|near|i|we|im|it's|its)$/i;

/* A Maps search from your own words, all on the phone: "spicy ramen takeout near me". Nothing
   found means a plain "restaurants near me". Only the words before a pasted text are read. */
export function spotFood(text) {
  const s = String(text || '').split(/^The (?:letter|message|group chat|text):$/m)[0];
  const low = ' ' + s.toLowerCase().replace(/[^a-z0-9$' ]+/g, ' ').replace(/\s+/g, ' ') + ' ';
  const foods = [];
  /* "not sushi", "no pizza", "anything but tacos": a food you ruled out is never searched for. */
  let rest = low.replace(/ (?:not|no|without|except|anything but|but not|don't want|dont want) (?:any |the |more )?[a-z]+/g, ' ');
  for (const f of FOODS) {
    if (foods.length >= 2) break;
    const re = new RegExp(' ' + f + 's? ');
    if (re.test(rest)) { foods.push(f === 'healthy' ? 'healthy food' : f); rest = rest.replace(re, ' '); }
  }
  const how = /\b(?:take ?out|takeaway|to go|pick ?up)\b/.test(low) ? 'takeout' : /\bdeliver(?:y|ed)?\b/.test(low) ? 'delivery' : '';
  const price = /\b(?:cheap|budget|inexpensive|affordable|not expensive)\b/.test(low) ? 'cheap' : /\b(?:fancy|upscale|nice dinner|splurge|special occasion)\b/.test(low) ? 'upscale' : '';
  const spicy = /\bspicy\b/.test(low) ? 'spicy' : '';
  const late = /\b(?:open late|late night|after midnight)\b/.test(low) ? 'open late' : '';
  const place = spotPlace(s);
  if (!foods.length && !how && !place) return 'restaurants near me';
  const what = foods.length ? foods.join(' ') : '';
  const kind = how || (what ? '' : 'restaurants');
  return clean([price, late, spicy, what, kind, place ? 'in ' + place : 'near me'].filter(Boolean).join(' '));
}

/* "in Austin", "around downtown Denver", "near Pike Place". A said "near me" means no place. */
function spotPlace(s) {
  const re = /\b(?:in|near|around)\s+([A-Za-z][\w'.-]*(?:\s+[A-Za-z][\w'.-]*)?)/g;
  let m;
  while ((m = re.exec(s))) {
    const words = m[1].split(/\s+/);
    if (NOT_A_PLACE.has(words[0].toLowerCase()) || STOP.test(words[0])) continue;
    if (FOODS.includes(words[0].toLowerCase())) continue;
    const keep = [words[0]];
    if (words[1] && !STOP.test(words[1]) && !NOT_A_PLACE.has(words[1].toLowerCase()) && !FOODS.includes(words[1].toLowerCase())) keep.push(words[1]);
    return keep.join(' ').replace(/[.'-]+$/, '');
  }
  return '';
}

/* What you typed for a step: one plain line, kept short. */
export const typedAnswer = (v) => String(v || '').replace(/[\n\r\t"<>]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60).trim();

/* A Maps search kept short and plain, whatever wrote it (the taps, the spotter, or Read). */
export function clean(q) {
  return String(q || '').replace(/["<>\n\r\t]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80).trim();
}

/* Always Google Maps, one link for everyone (round 3). No key, no Gemini call. */
export const mapsUrl = (q) => 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(clean(q) || 'restaurants near me');

/* What a Talk it out note asks for when it doesn't say already (the guided taps carry it in the
   'eat' starter's own ask line). */
export const FOOD_ASK = 'What I want back: 3 picks that fit and why each one fits. If you can see my location or search the web, name 3 real places; if not, say so and tell me what kind of place to look for and what to check (hours, reviews, price) before I go.';

/* Food mode for Read (key users): never ask again what the taps covered, and add one more field,
   a short Google Maps search, in the same call. */
export function withFoodRead(analyze, done) {
  const said = done && done.length ? 'They already picked ' + done.join(', ') + ' with taps, so never ask about those. ' : '';
  return analyze.replace('RAW THOUGHTS:',
    'This person is looking for food. ' + said + 'Ask only what would really change the picks, often nothing. ' +
    'Also add "maps" to your JSON: a short Google Maps search built only from what they said, 2 to 7 plain words, ending with "near me" unless they named a place (for example: spicy ramen takeout near me, or cheap tacos in Austin). No quotes, no punctuation.\n\nRAW THOUGHTS:');
}

/* The one request of the Maps-first finish (12/08 adjustment): the best Google Maps search for what
   the box says, nothing else. Same rules as the Read field, so every search reads alike. */
export function mapsSearchPrompt(text) {
  return 'MAPS SEARCH TO WRITE: Read what this person wants to eat and write the single best Google Maps search for it. ' +
    '2 to 7 plain words, ending with "near me" unless they named a place (for example: spicy ramen takeout near me, or cheap tacos in Austin). ' +
    'Use only what they said; leave out anything that is not food, price, how they eat, or where. Reply with the search only: no quotes, no punctuation, no other words.\n\nWHAT THEY SAID:\n"""\n' +
    String(text || '').slice(0, 2000) + '\n"""';
}

/* The on-phone search for the Maps-first finish: the taps, with any food you typed or said yourself
   standing in for the craving, or for a Talk it out note, the word list alone. */
export function phoneQuery(taps, words) {
  const t = taps || {};
  if (!Object.keys(t).length) return spotFood(words);
  const said = spotFood(words);
  /* A typed craving is already your own words: only a food it doesn't name stands in for it. */
  const typed = t.craving && !FOOD_STEPS[1].choices.includes(t.craving) ? ' ' + t.craving.toLowerCase() + ' ' : '';
  const foods = FOODS.filter((f) => new RegExp('(^| )' + f + 's?( |$)').test(said) && !(typed && new RegExp(' ' + f + 's? ').test(typed)));
  if (!foods.length) return tapQuery(t);
  return tapQuery({ ...t, craving: foods.slice(0, 2).join(' ') });
}
