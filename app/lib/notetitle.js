/* #114 Ending tool belt (SPEC LOCKED 12/11, rounds 3 and 4): what 📝 Save puts in a note.
   Round 4: the title is the first few words of the person's note plus the date, like
   "Herb garden on my balcony · Dec 11". Made on the phone: no key, no AI call.
   Round 3: the note is the prompt, then the person's original words under it. */

/* Words a rambling start leans on before the real subject ("so um I want to start a little..."). */
const LEAD = new Set(('so um uh umm uhh er erm like ok okay alright well hey hi yeah yes right anyway basically honestly ' +
  'i im i\'m i’m ive i\'ve i’ve id i\'d i’d we we\'re we’re want wanna wanted need needs needed gotta to start starting ' +
  'a an the little bit just kinda sort of gonna going trying try thinking think about some really maybe please help me ' +
  'can could would you u how do figure out get').split(' '));
/* Small words that read badly as the last word of a title ("Herb garden on my"). */
const TAIL = new Set('a an the and or but to of on in at for with about from into my your our his her their is are was be that this so'.split(' '));
const MAX_WORDS = 5;
const MAX_CHARS = 40;

export function noteDate(d = new Date()) {
  try { return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }); } catch (e) { return ''; }
}

/* The first few words of the note, without the warm-up words, cut at the first comma or full stop. */
export function titleWords(raw) {
  const text = String(raw || '').replace(/\s+/g, ' ').trim();
  if (!text) return '';
  const clean = (w) => w.toLowerCase().replace(/[^a-z'’]/g, '');
  /* The first piece that says something: "okay so. the car makes a noise" starts at "the car". */
  const pieces = text.split(/[,.;:!?\n(]|\s[-–—]\s/).map((x) => x.trim()).filter(Boolean);
  const first = pieces.find((x) => x.split(' ').some((w) => clean(w) && !LEAD.has(clean(w)))) || pieces[0] || text;
  let words = first.split(' ').filter(Boolean);
  let i = 0;
  while (i < words.length - 1 && LEAD.has(clean(words[i]))) i++;
  words = words.slice(i, i + MAX_WORDS);
  while (words.length > 1 && TAIL.has(clean(words[words.length - 1]))) words.pop();
  let out = words.join(' ').replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}'’)]+$/gu, '');
  if (out.length > MAX_CHARS) out = out.slice(0, MAX_CHARS).replace(/\s+\S*$/, '') || out.slice(0, MAX_CHARS);
  return out ? out[0].toUpperCase() + out.slice(1) : '';
}

export function noteTitle(raw, d = new Date()) {
  const w = titleWords(raw) || 'JumblePal note';
  const day = noteDate(d);
  return day ? w + ' · ' + day : w;
}

/* The note itself: the title on the first line (Notes makes it the note's title), the prompt, then the
   person's own words under a clear line. */
export function beltNote(prompt, raw, d = new Date()) {
  const words = String(raw || '').trim();
  const out = [noteTitle(raw, d), '', String(prompt || '').trim()];
  if (words) out.push('', '━━━━━━━━━━', 'My original words:', '', words);
  return out.join('\n');
}
