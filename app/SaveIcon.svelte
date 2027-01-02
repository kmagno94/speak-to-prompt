<script module>
  let art = null;   /* one fetch for the whole page; a miss tries again the next time one shows */
  const load = () => (art = art || import('./lib/spart.js').then((m) => m.putArt()).catch(() => { art = null; }));
</script>
<script>
  /* One save point icon (AGT-125). Its room is held from the start, so nothing moves when the art lands. */
  import { onMount } from 'svelte';
  let { id = 'save', size = 36 } = $props();
  onMount(load);
</script>

<svg class="spi" width={size} height={size} data-icon={id} aria-hidden="true" focusable="false"><use href={'#sp-' + id} /></svg>

<style>.spi { flex: none; display: block; }</style>
