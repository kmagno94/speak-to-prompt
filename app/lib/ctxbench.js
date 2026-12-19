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
      skipped: rs.filter((r) => r.skipped).length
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

/* Copy results: plain text for Claude and the Building Log. Bench words only, never a real person's. */
export function cbReport(sum, verdict, meta) {
  const f = (x, d) => x == null ? '-' : x.toFixed(d);
  const lines = ['CONTEXT BENCH (' + (meta && meta.when || '') + ')',
    'Writer: ' + (meta && meta.writer || '?') + ' · Flash control: ' + (meta && meta.flash || '?') + ' · Grader (all rows): ' + (meta && meta.grader || '?') + ' · Embedding: ' + (meta && meta.embed || 'none'),
    '',
    'Row | Runs | Avg grade | Pass 4.5+ | Invented | Avg write s | Timeouts | Errors'];
  sum.forEach((s) => lines.push([s.id + ' ' + s.label, s.n + '/' + s.tried, f(s.grade, 2), s.pass == null ? '-' : Math.round(s.pass * 100) + '%', s.invented, f(s.secs, 1), s.timeouts, s.errors + (s.skipped ? ' (' + s.skipped + ' skipped)' : '')].join(' | ')));
  lines.push('', 'Embedding: ' + verdict.embed.why);
  if (verdict.brief) lines.push('Best brief size on Flash-Lite: ' + verdict.brief.id + ' (' + (verdict.brief.chars ? verdict.brief.chars.toLocaleString('en-US') + ' chars' : 'no context') + '), avg ' + verdict.brief.grade.toFixed(2));
  return lines.join('\n');
}
