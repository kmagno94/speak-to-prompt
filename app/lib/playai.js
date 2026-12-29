/* ✨ Write cards about this (AGT-159 slice 3): the switch in Cards, shown only with a key. On for staging, off for live until Kevin
   has seen the test numbers, so a promote can't turn it on by itself. A tap either way is kept on this phone, '1' or '0', never words. */
import { IS_STAGING } from './channel.js';
const KEY = 'stp-play-ai';
export function aiOn() { let v = null; try { v = localStorage.getItem(KEY); } catch (e) {} return v === '1' || (v !== '0' && IS_STAGING); }
export function keepAi(on) { try { localStorage.setItem(KEY, on ? '1' : '0'); } catch (e) {} }
