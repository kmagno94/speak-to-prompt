/* 🎬 Pal's Picture Show (#117, SPEC LOCKED 12/16): one scripted mini clip per tool belt stop, played by
   PalClip.svelte on the #93 beat engine (lib/beats.js). No video files: each frame is a tiny copy of the tool
   drawn from a few slots, with Pal's paw tapping and one caption.
   One script per tool, examples as data: script(example) gives the frames, and the 2 or 3 examples are the
   Ways to use it chips in Field Notes (each replays the same script with a different example).
   Frame slots (all optional): cap (the caption, always), scene (the person's situation, a big line with an emoji), tool ([icon, word] the belt button), box (fake words box),
   add (words that just got added to the box, highlighted), meter (0 to 100, the 👻 bar), chips ({ list, on, kind }:
   kind 'chips' | 'steps' | 'belt'), btn (the dock button), out (the result bubble), paw ('tool' | 'box' | 'chip' |
   'btn' | 'out', what Pal's paw taps). Everything here is made up and stays on the page: nothing sent or saved.
   No em dashes anywhere (user-facing). */

export const FRAME_MS = 1600;   /* about 6 to 8 seconds a clip */
export const LEAD_MS = 1000;    /* tour: the spotlight lands, then the clip starts about 1s later */

const BELT = ['🔊 Hear', '✨ Glow', '🩻 X-ray', '🧠 Remember', '📝 Notes'];
const STEPS = ['Jumble', 'Questions', 'Cooking', 'Prompt', 'Extras'];
const STARTERS = ['📞 Phone call script', '📄 Confusing letter', '🎭 Practice a hard talk'];
const BOOSTS = ["+ Who's it for?", '+ Any limits?', '+ Add a detail or two'];
const TUNE = ['Detail', 'Tone', 'My level', 'Ideas'];

/* v2.1.174 (Kevin 12/16: "way too general... make it look like how they would use it"): every clip is a tiny
   story. It opens on someone's real situation (scene), shows them using the real buttons with their own messy
   words, and ends on what they walk away with. Starters, Boost lines and Fine-tune sliders use the app's real
   labels (lib/starters.js, lib/coach.js, starter.svelte.js). */
export const CLIPS = {
  start: {
    use: 'When you know what you need, just not how to ask an AI for it.',
    examples: [
      { label: '📞 Lower a bill', scene: '😩 Internet bill jumped $30. Again.', why: 'A call you keep putting off', on: 0,
        q: 'What do you want from the call?', choices: ['Cancel it', 'Lower my bill', 'Get a refund'], pick: 1,
        box: 'Phone call script: internet company, lower my bill.', add: ' 6 years with them, now $89 a month.', more: 'Add what only you know',
        out: 'Your prompt: a script to read out loud, with "if they say, you say" lines for a 6 year customer at $89' },
      { label: '📄 A confusing letter', scene: '📬 3 pages from insurance. No idea.', why: 'Mail that makes no sense', on: 1,
        q: 'Who sent it?', choices: ['Insurance', 'Landlord', 'School'], pick: 0,
        box: 'The letter: "Your claim has been adjusted per section 4b..."', add: '', more: 'Paste the letter in',
        out: 'Your prompt: explain it in plain words, any deadline, any money, and what to do next' },
      { label: '🎭 A hard talk', scene: '🪣 Ceiling leak. Ignored 3 times.', why: 'A talk you keep dreading', on: 2,
        q: "Who's the talk with?", choices: ['My boss', 'My landlord', 'A roommate'], pick: 1,
        box: 'The talk is with: My landlord. Get something fixed.', add: ' Leak since May, 3 emails, no reply.', more: 'Add the facts',
        out: 'Your prompt: play my landlord one reply at a time, push back like he would, then coach me' }
    ],
    script: (ex) => [
      { cap: ex.why, scene: ex.scene },
      { cap: 'Tap 🧭 Start', tool: ['🧭', 'Start'], paw: 'tool' },
      { cap: 'Pick ' + STARTERS[ex.on], tool: ['🧭', 'Start'], chips: { list: STARTERS, on: ex.on }, paw: 'chip' },
      { cap: ex.q, chips: { list: ex.choices, on: ex.pick }, paw: 'chip' },
      { cap: ex.more, box: ex.box, add: ex.add, paw: 'box' },
      { cap: 'A prompt that knows your case', out: ex.out }
    ]
  },
  find: {
    use: 'When you just want a place, a thing or a video, fast.',
    examples: [
      { label: '🍜 Food', chip: 0, scene: '🌙 11pm, new town, starving', why: 'Late, hungry, nothing nearby?', say: 'ramen near me, still open, not pricey', out: '🗺️ Opens in Maps: late night ramen near you', go: 'One tap, Maps opens' },
      { label: '🛒 Amazon', chip: 1, scene: '🌧️ Rain all week. Boots too small.', why: 'Kid outgrew the rain boots', say: 'rain boots for a 6 year old, size 13, wide', out: '🛒 Opens in Amazon: kids rain boots, size 13 wide', go: 'One tap, Amazon opens' },
      { label: '▶️ YouTube', chip: 2, scene: '🚪 Squeak. Squeak. Every. Time.', why: 'That door is driving you nuts', say: 'fix a squeaky door hinge, no WD-40', out: '▶️ Opens in YouTube: squeaky hinge fix, no WD-40', go: 'One tap, YouTube opens' }
    ],
    script: (ex) => [
      { cap: ex.why, scene: ex.scene },
      { cap: 'Tap ⚡ Find', tool: ['⚡', 'Find'], paw: 'tool' },
      { cap: 'Pick ' + ex.label.replace(/^\S+\s/, ''), tool: ['⚡', 'Find'], chips: { list: ['🍜 Food', '🛒 Amazon', '▶️ YouTube'], on: ex.chip }, paw: 'chip' },
      { cap: 'Say it like you would', box: ex.say, paw: 'box' },
      { cap: ex.go, box: ex.say, out: ex.out, paw: 'out' }
    ]
  },
  boost: {
    use: 'When your words feel thin and you want a better answer.',
    examples: [
      { label: '✈️ A trip', scene: '💍 Anniversary in 3 weeks', why: 'A trip, half thought out', note: 'plan a weekend trip for our anniversary', on: 1,
        added: ' Limits: $400, under a 2 hour drive.', out: 'Your prompt: a weekend away for 2, under $400, within a 2 hour drive' },
      { label: '📄 A resume', scene: '☕ Barista job, closes tonight', why: 'Applying before midnight', note: 'fix my resume', on: 0,
        added: " It's for a barista job at a busy cafe.", out: 'Your prompt: tune my resume for a busy cafe barista job, today' },
      { label: '🍝 Dinner', scene: '🍝 6 for dinner, one nut allergy', why: 'Feeding a crowd tonight', note: 'dinner ideas', on: 2,
        added: ' Details: 6 people, no nuts, 30 minutes.', out: 'Your prompt: 30 minute dinners for 6, all nut free' }
    ],
    script: (ex) => [
      { cap: ex.why, scene: ex.scene },
      { cap: 'Your words, a bit thin', box: ex.note, meter: 25, paw: 'box' },
      { cap: 'Tap ✨ Boost', box: ex.note, meter: 25, tool: ['✨', 'Boost'], paw: 'tool' },
      { cap: "Pick what's missing", box: ex.note, meter: 25, chips: { list: BOOSTS, on: ex.on }, paw: 'chip' },
      { cap: 'Finish the line it starts', box: ex.note, add: ex.added, meter: 80, paw: 'box' },
      { cap: 'Now the answer fits you', out: ex.out }
    ]
  },
  context: {
    use: 'When you keep explaining the same thing about you.',
    examples: [
      { label: '🍎 Your class', scene: '🍎 "I teach 3rd grade..." again?', why: 'Tired of explaining yourself', saved: 'I teach 3rd grade in Ohio, 24 kids, 4 still learning English', chip: '🍎 My class', ask: 'spelling game for Friday', out: 'Your prompt: a Friday spelling game for 24 3rd graders, 4 learning English' },
      { label: '🥜 Allergies', scene: '🥜 Theo, 8, allergic to peanuts', why: 'One thing every answer needs', saved: 'My son Theo is 8 and allergic to peanuts and tree nuts', chip: '🥜 Allergies', ask: 'snacks for the class party', out: 'Your prompt: class party snacks for 8 year olds, no peanuts or tree nuts' },
      { label: '👥 Your team', scene: '🩺 Night charge nurse, team of 5', why: 'Same backstory, every time', saved: 'I lead 5 nurses on nights in a busy ER', chip: '👥 My team', ask: 'a kind way to post the holiday schedule', out: 'Your prompt: a kind holiday schedule note for 5 ER night nurses' }
    ],
    script: (ex) => [
      { cap: ex.why, scene: ex.scene },
      { cap: 'Tap 📎 Context', tool: ['📎', 'Context'], paw: 'tool' },
      { cap: 'Save it once, messy is fine', tool: ['📎', 'Context'], box: ex.saved, paw: 'box' },
      { cap: 'Next time, just ask', box: ex.ask, paw: 'box' },
      { cap: 'Your saved piece rides along', box: ex.ask, chips: { list: [ex.chip], on: 0 }, paw: 'chip' },
      { cap: 'It fits, nothing retyped', out: ex.out }
    ]
  },
  options: {
    use: 'When you want it faster, fancier, or explained simply.',
    examples: [
      { label: '⚡ In a hurry', scene: '⏱️ Meeting in 5 minutes', why: 'No time for questions', tune: null, mode: 1,
        ask: 'agenda for a 15 minute team check-in', go: 'Prompt now, no questions', out: 'Your prompt: a 15 minute check-in agenda, ready to paste' },
      { label: '🎩 Make it formal', scene: '📨 A note to the principal', why: 'This one has to sound right', tune: 1, steps: ['casual', 'friendly', 'polished', 'formal'], to: 3, slide: 'Slide Tone to formal',
        ask: 'ask to move my son to the morning bus', go: 'Same words, new tone', out: 'Your prompt: a formal, polite note to the principal about the bus' },
      { label: '🔰 New to this', scene: '📈 First look at a 401k', why: 'You want it in plain words', tune: 2, steps: ['brand new', 'fairly new', 'basics', 'expert'], to: 0, slide: 'Slide My level to brand new',
        ask: 'should I change my 401k picks', go: 'Explained from zero', out: "Your prompt: explain my 401k picks like I'm brand new, no jargon" }
    ],
    script: (ex) => ex.tune == null ? [
      { cap: ex.why, scene: ex.scene },
      { cap: 'Tap ⚙️ Options', tool: ['⚙️', 'Auto'], paw: 'tool' },
      { cap: 'Pick Quick', tool: ['⚙️', 'Options'], chips: { list: ['Auto', 'Quick', 'Normal'], on: ex.mode }, paw: 'chip' },
      { cap: 'Say what you need', box: ex.ask, btn: 'Write my prompt', paw: 'btn' },
      { cap: ex.go, out: ex.out }
    ] : [
      { cap: ex.why, scene: ex.scene },
      { cap: 'Tap ⚙️ Options', tool: ['⚙️', 'Auto'], paw: 'tool' },
      { cap: 'Open Fine-tune it', tool: ['⚙️', 'Options'], chips: { list: TUNE, on: ex.tune }, paw: 'chip' },
      { cap: ex.slide, chips: { list: ex.steps, on: ex.to, kind: 'steps' }, paw: 'chip' },
      { cap: 'Say what you need', box: ex.ask, btn: 'Write my prompt', paw: 'btn' },
      { cap: ex.go, out: ex.out }
    ]
  },
  strip: {
    use: 'When you want to fix one answer without starting over.',
    examples: [
      { label: '🙋 Fix an answer', scene: '🤦 Said 10 guests. It is 16.', why: 'Oops, one answer was wrong', jump: 1, back: 'Tap Questions on the strip', there: 'How many guests? 10', fix: 'How many guests?', add: ' 16',
        before: 'Your prompt: a backyard party for 10...', out: 'Your prompt: a backyard party for 16...' },
      { label: '📝 Add to my words', scene: "💡 Forgot: it's a surprise!", why: 'You left out one thing', jump: 0, back: 'Tap Jumble on the strip', there: 'party for Jen, saturday, backyard', fix: 'party for Jen, saturday, backyard', add: ", it's a surprise",
        before: 'Your prompt: a backyard party for Jen...', out: 'Your prompt: a surprise backyard party for Jen...' }
    ],
    script: (ex) => [
      { cap: ex.why, scene: ex.scene },
      { cap: 'Your prompt already landed', chips: { list: STEPS, on: 3, kind: 'steps' }, out: ex.before },
      { cap: ex.back, chips: { list: STEPS, on: ex.jump, kind: 'steps' }, paw: 'chip' },
      { cap: 'Everything is still there', chips: { list: STEPS, on: ex.jump, kind: 'steps' }, box: ex.there },
      { cap: 'Change just that bit', box: ex.fix, add: ex.add, paw: 'box' },
      { cap: 'New prompt, nothing retyped', chips: { list: STEPS, on: 3, kind: 'steps' }, out: ex.out }
    ]
  },
  dock: {
    use: 'Every time. Your thumb always knows where to go.',
    examples: [
      { label: '💬 ChatGPT', app: 'ChatGPT', note: 'meal plan for the week, $80, 2 picky kids', q: 'Any meals they already love?', choices: ['Pasta', 'Tacos', 'Chicken'], out: 'Your prompt: a week of dinners for $80 that 2 picky kids will eat' },
      { label: '✳️ Claude', app: 'Claude', note: "birthday card words for grandma, she's 90", q: 'What tone feels right?', choices: ['Warm', 'Funny', 'Both'], out: 'Your prompt: warm, funny card words for a 90th birthday' },
      { label: '💎 Gemini', app: 'Gemini', note: 'study plan, driving test in 2 weeks', q: 'How much time a day?', choices: ['15 min', '30 min', '1 hour'], out: 'Your prompt: a 2 week, 30 minutes a day driving test plan' }
    ],
    script: (ex) => [
      { cap: 'Done talking? Tap the orange', box: ex.note, btn: 'Write my prompt', paw: 'btn' },
      { cap: 'Same spot, new outfit', box: ex.q, chips: { list: ex.choices, on: 1 }, btn: 'Next', paw: 'btn' },
      { cap: 'Same spot: Copy prompt', out: ex.out, btn: 'Copy prompt', paw: 'btn' },
      { cap: 'Paste it into ' + ex.app, out: '📋 Pasted into ' + ex.app + ', your answer is on the way' }
    ]
  },
  belt: {
    use: 'Right after your prompt lands.',
    examples: [
      { label: '🔊 Hear it', on: 0, scene: '🍳 Hands full, eyes on the stove', why: 'Check it without reading', cap: 'Tap 🔊 Hear', out: '🔊 Pal reads it out loud: "Act as a moving coach. Dana moves to Tucson in March..."' },
      { label: '🩻 X-ray', on: 2, scene: '🤔 Where did all that come from?', why: 'Curious what Pal added?', cap: 'Tap 🩻 X-ray', out: '🩻 Yours: Tucson, March, a Corolla. Pal added: week by week, a checklist' },
      { label: '📝 Notes', on: 4, scene: '📌 Need this again next month', why: 'A prompt worth keeping', cap: 'Tap 📝 Notes', out: "📝 A titled note to keep or share: Dana's Tucson move" }
    ],
    script: (ex) => [
      { cap: ex.why, scene: ex.scene },
      { cap: 'Your prompt lands', out: 'Act as a moving coach. Dana moves to Tucson in March...' },
      { cap: 'The belt sits right under it', out: 'Act as a moving coach. Dana moves to Tucson in March...', chips: { list: BELT, on: -1, kind: 'belt' } },
      { cap: ex.cap, chips: { list: BELT, on: ex.on, kind: 'belt' }, paw: 'chip' },
      { cap: 'Nothing is hidden', chips: { list: BELT, on: ex.on, kind: 'belt' }, out: ex.out }
    ]
  }
};

export const CLIP_KEYS = Object.keys(CLIPS);

/* The frames for one tool and one example (wraps around, so any number is safe). */
export function framesFor(key, ex = 0) {
  const c = CLIPS[key];
  if (!c) return [];
  const list = c.examples;
  return c.script(list[((ex % list.length) + list.length) % list.length]);
}

/* Big and simple mode and the Reduce Motion comic strip: 3 frames, the first, the middle and the last. */
export function keyFrames(frames) {
  if (frames.length <= 3) return frames.slice();
  return [frames[0], frames[Math.floor(frames.length / 2)], frames[frames.length - 1]];
}
