/* Prompt cooking (idea mvlhezlg09c9): what the kitchen around the timer shows. app.js fills
   this in from the progress tracker; CookPot.svelte draws it. Labels and numbers only,
   never anything typed. Memory only.
   - place: which tracker is cooking ('build' = reading your thoughts, 'result' = writing)
   - stage: 'read' | 'write'      pct: the progress %      over: past the usual time
   - el, left: the timer and a short status, shown inside the ring
   - note: the longer extra (includes 6s polish and check, total, both rounds), shown just
     under the ring so it never runs into the ring's edge (v2.1.20 fix)
   - ingredients: plain labels that fly into the pot (Your thoughts, Your answers, ...)
   - switches: a model stalled or ran out and another took over (the boil-over)
   - back: when you came back to the page mid-build (#4: "welcome back")
   - done: plated
   - asking: the questions are up between Read and Write; the cooking screen keeps them in its window (12/08)
   - step: the real cooking step from the tracker (read, clean, ask, write, polish, check, ready); the cooking
     show (Package E1) picks its act from it, so the show follows the pipeline
   - recipe: counts for the 📋 recipe card at plating (facts kept, asks, ums tossed) plus Under the hood
     (model, reworked, grade, total secs, nokey). Counts and model names only, never anything typed
   - log: 🔧 Under the hood's lines, see cookLog() below
   - sous: E2 (dev only, #53): the write is handed to the STP Flash Backup shortcut, so Act 3 is the sous-chef act
     and the dock shows Run, then Paste result: { name, label, sent, state, title, note } or null. Labels only */
export const cook = $state({ place: null, stage: 'read', pct: 0, over: false, el: '0:00', left: '', elLbl: 'elapsed', note: '', ingredients: [], switches: 0, back: 0, done: false, run: 0, asking: false, step: 'read', recipe: null, sous: null, log: [] });

/* 🔧 Under the hood, live (AGT-299): one line per real step, with the model on it and its time. Every word on it comes from
   the two lists here plus Google's own model name, never anything typed and never the key. Memory only.
   cookLog() starts a fresh list (a new build, or a new Rework round); the old one stays with its own recipe card, and a
   late step from an old build keeps writing to the old list. */
export const HOOD_STEPS = {
  match: 'Match your context', squeeze: 'Shorten your context', read: 'Read your words', reread: 'Read your words again', clean: 'Clean up the filler', ledger: 'List the must-keep facts',
  write: 'Write your prompt', polish: 'Fix what the check found', standin: 'Try it as your AI', fill: 'Fill the gaps', grade: 'Grade it', facts: 'Add missing facts', label: 'Add missing parts'
};
export const HOOD_NOTES = { slow: 'Slow, so a backup joined', busy: 'Busy, so a backup took over', again: 'All busy, so it tried again', failed: "Didn't come through", stopped: 'Stopped, a quicker one took over' };
/* gemini-3.5-flash-lite to Gemini 3.5 Flash-Lite. The dev-only shortcut's name is already plain. */
export function modelName(id) {
  const s = String(id || '').replace(/^models\//, '');
  return /^[a-z]+-/.test(s) ? s.replace(/-(preview|latest|exp)\b.*$/, '').split('-').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ').replace('Flash Lite', 'Flash-Lite') : s;
}
export function cookLog() { cook.log = []; }
export function cookLine(step, log = cook.log) {
  log.push({ step, model: '', note: '', at: Date.now(), secs: null });
  const row = log[log.length - 1];
  const close = (ms) => { row.secs = Math.max(0, (ms ?? Date.now() - row.at) / 1000); };
  return {
    /* A slow model keeps going next to its backup, so it stays named until one of them wins. */
    model(id, why) { if (why) row.note = why; if (why !== 'slow' || !row.model) row.model = modelName(id); },
    end(id, ms) { if (id && !/^shortcut-/.test(id)) row.model = modelName(id); close(ms); },
    fail(how) { row.note = how; close(); }
  };
}
export const hoodSecs = (row, now) => { const s = row.secs ?? Math.max(0, (now - row.at) / 1000); return s < 1 && row.secs != null ? 'under 1s' : Math.round(s) + 's'; };

export function cookStart(place, stage, ingredients) {
  Object.assign(cook, { place, stage, pct: 2, over: false, el: '0:00', left: '', elLbl: 'elapsed', note: '', ingredients, switches: 0, back: 0, done: false, run: cook.run + 1, asking: false, sous: null });
}
export function cookStop() { cook.place = null; cook.asking = false; cook.sous = null; }

/* Copy the tracker's timer text into the ring. */
export function cookClock(track) {
  if (!track || cook.place !== (track.id === 'buildTrack' ? 'build' : 'result')) return;
  const t = (s) => (track.querySelector(s) || {}).textContent || '';
  const left = t('.left'), lbl = t('.leftlbl');
  cook.el = t('.el') || '0:00';
  cook.elLbl = t('.nums small') || 'elapsed';
  cook.left = left === 'Done' ? 'Done' : left === 'Almost there' ? 'Almost there' : left ? 'about ' + left + ' left' : '';
  const extra = [cook.elLbl !== 'elapsed' ? cook.elLbl : '', left === 'Done' ? lbl : ''].filter(Boolean).join(' \u00b7 ');
  cook.note = extra ? extra.charAt(0).toUpperCase() + extra.slice(1) : '';
}

/* Staging only: open /staging/#cookdemo to watch one full cook without calling Gemini:
   ingredients flying in, a stall (lid rattles), a boil-over, and plating. */
export function cookDemo() {
  const track = document.getElementById('buildTrack');
  if (!track) return;
  track.hidden = false;
  track.querySelector("li[data-step='write']")?.classList.add('active');
  cookStart('build', 'write', ['Your thoughts', 'Your answers', 'Your context', 'Lessons learned']);
  cookLog();
  const demo = (step, id) => { const l = cookLine(step); l.model(id); return l; };
  const reads = [demo('read', 'gemini-3.5-flash-lite'), demo('clean', 'gemini-3.1-flash-lite')];
  let writes;
  setTimeout(() => { reads.forEach((l) => l.end()); writes = demo('write', 'gemini-3.8-flash'); }, 6500);
  /* Package E1: walk the cooking show's acts too (Read, Clean, Write, Polish). */
  cook.step = 'read';
  [[4500, 'clean'], [6500, 'write'], [11500, 'polish']].forEach(([t, st]) => setTimeout(() => { cook.step = st; }, t));
  const t0 = Date.now(), clock = (s) => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
  const tick = setInterval(() => {
    const s = (Date.now() - t0) / 1000;
    cook.pct = Math.min(95, Math.round(95 * (1 - Math.exp(-s / 5))));
    cook.el = clock(s);
    cook.left = cook.over ? 'Almost there' : 'about ' + clock(Math.max(0, 6 - s)) + ' left';
  }, 250);
  setTimeout(() => { cook.over = true; }, 6000);
  setTimeout(() => { cook.switches++; writes.model('gemini-3.6-flash', 'slow'); }, 10000);
  setTimeout(() => { writes.end('gemini-3.6-flash'); clearInterval(tick); cook.pct = 100; cook.left = 'Done'; cook.done = true; }, 14500);
  setTimeout(() => { cookStop(); track.hidden = true; }, 21000);
}
