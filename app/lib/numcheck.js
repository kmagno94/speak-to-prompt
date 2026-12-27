/* Number check (free, runs on the phone, no Gemini request). Compares the numbers in a
   prompt (times, money, versions like iOS 27) with what the person said, and checks that a
   weekday written next to a date is really that day. A writer that "corrects" a version it
   doesn't know (iOS 27 to iOS 18), drops a number, invents one (a 400-word limit, a year
   nobody said), or writes "Saturday the 30th" when the 30th is a Friday gets flagged before
   the prompt is pasted anywhere. The quality grade is docked when it flags (numberDock).
   Pure functions, so the grader bench and the live page share them. */
import { mathOf, wordNums, conversions, spokenToDigits } from './xray.js';

/* Small counts like "3 tips" are fine unless they follow a version word. */
const VERSION_WORD = /(ios|ipados|macos|watchos|tvos|visionos|android|windows|version|v)\s*$/i;
export function numberTokens(text, keepSmall) {
  const out = {}, t = String(text || "");
  const re = /(\d{1,2}:\d{2})|\$?(\d[\d,]*(?:\.\d+)?)/g;
  let m;
  while ((m = re.exec(t))) {
    const before = t.slice(Math.max(0, m.index - 12), m.index);
    const lineStart = /(^|\n)\s*$/.test(t.slice(Math.max(0, m.index - 4), m.index)) && /^[.)]/.test(t.slice(re.lastIndex, re.lastIndex + 1));
    if (lineStart) continue; /* list numbering like "1." */
    /* "10:00 AM" is the same number as "10am", so on-the-hour times count as the hour */
    const tok = m[1] ? m[1].replace(/^0?(\d{1,2}):00$/, "$1") : m[2].replace(/,/g, "").replace(/\.0+$/, "");
    if (!tok) continue;
    const small = !m[1] && Number(tok) <= 10 && !VERSION_WORD.test(before);
    if (small && !keepSmall) continue;
    out[tok] = true;
  }
  return out;
}
/* Numbers that plain words already say: "two weeks" is 14 days, "half an hour" is 30 minutes. */
const IMPLIED = [[/\btwo weeks?\b/i, ["14"]], [/\bthree weeks?\b/i, ["21"]], [/\b(a|one) week\b/i, ["7"]], [/\bhalf (an )?hour\b/i, ["30"]], [/\b(an|one) hour\b/i, ["60"]], [/\b(a|one) year\b/i, ["12", "365"]]];
/* Spoken times (AGT-123): dictation writes "at 5 30" for 5:30. An hour, a space, and two-digit
   minutes count as a time only with a time word just before (or after another time: "5 30 to
   6 15") or am, pm, or o'clock right after, and never when a unit follows ("5 30 minute
   breaks"). Only the number check reads the rewrite; their words are never changed. */
const HM = "(2[0-3]|1\\d|0?[1-9]) ([0-5]\\d)";
const AMPM = "(?:[ap]\\.?m\\.?|o['\u2019]?clock)(?![a-z])";
const NOT_UNIT = "(?![\\d:]|[.,]\\d|\\s\\d{3}|\\s*%|[\\s-]*(?:minute|min|hour|hr|second|sec|dollar|buck|cent|percent|day|week|month|year|people|person|kid|guest|page|word|mile|km|pound|lb|ounce|oz|inch|foot|feet|ft|gallon|piece|pack|bag|box|dozen)(?:e?s)?\\b)";
const TIME_AFTER_WORD = new RegExp("\\b((?:at|by|around|until|till?|from|before|after)\\s+)" + HM + NOT_UNIT, "gi");
const TIME_BEFORE_AMPM = new RegExp("(^|[^\\w:.,$])" + HM + "(?=\\s*" + AMPM + ")", "gi");
const NEXT_TIME = new RegExp("(\\d:[0-5]\\d(?:\\s*" + AMPM + ")?(?:\\s*-\\s*|\\s+(?:to|or|and|through)\\s+))" + HM + NOT_UNIT, "gi");
export function normalizeSpokenTimes(text) {
  let t = String(text || "").replace(TIME_AFTER_WORD, "$1$2:$3").replace(TIME_BEFORE_AMPM, "$1$2:$3"), last;
  do { last = t; t = t.replace(NEXT_TIME, "$1$2:$3"); } while (t !== last);
  return t;
}
/* "October 30th, wait no, the 31st": the part before the correction isn't something to keep. */
export const CORRECTION = /[^.!?\n]*?\b(wait,? no|no,? wait|scratch that|i mean|correction|or rather|actually it'?s|actually make it)\b/gi;

/* said: what the person said for this prompt (raw thoughts, answers, memory facts picked for it).
   background (optional): standing background they picked, like My context pieces and Your core.
   Its numbers count as theirs, so using one is never "made up", but the writer is told to work in
   only what this request needs, so a background number it skips is never "left out" (#3, idea
   mvu5r9qgmx5v: a roasting context's 375, 393, 820 showed as left out and docked the grade). */
export function numberIssuesFor(promptText, said, background) {
  said = String(said || "");
  const bg = String(background || ""), all = bg ? said + "\n" + bg : said;
  /* A spoken "5 30" is theirs as 5:30 (and still as the two plain numbers), and it's the time that must be kept. */
  const timed = normalizeSpokenTimes(all);
  const have = { ...numberTokens(all, true), ...numberTokens(timed, true) }, given = numberTokens(normalizeSpokenTimes(said).replace(CORRECTION, " "), false);
  IMPLIED.forEach((x) => { if (x[0].test(all)) x[1].forEach((n) => { have[n] = true; }); });
  /* "seventy five dollars" backs $75, and a prompt that keeps the words still has a said 75. Number
     words only ever clear a flag: they're never added to what must be kept (AGT-130). */
  const spoken = spokenToDigits(all);
  spoken.numbers.forEach((n) => { have[n] = true; });
  const got = { ...numberTokens(promptText, true), ...numberTokens(normalizeSpokenTimes(promptText), true) };
  spokenToDigits(promptText).numbers.forEach((n) => { got[n] = true; });
  const gotBig = numberTokens(promptText, false), math = mathOf(Object.keys(have).concat(wordNums(spoken.text)));
  conversions(promptText, Object.keys(have)).forEach((n) => { have[n] = true; });   /* 140 miles is about 225 km */
  const money = {}; (String(promptText || "").match(/\$\d[\d,]*(?:\.\d+)?/g) || []).forEach((m) => { money[m.slice(1).replace(/,/g, "").replace(/\.0+$/, "")] = true; });
  const extra = Object.keys(gotBig).filter((n) => !have[n] && !(money[n] && math(n)));   /* correct money math isn't made up */
  /* A length the prompt gives ("about 12 screens") must be one the person gave for that length.
     The same digits showing up elsewhere (a date they corrected away) don't make it theirs. */
  const LEN = "(?:screens?|pages?|words?|paragraphs?|sentences?|lines?)";
  const lens = new RegExp("\\b(\\d{2,})[\\s-]*" + LEN + "\\b", "gi"), saidLens = new RegExp("\\b(\\d{2,})[\\s-]*" + LEN + "\\b", "gi");
  const sayLen = {}; let lm;
  while ((lm = saidLens.exec(spoken.text))) sayLen[lm[1]] = true;
  while ((lm = lens.exec(String(promptText || "")))) { if (!sayLen[lm[1]] && have[lm[1]] && !extra.includes(lm[1])) extra.push(lm[1]); }
  return {
    missing: Object.keys(given).filter((n) => !got[n]),
    extra
  };
}

/* Weekday check: "Saturday the 30th", "Sat, Oct 30", "Saturday October 30, 2026",
   "Saturday 10/30". With no month, the date is the next one on or after today (this month
   or next). With no year, it's this year unless that's more than a month gone. Returns
   [{ text, said, actual }] for each weekday that doesn't match its date. */
const DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const DAY_RE = "(sun|mon|tues?|wed(?:nes)?|thu(?:rs?)?|fri|sat(?:ur)?)(?:day)?\\.?";
const MON_RE = "(jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)[a-z]*\\.?";
const ORD = "(\\d{1,2})(?:st|nd|rd|th)?";
const DATE_RES = [
  /* Saturday, October 30(, 2026) / Saturday Oct 30th */
  new RegExp("\\b" + DAY_RE + ",?\\s+(?:the\\s+)?" + MON_RE + "\\s+" + ORD + "(?:,?\\s+(\\d{4}))?\\b", "gi"),
  /* Saturday 10/30(/2026) */
  new RegExp("\\b" + DAY_RE + ",?\\s+(\\d{1,2})\\/(\\d{1,2})(?:\\/(\\d{2,4}))?\\b", "gi"),
  /* Saturday the 30th / Saturday, the 30th / Saturday 30th (a bare "Monday 5 tips" isn't a date) */
  new RegExp("\\b" + DAY_RE + ",?\\s+(?:the\\s+(\\d{1,2})(?:st|nd|rd|th)?|(\\d{1,2})(?:st|nd|rd|th))(?![\\d\\/:])\\b", "gi")
];
function dayIndex(w) { const k = w.toLowerCase().slice(0, 3); return DAYS.findIndex((d) => d.startsWith(k)); }
function monthIndex(w) { const k = w.toLowerCase().slice(0, 3); return MONTHS.findIndex((m) => m.startsWith(k)); }
function realDate(y, m, d) { const t = new Date(y, m, d); return t.getMonth() === m && t.getDate() === d ? t : null; }
/* today: a Date, or the app's todayText ("Wednesday, October 21, 2026"). */
export function toDate(today) {
  if (today instanceof Date) return today;
  const t = Date.parse(String(today || "").replace(/^[a-z]+,\s*/i, ""));
  return isNaN(t) ? new Date() : new Date(t);
}
export function dateMismatches(text, today) {
  const now = toDate(today), base = new Date(now.getFullYear(), now.getMonth(), now.getDate()), out = [], seen = {};
  const t = String(text || "");
  DATE_RES.forEach((re, kind) => {
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(t))) {
      const wd = dayIndex(m[1]);
      let date = null;
      if (kind === 0 || kind === 1) {
        const mon = kind === 0 ? monthIndex(m[2]) : Number(m[2]) - 1, day = Number(m[3]);
        let year = m[4] ? Number(m[4].length === 2 ? "20" + m[4] : m[4]) : now.getFullYear();
        date = realDate(year, mon, day);
        if (date && !m[4] && date < new Date(base.getTime() - 31 * 864e5)) date = realDate(year + 1, mon, day);
      } else {
        const day = Number(m[2] || m[3]);
        for (let k = 0; k < 3 && !date; k++) {
          const c = realDate(base.getFullYear(), base.getMonth() + k, day);
          if (c && c >= base) date = c;
        }
      }
      if (!date || wd < 0) continue;
      const key = m.index + ":" + m[0].length;
      if (seen[key] || out.some((o) => o.at < m.index + m[0].length && m.index < o.at + o.text.length)) continue;
      seen[key] = true;
      if (date.getDay() !== wd) {
        out.push({ at: m.index, text: m[0].trim(), said: DAYS[wd], actual: DAYS[date.getDay()],
          date: MONTHS[date.getMonth()][0].toUpperCase() + MONTHS[date.getMonth()].slice(1) + " " + date.getDate() });
      }
    }
  });
  /* A bare "today is Tuesday" with no date: it must be today's weekday. */
  TODAY_RES.forEach((re) => {
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(t))) {
      const wd = dayIndex(m[1]);
      if (wd < 0 || wd === base.getDay()) continue;
      if (out.some((o) => o.at < m.index + m[0].length && m.index < o.at + o.text.length)) continue;
      out.push({ at: m.index, text: m[0].trim(), said: DAYS[wd], actual: DAYS[base.getDay()], today: true,
        date: MONTHS[base.getMonth()][0].toUpperCase() + MONTHS[base.getMonth()].slice(1) + " " + base.getDate() });
    }
  });
  return out.sort((a, b) => a.at - b.at);
}
/* "Today is Tuesday", "today's Tuesday", "it's Tuesday today", "today (Tuesday)". */
const TODAY_RES = [
  new RegExp("\\b(?:today|tonight)(?:\\s+is|'s|\\s+being)\\s+(?:a\\s+)?" + DAY_RE + "(?![a-z])", "gi"),
  new RegExp("\\b(?:it's|it is)\\s+(?:a\\s+)?" + DAY_RE + "\\s+(?:today|tonight)\\b", "gi"),
  new RegExp("\\b(?:today|tonight)\\s*\\(\\s*" + DAY_RE + "\\s*\\)", "gi")
];

/* Everything the phone flags for one prompt. A "today is X" the person said
   themselves is theirs, not made up. */
export function numberFlags(promptText, said, today, background) {
  const n = numberIssuesFor(promptText, said, background);
  const own = dateMismatches(said, today).filter((d) => d.today).map((d) => d.said);
  const dates = dateMismatches(promptText, today).filter((d) => !(d.today && own.includes(d.said)));
  return { extra: n.extra, missing: n.missing, dates };
}
/* Plain words for what the number check found, or "" when it's clean. */
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
function list(a) { return a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + " and " + a[a.length - 1]; }
export function flagText(f) {
  const parts = [];
  if (f.extra.length) parts.push("mentions " + list(f.extra) + ", which you never said");
  if (f.missing.length) parts.push("leaves out " + list(f.missing) + ", which you did");
  (f.dates || []).forEach((d) => parts.push(d.today
    ? "says " + d.text.charAt(0).toLowerCase() + d.text.slice(1) + ", but today (" + d.date + ") is a " + cap(d.actual)
    : "says " + d.text + ", but " + d.date + " is a " + cap(d.actual)));
  return parts.join(", and ");
}
/* Grade dock: when the number check flags, the prompt can't pass. Each kind of flag
   (a made-up number, a number left out, a weekday that doesn't match) takes half a point
   off the grader's bar (4.50 for Flash-Lite: one kind tops out at 4.00, two at 3.50, three at 3.00). */
export function numberDock(g, f) {
  if (!g || !f) return g;
  const kinds = ["extra", "missing", "dates"].filter((k) => f[k] && f[k].length);
  if (!kinds.length) return g;
  const top = (g.bar || 4.5) - 0.5 * kinds.length;
  const craft = Math.round(Math.min(g.craft, top) * 100) / 100;
  return { ...g, craft, pass: false, numCheck: kinds, numBefore: g.craft };
}
