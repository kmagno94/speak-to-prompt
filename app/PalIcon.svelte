<script>
  /* One Crumple Pal pose from the sprite (see lib/sprite.js). Decorative: the words around it carry the meaning. */
  import { viewBox } from './lib/sprite.js';
  let { name = 'pal-idle', size = 48, cls = '' } = $props();
</script>

<svg class="palicon {cls}" viewBox={viewBox(name)} width={size} height={size} aria-hidden="true" focusable="false"><use href={'#' + name} /></svg>

<style>
  .palicon { display: block; flex: none; overflow: visible; }
</style>
