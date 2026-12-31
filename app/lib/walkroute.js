/* 🚶 Walk with Pal (AGT-297, slice 4): which leading question comes next. Plain rules on the phone, no AI call.
   1. Your words pick a topic, and that starter's own questions get asked (starters.js), minus any you already answered.
   2. Each answer, tapped or typed, can change the next question (BRANCHES).
   Still 2 questions at most, and only 1 when you already said a lot. */
import { CATEGORIES } from './starters.js';

export const MAX_ASKS = 2;
const LOTS = 9;   // this many words is already a detailed request
const count = (t) => (String(t || '').match(/[\p{L}\p{N}][\p{L}\p{N}'’]*/gu) || []).length;
export const starterOf = (id) => CATEGORIES.find((c) => c.id === id) || null;

/* The real-life starters, as tiles under the six picks. Their questions come first, then one last screen (lib/walkstart.js). */
export const MOMENTS = [
  { id: 'letter' },
  { id: 'scam' },
  { id: 'call' },
  { id: 'practice' },
  { id: 'appointment' },
  { id: 'homework' }
];

/* 📚 Show all starters (slice 7): every other starter, in this order, then any new one in starters.js by itself.
   Left out: Not sure yet (Something else covers it), Find food (Find something does), and the dev-only one. */
const ORDER = ['health', 'money', 'home', 'food', 'tech', 'shortcut', 'writing', 'plans', 'creative', 'work', 'school'];
const rank = (c) => (ORDER.indexOf(c.id) + 1) || ORDER.length + 1;
export const MORE_STARTERS = CATEGORIES.filter((c) => c.id !== 'general' && !c.door && !c.dev && !MOMENTS.some((m) => m.id === c.id)).sort((a, b) => rank(a) - rank(b));

/* Topics your words can point to, best first. kinds: the picks each one fits. */
const ROUTES = [
  { id: 'scam', kinds: ['understand', 'else'], re: /\b(scam\w*|phishing|suspicious (?:text|email|message|call))\b/i },
  { id: 'homework', kinds: ['understand', 'else'], re: /\bhomework\b/i },
  { id: 'money', kinds: ['understand', 'plan', 'fix', 'else'], re: /\b(budget\w*|debt|credit cards?|savings?|save money|spending|loans?|overspend\w*)\b/i },
  { id: 'work', kinds: ['plan', 'else'], re: /\b(raise|interview|resume|job|jobs|career|cowork\w+|promotion)\b/i },
  { id: 'school', kinds: ['understand', 'plan', 'else'], re: /\b(study\w*|exam|class|course|finals|midterm)\b/i },
  { id: 'food', kinds: ['plan', 'else'], re: /\b(meals?|cook\w*|recipes?|groceries|meal prep)\b/i },
  { id: 'health', kinds: ['plan', 'else'], re: /\b(work(?:ing)? ?out|exercis\w*|fitness|gym|sleep better|walk more)\b/i },
  { id: 'home', kinds: ['plan', 'else'], re: /\b(declutter\w*|chores|closet|garage|clean(?:ing)? (?:up|out|the))\b/i },
  { id: 'tech', kinds: ['else'], re: /\b(iphone|ipad|laptop|computer|wi-?fi|printer|tablet)\b/i }
];
export function topicFor(kind, words) { return ROUTES.find((r) => r.kinds.includes(kind) && r.re.test(String(words || '')))?.id || ''; }

/* Your own words already answered it, so it's skipped. */
const SAID = {
  'scam:It says it\'s from': /\b(bank|card|post office|usps|ups|fedex|delivery|government|irs|company|amazon|apple|microsoft)\b/i,
  'scam:Did I click or reply': /\b(click\w*|repl(?:y|ied)|gave|sent (?:them|money)|paid|didn['’]?t)\b/i,
  'letter:Who sent it': /\b(insurance|landlord|school|government|irs|medicare|social security|bank|hospital|from)\b/i,
  'letter:What I need': /\b(reply|respond|dispute|understand|explain|pay|cancel|means?)\b/i,
  'call:Who I\'m calling': /\b(phone company|internet|gym|subscription|bank|card|insurance|store|cable|doctor)\b/i,
  'call:What I want': /\b(cancel|dispute|refund|lower|fix)\b/i,
  'practice:The talk is with': /\b(boss|manager|landlord|roommate|doctor|mom|dad|mother|father|sister|brother|son|daughter|husband|wife|friend)\b/i,
  'practice:What I want from it': /\b(raise|more money|boundar\w+|say no|apologi[sz]e|fixed)\b/i,
  'appointment:Appointment': /\b(doctor|dentist|vet|teacher|mechanic|specialist)\b/i,
  'appointment:When it started': /\b(since|ago|routine|check-?up|yesterday|last (?:week|month|year))\b/i,
  'appointment:Tried so far': /\b(tried|already)\b/i,
  'homework:Grade': /\b(kindergarten|grade|grader|middle school|high school)\b/i,
  'homework:Subject': /\b(math|algebra|geometry|reading|writing|science|biology|chemistry|history|social studies)\b/i,
  'money:My goal': /\b(pay off|debt|save|saving|budget|invest\w*|cut)\b/i,
  'money:What makes it hard': /\b(because|impulse|takeout|subscriptions?|too many)\b/i,
  'work:What I want': /\b(raise|interview|resume|offers?|promotion|cowork\w+)\b/i,
  'work:Where I am': /\b(new job|current job|job hunting|freelanc\w+|part time|unemployed|laid off)\b/i,
  'school:What I want': /\b(study|paper|essay|exam|test|presentation|notes)\b/i,
  'school:Class or topic': /\b(math|science|biology|chemistry|history|english|spanish|programming|networking|statistics|nursing)\b/i,
  'food:What I want': /\b(meal plan|meals for|meal prep|recipe|bake)\b/i,
  'food:Limits': /\b(vegetarian|vegan|allerg\w+|gluten|quick|for one|family of|protein)\b/i,
  'health:My goal': /\b(work(?:ing)? ?out|exercis\w*|sleep|5k|walk)\b/i,
  'health:What gets in the way': /\b(no time|busy|injur\w+|tired|motivat\w+)\b/i,
  'home:What I want': /\b(declutter\w*|chores|closet|garage|clean\w*)\b/i,
  'home:Time I have': /\b(minutes?|hours?|weekend|today|tomorrow|saturday|sunday)\b/i,
  'shortcut:What it should do': /\b(remind\w*|send|texts?|save|open|play|turn (?:on|off)|log)\b/i,
  'shortcut:What sets it off': /\b(when|every (?:day|morning|night|week)|tap|arrive|leave|connects?)\b/i,
  'shortcut:Building it on': /\b(iphone|ipad|mac|macbook)\b/i,
  'tech:What I want': /\b(set ?up|fix|broken|learn|back ?up|storage|slow)\b/i,
  'tech:Devices': /\b(iphone|ipad|mac|macbook|windows|android)\b/i
};

/* Answers that change the next question. on: the topics or picks it fits. when: read against everything said so far,
   tapped or typed. why: the line under the question, so people see Pal was listening. */
const BRANCHES = [
  { id: 'debt', on: ['money'], when: /\bdebt|credit cards?|loans?\b/i, why: 'You mentioned debt, so this one helps most.', q: 'What kind of debt is it?', say: 'Kind of debt', choices: ['Credit cards', 'Student loans', 'A car loan', 'Medical bills', 'A mix'], hit: /credit cards?|student loans?|car loan|medical/i },
  { id: 'saving', on: ['money'], when: /\bsav(?:e|ing|ings)\b|big purchase/i, why: 'You want to save, so a date helps.', q: 'When do you want to have it by?', say: 'By when', choices: ['In a few months', 'This year', 'Next year', 'No rush'], hit: /\b(by|months?|years?)\b/i },
  { id: 'interview', on: ['work'], when: /\binterview/i, why: 'You mentioned an interview, so Pal wants the hard part.', q: 'What part worries you most?', say: 'What worries me', choices: ['Talking about myself', 'Hard questions', 'Pay talk', 'What to ask them', 'Nerves'], hit: /\b(nervous|worried|worries)\b/i },
  { id: 'offers', on: ['work'], when: /\boffers?\b/i, why: 'You mentioned an offer, so this one helps most.', q: 'What matters most to you?', say: 'What matters most', choices: ['Pay', 'Hours', 'Room to grow', 'Close to home', 'The people'], hit: /\b(matters|important|care about)\b/i },
  { id: 'raise', on: ['work'], when: /\braise\b/i, why: 'You want a raise, so Pal needs your best proof.', q: 'What\'s your best reason?', say: 'My best reason', choices: ['I took on more work', 'I did a big project', 'It\'s been a long time', 'Others get paid more'], hit: /\bbecause\b/i },
  { id: 'exam', on: ['school'], when: /\b(test|exam|finals|midterm)\b/i, why: 'You have a test, so timing helps.', q: 'When is the test?', say: 'Test date', choices: ['Tomorrow', 'This week', 'Next week', 'This month', 'Not sure'], hit: /\b(tomorrow|today|week|month|(?:mon|tues|wednes|thurs|fri|satur|sun)day)\b/i },
  { id: 'injury', on: ['health'], when: /\b(injur\w+|hurts?|pain|surgery)\b/i, why: 'You mentioned an injury, so Pal will keep it gentle.', q: 'What should it go easy on?', say: 'Go easy on', choices: ['Knees', 'Back', 'Shoulders', 'Feet or ankles', 'I need to ask my doctor'], hit: /\b(knees?|back|shoulders?|ankles?|feet)\b/i },
  { id: 'trip', on: ['plan'], when: /\b(trip|vacation|travel\w*)\b/i, why: 'It\'s a trip, so this one helps most.', q: 'Who\'s going?', say: 'Who is going', choices: ['Just me', 'Two of us', 'Family with kids', 'A group of friends'], hit: /\b(just me|solo|family|kids|friends|wife|husband|\d+ (?:people|of us))\b/i },
  { id: 'party', on: ['plan'], when: /\b(party|birthday|shower|reunion|event|graduation|graduating)\b/i, why: 'It\'s a get-together, so a number helps.', q: 'How many people?', say: 'How many people', choices: ['Under 10', '10 to 20', '20 to 50', 'More than 50'], hit: /\b(\d+ (?:people|guests|kids|friends)|just (?:us|family))\b/i },
  { id: 'move', on: ['plan', 'home'], when: /\b(?:a|my|our) move\b|\bmoving\b/i, why: 'You\'re moving, so this one helps most.', q: 'How far are you moving?', say: 'How far', choices: ['Same town', 'Same state', 'Across the country', 'Not sure yet'], hit: /\b(same town|across|to [A-Z])/ },
  { id: 'tone', on: ['write'], when: /\b(complain\w*|apolog\w+|tough|sorry|landlord|quit|resign\w*)\b/i, why: 'This one could be touchy, so how it sounds matters.', q: 'How should it sound?', say: 'Tone', choices: ['Warm', 'Firm but polite', 'Short and direct', 'Very formal'], hit: /\b(warm|firm|polite\w*|formal|friendly|direct)\b/i },
  { id: 'clicked', on: ['scam'], when: /\bclicked\b/i, why: 'You clicked, so Pal wants to keep you safe.', q: 'What happened after you clicked?', say: 'After I clicked', choices: ['Nothing I noticed', 'I typed a password', 'I typed card info', 'Something downloaded'], hit: /\b(password|card info|download\w*)\b/i },
  { id: 'gym', on: ['call'], when: /\bcancel/i, why: 'You want to cancel, so Pal can get ready for pushback.', q: 'Have you tried to cancel before?', say: 'Tried to cancel', choices: ['No, first time', 'Yes, they talked me out of it', 'Yes, they kept charging me'], hit: /\b(tried|already|again)\b/i }
];
export const allBranches = () => BRANCHES;

/* One starter's questions, in the shape the walk asks them. */
const topicAsks = (id, words) => (starterOf(id)?.questions || [])
  .filter((q) => !SAID[id + ':' + q.say]?.test(words))
  .map((q) => ({ key: id + ':' + q.say, q: q.q, say: q.say, choices: q.choices.slice(0, 6), also: q.also, typed: q.typed }));

/* The next leading question, or null when Pal has enough.
   pool: the pick's own follow-ups (lib/walk.js), used when no topic fits. start: you tapped what it is, so only its own
   questions (the pool) and what they lead to count. asked: the ones already on the walk, in order. */
export function nextAsk({ kind, topic = '', start = '', words, answers = {}, asked = [], pool = [] }) {
  const own = String(words || ''), max = count(own) >= LOTS && !topic && !start ? 1 : MAX_ASKS;
  if (asked.length >= max) return null;
  const id = topic || (start ? '' : topicFor(kind, own)), used = new Set(asked.map((a) => a.key)), names = new Set(asked.map((a) => a.say));
  const all = [start, own, ...asked.map((a) => answers[a.key] || '')].join('\n');
  const list = (id ? topicAsks(id, own) : pool).filter((a) => !used.has(a.key) && !names.has(a.say));
  /* First comes the topic's own question. After that, or when your words covered them all, what you said decides. */
  const b = (asked.length || !list.length) && BRANCHES.find((x) => x.on.includes(id || kind) && x.when.test(all) && !x.hit.test(all) && !used.has('b:' + x.id));
  if (b) return { key: 'b:' + b.id, q: b.q, say: b.say, choices: b.choices, why: b.why };
  return list[0] || null;
}

/* A tapped tile brings its starter's extras: what to ask the AI for, and any safety line that goes with an answer. */
export function momentLines(topic, asks, answers) {
  const cat = starterOf(topic), out = [];
  if (!cat) return out;
  for (const a of asks) {
    const said = answers[a.key];
    const more = said && (a.choices.includes(said) ? a.also?.[said] : a.typed);
    if (more) out.push(more);
  }
  return cat.ask ? [...out, cat.ask] : out;
}
