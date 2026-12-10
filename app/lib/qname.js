/* Package B3 (shapeshifting dock): the dock's Next button is named after the next question, so a short
   name is pulled from the question itself (no extra AI call, nothing saved): the question words and
   filler at the front come off, and the rest is cut to a few words.
     "What's your budget for snacks?"  -> "Budget for snacks"
     "How many people are coming?"     -> "People coming"
     "Which devices and software versions?" -> "Devices and software"   */
const LEAD = /^(?:what(?:'s| is| are)?|which|who(?:'s)?|whom|whose|where|when|why|how(?: many| much| long| often| big| old| soon)?|do|does|did|is|are|was|were|will|would|should|could|can|have|has|any|anything|tell me|so)\b\s*/i;
const FILL = /^(?:should|would|could|do|does|in|on|at|you|your|you're|the|a|an|this|that|these|it|its|there|kind of|sort of|of|for|to|like|exactly|roughly|usually|i|we|they|need|want|plan|planning|be|going|be going|to be)\b\s*/i;
const DROP = new Set(['ai', 'are', 'is', 'be', 'will', 'would', 'should', 'want', 'need', 'you', 'your', 'the', 'a', 'an', 'it', 'do', 'does']);
const TAIL = new Set(['and', 'or', 'in', 'on', 'at', 'to', 'for', 'of', 'as', 'with', 'by', 'from', 'the', 'a', 'an', 'be', 'know', 'stick', 'act', 'do']);
const MAX = 22;

export function questionName(q) {
  let t = String(q || '').split(/[,;(]/)[0].replace(/[?!.:]+\s*$/, '').replace(/\s+/g, ' ').trim();
  if (!t) return '';
  for (let i = 0; i < 6; i++) { const n = t.replace(LEAD, '').replace(FILL, ''); if (n === t) break; t = n; }
  const words = t.split(' ').filter((w, i, a) => w && !(DROP.has(w.toLowerCase()) && i > 0 && i < a.length));
  let out = '';
  for (const w of words.slice(0, 3)) { const next = out ? out + ' ' + w : w; if (next.length > MAX) break; out = next; }
  const kept = out.split(' ');
  while (kept.length > 1 && TAIL.has(kept[kept.length - 1].toLowerCase())) kept.pop();
  out = kept.join(' ');
  if (!out) out = (words[0] || t || String(q).replace(/[?!.:]+\s*$/, '').trim()).slice(0, MAX);   /* "When?" stays "When" */
  return out.charAt(0).toUpperCase() + out.slice(1);
}
