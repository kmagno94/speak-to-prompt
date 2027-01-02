/* Pal's Pulse (AGT-252, 12/15): the staging-only dashboard's math. Plain JS so node --test can
   check it. The numbers come from the Worker's GET /stats (live counts only; staging never
   counts). Days are UTC days, the way Analytics Engine groups them; eastern() says what that
   means on Kevin's clock (12/15: "put EST in parentheses next to it"). */

export const MILESTONES = [10, 50, 100, 500, 1000];

/* Today, and the average of the 7 days before it. */
export function todayVsWeek(days, key = 'visit') {
  const list = Array.isArray(days) ? days : [];
  const today = list.length ? list[list.length - 1][key] || 0 : 0;
  const yesterday = list.length > 1 ? list[list.length - 2][key] || 0 : 0;
  const week = list.slice(-8, -1);
  const avg7 = week.length ? week.reduce((s, d) => s + (d[key] || 0), 0) / week.length : 0;
  return { today, yesterday, avg7 };
}

/* 💤 asleep at 0 visits today, 👋 waving at a trickle, 🥳 party when today is at least
   2x the 7-day average (and at least 3, so one visit after a quiet week isn't a party). */
export function mood(days) {
  const { today, avg7 } = todayVsWeek(days, 'visit');
  if (!today) return 'asleep';
  if (today >= 3 && today >= 2 * avg7) return 'party';
  return 'waving';
}
export const MOODS = {
  asleep: { face: '💤', say: 'Pal is napping. No visits yet today.' },
  waving: { face: '👋', say: 'Pal is waving. People are stopping by.' },
  party: { face: '🥳', say: 'Party mode! Today is double the usual.' }
};

/* 🔥 Days in a row with at least one prompt built. Today with none yet doesn't break it
   (the day isn't over), so it counts back from yesterday. best: the longest run in the data. */
export function streak(days) {
  const list = Array.isArray(days) ? days : [];
  let i = list.length - 1;
  if (i >= 0 && !(list[i].built > 0)) i--;
  let now = 0;
  for (; i >= 0 && list[i].built > 0; i--) now++;
  let best = 0, run = 0;
  for (const d of list) { run = d.built > 0 ? run + 1 : 0; if (run > best) best = run; }
  return { now, best: Math.max(best, now) };
}

/* 🏆 The trophy shelf: every milestone reached. */
export function trophies(total) {
  return MILESTONES.map((n) => ({ n, got: total >= n }));
}
/* Milestones reached that this phone hasn't cheered yet (confetti once per trophy). */
export function newTrophies(total, seen) {
  const had = new Set(Array.isArray(seen) ? seen : []);
  return MILESTONES.filter((n) => total >= n && !had.has(n));
}

export function sum(days, key, last = days ? days.length : 0) {
  return (Array.isArray(days) ? days.slice(-last) : []).reduce((s, d) => s + (d[key] || 0), 0);
}

/* Copied out of built, as a whole percent, or null with nothing built. */
export function copyRate(built, copied) {
  return built > 0 ? Math.min(100, Math.round((100 * copied) / built)) : null;
}

/* 🧭 The Paths card (12/31): per path, how many started, finished (built) and copied, and one plain next step.
   Under PATH_MIN starts it only says it's early. The cutoffs are a first guess, to tune once there are numbers. */
export const PATH_MIN = 30;
export const PATHS = [['pal', '🙋 Guide me'], ['play', '🃏 Cards'], ['big', '🔍 Simple'], ['regular', '🧰 Regular'], ['car', '🚗 Car mode']];
export function pathRows(d) {
  const at = (k) => (d && d[k]) || {}, all = PATHS.reduce((s, [k]) => s + (k === 'car' ? 0 : at(k).start || 0), 0);
  return PATHS.map(([key, label]) => {
    const { start = 0, built = 0, copied = 0 } = at(key), done = copyRate(start, built), copy = copyRate(built, copied), few = start < all / 10;
    const say = key === 'car' ? 'Opened, then notes turned into prompts. Most Car mode taps go to Maps, so judge it on opens'
      : start < PATH_MIN ? `Too early to say, ${start} of ${PATH_MIN} starts`
      : done < 40 ? (few ? 'Could cut: few try it, few finish' : 'Refine the steps: many stop partway')
      : copy < 50 ? 'Refine the prompt it writes: many don\'t copy it'
      : few ? 'Keep, and make it easier to find' : 'Keep: people finish and copy';
    return { key, label, start, built, copied, done, copy, say };
  });
}

/* Pulse round 2 (12/31). 🔑 Key wall: what wrote each prompt. 📤 Where prompts go: the first tap that took it out of the app.
   Plain numbers and percents, and one line that says it's early under PATH_MIN. */
export const KINDS = [['gemini', '✨ Gemini wrote it'], ['nokey', '🔑 No key, quick version'], ['failed', '⚠️ Had a key, Gemini failed']];
export const GOES = [['copy', '📋 Copy'], ['notes', '📝 Notes'], ['chatgpt', 'ChatGPT'], ['claude', 'Claude'], ['gemini', 'Gemini'], ['perplexity', 'Perplexity']];
function shares(list, d) {
  const n = (k) => (d && d[k]) || 0, all = list.reduce((s, [k]) => s + n(k), 0);
  return { all, rows: list.map(([key, label]) => ({ key, label, n: n(key), pct: all ? Math.round((100 * n(key)) / all) : null })) };
}
export function keyWall(d) {
  const { all, rows } = shares(KINDS, d), [, nokey, failed] = rows;
  const say = all < PATH_MIN ? `Too early to say, ${all} of ${PATH_MIN} prompts`
    : nokey.pct >= 50 ? 'The key is the wall: most prompts are built without one'
    : failed.pct >= 10 ? 'Gemini fails too often for people who have a key'
    : 'The key is not the wall: most prompts get Gemini';
  return { all, rows, say };
}
export function whereGoes(d) {
  const { all, rows } = shares(GOES, d), top = [...rows].sort((a, b) => b.n - a.n)[0];
  return { all, rows, say: all < PATH_MIN ? `Too early to say, ${all} of ${PATH_MIN} copies` : `Most used: ${top.label}` };
}

/* Build 2. 🧰 Tools: visits that tapped each one. 🚪 Guide me drop-off: the last screen before leaving, in the order people see them. */
export const TOOLS = [['mic', '🎤 Talk it out'], ['paste', '📋 Paste'], ['find', '⚡ Find'], ['boost', '✨ Boost'], ['context', '📎 Context'], ['options', '⚙️ Options'], ['pocket', '🗂️ Pocket'], ['rework', '🔁 Rework'],
  ['sp-made', '💾 Save point made'], ['sp-cont', '💾 Save point continued'], ['sp-kept', '💾 Save point kept'], ['sp-gone', '💾 Save point let go']];
export const SCREENS = [['home', 'First screen, after going back'], ['pocket', 'Pick up where I left off'], ['kind', 'What do you need?'], ['tell', 'Tell Pal what it is'], ['which', 'Which Quick Find'], ['places', 'One-tap places'], ['ask', 'Pal\'s questions'], ['more', 'Anything else?'], ['heard', 'Here\'s what I heard'], ['found', 'Search ready to open'], ['build', 'After Build, before the prompt']];
export function toolUse(d) {
  const { all, rows } = shares(TOOLS, d), by = [...rows].sort((a, b) => b.n - a.n);
  return { all, rows, say: all < PATH_MIN ? `Too early to say, ${all} of ${PATH_MIN} taps` : `Most used: ${by[0].label}. Least used: ${by[by.length - 1].label}` };
}
export function dropOff(d) {
  const { all, rows } = shares(SCREENS, d), top = [...rows].sort((a, b) => b.n - a.n)[0];
  return { all, rows, say: all < PATH_MIN ? `Too early to say, ${all} of ${PATH_MIN} exits` : `Look here first: ${top.label}` };
}
/* The new visits line. */
export function newVisits(f) {
  const { fresh = 0, all = 0 } = f || {};
  return all ? `${fresh.toLocaleString('en-US')} of ${all.toLocaleString('en-US')} visits (${copyRate(all, fresh)}%) in 30 days came from people who haven't built a prompt yet.` : 'No visits in the last 30 days yet.';
}

/* The regulars meter: share of builds from week 1, weeks 2 to 4, and month 2 on. */
export function regulars(b) {
  const w1 = (b && b.w1) || 0, w24 = (b && b['w2-4']) || 0, m2 = (b && b['m2+']) || 0;
  const all = w1 + w24 + m2;
  const pct = (n) => (all ? Math.round((100 * n) / all) : 0);
  return { all, parts: [{ key: 'w1', label: 'New this week', n: w1, pct: pct(w1) }, { key: 'w2-4', label: 'Weeks 2 to 4', n: w24, pct: pct(w24) }, { key: 'm2+', label: 'Month 2 and on', n: m2, pct: pct(m2) }] };
}

/* 'US' -> 🇺🇸 United States. XX (unknown) gets a globe. */
export function country(cc, names) {
  if (!/^[A-Z]{2}$/.test(String(cc || '')) || cc === 'XX') return { flag: '🌐', name: 'Unknown' };
  const flag = String.fromCodePoint(...[...cc].map((c) => 0x1f1a5 + c.charCodeAt(0)));
  let name = cc;
  try { name = (names || new Intl.DisplayNames(['en'], { type: 'region' })).of(cc) || cc; } catch (e) {}
  return { flag, name };
}
export function siteName(r) { return r ? r : 'Typed in or a saved link'; }

/* "3 min ago" for the Updated line and the last health check. */
export function ago(at, now = Date.now()) {
  const s = Math.max(0, Math.round((now - at) / 1000));
  if (s < 60) return 'just now';
  const m = Math.round(s / 60);
  if (m < 60) return m + ' min ago';
  const h = Math.round(m / 60);
  return h < 48 ? h + ' h ago' : Math.round(h / 24) + ' days ago';
}

/* A UTC day on US Eastern time: '7 PM to 7 PM EST' in winter, '8 PM to 8 PM EDT' in summer
   (a UTC day starts at UTC midnight, the evening before on the East Coast). */
export function eastern(now = Date.now()) {
  const d = new Date(now);
  const mid = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  try {
    const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: 'numeric', timeZoneName: 'short' }).formatToParts(mid);
    const hour = parts.find((x) => x.type === 'hour').value, ap = parts.find((x) => x.type === 'dayPeriod').value, zone = parts.find((x) => x.type === 'timeZoneName').value;
    return hour + ' ' + ap + ' to ' + hour + ' ' + ap + ' ' + zone;
  } catch (e) { return '7 PM to 7 PM EST'; }
}
