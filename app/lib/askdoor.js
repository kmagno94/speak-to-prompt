/* "Not sure what to ask?" (AGT-83, first slice): three tap questions about your week pick three
   hand-written ideas. No Gemini call, nothing saved. Tapping an idea puts its words in the box. */

export const QUESTIONS = [
  { q: 'What ate your time this week?', choices: ['Messages and email', 'Meals and shopping', 'Planning and schedules', 'Paperwork', 'School or work', 'Something else'] },
  { q: 'What\'s coming up that you\'re dreading?', choices: ['An appointment', 'A trip', 'A hard talk', 'A deadline', 'A bill or form', 'Nothing'] },
  { q: 'What do you keep putting off?', choices: ['Cleaning out stuff', 'A letter or email', 'Learning something', 'Planning a trip', 'Money questions', 'Nothing'] }
];

/* for: the answers that pick this idea. get: one line on what comes back. text: what goes in the box. */
export const IDEAS = [
  { id: 'inbox', for: ['Messages and email'], title: 'Catch up on messages', get: 'Short replies you can send right away', text: 'Help me catch up on messages and email. Ask me to paste or describe the ones waiting on me, then write a short, friendly reply for each.' },
  { id: 'meals', for: ['Meals and shopping'], title: 'Dinners for this week', get: 'A simple menu and one shopping list', text: 'Plan easy dinners for this week. Ask me who I\'m feeding, what we won\'t eat, and my budget, then give me a menu and one shopping list.' },
  { id: 'week', for: ['Planning and schedules'], title: 'Sort out my week', get: 'A day by day plan that fits real life', text: 'Help me sort out my week. Ask me what has to happen and when I\'m free, then make a simple day by day plan with some breathing room.' },
  { id: 'paper', for: ['Paperwork'], title: 'Get through the paperwork', get: 'What to do first, in plain words', text: 'Help me get through a pile of paperwork. Ask me what\'s in it, then tell me what to do first, any deadlines to check, and what I can safely set aside.' },
  { id: 'study', for: ['School or work'], title: 'Break down a big task', get: 'Small steps with a time for each', text: 'Help me break down a school or work task that is eating my time. Ask me what it is and when it\'s due, then give me small steps with a rough time for each.' },
  { id: 'visit', for: ['An appointment'], title: 'Get ready for an appointment', get: 'Questions to ask and what to bring', text: 'Help me get ready for an appointment. Ask me what it\'s for and what has been going on, then give me the best questions to ask and what to bring.' },
  { id: 'pack', for: ['A trip'], title: 'Trip checklist', get: 'What to pack and sort before you go', text: 'Help me get ready for a trip. Ask me where, when, how long, and who is going, then give me a packing list and the things to sort out before I leave.' },
  { id: 'talk', for: ['A hard talk'], title: 'Practice a hard talk', get: 'Calm opening words and likely replies', text: 'Help me get ready for a hard conversation. Ask me who it\'s with and what I need to say, then give me a calm way to open, likely replies, and how to answer them.' },
  { id: 'due', for: ['A deadline'], title: 'Beat a deadline', get: 'A catch up plan counting back from the date', text: 'I have a deadline coming and I\'m dreading it. Ask me what\'s due, when, and how far I am, then make a plan that counts back from the date.' },
  { id: 'bill', for: ['A bill or form'], title: 'Make sense of a bill or form', get: 'What it means and what to do next', text: 'Help me with a bill or form I\'m dreading. Ask me to type out the confusing part without account numbers, then explain it in plain words and tell me what to do next.' },
  { id: 'declutter', for: ['Cleaning out stuff'], title: 'Clear out one space', get: '15 minute rounds and keep or toss rules', text: 'Help me clean out stuff I keep putting off. Ask me which space and how much time I have, then give me 15 minute rounds and simple keep, donate, or toss rules.' },
  { id: 'letter', for: ['A letter or email'], title: 'Write that letter', get: 'A finished draft you can edit', text: 'Help me write a letter or email I keep putting off. Ask me who it\'s to and what I want to happen, then write a short draft I can edit.' },
  { id: 'learn', for: ['Learning something'], title: 'Start learning it', get: 'A first week plan with tiny sessions', text: 'Help me start learning something I keep putting off. Ask me what it is and what I already know, then plan my first week in 20 minute sessions.' },
  { id: 'tripplan', for: ['Planning a trip'], title: 'Rough out a trip', get: 'A simple plan with a rough budget', text: 'Help me start planning a trip. Ask me about dates, budget, and what we enjoy, then give me a simple day by day plan with rough costs.' },
  { id: 'money', for: ['Money questions'], title: 'Ask a money question', get: 'Plain answers and what to check', text: 'I have money questions I keep putting off. Ask me what\'s on my mind without account numbers, then explain my options in plain words and what I should double check.' },
  /* everyday defaults: used when the answers pick fewer than three ideas */
  { id: 'dinner', for: [], title: 'What\'s for dinner?', get: 'Three meals from what you have', text: 'Give me three dinner ideas from what I already have. Ask me what\'s in my kitchen and how much time I have.' },
  { id: 'explain', for: [], title: 'Explain it simply', get: 'A clear answer with an everyday example', text: 'Explain something I\'ve been curious about in plain words with an everyday example. Ask me what it is first.' },
  { id: 'message', for: [], title: 'Say it nicely', get: 'Two friendly ways to word a message', text: 'Help me word a message so it comes across kind and clear. Ask me who it\'s for and what I mean to say, then give me two versions.' }
];

export const SHOWN = 3;

/* One idea per answer, in question order, then the everyday defaults. Never the same one twice. */
export function pickIdeas(answers = []) {
  const out = [];
  for (const a of answers) {
    const hit = IDEAS.find((i) => i.for.includes(a) && !out.includes(i));
    if (hit) out.push(hit);
  }
  for (const i of IDEAS) if (!i.for.length && !out.includes(i)) out.push(i);
  return out.slice(0, SHOWN);
}
