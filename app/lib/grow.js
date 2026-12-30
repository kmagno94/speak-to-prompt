/* Auto-grow words box (#32, spec locked 10/28; #129, spec locked 12/26).
   - Empty: the box keeps today's height (the CSS min-height), so the 💡 idea strip fits.
   - Once you type or paste: it never gets shorter than that empty height (#129; it used to drop to
     3 lines on the first letter and pull the page up), and grows up to about 40% of the screen. Past that it scrolls inside, so Build my prompt stays right under your words
     and on screen.
   Plain JS, no saved state. app.js changes the box by code too (paste, ideas, New prompt, Undo)
   and announces it with an "stp:changed" event, so those fit as well.
   No jerking (v2.1.28, idea mw6216uhhuaf): it used to set the real box to height:auto to measure
   on every keystroke. That collapsed the box for a moment, reset its inner scroll, and Safari
   snapped the page around to find the cursor, so you lost sight of what you were typing. Now a
   hidden twin box does the measuring, the real box only changes height when the answer changes,
   and only a width change (rotate) refits on resize. Height-only resizes, like Safari's address
   bar sliding while you scroll your results or the keyboard opening, leave the box alone.
   Clear the dock (#129 follow-up, SPEC LOCKED 12/27): when you tap in, type, paste, talk or the keyboard opens or
   closes, the page lifts so the bottom of the box sits at least 12px above the dock. The box never shrinks for it: if it's
   taller than the space, the bottom wins and the top slides up. Scrolling by hand is never fought, and nothing
   moves on page load. Typing lifts at once; everything else waits for the dock, the keyboard and any other
   scroll to come to rest first, so there's one move, not two. Something that loads late above the box (fonts, staging's
   bar) while you're in it lifts it again.
   Short screens: when the empty box can't fit over the dock at load (or after a turn), it rests at the whole lines
   that do fit, 4 at least, and the idea notes wait behind 💡 Show ideas (data-short; app.js ideasSync). */
import { ms } from './motion.js';
import { kb } from './keyboard.svelte.js';
export const LINE = 32;                   // the box's line-height in app.css
export const MIN_LINES = 3;               // only a fallback, for a box that can't be measured yet
export const CAP = 0.4;                   // share of the screen height
export const GAP = 12;                    // room between the box and the dock
export const SHORT_LINES = 4;             // the fewest lines an empty box rests at on a short screen

/* The lowest line the box may reach: just above the dock (it rides on the keyboard when that's up), or
   above the red Tap to stop pill, which floats over the dock while you talk. */
function shelf() {
  const dock = document.getElementById('nextDock');
  if (!dock || dock.classList.contains('away') || dock.classList.contains('idle')) return null;
  const top = dock.getBoundingClientRect().top;
  if (!top) return null;   /* not drawn (big mode's first step) */
  const pill = document.getElementById('micStop');
  return Math.min(top, pill ? pill.getBoundingClientRect().top : top) - GAP;
}
export function liftBox(box, behavior = 'auto') {
  if (!box.offsetParent) return;                                  /* Walk with Pal and big mode's first step hide it */
  if (document.documentElement.classList.contains('cooking-screen')) return;
  const line = shelf();
  if (line === null) return;
  const over = box.getBoundingClientRect().bottom - line;
  if (over > 1) window.scrollBy({ top: Math.ceil(over), behavior });
}

export function growBox(box) {
  /* The tallest the page has been at this width, so the phone keyboard opening (which shrinks the
     window on some browsers) doesn't shrink the cap and make the box jump while you type. */
  let ref = window.innerHeight, refW = window.innerWidth;
  const sync = () => {
    if (window.innerWidth !== refW) { refW = window.innerWidth; ref = window.innerHeight; }
    else ref = Math.max(ref, window.innerHeight);
  };

  /* The hidden twin: same width, font and padding as the box, off screen, never focusable. */
  let twin = null;
  function measure(cs) {
    if (!twin) {
      twin = document.createElement('textarea');
      twin.setAttribute('aria-hidden', 'true'); twin.tabIndex = -1; twin.id = 'thoughtsTwin';
      twin.style.cssText = 'position:absolute;top:0;left:-9999px;visibility:hidden;pointer-events:none;overflow:hidden;height:0;min-height:0;max-height:none;';
      document.body.appendChild(twin);
    }
    for (const k of ['boxSizing', 'fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'letterSpacing', 'lineHeight', 'textTransform', 'wordSpacing', 'textIndent',
      'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft', 'borderTopWidth', 'borderRightWidth', 'borderBottomWidth', 'borderLeftWidth', 'borderStyle', 'whiteSpace', 'overflowWrap', 'wordBreak', 'tabSize']) twin.style[k] = cs[k];
    twin.style.width = box.getBoundingClientRect().width + 'px';
    twin.value = box.value;
    return twin.scrollHeight;
  }

  /* The empty box's height, read off the real box with our own sizes cleared. */
  let rest = 0, restBig = false;
  const isBig = () => document.documentElement.classList.contains('simple');   /* big mode has its own empty height */
  function atRest() {
    box.style.height = ''; box.style.minHeight = ''; box.style.overflowY = '';
    if (!planned && box.offsetParent) plan();
    rest = box.offsetHeight; restBig = isBig();
  }

  /* Short screens: decided once at load and again on a turn, never while you type. First-timers keep the notes:
     Start here scrolls the whole box into view for them. */
  let planned = false;
  let touched = false;   /* nothing lifts until the person does something, so a page load never moves */
  function plan() {
    planned = true;
    const was = 'short' in box.dataset;
    delete box.dataset.short;
    const line = document.documentElement.classList.contains('used') && !isBig() ? shelf() : null;
    if (line !== null) {
      const cs = getComputedStyle(box), extra = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom) + box.offsetHeight - box.clientHeight;
      const room = line - (box.getBoundingClientRect().top + window.scrollY);
      if (box.offsetHeight > room) {
        const n = Math.max(SHORT_LINES, Math.floor((room - extra) / LINE));
        box.style.setProperty('--short', n * LINE + extra + 'px');
        box.dataset.short = String(n);
      }
    }
    if (was !== 'short' in box.dataset) box.dispatchEvent(new Event('stp:short'));   /* app.js puts the idea notes away, or brings them back */
  }
  /* 💡 Show ideas on a short screen (or the notes were measured again): the empty box takes its full height. */
  const onRoom = () => {
    if (!touched) planned = false;   /* still loading (the fonts, staging's bar): decide again */
    if (!box.value) atRest();
    /* It landed after you tapped in and pushed the box down: lift it back, unless you've scrolled by hand since. */
    if (touched && !byHand && document.activeElement === box) settle(smooth());
  };

  /* 🎮 A path tab (ModeTabs.svelte) brought another layout: decide the short-screen height again, like a fresh page. */
  const onPath = () => { rest = 0; planned = false; fit(); };

  function fit() {
    if (!box.value) return atRest();
    if (!rest || restBig !== isBig()) atRest();   /* words were already there (a restored draft), the screen turned, or big mode changed */
    const cs = getComputedStyle(box);
    const pad = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom);
    const border = box.offsetHeight - box.clientHeight;
    const floor = Math.max(rest, MIN_LINES * LINE + pad + border);
    const want = Math.max(floor, measure(cs) + border);
    const cap = Math.max(floor, Math.round(ref * CAP));
    const h = Math.min(want, cap) + 'px', ov = want > cap ? 'auto' : 'hidden';
    /* Touch the real box only when something changed, so typing inside a full box moves nothing. */
    if (box.style.minHeight !== floor + 'px') box.style.minHeight = floor + 'px';
    if (box.style.height !== h) box.style.height = h;
    if (box.style.overflowY !== ov) box.style.overflowY = ov;
  }

  /* ---- Clear the dock ---- */
  let waitT = 0;
  let byHand = false;    /* the last move was your own scroll, so something loading late leaves the page alone */
  const touch = () => { touched = true; byHand = false; };
  /* Lift once everything that could still move has come to rest: the dock's slide, the keyboard, another scroll. */
  function settle(behavior, least = 80) {
    clearTimeout(waitT);
    if (!touched) return;
    let seen = '', still = 0, spent = 0;
    const look = () => {
      const dock = document.getElementById('nextDock');
      const now = [Math.round(window.scrollY), dock ? Math.round(dock.getBoundingClientRect().top) : 0, Math.round(box.getBoundingClientRect().bottom)].join();
      still = now === seen ? still + 40 : 0; seen = now; spent += 40;
      if ((still >= 80 && spent >= least) || spent > 2000) return liftBox(box, behavior);
      waitT = setTimeout(look, 40);
    };
    look();
  }
  const smooth = () => (ms(1) ? 'smooth' : 'auto');
  const letGo = () => { byHand = true; clearTimeout(waitT); };   /* a finger or a wheel on the page: that scroll is yours */
  /* A phone keyboard takes about 300ms to report in, so a tap waits for it and the page moves once. */
  const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  const onTap = () => { touch(); settle(smooth(), coarse && !kb.open ? 400 : 80); };
  /* A long paste brings its helper card a moment later (PasteCard.svelte), and that scroll goes first. */
  const onPasted = () => settle(smooth(), 400);
  const onInput = (e) => {
    fit();
    /* Talk it out scrolls the box to the middle itself, so words and the start of a take wait for that. */
    if (box.dataset.listening) { touched = true; return settle('auto'); }
    if (e.isTrusted) touched = true;
    if (!touched || !box.value) return;
    if (/^insertFrom/.test(e.inputType || '')) onPasted(); else { clearTimeout(waitT); liftBox(box); }
  };
  /* Words put in by code (📋 Paste, an idea, Find, Undo). With questions or a prompt up, app.js moves the page itself. */
  const onCode = () => {
    fit();
    const up = (id) => { const el = document.getElementById(id); return !!el && !el.hidden; };
    if (box.value && !up('result') && !up('qa')) settle(smooth());
  };
  /* The keyboard or its coach bar came or went (App.svelte says when). Only if it's this box's keyboard. */
  let mine = false;
  const onDock = () => { const here = document.activeElement === box; if (here || mine) settle(smooth()); mine = here && kb.open; };

  /* Only a width change refits: Safari's address bar and the keyboard change the height alone. */
  let lastW = window.innerWidth;
  const onResize = () => { sync(); if (window.innerWidth !== lastW) { lastW = window.innerWidth; rest = 0; planned = false; fit(); } };
  box.addEventListener('input', onInput);
  box.addEventListener('change', fit);
  box.addEventListener('stp:changed', onCode);
  box.addEventListener('stp:pasted', onPasted);
  box.addEventListener('stp:room', onRoom);
  box.addEventListener('stp:path', onPath);
  box.addEventListener('focus', onTap);
  box.addEventListener('click', onTap);
  window.addEventListener('pointerdown', touch, true);
  window.addEventListener('keydown', touch, true);
  window.addEventListener('touchmove', letGo, { passive: true });
  window.addEventListener('wheel', letGo, { passive: true });
  window.addEventListener('stp-dock-moved', onDock);
  window.addEventListener('resize', onResize);
  window.addEventListener('orientationchange', onResize);
  fit();
  return () => {
    clearTimeout(waitT);
    box.removeEventListener('input', onInput); box.removeEventListener('change', fit); box.removeEventListener('stp:changed', onCode); box.removeEventListener('stp:pasted', onPasted); box.removeEventListener('stp:room', onRoom); box.removeEventListener('stp:path', onPath);
    box.removeEventListener('focus', onTap); box.removeEventListener('click', onTap);
    window.removeEventListener('pointerdown', touch, true); window.removeEventListener('keydown', touch, true);
    window.removeEventListener('touchmove', letGo); window.removeEventListener('wheel', letGo); window.removeEventListener('stp-dock-moved', onDock);
    window.removeEventListener('resize', onResize); window.removeEventListener('orientationchange', onResize);
    if (twin) { twin.remove(); twin = null; }
  };
}
