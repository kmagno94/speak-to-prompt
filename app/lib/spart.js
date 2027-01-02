/* The save point icons (app/pal/save-point-icons.svg), fetched only once one shows, so they stay out of the first load. They reuse
   the crumpled paper from the Car mode icons. CarMode.svelte puts its own copy on the page, so this one gets its own id. */
import icons from '../pal/save-point-icons.svg?raw';
import car from '../pal/app-icons.svg?raw';
const paper = car.match(/<g id="app-paper">[\s\S]*?<\/g>/)[0];
export function putArt() {
  if (document.getElementById('spArt')) return;
  const el = document.createElement('div');
  el.id = 'spArt'; el.setAttribute('aria-hidden', 'true');
  el.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
  el.innerHTML = icons.replace('<symbol', '<defs>' + paper + '</defs><symbol').replaceAll('app-paper', 'sp-sheet');
  document.body.appendChild(el);
}
