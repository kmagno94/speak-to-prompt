<script>
  /* 💓 Pal's Pulse (AGT-252, 12/15). Staging build only, opened from #pulse. Shows the LIVE site's
     anonymous counts (visits, prompts built, copies) and its health, from the Worker's GET /stats.
     The pass is the run log pass (stp-run-pass, the same one dev tools use): asked once, kept on
     this phone. Trophies already cheered are kept here too (stp-pulse-seen), numbers only.
     Nothing on this page is sent anywhere but the Worker. Maths in lib/pulse.js. */
  import { onMount, tick } from 'svelte';
  import PalIcon from './PalIcon.svelte';
  import { relayPost, RELAY } from './lib/report.svelte.js';
  import { MOODS, eastern, mood, todayVsWeek, streak, trophies, newTrophies, sum, copyRate, regulars, pathRows, keyWall, whereGoes, toolUse, dropOff, newVisits, country, siteName, ago } from './lib/pulse.js';

  let open = $state(false);
  let pass = $state('');
  let typed = $state('');
  let data = $state(null);
  let phase = $state('idle');   // idle | loading | ok | needpass | wrongpass | nokey | notyet | busy | down
  let range = $state('d7');
  let span = $state('d30');
  let confetti = $state([]);
  let showTable = $state(false);
  let now = $state(Date.now());
  let panel = $state();

  const readPass = () => { try { return localStorage.getItem('stp-run-pass') || ''; } catch (e) { return ''; } };
  const days = $derived(data ? data.days : []);
  const last30 = $derived(days.slice(-30));
  const mo = $derived(MOODS[mood(days)]);
  const visits = $derived(todayVsWeek(days, 'visit'));
  const builds = $derived(todayVsWeek(days, 'built'));
  const st = $derived(streak(days));
  const built90 = $derived(sum(days, 'built'));
  const seenList = $state(readSeen());
  const shelf = $derived(trophies(Math.max(built90, ...seenList, 0)));
  const rate = $derived(copyRate(sum(days, 'built', 30), sum(days, 'copied', 30)));
  const regs = $derived(regulars(data && data.buckets));
  const paths = $derived(pathRows(data && data.paths && data.paths[span]));
  const how = $derived(data && data.how && data.how[span]);   /* Pulse round 2; the 30 or 90 days pick is shared with Paths */
  const use = $derived(data && data.use && data.use[span]);   /* Pulse round 2; the 30 or 90 days pick is shared with Paths */
  const peakV = $derived(Math.max(1, ...last30.map((d) => d.visit)));
  const peakB = $derived(Math.max(1, ...last30.map((d) => d.built)));
  const sites = $derived(data ? data.sites[range] : []);
  const lands = $derived(data ? data.countries[range] : []);
  const health = $derived(data && data.health);

  function readSeen() { try { const v = JSON.parse(localStorage.getItem('stp-pulse-seen') || '[]'); return Array.isArray(v) ? v.filter((n) => typeof n === 'number') : []; } catch (e) { return []; } }

  function sync() {
    const want = location.hash === '#pulse';
    if (want && !open) { open = true; pass = readPass(); load(); tick().then(() => panel?.focus()); }
    else if (!want && open) open = false;
  }
  onMount(() => {
    sync();
    window.addEventListener('hashchange', sync);
    const t = setInterval(() => (now = Date.now()), 30000);
    return () => { window.removeEventListener('hashchange', sync); clearInterval(t); };
  });

  async function load() {
    if (!pass) { phase = 'needpass'; return; }
    if (!RELAY) { phase = 'down'; return; }
    phase = 'loading';
    try {
      const r = await relayPost('/stats', { method: 'GET', headers: { Authorization: 'Bearer ' + pass }, cache: 'no-store' });
      if (r.status === 403) { phase = 'wrongpass'; return; }
      if (r.status === 404 || r.status === 405) { phase = 'notyet'; return; }
      if (r.status === 429) { phase = 'busy'; return; }
      const j = await r.json().catch(() => null);
      if (r.status === 503 && j && j.error === 'nokey') { phase = 'nokey'; return; }
      if (!r.ok || !j || !Array.isArray(j.days)) { phase = 'down'; return; }
      data = j; phase = 'ok'; now = Date.now();
      cheer();
    } catch (e) { phase = await whyDown(); }
  }

  /* The asking request carries the pass in a header, so the browser checks with the Worker first. A Worker
     from before Pal's Pulse says no to that check, which looks like no answer at all. A plain GET with no
     header skips the check: the old Worker answers 405 (no /stats yet), the new one 403 (no pass). */
  async function whyDown() {
    try {
      const r = await relayPost('/stats', { method: 'GET', cache: 'no-store' });
      return r.status === 404 || r.status === 405 ? 'notyet' : 'down';
    } catch (e) { return 'down'; }
  }

  /* 🏆 A milestone this phone hasn't seen yet: confetti once, then it sits on the shelf. */
  function cheer() {
    const fresh = newTrophies(built90, seenList);
    if (!fresh.length) return;
    seenList.push(...fresh);
    try { localStorage.setItem('stp-pulse-seen', JSON.stringify(seenList)); } catch (e) {}
    const reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) return;
    confetti = Array.from({ length: 28 }, (_, i) => ({ i, x: Math.round(Math.random() * 100), d: (Math.random() * 0.6).toFixed(2), e: ['🎉', '✨', '🏆', '🎊'][i % 4] }));
    setTimeout(() => (confetti = []), 2600);
  }

  function savePass() {
    const v = typed.trim();
    if (!v) return;
    pass = v; typed = '';
    try { localStorage.setItem('stp-run-pass', v); } catch (e) {}
    load();
  }
  function forget() { pass = ''; data = null; try { localStorage.removeItem('stp-run-pass'); } catch (e) {} phase = 'needpass'; }
  function close() { open = false; history.replaceState(null, '', location.pathname + location.search); }
  function onKey(e) { if (e.key === 'Escape' && open) close(); }
  const fmt = (n) => Number(n || 0).toLocaleString('en-US');
  const short = (d) => { const [, m, day] = d.split('-'); return Number(m) + '/' + Number(day); };
  const delta = (a, b) => (a === b ? 'same as yesterday' : a > b ? '▲ ' + (a - b) + ' vs yesterday' : '▼ ' + (b - a) + ' vs yesterday');
  const NAMES = { live: 'Live site', staging: 'Staging', worker: 'Worker' };
</script>

<svelte:window onkeydown={onKey} />

{#snippet spanPick(id, name)}
  <div class="seg2" role="group" aria-label="{name} time range">
    <button type="button" id="pulse{id}30" aria-pressed={span === 'd30'} onclick={() => (span = 'd30')}>30 days</button>
    <button type="button" id="pulse{id}90" aria-pressed={span === 'd90'} onclick={() => (span = 'd90')}>90 days</button>
  </div>
{/snippet}
{#snippet tally(id, short, title, head, t, note, src, unit)}
  <section class="card" {id}>
    <div class="row"><p class="lbl">{title}</p>{#if src}{@render spanPick(short, title)}{/if}</div>
    {#if src}
      <table class="paths"><thead><tr><th>{head}</th><th>{unit}</th><th>Share</th></tr></thead>
        {#each t.rows as r (r.key)}<tbody><tr data-row={r.key}><td><b>{r.label}</b></td><td>{fmt(r.n)}</td><td>{r.pct === null ? '–' : r.pct + '%'}</td></tr></tbody>{/each}</table>
      <p class="say">{t.say}</p>
      <p class="hint">{note}</p>
    {:else}<p class="hint nohow">{src === null ? "Couldn't load these right now." : 'These counts start with the next promote.'}</p>{/if}
  </section>
{/snippet}

{#if open}
  <div class="pulse" id="pulse" role="dialog" aria-modal="true" aria-labelledby="pulseTitle" tabindex="-1" bind:this={panel}>
    <div class="head">
      <div>
        <h2 id="pulseTitle"><PalIcon name="pal-idle" size={30} cls="pulsepal" /> Pal's Pulse</h2>
        <p class="sub" id="pulseSub">The live site, counted anonymously. Staging never counts.{#if data}{" "}Updated {ago(data.at, now)}.{/if}</p>
      </div>
      <button type="button" class="x" id="pulseClose" onclick={close} aria-label="Close Pal's Pulse">✕</button>
    </div>

    {#if phase === 'needpass' || phase === 'wrongpass'}
      <form class="card" id="pulsePassForm" onsubmit={(e) => { e.preventDefault(); savePass(); }}>
        <label for="pulsePass" class="lbl">Run log pass</label>
        <p class="hint" id="pulsePassSay">{phase === 'wrongpass' ? 'That pass did not work. Type the current one.' : 'Type it once; this phone keeps it (same pass as Run log and the Ideas mailbox).'}</p>
        <input id="pulsePass" type="password" autocomplete="off" bind:value={typed} />
        <button type="submit" class="primary" id="pulsePassGo">Open Pal's Pulse</button>
      </form>
    {:else if phase === 'loading' && !data}
      <p class="hint" role="status" id="pulseLoading">Taking Pal's pulse…</p>
    {:else if phase === 'nokey'}
      <p class="card warn" id="pulseNoKey" role="alert">The Worker has no stats key yet. Set it once from the worker folder: <code>npx wrangler secret put CF_STATS_TOKEN</code> and paste your "jumblepal analytics read" token there (never in a chat).</p>
    {:else if phase === 'notyet'}
      <p class="card warn" id="pulseNotYet" role="alert">The live Worker doesn't have /stats yet. It goes live with the next promote.</p>
    {:else if phase === 'busy'}
      <p class="card warn" id="pulseBusy" role="alert">Too many tries. Give it a few minutes.</p>
    {:else if phase === 'down' && !data}
      <p class="card warn" id="pulseDown" role="alert">Couldn't reach the stats right now. <button type="button" class="linkish" onclick={load}>Try again</button></p>
    {/if}

    {#if data}
      <section class="mood {mood(days)}" id="pulseMood" aria-live="polite">
        <span class="face" aria-hidden="true">{mo.face}</span>
        <div><p class="big" id="pulseMoodSay">{mo.say}</p>
          <p class="hint">{fmt(visits.today)} visit{visits.today === 1 ? '' : 's'} today · 7-day average {visits.avg7.toFixed(1)}</p></div>
      </section>

      <section class="tiles" aria-label="Today">
        <div class="tile" id="pulseVisits"><span class="num">{fmt(visits.today)}</span><span class="what">visits today</span><span class="hint">{delta(visits.today, visits.yesterday)}</span></div>
        <div class="tile" id="pulseBuilt"><span class="num">{fmt(builds.today)}</span><span class="what">prompts built today</span><span class="hint">{delta(builds.today, builds.yesterday)}</span></div>
        <div class="tile" id="pulseRate"><span class="num">{rate === null ? '–' : rate + '%'}</span><span class="what">copy rate</span><span class="hint">built to copied, 30 days</span></div>
        <div class="tile" id="pulseStreak"><span class="num">🔥 {st.now}</span><span class="what">day streak</span><span class="hint">best {st.best} · a prompt built each day</span></div>
      </section>

      <section class="card" id="pulseChart">
        <p class="lbl">Last 30 days</p>
        {#each [['visit', 'Visits', peakV], ['built', 'Prompts built', peakB]] as [key, label, peak] (key)}
          <div class="chart" data-chart={key}>
            <p class="ctitle">{label} <span class="hint">· {fmt(sum(last30, key))} in 30 days, peak {fmt(peak === 1 && !sum(last30, key) ? 0 : peak)}</span></p>
            <div class="bars" role="img" aria-label="{label} per day, last 30 days">
              {#each last30 as d (d.d)}
                <span class="bar" title="{short(d.d)}: {d[key]} {label.toLowerCase()}" style="height: {d[key] ? Math.max(6, Math.round((100 * d[key]) / peak)) : 0}%"></span>
              {/each}
            </div>
            <div class="axis"><span>{last30.length ? short(last30[0].d) : ''}</span><span>today</span></div>
          </div>
        {/each}
        <p class="hint" id="pulseFresh">{data.fresh ? '🌱 ' + newVisits(data.fresh) + ' Visits from before this was counted say week 1, so it reads low at first.' : data.fresh === null ? "Couldn't load new visits right now." : 'New visits start counting with the next promote.'}</p>
        <button type="button" class="linkish" id="pulseTableBtn" aria-expanded={showTable} onclick={() => (showTable = !showTable)}>{showTable ? 'Hide' : 'Show'} the numbers</button>
        {#if showTable}
          <table id="pulseTable"><thead><tr><th>Day (UTC, {eastern(now)})</th><th>Visits</th><th>Built</th><th>Copied</th></tr></thead>
            <tbody>{#each [...last30].reverse() as d (d.d)}<tr><td>{short(d.d)}</td><td>{d.visit}</td><td>{d.built}</td><td>{d.copied}</td></tr>{/each}</tbody></table>
        {/if}
      </section>

      <section class="card" id="pulsePaths">
        <div class="row"><p class="lbl">🧭 Paths</p>
          {#if data.paths}{@render spanPick('P', 'Paths')}{/if}</div>
        {#if data.paths}
          <table class="paths"><thead><tr><th>Path</th><th>Started</th><th>Built</th><th>Copied</th></tr></thead>
            {#each paths as p (p.key)}<tbody data-path={p.key}>
              <tr><td><b>{p.label}</b></td><td>{fmt(p.start)}</td><td>{fmt(p.built)}{#if p.done !== null}<small>{p.done}%</small>{/if}</td><td>{fmt(p.copied)}{#if p.copy !== null}<small>{p.copy}%</small>{/if}</td></tr>
              <tr><td colspan="4" class="hint">{p.say}</td></tr>
            </tbody>{/each}</table>
          <p class="hint">Built is out of started, copied is out of built. Regular opens for anyone who hasn't picked a path, so compare the percents. A Guide me search that ends in a store or Maps counts as started, not built.</p>
        {:else}<p class="hint" id="pulseNoPaths">{data.paths === null ? "Couldn't load the paths right now." : 'Path counts start with the next promote.'}</p>{/if}
      </section>

      {@render tally('pulseKey', 'K', '🔑 Key wall', 'What wrote it', keyWall(how && how.kinds), 'Each prompt counts once. If Gemini fails and Try again works, it still counts as failed.', data.how, 'Prompts')}
      {@render tally('pulseGoes', 'G', '📤 Where prompts go', 'First tap', whereGoes(how && how.goes), 'Only the first tap counts, so Copy and then Open ChatGPT counts as Copy.', data.how, 'Prompts')}
      {@render tally('pulseTools', 'T', '🧰 Tools', 'Tapped', toolUse(use && use.tools), 'Each tool counts once per visit, however many times it gets tapped. Share is out of all of these.', data.use, 'Visits')}
      {@render tally('pulseDrop', 'L', '🚪 Guide me drop-off', 'Last screen', dropOff(use && use.screens), 'Where people were when they left with no prompt yet, once per visit. Switching apps partway counts as leaving, even if they come back.', data.use, 'Visits')}

      <section class="card" id="pulseRegulars">
        <p class="lbl">Regulars meter <span class="hint">· builds by how long people have used it, 30 days</span></p>
        {#if regs.all}
          <div class="meter" role="img" aria-label={regs.parts.map((p) => p.label + ' ' + p.pct + '%').join(', ')}>
            {#each regs.parts as p (p.key)}{#if p.pct}<span class="seg {p.key === 'w1' ? 's1' : p.key === 'w2-4' ? 's2' : 's3'}" style="width: {p.pct}%"></span>{/if}{/each}
          </div>
          <ul class="legend">{#each regs.parts as p (p.key)}<li><span class="dot {p.key === 'w1' ? 's1' : p.key === 'w2-4' ? 's2' : 's3'}" aria-hidden="true"></span>{p.label}: {p.pct}% ({fmt(p.n)})</li>{/each}</ul>
        {:else}<p class="hint">No builds in the last 30 days yet.</p>{/if}
      </section>

      <section class="card" id="pulseWhere">
        <div class="row"><p class="lbl">🌍 Where they came from</p>
          <div class="seg2" role="group" aria-label="Time range">
            <button type="button" id="pulseD7" aria-pressed={range === 'd7'} onclick={() => (range = 'd7')}>7 days</button>
            <button type="button" id="pulseD30" aria-pressed={range === 'd30'} onclick={() => (range = 'd30')}>30 days</button>
          </div></div>
        <div class="two">
          <div><p class="ctitle">Sites</p>
            {#if sites.length}<ol id="pulseSites">{#each sites as [r, n] (r)}<li><span>{siteName(r)}</span><b>{fmt(n)}</b></li>{/each}</ol>{:else}<p class="hint">No visits yet.</p>{/if}</div>
          <div><p class="ctitle">Countries</p>
            {#if lands.length}<ol id="pulseCountries">{#each lands as [c, n] (c)}{@const k = country(c)}<li><span>{k.flag} {k.name}</span><b>{fmt(n)}</b></li>{/each}</ol>{:else}<p class="hint">No visits yet.</p>{/if}</div>
        </div>
      </section>

      <section class="card" id="pulseTrophies">
        <p class="lbl">🏆 Trophy shelf <span class="hint">· prompts built</span></p>
        <ul class="shelf">{#each shelf as t (t.n)}<li class:got={t.got} data-trophy={t.n}><span aria-hidden="true">{t.got ? '🏆' : '🔒'}</span>{fmt(t.n)}<span class="sr">{t.got ? ' reached' : ' not yet'}</span></li>{/each}</ul>
      </section>

      {#if health}
        <section class="card" id="pulseHealth">
          <p class="lbl">🩺 Health <span class="hint">· checked every 15 min{health.last ? ', last ' + ago(health.last, now) : ''}{health.ver ? ' · live is v' + health.ver : ''}</span></p>
          {#if health.late}<p class="warn" id="pulseLate" role="alert">⚠️ No health check in the last 40 minutes. {health.last ? 'The 15-minute check may have stopped.' : 'Checks start after the next promote.'}</p>{/if}
          {#each ['live', 'staging', 'worker'] as k (k)}
            {@const t = health.targets[k]}
            <div class="hrow" data-health={k}>
              <span class="hname">{t.up === null ? '⚪' : t.up ? '🟢' : '🔴'} {NAMES[k]} <span class="hint">{t.up === null ? 'no checks yet' : t.up ? 'up' : 'down'}{t.up && t.ms && k !== 'worker' ? ' · ' + t.ms + ' ms' : ''}</span></span>
              <span class="hint">24h {t.up24 === null ? '–' : t.up24 + '%'} · 7d {t.up7 === null ? '–' : t.up7 + '%'}</span>
              {#if t.strip.length}<span class="strip" aria-hidden="true">{#each t.strip as ok, i (i)}<i class:bad={!ok}></i>{/each}</span>{/if}
            </div>
          {/each}
          {#if health.sql && health.sql !== 'ok'}<p class="hint" id="pulseSqlNote">Stats key check: {health.sql === 'nokey' ? 'not set yet' : 'failing'}.</p>{/if}
        </section>
      {/if}
      <p class="foot"><button type="button" class="linkish" id="pulseRefresh" onclick={load} disabled={phase === 'loading'}>{phase === 'loading' ? 'Refreshing…' : '↻ Refresh'}</button> · <button type="button" class="linkish" id="pulseForget" onclick={forget}>Forget the pass on this phone</button></p>
      <p class="hint" id="pulseNote">Counts are labels only: started, built, copied, visit, the path, what wrote the prompt, the button it left by, the tools tapped, the last Guide me screen, a return bucket, the site that sent them and their country. Never words, never an IP, never an ID. Days are UTC ({eastern(now)}), so "today" starts at {eastern(now).split(' to ')[0]} the evening before. Kevin's own live visits count too.</p>
    {/if}
    {#each confetti as c (c.i)}<span class="confetti" aria-hidden="true" style="left: {c.x}%; animation-delay: {c.d}s">{c.e}</span>{/each}
  </div>
{/if}

<style>
  .pulse {
    position: fixed; inset: 0; z-index: 60; overflow-y: auto; overscroll-behavior: contain; background: var(--bg); color: var(--ink);
    padding: calc(env(safe-area-inset-top, 0px) + 16px) 16px calc(env(safe-area-inset-bottom, 0px) + 32px);
    display: grid; gap: 14px; align-content: start; max-width: 720px; margin: 0 auto;
  }
  .pulse:focus { outline: none; }
  .head { display: flex; justify-content: space-between; gap: 12px; align-items: flex-start; }
  h2 { margin: 0; font-family: var(--display); font-size: 28px; display: flex; align-items: center; gap: 8px; }
  .sub { margin: 2px 0 0; color: var(--muted); font-size: 14px; }
  .x { flex: none; width: 44px; height: 44px; min-height: 44px; padding: 0; border-radius: 50%; }
  .lbl { margin: 0; font-size: 13px; font-weight: 700; letter-spacing: 0.05em; text-transform: uppercase; color: var(--muted); }
  .lbl .hint { text-transform: none; letter-spacing: 0; font-weight: 400; }
  .hint { color: var(--muted); font-size: 13px; }
  .card { display: grid; gap: 10px; padding: 14px; border-radius: 16px; border: 1px solid var(--line); background: var(--surface); margin: 0; }
  .warn { border-color: var(--danger); color: var(--ink); }
  p.warn { margin: 0; }
  input { min-height: var(--tap, 44px); font-size: 17px; }
  .mood { display: flex; gap: 14px; align-items: center; padding: 16px; border-radius: 20px; background: var(--accent-soft); border: 1.5px solid var(--accent); }
  .mood .face { font-size: 52px; line-height: 1; }
  .mood.party .face { animation: bounce 0.9s ease-in-out infinite; }
  .mood.asleep { background: var(--surface); border-color: var(--line); }
  .big { margin: 0; font-weight: 800; font-size: 19px; }
  .mood .hint { margin: 2px 0 0; }
  .tiles { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
  .tile { display: grid; gap: 2px; padding: 14px; border-radius: 16px; background: var(--surface); border: 1px solid var(--line); }
  .num { font-family: var(--display); font-size: 32px; font-weight: 700; font-variant-numeric: tabular-nums; }
  .what { font-weight: 700; }
  .ctitle { margin: 0; font-weight: 700; }
  .chart { display: grid; gap: 4px; }
  .bars { display: flex; align-items: flex-end; gap: 2px; height: 84px; border-bottom: 1px solid var(--line); }
  .bar { flex: 1; min-width: 0; background: var(--accent); border-radius: 4px 4px 0 0; }
  .axis { display: flex; justify-content: space-between; font-size: 12px; color: var(--muted); }
  table { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums; font-size: 14px; }
  th, td { text-align: right; padding: 4px 6px; border-bottom: 1px solid var(--line); }
  th:first-child, td:first-child { text-align: left; }
  .paths tr:first-child td { border-bottom: 0; padding-top: 8px; }
  .say { margin: 0; font-size: 14px; }
  .paths small { display: block; color: var(--muted); }
  .paths td.hint { padding-top: 0; padding-bottom: 8px; }
  .meter { display: flex; gap: 2px; height: 18px; border-radius: 9px; overflow: hidden; }
  .seg { display: block; }
  .s1 { background: var(--accent); }
  .s2 { background: color-mix(in srgb, var(--accent) 60%, var(--ink)); }
  .s3 { background: var(--ok); }
  .legend { list-style: none; margin: 0; padding: 0; display: grid; gap: 4px; font-size: 14px; }
  .dot { display: inline-block; width: 10px; height: 10px; border-radius: 50%; margin-right: 6px; }
  .row { display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; }
  .seg2 { display: inline-flex; gap: 4px; }
  .seg2 button { min-height: 40px; padding: 6px 12px; border-radius: 999px; }
  .seg2 button[aria-pressed='true'] { background: var(--accent); color: var(--accent-ink); border-color: var(--accent); }
  .two { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 14px; }
  ol { margin: 6px 0 0; padding: 0; list-style: none; display: grid; gap: 4px; }
  ol li { display: flex; justify-content: space-between; gap: 8px; padding: 4px 0; border-bottom: 1px dashed var(--line); overflow-wrap: anywhere; }
  .shelf { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 8px; }
  .shelf li { display: grid; justify-items: center; gap: 2px; min-width: 64px; padding: 8px 10px; border-radius: 14px; border: 1px solid var(--line); opacity: 0.55; font-weight: 700; }
  .shelf li span:first-child { font-size: 26px; }
  .shelf li.got { opacity: 1; border-color: var(--accent); background: var(--accent-soft); }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
  .hrow { display: grid; gap: 4px; padding: 6px 0; border-bottom: 1px dashed var(--line); }
  .hname { font-weight: 700; }
  .strip { display: flex; gap: 1px; height: 12px; }
  .strip i { flex: 1; background: var(--ok); border-radius: 2px; }
  .strip i.bad { background: var(--danger); }
  .foot { margin: 0; }
  .confetti { position: fixed; top: -40px; font-size: 26px; pointer-events: none; z-index: 61; animation: fall 2.2s ease-in forwards; }
  @keyframes fall { to { transform: translateY(110vh) rotate(540deg); opacity: 0.6; } }
  @keyframes bounce { 50% { transform: translateY(-6px) rotate(-6deg); } }
  @media (prefers-reduced-motion: reduce) { .mood.party .face, .confetti { animation: none; } }
</style>
