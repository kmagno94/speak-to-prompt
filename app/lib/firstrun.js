/* Door 2, the first-run tutorial's practice run (Package D2, SPEC LOCKED 12/08, Option A: Mad Libs birthday surprise).
   Always the same templates, so it works with no key and never waits on Gemini: 4 chip rows of 3 = 81 combos.
   Kevin 12/08: "always the same, so there's no variability in case flash doesn't work".
   Nothing here is saved or sent. FirstRun.svelte draws it. */

export const ROWS = [
  { key: 'who', label: 'Who', chips: ['Best friend', 'Mom', 'Coworker'] },
  { key: 'vibe', label: 'Vibe', chips: ['Chill', 'Chaotic', 'Fancy'] },
  { key: 'budget', label: 'Budget', chips: ['$20', '$60', "Money's no object"] },
  { key: 'weird', label: 'Weird detail', chips: ['Hates cilantro', 'Scared of clowns', 'Obsessed with cats'] }
];

/* The one practice question, with 🤷 You pick (#95): Pal picks the first answer. */
export const QUESTION = { ask: 'When should the surprise happen?', name: 'When', answers: ['Saturday afternoon', 'A weeknight dinner'] };
export const YOU_PICK = '🤷 You pick';

/* Pal reacts to each pick (game touch). */
const REACT = {
  'Best friend': 'Ride or die. Love it.', Mom: 'Moms deserve the good stuff.', Coworker: 'Office legend status incoming.',
  Chill: 'Cozy. I can work with cozy.', Chaotic: 'Oh we are SO doing confetti.', Fancy: 'Pinkies up.',
  $20: 'Scrappy. My favorite.', $60: 'Solid middle. Smart.', "Money's no object": 'Ooh, a big spender!',
  'Hates cilantro': 'Noted. Cilantro is banned.', 'Scared of clowns': 'Zero clowns. Pinky promise.', 'Obsessed with cats': 'Cat cake? Cat cake.'
};
export function reactTo(chip) { return REACT[chip] || 'Nice pick!'; }

export function defaults() { return Object.fromEntries(ROWS.map((r) => [r.key, r.chips[0]])); }

/* The messy note that types itself: a ramble with ums, the way people really talk. */
export function noteFor(p) {
  const who = String(p.who || '').toLowerCase();
  const vibe = { Chill: 'chill and low key', Chaotic: 'kind of chaotic, in a fun way', Fancy: 'fancy, like actually fancy' }[p.vibe] || 'fun';
  const money = p.budget === "Money's no object" ? "money's honestly no object" : 'budget is like ' + p.budget;
  const weird = String(p.weird || '').toLowerCase().replace(/^hates/, 'someone who hates');
  return `ok so um my ${who}'s birthday is coming up and i wanna surprise them, like a real surprise. um ${vibe}. ${money}. oh and they're ${weird} so like keep that in mind lol`;
}

/* The finished prompt as parts: { t: text, glow: true } marks a chip they picked (it glows on the plate). */
export function promptParts(p, answer) {
  const g = (t) => ({ t, glow: true }), s = (t) => ({ t });
  return [
    s('Role: You are a party planner who loves a good surprise.\n\n'),
    s('Task: Plan a birthday surprise for my '), g(String(p.who || '').toLowerCase()), s('.\n\n'),
    s('Context: The vibe is '), g(String(p.vibe || '').toLowerCase()), s('. Budget: '), g(p.budget), s('. Heads up: '), g(String(p.weird || '').toLowerCase()), s('.'),
    ...(answer ? [s(' Timing: '), g(answer), s('.')] : []),
    s('\n\nFormat: 3 ideas. For each: what to get, how to pull it off without them noticing, and one backup plan.')
  ];
}
export function promptText(p, answer) { return promptParts(p, answer).map((x) => x.t).join(''); }
/* How many different practice runs there are: every chip row multiplied (81). */
export const COMBOS = ROWS.reduce((n, r) => n * r.chips.length, 1);
