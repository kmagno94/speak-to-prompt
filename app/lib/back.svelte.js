/* Back means back (Package C3, SPEC LOCKED 12/08, nav research fold-in).
   The phone's Back (the button, or Safari's edge swipe, which is the same history step) follows the trip:
     1. An open pouch closes first: a dialog (Glow-Up, Your privacy, ...), X-ray, a results belt pouch (Remember,
        Notes), a tool belt pouch (Start, Find, Boost, Context, Options) or the Not sure where to start? helper.
     2. Then one stage back: Prompt → Questions → Jumble, by scrolling there. Nothing is cleared: your words,
        answers and prompt all stay. Forward walks the same steps the other way.
     3. Mid-cook (the cooking screen is up, questions included), Back goes to the words box while it keeps cooking,
        and the cooking pill says "Still cooking" with Jump back (Forward does the same as Jump back).
     4. Only from the Jumble stage, with nothing open, does Back leave the site.
   How: the page never changes its address. It keeps a few same-address history entries ("tokens"), each with its
   place in history.state ({ stp: 1, idx }), and pushes one more whenever there is one more thing Back can undo
   (a pouch opened, a stage reached). Each Back the browser takes lands on a token; this file then does the next
   thing on the list above. With nothing left to undo, it hops over every token behind it and leaves the site.
   Entries are never removed, so a token left over (a pouch closed with its X) only means the next Back does
   the next useful thing. A refresh keeps the tokens (the browser does), and the page comes back on Jumble, so
   Back from there leaves in one tap. No swipes or drags of our own anywhere: Safari's edge swipe always wins.
   Nothing about your words goes into history: only a number. */
import { ui } from './ui.svelte.js';
import { xray } from './xray.svelte.js';
import { starter } from './starter.svelte.js';
import { tour } from './tour.svelte.js';
import { walk } from './walk.svelte.js';
import { duel } from './duel.svelte.js';
import { ms } from './motion.js';

const byId = (id) => document.getElementById(id);
const vis = (el) => !!el && !el.hidden && !el.closest('[hidden]');

let idx = 0;            // our place in history (0 = the page as it loaded, or the base after a refresh)
let quietUntil = 0;     // while Back or Forward scrolls, the scroll spy waits, so it never pushes over Forward
let view = 'jumble';    // the stage you're on: 'jumble' | 'questions' | 'prompt' | 'cook'
let wasLanded = false;

function landed() { return vis(byId('result')) && !!byId('output')?.value && !!byId('madeBy')?.textContent.trim(); }
/* The Questions stage after landing: the question card, or your note (it keeps your answers once the card is gone). */
function questionsEl() { return vis(byId('qa')) ? byId('qa') : vis(byId('noteCard')) ? byId('noteCard') : null; }
const targets = {
  jumble: () => byId('thoughts')?.closest('form') || byId('thoughts'),
  questions: questionsEl,
  prompt: () => byId('result')
};
/* The stages you can step through once the prompt has landed, top to bottom. */
function stages() { return ['jumble', questionsEl() ? 'questions' : null, 'prompt'].filter(Boolean); }
/* The stage in view once you scroll yourself. Your note (the Questions stage once the card is gone) sits inside the
   prompt card, so on the card it keeps whichever of the two you stepped to; above it, it's the questions card or Jumble. */
function spy() {
  const line = innerHeight / 3, top = (el) => (vis(el) ? el.getBoundingClientRect().top : Infinity);
  if (top(byId('result')) <= line) return view === 'questions' && !vis(byId('qa')) ? 'questions' : 'prompt';
  return top(byId('qa')) <= line ? 'questions' : 'jumble';
}
/* Step to a stage. Questions after landing opens your note (it holds your answers); Prompt folds it again. */
function go(k) {
  const el = targets[k]?.();
  view = k;
  quietUntil = performance.now() + 1200;
  if (!el) return;
  const tog = byId('noteToggle'), open = tog?.getAttribute('aria-expanded') === 'true';
  if (k === 'questions' && el.id === 'noteCard' && !open) tog.click();
  if (k === 'prompt' && open) tog.click();
  const how = ms(1) ? 'smooth' : 'auto';
  el.scrollIntoView({ block: 'start', behavior: how });   /* the same spot the trail's tap-to-jump lands on */
}

/* The open pouch, as a function that closes it, or null. Topmost first: a dialog or X-ray anywhere, then the pouches of the stage you're on. */
function openPouch() {
  const dialogs = [...document.querySelectorAll('dialog[open]')];
  const d = dialogs[dialogs.length - 1];
  if (d) return () => { if (typeof d.requestClose === 'function') d.requestClose(); else d.close(); };
  /* 🚶 Walk with Pal (AGT-297): Back is its own Back button; opened from 🧭 Start, the first screen's Back is the normal page. */
  /* 🃏 This or That: the same as its own Back button, down to its first screen. */
  if (duel.on && duel.step !== 'start') return () => duel.back();
  if (walk.on && walk.canBack) return () => walk.back();
  if (walk.on && walk.phase === 'steps' && walk.door) return () => walk.onleave?.();
  if (xray.show) return () => { xray.show = false; };
  /* D1: Pal's tour counts as a pouch: Back ends it first, and the page stays in Explore. */
  if (tour.active && ui.cookPill) return () => tour.end();
  /* D3: a tour opened from 🛂 Tour or the Start pouch before or after a cook closes the same way. */
  if (tour.active && tour.door === 'explore' && !ui.cookScreen) return () => tour.end();
  /* D2: so does Door 2's walk along the real page at the end of the first-run tutorial. */
  if (tour.active && tour.door.startsWith('firstrun')) return () => tour.end();
  /* The belts' pouches count on their own stage only: a belt pouch left open up top while you cook or read the
     prompt is out of sight, so Back there steps back a stage instead of closing something you can't see. */
  if (ui.resultPouch && landed() && view !== 'jumble') return () => { ui.resultPouch = ''; };
  if (view !== 'jumble' || ui.cookScreen) return null;
  const tool = document.querySelector('#toolBelt .tool[aria-expanded="true"]');
  if (tool) return () => tool.click();
  if (starter.open || starter.ideas) return () => { starter.close(); starter.ideas = false; };
  return null;
}

function depth() {
  if (view === 'cook') return 1;
  if (view === 'jumble') return 0;
  return stages().indexOf(view);
}
function needed() { return Math.max(0, depth()) + (openPouch() ? 1 : 0); }
function push() { idx++; history.pushState({ stp: 1, idx }, ''); }

/* Keep `view` in step with the page, and make sure there's a token for every Back that has something to do. */
function sync(scrolled) {
  const now = landed();
  if (ui.cookScreen) view = 'cook';
  else if (ui.cookPill) { if (view === 'cook') view = 'jumble'; }
  else if (now && !wasLanded) view = 'prompt';
  else if (now) { if (scrolled === true && performance.now() > quietUntil) view = spy(); else if (view === 'cook') view = 'prompt'; }
  else view = vis(byId('qa')) ? 'questions' : 'jumble';
  wasLanded = now;
  while (idx < needed()) push();
}

function back(to) {
  const close = openPouch();
  if (close) {
    close();
    if (walk.on || duel.on) sync();   /* the walk's next Back is ready at once, so quick swipes never leave the site */
    return;
  }
  if (ui.cookScreen) {
    ui.backCook = true;
    ui.exploring = true;
    view = 'jumble';
    quietUntil = performance.now() + 1200;
    targets.jumble()?.scrollIntoView({ block: 'start', behavior: 'auto' });
    return;
  }
  if (landed()) {
    const list = stages(), at = list.indexOf(view);
    if (at > 0) { go(list[at - 1]); return; }
  } else if (view === 'questions') { go('jumble'); return; }
  /* Jumble with nothing open: leave the site, past every token behind this one. */
  history.go(-(to + 1));
}
function forward() {
  if (ui.cookPill && !ui.cookScreen) { ui.exploring = false; view = 'cook'; return; }
  if (landed()) {
    const list = stages(), at = list.indexOf(view);
    if (at >= 0 && at < list.length - 1) go(list[at + 1]);
  }
}

export function watchBack() {
  /* Other parts drop a used #link with history.replaceState(null, ...): keep our token's number on that entry. */
  const rs = history.replaceState.bind(history);
  history.replaceState = (s, t, u) => rs(s == null && history.state && history.state.stp ? history.state : s, t, u);
  /* Back and Forward scroll to the stage themselves: the browser's own scroll memory for each token would fight it. */
  /* A refresh still puts you back where you were: the browser's own memory comes back on just before the page goes. */
  const manual = () => { try { history.scrollRestoration = 'manual'; } catch (e) {} };
  const auto = () => { try { history.scrollRestoration = 'auto'; } catch (e) {} };
  manual();
  addEventListener('pagehide', auto);
  addEventListener('beforeunload', auto);
  addEventListener('pageshow', manual);
  /* A refresh keeps the tokens behind this entry: carry on from its number, on Jumble. */
  const st = history.state;
  idx = st && st.stp && Number.isInteger(st.idx) ? st.idx : 0;
  rs({ ...(st && typeof st === 'object' ? st : {}), stp: 1, idx }, '');
  const onPop = (e) => {
    const s = e.state;
    /* No number: a #link was just opened on this page (a new entry, like #privacy), never a Back. Number it and carry on. */
    if (!(s && s.stp && Number.isInteger(s.idx))) { idx++; rs({ ...(s && typeof s === 'object' ? s : {}), stp: 1, idx }, ''); return; }
    const to = s.idx;
    const was = idx;
    idx = to;
    if (to < was) back(to); else if (to > was) forward();
  };
  addEventListener('popstate', onPop);
  if (__DEV_OK__) window.__back = () => ({ idx, view, needed: needed(), state: history.state });   /* test hook, staging only */
  const iv = setInterval(sync, 250);
  let raf = 0;
  const onScroll = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; sync(true); }); };
  const onTap = () => setTimeout(sync, 0);   /* right after Svelte draws the tap's change, not a frame later */
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('click', onTap, true);   /* a pouch opened by a tap gets its token right away */
  return () => { auto(); removeEventListener('pagehide', auto); removeEventListener('beforeunload', auto); removeEventListener('pageshow', manual); history.replaceState = rs; removeEventListener('popstate', onPop); clearInterval(iv); removeEventListener('scroll', onScroll); removeEventListener('click', onTap, true); cancelAnimationFrame(raf); };
}
