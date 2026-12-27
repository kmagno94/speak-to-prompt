/* Motion kit guard (#129, spec locked 12/26): calm app, bouncy Pal. Taps are 150ms, reveals 250ms, and both come from
   the kit, so a new hard-coded speed fails here. Loops, progress bars, one-time attention pulses, Pal and the paper
   keep their own timing: add one to OWN with a reason if it belongs there. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const app = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'app');
const files = ['app.css', ...readdirSync(app).filter((f) => f.endsWith('.svelte'))];
const OWN = {
  'pal and paper': ['jp-snap', 'jp-unfold', 'sheetwords', 'fn-unfold', 'jp-chefhop', 'hop', 'jp-cheer', 'ft-wave', 'xscan'],
  'attention pulses': ['spinonce', 'dockpulse', 'keepglow', 'ft-glow', 'readyzoom', 'catchpulse', 'chipglow'],
  'classic logo, party bits, a filling bar': ['speak', 'settle', 'fall', 'pop', 'jp-fill'],
};
const own = new Set(Object.values(OWN).flat());
/* The cooking show and the first-run story are paper and Pal from end to end; Simple pot is the original pot, kept at its own timing (v2.1.126). */
const SHOWS = new Set(['CookPot.svelte', 'OldPot.svelte', 'FirstRun.svelte']);

/* The styles without their Reduce Motion blocks (the kit is 0ms there, so those fades carry their own time). */
function styles(f) {
  let s = readFileSync(path.join(app, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  if (f.endsWith('.svelte')) s = s.slice(s.indexOf('<style') < 0 ? s.length : s.indexOf('<style'));
  for (let m; (m = /@media \(prefers-reduced-motion: reduce\) *\{/.exec(s));) {
    let d = 1, j = m.index + m[0].length;
    while (d && j < s.length) { if (s[j] === '{') d++; else if (s[j] === '}') d--; j++; }
    s = s.slice(0, m.index) + s.slice(j);
  }
  return s;
}

test('motion kit: transitions use the shared speeds (a linear one is a progress bar)', () => {
  const bad = files.flatMap((f) => (styles(f).match(/transition: [^;}]*/g) || []).filter((d) => d.split(',').some((x) => /(^|[\s(])\d*\.?\d+m?s\b/.test(x.replace(/\b0m?s\b/g, '')) && !/linear/.test(x))).map((d) => f + ': ' + d));
  assert.deepEqual(bad, []);
});
test('motion kit: reveals use the shared speed; only loops and the listed few keep their own', () => {
  const bad = files.filter((f) => !SHOWS.has(f)).flatMap((f) => (styles(f).match(/animation: [^;}]*/g) || []).filter((d) => !/infinite/.test(d) && /\d*\.?\d+m?s\b/.test(d) && !own.has(d.slice(11).split(/\s/)[0])).map((d) => f + ': ' + d));
  assert.deepEqual(bad, []);
});
test('motion kit: Svelte transitions take SPEED, not a number', () => {
  const bad = files.flatMap((f) => (readFileSync(path.join(app, f), 'utf8').match(/duration: [^}]*ms\(\d+\)/g) || []).map((d) => f + ': ' + d));
  assert.deepEqual(bad, []);
});
test('motion kit: app.css and motion.js hold the same numbers', () => {
  const css = readFileSync(path.join(app, 'app.css'), 'utf8'), js = readFileSync(path.join(app, 'lib/motion.js'), 'utf8');
  const [, tap, reveal, scroll] = /tap: (\d+), reveal: (\d+), scroll: (\d+)/.exec(js);
  for (const [k, v] of [['fast', tap], ['reveal', reveal], ['scroll', scroll]]) assert.match(css, new RegExp('--dur-' + k + ': ' + v + 'ms'));
});
