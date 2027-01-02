/* 💾 Let it go and Delete (AGT-125): the same one Undo toast as everything else. */
import { points } from './savepoints.svelte.js';
import { undo } from './undo.svelte.js';
import { trail } from './trail.js';
export function letGo(id, tossed = false) {
  const gone = points.remove(id);
  if (!gone) return;
  if (!tossed) trail.used('sp-gone');
  const t = gone.point.title, name = t.length > 20 ? t.slice(0, 19).trim() + '…' : t;
  undo.offer({ kind: 'point', text: tossed ? `Tossed “${name}”. Pal has it.` : `Let “${name}” go. Oops?`, undo: () => points.restore(gone) });
}
