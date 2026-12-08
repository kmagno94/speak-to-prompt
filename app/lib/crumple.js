/* The Big Crumple (Crumple Pal rebrand, Build 2 Part D).
   Tapping Build my prompt scrunches your words into a paper ball (the sprite's pal-ball) right over the
   box, then the ball arcs into the cooking pot. It is a picture on top of the page only: the build
   itself starts at once and its logic is untouched. Your words are copied into the overlay for the
   half second it runs and never leave the page.
   Classic (cameo) and Big and simple mode skip it. Reduce Motion: a short crossfade, no flight. */
import { viewBox, mascotFull, calm } from './sprite.js';

const $ = (id) => document.getElementById(id);
const shown = (el) => !!el && el.getClientRects().length > 0;
let running = false;

function ball(size) {
  const b = document.createElement('div');
  b.className = 'crumple-ball';
  b.style.width = b.style.height = size + 'px';
  b.innerHTML = '<svg viewBox="' + viewBox('pal-ball') + '" aria-hidden="true" focusable="false"><use href="#pal-ball"/></svg>';
  return b;
}

function scrunch(e) {
  const box = $('thoughts');
  const text = box && box.value.trim();
  if (!text || running || !mascotFull() || document.documentElement.classList.contains('simple')) return;
  if (document.querySelector('.cook') && shown(document.querySelector('.cook'))) return;
  /* Scrunch over the box, or over the button that was tapped when the box has scrolled away. */
  const inView = (x) => x.width && x.bottom > 0 && x.top < innerHeight;
  let r = box.getBoundingClientRect();
  if (!inView(r) && e && e.submitter) r = e.submitter.getBoundingClientRect();
  if (!inView(r)) return;
  running = true;

  const layer = document.createElement('div');
  layer.className = 'crumple';
  layer.setAttribute('aria-hidden', 'true');
  Object.assign(layer.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
  const sheet = document.createElement('div');
  sheet.className = 'crumple-sheet';
  sheet.textContent = text.slice(0, 220);
  layer.appendChild(sheet);
  document.body.appendChild(layer);

  const done = () => { layer.remove(); running = false; };
  if (calm()) {
    sheet.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260, easing: 'ease-out' }).onfinish = done;
    return;
  }
  const size = Math.min(72, r.height * 0.8);
  /* 1. Squish the words into a ball (about half a second). */
  sheet.animate([
    { transform: 'none', borderRadius: '14px', opacity: 1 },
    { transform: 'scale(0.55, 0.7) rotate(-6deg)', borderRadius: '30%', opacity: 1, offset: 0.55 },
    { transform: 'scale(' + (size / r.width) + ', ' + (size / r.height) + ') rotate(14deg)', borderRadius: '50%', opacity: 0 }
  ], { duration: 520, easing: 'cubic-bezier(.5,0,.6,1)', fill: 'forwards' });
  const b = ball(size);
  b.style.left = (r.width - size) / 2 + 'px';
  b.style.top = (r.height - size) / 2 + 'px';
  layer.appendChild(b);
  b.animate([{ transform: 'scale(0.2) rotate(-40deg)', opacity: 0 }, { transform: 'scale(1) rotate(0)', opacity: 1 }],
    { duration: 260, delay: 360, easing: 'cubic-bezier(.34,1.56,.64,1)', fill: 'both' });

  /* 2. Toss it into the pot once the kitchen shows up (it can take a moment), or let it fade. */
  const t0 = performance.now();
  setTimeout(function look() {
    const stage = [...document.querySelectorAll('.cook .stage')].find(shown);
    if (!stage && performance.now() - t0 < 1300) { setTimeout(look, 80); return; }
    const from = b.getBoundingClientRect();
    if (!stage) { b.animate([{ opacity: 1 }, { opacity: 0, transform: 'scale(0.6)' }], { duration: 260, fill: 'forwards' }).onfinish = done; return; }
    const to = stage.getBoundingClientRect();
    const dx = to.left + to.width / 2 - (from.left + from.width / 2);
    const dy = to.top + to.height * 0.42 - (from.top + from.height / 2);
    const lift = Math.min(-60, dy / 2 - 90);
    b.animate([
      { transform: 'translate(0,0) rotate(0) scale(1)' },
      { transform: 'translate(' + dx * 0.5 + 'px,' + lift + 'px) rotate(200deg) scale(0.9)', offset: 0.5 },
      { transform: 'translate(' + dx + 'px,' + dy + 'px) rotate(380deg) scale(0.35)', opacity: 0.2 }
    ], { duration: 620, easing: 'cubic-bezier(.4,0,.6,1)', fill: 'forwards' }).onfinish = done;
  }, 620);
}

export function startCrumple() {
  const form = $('form');
  if (!form) return () => {};
  /* Capture, so the picture starts before the build swaps the page around. Never prevents anything. */
  const on = (e) => { try { scrunch(e); } catch { running = false; } };
  form.addEventListener('submit', on, true);
  return () => form.removeEventListener('submit', on, true);
}
