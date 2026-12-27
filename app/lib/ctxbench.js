/* 🧪 Context bench (dev tools, v2.1.183, SPEC LOCKED 12/18, AGT-295 step 3 of 5).
   Does the writer do better with less of My context? Same 6 asks (contextbench.json), same
   fictional context, 3 runs each, and only the writer's slice of the context changes:
     A   writer no context              grader full
     B   writer 600-char brief          grader full
     C1  writer first 1,200 (plain cut) grader full
     C2  writer 1,200 picked by Gemini Embedding (closest pieces to the ask), grader full
     D   writer all 3,800 (today)       grader full
     E   writer all 3,800               grader none (control)
     F   D again, written by Flash (control: is Flash-Lite the problem?), 1 run per ask
     G   (v2.1.184, fold-in 12/19) Gemini Decision 2 grades the same prompts as A to F, next to the
         Flash-Lite grader: 6 rubric scores (1 to 5) plus one yes/no per context fact the ask needs.
   Writers are Flash-Lite (F: Flash), and one Flash-Lite grades every row (the same model
   throughout). Embedding only gets built for the Context referee if C2 beats C1.
   Pure helpers live here so they can be unit tested; app.js runs the calls. */

export const CB_ROWS = [
  { id: 'A', label: 'Writer no context', writer: 'none', grader: 'full' },
  { id: 'B', label: 'Writer 600-char brief', writer: 'cut', max: 600, grader: 'full' },
  { id: 'C1', label: 'Writer first 1,200 (plain cut)', writer: 'cut', max: 1200, grader: 'full' },
  { id: 'C2', label: 'Writer 1,200 picked by Embedding', writer: 'embed', max: 1200, grader: 'full' },
  { id: 'D', label: 'Writer all 3,800 (today)', writer: 'all', grader: 'full' },
  { id: 'E', label: 'Writer all 3,800, grader none (control)', writer: 'all', grader: 'none' },
  { id: 'F', label: 'D on Flash (control)', writer: 'all', grader: 'full', flash: true, runs: 1 }
];
export const CB_RUNS = 3;

/* 🧪 Row G: Gemini Decision 2 (Decisions API) as the grader. No text comes back, only calibrated
   scores, so it can't get stuck on a cap the way the text grader does. Rubric levels index 0 to 4,
   shown as 1 to 5. Facts are the ones in contextbench.json that each ask needs. */
export const DG_MODEL = 'gemini-decision-2';
const LEVELS = (miss, weak, ok, good, best) => [miss, weak, ok, good, best];
export const DG_RUBRIC = [
  { id: 'role', instructions: 'Does the prompt give the AI a clear role or point of view that fits this request?',
    criteria: LEVELS('No role at all.', 'A vague or generic role.', 'A reasonable role, loosely tied to the request.', 'A clear role that fits the request.', 'A specific role that fits the request and the person exactly.') },
  { id: 'task', instructions: 'Does the prompt state exactly what the AI should do, matching what the person asked for?',
    criteria: LEVELS('The task is missing or wrong.', 'The task is unclear or drifts from the request.', 'The task is there but loose.', 'The task is clear and matches the request.', 'The task is clear, complete, and matches every part of the request.') },
  { id: 'context', instructions: 'Does the prompt work in the facts from the request and the background that this request needs, without inventing facts the person never gave and without stuffing in background that does not matter here?',
    criteria: LEVELS('Uses none of the needed facts, or invents facts.', 'Uses few needed facts, or pads with background that does not matter.', 'Uses some needed facts.', 'Uses most needed facts, nothing invented, little padding.', 'Uses every needed fact, nothing invented, nothing irrelevant.') },
  { id: 'format', instructions: 'Does the prompt say what shape the answer should take (length, structure, steps, sections)?',
    criteria: LEVELS('No format at all.', 'A hint of format.', 'Some format, not fitted to the request.', 'A clear format that fits the request.', 'A clear format that fits the request and how the person likes answers.') },
  { id: 'tone', instructions: 'Does the prompt set a tone or voice that fits the person and the request?',
    criteria: LEVELS('No tone at all.', 'A tone that does not fit.', 'A generic tone.', 'A tone that fits.', 'A tone that fits the person and the request exactly.') },
  { id: 'success', instructions: 'Does the prompt say what a good answer looks like (success criteria, what to check, what to avoid)?',
    criteria: LEVELS('No success criteria.', 'Vague success criteria.', 'Some success criteria.', 'Clear success criteria.', 'Clear, checkable success criteria tied to the request.') }
];

/* The Decisions API request for one prompt. With no background (row E), the fact questions are left out. */
export function dgRequest(prompt, raw, background, facts) {
  const bg = String(background || '').trim();
  const input = 'PERSON\'S REQUEST (their own words):\n' + String(raw || '').trim() +
    (bg ? '\n\nBACKGROUND THE PERSON GAVE (their saved context; every fact here counts as something they said):\n' + bg : '') +
    '\n\nPROMPT TO GRADE (written for an AI from the request):\n' + String(prompt || '').trim();
  const questions = {};
  DG_RUBRIC.forEach((q) => { questions[q.id] = { type: 'score', instructions: q.instructions, criteria: q.criteria }; });
  if (bg) (facts || []).forEach((f, i) => { questions['fact_' + (i + 1)] = { type: 'noul', instructions: 'Does the prompt include this fact from the background, in any wording: "' + f + '"?' }; });
  return { model: DG_MODEL, input, questions };
}

/* Reads the answers: grade = average rubric level shown as 1 to 5; facts = share answered yes;
   thin = rubric items under 3 (what the What's thin card would ask about). */
export function dgGrade(body, nFacts) {
  const a = body && body.answers;
  if (!a) return null;
  const scores = DG_RUBRIC.map((q) => a[q.id] && typeof a[q.id].score === 'number' ? a[q.id].score + 1 : null);
  if (scores.some((x) => x == null)) return null;
  const conf = DG_RUBRIC.map((q) => a[q.id].confidence).filter((x) => typeof x === 'number');
  const yes = [];
  for (let i = 1; i <= (nFacts || 0); i++) { const f = a['fact_' + i]; if (f && typeof f.noul === 'number') yes.push(f.noul >= 0.5); }
  const grade = scores.reduce((t, x) => t + x, 0) / scores.length;
  return {
    grade: Math.round(grade * 100) / 100,
    rubric: Object.fromEntries(DG_RUBRIC.map((q, i) => [q.id, Math.round(scores[i] * 100) / 100])),
    facts: yes.length ? yes.filter(Boolean).length / yes.length : null,
    thin: DG_RUBRIC.filter((q, i) => scores[i] < 3).map((q) => q.id),
    conf: conf.length ? Math.round(conf.reduce((t, x) => t + x, 0) / conf.length * 100) / 100 : null
  };
}

const near3 = (x) => Math.abs(x - 3) < 0.005;
const mid3 = (x) => Math.abs(x - 3) <= 0.25;

/* Flash-Lite grader vs Decision 2 on the same prompts: averages, seconds per grade, how many land
   on 3.0 (Flash-Lite exactly 3.00, Decision 2 within 0.25 of 3), and a suggestion. The grades use
   different scales (0 to 5 vs 1 to 5), so the call rests on seconds and the stuck 3.0, not the average. */
export function cbGraders(results) {
  const rs = Object.values(results || {}).filter((r) => r && typeof r.grade === 'number');
  const both = rs.filter((r) => typeof r.dg === 'number');
  const avg = (xs) => xs.length ? xs.reduce((t, x) => t + x, 0) / xs.length : null;
  const lite = { n: rs.length, grade: avg(rs.map((r) => r.grade)), secs: avg(rs.filter((r) => typeof r.gsecs === 'number').map((r) => r.gsecs)), at3: rs.filter((r) => near3(r.grade)).length };
  const dec = { n: both.length, grade: avg(both.map((r) => r.dg)), secs: avg(both.filter((r) => typeof r.dsecs === 'number').map((r) => r.dsecs)), at3: both.filter((r) => mid3(r.dg)).length,
    facts: avg(both.filter((r) => typeof r.dfacts === 'number').map((r) => r.dfacts)), errors: Object.values(results || {}).filter((r) => r && r.dgErr).length };
  let why;
  if (!dec.n) why = 'Decision 2 has no grades yet (not on this key, or every call failed), so the Flash-Lite grader stays.';
  else {
    const share = (x, n) => n ? x / n : 0;
    const unstuck = share(dec.at3, dec.n) < share(lite.at3, lite.n);
    const faster = dec.secs != null && lite.secs != null && dec.secs < lite.secs;
    const covered = dec.n >= Math.ceil(lite.n * 0.8);
    const wins = unstuck && faster && covered;
    why = 'Decision 2 ' + (wins ? 'looks better' : 'does not clearly win') + ': ' + dec.at3 + ' of ' + dec.n + ' near 3.0 vs ' + lite.at3 + ' of ' + lite.n + ' at 3.00 on Flash-Lite, ' +
      (dec.secs == null ? '?' : dec.secs.toFixed(1)) + 's vs ' + (lite.secs == null ? '?' : lite.secs.toFixed(1)) + 's a grade' + (covered ? '' : ', too few Decision grades to call it') + '. Your call.';
    return { lite, dec, wins, why };
  }
  return { lite, dec, wins: false, why };
}

/* One piece as the writer and grader see it: its title, then its words. */
export function pieceText(p) { return '[' + p.title + ']\n' + String(p.text || '').trim(); }
export function fullBlock(pieces) { return (pieces || []).map(pieceText).join('\n\n'); }

/* Plain cut: the pieces in their saved order, cut at max characters (on a word if it can). */
export function plainCut(pieces, max) {
  const all = fullBlock(pieces);
  if (all.length <= max) return all;
  const cut = all.slice(0, max), sp = cut.lastIndexOf(' ');
  return (sp > max * 0.8 ? cut.slice(0, sp) : cut).trim();
}

export function cosine(a, b) {
  let d = 0, na = 0, nb = 0;
  const n = Math.min((a || []).length, (b || []).length);
  for (let i = 0; i < n; i++) { d += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; }
  return na && nb ? d / Math.sqrt(na * nb) : 0;
}

/* Embedding pick: the pieces closest to the ask first, whole pieces only while they fit in max.
   If even the closest piece is too long, it's cut to fit. Returns the block and the titles picked. */
export function embedPick(pieces, vecs, askVec, max) {
  const ranked = pieces.map((p, i) => ({ p, s: cosine(vecs[i], askVec) })).sort((x, y) => y.s - x.s);
  const out = [], titles = [];
  let len = 0;
  for (const r of ranked) {
    const t = pieceText(r.p), add = (out.length ? 2 : 0) + t.length;
    if (len + add > max) continue;
    out.push(t); titles.push(r.p.title); len += add;
  }
  if (!out.length && ranked.length) return { block: plainCut([ranked[0].p], max), titles: [ranked[0].p.title] };
  return { block: out.join('\n\n'), titles };
}

/* The writer's slice for a row: '' for none, else the cut, the pick, or everything. */
export function writerSlice(row, pieces, pick) {
  if (row.writer === 'none') return '';
  if (row.writer === 'cut') return plainCut(pieces, row.max);
  if (row.writer === 'embed') return pick ? pick.block : null;   /* null: no embedding, the row is skipped */
  return fullBlock(pieces);
}

/* Every job in run order: case by case, run by run, so a stop partway still gives every row
   some numbers. Job ids are stable, so a reload picks up where it left off. */
export function cbJobs(cases, runs) {
  const jobs = [];
  for (let r = 0; r < (runs || CB_RUNS); r++) for (const c of cases) for (const row of CB_ROWS) {
    if (r >= (row.runs || runs || CB_RUNS)) continue;
    jobs.push({ id: row.id + ':' + c.id + ':' + (r + 1), row: row.id, case: c.id, run: r + 1 });
  }
  return jobs;
}

/* Per row: runs, average grade, pass rate, invented, average write seconds, timeouts, errors. */
export function cbSummary(results, pass) {
  const bar = pass || 4.5;
  return CB_ROWS.map((row) => {
    const rs = Object.values(results || {}).filter((r) => r && r.row === row.id);
    const ok = rs.filter((r) => typeof r.grade === 'number');
    const avg = (xs) => xs.length ? xs.reduce((t, x) => t + x, 0) / xs.length : null;
    return {
      id: row.id, label: row.label, n: ok.length, tried: rs.length,
      grade: avg(ok.map((r) => r.grade)),
      pass: ok.length ? ok.filter((r) => r.grade >= bar).length / ok.length : null,
      invented: ok.filter((r) => r.invented).length,
      secs: avg(rs.filter((r) => typeof r.secs === 'number').map((r) => r.secs)),
      timeouts: rs.filter((r) => r.timeout).length,
      errors: rs.filter((r) => r.err && !r.timeout).length,
      skipped: rs.filter((r) => r.skipped).length,
      dg: avg(ok.filter((r) => typeof r.dg === 'number').map((r) => r.dg)),
      dn: ok.filter((r) => typeof r.dg === 'number').length
    };
  });
}

/* The two calls the plan waits on: does C2 beat C1 (Embedding gets built only if it does), and
   which brief size writes best (A, B, C1, D on Flash-Lite). C2 beats C1 only with a higher
   average grade on at least as many graded runs and no more timeouts. */
export function cbVerdict(sum) {
  const by = Object.fromEntries(sum.map((s) => [s.id, s]));
  const c1 = by.C1, c2 = by.C2;
  let embed;
  if (!c2 || !c2.n || c2.grade == null) embed = { wins: false, why: 'C2 has no graded runs (no embedding model on this key?), so Embedding stays off.' };
  else if (!c1 || !c1.n) embed = { wins: false, why: 'C1 has no graded runs, so there is nothing to compare.' };
  else {
    const wins = c2.grade > c1.grade && c2.n >= c1.n && c2.timeouts <= c1.timeouts;
    embed = { wins, why: 'C2 ' + c2.grade.toFixed(2) + ' vs C1 ' + c1.grade.toFixed(2) + (wins ? ': Embedding wins, build phase 2.' : ': Embedding does not beat the plain cut, keep the plain versions.') };
  }
  const sizes = [['A', 0], ['B', 600], ['C1', 1200], ['D', 3800]].map(([id, n]) => ({ id, chars: n, s: by[id] })).filter((x) => x.s && x.s.n);
  const best = sizes.sort((x, y) => y.s.grade - x.s.grade)[0] || null;
  return { embed, brief: best ? { id: best.id, chars: best.chars, grade: best.s.grade } : null };
}

/* Decision 2's scores per row (Build 4), to set the pass line from: lowest, middle, highest, how many
   reach the line, and how many land in each half point. Read from the saved runs, so no new calls. */
export function cbSpread(results, line) {
  return CB_ROWS.map((row) => {
    const xs = Object.values(results || {}).filter((r) => r && r.row === row.id && typeof r.dg === 'number').map((r) => r.dg).sort((a, b) => a - b);
    const n = xs.length, m = Math.floor(n / 2);
    const bins = {};
    xs.forEach((x) => { const b = (Math.floor(x * 2) / 2).toFixed(1); bins[b] = (bins[b] || 0) + 1; });
    return { id: row.id, n, min: n ? xs[0] : null, mid: n ? (n % 2 ? xs[m] : (xs[m - 1] + xs[m]) / 2) : null, max: n ? xs[n - 1] : null, pass: xs.filter((x) => x >= line).length, bins };
  });
}

/* Copy results: plain text for Claude and the Building Log. Bench words only, never a real person's. */
export function cbReport(sum, verdict, meta, graders, spread, line) {
  const f = (x, d) => x == null ? '-' : x.toFixed(d);
  const lines = ['CONTEXT BENCH (' + (meta && meta.when || '') + ')',
    'Writer: ' + (meta && meta.writer || '?') + ' · Flash control: ' + (meta && meta.flash || '?') + ' · Grader (all rows): ' + (meta && meta.grader || '?') + ' · Embedding: ' + (meta && meta.embed || 'none'),
    '',
    'Row | Runs | Avg grade | Pass 4.5+ | Invented | Avg write s | Timeouts | Errors | G: Decision 2 (1-5)'];
  sum.forEach((s) => lines.push([s.id + ' ' + s.label, s.n + '/' + s.tried, f(s.grade, 2), s.pass == null ? '-' : Math.round(s.pass * 100) + '%', s.invented, f(s.secs, 1), s.timeouts, s.errors + (s.skipped ? ' (' + s.skipped + ' skipped)' : ''), s.dn ? f(s.dg, 2) + ' (' + s.dn + ')' : '-'].join(' | ')));
  if (graders) {
    const g = graders;
    lines.push('', 'G grader check (same prompts): Flash-Lite ' + (meta && meta.grader || '?') + ' avg ' + f(g.lite.grade, 2) + ' (0-5), ' + f(g.lite.secs, 1) + 's a grade, ' + g.lite.at3 + ' of ' + g.lite.n + ' at exactly 3.00' +
      ' | Decision 2 ' + (meta && meta.decision || 'none') + ' avg ' + f(g.dec.grade, 2) + ' (1-5), ' + f(g.dec.secs, 1) + 's a grade, ' + g.dec.at3 + ' of ' + g.dec.n + ' within 0.25 of 3.0, context facts used ' + (g.dec.facts == null ? '-' : Math.round(g.dec.facts * 100) + '%') + (g.dec.errors ? ', ' + g.dec.errors + ' Decision errors' : ''),
      'G: ' + g.why);
  }
  const sp = (spread || []).filter((s) => s.n);
  if (sp.length) lines.push('', 'DECISION 2 SCORE SPREAD (1-5, pass line ' + line.toFixed(1) + ')', 'Row | Scores | Low | Middle | High | At or over ' + line.toFixed(1) + ' | How they land',
    ...sp.map((s) => [s.id, s.n, f(s.min, 2), f(s.mid, 2), f(s.max, 2), s.pass + ' (' + Math.round(s.pass / s.n * 100) + '%)', Object.keys(s.bins).sort().map((b) => b + '+: ' + s.bins[b]).join(', ')].join(' | ')));
  lines.push('', 'Embedding: ' + verdict.embed.why);
  if (verdict.brief) lines.push('Best brief size on Flash-Lite: ' + verdict.brief.id + ' (' + (verdict.brief.chars ? verdict.brief.chars.toLocaleString('en-US') + ' chars' : 'no context') + '), avg ' + verdict.brief.grade.toFixed(2));
  return lines.join('\n');
}
