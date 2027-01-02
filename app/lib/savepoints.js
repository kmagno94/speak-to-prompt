/* 💾 Save points (AGT-125, SPEC LOCKED 01/02): the rules on their own. A save point is one project's story: what it is,
   where it stands, what was decided and why, and what's still open. Turn one on and every prompt you build updates it.
   Plain functions, no page and no storage, so the unit tests and the live page share them. The state is in
   lib/savepoints.svelte.js, the calls are in app.js, the two prompts in lib/prompts.js.

   The text is plain lines under fixed labels, so a person can read it, edit it, and paste it into any AI:
     Right now:
     Movers are booked
     Still open:
     Getting the keys early
   An update is never a rewrite. The AI names lines to add, replace or remove, and changesFor() drops any change with a
   number nobody said, a line that isn't there, or a cut to Decided, Facts or Still open that the new words don't back. */
export const LIMIT = 3800;       /* characters each, the same as a My context piece */
export const NEAR = 3400;        /* past this, an update is asked to shorten finished items first */
export const MAX = 7;            /* the most that still fits a QR move with a full Pocket and the last 3 prompts: 8 full ones measured 121,372 of
                                    120,000 once the times were in (tests/pocket.test.mjs) */
const KEEP_MAX = MAX * 2;        /* Merge keeps everything from both devices; you can't make a new one until you're under MAX */
export const TITLE_MAX = 40;
const LINE_MAX = 600;
const DAY = 86400000;
export const QUIET_DAYS = 30, GRACE_DAYS = 14, LAST_DAYS = 3;

export const SECTIONS = [
  { key: 'what', label: 'What this is' },
  { key: 'now', label: 'Right now' },
  { key: 'decided', label: 'Decided, and why', short: 'Decided' },
  { key: 'facts', label: 'Facts to keep' },
  { key: 'open', label: 'Still open' },
  { key: 'failed', label: "What didn't work" },
  { key: 'how', label: 'How I like it' }
];
const KEYS = SECTIONS.map((s) => s.key);
export const SHORT = ['now', 'decided', 'open'];            /* what the sheet shows before See everything */
const GUARDED = ['decided', 'facts', 'open'];               /* never cut by the app on its own */
const WRITER_ORDER = ['now', 'facts', 'decided', 'open', 'what', 'failed', 'how'];

/* ---------- icons ---------- */
export const ICONS = ['build', 'move', 'home', 'party', 'trip', 'work', 'school', 'money', 'food', 'health', 'pet', 'fix', 'app', 'rocket', 'idea',
  'write', 'art', 'video', 'music', 'fit', 'garden', 'car', 'kids', 'gift', 'shop', 'event', 'game', 'coffee', 'paper', 'find'];
export const ICON_NAMES = { build: 'Hard hat', move: 'Moving box', home: 'House', party: 'Cake', trip: 'Paper plane', work: 'Briefcase', school: 'School', money: 'Money', food: 'Food',
  health: 'Health', pet: 'Pet', fix: 'Tools', app: 'App', rocket: 'Side hustle', idea: 'Idea', write: 'Writing', art: 'Art', video: 'Video', music: 'Music', fit: 'Workout',
  garden: 'Garden', car: 'Car', kids: 'Kids', gift: 'Gift', shop: 'Shopping', event: 'Event', game: 'Game', coffee: 'Coffee', paper: 'Paperwork', find: 'Research' };
/* Anything that isn't one of the 30 shows the floppy disk. */
export const iconId = (id) => (ICONS.includes(id) ? id : 'save');
/* With no key, simple word matches pick it. The first topic with the most hits wins. */
const ICON_WORDS = {
  move: /\b(?:mov(?:e|ing|ers?)|landlord|lease|new (?:place|apartment)|pack(?:ing)?|boxes)\b/gi,
  build: /\b(?:github|artifact|website|web ?site|landing page|repo|build(?:ing)?|deploy|prototype)\b/gi,
  party: /\b(?:party|birthday|cake|baby shower)\b/gi,
  trip: /\b(?:trip|travel|vacation|flights?|hotel|airbnb|itinerary|road trip|passport)\b/gi,
  pet: /\b(?:dogs?|cats?|puppy|kitten|vet|pets?)\b/gi,
  kids: /\b(?:kids?|son|daughter|toddler|baby|daycare)\b/gi,
  school: /\b(?:school|class|homework|exam|college|essay|semester|study(?:ing)?|teacher)\b/gi,
  money: /\b(?:money|debt|savings?|loan|taxes|invest(?:ing)?|credit card|paycheck)\b/gi,
  food: /\b(?:recipes?|dinner|meals?|cook(?:ing)?|grocer(?:y|ies)|restaurants?)\b/gi,
  health: /\b(?:doctor|sleep|anxiety|medicine|health|therapy|symptoms?)\b/gi,
  fit: /\b(?:workout|gym|running|marathon|lift(?:ing)?|exercise|fitness)\b/gi,
  garden: /\b(?:garden|plants?|yard|lawn|seeds?)\b/gi,
  car: /\b(?:car|truck|tires?|mechanic|oil change|brakes?)\b/gi,
  fix: /\b(?:fix|repair|broken|leak(?:ing)?|plumb(?:er|ing))\b/gi,
  app: /\b(?:app|shortcut|automation|code|software)\b/gi,
  rocket: /\b(?:side hustle|business|startup|launch|customers?|etsy)\b/gi,
  write: /\b(?:write|writing|blog|novel|book|newsletter|story)\b/gi,
  art: /\b(?:draw(?:ing)?|paint(?:ing)?|logo|design|art)\b/gi,
  video: /\b(?:videos?|youtube|film|tiktok|reels?)\b/gi,
  music: /\b(?:song|music|band|guitar|piano|album|playlist)\b/gi,
  gift: /\b(?:gifts?|presents?)\b/gi,
  shop: /\b(?:buy(?:ing)?|shopping|deals?|amazon)\b/gi,
  event: /\b(?:wedding|event|conference|meetup|reunion)\b/gi,
  game: /\b(?:games?|gaming|xbox|playstation|nintendo|d&d)\b/gi,
  coffee: /\b(?:coffee|espresso|roast(?:ing|ery)?|cafe)\b/gi,
  paper: /\b(?:forms?|paperwork|application|visa|insurance|contract|permit)\b/gi,
  find: /\b(?:research|compare|comparing|find out|look(?:ing)? into)\b/gi,
  work: /\b(?:work|job|boss|meeting|client|resume|interview|coworkers?)\b/gi,
  home: /\b(?:house|home|kitchen|bathroom|bedroom|renovat(?:e|ion)|furniture)\b/gi,
  idea: /\b(?:ideas?|brainstorm)\b/gi
};
export function iconFor(text) {
  let best = 'save', top = 0;
  for (const [id, re] of Object.entries(ICON_WORDS)) { const n = (String(text || '').match(re) || []).length; if (n > top) { top = n; best = id; } }
  return best;
}

/* ---------- the text layout ---------- */
const clean = (l) => String(l == null ? '' : l).replace(/^\s*(?:[-*•]\s+)+/, '').replace(/\s+/g, ' ').trim();
const bare = (l) => clean(l).toLowerCase().replace(/[’]/g, "'").replace(/[.!]+$/, '');
const LABELS = SECTIONS.map((s) => ({ key: s.key, re: new RegExp('^[\\s>*_#]*' + s.label.replace("'", "['’]").replace(', and why', '(?:, and why)?') + '(?:\\s*\\(exact\\))?[*_]*\\s*:[*_]*\\s*(.*)$', 'i') }));
export const blank = () => Object.fromEntries(KEYS.map((k) => [k, []]));

/* Text to sections. Words above the first label belong to What this is. */
export function readText(text) {
  const out = blank();
  let at = 'what';
  for (const raw of String(text || '').split(/\r?\n/)) {
    const hit = LABELS.find((l) => l.re.test(raw));
    if (hit) { at = hit.key; const rest = clean(raw.match(hit.re)[1]); if (rest) out[at].push(rest); continue; }
    const l = clean(raw);
    if (l) out[at].push(l);
  }
  return out;
}
/* Sections to text. Empty ones don't show. */
export function writeText(sections) {
  return SECTIONS.map((s) => ({ s, lines: ((sections && sections[s.key]) || []).map(clean).filter(Boolean) })).filter((x) => x.lines.length)
    .map((x) => x.s.label + ':\n' + x.lines.join('\n')).join('\n\n');
}
/* [{ n, key, text }] with n from 1: the line numbers an update talks about. */
export function numberedLines(text) {
  const s = readText(text), out = [];
  for (const k of KEYS) for (const t of s[k]) out.push({ n: out.length + 1, key: k, text: t });
  return out;
}

/* ---------- was it said? ---------- */
const WORDS = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15,
  sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
  first: 1, second: 2, third: 3, fourth: 4, fifth: 5, couple: 2, dozen: 12 };
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const digits = (t) => String(t || '').replace(/,(?=\d{3}\b)/g, '').match(/\d+(?:[.:/-]\d+)*/g) || [];
/* Every number in the words, also the spelled ones ("two bedroom", "nine hundred", "3k"), and the months, as m3 for March. */
export function numbersSaid(text) {
  const t = String(text || ''), out = new Set();
  const add = (n) => out.add(String(n));
  for (const d of digits(t)) { add(d); d.split(/[.:/-]/).forEach((p) => add(Number(p))); if (/^\d+[/-]\d/.test(d)) add('m' + parseInt(d, 10)); }
  for (const m of t.matchAll(/(\d+(?:\.\d+)?)\s?k\b/gi)) add(Math.round(Number(m[1]) * 1000));
  const w = t.toLowerCase().match(/[a-z]+|[^a-z\s-]/g) || [];
  for (let i = 0; i < w.length; i++) {
    const at = MONTHS.findIndex((m) => m === w[i] || (w[i].length >= 3 && w[i] !== 'may' && m.slice(0, w[i].length) === w[i] && w[i].length <= 4));
    if (at >= 0) add('m' + (at + 1));
    if (!Object.hasOwn(WORDS, w[i])) continue;
    let n = WORDS[w[i]];
    add(n);
    if (n >= 20 && n < 100 && WORDS[w[i + 1]] > 0 && WORDS[w[i + 1]] < 10) { n += WORDS[w[i + 1]]; add(n); i++; }
    if (w[i + 1] === 'hundred') { n *= 100; add(n); i++; }
    if (w[i + 1] === 'thousand') { n *= 1000; add(n); i++; }
  }
  return out;
}
/* Every number in this line is one the person said, and every month. A date like 3/21 counts when March and 21 were. */
const MONTH_RE = /\b(january|february|march|april|may(?=\s+\d)|june|july|august|september|october|november|december)\b/gi;
export function onlySaid(line, said) {
  if ([...String(line || '').matchAll(MONTH_RE)].some((m) => !said.has('m' + (MONTHS.indexOf(m[1].toLowerCase()) + 1)))) return false;
  return digits(line).every((d) => said.has(d) || (/[:/-]/.test(d) && d.split(/[:/-]/).every((p, i) => said.has(String(Number(p))) || (!i && said.has('m' + Number(p))))) || (/^\d+$/.test(d) && said.has(String(Number(d)))));
}
const SMALL = new Set('the a an and or but so to of in on for at by from with is are was were be been it its this that i i\'m im my me we we\'re our you your they he she not no yes do does did have has had will would can could just about now then there here as if up out'.split(' '));
const bigWords = (t) => String(t || '').toLowerCase().replace(/’/g, "'").match(/[a-z0-9][a-z0-9']*/g)?.map((w) => w.replace(/(?<=\d)(?:st|nd|rd|th)$/, '')).filter((w) => !SMALL.has(w) && (w.length > 2 || /\d/.test(w))) || [];

/* ---------- making one ---------- */
const json = (raw) => {
  const t = String(raw || '').replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, ''), a = t.indexOf('{'), b = t.lastIndexOf('}');
  try { const d = JSON.parse(a >= 0 && b > a ? t.slice(a, b + 1) : t); return d && typeof d === 'object' && !Array.isArray(d) ? d : null; } catch (e) { return null; }
};
const cleanTitle = (t) => clean(t).replace(/["“”*#]/g, '').replace(/[.!:]+$/, '').slice(0, TITLE_MAX).trim();
/* The AI's first version, checked: lines with a number nobody said are dropped. null when nothing usable came back. */
export function madeFrom(raw, words) {
  const d = json(raw);
  if (!d) return null;
  const said = numbersSaid(words), s = blank(), seen = new Set();
  for (const k of KEYS) for (const l of [].concat(d[k] == null ? [] : d[k])) {
    const t = typeof l === 'string' ? clean(l).slice(0, LINE_MAX) : '';
    if (!t || seen.has(bare(t)) || !onlySaid(t, said)) continue;
    seen.add(bare(t)); s[k].push(t);
  }
  if (!seen.size) return null;
  const title = typeof d.title === 'string' ? cleanTitle(d.title) : '';
  return { title: onlySaid(title, said) ? title : '', icon: iconId(d.icon), text: fitText(writeText(s)) };
}
/* No key, or the call failed: the person's own words with the date, and their answers. cut: it didn't all fit. */
export function plainFrom(words, answers, date) {
  const s = blank(), body = clean(words), facts = (answers || []).map((a) => clean(clean(a.question) + ' ' + clean(a.answer))).filter(Boolean);
  let room = LIMIT - 60;
  for (const f of facts) if (room - f.length - 1 > LIMIT / 2) { s.facts.push(f); room -= f.length + 1; }
  const head = date + ': ', short = body.length + head.length > room ? body.slice(0, room - head.length - 1).replace(/\s+\S*$/, '') + '…' : body;
  s.now.push(head + short);
  return { text: writeText(s), cut: short !== body || s.facts.length < facts.length };
}

/* ---------- updating one ---------- */
/* What an update may do. raw: the AI's answer. words: the new words and answers.
   Returns { text, added, changed, removed, note, full }. full: it would run past LIMIT, so nothing changed. */
export function applyChanges(text, raw, words) {
  const d = json(raw), same = { text, added: 0, changed: 0, removed: 0, note: '', full: false };
  if (!d) return null;
  const lines = numberedLines(text), fresh = new Set(bigWords(words)), said = new Set([...numbersSaid(words), ...numbersSaid(text)]);
  const at = (n) => lines.find((l) => l.n === parseInt(n, 10));
  const list = (v) => (Array.isArray(v) ? v : []).filter((x) => x != null);
  const out = { ...same };
  for (const r of list(d.replace)) {
    const l = at(r.line), t = clean(typeof r.text === 'string' ? r.text : '').slice(0, LINE_MAX);
    if (!l || l.gone || l.now || !t || bare(t) === bare(l.text) || !onlySaid(t, said)) continue;
    /* A guarded line changes only for something in the new words, so an update can't quietly shorten or drift it. */
    if (GUARDED.includes(l.key)) { const had = new Set(bigWords(l.text)); if (!bigWords(t).some((w) => fresh.has(w) && !had.has(w))) continue; }
    l.now = t; out.changed++;
  }
  for (const r of list(d.remove)) {
    const l = at(typeof r === 'object' ? r.line : r);
    if (!l || l.gone || l.now) continue;
    if (GUARDED.includes(l.key)) { const why = bigWords(typeof r === 'object' ? r.because : ''); if (!why.length || why.filter((w) => fresh.has(w)).length / why.length < 0.6) continue; }
    l.gone = true; out.removed++;
  }
  const s = blank(), seen = new Set();
  for (const l of lines) { const t = l.now || l.text; if (!l.gone && !seen.has(bare(t))) { seen.add(bare(t)); s[l.key].push(t); } }
  let first = '';
  for (const r of list(d.add)) {
    const t = clean(typeof r.text === 'string' ? r.text : '').slice(0, LINE_MAX);
    if (!KEYS.includes(r.section) || !t || seen.has(bare(t)) || !onlySaid(t, said)) continue;
    seen.add(bare(t)); s[r.section].push(t); out.added++; first = first || t;
  }
  if (!out.added && !out.changed && !out.removed) return same;
  const next = writeText(s);
  if (next.length > LIMIT && next.length >= String(text).length) return { ...same, full: true };
  const note = clean(d.note).replace(/[.]+$/, '');
  out.text = next;
  out.note = note && note.length <= 60 && onlySaid(note, said) ? note : short(first || (lines.find((l) => l.now) || {}).now || 'Tidied up', 48);
  return out;
}
/* No key: the words go under Right now with the date. full when they don't fit, and then nothing changes. */
export function addWords(text, words, date) {
  const s = readText(text);
  s.now.push(date + ': ' + clean(words));
  const next = writeText(s);
  return next.length > LIMIT ? { text, added: 0, changed: 0, removed: 0, note: '', full: true } : { text: next, added: 1, changed: 0, removed: 0, note: 'Your words, with the date', full: false };
}
export const short = (t, n) => { const s = clean(t); return s.length > n ? s.slice(0, n - 1).replace(/\s+\S*$/, '') + '…' : s; };

/* ---------- sending it ---------- */
/* Whole lines only, the sections that matter most first, until the room runs out. */
export function fitText(text, max = LIMIT) {
  const t = String(text || '');
  if (t.length <= max) return t;
  const s = readText(t), kept = blank();
  for (const k of WRITER_ORDER) for (const l of s[k]) { kept[k].push(l); if (writeText(kept).length > max) kept[k].pop(); }
  return writeText(kept);
}
export const SEND_HEAD = 'Where things stand:';
export const sendText = (p) => SEND_HEAD + '\n' + p.title + '\n\n' + p.text;

/* ---------- when one goes quiet ---------- */
/* p.used: made, continued, updated, edited or kept. p.warned: when the heads-up was first seen. p.again: when the last one was.
   due: show the heads-up. marked: it only says so in See all. gone: time's up. on: turned on, so it never goes. */
export function quiet(p, now = Date.now(), on = false) {
  if (on || now - p.used < QUIET_DAYS * DAY) return { state: 'fine', left: 0 };
  if (!p.warned) return { state: 'due', left: GRACE_DAYS };
  const left = Math.ceil((p.warned + GRACE_DAYS * DAY - now) / DAY);
  if (left <= 0) return { state: 'gone', left: 0 };
  return { state: left <= LAST_DAYS && !p.again ? 'due' : 'marked', left };
}
/* The heads-up is on screen: the 14 days start now, not before. */
export const seen = (p, now = Date.now()) => (!p.warned ? { ...p, warned: now } : quiet(p, now).left <= LAST_DAYS && !p.again ? { ...p, again: now } : p);
/* Any use starts the 30 days over. */
export function use(p, now = Date.now()) { const q = { ...p, used: now }; delete q.warned; delete q.again; return q; }
export const newest = (list) => [...(list || [])].sort((a, b) => b.used - a.used);
export const quietDays = (p, now = Date.now()) => Math.max(0, Math.floor((now - p.used) / DAY));
/* "3 days ago", counted in calendar days so last night is yesterday. */
export function ago(at, now = Date.now()) {
  const day = (x) => { const d = new Date(x); return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY); };
  const d = Math.max(0, day(now) - day(at));
  if (!d) return 'today';
  if (d === 1) return 'yesterday';
  if (d < 7) return d + ' days ago';
  if (d < 14) return 'last week';
  return d < 60 ? Math.floor(d / 7) + ' weeks ago' : Math.floor(d / 30) + ' months ago';
}

/* ---------- saved data ---------- */
const time = (v, or) => { const n = Number(v); return n > 0 && n < 4e12 ? Math.floor(n) : or; };
/* One saved or arriving save point, rebuilt in shape. null when there's nothing in it. move: the version before stays behind. */
export function tidyPoint(p, move = false, now = Date.now()) {
  if (!p || typeof p !== 'object' || Array.isArray(p) || typeof p.text !== 'string') return null;
  const whole = writeText(readText(p.text.slice(0, LIMIT * 3))), text = fitText(whole) || whole.slice(0, LIMIT - 1);
  if (!text) return null;
  const at = time(p.at, now), made = time(p.made, at), used = Math.min(time(p.used, at), now);
  const out = { id: typeof p.id === 'string' && /^[\w-]{1,40}$/.test(p.id) ? p.id : 'p' + Math.random().toString(36).slice(2, 10),
    point: true, title: typeof p.title === 'string' && cleanTitle(p.title) || 'Save point', icon: iconId(p.icon), text, made, at, used, n: Math.min(99999, Math.max(0, Math.floor(Number(p.n)) || 0)) };
  for (const k of ['warned', 'again']) { const v = time(p[k], 0); if (v) out[k] = Math.min(v, now); }
  if (!move && p.before && typeof p.before === 'object' && typeof p.before.text === 'string' && p.before.text.trim()) out.before = { text: fitText(writeText(readText(p.before.text.slice(0, LIMIT * 3)))), at: time(p.before.at, at), n: Math.max(0, Math.floor(Number(p.before.n)) || 0) };
  return out;
}
export function tidyPoints(list, move = false, now = Date.now()) {
  const ids = new Set(), out = [];
  for (const p of Array.isArray(list) ? list : []) {
    const t = tidyPoint(p, move, now);
    if (!t || out.length >= KEEP_MAX) continue;
    if (ids.has(t.id)) t.id += 'x' + out.length;
    ids.add(t.id); out.push(t);
  }
  return out;
}
export function parsePoints(raw, now = Date.now()) { try { return tidyPoints(JSON.parse(raw), false, now); } catch (e) { return []; } }
/* Move, Merge: everything from both. The same one on both sides keeps its newest words, and its newest time. */
export function mergePoints(mine, theirs, now = Date.now()) {
  const out = tidyPoints(mine, false, now);
  for (const t of tidyPoints(theirs, false, now)) {
    const i = out.findIndex((m) => m.id === t.id || (bare(m.title) === bare(t.title) && m.text === t.text));
    if (i < 0) { out.push(t); continue; }
    const win = t.at > out[i].at ? t : out[i], lose = win === t ? out[i] : t;
    out[i] = lose.used > win.used ? use({ ...win, id: out[i].id }, lose.used) : { ...win, id: out[i].id };
  }
  return newest(out).slice(0, KEEP_MAX);
}
