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
const SHOWS = new Set(['CookPot.svelte', 'OldPot.svelte', 'FirstRun.svelte', 'FirstRunPlay.svelte']);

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

/* Speed audit (AGT-305): things leave faster than they come, and only transform and opacity move. */
test('speed audit: leaving is 20 to 35% faster than coming in, the same number in app.css', () => {
  const css = readFileSync(path.join(app, 'app.css'), 'utf8'), js = readFileSync(path.join(app, 'lib/motion.js'), 'utf8');
  const reveal = +/reveal: (\d+)/.exec(js)[1], exit = +/exit: (\d+)/.exec(js)[1];
  assert.ok(exit <= reveal * 0.8 && exit >= reveal * 0.65, `${exit}ms out, ${reveal}ms in`);
  assert.match(css, new RegExp('--dur-exit: ' + exit + 'ms'));
});
const LAYOUT = /(^|[\s,;{])(top|left|right|bottom|inset|(?:min-|max-)?(?:width|height)|margin(?:-\w+)?|padding(?:-\w+)?|grid-template\S*|all)(?=[\s:])/;
test('speed audit: no transition, keyframe or Svelte slide animates the layout', () => {
  const bad = [];
  for (const f of files) {
    const src = readFileSync(path.join(app, f), 'utf8'), s = (f.endsWith('.svelte') ? src.slice(Math.max(0, src.indexOf('<style'))) : src).replace(/\/\*[\s\S]*?\*\//g, '');
    for (const m of s.matchAll(/transition: ([^;}]*)/g)) if (LAYOUT.test(m[1])) bad.push(f + ': ' + m[0]);
    for (const m of s.matchAll(/@keyframes [\w-]+ *\{((?:[^{}]*\{[^{}]*\})*)/g)) for (const b of m[1].matchAll(/\{([^{}]*)\}/g)) if (LAYOUT.test(b[1])) bad.push(f + ': ' + m[0].slice(0, 80));
    if (/(?:in|out|transition):slide\b/.test(src)) bad.push(f + ': slide animates height, use glide');
  }
  assert.deepEqual(bad, []);
});

/* Touch feel (AGT-299) */
const all = [...files, ...readdirSync(path.join(app, 'lib')).filter((f) => f.endsWith('.svelte')).map((f) => 'lib/' + f)];
const css = (f) => { const s = readFileSync(path.join(app, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, ''); return f.endsWith('.css') ? s : (/<style[^>]*>([\s\S]*)<\/style>/.exec(s) || ['', ''])[1]; };
test('touch feel: every :hover sits in @media (hover: hover), so a tap never leaves one stuck', () => {
  const bad = all.flatMap((f) => {
    let s = css(f);
    for (let m; (m = /@media \(hover: hover\) *\{/.exec(s));) { let d = 1, j = m.index + m[0].length; while (d && j < s.length) { if (s[j] === '{') d++; else if (s[j] === '}') d--; j++; } s = s.slice(0, m.index) + s.slice(j); }
    return (s.match(/[^{}]*:hover[^{}]*\{/g) || []).map((x) => f + ': ' + x.trim());
  });
  assert.deepEqual(bad, []);
});
test('touch feel: no text box is styled under 16px, so iPhone never zooms in on one', () => {
  const small = { '--fs-xs': 13, '--fs-sm': 15 }, bad = [], base = css('app.css');
  for (const f of all) {
    const src = readFileSync(path.join(app, f), 'utf8'), names = new Set(['input', 'textarea', 'select']);
    for (const [tag] of src.matchAll(/<(?:input|textarea|select)\b(?:"[^"]*"|\{[^}]*\}|[^>"{])*>/g)) {
      if (/type="(checkbox|radio|range|file)"/.test(tag)) continue;
      const id = /\bid="([\w-]+)"/.exec(tag), cls = /\bclass="([\w -]+)"/.exec(tag);
      if (id) names.add('#' + id[1]); if (cls) cls[1].split(' ').forEach((c) => names.add('.' + c));
    }
    for (const [, sel, body] of (f === 'app.css' ? base : css(f) + '\n' + base).matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      const hits = sel.split(',').some((x) => { const last = x.trim().split(/[\s>+~]+/).pop().replace(/::?[\w-]+(\([^)]*\))?/g, ''); return [...names].some((n) => last === n || last.endsWith(n) || (/^[.#]/.test(n) ? last.includes(n) && !/[\w-]/.test(last[last.indexOf(n) + n.length] || '') : new RegExp('^' + n + '(?![\\w-])').test(last))) && !/type=["']?(checkbox|radio|range|file)/.test(x); });
      if (!hits) continue;
      const m = /font(?:-size)?:[^;]*?(?:(\d+(?:\.\d+)?)px|var\((--fs-\w+)\))/.exec(body), px = m && (m[1] ? +m[1] : small[m[2]] || 99);
      if (px && px < 16) bad.push(f + ': ' + sel.trim() + ' ' + px + 'px');
    }
  }
  assert.deepEqual([...new Set(bad)], []);
});
