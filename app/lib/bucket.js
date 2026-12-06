/* Usage counts (AGT-252): days since this browser's first build -> return bucket.
   Plain JS so node --test can check it. Anything odd (no date, clock moved back) is week 1. */
const DAY = 86400000;
export function bucket(first, now = Date.now()) {
  const t = Date.parse(first);
  const days = isFinite(t) ? Math.floor((now - t) / DAY) : 0;
  return days < 7 ? 'w1' : days < 28 ? 'w2-4' : 'm2+';
}
