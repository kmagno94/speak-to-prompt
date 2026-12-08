/* My context: a title from the first line (v2.1.124, Kevin 12/07: "I have to scroll all the way up to
   the beginning of the text box and then copy the first line... that 2 steps seems like it could
   be automated"). Pasting into a piece's text box with an empty title fills the title with the
   first non-empty line, cleaned up. The line stays in the text. Plain JS, so the tests can use it too. */
export const TITLE_MAX = 60;

const QUOTES = /^(["'“”‘’`])(.*)\1$|^“(.*)”$|^‘(.*)’$/;

/* "## **Title: Bean N Bean roasting:**" -> "Bean N Bean roasting". Empty string when nothing's left. */
export function cleanLine(line) {
  let t = String(line || '').replace(/\s+/g, ' ').trim();
  for (let i = 0; i < 6; i++) {
    const was = t;
    t = t.replace(/^#+\s*/, '');                       // markdown heading marks
    t = t.replace(/^(\*\*|__)\s*/, '').replace(/\s*(\*\*|__)$/, '');   // bold marks
    t = t.replace(/^title\s*:\s*/i, '');               // "Title:"
    const q = t.match(QUOTES);
    if (q) t = (q[2] ?? q[3] ?? q[4] ?? '').trim();    // wrapping quotes
    t = t.replace(/\s*:$/, '').trim();                 // a trailing colon
    if (t === was) break;
  }
  return t;
}

/* Over the cap: cut at a word break and add "…", so the whole title still fits in 60 characters. */
export function shorten(t, max = TITLE_MAX) {
  if (t.length <= max) return t;
  const room = t.slice(0, max - 1);
  const cut = room.lastIndexOf(' ');
  return (cut > max * 0.4 ? room.slice(0, cut) : room).replace(/[\s,.;:–-]+$/, '') + '…';
}

/* The title for a paste: its first non-empty line, cleaned and kept under the cap. */
export function titleFrom(text) {
  const first = String(text || '').split(/\r\n?|\n/).find((l) => cleanLine(l));
  return first ? shorten(cleanLine(first)) : '';
}
