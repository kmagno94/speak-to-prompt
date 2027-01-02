// 📱 My apps in Car mode (AGT-303): the plain rules in app/lib/carapps.js. Run: node --test tests/carapps.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { APPS, DEFAULTS, SLOTS, appHref, iconOf, ownHref, readApps, saveApps } from '../app/lib/carapps.js';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1', ANDROID = 'Mozilla/5.0 (Linux; Android 15) Chrome/130 Mobile';
const ids = (raw) => readApps(raw).map((a) => a.id);
const app = (id) => APPS.find((a) => a.id === id);

test('nothing saved, or a broken save: the first four; an emptied row stays empty', () => {
  for (const raw of [null, undefined, '', '{', 'null', '7', '"spotify"', '{"a":1}']) assert.deepEqual(ids(raw), DEFAULTS, String(raw));
  assert.deepEqual(ids('[]'), []);
  assert.deepEqual(ids('["waze","waze","nope",null,5,{"name":"x"},{"name":"Bad","own":"javascript:alert(1)"},"audible"]'), ['waze', 'audible'], 'only what can be used, once each');
  assert.equal(readApps(JSON.stringify(APPS.map((a) => a.id))).length, SLOTS, 'four at most');
});

test('what you save comes back the same', () => {
  const list = [app('podcasts'), { id: 'own:home', name: 'Home', own: 'Drive home' }, { id: 'own:radio', name: 'Radio', own: 'https://radio.example/live?x=1' }];
  assert.deepEqual(readApps(saveApps(list)), list);
});

test('your own: a link as it is, a Shortcut by its name, and nothing that could run code', () => {
  for (const bad of ['', '   ', 'javascript:alert(1)', 'javascript://x%0aalert(1)', 'JavaScript:alert(1)', ' javascript:alert(1)', 'java\tscript:alert(1)', 'data:text/html,x', 'vbscript:x', 'file:///etc/passwd', 'blob:x', 'about:blank', 'view-source:https://a.com', 'http://a.com', 'https://a.com/a b', 'tel:911'])
    assert.equal(ownHref(bad), '', JSON.stringify(bad));
  assert.equal(ownHref(' https://a.com/x?y=1 '), 'https://a.com/x?y=1');
  assert.equal(ownHref('starbucks://'), 'starbucks://');
  assert.equal(ownHref('Drive home & text Sam'), 'shortcuts://run-shortcut?name=Drive%20home%20%26%20text%20Sam');
  assert.equal(ownHref('Lights: on'), 'shortcuts://run-shortcut?name=Lights%3A%20on');
  assert.match(ownHref('a'.repeat(59) + '🚗🚗'), /a%F0%9F%9A%97$/, 'a long name never cuts an emoji in half');
});

test('which link: website in Safari, app link from the Home Screen icon, Apple Maps its app in both, websites on Android', () => {
  for (const a of APPS) {
    assert.match(a.site, /^https:\/\//, a.name); assert.match(a.app, /^[a-z]+:\/\/$/, a.name);
    assert.equal(appHref(a, IPHONE, false), a.id === 'amaps' ? a.app : a.site, a.name + ' in Safari');
    assert.equal(appHref(a, IPHONE, true), a.app, a.name + ' from the icon');
    for (const home of [true, false]) assert.equal(appHref(a, ANDROID, home), a.site, a.name + ' on Android');
  }
  assert.equal(appHref({ name: 'Home', own: 'Drive home' }, IPHONE, false), 'shortcuts://run-shortcut?name=Drive%20home');
});

test('every app, and your own, has its drawing in app-icons.svg, with no em dash and no emoji in it', () => {
  const svg = readFileSync(new URL('../app/pal/app-icons.svg', import.meta.url), 'utf8');
  for (const a of [...APPS, { name: 'Mine', own: 'x' }]) assert.ok(svg.includes(`<symbol id="${iconOf(a).slice(1)}"`), a.name);
  assert.doesNotMatch(svg, /\u2014|\p{Extended_Pictographic}/u);
});
