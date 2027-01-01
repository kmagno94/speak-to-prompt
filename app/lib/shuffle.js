/* A list that closes its gap (AGT-305, Build B): animate:shuffle on a keyed list, and the cards left behind glide to their new spots
   (also when Undo puts one back). The kit's speed, and 0 with Reduce Motion or a key press. */
import { flip } from 'svelte/animate';
import { ms, SPEED, easeOut } from './motion.js';
export const shuffle = (node, rects) => flip(node, rects, { duration: ms(SPEED.reveal), easing: easeOut });
