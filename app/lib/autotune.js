/* ✂️ Sliders set themselves (AGT-31, SPEC LOCKED 12/29): the word rules, on the phone, no AI call.
   guessTune reads your note and says where Tone and Ideas should sit for this one prompt. Never Detail or My level.
   Where the guess is used, and who wins over it, is in tune.svelte.js. */
import { TEXT_RULE } from './pasted.js';

export const GUESSED = ['tone', 'creative'];
export const MIN_WORDS = 5;   /* in the words box; the last screen of Guide me and Cards needs no minimum */

const WRITE = /\b(e-?mail(?:ing)?|letter|messag(?:e|ing)|text(?:ing)?|write|writing|reply(?:ing)?|respond|note)\b/i;
const FORMAL = /\b(landlord|boss|manager|supervisor|professor|teacher|principal|hr|clients?|customers?|insurance|company|school|doctor['’]?s office|city or government|recruiter)\b/i;
const CASUAL = /\b(friends?|roommate|bestie|group chat|cousin|sister|brother|mom|dad|family|neighbou?r)\b/i;
const DOC = /\b(cover letter|complaint|resignation|formal letter)\b/i;
const READING = /\b(understand\w*|what (?:does|do) (?:it|this|they)|means?|i got (?:a|an|this)|sent me|got a letter|explain|scam)\b/i;
const OWN = /\b(warm|formal|funny|friendly|professional|casual|firm|polite|sweet|sincere|heartfelt|rude|nice(?:ly)?|serious|tone|from the heart|easygoing|joke)\b/i;
const IDEAS = /\b(brainstorm\w*|ideas? for|some ideas|give me ideas|themes?|names? for|(?<!third[ -]|3rd[ -]|political )party)\b/i;

const PASTED = /^The (?:text|letter|message|group chat):[ \t]*$/m;
/* Lines the app writes around your words (a starter's ask, Cards' last line, the bonus idea). */
const APP_LINE = /^(?:What I want back:|Ask me for anything you need to know first|I haven['’]t given you the |As a bonus, |About the app:|How changes ship:)/i;

/* Only your own words and picks: nothing under a paste's label, no long paste, none of the app's own lines. */
export function ownWords(text, paste = '') {
  let t = String(text || '').replace(/\r\n?/g, '\n');
  if (paste) t = t.replace(paste, () => '\n');
  const at = t.search(PASTED);
  if (at !== -1) t = t.slice(0, at);
  return t.split('\n').filter((l) => !APP_LINE.test(l.trim()) && l.trim() !== TEXT_RULE).join('\n').trim();
}

/* { tone: { step, why }, creative: { step, why } }, each only when the words are clear about it. */
export function guessTune(text) {
  const t = String(text || ''), out = {};
  const formal = FORMAL.test(t), casual = CASUAL.test(t), write = WRITE.test(t);
  if (!OWN.test(t) && !READING.test(t) && !(formal && casual)) {
    if (DOC.test(t) || (write && formal)) out.tone = { step: 4, why: 'Sounds official.' };
    else if (write && casual) out.tone = { step: 2, why: 'Sounds like someone you know.' };
  }
  if (IDEAS.test(t)) out.creative = { step: 4, why: 'Sounds like you want ideas.' };
  return out;
}

/* A slider your words already speak to ("Tone: warm." from a card) is left alone. */
export const saysSlider = (text, say) => new RegExp('^\\s*' + say + ':', 'im').test(String(text || ''));

/* How the line says each step: long on its own, short when both sliders share it. */
const SAID = {
  tone: ['very casual', 'relaxed and friendly', 'no preference', 'polished', 'formal and professional'],
  creative: ['proven and practical', 'mostly practical', 'no preference', 'some creative ideas', 'bold, unusual ideas']
};
const SHORT = {
  tone: ['very casual', 'relaxed', 'no preference', 'polished', 'formal'],
  creative: ['proven', 'mostly practical', 'no preference', 'some creative', 'bold']
};
/* shown: [{ key, step, why }]. why is '' once you've adjusted it. */
export function lineOf(shown) {
  const name = (k) => (k === 'tone' ? 'Tone' : 'Ideas');
  if (!shown.length) return '';
  if (shown.length > 1) return shown.map((s) => name(s.key) + ': ' + SHORT[s.key][s.step - 1] + '.').join(' ');
  const [s] = shown;
  return name(s.key) + ': ' + SAID[s.key][s.step - 1] + ', just for this one.' + (s.why ? ' ' + s.why : '');
}
