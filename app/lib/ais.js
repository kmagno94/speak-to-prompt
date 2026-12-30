/* The four AIs a prompt can go to: names, links and their order. Pal's pick (palpick.js) loads later, with Guide me's ending. */
export const AI_NAMES = ['ChatGPT', 'Claude', 'Gemini', 'Perplexity'];
/* Where each one opens. Plain links: the prompt never goes in the address. app.js swaps Gemini's (#geminiLink) for its app on iPhone. */
export const AIS = [
  { name: 'ChatGPT', id: undefined, href: 'https://chatgpt.com/' },
  { name: 'Claude', id: undefined, href: 'https://claude.ai/new' },
  { name: 'Gemini', id: 'geminiLink', href: 'https://gemini.google.com/app' },
  { name: 'Perplexity', id: undefined, href: 'https://www.perplexity.ai/' }
];
/* Pal's pick first, then the AI used last, then the usual order. */
export function orderAIs(list, last = '', pick = '') {
  const rank = (a) => (a.name === pick ? 0 : a.name === last ? 1 : 2);
  return list.map((a, i) => [a, i]).sort((x, y) => rank(x[0]) - rank(y[0]) || x[1] - y[1]).map((x) => x[0]);
}
