<script>
  /* Nothing here yet (AGT-305): a tiny Pal, one light line, and one button that puts the first thing in. Used by an empty
     Pocket, My context with no pieces, and 🧭 Start with no recents. */
  import PalIcon from './PalIcon.svelte';
  import { glide } from './lib/motion.js';
  let { id, pose = 'pal-peek', line, button, onpick } = $props();
</script>

<div class="emptypal" {id} in:glide={{ soft: true }}>
  <PalIcon name={pose} size={52} />
  <p>{line}</p>
  <button type="button" id="{id}Go" onclick={onpick}>{button}</button>
</div>

<style>
  .emptypal { display: grid; grid-template-columns: auto minmax(0, 1fr); align-items: center; gap: 4px 12px; padding: 12px; border-radius: 16px; border: 1.5px dashed var(--line); min-width: 0; }
  .emptypal :global(.palicon) { grid-row: span 2; }
  p { margin: 0; font-size: 15px; font-weight: 600; line-height: 1.35; color: var(--ink); }
  button { justify-self: start; min-height: var(--tap); padding: 6px 16px; border-radius: 999px; border: 1px solid transparent; background: var(--accent-soft); color: var(--accent); font-size: 15px; font-weight: 700; text-align: left; }
  :global(html.simple) p { font-size: 20px; }
  :global(html.simple) button { min-height: 64px; font-size: 20px; }
</style>
