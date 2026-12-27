/* 🚶 Walk with Pal (AGT-297 slice 2, SPEC LOCKED 12/26): Pal's pick, the AI he'd paste this one into.
   Word rules on the phone, top to bottom, first match wins. No AI call, nothing sent, nothing saved.
   Only Walk with Pal shows it. Everywhere else the AI you used last stays first.
   To change a rule or its wording, change it here and nowhere else. */
const PICTURE_WORD = '(?:pictures?|images?|drawings?|logos?|cartoons?|illustrations?|posters?|artwork|paintings?|photos?|coloring pages?)';
const LIVE = 'You want today\'s facts with links to check';
const GOOGLE = 'You want a picture, or you live in Google apps';

export const RULES = [
  { ai: 'Gemini', why: GOOGLE, words: [   /* making a picture */
    new RegExp('\\b(?:make|making|create|creating|draw|drawing|design|designing|generate|paint|edit|turn)\\b[^.!?\\n]{0,40}\\b' + PICTURE_WORD + '\\b(?! (?:day|book|frame|album|app)\\b)'),
    /\b(?:picture|image|drawing|cartoon|illustration) of (?:a|an|my|our|the)\b[^.!?\n]*\b(?:wearing|riding|holding|in the style)\b/, /\bdraw (?:me|a|an|my|our|the)\b(?! line\b)/] },
  { ai: 'Perplexity', why: LIVE, words: [   /* prices, news, hours, comparing, anything that changes */
    /\b(?:prices?|pricing|how much (?:does|do|is|are|will|would)|cheap(?:er|est)?|on sale|best deals?|discounts?)\b/,
    /\b(?:the|latest|local|world|sports|today['’]?s) news\b|\bnews (?:about|on|today)\b|\blatest\b|\bup to date\b|\brecalls?\b/,
    /\b(?:(?:opening|store|business|office|holiday) hours|hours (?:for|of|today)|what time (?:does|do|is)|open (?:today|now|late|on (?:sun|mon|tues|wednes|thurs|fri|satur)day))\b/,
    /\b(?:compare|comparing|comparison|versus|vs|which (?:one )?is better|better deal|best .{1,30} (?:to buy|for the money|near|around|under))\b/,
    /\b(?:weather|forecast|stock price|exchange rate|interest rates?|mortgage rates?|flights?|near me|nearby|election|final score|who won|current (?:price|rate|law|rules?|events?|news))\b/] },
  { ai: 'Gemini', why: GOOGLE, words: [/\b(?:gmail|google (?:docs?|sheets?|slides?|drive|calendar|photos?|maps?|meet)|you ?tube)\b/] },
  { ai: 'Claude', why: 'You want careful writing or help with a long document', words: [
    /\b(?:letters?|essays?|resumes?|résumés?|speech|toast|eulogy|poems?|memoir|blog|articles?|newsletter|proposal|complaint|apology|thank[ -]you (?:note|card)|obituary|screenplay)\b/,
    /\b(?:write|writing|draft|reply|answer|send|word)\b[^.!?\n]{0,40}\be-?mails?\b|\be-?mail to\b|\ban e-?mail\b(?! (?:account|address|password))/,
    /\b(?:write|writing|finish|edit)\b[^.!?\n]{0,30}\b(?:book|story|stories|chapter|novel|report|paper)\b|\b(?:proofread|rewrite|summari[sz]e)\b/,
    /\b(?:contracts?|leases?|polic(?:y|ies)|documents?|pdfs?|paperwork|fine print|terms and conditions|legal|medical bill|read (?:through|over))\b/,
    /\b(?:javascript|python|html|css|sql|programming|(?<!(?:dress|zip|promo|area|gift|discount|bar|qr|door|gate) )code|coding|spreadsheet formula)\b/] }
];
export const AI_NAMES = ['ChatGPT', 'Claude', 'Gemini', 'Perplexity'];
export const ANYTHING_ELSE = { ai: 'ChatGPT', why: 'You\'re not sure. It\'s a good all-rounder' };

/* When none of the rules fit and ChatGPT isn't one they use: the first one they do. */
const THEIRS = 'It handles most things well';
/* use: the AIs they use (the checkboxes in setup). A rule for one they don't is passed over.
   { ai, why } for these words. The walk's own opening line ("I need help with ...") isn't something you said, so it doesn't count. */
export function palPick(text, use = AI_NAMES) {
  const t = String(text || '').replace(/^I need help with [^\n]*\.$/m, '').toLowerCase();
  const hit = RULES.find((r) => use.includes(r.ai) && r.words.some((w) => w.test(t)));
  if (hit) return { ai: hit.ai, why: hit.why };
  return use.includes(ANYTHING_ELSE.ai) || !use.length ? { ...ANYTHING_ELSE } : { ai: use[0], why: THEIRS };
}
/* Pal's pick first, then the AI used last, then the usual order. */
export function orderAIs(list, last = '', pick = '') {
  const rank = (a) => (a.name === pick ? 0 : a.name === last ? 1 : 2);
  return list.map((a, i) => [a, i]).sort((x, y) => rank(x[0]) - rank(y[0]) || x[1] - y[1]).map((x) => x[0]);
}
