/* Crumple Pal, the traveling mascot (v2.1.125, Crumple Pal rebrand, Build 1 Part A).

   One Pal on the page. He starts in his seat next to the JumblePal title and hops (an arc, under
   450ms) to whatever step is active, perching on that card's top-right corner. He lives inside the
   card he perches on, so he scrolls and moves with it. His seat by the title stays reserved while
   he's away, so the title never shifts.

     Title          pal-idle    page open, or the box is empty
     Words box      pal-listen  first keystroke, or Talk it out
     Questions      pal-think   while you answer, and while the prompt is written
     Result         pal-done    the prompt is ready
     Any error      pal-oops    an error message is showing

   Like JourneyStrip.svelte, he reads where the page is from what's on screen, so app.js needs no
   extra wiring. Every Pal moment asks the theme first (lib/sprite.js mascotFull): in a "cameo"
   theme his hops and reactions quietly hide and everything else still runs. Reduce Motion: no
   Snap, and he fades between stops instead of hopping. Decorative only (aria-hidden).

   #124 Pal follows you to the box (12/16, slice 2 of the #121 package). Before, he only left the title
   once you typed or tapped Talk it out, so people scrolling down never saw him peek at the idea notes.
   Now, once you scroll the title away and about half the words box is on screen, and the page has
   settled for a moment (SETTLE_MS, so a fast scroll past doesn't make him bounce), he hops onto the box
   (pal-listen) and keeps peeking at each 💡 idea note there. Scroll back up and he hops back to the
   title. Questions, cooking, the result and errors always win over the scroll hop (they come first in
   where()), and big and simple mode keeps its own steps. On the box, his face climbs with Prompt
   strength as you type, worked out on the phone (lib/coach.js, no AI call): listening, then wide eyes
   at Solid, then pal-cheers at Strong. Reduce Motion: he fades instead of hopping (hopTo). */
import { viewBox, mascotFull, calm, symbolInner } from './sprite.js';
import { palRec } from './palog.js';
import { assess } from './coach.js';

const HOP_MS = 420;
const SNAP_KEY = 'jp-snap';
let pal, bubble, seat, stop = 'title', mood = 'pal-idle', moving = null, reacting = 0, intro = false, micGrace = 0;
let sawKitchen = false;   /* he only cheers over a plate he cooked */

/* #124: the scroll hop waits for the page to settle; follow is true once the box is in view and the title isn't. */
const SETTLE_MS = 300;
let follow = false, settleT = 0;

const $ = (id) => document.getElementById(id);
const shown = (el) => !!el && !el.hidden && !el.closest('[hidden]') && el.getClientRects().length > 0;

function setMood(name) {
  if (name === mood) return;
  if (reacting !== -1) palRec('mood', mood + ' > ' + name);   /* Hear it's 4x a second talk is left out */
  mood = name;
  const svg = pal.querySelector('svg');
  svg.setAttribute('viewBox', viewBox(name));
  /* Chef Pal is drawn inline (same sprite drawing) so his music notes (.pal-note) can float one at a time. */
  svg.innerHTML = name === 'pal-chef' ? symbolInner(name) : '<use href="#' + name + '"/>';
  svg.querySelectorAll('.pal-note').forEach((n, i) => n.style.setProperty('--n', i));
  pal.dataset.mood = name;
}

/* Where the page is right now: [stop, host element, mood]. */
function where() {
  /* 🚶 Walk with Pal (AGT-297): he stands at the top of each step, with the mood that step asks for. */
  const walkSpot = $('walkPal') || $('duelPal');   /* 🃏 and at the top of This or That */
  if (shown(walkSpot)) return ['walk', walkSpot, walkSpot.dataset.mood];
  const thoughts = $('thoughts');
  const err = [...document.querySelectorAll('.msgbox.k-error')].find(shown) || (shown($('buildStatus')) && $('buildStatus').classList.contains('bad') && $('buildStatus').textContent.trim() ? $('buildStatus') : null);
  if (err) return ['error', err, 'pal-oops'];
  const qa = $('qa'), result = $('result');
  const ready = shown(result) && !!$('madeBy')?.textContent.trim() && !result.classList.contains('cooking');
  /* In the kitchen: Chef Pal beside the existing cooking ring while it simmers, then Plated! for a beat. */
  const cookEl = [...document.querySelectorAll('.cook')].find(shown);
  const stage = cookEl && cookEl.querySelector('.stage');
  /* 12/08 (mockup 09 step 3, both modes): the questions show inside the cooking screen, with Pal asking next to the
     "Quick question!" bubble. */
  const askHost = cookEl && cookEl.querySelector('.askpal');
  if (askHost) { sawKitchen = true; return ['ask', askHost, 'pal-ask']; }
  if (cookEl && stage && !cookEl.classList.contains('done') && (!shown(qa) || cookEl.classList.contains('intro'))) { sawKitchen = true; return ['kitchen', stage, 'pal-chef']; }
  /* #129: he cheers until the screen itself steps aside, so he and the paper leave the plate together. */
  if (cookEl && stage && cookEl.classList.contains('done') && sawKitchen) return ['plated', stage, 'pal-chef-cheer'];
  if (!cookEl) sawKitchen = false;
  const writing = shown($('buildTrack')) || shown($('resultTrack'));
  const big = document.documentElement.classList.contains('simple');
  if (!ready && (writing || shown(qa))) return ['think', shown(qa) ? qa : shown($('resultTrack')) ? result : $('buildTrack'), big && shown(qa) ? 'pal-ask' : 'pal-think'];
  /* Hear it (FIX 12/08, mockup 10): he perches on the prompt card being read and talks along. */
  if (ready) return ['result', shown($('hearWrap')) ? $('hearWrap') : result, 'pal-done'];
  const listening = thoughts && (thoughts.value.trim() || thoughts.dataset.listening || Date.now() < micGrace || (big && document.documentElement.dataset.big === 'say'));
  if (listening) return ['box', thoughts.closest('.ideabox') || thoughts, big ? 'pal-listen' : boxFace(thoughts.value)];
  /* #124: scrolled down to the box, he comes along (never in big mode, which has its own steps). */
  if (follow && !big && thoughts) return ['box', thoughts.closest('.ideabox') || thoughts, 'pal-listen'];
  return ['title', seat, 'pal-idle'];
}

/* #124: his face on the box climbs with Prompt strength (the same count as the 👻 meter, which shows from 5 words). */
export function boxFace(text) {
  const a = assess(text);
  if (a.words < 5) return 'pal-listen';
  return a.score >= 4 ? 'pal-cheers' : a.score >= 3 ? 'pal-peek' : 'pal-listen';
}

/* #124: about half the words box on screen (half the screen when the box is taller) and the title scrolled away. */
function boxInView() {
  const box = document.querySelector('.ideabox');
  if (!box || !seat) return false;
  const r = box.getBoundingClientRect(), s = seat.getBoundingClientRect(), vh = window.innerHeight;
  if (!r.height || !s.height) return false;
  const seen = Math.max(0, Math.min(r.bottom, vh) - Math.max(r.top, 0));
  return s.bottom <= 0 && seen >= Math.min(r.height, vh) * 0.5;
}
function onScroll() {
  clearTimeout(settleT);
  settleT = setTimeout(() => {
    const f = boxInView();
    if (f === follow) return;
    follow = f;
    palRec('follow', f ? 'box in view' : 'box away');
    check();
  }, SETTLE_MS);
}

/* #129 (AGT-284): the cooking screen swaps its whole scene, so the spot he stood on can be gone before he leaves it. `last` is
   where he was seen last on that screen (it never scrolls), so he hops from there. With no such spot he pops in where he lands. */
let last = null;
/* AGT-305: a screen swap (lib/view.js). Where he stood on the old screen, so he hops from there on the new one. */
let mark = null, swapping = false;
const seen = () => { const r = pal.getBoundingClientRect(); return r.width && pal.isConnected ? r : null; };
function remember() { const r = seen(); if (r) last = pal.closest('.cookscreen') ? r : null; }

/* Arc hop from where he is to the new host (FLIP: measure, move, measure, animate the difference). */
function hopTo(host, next) {
  if (moving) { if (moving.playState === 'running') palRec('hop cut', 'before it landed'); moving.cancel(); moving = null; }
  const from = swapping ? mark : seen() || last;
  host.classList.add('palhost');
  host.appendChild(pal);
  pal.classList.toggle('perched', host !== seat);
  const to = pal.getBoundingClientRect();
  setMood(next);
  if (!pal.animate || !to.width) { last = null; return palRec('no animation', 'jumped to ' + stop); }
  if (calm()) {
    moving = pal.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 240, easing: 'ease-out' });
    palLanding(moving);
    return;
  }
  if (!from) {
    palRec('pop in', stop);
    moving = pal.animate([{ transform: 'scale(0.4)', opacity: 0 }, { transform: 'scale(1)', opacity: 1 }], { duration: HOP_MS, easing: 'cubic-bezier(.34,1.56,.64,1)' });
    palLanding(moving);
    return;
  }
  const dx = from.left - to.left, dy = from.top - to.top;
  const lift = Math.min(90, 36 + Math.hypot(dx, dy) * 0.18);
  const sx = from.width / (to.width || 1);
  moving = pal.animate([
    { transform: `translate(${dx}px, ${dy}px) scale(${sx})` },
    { transform: `translate(${dx * 0.5}px, ${dy * 0.5 - lift}px) scale(${(sx + 1) / 2}) rotate(-8deg)`, offset: 0.5 },
    { transform: 'translate(0, 0) scale(1)' }
  ], { duration: HOP_MS, easing: 'cubic-bezier(.3,.7,.4,1)' });
  palLanding(moving);
}

/* #palog: note when a hop actually lands, so a hop that never does stands out. */
function palLanding(anim) {
  const to = stop;
  anim.addEventListener('finish', () => { palRec('landed', to); if (moving === anim) moving = null; remember(); check(); });   /* the next hop waited for this */
}

let raf = 0;
function check() {
  if (raf) return;
  raf = requestAnimationFrame(() => {
    raf = 0;
    look();
  });
}
function look(swapped = false) {
  if (!pal || intro) return;
  const full = mascotFull();   /* big mode too (v2.1.127): he guides each step there */
  if (pal.hidden === full) palRec(full ? 'shown' : 'hidden', 'theme');
  pal.hidden = !full;
  if (!full) return;
  const [next, host, face] = where();
  if (!host) return palRec('no host', 'wanted ' + next + ' ' + face + ', stayed at ' + stop);
  /* One hop at a time: a new stop waits until he lands (under half a second), unless the spot he's on is gone. */
  if (!swapped && moving && moving.playState === 'running' && pal.parentElement !== host && seen()) return;
  if (next !== stop) palRec('stop', stop + ' > ' + next);
  if (reacting && face !== mood) palRec('held', face + ' waits, Pal is reacting');
  if (pal.parentElement !== host) {
    if (next === 'result' && (stop === 'plated' || stop === 'kitchen')) unfold();
    stop = next; hopTo(host, face); return;
  }
  stop = next;
  if (!moving) remember();
  /* The same spot, somewhere else on the new screen (the title in Regular and in Simple): he still hops there. */
  const at = mark && seen();
  if (at && Math.hypot(at.left - mark.left, at.top - mark.top) > 8) return hopTo(host, face);
  if (!reacting) setMood(face);
}
/* palHold before the change, palSwap right after it, both inside the cross-fade. Off screen, he has no spot to hop from. */
export function palHold() { const r = pal && !pal.hidden && !intro && seen(); mark = r && r.bottom > 0 && r.top < innerHeight ? r : null; }
export function palSwap() { cancelAnimationFrame(raf); raf = 0; swapping = true; look(true); swapping = false; mark = null; }

/* Unfold (Part D.6): the folded note opens flat into the prompt card. The card itself ends straight. */
function unfold() {
  const out = $('output');
  if (!out || calm() || !mascotFull() || document.documentElement.classList.contains('sheet-landing')) return;   /* #129: CookPot's own sheet is unfolding there already */
  out.classList.remove('unfold'); void out.offsetWidth; out.classList.add('unfold');
  setTimeout(() => out.classList.remove('unfold'), 900);
}

/* Hear it (Part F): while the prompt is read aloud, Pal on the prompt talks along, pal-talk and pal-idle
   about four times a second. Reduce Motion: he just holds pal-talk. */
let talkIv = 0;
function onTalk(e) {
  clearInterval(talkIv); talkIv = 0;
  if (!pal) return;
  if (!(e.detail && e.detail.on) || !mascotFull()) { if (reacting === -1) reacting = 0; check(); return; }
  if (stop !== 'result') return;
  reacting = -1;
  setMood('pal-talk');
  if (calm()) return;
  let open = true;
  talkIv = setInterval(() => { if (stop !== 'result') { clearInterval(talkIv); reacting = 0; return; } open = !open; setMood(open ? 'pal-talk' : 'pal-idle'); }, 250);
}

/* Pal reacts to the idea notes (Part B): a new note unfolds while he's at the title, so he peeks at
   it with wide eyes and a little bubble with that note's emoji pops over him for about a second. */
function onIdea(e) {
  /* #124: he peeks from the box too, once he's followed you down to it. AGT-299: and in Guide me, but only at your own
     taps there: idea notes and This or That (the same stop) never move him. */
  const fits = e.detail && e.detail.walk ? stop === 'walk' && shown($('walkPal')) : stop === 'title' || stop === 'box';
  if (!pal || intro || !fits || !mascotFull() || pal.hidden) return;
  const emoji = e.detail && e.detail.emoji;
  if (!emoji) return;
  clearTimeout(reacting);
  setMood('pal-peek');
  bubble.textContent = emoji;
  bubble.classList.remove('pop'); void bubble.offsetWidth; bubble.classList.add('pop');
  reacting = setTimeout(() => { reacting = 0; bubble.classList.remove('pop'); if (stop === 'title') setMood('pal-idle'); else if (stop === 'box') setMood('pal-listen'); else if (stop === 'walk' && $('walkPal')) setMood($('walkPal').dataset.mood); check(); }, 1000);
}

/* #114 round 5 (SPEC LOCKED 12/11): on 📝 Save, Pal folds into a little note and slides into the Save button
   (about 0.8s), then pops back on the prompt. Reduce Motion: he fades out and back, and Save lights up.
   Pal off screen, or a cameo theme: just the Save light. Decorative only. */
const FOLD_MS = 760;
function onSave() {
  const btn = $('dockSave');
  if (!btn) return;
  const land = () => { btn.classList.remove('landed'); void btn.offsetWidth; btn.classList.add('landed'); setTimeout(() => btn.classList.remove('landed'), 450); };
  const from = pal && !pal.hidden && !intro && mascotFull() ? pal.getBoundingClientRect() : null;
  const to = btn.getBoundingClientRect();
  if (!from || !from.width || !to.width || from.bottom < 0 || from.top > innerHeight) return land();
  palRec('fold', 'into Save');
  if (!pal.animate) return land();
  if (calm()) {
    pal.animate([{ opacity: 1 }, { opacity: 0, offset: 0.4 }, { opacity: 1 }], { duration: 360, easing: 'ease-out' });
    return land();
  }
  const note = document.createElement('div');
  note.className = 'palfold'; note.id = 'palFold'; note.setAttribute('aria-hidden', 'true'); note.textContent = '\ud83d\udcdd';
  const cx = from.left + from.width / 2, cy = from.top + from.height / 2;
  note.style.cssText = 'position:fixed;z-index:70;pointer-events:none;width:32px;height:32px;line-height:32px;text-align:center;font-size:26px;left:' + (cx - 16) + 'px;top:' + (cy - 16) + 'px';
  document.body.appendChild(note);
  const dx = to.left + to.width / 2 - cx, dy = to.top + to.height / 2 - cy;
  pal.animate([
    { transform: 'scale(1)', opacity: 1 },
    { transform: 'scale(0.6, 0.15) rotate(-12deg)', opacity: 0, offset: 0.3 },
    { transform: 'scale(0.6, 0.15)', opacity: 0, offset: 0.85 },
    { transform: 'scale(1)', opacity: 1 }
  ], { duration: FOLD_MS + 300, easing: 'ease-in-out' });
  const fly = note.animate([
    { transform: 'scale(0.3) rotate(-30deg)', opacity: 0 },
    { transform: 'scale(1) rotate(0deg)', opacity: 1, offset: 0.3 },
    { transform: `translate(${dx * 0.5}px, ${dy * 0.5 - 48}px) scale(0.95) rotate(10deg)`, opacity: 1, offset: 0.65 },
    { transform: `translate(${dx}px, ${dy}px) scale(0.45)`, opacity: 0.3 }
  ], { duration: FOLD_MS, easing: 'cubic-bezier(.4,0,.3,1)' });
  const done = () => { note.remove(); land(); };
  fly.onfinish = done; fly.oncancel = done;
}

/* The Snap (Part A.4): the title letters start scattered and spring into JumblePal (about 0.95s,
   40ms apart), then Pal pops out of the title as a crumpled ball into his seat. Once per visit. */
function snap() {
  const h1 = document.querySelector('h1.wordmark');
  let seen = false;
  try { seen = !!sessionStorage.getItem(SNAP_KEY); sessionStorage.setItem(SNAP_KEY, '1'); } catch (e) { seen = true; }
  if (seen || calm() || !h1 || !mascotFull() || document.documentElement.classList.contains('simple')) return;
  intro = true;
  const letters = [...h1.querySelectorAll('.l')];
  for (const l of letters) {
    l.style.setProperty('--sx', Math.round(Math.random() * 120 - 60) + 'px');
    l.style.setProperty('--sy', Math.round(Math.random() * 80 - 50) + 'px');
    l.style.setProperty('--sr', Math.round(Math.random() * 120 - 60) + 'deg');
  }
  h1.classList.add('snap');
  setMood('pal-ball');
  pal.classList.add('waiting');
  const total = 950 + (letters.length - 1) * 40;
  setTimeout(() => {
    h1.classList.remove('snap');
    pal.classList.remove('waiting');
    const h = h1.getBoundingClientRect(), s = pal.getBoundingClientRect();
    const dx = h.left + h.width * 0.55 - s.left, dy = h.top + h.height * 0.5 - s.top;
    const done = () => { intro = false; setMood('pal-idle'); check(); };
    if (!pal.animate) return done();
    pal.animate([
      { transform: `translate(${dx}px, ${dy}px) scale(0.2) rotate(-180deg)`, opacity: 0 },
      { transform: `translate(${dx * 0.4}px, ${dy * 0.4 - 40}px) scale(0.7) rotate(-60deg)`, opacity: 1, offset: 0.55 },
      { transform: 'translate(0, 0) scale(1) rotate(0deg)', opacity: 1 }
    ], { duration: 440, easing: 'cubic-bezier(.34,1.56,.64,1)' }).onfinish = done;
  }, total);
}

export function startPal() {
  seat = $('palSeat');
  if (!seat || pal) return () => {};
  pal = document.createElement('div');
  pal.className = 'pal';
  pal.id = 'pal';
  pal.dataset.mood = mood;
  pal.setAttribute('aria-hidden', 'true');
  pal.innerHTML = '<svg viewBox="' + viewBox(mood) + '" focusable="false"><use href="#' + mood + '"/></svg><span class="palbubble"></span>';
  bubble = pal.querySelector('.palbubble');
  seat.appendChild(pal);
  snap();
  const mo = new MutationObserver(check);
  mo.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['hidden', 'class', 'data-listening'] });
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-big', 'data-theme'] });   /* big mode steps */
  const thoughts = $('thoughts');
  const onMic = (e) => { if (e.target.closest && e.target.closest('#micBtn')) { micGrace = Date.now() + 1500; check(); setTimeout(check, 1600); } };
  thoughts && thoughts.addEventListener('input', check);
  document.addEventListener('click', onMic, true);
  window.addEventListener('jp:idea', onIdea);
  window.addEventListener('resize', check);
  window.addEventListener('scroll', onScroll, { passive: true });   /* #124 */
  window.addEventListener('resize', onScroll);
  window.addEventListener('jp:theme', check);
  window.addEventListener('jp:talk', onTalk);
  window.addEventListener('jp:save', onSave);
  check();
  return () => { clearTimeout(settleT); window.removeEventListener('scroll', onScroll); window.removeEventListener('resize', onScroll); window.removeEventListener('jp:save', onSave); mo.disconnect(); document.removeEventListener('click', onMic, true); window.removeEventListener('jp:idea', onIdea); window.removeEventListener('resize', check); window.removeEventListener('jp:theme', check); window.removeEventListener('jp:talk', onTalk); clearInterval(talkIv); };
}

/* For tests and the Test lab: where Pal is and how he looks. */
export function palState() { return { stop, mood, hidden: !pal || pal.hidden, follow }; }
