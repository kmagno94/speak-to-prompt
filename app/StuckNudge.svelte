<script>
  /* Writer's block nudge: after the box sits still for a few seconds with some words in
     it, one sentence to finish shows up. Tap it to start that line, 🎲 for another.
     Typing hides it right away, and it comes back after the next quiet stretch. No ✕ on
     purpose: a stray tap shouldn't switch off the help (Test lab, v2.1.6).
     State lives in lib/stuck.svelte.js, shared with the keyboard coach bar, which shows it
     instead while you type (this spot is under the keyboard then). */
  import { onMount } from 'svelte';
  import { slide } from 'svelte/transition';
  import { stuck } from './lib/stuck.svelte.js';
  import { kb } from './lib/keyboard.svelte.js';
  import { ms } from './lib/motion.js';

  onMount(() => stuck.attach(document.getElementById('thoughts'), document.getElementById('form')));
</script>

<!-- Package B2: the nudge itself lives in ✨ Boost on the tool belt now (a ✍️ badge on Boost says one is
     waiting). This part still listens to the box, so the keyboard coach bar keeps its nudge while you type. -->
