/* ✨ Write cards about this (AGT-159 slice 3): the switch in Cards, shown only with a key. On by default everywhere since v2.1.213
   (Kevin, 12/28; live was off before that). With no key, or when the answer is late, failed or junk, the built-in cards play.
   A tap either way is kept on this phone, '1' or '0', never words. */
const KEY = 'stp-play-ai';
export function aiOn() { try { return localStorage.getItem(KEY) !== '0'; } catch (e) { return true; } }
export function keepAi(on) { try { localStorage.setItem(KEY, on ? '1' : '0'); } catch (e) {} }
