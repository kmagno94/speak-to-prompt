<script>
  /* Writer's block nudge: after the box sits still for a few seconds with some words in
     it, one sentence to finish is picked. Typing hides it right away, and it comes back after
     the next quiet stretch. No ✕ on purpose: a stray tap shouldn't switch off the help (Test lab, v2.1.6).
     State lives in lib/stuck.svelte.js, shared with ✨ Boost on the tool belt (Package B2) and the
     keyboard coach bar, which show it. This part only hooks the state up to the words box. */
  import { onMount } from 'svelte';
  import { stuck } from './lib/stuck.svelte.js';

  onMount(() => stuck.attach(document.getElementById('thoughts'), document.getElementById('form')));
</script>

<!-- Package B2: the nudge itself lives in ✨ Boost on the tool belt now (a ✍️ badge on Boost says one is
     waiting). This part still listens to the box, so the keyboard coach bar keeps its nudge while you type. -->
