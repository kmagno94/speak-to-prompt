/* Where's it going? (AGT-89, Slice 1). When your words say the answer is headed into a text, an
   email, a notes checklist, or a spreadsheet, one fixed line asks your AI for something that
   pastes clean there (no stray stars and pound signs). Plain JS, nothing sent, nothing saved,
   so the tests can use it too. */

/* "text my sister" and "write a short email" count. "the text my boss sent", "this email", and
   "send me a text" are about something coming to you, so they stay quiet. */
const word = '(?:(?!(?:for|about|to|of|with|from|on|in|my|the|this)\\b)[\\w\'’]+ )';
const sendTo = (noun) => new RegExp(
  '(?<!\\b(?:the|this|that|a|an|his|her|their) (?:[\\w\'’]+ )?)\\b' + noun + '(?:ing)? (?:my|him|her|them|our)\\b' +
  '|\\b(?:send|write|draft|shoot)(?:ing)? (?:(?:(?:my|our|the) [\\w\'’]+|him|her|them) )?(?:a|an) ' + word + '{0,3}?' + noun + '(?: message)?\\b(?! ?(?:book|file|address|list|newsletter))', 'i');

export const PLACES = [
  { id: 'text', label: 'Text', into: 'a text message', re: sendTo('text'),
    line: 'Format your answer so I can paste it straight into a text message: only the message itself, in plain text with no stars or pound signs, under 300 characters.' },
  { id: 'email', label: 'Email', into: 'an email', re: sendTo('e-?mail'),
    line: 'Format your answer so I can paste it straight into an email: a short subject line first, then the message, in plain text with no stars or pound signs, and nothing before or after it.' },
  { id: 'notes', label: 'Notes list', into: 'your notes app', re: /\b(?:check ?list|(?:packing|grocery|shopping|to[- ]?do) list|notes app|apple notes|google keep)\b/i,
    line: 'Format your answer so I can paste it straight into my notes app: one item per line in plain text, with no bullets, stars, or pound signs, and nothing before or after the list.' },
  { id: 'sheet', label: 'Spreadsheet', into: 'a spreadsheet', re: /\b(?:spread ?sheet|google sheets?|(?:in|into|to|an?) excel(?! (?:at|in)\b)|excel (?:sheet|file))\b/i,
    line: 'Format your answer so I can paste it straight into a spreadsheet: tab-separated columns with one header row, one item per line, no stars or pound signs, and nothing before or after the table.' }
];

/* A second job in the same note ("and also make me a packing list", "i also gotta message my
   boss"). "and also mention...", "also tell her...", or "also can you make it polite" belong to the first job,
   so they don't count. */
const secondJob = /\b(?:also|plus)\s+(?:i\s+)?(?:(?:also|still|gotta|need(?: to)?|have to|want to|wanna|can you|could you|please)\s+)*(?:make|write|draft|send|help|plan|build|create|figure|find|message|text|e-?mail)\b(?!\s+(?:it|this|that|sure)\b)/i;

/* The one place your words point to, or null. Every added line says "nothing else", so when the
   note holds a second job (two places, or the words above) there is no card: better none than an
   answer that drops half of what you asked (AGT-240). A letter or message you pasted into a starter, or a
   pasted group chat or text, is someone else's words ("email our office"), so it isn't read. */
export function goesTo(text) {
  const mine = String(text || '').split(/^The (?:letter|message|group chat|text):$/m)[0];
  const hits = PLACES.filter((p) => p.re.test(mine));
  return hits.length === 1 && !secondJob.test(mine) ? hits[0].id : null;
}
export const placeVersion = (prompt, id) => {
  const place = PLACES.find((p) => p.id === id);
  return place ? String(prompt || '').trimEnd() + '\n\n' + place.line : String(prompt || '');
};
