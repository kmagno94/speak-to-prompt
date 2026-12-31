import test from 'node:test';
import assert from 'node:assert/strict';
globalThis.__DEV_OK__ = false;
const { COACH, wantsCoach, pickedCoach, saidCoach, readCoach, withCoach, withoutCoach } = await import('../app/lib/shortcutcoach.js');
const { CATEGORIES } = await import('../app/lib/starters.js');
const { compose } = await import('../app/lib/walk.js');

test('the starter, Guide me, and Tech, Set up a Shortcut all switch it on, and nothing else does', () => {
  assert.ok(wantsCoach('I need help with ' + CATEGORIES.find((c) => c.id === 'shortcut').phrase + '.'));
  assert.ok(wantsCoach(compose({ kind: 'else', topic: 'shortcut', words: '' })));
  assert.ok(wantsCoach('I need help with tech and my devices.\nWhat I want: Set up a Shortcut.\nDevices: iPhone.'));
  for (const no of ['', 'find me a shortcut to work', 'what is an Apple Shortcut', 'I need help with writing something.']) assert.ok(!wantsCoach(no), no);
});
test('added once at the end, however many times it runs, and it comes off clean', () => {
  const one = withCoach('PROMPT', true);
  assert.equal(one, 'PROMPT\n\n' + COACH);
  assert.equal(withCoach(one, true), one);
  assert.equal(withoutCoach(one), 'PROMPT');
  assert.equal(withCoach(one + '\nMy extra line.', true).split(COACH).length, 2);
  assert.equal(withCoach('PROMPT', false), 'PROMPT');
});
test('it says the parts that matter, with no em dash, and stays short', () => {
  for (const want of ['screenshot of every action', 'Miss 0 of 3', 'At 3 misses in a row', 'By hand', 'duplicate the shortcut', 'Describe a change', 'private details covered', 'Android']) assert.ok(COACH.includes(want), want);
  assert.ok(!/[\u2013\u2014]/.test(COACH));
  assert.ok(COACH.length < 3300, String(COACH.length));
});

/* Nobody picked the starter: said their own way. A miss found on staging goes in one of these lists first. */
const YES = [
  'make a shortcut to silence my phone at work', "ok um I want a shortcut that starts my coffee timer and texts me when it's done, keep it simple",
  'can you help me build an iphone shortcut for logging my water', 'I need an Apple Shortcut that texts my wife when I leave work',
  'so I was thinking like a short cut where I tap it and it opens my playlist and turns on do not disturb', 'create a new shortcut called Trash Night',
  "my shortcut isn't working, it keeps saving to the wrong list", "the iphone shortcut I made won't run at night", 'spin up a shortcut for my morning routine',
  'I want to automate my lights with a shortcut', 'I want to use the shortcuts app to remind me about trash, build me a shortcut', 'help me with a shortcut to add groceries to my reminders',
  'I have a shortcut that saves my voice notes and I want it to ask me first', 'fix my battery shortcut', 'I know the keyboard shortcut already. Now make me a shortcut that resizes photos.',
  'Shortcut idea: tap once, logs my mood to a note', 'write me a prompt for describe a shortcut that does my alarm', 'could you turn this into a shortcut, every friday text my roommate about rent',
  'iphone shortcut to scan receipts into notes', "I've been working on a shortcut and the second action is wrong", 'I wanna make something in the shortcuts app that sends my location to my mom',
  'I keep trying to get a shortcut to send my ETA and it fails', 'give me a shortcut that converts my notes to pdf', 'want a shortcut for tracking my tips after every shift', 'build me one of those iphone shortcuts that logs calories',
  'um I need a shortcut, when I get to work it should clock me in on a note', 'trying to figure out a shortcut that skips songs under two minutes', 'my mom needs a shortcut on her phone to call all of us', 'I started a shortcut for my grocery list but got stuck',
  "let's do a shortcut that sends happy birthday texts", 'can siri run a shortcut that opens my garage, help me make it', 'the shortcut keeps crashing when it opens maps, fix it',
  'so shortcuts, can we make one for my workout timer', 'please write out a shortcut for sending my hours to my boss', 'trying to improve my shortcut so it stops asking permission', 'I am stuck on step 3 of my shortcut',
  'I need help with a shortcut', "help, my shortcuts automation doesn't run anymore", 'would be cool to have a shortcut that reads the weather while I brush my teeth',
  'make a siri shortcut for calling mom', 'set up a couple of shortcuts for my dad', 'I\u2019d like a shortcut that turns on low power mode', 'build a shortcut on my mac that renames files'
];
const NO = [
  '', 'help me plan a 5k', 'what is an Apple Shortcut', 'what are iPhone shortcuts good for', 'help me understand how shortcuts work', 'I want to understand what the shortcuts app does',
  "what's the keyboard shortcut for a screenshot on mac", 'make a list of excel shortcuts', 'make me a cheat sheet of keyboard shortcuts for photoshop', 'create a desktop shortcut for chrome', 'I need a shortcut to work that avoids the highway',
  'I want to make dinner faster with a few shortcuts', 'change my commute, the shortcut is closed', 'I need ideas to make studying easier, any shortcuts', 'create a resume, I tend to take shortcuts',
  'plan my week, I have a habit of taking shortcuts that backfire', 'fix my essay, my teacher says I take shortcuts', 'How do I add a shortcut to my home screen for a website', 'make a shortcut key for my macro',
  'make flashcards of mac shortcuts', 'compare apple shortcuts and zapier', 'write an email saying there are no shortcuts to quality', 'help me write a story about a boy who finds a shortcut in the woods',
  'make a poster for the shortcut cafe', 'plan a hike with a shortcut back to the car', 'is taking a shortcut on this repair a bad idea', 'my kid uses shortcuts in math, how do I help',
  'shortcuts to cleaning a kitchen fast', 'write a review of the movie shortcut', 'any shortcuts for folding fitted sheets',
  'find a shortcut through the park', "there's no shortcut to success, write me a speech", 'I want a shortcut to learning spanish', 'I want to lose weight without shortcuts', 'write a blog post about building iphone shortcuts',
  "I don't want a shortcut, just explain it", 'I took a shortcut and got lost', 'I need a meal plan, no shortcuts',
  'I need help with improving my JumblePal web app.\nadding a workflow in starters to spin up a shortcut', 'cooking shortcuts for weeknight dinners', 'I need study shortcuts for my exam'
];
test('it hears a Shortcut in their own words, and stays quiet for every other kind', () => {
  assert.deepEqual(YES.filter((t) => !saidCoach(t)), [], 'missed');
  assert.deepEqual(NO.filter((t) => saidCoach(t)), [], 'false alarms');
  assert.ok(!pickedCoach(YES[0]) && wantsCoach(YES[0]), 'said, not picked');
});
test('with a key, the category Gemini already sends back catches what the rules missed, never other kinds', () => {
  const quiet = 'every night at ten my phone should go dark and text my mom goodnight';
  assert.ok(!wantsCoach(quiet) && wantsCoach(quiet, 'Shortcuts') && !wantsCoach(quiet, 'Family'));
  assert.ok(!readCoach('excel shortcuts for merging cells', 'Shortcuts') && !readCoach('I need help with improving my JumblePal web app.\nadd a starter', 'Shortcuts'));
});
