/* Classic theme cameo (v2.1.127, Build 2 Part G). In a "cameo" theme Pal doesn't travel; instead, when
   the page loads, a tiny pal-ride surfs in on the end of the longest waveform line, then hops down and
   settles as pal-peek-card peeking over the top-right corner of the "What's on your mind?" card (only his
   eyes and the top of his head show). Reduce Motion: just the peek. Decorative only. */
import { viewBox, mascotFull, calm } from './sprite.js';

const svg = (id) => '<svg viewBox="' + viewBox(id) + '" focusable="false"><use href="#' + id + '"/></svg>';
let ride = null, peek = null, timers = [];

function clear() {
  timers.forEach(clearTimeout); timers = [];
  ride && ride.remove(); peek && peek.remove(); ride = peek = null;
}

function show() {
  clear();
  if (mascotFull() || document.documentElement.classList.contains('simple')) return;
  const hero = document.getElementById('form'), wave = document.getElementById('classicWave');
  if (!hero) return;
  peek = document.createElement('div');
  peek.className = 'cameo-peek'; peek.id = 'palPeek'; peek.setAttribute('aria-hidden', 'true');
  peek.innerHTML = svg('pal-peek-card');
  hero.classList.add('palhost');
  hero.appendChild(peek);
  if (calm() || !wave || !wave.getClientRects().length || !peek.animate) return;
  /* the surf: in along the middle (longest) line, to its end */
  const host = wave.parentElement;
  host.classList.add('palhost');
  ride = document.createElement('div');
  ride.className = 'cameo-ride'; ride.setAttribute('aria-hidden', 'true');
  ride.innerHTML = svg('pal-ride');
  const w = wave.getBoundingClientRect(), h = host.getBoundingClientRect();
  const lineY = w.top - h.top + w.height * (15 / 30);
  ride.style.left = (w.right - h.left - 40) + 'px';
  ride.style.top = (lineY - 36) + 'px';
  host.appendChild(ride);
  peek.style.visibility = 'hidden';
  ride.animate([{ transform: 'translateX(-150px)', opacity: 0 }, { opacity: 1, offset: 0.25 }, { transform: 'translateX(0)', opacity: 1 }],
    { duration: 1100, delay: 900, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards' });
  timers.push(setTimeout(() => {
    if (!ride || !peek) return;
    const a = ride.getBoundingClientRect(), b = peek.getBoundingClientRect();
    const dx = b.left - a.left, dy = b.top - a.top;
    ride.animate([{ transform: 'translate(0, 0)' }, { transform: `translate(${dx * 0.5}px, ${dy * 0.5 - 50}px) rotate(-12deg)`, offset: 0.5 }, { transform: `translate(${dx}px, ${dy + 12}px)`, opacity: 0.2 }],
      { duration: 520, easing: 'cubic-bezier(.3,.7,.4,1)', fill: 'forwards' }).onfinish = () => {
      ride && ride.remove(); ride = null;
      peek.style.visibility = '';
      peek.querySelector('svg').animate([{ transform: 'translateY(60%)' }, { transform: 'translateY(0)' }], { duration: 260, easing: 'cubic-bezier(.34,1.56,.64,1)' });
    };
  }, 2600));
}

export function startCameo() {
  show();
  window.addEventListener('jp:theme', show);
  return () => { clear(); window.removeEventListener('jp:theme', show); };
}
