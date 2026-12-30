/* Pal's pick (app/lib/palpick.js, AGT-297 slice 2): the word rules, first match wins, and the order of the four AIs. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { palPick, RULES, ANYTHING_ELSE } from '../app/lib/palpick.js';
import { orderAIs, AI_NAMES, AIS, appLink } from '../app/lib/ais.js';
import { tidyAIs } from '../app/lib/walkkeep.js';

const picks = (ai, list) => { for (const t of list) assert.equal(palPick(t).ai, ai, t); };

test('making a picture: Gemini', () => picks('Gemini', ['make a picture of my dog in a chef hat', 'Can you draw me a birthday cake', 'design a logo for my bake sale', 'turn this into a cartoon drawing', 'compare two logos and make an image of the best one']));
test('anything that changes: Perplexity', () => picks('Perplexity', ['how much does a new roof cost', 'compare two cell phone plans', 'the latest news about the storm', 'what time does the pharmacy open', 'is the library open on Sunday', 'cheapest flights to Denver', 'iPad vs Kindle', 'best vacuum under $200', 'a good dentist near me']));
test('Google apps: Gemini', () => picks('Gemini', ['find an old message in Gmail', 'share a Google Docs file with my sister', 'how to upload to YouTube', 'my Google Calendar is a mess']));
test('letters, long writing, careful reading, code: Claude', () => picks('Claude', ['a letter to my landlord about the heat', 'write an email to my boss', 'a toast for my brother', 'understand my lease', 'read over this contract', 'fix my python script', 'a thank you card to my neighbor Dana', 'help me with some code']));
test('everything else: ChatGPT', () => picks('ChatGPT', ['', 'plan a picnic', 'my tv remote stopped working', 'what is the dress code for a church wedding', 'hang a picture on a brick wall', 'I forgot my email password', 'my old job was better for me']));

test('first match wins, and the wording is the locked wording', () => {
  assert.deepEqual(palPick('draw a picture for a letter'), { ai: 'Gemini', why: 'You want a picture, or you live in Google apps' });
  assert.deepEqual(palPick('a letter comparing prices'), { ai: 'Perplexity', why: 'You want today\'s facts with links to check' });
  assert.deepEqual(palPick('write a letter in Google Docs'), { ai: 'Gemini', why: 'You want a picture, or you live in Google apps' });
  assert.deepEqual(palPick('write a letter'), { ai: 'Claude', why: 'You want careful writing or help with a long document' });
  assert.deepEqual(palPick('hi'), { ai: 'ChatGPT', why: 'You\'re not sure. It\'s a good all-rounder' });
  assert.deepEqual(RULES.map((r) => r.ai), ['Gemini', 'Perplexity', 'Gemini', 'Claude']);
  assert.ok(!/\u2014/.test(JSON.stringify([RULES, ANYTHING_ELSE])), 'no em dashes');
});
test('the walk\'s own opening line is not your words', () => assert.equal(palPick('I need help with writing something.\na silly joke').ai, 'ChatGPT'));

test('order: the pick, then the last used, then the usual', () => {
  const l = ['ChatGPT', 'Claude', 'Gemini', 'Perplexity'].map((name) => ({ name })), names = (...a) => orderAIs(l, ...a).map((x) => x.name).join(',');
  assert.equal(names(), 'ChatGPT,Claude,Gemini,Perplexity');
  assert.equal(names('Gemini'), 'Gemini,ChatGPT,Claude,Perplexity');
  assert.equal(names('Gemini', 'Perplexity'), 'Perplexity,Gemini,ChatGPT,Claude');
  assert.equal(names('Claude', 'Claude'), 'Claude,ChatGPT,Gemini,Perplexity');
});

test('only the AIs they use: a rule for one they do not is passed over', () => {
  const three = ['ChatGPT', 'Gemini', 'Perplexity'];
  assert.equal(palPick('a letter to my landlord about the heat', three).ai, 'ChatGPT');
  assert.equal(palPick('write a letter in Google Docs', three).ai, 'Gemini');
  assert.equal(palPick('how much does a new roof cost', three).ai, 'Perplexity');
  assert.deepEqual(palPick('plan a picnic', ['Gemini', 'Perplexity']), { ai: 'Gemini', why: 'It handles most things well' });
  for (const n of AI_NAMES) for (const t of ['', 'draw me a cake', 'a letter', 'iPad vs Kindle']) assert.equal(palPick(t, [n]).ai, n);
  assert.deepEqual(tidyAIs('Perplexity,ChatGPT,Nope'), ['ChatGPT', 'Perplexity']);
  for (const all of ['', null, 'Nope']) assert.deepEqual(tidyAIs(all), AI_NAMES);
});

test('app links (AGT-302): only ChatGPT and Perplexity, only on iPhone, only from the Home Screen icon', () => {
  const iPhone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', all = (ua, home) => AIS.map((a) => appLink(a, ua, home));
  assert.deepEqual(all(iPhone, true), ['chatgpt://', '', '', 'perplexity-app://']);
  for (const [ua, home] of [[iPhone, false], ['Mozilla/5.0 (Linux; Android 15)', true], ['Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X)', true], ['Mozilla/5.0 (Macintosh)', true], ['', true]]) assert.deepEqual(all(ua, home), ['', '', '', ''], ua + home);
});
