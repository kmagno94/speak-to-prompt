/* 🚶 Walk with Pal, taps first (AGT-297 slice 6, v2.1.205). Kevin 12/27: "leading questions with choice of any of the options
   so that my parents can have an easy route to what they want. The less friction to the answer the better."
   What each of the six picks offers to tap, the questions each tap leads to (2 at most), and the last screen, which is
   one tap to pass. Every screen still has the box and Talk it out. Plain data, no AI call.
   q: the question. say: how the answer is written into the words box. asks: this tap's own questions, best first
   (lib/walkroute.js can still swap the second one for what you said). need: the thing itself has to come from them.
   id: fixed for good, since ⭐ Your usuals saves it (walk:write-thanks). Change a label any time, never an id. */
const Q = {
  who: { q: 'Who\'s it for?', say: 'Who it\'s for', choices: ['Family', 'A friend', 'A neighbor', 'Someone who helped me', 'My church or group'] },
  office: { q: 'Who\'s it for?', say: 'Who it\'s for', choices: ['A company', 'My landlord', 'My doctor\'s office', 'A school', 'The city or government'] },
  purpose: { q: 'What should it do?', say: 'What it should do', choices: ['Ask for something', 'Say no nicely', 'Share some news', 'Answer someone', 'Set up a time'] },
  thanks: { q: 'What are you thanking them for?', say: 'Thanking them for', choices: ['A gift', 'Their help', 'A meal or a visit', 'Being there for me'] },
  feel: { q: 'How should it feel?', say: 'How it should feel', choices: ['Sweet', 'Funny', 'Short and simple', 'From the heart'] },
  post: { q: 'What\'s it about?', say: 'What it\'s about', choices: ['Family news', 'A photo', 'An event', 'A question for people'] },
  sender: { q: 'Who sent it?', say: 'Who sent it', choices: ['Insurance', 'A doctor or hospital', 'A bank or card', 'A bill or company', 'Government office'] },
  todo: { q: 'What do you want to know?', say: 'What I want to know', choices: ['What it means', 'What I have to do', 'If it looks right', 'How to answer it'] },
  medical: { q: 'What\'s it about?', say: 'What it\'s about', choices: ['A test result', 'A medicine', 'A health problem', 'A procedure'] },
  works: { q: 'What\'s it about?', say: 'What it\'s about', choices: ['My phone or computer', 'Money', 'Benefits like Medicare', 'Something at home'] },
  explain: { q: 'How should it be explained?', say: 'How to explain it', choices: ['Short and simple', 'Step by step', 'With an example', 'With all the details'] },
  phone: { q: 'Which phone is it?', say: 'My phone', choices: ['iPhone', 'Android or Samsung', 'Not sure'] },
  phoneWrong: { q: 'What do you need?', say: 'What I need', choices: ['Make the words bigger', 'It\'s full or slow', 'An app won\'t work', 'Calls or texts', 'Photos'] },
  computer: { q: 'Which computer is it?', say: 'My computer', choices: ['Windows', 'Mac', 'Not sure'] },
  computerWrong: { q: 'What\'s going on?', say: 'What\'s going on', choices: ['It\'s slow', 'A scary pop-up', 'It won\'t turn on', 'It won\'t print', 'I can\'t find a file'] },
  wifiWrong: { q: 'What\'s going on?', say: 'What\'s going on', choices: ['Nothing connects', 'One thing won\'t connect', 'It\'s slow', 'I forgot the password', 'Setting up a new one'] },
  tvWrong: { q: 'What\'s going on?', say: 'What\'s going on', choices: ['No picture', 'No sound', 'The remote', 'I can\'t find a show or app', 'Setting up a new one'] },
  account: { q: 'Which account?', say: 'Which account', choices: ['Email', 'Apple', 'Google', 'Facebook', 'Bank'] },
  accountWrong: { q: 'What happened?', say: 'What happened', choices: ['I forgot the password', 'I\'m locked out', 'I think someone got in', 'I want it safer'] },
  house: { q: 'What needs fixing?', say: 'What needs fixing', choices: ['Sink or toilet', 'An appliance', 'Heat or air', 'Lights or outlets', 'A door or lock'] },
  tried: { q: 'What have you tried so far?', say: 'Tried so far', choices: ['Nothing yet', 'Turned it off and on', 'Looked it up', 'Asked someone'] },
  trip: { q: 'What kind of trip?', say: 'Kind of trip', choices: ['Seeing family', 'The beach', 'A city', 'Parks and nature', 'Not sure yet'] },
  when: { q: 'When is it?', say: 'When', choices: ['This week', 'This month', 'In a few months', 'This year', 'Not sure yet'] },
  meals: { q: 'Anything to work around?', say: 'What to work around', choices: ['Quick and easy', 'Low salt', 'Low sugar', 'Cooking for one or two', 'Feeding a family'] },
  week: { q: 'What do you want time for?', say: 'What I want time for', choices: ['Chores', 'Appointments', 'Exercise', 'Family', 'Rest'] },
  project: { q: 'What kind of project?', say: 'Kind of project', choices: ['Clear out clutter', 'Garden or yard', 'Paint or decorate', 'Repairs'] },
  decide: { q: 'What\'s it about?', say: 'What it\'s about', choices: ['Something to buy', 'Money', 'My health', 'My home', 'Family'] },
  hard: { q: 'What makes it hard?', say: 'What makes it hard', choices: ['Too many choices', 'What it costs', 'Not sure who to trust', 'I might regret it'] },
  ideas: { q: 'Ideas for what?', say: 'Ideas for', choices: ['A gift', 'Dinner', 'Time with the kids', 'A hobby', 'My home'] },
  money: { q: 'What would help most?', say: 'What would help most', choices: ['Lower a bill', 'Make a budget', 'Pay off debt', 'Save for something', 'Check a charge'] },
  health: { q: 'What do you want to work on?', say: 'What I want to work on', choices: ['Eat better', 'Sleep better', 'Move more', 'Remember my medicines', 'Worry less'] },
  learn: { q: 'What do you want to learn?', say: 'What I want to learn', choices: ['My phone or computer', 'Cooking', 'A language', 'Music', 'History'] },
  fun: { q: 'What sounds fun?', say: 'What sounds fun', choices: ['A trivia game', 'A story', 'Some jokes', 'A puzzle', 'Memories to talk about'] }
};
const LETTER = { q: 'What does it say?', sub: 'Paste it, or tell Pal. Leave out account numbers.', need: 'letter' };

export const STARTS = {
  write: { q: 'What do you want to write?', say: 'What it is', picks: [
    { id: 'thanks', label: 'A thank you note', asks: ['who', 'thanks'] },
    { id: 'message', label: 'A text or email', asks: ['who', 'purpose'] },
    { id: 'card', label: 'A birthday or holiday card', asks: ['who', 'feel'] },
    { id: 'letter', label: 'A letter', asks: ['office', 'purpose'] },
    { id: 'complaint', label: 'A complaint', asks: ['office'] },
    { id: 'post', label: 'A Facebook post', asks: ['post', 'feel'] } ] },
  understand: { q: 'What do you want to understand?', say: 'What it is', picks: [
    { id: 'letter', label: 'A letter or bill', asks: ['sender', 'todo'], more: LETTER },
    { id: 'message', label: 'A message I got', asks: ['todo'], more: { ...LETTER, sub: 'Paste it, or tell Pal. Don\'t tap its links.', need: 'message' } },
    { id: 'doctor', label: 'Something my doctor said', asks: ['medical', 'explain'], more: { q: 'What did they say?', sub: 'Paste it, or say what you remember.', need: 'details' } },
    { id: 'news', label: 'Something in the news', asks: ['explain'], more: { q: 'What\'s the story?', sub: 'A few words is plenty.', need: 'story' } },
    { id: 'word', label: 'A word or saying', asks: ['explain'], more: { q: 'Which word or saying?', sub: 'Say it or type it.', need: 'word or saying' } },
    { id: 'how', label: 'How something works', asks: ['works', 'explain'], more: { q: 'How what works?', sub: 'A few words is plenty.', need: 'question' } } ] },
  fix: { q: 'What needs fixing or setting up?', say: 'What it is', picks: [
    { id: 'phone', label: 'My phone', asks: ['phone', 'phoneWrong'] },
    { id: 'computer', label: 'My computer', asks: ['computer', 'computerWrong'] },
    { id: 'wifi', label: 'Wi-Fi or internet', asks: ['wifiWrong', 'tried'] },
    { id: 'tv', label: 'The TV', asks: ['tvWrong', 'tried'] },
    { id: 'account', label: 'A password or account', asks: ['account', 'accountWrong'], more: { sub: 'Never put the password itself here. Or tap That\'s it.' } },
    { id: 'home', label: 'Something at home', asks: ['house', 'tried'] } ] },
  plan: { q: 'What are you planning?', say: 'What it is', picks: [
    { id: 'trip', label: 'A trip', asks: ['trip', 'when'] },
    { id: 'party', label: 'A birthday or party', asks: ['when'] },
    { id: 'meals', label: 'Meals for the week', asks: ['meals'] },
    { id: 'week', label: 'My week', asks: ['week'] },
    { id: 'project', label: 'A project at home', asks: ['project', 'when'] },
    { id: 'move', label: 'A move', asks: ['when'] } ] },
  find: { q: 'What do you want to find?', say: '', picks: [] },   /* the five Quick Finds (lib/finds.js) */
  else: { q: 'What\'s on your mind?', say: 'What I want', picks: [
    { id: 'decide', label: 'Help me decide', asks: ['decide', 'hard'] },
    { id: 'ideas', label: 'Give me ideas', asks: ['ideas'] },
    { id: 'money', label: 'Money or bills', asks: ['money'] },
    { id: 'health', label: 'My health', asks: ['health'] },
    { id: 'learn', label: 'Learn something new', asks: ['learn', 'explain'] },
    { id: 'fun', label: 'Something fun', asks: ['fun'] } ] }
};
const pickOf = (kind, label) => (label && STARTS[kind]?.picks.find((p) => p.label === label)) || null;
export const startAsks = (kind, label) => (pickOf(kind, label)?.asks || []).map((id) => ({ key: 's:' + id, ...Q[id] }));

/* The last screen of a tile or a tapped start. need: what the AI can't help without, so passing asks the AI to ask for it. */
const MORE = { q: 'Anything else Pal should know?', sub: 'Names, dates, what happened. Or just tap That\'s it.', need: '' };
const TILES = {
  letter: LETTER,
  scam: { q: 'What does the message say?', sub: 'Paste it, or tell Pal. Don\'t tap its links.', need: 'message' },
  call: { sub: 'Like what went wrong, or how much it was. Or just tap That\'s it.' },
  practice: { sub: 'Like what happened, or what you\'re worried they\'ll say. Or just tap That\'s it.' },
  appointment: { sub: 'Like what hurts, or what you want to ask. Or just tap That\'s it.' },
  homework: { q: 'What are they stuck on?', sub: 'Paste the question, or tell Pal.', need: 'homework question' }
};
export const moreFor = ({ kind, topic, start }) => ({ ...MORE, ...(topic ? TILES[topic] : pickOf(kind, start)?.more) });
export const laterLine = (need) => 'I haven\'t given you the ' + need + ' yet. First ask me to paste it, type it, or send a photo of it, and wait for that before you help.';
