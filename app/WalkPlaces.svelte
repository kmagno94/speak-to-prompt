<script>
  /* 🗺️ Guide me's page of places (AGT-303, v2.1.239): the one Quick Find and Car mode use, with the questions one tap away. */
  import PlaceList from './PlaceList.svelte';
  import { walk } from './lib/walk.svelte.js';
  import { PLACES } from './lib/finds.js';
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div class="spots" id="walkPlaces" onclick={(e) => { if (e.target.closest('a')) walk.opened(); }}>
  <PlaceList kind={PLACES[walk.find]} id="wp" ask={false} />
  <button type="button" class="big" id="walkAsk" onclick={() => walk.narrow()}><span aria-hidden="true">👆</span> Ask me instead</button>
</div>

<style>
  .spots { --place-tap: 64px; display: grid; grid-template-columns: minmax(0, 1fr); gap: 14px; min-width: 0; }
  .big { width: 100%; min-height: 68px; padding: 10px 20px; border-radius: 34px; border: 2.5px solid var(--ink); background: var(--card); color: var(--ink); font-family: var(--font-head); font-size: 20px; font-weight: 600; line-height: 1.2; }
</style>
