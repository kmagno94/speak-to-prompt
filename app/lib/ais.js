/* The four AIs a prompt can go to: names, links and their order. Pal's pick (palpick.js) loads later, with Guide me's ending. */
export const AI_NAMES = ['ChatGPT', 'Claude', 'Gemini', 'Perplexity'];
/* Where each one opens. Plain links: the prompt never goes in the address. app.js swaps Gemini's (#geminiLink) for its app on iPhone.
   app: only where the website link doesn't open the app from the Home Screen icon (AGT-302, lib/openapp.svelte.js). */
export const AIS = [
  { name: 'ChatGPT', id: undefined, href: 'https://chatgpt.com/', app: 'chatgpt://' },
  { name: 'Claude', id: undefined, href: 'https://claude.ai/new' },
  { name: 'Gemini', id: 'geminiLink', href: 'https://gemini.google.com/app' },
  { name: 'Perplexity', id: undefined, href: 'https://www.perplexity.ai/', app: 'perplexity-app://' }
];
/* The app link for this tap, or '' for the website: iPhone only, and only in the Home Screen app. */
export const appLink = (ai, ua, home) => (home && /iPhone|iPod/.test(String(ua || '')) && ai?.app) || '';
/* Pal's pick first, then the AI used last, then the usual order. */
export function orderAIs(list, last = '', pick = '') {
  const rank = (a) => (a.name === pick ? 0 : a.name === last ? 1 : 2);
  return list.map((a, i) => [a, i]).sort((x, y) => rank(x[0]) - rank(y[0]) || x[1] - y[1]).map((x) => x[0]);
}
