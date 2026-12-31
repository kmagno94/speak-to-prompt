/* Don't count me (AGT-252, 12/31): a switch in Your privacy. One flag in this browser, and count.js sends nothing while it's on. */
const KEY = 'stp-nocount';
export const uncounted = () => { try { return localStorage.getItem(KEY) === '1'; } catch (e) { return false; } };
export function keepUncounted(on) { try { if (on) localStorage.setItem(KEY, '1'); else localStorage.removeItem(KEY); } catch (e) {} return uncounted(); }
