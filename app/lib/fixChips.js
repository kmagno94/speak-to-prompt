/* Answer was off? (AGT-62, Slice 1). What a person can say went wrong with their AI's answer, and
   the one fixed line each pick adds to the end of the prompt. Plain JS, nothing sent, nothing
   saved, so the tests can use it too. */
export const FIX_MAX = 2;
export const FIXES = [
  { id: 'long', label: 'Too long', line: 'Keep your answer short, about half the length of your last one.' },
  { id: 'generic', label: 'Too generic', line: 'Use the specific details from my note above, not general advice.' },
  { id: 'tone', label: 'Wrong tone', line: 'Match the tone I asked for above. If I did not say, keep it friendly and plain.' },
  { id: 'point', label: 'Missed my point', line: 'Before you answer, say my goal back to me in one sentence, then answer that.' },
  { id: 'madeup', label: 'Made stuff up', line: 'Only use what I gave you. If something is missing, ask me instead of guessing.' }
];

/* Tap on, tap again to take it off. A third pick changes nothing. */
export function toggleFix(picks, id) {
  if (picks.includes(id)) return picks.filter((p) => p !== id);
  return picks.length < FIX_MAX && FIXES.some((f) => f.id === id) ? [...picks, id] : picks;
}
export const fixLines = (picks) => picks.map((id) => FIXES.find((f) => f.id === id)).filter(Boolean).map((f) => f.line);
/* Version 2: your whole prompt, never cut, then a blank line and the added lines. */
export function versionTwo(prompt, picks) {
  const lines = fixLines(picks);
  return lines.length ? String(prompt || '').trimEnd() + '\n\n' + lines.join('\n') : String(prompt || '');
}
