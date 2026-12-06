/* Your note, on screen (v2.1.118, Kevin 12/6: "users aren't going to be aware of the note").
   Every build already makes a note behind the scenes: a title, summary, key ideas, to-dos, open
   questions, your answers and your cleaned-up words. It used to show only inside Copy prompt + my
   note and Save to Notes. app.js sets it here each time a prompt is ready; NoteCard.svelte shows it
   under the prompt, closed to one preview line until tapped. Memory only, never saved. */
class MyNote {
  parts = $state(null);   // { headline, summary, keyIdeas, actionItems, unknowns, answers, words, clean } or null
  run = $state(0);        // bumps on every new prompt, so the card starts closed

  set(parts) { this.parts = parts; this.run++; }
  clear() { this.parts = null; this.run++; }
}

export const myNote = new MyNote();
