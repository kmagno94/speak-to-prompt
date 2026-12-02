/* Big and simple mode (AGT-36, slice 1). Opening the page with #simple puts the class "simple" on the
   page's root element for this tab: app.css then hides everything except the title, mic, words box,
   Build, questions, the prompt and the dock, and makes the text and buttons bigger. Opt in by link
   only. It remembers one flag, this tab only (sessionStorage), never any words. "Exit big mode" clears it. */
const KEY = 'stp-simple';
export function isSimple() { return document.documentElement.classList.contains('simple'); }
export function enterSimple() {
  document.documentElement.classList.add('simple');
  try { sessionStorage.setItem(KEY, '1'); } catch (e) {}
}
export function exitSimple() {
  document.documentElement.classList.remove('simple');
  try { sessionStorage.removeItem(KEY); } catch (e) {}
}
/* True when this visit asks for big mode: the #simple link, or the flag from earlier in this tab. */
export function fromHash() {
  let on = false;
  if (location.hash === '#simple') {
    on = true;
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
  } else {
    try { on = sessionStorage.getItem(KEY) === '1'; } catch (e) {}
  }
  if (on) enterSimple();
  return on;
}
