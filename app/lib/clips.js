/* 🎬 Pal's Picture Show (#117, SPEC LOCKED 12/16): one scripted mini clip per tool belt stop, played by
   PalClip.svelte on the #93 beat engine (lib/beats.js). No video files: each frame is a tiny copy of the tool
   drawn from a few slots, with Pal's paw tapping and one caption.
   One script per tool, examples as data: script(example) gives the frames, and the 2 or 3 examples are the
   Ways to use it chips in Field Notes (each replays the same script with a different example).
   Frame slots (all optional): cap (the caption, always), tool ([icon, word] the belt button), box (fake words box),
   add (words that just got added to the box, highlighted), meter (0 to 100, the 👻 bar), chips ({ list, on, kind }:
   kind 'chips' | 'steps' | 'belt'), btn (the dock button), out (the result bubble), paw ('tool' | 'box' | 'chip' |
   'btn' | 'out', what Pal's paw taps). Everything here is made up and stays on the page: nothing sent or saved.
   No em dashes anywhere (user-facing). */

export const FRAME_MS = 1600;   /* about 6 to 8 seconds a clip */
export const LEAD_MS = 1000;    /* tour: the spotlight lands, then the clip starts about 1s later */

const BELT = ['🔊 Hear', '✨ Glow', '🩻 X-ray', '🧠 Remember', '📝 Notes'];
const STEPS = ['Jumble', 'Questions', 'Cooking', 'Prompt', 'Extras'];

export const CLIPS = {
  start: {
    use: 'When the box is blank and your brain is too.',
    examples: [
      { label: '🎂 A party', goals: ['Plan something', 'Write a message', 'Learn a thing'], pick: 0, note: 'plan my dad\'s 70th, backyard, about 20 people' },
      { label: '✉️ A message', goals: ['Plan something', 'Write a message', 'Learn a thing'], pick: 1, note: 'text my landlord the sink is leaking again' },
      { label: '🎸 A new skill', goals: ['Plan something', 'Write a message', 'Learn a thing'], pick: 2, note: 'learn 3 guitar chords in a week' }
    ],
    script: (ex) => [
      { cap: 'Tap 🧭 Start', tool: ['🧭', 'Start'], paw: 'tool' },
      { cap: 'Not sure? Pick a goal', tool: ['🧭', 'Start'], chips: { list: ex.goals, on: ex.pick }, paw: 'chip' },
      { cap: 'Pal starts your note', box: ex.note, paw: 'box' },
      { cap: 'Tap Write my prompt', box: ex.note, btn: 'Write my prompt', paw: 'btn' }
    ]
  },
  find: {
    use: 'When you just want a place, a thing or a video, fast.',
    examples: [
      { label: '🍜 Food', chip: 0, say: 'ramen near me, open late', out: '🗺️ Open in Maps: late night ramen' },
      { label: '🛒 Amazon', chip: 1, say: 'rain boots for a 6 year old', out: '🛒 Open in Amazon: kids rain boots' },
      { label: '▶️ YouTube', chip: 2, say: 'fix a squeaky door hinge', out: '▶️ Open in YouTube: squeaky hinge fix' }
    ],
    script: (ex) => [
      { cap: 'Tap ⚡ Find', tool: ['⚡', 'Find'], paw: 'tool' },
      { cap: 'Pick ' + ex.label.replace(/^\S+\s/, ''), tool: ['⚡', 'Find'], chips: { list: ['🍜 Food', '🛒 Amazon', '▶️ YouTube'], on: ex.chip }, paw: 'chip' },
      { cap: 'Say it your way', box: ex.say, paw: 'box' },
      { cap: 'One tap and it opens', box: ex.say, out: ex.out, paw: 'out' }
    ]
  },
  boost: {
    use: 'When your words feel thin and you want a better answer.',
    examples: [
      { label: '✈️ A trip', note: 'plan a weekend trip', adds: ['Who it\'s for', 'Budget', 'Dates'], on: 1, added: ' for 2, about $400' },
      { label: '📄 A resume', note: 'fix my resume', adds: ['Who it\'s for', 'The job', 'Deadline'], on: 1, added: ' for a barista job' },
      { label: '🍝 Dinner', note: 'dinner ideas', adds: ['Who it\'s for', 'Allergies', 'Time'], on: 1, added: ', no nuts' }
    ],
    script: (ex) => [
      { cap: 'Your words, a bit thin', box: ex.note, meter: 25 },
      { cap: 'Tap ✨ Boost', box: ex.note, meter: 25, tool: ['✨', 'Boost'], paw: 'tool' },
      { cap: 'Pick what\'s missing', box: ex.note, meter: 25, chips: { list: ex.adds, on: ex.on }, paw: 'chip' },
      { cap: 'Stronger in one tap', box: ex.note, add: ex.added, meter: 80 }
    ]
  },
  context: {
    use: 'When you keep explaining the same thing about you.',
    examples: [
      { label: '👩‍🏫 Your job', saved: 'I teach 3rd grade in Ohio', chip: '👩‍🏫 My job', out: 'Every prompt knows: 3rd grade teacher' },
      { label: '🥜 Allergies', saved: 'My son is allergic to peanuts', chip: '🥜 Allergies', out: 'Every prompt knows: no peanuts' },
      { label: '👥 Your team', saved: 'I run a team of 5 nurses', chip: '👥 My team', out: 'Every prompt knows: team of 5 nurses' }
    ],
    script: (ex) => [
      { cap: 'Tap 📎 Context', tool: ['📎', 'Context'], paw: 'tool' },
      { cap: 'Save it once', tool: ['📎', 'Context'], box: ex.saved, paw: 'box' },
      { cap: 'Pick it', chips: { list: [ex.chip], on: 0 }, paw: 'chip' },
      { cap: 'Never type it again', chips: { list: [ex.chip], on: 0 }, out: ex.out }
    ]
  },
  options: {
    use: 'When you want it faster, or more polished.',
    examples: [
      { label: '🤖 Auto', on: 0, out: 'Pal picks the best way for you', cap: 'Auto picks for you' },
      { label: '⚡ Quick', on: 1, out: 'A starter prompt right away', cap: 'Quick is instant' },
      { label: '🔑 Full', on: 2, out: 'A question or two, then a polished prompt', cap: 'Full asks first' }
    ],
    script: (ex) => [
      { cap: 'Tap ⚙️ Options', tool: ['⚙️', 'Options'], paw: 'tool' },
      { cap: 'Pick a speed', tool: ['⚙️', 'Options'], chips: { list: ['Auto', 'Quick', 'Full'], on: -1 } },
      { cap: ex.cap, tool: ['⚙️', 'Options'], chips: { list: ['Auto', 'Quick', 'Full'], on: ex.on }, paw: 'chip' },
      { cap: ex.cap, chips: { list: ['Auto', 'Quick', 'Full'], on: ex.on }, out: ex.out }
    ]
  },
  strip: {
    use: 'When you want to know where you are, or go back a step.',
    examples: [
      { label: '🙋 Back to questions', jump: 1, out: 'Back on your questions, answers kept' },
      { label: '📝 Back to my words', jump: 0, out: 'Back on your words, ready to tweak' }
    ],
    script: (ex) => [
      { cap: 'The lit step is you', chips: { list: STEPS, on: 0, kind: 'steps' } },
      { cap: 'It moves as you go', chips: { list: STEPS, on: 3, kind: 'steps' } },
      { cap: 'Tap a step to jump back', chips: { list: STEPS, on: ex.jump, kind: 'steps' }, paw: 'chip' },
      { cap: 'Right where you left it', chips: { list: STEPS, on: ex.jump, kind: 'steps' }, out: ex.out }
    ]
  },
  dock: {
    use: 'Every time. Your thumb always knows where to go.',
    examples: [
      { label: '💬 ChatGPT', app: 'ChatGPT' },
      { label: '✳️ Claude', app: 'Claude' },
      { label: '💎 Gemini', app: 'Gemini' }
    ],
    script: (ex) => [
      { cap: 'Tap the orange button', btn: 'Write my prompt', paw: 'btn' },
      { cap: 'Same spot, new outfit', btn: 'Next', paw: 'btn' },
      { cap: 'Copy your prompt', btn: 'Copy prompt', paw: 'btn' },
      { cap: 'Paste it into ' + ex.app, out: '📋 Pasted into ' + ex.app }
    ]
  },
  belt: {
    use: 'Right after your prompt lands.',
    examples: [
      { label: '🔊 Hear it', on: 0, cap: 'Tap 🔊 Hear', out: '🔊 Pal reads your prompt out loud' },
      { label: '🩻 X-ray', on: 2, cap: 'Tap 🩻 X-ray', out: '🩻 See which parts came from your words' },
      { label: '📝 Notes', on: 4, cap: 'Tap 📝 Notes', out: '📝 Saved to your notes' }
    ],
    script: (ex) => [
      { cap: 'Your prompt lands', out: 'Act as a party planner...' },
      { cap: 'The belt sits right under it', out: 'Act as a party planner...', chips: { list: BELT, on: -1, kind: 'belt' } },
      { cap: ex.cap, out: 'Act as a party planner...', chips: { list: BELT, on: ex.on, kind: 'belt' }, paw: 'chip' },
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
