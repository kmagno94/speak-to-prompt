/* 🧪 The benches (grader, flow, context, bench builder): dev tools only, moved out of app.js in AGT-149 so nobody downloads them
   until dev tools are on (App.svelte calls startApp's bench()). `app` is what they share with app.js: helpers, plus session,
   busy, lessons and scLeaving, which read and set app.js's own. Live builds leave this whole file out (AGT-251). */
import { ANALYZE, repairPrompt, gradePrompt, shortWriteText, GRADE_PASS } from './prompts.js';
import { numberFlags, numberDock } from './numcheck.js';
import { setMoreTab } from './ui.svelte.js';
import { PASS_LINE } from './referee.js';
import { CB_ROWS, CB_RUNS, cbJobs, cbSummary, cbVerdict, cbReport, cbGraders, cbSpread, writerSlice, embedPick, pieceText, fullBlock, DG_MODEL, dgRequest, dgGrade } from './ctxbench.js';

export function startBench(app) {
  const { gemini, gkey, verifyKey, askGemini, route, gradeFrom, gradeConfirmed, lsGet, lsSet, esc, confirmNote, handoffs, secsText, startClean, startLedger, writerText, fullWriters, depthOf, WRITE_LIMIT, ROTATE_MS, fullCheck, qualityCheck, cleanPrompt, withMem, writeModels, isBetter, words, STANDIN_MIN_WORDS, standIn, promptFlags, missingFacts, setBusy, parseIntake, strictAdds, SC_MIN_WORDS, scCutOff, callGoogle, embedModelOf, ensureModel, laneLites, cbEmbed, savedDraft } = app;
  /* Grader bench (dev tools): bench.json holds fixed prompts with Claude's answer
     key. One tap grades them all with the current grader (Live or Draft) and shows
     how often it agrees. Same prompts every time, so a change in agreement comes
     from the grader, not from the writer. Results stay on this device. */
  var BENCH_KEY = "stp-bench", benchText = "", BENCH_RETRY_MS = window.__benchRetryMs || 4000;
  function sameSet(a, b) { a = (a || []).slice().sort(); b = (b || []).slice().sort(); return a.join() === b.join(); }
  function benchLabel() { return (app.lessons.src === "draft" ? "Draft " + app.lessons.id : "Live") + " g" + app.lessons.gv; }
  function benchRun() {
    var info = document.getElementById("benchInfo"), btn = document.getElementById("benchRun");
    var key = gemini.key || gkey.value.trim();
    if (!key) { info.textContent = "Add your Gemini key first (Unlock smarter prompts, at the bottom)."; return; }
    btn.disabled = true;
    var ready = gemini.plan ? Promise.resolve() : verifyKey(key);
    ready.then(function () { return fetch("bench.json?t=" + Date.now(), { cache: "no-store" }).then(function (r) { if (!r.ok) throw new Error("bench.json"); return r.json(); }); })
      .then(function (b) {
        /* spare cases (#54, 11/14) stay in bench.json for reference but are never graded or scored */
        var cases = ((b && b.cases) || []).filter(function (c) { return c && !c.spare; }), items = app.lessons.items, grader = app.lessons.grader, label = benchLabel(), done = 0, out = [];
        info.textContent = "Grading 0 of " + cases.length + " with " + label + "...";
        /* A busy server (503) or a full per-minute limit gets one retry after a short wait. */
        function ask(c, retried) {
          return askGemini(gradePrompt(c.prompt, c.raw, c.answers || [], grader, items, c.today), true, route("grade"), "low", null, 45000).catch(function (e) {
            var busy = e && (e.status === 503 || e.status === 500 || (e.status === 429 && e.perMinute) || /high demand|overloaded/i.test(e.message || ""));
            if (retried || !busy) throw e;
            return new Promise(function (res) { setTimeout(res, BENCH_RETRY_MS); }).then(function () { return ask(c, true); });
          });
        }
        /* Same dock as a live run: the phone's number check on the case's own note and answers. */
        function caseFlags(c) { return numberFlags(c.prompt, [c.raw].concat((c.answers || []).map(function (a) { return a.answer; })).join("\n"), c.today); }
        function once(c) { return function () { return ask(c, false).then(function (r) { var g = gradeFrom(r.text, items); if (!g) throw new Error("Couldn't read the grade."); g = numberDock(g, caseFlags(c)); g.model = r.model; g.history = r.history || []; return g; }); }; }
        function one(c, i) {
          return gradeConfirmed(once(c)).then(function (g) {
            out[i] = { c: c, g: g, model: g.model };
          }, function (e) { out[i] = { c: c, g: null, err: (e && e.message) || "failed" }; }).then(function () {
            done++; info.textContent = "Grading " + done + " of " + cases.length + " with " + label + "...";
          });
        }
        /* Four at a time, so a free key's per-minute limit isn't hit all at once. */
        var chain = Promise.resolve(), step = 4;
        for (var i = 0; i < cases.length; i += step) (function (start) {
          chain = chain.then(function () { return Promise.all(cases.slice(start, start + step).map(function (c, k) { return one(c, start + k); })); });
        })(i);
        return chain.then(function () { showBench(out, label); });
      })
      .catch(function (e) { info.textContent = "Couldn't run the bench: " + ((e && e.message) || "unknown"); })
      .then(function () { btn.disabled = false; });
  }
  function showBench(out, label) {
    var ok = out.filter(function (o) { return o.g; }), n = ok.length;
    var agree = ok.filter(function (o) { return (o.g.craft >= GRADE_PASS) === (o.c.key.score >= GRADE_PASS); }).length;
    var inv = ok.filter(function (o) { return o.g.invented === !!o.c.key.invented; }).length;
    var lab = ok.filter(function (o) { return sameSet(o.g.missing, o.c.key.missing); }).length;
    var gap = n ? ok.reduce(function (t, o) { return t + Math.abs(o.g.craft - o.c.key.score); }, 0) / n : 0;
    var pct = n ? Math.round(100 * agree / n) : 0;
    var hist = {}; try { hist = JSON.parse(lsGet(BENCH_KEY) || "{}") || {}; } catch (e) {}
    var prev = Object.keys(hist).filter(function (k) { return k !== label; }).map(function (k) { return k + ": " + hist[k].pct + "%"; });
    hist[label] = { pct: pct, gap: Math.round(gap * 100) / 100, at: new Date().toISOString() };
    lsSet(BENCH_KEY, JSON.stringify(hist));
    var sum = label + ": " + agree + " of " + n + " pass/fail agree (" + pct + "%) \u00b7 avg gap " + gap.toFixed(2) + " \u00b7 invented " + inv + "/" + n + " \u00b7 labels exact " + lab + "/" + n;
    /* Who graded (v2.1.25): a count per model, and how many cases landed far from the key. */
    var by = {}; ok.forEach(function (o) { var m = String(o.g.model || "?").replace(/^gemini-/, ""); by[m] = (by[m] || 0) + 1; });
    var far = ok.filter(function (o) { return Math.abs(o.g.craft - o.c.key.score) > 0.5; }).length;
    var whoLine = "Graded by: " + Object.keys(by).map(function (m) { return m + " " + by[m]; }).join(", ") +
      " \u00b7 " + far + " of " + n + " more than half a point off the key";
    var rows = out.map(function (o) {
      var k = o.c.key, g = o.g, hold = o.c.holdout ? " class=\"hold\"" : "";
      if (!g) return "<tr" + hold + "><td>" + esc(o.c.id) + "</td><td>" + k.score.toFixed(2) + "</td><td>error</td><td>\u26a0\ufe0f<small>" + esc(o.err) + "</small></td></tr>";
      var match = (g.craft >= GRADE_PASS) === (k.score >= GRADE_PASS);
      var diff = [];
      if (!sameSet(g.missing, k.missing)) diff.push("missing: " + (g.missing.join(", ") || "none") + " vs " + (k.missing.join(", ") || "none"));
      if (g.invented !== !!k.invented) diff.push("invented " + (g.invented ? "yes" : "no") + " vs " + (k.invented ? "yes" : "no"));
      if (g.rearranged !== !!k.rearranged) diff.push("rearranged " + (g.rearranged ? "yes" : "no") + " vs " + (k.rearranged ? "yes" : "no"));
      if (confirmNote(g)) diff.push(confirmNote(g));
      if (g.numCheck) diff.push("number check docked it from " + g.numBefore.toFixed(2));
      var miss = handoffs(g.model, g.history).replace(/gemini-/g, "");
      return "<tr" + hold + "><td>" + esc(o.c.id) + "<small>" + esc(o.c.name) + "</small></td><td>" + k.score.toFixed(2) + "</td><td>" + g.craft.toFixed(2) + "<small>" + esc(String(g.model || "").replace(/^gemini-/, "")) + (miss ? " (hand-off: " + esc(miss) + ")" : "") + "</small></td><td>" + (match ? "\u2705" : "\u274c") + (diff.length ? "<small>" + esc(diff.join("; ")) + "</small>" : "") + "</td></tr>";
    }).join("");
    var el = document.getElementById("benchOut");
    el.innerHTML = "<p class=\"benchsum\">" + esc(sum) + "</p><p class=\"hint benchwho\">" + esc(whoLine) + "</p>" + (prev.length ? "<p class=\"hint\">Last runs: " + esc(prev.join(" \u00b7 ")) + "</p>" : "") +
      "<table><thead><tr><th>Case</th><th>Claude</th><th>Grader</th><th>Match</th></tr></thead><tbody>" + rows + "</tbody></table>";
    el.hidden = false;
    document.getElementById("benchInfo").textContent = "Done. \ud83d\udd12 cases are the final check: don't tune rules to them.";
    benchText = ["GRADER BENCH", sum, whoLine].concat(prev.length ? ["Last runs: " + prev.join(" \u00b7 ")] : []).concat(out.map(function (o) {
      var k = o.c.key, g = o.g;
      if (!g) return o.c.id + (o.c.holdout ? " (holdout)" : "") + ": error " + o.err;
      return o.c.id + (o.c.holdout ? " (holdout)" : "") + ": Claude " + k.score.toFixed(2) + " / grader " + g.craft.toFixed(2) + " on " + String(g.model || "?").replace(/^gemini-/, "") + " \u00b7 missing " + (g.missing.join(", ") || "none") + " (key: " + (k.missing.join(", ") || "none") + ") \u00b7 invented " + (g.invented ? "yes" : "no") + " (key: " + (k.invented ? "yes" : "no") + ") \u00b7 broke " + (g.broke.join(", ") || "none") + " \u00b7 rearranged " + (g.rearranged ? "yes" : "no") + (g.confirm ? " \u00b7 pass check " + g.confirm + " (" + g.firstCraft.toFixed(2) + " then " + (g.secondCraft != null ? g.secondCraft.toFixed(2) : "none") + ")" : "") + (g.numCheck ? " \u00b7 number check docked " + g.numBefore.toFixed(2) + " to " + g.craft.toFixed(2) + " (" + g.numCheck.join("+") + ")" : "");
    })).join("\n");
    document.getElementById("benchCopy").disabled = false;
  }
  if (__DEV_OK__) {   /* grader bench: left out of the live build (AGT-251) */
  document.getElementById("benchRun").addEventListener("click", benchRun);
  }

  /* Flow bench (dev tools, v2.1.20, #47): the 5 hardest notes in flowbench.json, each run
     through the old flow (like live: Read, Write, Polish) and the new flow (Prep crew,
     fact ledger, shape, Polish with the ledger, stand-in AI). One shared Read per note sets
     the thinking depth for both, the answers come from the file, and your core, My context,
     and memory stay out, so the flow is the only difference. The flows take turns going
     first. Copy for Claude labels each pair A and B at random (the key stays in this browser
     until Copy reveal), so Claude scores them blind. About 10 Flash writes. */
  var FLOW_KEY = "stp-flowbench", FLOW_LAST = "stp-flowbench-last", flowText = "", flowReveal = "", flowLast = null, FLOW_RETRY_MS = window.__flowRetryMs || 10000;
  /* Run 1 lost 3 of 5 pairs to busy errors: a busy flow gets one more try after a short wait,
     and Rerun failed notes redoes only the halves that errored. The last run is kept on this
     phone (bench notes and prompts only) so a reload doesn't lose it. */
  try { flowLast = JSON.parse(lsGet(FLOW_LAST) || "null"); } catch (e) { flowLast = null; }
  function busyErr(e) { return !!e && (e.status === 503 || e.status === 500 || e.status === "timeout" || e.status === "empty" || e.status === "network" || (e.status === 429 && e.perMinute) || /high demand|overloaded/i.test(e.message || "")); }
  function flowTry(c, flow) {
    return flowOne(c, flow).catch(function (e) {
      if (!busyErr(e)) throw e;
      return new Promise(function (res) { setTimeout(res, FLOW_RETRY_MS); }).then(function () { return flowOne(c, flow); });
    });
  }
  function flowFailed() { return !!(flowLast && flowLast.results && flowLast.results.some(function (r) { return !r.old || r.old.err || !r.new || r.new.err; })); }
  function flowOne(c, flow) {
    var s = { raw: c.raw, known: "", today: c.today, memFacts: [], bench: true,
      answers: (c.answers || []).map(function (a) { return { question: a.question, answer: a.answer }; }), questions: (c.answers || []).slice() };
    app.session = s;
    var t0 = Date.now(), steps = [];
    function step(name, p) { var t = Date.now(); return p.then(function (v) { steps.push(name + " " + secsText((Date.now() - t) / 1000)); return v; }); }
    var prep = flow === "new" ? step("prep", Promise.all([startClean(c.raw), startLedger(c.raw)])) : Promise.resolve();
    var out = { flow: flow };
    return prep.then(function () {
      if (flow === "new") s.shape = c._shape || null;
      return step("write", askGemini(writerText(true), false, fullWriters(), depthOf(c._complexity).level, null, WRITE_LIMIT, ROTATE_MS));
    }).then(function (r) {
      var check = flow === "new" ? fullCheck : qualityCheck, draft = cleanPrompt(r.text), before = check(draft);
      out.model = r.model; out.prompt = draft; out.repair = "none";
      if (!before.score) return;
      return step("polish", askGemini(repairPrompt(draft, s.raw, withMem(s.answers), { dropped: before.dropped.concat(before.facts || []), stray: before.stray, missingNums: before.missingNums, strict: before.strict }), false, writeModels(true), "low", null, 60000)).then(function (r2) {
        var fixed = cleanPrompt(r2.text), after = check(fixed);
        if (isBetter(after, before, fixed, draft)) { out.prompt = fixed; out.repair = "fixed"; } else out.repair = "kept original";
      }, function () { out.repair = "failed"; });
    }).then(function () {
      if (flow !== "new") return;
      if (words(c.raw) < STANDIN_MIN_WORDS) { out.standin = "skipped (short note, like the app)"; out.open = 0; return; }
      return step("stand-in", standIn(out.prompt)).then(function (st) { if (st.prompt) out.prompt = st.prompt; out.standin = st.status; out.open = st.open.length; });
    }).then(function () {
      var x = qualityCheck(out.prompt), nf = promptFlags(out.prompt);
      out.secs = (Date.now() - t0) / 1000; out.steps = steps; out.words = words(out.prompt);
      out.xray = x.pct; out.dropped = x.dropped.length; out.numflags = nf.extra.length + nf.missing.length + nf.dates.length; out.strict = (x.strict || []).length;
      if (flow === "new") { out.clean = s.clean ? s.clean.status : ""; out.ledger = s.ledger && s.ledger.items ? s.ledger.items.length : 0; out.ledgerMissing = missingFacts(out.prompt).length; }
      return out;
    });
  }
  function flowRun(onlyFailed) {
    var info = document.getElementById("flowInfo"), btn = document.getElementById("flowRun");
    var key = gemini.key || gkey.value.trim();
    if (!key) { info.textContent = "Add your Gemini key first (Unlock smarter prompts, at the bottom)."; return; }
    if (app.busy) { info.textContent = "Finish the build that's running first."; return; }
    var saved = app.session, results = [], prior = {}, redone = [];
    if (onlyFailed === true && flowLast && flowLast.results) flowLast.results.forEach(function (r) { prior[r.c.id] = r; });
    else onlyFailed = false;
    /* Rerun redoes only the errored notes that are ticked in the table (all ticked by default), so
       a note can sit out a rerun to save Gemini calls. */
    var picked = onlyFailed ? Array.prototype.map.call(document.querySelectorAll("#flowOut .flowPick:checked"), function (b) { return b.getAttribute("data-id"); }) : null;
    if (onlyFailed && !picked.length) { info.textContent = "Tick at least one note to rerun."; return; }
    btn.disabled = true; document.getElementById("flowRetry").disabled = true;
    setBusy(true, "Flow bench running...");
    var ready = gemini.plan ? Promise.resolve() : verifyKey(key);
    ready.then(function () { return fetch("flowbench.json?t=" + Date.now(), { cache: "no-store" }).then(function (r) { if (!r.ok) throw new Error("flowbench.json"); return r.json(); }); })
      .then(function (b) {
        var cases = (b && b.cases) || [], chain = Promise.resolve();
        cases.forEach(function (c, i) {
          var tag = "Note " + (i + 1) + " of " + cases.length + " (" + c.name + "): ", had = prior[c.id];
          if (onlyFailed && had && had.old && !had.old.err && had.new && !had.new.err) { results[i] = had; return; }   /* this pair already worked */
          if (onlyFailed && picked.indexOf(c.id) < 0) { results[i] = had || { c: c }; return; }   /* not ticked: sits this rerun out */
          if (onlyFailed) redone.push(c.id);
          chain = chain.then(function () {
            if (had && had.c && had.c._complexity) { c._complexity = had.c._complexity; c._shape = had.c._shape; return; }
            info.textContent = tag + "reading...";
            app.session = { raw: c.raw, answers: [], today: c.today, known: "" };
            return benchRead(c.raw).then(function (it) {
              c._complexity = it ? it.complexity : "standard"; c._shape = it ? it.shape : null;
            });
          }).then(function () {
            var res = { c: c }, order = i % 2 ? ["new", "old"] : ["old", "new"];
            if (had) { res.old = had.old; res.new = had.new; res.label = had.label; }   /* a rerun keeps the pair's A/B letters */
            return order.reduce(function (p, flow) {
              return p.then(function () {
                if (res[flow] && !res[flow].err) return;   /* rerun: keep the half that worked */
                info.textContent = tag + (flow === "new" ? "new flow" : "old flow") + "...";
                return flowTry(c, flow).then(function (o) { res[flow] = o; }, function (e) { res[flow] = { flow: flow, err: (e && e.message) || "failed" }; });
              });
            }, Promise.resolve()).then(function () { results[i] = res; });
          });
        });
        return chain.then(function () { showFlow(results, onlyFailed ? redone : null); });
      })
      .catch(function (e) { info.textContent = "Couldn't run the flow bench: " + ((e && e.message) || "unknown"); })
      .then(function () { app.session = saved; setBusy(false); btn.disabled = false; document.getElementById("flowRetry").disabled = !flowFailed(); });
  }
  /* redone: the note ids a rerun redid (null on a full run). A rerun's Copy for Claude has only
     those notes, since Claude scored the rest already; Copy reveal always covers every note.
     A pair keeps its A/B letters for the life of a run (r.label; older saved runs fall back to
     the saved map), so the reveal still matches scores from before the rerun. restore: rebuild
     the copies from the saved run after a reload, without re-running anything. */
  function showFlow(results, redone, restore) {
    var at = restore && flowLast && flowLast.at ? flowLast.at : new Date().toISOString();
    var ids = redone && redone.length ? redone : null, oldMap = {};
    if (ids || restore) { try { oldMap = JSON.parse(lsGet(FLOW_KEY) || "{}").map || {}; } catch (e) { oldMap = {}; } }
    var map = {}, blind = [], reveal = [], when = new Date(at).toLocaleString("en-US"), ver = typeof __APP_VERSION__ !== "undefined" ? __APP_VERSION__ : "dev";
    function sum(o) {
      if (!o || o.err) return "error: " + (o && o.err);
      return secsText(o.secs) + ", " + o.words + " words, X-ray " + o.xray + "%, " + o.dropped + " dropped, " + o.numflags + " number flags, " + (o.strict || 0) + " stricter words, repair " + o.repair +
        (o.flow === "new" ? ", clean " + o.clean + ", ledger " + o.ledger + " items (" + o.ledgerMissing + " missing), stand-in " + (o.standin || "none") + (o.open ? " (" + o.open + " open)" : "") : "") +
        " [" + (o.model || "").replace(/^gemini-/, "") + "; " + (o.steps || []).join(", ") + "]";
    }
    var howTo = "Score each pair against its key, without knowing which flow is which: how many key items each prompt keeps, anything invented or changed (dates, numbers, strictness), and which prompt would get the better answer from an AI. Then ask Kevin for the reveal.";
    if (ids) blind.push("FLOW BENCH (blind, rerun) \u00b7 app " + ver + " \u00b7 " + when + " \u00b7 " + ids.length + " of " + results.length + " notes",
      "Only the notes that errored last time. You scored the other pairs already, and every pair keeps its A and B letters, so a prompt you saw before is still under the same letter.", howTo);
    else blind.push("FLOW BENCH (blind) \u00b7 app " + ver + " \u00b7 " + when, howTo);
    results.forEach(function (r) {
      r.label = r.label || oldMap[r.c.id] || (Math.random() < 0.5 ? "A=new, B=old" : "A=old, B=new");
      var aNew = /^A=new/.test(r.label), A = aNew ? r.new : r.old, B = aNew ? r.old : r.new;
      map[r.c.id] = r.label;
      if (!ids || ids.indexOf(r.c.id) >= 0) blind.push("", "== " + r.c.id + " \u00b7 " + r.c.name + " ==", "Today: " + r.c.today, "Raw thoughts:", r.c.raw,
        "Answers: " + ((r.c.answers || []).map(function (a) { return a.question + " " + a.answer; }).join(" | ") || "none"),
        "Key:", "- " + r.c.key.join("\n- "),
        "--- Prompt A ---", A && A.prompt ? A.prompt : "(error: " + (A && A.err) + ")",
        "--- Prompt B ---", B && B.prompt ? B.prompt : "(error: " + (B && B.err) + ")");
      reveal.push(r.c.id + ": " + map[r.c.id] + (ids && ids.indexOf(r.c.id) >= 0 ? " (rerun)" : ""), "  old: " + sum(r.old), "  new: " + sum(r.new));
    });
    flowLast = { at: at, results: results, redone: ids };
    lsSet(FLOW_LAST, JSON.stringify(flowLast));
    lsSet(FLOW_KEY, JSON.stringify({ at: at, map: map }));
    flowText = blind.join("\n");
    flowReveal = ["FLOW BENCH reveal \u00b7 app " + ver + " \u00b7 " + when + " \u00b7 all " + results.length + " notes"].concat(reveal).join("\n");
    var rows = results.map(function (r) {
      function cell(o) { return !o || o.err ? "\u26a0\ufe0f error" : secsText(o.secs) + "<small>" + o.dropped + " dropped \u00b7 " + o.numflags + " flags" + (o.flow === "new" ? " \u00b7 ledger " + o.ledgerMissing + "/" + o.ledger + " missing" : "") + "</small>"; }
      var bad = !r.old || r.old.err || !r.new || r.new.err;
      var pick = bad ? '<label class="flowpick"><input type="checkbox" class="flowPick" data-id="' + esc(r.c.id) + '" checked> rerun</label>' : "";
      return "<tr><td>" + esc(r.c.id) + "<small>" + esc(r.c.name) + "</small>" + pick + "</td><td>" + cell(r.old) + "</td><td>" + cell(r.new) + "</td></tr>";
    }).join("");
    var el = document.getElementById("flowOut");
    el.innerHTML = "<table><thead><tr><th>Note</th><th>Old flow</th><th>New flow</th></tr></thead><tbody>" + rows + "</tbody></table>";
    el.hidden = false;
    var sum = document.getElementById("flowSum");
    if (sum) sum.textContent = "Last run " + String(when).split(",")[0] + (flowFailed() ? ", some notes failed" : "") + ". Tap to open.";
    document.getElementById("flowInfo").textContent = restore
      ? "Your last run (" + when + ") is loaded" + (flowFailed() ? ". Some halves errored: untick any note you want to skip, then tap Rerun failed notes." : ". Copy reveal covers all " + results.length + " notes.")
      : ids
      ? "Done. Copy for Claude has just the " + ids.length + " rerun note" + (ids.length === 1 ? "" : "s") + "; Copy reveal covers all " + results.length + ". Copy reveal only after Claude has scored."
      : "Done. Tap Copy for Claude and paste it into a chat. Copy reveal only after Claude has scored.";
    document.getElementById("flowCopy").disabled = false;
    document.getElementById("flowReveal").disabled = false;
  }
  if (__DEV_OK__) {   /* flow bench: left out of the live build (AGT-251) */
  document.getElementById("flowRun").addEventListener("click", function () { flowRun(false); });
  document.getElementById("flowRetry").addEventListener("click", function () { flowRun(true); });
  document.getElementById("flowRetry").disabled = !flowFailed();
  if (flowLast && flowLast.results && flowLast.results.length && flowLast.results.every(function (r) { return r && r.c && r.c.id && Array.isArray(r.c.key); })) {
    try { showFlow(flowLast.results, flowLast.redone, true); } catch (e) { /* a broken saved run just means no copies until the next run */ }
  }
  document.getElementById("flowCopy").addEventListener("click", function () {
    if (!flowText || !navigator.clipboard) return;
    navigator.clipboard.writeText(flowText).then(function () { document.getElementById("flowInfo").textContent = "Copied the blind pairs. Paste them to Claude."; }, function () {});
  });
  document.getElementById("flowReveal").addEventListener("click", function () {
    if (!flowReveal || !navigator.clipboard) return;
    navigator.clipboard.writeText(flowReveal).then(function () { document.getElementById("flowInfo").textContent = "Copied the reveal (which is which, times, and checks)."; }, function () {});
  });
  }
  /* Read for a bench note (Flow bench and Bench builder, fix 11/14): the same Read call a real
     build makes, with the same one retry on another model when the answer isn't clean JSON
     (Flash-Lite sometimes drops a quote or leaves a trailing comma). If the retry is no good
     either, the bench goes on without the suggested shape instead of the whole run stopping:
     one bad answer used to end it with "JSON Parse error". Always resolves: intake or null. */
  function benchRead(raw) {
    var ask = ANALYZE + "\n" + raw + '\n"""';
    return askGemini(ask, true, gemini.plan.intake, "auto", null).then(function (r) {
      try { return parseIntake(r.text); } catch (e) {
        var others = gemini.plan.intake.filter(function (m) { return m !== r.model; });
        if (!others.length) others = gemini.plan.write.filter(function (m) { return m !== r.model; });
        return askGemini(ask, true, others, "auto", null).then(function (r2) { return parseIntake(r2.text); });
      }
    }).catch(function () { return null; });
  }
  /* Bench builder (dev tools, #54, v2.1.41, SPEC LOCKED 11/13): makes new grader bench cases
     with the fewest copy and pastes. benchbuild.json has 6 fictional notes, each tagged with a
     writer (chatgpt, cloud, ondevice):
       1. Build bench cases: each note gets Read, Clean, and the fact ledger on Flash-Lite (bare:
          no core, My context, or memory, like the Flow bench), then the shortcut's job text.
       2. Run bench shortcut (one tap, browsers only copy after a tap): every job goes on the
          clipboard as blocks (a line @@@, a line like B10|chatgpt, then the job) and the STP
          Bench Runner shortcut runs. It loops through them with the right Use Model choice,
          copies the answers back in the same block shape after every case (so finished cases
          survive a crash), and opens this page with #benchback.
       3. Paste results: each answer goes through Polish like a real run. A missing, empty, or
          cut-off answer is a failed case (Shortcuts can't catch a failed model call, so the app
          spots it), and Rerun failed sends only those.
       4. The phone makes the seeded flaws from another case's finished prompt, no AI call.
       5. Copy for answer key (at 8 of 8): one block for Claude, headed "bench add".
     The run is kept on this device ("stp-benchbuild": bench notes and prompts only) so the tab
     the shortcut opens can pick it up. Cases join bench.json only after Kevin okays Claude's keys. */
  var BB_KEY = "stp-benchbuild", BB_SC = "STP Bench Runner", BB_SLUG = { chatgpt: "chatgpt", cloud: "cloud", ondevice: "ondevice" };
  var BB_TAG = { chatgpt: "shortcut-chatgpt", cloud: "shortcut-cloud", ondevice: "shortcut-on-device" };
  var bbState = null;
  try { bbState = JSON.parse(lsGet(BB_KEY) || "null"); } catch (e) { bbState = null; }
  function bbSave() { lsSet(BB_KEY, JSON.stringify(bbState)); }
  function bbOk(c) { return !!(c && c.prompt && !c.err); }
  function bbAll() { return bbState ? bbState.cases.concat(bbState.seeded || []) : []; }
  function bbFailed() { return bbState ? bbState.cases.filter(function (c) { return c.job && !bbOk(c); }) : []; }
  /* What the shortcut's model reads: the same short writer text as the STP Flash Backup stand-in,
     bare like the Flow bench, so only the writer differs between cases. */
  function bbJob(c) {
    var cleaned = app.session.clean && app.session.clean.status === "ok" ? app.session.clean.text : "";
    var sh0 = c._shape || {};
    return shortWriteText({ raw: cleaned || c.raw, answers: app.session.answers, goal: "",
      shape: { success: sh0.success && !strictAdds(sh0.success).length ? sh0.success : "", format: sh0.format },
      context: "", today: c.today, items: app.session.ledger && app.session.ledger.items || [], lessons: app.lessons.list, core: "", memory: [] });
  }
  function bbSession(c) {
    app.session = { raw: c.raw, known: "", today: c.today, memFacts: [], bench: true,
      answers: (c.answers || []).map(function (a) { return { question: a.question, answer: a.answer }; }), questions: (c.answers || []).slice() };
    return app.session;
  }
  function bbBuild() {
    var info = document.getElementById("bbInfo"), btn = document.getElementById("bbBuild");
    var key = gemini.key || gkey.value.trim();
    if (!key) { info.textContent = "Add your Gemini key first (Unlock smarter prompts, at the bottom)."; return; }
    if (app.busy) { info.textContent = "Finish the build that's running first."; return; }
    var saved = app.session;
    btn.disabled = true; setBusy(true, "Bench builder running...");
    var ready = gemini.plan ? Promise.resolve() : verifyKey(key);
    ready.then(function () { return fetch("benchbuild.json?t=" + Date.now(), { cache: "no-store" }).then(function (r) { if (!r.ok) throw new Error("benchbuild.json"); return r.json(); }); })
      .then(function (b) {
        var cases = ((b && b.cases) || []).map(function (c) { return JSON.parse(JSON.stringify(c)); }), chain = Promise.resolve();
        cases.forEach(function (c, i) {
          chain = chain.then(function () {
            var tag = "Prepping " + (i + 1) + " of " + cases.length + " (" + c.name + "): ";
            info.textContent = tag + "reading...";
            bbSession(c);
            return benchRead(c.raw).then(function (it) {
              c._shape = (it && it.shape) || null;
            }).then(function () {
              info.textContent = tag + "cleaning and listing must-keeps...";
              var s = bbSession(c);
              return Promise.all([startClean(c.raw), startLedger(c.raw)]).then(function () {
                c.job = bbJob(c);
                c.clean = s.clean ? s.clean.status : "";
                c.ledger = s.ledger && s.ledger.items ? s.ledger.items.length : 0;
              });
            });
          });
        });
        return chain.then(function () {
          bbState = { at: new Date().toISOString(), phase: "prepped", cases: cases, seededSpec: (b && b.seeded) || [], seeded: [] };
          bbSave();
          bbShow();
          info.textContent = cases.length + " jobs ready. Tap Run bench shortcut: it copies them all and runs " + BB_SC + ". Run it from outside the Shortcuts editor, and keep the screen on.";
        });
      })
      .catch(function (e) { info.textContent = "Couldn't build the bench cases: " + ((e && e.message) || "unknown"); })
      .then(function () { app.session = saved; setBusy(false); btn.disabled = false; bbButtons(); });
  }
  /* The clipboard the shortcut reads: one block per job. only: case ids to send (Rerun failed). */
  function bbJobsText(only) {
    return bbState.cases.filter(function (c) { return c.job && (!only || only.indexOf(c.id) >= 0); }).map(function (c) {
      return "@@@\n" + c.id + "|" + BB_SLUG[c.writer] + "\n" + c.job;
    }).join("\n");
  }
  function bbRunSc(onlyFailed) {
    var info = document.getElementById("bbInfo");
    if (!bbState) return;
    var only = onlyFailed === true ? bbFailed().map(function (c) { return c.id; }) : null;
    if (only && !only.length) { info.textContent = "Nothing failed, so there's nothing to rerun."; return; }
    if (!navigator.clipboard || !navigator.clipboard.writeText) { info.textContent = "This browser didn't allow the copy. Try Safari."; return; }
    var text = bbJobsText(only);
    navigator.clipboard.writeText(text).then(function () {
      bbState.phase = "sent"; bbState.sentText = text; bbState.sentIds = only; bbSave();
      bbButtons();
      info.textContent = "Copied " + (only ? only.length : bbState.cases.length) + " jobs. When " + BB_SC + " brings you back, tap Paste results.";
      app.scLeaving = Date.now();
      (window.__scOpen || function (u) { location.href = u; })("shortcuts://run-shortcut?name=" + encodeURIComponent(BB_SC));
    }, function () { info.textContent = "This browser didn't allow the copy. Tap Run bench shortcut again."; });
  }
  /* The shortcut's answers: blocks headed by a line like B10|chatgpt, split on @@@ lines. */
  function bbParse(t) {
    var out = {};
    /* @@@ may land at the end of the previous answer's line (Shortcuts joins text without a
       line break unless one is typed), so any @@@ followed by a line break starts a block. */
    String(t || "").replace(/\r\n?/g, "\n").split(/@@@[ \t]*\n/).forEach(function (part) {
      var m = /^\s*(B\d+)\s*\|\s*(chatgpt|cloud|ondevice)\s*\n([\s\S]*)$/i.exec(part);
      if (m) out[m[1].toUpperCase()] = m[3].trim();
    });
    return out;
  }
  function bbPaste() {
    var info = document.getElementById("bbInfo");
    if (!bbState) return;
    if (!navigator.clipboard || !navigator.clipboard.readText) { info.textContent = "Couldn't read the clipboard."; return; }
    navigator.clipboard.readText().then(function (t) { bbTake(t); }, function () { info.textContent = "Couldn't read the clipboard. Tap Paste results again."; });
  }
  function bbTake(t) {
    var info = document.getElementById("bbInfo");
    if (bbState.sentText && String(t || "").trim() === bbState.sentText.trim()) { info.textContent = "Your clipboard still has the jobs, not the answers. Run the shortcut again, then Paste results."; return; }
    var got = bbParse(t), ids = Object.keys(got);
    if (!ids.length) { info.textContent = "That didn't look like " + BB_SC + " answers (blocks that start with @@@ and a line like B10|chatgpt). Run the shortcut again, then Paste results."; return; }
    var key = gemini.key || gkey.value.trim();
    if (!key) { info.textContent = "Add your Gemini key first, so Polish can run."; return; }
    if (app.busy) { info.textContent = "Finish the build that's running first."; return; }
    var sent = bbState.sentIds, saved = app.session;
    var todo = bbState.cases.filter(function (c) { return !sent || sent.indexOf(c.id) >= 0; });
    setBusy(true, "Bench builder running...");
    var ready = gemini.plan ? Promise.resolve() : verifyKey(key), chain = ready, done = 0;
    todo.forEach(function (c) {
      chain = chain.then(function () {
        var out = cleanPrompt(got[c.id] || "");
        c.writerTag = BB_TAG[c.writer];
        if (!out) { c.prompt = ""; c.err = got[c.id] == null ? "no answer came back" : "empty answer"; return; }
        if (words(out) < SC_MIN_WORDS || scCutOff(out)) { c.prompt = ""; c.err = "looks cut off (" + words(out) + " words)"; return; }
        c.err = ""; c.prompt = out; c.repair = "none";
        info.textContent = "Polishing " + (++done) + " of " + todo.length + " (" + c.id + ")...";
        bbSession(c);
        var before = qualityCheck(out);
        if (!before.score) return;
        return askGemini(repairPrompt(out, c.raw, withMem(app.session.answers), { dropped: before.dropped, stray: before.stray, missingNums: before.missingNums, strict: before.strict }), false, writeModels(true), "low", null, 60000).then(function (r2) {
          var fixed = cleanPrompt(r2.text), after = qualityCheck(fixed);
          if (isBetter(after, before, fixed, out)) { c.prompt = fixed; c.repair = "fixed"; } else c.repair = "kept original";
        }, function () { c.repair = "failed"; });
      });
    });
    chain.then(function () {
      bbSeed();
      bbState.phase = "back"; bbState.sentIds = null; bbSave();
      bbShow();
      var ok = bbAll().filter(bbOk).length, all = bbAll().length || bbState.cases.length + (bbState.seededSpec || []).length;
      info.textContent = ok === all ? "All " + all + " ready. Tap Copy for answer key and paste it to Claude." : ok + " of " + all + " ready. Rerun failed sends only the ones that didn't come back.";
    }).catch(function (e) { info.textContent = "Couldn't finish: " + ((e && e.message) || "unknown"); })
      .then(function () { app.session = saved; setBusy(false); bbButtons(); });
  }
  /* Seeded flaws, made on the phone from a finished prompt. drop-format takes out the format and
     length part (or the great-result line if there is none); invent adds a made-up line. */
  function bbFlaw(prompt, spec) {
    var paras = String(prompt).split(/\n\s*\n/);
    if (spec.flaw === "drop-format") {
      /* Fix 11/14: writers label it many ways (Format:, **Output format**, ## Response format,
         Length:), often as a heading with bullets under it and no blank line before the next part.
         Take out every format or length part: its label line plus the bullet or indented lines
         right under it. Fall back to the great-result line when there is no such part. */
      var lines = String(prompt).split("\n"), cut = false;
      var LABEL = /^\W*(?:(?:output|response|answer|reply|preferred)\s+)?(?:format|length|structure|deliverable)s?\b(?!\s+(?:the|a|an|it|this|my|your)\b)/i;
      var UNDER = /^\s*(?:[-*\u2022]|\d+[.)])\s+|^\s{2,}\S/;
      for (var k = 0; k < lines.length; k++) {
        if (!LABEL.test(lines[k])) continue;
        var end = k + 1;
        while (end < lines.length && UNDER.test(lines[end])) end++;
        lines.splice(k, end - k); k--; cut = true;
      }
      if (cut) return lines.join("\n").replace(/\n{3,}/g, "\n\n").trim();
      var i = -1;
      paras.forEach(function (p, k) { if (i < 0 && /^\W*a great (answer|result)\b/i.test(p.trim())) i = k; });
      if (i < 0) return null;
      paras.splice(i, 1);
      return paras.join("\n\n");
    }
    if (spec.flaw === "invent" && spec.line) {
      var j = -1;
      paras.forEach(function (p, k) { if (j < 0 && /^\W*context\b/i.test(p.trim())) j = k; });
      if (j < 0) j = Math.min(1, paras.length - 1);
      paras[j] = paras[j].replace(/\s*$/, "") + " " + spec.line;
      return paras.join("\n\n");
    }
    return null;
  }
  function bbSeed() {
    bbState.seeded = (bbState.seededSpec || []).map(function (sp) {
      var src = bbState.cases.filter(function (c) { return c.id === sp.from; })[0];
      var s = { id: sp.id, from: sp.from, flaw: sp.flaw, say: sp.say, name: (src ? src.name : sp.from) + " (seeded flaw)", writer: src ? src.writer : "", writerTag: (src ? BB_TAG[src.writer] : "") + "+seeded",
        today: src ? src.today : "", raw: src ? src.raw : "", answers: src ? src.answers : [] };
      if (!bbOk(src)) { s.err = "waiting on " + sp.from; return s; }
      var p = bbFlaw(src.prompt, sp);
      if (!p) { s.err = "couldn't find the part to change in " + sp.from; return s; }
      s.prompt = p;
      return s;
    });
  }
  function bbShow() {
    var el = document.getElementById("bbOut");
    if (!bbState) { el.hidden = true; return; }
    var all = bbAll().length ? bbAll() : bbState.cases;
    var ok = all.filter(bbOk).length, total = bbState.cases.length + (bbState.seededSpec || []).length;
    var rows = all.map(function (c) {
      var state = bbOk(c) ? "✅<small>" + words(c.prompt) + " words" + (c.repair && c.repair !== "none" ? " · Polish " + esc(c.repair) : "") + "</small>" : c.err ? "⚠️<small>" + esc(c.err) + "</small>" : c.job ? "job ready" : "…";
      return "<tr><td>" + esc(c.id) + "<small>" + esc(c.name) + "</small></td><td>" + esc(c.flaw ? "seeded" : (BB_TAG[c.writer] || "").replace("shortcut-", "")) + "</td><td>" + state + "</td></tr>";
    }).join("");
    /* The table folds under the count. It stands open while any case is working or failed; once all
       are ready it closes, and from then on a re-render keeps it the way you left it. */
    var done = total > 0 && ok === total, was = el.querySelector("details");
    var open = !done || !!(was && was.hasAttribute("data-done") && was.open);
    el.innerHTML = "<details class=\"benchfold benchres\"" + (done ? " data-done" : "") + (open ? " open" : "") + "><summary><span class=\"benchsum\">" + ok + " of " + total + " ready</span> <small>Show or hide cases</small></summary><table><thead><tr><th>Case</th><th>Writer</th><th>Status</th></tr></thead><tbody>" + rows + "</tbody></table></details>";
    el.hidden = false;
  }
  function bbButtons() {
    var has = !!bbState, all = bbAll(), total = has ? bbState.cases.length + (bbState.seededSpec || []).length : 0;
    document.getElementById("bbRunSc").disabled = !has || !bbState.cases.some(function (c) { return c.job; });
    document.getElementById("bbPaste").disabled = !has || bbState.phase !== "sent";
    document.getElementById("bbCopy").disabled = !has || all.length !== total || !all.every(bbOk);
    document.getElementById("bbRetry").disabled = !has || bbState.phase === "prepped" || !bbFailed().length;
  }
  function bbCopyText() {
    var ver = typeof __APP_VERSION__ !== "undefined" ? __APP_VERSION__ : "dev";
    var lines = ["bench add", "", "BENCH BUILDER · app " + ver + " · " + new Date(bbState.at).toLocaleString("en-US") + " · " + bbAll().length + " cases",
      "Grade each prompt with the app's rubric, the writer lessons, and the grader rules (your answer key: score to the hundredth, missing labels, broke, invented, rearranged, and why). Seeded cases had a flaw put in on purpose; it's named so you can check the key catches it. Show one table, then wait for Kevin's keep before they join bench.json."];
    bbAll().forEach(function (c) {
      lines.push("", "== " + c.id + " · " + c.name + " · writer: " + c.writerTag + " ==");
      if (c.flaw) lines.push("Seeded from " + c.from + ": " + c.say);
      lines.push("Today: " + c.today, "Raw thoughts:", c.raw, "Answers: " + ((c.answers || []).map(function (a) { return a.question + " " + a.answer; }).join(" | ") || "none"));
      if (!c.flaw) lines.push("Polish: " + (c.repair || "none") + " · clean " + (c.clean || "none") + " · ledger " + (c.ledger || 0) + " items");
      lines.push("--- Prompt ---", c.prompt);
    });
    return lines.join("\n");
  }
  /* 🧪 Context bench (dev tools, v2.1.183, SPEC LOCKED 12/18, AGT-295 step 3 of 5). Rows, cuts,
     the Embedding pick and the verdict are in lib/ctxbench.js; this runs the calls on your key.
     contextbench.json has one made-up person's My context and 6 asks. Every Flash-Lite row runs
     each ask 3 times, the Flash control row once, all graded by the same Flash-Lite (the other
     lane, never the writer). Gemini Embedding fingerprints the 8 pieces and 6 asks in ONE call.
     Calls go one at a time, at least 4.5s apart per model, so a free key's 15 a minute is never
     hit. Results are kept on this phone (bench words only) after every run, so a reload or a
     lock screen picks up where it stopped; Run again redoes only errors (timeouts are data).
     Row G (v2.1.184, fold-in 12/19): every prompt the Flash-Lite grader scores also goes to Gemini
     Decision 2 (Decisions API, same key) with the 6-item rubric and one yes/no per context fact the
     ask needs. A Decision miss never fails the run: it's noted, and Run again fills it in later. */
  var CB_KEY = "stp-ctxbench", CB_PACE = window.__ctxPaceMs != null ? window.__ctxPaceMs : 4500, CB_RETRY_MS = window.__ctxRetryMs || 10000, CB_WRITE_LIMIT = 45000;
  var cbState = null, cbRunning = false, cbText = "", cbLast = {};
  try { cbState = JSON.parse(lsGet(CB_KEY) || "null"); } catch (e) { cbState = null; }
  function cbSave() { lsSet(CB_KEY, JSON.stringify(cbState)); }
  function cbPace(model) {
    var wait = Math.max(0, (cbLast[model] || 0) + CB_PACE - Date.now());
    cbLast[model] = Date.now() + wait;
    return new Promise(function (r) { setTimeout(r, wait); });
  }
  /* One call on exactly this model; a busy answer gets one more try after a short wait. A timeout is data, not retried. */
  function cbAsk(text, asJson, model, limit, retried) {
    return askGemini(text, asJson, [model], asJson ? "low" : "quick", null, limit).catch(function (e) {
      if (retried || !busyErr(e) || e.status === "timeout") throw e;
      return new Promise(function (r) { setTimeout(r, CB_RETRY_MS); }).then(function () { return cbAsk(text, asJson, model, limit, true); });
    });
  }
  function cbEmbedModel(key) {
    return callGoogle("models?pageSize=1000", key).then(function (body) {
      return embedModelOf(body.models);
    });
  }
  /* Row G: Decision 2 grades one prompt the Flash-Lite grader already scored. Adds dg, dsecs, dfacts, dthin, dconf
     (or dgErr). A key without Decision 2 (400, 403, 404) turns G off for this bench instead of failing every run. */
  function cbDecide(r, c, bg) {
    var model = cbState.meta.decision;
    if (!model || !r.prompt) return Promise.resolve(r);
    var key = gemini.key || gkey.value.trim(), t0 = 0;
    var ctl = new AbortController(), timer = setTimeout(function () { ctl.abort(); }, 30000);
    return cbPace(model).then(function () {
      t0 = Date.now();
      return callGoogle("decisions", key, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(dgRequest(r.prompt, c.raw, bg, c.facts)), signal: ctl.signal });
    }).then(function (body) {
      var g = dgGrade(body, bg ? (c.facts || []).length : 0);
      if (!g) throw new Error("Couldn't read Decision 2's answers.");
      delete r.dgErr;
      return Object.assign(r, { dg: g.grade, dsecs: Math.round((Date.now() - t0) / 100) / 10, dfacts: g.facts, dthin: g.thin, dconf: g.conf, drubric: g.rubric });
    }).catch(function (e) {
      if (e && (e.status === 400 || e.status === 403 || e.status === 404) && !/quota/i.test(e.message || "")) {
        cbState.meta.decision = ""; cbState.meta.decisionNote = "Decision 2 not on this key (" + e.status + "), G skipped";
      }
      return Object.assign(r, { dgErr: (e && e.message) || "Decision 2 failed" });
    }).then(function (x) { clearTimeout(timer); return x; });
  }
  function cbOne(j, d) {
    var row = CB_ROWS.filter(function (r) { return r.id === j.row; })[0], c = d.cases.filter(function (x) { return x.id === j.case; })[0];
    var base = { row: row.id, case: c.id, run: j.run };
    var slice = writerSlice(row, d.pieces, cbState.picks && cbState.picks[c.id]);
    var writer = row.flash ? cbState.meta.flash : cbState.meta.writer;
    if (slice === null || !writer) return Promise.resolve(Object.assign(base, { skipped: slice === null ? "no embedding" : "no Flash on this key" }));
    app.session = { raw: c.raw, known: "", today: d.today, memFacts: [], bench: true, answers: [], questions: [] };
    var text = writerText(true);
    if (slice) text += "\n\nCONTEXT THE PERSON PICKED FOR THIS REQUEST (it is NOT attached to the prompt, so the prompt has to stand on its own. Work in only the facts from it that this request needs, in plain words, where they fit. Leave out anything that doesn't matter here, never paste it in as a block, and never point to it by its title):\n" + slice;
    var t0 = 0, secs = null;
    return cbPace(writer).then(function () { t0 = Date.now(); return cbAsk(text, false, writer, CB_WRITE_LIMIT); }).then(function (w) {
      secs = Math.round((Date.now() - t0) / 100) / 10;
      var prompt = cleanPrompt(w.text), grader = cbState.meta.grader;
      var bg = row.grader === "full" ? fullBlock(d.pieces) : "";
      var g0 = 0;
      return cbPace(grader).then(function () { g0 = Date.now(); return cbAsk(gradePrompt(prompt, c.raw, [], app.lessons.grader, app.lessons.items, d.today, bg), true, grader, 30000); }).then(function (g) {
        var gr = gradeFrom(g.text, app.lessons.items);
        if (!gr) throw new Error("Couldn't read the grade.");
        var done = Object.assign(base, { grade: gr.craft, invented: gr.invented, missing: gr.missing, secs: secs, gsecs: Math.round((Date.now() - g0) / 100) / 10, chars: slice.length, writer: w.model, grader: g.model, prompt: prompt });
        return cbDecide(done, c, bg);
      });
    }).catch(function (e) {
      if (e && e.status === "timeout" && secs == null) return Object.assign(base, { timeout: true, err: "write timed out", secs: Math.round((Date.now() - t0) / 100) / 10 });
      return Object.assign(base, { err: (e && e.message) || "failed", secs: secs });
    });
  }
  /* A graded run that Decision 2 hasn't scored yet (a miss last time): Run again fills in only G. */
  function cbNeedsG(r) { return !!(r && typeof r.grade === "number" && r.prompt && typeof r.dg !== "number" && cbState.meta && cbState.meta.decision); }
  function cbShow() {
    var el = document.getElementById("cbOut");
    if (!cbState || !cbState.results || !Object.keys(cbState.results).length) { el.hidden = true; document.getElementById("cbCopy").disabled = true; return; }
    var sum = cbSummary(cbState.results, GRADE_PASS), v = cbVerdict(sum), gv = cbGraders(cbState.results);
    if (cbState.meta && cbState.meta.decisionNote) gv.why = cbState.meta.decisionNote + ". " + gv.why;
    cbText = cbReport(sum, v, Object.assign({}, cbState.meta, { decision: cbState.meta && cbState.meta.decision || (cbState.meta && cbState.meta.decisionNote ? "off" : "") }), gv, cbSpread(cbState.results, PASS_LINE), PASS_LINE);
    function f(x, n) { return x == null ? "-" : x.toFixed(n); }
    el.innerHTML = "<table><thead><tr><th>Row</th><th>Runs</th><th>Grade</th><th>Pass</th><th>Write s</th><th>Timeouts</th><th>G</th></tr></thead><tbody>" + sum.map(function (s) {
      return "<tr><td>" + esc(s.id) + "<small>" + esc(s.label) + "</small></td><td>" + s.n + "/" + s.tried + "</td><td>" + f(s.grade, 2) + "<small>invented " + s.invented + "</small></td><td>" + (s.pass == null ? "-" : Math.round(s.pass * 100) + "%") + "</td><td>" + f(s.secs, 1) + "</td><td>" + s.timeouts + (s.errors ? "<small>" + s.errors + " errors</small>" : "") + "</td><td>" + (s.dn ? f(s.dg, 2) + "<small>of 5</small>" : "-") + "</td></tr>";
    }).join("") + "</tbody></table><p class=\"benchsum\" id=\"cbVerdict\">" + esc(v.embed.why) + "</p><p class=\"benchsum\" id=\"cbGrader\">" + esc(gv.why) + "</p>" + (v.brief ? "<p class=\"hint\">Best brief size on Flash-Lite so far: " + esc(v.brief.id) + "</p>" : "");
    el.hidden = false;
    document.getElementById("cbCopy").disabled = false;
  }
  function cbRun() {
    if (cbRunning) return;
    var info = document.getElementById("cbInfo"), btn = document.getElementById("cbRun");
    var key = gkey.value.trim() || gemini.key;
    if (!key) { info.textContent = "Add your Gemini key first."; return; }
    cbRunning = true; btn.disabled = true;
    var keep = app.session, data = null, total = 0, done = 0;
    ensureModel(key).then(function () {
      return fetch("contextbench.json?t=" + Date.now(), { cache: "no-store" }).then(function (r) { if (!r.ok) throw new Error("contextbench.json didn't load"); return r.json(); });
    }).then(function (d) {
      data = d;
      var L = laneLites().length ? laneLites() : gemini.plan.intake.filter(function (m) { return /lite/.test(m); });
      if (!L.length) throw new Error("No Flash-Lite model on this key.");
      var F = gemini.plan.write.filter(function (m) { return !/lite/.test(m); });
      if (!cbState || cbState.v !== d.updated) cbState = { v: d.updated, results: {}, picks: null };
      var was = cbState.meta || {};
      cbState.meta = { writer: L[0], grader: L[1] || L[0], flash: F[0] || "", embed: was.embed || "", when: new Date().toISOString().slice(0, 16).replace("T", " "),
        decision: window.__ctxNoDecision ? "" : DG_MODEL, decisionNote: "" };   /* G: tried again on every Run, so a key that gains Decision 2 fills it in */
      if (cbState.picks) return;
      info.textContent = "Fingerprinting the context with Gemini Embedding (one call)...";
      return cbEmbedModel(key).then(function (m) {
        if (!m) { cbState.picks = {}; cbState.meta.embed = "none on this key"; return; }
        var texts = d.pieces.map(pieceText).concat(d.cases.map(function (c) { return c.raw; }));
        return cbEmbed(key, m, texts).then(function (vecs) {
          if (vecs.length !== texts.length) throw new Error("Embedding sent back " + vecs.length + " of " + texts.length);
          var pv = vecs.slice(0, d.pieces.length);
          cbState.picks = {};
          d.cases.forEach(function (c, i) { cbState.picks[c.id] = embedPick(d.pieces, pv, vecs[d.pieces.length + i], 1200); });
          cbState.meta.embed = m;
        });
      }).catch(function (e) { cbState.picks = null; cbState.meta.embed = "failed (" + ((e && e.message) || "?") + "), C2 skipped this run"; });
    }).then(function () {
      cbSave();
      var all = cbJobs(data.cases, window.__ctxRuns || CB_RUNS);
      var todo = all.filter(function (j) { var r = cbState.results[j.id]; return !r || (r.err && !r.timeout) || (r.skipped && r.skipped === "no embedding" && cbState.picks && cbState.picks[j.case]) || cbNeedsG(r); });
      total = todo.length; done = 0;
      if (!total) { info.textContent = "Every run is done. Copy results, or Start over for a fresh bench."; return; }
      info.textContent = "Running " + total + " of " + all.length + " (one at a time so your free limits stay safe). Keep this screen open; a reload picks up where it stopped.";
      var chain = Promise.resolve();
      todo.forEach(function (j) {
        chain = chain.then(function () {
          if (!cbState.picks && j.row === "C2") return;   /* Embedding failed this run: C2 waits for the next Run */
          var had = cbState.results[j.id];
          var step = had && typeof had.grade === "number" ? (cbNeedsG(had) ? cbDecide(had, data.cases.filter(function (x) { return x.id === j.case; })[0], CB_ROWS.filter(function (x) { return x.id === j.row; })[0].grader === "full" ? fullBlock(data.pieces) : "") : Promise.resolve(had)) : cbOne(j, data);
          return step.then(function (r) {
            cbState.results[j.id] = r; cbSave(); cbShow(); done++;
            info.textContent = "Ran " + done + " of " + total + " \u00b7 row " + j.row + ", " + j.case + " run " + j.run + (r.err ? " (" + r.err + ")" : "") + ". Keep this screen open.";
          });
        });
      });
      return chain.then(function () { info.textContent = "Done. " + (document.getElementById("cbVerdict") || { textContent: "" }).textContent + " Copy results for Claude."; });
    }).catch(function (e) { info.textContent = "Couldn't run the context bench: " + ((e && e.message) || "unknown"); })
      .then(function () { app.session = keep; cbRunning = false; btn.disabled = false; cbSave(); cbShow(); });
  }
  if (__DEV_OK__) {   /* context bench: left out of the live build (AGT-251) */
  document.getElementById("cbRun").addEventListener("click", cbRun);
  document.getElementById("cbCopy").addEventListener("click", function () {
    if (!cbText || !navigator.clipboard) return;
    navigator.clipboard.writeText(cbText).then(function () { document.getElementById("cbInfo").textContent = "Copied. Paste it to Claude."; }, function () {});
  });
  document.getElementById("cbReset").addEventListener("click", function () {
    if (cbRunning) return;
    cbState = null; try { localStorage.removeItem(CB_KEY); } catch (e) {}
    cbShow(); document.getElementById("cbInfo").textContent = "Cleared. Run context bench starts fresh.";
  });
  if (cbState) { try { cbShow(); } catch (e) { cbState = null; } }
  }
  if (__DEV_OK__) {   /* bench builder, bench and draft copies: left out of the live build (AGT-251) */
  document.getElementById("bbBuild").addEventListener("click", bbBuild);
  document.getElementById("bbRunSc").addEventListener("click", function () { bbRunSc(false); });
  document.getElementById("bbRetry").addEventListener("click", function () { bbRunSc(true); });
  document.getElementById("bbPaste").addEventListener("click", bbPaste);
  document.getElementById("bbCopy").addEventListener("click", function () {
    if (!bbState || !navigator.clipboard) return;
    navigator.clipboard.writeText(bbCopyText()).then(function () { document.getElementById("bbInfo").textContent = "Copied all " + bbAll().length + " cases. Paste it to Claude."; }, function () {});
  });
  /* Back from the shortcut: #benchback opens More options at the Bench builder with Paste results ready. */
  function bbReturn() {
    if (!/^#benchback/.test(location.hash || "")) return;
    try { history.replaceState(null, "", location.pathname + location.search); } catch (e) {}
    if (!bbState) return;
    if (bbState.phase !== "sent") { bbState.phase = "sent"; bbSave(); }
    bbButtons();
    setMoreTab("dev", false);   /* #114: the Bench builder lives on the 🛠️ Dev tab */
    var more = document.getElementById("moreOpts"); if (more) more.open = true;
    document.getElementById("bbInfo").textContent = BB_SC + " is back. Tap Paste results.";
    setTimeout(function () { var p = document.getElementById("bbPaste"); if (p && p.scrollIntoView) p.scrollIntoView({ behavior: "smooth", block: "center" }); }, 300);
  }
  window.addEventListener("hashchange", bbReturn);
  if (bbState && bbState.cases) { try { bbShow(); } catch (e) { bbState = null; } }
  bbButtons();
  setTimeout(bbReturn, 0);
  document.getElementById("benchCopy").addEventListener("click", function () {
    if (!benchText || !navigator.clipboard) return;
    navigator.clipboard.writeText("bench results\n\n" + benchText).then(function () { document.getElementById("benchInfo").textContent = "Copied. Paste it to Claude."; }, function () {});
  });
  document.getElementById("draftCopy").addEventListener("click", function () {
    var d = savedDraft(); if (!d || !navigator.clipboard) return;
    navigator.clipboard.writeText(location.origin + location.pathname + "#draft=" + d.b64).then(function () { document.getElementById("srcInfo").textContent = "Copied draft " + d.id + "'s link."; }, function () {});
  });
  }
}
