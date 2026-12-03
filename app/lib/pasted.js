/* Stick to what I pasted (AGT-170, slice 1). A long paste (a lease, an assignment, a policy) can be
   fenced off under "The text:" with one line telling your AI to answer only from it. All on the
   phone, plain JS, nothing sent or saved. */
export const TEXT_HEAD = 'The text:';
export const TEXT_RULE = 'Answer only from the text below. When you use it, quote the line you used. If the text doesn\'t say, tell me "the text doesn\'t say" instead of guessing.';
export const MIN_WORDS = 120;

const lf = (s) => String(s || '').replace(/\r\n?/g, '\n');
export const wordCount = (s) => (String(s || '').match(/\S+/g) || []).length;
export const longPaste = (s) => (wordCount(s) >= MIN_WORDS ? lf(s).trim() : null);

/* The box already carries a labeled paste (ours, a starter's letter or message, or a tidied chat). */
export const labeled = (box) => /^The (?:text|letter|message|group chat):$/m.test(lf(box));
export const holds = (box, pasted) => Boolean(pasted) && lf(box).includes(pasted);

/* Your own words first, then the rule, then the paste under its label. */
export function groundedVersion(box, pasted) {
  const text = lf(box), at = text.indexOf(pasted);
  if (at < 0) return String(box || '');
  const own = [text.slice(0, at), text.slice(at + pasted.length)].map((s) => s.trim()).filter(Boolean).join('\n\n');
  return [own, TEXT_RULE, TEXT_HEAD + '\n' + pasted].filter(Boolean).join('\n\n');
}
