/* Pal's Pulse (AGT-252, 12/15): the site that sent a visitor, as a name only. Plain JS so
   node --test can check it. The Worker checks the same shape again (REF_RE in report-relay.js). */
/* The referring site's name only: 'https://www.tiktok.com/@x/video/1?y' -> 'tiktok.com'. */
export function refHost(ref, here = '') {
  let h = '';
  try { h = new URL(ref).hostname.toLowerCase(); } catch (e) { return ''; }
  h = h.replace(/^www\./, '').replace(/\.$/, '');
  const self = String(here || '').toLowerCase().replace(/^www\./, '');
  if (!h || h === self || h === 'jumblepal.com' || h.endsWith('.jumblepal.com')) return '';
  return h.length <= 80 && /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/.test(h) ? h : '';
}

