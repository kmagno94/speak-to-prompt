/* 🃏 This or That (AGT-159, v2.1.210): the deck and its rules. Plain data, no AI call, nothing saved.
   Each duel shows two tiny samples of a result, so people react to something instead of describing it.
   Kevin 12/28: adaptive, "maybe 3 feeler questions, and then go into the building", and the first card "like a broad one".
     0. A tapped moment (lib/moments.js) already knows its first pair and its kind.
     1. Your words say what kind of ask it is (lib/walk.js guessKind): straight to that kind's cards.
        They don't: a broad card first (BROAD), then one that narrows it (NARROW).
     2. Every pick brings its own follow-up (next), so two people with the same line can get different cards.
     3. MAX cards, then the sheet.
   said: your own words already settled it, so it's skipped. say: the line a pick adds to the words box. */
import { guessKind } from './walk.js';
export const MAX = 3, ENOUGH = 2;
export const DUELS = [
  /* steer: these find the kind of ask. Swapping one later would make the cards after it silly, so Back changes them. */
  { id: 'broad', steer: true, q: 'What are we up to?',
    a: { t: 'Make something', peek: '"Here it is, ready to go."', say: 'I want to make something', next: ['make'] },
    b: { t: 'Figure something out', peek: '"Okay, here\'s what\'s going on."', say: 'I want to figure something out', next: ['figure'] } },
  { id: 'make', steer: true, q: 'What would you love to end up with?',
    a: { t: 'Something to send', peek: '"Hi Dana, thank you so much for Saturday."', say: 'I want something ready to send or share', kind: 'write' },
    b: { t: 'Something to follow', list: ['1. Pick the day', '2. Text everyone', '3. Buy the cake'], say: 'I want a plan I can follow', kind: 'plan' } },
  { id: 'figure', steer: true, q: 'What would help most?',
    a: { t: 'Fix it', peek: '"First, unplug it. Now count to 30."', say: 'I need to fix something or get it working', kind: 'fix' },
    b: { t: 'Make sense of it', peek: '"Here\'s what that letter is really saying."', say: 'I want to make sense of something', kind: 'understand' } },

  { id: 'tone', q: 'Which sounds like you?', said: /\b(warm|formal|funny|friendly|professional|casual|firm|polite)\b/i,
    a: { t: 'Warm', peek: '"Thank you so much. It really meant a lot to us."', say: 'Tone: warm and personal', next: ['smile'] },
    b: { t: 'Straight to it', peek: '"Thanks for Saturday. Same time next month?"', say: 'Tone: short and direct', next: ['push'] } },
  { id: 'smile', q: 'What kind of warm?', said: /\b(funny|joke|sweet|heartfelt)\b/i,
    a: { t: 'Sweet', peek: '"You made my whole week."', say: 'Keep it sweet and sincere' },
    b: { t: 'A little funny', peek: '"I owe you a cake. Maybe two."', say: 'Make it a little funny' } },
  { id: 'push', q: 'How hard should it push?', said: /\b(firm|gentle|gently|urgent|asap|deadline)\b/i,
    a: { t: 'Easygoing', peek: '"Whenever you get a chance."', say: 'Keep it easygoing, no pressure' },
    b: { t: 'Firm', peek: '"I need this by Friday, please."', say: 'Be polite but firm' } },
  { id: 'length', q: 'How much is enough?', said: /\b(short|brief|long|page|paragraphs?|words)\b/i,
    a: { t: 'A few lines', lines: [90, 60], say: 'Length: a few lines' },
    b: { t: 'The full thing', lines: [90, 96, 84, 94, 70], say: 'Length: a full, finished piece' } },

  { id: 'steps', q: 'How should it walk you through?', said: /\b(step by step|one at a time)\b/i,
    a: { t: 'One step, then wait', peek: '"Unplug it. Tell me when that\'s done."', say: 'Give me one step at a time and wait for me' },
    b: { t: 'All the steps', list: ['1. Unplug it', '2. Wait 30 seconds', '3. Plug it back in'], say: 'Give me all the steps in one list' } },
  { id: 'fixhow', q: 'Which matters more?', said: /\b(quick\w*|fast\w*|safe\w*)\b/i,
    a: { t: 'Safest', peek: '"Try this first. Nothing gets erased."', say: 'Safest fix first, even if it takes longer', next: ['stuck'] },
    b: { t: 'Fastest', peek: '"Skip to this. It works most often."', say: 'Fastest fix first', next: ['depth'] } },
  { id: 'stuck', q: 'And if that doesn\'t work?', said: /\b(call|repair ?(?:man|person|shop)|replace)\b/i,
    a: { t: 'Tell me who to call', peek: '"Time for a pro. Here\'s what to tell them."', say: 'If it still doesn\'t work, tell me who to call and what to say' },
    b: { t: 'Keep trying', peek: '"Okay, next idea."', say: 'If it still doesn\'t work, give me the next thing to try' } },

  { id: 'explain', q: 'Which one clicks for you?', said: /\b(simple|simply|example|detail\w*)\b/i,
    a: { t: 'Like a friend would', peek: '"Think of it like a library card for your money."', say: 'Explain it in plain words with an everyday comparison', next: ['stick'] },
    b: { t: 'All the details', peek: '"There are three parts. The first is..."', say: 'Explain it with the full details', next: ['use'] } },
  { id: 'stick', q: 'What helps it stick?', said: /\b(quiz|test me|recap|summar\w*)\b/i,
    a: { t: 'A quick recap', peek: '"So, in one line: it\'s a bill, not a fine."', say: 'End with a one line recap' },
    b: { t: 'Quiz me', peek: '"Your turn. What happens if you ignore it?"', say: 'Ask me a couple of questions at the end to check I got it' } },
  { id: 'use', q: 'What will you do with it?', said: /\b(decide|deciding|choose|present|teach)\b/i,
    a: { t: 'Make a decision', peek: '"Here\'s what I\'d weigh before you say yes."', say: 'I need it to make a decision, so show me what matters most' },
    b: { t: 'Tell someone else', peek: '"Here\'s how to say it to your sister."', say: 'I need to explain it to someone else after' } },

  { id: 'plan', q: 'Which would you really use?', said: /\b(checklist|schedule|day by day|timeline)\b/i,
    a: { t: 'A checklist', list: ['☐ Pick the place', '☐ Text everyone', '☐ Buy the cake'], say: 'Give it to me as a checklist', next: ['spend'] },
    b: { t: 'A timeline', list: ['Mon: pick the place', 'Wed: text everyone', 'Fri: buy the cake'], say: 'Give it to me as a day by day timeline', next: ['pace'] } },
  { id: 'pace', q: 'What\'s your speed?', said: /\b(relaxed|rush\w*|asap|hurry|slow\w*)\b/i,
    a: { t: 'Take it easy', peek: '"One small thing a day."', say: 'Keep the pace easy, one small thing at a time' },
    b: { t: 'Get it done', peek: '"Three things today, done by noon."', say: 'Keep the pace quick, I want it done soon' } },
  { id: 'spend', q: 'What\'s the vibe?', said: /\$|\b(budget|cheap|splurge|afford)\b/i,
    a: { t: 'Keep it cheap', peek: '"Borrow it, share it, skip the fancy one."', say: 'Keep the cost low' },
    b: { t: 'Make it special', peek: '"This is the one part worth paying for."', say: 'Worth spending a bit to make it special', next: ['nerve'] } },

  { id: 'who', q: 'Who\'s going to see it?', said: /\bfor (?:my|me|him|her|them|us|our)\b|\bjust me\b/i,
    a: { t: 'Just me', peek: '"Rough is fine. I only need the gist."', say: 'It\'s just for me, so rough is fine' },
    b: { t: 'Other people', peek: '"Make it ready to send."', say: 'Other people will see it, so make it ready to share' } },
  { id: 'answer', q: 'How do you like your answers?', said: /\b(options|ideas|choices|compare|versions)\b/i,
    a: { t: 'Just pick for me', peek: '"Do this one. Here\'s why."', say: 'Give me one best answer and say why', next: ['depth'] },
    b: { t: 'Show me a few', list: ['1. The safe one', '2. The fun one', '3. The wild one'], say: 'Give me 3 different options to choose from', next: ['nerve'] } },
  { id: 'depth', q: 'What are you after?', said: /\b(learn|teach|understand how)\b/i,
    a: { t: 'Just the answer', peek: '"Get the blue one."', say: 'Get to the point, no background needed' },
    b: { t: 'Teach me', peek: '"Here\'s how to tell for yourself next time."', say: 'Teach me enough to do it myself next time' } },
  { id: 'nerve', q: 'How brave are we feeling?', said: /\b(creative|unusual|bold|traditional|classic|safe)\b/i,
    a: { t: 'Tried and true', peek: '"The classic. Nobody ever hated it."', say: 'Stick with what usually works' },
    b: { t: 'Surprise me', peek: '"Okay, hear me out..."', say: 'Be bold and surprise me' } },

  /* For the opening moments (lib/moments.js, slice 1b). */
  { id: 'cook', q: 'What sounds doable?', said: /\b(leftovers?|recipe|takeout|store)\b/i,
    a: { t: 'Use what\'s here', peek: '"Eggs, rice, that half onion. Done."', say: 'Use what I already have, no store run', next: ['answer'] },
    b: { t: 'Quick store run', peek: '"Five things. In and out."', say: 'A quick store run is fine, keep the list short', next: ['spend'] } },
  { id: 'proof', q: 'What do you want first?', said: /\b(red flags?|signs)\b/i,
    a: { t: 'Real or fake?', peek: '"Looks fake. Don\'t tap it."', say: 'Tell me first if it looks real or fake, and how sure you are' },
    b: { t: 'Show me the signs', peek: '"See the web address? That\'s one."', say: 'Show me the warning signs so I can spot the next one' } },
  { id: 'lead', q: 'What would help you most?', said: /\b(script|checklist)\b/i,
    a: { t: 'The exact words', peek: '"Hi, I\'m calling about my bill."', say: 'Give me the exact words to say' },
    b: { t: 'A short list', list: ['☐ What to ask', '☐ What to bring', '☐ What to write down'], say: 'Give me a short list to keep in front of me' } }
];
export const duelOf = (id) => DUELS.find((d) => d.id === id) || null;
/* What each kind asks, best first. A pick's own next comes before these. */
export const BASE = {
  write: ['tone', 'length', 'who', 'answer'],
  plan: ['plan', 'spend', 'who', 'answer'],
  fix: ['steps', 'fixhow', 'depth', 'answer'],
  understand: ['explain', 'stick', 'depth', 'answer'],
  else: ['answer', 'depth', 'nerve'],
  /* Only a moment names these two. ready: you're about to talk to someone. todo: a pile to get through. */
  ready: ['lead', 'push', 'answer', 'length'],
  todo: ['plan', 'pace', 'answer', 'depth']
};
/* Pairs that would be silly for a kind, even when a pick leads to one: nobody wants a doctor's visit to be cheap or special. */
export const SKIP = { ready: ['spend', 'nerve', 'plan', 'who', 'pace'], todo: ['spend', 'nerve', 'who'] };
/* 🎲 The wild card: one odd rule that shakes loose a fresh idea. It asks for an extra, never changes the real answer. */
export const WILD = ['costs nothing', 'takes 10 minutes', 'would make a 10 year old laugh', 'uses only what\'s already in the house', 'does the exact opposite of what most people do', 'your grandma would approve of'];
/* guessKind misses these, and "How brave are we feeling?" is a silly thing to ask about dead wifi. */
const BROKEN = /\b(keeps? \w+ing|slow|stuck|frozen|dead|leak\w*|error|crash\w*)\b/i;
const TELL = /\b(thank|congratulate|apologi[sz]e|invite|tell|ask) (?:my|our|the|him|her|them)\b/i;

/* run: the cards so far, [{ id, side, card }]. side: 'a' or 'b' = the pick, null = Neither, undefined = not answered yet.
   card: only on one written about your own ask (lib/duelcards.js), since it isn't in DUELS. */
export const cardOf = (r) => r.card || duelOf(r.id);
export const pickOf = (r) => (r.side ? cardOf(r)[r.side] : null);
export function kindFor(words, run = []) {
  const steered = run.map(pickOf).find((p) => p?.kind);
  if (steered) return steered.kind;
  const kind = guessKind(words);
  return kind !== 'else' ? kind : TELL.test(words) ? 'write' : BROKEN.test(words) ? 'fix' : kind;
}
/* The next card, from your words and every pick so far, or null when it's time for the sheet.
   moment: the opening card you tapped (lib/moments.js). It names the first pair and the kind, and pairs to leave out. */
export function nextDuel(words, run = [], moment = null) {
  if (run.length >= MAX) return null;
  if (!run.length && moment) return moment.first;
  const kind = moment ? moment.kind : kindFor(words, run), last = run.length ? pickOf(run[run.length - 1]) : null;
  if (!run.length && kind === 'else') return 'broad';
  const ids = [...(last?.next || []), ...(BASE[kind] || BASE.else)], skip = moment ? [...(SKIP[kind] || []), ...(moment.skip || [])] : [];
  return ids.find((id) => !skip.includes(id) && !run.some((r) => r.id === id) && !duelOf(id).said?.test(words)) || null;
}
/* How many cards this game looks like having, for the dots. */
export function cardCount(words, run = [], moment = null) {
  const all = run.map((r) => ({ ...r }));
  for (let id; (id = nextDuel(words, all, moment));) all.push({ id, side: null });
  return all.length;
}
/* The picks that count: a broad one steps aside once a narrower one, or cards about your own ask, say it better. */
export function notesOf(run) {
  const narrowed = run.some((r) => r.card || pickOf(r)?.kind);
  return run.map((r, i) => ({ i, id: r.id, steer: !!cardOf(r).steer, pick: pickOf(r) })).filter((n) => n.pick && !(narrowed && n.id === 'broad'));
}
/* What goes into the normal words box: your own words first and untouched, then a line for each pick.
   ask: a moment with the last box left empty, so the AI asks for what's missing. */
export const ASK_ME = 'Ask me for anything you need to know first.';
export function compose({ words = '', run = [], must = '', wild = '', ask = false }) {
  const end = (s) => s.trim().replace(/[.\s]+$/, '') + '.';
  return [words.trim(), ...notesOf(run).map((n) => end(n.pick.say)), must.trim() ? 'Get this right: ' + end(must) : ask && ASK_ME, wild && 'As a bonus, add one extra idea that ' + end(wild)].filter(Boolean).join('\n');
}
