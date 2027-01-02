<script>
  /* 💾 Save points under a finished prompt (AGT-125, SPEC LOCKED 01/02), on their own line below the Pocket row:
     - built with none on: a quiet Make a save point, then the Saved card once it's made.
     - built with one on: what this prompt changed in it, with See it and Undo, and the Send the whole save point too tick
       (on by default, the choice is remembered). app.js sets points.card; one prompt updates it once, whatever you rework. */
  import { points } from './lib/savepoints.svelte.js';
  import { ui } from './lib/ui.svelte.js';
  import SaveIcon from './SaveIcon.svelte';

  const c = $derived(points.card);
  const p = $derived(c?.id ? points.list.find((x) => x.id === c.id) : null);
  const making = $derived(c?.state === 'making');
  const SAY = {
    updating: ['', 'Checking what changed...'],
    same: ['', 'Nothing new to add this time.'],
    undone: ['', 'Undone. It is back how it was.'],
    edited: ['', 'You changed it meanwhile, so Pal left it alone.'],
    full: [' is full', 'Trim it, then it can grow again. Nothing changed.'],
    failed: ['', "Couldn't update it this time. Nothing changed."]
  };
  const say = $derived(c ? SAY[c.state] : null);
</script>

{#if ui.ready && (points.canMake || p)}
  {#if p && c.state === 'made'}
    <div class="card" id="pointCard" data-state="made" role="status">
      <div class="top"><SaveIcon id={p.icon} size={62} /><div><p class="big">{p.title}</p>{#if points.lost}<p class="warn">Your browser wouldn't save it, so it's gone when you close this tab</p>{:else}<p class="ok">✓ Saved in this browser only</p>{/if}<p class="sub">{c.cut ? 'Long note, so only the start fit. Tap Edit to change it.' : 'It grows each time you use it'}</p></div></div>
      <div class="acts"><button type="button" id="pointEdit" onclick={() => points.show(p.id, 'edit')}>Edit</button><button type="button" id="pointIcon" onclick={() => points.show(p.id, 'icon')}>Change icon</button><button type="button" id="pointUndo" onclick={() => points.undoCard()}>Undo</button></div>
    </div>
  {:else if p && c}
    <div class="card" id="pointCard" data-state={c.state} role="status">
      <div class="top"><SaveIcon id={p.icon} size={50} /><div>{#if c.state === 'updated'}<p class="mid">{p.title}, updated</p><p class="ok">{c.n ? '+' + c.n + ' ' : ''}{c.note}</p>{:else}<p class="mid">{p.title}{say[0]}</p><p class="sub" class:warn={c.state === 'full'}>{say[1]}</p>{/if}</div></div>
      <div class="acts">
        {#if c.state === 'full'}<button type="button" id="pointTrim" onclick={() => points.show(p.id, 'edit')}>Trim it</button>
        {:else if c.state !== 'updating'}<button type="button" id="pointSee" onclick={() => { points.show(p.id); points.whole = true; }}>See it</button>{/if}
        {#if c.state === 'updated' && p.before}<button type="button" id="pointUndo" onclick={() => points.undoCard()}>Undo</button>{/if}
        {#if c.state === 'failed'}<button type="button" id="pointRetry" onclick={() => points.redo()}>Try again</button>{/if}
      </div>
    </div>
  {:else if points.canMake}
    <button type="button" class="make" id="pointMake" disabled={making} onclick={() => points.make()}><SaveIcon size={46} /><span><b>{making ? 'Making your save point...' : 'Make a save point'}</b><small>{c?.state === 'failed' ? "That didn't work. Tap to try again." : 'Coming back later? Pick it up here.'}</small></span></button>
  {/if}
  {#if points.sending}
    <label class="send" id="pointSendRow">
      <input type="checkbox" id="pointSend" checked={points.send} onchange={(e) => points.setSend(e.currentTarget.checked)}>
      <span><b>Send the whole save point too</b><small>A new chat gets the full story under your prompt.</small></span>
    </label>
  {/if}
{/if}

<style>
  p { margin: 0; overflow-wrap: anywhere; }
  .card { margin: 10px 0 4px; padding: 12px 14px; border-radius: 20px; background: var(--card); border: 2px solid var(--ink); color: var(--ink); }
  .top { display: flex; align-items: center; gap: 12px; }
  .top > div { flex: 1; min-width: 0; line-height: 1.3; }
  .big, .mid { font-family: var(--display); font-weight: 600; line-height: 1.2; }
  .big { font-size: 21px; } .mid { font-size: 19px; }
  .ok { font-size: 15px; font-weight: 700; color: var(--ok); }
  .sub, small { font-size: 14px; font-weight: 600; color: var(--muted); }
  .warn { font-size: 14px; font-weight: 700; color: var(--warn); }
  .acts { display: flex; flex-wrap: wrap; gap: 0 18px; margin-top: 2px; }
  .acts button { min-height: 44px; padding: 0; border: 0; background: transparent; color: var(--ink); font-size: 15px; font-weight: 800; text-decoration: underline; }
  .make { width: 100%; display: flex; align-items: center; gap: 12px; min-height: 68px; margin: 10px 0 4px; padding: 10px 14px; border-radius: 18px; background: var(--card); border: 2px solid var(--card-edge); color: var(--ink); text-align: left; }
  .make b { font-size: 17px; font-weight: 800; }
  .make:disabled { opacity: 0.75; }
  small { display: block; line-height: 1.3; }
  .send { display: flex; align-items: center; gap: 12px; min-height: 44px; margin: 6px 0 0; padding: 4px 2px; font-family: var(--body); font-weight: 500; font-size: 15px; line-height: 1.3; color: var(--ink); cursor: pointer; }
  .send input { width: 22px; height: 22px; flex: none; margin: 0; accent-color: var(--coral-shadow); }
  .send b { font-weight: 800; }
  button:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; }
</style>
