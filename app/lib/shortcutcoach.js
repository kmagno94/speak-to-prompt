/* ⚡ Shortcut coach (AGT-167): what any AI needs to know to help someone build an Apple Shortcut. It ships with the app,
   so everyone gets the same up-to-date know-how. It is added word for word under the finished prompt, after the write,
   so Gemini can't reword the 3-strikes rule and the build uses no extra tokens. Holds nobody's words.
   Changed something in a new iOS? Edit COACH, and move CHECKED. Plain JS, so Node runs the tests. */
export const CHECKED = '2026-12-31';   /* last read against Apple's iOS 27 notes */

/* Picked on purpose: the starter's own first line, or Tech and devices, Set up a Shortcut. */
const PICKED = /^(?:I need help with building an Apple Shortcut\.|What I want: Set up a Shortcut\.)$/m;
export const pickedCoach = (raw) => PICKED.test(String(raw || ''));

/* Said in their own words, no starter: plain rules on the phone, no AI call. It takes the word shortcut plus a sign they want
   one built or fixed, and it stays quiet for the other kinds (keys, a desktop icon, a way to drive). A wrong guess is one tap
   to undo (UsedFacts.svelte). tests/shortcutcoach.test.mjs holds the yes and no lists: add a miss there first. */
const APPLE = /\b(?:apple|iphone|ipad|ios|siri) shortcuts?\b|\bshortcuts app\b|\bdescribe a (?:shortcut|change)\b/;
const OTHER = /\b(?:keyboard|keys?|hot ?keys?|ctrl|control|cmd|command|excel|word|photoshop|windows|desktop|chrome|browser|vs ?code) (?:\w+ )?shortcuts?\b|\bshortcuts? (?:keys?|icons?|(?:for|in|on) (?:\w+ )?(?:excel|word|photoshop|windows|desktop|vs ?code|google (?:docs|sheets)))\b|\b(?:list|flash ?cards|cheat ?sheet|guide|quiz) (?:of|for|on|to) [^,]{0,30}\bshortcuts?\b|\bshortcut (?:cafe|bar|club|store)\b|\bis there a shortcut\b|\bshortcuts? (?:through|across|around|between|past)\b|\bshortcuts? to (?:work|school|town|the (?:gym|store|beach|park|airport|office)|success|getting|learning|being|losing|\w+ing)\b/;
const NOT_ONE = /\b(?:take|takes|taking|took|taken|life|cooking|study) (?:\w+ )?shortcuts?\b|\b(?:without|not|don't (?:want|need)|no) (?:using |making |to (?:use|make) )?(?:an? |any )?(?:\w+ )?shortcuts?\b|\b(?:post|article|essay|blog|video|tutorial|caption|presentation|email|review)\b[^.\n]{0,60}\b(?:about|on)\b[^.\n]{0,40}\bshortcuts?\b/;
const MAKE = /\b(?:mak(?:e|ing)|build(?:ing)?|built|creat(?:e|ing)|set(?:ting)? ?up|spin(?:ning)? up|put(?:ting)? together|design(?:ing)?|automate|fix(?:ing)?|adjust(?:ing)?|chang(?:e|ing)|edit(?:ing)?|finish(?:ing)?|updat(?:e|ing)|work(?:ing|ed)? on|turn(?:ing)?)\b(?: [\w']+){0,4} (?:one of (?:those|these|the) (?:\w+ )?)?shortcuts?\b/;   /* close by, no comma between */
const WANT = /\b(?:want|need|like|love|have|gets?|getting|got|give|help(?: me)? with)\b[^.?!\n]{0,40}\bshortcuts?\b/;
const DOES = /\bshortcuts? (?:\w+ ){0,3}?(?:that|which|when|where|so|to|for \w+ing|for my (?:phone|iphone|ipad|mac)|on my (?:phone|iphone|ipad|mac)|called|named)\b/;
const OPENS = /^\W*(?:(?:ok|okay|so|um|uh|like|a|an|new|quick|simple|another|idea|apple|iphone|ipad|siri)\W+){0,5}shortcuts? (?:idea|that|which|to|when)\b/;   /* the note starts with it: "iphone shortcut to scan receipts" */
const PHONE = /\b(?:i?phone|ipad|siri|apple watch|automations?|alarm|playlist|reminders?|low power|do not disturb)\b/;   /* the word shortcut next to phone talk */
const ONE = /\bhelp (?:me )?with (?:a|an|my|this) (?:\w+ )?shortcut\b|\bmy (?:\w+ )?shortcut\b|\bshortcuts?\b.{0,20}\b(?:make|build) (?:me )?one\b|\bwrit(?:e|ing) (?:me |out |up )*a shortcut\b|\b(?:want|need|needs|do|start(?:ed)?|figure out|another|get|give me) (?:me )?(?:a|another|this|that|one) (?:\w+ )?shortcut\b|\bshortcut (?:that|which) \w+/;
const BROKEN = /\bshortcuts? (?:\w+ ){0,4}?(?:isn't|is not|won't|doesn't|does not|stopped|keeps?|broke|broken|fails?|failed|crash\w*)\b/;
export function saidCoach(raw) {
  const all = String(raw || '');
  if (/^I need help with improving my JumblePal web app\./m.test(all)) return false;   /* our own dev starter talks about the app */
  /* The mic often writes "short cut". Each sentence is judged alone, so a keyboard shortcut in one can't hide a real one in another. */
  return all.toLowerCase().replace(/[\u2018\u2019]/g, "'").replace(/\bshort[ -]cut(s?)\b/g, 'shortcut$1').split(/[.?!\n]+/).some((t) => {
    if (!/\bshortcuts?\b/.test(t) || OTHER.test(t) || NOT_ONE.test(t)) return false;
    if (/\b(?:understand|explain|what|difference)\b[^,]{0,30}\bshortcuts?\b/.test(t) && !MAKE.test(t)) return false;
    return MAKE.test(t) || OPENS.test(t) || /\bdescribe a shortcut\b/.test(t) || (WANT.test(t) && (APPLE.test(t) || DOES.test(t))) || BROKEN.test(t) || ONE.test(t) || PHONE.test(t);
  });
}
/* Second listener, only with a key: the category Gemini's Read step already sends back. No extra call. It can say yes when the
   rules missed it, never no. Notes about another kind of shortcut, or our own app, stay out. */
export function readCoach(raw, category) {
  const t = String(raw || '').toLowerCase().replace(/[\u2018\u2019]/g, "'");
  return /^(?:apple |iphone |ios |siri )?shortcuts?$/i.test(String(category || '').trim()) && !/^i need help with improving my jumblepal web app\./m.test(t) && !OTHER.test(t) && !NOT_ONE.test(t);
}
export const wantsCoach = (raw, category) => pickedCoach(raw) || saidCoach(raw) || readCoach(raw, category);

export const COACH = [
  'HOW TO COACH ME (Shortcut know-how, follow it in order):',
  '',
  'Start: check my device. Describe a Shortcut needs iOS 27, iPadOS 27 or macOS 27 and Apple Intelligence: iPhone 15 Pro or newer (not iPhone 15 or 15 Plus), an iPad with an M chip or iPad mini with A17 Pro, or a Mac with Apple silicon. If mine can\'t do it, skip to By hand. If I\'m on Android, say Shortcuts is Apple only and offer the closest thing my phone has.',
  '',
  'Build: write one description for me to paste, alone in a copy block. Start with what sets it off, use the exact names of my lists, notes and contacts, state every condition and number, say what happens otherwise, and give it a name. Plain words, Apple\'s own apps only. If it\'s big, split it into small shortcuts. Then tell me: open Shortcuts, tap New Shortcut, paste it, let it build.',
  '',
  'Check: before I run it, ask me for a screenshot of every action from top to bottom, with private details covered. If I can\'t send pictures, ask me to type the actions in order. Compare it with what I asked for and say Matches or Needs a change, and why. Check the list, note or contact it picked, since it often picks the wrong one. Only say it works after I run it and tell you what happened. If it sends, deletes or buys anything, have me test it on something safe first.',
  '',
  'Adjust: have me duplicate the shortcut first, so there\'s a good copy. Then give me one small change to paste into Describe a change, and ask for a new screenshot. One change at a time.',
  '',
  'Count the misses: start each check with Miss 0 of 3, Miss 1 of 3, and so on. A miss is a build or change that still isn\'t right. A good result sets it back to 0. At 3 misses in a row, or right away if a change rewrites or breaks parts that worked, stop writing descriptions and go to By hand.',
  '',
  'By hand: tell me to go back to the good copy. Give me a numbered list, one tap per step: where to tap, the exact action name to search for, what to put in each field, and what I should see after. Fix only what\'s wrong. Stop after every few steps and wait for a screenshot. If a button isn\'t where you said, ask what I see instead of guessing. Automations start switched off on my other devices, so remind me to turn them on.'
].join('\n');

export function withoutCoach(prompt) {
  const p = String(prompt || ''), at = p.lastIndexOf(COACH);
  return at < 0 ? p : (p.slice(0, at).trimEnd() + p.slice(at + COACH.length)).trimEnd();
}
/* Added once, at the very end, however many times the prompt is fixed or reworked. */
export const withCoach = (prompt, on) => (on ? withoutCoach(prompt).trimEnd() + '\n\n' + COACH : prompt);
