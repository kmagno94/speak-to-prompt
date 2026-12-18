/* The beat runner from "See what a key adds" (#93, AGT-63), pulled out so Pal's Picture Show (#117) plays its
   clips on the same engine: a list of beats, each [milliseconds to wait, ...anything], applied one after another.
   A test hook on window (like __sampleMs or __clipMs) makes every beat that long. Returns stop(). */
export function runBeats(list, apply, hook, done) {
  let timer = 0, i = 0, alive = true;
  const step = () => {
    if (!alive) return;
    if (i >= list.length) { done?.(); return; }
    const b = list[i];
    const w = (typeof window !== 'undefined' && hook ? window[hook] : undefined) ?? b[0];
    timer = setTimeout(() => { if (!alive) return; apply(b, i); i++; step(); }, w);
  };
  step();
  return () => { alive = false; clearTimeout(timer); };
}
