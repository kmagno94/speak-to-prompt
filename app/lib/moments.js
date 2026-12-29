/* 🃏 The opening hand (AGT-159 slice 1b): moments you might be in right now. Plain data and rules, no AI call, nothing new saved.
   from: the starter it belongs to (lib/starters.js), so a tapped moment lands in the same recents list, as that starter.
   card: what the card says. line: what goes in the words box if it's picked. kind: which deck follows (lib/duels.js BASE).
   first: the pair it opens with. skip: pairs that don't fit it. ask: the hint in the last box. hours / months: when it fits best. easy: fine for a first visit. */
export const MOMENTS = [
  { id: 'heat', from: 'writing', emoji: '🏠', kind: 'write', first: 'tone', easy: true, card: 'My landlord still hasn\'t fixed it.', line: 'Help me message my landlord about something that still isn\'t fixed.', ask: 'What\'s broken, and since when?' },
  { id: 'thanks', from: 'writing', emoji: '🎁', kind: 'write', first: 'smile', skip: ['tone', 'who'], easy: true, months: [12, 1], card: 'I owe someone a thank you.', line: 'Help me thank someone for something nice they did.', ask: 'Who is it, and what did they do?' },
  { id: 'no', from: 'writing', emoji: '🙅', kind: 'write', first: 'tone', card: 'I need to say no without being rude.', line: 'Help me turn someone down without hurting their feelings.', ask: 'Who is it, and what did they want?' },
  { id: 'toast', from: 'creative', emoji: '🥂', kind: 'write', first: 'tone', card: 'I have to give a toast. Help.', line: 'Help me write a toast.', ask: 'Who\'s it for, and one good story?' },
  { id: 'caption', from: 'creative', emoji: '📸', kind: 'write', first: 'nerve', card: 'Great photo. No idea what to write.', line: 'Help me write a caption for a photo.', ask: 'What\'s in the photo?' },
  { id: 'gift', from: 'creative', emoji: '🎂', kind: 'else', first: 'nerve', months: [11, 12], card: 'I need a gift and I\'m out of ideas.', line: 'Help me think of a gift for someone.', ask: 'Who\'s it for, and what are they into?' },
  { id: 'dinner', from: 'food', emoji: '🍝', kind: 'else', first: 'cook', easy: true, hours: [15, 20], card: 'It\'s almost dinner and there\'s no plan.', line: 'Help me figure out dinner tonight.', ask: 'What\'s in the kitchen, and who\'s eating?' },
  { id: 'groceries', from: 'food', emoji: '🛒', kind: 'plan', first: 'spend', card: 'Groceries cost too much lately.', line: 'Help me plan a week of meals that costs less.', ask: 'How many people, and any foods to skip?' },
  { id: 'letter', from: 'letter', emoji: '📬', kind: 'understand', first: 'explain', easy: true, card: 'I got a letter and it makes no sense.', line: 'Help me understand a letter I got in the mail.', ask: 'Who sent it? You can paste the letter to your AI after.' },
  { id: 'bill', from: 'letter', emoji: '🧾', kind: 'understand', first: 'use', card: 'This bill looks wrong.', line: 'Help me check a bill that looks wrong to me.', ask: 'What kind of bill, and what looks off?' },
  { id: 'scamtext', from: 'scam', emoji: '🚨', kind: 'understand', first: 'proof', card: 'A text says I owe money. Is it real?', line: 'Help me tell if a text saying I owe money is a scam. Tell me what not to tap.', ask: 'Who does it say it\'s from?' },
  { id: 'deal', from: 'scam', emoji: '🤨', kind: 'understand', first: 'proof', card: 'This deal looks too good to be true.', line: 'Help me tell if an online deal is a scam before I pay.', ask: 'What is it, and where did you see it?' },
  { id: 'hold', from: 'call', emoji: '📞', kind: 'ready', first: 'lead', hours: [8, 17], card: 'I have to call them and I don\'t want to.', line: 'Help me get ready for a phone call I keep putting off.', ask: 'Who are you calling, and what do you want?' },
  { id: 'refund', from: 'call', emoji: '💸', kind: 'ready', first: 'push', card: 'They owe me a refund.', line: 'Help me get a refund from a company.', ask: 'Which company, how much, and what happened?' },
  { id: 'talk', from: 'practice', emoji: '😬', kind: 'ready', first: 'push', card: 'There\'s a talk I\'ve been avoiding.', line: 'Help me get ready for a hard talk with someone.', ask: 'Who is it with, and what needs to be said?' },
  { id: 'interview', from: 'practice', emoji: '👔', kind: 'ready', first: 'lead', card: 'I have an interview coming up.', line: 'Help me get ready for a job interview.', ask: 'What\'s the job, and when is it?' },
  { id: 'doctor', from: 'appointment', emoji: '🩺', kind: 'ready', first: 'lead', card: 'Doctor\'s visit soon. I always forget to ask.', line: 'Help me write down what to ask at my next doctor\'s visit.', ask: 'What\'s the visit for?', skip: ['push'] },
  { id: 'fractions', from: 'homework', emoji: '✏️', kind: 'understand', first: 'explain', hours: [15, 21], months: [1, 2, 3, 4, 5, 9, 10, 11, 12], card: 'Homework help, and I forgot how it works.', line: 'Help me help my kid with homework.', ask: 'What grade, and what\'s the question?' },
  { id: 'move', from: 'health', emoji: '👟', kind: 'todo', first: 'pace', months: [1], card: 'I want to move more. For real this time.', line: 'Help me start moving more and stick with it.', ask: 'What do you like doing, and how much time?' },
  { id: 'money', from: 'money', emoji: '💰', kind: 'todo', first: 'plan', months: [1], card: 'Where does my money even go?', line: 'Help me see where my money goes and make a simple plan.', ask: 'What do you want to change first?' },
  { id: 'trial', from: 'money', emoji: '✂️', kind: 'todo', first: 'plan', card: 'I\'m paying for stuff I don\'t use.', line: 'Help me find and cancel things I pay for but don\'t use.', ask: 'Which ones do you already know about?' },
  { id: 'closet', from: 'home', emoji: '📦', kind: 'todo', first: 'pace', months: [1, 3, 4], card: 'One room has gotten out of hand.', line: 'Help me clean out a messy room.', ask: 'Which room, and how much time do you have?' },
  { id: 'wifi', from: 'tech', emoji: '📶', kind: 'fix', first: 'steps', easy: true, card: 'The wifi is acting up again.', line: 'Help me fix my wifi.', ask: 'What have you tried, and when did it start?' },
  { id: 'phone', from: 'tech', emoji: '📱', kind: 'fix', first: 'fixhow', card: 'My phone says it\'s full.', line: 'Help me free up space on my phone.', ask: 'Which phone, and what can\'t be deleted?' },
  { id: 'hosting', from: 'plans', emoji: '🎈', kind: 'plan', first: 'spend', months: [11, 12, 5, 6], card: 'I\'m hosting and I haven\'t started.', line: 'Help me plan a get-together at my place.', ask: 'When is it, and how many people?' },
  { id: 'trip', from: 'plans', emoji: '🧳', kind: 'plan', first: 'pace', months: [5, 6, 7, 8], card: 'We\'re going away. Nothing\'s planned.', line: 'Help me plan a trip.', ask: 'Where, when, and who\'s going?' },
  { id: 'inbox', from: 'work', emoji: '📥', kind: 'todo', first: 'pace', hours: [7, 17], card: 'Too much to do. Where do I start?', line: 'Help me sort out everything I have to do and pick what comes first.', ask: 'What\'s on the list, and what\'s due soonest?' },
  { id: 'raise', from: 'work', emoji: '📈', kind: 'ready', first: 'push', card: 'I think I deserve a raise.', line: 'Help me ask for a raise.', ask: 'What do you do, and what have you done lately?' },
  { id: 'test', from: 'school', emoji: '📚', kind: 'todo', first: 'plan', months: [4, 5, 10, 12], card: 'The test is soon and I\'m behind.', line: 'Help me study for a test I\'m behind on.', ask: 'What subject, and when is it?' }
];
export const HAND = 3;
export const momentOf = (id) => MOMENTS.find((m) => m.id === id) || null;
/* Does it fit right now? Only moments that name an hour or a month can. */
export function fits(m, now) {
  if (!m.hours && !m.months) return false;
  const h = now.getHours();
  return (!m.hours || (h >= m.hours[0] && h < m.hours[1])) && (!m.months || m.months.includes(now.getMonth() + 1));
}
/* 3 cards: one near something you've used, one that fits the day, one wild card. Never two from the same starter.
   tried: starter ids from the recents list, newest first. seen: ids already dealt this game, so Shuffle never repeats until it must. */
export function hand({ tried = [], seen = [], now = new Date(), rand = Math.random } = {}) {
  let left = MOMENTS.filter((m) => !seen.includes(m.id));
  if (new Set(left.map((m) => m.from)).size < HAND) left = MOMENTS.filter((m) => !seen.slice(-HAND).includes(m.id));   /* running low: anything but the hand on screen */
  const out = [], pick = (list) => { const ok = list.filter((m) => !out.some((o) => o.from === m.from)); if (ok.length && out.length < HAND) out.push(ok[Math.floor(rand() * ok.length)]); };
  if (!tried.length && !seen.length) { const easy = left.filter((m) => m.easy); for (let i = 0; i < HAND; i++) pick(easy); return out; }
  for (const t of tried) { const n = out.length; pick(left.filter((m) => m.from === t)); if (out.length > n) break; }
  pick(left.filter((m) => fits(m, now)));
  while (out.length < HAND) pick(left);
  return out;
}
